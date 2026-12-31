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

### 31. 全站东方纸艺动效、微交互与 Hero 画布点击彩蛋升级
- **提交**：`5ec88bc` — `feat(ui): add oriental paper-craft micro-interactions, scroll reveal and interactive hero`
- **变更内容**：
  - 新增 `src/polish.css` 独立动效与微交互层：顶部极细朱砂阅读进度丝线、顶栏磨砂宣纸玻璃态与悬停下划线、路由切换宣纸展平入场、全站交错滚动浮现（Scroll Reveal）、纸卡悬停折影与柔光扫面、朱砂主按钮触感回弹与微光扫过、印章盖印微动、弹窗柔顺入场，并完整兼容 `data-motion="reduce"` 与系统 `prefers-reduced-motion`。
  - `src/pages/Home.tsx`：首页 Hero 画布新增**轻点任意处绽放纸屑星屑、轻触中央千纸鹤振翅加速与金光晕环**交互彩蛋；试玩区顶部新增 4 枚能力指标徽章（6,386 词汇 / 321 物象 / 141 折法 / 344 条反应规则）。
- **涉及文件**：`src/polish.css`、`src/App.tsx`、`src/pages/Home.tsx`
- **单点回退**：`git revert 5ec88bc`

### 30. 新增「生态瓶 · 去向录」：记录生灵消失原因并支持一键再折回来
- **提交**：`5d71401` — `feat(garden): add terrarium GoneRecord log and UI modal with 1-click refold`
- **变更内容**：
  - `src/engine/world.ts` 新增 `GoneRecord` 与 `world.gone`（支持持久化），自动记录纸庭里被吃掉、暂居肚子、晒化、烧成灰、沉水、蜕变或离开的生灵去向与原因。
  - `src/ui/GardenView.tsx` 左上角新增「🌿 去向录」入口，打开后可按「全部 / 食物链 / 自然演变」筛选查看，并支持一键「再折一只」将同款生灵放回纸庭（真实纸笺始终受保护不会被吃掉或融化）。
- **涉及文件**：`src/engine/world.ts`、`src/ui/GardenView.tsx`
- **单点回退**：`git revert 5d71401`

### 29. 重写高浓度独立热梗台词 & 新增 23 条纸庭生态瓶食物链/自然规则
- **提交**：`6018cba` — `feat(rules): rewrite meme gags without filler and add 23 ecosystem food-chain rules`
- **变更内容**：
  - 重写 `src/engine/rulesExtra.ts`，删去泛泛的「梦幻联动」模板，为奶龙/奶蛙、胆子肥嘟嘟、蒜鸟、丝瓜汤、牛来、电子木鱼、高雅人士、疯狂星期四、哈基米、吗喽、鼠鼠、乌萨奇、露比、线条小狗、猪猪侠等定制各自独立笑点与反应动作。
  - 新增 `src/engine/rulesEco.ts`（23 条真实生态瓶规则）：狼虎狮追羊鹿兔、狐狸偷鸡、苍鹰俯冲、猫捉老鼠、大鱼吃小鱼、夜枭巡猎、青蛙捕虫、蛛网伏击、刺猬蜷球扎嘴、乌龟缩壳、蜜蜂反蜇偷蜜熊、大象重踏退猛兽、母鸡护雏啄跑狐狸、松鼠上树避险、双猫炸毛对峙、草食啃草、蜂蝶授粉结果、蚯蚓松土催花、落叶化春泥、雨后冒蘑菇、候鸟结伴、雪天抱团取暖。
- **涉及文件**：`src/engine/rulesExtra.ts`、`src/engine/rulesEco.ts`、`src/engine/rules.ts`
- **单点回退**：`git revert 6018cba`

### 28. 修复树、房子、灯笼等固定静物左右摇摆问题
- **提交**：`241e380` — `fix(render): stop trees, houses, lanterns and static scenery from rocking side-to-side`
- **变更内容**：
  - 取消 `render.ts` 中 `canopy` 树冠左右偏移、`drawCutout` 对 `static` 静物的周期倾斜、秋灯夜市灯笼串晃动、竹林与红梅摆动，以及静物被轻戳时的倾斜，让树、房子、灯笼等固定布景稳稳扎根。
- **涉及文件**：`src/engine/render.ts`
- **单点回退**：`git revert 241e380`

### 27. 新增 107 条热梗/美食/国风/治愈系接触反应规则（总计 359 条）
- **提交**：`b68a12f` — `feat(rules): add 107 meme, foodie, guofeng and cozy contact rules (359 total)`
- **变更内容**：
  - 新增 `src/engine/rulesExtra.ts`，覆盖奶龙遇青蛙→奶蛙进化、电子木鱼功德+1、牛来好彩头、胆子肥嘟嘟不惧雷火、蒜鸟劝和、喝碗丝瓜汤降火、高雅企鹅舞、古法手搓、线条小狗贴贴、乌萨奇呀哈蹦高、吗喽炫蕉、鼠鼠囤粮、哈基米开唱、招财猫×锦鲤欧皇暴击、全糖去冰奶茶续命、雪夜鸳鸯火锅、杠上开花麻将、江南油纸伞、月下抚琴、千里江山、公园二十分钟等 107 条新接触规则，总反应规则达 **359 条**（245 接触 + 114 元素）。
- **涉及文件**：`src/engine/rulesExtra.ts`、`src/engine/rules.ts`
- **单点回退**：`git revert b68a12f`

### 26. 本地离线词库量级跃升至 6,386 个不重复词汇（321 类物象）
- **提交**：`eaeae01` — `feat(lexicon): expand offline lexicon to 6386 unique words and 321 categories`
- **变更内容**：
  - 新增 `src/engine/lexiconExtra.ts` 与 `src/engine/lexiconExtra2.ts`，融合 2024–2026 全网健康热梗（奶龙、奶蛙、牛来、胆子肥嘟嘟、蒜鸟、丝瓜汤、高雅人士、手搓/古法、活人感、豆包型人格、电子木鱼、线条小狗、吉伊卡哇/乌萨奇、露比、吗喽、鼠鼠、哈基米/猫meme、一二布布、三丽鸥、脆皮大学生、电子布洛芬）、中华各地美食奶茶火锅、麻将桌游露营滑板、新中式非遗名胜、萌宠细分、花草蔬果、二十四节气与深空天文。
  - 全量 ≥ 2 字去重构建，gzip 增量仅约 +39 KB，情绪测试 130/130 零冲突通过。
- **涉及文件**：`src/engine/lexiconExtra.ts`、`src/engine/lexiconExtra2.ts`、`src/engine/lexicon.ts`
- **单点回退**：`git revert eaeae01`

### 25. 新增 28 种原创几何折纸折法造型（总计 141 种）
- **提交**：`2b9a55b` — `feat(shapes): add 28 original origami silhouettes for trending memes, food and guofeng`
- **变更内容**：
  - 新增 `src/engine/shapesExtra.ts`：包含奶龙、奶蛙、电子木鱼、牛来小牛、肥嘟嘟袋鼠团、蒜鸟、线条小狗、长耳兔团（乌萨奇风）、吗喽小猴、珍珠奶茶杯、冰糖葫芦、麻将牌、黑胶唱片机、沙漏、热气球、摩天轮、小灯塔、油纸伞、琵琶古琴、青花瓷瓶、玉佩平安扣、露营帐篷、滑板、游戏手柄、招财猫、大锦鲤、许愿流星、鸳鸯火锅。
- **涉及文件**：`src/engine/shapesExtra.ts`、`src/engine/shapes.ts`
- **单点回退**：`git revert 2b9a55b`

### 24. 扩充 25 条新词库专属反应规则（总计 252 条）与首页 1,581 词汇数展示
- **提交**：`2952055` — `feat(rules): add 25 new cozy reaction rules and display full 1581-word lexicon count on Home`
- **变更内容**：
  - `src/engine/rules.ts` 新增 25 条围绕新词库的温柔互动规则（卡皮巴拉佛系顶果/镇定场、海獭牵手防飘走、小熊猫举手装凶、樱花落盏、桂落轻舟、黑胶听雨/起舞、露营围炉、夏夜仙女棒、晚霞染纸、星河许愿、良言生花等），总反应规则达 **252 条**（138 接触 + 114 元素）。
  - 首页试玩说明同步更新为展示真实 **1,581 个词汇（263 类物象）**。
- **涉及文件**：`src/engine/rules.ts`、`src/pages/Home.tsx`
- **单点回退**：`git revert 2952055`

### 23. 连锁红线去杂乱与纸庭立体纸雕灯箱质感升级
- **提交**：`c9dc3a3` — `feat(render): declutter combo threads and upgrade paper-cut lightbox mountains & cotton ground`
- **变更内容**：
  - 优化 `drawThreads`：同屏最多显示最近 2 条活跃连锁、每条最多连最后 4 个去重节点、改为柔虚丝线并在 4.2 秒平滑淡出，彻底解决高连锁时红线织网杂乱问题。
  - 纸庭叠山升级为「垂直青绿水墨渐变 + 层叠纸雕投影 + 宣纸切口高光边」，前景地面新增厚棉纸顶边阴影与二次坡度等高暗纹。
- **涉及文件**：`src/engine/render.ts`
- **单点回退**：`git revert c9dc3a3`

### 22. 纸庭 Canvas 视效深度美化（水面倒影、氛围微光与画卷落款小印）
- **提交**：`6107776` — `feat(render): add water reflections, ambient light motes and traditional scroll seal to garden`
- **变更内容**：
  - 有水域场景新增折纸与亮灯灯笼的水面波纹柔光倒影；五境按昼夜与景致飘散氛围浮尘微光；画布四周叠入温润宣纸柔影暗角与右下角传统朱砂场景落款小印（溪岸/云台/夜市/汤泉/星海）。
- **涉及文件**：`src/engine/render.ts`
- **单点回退**：`git revert 6107776`

### 21. 本地离线词典扩充至 1,581 词（263 项物象）
- **提交**：`5b05832` — `feat(lexicon): expand local Chinese dictionary past 1,000 offline foldable words`
- **变更内容**：
  - 新增卡皮巴拉、海獭、小熊猫、樱花、桂花、抹茶、提拉米苏、黑胶、沙漏、露营帐篷、仙女棒、晚霞、银河等高人气日常/诗意物象及高频同义词；可直出词汇从 572 扩至 **1,581 词**（gzip 仅增约 7.5 KB，离线毫秒级解析）。
- **涉及文件**：`src/engine/lexicon.ts`
- **单点回退**：`git revert 5b05832`

### 20. 300 DPI A4 可打印折纸展开图扩充至 20 种传统经典模具
- **提交**：`d862821` — `feat(print): expand 300-DPI A4 printable origami crease patterns to 20 traditional templates`
- **变更内容**：
  - 新增蝴蝶（水雷型）、弹跳青蛙、郁金香、重瓣莲花（双层坐垫型）、四叶风车、游动金鱼、小鲸鱼（风筝型）、猫/狗/狐狸头、和平鸽、小房子（橱柜型）、实用小茶杯、纸头盔、东南西北许愿星、三段小松树等 14 种真实传统折纸展开图与折法步骤，总计覆盖 **20 套展开图 + 11 种关联造型**。
- **涉及文件**：`src/printBook.ts`
- **单点回退**：`git revert d862821`

### 19. 加密云匣 12 词中文纸签助记词与到信无正文邮件轻提醒
- **提交**：`6c3cf0d` — `feat(security): add 12-word Chinese mnemonic recovery and zero-knowledge letter email nudge`
- **变更内容**：
  - 新增 `src/mnemonic.ts`（128 古风双字词表 + 84-bit 真随机熵），设置页加密云匣支持一键生成「12 词中文纸签助记词」作为离线备用恢复钥匙。
  - 数据库 `users` 表无损新增 `notify_mail` 列；已验证邮箱账号可勾选开启「到信无正文邮件轻提醒」，信箱收到新密文时每小时最多发 1 封不含任何正文与折物名的提醒邮件。
- **涉及文件**：`src/mnemonic.ts`、`server/db.mjs`、`server/mailer.mjs`、`server/server.mjs`、`src/sync.ts`、`src/App.tsx`、`scripts/server-test.mjs`
- **单点回退**：`git revert 6c3cf0d`

### 18. 去年今日、美观版年末纪念册 PDF 与 300 DPI 可折模具 A4 打印展开图
- **提交**：`054249d` — `feat(print): add constellation sky, On-This-Day flashback, year-end PDF book and A4 origami sheets`
- **变更内容**：
  - 新增 `src/printBook.ts`：支持导出宣纸排版的「年末纪念册 PDF」（含双城经纬度坐标与直线公里数扉页、往来纸笺、双盲诗合卷与邮印簿）。
  - 仅针对真实可折的 6 种经典模具（信封、千纸鹤、小船、纸飞机、爱心、方形信匣）导出 300 DPI A4 实体折纸展开图（山折实线/谷折虚线/剪裁线/步骤），其余艺术造型自动导出可打印手工宣纸书签。
  - 橱柜顶部新增「去年今日」旧信自动浮现；夜空补齐专属 7 星星座连线。
- **涉及文件**：`src/printBook.ts`、`src/engine/render.ts`、`src/pages/Pact.tsx`、`src/ui/Letter.tsx`
- **单点回退**：`git revert 054249d`

### 17. 笺谱「邮印簿」双人邮票成就、纸庭宣纸画框精修与情绪告别折袋
- **提交**：`93e6d49` — `feat(keepsake): add stamp-seal album, constellation sky, garden frame aesthetics and worry bag`
- **变更内容**：
  - 新增 `src/stamps.ts` 与笺谱「邮印簿」子页签，内置 12 枚可收集的东方纸艺邮票成就（解锁后可选作信封贴票）。
  - 纸庭新增博物馆宣纸双细线画框装裱、柔影暗角与磨砂玻璃 HUD 胶囊质感精修；落笔页新增「情绪告别折袋」。
- **涉及文件**：`src/stamps.ts`、`src/pages/Pact.tsx`、`src/v5.css`
- **单点回退**：`git revert 93e6d49`

### 16. 两地天光日弧（免定位城市时区与实时天气）、见面愿望折页与二十四节气暖笺
- **提交**：`6c6f83c` — `feat(sky): add dual-city sunlight arc with Open-Meteo weather, meeting wishlist and solar-term notes`
- **变更内容**：
  - 新增 `src/sky.ts`：内置 25 座国内外主要城市坐标与时区（零 GPS 权限），绘制「一条日弧 · 两地天光」、计算两城直线公里数与共闲时段，并接入免费免密钥 Open-Meteo 实时天气（15 分钟缓存，离线静默降级）。
  - 见面倒计时弹窗新增「见面愿望折页」（必做 / 有空做 / 日常小事三栏，E2EE 同步）；每逢二十四节气静默向橱柜投递一封本地节气暖笺。
- **涉及文件**：`src/sky.ts`、`src/ui/PactStrip.tsx`
- **单点回退**：`git revert 6c6f83c`

### 15. 同题盲答 & 双盲诗、早安纸条玻璃瓶、可自主点开的暖手小物
- **提交**：`01b10c7` — `feat(ritual): add Blind Q&A / Dual-Blind Poem, morning note jar and opt-in warm-hand gift`
- **变更内容**：
  - 纸约顶条新增统一「✦ 雅趣」入口与 `src/ui/RitualDrawer.tsx`：支持背对背「同题盲答 / 双盲诗」（双方交卷瞬间同时合卷揭晓）、3~30 张「早安纸条玻璃瓶」（每日摇出一只），以及长按蓄力送出的「未点开暖手小物」（对方不主动点开绝不烘干院内雨雪）。
- **涉及文件**：`src/store.ts`、`src/sync.ts`、`src/ui/RitualDrawer.tsx`、`src/ui/PactStrip.tsx`
- **单点回退**：`git revert 01b10c7`

### 14. 情境拆封信（Open When）、不预告藏话日历、宣纸金箔刮刮暗签与自勾选心意兑换券
- **提交**：`8e21ea4` — `feat(letter): add Open-When seals, hidden-date letters, gold-foil scratch and redeemable coupons`
- **变更内容**：
  - 落笔页新增可折叠「＋ 加点心意」收纳区，不展开时案头保持简洁留白。
  - 支持火漆情境封条 + 可选暗号门禁、不预告藏话日历（到点前在橱柜完全隐藏）、Canvas `destination-out` 真实宣纸金箔刮刮暗签（`src/ui/ScratchFoil.tsx`），以及纯线下自勾选核销的心意兑换券（零真实消费，核销回执 E2EE 同步）。
- **涉及文件**：`src/store.ts`、`src/sync.ts`、`src/ui/ScratchFoil.tsx`、`src/ui/Letter.tsx`、`src/pages/Pact.tsx`、`src/v5.css`
- **单点回退**：`git revert 8e21ea4`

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
