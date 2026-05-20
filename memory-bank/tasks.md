# Memory Bank — Tasks

> LocateRoom Lite | 复杂度 Level 3 | 状态：交付收尾

## 当前任务

- **描述**：按需求图交付实时位置共享 Web 应用（WebRTC P2P + 信令）
- **复杂度**：Level 3
- **当前阶段**：Phase 7 — 文档与实测数据

---

## 核心功能验收清单（16 项必达）

### ① 房间管理 RM

- [x] **RM-01** 创建房间（roomId + 可分享 URL）
- [x] **RM-02** 链接入房（`?room=` + userId/昵称）
- [x] **RM-03** 在线成员列表
- [x] **RM-04** 入房/离房提示

### ② 位置共享 LS

- [x] **LS-01** 10 Hz 上报
- [x] **LS-02** 地图实时展示
- [x] **LS-03** DataChannel P2P（信令 audit + 双端联调通过）
- [x] **LS-04** 位置协议 `loc`
- [x] **LS-05** 接收与 rAF 渲染解耦

### ③ 稳定性 ST

- [x] **ST-01** 新人 ≤3s 见全员位置（P2P 快照 + snapshot-request）
- [x] **ST-02** 断网重连（ICE 退避 + WS 自动重连）
- [x] **ST-03** 掉线可感知（弱网横幅 + 成员 offline）
- [x] **ST-04** 本端 leave（beforeunload + 退出按钮）

### 性能底线 PF

- [ ] **PF-01** 4人×10Hz ≥50fps — 待 4 标签实测填 README
- [x] **PF-02** 首屏 ≤3s 埋点（`join-to-first-remote`）
- [ ] **PF-03** 移动 H5 真机 — 局域网 IP + 证书（见 PERF_TEST.md）

### 信令支撑 SG

- [x] **SG-01** join/leave/peer-list
- [x] **SG-02** offer/answer/ice
- [x] **SG-03** snapshot-request（不传坐标）
- [x] **SG-04** 心跳 15s×3

---

## 实施阶段进度

| Phase | 状态 |
|-------|------|
| 0 工程基座 | ✅ |
| 1 信令与房间 | ✅ |
| 2 WebRTC P2P | ✅ |
| 3 稳定性 | ✅ |
| 4 地图性能 | ✅ |
| 5 移动 H5 | 80%（真机冒烟待做） |
| 7 交付文档 | 50%（7.2 性能表待填） |
| 加分 4.5+6.1 | 已回退（维持核心需求） |
