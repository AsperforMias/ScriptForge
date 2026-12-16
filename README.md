# ScriptForge

Turn a real 3-chapter novel into an editable screenplay draft through a single Next.js app.

## Features

- manual multi-chapter novel input (at least 3 chapters)
- sustainable agent loop powered by [`agent-loop-dsl`](https://github.com/mizorewww/agent-loop-dsl)
- Responses API model calls with project tools for reading, searching, editing, and validating the screenplay
- structured screenplay summary (characters, locations, scenes)
- TOML editor for human edits, import, and export
- automatic browser storage for the workspace and current draft

The LLM is no longer asked to produce the whole screenplay in one response. The agent repeatedly reads chapters, searches the novel, updates characters/locations/scenes through tools, and runs `validate_project` until the project is self-consistent. JSON stays the internal state; humans edit and exchange TOML.

## Agent Tools

- `list_chapters`, `read_chapter`, `search_novel`
- `get_project`, `get_scene`
- `upsert_character`, `upsert_location`, `upsert_scene`
- `delete_character`, `delete_location`, `delete_scene`
- `validate_project`, `finish`

The existing draft can be sent back to the agent with an additional instruction to continue refining it.

## Local Run

1. Prepare provider config:

```bash
cp .env.local.example .env.local
```

Fill in `LLM_BASE_URL`, `LLM_MODEL`, and `LLM_API_KEY`.

2. Install dependencies and start the app:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment Variables

- `LLM_BASE_URL`: Responses API base URL, for example `https://api.openai.com/v1`
- `LLM_MODEL`: model name
- `LLM_API_KEY`: provider API key
- `AGENT_FUEL`: optional agent step budget (default `120`)
- `AGENT_CONTEXT_WINDOW`: optional context window for compaction (default `120000`)

## Project Layout

- `app/`: Next.js App Router pages and API routes
- `src/components/`: workspace UI components
- `src/features/workspace/`: form defaults, sample presets, and request mapping
- `src/server/`: Responses API world, project tools, and the agent loop
- `src/types/`: screenplay and API types
- `docs/`: product and schema documentation
- `test/`: sample novel inputs
