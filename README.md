# Dummy Brawl

网页 3D 摩托格斗竞速：一群空心塑料假人骑着滑板车、购物车、办公椅、马桶火箭在路上边跑边互扇巴掌，摔下车就滑稽地爬起来跑回车上。Vite + three.js + TypeScript，没有物理引擎，所有模型在代码里搭。已在 Playgama 上线，CrazyGames 在审。

现在在哪、下一步做什么：[docs/现状.md](docs/现状.md)。

## 跑起来

需要 Node（随 `package-lock.json`）和 Python 3（只有打包用）。

```powershell
npm install
```

```powershell
npm run dev
```

开发服务器在 `http://localhost:5180`。`.claude/launch.json` 里还有：`portal`（5181，打开 `dev/portal.html` 把游戏放进 iframe，模拟门户里的焦点和尺寸）；`phone`（5182）和 `phone-prod`（5183，正式构建）给真机走 `adb reverse` 用；`cg`（5184）预览 CrazyGames 的构建。

## 测试和检查

| 命令 | 做什么 |
|---|---|
| `npm run check` | 提交前必须全过：前后端类型检查、lint（Biome）、平衡表是否过期、文件长度（≤ 500 行）、全部测试和覆盖率下限、正式构建、包体预算 |
| `npm run smoke` | 构建之后跑：无头 Chrome 分十四遍跑，每遍各自重新载入：老玩家（`veteran`）、各个界面（`screens`）、商店（`store`、`shop`）、新玩家前几局（`fresh`）、竖屏（`portrait`）、活动赛（`event`）、懒加载块拿不到（`blocked`）、存档写不进去（`saveFail`）、联机断线和连上（`offline`、`online`）、挑战链接（`dare`）、新内容页（`news`）、第二天回来（`back`）（`scripts/smoke.mjs` 的 `RUNS`，各遍在 `scripts/smoke/`）；`--only screens` 只跑一遍，`--part 2/6` 跑六份里的第二份（CI 一份一台机器），`--shots 目录` 每个检查点存一张图，`CHROME=` 指定浏览器 |
| `npm test` | vitest；`src/sim/determinism.test.ts` 扫模拟层的禁用 API，`world.test.ts` 比黄金哈希 |
| `npm run bot` / `first20` / `seasons` | 无头跑模拟：每局时长、名次、经济曲线、开局 20 秒 |
| `npm run telemetry:pull` / `telemetry:trace` | 拉自己收集器的数据（存在 `telemetry-archive/`，不进 git）；按会话回放事件 |
| `npx tsx docs/tools/gen-balance.ts` | 重新生成 [docs/平衡表.md](docs/平衡表.md)；加 `--check` 只比对不写 |

## 打包

| 命令 | 产物 |
|---|---|
| `npm run build:playgama` | 构建后由 `scripts/pack_playgama.py` 打成 Playgama 要的 zip |
| `npm run build:web` | 构建到 `dist-web/`：自家域名的网页版，`dist` 加清单和 service worker（`npm run check:web` 检查它） |
| `npm run build:crazygames` | 构建到 `dist-cg/` 再打 zip（Basic 轨道，不带 SDK） |

**上传或更新 Playgama 目录之前必须先问用户。** 历次发布见 [docs/发布记录.md](docs/发布记录.md)。

## 目录

| 路径 | 内容 |
|---|---|
| `src/sim/` | 确定性模拟，30 Hz 定步长，不碰 view / DOM / three |
| `src/view/` | three.js 画面、HUD、菜单、输入、声音、画质分档 |
| `src/lab/` | 碰撞试验所（养成）的规则：各部门、玩法和数值表；界面在 `src/view/lab/` |
| `src/i18n/` | 15 种语言 |
| `src/` 根下 | 流程：启动、生涯、比赛、存档、平台（Bridge）、自己的遥测 |
| `scripts/` | 无头 bot、遥测工具、打包、商店素材录制 |
| `server/` | 自己的遥测收集器（Node，Docker 部署），和前端共用 `server/wire.ts` |
| `public/` | CC0 音效和 Bridge 配置 |
| `store/` | 商店文案（多语言）、封面、截图 |
| `dev/` | 本地门户 iframe 页 |
| `wrangler/` | Cloudflare 的网页部署配置 |
| `docs/` | 文档，见下 |

## 文档

| 文件 | 内容 |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 每个会话都要遵守的规则 |
| [docs/现状.md](docs/现状.md) | 版本、上线状态、待定的事、下一步 |
| [docs/设计.md](docs/设计.md) | 玩法、操作、成长线、平台和美术结论 |
| [docs/架构.md](docs/架构.md) | 分层、帧循环、存档、确定性、加载、画质、平台接入 |
| [docs/不做清单.md](docs/不做清单.md) | 定下来不做的事和原因 |
| [docs/平衡表.md](docs/平衡表.md) | 数值总表，脚本生成，以代码为准 |
| [docs/遥测事件.md](docs/遥测事件.md) | 每个埋点事件和字段 |
| [docs/发布记录.md](docs/发布记录.md) | 每次上传的包、发布号、目录更新 |
| [docs/轮次/](docs/轮次/README.md) | 每轮打磨的原始记录，按 `§3.3.xx` 编号查 |
| [docs/全面升级方案.md](docs/全面升级方案.md) | 第一轮升级的施工计划：17 张会话卡，做完了 |
| [docs/第三轮修复和商业化计划.md](docs/第三轮修复和商业化计划.md) | 当前的施工计划：30 张会话卡，开头是进度表 |
| [docs/多人帧同步方案.md](docs/多人帧同步方案.md) | 实时多人的方案和进度（12-15 起在做） |
| [docs/市场调研-2026-11.md](docs/市场调研-2026-11.md) | 平台和竞品调研 |
| [docs/核心玩法与技术方案.md](docs/核心玩法与技术方案.md) | 旧的总文档，现在只是一张跳转索引 |

## Playgama Bridge 没有锁版本

`index.html` 从 `https://bridge.playgama.com/v2/stable/playgama-bridge.js` 加载 Bridge。这个地址是一个渠道，不是版本：Playgama 给的是它当前的 stable 构建，文档里也没有带版本号的 CDN 路径。唯一能锁版本的办法是用 npm 包（`@playgama/bridge`，2026-12-08 是 2.5.1），通过 `playgamaBridge({ mode: 'local' })` 拷进构建。这会改变上传包里的内容，也会改变平台构建检查找 SDK 的方式，所以要等能配合一次上传一起试（S03）。在那之前，Bridge 的改动可能不经我们发版就到达游戏：如果我们没改任何东西而平台出了问题，先看这里。
