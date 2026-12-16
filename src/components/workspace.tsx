"use client";

import { useEffect, useMemo, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { ChapterList } from "./input/chapter-list";
import { SourceForm } from "./input/source-form";
import { ExportActions } from "./result/export-actions";
import { ScreenplaySummary } from "./result/screenplay-summary";
import { TomlEditor } from "./result/toml-editor";
import { mapDraftToGenerateRequest } from "../features/workspace/mapper";
import {
  cloneWorkspaceFormValues,
  defaultWorkspaceFormValues,
  findMatchingWorkspaceSamplePresetId,
  type WorkspaceFormValues,
  type WorkspaceSamplePresetId,
  workspaceSamplePresets,
  blankWorkspaceFormValues,
} from "../features/workspace/form";
import { downloadTextFile } from "../lib/download";
import { getErrorMessage } from "../lib/format";
import { screenplayToToml, tomlToScreenplay } from "../lib/formats";
import { generateScreenplay } from "../lib/http";
import type { ScreenplayDocument } from "../types/screenplay";

type ResultNoticeTone = "info" | "success" | "error";
type ResultTab = "toml" | "summary";

const WORKSPACE_STORAGE_KEY = "scriptforge:workspace:v1";

interface StoredWorkspace {
  formValues: WorkspaceFormValues;
  originalTomlText: string;
  tomlText: string;
}

function loadStoredWorkspace(): StoredWorkspace | null {
  if (typeof window === "undefined") {
    return null;
  }
  const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredWorkspace> | null;
    if (!parsed || typeof parsed !== "object" || !parsed.formValues || !Array.isArray(parsed.formValues.chapters)) {
      return null;
    }
    return {
      formValues: parsed.formValues,
      originalTomlText: typeof parsed.originalTomlText === "string" ? parsed.originalTomlText : "",
      tomlText: typeof parsed.tomlText === "string" ? parsed.tomlText : "",
    };
  } catch {
    return null;
  }
}

function hasAtLeastThreeCompleteChapters(values: WorkspaceFormValues) {
  const completeChapters = values.chapters.filter(
    (chapter) => chapter.title.trim().length > 0 && chapter.content.trim().length > 0,
  );
  return completeChapters.length >= 3;
}

export function Workspace() {
  const initialFormValues = cloneWorkspaceFormValues(defaultWorkspaceFormValues);
  const form = useForm<WorkspaceFormValues>({ defaultValues: initialFormValues });
  const watchedValues = useWatch({ control: form.control, defaultValue: initialFormValues });
  const activeSamplePresetId = findMatchingWorkspaceSamplePresetId(
    watchedValues as WorkspaceFormValues,
  );
  const [hydrated, setHydrated] = useState(false);
  const [screenplay, setScreenplay] = useState<ScreenplayDocument | null>(null);
  const [originalTomlText, setOriginalTomlText] = useState("");
  const [editedTomlText, setEditedTomlText] = useState("");
  const [tomlError, setTomlError] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [formError, setFormError] = useState("");
  const [resultError, setResultError] = useState("");
  const [resultTab, setResultTab] = useState<ResultTab>("toml");
  const [resultNotice, setResultNotice] = useState<{
    tone: ResultNoticeTone;
    title: string;
    description: string;
  } | null>(null);

  useEffect(() => {
    const stored = loadStoredWorkspace();
    if (stored) {
      form.reset(cloneWorkspaceFormValues(stored.formValues));
      setOriginalTomlText(stored.originalTomlText);
      setEditedTomlText(stored.tomlText);
      if (stored.tomlText.trim()) {
        try {
          setScreenplay(tomlToScreenplay(stored.tomlText));
        } catch (error) {
          setTomlError(getErrorMessage(error));
        }
      }
    }
    setHydrated(true);
  }, [form]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    const timer = window.setTimeout(() => {
      const payload: StoredWorkspace = {
        formValues: watchedValues as WorkspaceFormValues,
        originalTomlText,
        tomlText: editedTomlText,
      };
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(payload));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [hydrated, watchedValues, originalTomlText, editedTomlText]);

  const hasEditedChanges = Boolean(originalTomlText) && editedTomlText !== originalTomlText;
  const hasResult = useMemo(() => editedTomlText.trim().length > 0, [editedTomlText]);

  async function startGeneration(values: WorkspaceFormValues) {
    setFormError("");
    setResultError("");

    if (!hasAtLeastThreeCompleteChapters(values)) {
      setFormError("至少需要填写完整的 3 个章节后才能开始生成。");
      return;
    }

    setIsGenerating(true);
    setResultNotice({
      tone: "info",
      title: "正在生成",
      description: "正在调用模型生成剧本初稿，请稍候。",
    });

    try {
      const response = await generateScreenplay(mapDraftToGenerateRequest(values));
      const tomlText = screenplayToToml(response.screenplay);
      setScreenplay(response.screenplay);
      setOriginalTomlText(tomlText);
      setEditedTomlText(tomlText);
      setTomlError("");
      setResultTab("summary");
      setResultNotice({
        tone: "success",
        title: "已生成剧本初稿",
        description: "结果已自动暂存到此浏览器；可以切到 TOML 编辑继续修改，或直接导出。",
      });
    } catch (error) {
      const message = getErrorMessage(error);
      setResultError(message);
      setResultNotice({
        tone: "error",
        title: "生成失败",
        description: message,
      });
    } finally {
      setIsGenerating(false);
    }
  }

  function handleSubmit(values: WorkspaceFormValues) {
    void startGeneration(values);
  }

  function handleRegenerate() {
    void startGeneration(form.getValues());
  }

  function handleLoadSample(presetId: WorkspaceSamplePresetId) {
    const preset = workspaceSamplePresets.find((item) => item.id === presetId);
    form.reset(cloneWorkspaceFormValues(preset?.values ?? defaultWorkspaceFormValues));
    setFormError("");
  }

  function handleResetToBlank() {
    form.reset(cloneWorkspaceFormValues(blankWorkspaceFormValues));
    setFormError("");
  }

  function handleTomlChange(nextValue: string) {
    setEditedTomlText(nextValue);
    if (!nextValue.trim()) {
      setTomlError("");
      setScreenplay(null);
      return;
    }
    try {
      setScreenplay(tomlToScreenplay(nextValue));
      setTomlError("");
    } catch (error) {
      setTomlError(getErrorMessage(error));
    }
  }

  function handleResetToml() {
    setEditedTomlText(originalTomlText);
    setTomlError("");
    try {
      setScreenplay(tomlToScreenplay(originalTomlText));
    } catch {
      setScreenplay(null);
    }
    setResultNotice({
      tone: "info",
      title: "已恢复生成初稿",
      description: "当前编辑区已经放弃本地修改，并重新对齐到本次生成的 TOML 初稿。",
    });
  }

  function handleExportToml() {
    if (!editedTomlText.trim()) {
      return;
    }
    try {
      tomlToScreenplay(editedTomlText);
    } catch (error) {
      setResultNotice({
        tone: "error",
        title: "TOML 导出失败",
        description: `当前 TOML 无法解析：${getErrorMessage(error)}`,
      });
      return;
    }
    downloadTextFile("screenplay.toml", editedTomlText);
    setResultNotice({
      tone: "success",
      title: "已导出当前 TOML",
      description: hasEditedChanges ? "本次导出包含你在页面中的本地修改。" : "本次导出与生成初稿一致。",
    });
  }

  async function handleImportToml(file: File) {
    try {
      const text = await file.text();
      const parsed = tomlToScreenplay(text);
      setEditedTomlText(text);
      setScreenplay(parsed);
      setTomlError("");
      setResultError("");
      setResultTab("toml");
      setResultNotice({
        tone: "success",
        title: "已导入 TOML",
        description: `已载入 ${file.name}，内容也会自动暂存到此浏览器。`,
      });
    } catch (error) {
      setResultNotice({
        tone: "error",
        title: "导入失败",
        description: `${file.name} 无法解析：${getErrorMessage(error)}`,
      });
    }
  }

  async function handleCopyCurrentToml() {
    if (!editedTomlText.trim()) {
      return;
    }

    try {
      await navigator.clipboard.writeText(editedTomlText);
      setResultNotice({
        tone: "success",
        title: "已复制当前 TOML",
        description: hasEditedChanges ? "复制内容包含你当前的本地修改。" : "复制内容与生成初稿一致。",
      });
    } catch (error) {
      setResultNotice({
        tone: "error",
        title: "复制失败",
        description: getErrorMessage(error),
      });
    }
  }

  return (
    <main className="workspace-shell">
      <section className="page-intro">
        <p className="eyebrow">ScriptForge</p>
        <div className="page-intro__heading">
          <div>
            <h1>ScriptForge 剧本改编工作台</h1>
            <p>
              把 3 章以上的小说文本整理成可继续打磨的剧本初稿。左侧输入原文与改编要求，右侧查看结果、用 TOML 编辑、摘要浏览并导出。
            </p>
          </div>
          <div className="page-intro__aside">
            <span>支持多章节小说输入与改编要求整理</span>
            <span>内置三组示例，也可直接切到空白手工输入</span>
            <span>工作区和初稿自动暂存到此浏览器</span>
          </div>
        </div>
      </section>

      <section className="workspace-grid" aria-label="ScriptForge workspace">
        <FormProvider {...form}>
          <form className="panel panel--input" onSubmit={form.handleSubmit(handleSubmit)}>
            <div className="panel__header">
              <div>
                <p className="panel__eyebrow">输入区</p>
                <h2>创作素材台</h2>
              </div>
              <span className="panel__badge">至少 3 章</span>
            </div>
            <SourceForm
              activePresetId={activeSamplePresetId}
              onLoadSample={handleLoadSample}
              onResetToBlank={handleResetToBlank}
            />
            <ChapterList />
            {formError ? <p className="inline-error">{formError}</p> : null}
            <div className="submit-panel">
              <p className="inline-note">确认章节内容与改编方向后即可开始生成，完成后右侧会显示可编辑初稿。</p>
              <button className="primary-button primary-button--full" disabled={isGenerating} type="submit">
                {isGenerating ? "正在生成..." : "生成剧本初稿"}
              </button>
            </div>
          </form>
        </FormProvider>

        <div className="panel panel--result">
          <div className="panel__header">
            <div>
              <h2>生成结果</h2>
            </div>
            <span className="panel__badge panel__badge--accent">
              {isGenerating ? "生成中" : screenplay ? "初稿已就绪" : "可编辑初稿"}
            </span>
          </div>
          {screenplay && !isGenerating ? (
            <div className="status-notice status-notice--info">
              <strong>本次生成已完成</strong>
              <p>内容会自动保存在此浏览器；对结果不满意可以调整左侧素材后重新生成。</p>
              <button className="secondary-button" onClick={handleRegenerate} type="button">
                重新生成
              </button>
            </div>
          ) : null}
          <ExportActions
            canExport={hasResult}
            canReset={Boolean(originalTomlText)}
            hasEditedChanges={hasEditedChanges}
            notice={resultNotice}
            onCopyCurrent={handleCopyCurrentToml}
            onDownloadToml={handleExportToml}
            onImportToml={(file) => void handleImportToml(file)}
            onReset={handleResetToml}
          />
          <div className="tab-row" role="tablist" aria-label="结果视图">
            <button
              aria-selected={resultTab === "toml"}
              className={`tab-button${resultTab === "toml" ? " tab-button--active" : ""}`}
              onClick={() => setResultTab("toml")}
              role="tab"
              type="button"
            >
              TOML 编辑
            </button>
            <button
              aria-selected={resultTab === "summary"}
              className={`tab-button${resultTab === "summary" ? " tab-button--active" : ""}`}
              onClick={() => setResultTab("summary")}
              role="tab"
              type="button"
            >
              结构化摘要
            </button>
          </div>
          {resultTab === "toml" ? (
            <TomlEditor
              errorMessage={resultError}
              hasEditedChanges={hasEditedChanges}
              isLoading={isGenerating}
              onChange={handleTomlChange}
              originalTomlText={originalTomlText}
              parseError={tomlError}
              tomlText={editedTomlText}
            />
          ) : (
            <ScreenplaySummary
              errorMessage={resultError}
              isLoading={isGenerating}
              screenplay={screenplay}
            />
          )}
        </div>
      </section>
    </main>
  );
}
