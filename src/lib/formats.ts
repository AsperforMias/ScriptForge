import { parse, stringify as stringifyToml } from "smol-toml";
import type { ScreenplayDocument } from "../types/screenplay";

export function screenplayToToml(screenplay: ScreenplayDocument) {
  return stringifyToml(screenplay as unknown as Record<string, unknown>);
}

export function tomlToScreenplay(tomlText: string) {
  const parsed = parse(tomlText) as Partial<ScreenplayDocument>;
  if (
    !Array.isArray(parsed.entities) ||
    !Array.isArray(parsed.relations) ||
    !Array.isArray(parsed.scenes)
  ) {
    throw new Error("文本需要包含 entities、relations、scenes");
  }
  return parsed as ScreenplayDocument;
}
