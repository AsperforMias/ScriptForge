"use client";

import { useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@appica/ui-react/alert";
import { Button } from "@appica/ui-react/button";
import { Card } from "@appica/ui-react/card";
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@appica/ui-react/tabs";
import { Textarea } from "@appica/ui-react/textarea";
import {
  ArrowRight,
  Book2,
  Check,
  FileText,
  FolderOpen,
  Movie,
  Plus,
  Trash,
  Upload,
} from "@appica/icons-react";
import {
  createEmptyChapterDraft,
  type WorkspaceFormValues,
  type WorkspaceSamplePresetId,
  workspaceSamplePresets,
} from "../features/workspace/form";

type IntakeMode = "txt" | "chapters";

interface IntakeStageProps {
  draft: WorkspaceFormValues;
  activePresetId: WorkspaceSamplePresetId | null;
  error: string;
  onDraftChange: (next: WorkspaceFormValues) => void;
  onSelectPreset: (presetId: WorkspaceSamplePresetId) => void;
  onImportTxt: (file: File) => void;
  onClearRawText: () => void;
  onImportScript: () => void;
  onGenerate: () => void;
}

export function IntakeStage({
  draft,
  activePresetId,
  error,
  onDraftChange,
  onSelectPreset,
  onImportTxt,
  onClearRawText,
  onImportScript,
  onGenerate,
}: IntakeStageProps) {
  const [mode, setMode] = useState<IntakeMode>(() => (draft.rawText?.trim() ? "txt" : "chapters"));
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const txtInputRef = useRef<HTMLInputElement>(null);

  const safeChapterIdx = Math.min(activeChapterIdx, Math.max(0, draft.chapters.length - 1));
  const activeChapter = draft.chapters[safeChapterIdx];

  function updateField<K extends keyof WorkspaceFormValues>(key: K, value: WorkspaceFormValues[K]) {
    onDraftChange({ ...draft, [key]: value });
  }

  function updateChapter(index: number, patch: Partial<WorkspaceFormValues["chapters"][number]>) {
    onDraftChange({
      ...draft,
      chapters: draft.chapters.map((chapter, i) => (i === index ? { ...chapter, ...patch } : chapter)),
    });
  }

  function addChapter() {
    const nextIndex = draft.chapters.length;
    onDraftChange({
      ...draft,
      rawText: undefined,
      chapters: [...draft.chapters, createEmptyChapterDraft(nextIndex + 1)],
    });
    setActiveChapterIdx(nextIndex);
  }

  function removeChapter(index: number) {
    if (draft.chapters.length <= 3) return;
    const nextChapters = draft.chapters.filter((_, i) => i !== index);
    onDraftChange({ ...draft, chapters: nextChapters });
    setActiveChapterIdx(Math.max(0, Math.min(safeChapterIdx, nextChapters.length - 1)));
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto px-4 py-6 sm:py-9">
      <div className="flex w-full max-w-3xl flex-col items-center gap-5">
        {/* Quiet Hero */}
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-foreground-intense shadow-sm">
            <Movie className="size-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense sm:text-3xl">
              从小说到剧本
            </h1>
            <p className="text-sm text-foreground-muted">导入 TXT 整本改编，或手动分章开始</p>
          </div>
        </div>

        {/* Unified Composer */}
        <Card className="w-full" frame="solid">
          <Tabs
            onValueChange={(value) => {
              if (value === "txt" || value === "chapters") {
                setMode(value);
              }
            }}
            value={mode}
            variant="pill"
          >
            {/* Source Mode Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-muted px-5 py-3">
              <TabsList>
                <TabsTrigger value="txt">
                  <Upload className="me-1.5 size-3.5" />
                  整本导入 TXT
                </TabsTrigger>
                <TabsTrigger value="chapters">
                  <Book2 className="me-1.5 size-3.5" />
                  手动分章
                </TabsTrigger>
              </TabsList>
              <span className="truncate font-mono text-xs text-foreground-muted">
                {draft.rawText?.trim()
                  ? `${draft.rawText.length.toLocaleString()} 字`
                  : `${draft.title || "未命名"} · ${draft.chapters.length} 章`}
              </span>
            </div>

            {/* Sample Row */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border-muted bg-background-subtle px-5 py-2.5">
              <span className="me-1 text-xs text-foreground-muted">示例</span>
              {workspaceSamplePresets.map((preset) => {
                const selected = activePresetId === preset.id && !draft.rawText?.trim();
                return (
                  <button
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? "border-primary bg-primary-subtle text-foreground-intense"
                        : "border-border bg-background text-foreground-muted hover:border-border-strong hover:text-foreground"
                    }`}
                    key={preset.id}
                    onClick={() => {
                      onSelectPreset(preset.id);
                      setMode("chapters");
                      setActiveChapterIdx(0);
                    }}
                    type="button"
                  >
                    {selected ? <Check className="size-3" /> : null}
                    {preset.values.title}
                    <span className="text-foreground-subtle">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Source Editor */}
            <div className="p-5">
              <TabsContent className="mt-0 space-y-3" value="txt">
                {draft.rawText?.trim() ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileText className="size-4 text-primary" />
                        <span className="text-sm font-medium text-foreground-intense">
                          {draft.title || "已导入全文"}
                        </span>
                        <span className="font-mono text-xs text-foreground-muted">
                          {draft.rawText.length.toLocaleString()} 字
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          onClick={() => txtInputRef.current?.click()}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          更换
                        </Button>
                        <Button
                          onClick={onClearRawText}
                          size="sm"
                          type="button"
                          variant="ghost"
                        >
                          清除
                        </Button>
                      </div>
                    </div>
                    <Textarea
                      className="font-mono text-xs leading-6"
                      inputSize="sm"
                      onChange={(event) => updateField("rawText", event.target.value)}
                      rows={7}
                      value={draft.rawText}
                    />
                  </div>
                ) : (
                  <button
                    className="flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-strong bg-background-subtle px-6 py-10 text-center transition-colors hover:border-primary hover:bg-primary-subtle"
                    onClick={() => txtInputRef.current?.click()}
                    type="button"
                  >
                    <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-foreground-intense shadow-2xs">
                      <Upload className="size-5" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground-intense">选择 TXT 文件</p>
                      <p className="text-xs text-foreground-muted">由 AI 识别章节并拆分</p>
                    </div>
                  </button>
                )}

                <input
                  accept=".txt,text/plain"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      onImportTxt(file);
                      setMode("txt");
                    }
                    event.target.value = "";
                  }}
                  ref={txtInputRef}
                  type="file"
                />
              </TabsContent>

              <TabsContent className="mt-0 space-y-3" value="chapters">
                <div className="flex flex-wrap items-center gap-1.5">
                  {draft.chapters.map((chapter, index) => {
                    const active = index === safeChapterIdx;
                    return (
                      <button
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? "bg-foreground-intense text-background"
                            : "bg-background-muted text-foreground-muted hover:text-foreground"
                        }`}
                        key={index}
                        onClick={() => setActiveChapterIdx(index)}
                        type="button"
                      >
                        <span className="font-mono">{String(index + 1).padStart(2, "0")}</span>
                        <span className="max-w-24 truncate">
                          {chapter.title || `第${index + 1}章`}
                        </span>
                      </button>
                    );
                  })}
                  <Button onClick={addChapter} size="icon-sm" type="button" variant="ghost">
                    <Plus />
                  </Button>
                </div>

                {activeChapter ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Input
                        className="flex-1"
                        inputSize="sm"
                        onChange={(event) =>
                          updateChapter(safeChapterIdx, { title: event.target.value })
                        }
                        placeholder={`第${safeChapterIdx + 1}章标题`}
                        value={activeChapter.title}
                      />
                      {draft.chapters.length > 3 ? (
                        <Button
                          aria-label="删除本章"
                          className="text-foreground-muted hover:bg-error-soft hover:text-error-emphasis"
                          onClick={() => removeChapter(safeChapterIdx)}
                          size="icon-sm"
                          type="button"
                          variant="ghost"
                        >
                          <Trash />
                        </Button>
                      ) : null}
                    </div>
                    <Textarea
                      className="text-sm leading-6"
                      inputSize="sm"
                      onChange={(event) =>
                        updateChapter(safeChapterIdx, { content: event.target.value })
                      }
                      placeholder="粘贴或输入本章小说正文…"
                      rows={7}
                      value={activeChapter.content}
                    />
                  </div>
                ) : null}
              </TabsContent>

              {/* Always-Visible Adaptation Settings */}
              <div className="mt-5 space-y-3 border-t border-border-muted pt-4">
                <span className="text-xs font-medium text-foreground-muted">改编设定</span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>作品标题</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) => updateField("title", event.target.value)}
                      placeholder="可选"
                      value={draft.title}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>作者</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) => updateField("author", event.target.value)}
                      placeholder="可选"
                      value={draft.author}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>改编风格</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) => updateField("style", event.target.value)}
                      placeholder="例如：悬疑短剧"
                      value={draft.style}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>目标受众</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) => updateField("audience", event.target.value)}
                      placeholder="可选"
                      value={draft.audience}
                    />
                  </Field>
                </div>
                <Field>
                  <FieldLabel>补充要求</FieldLabel>
                  <Textarea
                    inputSize="sm"
                    onChange={(event) => updateField("notesText", event.target.value)}
                    placeholder="可选，每行一条"
                    rows={2}
                    value={draft.notesText}
                  />
                </Field>
              </div>

              {error ? (
                <Alert className="mt-4" variant="error">
                  <AlertTitle>无法开始</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
            </div>

            <div className="flex items-center justify-end border-t border-border-muted bg-background-subtle px-5 py-3">
              <Button onClick={onGenerate} size="md" type="button">
                开始改编
                <ArrowRight data-icon="end" />
              </Button>
            </div>
          </Tabs>
        </Card>

        <Button onClick={onImportScript} size="sm" type="button" variant="ghost">
          <FolderOpen data-icon="start" />
          打开已有剧本
        </Button>
      </div>
    </div>
  );
}
