import { createStore, getMany, setMany } from "idb-keyval";
import type { Revision } from "../../types/api";
import { tomlToScreenplay } from "../../lib/formats";
import type { ScreenplayDocument } from "../../types/screenplay";
import { blankWorkspaceFormValues, type WorkspaceFormValues } from "./form";

export interface AgentAction {
  desc: string;
  detail?: string;
  ok: boolean;
  count?: number;
}

export interface ConversationTurn {
  time?: number;
  request: string;
  scope: string;
  mode: "ask" | "edit" | "adapt" | "auto";
  reply: string;
  actions: AgentAction[];
  excerpt?: string;
  replacement?: string;
  state: "running" | "done" | "stopped" | "failed" | "reverted";
  sceneIds: string[];
}

export interface Snapshot {
  draft: WorkspaceFormValues;
  document: ScreenplayDocument | null;
  original: ScreenplayDocument | null;
  rawEdit: string | null;
  chapter: number;
  scene: string | null;
  reading: boolean;
  conversation: ConversationTurn[];
  revisions: Revision[];
  undo: { document: ScreenplayDocument | null; original: ScreenplayDocument | null; rawEdit: string | null; draft?: WorkspaceFormValues; turn: number } | null;
}

const store = createStore("scriptforge", "workspace");
const keys: (keyof Snapshot)[] = ["draft", "document", "original", "rawEdit", "chapter", "scene", "reading", "conversation", "undo", "revisions"];

export async function readWorkspace(): Promise<Snapshot | null> {
  const values = await getMany(keys, store);
  if (values[0]) {
    const saved = Object.fromEntries(keys.map((key, i) => [key, values[i]])) as unknown as Snapshot;
    saved.conversation = (saved.conversation ?? []).map(turn => ({
      ...turn,
      actions: turn.actions.map(action => typeof action === "string" ? { desc: action, ok: true } : action),
      ...(turn.state === "running" ? { state: "stopped" as const, reply: "上次任务已中断，已写入的内容仍然保留。" } : {}),
    }));
    saved.undo ??= null;
    saved.revisions ??= [];
    return saved;
  }
  const raw = localStorage.getItem("scriptforge:workspace:v5");
  if (!raw) return null;
  const { draft, tomlText, originalToml } = JSON.parse(raw);
  const doc = tomlText ? tomlToScreenplay(tomlText) : null;
  return {
    draft: { ...blankWorkspaceFormValues, ...draft, rawText: draft?.rawText ?? "" },
    document: doc, original: originalToml ? tomlToScreenplay(originalToml) : doc,
    rawEdit: tomlText || null, chapter: 1, scene: doc?.scenes[0]?.id ?? null, reading: false, conversation: [], undo: null, revisions: [],
  };
}

// Chapter navigation and streamed scenes never clone the entire novel again.
export async function saveWorkspace(next: Snapshot, previous: Snapshot | null) {
  const changes: [string, unknown][] = [];
  for (const key of keys) {
    if (next[key] !== previous?.[key]) changes.push([key, next[key]]);
  }
  if (changes.length) await setMany(changes, store);
}
