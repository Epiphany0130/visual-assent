# 科创空间云端素材库

覆盖上传入库、智能检索、AI 生图与多人实时协作的云端视觉资产管理平台。

## 目录

- `backend/` — Spring Boot 3.5 + Java 21 后端（用户、图片、空间、流转、AI、日志、分析、WebSocket 协作）
- `frontend/` — Vue 3 + Vite + TypeScript + Pinia + MSW 前端（P0：首页 / 公共图库 / 详情 / 登录 / 我的空间）
- `openspec/` — 需求与变更规格
- `prototype/` — 首页电影感视觉原型
- `docs/` — 实施计划与过程记录

## 快速开始

### 后端

```bash
cd backend
mvn spring-boot:run
```

### 前端（Mock 模式，无需后端）

```bash
cd frontend
corepack enable pnpm
pnpm install
pnpm dev
```

打开 `http://127.0.0.1:5173`。Mock 账号：`demo` / `team` / `admin` / `banned`，密码均为 `12345678`。

前端 P1/P2（空间工作台、AI、管理后台、流转、协作房间）尚未实现。
