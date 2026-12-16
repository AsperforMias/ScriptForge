import { Allow, MalformedJSON, PartialJSON, parseJSON } from "partial-json";
import type { AgentStreamEvent, BeatPreview, ComponentPatch, ScenePreview } from "../types/api";

type Fields = Record<string, unknown>;
const object = (value: unknown): value is Fields => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown) => typeof value === "string" ? value : undefined;

function changed<T extends object>(previous: T, next: T) {
  let patch: Partial<T> | undefined;
  for (const key in next) {
    if (next[key] === undefined || next[key] === previous[key]) continue;
    patch ??= {};
    patch[key] = next[key];
  }
  return patch;
}

function editPreview(name: string, fields: Fields): Extract<ComponentPatch, { component: "edit" }> | undefined {
  const edit = (field: Extract<ComponentPatch, { component: "edit" }>["field"], value: unknown) => {
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return;
    return { component: "edit" as const, field, text: String(value), objectId: text(fields.id) };
  };
  switch (name) {
    case "replace_selection": return edit("selection", fields.text);
    case "edit_beat": return edit("beat", fields.content);
    case "upsert_scene": return fields.title ? edit("title", fields.title) : edit("summary", fields.summary || fields.objective);
    case "set_property": return edit("property", fields.action === "mark_unknown" || fields.value === null ? "未知" : fields.action === "delete" ? "删除属性" : fields.value);
    case "upsert_relation": return edit("relation", fields.type);
    case "upsert_entity": return edit("entity", fields.name);
    case "update_project": return edit("project", fields.title || fields.author || fields.style || fields.audience);
    case "set_chapters": return edit("chapter", Array.isArray(fields.chapters) ? fields.chapters.at(-1)?.title : undefined);
  }
}

// Each call has a private parser. Only public display fields leave the server, never partial JSON or reasoning.
export function componentStream(id: string, name: string, send: (event: AgentStreamEvent) => void) {
  let json = "";
  let description = "";
  let lastEdit: ReturnType<typeof editPreview>;
  const scenes: { fields: ScenePreview; beats: BeatPreview[] }[] = [];
  function emit(patch: ComponentPatch) { send({ type: "patch", id, patch }); }

  function scenePatch(scene: Fields, index: number) {
    const saved = scenes[index] ??= { fields: {}, beats: [] };
    const slug = object(scene.slugline) ? scene.slugline : scene;
    const chapter = Array.isArray(scene.source_chapters) ? scene.source_chapters[0] : undefined;
    const fields = changed(saved.fields, {
      chapter: typeof chapter === "number" ? chapter : undefined, title: text(scene.title),
      location: text(slug.location), locationId: text(slug.location_id), time: text(slug.time),
      summary: text(scene.summary), objective: text(scene.objective),
    });
    if (fields) {
      Object.assign(saved.fields, fields);
      emit({ component: "scene", index, fields });
    }
    if (!Array.isArray(scene.beats)) return;
    // The previous tail may still be growing. Earlier array entries are already complete.
    for (let i = Math.max(0, saved.beats.length - 1); i < scene.beats.length; i++) {
      const beat = scene.beats[i];
      if (!object(beat)) continue;
      const previous = saved.beats[i] ??= {};
      const patch = changed(previous, { type: text(beat.type), speaker: text(beat.speaker), speakerId: text(beat.entity_id), content: text(beat.content) });
      if (!patch) continue;
      Object.assign(previous, patch);
      emit({ component: "beat", scene: index, index: i, fields: patch });
    }
  }

  function push(delta: string) {
    json += delta;
    if (!json.trimStart().startsWith("{")) return;
    let fields: Fields;
    try {
      fields = parseJSON(json, Allow.STR | Allow.ARR | Allow.OBJ);
    } catch (error) {
      // Incomplete escapes wait for the next delta. The actual tool always parses the complete arguments strictly.
      if (error instanceof PartialJSON || error instanceof MalformedJSON || error instanceof SyntaxError) return;
      throw error;
    }
    if (typeof fields.desc === "string" && fields.desc !== description) {
      description = fields.desc;
      emit({ component: "activity", description });
    }
    if (fields.lookup !== undefined) return;
    if (name === "write_scenes" && Array.isArray(fields.scenes)) {
      for (let i = Math.max(0, scenes.length - 1); i < fields.scenes.length; i++) {
        const scene = fields.scenes[i];
        if (object(scene)) scenePatch(scene, i);
      }
    } else if (name === "upsert_scene" && Array.isArray(fields.beats)) {
      scenePatch(fields, 0);
    } else {
      const edit = editPreview(name, fields);
      if (edit && edit.text && (!lastEdit || changed(lastEdit, edit))) {
        lastEdit = edit;
        emit(edit);
      }
    }
  }

  return { id, push, discard() { if (json) send({ type: "tool_discard", id }); } };
}
