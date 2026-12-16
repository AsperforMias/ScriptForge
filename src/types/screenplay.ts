export type BeatType = "action" | "dialogue" | "transition" | "note";

export type InteriorExterior = "INT" | "EXT" | "INT/EXT";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export type Properties = Record<string, JsonValue>;

export interface SourceChapter {
  index: number;
  title: string;
  summary?: string;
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
  entity_id?: string;
  emotion?: string;
}

export interface ScreenplayScene {
  id: string;
  title: string;
  source_chapters: number[];
  slugline: {
    interior_exterior: InteriorExterior;
    location_id: string;
    time: string;
  };
  summary: string;
  objective?: string;
  beats: ScreenplayBeat[];
  notes?: {
    adaptation_reason?: string;
    open_questions?: string[];
  };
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
