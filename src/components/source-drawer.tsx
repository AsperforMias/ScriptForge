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
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { ScrollArea } from "@appica/ui-react/scroll-area";
import { Separator } from "@appica/ui-react/separator";
import { Textarea } from "@appica/ui-react/textarea";
import { ChevronRight, PlayerPlay, Plus, Upload } from "@appica/icons-react";
import type { WorkspaceFormValues } from "../features/workspace/form";
import type { SourceChapter } from "../types/screenplay";

interface SourceDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: WorkspaceFormValues;
  splitChapters?: SourceChapter[];
  isRunning: boolean;
  onDraftChange: (next: WorkspaceFormValues) => void;
  onResetBlank: () => void;
  onImportTxt: (file: File) => void;
  onClearRawText: () => void;
  onRegenerate: () => void;
}

export function SourceDrawer({
  open,
  onOpenChange,
  draft,
  splitChapters = [],
  isRunning,
  onDraftChange,
  onResetBlank,
  onImportTxt,
  onClearRawText,
  onRegenerate,
}: SourceDrawerProps) {
  const txtInputRef = useRef<HTMLInputElement>(null);
  const rawText = draft.rawText ?? "";

  function updateField<K extends keyof WorkspaceFormValues>(key: K, value: WorkspaceFormValues[K]) {
    onDraftChange({ ...draft, [key]: value });
  }

  return (
    <Drawer onOpenChange={onOpenChange} open={open} side="left">
      <DrawerContent className="w-full max-w-md">
        <DrawerHeader>
          <div className="flex items-center justify-between gap-2 pe-8">
            <DrawerTitle>原著素材</DrawerTitle>
            <div className="flex items-center gap-1">
              <Button
                disabled={isRunning}
                onClick={onResetBlank}
                size="sm"
                type="button"
                variant="outline"
              >
                <Plus data-icon="start" />
                空白
              </Button>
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

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground-muted">
                    原文全文{rawText.trim() ? ` · ${rawText.length.toLocaleString()} 字` : ""}
                  </span>
                  {rawText.trim() ? (
                    <Button
                      disabled={isRunning}
                      onClick={onClearRawText}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      清空
                    </Button>
                  ) : null}
                </div>
                {splitChapters.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {splitChapters.map((chapter) => (
                      <Chip key={chapter.index} size="sm" variant="outline">
                        {String(chapter.index).padStart(2, "0")} {chapter.title}
                      </Chip>
                    ))}
                  </div>
                ) : null}
                <Textarea
                  className="min-h-[360px] font-mono text-xs leading-6"
                  inputSize="sm"
                  onChange={(event) => updateField("rawText", event.target.value || undefined)}
                  placeholder="粘贴小说全文…"
                  rows={16}
                  value={rawText}
                />
              </div>
            </div>
          </ScrollArea>
        </DrawerBody>

        <DrawerFooter>
          <Button
            className="w-full"
            disabled={isRunning || !rawText.trim()}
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
