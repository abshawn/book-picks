# 荐书小程序 · 开发工程

> 一句话定位：**一个人人都能用的荐书工具，让每次认真荐书都被看见、被记住。**
> 原生微信小程序 + TypeScript，个人主体，云开发环境已打通。
> 第二个可运行版本：规则基线评审 + 荣誉 + 云同步 + 封面上传 + 真实小程序码 + 定时触发器 + AI 影子评审。

## 1. 项目信息

| 项 | 值 |
|---|---|
| 小程序名称 | 荐书 |
| AppID | `wxbbf097fce15927bc`（已写入 `project.config.json`，公开配置） |
| 主体 | 个人主体（无微信支付，收款走公众号 / 第三方） |
| 云开发环境 ID | `book-pick-2026-d1go0q67ue516cbcb`（个人版，到期 2027-05-27，地域上海） |
| 技术栈 | 微信原生小程序 + TypeScript（`npm run build` 产出 `.js`） |

> **编译链路（必须遵守）**：微信开发者工具的 TypeScript 编译插件在本工程不可靠，已关闭 `useCompilerPlugins`。运行文件 `.js` 由本地 `npm run build`（`tsc`）产出并提交入库。修改任何 `.ts` 后**必须 `npm run build`**，再点开发者工具「编译」，否则改动不生效。

## 2. 已实现功能

| 模块 | 内容 | 依据 |
|---|---|---|
| 首页 | 标语、推荐主入口、荐书概览、规则说明、活动卡位、环境自检 | PRD 4.1 |
| 荐书 | 7 字段表单（含封面上传）→ 基础检查 → 五维度规则基线评审 → 保存 → 荣誉推导 → 结果展示 | PRD 3.1 / 5.1 |
| 评审 | 有效性与质量分离；短理由不等于无效、不设字数门槛；五维度各 20 分；提问质量独立评分（≥80 计入提问匠人）；版本化记录 | quality-evaluation.md V1.0 |
| 荣誉 | 四境界自动晋升（只升不降）、提问匠人三阶、亲子荐书官、人生荐书人、你的第一步（仅时间轴）；AI 未验证前金丹及以上标「待开放」 | level-rules.md / honor-system.md |
| 书单 | 10 套模板、选书、canvas 生成分享卡（含真实小程序码）、保存相册；荣誉可全关；不展示编号/人数/稀缺比例 | PRD 4.3 |
| 我的 | 荣誉档案、境界进度、数据概览、三套皮肤切换、手动云端同步入口 | PRD 4.4 |
| 运营活动 | 列表/编辑/详情三视图、草稿/定时发布/立即发布/暂停/恢复/结束/复制、时间冲突校验、左闭右开、展示层与调度层分离、本地模拟 + 云端定时翻转 | 运营活动 PRD / 方案 2.6 |
| **云同步** | 本地 Storage 为主读缓存，`stateSync` 云函数镜像到云数据库 `user_state`；按 updatedAt 合并，离线可用；合并写节流 1 秒 | PRD 待决 B |
| **封面上传** | `wx.compressImage` + 云存储 `covers/<owner>/<id>.<ext>`；失败降级本地路径，不阻断提交 | 方案 2.5 |
| **真实小程序码** | `qrcode` 云函数调用 `wxacode.getUnlimited`，上传云存储后下载本地绘制；失败降级文字标识 | PRD 4.3 |
| **定时触发器** | `activityCron` 云函数每 5 分钟翻转活动状态；规则直接复用前端编译产物 `activity-rules.js`，与展示层同源；写 `cron_logs` | 方案 2.6 |
| **AI 影子评审** | `aiReview` 云函数调用混元-turbo，密钥走云函数环境变量；结果仅展示对比，不写入正式评审与荣誉 | PRD 3.3 |

**明确标注的限制**：
- 正式评审仍是**规则基线**，AI 只是影子参考；测试集验证前金丹及以上不正式授予。
- AI 云函数默认未配置密钥（返回 `NOT_CONFIGURED`），客户端静默降级，不影响主流程。
- 云函数代码已入库但需在开发者工具中逐个部署；`user_state` / `cron_logs` / `qrcodes` 集合由云函数首次写入时自动创建。
- 个人主体不做支付、登录手机号、社区与积分商城。

## 3. 目录结构

```text
HANDOFF.md               环境交接历史参考（Codex 交接已取消）
README.md                本文件
docs/                    真机预览证据图
tests/selftest.js        核心规则自测（35 项）
tests/ai-fixtures.json   AI 评审测试集（10 条标注样本）
tests/ai-eval.js         规则基线 / AI 一致率对比报告
app.ts / app.js           全局入口（含 wx.cloud.init + 启动同步）
pages/index/              首页
pages/recommend/          荐书表单、封面上传、评审结果与 AI 影子对比
pages/posters/            书单与分享卡（含真实小程序码）
pages/profile/            我的 / 荣誉档案 / 云同步
pages/honor/              荣誉晋升详情
pages/admin/              运营活动管理 + 云端调度
models/types.ts           数据模型（对齐 PRD 数据字典）
services/repository.ts    混合仓储（本地缓存 + 云端镜像）
services/cloudSync.ts     云同步合并策略与调用封装
services/reviewer.ts      规则基线评审器
services/honor.ts         荣誉推导
services/activity.ts      活动规则与状态机
services/upload.ts        封面上传与降级
services/poster.ts        分享卡绘制
services/posterQr.ts      小程序码 scene 与画布加载
services/aiReview.ts      AI 评审客户端（影子模式）
constants/rules.ts        规则常量唯一来源
cloudfunctions/
  hello/                   Gate T0 连通验证（已部署）
  stateSync/               用户状态读写 user_state
  qrcode/                  生成小程序码并存入云存储
  activityCron/            定时翻转活动状态（含同源规则副本）
  aiReview/                混元评审 + 返回解析（parse.js 可本地测试）
styles/tokens.wxss        三套皮肤视觉 token
```

## 4. 本地运行与自测

1. 装依赖：`npm install`。
2. 构建：`npm run build`（产出全部 `.js` 运行文件，已入库）。
3. 自测：`npm test`（build + 35 项回归；不依赖微信环境）。
4. 测试集报告：`node tests/ai-eval.js`（规则基线一致率，当前 **10/10 = 100%**）。
5. 打开微信开发者工具 → 导入本目录 → 编译。AppID 已配置。
6. 首次打开某个新页面若空白，用「编译」或等待 IDE 编译队列完成（缓存行为）。

脚本：

| 命令 | 作用 |
|---|---|
| `npm run typecheck` | 静态类型检查，不产出文件 |
| `npm run build` | `tsc` 产出 `.js`，**改完 .ts 必须运行** |
| `npm test` | build + 35 项核心规则自测 |
| `node tests/ai-eval.js` | 规则基线 / AI 测试集一致率，AI 结果可用 `--ai <file.json>` 传入 |

## 5. 云开发环境与部署

环境 ID `book-pick-2026-d1go0q67ue516cbcb`，个人版，生效中，上海，到期 2027-05-27 23:59:59。

已入库云函数：`stateSync`、`qrcode`、`activityCron`、`aiReview`（`hello` 已部署并完成真机验证）。

部署顺序（在开发者工具中右键云函数目录「上传并部署：云端安装依赖」）：
1. `stateSync` —— 其余函数与前端同步都依赖它。
2. `activityCron` —— 部署后定时器每 5 分钟自动执行；管理页可手动触发验证。
3. `qrcode` —— 分享卡生成时调用。
4. `aiReview` —— 如需启用，先在云函数配置中添加环境变量 `HUNYUAN_SECRET_ID` / `HUNYUAN_SECRET_KEY`；否则保持未配置状态，客户端自动降级。

**正式开启 AI 授予的条件**：导出影子调用结果到 JSON，运行 `node tests/ai-eval.js --ai results.json`，一致率 ≥85%，人工审阅样本后，才允许把 `constants/rules.ts` 的 `AI_REVIEW_VERIFIED` 改为 `true`。脚本本身永不自动修改该开关。

## 6. 安全约束

- 云开发密钥、管理员口令不得入库；AppID 与环境 ID 属交接信息，可入库。
- 混元密钥只从云函数环境变量读取，不下发客户端、不写日志。
- `project.private.config.json`、`node_modules/` 已忽略。
- 不展示获奖人数、全局编号、稀缺比例；未开放荣誉只显示「待开放」。
- 评审结果明确标注「规则基线评审」；AI 结果明确标注「影子模式，仅供参考」。

## 7. 仓库

`https://github.com/abshawn/book-picks`（Public，主分支 `main`）。
