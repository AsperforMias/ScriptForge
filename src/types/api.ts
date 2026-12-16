import type { ScreenplayDocument, SourceChapter } from "./screenplay";

export interface SourceChapterInput extends SourceChapter {
  content: string;
}

export type AgentTarget = {
  kind: "source" | "scene" | "beat" | "entity" | "relation" | "text" | "project";
  label: string;
  id?: string;
  beat?: number;
  property?: string;
  excerpt?: string;
  start?: number;
};

export interface RevisionChange {
  path: string;
  before?: string;
  after?: string;
}

export interface Revision {
  author: "user" | "assistant";
  time: number;
  title: string;
  turn?: number;
  changes: RevisionChange[];
}

export interface GenerateRequest {
  source: {
    title: string;
    author: string;
    chapters: SourceChapterInput[];
    raw_text?: string;
  };
  adaptation: {
    style: string;
    audience: string;
    notes: string[];
  };
  project?: ScreenplayDocument;
  instruction?: string;
  mode?: "ask" | "edit" | "adapt" | "auto";
  context?: {
    chapter?: number;
    scene?: string;
    target?: AgentTarget;
    conversation: {
      request: string; reply: string; scope?: string; state?: string; time?: number;
      excerpt?: string; replacement?: string; actions?: { desc: string; detail?: string; ok: boolean }[];
    }[];
    revisions?: Revision[];
  };
  chapter_indexes?: number[];
}

export interface AgentTrace {
  turns: number;
  toolCalls: number;
  summary: string;
}

export interface GenerateResponse {
  screenplay: ScreenplayDocument;
  agent: AgentTrace;
  replacement?: string;
  readOnly?: boolean;
}

export interface TouchedTarget {
  kind: "chapter" | "entity" | "relation" | "scene";
  id?: string;
}

export type AgentStreamEvent =
  | { type: "activity"; text: string; kind: "desc" | "title" | "content" | "text" }
  | { type: "answer"; delta: string }
  | { type: "turn"; turn: number }
  | { type: "reading"; chapters: number[]; title: string }
  | { type: "draft"; changes: Pick<ScreenplayDocument, "entities" | "relations" | "scenes">; deferred: { index: number; reason?: string | null }[]; completed: number; total: number }
  | { type: "tool_start"; id: string; turn: number; name: string; label: string; detail?: string; desc?: string }
  | { type: "tool_end"; id: string; turn: number; name: string; label: string; ok: boolean; detail?: string; desc?: string }
  | { type: "state"; screenplay: ScreenplayDocument; touched?: TouchedTarget }
  | { type: "done"; response: GenerateResponse }
  | { type: "error"; message: string };
