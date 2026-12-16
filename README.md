# ScriptForge

Turn a real 3-chapter novel into an editable screenplay draft through a single Next.js app.

## Features

- manual multi-chapter novel input (at least 3 chapters)
- LLM generation via an OpenAI-compatible chat completions API
- structured screenplay summary (characters, locations, scenes)
- TOML editor for human edits and export

The LLM returns JSON, which stays the intermediate representation. Humans edit and export the screenplay as TOML. There are no retries, provider-output repair heuristics, or deterministic fallbacks.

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

For a local UI check without a provider key, set `LLM_PROVIDER=mock` in `.env.local`.

## Environment Variables

- `LLM_PROVIDER`: `openai_compatible` (default), `mock`, or `disabled`
- `LLM_BASE_URL`: OpenAI-compatible API base URL
- `LLM_MODEL`: model name
- `LLM_API_KEY`: provider API key

## Project Layout

- `app/`: Next.js App Router pages and API routes
- `src/components/`: workspace UI components
- `src/features/workspace/`: form defaults, sample presets, and request mapping
- `src/server/`: server-side LLM request and JSON screenplay assembly
- `src/types/`: screenplay and API types
- `docs/`: product and schema documentation
- `test/`, `testdata/`: sample inputs and reference fixtures
