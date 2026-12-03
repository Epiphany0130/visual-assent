# AI 生图保存位置选择（设计）

日期：2026-12-03

## 要解决什么

AI 生图成功后，后端原来会直接创建 Picture 记录并进入公共图库。用户希望生成结果先不落库，由用户选择：

- 保存到公共图库
- 保存到自己的某个私有空间
- 保存到某个团队空间（有上传权限）
- 放弃保存

## 关键决定

### 1. 生成成功只上传临时文件，不创建 Picture

`AiGenerateServiceImpl.doGenerateImage` 只把结果上传到 COS 的 `ai_generate/{userId}` 临时目录，并写入 `task.imageUrl`，不再调用 `createPictureFromUploadResult`。

这样任务状态 `2` 表示“图片已生成”，不表示“已入库”。任务 `pictureId` 在保存前保持为空。

### 2. 新增保存接口，复用普通上传流程

`POST /ai/generate/task/{taskId}/save`

请求体：`{ spaceId?, picName? }`，`spaceId` 为空表示公共图库。

服务端：
- 校验任务存在、属于当前用户、状态为 2。
- 已保存过则幂等返回已有图片。
- 用 `pictureService.uploadPicture(task.imageUrl, ...)` 把 COS 临时图重新走一遍普通上传流程，从而复用空间权限、额度校验、审核规则、缩略图与分析数据生成。
- 保存成功后写入 `task.pictureId`，并把 `task.imageUrl` 更新为正式地址；随后 best-effort 清理临时对象。
- 公共图库对非管理员仍保持“待审核”语义。

### 3. 放弃保存

`POST /ai/generate/task/{taskId}/discard`

- 仅允许未保存的成功任务。
- 清理 COS 中生成的原图、WebP 和缩略图（`CosManager.deleteAiGeneratedImage`）。
- 任务状态置为 `4`（已放弃），清空 `imageUrl`，防止后续再次保存。

### 4. 前端保存选择器

生成结果区在 `status = 2` 且没有 `pictureId` 时显示：

- 下拉框：公共图库 + 有上传权限的空间
- 保存按钮
- 放弃保存按钮（二次确认）

保存成功后显示目标名称和详情链接；放弃后显示“已放弃保存”。结果写入本地历史，历史记录保留目标空间与审核状态，重新打开时可继续查看。

## 保存目标如何计算

- 自己拥有的空间：`spaceApi.listPage({ userId })`
- 作为成员加入且角色为 `admin` / `editor` 的空间：`spaceUserApi.listMy()`（`viewer` 没有上传权限，不展示）
- 去重后与“公共图库”一起组成选项

## 非目标

- 不自动清理用户长时间不选择、也未放弃的临时生成文件。
- 不在保存时单独编辑名称/简介（保存后可在图片编辑入口修改）。
- 不改变公共图库的审核规则。

## 验证

- 前端：`pnpm test src/views/workspace/AiGenerateView.spec.ts src/mocks/handlers.spec.ts`
- 后端：`./mvnw -q -DskipTests compile`
- 手工：登录 demo → `/ai` 生成 → 选择公共图库 / s01 / 放弃 → 检查结果区与最近任务。
