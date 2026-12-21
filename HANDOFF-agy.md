# 交接说明 · 给 agy（后续迭代优化）

> 交接日期：2026-12-20　｜　交接方：WorkBuddy　｜　接手方：agy  
> 工程：`荐书小程序工程/`（原生微信开发者工具项目）  
> 本文是**当前唯一有效的交接依据**。根目录 `HANDOFF.md`（2026-12-01，给 Codex）和 `README.md` 中部分进度描述已过时，仅作参考，不要拿它们当现状。



---

## 0. 30 秒速览：现在是什么状态

| 项       | 状态                                                                    |
| ------- | --------------------------------------------------------------------- |
| 业务开发    | **基本完成**，MVP 全链路可跑通（荐书 / 评审 / 荣誉 / 书单 / 云同步 / 活动）                     |
| 最后一次提交  | `9d3b90e`（2026-12-03，v2.3 设计稿还原 + 豆瓣实时搜索）                             |
| 工作区     | **22 个改动文件 + 新增文档/截图/测试/二维码，尚未提交**（v2.4 · 12-07 批次）                   |
| 自测      | `npm test` 全绿（核心 35 + 设计守卫 16 + 搜索 13 + 白屏/缓存/云端/流程等 smoke，0 FAIL）    |
| 真机预览二维码 | `docs/预览二维码-v2.4-真机验证.png`（2026-12-20 23:44 生成，包 1.1 MB）**已交付用户真机验证** |
| 卡点      | 用户真机验证（相册保存 + 荐书页屏幕尺寸）尚未回执 → Gate2 版本尚未提交                             |
| 下一步     | 拿到真机回执 → 修正验收记录误标 → 提交 Gate2 → 进入设计稿视觉迭代（见第 5 节）                      |

**一句话**：代码侧做完了，卡在"提交前的真机确认"。你接手的第一件事不是写新功能，是先把这个尾巴收掉。

---

## 1. 环境与硬约束（先看这个，别踩坑）

| 项     | 值                                                                              |
| ----- | ------------------------------------------------------------------------------ |
| 仓库    | `https://github.com/abshawn/book-picks`（Public）                                |
| 分支    | 本地分支 `master`，跟踪远端 `origin/main`（注意名字不一致，push 用 `git push origin master:main`） |
| AppID | `wxbbf097fce15927bc`（已写入 `project.config.json`，公开配置，勿改成测试号）                    |
| 云开发环境 | `book-pick-2026-d1go0q67ue516cbcb`（个人版，上海，到期 **2027-05-27 23:59:59**）          |
| 小程序名称 | 荐书 / ai-book-recommender                                                       |
| 技术栈   | 微信原生小程序 + TypeScript，**不用 Taro / uni-app / 浏览器 API**                           |

### ⚠️ 头号坑：改 `.ts` 必须 build

微信开发者工具的 TS 编译插件在本工程不可靠，已关闭 `useCompilerPlugins`。

- `.ts` 是源码，**`.js` 才是运行时真正加载的文件，且 `.js` 已入库**。
- 修改任何 `.ts` 后**必须 `npm run build`**，再点开发者工具「编译」，否则改动不生效。
- 不要重新打开微信 TS 编译插件，不要删除/忽略 `.js`，不要改 `tsconfig.json` 产出配置。
- 历史上插件生成过空的 `data:{}`，导致"标签在、数据全空"的假编译。

脚本：`npm run typecheck`（只检查）、`npm run build`（产出 `.js`）、`npm test`（build + 全套回归）、`npm run ai:eval` / `npm run ai:export`（影子评审）。

### 其他边界

- 个人主体：不做微信支付、不做手机号登录、不做社区/积分商城。
- 密钥（`HUNYUAN_SECRET_ID/KEY` 等）只走云函数环境变量，**不入库、不下发客户端、不写日志**；AppID/环境 ID 属交接信息可入库。
- 不展示获奖人数、全局编号、稀缺比例；未开放荣誉只显示「待开放」。
- 评审结果标注「规则基线评审」，AI 结果标注「影子模式，仅供参考」。
- 设计稿/PRD **不在本仓库**，在上级目录 `荐书小程序设计/`（9 份文件，含 Gate2 视觉稿 offline.html、低模 11 屏、运营活动交互稿、PRD、部署方案等）。开工前先读它们。
- git 推送偶发代理 502（`CONNECT tunnel failed` / `SSL unexpected eof`），重试即可，不是凭证问题。

---

## 2. 目录与模块地图

```
app.ts / app.js            全局入口（wx.cloud.init + 启动同步）
pages/index/               首页（Gate2 7 区块）
pages/recommend/           荐书表单（7 字段 + 5 评审态 + 图书搜索入口）
pages/bookSearch/          图书搜索页（云函数代理豆瓣 subject_suggest + 本地降级）
pages/posters/             书单 / 分享卡（10 模板 + canvas 绘制 + 相册保存）
pages/profile/             我的（8 区块 + 荣誉档案 + 三皮肤切换）
pages/honor/               荣誉详情（证书卡 + 晋升仪式态）
pages/admin/               运营活动管理（孤岛，用户端无入口）
services/
  repository.ts            混合仓储（本地 Storage 主读 + 云端镜像）
  cloudSync.ts             云同步合并（按 updatedAt，节流 1s）
  reviewer.ts              规则基线评审（五维 20 分 / 提问质量独立）
  honor.ts                 荣誉推导（只升不降）
  activity.ts              活动状态机（展示层与调度层分离）
  poster.ts                分享卡 canvas 绘制（三皮肤色板 + 模板参与）
  bookSearch.ts / upload.ts / posterQr.ts / aiReview.ts / skin.ts / utils.ts
constants/
  rules.ts                 规则常量唯一来源（含 AI_REVIEW_VERIFIED 开关）
  bookCatalog.ts           42 本中文书本地降级库
cloudfunctions/
  hello/                   Gate T0 连通验证（已部署）
  stateSync/               用户状态读写 user_state（其余依赖它）
  qrcode/                  小程序码（wxacode.getUnlimited）
  activityCron/            定时翻转活动状态（每 5 分钟，写 cron_logs）
  aiReview/                混元-turbo 影子评审（密钥未配 → NOT_CONFIGURED）
  bookSearch/              代理豆瓣 subject_suggest（已部署，实时搜索）
styles/
  tokens.wxss              三套皮肤色值（写死色值，不用 CSS 变量）
  icons.wxss               设计稿 SVG path 转 base64 data URI 的 `.ico` 规则
tests/                     12 个 smoke/eval 脚本（详见第 4 节）
docs/                      验收记录、差异报告、各版本预览二维码、截图
```

数据模型：`models/types.ts`。云集合目前**只用 1 个 `user_state`**（所有数据塞一个 JSON），部署方案原本要求 5 个集合（users / recommendations / activities / honors / operationLogs）——这是已知差距，若做全量迭代需重构数据层并迁移。

---

## 3. 当前待办（按优先级，照顺序做）

### P0 · 先收尾 Gate2（别跳过）

1. **等用户真机回执**：扫 `docs/预览二维码-v2.4-真机验证.png`，验证两件事：
   - 荐书页：书名/作者输入框文字不贴边，搜索按钮「搜索图书，自动带出信息」完整不裁切；
   - 书单页：生成分享卡 →「保存到相册」→ 授权 → 图片确实进相册（若曾拒绝授权，应弹窗引导去 `openSetting`）。
2. **修正验收记录**：`docs/Gate2-验收记录-2026-12-07.md` 第 72 行 `[x] 提交 Gate 2 版本` 是误标（实际未提交），改为未完成，提交后再勾。
3. **提交 Gate2**：22 个改动文件 + 新增文档/截图/测试。`git add -A && git commit && git push origin master:main`。提交前再跑一次 `npm test` 和敏感信息扫描。

### P1 · 设计稿视觉迭代（用户已认可"差意思"，但仍按稿推进）

- 用户此前明确：优先 P0~P2 把首页/我的/荐书三页做到位，以 **Gate2 视觉稿**（`荐书小程序设计/荐书小程序-Gate2-完整页面视觉设计.offline.html`）为准。
- 冲突口径按已确认结论：短理由**无字数门槛**（R14）、数量用「18」、V1.0「短不等于无效」——不要再问、不要改回去。
- 具体差距清单和工作量估算见第 5 节。**注意：先让用户定档位再动手，不要自作主张全量重构。**

---

## 4. 测试与验证（别信"测试全绿"就以为 UI 没问题）

`npm test` 覆盖：selftest（核心规则 35）、page-config-smoke、blank-screen-guard、design-fidelity-smoke（16）、book-search-smoke、book-search-online-smoke、page-runtime-smoke、cache-migration-smoke、cloud-pollution-smoke、gate2-flow-smoke。

**重要认知**：这些都是 Node 纯函数 / 静态配置 / 生命周期模拟，**零 UI 测试**。历史上出现过"35/35 全绿 + 真机白屏"。UI 正确性必须靠真机或浏览器等价渲染验证，不能只看 npm test。

- 白屏防御：WXML 静态骨架、onShow try-catch、写死色值、版本标识 `BUILD_TAG`（四页统一，改版时同步升 TS/JS，测试用通用语义版本正则断言）。
- 输入控件裁切：用 `docs/验收-输入控件渲染测试.html`（真实 WXSS 数值 + rpx 换算）在浏览器按 375pt / 320pt 视口渲染验证。
- 相册保存三路径：gate2-flow-smoke 已 mock 覆盖（成功 / 授权拒→openSetting / 其他失败→toast）。
- 云函数逻辑：`node tests/ai-eval.js` 看规则基线一致率（当前 10/10）。

---

## 5. 设计稿差距：真实状态与工作量估算

**先纠正一个过时结论**：`docs/设计稿差异分析报告-2026-12-03.md` 是 **v2.3 重构之前**写的，当时首页只覆盖 2.5/8 区块。v2.3 + v2.4 已把这些 P0~P2 项补上了，**不要拿那份报告当现状**。以下是 2026-12-06 基于真实代码重新核对后仍存在的差距。

应用户要求做过估算（±40%）：

| 档位            | 范围                                                                            | token 估算 | 说明                              |
| ------------- | ----------------------------------------------------------------------------- | -------- | ------------------------------- |
| **档 1：视觉收口**  | 清调试痕迹（版本标识/环境自检/立即同步）、tabBar 补线性图标、皮肤补结构级差异（朱砂方印/角框/极简无卡化大字下划线）、五级字号走查、海报跟随皮肤 | 8–13 万   | 一个 session 可做完，集中在样式 + 图标资源     |
| **档 2：加次级页面** | 档 1 + 荣誉页晋大乘仪式卡、活动管理用户端入口与冲突校验/预设模板/确认弹窗、低模 11 屏补齐                            | 18–25 万  | canvas 重写 + 多页面，约 3–4 个 session |
| **档 3：全量**    | 档 2 + 数据模型 5 集合重构与迁移、AI 正式授予门禁                                                | 30–40 万  | 涉及数据迁移与回归，风险高，当前无真实用户、性价比低，不建议  |

硬约束：设计稿是 HTML（React + inline SVG + 自定义 TabBar），小程序是原生渲染（原生导航栏、原生 tabBar 只认 PNG、canvas 海报另画）。**像素级 100% 做不到**，能做到的是结构 / 文案 / 色板 / 组件级对齐。别承诺像素级还原。

---

## 6. 开发者工具操作手册（本次踩坑换来的经验，照做可省几小时）

### 登录态

- 查：`cli islogin --port 9440` → `{"login":true}`。
- 登录入口：CLI 路径 `C:/Program Files (x86)/Tencent/微信web开发者工具/cli.bat`。
- 登录态过期时 `cli open` 报「需要重新登录 code 10」。取二维码：`GET http://127.0.0.1:<port>/v2/login` 直接返回 JPEG（不是 JSON）。
- `cli login` 会挂起等扫码；服务随 CLI 命令退出就关闭，所以**要用后台任务保持服务存活**再抓二维码。
- 2026-12-20 时登录态仍有效（12-15 已扫码），如遇过期请让用户扫。

### 预览二维码生成（关键流程）

1. 关掉所有「微信开发者工具」进程。  
   |  |  |  |  
   | --- | --- | --- |
2. `cli open --project <工程路径> --port 9440` —— 等窗口句柄出现（用 PowerShell `Get-Process | ? ProcessName -match '微信开发者工具' | Select MainWindowHandle`，非零才算起来）。
3. `cli preview --project <路径> --port 9440 --qr-format image --qr-output <输出路径>`。  
   |  |  |  
   | --- | --- |
4. 输出重定向到日志文件（`> /tmp/preview.log 2>&1`），**不要用 `| tail`**——管道缓冲会让你看不到进度，误判为卡死。

### 预览卡死的根因与解法（2026-12-20 实测）

- 症状：停在 `- Preview` 不动；或报 `compile_start` / `child exit before ready: code=5`。
- 真因在 IDE 自己的日志：`C:/Users/absha/AppData/Local/微信开发者工具/User Data/<hash>/WeappLog/logs/*.log`。当时看到 `webcontents-render-process-gone { reason: 'crashed', exitCode: 5 }` 和 `[Devtools] devtools is not loaded properly` / `custom devtools frontend param is missing`——调试器前端未加载。
- **解法：清 IDE 缓存**。关进程 → 把 `WeappCache`、`Crashpad` 改名备份（如 `.bak-1220`）→ 重新 open + preview，一次成功。不要删项目代码。
- **不要用 `--disable-gpu`**：实测会直接导致 `compile_start` 失败（code=5），比正常模式更糟。
- 二维码文件扩展名是 `.png`，但 CLI `--qr-format image` 实际产出 **JPEG**（头 `ff d8`、尾 `ff d9`），完整性按 JPEG 校验，别用 PNG 的 IEND 判断而误报"文件损坏"。

### 云函数部署

- 官方 CLI 可绕开 IDE 确认框：`cli.bat cloud functions deploy --project <路径> --env <envId> --paths <函数目录> --remote-npm-install`。
- `bookSearch` 云函数已部署（代理豆瓣 suggest）；`stateSync` 是其余依赖，改数据层时优先确认它。
- 改云函数后需重新部署才生效。

---

## 7. 交接方给 agy 的建议（别重复我踩过的坑）

1. **不要再把"编译通过 / 测试全绿"当完成标准**。以「和设计稿逐项对齐 + 真机可见」为标准。
2. **白屏问题的历史**：多轮误判（缓存缺字段 → lazyCodeLoading → 缺页面 json/wxss → CSS 变量），最终用静态骨架 + try-catch + 写死色值消除。用户已确认"白屏的好了"，别再回头怀疑它。
3. **图书搜索**：从写死 42 本升级为云函数代理豆瓣 `subject_suggest`（按作者搜"刘兰"能返回结果）+ 本地降级。别退回去做写死书库。
4. **相册授权**：微信在用户拒绝授权后不再弹窗，必须引导 `wx.openSetting()`——这是本轮验收抓出的真实缺陷，已修且测试覆盖，别改回去。
5. **先确认再动手**：用户偏好"先分析、确认范围后再开发"，但也常说"不要等我，你继续"。判断标准：涉及范围/档位/口径（如设计稿冲突）先问；明确的执行任务直接做。
6. **提交前**：复查 `npm test`、敏感信息扫描、diff；不要把 `.bak-*` 缓存备份或登录二维码提交进仓库（必要时加进 `.gitignore` 或删除）。

---

## 8. 交付物清单（本次交接附带）

| 文件                                                | 内容                             |
| ------------------------------------------------- | ------------------------------ |
| `docs/预览二维码-v2.4-真机验证.png`                        | 最新真机验证二维码（JPEG 内容，12-20 23:44） |
| `docs/Gate2-验收记录-2026-12-07.md`                   | 验收记录（第 72 行需修正）                |
| `docs/设计稿差异分析报告-2026-12-03.md`                    | **过时**，仅作历史基线                  |
| `docs/验收-输入控件渲染测试.html`                           | 375/320pt 输入控件裁切验证页            |
| `docs/gate2-screenshots/`                         | 9 张旧截图（12-04，早于输入样式修复，不作验收证据）  |
| `.workbuddy/memory/2026-12-15.md`、`2026-12-20.md` | 近期工作日志（启动/登录/预览卡死根因）           |

有疑问先看 `README.md`（功能清单）和上级目录 `荐书小程序设计/`（设计稿），仍不清楚再问项目负责人。祝顺利。
