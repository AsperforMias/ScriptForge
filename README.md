# ScriptForge

Turn a real 3-chapter novel into an editable screenplay draft through a single Next.js app.

## Features

- manual multi-chapter novel input (at least 3 chapters)
- LLM generation through the Responses API
- structured screenplay summary (characters, locations, scenes)
- TOML editor for human edits, import, and export
- automatic browser storage for the workspace and current draft

The LLM returns JSON, which stays the intermediate representation for the server and model only. All external file interaction (import and export) uses TOML. There are no retries, provider-output repair heuristics, or fallbacks.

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

## Project Layout

- `app/`: Next.js App Router pages and API routes
- `src/components/`: workspace UI components
- `src/features/workspace/`: form defaults, sample presets, and request mapping
- `src/server/`: Responses API request and JSON screenplay assembly
- `src/types/`: screenplay and API types
- `docs/`: product and schema documentation
- `test/`: sample novel inputs
