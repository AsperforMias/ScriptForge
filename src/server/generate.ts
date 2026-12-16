import type { GenerateRequest, GenerateResponse } from "@/types/api";
import type {
  ScreenplayCharacter,
  ScreenplayDocument,
  ScreenplayLocation,
  ScreenplayScene,
} from "@/types/screenplay";

interface ScreenplayDraft {
  characters: ScreenplayCharacter[];
  locations: ScreenplayLocation[];
  scenes: ScreenplayScene[];
}

export class GenerationError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

const SYSTEM_PROMPT = `你是小说改编剧本助手。把用户给出的小说章节改编为结构化剧本。
用中文填写内容字段，保留 JSON 字段名。
每个场景的 slugline.location_id 必须引用 locations 中的 id。
对白 beat 的 character_id 必须引用 characters 中的 id，非对白 beat 的 character_id 与 emotion 填空字符串。
objective、aliases、description、notes 没有内容时留空。`;

const SCREENPLAY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["characters", "locations", "scenes"],
  properties: {
    characters: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "aliases", "role", "description"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          aliases: { type: "array", items: { type: "string" } },
          role: { type: "string", enum: ["protagonist", "supporting", "antagonist", "narrator", "other"] },
          description: { type: "string" },
        },
      },
    },
    locations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "description"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          description: { type: "string" },
        },
      },
    },
    scenes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "title", "source_chapters", "slugline", "summary", "objective", "beats", "notes"],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          source_chapters: { type: "array", items: { type: "integer" } },
          slugline: {
            type: "object",
            additionalProperties: false,
            required: ["interior_exterior", "location_id", "time"],
            properties: {
              interior_exterior: { type: "string", enum: ["INT", "EXT", "INT/EXT"] },
              location_id: { type: "string" },
              time: { type: "string" },
            },
          },
          summary: { type: "string" },
          objective: { type: "string" },
          beats: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["type", "content", "character_id", "emotion"],
              properties: {
                type: { type: "string", enum: ["action", "dialogue", "transition", "note"] },
                content: { type: "string" },
                character_id: { type: "string" },
                emotion: { type: "string" },
              },
            },
          },
          notes: {
            type: "object",
            additionalProperties: false,
            required: ["adaptation_reason", "open_questions"],
            properties: {
              adaptation_reason: { type: "string" },
              open_questions: { type: "array", items: { type: "string" } },
            },
          },
        },
      },
    },
  },
};

function readDraft(content: string): ScreenplayDraft {
  const parsed = JSON.parse(content) as Partial<ScreenplayDraft> | null;
  if (!parsed || !Array.isArray(parsed.characters) || !Array.isArray(parsed.locations) || !Array.isArray(parsed.scenes)) {
    throw new GenerationError("模型返回的 JSON 缺少 characters、locations 或 scenes");
  }
  return { characters: parsed.characters, locations: parsed.locations, scenes: parsed.scenes };
}

function buildDocument(req: GenerateRequest, draft: ScreenplayDraft): ScreenplayDocument {
  return {
    version: "1.0",
    source: {
      title: req.source.title,
      author: req.source.author || undefined,
      language: "zh-CN",
      chapter_count: req.source.chapters.length,
      chapters: req.source.chapters.map((chapter, index) => ({
        index: index + 1,
        title: chapter.title,
      })),
    },
    adaptation: {
      style: req.adaptation.style,
      audience: req.adaptation.audience || undefined,
      notes: req.adaptation.notes,
    },
    characters: draft.characters,
    locations: draft.locations,
    scenes: draft.scenes,
  };
}

function readOutputText(responseBody: unknown): string {
  const response = responseBody as {
    output?: { type?: string; content?: { type?: string; text?: string; refusal?: string }[] }[];
  };
  const texts: string[] = [];
  for (const item of response.output ?? []) {
    if (item.type !== "message") {
      continue;
    }
    for (const part of item.content ?? []) {
      if (part.type === "output_text" && typeof part.text === "string") {
        texts.push(part.text);
      } else if (part.type === "refusal" && typeof part.refusal === "string") {
        throw new GenerationError(`模型拒绝生成：${part.refusal}`);
      }
    }
  }
  if (texts.length === 0) {
    throw new GenerationError("Responses API 没有返回 output_text");
  }
  return texts.join("");
}

async function requestDraft(req: GenerateRequest): Promise<ScreenplayDraft> {
  const baseURL = process.env.LLM_BASE_URL?.trim();
  const model = process.env.LLM_MODEL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!baseURL || !model || !apiKey) {
    throw new GenerationError("需要配置 LLM_BASE_URL、LLM_MODEL 和 LLM_API_KEY", 500);
  }

  const response = await fetch(`${baseURL.replace(/\/+$/, "")}/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      instructions: SYSTEM_PROMPT,
      input: JSON.stringify({
        source: {
          title: req.source.title,
          author: req.source.author,
          chapters: req.source.chapters,
        },
        adaptation: req.adaptation,
      }),
      text: {
        format: {
          type: "json_schema",
          name: "screenplay_draft",
          strict: true,
          schema: SCREENPLAY_SCHEMA,
        },
      },
    }),
  });

  const payload = await response.text();
  if (!response.ok) {
    console.error("Responses API error", response.status, payload);
    throw new GenerationError(`AI 服务返回 ${response.status}`);
  }

  let body: unknown;
  try {
    body = JSON.parse(payload);
  } catch {
    throw new GenerationError("AI 服务返回了无法解析的 JSON");
  }

  return readDraft(readOutputText(body));
}

export async function generateScreenplay(req: GenerateRequest): Promise<GenerateResponse> {
  const draft = await requestDraft(req);
  return { screenplay: buildDocument(req, draft) };
}
