import type { GenerateRequest } from "../../types/api";
import type { WorkspaceFormValues } from "./form";
import { parseNotes } from "./form";

export function mapDraftToGenerateRequest(draft: WorkspaceFormValues): GenerateRequest {
  return {
    source: {
      title: draft.title,
      author: draft.author,
      chapters: draft.chapters.map((chapter, index) => ({
        index: index + 1,
        title: chapter.title,
        content: chapter.content,
      })),
    },
    adaptation: {
      style: draft.style,
      audience: draft.audience,
      notes: parseNotes(draft.notesText),
    },
  };
}
