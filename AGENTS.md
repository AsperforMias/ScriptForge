# Repository Guidelines

## Project Overview

ScriptForge is a Next.js workspace for reading novels and producing editable, source-linked screenplay drafts. User-facing copy is Chinese. The user can ask questions, adapt specific chapters or the whole book, and revise a project in place. JSON carries internal state and tool calls. TOML is the screenplay interchange format. Manuscripts can be pasted or imported as TXT or Markdown.

## Architecture & Data Flow

1. `app/page.tsx` mounts `src/components/workspace.tsx`. It owns the document, original, selection and unsaved text. `src/features/workspace/storage.ts` stores changed snapshot fields in IndexedDB. Keep requests and storage free of duplicate novel text.
2. `src/lib/manuscript.ts` indexes clear headings and normalizes Gutenberg and Markdown input. `mapper.ts` sends either indexed chapters or raw text. Unstructured manuscripts use `read_manuscript`, `search_manuscript` and `set_chapters`.
3. `src/features/workspace/agent.ts` posts via `src/lib/http.ts` to `app/api/generate/route.ts`. The route supports SSE events and a JSON response. Pass abort signals through to the model and preserve partial progress on stop.
4. `src/server/generate.ts` delegates to `screenplay-agent.ts`. Ask mode exposes read-only tools. Edit mode runs project tools and validates references at `finish`. `draft-chapters.ts` splits indexed work into passages and streams chapter changes. Resume skips covered and explicitly deferred chapters. A targeted retry can revisit a deferred chapter.
5. `agent-session.ts` runs `agent-loop-dsl` over `responses-world.ts`. Use the Responses API only. `subjects.ts` normalizes entity identity and `evidence.ts` checks quotes against the source. Preserve explicit nulls separately from omitted fields, including freeform properties and chapter reviews.
6. `src/lib/formats.ts` converts between `ScreenplayDocument` and TOML. Only files declaring `null_encoding` use the escaped `@null` convention. Keep the last valid document when editing invalid text and block export until fixed.

## Key Directories

- `app/` contains the shell, CSS and Node route. `src/components/` contains the reader, shared assistant panel, screenplay editor and story graph.
- `src/features/workspace/` owns client state and request mapping. `src/server/` is server-only. `src/lib/` contains shared utilities. `src/types/` defines API events and document shapes.
- `docs/` records the brief, schema and interaction design. `test/` contains novel fixtures.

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
- `src/components/providers.tsx` follows system theme by default. `AgentPanel` is the bottom composer on desktop and mobile. `direct-edit.tsx` targets the current selection. Preserve the conversation across view changes, and clear stale selections when navigating.

## Important Files

- `src/types/api.ts`, `src/types/screenplay.ts` and `docs/screenplay-schema.md` define the streaming and persistence contracts.
- `src/components/book-reader.tsx`, `script-studio.tsx`, `story-graph.tsx` and `agent-panel.tsx` provide the main editing surfaces.
- `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`, `.env.local.example` configure runtime, compilation, CSS and model access.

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
- Use `npx tsc --noEmit -p tsconfig.json` for static checks. The [Appica React skill](https://appica.dev/ui/docs/react/skill.md) supplies a standalone `scripts/check.mjs` for checking `src/ app/`. Verify interactions in `npm run dev`.
- Exercise `test/fog-harbor-echo.md` or `test/da-feng-da-geng-ren.md`, read-only questions, a targeted adaptation, stop/resume, manual edits, undo and IndexedDB reload. Check small screens and full-window drop.
- Check unresolved chapters separately from completed and untouched chapters, invalid references, and TOML round trips of both null and literal `@null`. No coverage threshold is configured.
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
