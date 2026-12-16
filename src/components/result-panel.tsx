"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@appica/ui-react/alert";
import { BorderBeam } from "@appica/ui-react/border-beam";
import { Button } from "@appica/ui-react/button";
import { CopyButton } from "@appica/ui-react/copy-button";
import { Input } from "@appica/ui-react/input";
import { Spinner } from "@appica/ui-react/spinner";
import { Textarea } from "@appica/ui-react/textarea";
import { Send2 } from "@appica/icons-react";
import type {
  WorkspaceFormValues,
  WorkspaceSamplePresetId,
} from "../features/workspace/form";
import type { TouchedTarget } from "../types/api";
import type { ScreenplayDocument } from "../types/screenplay";
import { IntakeStage } from "./intake-stage";
import { ScriptStudio } from "./script-studio";
import { StoryGraph } from "./story-graph";

export type StudioTab = "script" | "graph" | "text";

export interface ActivityEntry {
  id: string;
  turn: number;
  label: string;
  detail?: string;
  status: "running" | "done" | "error";
  timestamp: string;
}

interface ResultPanelProps {
  draft: WorkspaceFormValues;
  activePresetId: WorkspaceSamplePresetId | null;
  formError: string;
  onDraftChange: (next: WorkspaceFormValues) => void;
  onSelectPreset: (presetId: WorkspaceSamplePresetId) => void;
  onImportTxt: (file: File) => void;
  onClearRawText: () => void;
  onImportScript: () => void;
  onGenerate: () => void;
  screenplay: ScreenplayDocument | null;
  tomlText: string;
  tomlError: string;
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  selectedSceneId: string | null;
  onSelectScene: (id: string | null) => void;
  selectedEntityId: string | null;
  onSelectEntity: (id: string | null) => void;
  selectedRelationId: string | null;
  onSelectRelation: (id: string | null) => void;
  isRunning: boolean;
  liveStatus: string;
  activities: ActivityEntry[];
  touched: TouchedTarget | null;
  instruction: string;
  onInstructionChange: (value: string) => void;
  onContinue: (customInstruction?: string) => void;
  onStop: () => void;
  onTomlChange: (value: string) => void;
  onScreenplayChange: (next: ScreenplayDocument) => void;
}

function formatElapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function ResultPanel({
  draft,
  activePresetId,
  formError,
  onDraftChange,
  onSelectPreset,
  onImportTxt,
  onClearRawText,
  onImportScript,
  onGenerate,
  screenplay,
  tomlText,
  tomlError,
  activeTab,
  onTabChange,
  selectedSceneId,
  onSelectScene,
  selectedEntityId,
  onSelectEntity,
  selectedRelationId,
  onSelectRelation,
  isRunning,
  liveStatus,
  activities,
  touched,
  instruction,
  onInstructionChange,
  onContinue,
  onStop,
  onTomlChange,
  onScreenplayChange,
}: ResultPanelProps) {
  const [elapsed, setElapsed] = useState(0);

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
  }, [isRunning]);

  function handleInspectEntity(entityId: string) {
    onSelectRelation(null);
    onSelectEntity(entityId);
    onTabChange("graph");
  }

  function handleJumpToScene(sceneId: string) {
    onSelectScene(sceneId);
    onTabChange("script");
  }

  // 1. Intake before a screenplay exists
  if (!screenplay) {
    if (isRunning) {
      const recentSteps = activities.slice(-3);
      return (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6">
          <BorderBeam
            className="w-full max-w-md rounded-2xl"
            length={22}
            reveal
            speed={3.2}
            thickness={1.5}
          >
            <div className="flex flex-col items-center gap-5 rounded-2xl border border-border bg-background px-8 py-9 text-center shadow-sm">
              <div className="flex size-11 items-center justify-center rounded-xl bg-primary-subtle text-primary">
                <Spinner className="text-lg" currentColor />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground-intense">
                  {liveStatus || "正在构建剧本世界"}
                </p>
                <p className="font-mono text-xs text-foreground-muted">
                  {formatElapsed(elapsed)}
                </p>
              </div>

              {recentSteps.length > 0 ? (
                <div className="w-full space-y-1.5 border-t border-border-muted pt-3 text-left">
                  {recentSteps.map((step) => (
                    <div
                      className="flex items-center justify-between gap-2 text-xs text-foreground-muted"
                      key={step.id}
                    >
                      <span className="truncate">{step.label}</span>
                      {step.detail ? (
                        <span className="max-w-44 truncate font-mono text-foreground-subtle">
                          {step.detail}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              <Button onClick={onStop} size="sm" type="button" variant="ghost">
                停止
              </Button>
            </div>
          </BorderBeam>
        </div>
      );
    }

    return (
      <IntakeStage
        activePresetId={activePresetId}
        draft={draft}
        error={formError}
        onClearRawText={onClearRawText}
        onDraftChange={onDraftChange}
        onGenerate={onGenerate}
        onImportScript={onImportScript}
        onImportTxt={onImportTxt}
        onSelectPreset={onSelectPreset}
      />
    );
  }

  // 2. Active Studio Canvas
  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {activeTab === "script" ? (
        <ScriptStudio
          onChange={onScreenplayChange}
          onInspectEntity={handleInspectEntity}
          onSelectScene={onSelectScene}
          screenplay={screenplay}
          selectedSceneId={selectedSceneId}
          touched={touched}
        />
      ) : activeTab === "graph" ? (
        <StoryGraph
          onChange={onScreenplayChange}
          onJumpToScene={handleJumpToScene}
          onSelectEntity={onSelectEntity}
          onSelectRelation={onSelectRelation}
          screenplay={screenplay}
          selectedEntityId={selectedEntityId}
          selectedRelationId={selectedRelationId}
          touched={touched}
        />
      ) : (
        <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-3 px-4 pt-6 pb-28">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs text-foreground-muted">整份剧本文本</span>
            <CopyButton
              copiedLabel="已复制"
              label="复制"
              size="sm"
              value={tomlText}
              variant="ghost"
            >
              复制
            </CopyButton>
          </div>
          {tomlError ? (
            <Alert variant="error">
              <AlertTitle>格式错误</AlertTitle>
              <AlertDescription>{tomlError}</AlertDescription>
            </Alert>
          ) : null}
          <Textarea
            className="min-h-0 flex-1 resize-none rounded-2xl bg-background font-mono text-xs leading-6 shadow-sm"
            inputSize="sm"
            onChange={(event) => onTomlChange(event.target.value)}
            spellCheck={false}
            value={tomlText}
          />
        </div>
      )}

      {/* Stable Bottom Composer */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-30 flex justify-center">
        <BorderBeam
          className="pointer-events-auto w-full max-w-2xl rounded-2xl"
          length={18}
          reveal={isRunning}
          speed={3.2}
          thickness={1.5}
        >
          <div className="flex items-center gap-2 rounded-2xl border border-border-strong bg-background-soft p-1.5 shadow-lg backdrop-blur-xl">
            {isRunning ? (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2.5 px-3">
                  <Spinner className="text-sm text-primary" currentColor />
                  <span className="truncate text-sm font-medium text-foreground-intense">
                    {liveStatus || "正在推进剧本"}
                  </span>
                  <span className="ms-auto shrink-0 font-mono text-xs text-foreground-muted">
                    {formatElapsed(elapsed)}
                  </span>
                </div>
                <Button onClick={onStop} size="sm" type="button" variant="outline">
                  停止
                </Button>
              </>
            ) : (
              <>
                <Input
                  aria-label="修改指令"
                  className="flex-1 border-transparent bg-transparent shadow-none focus-within:ring-0"
                  inputSize="sm"
                  onChange={(event) => onInstructionChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && instruction.trim()) {
                      onContinue();
                    }
                  }}
                  placeholder="告诉 AI 接下来怎么改，例如：放大第二场冲突…"
                  value={instruction}
                />
                <Button
                  disabled={!instruction.trim()}
                  onClick={() => onContinue()}
                  size="sm"
                  type="button"
                >
                  <Send2 data-icon="start" />
                  修改
                </Button>
              </>
            )}
          </div>
        </BorderBeam>
      </div>
    </div>
  );
}
