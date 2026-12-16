import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertIcon, AlertTitle } from "@appica/ui-react/alert";
import { Button } from "@appica/ui-react/button";
import { Card, CardHeader, CardTitle } from "@appica/ui-react/card";
import { Input } from "@appica/ui-react/input";
import { Spinner } from "@appica/ui-react/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@appica/ui-react/tabs";
import { Textarea } from "@appica/ui-react/textarea";
import { Copy, Download, Refresh, Robot, Upload } from "@appica/icons-react";
import type { ScreenplayDocument } from "../types/screenplay";
import { StructuredEditor, type EditorSection } from "./structured-editor";

export interface Notice {
  tone: "info" | "success" | "error";
  title: string;
  description?: string;
}

type ResultTab = EditorSection | "toml";

interface ResultPanelProps {
  screenplay: ScreenplayDocument | null;
  originalToml: string;
  tomlText: string;
  tomlError: string;
  notice: Notice | null;
  isRunning: boolean;
  runKind: "generate" | "continue" | null;
  instruction: string;
  onInstructionChange: (value: string) => void;
  onContinue: () => void;
  onRegenerate: () => void;
  onTomlChange: (value: string) => void;
  onScreenplayChange: (next: ScreenplayDocument) => void;
  onImportToml: (file: File) => void;
  onExportToml: () => void;
  onCopyToml: () => void;
  onReset: () => void;
}

function formatElapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function ResultPanel({
  screenplay,
  originalToml,
  tomlText,
  tomlError,
  notice,
  isRunning,
  runKind,
  instruction,
  onInstructionChange,
  onContinue,
  onRegenerate,
  onTomlChange,
  onScreenplayChange,
  onImportToml,
  onExportToml,
  onCopyToml,
  onReset,
}: ResultPanelProps) {
  const [tab, setTab] = useState<ResultTab>("scenes");
  const [elapsed, setElapsed] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isRunning) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, runKind]);

  const hasToml = tomlText.trim().length > 0;
  const noticeVariant = notice?.tone === "success" ? "success" : notice?.tone === "error" ? "error" : "info";

  return (
    <Card frame="solid" inset={false} className="flex min-h-[70vh] flex-col">
      <CardHeader className="flex-none flex-row items-center justify-between gap-4 border-b border-border p-5">
        <CardTitle className="min-w-0 flex-1 truncate text-base">
          {screenplay?.source.title || "剧本工作区"}
        </CardTitle>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          <Button
            disabled={isRunning}
            onClick={() => fileInputRef.current?.click()}
            size="sm"
            type="button"
            variant="outline"
          >
            <Upload data-icon="start" />
            导入
          </Button>
          <Button
            disabled={!hasToml || isRunning}
            onClick={onExportToml}
            size="sm"
            type="button"
            variant="outline"
          >
            <Download data-icon="start" />
            导出
          </Button>
          <Button
            disabled={!originalToml || isRunning}
            onClick={onReset}
            size="sm"
            type="button"
            variant="ghost"
          >
            <Refresh data-icon="start" />
            恢复初稿
          </Button>
          <input
            accept=".toml,text/plain"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onImportToml(file);
              event.target.value = "";
            }}
            ref={fileInputRef}
            type="file"
          />
        </div>
      </CardHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-4 p-5">
        {isRunning ? (
          <Alert layout="inline" variant="info">
            <AlertIcon>
              <Spinner className="text-base" />
            </AlertIcon>
            <AlertTitle>{runKind === "continue" ? "正在继续修改剧本" : "正在构建剧本"}</AlertTitle>
            <AlertDescription>已运行 {formatElapsed(elapsed)}</AlertDescription>
          </Alert>
        ) : null}

        {notice ? (
          <Alert variant={noticeVariant}>
            <AlertTitle>{notice.title}</AlertTitle>
            {notice.description ? <AlertDescription>{notice.description}</AlertDescription> : null}
          </Alert>
        ) : null}

        {screenplay && !isRunning ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-background-muted p-3 sm:flex-row sm:items-center">
            <p className="shrink-0 text-sm font-medium">继续修改</p>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Input
                aria-label="继续修改指令"
                inputSize="sm"
                onChange={(event) => onInstructionChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && instruction.trim()) {
                    onContinue();
                  }
                }}
                placeholder="例如：把第三场拆成两场，并统一人物称呼"
                value={instruction}
              />
              <Button onClick={onContinue} size="sm" type="button">
                继续迭代
              </Button>
              <Button onClick={onRegenerate} size="sm" type="button" variant="ghost">
                重新生成
              </Button>
            </div>
          </div>
        ) : null}

        {screenplay ? (
          <div className={isRunning ? "pointer-events-none opacity-50" : ""}>
            <Tabs
              className="flex flex-col gap-3"
              onValueChange={(value) => {
                if (typeof value === "string") {
                  setTab(value as ResultTab);
                }
              }}
              value={tab}
              variant="pill"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <TabsList>
                  <TabsTrigger value="scenes">场景</TabsTrigger>
                  <TabsTrigger value="characters">角色</TabsTrigger>
                  <TabsTrigger value="locations">地点</TabsTrigger>
                  <TabsTrigger value="toml">文本</TabsTrigger>
                </TabsList>

                {tab === "toml" ? (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-foreground-muted">
                      {tomlText.split(/\r?\n/).length} 行，{tomlText.length} 字符
                    </span>
                    <Button
                      disabled={!hasToml || isRunning}
                      onClick={onCopyToml}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <Copy data-icon="start" />
                      复制文本
                    </Button>
                  </div>
                ) : null}
              </div>

              <TabsContent className="pt-1" value="scenes">
                <StructuredEditor onChange={onScreenplayChange} screenplay={screenplay} section="scenes" />
              </TabsContent>
              <TabsContent className="pt-1" value="characters">
                <StructuredEditor onChange={onScreenplayChange} screenplay={screenplay} section="characters" />
              </TabsContent>
              <TabsContent className="pt-1" value="locations">
                <StructuredEditor onChange={onScreenplayChange} screenplay={screenplay} section="locations" />
              </TabsContent>
              <TabsContent className="pt-1" value="toml">
                <div className="space-y-2">
                  {tomlError ? (
                    <Alert variant="error">
                      <AlertTitle>文本解析失败</AlertTitle>
                      <AlertDescription>{tomlError}</AlertDescription>
                    </Alert>
                  ) : null}
                  <Textarea
                    className="min-h-[540px] font-mono text-xs leading-6"
                    inputSize="sm"
                    onChange={(event) => onTomlChange(event.target.value)}
                    spellCheck={false}
                    value={tomlText}
                  />
                </div>
              </TabsContent>
            </Tabs>
          </div>
        ) : isRunning ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-background-subtle">
              <Robot className="size-5 text-foreground-muted" />
            </div>
            <h3 className="text-sm font-medium">正在工作</h3>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-background-subtle">
              <Robot className="size-5 text-foreground-muted" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-medium">等待开始</h3>
              <p className="text-sm text-foreground-muted">
                在左侧填写作品信息与至少 3 个章节，然后开始生成。
              </p>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
