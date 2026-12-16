"use client";

import { useEffect, useState } from "react";
import { BackgroundPattern } from "@appica/ui-react/background-pattern";
import { Robot } from "@appica/icons-react";
import {
  blankWorkspaceFormValues,
  cloneWorkspaceFormValues,
  createEmptyChapterDraft,
  defaultWorkspaceFormValues,
  findMatchingWorkspaceSamplePresetId,
  type WorkspaceFormValues,
  type WorkspaceSamplePresetId,
  workspaceSamplePresets,
} from "../features/workspace/form";
import { mapDraftToGenerateRequest } from "../features/workspace/mapper";
import { downloadTextFile } from "../lib/download";
import { getErrorMessage } from "../lib/format";
import { screenplayToToml, tomlToScreenplay } from "../lib/formats";
import { generateScreenplay } from "../lib/http";
import type { ScreenplayDocument } from "../types/screenplay";
import { NovelPanel } from "./novel-panel";
import { ResultPanel, type Notice } from "./result-panel";

const STORAGE_KEY = "scriptforge:workspace:v3";

interface StoredWorkspace {
  draft: WorkspaceFormValues;
  originalToml: string;
  tomlText: string;
}

function loadStoredWorkspace(): StoredWorkspace | null {
  if (typeof window === "undefined") {
    return null;
  }
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredWorkspace> | null;
    if (!parsed || typeof parsed !== "object" || !parsed.draft || !Array.isArray(parsed.draft.chapters)) {
      return null;
    }
    const base = cloneWorkspaceFormValues(defaultWorkspaceFormValues);
    const rawDraft = parsed.draft as Partial<WorkspaceFormValues>;
    const rawChapters = Array.isArray(rawDraft.chapters) ? rawDraft.chapters : [];
    const draft: WorkspaceFormValues = {
      title: typeof rawDraft.title === "string" ? rawDraft.title : base.title,
      author: typeof rawDraft.author === "string" ? rawDraft.author : base.author,
      style: typeof rawDraft.style === "string" ? rawDraft.style : base.style,
      audience: typeof rawDraft.audience === "string" ? rawDraft.audience : base.audience,
      notesText: typeof rawDraft.notesText === "string" ? rawDraft.notesText : base.notesText,
      rawText: typeof rawDraft.rawText === "string" ? rawDraft.rawText : undefined,
      chapters: rawChapters.map((chapter) => ({
        title: typeof chapter?.title === "string" ? chapter.title : "",
        content: typeof chapter?.content === "string" ? chapter.content : "",
      })),
    };
    return {
      draft,
      originalToml: typeof parsed.originalToml === "string" ? parsed.originalToml : "",
      tomlText: typeof parsed.tomlText === "string" ? parsed.tomlText : "",
    };
  } catch {
    return null;
  }
}

function hasSourceContent(draft: WorkspaceFormValues) {
  if (draft.rawText?.trim()) {
    return true;
  }
  return (
    draft.chapters.filter((chapter) => chapter.title.trim().length > 0 && chapter.content.trim().length > 0)
      .length >= 3
  );
}

export function Workspace() {
  const [draft, setDraft] = useState<WorkspaceFormValues>(() =>
    cloneWorkspaceFormValues(defaultWorkspaceFormValues),
  );
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved">("idle");
  const [screenplay, setScreenplay] = useState<ScreenplayDocument | null>(null);
  const [originalToml, setOriginalToml] = useState("");
  const [tomlText, setTomlText] = useState("");
  const [tomlError, setTomlError] = useState("");
  const [instruction, setInstruction] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [runKind, setRunKind] = useState<"generate" | "continue" | null>(null);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const stored = loadStoredWorkspace();
    if (stored) {
      setDraft(stored.draft);
      setOriginalToml(stored.originalToml);
      setTomlText(stored.tomlText);
      if (stored.tomlText.trim()) {
        try {
          setScreenplay(tomlToScreenplay(stored.tomlText));
        } catch (error) {
          setTomlError(getErrorMessage(error));
        }
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    setSaveStatus("idle");
    const timer = window.setTimeout(() => {
      const payload: StoredWorkspace = { draft, originalToml, tomlText };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setSaveStatus("saved");
    }, 300);
    return () => window.clearTimeout(timer);
  }, [hydrated, draft, originalToml, tomlText]);

  const activePresetId = findMatchingWorkspaceSamplePresetId(draft);

  function handleLoadPreset(presetId: WorkspaceSamplePresetId) {
    const preset = workspaceSamplePresets.find((item) => item.id === presetId);
    if (preset) {
      setDraft({ ...cloneWorkspaceFormValues(preset.values), rawText: undefined });
    }
    setFormError("");
  }

  function handleResetBlank() {
    setDraft({ ...cloneWorkspaceFormValues(blankWorkspaceFormValues), rawText: undefined });
    setFormError("");
  }

  async function handleImportTxt(file: File) {
    try {
      const text = await file.text();
      if (!text.trim()) {
        setFormError("TXT 文件内容为空。");
        return;
      }
      setFormError("");
      setDraft((current) => ({
        ...current,
        rawText: text,
        title: current.title.trim() ? current.title : file.name.replace(/\.[^.]+$/, ""),
      }));
      setNotice({ tone: "info", title: "已导入 TXT" });
    } catch (error) {
      setNotice({ tone: "error", title: "导入失败", description: getErrorMessage(error) });
    }
  }

  function handleClearRawText() {
    setDraft((current) => ({
      ...current,
      rawText: undefined,
      chapters:
        current.chapters.length >= 3
          ? current.chapters
          : [createEmptyChapterDraft(1), createEmptyChapterDraft(2), createEmptyChapterDraft(3)],
    }));
  }

  async function runAgent(
    kind: "generate" | "continue",
    options?: { project?: ScreenplayDocument; instruction?: string },
  ) {
    if (!hasSourceContent(draft)) {
      setFormError("至少需要填写完整的 3 个章节，或导入 TXT 原文。");
      return;
    }
    setFormError("");
    setNotice(null);
    setIsRunning(true);
    setRunKind(kind);

    try {
      const payload = mapDraftToGenerateRequest(draft);
      if (options?.project) {
        payload.project = options.project;
      }
      if (options?.instruction?.trim()) {
        payload.instruction = options.instruction.trim();
      }
      const response = await generateScreenplay(payload);
      const nextToml = screenplayToToml(response.screenplay);
      setScreenplay(response.screenplay);
      setOriginalToml(nextToml);
      setTomlText(nextToml);
      setTomlError("");
      if (kind === "continue") {
        setInstruction("");
      }
      setNotice({
        tone: "success",
        title: kind === "continue" ? "修改已完成" : "剧本初稿已生成",
      });
    } catch (error) {
      setNotice({ tone: "error", title: "生成失败", description: getErrorMessage(error) });
    } finally {
      setIsRunning(false);
      setRunKind(null);
    }
  }

  function handleGenerate() {
    void runAgent("generate");
  }

  function handleRegenerate() {
    void runAgent("generate");
  }

  function handleContinue() {
    if (!screenplay) {
      return;
    }
    void runAgent("continue", { project: screenplay, instruction });
  }

  function handleScreenplayChange(next: ScreenplayDocument) {
    setScreenplay(next);
    setTomlText(screenplayToToml(next));
    setTomlError("");
  }

  function handleTomlChange(value: string) {
    setTomlText(value);
    if (!value.trim()) {
      setTomlError("");
      setScreenplay(null);
      return;
    }
    try {
      setScreenplay(tomlToScreenplay(value));
      setTomlError("");
    } catch (error) {
      setTomlError(getErrorMessage(error));
    }
  }

  async function handleImportToml(file: File) {
    try {
      const text = await file.text();
      const parsed = tomlToScreenplay(text);
      setTomlText(text);
      setScreenplay(parsed);
      setTomlError("");
      setNotice({ tone: "success", title: "已导入" });
    } catch (error) {
      setNotice({ tone: "error", title: "导入失败", description: `${file.name} 无法解析：${getErrorMessage(error)}` });
    }
  }

  function handleExportToml() {
    if (!tomlText.trim()) {
      return;
    }
    try {
      tomlToScreenplay(tomlText);
    } catch (error) {
      setNotice({ tone: "error", title: "导出失败", description: `当前文本无法解析：${getErrorMessage(error)}` });
      return;
    }
    downloadTextFile("screenplay.toml", tomlText);
    setNotice({ tone: "success", title: "已导出" });
  }

  async function handleCopyToml() {
    try {
      await navigator.clipboard.writeText(tomlText);
      setNotice({ tone: "success", title: "已复制" });
    } catch (error) {
      setNotice({ tone: "error", title: "复制失败", description: getErrorMessage(error) });
    }
  }

  function handleReset() {
    if (!originalToml) {
      return;
    }
    setTomlText(originalToml);
    setTomlError("");
    try {
      setScreenplay(tomlToScreenplay(originalToml));
    } catch {
      setScreenplay(null);
    }
    setNotice({ tone: "info", title: "已恢复初稿" });
  }

  return (
    <BackgroundPattern variant="dots" cellSize={18} className="min-h-screen bg-background-subtle">
      <header className="sticky top-0 z-30 border-b border-border-muted bg-background-soft backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-4 px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Robot className="size-4" />
            </span>
            <span className="text-base font-semibold tracking-tight">ScriptForge</span>
          </div>
          <div aria-live="polite" className="flex items-center gap-2 text-xs text-foreground-muted">
            <span
              className={`size-1.5 rounded-full ${
                saveStatus === "saved" ? "bg-success" : "bg-foreground-subtle"
              }`}
            />
            {saveStatus === "saved" ? "已保存" : hydrated ? "保存中…" : "载入中…"}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-screen-2xl grid-cols-1 gap-5 px-4 py-5 lg:grid-cols-[400px_minmax(0,1fr)] lg:px-6">
        <NovelPanel
          activePresetId={activePresetId}
          draft={draft}
          error={formError}
          isRunning={isRunning}
          onClearRawText={handleClearRawText}
          onDraftChange={setDraft}
          onGenerate={handleGenerate}
          onImportTxt={(file) => void handleImportTxt(file)}
          onLoadPreset={handleLoadPreset}
          onResetBlank={handleResetBlank}
        />
        <ResultPanel
          instruction={instruction}
          isRunning={isRunning}
          notice={notice}
          onContinue={handleContinue}
          onCopyToml={handleCopyToml}
          onExportToml={handleExportToml}
          onImportToml={(file) => void handleImportToml(file)}
          onInstructionChange={setInstruction}
          onRegenerate={handleRegenerate}
          onReset={handleReset}
          onScreenplayChange={handleScreenplayChange}
          onTomlChange={handleTomlChange}
          originalToml={originalToml}
          runKind={runKind}
          screenplay={screenplay}
          tomlError={tomlError}
          tomlText={tomlText}
        />
      </main>
    </BackgroundPattern>
  );
}
