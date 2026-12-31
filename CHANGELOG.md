# 更新日志（CHANGELOG）

本仓库（`https://github.com/Salvi93ue/FanJi`）按「单个功能 / 独立变更」拆分为独立 Git 提交。若某项改动上线后出现异常，可直接按对应提交号单独回退，不影响其余稳定功能。

## 回退速查

- 撤销单个提交（推荐，保留历史记录）：
  ```bash
  git revert <commit_hash>
  ```
- 服务器端已通过 Workbench 发布脚本上线时，按部署输出回滚代码（不覆盖 SQLite 数据库）：
  ```bash
  bash <backup_dir>/workbench-release.sh rollback <backup_dir>
  ```

---

## 2026-12-31 · 狂想创新、大模型接入与体验运维升级（独立提交）

### 13. 湿纸晕墨水痕与昼夜动态定向纸影
- **提交**：`172ecc3` — `feat(render): add wet-paper ink bloom stains and dynamic day-night directional shadows`
- **变更内容**：
  - 下雨或处于温泉雾气场景时，宣纸背景自动生成毛细边缘晕染水痕，雨停后随时间自然风干消退（上限 18 枚，稳跑 60fps）。
  - 折纸地面阴影接入昼夜太阳/月光角度（`shadowSkew`），清晨、正午、黄昏与夜晚呈现出不同倾角与长度的柔和纸影。
- **涉及文件**：`src/engine/render.ts`
- **单点回退**：`git revert 172ecc3`

### 12. 一庭一曲 · 纯 WebAudio 马尔可夫五声生成式纸庭配乐
- **提交**：`cd2eba7` — `feat(audio): add Markov pentatonic generative garden soundtrack via WebAudio`
- **变更内容**：
  - 新增纯 WebAudio 一阶马尔可夫链五声音阶即兴作曲引擎 `gardenMusic`（零音频素材文件，按场景、昼夜、降雨与院内折物平均情绪自动调节音区、留白与节拍）。
  - 纸庭右上角雅集抽屉新增「♪ 五声生成配乐」独立开关，离开纸庭或静音时自动清空调度定时器。
- **涉及文件**：`src/sfx.ts`、`src/ui/GardenView.tsx`
- **单点回退**：`git revert cd2eba7`

### 11. 手绘速度压感与宣纸枯笔飞白
- **提交**：`fe92324` — `feat(drawing): add velocity-sensitive brush width and rice-paper dry-brush feibai`
- **变更内容**：
  - `strokePaths` 融合硬件压感与指针采样间距（行笔速度），实现起笔顿挫、收笔提锋与高速行笔时的宣纸枯笔飞白透明效果，兼容所有历史手绘存档。
- **涉及文件**：`src/drawing.ts`、`src/ui/DrawingPad.tsx`、`src/ui/DrawingView.tsx`
- **单点回退**：`git revert fe92324`

### 10. 邮箱自助换绑与管理台统计/筛选/附图预览
- **提交**：`c18ed97` — `feat(ops): add verified email rebind, admin stats overview, status filter and screenshot preview`
- **变更内容**：
  - 已验证绑定邮箱的账号可在设置中凭「当前密码 + 新邮箱验证码」自助换绑邮箱（拒绝重复绑定同一邮箱或他人已占邮箱）。
  - 管理台新增服务状态概览（`GET /api/admin/stats`：账号总数、反馈总数、待处理数、近 7 天新增）。
  - 管理台反馈列表支持按「全部 / 待处理 / 已处理」筛选（`GET /api/admin/feedback?status=...`），并支持按需展开查看反馈附带的压缩截图。
- **涉及文件**：`server/db.mjs`、`server/server.mjs`、`src/App.tsx`、`src/ui/AdminLogin.tsx`、`scripts/server-test.mjs`
- **单点回退**：`git revert c18ed97`

### 9. 笺谱回忆长图、手绘贴纸库与云备份半自动提醒
- **提交**：`4173b28` — `feat(ux): add memory scroll postcard, hand-drawn sticker library and backup reminder`
- **变更内容**：
  - 笺谱新增「回忆长图」导出（`memoryScrollPostcard`），将纸约互寄纸笺数、两相回折次数、双人合折信物与近期纸笺绘成宣纸竖卷 PNG。
  - 手绘板新增「存贴纸」与「我的贴纸」复用栏（本地保存最多 12 张个人手绘印章贴纸，一键盖章复用）。
  - 已登录账号新增 ≥3 封未备份纸笺时，顶栏设置图标自动给出上传加密云匣轻提醒。
- **涉及文件**：`src/postcard.ts`、`src/pages/Pact.tsx`、`src/ui/DrawingPad.tsx`、`src/App.tsx`
- **单点回退**：`git revert 4173b28`

### 8. 2.5D 透视折痕折叠与拆信摊平动画（含重看展信）
- **提交**：`2c8006a` — `feat(origami): upgrade fold/unfold to 2.5D perspective crease animation with replay`
- **变更内容**：
  - 纯 Canvas 2D 手写 2.5D 铰链旋转透视投影、纸背正反区分、动态朗伯受光与山/谷双色折痕宣纸底图，零外部 3D 依赖。
  - 拆信页右上角新增「重看展信」按钮，可随时回放折纸沿折痕摊平回宣纸信笺的全过程。
- **涉及文件**：`src/engine/render.ts`、`src/ui/Letter.tsx`
- **单点回退**：`git revert 2c8006a`

### 7. 「一图藏一信」明信片 PNG 加密活信隐写与拖图复活
- **提交**：`cc4d937` — `feat(stego): embed encrypted live letters in postcard PNGs with drag-and-drop restore`
- **变更内容**：
  - 新增纯原生 PNG `tEXt` 数据块与 CRC32 隐写模块 `src/stego.ts`，导出的纸笺明信片 PNG 自动内嵌折纸、正文、手绘与八音盒旋律（支持端到端口令加密）。
  - 首页新增「读明信片活信」入口与拖拽弹窗 `LiveLetterModal.tsx`，拖入原图即可当场折出纸物、响起旋律并一键投入试纸台。
- **涉及文件**：`src/stego.ts`、`src/ui/LiveLetterModal.tsx`、`src/postcard.ts`、`src/ui/Postcard.tsx`、`src/pages/Home.tsx`
- **单点回退**：`git revert cc4d937`

### 6. 外部大模型「网站 + 密钥」一键预设与 AI 参数化造新折纸
- **提交**：`499a340` — `feat(ai): add OpenAI-compatible presets, direct/pinned transport and AI parametric origami`
- **变更内容**：
  - 设置页「灵思 AI」内置 DeepSeek、硅基流动、Kimi、通义千问、OpenAI 与自定义 HTTPS 网站一键预设，支持显隐密钥与「试折一词 · 测试连通」（展示模型名、毫秒延迟与通道）。
  - 默认采用浏览器直连（密钥不出设备、零服务端转发风险）；服务端代理同步升级为 DNS 解析固定 IP 建连 + 严禁 3xx 重定向，彻底封堵 DNS 重绑定 SSRF。
  - 新增 `src/engine/polySanitize.ts` 几何消毒器与 `/api/ai/craft`：大模型可直接生成 4~10 个 2D 多边形折面，归一化落地渲染并自动收录至试纸台「我的 AI 造物图鉴」。
- **涉及文件**：`server/ai.mjs`、`src/ai.ts`、`src/engine/polySanitize.ts`、`src/engine/types.ts`、`src/engine/render.ts`、`src/App.tsx`、`src/pages/Other.tsx`、`scripts/server-test.mjs`
- **单点回退**：`git revert 499a340`

---

## 2026-12-23 · 独立更新拆分

### 5. 反馈处理结果站内通知与作者回复
- **提交**：`3ee49ed` — `feat(feedback): add admin reply and in-app My Feedback status view`
- **变更内容**：
  - 数据库 `feedbacks` 表无损新增 `admin_reply` 列（默认空字符串），支持保存管理员处理回复（最多 300 字）。
  - 管理员接口 `PATCH /api/admin/feedback/:id/status` 支持同时提交可选的 `reply` 字段；改回「待处理」时自动清空 `processed_at` 与 `admin_reply`。
  - 新增普通用户查询接口 `GET /api/feedback/mine`，仅返回当前登录账号本人提交过的反馈、处理状态、处理时间与作者回复（未登录或管理员会话返回 `401`，隔离不同用户数据）。
  - 前端「反馈」弹窗新增「我的反馈」页签；登录用户收到新的「已处理」状态时，顶栏「反馈」按钮出现红点提示，点开自动直达「我的反馈」并消除红点；游客模式保留清晰说明。
- **涉及文件**：`server/db.mjs`、`server/server.mjs`、`src/sync.ts`、`src/ui/AdminLogin.tsx`、`src/ui/FeedbackModal.tsx`、`src/App.tsx`、`src/v5.css`、`scripts/server-test.mjs`
- **单点回退**：`git revert 3ee49ed`

### 4. Workbench 安全发布与回滚脚本
- **提交**：`16f55f9` — `chore(deploy): add Workbench release and rollback script`
- **变更内容**：
  - 新增 `deploy/workbench-release.sh`，支持 `deploy` / `rollback <backup-dir>` / `authorize <verified-email>` 三项运维操作。
  - 部署前使用 SQLite `VACUUM INTO` 只读快照备份数据库、备份旧版前后端代码，并保留上一版哈希静态资源；部署健康检查失败时自动回滚代码且不覆盖数据库。
  - 补充 WAL 只读快照备份单元测试。
- **涉及文件**：`deploy/workbench-release.sh`、`scripts/server-test.mjs`
- **单点回退**：`git revert 16f55f9`

### 3. 独立管理员登录与账号 / 反馈管理台
- **提交**：`47873d0` — `feat(admin): add isolated admin login, user/feedback viewer and status toggle`
- **变更内容**：
  - 新增独立管理员入口 `/#/admin/login`（不显示在普通页面导航中，不跟随用户自定义信使地址，不持久化令牌到 `localStorage`）。
  - 后端新增 `/api/auth/admin-session`（30 分钟隔离会话）与 `/api/admin/users`、`/api/admin/feedback`、`PATCH /api/admin/feedback/:id/status`。
  - 权限由服务端环境变量 `FANJI_ADMIN_USER_ID` 与 `FANJI_ADMIN_EMAIL` 显式授权，且要求该账号邮箱已通过验证码验证；支持分页查看脱敏账号概况、反馈正文和发信状态，以及切换反馈处理状态（不开放删数据、改账号或补发邮件）。
- **涉及文件**：`.env.example`、`server/db.mjs`、`server/server.mjs`、`src/App.tsx`、`src/ui/AdminLogin.tsx`、`scripts/server-test.mjs`
- **单点回退**：`git revert 47873d0`（若先回退本项，请先回退依赖它的 `3ee49ed`）

### 2. 用户名注册、下线手机号注册与可选邮箱找回密码
- **提交**：`894ea59` — `feat(auth): username-only registration, optional email binding and password reset`
- **变更内容**：
  - 新账号改为**仅支持用户名注册**（2~20 位中英文/数字/下划线，禁止纯数字，密码 ≥8 位 + 图形验证码），前后端统一移除手机号注册及演示验证码逻辑。
  - 完整保留已有旧账号（原手机号 / 邮箱 / 用户名）密码登录与游客昵称试玩。
  - 数据库 `users` 表无损新增 `email_verified_at` 列；新增可选「绑定找回密码邮箱」与「忘记密码」完整邮件验证码闭环（`/api/auth/email-bind-code`、`email-bind`、`password-reset-code`、`password-reset`），重置密码后立即吊销该账号全部旧会话。
- **涉及文件**：`server/db.mjs`、`server/mailer.mjs`、`server/server.mjs`、`src/App.tsx`、`src/pages/Home.tsx`、`src/pages/Other.tsx`、`src/sync.ts`、`src/ui/AuthModal.tsx`、`src/ui/EmailAccess.tsx`、`scripts/server-test.mjs`
- **单点回退**：`git revert 894ea59`（若先回退本项，请先回退依赖它的 `3ee49ed` 与 `47873d0`）

### 1. 页面底部 ICP 备案号与 Service Worker 缓存版本更新
- **提交**：`f091b9d` — `feat(web): add ICP filing footer and bump service worker cache`
- **变更内容**：
  - 页面底部新增低调居中 ICP 备案号页脚（`浙ICP备2026115153号`，点击跳转工信部备案查询页，支持构建时 `VITE_ICP` 覆盖）。
  - 升级 Service Worker 缓存名至 `fanji-v5-20261222`，促使老客户端刷新拉取新版资源。
- **涉及文件**：`src/App.tsx`、`src/v5.css`、`public/sw.js`
- **单点回退**：`git revert f091b9d`

---

## 2026-12-07 · 初始发布

### 0. 凡几 v5 初始版本
- **提交**：`a04ae09` — `feat: fanji v5 initial release (5 scenes, two-way sending, auth/captcha, feedback & android)`
- **说明**：5 套东方纸艺场景、两相寄送（契约同庭/加密纸匣/慢递飞鸽/八音盒/回折羁绊/双人合折）、Node 22 原生 SQLite 后端、AI 代理与 Android Capacitor 工程。
