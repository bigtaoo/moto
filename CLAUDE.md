# Dummy Brawl：每个会话都要遵守的规则

这些规则来自 [docs/全面升级方案.md](docs/全面升级方案.md) §2，S04（2026-12-08）搬到这里。改规则先问用户。项目是什么、怎么跑，见 [README.md](README.md)；现在在哪，见 [docs/现状.md](docs/现状.md)。

## 不做的事

完整清单和每条的原因在 [docs/不做清单.md](docs/不做清单.md)。最常碰到的：

- 不上物理引擎，不用 PBR 贴图，不用 AI 生成的模型、贴图或图片。所有美术是代码建模加顶点色。
- 不带 Road Rash 或 Smash Speed 的任何字样、人物、美术、音乐。
- 界面不用 emoji，不强制登录，不做独立的"风格点"货币。
- 实时多人 12-15 起在做（`docs/多人帧同步方案.md` §1.0），模拟层只能由 T14 一个会话改。
- 起身动画是笑点，不缩短；摔倒保持滑稽。

## 代码

- 每个文件不超过 500 行（`npm run check:filelength`）。超了就拆成独立的类，不许用 `export *` 的壳文件。
- `src/sim` 不能引用 view、DOM、three，不能用 `Math.random`、开方和三角函数、`log`/`exp`/`pow`、`Date` 和计时器（`src/sim/determinism.test.ts` 会扫）。规则和原因见 [docs/架构.md](docs/架构.md)。
- 改了 sim 的行为就要升 `SIM_VERSION`（`src/sim/config.ts`）并更新金哈希；没改行为就不许动金哈希。
- 同一时间只有一个会话改 `src/sim`。
- 新的玩家可见文字必须 15 种语言全加（`src/i18n/`）。每个会话把自己的键放在文件末尾一个连续块里，块首注释 `// Sxx`。
- 新功能有自己的界面，不往标题卡片里再塞一行。赛中反馈不放在视线正中，也不钉在玩家身上。
- 花钱口要能重复、能随进度涨价，不做一次性的。
- 数值改了以后重新生成平衡表：`npx tsx docs/tools/gen-balance.ts`（忘了的话 `npm run check` 里的 `check:balance` 会红）。
- 提交前 `npm run check` 必须全过。

## 验收

- 自然流量每天只有 2–4 个新玩家，**不要写靠人数判定的验收标准**（[§3.3.90](docs/轮次/3.3.81-90.md)）。验收是"试玩判断 + 可自动检查的事实"。
- 改之前先在轮次日志里写下判断标准，改完写后记，沿用每轮的写法。轮次日志只追加到 [docs/轮次/](docs/轮次/README.md) 最后一个文件的末尾，编号接着往下排，**已有的 `§3.3.xx` 编号永远不改**（代码注释靠它找）；同时在 `docs/轮次/README.md` 的索引表里加一行。
- 画面或性能有变化的会话，结束前要在真机上看一遍（Galaxy A16，走 adb）。
- 桌面无头截图可用 `scripts/capture_cover.mjs` 的套路：给页面注入假的 `requestAnimationFrame` 和时钟，用 CDP 手动推帧再截图。内置浏览器窗格隐藏时动画帧不会跑，不要在那里等画面。

## 发布

- 上传 Playgama 或更新目录之前必须先问用户。会话卡里的"完成"不包含上传，上传统一在 R 会话做。每次上传记进 [docs/发布记录.md](docs/发布记录.md)。
- 不要自己打开 Playgama 的沙盒、QA 页或游戏页（会拉低启动和时长数据）。
- 提交信息末尾署名 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。直接推 main（并行会话在各自的 worktree 里做，由主会话一个个合回）。

## 文档该写在哪

| 改了什么 | 更新哪里 |
|---|---|
| 玩法、操作、成长线 | [docs/设计.md](docs/设计.md) |
| 分层、加载、存档、画质、平台接入 | [docs/架构.md](docs/架构.md) |
| 数值 | 改代码，然后重新生成 [docs/平衡表.md](docs/平衡表.md) |
| 埋点 | [docs/遥测事件.md](docs/遥测事件.md) |
| 上传、发布 | [docs/发布记录.md](docs/发布记录.md) |
| 定下来不做的事 | [docs/不做清单.md](docs/不做清单.md) |
| 每轮的过程 | [docs/轮次/](docs/轮次/README.md) 末尾 |
| 版本、上线状态、待定的事 | [docs/现状.md](docs/现状.md)（改写，不追加） |
