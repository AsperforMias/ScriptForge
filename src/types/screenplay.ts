export type BeatType = "action" | "dialogue" | "transition" | "note";

export type InteriorExterior = "INT" | "EXT" | "INT/EXT";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export type Properties = Record<string, JsonValue>;

export interface SourceChapter {
  adaptation?: null;
  review_note?: string | null;
  index: number;
  title: string;
  summary?: string | null;
  start?: number;
  end?: number;
}

export interface ScreenplayEntity {
  id: string;
  type: string;
  name: string;
  properties: Properties;
}

export interface ScreenplayRelation {
  id: string;
  from: string;
  type: string;
  to: string;
  properties?: Properties;
}

export interface ScreenplayBeat {
  type: BeatType;
  content: string;
  entity_id?: string | null;
  emotion?: string | null;
}

export interface ScreenplayScene {
  id: string;
  title: string;
  source_chapters: number[];
  slugline: {
    interior_exterior: InteriorExterior | null;
    location_id: string | null;
    time: string | null;
  };
  summary: string | null;
  objective?: string | null;
  evidence?: { chapter_index: number; quote: string } | null;
  beats: ScreenplayBeat[];
  notes?: {
    adaptation_reason?: string | null;
    open_questions?: string[] | null;
  } | null;
}

export interface ScreenplayDocument {
  version: "1.0";
  source: {
    title: string;
    author?: string;
    language: "zh-CN";
    chapter_count: number;
    chapters: SourceChapter[];
  };
  adaptation: {
    style: string;
    audience?: string;
    notes?: string[];
  };
  entities: ScreenplayEntity[];
  relations: ScreenplayRelation[];
  scenes: ScreenplayScene[];
}
