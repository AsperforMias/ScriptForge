import type { GenerateRequest } from "../../types/api";
import type { Manuscript } from "../../lib/manuscript";
import type { WorkspaceFormValues } from "./form";

export function mapDraftToGenerateRequest(draft: WorkspaceFormValues, book: Manuscript): GenerateRequest {
  return {
    source: {
      title: draft.title.trim() || book.title || "未命名作品",
      author: draft.author.trim() || book.author,
      chapters: book.indexed ? book.chapters : [],
      raw_text: book.indexed ? undefined : book.chapters[0]?.content,
    },
    adaptation: {
      style: draft.style.trim() || "标准剧本",
      audience: draft.audience.trim(),
      notes: draft.notesText.split(/\r?\n/).map((note) => note.trim()).filter(Boolean),
    },
  };
}
