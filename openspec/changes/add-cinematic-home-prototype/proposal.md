# Proposal

## Why

正式前端开工前，需要先锁定"电影感滚动叙事"的视觉方向。若直接进入工程，风格返工的成本会转嫁到路由、组件和接口层。当前后端已完成、前端为零，正是用最低成本验证风格的时机。

## What Changes

- 新增独立静态原型 `prototype/cinematic-home.html`：单文件、不接入构建、不调用后端。
- 原型复刻参考站的核心语言：近黑底、暖白字、电光青柠强调色、上下黑边 + 字幕带、6 幕钉住式滚动叙事、GSAP 滚动时间轴。
- 六幕内容映射素材库能力：开场 / 入库 / 检索 / 协作 / AI 生成 / 数据。
- 产出一份可复用的视觉规范（tokens、字体、版式、动效编排），沉淀到 `design.md`，供后续正式前端复用。
- 不新增运行时依赖、不修改后端、不接入任何 API。

## Capabilities

### New Capabilities

无。本变更为视觉原型，不改变系统行为；在 `.openspec.yaml` 中标记 `skip_specs: true`。

### Modified Capabilities

无。

## Impact

- 新增：`prototype/cinematic-home.html`（以及同目录静态资源，如有）。
- 不影响：`backend/`、`openspec/specs/`。
- 后续：原型确认后，另起 change 建设正式前端工程。
