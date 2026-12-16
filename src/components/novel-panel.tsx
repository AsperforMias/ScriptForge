import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@appica/ui-react/alert";
import { Button } from "@appica/ui-react/button";
import {
  Card,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@appica/ui-react/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@appica/ui-react/collapsible";
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { Separator } from "@appica/ui-react/separator";
import { Spinner } from "@appica/ui-react/spinner";
import { Textarea } from "@appica/ui-react/textarea";
import { useRef } from "react";
import { ArrowDown, ArrowRight, ArrowUp, ChevronRight, Plus, Trash, Upload } from "@appica/icons-react";
import {
  createEmptyChapterDraft,
  type WorkspaceFormValues,
  type WorkspaceSamplePresetId,
  workspaceSamplePresets,
} from "../features/workspace/form";

interface NovelPanelProps {
  draft: WorkspaceFormValues;
  activePresetId: WorkspaceSamplePresetId | null;
  error: string;
  isRunning: boolean;
  onDraftChange: (next: WorkspaceFormValues) => void;
  onLoadPreset: (presetId: WorkspaceSamplePresetId) => void;
  onResetBlank: () => void;
  onImportTxt: (file: File) => void;
  onClearRawText: () => void;
  onGenerate: () => void;
}

export function NovelPanel({
  draft,
  activePresetId,
  error,
  isRunning,
  onDraftChange,
  onLoadPreset,
  onResetBlank,
  onImportTxt,
  onClearRawText,
  onGenerate,
}: NovelPanelProps) {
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
    if (target < 0 || target >= draft.chapters.length) {
      return;
    }
    const chapters = [...draft.chapters];
    [chapters[index], chapters[target]] = [chapters[target], chapters[index]];
    onDraftChange({ ...draft, chapters });
  }

  function removeChapter(index: number) {
    if (draft.chapters.length <= 3) {
      return;
    }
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

  return (
    <Card frame="solid" inset={false} className="flex min-h-0 flex-col lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
      <CardHeader className="flex-none space-y-4 border-b border-border p-5">
        <CardTitle className="text-base">小说源文</CardTitle>

        <div className="flex flex-wrap gap-1.5">
          {workspaceSamplePresets.map((preset) => (
            <Button
              key={preset.id}
              size="sm"
              variant={activePresetId === preset.id ? "primary" : "outline"}
              onClick={() => onLoadPreset(preset.id)}
            >
              {preset.label}
            </Button>
          ))}
          <Button size="sm" variant="ghost" onClick={onResetBlank}>
            空白草稿
          </Button>
          <Button size="sm" variant="outline" onClick={() => txtInputRef.current?.click()}>
            <Upload data-icon="start" />
            导入 TXT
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
      </CardHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel>作品标题</FieldLabel>
            <Input
              inputSize="sm"
              onChange={(event) => updateField("title", event.target.value)}
              placeholder="夜雨疑云"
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
              placeholder="悬疑短剧"
              value={draft.style}
            />
          </Field>
          <Field>
            <FieldLabel>目标受众</FieldLabel>
            <Input
              inputSize="sm"
              onChange={(event) => updateField("audience", event.target.value)}
              placeholder="大众向"
              value={draft.audience}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel>补充要求</FieldLabel>
          <Textarea
            inputSize="sm"
            onChange={(event) => updateField("notesText", event.target.value)}
            placeholder="一行一条，例如：强化冲突、保留心理悬念"
            rows={3}
            value={draft.notesText}
          />
        </Field>

        <Separator />

        {draft.rawText?.trim() ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium">原文全文</h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-foreground-muted">
                  {draft.rawText.length.toLocaleString()} 字符
                </span>
                <Button disabled={isRunning} onClick={onClearRawText} size="sm" type="button" variant="ghost">
                  清除
                </Button>
              </div>
            </div>
            <Textarea
              className="font-mono text-xs leading-6"
              inputSize="sm"
              onChange={(event) => updateField("rawText", event.target.value)}
              rows={16}
              value={draft.rawText}
            />
          </div>
        ) : (
        <>
        <h3 className="text-sm font-medium">章节内容</h3>

        <div className="space-y-2">
          {draft.chapters.map((chapter, index) => (
            <Collapsible
              key={index}
              defaultOpen
              className="rounded-lg border border-border bg-background"
            >
              <CollapsibleTrigger className="group flex w-full items-center justify-between gap-2 px-3 py-2 text-left">
                <span className="flex min-w-0 items-center gap-2">
                  <ChevronRight className="size-4 shrink-0 text-foreground-muted transition-transform group-data-panel-open:rotate-90 motion-reduce:transition-none" />
                  <span className="font-mono text-xs text-foreground-muted">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="truncate text-sm font-medium">
                    {chapter.title || `第${index + 1}章`}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-foreground-muted">
                  {chapter.content.length.toLocaleString()} 字
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="space-y-3 border-t border-border p-3">
                  <Field>
                    <FieldLabel>章节标题</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) => updateChapter(index, { title: event.target.value })}
                      value={chapter.title}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>章节正文</FieldLabel>
                    <Textarea
                      className="text-sm leading-6"
                      inputSize="sm"
                      onChange={(event) => updateChapter(index, { content: event.target.value })}
                      placeholder="粘贴这一章的小说原文"
                      rows={6}
                      value={chapter.content}
                    />
                  </Field>
                  <div className="flex items-center gap-1">
                    <Button
                      disabled={index === 0 || isRunning}
                      onClick={() => moveChapter(index, -1)}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <ArrowUp data-icon="start" />
                      上移
                    </Button>
                    <Button
                      disabled={index === draft.chapters.length - 1 || isRunning}
                      onClick={() => moveChapter(index, 1)}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <ArrowDown data-icon="start" />
                      下移
                    </Button>
                    <Button
                      className="ms-auto text-error-emphasis hover:bg-error-soft"
                      disabled={draft.chapters.length <= 3 || isRunning}
                      onClick={() => removeChapter(index)}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <Trash data-icon="start" />
                      删除
                    </Button>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>

        <Button className="w-full" disabled={isRunning} onClick={addChapter} size="sm" type="button" variant="outline">
          <Plus data-icon="start" />
          添加章节
        </Button>
        </>
        )}
      </div>

      <CardFooter className="flex-col items-stretch gap-3 border-t border-border p-5">
        {error ? (
          <Alert variant="error">
            <AlertTitle>无法开始</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <Button className="w-full" disabled={isRunning} onClick={onGenerate} size="lg" type="button">
          {isRunning ? (
            <>
              <Spinner className="text-base" currentColor data-icon="start" variant="dots" />
              Agent 运行中…
            </>
          ) : (
            <>
              生成剧本初稿
              <ArrowRight data-icon="end" />
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
