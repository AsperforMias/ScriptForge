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
  CharacterRole,
  InteriorExterior,
  ScreenplayBeat,
  ScreenplayCharacter,
  ScreenplayDocument,
  ScreenplayLocation,
  ScreenplayScene,
} from "../types/screenplay";

export type EditorSection = "scenes" | "characters" | "locations";

interface StructuredEditorProps {
  section: EditorSection;
  screenplay: ScreenplayDocument;
  onChange: (next: ScreenplayDocument) => void;
}

const ROLE_OPTIONS: { value: CharacterRole; label: string }[] = [
  { value: "protagonist", label: "主角" },
  { value: "supporting", label: "配角" },
  { value: "antagonist", label: "对立角色" },
  { value: "narrator", label: "叙述视角" },
  { value: "other", label: "其他人物" },
];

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

function parseAliases(raw: string): string[] {
  return raw
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function SceneEditor({ screenplay, onChange }: Omit<StructuredEditorProps, "section">) {
  const [selectedSceneId, setSelectedSceneId] = useState(screenplay.scenes[0]?.id ?? "");
  const currentScene =
    screenplay.scenes.find((scene) => scene.id === selectedSceneId) ?? screenplay.scenes[0] ?? null;
  const locationNames = new Map(screenplay.locations.map((location) => [location.id, location.name]));

  function updateScene(sceneId: string, patch: Partial<ScreenplayScene>) {
    onChange({
      ...screenplay,
      scenes: screenplay.scenes.map((scene) => (scene.id === sceneId ? { ...scene, ...patch } : scene)),
    });
  }

  function addScene() {
    const ids = screenplay.scenes.map((scene) => scene.id);
    const id = nextId("scene", ids, 3);
    const scene: ScreenplayScene = {
      id,
      title: "新场景",
      source_chapters: [1],
      slugline: {
        interior_exterior: "INT",
        location_id: screenplay.locations[0]?.id ?? "",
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
                  currentScene?.id === scene.id
                    ? "bg-background shadow-sm"
                    : "hover:bg-background-soft"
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
                    {scene.slugline?.interior_exterior || "—"} ·{" "}
                    {locationNames.get(scene.slugline?.location_id ?? "") || "未选地点"} ·{" "}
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
              <FieldLabel>地点</FieldLabel>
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
                  {screenplay.locations.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name}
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
              <div className="space-y-3 rounded-lg border border-border p-3" key={beatIndex}>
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
                          character_id: type === "dialogue" ? beat.character_id ?? "" : undefined,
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
                      <FieldLabel>角色</FieldLabel>
                      <Select
                        size="sm"
                        value={beat.character_id || null}
                        onValueChange={(value) =>
                          updateBeat(currentScene, beatIndex, {
                            character_id: typeof value === "string" ? value : "",
                          })
                        }
                      >
                        <SelectTrigger className="w-full" clearable>
                          <SelectValue placeholder="未选择" />
                        </SelectTrigger>
                        <SelectContent>
                          {screenplay.characters.map((character) => (
                            <SelectItem key={character.id} value={character.id}>
                              {character.name}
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
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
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
        <div className="flex items-center justify-center rounded-lg border border-dashed border-border p-8 text-center text-sm text-foreground-muted">
          还没有场景，点击左侧「新建场景」或让 Agent 继续生成。
        </div>
      )}
    </div>
  );
}

function CharactersEditor({ screenplay, onChange }: Omit<StructuredEditorProps, "section">) {
  function updateCharacter(characterId: string, patch: Partial<ScreenplayCharacter>) {
    onChange({
      ...screenplay,
      characters: screenplay.characters.map((character) =>
        character.id === characterId ? { ...character, ...patch } : character,
      ),
    });
  }

  function addCharacter() {
    const ids = screenplay.characters.map((character) => character.id);
    const character: ScreenplayCharacter = {
      id: nextId("char", ids),
      name: "新角色",
      aliases: [],
      role: "supporting",
      description: "",
    };
    onChange({ ...screenplay, characters: [...screenplay.characters, character] });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        {screenplay.characters.map((character) => (
          <div className="space-y-3 rounded-lg border border-border p-4" key={character.id}>
            <div className="flex items-center justify-between gap-2">
              <code className="rounded bg-background-muted px-1.5 py-0.5 font-mono text-xs text-foreground-muted">
                {character.id}
              </code>
              <Button
                aria-label={`删除角色 ${character.name}`}
                className="text-error-emphasis hover:bg-error-soft"
                onClick={() =>
                  onChange({
                    ...screenplay,
                    characters: screenplay.characters.filter((item) => item.id !== character.id),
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
                  onChange={(event) => updateCharacter(character.id, { name: event.target.value })}
                  value={character.name}
                />
              </Field>
              <Field>
                <FieldLabel>定位</FieldLabel>
                <Select
                  size="sm"
                  value={character.role}
                  onValueChange={(value) => {
                    if (typeof value === "string") {
                      updateCharacter(character.id, { role: value as CharacterRole });
                    }
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel>别名</FieldLabel>
              <Input
                inputSize="sm"
                onChange={(event) =>
                  updateCharacter(character.id, { aliases: parseAliases(event.target.value) })
                }
                placeholder="逗号分隔"
                value={(character.aliases ?? []).join(", ")}
              />
            </Field>

            <Field>
              <FieldLabel>描述</FieldLabel>
              <Textarea
                inputSize="sm"
                onChange={(event) => updateCharacter(character.id, { description: event.target.value })}
                rows={2}
                value={character.description ?? ""}
              />
            </Field>
          </div>
        ))}
      </div>
      {screenplay.characters.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
          还没有角色。
        </p>
      ) : null}
      <Button onClick={addCharacter} size="sm" type="button" variant="outline">
        <Plus data-icon="start" />
        添加角色
      </Button>
    </div>
  );
}

function LocationsEditor({ screenplay, onChange }: Omit<StructuredEditorProps, "section">) {
  function updateLocation(locationId: string, patch: Partial<ScreenplayLocation>) {
    onChange({
      ...screenplay,
      locations: screenplay.locations.map((location) =>
        location.id === locationId ? { ...location, ...patch } : location,
      ),
    });
  }

  function addLocation() {
    const ids = screenplay.locations.map((location) => location.id);
    const location: ScreenplayLocation = { id: nextId("loc", ids), name: "新地点", description: "" };
    onChange({ ...screenplay, locations: [...screenplay.locations, location] });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        {screenplay.locations.map((location) => (
          <div className="space-y-3 rounded-lg border border-border p-4" key={location.id}>
            <div className="flex items-center justify-between gap-2">
              <code className="rounded bg-background-muted px-1.5 py-0.5 font-mono text-xs text-foreground-muted">
                {location.id}
              </code>
              <Button
                aria-label={`删除地点 ${location.name}`}
                className="text-error-emphasis hover:bg-error-soft"
                onClick={() =>
                  onChange({
                    ...screenplay,
                    locations: screenplay.locations.filter((item) => item.id !== location.id),
                  })
                }
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <Trash />
              </Button>
            </div>

            <Field>
              <FieldLabel>名称</FieldLabel>
              <Input
                inputSize="sm"
                onChange={(event) => updateLocation(location.id, { name: event.target.value })}
                value={location.name}
              />
            </Field>

            <Field>
              <FieldLabel>描述</FieldLabel>
              <Textarea
                inputSize="sm"
                onChange={(event) => updateLocation(location.id, { description: event.target.value })}
                rows={2}
                value={location.description ?? ""}
              />
            </Field>
          </div>
        ))}
      </div>
      {screenplay.locations.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-foreground-muted">
          还没有地点。
        </p>
      ) : null}
      <Button onClick={addLocation} size="sm" type="button" variant="outline">
        <Plus data-icon="start" />
        添加地点
      </Button>
    </div>
  );
}

export function StructuredEditor({ section, screenplay, onChange }: StructuredEditorProps) {
  if (section === "characters") {
    return <CharactersEditor onChange={onChange} screenplay={screenplay} />;
  }
  if (section === "locations") {
    return <LocationsEditor onChange={onChange} screenplay={screenplay} />;
  }
  return <SceneEditor onChange={onChange} screenplay={screenplay} />;
}
