"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@appica/ui-react/alert";
import { Button } from "@appica/ui-react/button";
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { Popover, PopoverContent, PopoverTrigger } from "@appica/ui-react/popover";
import { Textarea } from "@appica/ui-react/textarea";
import {
  FolderOpen,
  Movie,
  Send2,
  Settings2,
  X,
} from "@appica/icons-react";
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
  const [dragging, setDragging] = useState(false);
  const rawText = draft.rawText ?? "";

  function updateField<K extends keyof WorkspaceFormValues>(key: K, value: WorkspaceFormValues[K]) {
    onDraftChange({ ...draft, [key]: value });
  }

  // Screen-wide TXT drop: accept a file dropped anywhere on the page
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth += 1;
      setDragging(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event) || !event.dataTransfer) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    };
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) onImportTxt(file);
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [onImportTxt]);

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:py-12">
      <div className="flex w-full max-w-2xl flex-col items-center gap-5">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-background text-foreground-intense shadow-sm">
            <Movie className="size-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground-intense sm:text-3xl">
            从小说到剧本
          </h1>
        </div>

        <div className="relative w-full rounded-2xl">
          <div
            className={`relative flex items-start gap-2 rounded-2xl border bg-background-soft p-1.5 shadow-lg backdrop-blur-xl transition-colors ${
              dragging ? "border-primary ring-2 ring-primary/30" : "border-border-strong"
            }`}
          >
            {dragging ? (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-background-soft/90 text-sm font-medium text-primary backdrop-blur-sm">
                松开导入 TXT 文件
              </div>
            ) : null}

            <Textarea
              aria-label="小说原文"
              className="h-10 min-h-10 flex-1 resize-none border-transparent bg-transparent py-2 font-mono text-xs leading-5 shadow-none"
              inputSize="sm"
              onChange={(event) => updateField("rawText", event.target.value || undefined)}
              placeholder="粘贴小说全文，或把 TXT 文件拖到这里…"
              rows={1}
              value={rawText}
            />

            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    aria-label="改编设定"
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <Settings2 />
              </PopoverTrigger>
              <PopoverContent align="end" className="w-96 p-4">
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel>作品标题</FieldLabel>
                      <Input
                        inputSize="sm"
                        onChange={(event) => updateField("title", event.target.value)}
                        placeholder="未命名作品"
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
                        placeholder="标准剧本"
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
              </PopoverContent>
            </Popover>

            {rawText.trim() ? (
              <Button
                aria-label="清空原文"
                onClick={onClearRawText}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <X />
              </Button>
            ) : null}

            <Button onClick={onGenerate} size="sm" type="button">
              <Send2 data-icon="start" />
              开始改编
            </Button>
          </div>
        </div>

        {error ? (
          <Alert className="w-full" variant="error">
            <AlertTitle>无法开始</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <Button onClick={onImportScript} size="sm" type="button" variant="ghost">
          <FolderOpen data-icon="start" />
          打开已有剧本
        </Button>
      </div>
    </div>
  );
}
