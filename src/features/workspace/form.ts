import type { ScreenplayDocument } from "../../types/screenplay";

export function draftFromScript(doc: ScreenplayDocument, rawText = ""): WorkspaceFormValues {
  return { rawText, title: doc.source.title, author: doc.source.author ?? "", style: doc.adaptation.style,
    audience: doc.adaptation.audience ?? "", notesText: doc.adaptation.notes?.join("\n") ?? "" };
}

export interface WorkspaceFormValues {
  title: string;
  author: string;
  style: string;
  audience: string;
  notesText: string;
  rawText: string;
}

export const blankWorkspaceFormValues: WorkspaceFormValues = {
  title: "",
  author: "",
  style: "",
  audience: "",
  notesText: "",
  rawText: "",
};
