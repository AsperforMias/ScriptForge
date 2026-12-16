import type { CharacterRole, InteriorExterior } from "../types/screenplay";

const characterRoleLabels: Record<CharacterRole, string> = {
  protagonist: "主角",
  supporting: "配角",
  antagonist: "对立角色",
  narrator: "叙述视角",
  other: "其他人物",
};

const interiorExteriorLabels: Record<InteriorExterior, string> = {
  INT: "室内",
  EXT: "室外",
  "INT/EXT": "室内外",
};

const sceneTimeLabels: Record<string, string> = {
  DAY: "白天",
  NIGHT: "夜晚",
  MORNING: "清晨",
  NOON: "中午",
  AFTERNOON: "下午",
  EVENING: "傍晚",
  DUSK: "黄昏",
  DAWN: "黎明",
  LATE_NIGHT: "深夜",
  UNKNOWN: "时间未明",
};

export function formatCharacterRole(role: CharacterRole) {
  return characterRoleLabels[role] ?? "人物";
}

export function formatInteriorExterior(value: InteriorExterior) {
  return interiorExteriorLabels[value] ?? "场景";
}

export function formatSceneTime(value: string) {
  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return "时间待补充";
  }
  return sceneTimeLabels[normalized] ?? value;
}

export function formatLocationDescription(description?: string) {
  return description?.trim() || "等待补充地点说明";
}

export function formatCharacterDescription(description?: string) {
  return description?.trim() || "";
}

export function getErrorMessage(error: unknown) {
  if (!error) {
    return "";
  }
  if (typeof error === "string") {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "请求失败，请稍后再试。";
}
