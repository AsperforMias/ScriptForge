import type { JsonObject } from "@earendil-works/pi-ai";
import { guard } from "agent-loop-dsl/src/core/run";
import type { LLMRequest, Messages, Program, ToolInfo, World } from "agent-loop-dsl/src/core/types";
import { toolCalls, user } from "agent-loop-dsl/src/lib/msg";
import { start } from "agent-loop-dsl/src/session";
import { truncate } from "agent-loop-dsl/src/steps/compaction/truncate";
import type { GenerateRequest } from "@/types/api";
import type {
  BeatType,
  CharacterRole,
  InteriorExterior,
  ScreenplayCharacter,
  ScreenplayLocation,
  ScreenplayScene,
} from "@/types/screenplay";
import { GenerationError } from "./errors";
import { createResponsesWorld, type AgentToolHandler } from "./responses-world";

interface AgentState {
  characters: ScreenplayCharacter[];
  locations: ScreenplayLocation[];
  scenes: ScreenplayScene[];
  finished: boolean;
  summary: string;
}

export interface AgentRunResult {
  characters: ScreenplayCharacter[];
  locations: ScreenplayLocation[];
  scenes: ScreenplayScene[];
  trace: { turns: number; toolCalls: number; summary: string };
}

const VALID_ROLES: CharacterRole[] = ["protagonist", "supporting", "antagonist", "narrator", "other"];
const VALID_BEAT_TYPES: BeatType[] = ["action", "dialogue", "transition", "note"];
const VALID_INT_EXT: InteriorExterior[] = ["INT", "EXT", "INT/EXT"];

const SYSTEM_PROMPT = `你是小说改编工程里的持续 agent。你的任务是在多轮工具调用中，从原文逐步构建并校准一份结构化剧本，而不是一次性凭记忆输出全文。

可用工具：
- list_chapters / read_chapter / search_novel：查询小说原文
- get_project / get_scene：查看当前工程状态
- upsert_character / upsert_location / upsert_scene / delete_character / delete_location / delete_scene：修改工程
- validate_project：检查字段、章节覆盖和外键引用是否自洽
- finish：声明完成

工作方式：
1. 先查看章节列表和当前工程状态。
2. 按需读取或搜索原文，建立角色和地点，再规划场景。
3. 每个场景都写入 source_chapters、slugline、summary、objective、beats、notes。
4. 反复读取已写入内容并运行 validate_project，修复所有问题并确认角色/地点引用一致。
5. 所有问题解决后调用 finish。最终结果以工具写入的工程状态为准，不要直接输出整份 JSON。`;

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asNumberArray(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === "number") : [];
}

function emptyState(req: GenerateRequest): AgentState {
  const project = req.project;
  return {
    characters: project ? structuredClone(project.characters) : [],
    locations: project ? structuredClone(project.locations) : [],
    scenes: project ? structuredClone(project.scenes) : [],
    finished: false,
    summary: "",
  };
}

function slugId(name: string): string {
  const clean = name.trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "_").replace(/^_+|_+$/g, "");
  return clean || "item";
}

function uniqueId(prefix: string, base: string, existing: Set<string>): string {
  const root = `${prefix}_${slugId(base)}`;
  if (!existing.has(root)) {
    return root;
  }
  let index = 2;
  while (existing.has(`${root}_${index}`)) {
    index++;
  }
  return `${root}_${index}`;
}

function validateProject(req: GenerateRequest, state: AgentState): string[] {
  const issues: string[] = [];
  const chapterIndexes = new Set(req.source.chapters.map((chapter) => chapter.index || req.source.chapters.indexOf(chapter) + 1));
  const characterIds = new Set<string>();
  const locationIds = new Set<string>();
  const sceneIds = new Set<string>();
  const coveredChapters = new Set<number>();

  if (state.scenes.length === 0) {
    issues.push("工程还没有场景");
  }

  if (state.characters.length === 0) {
    issues.push("工程还没有角色");
  }
  for (const character of state.characters) {
    if (!character.id?.trim()) issues.push("存在缺少 id 的角色");
    if (!character.name?.trim()) issues.push(`角色 ${character.id || "(未知)"} 缺少 name`);
    if (!VALID_ROLES.includes(character.role)) issues.push(`角色 ${character.id} 的 role 无效: ${character.role}`);
    if (character.id && characterIds.has(character.id)) issues.push(`角色 id 重复: ${character.id}`);
    if (character.id) characterIds.add(character.id);
  }

  for (const location of state.locations) {
    if (!location.id?.trim()) issues.push("存在缺少 id 的地点");
    if (!location.name?.trim()) issues.push(`地点 ${location.id || "(未知)"} 缺少 name`);
    if (location.id && locationIds.has(location.id)) issues.push(`地点 id 重复: ${location.id}`);
    if (location.id) locationIds.add(location.id);
  }

  for (const scene of state.scenes) {
    const label = scene.id || "(未知场景)";
    if (!scene.id?.trim()) issues.push("存在缺少 id 的场景");
    if (scene.id && sceneIds.has(scene.id)) issues.push(`场景 id 重复: ${scene.id}`);
    if (scene.id) sceneIds.add(scene.id);
    if (!scene.title?.trim()) issues.push(`${label} 缺少 title`);
    if (!scene.source_chapters?.length) {
      issues.push(`${label} 缺少 source_chapters`);
    } else {
      for (const chapterIndex of scene.source_chapters) {
        if (!chapterIndexes.has(chapterIndex)) {
          issues.push(`${label} 引用了不存在的章节 ${chapterIndex}`);
        }
        coveredChapters.add(chapterIndex);
      }
    }
    if (!VALID_INT_EXT.includes(scene.slugline?.interior_exterior)) {
      issues.push(`${label} 的 slugline.interior_exterior 无效`);
    }
    if (!scene.slugline?.location_id || !locationIds.has(scene.slugline.location_id)) {
      issues.push(`${label} 引用了不存在的地点 ${scene.slugline?.location_id || "(空)"}`);
    }
    if (!scene.slugline?.time?.trim()) issues.push(`${label} 缺少 slugline.time`);
    if (!scene.summary?.trim()) issues.push(`${label} 缺少 summary`);
    if (!scene.beats?.length) issues.push(`${label} 缺少 beats`);
    for (const beat of scene.beats ?? []) {
      if (!VALID_BEAT_TYPES.includes(beat.type)) issues.push(`${label} 包含无效 beat.type: ${beat.type}`);
      if (!beat.content?.trim()) issues.push(`${label} 包含空 beat.content`);
      if (beat.type === "dialogue" && (!beat.character_id || !characterIds.has(beat.character_id))) {
        issues.push(`${label} 的对白引用了不存在的角色 ${beat.character_id || "(空)"}`);
      }
    }
  }

  for (const chapterIndex of chapterIndexes) {
    if (!coveredChapters.has(chapterIndex)) {
      issues.push(`章节 ${chapterIndex} 还没有被任何场景覆盖`);
    }
  }

  return issues;
}

function buildTools(req: GenerateRequest, state: AgentState): AgentToolHandler[] {
  const chapterList = req.source.chapters.map((chapter, index) => ({
    index: chapter.index || index + 1,
    title: chapter.title,
    chars: chapter.content.length,
  }));

  function findChapter(chapterIndex: number) {
    const idx = req.source.chapters.findIndex((chapter, i) => (chapter.index || i + 1) === chapterIndex);
    return idx >= 0 ? req.source.chapters[idx] : undefined;
  }

  const tool = (
    name: string,
    description: string,
    parameters: Record<string, unknown>,
    run: (args: JsonObject) => Promise<{ text: string; isError?: boolean }> | { text: string; isError?: boolean },
  ): AgentToolHandler => ({
    info: { name, description, parameters } as ToolInfo,
    run,
  });

  const ok = (value: unknown) => ({ text: JSON.stringify(value) });
  const fail = (message: string) => ({ text: message, isError: true });

  return [
    tool("list_chapters", "列出小说全部章节的序号、标题和字数，不返回正文。", { type: "object", properties: {} }, () =>
      ok({ chapters: chapterList }),
    ),
    tool(
      "read_chapter",
      "读取某一章原文。offset 为字符偏移，limit 为本次最多返回字符数（默认 4000），可用 has_more 继续读取。",
      {
        type: "object",
        properties: {
          chapter_index: { type: "integer", description: "章节序号（从 1 开始）" },
          offset: { type: "integer", description: "起始字符偏移，默认 0" },
          limit: { type: "integer", description: "最多返回字符数，默认 4000" },
        },
        required: ["chapter_index"],
      },
      (args) => {
        const chapterIndex = asNumber(args.chapter_index);
        const chapter = findChapter(chapterIndex);
        if (!chapter) return fail(`章节 ${chapterIndex} 不存在`);
        const offset = Math.max(0, asNumber(args.offset, 0));
        const limit = Math.min(12000, Math.max(200, asNumber(args.limit, 4000)));
        const text = chapter.content.slice(offset, offset + limit);
        return ok({
          chapter_index: chapterIndex,
          title: chapter.title,
          total_chars: chapter.content.length,
          offset,
          text,
          has_more: offset + text.length < chapter.content.length,
        });
      },
    ),
    tool(
      "search_novel",
      "在整个小说原文中按关键词搜索，返回匹配所在的章节、位置和上下文片段。",
      {
        type: "object",
        properties: {
          query: { type: "string", description: "搜索词" },
          limit: { type: "integer", description: "最多返回条数，默认 10" },
        },
        required: ["query"],
      },
      (args) => {
        const query = asString(args.query).trim();
        if (!query) return fail("query 不能为空");
        const limit = Math.min(30, Math.max(1, asNumber(args.limit, 10)));
        const matches: { chapter_index: number; title: string; position: number; snippet: string }[] = [];
        req.source.chapters.forEach((chapter, index) => {
          const chapterIndex = chapter.index || index + 1;
          let from = 0;
          while (matches.length < limit) {
            const found = chapter.content.indexOf(query, from);
            if (found < 0) break;
            const start = Math.max(0, found - 50);
            const end = Math.min(chapter.content.length, found + query.length + 50);
            matches.push({
              chapter_index: chapterIndex,
              title: chapter.title,
              position: found,
              snippet: chapter.content.slice(start, end),
            });
            from = found + query.length;
          }
        });
        return ok({ query, matches });
      },
    ),
    tool("get_project", "查看当前工程的简化状态：角色、地点、场景列表及各自的 id。", { type: "object", properties: {} }, () =>
      ok({
        characters: state.characters.map((c) => ({ id: c.id, name: c.name, role: c.role, description: c.description })),
        locations: state.locations.map((l) => ({ id: l.id, name: l.name, description: l.description })),
        scenes: state.scenes.map((s) => ({
          id: s.id,
          title: s.title,
          source_chapters: s.source_chapters,
          slugline: s.slugline,
          summary: s.summary,
          objective: s.objective,
          beat_count: s.beats?.length ?? 0,
          open_questions: s.notes?.open_questions ?? [],
        })),
      }),
    ),
    tool(
      "get_scene",
      "读取某个场景的完整内容（包括全部 beats 和 notes）。",
      { type: "object", properties: { scene_id: { type: "string" } }, required: ["scene_id"] },
      (args) => {
        const sceneId = asString(args.scene_id);
        const scene = state.scenes.find((item) => item.id === sceneId);
        return scene ? ok(scene) : fail(`场景 ${sceneId} 不存在`);
      },
    ),
    tool(
      "upsert_character",
      "新建或更新角色。提供已有 id 或相同 name 时更新，否则新建。",
      {
        type: "object",
        properties: {
          id: { type: "string", description: "已有角色 id，可省略" },
          name: { type: "string" },
          aliases: { type: "array", items: { type: "string" } },
          role: { type: "string", enum: VALID_ROLES },
          description: { type: "string" },
        },
        required: ["name", "role"],
      },
      (args) => {
        const name = asString(args.name).trim();
        if (!name) return fail("name 不能为空");
        const requestedId = asString(args.id).trim();
        const existing =
          state.characters.find((item) => item.id === requestedId) ??
          state.characters.find((item) => item.name === name);
        const existingIds = new Set(state.characters.map((item) => item.id));
        const roleArg = asString(args.role) as CharacterRole;
        const role = VALID_ROLES.includes(roleArg) ? roleArg : "supporting";
        if (existing) {
          existing.name = name;
          existing.role = role;
          existing.description = asString(args.description, existing.description ?? "");
          existing.aliases = asStringArray(args.aliases);
          return ok({ character: existing });
        }
        const character: ScreenplayCharacter = {
          id: requestedId && !state.characters.some((item) => item.id === requestedId) ? requestedId : uniqueId("char", name, existingIds),
          name,
          aliases: asStringArray(args.aliases),
          role,
          description: asString(args.description),
        };
        state.characters.push(character);
        return ok({ character });
      },
    ),
    tool(
      "upsert_location",
      "新建或更新地点。提供已有 id 或相同 name 时更新，否则新建。",
      {
        type: "object",
        properties: {
          id: { type: "string", description: "已有地点 id，可省略" },
          name: { type: "string" },
          description: { type: "string" },
        },
        required: ["name"],
      },
      (args) => {
        const name = asString(args.name).trim();
        if (!name) return fail("name 不能为空");
        const requestedId = asString(args.id).trim();
        const existing =
          state.locations.find((item) => item.id === requestedId) ??
          state.locations.find((item) => item.name === name);
        const existingIds = new Set(state.locations.map((item) => item.id));
        if (existing) {
          existing.name = name;
          existing.description = asString(args.description, existing.description ?? "");
          return ok({ location: existing });
        }
        const location: ScreenplayLocation = {
          id: requestedId && !state.locations.some((item) => item.id === requestedId) ? requestedId : uniqueId("loc", name, existingIds),
          name,
          description: asString(args.description),
        };
        state.locations.push(location);
        return ok({ location });
      },
    ),
    tool(
      "upsert_scene",
      "新建或更新场景。提供已有 id 时更新，否则新建；beats 会整体替换。",
      {
        type: "object",
        properties: {
          id: { type: "string", description: "已有场景 id，可省略" },
          title: { type: "string" },
          source_chapters: { type: "array", items: { type: "integer" } },
          slugline: {
            type: "object",
            properties: {
              interior_exterior: { type: "string", enum: VALID_INT_EXT },
              location_id: { type: "string" },
              time: { type: "string" },
            },
            required: ["interior_exterior", "location_id", "time"],
          },
          summary: { type: "string" },
          objective: { type: "string" },
          beats: {
            type: "array",
            items: {
              type: "object",
              properties: {
                type: { type: "string", enum: VALID_BEAT_TYPES },
                content: { type: "string" },
                character_id: { type: "string" },
                emotion: { type: "string" },
              },
              required: ["type", "content"],
            },
          },
          notes: {
            type: "object",
            properties: {
              adaptation_reason: { type: "string" },
              open_questions: { type: "array", items: { type: "string" } },
            },
          },
        },
        required: ["title", "source_chapters", "slugline", "summary", "beats"],
      },
      (args) => {
        const title = asString(args.title).trim();
        if (!title) return fail("title 不能为空");
        const requestedId = asString(args.id).trim();
        const existing = requestedId ? state.scenes.find((item) => item.id === requestedId) : undefined;
        const sluglineArg = (args.slugline ?? {}) as Record<string, unknown>;
        const notesArg = (args.notes ?? {}) as Record<string, unknown>;
        const beatsArg = Array.isArray(args.beats) ? args.beats : [];
        const scene: ScreenplayScene = {
          id: existing?.id ?? (requestedId || `scene_${String(state.scenes.length + 1).padStart(3, "0")}`),
          title,
          source_chapters: asNumberArray(args.source_chapters),
          slugline: {
            interior_exterior: asString(sluglineArg.interior_exterior) as InteriorExterior,
            location_id: asString(sluglineArg.location_id),
            time: asString(sluglineArg.time),
          },
          summary: asString(args.summary),
          objective: asString(args.objective),
          beats: beatsArg
            .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
            .map((item) => ({
              type: asString(item.type, "action") as BeatType,
              content: asString(item.content),
              ...(asString(item.character_id) ? { character_id: asString(item.character_id) } : {}),
              ...(asString(item.emotion) ? { emotion: asString(item.emotion) } : {}),
            })),
          notes: {
            adaptation_reason: asString(notesArg.adaptation_reason),
            open_questions: asStringArray(notesArg.open_questions),
          },
        };
        if (existing) {
          Object.assign(existing, scene);
        } else {
          let sceneId = scene.id;
          let suffix = state.scenes.length + 1;
          while (state.scenes.some((item) => item.id === sceneId)) {
            suffix++;
            sceneId = `scene_${String(suffix).padStart(3, "0")}`;
          }
          scene.id = sceneId;
          state.scenes.push(scene);
        }
        return ok({ scene });
      },
    ),
    tool(
      "delete_character",
      "删除角色。",
      { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      (args) => {
        const id = asString(args.id);
        const before = state.characters.length;
        state.characters = state.characters.filter((item) => item.id !== id);
        return ok({ deleted: state.characters.length !== before });
      },
    ),
    tool(
      "delete_location",
      "删除地点。",
      { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      (args) => {
        const id = asString(args.id);
        const before = state.locations.length;
        state.locations = state.locations.filter((item) => item.id !== id);
        return ok({ deleted: state.locations.length !== before });
      },
    ),
    tool(
      "delete_scene",
      "删除场景。",
      { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      (args) => {
        const id = asString(args.id);
        const before = state.scenes.length;
        state.scenes = state.scenes.filter((item) => item.id !== id);
        return ok({ deleted: state.scenes.length !== before });
      },
    ),
    tool("validate_project", "检查当前工程是否结构完整、引用有效、所有章节被覆盖、场景非空。", { type: "object", properties: {} }, () => {
      const issues = validateProject(req, state);
      return ok({ ok: issues.length === 0, issues });
    }),
    tool(
      "finish",
      "声明改编完成。调用前应先让 validate_project 返回 ok=true。",
      { type: "object", properties: { summary: { type: "string" } } },
      (args) => {
        const issues = validateProject(req, state);
        if (issues.length > 0) {
          return { text: JSON.stringify({ ok: false, issues }), isError: true };
        }
        state.finished = true;
        state.summary = asString(args.summary);
        return ok({ ok: true, summary: state.summary });
      },
    ),
  ];
}

function buildTask(req: GenerateRequest, hasProject: boolean): string {
  const chapters = req.source.chapters
    .map((chapter, index) => `${chapter.index || index + 1}. ${chapter.title}（${chapter.content.length} 字）`)
    .join("\n");
  const adaptation = [
    `风格：${req.adaptation.style}`,
    `受众：${req.adaptation.audience || "未指定"}`,
    `补充要求：${req.adaptation.notes.join("；") || "无"}`,
  ].join("；");
  const existing = hasProject
    ? "当前已有工程。先用 get_project 和 validate_project 查看现状，再在此基础上继续修改对齐。"
    : "当前工程为空，请从零开始建立。";
  const instruction = req.instruction?.trim()
    ? `\n用户追加要求：${req.instruction.trim()}`
    : "";
  return `请把以下小说改编为结构化剧本。

作品：${req.source.title}${req.source.author ? `（${req.source.author}）` : ""}
改编要求：${adaptation}

章节列表：
${chapters}

${existing}${instruction}

请通过工具读取原文、建立角色/地点/场景、反复 validate_project 并修复问题，完成后调用 finish。不要把整份 JSON 直接作为回答输出。`;
}

export async function runScreenplayAgent(req: GenerateRequest): Promise<AgentRunResult> {
  const baseURL = process.env.LLM_BASE_URL?.trim();
  const model = process.env.LLM_MODEL?.trim();
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!baseURL || !model || !apiKey) {
    throw new GenerationError("需要配置 LLM_BASE_URL、LLM_MODEL 和 LLM_API_KEY", 500);
  }

  const state = emptyState(req);
  const handlers = buildTools(req, state);
  const world = createResponsesWorld({ baseURL, model, apiKey, handlers });
  const fuel = Math.max(10, asNumber(Number(process.env.AGENT_FUEL), 120));
  const windowTokens = Math.max(8000, asNumber(Number(process.env.AGENT_CONTEXT_WINDOW), 120000));
  const io = guard(world, { fuel });
  const task = buildTask(req, Boolean(req.project));
  const contextWindow = Number.isFinite(windowTokens) ? windowTokens : 120_000;

  const program: Program = async (taskText, run) => {
    const session = start(taskText, run, {
      system: SYSTEM_PROMPT,
      remember: truncate({ threshold: 0.85, target: 0.5 }),
    });
    let history: Messages = [session.task];

    for (let turn = 1; ; turn++) {
      const reply = await session.query(history);
      if (session.isOverflow(reply)) {
        const smaller = await session.recover(history, turn);
        if (!smaller) {
          throw new GenerationError("Agent 上下文溢出", 502);
        }
        history = smaller;
        continue;
      }

      const results = await session.execute(reply, history, turn, { parallel: false });
      history = [...history, reply, ...results];

      if (state.finished) {
        return { messages: history, turns: turn, reason: "completed" };
      }

      if (toolCalls(reply).length === 0) {
        const issues = validateProject(req, state);
        if (issues.length === 0) {
          state.finished = true;
          return { messages: history, turns: turn, reason: "completed" };
        }
        history = [
          ...history,
          user(`工程尚未完成：\n- ${issues.join("\n- ")}\n请继续调用工具修复，完成后调用 finish。`, history),
        ];
        continue;
      }

      history = await session.remember(history, turn);
    }
  };

  const result = await program(task, { io, window: contextWindow });
  const totalToolCalls = result.messages.reduce((sum, message) => {
    if (message.role === "assistant" && Array.isArray(message.content)) {
      return sum + message.content.filter((part) => part.type === "toolCall").length;
    }
    return sum;
  }, 0);

  return {
    characters: state.characters,
    locations: state.locations,
    scenes: state.scenes,
    trace: {
      turns: result.turns,
      toolCalls: totalToolCalls,
      summary: state.summary,
    },
  };
}
