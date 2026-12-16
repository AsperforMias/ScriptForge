# ScriptForge

ScriptForge turns novels into editable screenplay drafts. Open a TXT or Markdown manuscript, paste text, or drop a file anywhere in the workspace. The reader indexes chapter headings and supports simplified and traditional Chinese search. For an unstructured manuscript the agent can inspect the text and split it with tools.

## Local development

Use Node.js 20.9 or newer, npm and Git. Copy `.env.local.example` to `.env.local` and set `OPENAI_BASE_URL`, `OPENAI_MODEL` and `OPENAI_API_KEY` for a Responses API provider. Requests go to `${OPENAI_BASE_URL}/responses` on the server.

```sh
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000). The two optional settings are `AGENT_FUEL` (default 200) and `AGENT_CONTEXT_WINDOW` (default 120000).

## Working with a manuscript

- Drop a file anywhere, paste a manuscript, or type and press Enter. Shift + Enter inserts a line break. Use **打开文件** to choose a file.
- Ask a question or request an edit in the bottom input. Select text and use **交给助手** or Ctrl / Command + K to specify a passage, scene, beat, entity, relationship or property.
- Open **历史** in the top bar to search conversations and changes by you and the assistant. Expand a change to compare values. The conversation contains links to scenes and an undo action for the last assistant edit until the next manual change. The assistant can look up past requests and edits in this workspace.
- Request a chapter or the whole book in the input or use **更多**. Titles, action and dialogue appear as the assistant writes. Scroll up to pause following and return to the bottom to resume. The preview respects reduced motion settings.
- Use **返回工作区** to browse the manuscript during generation and **查看起草** to follow again. Stopping keeps completed writes and discards unfinished previews. Continue unfinished chapters or explicitly retry a chapter marked **待核对**.
- Follow scene references to the source. Confirmed quotations link to their passage. Unknown speakers, locations, times, motivations and properties can stay unknown.
- Edit scenes, entities and relations directly or switch to the text view. Export and reopen a TOML screenplay. The original novel remains local to the workspace and can be reattached to a reopened script.
- IndexedDB saves the current workspace in this browser. Export before replacing a project or clearing browser storage.

## Architecture

Next.js serves the React workspace and `POST /api/generate`. The server runs [agent-loop-dsl](https://github.com/mizorewww/agent-loop-dsl) with reading, search, chapter, scene and graph tools. The client receives incremental updates over SSE. JSON carries model and project data internally. See the [screenplay schema](docs/screenplay-schema.md) for the interchange format and [repository guidelines](AGENTS.md) for development and QA.
