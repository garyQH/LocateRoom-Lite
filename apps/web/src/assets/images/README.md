# 地图 / 成员头像资源说明

本目录存放**房间内成员头像**（地图标记 + 底部成员列表）。构建时由 Vite 打包进 `dist/assets/`，按 `userId` 哈希**稳定分配**（同一人始终同一张图）。

> **路径必须是** `apps/web/src/assets/images/`（复数 `images`），不是 `assets/image`。

---

## 目录与格式

| 项 | 要求 |
|----|------|
| 位置 | `apps/web/src/assets/images/` |
| 格式 | `.png`、`.jpg`、`.jpeg`、`.webp`、`.gif` |
| 命名 | 任意（支持中文文件名） |
| 数量 | **至少 4 张**（对应 ≤4 人房间）；当前项目 8 张，重复感更低 |

无需在代码里注册文件名；`import.meta.glob` 会自动扫描本目录。

---

## 尺寸与占用（推荐）

界面实际展示为**圆形裁剪**，两处尺寸一致：

| 场景 | CSS 显示尺寸 | 说明 |
|------|----------------|------|
| 地图标记 | 40×40 px（`.map-avatar-ring`） | Leaflet `iconSize` 80×58 含昵称标签 |
| 成员列表 | 40×40 px（`w-10 h-10`） | `object-fit: cover` 居中裁剪 |

### 源图建议

| 项 | 推荐值 |
|----|--------|
| 比例 | **1:1 正方形**（避免拉伸） |
| 像素 | **128×128** 或 **256×256**（@2x 视网膜够用） |
| 单文件体积 | **≤ 50 KB**（当前约 18–22 KB/张，合适） |
| 总资源 | 8 张合计约 **150–200 KB**，可接受 |

过大原图（如 1024×1024、>200 KB）会增大 `dist` 体积与首屏下载，**不会**在界面上更清晰（仍按 40px 显示）。

### 设计注意

- 主体居中，四周留一点边距，避免圆形裁切切掉脸部。
- 避免细线描边贴边；地图上有 2px 彩色描边（自己蓝色 `#1d9bf0`，他人见 `PEER_BORDER_COLORS`）。
- 透明 PNG 可用；背景会透出 `surface-variant` 色。

---

## 分配逻辑

```text
pickAvatarUrl(userId) → AVATAR_URLS[ hash(userId) % 图片数量 ]
```

- 与昵称无关，只与 `userId` 有关。
- 房间人数 > 图片数量时，不同用户可能共用同一张头像（正常现象）。
- 目录为空时：地图与列表显示**昵称首字** fallback，不报错。

相关代码：`apps/web/src/utils/avatars.ts`、`apps/web/src/map/MapView.vue`。

---

## 更换 / 新增图片后的操作

1. 将图片放入本目录。
2. 本地重新构建并部署静态站：

```bash
cd "/Users/mac/Desktop/Location sharing"
npm run build
# 上传 apps/web/dist/* → 服务器 Nginx root（如 /usr/share/nginx/html）
```

3. 手机端**强刷**或清除 Safari 网站数据，避免缓存旧 `assets/*.js`。

**不需要**重启 Nginx；**不需要**重启信令 Docker（除非只改信令）。

---

## 地图上「看不到对方头像」

头像依赖 **P2P 位置数据**，不是图片没上传：

| 顶部状态 | 含义 |
|----------|------|
| 已连接 + **P2P 0/2** | 信令正常，WebRTC 未通 → 无坐标 → **不会画地图标记** |
| 已连接 + **P2P 2/2** | 应能看到对方头像与位置 |

排查见：[docs/TURN_SETUP.md](../../../../docs/TURN_SETUP.md)、[docs/DEPLOY_jmqy.top.md](../../../../docs/DEPLOY_jmqy.top.md)。

---

## 当前项目示例

| 文件（示例） | 约大小 |
|--------------|--------|
| `画板 1 10.png` … `画板 17 1.png` 等 8 张 | 各约 18–22 KB |

构建后文件名会带 hash，例如：`dist/assets/画板 7 1-CTaneIlL.png`。

---

## 相关文档

- 根目录 [README.md](../../../../README.md)
- 部署 [docs/DEPLOY_NGINX_STATIC.md](../../../../docs/DEPLOY_NGINX_STATIC.md)
- P2P / TURN [docs/TURN_SETUP.md](../../../../docs/TURN_SETUP.md)
