# Screenplay Schema

## 设计目标

- 承载 3 章以上小说的改编结果
- 实体类型和属性由 Agent 根据原文决定，不固定为写死的字段
- 用关系连接实体形成自洽的叙事网络
- 场景保留可拍摄的剧本结构
- JSON 是内部中间态，TOML 是唯一对外编辑格式

## 顶层结构

```json
{
  "version": "1.0",
  "source": {
    "title": "",
    "author": "",
    "language": "zh-CN",
    "chapter_count": 3,
    "chapters": []
  },
  "adaptation": {
    "style": "",
    "audience": "",
    "notes": []
  },
  "entities": [],
  "relations": [],
  "scenes": []
}
```

## 字段说明

### `source`

章节可以由用户手动输入，也可以导入整本 TXT 后由 Agent 使用原文工具拆分。

- `title`: 作品标题
- `author`: 作者名，可选
- `language`: `zh-CN`
- `chapter_count`: 章节数量
- `chapters[]`: `index`、`title`

### `entities`

实体类型和属性不固定：

```json
{
  "id": "ent_lin_qi",
  "type": "character",
  "name": "林琬",
  "properties": {
    "role": "主角",
    "motive": "查清字条来源"
  }
}
```

- `id`: 实体 id
- `type`: 任意类型，如 `character`、`location`、`organization`、`prop`、`event` 等
- `name`: 实体名称
- `properties`: 任意键值对象

### `relations`

实体之间的关系类型和属性同样不固定：

```json
{
  "id": "rel_finds",
  "from": "ent_lin_qi",
  "type": "finds",
  "to": "ent_note",
  "properties": {}
}
```

- `from` / `to`: 引用 `entities[].id`
- `type`: 任意关系类型
- `properties`: 可选属性对象

### `scenes`

```json
{
  "id": "scene_001",
  "title": "深夜回家",
  "source_chapters": [1],
  "slugline": {
    "interior_exterior": "INT",
    "location_id": "ent_old_apartment",
    "time": "NIGHT"
  },
  "summary": "林琬回到旧公寓，察觉门锁被动过。",
  "objective": "确认门锁是否真的被人动过。",
  "beats": [
    { "type": "action", "content": "林琬站在门前。" },
    { "type": "dialogue", "entity_id": "ent_lin_qi", "content": "我明明早上锁好了。", "emotion": "uneasy" }
  ],
  "notes": {
    "adaptation_reason": "压缩心理描写。",
    "open_questions": ["谁进过房间？"]
  }
}
```

- `slugline.location_id`: 引用 `entities[].id`
- `beats[].entity_id`: 对白说话者，引用 `entities[].id`
- `beats[].type`: `action` `dialogue` `transition` `note`

## 生成方式

- 模型返回 JSON，通过 `agent-loop-dsl` 多轮调用工具逐步构建工程
- 导入整本 TXT 时，Agent 先用 `read_manuscript` / `search_manuscript` 查看原文，再用 `set_chapters` 按字符偏移拆分章节
- 人类编辑与导入导出使用 TOML
