# ScriptForge

Turn a real 3-chapter novel into an editable screenplay draft through a single Next.js app.

## Features

- manual multi-chapter novel input (at least 3 chapters) or whole-novel TXT import
- sustainable agent loop powered by [`agent-loop-dsl`](https://github.com/mizorewww/agent-loop-dsl)
- Responses API model calls with project tools for reading, splitting, searching, editing, and validating the screenplay
- flexible entities, arbitrary properties, and relations instead of fixed character/location fields
- structured scene/entity/relation editor
- TOML editor for human edits, import, and export
- automatic browser storage for the workspace and current draft

The LLM is no longer asked to produce the whole screenplay in one response. When a TXT manuscript is imported, the agent splits it into chapters with tools; then it repeatedly reads chapters, creates entities, properties, relations, and scenes, and runs `validate_project` until the project is self-consistent. JSON stays the internal state; humans edit and exchange TOML.

## Agent Tools

- `read_manuscript`, `search_manuscript`, `set_chapters`
- `list_chapters`, `read_chapter`, `search_novel`
- `get_project`, `get_scene`
- `upsert_entity`, `delete_entity`, `upsert_relation`, `delete_relation`
- `upsert_scene`, `delete_scene`
- `validate_project`, `finish`

The existing draft can be sent back to the agent with an additional instruction to continue refining it.

## Local Run

1. Prepare provider config:

```bash
cp .env.local.example .env.local
```

Fill in `OPENAI_BASE_URL`, `OPENAI_MODEL`, and `OPENAI_API_KEY`.

2. Install dependencies and start the app:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment Variables

- `OPENAI_BASE_URL`: Responses API base URL, for example `https://api.openai.com/v1`
- `OPENAI_MODEL`: model name
- `OPENAI_API_KEY`: provider API key
- `AGENT_FUEL`: optional agent step budget (default `200`)
- `AGENT_CONTEXT_WINDOW`: optional context window for compaction (default `120000`)

## Project Layout

- `app/`: Next.js App Router pages and API routes
- `src/components/`: workspace UI components
- `src/features/workspace/`: form defaults, sample presets, and request mapping
- `src/server/`: Responses API world, project tools, and the agent loop
- `src/types/`: screenplay and API types
- `docs/`: product and schema documentation
- `test/`: sample novel inputs
