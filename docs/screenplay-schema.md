# Screenplay Schema

## 设计目标

- 支持单篇、指定章节及长篇小说的改编结果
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

粘贴或导入小说后，按回目或章节标题建立目录。没有明确标题的原文可以由助手阅读后按字符位置拆分。

- `title`: 作品标题
- `author`: 作者名，可选
- `language`: `zh-CN`
- `chapter_count`: 章节数量
- `chapters[]` 记录 `index`、`title`，可选 `start`、`end`、`summary`。正文保留在本地工作区。
- 章节有场景引用时计为已改编。没有场景引用且 `adaptation` 为 `null` 表示已阅读、待核对，`review_note` 可记录原因。其余章节为未处理。继续全书仅处理未处理章节，指定章节可以重试待核对项。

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

## 未知值与原文核对

模型可以将内外景、时间、地点、摘要、戏剧目标、说话人、情绪、改编意图、待定线索、原文引文以及任意自定义属性值标为 `null`。空数组表示确认没有条目，省略可选字段表示未提供，显式 `null` 表示无法确定。保留实体和场景的 ID、来源章节及实际片段，才能定位或纠正内容。非空引用仍须指向存在的对象。

`evidence` 保存 `chapter_index` 和 `quote`。只有能在来源章节中找到的引文才会写入，匹配时忽略排版空白。无法成戏的章节由 `write_scenes.deferred` 或 `mark_unresolved` 标记，可独立核对。

TOML 没有原生空值。带 `null_encoding = "@null"` 的文件把显式空值编码为字符串 `"@null"`，原本以 `@` 开头的字符串额外加一个 `@`。例如 `"@@null"` 读回为字面文本 `"@null"`。该约定同样适用于嵌套属性和数组。旧文件没有声明时按普通字符串读取。

## 生成方式

工作区通过 Responses API 与 `agent-loop-dsl` 多轮调用工具。已有章节可以分批提交场景，停止时保留已写入的内容。提问只开放读取与检索工具。创作允许修改项目并检查章节和实体引用。
