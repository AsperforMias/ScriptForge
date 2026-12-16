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
