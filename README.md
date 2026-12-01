# 荐书小程序 · 开发工程

> 一句话定位：**一个人人都能用的荐书工具，让每次认真荐书都被看见、被记住。**
> 原生微信小程序 + TypeScript，个人主体，云开发环境已打通。
> 第一个可运行版本（本地规则基线评审 + 荣誉体系 + 运营活动管理）已完成。

## 1. 项目信息

| 项 | 值 |
|---|---|
| 小程序名称 | 荐书 |
| AppID | `wxbbf097fce15927bc`（已写入 `project.config.json`，公开配置） |
| 主体 | 个人主体（无微信支付，收款走公众号 / 第三方） |
| 云开发环境 ID | `book-pick-2026-d1go0q67ue516cbcb`（个人版，到期 2027-05-27，地域上海） |
| 技术栈 | 微信原生小程序 + TypeScript（`npm run build` 产出 `.js`） |

> **编译链路（必须遵守）**：微信开发者工具的 TypeScript 编译插件在本工程不可靠，已关闭 `useCompilerPlugins`。运行文件 `.js` 由本地 `npm run build`（`tsc`）产出并提交入库。修改任何 `.ts` 后**必须 `npm run build`**，再点开发者工具「编译」，否则改动不生效。

## 2. 已实现功能（第一个可运行版本）

| 模块 | 内容 | 依据 |
|---|---|---|
| 首页 | 标语、推荐主入口、荐书概览、规则说明、活动卡位、环境自检 | PRD 4.1 |
| 荐书 | 7 字段表单（对象/书名/作者/理由/提问/境界标签/封面预留）→ 基础检查 → 五维度规则基线评审 → 保存 → 荣誉推导 → 结果展示 | PRD 3.1 / 5.1 |
| 评审 | 有效性与质量分离；短理由不等于无效、不设字数门槛；五维度各 20 分；提问质量独立评分（≥80 计入提问匠人）；版本化记录 | quality-evaluation.md V1.0 |
| 荣誉 | 四境界自动晋升（只升不降）、提问匠人三阶、亲子荐书官、人生荐书人、你的第一步（仅时间轴）；AI 未验证前金丹及以上标「待开放」 | level-rules.md / honor-system.md |
| 书单 | 10 套模板占位、选书、canvas 生成分享卡、保存相册；荣誉可全关；不展示编号/人数/稀缺比例 | PRD 4.3 |
| 我的 | 荣誉档案、境界进度、数据概览、三套皮肤切换（典雅/东方/极简） | PRD 4.4 |
| 运营活动 | 列表/编辑/详情三视图、草稿/定时发布/立即发布/暂停/恢复/结束/复制、时间冲突校验、左闭右开、展示层与调度层分离、调度模拟 | 运营活动 PRD / 方案 2.6 |

**明确标注的限制**：
- 评审是**规则基线**，不是 AI 评分；AI 测试集验证前金丹及以上不正式授予。
- 数据存储当前为本地 Storage，仓储层接口已抽象，可平滑切云开发集合。
- 封面上传、相册授权、真实定时触发器、AI 混元接入、分享图真实小程序码为后续版本。
- 个人主体不做支付、登录手机号、社区与积分商城。

## 3. 目录结构

```text
HANDOFF.md               环境交接历史参考（Codex 交接已取消）
README.md                本文件
docs/                    真机预览证据图
tests/selftest.js        核心规则自测（27 项）
app.ts / app.js           全局入口（含 wx.cloud.init）
pages/index/              首页
pages/recommend/          荐书表单与评审结果
pages/posters/            书单与分享卡
pages/profile/            我的 / 荣誉档案
pages/honor/              荣誉晋升详情
pages/admin/              运营活动管理
models/types.ts           数据模型（对齐 PRD 数据字典）
services/repository.ts    数据仓储（本地实现，云端可替换）
services/reviewer.ts      规则基线评审器
services/honor.ts         荣誉推导
services/activity.ts      活动规则与状态机
services/poster.ts        分享卡绘制
constants/rules.ts        规则常量唯一来源
styles/tokens.wxss        三套皮肤视觉 token
```

## 4. 本地运行与自测

1. 装依赖：`npm install`。
2. 构建：`npm run build`（产出全部 `.js` 运行文件，已入库）。
3. 自测：`npm test`（build + 27 项核心规则回归；不依赖微信环境）。
4. 打开微信开发者工具 → 导入本目录 → 编译。AppID 已配置。
5. 首次打开某个新页面若空白，点一次「编译 / 刷新」即可（IDE 缓存行为）。

脚本：

| 命令 | 作用 |
|---|---|
| `npm run typecheck` | 静态类型检查，不产出文件 |
| `npm run build` | `tsc` 产出 `.js`，**改完 .ts 必须运行** |
| `npm test` | build + 核心规则自测 |

## 5. 云开发环境

环境 ID `book-pick-2026-d1go0q67ue516cbcb`，个人版，生效中，上海，到期 2027-05-27 23:59:59。
`cloudfunctions/hello` 已部署并完成模拟器 + 真机真实调用（证据见 `docs/`）。当前业务数据走本地 Storage，云集合尚未创建——按边界约束，不创建业务集合、不写业务逻辑到云端。

## 6. 安全约束

- 云开发密钥、管理员口令不得入库；AppID 与环境 ID 属交接信息，可入库。
- `project.private.config.json`、`node_modules/` 已忽略。
- 不展示获奖人数、全局编号、稀缺比例；未开放荣誉只显示「待开放」。
- 评审结果明确标注「规则基线评审」，不冒充 AI。

## 7. 仓库

`https://github.com/abshawn/book-picks`（Public，主分支 `main`）。
