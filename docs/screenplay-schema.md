# Screenplay Schema

## 设计目标

- 承载 3 章以上小说的改编结果
- 结构清晰，方便程序生成和读取
- 方便作者手工编辑
- 体现“章节 -> 场景 -> 剧本片段”的结构

Agent 通过工具反复读取原文、查询和修改 `characters`、`locations`、`scenes`，最后校验自洽并由服务端补齐 `version`、`source`、`adaptation`。
JSON 作为中间态；人类编辑和导出使用 TOML。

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
  "characters": [],
  "locations": [],
  "scenes": []
}
```

## 字段说明

### `version`

- 字符串，当前为 `1.0`

### `source`

```json
{
  "title": "作品标题",
  "author": "作者名",
  "language": "zh-CN",
  "chapter_count": 3,
  "chapters": [
    { "index": 1, "title": "第一章" },
    { "index": 2, "title": "第二章" },
    { "index": 3, "title": "第三章" }
  ]
}
```

- `title`: 作品标题
- `author`: 作者名，可选
- `language`: 固定为 `zh-CN`
- `chapter_count`: 章节数量
- `chapters`: 章节列表，`index` 从 1 开始

### `adaptation`

```json
{
  "style": "悬疑短剧",
  "audience": "大众向",
  "notes": ["强化冲突"]
}
```

- `style`: 改编风格
- `audience`: 目标受众，可选
- `notes`: 补充要求列表，可选

### `characters`

```json
[
  {
    "id": "char_lin_qi",
    "name": "林琪",
    "aliases": ["阿琪"],
    "role": "protagonist",
    "description": "年轻作者。"
  }
]
```

- `id`: 人物 id
- `name`: 人物名称
- `aliases`: 别名列表，可选
- `role`: `protagonist` `supporting` `antagonist` `narrator` `other` 之一
- `description`: 人物描述，可选

### `locations`

```json
[
  {
    "id": "loc_old_apartment",
    "name": "旧公寓",
    "description": "灯光昏暗的老式居民楼。"
  }
]
```

- `id`: 地点 id
- `name`: 地点名称
- `description`: 地点描述，可选

### `scenes`

```json
[
  {
    "id": "scene_001",
    "title": "深夜回家",
    "source_chapters": [1],
    "slugline": {
      "interior_exterior": "INT",
      "location_id": "loc_old_apartment",
      "time": "NIGHT"
    },
    "summary": "林琪回到旧公寓，察觉门锁被动过。",
    "objective": "确认门锁是否真的被人动过。",
    "beats": [
      { "type": "action", "content": "走廊尽头的声控灯忽明忽暗，林琪停在门前。" },
      { "type": "dialogue", "character_id": "char_lin_qi", "content": "我明明早上锁好了。", "emotion": "uneasy" }
    ],
    "notes": {
      "adaptation_reason": "将原文心理描写转化为可拍摄动作与短对白。",
      "open_questions": ["门锁异常是否需要在下一场直接揭示原因？"]
    }
  }
]
```

- `id`: 场景 id
- `title`: 场景标题
- `source_chapters`: 来源章节编号数组
- `slugline.interior_exterior`: `INT` `EXT` `INT/EXT` 之一
- `slugline.location_id`: 引用 `locations[].id`
- `slugline.time`: 时间标记
- `summary`: 场景摘要
- `objective`: 场景目标，可选
- `beats[].type`: `action` `dialogue` `transition` `note` 之一
- `beats[].content`: 片段内容
- `beats[].character_id`: 对白片段引用 `characters[].id`
- `notes.adaptation_reason`: 改编说明，可选
- `notes.open_questions`: 待定问题列表，可选

## 人类编辑格式

编辑区使用 TOML，界面通过 `smol-toml` 在 JSON 对象和 TOML 文本之间转换。
