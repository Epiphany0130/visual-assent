# AI 内容审核与后台待审提醒（设计）

日期：2026-12-03

## 要解决什么

普通用户上传的图片目前一律进入待审核，管理员只有主动筛选 `reviewStatus = 0` 才能发现。希望：

1. 上传时先用 AI 做内容安全审核；没有色情、暴力、政治敏感等问题的图片直接通过。
2. AI 标记有问题的图片保持待审核，并让管理员一眼看到。
3. 管理后台顶部用醒目的提醒展示待审核总数和 AI 标记数，而不是只能靠筛选。

## 关键决定

### 1. 审核与分析复用同一次视觉模型调用

`AiService.analyzeImage` 的系统提示词新增 `moderation` 字段：

```json
{
  "safe": true,
  "reason": "未发现色情、暴力、政治敏感等违规内容",
  "categories": []
}
```

- `safe=false` 时 `categories` 从 `porn / violence / politics / illegal / hate` 中选取。
- 结果写入 `aiAnalysis.moderation`，随图片一起入库，不额外调用一次模型，避免上传延迟翻倍。
- 模型返回缺失或解析失败时，不自动通过，落回人工审核。

### 2. `fillReviewParams` 按 AI 结果决定状态

- 管理员：保持“自动过审”。
- 非管理员 + AI 判定安全：`reviewStatus = 1`，`reviewMessage = "AI 审核通过：..."`。
- 非管理员 + AI 判定违规：`reviewStatus = 0`，`reviewMessage = "AI 审核标记：..."`，供后台筛选和统计。
- AI 结果缺失：`reviewStatus = 0`，提示“待人工审核（AI 审核未返回结果）”。

AI 结果只对上传/重新上传生效；编辑元信息时沿用现有的待审核逻辑。

### 3. 后台提醒

- 新增 `GET /picture/review/stats`（仅管理员），返回 `pendingCount` 与 `aiFlaggedCount`。
- `AdminLayout` 挂载时拉取，并每 30 秒刷新一次：
  - 侧边栏「图片管理」显示待审计数红点。
  - 主内容顶部显示醒目提醒条；有 AI 标记时文案强调“需优先复核”。
  - 点击提醒跳到 `/admin/pictures?reviewStatus=0&aiFlagged=1`（没有 AI 标记时只带 `reviewStatus=0`）。
- 图片管理页：
  - 支持从 URL 读取 `reviewStatus` / `aiFlagged`，进入即筛选。
  - 新增「只看 AI 标记待复核」复选框。
  - 列表状态列显示 `AI 标记` 徽标和审核说明。

### 4. 查询与统计口径

- `aiFlagged = true` 等价于：`reviewStatus = 0 AND reviewMessage LIKE 'AI 审核标记：%'`。
- 统计口径与列表一致，保证提醒数字和点进去看到的结果一致。

## 非目标

- 不自动删除 AI 判定违规的图片，仍由管理员人工决定通过或拒绝。
- 不引入第三方内容安全服务；复用现有 MiMo 视觉模型。
- 不重新审核历史图片；历史待审图片仍由管理员处理。

## 验证

- 后端：上传一张安全图片，返回 `reviewStatus = 1`、`reviewMessage = "AI 审核通过：..."`；`/picture/review/stats` 返回待审计数。
- 前端：`AdminLayout` 显示提醒与红点；图片管理页支持 `aiFlagged` 筛选和徽标。
- 命令：`pnpm test`、`pnpm build`、`./mvnw -q -DskipTests compile`。
