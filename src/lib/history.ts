import type { GenerateRequest, Revision } from "../types/api";

type Conversation = NonNullable<GenerateRequest["context"]>["conversation"][number];
export type HistoryItem = Conversation | Revision;

export function historyMatch(item: HistoryItem, query: string) {
  if (!query) return true;
  const match = (text?: string) => text?.toLowerCase().includes(query);
  if (item.time && match(new Date(item.time).toLocaleString("zh-CN"))) return true;
  if ("changes" in item) {
    return match(item.title) || match(item.author === "user" ? "我 手动 用户" : "助手 AI") ||
      item.changes.some(change => match(change.path) || match(change.before) || match(change.after));
  }
  return match(item.request) || match(item.scope) || match(item.reply) || match(item.excerpt) || match(item.replacement) ||
    item.actions?.some(action => match(action.desc) || match(action.detail));
}
