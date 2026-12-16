import { Converter } from "opencc-js/t2cn";

const simplify = Converter({ from: "tw", to: "cn" });

export function subjectType(raw: string) {
  const type = raw.trim();
  switch (simplify(type).toLowerCase()) {
    case "人物": case "角色": case "人名": case "人": case "person": case "character": return "人物";
    case "地点": case "地名": case "场所": case "place": case "location": return "地点";
    default: return type;
  }
}

export function subjectKey(type: string, name: string) {
  return JSON.stringify([subjectType(type), simplify(name.trim())]);
}
