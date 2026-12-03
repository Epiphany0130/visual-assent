# 图片信息编辑与上传后命名（设计）

日期：2026-12-03
状态：待确认

## 要解决什么

私有图库（空间详情）目前只能在管理后台编辑图片信息，普通用户侧没有入口；本地文件上传由服务端统一按 `项目名_上传人_日期_序号` 命名，无法在入库后逐张命名。希望改成 B 站投稿式流程：先选图并立即上传，再逐张填写信息，最后提交把信息同步到已入库的图片。

## 现状与约束

- 后端已有 `POST /picture/edit`，支持名称、简介、分类、标签，按 `picture:edit` 鉴权；本次不改后端。
- 单文件 `POST /picture/upload` 支持 `file` + `picName` + `spaceId`，适合“每张图上传时就带默认名”。
- 前端未暴露 `/picture/edit`，MSW 也未 mock；管理后台的 `/picture/update` 只给管理员，不复用。
- 空间详情按 tab 条件挂载子组件，切走会卸载 `SpaceUploadTab`，未提交的命名草稿会丢。
- 图片入库后立刻出现在空间图片列表；“提交”只负责回写元信息，不改变“已入库”事实。
- 名称列 `varchar(128)`，简介列 `varchar(512)`，前端需要限制长度，避免数据库截断/报错。

## 目标

1. 上传 tab：初始只显示一个“上传图片”按钮；选图/拖图后逐张立即上传。图片入库后才出现编辑区（大图预览 + 名称/简介/分类/标签），点“提交”只回写改动过的图片。
2. 图片 tab：每张卡片对有 `picture:edit` 权限的人显示“编辑”，复用同一表单，保存即写库并更新当前列表。
3. 上传即入库，未点“提交”时图片保留默认名（默认名见下），不会丢失图片。
4. 失败隔离：单张上传失败或单张信息保存失败只影响该行；其余行继续。
5. 切到别的 tab 再回来，未提交的命名草稿仍在（本次会话内）。

## 非目标

- 不改后端接口、数据库或审核逻辑。
- 不在公共图库、图片详情页新增编辑入口（后续需要再单独做）。
- 不做批量事务；提交是逐张 `POST /picture/edit`。
- 不处理图片文件本身（裁剪、替换、封面等），只改元信息。
- 不替换管理后台现有的图片编辑弹窗。

## 方案选择

**A. 复用现有 `/picture/edit` 逐张提交（已选）**

上传成功拿到 `PictureVO` 后保留在前端草稿列表；提交时对改过的行逐张调用 `/picture/edit`。
优点：后端零改动，接口与权限已经存在；单行失败可精确标错；mock 与组件测试成本低。
代价：提交是 N 次请求，不是严格事务；部分失败需要保留失败行并提示。

**B. 后端新增批量编辑接口**

一次请求写入全部图片，可做事务。
优点：原子性更好、请求更少。
代价：要改后端 Controller/Service/DTO、API 文档、mock 和测试；当前需求下收益不足，未选。

## 关键决定

- **上传接口**：改用单文件 `POST /picture/upload`（multipart：`file`、`spaceId`、`picName`），不再走 `/picture/upload/batch/files`。这样每张图上传时就能带默认名，并获得独立结果。
- **默认名**：文件名去扩展名，截断到 128 字符。上传页不再提供项目名前缀，避免首屏出现多余控件。
- **提交时机**：上传完成即可编辑，点底部“提交”才写元信息；未提交时图片已入库，默认名可用。
- **首屏极简**：初始只有“上传图片”按钮；选择 URL 时只显示 URL 输入框，不再同时展示文件上传按钮。空间额度已在页头展示，上传区不再重复。
- **多图切换**：一次上传多张时，编辑区顶部用缩略图切换当前图片，共用一套字段；提交时保存所有改动过的图片。
- **提交范围**：只对“字段与上传返回值不同”的行发请求；没有改动的行不产生请求。提交成功后清除成功行，保留失败行供重试。
- **草稿保留**：上传 tab 首次进入后保持挂载（`v-show`），切 tab 不销毁；页面刷新后草稿丢失，这是可接受的边界。
- **共享表单**：图片 tab 用弹窗 `PictureEditDialog`；上传区在图片入库后展示同一套字段的页内表单。两者字段、校验、标签解析一致，抽一个 `parseTags` 工具函数复用。
- **字段与校验**：名称必填、trim 后非空、≤128；简介 ≤512；分类 ≤64；标签逗号分隔、去空、去重。后端的审核状态重置不在前端处理。

## 交互草图

**上传 tab（初始）**

```
┌──────────────────────────────┐
│          [ 上传图片 ]         │
│      或通过图片 URL 上传       │
└──────────────────────────────┘

选择 URL 后：
┌──────────────────────────────┐
│ [ 粘贴图片 URL        ] [添加] │
│        返回文件上传            │
└──────────────────────────────┘
```

**上传 tab（图片入库后）**

```
[缩略图 1] [缩略图 2]              + 继续上传
┌──────────────────────────────┐
│         大图预览               │
└──────────────────────────────┘
名称   [ 秋招热题               ]
简介   [                        ]
分类   [                        ]
标签   [                        ]
                        共 2 张，1 张待同步
[              提交              ]
```

提交后：成功图片移出编辑区、页面回到初始上传按钮；失败图片保留并显示后端错误。

**图片 tab**

卡片右上角新增“编辑”（有 `picture:edit` 才渲染）→ 弹窗字段与上传行一致 → 保存调用 `/picture/edit` → 列表中的名称/简介/分类/标签即时更新。

## 涉及文件（预估）

- `frontend/src/api/types.ts`：新增 `PictureEditRequest`、`PictureUploadFileRequest`。
- `frontend/src/api/pictures.ts`：新增 `edit()`、`upload()`。
- `frontend/src/utils/tags.ts`（新）：`parseTags`。
- `frontend/src/components/business/PictureEditDialog.vue`（新）+ spec。
- `frontend/src/components/workspace/SpacePicturesTab.vue` + spec：编辑入口与弹窗。
- `frontend/src/components/workspace/SpaceUploadTab.vue` + spec：上传后逐张编辑与提交。
- `frontend/src/composables/useUploadQueue.ts` + spec：让队列保存上传结果，并提供成功回调。
- `frontend/src/views/workspace/SpaceDetailView.vue` + spec：上传 tab 保持挂载。
- `frontend/src/mocks/handlers/pictures.ts`、`frontend/src/mocks/handlers.spec.ts`：新增 `/picture/edit` mock 与权限校验测试。
- `frontend/README.md`：如仍有真实后端缺口，补充说明（预计不需要，因为接口已存在）。

## 验证方式

- 组件单测：`pnpm test src/components/workspace/SpaceUploadTab.spec.ts src/components/workspace/SpacePicturesTab.spec.ts src/components/business/PictureEditDialog.spec.ts src/composables/useUploadQueue.spec.ts src/views/workspace/SpaceDetailView.spec.ts`。
- mock 集成：`pnpm test src/mocks/handlers.spec.ts`，覆盖有权限/无权限编辑、字段落库、空名称拒绝。
- 类型与构建：`pnpm build`。
- 手工（mock）：demo 登录 → 空间 s01 → 上传 2 张图 → 改名/加标签 → 提交 → 图片 tab 看到新名称 → 卡片编辑改名 → 详情/列表同步；无权限用户看不到编辑按钮。

## 留给实现者的决定

- 上传行“更多信息”的展开状态是否默认收起（建议默认收起，名称输入常显）。
- 缩略图直接用 `thumbnailUrl || url`，失败时显示文件名占位。
- 提交逐张请求的并发度（建议串行或并发 2，便于错误定位）。
- 样式复用现有 token 与弹窗结构，不引入 Arco 默认样式。
