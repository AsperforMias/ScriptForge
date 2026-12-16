import type { GenerateRequest } from "../../types/api";
import type { WorkspaceFormValues } from "./form";
import { parseNotes } from "./form";

export function mapDraftToGenerateRequest(draft: WorkspaceFormValues): GenerateRequest {
  const rawText = draft.rawText?.trim() ?? "";
  return {
    source: {
      title: draft.title.trim() || "未命名作品",
      author: draft.author.trim(),
      chapters: rawText
        ? []
        : draft.chapters.map((chapter, index) => ({
            index: index + 1,
            title: chapter.title,
            content: chapter.content,
          })),
      ...(rawText ? { raw_text: rawText } : {}),
    },
    adaptation: {
      style: draft.style.trim() || "标准剧本",
      audience: draft.audience.trim(),
      notes: parseNotes(draft.notesText),
    },
  };
}
