import { parse, stringify as stringifyToml } from "smol-toml";
import type { ScreenplayDocument } from "../types/screenplay";

export function screenplayToToml(screenplay: ScreenplayDocument) {
  return stringifyToml(screenplay as unknown as Record<string, unknown>);
}

export function tomlToScreenplay(tomlText: string) {
  return parse(tomlText) as unknown as ScreenplayDocument;
}
