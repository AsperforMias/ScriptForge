"use client";

import { useState } from "react";
import { Button } from "@appica/ui-react/button";
import { Chip } from "@appica/ui-react/chip";
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { ScrollArea } from "@appica/ui-react/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@appica/ui-react/select";
import { Separator } from "@appica/ui-react/separator";
import { Textarea } from "@appica/ui-react/textarea";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Pencil,
  Plus,
  Script,
  Trash,
} from "@appica/icons-react";
import {
  BEAT_TYPE_LABEL,
  BEAT_TYPES,
  INT_EXT_OPTIONS,
  getEntityLabel,
  nextId,
  parseChapterList,
} from "../lib/screenplay-helpers";
import type { TouchedTarget } from "../types/api";
import type {
  BeatType,
  InteriorExterior,
  ScreenplayBeat,
  ScreenplayDocument,
  ScreenplayScene,
} from "../types/screenplay";
import { EntityPreview } from "./entity-preview";

interface ScriptStudioProps {
  screenplay: ScreenplayDocument;
  onChange: (next: ScreenplayDocument) => void;
  selectedSceneId: string | null;
  onSelectScene: (id: string | null) => void;
  onInspectEntity: (entityId: string) => void;
  touched?: TouchedTarget | null;
}

export function ScriptStudio({
  screenplay,
  onChange,
  selectedSceneId,
  onSelectScene,
  onInspectEntity,
  touched,
}: ScriptStudioProps) {
  const [mode, setMode] = useState<"sheet" | "form">("sheet");
  const [editingBeatIndex, setEditingBeatIndex] = useState<number | null>(null);

  const currentScene =
    screenplay.scenes.find((scene) => scene.id === selectedSceneId) ??
    screenplay.scenes[0] ??
    null;

  const entityOptions = screenplay.entities;

  function updateScene(sceneId: string, updater: (scene: ScreenplayScene) => ScreenplayScene) {
    onChange({
      ...screenplay,
      scenes: screenplay.scenes.map((scene) => (scene.id === sceneId ? updater(scene) : scene)),
    });
  }

  function addScene() {
    const id = nextId("scene", screenplay.scenes.map((scene) => scene.id), 3);
    const defaultLocation = entityOptions[0]?.id ?? "";
    const nextScene: ScreenplayScene = {
      id,
      title: `新场景 ${screenplay.scenes.length + 1}`,
      source_chapters: [1],
      slugline: {
        interior_exterior: "INT",
        location_id: defaultLocation,
        time: "NIGHT",
      },
      summary: "",
      objective: "",
      beats: [{ type: "action", content: "" }],
      notes: { adaptation_reason: "", open_questions: [] },
    };
    onChange({ ...screenplay, scenes: [...screenplay.scenes, nextScene] });
    onSelectScene(id);
    setEditingBeatIndex(0);
  }

  function moveScene(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= screenplay.scenes.length) return;
    const scenes = [...screenplay.scenes];
    [scenes[index], scenes[target]] = [scenes[target], scenes[index]];
    onChange({ ...screenplay, scenes });
  }

  function removeScene(sceneId: string) {
    const remaining = screenplay.scenes.filter((scene) => scene.id !== sceneId);
    onChange({ ...screenplay, scenes: remaining });
    if (currentScene?.id === sceneId) {
      onSelectScene(remaining[0]?.id ?? null);
    }
  }

  function addBeat(type: BeatType) {
    if (!currentScene) return;
    const beat: ScreenplayBeat = {
      type,
      content: "",
      ...(type === "dialogue" && entityOptions[0] ? { entity_id: entityOptions[0].id } : {}),
    };
    const nextIndex = currentScene.beats.length;
    updateScene(currentScene.id, (scene) => ({
      ...scene,
      beats: [...scene.beats, beat],
    }));
    setEditingBeatIndex(nextIndex);
  }

  function updateBeat(beatIndex: number, patch: Partial<ScreenplayBeat>) {
    if (!currentScene) return;
    updateScene(currentScene.id, (scene) => ({
      ...scene,
      beats: scene.beats.map((beat, idx) => (idx === beatIndex ? { ...beat, ...patch } : beat)),
    }));
  }

  function moveBeat(beatIndex: number, direction: -1 | 1) {
    if (!currentScene) return;
    const target = beatIndex + direction;
    if (target < 0 || target >= currentScene.beats.length) return;
    updateScene(currentScene.id, (scene) => {
      const beats = [...scene.beats];
      [beats[beatIndex], beats[target]] = [beats[target], beats[beatIndex]];
      return { ...scene, beats };
    });
    if (editingBeatIndex === beatIndex) {
      setEditingBeatIndex(target);
    }
  }

  function removeBeat(beatIndex: number) {
    if (!currentScene) return;
    updateScene(currentScene.id, (scene) => ({
      ...scene,
      beats: scene.beats.filter((_, idx) => idx !== beatIndex),
    }));
    setEditingBeatIndex(null);
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-screen-2xl flex-1 flex-col gap-6 px-4 pt-6 lg:flex-row lg:px-6">
      {/* Quiet Borderless Scene Outline Rail */}
      <aside className="flex shrink-0 flex-col gap-2 lg:w-56">
        <div className="flex items-center justify-between gap-2 px-2">
          <span className="text-xs font-medium tracking-wide text-foreground-muted">
            场次 · {screenplay.scenes.length}
          </span>
          <Button onClick={addScene} size="sm" type="button" variant="ghost">
            <Plus data-icon="start" />
            新建
          </Button>
        </div>

        <ScrollArea className="min-h-0 flex-1 lg:pb-24">
          <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-x-visible lg:pb-0">
            {screenplay.scenes.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-foreground-muted">
                暂无场景
              </div>
            ) : (
              screenplay.scenes.map((scene, index) => {
                const active = currentScene?.id === scene.id;
                const isLive = touched?.kind === "scene" && touched.id === scene.id;
                return (
                  <div
                    className={`group relative flex shrink-0 items-start gap-2 rounded-xl px-2.5 py-2 transition-all lg:shrink ${
                      active
                        ? "bg-background shadow-xs ring-1 ring-border"
                        : "hover:bg-background-soft"
                    }`}
                    key={scene.id}
                  >
                    <button
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                      onClick={() => {
                        onSelectScene(scene.id);
                        setEditingBeatIndex(null);
                      }}
                      type="button"
                    >
                      <span className="mt-0.5 flex items-center gap-1 font-mono text-xs text-foreground-muted">
                        {isLive ? (
                          <span className="size-1.5 rounded-full bg-primary" />
                        ) : null}
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground-intense">
                          {scene.title || scene.id}
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-xs text-foreground-muted">
                          {scene.slugline.interior_exterior} ·{" "}
                          {getEntityLabel(entityOptions, scene.slugline.location_id) || "未定地点"}
                        </span>
                      </span>
                    </button>

                    <div className="flex shrink-0 flex-col opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        aria-label="上移场次"
                        className="rounded p-0.5 text-foreground-muted hover:bg-background-muted hover:text-foreground disabled:opacity-30"
                        disabled={index === 0}
                        onClick={() => moveScene(index, -1)}
                        type="button"
                      >
                        <ArrowUp className="size-3" />
                      </button>
                      <button
                        aria-label="下移场次"
                        className="rounded p-0.5 text-foreground-muted hover:bg-background-muted hover:text-foreground disabled:opacity-30"
                        disabled={index === screenplay.scenes.length - 1}
                        onClick={() => moveScene(index, 1)}
                        type="button"
                      >
                        <ArrowDown className="size-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>
      </aside>

      {/* Hero Editorial Screenplay Paper Sheet (True Visual Center of Gravity) */}
      <div className="flex min-h-0 min-w-0 flex-1 justify-center">
      {currentScene ? (
        <div className="flex min-h-0 w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-sm lg:mb-24">
          {/* Quiet Stage Header */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-muted px-6 py-3">
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-border bg-background-muted p-0.5">
                <button
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    mode === "sheet"
                      ? "bg-background text-foreground-intense shadow-2xs"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                  onClick={() => setMode("sheet")}
                  type="button"
                >
                  <Eye className="size-3.5" />
                  成稿
                </button>
                <button
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    mode === "form"
                      ? "bg-background text-foreground-intense shadow-2xs"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                  onClick={() => setMode("form")}
                  type="button"
                >
                  <Pencil className="size-3.5" />
                  结构
                </button>
              </div>

              {currentScene.source_chapters.length > 0 ? (
                <div className="hidden items-center gap-1 sm:flex">
                  {currentScene.source_chapters.map((chapterIndex) => (
                    <Chip key={chapterIndex} size="sm" variant="soft">
                      第 {chapterIndex} 章
                    </Chip>
                  ))}
                </div>
              ) : null}
            </div>

            <Button
              className="text-foreground-muted hover:bg-error-soft hover:text-error-emphasis"
              onClick={() => removeScene(currentScene.id)}
              size="sm"
              type="button"
              variant="ghost"
            >
              <Trash data-icon="start" />
              删除场次
            </Button>
          </div>

          {mode === "sheet" ? (
            <ScrollArea className="min-h-0 flex-1">
              <div className="sf-animate-in mx-auto max-w-2xl space-y-7 px-6 py-9 sm:px-12">
                {/* Slugline */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs tracking-wide text-foreground-muted">
                    <span className="font-semibold text-foreground">
                      {currentScene.slugline.interior_exterior}.
                    </span>
                    {currentScene.slugline.location_id ? (
                      <EntityPreview
                        className="font-mono text-xs font-semibold text-foreground-intense"
                        entityId={currentScene.slugline.location_id}
                        onInspectEntity={onInspectEntity}
                        screenplay={screenplay}
                      />
                    ) : (
                      <span>未指定地点</span>
                    )}
                    <span>—</span>
                    <span>{currentScene.slugline.time || "TIME"}</span>
                  </div>

                  {/* Seamless Title */}
                  <input
                    aria-label="场景标题"
                    className="w-full bg-transparent text-2xl font-semibold tracking-tight text-foreground-intense outline-none placeholder:text-foreground-subtle"
                    onChange={(event) =>
                      updateScene(currentScene.id, (scene) => ({
                        ...scene,
                        title: event.target.value,
                      }))
                    }
                    placeholder="无标题场次"
                    value={currentScene.title}
                  />

                  {/* Objective & Summary */}
                  {currentScene.summary || currentScene.objective ? (
                    <div className="space-y-1 border-l-2 border-border-strong pl-3.5 text-sm leading-6 text-foreground-muted">
                      {currentScene.summary ? <p>{currentScene.summary}</p> : null}
                      {currentScene.objective ? (
                        <p className="text-xs text-foreground-subtle">
                          戏剧目标：{currentScene.objective}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <Separator />

                {/* Screenplay Beats Flow */}
                <div className="space-y-4">
                  {currentScene.beats.map((beat, index) => {
                    const isEditing = editingBeatIndex === index;
                    return (
                      <div
                        className={`group relative rounded-xl px-4 py-3 transition-colors ${
                          isEditing
                            ? "bg-background-subtle ring-1 ring-border-strong"
                            : "hover:bg-background-subtle"
                        }`}
                        key={index}
                        onClick={() => {
                          if (!isEditing) setEditingBeatIndex(index);
                        }}
                      >
                        {/* Quiet Hover / Active Action Strip */}
                        <div
                          className={`absolute top-2 right-2 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-background-soft p-0.5 backdrop-blur-md transition-opacity ${
                            isEditing ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                          }`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <button
                            aria-label="上移"
                            className="rounded p-1 text-foreground-muted hover:bg-background-muted hover:text-foreground disabled:opacity-30"
                            disabled={index === 0}
                            onClick={() => moveBeat(index, -1)}
                            type="button"
                          >
                            <ArrowUp className="size-3.5" />
                          </button>
                          <button
                            aria-label="下移"
                            className="rounded p-1 text-foreground-muted hover:bg-background-muted hover:text-foreground disabled:opacity-30"
                            disabled={index === currentScene.beats.length - 1}
                            onClick={() => moveBeat(index, 1)}
                            type="button"
                          >
                            <ArrowDown className="size-3.5" />
                          </button>
                          <button
                            aria-label="移除片段"
                            className="rounded p-1 text-foreground-muted hover:bg-error-soft hover:text-error-emphasis"
                            onClick={() => removeBeat(index)}
                            type="button"
                          >
                            <Trash className="size-3.5" />
                          </button>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2.5 pt-1" onClick={(event) => event.stopPropagation()}>
                            <div className="flex flex-wrap items-center gap-2 pr-20">
                              <Select
                                onValueChange={(value) => {
                                  if (typeof value === "string") {
                                    updateBeat(index, {
                                      type: value as BeatType,
                                      entity_id: value === "dialogue" ? beat.entity_id : undefined,
                                    });
                                  }
                                }}
                                size="sm"
                                value={beat.type}
                              >
                                <SelectTrigger className="w-28">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {BEAT_TYPES.map((type) => (
                                    <SelectItem key={type} value={type}>
                                      {BEAT_TYPE_LABEL[type]}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>

                              {beat.type === "dialogue" ? (
                                <Select
                                  onValueChange={(value) =>
                                    updateBeat(index, {
                                      entity_id: typeof value === "string" ? value : undefined,
                                    })
                                  }
                                  size="sm"
                                  value={beat.entity_id || null}
                                >
                                  <SelectTrigger className="w-40" clearable>
                                    <SelectValue placeholder="说话实体" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {entityOptions.map((entity) => (
                                      <SelectItem key={entity.id} value={entity.id}>
                                        {entity.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : null}

                              <Input
                                aria-label="情绪或提示"
                                className="w-32"
                                inputSize="sm"
                                onChange={(event) => updateBeat(index, { emotion: event.target.value })}
                                placeholder="情绪 / 语气"
                                value={beat.emotion ?? ""}
                              />
                            </div>

                            <Textarea
                              autoFocus
                              className="text-sm leading-7"
                              inputSize="sm"
                              onChange={(event) => updateBeat(index, { content: event.target.value })}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  setEditingBeatIndex(null);
                                }
                              }}
                              placeholder="写下动作、对白或镜头调度…"
                              rows={3}
                              value={beat.content}
                            />
                          </div>
                        ) : beat.type === "dialogue" ? (
                          <div className="mx-auto max-w-md space-y-1.5 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {beat.entity_id ? (
                                <EntityPreview
                                  className="text-sm font-semibold tracking-wide text-foreground-intense"
                                  entityId={beat.entity_id}
                                  onInspectEntity={onInspectEntity}
                                  screenplay={screenplay}
                                />
                              ) : (
                                <span className="text-sm font-semibold text-foreground-muted">
                                  未指定角色
                                </span>
                              )}
                              {beat.emotion ? (
                                <span className="text-xs text-foreground-muted">
                                  （{beat.emotion}）
                                </span>
                              ) : null}
                            </div>
                            <p className="text-sm leading-7 text-foreground">
                              {beat.content || "点击输入对白…"}
                            </p>
                          </div>
                        ) : beat.type === "transition" ? (
                          <p className="text-right font-mono text-xs font-semibold tracking-wider text-foreground-muted uppercase">
                            {beat.content || "CUT TO:"}
                          </p>
                        ) : beat.type === "note" ? (
                          <div className="border-l-2 border-primary-muted pl-3 text-xs leading-6 text-foreground-muted italic">
                            {beat.content || "点击输入备注…"}
                          </div>
                        ) : (
                          <p className="text-sm leading-7 text-foreground">
                            {beat.content || "点击输入动作描写…"}
                            {beat.emotion ? (
                              <span className="ms-2 font-mono text-xs text-foreground-subtle">
                                [{beat.emotion}]
                              </span>
                            ) : null}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Quick-add Beat Strip */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2">
                  {BEAT_TYPES.map((type) => (
                    <Button
                      key={type}
                      onClick={() => addBeat(type)}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      <Plus data-icon="start" />
                      {BEAT_TYPE_LABEL[type]}
                    </Button>
                  ))}
                </div>

                {/* Adaptation Notes Footer */}
                {(currentScene.notes?.adaptation_reason ||
                  (currentScene.notes?.open_questions?.length ?? 0) > 0) ? (
                  <>
                    <Separator />
                    <div className="grid grid-cols-1 gap-4 text-xs text-foreground-muted sm:grid-cols-2">
                      {currentScene.notes?.adaptation_reason ? (
                        <div className="space-y-1">
                          <span className="font-medium text-foreground">改编意图</span>
                          <p className="leading-6">{currentScene.notes.adaptation_reason}</p>
                        </div>
                      ) : null}
                      {(currentScene.notes?.open_questions?.length ?? 0) > 0 ? (
                        <div className="space-y-1">
                          <span className="font-medium text-foreground">待定线索</span>
                          <ul className="list-disc space-y-0.5 ps-4 leading-6">
                            {currentScene.notes?.open_questions?.map((q, idx) => (
                              <li key={idx}>{q}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>
            </ScrollArea>
          ) : (
            <ScrollArea className="min-h-0 flex-1">
              <div className="space-y-5 p-6">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                  <Field>
                    <FieldLabel>场景标题</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          title: event.target.value,
                        }))
                      }
                      value={currentScene.title}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>来源章节</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          source_chapters: parseChapterList(event.target.value),
                        }))
                      }
                      placeholder="1, 2"
                      value={currentScene.source_chapters.join(", ")}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field>
                    <FieldLabel>内外景</FieldLabel>
                    <Select
                      onValueChange={(value) => {
                        if (typeof value === "string") {
                          updateScene(currentScene.id, (scene) => ({
                            ...scene,
                            slugline: {
                              ...scene.slugline,
                              interior_exterior: value as InteriorExterior,
                            },
                          }));
                        }
                      }}
                      size="sm"
                      value={currentScene.slugline.interior_exterior}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INT_EXT_OPTIONS.map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel>地点实体</FieldLabel>
                    <Select
                      onValueChange={(value) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          slugline: {
                            ...scene.slugline,
                            location_id: typeof value === "string" ? value : "",
                          },
                        }))
                      }
                      size="sm"
                      value={currentScene.slugline.location_id || null}
                    >
                      <SelectTrigger className="w-full" clearable>
                        <SelectValue placeholder="选择地点实体" />
                      </SelectTrigger>
                      <SelectContent>
                        {entityOptions.map((entity) => (
                          <SelectItem key={entity.id} value={entity.id}>
                            {entity.name} ({entity.type})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel>时间</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          slugline: { ...scene.slugline, time: event.target.value },
                        }))
                      }
                      placeholder="NIGHT / DAY"
                      value={currentScene.slugline.time}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>场景摘要</FieldLabel>
                    <Textarea
                      inputSize="sm"
                      onChange={(event) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          summary: event.target.value,
                        }))
                      }
                      rows={3}
                      value={currentScene.summary}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>戏剧目标</FieldLabel>
                    <Textarea
                      inputSize="sm"
                      onChange={(event) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          objective: event.target.value,
                        }))
                      }
                      rows={3}
                      value={currentScene.objective ?? ""}
                    />
                  </Field>
                </div>

                <Separator />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>改编意图</FieldLabel>
                    <Textarea
                      inputSize="sm"
                      onChange={(event) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          notes: { ...scene.notes, adaptation_reason: event.target.value },
                        }))
                      }
                      rows={3}
                      value={currentScene.notes?.adaptation_reason ?? ""}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>待定线索（每行一条）</FieldLabel>
                    <Textarea
                      inputSize="sm"
                      onChange={(event) =>
                        updateScene(currentScene.id, (scene) => ({
                          ...scene,
                          notes: {
                            ...scene.notes,
                            open_questions: event.target.value
                              .split(/\r?\n/)
                              .map((line) => line.trim())
                              .filter(Boolean),
                          },
                        }))
                      }
                      rows={3}
                      value={(currentScene.notes?.open_questions ?? []).join("\n")}
                    />
                  </Field>
                </div>
              </div>
            </ScrollArea>
          )}
        </div>
      ) : (
        <div className="flex min-h-[420px] w-full max-w-3xl flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-background p-8 text-center shadow-sm lg:mb-24">
          <Script className="size-6 text-foreground-muted" />
          <p className="text-sm text-foreground-muted">暂无场景</p>
          <Button onClick={addScene} size="sm" type="button" variant="outline">
            <Plus data-icon="start" />
            新建第一场
          </Button>
        </div>
      )}
      </div>
      {/* Balancing spacer on xl screens so paper sheet sits dead-center */}
      <div className="hidden w-56 shrink-0 xl:block" />
    </div>
  );
}
