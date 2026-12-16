import { parse, stringify as stringifyToml } from "smol-toml";
import type { ScreenplayDocument } from "../types/screenplay";

// TOML has no null. Escape literal @ prefixes only in documents declaring this convention.
function mapValues(value: unknown, direction: "encode" | "decode"): unknown {
  if (direction === "encode" && value === null) return "@null";
  if (typeof value === "string") {
    if (direction === "encode") return value.startsWith("@") ? `@${value}` : value;
    if (value === "@null") return null;
    return value.startsWith("@@") ? value.slice(1) : value;
  }
  if (Array.isArray(value)) return value.map(item => mapValues(item, direction));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)
      .map(([key, item]) => [key, mapValues(item, direction)]));
  }
  return value;
}

export function screenplayToToml(screenplay: ScreenplayDocument) {
  const document = mapValues(screenplay, "encode") as Record<string, unknown>;
  return stringifyToml({ null_encoding: "@null", ...document });
}

export function tomlToScreenplay(tomlText: string) {
  const { null_encoding, ...document } = parse(tomlText);
  const parsed = (null_encoding === "@null" ? mapValues(document, "decode") : document) as Partial<ScreenplayDocument>;
  if (typeof parsed.source?.title !== "string" || !Array.isArray(parsed.source.chapters) ||
      typeof parsed.adaptation?.style !== "string" || !Array.isArray(parsed.entities) ||
      !Array.isArray(parsed.relations) || !Array.isArray(parsed.scenes)) {
    throw new Error("剧本缺少原作信息、改编设定或剧本数据。");
  }
  if (parsed.scenes.some(scene => !scene?.slugline || !Array.isArray(scene.source_chapters) || !Array.isArray(scene.beats)) ||
      parsed.entities.some(entity => typeof entity?.type !== "string" || typeof entity.name !== "string")) {
    throw new Error("请检查场景、人物或地点的格式。");
  }
  return parsed as ScreenplayDocument;
}
