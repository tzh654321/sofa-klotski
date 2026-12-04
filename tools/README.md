# tools/

开发期脚本。页面本身不依赖这里（`file://` 双击 `index.html` 就能玩），
只有改关卡、重算难度、导入外部关卡时才用得上。

## 正式入口

| 脚本 | 用途 |
| --- | --- |
| `serve.js` | 本地写盘服务：编辑器里增改删关卡直接落到 `levels/`，并自动重建关卡包。`npm run serve` |
| `build-levelpacks.js` | 把关卡文件打包成 `levelpacks.js`（首屏）和 `solutions/*.js`（按需）。`npm run build` |
| `import-json.js` / `import-hrs.js` / `import-hanoi.js` / `import-loom.js` | 从外部格式导入关卡 |
| `add-levels.js` | 批量导入 `tools/inbox/` 里的关卡源数据 |
| `export-builtin.js` | 把内置关（`lib/legacy-keys.js` 里 12 个历史 key）导出成关卡文件（兼容旧流程） |
| `grade.js` / `difficulty-stats.js` / `audit-meta.js` | 难度评分、统计、meta 体检 |
| `recompute.js` | 批量重算关卡 meta（可配 worker 数） |
| `score-shuffle.js` / `score-p15.js` / `score-solution.js` | 随机型、十五子、单条解法的评分 |
| `solve-hanoi.js` / `solve-sokoban.js` / `solve-lockstep.js` | 专用求解器 |
| `gen-*.js` | 各类关卡生成器（横/纵、推箱、像素字、Y 锚点、十字阵） |
| `make-*.js` / `variants.js` | 关卡变体与手工生成 |
| `replace-diagsemi.js` | 把旧关卡里的斜半圆换成小圆 + 弓形 |
| `level-scatter.*` | 关卡散点图（浏览器打开 `level-scatter.html`） |
| `freedom-check.js` / `bubble-forge.js` / `cross-engine.js` | 被测试或正式脚本复用的共享库 |

## 目录

- `gen/` —— 生成器的辅助脚本与日志（日志不进 git）
- `maze/` —— 迷宫生成器 `evolve.cjs` 与说明；难度公式已移到 `lib/difficulty.js`
- `inbox/` —— 导入源数据
- `data/` —— 静态数据
- `_experiments/` —— 一次性搜索 / 探针 / 旧方案（`freedom-*`、`bubble-*`、`cross-*`、
  `nested-*`、`probe-*` 等）。不参与构建和测试，留作考古；内部相对路径已按新位置修正。
- `_archive/` —— 更早的归档

## 常用命令

```bat
npm run build
npm run serve
node tools/recompute.js --set 华容之书
node test/levelpacks.test.js
```
