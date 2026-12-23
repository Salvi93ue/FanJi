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
