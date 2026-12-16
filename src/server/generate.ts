import type { GenerateRequest, GenerateResponse } from "@/types/api";
import type {
  CharacterRole,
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

const SYSTEM_PROMPT = `你是小说改编剧本助手。把用户给出的小说章节改编为结构化剧本，只返回一个 JSON 对象，不要输出 Markdown 或解释。

JSON 结构：
{
  "characters": [
    { "id": "char_xxx", "name": "...", "role": "protagonist | supporting | antagonist | narrator | other", "description": "..." }
  ],
  "locations": [
    { "id": "loc_xxx", "name": "...", "description": "..." }
  ],
  "scenes": [
    {
      "id": "scene_001",
      "title": "...",
      "source_chapters": [1],
      "slugline": { "interior_exterior": "INT | EXT | INT/EXT", "location_id": "loc_xxx", "time": "DAY | NIGHT | ..." },
      "summary": "...",
      "objective": "...",
      "beats": [
        { "type": "action", "content": "..." },
        { "type": "dialogue", "character_id": "char_xxx", "content": "...", "emotion": "..." }
      ],
      "notes": { "open_questions": ["..."] }
    }
  ]
}

要求：
- 每个场景的 slugline.location_id 必须引用 locations 中的 id。
- 对白 beat 的 character_id 必须引用 characters 中的 id。
- 用中文填写内容字段，保留 JSON 字段名。`;

function readDraft(content: string): ScreenplayDraft {
  const parsed = JSON.parse(content) as Partial<ScreenplayDraft> | null;
  if (!parsed || !Array.isArray(parsed.characters) || !Array.isArray(parsed.locations) || !Array.isArray(parsed.scenes)) {
    throw new Error("模型返回的 JSON 缺少 characters、locations 或 scenes");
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

function mockDraft(req: GenerateRequest): ScreenplayDraft {
  const locations: ScreenplayLocation[] = [{ id: "loc_main", name: "主要场景", description: "示例地点" }];
  const characters: ScreenplayCharacter[] = [
    { id: "char_lead", name: "主角", role: "protagonist" as CharacterRole },
  ];
  const scenes: ScreenplayScene[] = req.source.chapters.map((chapter, index) => ({
    id: `scene_${String(index + 1).padStart(3, "0")}`,
    title: chapter.title,
    source_chapters: [index + 1],
    slugline: { interior_exterior: "INT", location_id: "loc_main", time: "DAY" },
    summary: chapter.content.slice(0, 120),
    objective: "",
    beats: [{ type: "action", content: chapter.content.slice(0, 120) }],
    notes: { open_questions: [] },
  }));
  return { characters, locations, scenes };
}

async function requestDraft(req: GenerateRequest): Promise<ScreenplayDraft> {
  const provider = (process.env.LLM_PROVIDER ?? "openai_compatible").toLowerCase();
  if (provider === "disabled") {
    throw new Error("LLM_PROVIDER is disabled");
  }
  if (provider === "mock") {
    return mockDraft(req);
  }

  const baseURL = process.env.LLM_BASE_URL?.trim();
  const model = process.env.LLM_MODEL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!baseURL || !model || !apiKey) {
    throw new Error("需要配置 LLM_BASE_URL、LLM_MODEL 和 LLM_API_KEY");
  }

  const response = await fetch(`${baseURL.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: JSON.stringify({
            source: {
              title: req.source.title,
              author: req.source.author,
              chapters: req.source.chapters,
            },
            adaptation: req.adaptation,
          }),
        },
      ],
    }),
  });

  const payload = await response.text();
  if (!response.ok) {
    throw new Error(`模型服务返回 ${response.status}: ${payload}`);
  }

  const completion = JSON.parse(payload) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const content = completion.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error("模型服务没有返回文本内容");
  }

  return readDraft(content);
}

export async function generateScreenplay(req: GenerateRequest): Promise<GenerateResponse> {
  const draft = await requestDraft(req);
  return { screenplay: buildDocument(req, draft) };
}
