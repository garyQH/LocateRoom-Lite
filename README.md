# LocateRoom Lite

实时位置共享 Web 应用：创建房间 → 分享链接 → 多人地图互见位置。

**硬性约束**：位置数据经 **WebRTC DataChannel P2P** 传输（非 WebSocket 传坐标）。

## 技术栈

| 模块 | 选型 |
|------|------|
| 前端 | Vue 3 + Vite + TypeScript + Tailwind v4 + Leaflet |
| 信令 | Node.js + `ws`（仅控制面：SDP/ICE/成员） |
| 数据面 | WebRTC Full Mesh（≤4 人），DataChannel `loc` 10Hz |

## 快速开始

```bash
npm install

# 终端 1：信令
npm run dev:server

# 终端 2：前端（HTTPS，WebRTC 需要）
npm run dev:web
```

| 服务 | 地址 |
|------|------|
| 前端 | https://localhost:5173 |
| 信令（直连） | ws://127.0.0.1:8787 |
| 信令（开发推荐） | wss://localhost:5173/signal（Vite 代理） |

### Chrome + Safari 联调

- 页面为 **HTTPS**，信令须走 **wss** 同源代理，Safari 会拦截 `ws://8787` 混合内容。
- `apps/web/.env` 中 `VITE_SIGNAL_URL` 留空即可自动使用 `wss://<host>/signal`。
- 控制台 `wss://localhost:5173/?token=... suspension` 为 **Vite HMR**，可忽略；房间信令路径为 `/signal`。

### 生产构建

```bash
npm run build          # 前端 → apps/web/dist
npm run build --workspace=server   # 信令 tsc → server/dist
```

部署时需：静态站 HTTPS + 信令 WSS（或反代 `/signal`）。

**部署（阿里云）**：
- 推荐：[本地 build + Nginx 静态 + Docker 信令](docs/DEPLOY_NGINX_STATIC.md)
- 分步清单（jmqy.top）：[docs/DEPLOY_jmqy.top.md](docs/DEPLOY_jmqy.top.md)
- 可选：[全 Docker](docs/DEPLOY_DOCKER.md)

## 架构与取舍

```mermaid
flowchart LR
  subgraph signal [信令 WS]
    J[join/leave]
    S[SDP/ICE]
    P[peer-list]
  end
  subgraph p2p [WebRTC Mesh]
    DC[DataChannel loc 10Hz]
  end
  A[浏览器 A] <-- signal --> B[浏览器 B]
  A <-- DC --> B
```

| 决策 | 选择 | 原因 |
|------|------|------|
| 位置传输 | DataChannel P2P mesh | 题目硬性要求 |
| 信令 | 自建 WebSocket | 不传坐标，仅控制面 |
| 拓扑 | Full mesh ≤4 人 | 规模小，无 SFU 运维成本 |
| 冷启动 | channel open + snapshot-bundle + snapshot-request | P2P 前提下首屏 ≤3s |
| 渲染 | 位置 store + rAF + 头像 DivIcon | 接收与绘制解耦，保 FPS |
| 开发信令 | Vite 代理 wss | Safari HTTPS 混合内容 |
| 拒绝 | WS 传坐标、SFU 传位置 | 违反约束 / 过度工程 |

完整说明见 [docs/ARCHITECTURE_PLAN.md](docs/ARCHITECTURE_PLAN.md)。

## 联调验证

1. 双浏览器同房间（已验证 Chrome + Safari）
2. 控制台：`[perf] 首屏见他人位置: XXXms`（≤3000）
3. WS 消息无坐标；开发模式 `[audit]` 会拦截信令中的 lat/lng
4. WebRTC DataChannel 可见 `loc` / `snapshot-bundle` 帧
详细步骤：[docs/PERF_TEST.md](docs/PERF_TEST.md)

## 性能数据

| 指标 | 目标 | 实测 |
|------|------|------|
| 首屏见他人 | ≤3s | 400ms |
| 渲染 FPS（4人×10Hz） | ≥50 | 60+ |
| 上报频率 | 10Hz | 100ms tick |
| 测试环境 | — | M 系列 Mac + Chrome/Safari + Wi‑Fi |

## AI 协作说明

| 项 | 内容 |
|----|------|
| 工具 | Cursor Agent（Claude） |
| 流程 | 需求图 → Memory Bank 16 项清单 → Phase 0–7 分阶段实现 |
| 采纳 | 4 人 mesh、tie-break offer、P2P 快照、rAF 地图、WS 重连 + ICE 退避、Vite wss 代理 Safari、Stitch UI |
| 拒绝 | WebSocket 传实时坐标 |
| UI | `design/stitch/` HTML 还原为 Vue 组件，Bottom Sheet 无 Tab |


## 目录结构

```
├── apps/web/           # Vue 前端
│   └── src/assets/images/   # 成员头像（见该目录 README）
├── server/             # 信令 WebSocket
├── docs/               # 架构、TODO、性能测试
├── design/stitch/      # 设计稿 HTML
├── memory-bank/        # 任务与进度
└── README.md
```

## 核心功能进度

[memory-bank/tasks.md](memory-bank/tasks.md) — RM / LS / ST / PF / SG 共 16 项。

## License

MIT — 见 [LICENSE](LICENSE)
