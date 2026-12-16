export interface WorkspaceChapterDraft {
  title: string;
  content: string;
}

export interface WorkspaceFormValues {
  title: string;
  author: string;
  style: string;
  audience: string;
  notesText: string;
  rawText?: string;
  chapters: WorkspaceChapterDraft[];
}

export function createEmptyChapterDraft(index: number): WorkspaceChapterDraft {
  return {
    title: `第${index}章`,
    content: "",
  };
}

export const blankWorkspaceFormValues: WorkspaceFormValues = {
  title: "",
  author: "",
  style: "",
  audience: "",
  notesText: "",
  chapters: [createEmptyChapterDraft(1), createEmptyChapterDraft(2), createEmptyChapterDraft(3)],
};

export function cloneWorkspaceFormValues(values: WorkspaceFormValues): WorkspaceFormValues {
  return {
    ...values,
    chapters: values.chapters.map((chapter) => ({ ...chapter })),
  };
}

export function parseNotes(notesText: string) {
  return notesText
    .split(/\r?\n|,/)
    .map((note) => note.trim())
    .filter(Boolean);
}
