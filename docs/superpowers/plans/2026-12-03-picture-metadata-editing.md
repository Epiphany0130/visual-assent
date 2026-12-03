# 图片信息编辑与上传后命名 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 私有图库上传后逐张编辑图片信息并提交同步，图片 tab 也能编辑已入库图片。

**Architecture:** 复用后端 `/picture/edit`；上传改用单文件 `/picture/upload`，每行保留草稿，提交时只回写改动行。抽共享 `PictureEditDialog` 与 `parseTags`，MSW 补 `/picture/edit`。

**Tech Stack:** Vue 3 + TypeScript + SCSS、Vitest + @vue/test-utils、MSW v2。

**Spec:** `docs/superpowers/specs/2026-12-03-picture-metadata-editing-design.md`

> 实现后的 UI 调整：上传首屏只保留“上传图片”按钮，URL 模式只保留 URL 输入框；图片入库后展示大图预览 + 表单，多图用缩略图切换。以设计文档的“交互草图”为准。

## Global Constraints

- 只使用现有视觉 token（`--night/--charcoal/--ash/--bone/--haze/--volt/--ember/--dusk`），不引入 Arco 默认样式；文案中文。
- 长整型 ID 保持字符串；权限判断统一 `hasPermission`。
- 字段限制：名称必填 ≤128；简介 ≤512；分类 ≤64；标签逗号分隔、trim、去空、去重。
- 不改后端代码；新接口必须补 MSW handler。
- 测试命令：`cd frontend && node /Users/guyuqi/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/pnpm/bin/pnpm.mjs test <path>`。
- 每个测试先失败再实现；任务结束提交 `feat(frontend): ...`。

## Review Focus

- 无 `picture:edit` 的用户不能看到编辑入口，直接调接口也被 mock 拒绝。
- 上传后不提交，图片仍在且保留默认名，不因切 tab 丢草稿。
- 提交只回写改动行；单行失败不影响其他行，失败行保留。
- 空名称/超长字段在前端拦截，不发请求。
- 图片 tab 编辑成功后当前列表立即更新，无需刷新整页。

---

### Task 1: API、类型、tags 工具与 mock `/picture/edit`

**Files:**
- Modify: `frontend/src/api/types.ts`
- Modify: `frontend/src/api/pictures.ts`
- Create: `frontend/src/utils/tags.ts`、`frontend/src/utils/tags.spec.ts`
- Modify: `frontend/src/mocks/handlers/pictures.ts`
- Modify: `frontend/src/mocks/handlers.spec.ts`

**Interfaces:**
- `PictureEditRequest { id: string; name?: string; introduction?: string; category?: string; tags?: string[] }`
- `PictureUploadFileRequest { spaceId: string; picName?: string }`
- `pictureApi.edit(payload: PictureEditRequest): Promise<boolean>` → `POST /picture/edit`
- `pictureApi.upload(file: File, payload: PictureUploadFileRequest): Promise<PictureVO>` → `POST /picture/upload`（multipart `file`/`spaceId`/`picName`）
- `parseTags(value: string): string[]`

- [x] **Step 1: 写失败测试**：`tags.spec.ts` 断言 `" a, b ,, a "` → `['a','b']`；`handlers.spec.ts` 新增 demo 上传一张空间图片后 `POST /picture/edit` 改名/简介/分类/标签成功，`GET /picture/get/vo` 读回新值；观众（team 登录）编辑 s01 图片返回非 0；空名称返回非 0。
- [x] **Step 2: 运行测试确认失败**：`pnpm test src/utils/tags.spec.ts src/mocks/handlers.spec.ts`。
- [x] **Step 3: 实现**：类型与 API 方法；`parseTags`；mock 按 `resolvePicturePermissions` 校验 `picture:edit`，更新字段与 `editTime/updateTime`，非管理员编辑后 `reviewStatus = 0`。
- [x] **Step 4: 运行测试通过**。
- [x] **Step 5: 提交**：`feat(frontend): expose picture edit api`。

---

### Task 2: `PictureEditDialog` 组件

**Files:**
- Create: `frontend/src/components/business/PictureEditDialog.vue`、`PictureEditDialog.spec.ts`

**Interfaces:**
- Props `{ open: boolean; picture: PictureVO }`
- Emits `close: []`、`saved: [payload: PictureEditRequest]`
- `data-test`：`picture-edit-dialog`、`picture-edit-name`、`picture-edit-introduction`、`picture-edit-category`、`picture-edit-tags`、`picture-edit-submit`、`picture-edit-cancel`、`picture-edit-error`。

- [x] **Step 1: 写失败测试**：打开时预填名称/简介/分类/标签；清空名称提交显示“图片名称不能为空”且不调 `edit`；提交 `" 新名 "`、标签 `"a, b, a"` 调用 `edit({id, name:'新名', introduction:'', category:'', tags:['a','b']})` 并 emit `saved`；接口失败显示错误且不关闭。
- [x] **Step 2: 运行测试确认失败**。
- [x] **Step 3: 实现**：弹窗结构复用 `.transfer-dialog` 风格与 token；提交调 `pictureApi.edit`，成功后 emit `saved`，父级负责关闭。
- [x] **Step 4: 运行测试通过**。
- [x] **Step 5: 提交**：`feat(frontend): add picture edit dialog`。

---

### Task 3: 图片 tab 编辑入口

**Files:**
- Modify: `frontend/src/components/workspace/SpacePicturesTab.vue`、`SpacePicturesTab.spec.ts`

**Interfaces:**
- 有 `picture:edit` 时每张卡片渲染 `data-test="picture-edit"`；点击打开 `PictureEditDialog`。
- `saved` 后用 payload 更新 `pictures` 中对应项，显示 `data-test="space-pictures-success"` 文案「图片信息已更新」。

- [x] **Step 1: 写失败测试**：viewer 无编辑按钮；editor 有；点击后弹窗预填当前名称；改名称提交调用 `pictureApi.edit` 并让卡片显示新名称；成功提示出现。
- [x] **Step 2: 运行测试确认失败**。
- [x] **Step 3: 实现**：`canEdit`、`editTarget`、成功提示；对话框保存后本地合并字段。
- [x] **Step 4: 运行测试通过**。
- [x] **Step 5: 提交**：`feat(frontend): edit pictures from space gallery`。

---

### Task 4: 队列保存上传结果与成功回调

**Files:**
- Modify: `frontend/src/composables/useUploadQueue.ts`、`useUploadQueue.spec.ts`

**Interfaces:**
- `UploadQueueItem<T>` 增加 `result?: T`
- `UseUploadQueueOptions<T>` 增加 `onUploaded?: (item: UploadQueueItem<T>, result: T) => void`
- `useUploadQueue<T>(options): UploadQueue<T>`

- [x] **Step 1: 写失败测试**：上传返回 `{ id: 'p1' }` 后 `item.result` 等于该对象且 `onUploaded` 收到同一对象；失败不调用回调。
- [x] **Step 2: 运行测试确认失败**。
- [x] **Step 3: 实现**：worker 成功后写入 `item.result` 并调用回调。
- [x] **Step 4: 运行测试通过**。
- [x] **Step 5: 提交**：`feat(frontend): keep upload results in queue`。

---

### Task 5: 上传 tab 改为上传后逐张编辑并提交

**Files:**
- Modify: `frontend/src/components/workspace/SpaceUploadTab.vue`、`SpaceUploadTab.spec.ts`

**Interfaces:**
- 上传调用 `pictureApi.upload(file, { spaceId, picName })`。
- 默认名 `默认名称前缀_文件名（去扩展名）`，无前缀时只用文件名，截断 128。
- 成功行：`data-test="upload-item-name"` 名称输入 + `data-test="upload-item-more"` 展开；展开后 `upload-item-introduction/category/tags`。
- 提交流程：`data-test="upload-submit"`；只对改动行调用 `pictureApi.edit`；成功后清除成功行、保留失败行；`emit('uploaded')`。
- 无改动时提交也可清空已上传行。

- [x] **Step 1: 写失败测试**：选两张图逐张调 `upload` 且带默认名；改第一张名称/标签、第二张不动，提交只调一次 `edit`；成功行清除、`uploaded` emit；`edit` 失败行保留并显示错误；空名称拦截不发 `edit`；超 10MB 与额度满行为保持。
- [x] **Step 2: 运行测试确认失败**。
- [x] **Step 3: 实现**：行内草稿状态、展开/收起、提交串行、错误提示；保留 URL 上传与额度提示。
- [x] **Step 4: 运行测试通过**。
- [x] **Step 5: 提交**：`feat(frontend): name pictures after upload`。

---

### Task 6: 上传 tab 切走不丢草稿

**Files:**
- Modify: `frontend/src/views/workspace/SpaceDetailView.vue`、`SpaceDetailView.spec.ts`

**Interfaces:**
- 上传 tab 首次进入后保持挂载（`v-show`），切到图片 tab 再回来，输入框值仍在。
- 无 `picture:upload` 权限时不挂载上传 tab。

- [x] **Step 1: 写失败测试**：进入上传 tab 输入前缀和名称草稿，切到图片 tab 再切回，`upload-project-name` 值与已上传行名称仍在。
- [x] **Step 2: 运行测试确认失败**。
- [x] **Step 3: 实现**：`uploadTabVisited` 记录；各 tab 改用独立 `v-if` + 上传 tab `v-show`。
- [x] **Step 4: 运行测试通过**。
- [x] **Step 5: 提交**：`feat(frontend): preserve upload drafts across tabs`。

---

### Task 7: 全量验证

- [x] 运行 `pnpm test` 全部通过（预期 50+ 文件）。
- [x] 运行 `pnpm build` 类型检查与构建通过。
- [x] `git diff` 自查无调试代码、无后端改动。
