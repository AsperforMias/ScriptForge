import type { ScreenplayDocument } from "./screenplay";

export interface SourceChapterInput {
  index: number;
  title: string;
  content: string;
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
}

export interface AgentTrace {
  turns: number;
  toolCalls: number;
  summary: string;
}

export interface GenerateResponse {
  screenplay: ScreenplayDocument;
  agent: AgentTrace;
}

export interface TouchedTarget {
  kind: "chapter" | "entity" | "relation" | "scene";
  id?: string;
}

export type AgentStreamEvent =
  | { type: "turn"; turn: number }
  | { type: "tool_start"; id: string; turn: number; name: string; label: string; detail?: string }
  | { type: "tool_end"; id: string; turn: number; name: string; label: string; ok: boolean; detail?: string }
  | { type: "state"; screenplay: ScreenplayDocument; touched?: TouchedTarget }
  | { type: "done"; response: GenerateResponse }
  | { type: "error"; message: string };
