import { parse, stringify as stringifyToml } from "smol-toml";
import type { ScreenplayDocument } from "../types/screenplay";

export function screenplayToToml(screenplay: ScreenplayDocument) {
  return stringifyToml(screenplay as unknown as Record<string, unknown>);
}

export function tomlToScreenplay(tomlText: string) {
  const parsed = parse(tomlText) as Partial<ScreenplayDocument>;
  if (!Array.isArray(parsed.characters) || !Array.isArray(parsed.locations) || !Array.isArray(parsed.scenes)) {
    throw new Error("TOML 需要包含 characters、locations、scenes");
  }
  return parsed as ScreenplayDocument;
}

export function screenplayToJson(screenplay: ScreenplayDocument) {
  return JSON.stringify(screenplay, null, 2);
}
