"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BackgroundPattern } from "@appica/ui-react/background-pattern";
import { useToastManager } from "@appica/ui-react/toast";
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
import { streamScreenplay } from "../lib/http";
import type { AgentStreamEvent, TouchedTarget } from "../types/api";
import type { ScreenplayDocument } from "../types/screenplay";
import { ResultPanel, type ActivityEntry, type StudioTab } from "./result-panel";
import { SourceDrawer } from "./source-drawer";
import { StudioHeader } from "./studio-header";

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
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.draft ||
      !Array.isArray(parsed.draft.chapters)
    ) {
      return null;
    }
    const base = cloneWorkspaceFormValues(defaultWorkspaceFormValues);
    const rawDraft = parsed.draft as Partial<WorkspaceFormValues>;
    const rawChapters = Array.isArray(rawDraft.chapters) ? rawDraft.chapters : [];
    return {
      draft: {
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
      },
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
    draft.chapters.filter(
      (chapter) => chapter.title.trim().length > 0 && chapter.content.trim().length > 0,
    ).length >= 3
  );
}

function formatNow(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
}

export function Workspace() {
  const toast = useToastManager();

  const [draft, setDraft] = useState<WorkspaceFormValues>(() =>
    cloneWorkspaceFormValues(defaultWorkspaceFormValues),
  );
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved">("idle");

  const [screenplay, setScreenplay] = useState<ScreenplayDocument | null>(null);
  const [originalToml, setOriginalToml] = useState("");
  const [tomlText, setTomlText] = useState("");
  const [tomlError, setTomlError] = useState("");

  const [activeTab, setActiveTab] = useState<StudioTab>("script");
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [selectedRelationId, setSelectedRelationId] = useState<string | null>(null);
  const [sourceDrawerOpen, setSourceDrawerOpen] = useState(false);

  const [instruction, setInstruction] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [touched, setTouched] = useState<TouchedTarget | null>(null);
  const [formError, setFormError] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const touchedTimerRef = useRef<number | null>(null);
  const scriptFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const stored = loadStoredWorkspace();
    if (stored) {
      setDraft(stored.draft);
      setOriginalToml(stored.originalToml);
      setTomlText(stored.tomlText);
      if (stored.tomlText.trim()) {
        try {
          const parsed = tomlToScreenplay(stored.tomlText);
          setScreenplay(parsed);
          setSelectedSceneId(parsed.scenes[0]?.id ?? null);
        } catch (error) {
          setTomlError(getErrorMessage(error));
        }
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    setSaveStatus("idle");
    const timer = window.setTimeout(() => {
      const payload: StoredWorkspace = { draft, originalToml, tomlText };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setSaveStatus("saved");
    }, 300);
    return () => window.clearTimeout(timer);
  }, [hydrated, draft, originalToml, tomlText]);

  const notify = useCallback(
    (title: string, description?: string, type: "success" | "error" | "info" = "info") => {
      toast.add({ title, description, type });
    },
    [toast],
  );

  const flashTouched = useCallback((target?: TouchedTarget) => {
    if (!target) return;
    setTouched(target);
    if (touchedTimerRef.current) {
      window.clearTimeout(touchedTimerRef.current);
    }
    touchedTimerRef.current = window.setTimeout(() => {
      setTouched(null);
    }, 2200);
  }, []);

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

  function handleNewProject() {
    if (isRunning) return;
    setScreenplay(null);
    setOriginalToml("");
    setTomlText("");
    setTomlError("");
    setSelectedSceneId(null);
    setSelectedEntityId(null);
    setSelectedRelationId(null);
    setActivities([]);
    setActiveTab("script");
  }

  const handleImportTxt = useCallback(
    async (file: File) => {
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
        notify("已导入原文", `${file.name} · ${text.length.toLocaleString()} 字`, "success");
      } catch (error) {
        notify("导入失败", getErrorMessage(error), "error");
      }
    },
    [notify],
  );

  const handleImportToml = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = tomlToScreenplay(text);
        setTomlText(text);
        setScreenplay(parsed);
        setSelectedSceneId(parsed.scenes[0]?.id ?? null);
        setTomlError("");
        notify("已导入剧本", file.name, "success");
      } catch (error) {
        notify("导入失败", `${file.name} 无法解析：${getErrorMessage(error)}`, "error");
      }
    },
    [notify],
  );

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

  function handleStop() {
    abortRef.current?.abort();
  }

  async function runAgent(
    kind: "generate" | "continue",
    options?: {
      draftOverride?: WorkspaceFormValues;
      project?: ScreenplayDocument;
      instruction?: string;
    },
  ) {
    const targetDraft = options?.draftOverride ?? draft;
    if (!hasSourceContent(targetDraft)) {
      setFormError("至少需要填写完整的 3 个章节，或导入 TXT 原文。");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setFormError("");
    setIsRunning(true);
    setLiveStatus(kind === "continue" ? "正在分析修改指令" : "正在启动改编");
    setActivities([]);

    const handleEvent = (event: AgentStreamEvent) => {
      switch (event.type) {
        case "turn":
          setLiveStatus(`正在思考（第 ${event.turn} 轮）`);
          break;
        case "tool_start":
          setLiveStatus(
            `第 ${event.turn} 轮 · ${event.label}${event.detail ? ` · ${event.detail}` : ""}`,
          );
          setActivities((prev) => [
            ...prev,
            {
              id: `${event.turn}:${event.id}`,
              turn: event.turn,
              label: event.label,
              detail: event.detail,
              status: "running",
              timestamp: formatNow(),
            },
          ]);
          break;
        case "tool_end":
          setActivities((prev) =>
            prev.map((item) =>
              item.id === `${event.turn}:${event.id}`
                ? {
                    ...item,
                    status: event.ok ? "done" : "error",
                    detail: event.detail ?? item.detail,
                  }
                : item,
            ),
          );
          break;
        case "state": {
          const nextDoc = event.screenplay;
          setScreenplay(nextDoc);
          setTomlText(screenplayToToml(nextDoc));
          setTomlError("");
          flashTouched(event.touched);
          if (event.touched?.kind === "scene" && event.touched.id) {
            setSelectedSceneId(event.touched.id);
          } else if (nextDoc.scenes.length > 0) {
            setSelectedSceneId((cur) => cur ?? nextDoc.scenes[0]?.id ?? null);
          }
          break;
        }
        case "done": {
          const nextDoc = event.response.screenplay;
          const nextToml = screenplayToToml(nextDoc);
          setScreenplay(nextDoc);
          setOriginalToml(nextToml);
          setTomlText(nextToml);
          setTomlError("");
          if (nextDoc.scenes.length > 0) {
            setSelectedSceneId((cur) =>
              cur && nextDoc.scenes.some((s) => s.id === cur) ? cur : nextDoc.scenes[0].id,
            );
          }
          break;
        }
        case "error":
          setLiveStatus(event.message);
          break;
      }
    };

    try {
      const payload = mapDraftToGenerateRequest(targetDraft);
      if (options?.project) {
        payload.project = options.project;
      }
      const nextInstruction = options?.instruction?.trim();
      if (nextInstruction) {
        payload.instruction = nextInstruction;
      }

      await streamScreenplay(payload, {
        signal: controller.signal,
        onEvent: handleEvent,
      });

      if (kind === "continue") {
        setInstruction("");
      }
      notify(kind === "continue" ? "修改已完成" : "剧本初稿已生成", undefined, "success");
    } catch (error) {
      if (controller.signal.aborted) {
        notify("已停止运行", "当前已生成的进度已保留", "info");
      } else {
        notify("生成失败", getErrorMessage(error), "error");
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsRunning(false);
      setLiveStatus("");
    }
  }

  function handleContinue(customInstruction?: string) {
    if (!screenplay) return;
    const text = (customInstruction ?? instruction).trim();
    if (!text) return;
    setInstruction(text);
    void runAgent("continue", { project: screenplay, instruction: text });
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
      const parsed = tomlToScreenplay(value);
      setScreenplay(parsed);
      setTomlError("");
    } catch (error) {
      setTomlError(getErrorMessage(error));
    }
  }

  function handleExportToml() {
    if (!tomlText.trim()) return;
    try {
      tomlToScreenplay(tomlText);
    } catch (error) {
      notify("导出失败", `当前文本无法解析：${getErrorMessage(error)}`, "error");
      return;
    }
    const baseName = (screenplay?.source.title || draft.title || "screenplay")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-");
    downloadTextFile(`${baseName}.toml`, tomlText);
    notify("已导出", `${baseName}.toml`, "success");
  }

  function handleResetOriginal() {
    if (!originalToml) return;
    setTomlText(originalToml);
    setTomlError("");
    try {
      const parsed = tomlToScreenplay(originalToml);
      setScreenplay(parsed);
      setSelectedSceneId(parsed.scenes[0]?.id ?? null);
    } catch {
      setScreenplay(null);
    }
    notify("已恢复初稿", undefined, "info");
  }

  return (
    <BackgroundPattern
      cellSize={20}
      className="flex min-h-screen flex-col bg-background-subtle lg:h-screen lg:overflow-hidden"
      variant="dots"
    >
      <StudioHeader
        activeTab={activeTab}
        hasDocument={Boolean(tomlText.trim())}
        hasOriginal={Boolean(originalToml)}
        hasScreenplay={Boolean(screenplay)}
        hydrated={hydrated}
        isRunning={isRunning}
        onExport={handleExportToml}
        onImport={() => scriptFileInputRef.current?.click()}
        onNewProject={handleNewProject}
        onOpenSource={() => setSourceDrawerOpen(true)}
        onResetOriginal={handleResetOriginal}
        onTabChange={setActiveTab}
        projectTitle={screenplay?.source.title || draft.title}
        saveStatus={saveStatus}
      />

      <input
        accept=".toml,text/plain"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleImportToml(file);
          event.target.value = "";
        }}
        ref={scriptFileInputRef}
        type="file"
      />

      <main className="flex min-h-0 flex-1 flex-col lg:overflow-hidden">
        <ResultPanel
          activePresetId={activePresetId}
          activeTab={activeTab}
          activities={activities}
          draft={draft}
          formError={formError}
          instruction={instruction}
          isRunning={isRunning}
          liveStatus={liveStatus}
          onClearRawText={handleClearRawText}
          onContinue={handleContinue}
          onDraftChange={setDraft}
          onGenerate={() => void runAgent("generate")}
          onImportScript={() => scriptFileInputRef.current?.click()}
          onImportTxt={(file) => void handleImportTxt(file)}
          onInstructionChange={setInstruction}
          onScreenplayChange={handleScreenplayChange}
          onSelectEntity={setSelectedEntityId}
          onSelectPreset={handleLoadPreset}
          onSelectRelation={setSelectedRelationId}
          onSelectScene={setSelectedSceneId}
          onStop={handleStop}
          onTabChange={setActiveTab}
          onTomlChange={handleTomlChange}
          screenplay={screenplay}
          selectedEntityId={selectedEntityId}
          selectedRelationId={selectedRelationId}
          selectedSceneId={selectedSceneId}
          tomlError={tomlError}
          tomlText={tomlText}
          touched={touched}
        />
      </main>

      <SourceDrawer
        activePresetId={activePresetId}
        draft={draft}
        isRunning={isRunning}
        onClearRawText={handleClearRawText}
        onDraftChange={setDraft}
        onImportTxt={(file) => void handleImportTxt(file)}
        onLoadPreset={handleLoadPreset}
        onOpenChange={setSourceDrawerOpen}
        onRegenerate={() => void runAgent("generate")}
        onResetBlank={handleResetBlank}
        open={sourceDrawerOpen}
        splitChapters={screenplay?.source.chapters}
      />
    </BackgroundPattern>
  );
}
