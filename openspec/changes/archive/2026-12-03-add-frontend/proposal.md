# Proposal

## Why

后端能力已经完整，前端为零。需要先把 P0/P1/P2 的全部需求定清楚，再一次性进入开发，避免边做边改造成返工。首页的"电影感滚动叙事"已在 `add-cinematic-home-prototype` 中验证通过，现在要把它扩展成完整的产品前端。

## What Changes

- 新建 `frontend/` 工程：Vue 3 + Vite + TypeScript + Pinia + Vue Router + Arco Design Vue。
- **P0**：应用壳、主题、请求层、Mock 层、登录/注册、公共图库、图片详情、我的空间。
- **P1**：空间工作台（详情、上传、成员、分析）、AI 生图。
- **P2**：管理后台（用户、图片审核、空间、日志、全站分析）、图片流转、协作编辑。
- Mock-first：`VITE_USE_MOCK` 控制 MSW 拦截，页面代码不感知；真接口同契约切换。
- 首页沿用已确认的 6 幕电影感页面，迁入正式工程并按路由懒加载。
- 新增一个后端依赖：`GET /user/search?account=`，用于空间成员选择器；本 change 不实现后端。
- 不修改现有后端代码；真接口模式依赖后端可运行。

## Capabilities

### New Capabilities

- `frontend-foundation`: 应用壳、路由与布局、主题 tokens、请求层、登录守卫、权限判断、Mock 切换、全局加载/空/错误状态。
- `account-auth`: 注册、登录、登出、会话恢复，以及按角色/权限渲染的导航。
- `gallery`: 公共图库、文本/标签/分类/颜色/以图搜索、图片详情、下载与分享、结果 URL 可回放。
- `spaces`: 我的空间、创建空间、空间详情、上传（文件/URL/批量）、成员管理、空间分析、空间编辑与删除。
- `ai-generation`: Prompt 优化、异步生图、任务轮询、生成结果入库提示与再次生成。
- `admin-console`: 用户管理、图片审核、空间管理、操作日志、全站分析。
- `picture-transfer`: 从图片发起流转、全局管理员审批、流转状态与记录展示。
- `collaborative-editing`: WebSocket 协同房间、编辑锁、缩放/旋转同步，以及"不落盘"的明确告知。

### Modified Capabilities

无。

## Impact

- 新增 `frontend/`：工程配置、源码、Mock 数据、本地示例图片。
- 复用 `backend/API.md` 与 `backend/src/main/resources/biz/spaceUserAuthConfig.json` 作为接口与权限契约。
- 真接口模式依赖 MySQL / Redis / COS / AI 服务可用；Mock 模式不依赖后端。
- 成员选择器依赖后端新增 `GET /user/search?account=`；未实现前仅 Mock 可用。
- 不修改 `backend/`，不影响现有 API。
- `prototype/` 保留为视觉参考，后续可归档。
