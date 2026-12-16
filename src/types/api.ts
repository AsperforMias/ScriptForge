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
  };
  adaptation: {
    style: string;
    audience: string;
    notes: string[];
  };
}

export interface GenerateResponse {
  screenplay: ScreenplayDocument;
}
