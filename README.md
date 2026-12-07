# 凡几（Fanji）v5

> **想你一次，就折一只。**  
> 一款融合东方手工纸艺美学、多米诺涌现式「纸性物理引擎」与端到端加密「两相寄送」的情感轻社交应用（Web + PWA + Capacitor Android）。

---

## 核心特性

### 1. 纸性引擎 & 五境纸庭
- **233 种物象词典 · 27,000+ 组合**：输入任意中文词即可通过词典/构词/修饰词/字族推断折成可动纸生灵，113 条接触规则与 114 种元素反应触发连锁多米诺事件。
- **五境数学地形纸庭**：竹溪小院（`creek`）、山巅云台（`cloud`）、秋灯夜市（`lantern`）、霜雪温泉（`onsen`）、潮汐纸海（`sea`），基于岸肩约束与二分求交精确贴合地面与水面。
- **二阶纸艺合成 & 温柔趣味彩蛋**：孔明灯升空、放河灯、冰糖葫芦、夜空纸雕极光、花旋风等二阶合成，以及连戳三下互动与健康趣味彩蛋。

### 2. 两相寄送（核心情感闭环）
- **双通道寄送**：支持实时暗号同庭（`#/j/...` 共享纸庭与场景/天象同步）与异步公开纸匣（`#/box/...` 链接 + 6 位口令，无需注册即可拆封，支持防越权撤回）。
- **回折一封 · 两相羁绊**：拆开来信一键回折，两只折物在纸庭主动寻路靠近、浮现朱砂红线并触发「回折重逢」。
- **双人同庭合折信物**：分属双方的纸笺在庭中相遇合折出「比翼鹤 / 并蒂莲灯 / 同心星瓶 / 同心纸胜」，双端同步写入纪念册。
- **慢递邮戳与飞鸽预告**：支持「15 秒体验档 / 今夜 22:00 / 明晨 08:00 / 自选钟点」慢递，未到点前对方纸庭上空有衔信白鸽巡航。
- **五声八音盒旋律纸笺**：宫商角徵羽 8 音纸孔条随信端到端加密寄出，拆信瞬间与庭中轻戳自动用 WebAudio 柔声奏响。

### 3. 本机优先 & 安全隐私架构
- **零门槛本机优先**：免登录即可完整体验；可选注册账号开启 **端到端加密云备份**（WebCrypto PBKDF2 + AES-256-GCM + 服务端 `revision` 乐观锁防覆盖）。
- **零外部依赖后端**：Node.js 22 原生 `node:sqlite`（WAL 模式 8 表）、异步 `scrypt` 密码哈希、共享密钥哈希信箱鉴权与防 SSRF 外部 AI 安全代理（未配置 AI 密钥时 0 延迟回退本地确定性引擎）。

---

## 技术栈

- **前端**：React 19 + TypeScript + Vite 8 + Canvas 2D + SVG + WebAudio
- **移动端**：Capacitor 8（Android SDK 36）
- **后端**：Node.js >= 22.5 原生 `http` + `node:sqlite`（零第三方运行时依赖）

---

## 快速开始

> 环境要求：Node.js `>= 22.5`

```bash
# 1. 安装依赖
npm install

# 2. 启动前后端联调（前端 5173，后端 5178）
npm run dev:all

# 3. 生产构建与全量自动化测试
npm run build && npm run test:all
```

### Android 命令行打包（需 JDK 21 + Android SDK 36）

```bash
npm run build
npx cap sync android
cd android && ./gradlew.bat assembleDebug --no-daemon
# 产物：android/app/build/outputs/apk/debug/app-debug.apk
```

### 云服务器一键部署（Ubuntu 22.04/24.04 & Debian 12）

```bash
# 本地生成部署包（仅 ~280 KB）
npm run pack:deploy

# 上传 fanji-deploy.tgz 与 deploy/setup.sh 到服务器后执行：
sudo bash setup.sh 你的域名.com
```

详细部署与安全说明见 [`deploy/setup.sh`](./deploy/setup.sh) 与 [`deploy/Caddyfile.example`](./deploy/Caddyfile.example)。
