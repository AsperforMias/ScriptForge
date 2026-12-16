import type { JsonObject } from "@earendil-works/pi-ai";
import { guard } from "agent-loop-dsl/src/core/run";
import type { LLMRequest, Messages, Program, ToolInfo } from "agent-loop-dsl/src/core/types";
import { toolCalls, user } from "agent-loop-dsl/src/lib/msg";
import { start } from "agent-loop-dsl/src/session";
import { truncate } from "agent-loop-dsl/src/steps/compaction/truncate";
import type { AgentStreamEvent, GenerateRequest, SourceChapterInput, TouchedTarget } from "@/types/api";
import type {
  BeatType,
  InteriorExterior,
  Properties,
  ScreenplayBeat,
  ScreenplayDocument,
  ScreenplayEntity,
  ScreenplayRelation,
  ScreenplayScene,
} from "@/types/screenplay";
import { GenerationError } from "./errors";
import { createResponsesWorld, type AgentToolHandler } from "./responses-world";

interface AgentState {
  rawText: string;
  chapters: SourceChapterInput[];
  entities: ScreenplayEntity[];
  relations: ScreenplayRelation[];
  scenes: ScreenplayScene[];
  finished: boolean;
  summary: string;
}

export interface AgentRunResult {
  chapters: SourceChapterInput[];
  entities: ScreenplayEntity[];
  relations: ScreenplayRelation[];
  scenes: ScreenplayScene[];
  trace: { turns: number; toolCalls: number; summary: string };
}

export interface AgentRunOptions {
  signal?: AbortSignal;
  onEvent?: (event: AgentStreamEvent) => void;
}

const VALID_BEAT_TYPES: BeatType[] = ["action", "dialogue", "transition", "note"];
const VALID_INT_EXT: InteriorExterior[] = ["INT", "EXT", "INT/EXT"];

const SYSTEM_PROMPT = `你是小说改编工程里的持续 agent。你的任务是在多轮工具调用中，从原文逐步构建并校准一份结构化剧本，而不是一次性凭记忆输出全文。

实体和属性不是固定的：
- 用 upsert_entity 创建任意类型、任意属性的实体（人物、地点、组织、道具、线索、事件、主题等）
- properties 是自由键值对象，可按需要决定字段
- 用 upsert_relation 在不同实体之间建立任意类型的关系，连接它们
- 场景通过 slugline.location_id 引用地点实体，对白 beat 通过 entity_id 引用说话者实体

可用工具：
- 导入整本原文时：read_manuscript / search_manuscript 查询原始文本，set_chapters 用字符偏移拆章节
- list_chapters / read_chapter / search_novel：查询已拆分章节
- get_project / get_scene：查看当前工程状态
- upsert_entity / delete_entity / upsert_relation / delete_relation：维护实体、属性与关系
- upsert_scene / delete_scene：维护场景与 beats
- validate_project：检查字段、章节覆盖、引用和关系是否自洽
- finish：声明完成

工作方式：
1. 先查看章节列表和当前工程状态。如果章节为空但存在导入原文，先读取或搜索原文，调用 set_chapters 按 start/end 字符偏移拆出至少 3 个章节，再使用章节工具。
2. 按需读取或搜索原文，逐步提取实体、属性与关系，再规划场景。
3. 每个场景都写入 source_chapters、slugline、summary、objective、beats、notes。
4. 反复运行 validate_project，查看实体、关系、场景引用并修复问题。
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

function asProperties(value: unknown): Properties {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return value as Properties;
}

function emptyState(req: GenerateRequest): AgentState {
  const project = req.project;
  const rawText = req.source.raw_text?.trim() ?? "";
  return {
    rawText,
    chapters: rawText
      ? []
      : req.source.chapters.map((chapter, index) => ({
          ...chapter,
          index: chapter.index || index + 1,
        })),
    entities: project ? structuredClone(project.entities) : [],
    relations: project ? structuredClone(project.relations) : [],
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

function validateProject(state: AgentState): string[] {
  const issues: string[] = [];
  const chapterIndexes = new Set(state.chapters.map((chapter) => chapter.index));
  const entityIds = new Set<string>();
  const relationIds = new Set<string>();
  const sceneIds = new Set<string>();
  const coveredChapters = new Set<number>();

  if (state.rawText && state.chapters.length === 0) {
    issues.push("导入的原文还没有拆分章节；请先调用 set_chapters");
  }
  if (state.chapters.length > 0 && state.chapters.length < 3) {
    issues.push("至少需要 3 个章节");
  }
  if (!state.rawText && state.chapters.length === 0) {
    issues.push("没有章节");
  }
  if (state.scenes.length === 0) {
    issues.push("工程还没有场景");
  }

  for (const entity of state.entities) {
    if (!entity.id?.trim()) issues.push("存在缺少 id 的实体");
    if (!entity.type?.trim()) issues.push(`实体 ${entity.id || "(未知)"} 缺少 type`);
    if (!entity.name?.trim()) issues.push(`实体 ${entity.id || "(未知)"} 缺少 name`);
    if (typeof entity.properties !== "object" || entity.properties === null || Array.isArray(entity.properties)) {
      issues.push(`实体 ${entity.id} 的 properties 必须是对象`);
    }
    if (entity.id && entityIds.has(entity.id)) issues.push(`实体 id 重复: ${entity.id}`);
    if (entity.id) entityIds.add(entity.id);
  }

  for (const relation of state.relations) {
    if (!relation.id?.trim()) issues.push("存在缺少 id 的关系");
    if (relation.id && relationIds.has(relation.id)) issues.push(`关系 id 重复: ${relation.id}`);
    if (relation.id) relationIds.add(relation.id);
    if (!relation.type?.trim()) issues.push(`关系 ${relation.id || "(未知)"} 缺少 type`);
    if (!relation.from || !entityIds.has(relation.from)) {
      issues.push(`关系 ${relation.id} 的 from 引用了不存在的实体 ${relation.from || "(空)"}`);
    }
    if (!relation.to || !entityIds.has(relation.to)) {
      issues.push(`关系 ${relation.id} 的 to 引用了不存在的实体 ${relation.to || "(空)"}`);
    }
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
    if (!scene.slugline?.location_id || !entityIds.has(scene.slugline.location_id)) {
      issues.push(`${label} 引用了不存在的地点实体 ${scene.slugline?.location_id || "(空)"}`);
    }
    if (!scene.slugline?.time?.trim()) issues.push(`${label} 缺少 slugline.time`);
    if (!scene.summary?.trim()) issues.push(`${label} 缺少 summary`);
    if (!scene.beats?.length) issues.push(`${label} 缺少 beats`);
    for (const beat of scene.beats ?? []) {
      if (!VALID_BEAT_TYPES.includes(beat.type)) issues.push(`${label} 包含无效 beat.type: ${beat.type}`);
      if (!beat.content?.trim()) issues.push(`${label} 包含空 beat.content`);
      if (beat.type === "dialogue" && (!beat.entity_id || !entityIds.has(beat.entity_id))) {
        issues.push(`${label} 的对白引用了不存在的实体 ${beat.entity_id || "(空)"}`);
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

function buildTools(state: AgentState): AgentToolHandler[] {
  function chapterList() {
    return state.chapters.map((chapter) => ({
      index: chapter.index,
      title: chapter.title,
      chars: chapter.content.length,
    }));
  }

  function findChapter(chapterIndex: number) {
    return state.chapters.find((chapter) => chapter.index === chapterIndex);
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

  const manuscriptTools: AgentToolHandler[] = state.rawText
    ? [
        tool(
          "read_manuscript",
          "读取导入的整本原文。offset 为字符偏移，limit 为本次最多返回字符数（默认 4000），可用 has_more 继续读取。",
          {
            type: "object",
            properties: {
              offset: { type: "integer", description: "起始字符偏移，默认 0" },
              limit: { type: "integer", description: "最多返回字符数，默认 4000" },
            },
          },
          (args) => {
            const offset = Math.max(0, asNumber(args.offset, 0));
            const limit = Math.min(12000, Math.max(200, asNumber(args.limit, 4000)));
            const text = state.rawText.slice(offset, offset + limit);
            return ok({
              total_chars: state.rawText.length,
              offset,
              text,
              has_more: offset + text.length < state.rawText.length,
            });
          },
        ),
        tool(
          "search_manuscript",
          "在导入的整本原文中按关键词搜索，返回字符位置、行号和上下文片段。",
          {
            type: "object",
            properties: {
              query: { type: "string", description: "搜索词" },
              limit: { type: "integer", description: "最多返回条数，默认 10" },
            },
            required: ["query"],
          },
          (args) => {
            const query = asString(args.query);
            if (!query) return fail("query 不能为空");
            const limit = Math.min(30, Math.max(1, asNumber(args.limit, 10)));
            const matches: { position: number; line: number; snippet: string }[] = [];
            let from = 0;
            while (matches.length < limit) {
              const found = state.rawText.indexOf(query, from);
              if (found < 0) break;
              const start = Math.max(0, found - 60);
              const end = Math.min(state.rawText.length, found + query.length + 60);
              matches.push({
                position: found,
                line: state.rawText.slice(0, found).split("\n").length,
                snippet: state.rawText.slice(start, end),
              });
              from = found + query.length;
            }
            return ok({ query, total_chars: state.rawText.length, matches });
          },
        ),
        tool(
          "set_chapters",
          "用字符偏移把导入原文拆分成至少 3 个章节。start/end 为原文字符区间（左闭右开），必须按顺序且不能重叠。",
          {
            type: "object",
            properties: {
              chapters: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    start: { type: "integer" },
                    end: { type: "integer" },
                  },
                  required: ["title", "start", "end"],
                },
              },
            },
            required: ["chapters"],
          },
          (args) => {
            const items = Array.isArray(args.chapters) ? args.chapters : [];
            if (items.length < 3) {
              return fail("至少需要拆分出 3 个章节");
            }
            const issues: string[] = [];
            const chapters: SourceChapterInput[] = [];
            let previousEnd = 0;
            items.forEach((item, idx) => {
              if (typeof item !== "object" || item === null || Array.isArray(item)) {
                issues.push(`章节 ${idx + 1} 格式无效`);
                return;
              }
              const record = item as Record<string, unknown>;
              const title = asString(record.title).trim() || `第${idx + 1}章`;
              const start = asNumber(record.start, -1);
              const end = asNumber(record.end, -1);
              if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > state.rawText.length) {
                issues.push(`章节 ${idx + 1} 的 start/end 超出原文范围或无效`);
                return;
              }
              if (start < previousEnd) {
                issues.push(`章节 ${idx + 1} 与前面章节重叠`);
              }
              const content = state.rawText.slice(start, end).trim();
              if (!content) {
                issues.push(`章节 ${idx + 1} 内容为空`);
              }
              chapters.push({ index: idx + 1, title, content });
              previousEnd = end;
            });
            if (issues.length > 0) {
              return { text: JSON.stringify({ ok: false, issues }), isError: true };
            }
            state.chapters = chapters;
            return ok({
              ok: true,
              chapters: chapters.map((chapter) => ({
                index: chapter.index,
                title: chapter.title,
                chars: chapter.content.length,
              })),
            });
          },
        ),
      ]
    : [];

  return [
    ...manuscriptTools,
    tool("list_chapters", "列出小说全部章节的序号、标题和字数，不返回正文。", { type: "object", properties: {} }, () =>
      ok({
        chapters: chapterList(),
        ...(state.rawText && state.chapters.length === 0 ? { raw_text_chars: state.rawText.length } : {}),
      }),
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
        if (!chapter) {
          return fail(
            state.rawText && state.chapters.length === 0
              ? "还没有拆分章节，请先调用 set_chapters"
              : `章节 ${chapterIndex} 不存在`,
          );
        }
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
        if (state.rawText && state.chapters.length === 0) {
          return fail("还没有拆分章节，请先调用 set_chapters 或改用 search_manuscript");
        }
        const limit = Math.min(30, Math.max(1, asNumber(args.limit, 10)));
        const matches: { chapter_index: number; title: string; position: number; snippet: string }[] = [];
        state.chapters.forEach((chapter) => {
          let from = 0;
          while (matches.length < limit) {
            const found = chapter.content.indexOf(query, from);
            if (found < 0) break;
            const start = Math.max(0, found - 50);
            const end = Math.min(chapter.content.length, found + query.length + 50);
            matches.push({
              chapter_index: chapter.index,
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
    tool("get_project", "查看当前工程的实体、关系、属性、场景摘要及各自 id。", { type: "object", properties: {} }, () =>
      ok({
        entities: state.entities,
        relations: state.relations,
        scenes: state.scenes.map((scene) => ({
          id: scene.id,
          title: scene.title,
          source_chapters: scene.source_chapters,
          slugline: scene.slugline,
          summary: scene.summary,
          objective: scene.objective,
          beat_count: scene.beats?.length ?? 0,
          open_questions: scene.notes?.open_questions ?? [],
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
      "upsert_entity",
      "新建或更新任意类型的实体。type 可自由定义（character/location/organization/prop/event 等），properties 是自由属性对象。提供已有 id 或相同 type+name 时更新并合并属性，否则新建。",
      {
        type: "object",
        properties: {
          id: { type: "string", description: "已有实体 id，可省略" },
          type: { type: "string", description: "实体类型" },
          name: { type: "string", description: "实体名称" },
          properties: { type: "object", description: "任意属性键值对", additionalProperties: true },
        },
        required: ["type", "name"],
      },
      (args) => {
        const type = asString(args.type).trim();
        const name = asString(args.name).trim();
        if (!type) return fail("type 不能为空");
        if (!name) return fail("name 不能为空");
        const requestedId = asString(args.id).trim();
        const existing =
          state.entities.find((item) => item.id === requestedId) ??
          state.entities.find((item) => item.type === type && item.name === name);
        const existingIds = new Set(state.entities.map((item) => item.id));
        const incomingProperties = asProperties(args.properties);
        if (existing) {
          existing.type = type;
          existing.name = name;
          existing.properties = { ...existing.properties, ...incomingProperties };
          return ok({ entity: existing });
        }
        const entity: ScreenplayEntity = {
          id:
            requestedId && !state.entities.some((item) => item.id === requestedId)
              ? requestedId
              : uniqueId("ent", name, existingIds),
          type,
          name,
          properties: incomingProperties,
        };
        state.entities.push(entity);
        return ok({ entity });
      },
    ),
    tool(
      "delete_entity",
      "删除实体，同时移除与该实体关联的关系。",
      { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      (args) => {
        const id = asString(args.id);
        const before = state.entities.length;
        state.entities = state.entities.filter((item) => item.id !== id);
        const relationsBefore = state.relations.length;
        state.relations = state.relations.filter((item) => item.from !== id && item.to !== id);
        return ok({
          deleted: state.entities.length !== before,
          removed_relations: relationsBefore - state.relations.length,
        });
      },
    ),
    tool(
      "upsert_relation",
      "在两个实体之间建立或更新任意类型的关系。from/to 为实体 id，type 自由定义（如 belongs_to / knows / located_at），properties 可选。",
      {
        type: "object",
        properties: {
          id: { type: "string", description: "已有关系 id，可省略" },
          from: { type: "string", description: "起点实体 id" },
          type: { type: "string", description: "关系类型" },
          to: { type: "string", description: "终点实体 id" },
          properties: { type: "object", description: "任意属性键值对", additionalProperties: true },
        },
        required: ["from", "type", "to"],
      },
      (args) => {
        const from = asString(args.from);
        const type = asString(args.type).trim();
        const to = asString(args.to);
        if (!from || !type || !to) return fail("from、type、to 不能为空");
        if (!state.entities.some((item) => item.id === from)) return fail(`from 引用了不存在的实体 ${from}`);
        if (!state.entities.some((item) => item.id === to)) return fail(`to 引用了不存在的实体 ${to}`);
        const requestedId = asString(args.id).trim();
        const existing =
          state.relations.find((item) => item.id === requestedId) ??
          state.relations.find((item) => item.from === from && item.type === type && item.to === to);
        const incomingProperties = asProperties(args.properties);
        if (existing) {
          existing.from = from;
          existing.type = type;
          existing.to = to;
          existing.properties = { ...(existing.properties ?? {}), ...incomingProperties };
          return ok({ relation: existing });
        }
        const existingIds = new Set(state.relations.map((item) => item.id));
        const relation: ScreenplayRelation = {
          id:
            requestedId && !state.relations.some((item) => item.id === requestedId)
              ? requestedId
              : uniqueId("rel", type, existingIds),
          from,
          type,
          to,
          ...(Object.keys(incomingProperties).length > 0 ? { properties: incomingProperties } : {}),
        };
        state.relations.push(relation);
        return ok({ relation });
      },
    ),
    tool(
      "delete_relation",
      "删除关系。",
      { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      (args) => {
        const id = asString(args.id);
        const before = state.relations.length;
        state.relations = state.relations.filter((item) => item.id !== id);
        return ok({ deleted: state.relations.length !== before });
      },
    ),
    tool(
      "upsert_scene",
      "新建或更新场景。提供已有 id 时更新，否则新建；beats 会整体替换。slugline.location_id 与对白 entity_id 必须引用已存在的实体 id。",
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
                entity_id: { type: "string" },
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
        const sluglineArg = asProperties(args.slugline);
        const notesArg = asProperties(args.notes);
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
              ...(asString(item.entity_id) ? { entity_id: asString(item.entity_id) } : {}),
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
    tool("validate_project", "检查章节、实体、属性、关系与场景引用是否自洽。", { type: "object", properties: {} }, () => {
      const issues = validateProject(state);
      return ok({ ok: issues.length === 0, issues });
    }),
    tool(
      "finish",
      "声明改编完成。调用前应先让 validate_project 返回 ok=true。",
      { type: "object", properties: { summary: { type: "string" } } },
      (args) => {
        const issues = validateProject(state);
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

function buildTask(req: GenerateRequest, hasProject: boolean, state: AgentState): string {
  const chapters = state.chapters.length
    ? state.chapters
        .map((chapter) => `${chapter.index}. ${chapter.title}（${chapter.content.length} 字）`)
        .join("\n")
    : "（尚未拆分章节）";
  const manuscript = state.rawText
    ? `导入的整本原文：${state.rawText.length} 字符。请先使用 read_manuscript / search_manuscript 查看原始文本，再用 set_chapters 以 start/end 字符偏移拆分成至少 3 个章节。`
    : "";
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

${manuscript ? `${manuscript}\n` : ""}章节列表：
${chapters}

${existing}${instruction}

实体类型和属性由你根据原文自行决定；用 upsert_entity / upsert_relation 建立自洽的实体、属性与关系，再通过工具完成拆章、场景与 beats，反复 validate_project 并修复问题，完成后调用 finish。不要把整份 JSON 直接作为回答输出。`;
}

const MUTATING_TOOLS: Record<string, TouchedTarget["kind"]> = {
  set_chapters: "chapter",
  upsert_entity: "entity",
  delete_entity: "entity",
  upsert_relation: "relation",
  delete_relation: "relation",
  upsert_scene: "scene",
  delete_scene: "scene",
};

function describeToolCall(name: string, args: JsonObject): { label: string; detail?: string } {
  switch (name) {
    case "read_manuscript":
      return { label: "阅读原文", detail: `偏移 ${asNumber(args.offset, 0)}` };
    case "search_manuscript":
      return { label: "检索原文", detail: asString(args.query) || undefined };
    case "set_chapters": {
      const count = Array.isArray(args.chapters) ? args.chapters.length : 0;
      return { label: "拆分章节", detail: count > 0 ? `${count} 章` : undefined };
    }
    case "list_chapters":
      return { label: "查看章节目录" };
    case "read_chapter":
      return { label: `阅读第 ${asNumber(args.chapter_index, 1)} 章` };
    case "search_novel":
      return { label: "搜索章节", detail: asString(args.query) || undefined };
    case "get_project":
      return { label: "检查工程状态" };
    case "get_scene":
      return { label: "查看场景", detail: asString(args.id) || undefined };
    case "upsert_entity":
      return {
        label: "更新实体",
        detail: [asString(args.type), asString(args.name)].filter(Boolean).join(" · ") || undefined,
      };
    case "delete_entity":
      return { label: "删除实体", detail: asString(args.id) || undefined };
    case "upsert_relation":
      return {
        label: "连接关系",
        detail: asString(args.type) || undefined,
      };
    case "delete_relation":
      return { label: "删除关系", detail: asString(args.id) || undefined };
    case "upsert_scene":
      return { label: "编写场景", detail: asString(args.title) || undefined };
    case "delete_scene":
      return { label: "删除场景", detail: asString(args.id) || undefined };
    case "validate_project":
      return { label: "校验一致性" };
    case "finish":
      return { label: "收束交付", detail: asString(args.summary) || undefined };
    default:
      return { label: name };
  }
}

function summarizeToolResult(name: string, text: string, isError: boolean): { detail?: string; id?: string } {
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (isError) {
      if (Array.isArray(parsed.issues)) {
        return { detail: `尚有 ${parsed.issues.length} 项待修复` };
      }
      if (typeof parsed.error === "string") {
        return { detail: parsed.error };
      }
      return { detail: text.slice(0, 80) };
    }
    if (name === "set_chapters" && Array.isArray(parsed.chapters)) {
      return { detail: `已拆分 ${parsed.chapters.length} 章` };
    }
    if (name === "upsert_entity" && parsed.entity && typeof parsed.entity === "object") {
      const entity = parsed.entity as { id?: string; name?: string; type?: string };
      return { detail: [entity.type, entity.name].filter(Boolean).join(" · "), id: entity.id };
    }
    if (name === "upsert_relation" && parsed.relation && typeof parsed.relation === "object") {
      const rel = parsed.relation as { id?: string; type?: string };
      return { detail: rel.type, id: rel.id };
    }
    if (name === "upsert_scene" && parsed.scene && typeof parsed.scene === "object") {
      const scene = parsed.scene as { id?: string; title?: string };
      return { detail: scene.title, id: scene.id };
    }
    if (name === "validate_project") {
      const issues = Array.isArray(parsed.issues) ? parsed.issues : [];
      return { detail: issues.length === 0 ? "全部通过" : `${issues.length} 项待调整` };
    }
    if (name === "finish" && typeof parsed.summary === "string") {
      return { detail: parsed.summary };
    }
  } catch {
    if (isError) {
      return { detail: text.slice(0, 80) };
    }
  }
  return {};
}

export function buildScreenplayDocument(
  req: GenerateRequest,
  draft: Pick<ScreenplayDocument, "entities" | "relations" | "scenes"> & {
    chapters: SourceChapterInput[];
  },
): ScreenplayDocument {
  const chapters = draft.chapters.length > 0 ? draft.chapters : req.source.chapters;
  return {
    version: "1.0",
    source: {
      title: req.source.title,
      author: req.source.author || undefined,
      language: "zh-CN",
      chapter_count: chapters.length,
      chapters: chapters.map((chapter, index) => ({
        index: index + 1,
        title: chapter.title,
      })),
    },
    adaptation: {
      style: req.adaptation.style,
      audience: req.adaptation.audience || undefined,
      notes: req.adaptation.notes,
    },
    entities: structuredClone(draft.entities),
    relations: structuredClone(draft.relations),
    scenes: structuredClone(draft.scenes),
  };
}

export async function runScreenplayAgent(
  req: GenerateRequest,
  options: AgentRunOptions = {},
): Promise<AgentRunResult> {
  const baseURL = (process.env.OPENAI_BASE_URL ?? process.env.LLM_BASE_URL)?.trim();
  const model = (process.env.OPENAI_MODEL ?? process.env.LLM_MODEL)?.trim();
  const apiKey = (process.env.OPENAI_API_KEY ?? process.env.LLM_API_KEY)?.trim();
  if (!baseURL || !model || !apiKey) {
    throw new GenerationError("需要配置 OPENAI_BASE_URL、OPENAI_MODEL 和 OPENAI_API_KEY", 500);
  }

  const state = emptyState(req);
  const handlers = buildTools(state);
  let currentTurn = 1;
  const emit = options.onEvent;

  const world = createResponsesWorld({
    baseURL,
    model,
    apiKey,
    handlers,
    onToolStart(call) {
      const { label, detail } = describeToolCall(call.name, call.arguments);
      emit?.({ type: "tool_start", id: call.id, turn: currentTurn, name: call.name, label, detail });
    },
    onToolEnd(call, res) {
      const { label } = describeToolCall(call.name, call.arguments);
      const summary = summarizeToolResult(call.name, res.text, res.isError);
      emit?.({
        type: "tool_end",
        id: call.id,
        turn: currentTurn,
        name: call.name,
        label,
        ok: !res.isError,
        detail: summary.detail,
      });
      const touchedKind = MUTATING_TOOLS[call.name];
      if (!res.isError && touchedKind && emit) {
        emit({
          type: "state",
          screenplay: buildScreenplayDocument(req, state),
          touched: { kind: touchedKind, id: summary.id },
        });
      }
    },
  });

  const fuel = Math.max(10, asNumber(Number(process.env.AGENT_FUEL), 200));
  const windowTokens = Math.max(8000, asNumber(Number(process.env.AGENT_CONTEXT_WINDOW), 120000));
  const io = guard(world, { fuel });
  const task = buildTask(req, Boolean(req.project), state);
  const contextWindow = Number.isFinite(windowTokens) ? windowTokens : 120_000;

  const program: Program = async (taskText, run) => {
    const session = start(taskText, run, {
      system: SYSTEM_PROMPT,
      remember: truncate({ threshold: 0.85, target: 0.5 }),
    });
    let history: Messages = [session.task];

    for (let turn = 1; ; turn++) {
      if (run.signal?.aborted) {
        throw new GenerationError("已停止生成", 499);
      }
      currentTurn = turn;
      emit?.({ type: "turn", turn });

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
        const issues = validateProject(state);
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

  const result = await program(task, { io, window: contextWindow, signal: options.signal });
  const totalToolCalls = result.messages.reduce((sum, message) => {
    if (message.role === "assistant" && Array.isArray(message.content)) {
      return sum + message.content.filter((part) => part.type === "toolCall").length;
    }
    return sum;
  }, 0);

  return {
    chapters: state.chapters,
    entities: state.entities,
    relations: state.relations,
    scenes: state.scenes,
    trace: {
      turns: result.turns,
      toolCalls: totalToolCalls,
      summary: state.summary,
    },
  };
}
