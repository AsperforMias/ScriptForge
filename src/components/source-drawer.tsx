"use client";

import { useRef } from "react";
import { Button } from "@appica/ui-react/button";
import { Chip } from "@appica/ui-react/chip";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@appica/ui-react/collapsible";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@appica/ui-react/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@appica/ui-react/dropdown-menu";
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { ScrollArea } from "@appica/ui-react/scroll-area";
import { Separator } from "@appica/ui-react/separator";
import { Textarea } from "@appica/ui-react/textarea";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  PlayerPlay,
  Plus,
  Sparkles,
  Trash,
  Upload,
} from "@appica/icons-react";
import {
  createEmptyChapterDraft,
  type WorkspaceFormValues,
  type WorkspaceSamplePresetId,
  workspaceSamplePresets,
} from "../features/workspace/form";
import type { SourceChapter } from "../types/screenplay";

interface SourceDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: WorkspaceFormValues;
  activePresetId: WorkspaceSamplePresetId | null;
  splitChapters?: SourceChapter[];
  isRunning: boolean;
  onDraftChange: (next: WorkspaceFormValues) => void;
  onLoadPreset: (presetId: WorkspaceSamplePresetId) => void;
  onResetBlank: () => void;
  onImportTxt: (file: File) => void;
  onClearRawText: () => void;
  onRegenerate: () => void;
}

export function SourceDrawer({
  open,
  onOpenChange,
  draft,
  activePresetId,
  splitChapters = [],
  isRunning,
  onDraftChange,
  onLoadPreset,
  onResetBlank,
  onImportTxt,
  onClearRawText,
  onRegenerate,
}: SourceDrawerProps) {
  const txtInputRef = useRef<HTMLInputElement>(null);

  function updateField<K extends keyof WorkspaceFormValues>(key: K, value: WorkspaceFormValues[K]) {
    onDraftChange({ ...draft, [key]: value });
  }

  function updateChapter(index: number, patch: Partial<WorkspaceFormValues["chapters"][number]>) {
    onDraftChange({
      ...draft,
      chapters: draft.chapters.map((chapter, i) => (i === index ? { ...chapter, ...patch } : chapter)),
    });
  }

  function moveChapter(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= draft.chapters.length) return;
    const chapters = [...draft.chapters];
    [chapters[index], chapters[target]] = [chapters[target], chapters[index]];
    onDraftChange({ ...draft, chapters });
  }

  function removeChapter(index: number) {
    if (draft.chapters.length <= 3) return;
    onDraftChange({
      ...draft,
      chapters: draft.chapters
        .filter((_, i) => i !== index)
        .map((chapter, i) => ({ ...chapter, title: chapter.title || `第${i + 1}章` })),
    });
  }

  function addChapter() {
    onDraftChange({
      ...draft,
      chapters: [...draft.chapters, createEmptyChapterDraft(draft.chapters.length + 1)],
    });
  }

  const activePreset = workspaceSamplePresets.find((item) => item.id === activePresetId);

  return (
    <Drawer onOpenChange={onOpenChange} open={open} side="left">
      <DrawerContent className="w-full max-w-md">
        <DrawerHeader>
          <div className="flex items-center justify-between gap-2 pe-8">
            <DrawerTitle>原著素材</DrawerTitle>
            <div className="flex items-center gap-1">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button disabled={isRunning} size="sm" type="button" variant="outline" />
                  }
                >
                  <Sparkles data-icon="start" />
                  <span>{activePreset ? activePreset.label : "示例"}</span>
                  <ChevronDown data-icon="end" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {workspaceSamplePresets.map((preset) => (
                    <DropdownMenuItem key={preset.id} onClick={() => onLoadPreset(preset.id)}>
                      <span className="flex-1">{preset.values.title}</span>
                      <span className="ms-3 text-xs text-foreground-muted">{preset.label}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onResetBlank}>空白草稿</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                disabled={isRunning}
                onClick={() => txtInputRef.current?.click()}
                size="sm"
                type="button"
                variant="ghost"
              >
                <Upload data-icon="start" />
                TXT
              </Button>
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
          </div>
        </DrawerHeader>

        <DrawerBody className="flex min-h-0 flex-1 flex-col p-0">
          <ScrollArea className="min-h-0 flex-1">
            <div className="space-y-4 px-5 py-4">
              <Collapsible>
                <CollapsibleTrigger className="group flex w-full items-center justify-between py-1 text-left">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-foreground-muted">
                    <ChevronRight className="size-3.5 transition-transform group-data-panel-open:rotate-90 motion-reduce:transition-none" />
                    作品设定
                  </span>
                  <span className="max-w-44 truncate text-xs text-foreground-subtle">
                    {draft.title || "未命名"}
                  </span>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="mt-2.5 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field>
                        <FieldLabel>作品标题</FieldLabel>
                        <Input
                          inputSize="sm"
                          onChange={(event) => updateField("title", event.target.value)}
                          value={draft.title}
                        />
                      </Field>
                      <Field>
                        <FieldLabel>作者</FieldLabel>
                        <Input
                          inputSize="sm"
                          onChange={(event) => updateField("author", event.target.value)}
                          value={draft.author}
                        />
                      </Field>
                      <Field>
                        <FieldLabel>改编风格</FieldLabel>
                        <Input
                          inputSize="sm"
                          onChange={(event) => updateField("style", event.target.value)}
                          value={draft.style}
                        />
                      </Field>
                      <Field>
                        <FieldLabel>目标受众</FieldLabel>
                        <Input
                          inputSize="sm"
                          onChange={(event) => updateField("audience", event.target.value)}
                          value={draft.audience}
                        />
                      </Field>
                    </div>
                    <Field>
                      <FieldLabel>补充要求</FieldLabel>
                      <Textarea
                        inputSize="sm"
                        onChange={(event) => updateField("notesText", event.target.value)}
                        rows={2}
                        value={draft.notesText}
                      />
                    </Field>
                  </div>
                </CollapsibleContent>
              </Collapsible>

              <Separator />

              {draft.rawText?.trim() ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground-muted">
                      全文 · {draft.rawText.length.toLocaleString()} 字
                    </span>
                    <Button
                      disabled={isRunning}
                      onClick={onClearRawText}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      清除
                    </Button>
                  </div>
                  {splitChapters.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {splitChapters.map((chapter) => (
                        <Chip key={chapter.index} size="sm" variant="soft">
                          {String(chapter.index).padStart(2, "0")} {chapter.title}
                        </Chip>
                      ))}
                    </div>
                  ) : null}
                  <Textarea
                    className="min-h-[360px] font-mono text-xs leading-6"
                    inputSize="sm"
                    onChange={(event) => updateField("rawText", event.target.value)}
                    rows={18}
                    value={draft.rawText}
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-foreground-muted">
                      章节 · {draft.chapters.length}
                    </span>
                    <Button
                      disabled={isRunning}
                      onClick={addChapter}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <Plus data-icon="start" />
                      添加
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    {draft.chapters.map((chapter, index) => (
                      <Collapsible
                        className="rounded-xl border border-border bg-background-subtle"
                        defaultOpen={index === 0}
                        key={index}
                      >
                        <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
                          <span className="flex min-w-0 items-center gap-2">
                            <ChevronRight className="size-3.5 shrink-0 text-foreground-muted transition-transform group-data-panel-open:rotate-90 motion-reduce:transition-none" />
                            <span className="font-mono text-xs text-foreground-muted">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <span className="truncate text-sm font-medium text-foreground">
                              {chapter.title || `第${index + 1}章`}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-xs text-foreground-muted">
                            {chapter.content.length}
                          </span>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <div className="space-y-2.5 border-t border-border-muted bg-background p-3">
                            <Field>
                              <FieldLabel>标题</FieldLabel>
                              <Input
                                inputSize="sm"
                                onChange={(event) =>
                                  updateChapter(index, { title: event.target.value })
                                }
                                value={chapter.title}
                              />
                            </Field>
                            <Field>
                              <FieldLabel>正文</FieldLabel>
                              <Textarea
                                className="text-sm leading-6"
                                inputSize="sm"
                                onChange={(event) =>
                                  updateChapter(index, { content: event.target.value })
                                }
                                rows={6}
                                value={chapter.content}
                              />
                            </Field>
                            <div className="flex items-center gap-1">
                              <Button
                                disabled={index === 0 || isRunning}
                                onClick={() => moveChapter(index, -1)}
                                size="icon-sm"
                                type="button"
                                variant="ghost"
                              >
                                <ArrowUp />
                              </Button>
                              <Button
                                disabled={index === draft.chapters.length - 1 || isRunning}
                                onClick={() => moveChapter(index, 1)}
                                size="icon-sm"
                                type="button"
                                variant="ghost"
                              >
                                <ArrowDown />
                              </Button>
                              <Button
                                className="ms-auto text-foreground-muted hover:bg-error-soft hover:text-error-emphasis"
                                disabled={draft.chapters.length <= 3 || isRunning}
                                onClick={() => removeChapter(index)}
                                size="icon-sm"
                                type="button"
                                variant="ghost"
                              >
                                <Trash />
                              </Button>
                            </div>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        </DrawerBody>

        <DrawerFooter>
          <Button
            className="w-full"
            disabled={isRunning}
            onClick={() => {
              onOpenChange(false);
              onRegenerate();
            }}
            size="md"
            type="button"
          >
            <PlayerPlay data-icon="start" />
            基于当前原著重新改编
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
