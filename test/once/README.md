# test/once —— 一次性体检（不参与全量回归）

这里放「**检查已有关卡是否符合要求**」这类测试：它们锁的是某一关的具体内容
（块数、配色、命名、连通块合并、难度记录…）。关卡内容会随设计调整，这些断言写死了就会
每次全量都红一片，所以从 `test/` 挪出来：

- `node test/run-all.js` **不会**跑这个目录（它只扫 `test/*.test.js`，不进子目录）
- 想跑全部：`node test/once/run.js`
- 想跑单个：`node test/once/forest-maze.test.js`

## 什么时候用它
- 改完某一关的**内容**（重画墙、改名字/颜色、调难度），想确认没画错、没漏合并、记录没漂
- 新关第一次入册，想按"这一关的规格"做一次体检
- **不要**把行为回归（引擎规则、页面交互、写盘 API）放进来——那些必须每次跑

## 已有的
| 文件 | 覆盖 |
|---|---|
| `forest-maze.test.js` | 密林穿行：版面 / 墙已合并 / 命名一一对应 / meta 与现算一致 / 解法回放 / 大索引 grid 不溢出 |
| `forest-maze-ui.test.js` | 密林穿行：页面上块数·名字·颜色与文件一致，面板上的分数/步数/状态数 |
| `fifteen-palette.test.js` | 4阶数字华容道：还原态配色逐格一致（文件 / 关卡包两处同源） |
| `wall-maze.test.js` | 狼烟四起2-1：社区 LURD 文本关按推箱子记关法导入的结果 |
| `levels.test.js` | **全库体检**：布局合法 / 可解 / 步数·手数·状态数·路径数与文件记录一致（要 `_grade-worker` 多核，最慢的一个） |
| `nested-frame.test.js` | 25_嵌套：文件里的解法逐步合法、走完到目标 |
| `beidong-level.test.js` | 28_被动推流：被动块推链的关卡规格 |
| `bubble-level.test.js` | 29_气泡：像素化空心圆规格 |
| `bubble-big-level.test.js` | 31_气泡阵：加难版尺寸/长度/分数 |
| `nest-bubble-level.test.js` | 32_巨泡：壁厚统一、洞内错落 |
| `qipao-level.test.js` | 34_气泡：1 格厚圆环关 |
| `pss-level.test.js` | 35_完美正方形：112×112 满盘 + 块身镂空数字 |
| `bubble-hard-level.test.js` | 38_沸点：7 个 12 格菱形、直径与分数 |
| `qr-level.test.js` | 40_二维码：初始态就是可扫的二维码 |
| `jieli-level.test.js` | 27_借力：解尽可能多步的那一版 |
| `v26-hanoi171.test.js` | 汉诺塔「塞 171 块」上界证书 |
| `v28-y-anchor.test.js` / `v28-y-anchor-ui.test.js` | Y 阵：几何/解法 + 页面（命名配色、目标脚印、面板分数） |
| `v30-cross.test.js` / `v30-cross10.test.js` | 十字阵 20×20 / 10×10：删块让路的最少删块数 |
| `sokoban.test.js` | 推箱子关卡集：8 张截图关 + 1 段社区文本关的规格与解法回放 |

写这类测试的原则：**能从文件里读的期望值就别写死**。要么读文件做自洽校验（数量取自
`rec.level`，把 `meta` 和现算的 `analyze` 对比），只有"画错了/漏合并了/记录漂了"才红。
