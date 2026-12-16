# Repository Guidelines

## Project Overview

ScriptForge is a Next.js 16 App Router + React 19 app that turns a 3+ chapter novel into an editable, structured screenplay draft. The core idea: LLMs build the screenplay incrementally through an agent loop and project tools instead of emitting one giant JSON/YAML blob.

Key product invariants:
- Users input either at least 3 complete chapters or import a whole `.txt` novel.
- JSON (`ScreenplayDocument`) is the internal state format.
- TOML is the only human-facing edit/import/export format. Do not expose JSON or YAML as user-facing formats.
- Entities and their properties are intentionally non-fixed: arbitrary entity types, arbitrary `properties`, and arbitrary relation types.
- Workspace state, original draft, and current TOML are persisted in browser `localStorage` under `scriptforge:workspace:v3` (300 ms debounced).

## Architecture & Data Flow

### End-to-end flow

1. `src/components/workspace.tsx` owns top-level UI state (draft form, current `ScreenplayDocument`, original/edited TOML, instructions, running state, notices).
2. `src/features/workspace/mapper.ts` maps `WorkspaceFormValues` to `GenerateRequest`:
   - raw TXT mode → `source.chapters = []` + `source.raw_text`
   - manual mode → `source.chapters = [{ index, title, content }]`
3. `src/lib/http.ts` posts to `/api/generate`.
4. `app/api/generate/route.ts` validates request shape (title/style required; non-empty `raw_text` or ≥3 complete chapters; project arrays `entities/relations/scenes` when continuing). Bad input → 400; `GenerationError.status` otherwise; fallback 500. Route runs on Node (`export const runtime = "nodejs"`).
5. `src/server/generate.ts` calls `runScreenplayAgent(req)`, then rebuilds top-level `source` and `adaptation` from the request and returns `{ screenplay, agent }`.
6. `src/server/screenplay-agent.ts` builds an in-memory `AgentState` and runs the agent loop.
7. `src/server/responses-world.ts` implements the `agent-loop-dsl` `World` against the Responses API. All model calls use `POST ${OPENAI_BASE_URL}/responses`; never add chat-completions calls.
8. Result JSON is serialized to TOML by `src/lib/formats.ts`; edits are parsed back to JSON; export/copy operate on TOML.

### Agent loop and tools

- Core loop is `agent-loop-dsl` (GitHub dep `mizorewww/agent-loop-dsl`), not a hand-written model-call loop. Imported from deep paths like `agent-loop-dsl/src/session`, `src/core/run`, `src/core/types`, `src/lib/msg`.
- `runScreenplayAgent`:
  - `guard(world, { fuel })` limits total LLM/tool steps (`AGENT_FUEL`, default 200, min 10).
  - `start(task, run, { system, remember: truncate(...) })` + explicit program loop.
  - Each turn: `session.query(history)` → overflow recovery via `session.recover` → `session.execute(reply, history, turn, { parallel: false })` → stop on `state.finished`; if reply has no tool calls, validate and either finish or inject a user nudge listing issues; otherwise `session.remember`.
  - `AGENT_CONTEXT_WINDOW` (default 120000, min 8000) controls compaction.
- Agent state lives in `AgentState`: `rawText`, `chapters`, `entities`, `relations`, `scenes`, `finished`, `summary`.
- If `raw_text` is present, state starts with no chapters. The agent must inspect the manuscript (`read_manuscript`, `search_manuscript`) and call `set_chapters` with ordered, non-overlapping `start`/`end` character offsets (at least 3 chapters) before chapter tools work.
- Tools are defined in `buildTools(state)` using the helper:
  ```ts
  tool(name, description, JSONSchema, (args: JsonObject) => ({ text, isError? }))
  ```
  - `ok(value)` returns `JSON.stringify(value)`; `fail(message)` sets `isError: true`.
  - Always coerce LLM args with `asString`, `asNumber`, `asStringArray`, `asNumberArray`, `asProperties`; never trust raw model args.
- Tool groups:
  - Manuscript: `read_manuscript`, `search_manuscript`, `set_chapters`
  - Chapters: `list_chapters`, `read_chapter`, `search_novel`
  - Project reads: `get_project`, `get_scene`
  - Entities/relations: `upsert_entity`, `delete_entity`, `upsert_relation`, `delete_relation`
  - Scenes: `upsert_scene`, `delete_scene`
  - Completion: `validate_project`, `finish`
- Entity behavior: `upsert_entity` matches by `id` or `(type, name)` and shallow-merges `properties`; ids use `ent_<slug>` via `uniqueId`. `delete_entity` cascades relation deletion. Relations use `rel_<slug>` ids and validate `from`/`to` exist. `upsert_scene` replaces beats and notes.
- `finish` is rejected while `validateProject(state)` returns issues. Validation covers: ≥3 chapters, raw text split, unique entity/relation/scene ids, required names/types/properties, relation endpoints, scene chapters existing and covered, valid slugline and beat types, existing location/entity references.
- Full schema is in `docs/screenplay-schema.md` and `src/types/screenplay.ts`.

### Responses API world

- `src/server/responses-world.ts` converts `agent-loop-dsl` messages to Responses API input:
  - user/assistant text → message items
  - tool calls → `function_call`
  - tool results → `function_call_output`
  - tool declarations → Responses `{ type: "function", name, description, parameters }`
- Parses Responses `output` items (`message` with `output_text`/`refusal`, and `function_call`) into `AssistantMessage` with `toolCall` parts.
- Errors: non-2xx, invalid JSON, refusals, empty output throw `GenerationError` (typically 502). Tool handler exceptions become `toolResult` with `isError: true`.
- Unknown/other errors from the agent run are wrapped as `GenerationError(..., 502)` in `src/server/generate.ts`.

## Key Directories

- `app/`: Next.js App Router root layout/page, global Tailwind/Appica stylesheet, and `app/api/generate/route.ts`.
- `src/components/`: UI components — `workspace.tsx` (state/handlers), `novel-panel.tsx` (source/import/generate), `result-panel.tsx` (actions/tabs/running state), `structured-editor.tsx` (scene/entity/relation editors, properties editor).
- `src/server/`: server-only logic — `screenplay-agent.ts` (agent state/tools/loop), `responses-world.ts` (Responses API adapter), `generate.ts` (document assembly), `errors.ts` (`GenerationError`).
- `src/features/workspace/`: form model (`form.ts`: presets, defaults, clone/normalize, `parseNotes`) and request mapping (`mapper.ts`).
- `src/lib/`: browser utilities — `http.ts` (`generateScreenplay` fetch), `formats.ts` (JSON↔TOML), `download.ts` (blob download), `format.ts` (`getErrorMessage`).
- `src/types/`: API types (`api.ts`) and screenplay schema types (`screenplay.ts`).
- `test/`: sample Chinese novels for manual/TXT import testing (`fog-harbor-echo.md`, `da-feng-da-geng-ren.md`). Not an automated test suite.
- `docs/`: `screenplay-schema.md`, `competition-brief.md`, `frontend-visual-direction.md`, `README.md`.
- `app/globals.css`: Tailwind v4 + Appica stylesheet/tokens/fonts.

## Development Commands

Package manager is **npm** (`package-lock.json`; no pnpm/yarn/bun lockfiles).

```bash
cp .env.local.example .env.local   # fill OPENAI_BASE_URL, OPENAI_MODEL, OPENAI_API_KEY
npm install
npm run dev                        # http://localhost:3000
npm run build                      # production build + TypeScript check
npm run start                      # production server
```

There are currently only `dev`, `build`, `start` scripts. No lint/test/format scripts exist; no `tailwind.config.js`.

Useful manual checks:
```bash
npx tsc --noEmit -p tsconfig.json
```

Env vars (`.env.local.example`):
- Required: `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENAI_API_KEY`
- Optional: `AGENT_FUEL` (200), `AGENT_CONTEXT_WINDOW` (120000)

The app expects a Responses API-compatible endpoint. `OPENAI_BASE_URL` is the base URL; requests go to `${OPENAI_BASE_URL}/responses`.

## Code Conventions & Common Patterns

### General

- TypeScript strict mode, ES2023, `moduleResolution: "Bundler"`, `@/*` alias → `./src/*`. `app/` lives outside `src/`; use `@/...` from app/server as existing files do.
- Files/components kebab-case (`result-panel.tsx`, `responses-world.ts`); React components PascalCase; functions/variables camelCase.
- API/script JSON uses snake_case for screenplay fields (`raw_text`, `chapter_count`, `source_chapters`, `location_id`, `interior_exterior`, `open_questions`, `entity_id`); request wrappers use camelCase (`raw_text` is the lone snake_case request field).
- All user-facing copy and server error/tool messages are Chinese. Keep UI/agent messages Chinese unless asked otherwise.
- Use `GenerationError(message, status)` for HTTP-mapped server failures. Client converts errors with `getErrorMessage` into `Notice` / form error. Tool handlers return `{ text, isError }` rather than throwing.
- Async: `await` throughout; event handlers invoking async work use `void handler(...)` wrappers. Avoid unnecessary `any`; TOML parse casts at the boundary and then checks arrays.

### UI conventions (Appica UI + Tailwind v4)

- Tailwind CSS 4.3+ only; no `tailwind.config.js`. Global setup in `app/globals.css`:
  ```css
  @import "tailwindcss";
  @import "@appica/ui-react/styles.css";
  @source "../node_modules/@appica/ui-react/dist";
  ```
- React 19 hard requirement; no `forwardRef`.
- Import Appica components from subpaths, one component per import:
  `import { Button } from "@appica/ui-react/button"`, `Tab` from `@appica/ui-react/tabs`. Icons come from `@appica/icons-react` (`data-icon="start"` / `"end"` for slots).
- Never write hex colors, px radii, duration literals, or hue utilities (`bg-gray-100`, `text-slate-600`). Use role tokens: `bg-background-subtle`, `bg-background-muted`, `bg-background-soft`, `text-foreground`, `text-foreground-muted`, `text-foreground-intense`, `border-border`, `var(--radius-md)`.
- `bg-background-soft` is translucent; pair with `backdrop-blur-*` when content shows through; use opaque `bg-background`/`bg-background-muted` otherwise.
- Prefer v4 variants (`*:`, `**:`, `data-*:`, `not-*:`) over arbitrary selectors. Never put `:has()` on `html`, `:root`, or `body`.
- Do not hand-roll a component that Appica UI already provides. Check https://appica.dev/ui/react/llms.txt; docs pages are markdown by appending `.md` (e.g. `https://appica.dev/ui/components/react/tabs.md`).
- Put `className` overrides on the wrapper, not on the element passed to `render`. Links styled as buttons use `buttonVariants(...)`.
- Existing Appica components in use: `alert`, `background-pattern`, `button`, `card`, `collapsible`, `field`, `input`, `scroll-area`, `select`, `separator`, `spinner`, `tabs`, `textarea`, `ThemeProvider`.
- Layout/theme: `app/layout.tsx` uses self-hosted `Geist Variable` + `JetBrains Mono Variable` via `@fontsource-variable/*`, sets CSS tokens in `app/globals.css`, and wraps children in `ThemeProvider defaultTheme="light" enableSystem={false}`. The workspace shell uses a dotted `BackgroundPattern`, solid-framed `Card`s, and `Tabs variant="pill"`.

### UI state patterns

- `workspace.tsx` is the single owner of draft/document/TOML state. Structured edits call `onChange(next)` → `screenplayToToml(next)` updates `tomlText`; TOML edits parse to `screenplay`, keeping the last valid document when parse fails.
- `originalToml` is the reset baseline returned from the agent; `恢复初稿` restores it. `继续修改` sends current `screenplay` as `project` plus `instruction`.
- TXT import sets `draft.rawText` and keeps chapters ignored by `mapper.ts`; clearing raw text restores manual chapter mode.
- `structured-editor.tsx` uses immutable updates; entity deletion also removes relations referencing the entity. Properties are edited as text rows; scene slugs reference entity ids, beat dialogue references `entity_id`.
- No database or server persistence; all persistence is `localStorage` key `scriptforge:workspace:v3`.

### Testing / verification pattern

- For manual agent testing, point `OPENAI_BASE_URL`, `OPENAI_MODEL`, and `OPENAI_API_KEY` at a Responses API-compatible endpoint, run `npm run start`, then exercise `/api/generate` with `Accept: text/event-stream`:
  ```bash
  curl -N -X POST http://127.0.0.1:3000/api/generate \
    -H 'Content-Type: application/json' -H 'Accept: text/event-stream' \
    --data @payload.json
  ```
  Verify the raw TXT flow includes `read_manuscript`/`search_manuscript`/`set_chapters` and ends with a successful `finish` before `done`.
- Note for TS/deep imports: `serverExternalPackages` in `next.config.ts` keeps `quickjs-wasi` and `@earendil-works/pi-*` external; `transpilePackages` includes `agent-loop-dsl`.

## Important Files

- `app/layout.tsx`, `app/page.tsx`, `app/globals.css`: shell, fonts, theme, styles.
- `app/api/generate/route.ts`: request validation and status mapping.
- `src/server/screenplay-agent.ts`: agent prompt, state, tools, validation, loop.
- `src/server/responses-world.ts`: Responses API request/response adapter and tool result shapes.
- `src/server/generate.ts`, `src/server/errors.ts`: document assembly and error type.
- `src/types/screenplay.ts`, `src/types/api.ts`: contract; keep in sync with `docs/screenplay-schema.md`.
- `src/lib/formats.ts`: JSON↔TOML boundary; checks `entities`, `relations`, `scenes` arrays.
- `src/components/workspace.tsx`: all UI state, persistence, generate/continue/import/export handlers.
- `src/components/structured-editor.tsx`: scene/entity/relation editing and property rows.
- `src/features/workspace/form.ts`, `mapper.ts`: samples, defaults, request mapping.
- `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `.env.local.example`: build/runtime settings.
- `AGENTS.md`: this guide + Appica UI rules.

## Runtime/Tooling Preferences

- Runtime: Node.js `>=20.9` (Next.js 16 requirement; current dev machine Node 24). Do not switch the API route to edge runtime; agent loop depends on Node/external pi packages.
- Package manager: npm. Use `npm install`; keep `package-lock.json` updated.
- Build: Next.js 16 Turbopack via `npm run build`; TypeScript strict is checked there.
- Styling: Tailwind v4 PostCSS (`@tailwindcss/postcss`) + Appica UI. Never create `tailwind.config.js`; use CSS tokens.
- `agent-loop-dsl` is a GitHub dependency (`github:mizorewww/agent-loop-dsl`). It is TypeScript source imported by deep path and needs `transpilePackages`; its pi/quickjs dependencies are external server packages. Installing requires Git/GitHub availability and may pull from npmmirror registry in this lockfile.
- Fonts are self-hosted fontsource packages; do not add network font `@import` links.
- No script runner/CI/lint formatter is configured; avoid introducing one without user approval.

## Testing & QA

- There is currently **no automated test framework** and no `test`, `lint`, `typecheck`, or `format` npm script. `test/` holds sample novels (`fog-harbor-echo.md`, `da-feng-da-geng-ren.md`), not tests.
- Static QA is `npm run build` (Turbopack + TypeScript check); `npx tsc --noEmit -p tsconfig.json` is the direct typecheck.
- When changing app behavior, verify with:
  - `npm run build`
  - manual UI flow in browser: load a preset or import TXT, generate, edit structured fields/TOML, import/export, continue with a follow-up instruction, refresh to confirm localStorage restore
- For any schema/agent change, exercise validation issues intentionally (missing chapter split, bad relation target, missing entity reference, invalid scene chapter) and ensure `finish` remains blocked until resolved.
- No coverage expectations exist. If adding tests, deterministic unit tests for `formats.ts`, `mapper.ts`, request validation, `validateProject`, and Responses API input/output conversion are the highest-value gaps; keep realistic novel fixtures in `test/`.
- PR template (`.github/pull_request_template.md`) requires `## Summary`, `## Why`, and `## Test` (how verified).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
