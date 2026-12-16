"use client";

import { useRef } from "react";
import { Alert, AlertDescription, AlertTitle } from "@appica/ui-react/alert";
import { Button } from "@appica/ui-react/button";
import { Card } from "@appica/ui-react/card";
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { Textarea } from "@appica/ui-react/textarea";
import { ArrowRight, FolderOpen, Movie, Upload } from "@appica/icons-react";
import type { WorkspaceFormValues } from "../features/workspace/form";

interface IntakeStageProps {
  draft: WorkspaceFormValues;
  error: string;
  onDraftChange: (next: WorkspaceFormValues) => void;
  onImportTxt: (file: File) => void;
  onClearRawText: () => void;
  onImportScript: () => void;
  onGenerate: () => void;
}

export function IntakeStage({
  draft,
  error,
  onDraftChange,
  onImportTxt,
  onClearRawText,
  onImportScript,
  onGenerate,
}: IntakeStageProps) {
  const txtInputRef = useRef<HTMLInputElement>(null);
  const rawText = draft.rawText ?? "";

  function updateField<K extends keyof WorkspaceFormValues>(key: K, value: WorkspaceFormValues[K]) {
    onDraftChange({ ...draft, [key]: value });
  }

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto px-4 py-6 sm:py-9">
      <div className="flex w-full max-w-3xl flex-col items-center gap-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-foreground-intense shadow-sm">
            <Movie className="size-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense sm:text-3xl">
            从小说到剧本
          </h1>
        </div>

        <Card className="w-full" frame="solid">
          <div className="space-y-5 p-5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground-intense">小说原文</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs text-foreground-muted">
                    {rawText.trim() ? `${rawText.length.toLocaleString()} 字` : "未导入"}
                  </span>
                  <Button
                    onClick={() => txtInputRef.current?.click()}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Upload data-icon="start" />
                    导入 TXT
                  </Button>
                  {rawText.trim() ? (
                    <Button onClick={onClearRawText} size="sm" type="button" variant="ghost">
                      清空
                    </Button>
                  ) : null}
                </div>
              </div>
              <Textarea
                className="font-mono text-xs leading-6"
                inputSize="sm"
                onChange={(event) => updateField("rawText", event.target.value || undefined)}
                placeholder="粘贴小说全文，或点击右上角导入 TXT 文件…"
                rows={12}
                value={rawText}
              />
              <input
                accept=".txt,text/plain"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onImportTxt(file);
                  event.target.value = "";
                }}
                ref={txtInputRef}
                type="file"
              />
            </div>

            <div className="space-y-3 border-t border-border-muted pt-4">
              <span className="text-xs font-medium text-foreground-muted">改编设定</span>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>作品标题</FieldLabel>
                  <Input
                    inputSize="sm"
                    onChange={(event) => updateField("title", event.target.value)}
                    placeholder="例如：雨夜来信"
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
              <Alert variant="error">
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
        </Card>

        <Button onClick={onImportScript} size="sm" type="button" variant="ghost">
          <FolderOpen data-icon="start" />
          打开已有剧本
        </Button>
      </div>
    </div>
  );
}
