import { useState } from "react";
import { Button } from "@appica/ui-react/button";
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
import { Textarea } from "@appica/ui-react/textarea";
import { Plus, Trash } from "@appica/icons-react";
import type {
  BeatType,
  InteriorExterior,
  JsonValue,
  Properties,
  ScreenplayBeat,
  ScreenplayDocument,
  ScreenplayEntity,
  ScreenplayRelation,
  ScreenplayScene,
} from "../types/screenplay";

export type EditorSection = "scenes" | "entities" | "relations";

interface StructuredEditorProps {
  section: EditorSection;
  screenplay: ScreenplayDocument;
  onChange: (next: ScreenplayDocument) => void;
}

const BEAT_TYPES: BeatType[] = ["action", "dialogue", "transition", "note"];
const INT_EXT_OPTIONS: InteriorExterior[] = ["INT", "EXT", "INT/EXT"];

function nextId(prefix: string, existing: string[], width = 0): string {
  let index = existing.length + 1;
  const format = (value: number) => (width > 0 ? String(value).padStart(width, "0") : String(value));
  let candidate = `${prefix}_${format(index)}`;
  while (existing.includes(candidate)) {
    index++;
    candidate = `${prefix}_${format(index)}`;
  }
  return candidate;
}

function parseChapterList(raw: string): number[] {
  const result: number[] = [];
  for (const token of raw.split(/[,，\s]+/)) {
    if (!token) continue;
    const value = Number(token);
    if (Number.isInteger(value) && value > 0 && !result.includes(value)) {
      result.push(value);
    }
  }
  return result;
}

function propertyText(value: JsonValue): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function nextPropertyKey(properties: Properties): string {
  for (let index = 1; ; index++) {
    const key = `property_${index}`;
    if (!(key in properties)) {
      return key;
    }
  }
}

function PropertiesEditor({
  properties,
  onChange,
}: {
  properties: Properties;
  onChange: (next: Properties) => void;
}) {
  const entries = Object.entries(properties);

  function replaceEntries(nextEntries: [string, JsonValue][]) {
    const next: Properties = {};
    for (const [key, value] of nextEntries) {
      if (key.trim()) {
        next[key] = value;
      }
    }
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground-muted">属性</span>
        <Button
          onClick={() => onChange({ ...properties, [nextPropertyKey(properties)]: "" })}
          size="sm"
          type="button"
          variant="ghost"
        >
          <Plus data-icon="start" />
          属性
        </Button>
      </div>
      {entries.length > 0 ? (
        <div className="space-y-2">
          {entries.map(([key, value], index) => (
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-2" key={`${key}-${index}`}>
              <Input
                aria-label="属性名"
                inputSize="sm"
                onChange={(event) => {
                  const next = entries.map(([entryKey, entryValue], i) =>
                    i === index ? ([event.target.value, entryValue] as [string, JsonValue]) : ([entryKey, entryValue] as [string, JsonValue]),
                  );
                  replaceEntries(next);
                }}
                placeholder="属性名"
                value={key}
              />
              <Input
                aria-label="属性值"
                inputSize="sm"
                onChange={(event) => {
                  const next = entries.map(([entryKey, entryValue], i) =>
                    i === index ? ([entryKey, event.target.value] as [string, JsonValue]) : ([entryKey, entryValue] as [string, JsonValue]),
                  );
                  replaceEntries(next);
                }}
                placeholder="属性值"
                value={propertyText(value)}
              />
              <Button
                aria-label={`删除属性 ${key}`}
                className="text-error-emphasis hover:bg-error-soft"
                onClick={() => replaceEntries(entries.filter((_, i) => i !== index))}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <Trash />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-foreground-muted">没有属性。</p>
      )}
    </div>
  );
}

function SceneEditor({ screenplay, onChange }: Omit<StructuredEditorProps, "section">) {
  const [selectedSceneId, setSelectedSceneId] = useState(screenplay.scenes[0]?.id ?? "");
  const currentScene =
    screenplay.scenes.find((scene) => scene.id === selectedSceneId) ?? screenplay.scenes[0] ?? null;
  const entityNames = new Map(screenplay.entities.map((entity) => [entity.id, entity.name]));

  function updateScene(sceneId: string, patch: Partial<ScreenplayScene>) {
    onChange({
      ...screenplay,
      scenes: screenplay.scenes.map((scene) => (scene.id === sceneId ? { ...scene, ...patch } : scene)),
    });
  }

  function addScene() {
    const ids = screenplay.scenes.map((scene) => scene.id);
    const id = nextId("scene", ids, 3);
    const defaultLocation = screenplay.entities.find((entity) => entity.type === "location") ?? screenplay.entities[0];
    const scene: ScreenplayScene = {
      id,
      title: "新场景",
      source_chapters: [1],
      slugline: {
        interior_exterior: "INT",
        location_id: defaultLocation?.id ?? "",
        time: "DAY",
      },
      summary: "",
      objective: "",
      beats: [{ type: "action", content: "" }],
      notes: { adaptation_reason: "", open_questions: [] },
    };
    onChange({ ...screenplay, scenes: [...screenplay.scenes, scene] });
    setSelectedSceneId(id);
  }

  function deleteScene(sceneId: string) {
    const remaining = screenplay.scenes.filter((scene) => scene.id !== sceneId);
    onChange({ ...screenplay, scenes: remaining });
    if (selectedSceneId === sceneId) {
      setSelectedSceneId(remaining[0]?.id ?? "");
    }
  }

  function updateBeat(scene: ScreenplayScene, beatIndex: number, patch: Partial<ScreenplayBeat>) {
    updateScene(scene.id, {
      beats: scene.beats.map((beat, index) => (index === beatIndex ? { ...beat, ...patch } : beat)),
    });
  }

  return (
    <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-2">
        <Button className="w-full" onClick={addScene} size="sm" type="button" variant="outline">
          <Plus data-icon="start" />
          新建场景
        </Button>
        <ScrollArea className="max-h-[520px] rounded-xl border border-border bg-background-muted">
          <div className="flex flex-col gap-1 p-1.5">
            {screenplay.scenes.map((scene, index) => (
              <button
                className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                  currentScene?.id === scene.id ? "bg-background shadow-sm"                     : "hover:bg-background-strong"
                }`}
                key={scene.id}
                onClick={() => setSelectedSceneId(scene.id)}
                type="button"
              >
                <span className="pt-0.5 font-mono text-xs text-foreground-muted">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{scene.title || "未命名场景"}</span>
                  <span className="mt-0.5 block truncate text-xs text-foreground-muted">
                    {scene.slugline?.interior_exterior || "—"},{" "}
                    {entityNames.get(scene.slugline?.location_id ?? "") || "未选地点"},{" "}
                    {scene.slugline?.time || "—"}
                  </span>
                </span>
              </button>
            ))}
            {screenplay.scenes.length === 0 ? (
              <p className="p-3 text-center text-xs text-foreground-muted">还没有场景</p>
            ) : null}
          </div>
        </ScrollArea>
      </div>

      {currentScene ? (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel>场景标题</FieldLabel>
              <Input
                inputSize="sm"
                onChange={(event) => updateScene(currentScene.id, { title: event.target.value })}
                value={currentScene.title}
              />
            </Field>
            <Field>
              <FieldLabel>来源章节</FieldLabel>
              <Input
                inputSize="sm"
                onChange={(event) =>
                  updateScene(currentScene.id, { source_chapters: parseChapterList(event.target.value) })
                }
                placeholder="1, 2, 3"
                value={currentScene.source_chapters.join(", ")}
              />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field>
              <FieldLabel>内外景</FieldLabel>
              <Select
                size="sm"
                value={currentScene.slugline.interior_exterior}
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    updateScene(currentScene.id, {
                      slugline: { ...currentScene.slugline, interior_exterior: value as InteriorExterior },
                    });
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INT_EXT_OPTIONS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel>地点实体</FieldLabel>
              <Select
                size="sm"
                value={currentScene.slugline.location_id || null}
                onValueChange={(value) => {
                  updateScene(currentScene.id, {
                    slugline: { ...currentScene.slugline, location_id: typeof value === "string" ? value : "" },
                  });
                }}
              >
                <SelectTrigger className="w-full" clearable>
                  <SelectValue placeholder="未选择" />
                </SelectTrigger>
                <SelectContent>
                  {screenplay.entities.map((entity) => (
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
                  updateScene(currentScene.id, {
                    slugline: { ...currentScene.slugline, time: event.target.value },
                  })
                }
                placeholder="NIGHT / DAY"
                value={currentScene.slugline.time}
              />
            </Field>
          </div>

          <Field>
            <FieldLabel>场景摘要</FieldLabel>
            <Textarea
              inputSize="sm"
              onChange={(event) => updateScene(currentScene.id, { summary: event.target.value })}
              rows={2}
              value={currentScene.summary}
            />
          </Field>

          <Field>
            <FieldLabel>场景目标</FieldLabel>
            <Input
              inputSize="sm"
              onChange={(event) => updateScene(currentScene.id, { objective: event.target.value })}
              placeholder="这一场要完成的具体动作"
              value={currentScene.objective ?? ""}
            />
          </Field>

          <div className="flex items-end justify-between gap-3">
            <h4 className="text-sm font-medium">Beats</h4>
            <Button
              onClick={() =>
                updateScene(currentScene.id, {
                  beats: [...currentScene.beats, { type: "action", content: "" }],
                })
              }
              size="sm"
              type="button"
              variant="outline"
            >
              <Plus data-icon="start" />
              Beat
            </Button>
          </div>

          <div className="space-y-2">
            {currentScene.beats.map((beat, beatIndex) => (
              <div className="space-y-3 rounded-xl border border-border p-3" key={beatIndex}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-foreground-muted">
                    BEAT {String(beatIndex + 1).padStart(2, "0")}
                  </span>
                  <Button
                    className="text-error-emphasis hover:bg-error-soft"
                    onClick={() =>
                      updateScene(currentScene.id, {
                        beats: currentScene.beats.filter((_, index) => index !== beatIndex),
                      })
                    }
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash data-icon="start" />
                    移除
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <Field>
                    <FieldLabel>类型</FieldLabel>
                    <Select
                      size="sm"
                      value={beat.type}
                      onValueChange={(value) => {
                        if (typeof value !== "string") return;
                        const type = value as BeatType;
                        updateBeat(currentScene, beatIndex, {
                          type,
                          entity_id: type === "dialogue" ? beat.entity_id ?? "" : undefined,
                        });
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BEAT_TYPES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {value}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  {beat.type === "dialogue" ? (
                    <Field>
                      <FieldLabel>说话实体</FieldLabel>
                      <Select
                        size="sm"
                        value={beat.entity_id || null}
                        onValueChange={(value) =>
                          updateBeat(currentScene, beatIndex, {
                            entity_id: typeof value === "string" ? value : "",
                          })
                        }
                      >
                        <SelectTrigger className="w-full" clearable>
                          <SelectValue placeholder="未选择" />
                        </SelectTrigger>
                        <SelectContent>
                          {screenplay.entities.map((entity) => (
                            <SelectItem key={entity.id} value={entity.id}>
                              {entity.name} ({entity.type})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  ) : (
                    <div />
                  )}

                  <Field>
                    <FieldLabel>情绪</FieldLabel>
                    <Input
                      inputSize="sm"
                      onChange={(event) =>
                        updateBeat(currentScene, beatIndex, { emotion: event.target.value })
                      }
                      placeholder="可选"
                      value={beat.emotion ?? ""}
                    />
                  </Field>
                </div>

                <Field>
                  <FieldLabel>内容</FieldLabel>
                  <Textarea
                    inputSize="sm"
                    onChange={(event) => updateBeat(currentScene, beatIndex, { content: event.target.value })}
                    rows={2}
                    value={beat.content}
                  />
                </Field>
              </div>
            ))}
            {currentScene.beats.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
                还没有 beats。
              </p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel>改编说明</FieldLabel>
              <Input
                inputSize="sm"
                onChange={(event) =>
                  updateScene(currentScene.id, {
                    notes: { ...(currentScene.notes ?? {}), adaptation_reason: event.target.value },
                  })
                }
                value={currentScene.notes?.adaptation_reason ?? ""}
              />
            </Field>
            <Field>
              <FieldLabel>待定问题（每行一条）</FieldLabel>
              <Textarea
                inputSize="sm"
                onChange={(event) =>
                  updateScene(currentScene.id, {
                    notes: {
                      ...(currentScene.notes ?? {}),
                      open_questions: event.target.value
                        .split(/\r?\n/)
                        .map((line) => line.trim())
                        .filter(Boolean),
                    },
                  })
                }
                rows={2}
                value={(currentScene.notes?.open_questions ?? []).join("\n")}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
            <code className="rounded bg-background-muted px-1.5 py-0.5 font-mono text-xs text-foreground-muted">
              {currentScene.id}
            </code>
            <Button
              className="text-error-emphasis hover:bg-error-soft"
              onClick={() => deleteScene(currentScene.id)}
              size="sm"
              type="button"
              variant="ghost"
            >
              <Trash data-icon="start" />
              删除场景
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-xl border border-dashed border-border p-8 text-center text-sm text-foreground-muted">
          还没有场景。
        </div>
      )}
    </div>
  );
}

function EntitiesEditor({ screenplay, onChange }: Omit<StructuredEditorProps, "section">) {
  function updateEntity(entityId: string, patch: Partial<ScreenplayEntity>) {
    onChange({
      ...screenplay,
      entities: screenplay.entities.map((entity) =>
        entity.id === entityId ? { ...entity, ...patch } : entity,
      ),
    });
  }

  function addEntity() {
    const ids = screenplay.entities.map((entity) => entity.id);
    const entity: ScreenplayEntity = {
      id: nextId("ent", ids),
      type: "character",
      name: "新实体",
      properties: {},
    };
    onChange({ ...screenplay, entities: [...screenplay.entities, entity] });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        {screenplay.entities.map((entity) => (
          <div className="space-y-3 rounded-xl border border-border p-4" key={entity.id}>
            <div className="flex items-center justify-between gap-2">
              <code className="rounded bg-background-muted px-1.5 py-0.5 font-mono text-xs text-foreground-muted">
                {entity.id}
              </code>
              <Button
                aria-label={`删除实体 ${entity.name}`}
                className="text-error-emphasis hover:bg-error-soft"
                onClick={() =>
                  onChange({
                    ...screenplay,
                    entities: screenplay.entities.filter((item) => item.id !== entity.id),
                    relations: screenplay.relations.filter(
                      (relation) => relation.from !== entity.id && relation.to !== entity.id,
                    ),
                  })
                }
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <Trash />
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>名称</FieldLabel>
                <Input
                  inputSize="sm"
                  onChange={(event) => updateEntity(entity.id, { name: event.target.value })}
                  value={entity.name}
                />
              </Field>
              <Field>
                <FieldLabel>类型</FieldLabel>
                <Input
                  inputSize="sm"
                  onChange={(event) => updateEntity(entity.id, { type: event.target.value })}
                  placeholder="character / location / organization / prop"
                  value={entity.type}
                />
              </Field>
            </div>

            <PropertiesEditor
              onChange={(properties) => updateEntity(entity.id, { properties })}
              properties={entity.properties ?? {}}
            />
          </div>
        ))}
      </div>
      {screenplay.entities.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
          还没有实体。
        </p>
      ) : null}
      <Button onClick={addEntity} size="sm" type="button" variant="outline">
        <Plus data-icon="start" />
        添加实体
      </Button>
    </div>
  );
}

function RelationsEditor({ screenplay, onChange }: Omit<StructuredEditorProps, "section">) {
  function updateRelation(relationId: string, patch: Partial<ScreenplayRelation>) {
    onChange({
      ...screenplay,
      relations: screenplay.relations.map((relation) =>
        relation.id === relationId ? { ...relation, ...patch } : relation,
      ),
    });
  }

  function addRelation() {
    if (screenplay.entities.length < 2) {
      return;
    }
    const ids = screenplay.relations.map((relation) => relation.id);
    const relation: ScreenplayRelation = {
      id: nextId("rel", ids),
      from: screenplay.entities[0].id,
      type: "related_to",
      to: screenplay.entities[1].id,
      properties: {},
    };
    onChange({ ...screenplay, relations: [...screenplay.relations, relation] });
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3">
        {screenplay.relations.map((relation) => (
          <div className="space-y-3 rounded-xl border border-border p-4" key={relation.id}>
            <div className="flex items-center justify-between gap-2">
              <code className="rounded bg-background-muted px-1.5 py-0.5 font-mono text-xs text-foreground-muted">
                {relation.id}
              </code>
              <Button
                aria-label={`删除关系 ${relation.id}`}
                className="text-error-emphasis hover:bg-error-soft"
                onClick={() =>
                  onChange({
                    ...screenplay,
                    relations: screenplay.relations.filter((item) => item.id !== relation.id),
                  })
                }
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <Trash />
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <Field>
                <FieldLabel>从</FieldLabel>
                <Select
                  size="sm"
                  value={relation.from || null}
                  onValueChange={(value) => {
                    if (typeof value === "string") updateRelation(relation.id, { from: value });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="选择实体" />
                  </SelectTrigger>
                  <SelectContent>
                    {screenplay.entities.map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name} ({entity.type})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>关系</FieldLabel>
                <Input
                  inputSize="sm"
                  onChange={(event) => updateRelation(relation.id, { type: event.target.value })}
                  placeholder="belongs_to / knows / located_at"
                  value={relation.type}
                />
              </Field>

              <Field>
                <FieldLabel>到</FieldLabel>
                <Select
                  size="sm"
                  value={relation.to || null}
                  onValueChange={(value) => {
                    if (typeof value === "string") updateRelation(relation.id, { to: value });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="选择实体" />
                  </SelectTrigger>
                  <SelectContent>
                    {screenplay.entities.map((entity) => (
                      <SelectItem key={entity.id} value={entity.id}>
                        {entity.name} ({entity.type})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <PropertiesEditor
              onChange={(properties) => updateRelation(relation.id, { properties })}
              properties={relation.properties ?? {}}
            />
          </div>
        ))}
      </div>

      {screenplay.relations.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
          还没有关系。
        </p>
      ) : null}

      <Button
        disabled={screenplay.entities.length < 2}
        onClick={addRelation}
        size="sm"
        type="button"
        variant="outline"
      >
        <Plus data-icon="start" />
        添加关系
      </Button>
    </div>
  );
}

export function StructuredEditor({ section, screenplay, onChange }: StructuredEditorProps) {
  if (section === "entities") {
    return <EntitiesEditor onChange={onChange} screenplay={screenplay} />;
  }
  if (section === "relations") {
    return <RelationsEditor onChange={onChange} screenplay={screenplay} />;
  }
  return <SceneEditor onChange={onChange} screenplay={screenplay} />;
}
