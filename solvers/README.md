# solvers/ —— 一个求解器一个文件

关卡 JSON 用 `level.solvers` 声明「我这关用哪一个（或哪几个）求解器」，
页面和工具都只认这个声明，不再靠 `solver` 别名、文件名或块数去猜。

```json
"level": { "...": "...", "solvers": ["loom", "shuffle"] }
```

| id | 文件 | 说明 | 典型关卡 |
|---|---|---|---|
| `bfs` | `bfs.js` | 通用 BFS/A*：先快速解当上界，再 BFS 证明最短；超上限就是「快速解」 | 绝大多数关 |
| `file` | `file.js` | 直接回放关卡文件里存的参考解（不搜索，逐步校验） | 备用 |
| `hanoi` | `hanoi.js` | 嵌套盘：整盘搬动的宏动作解（来自关卡文件），非单格最短 | 汉诺塔三关 |
| `p15` | `p15.js` | 4×4 数字华容道：快速 / 最短（IDA*+PDB）/ 分层三模式 | 4阶数字华容道 |
| `lockstep` | `lockstep.js` | 单空位连环盘：闭环三循环独立构造任意局面的解 | 三连环 / 二连环 |
| `shuffle` | `shuffle.js` | 随机型：回放本局打乱序列的逆（必定走得回去，不保证最短） | 织布机、完美正方形… |
| `loom` | `loom.js` | 织布机：加权 A* 逐个权重试，拿一条能走通的解 | 织布机 |

## 这些是「引擎」，不注册求解器

有两个求解器太厚（各几百行、还带 worker 和模式库），算法本体单独成文件，
不参与 `SOLVERS.register`，只往 `window` 上挂一个对象，由上面的适配器调用。
**根目录不要再放求解器代码**——凡是跟「怎么解」有关的都在这个目录里：

| 文件 | 全局名 | 被谁用 | 说明 |
|---|---|---|---|
| `lockstep-core.js` | `Lockstep` | `solvers/lockstep.js`、`tools/score-shuffle.js` | 单空位闭环三循环构造（2.5 百行） |
| `p15-core.js` | `Puzzle15` | `solvers/p15.js`、`tools/score-shuffle.js` | 4×4 十五子 IDA* / 分层（650 行） |
| `p15-pdb.js` | `Puzzle15PDB` | `solvers/p15.js`（主线程兜底）、`p15-worker.js` | 模式数据库建表与查询 |
| `p15-worker.js` | — | `solvers/p15.js` 里 `new Worker('solvers/p15-worker.js')` | 后台线程：建 PDB + 跑搜索 |

`p15-worker.js` 的 `importScripts('p15-pdb.js', 'p15-core.js')` 是**相对 worker 文件**解析的，
所以这几个文件必须同目录；页面里的 `new Worker(...)` 路径才是相对 `index.html`。

## 接口

```js
{
  id, label, note,            // note 直接显示在求解面板的说明区
  modes: [{id, label}] | null, // 有多模式就出下拉框（p15）
  async run(ctx) → { moves, states?, start?, visited?, optimal?, statesLabel?, note? }
                  | { error, status?: 'limit'|'unsolvable' } | { cancelled: true }
}
```

`ctx` 由调用方（`index.html` / `tools/load-solver.js`）提供：
`K, SH, raw, L, st, goals, mode, maxNodes, say(html), progress({text,pct,detail}),
stopped(), fileSolution(), loadFileMoves(), shuffle:{log,start}, lockstep, p15`

## 加新求解器

1. 在 `solvers/` 新建 `xxx.js`，照上面的形状 `SOLVERS.register({...})`（浏览器与 node 共用）。
2. `index.html` 的 `<script>` 里加一行。
3. 需要的关卡在 `level.solvers` 里写上 `"xxx"`（`node tools/declare-solvers.js` 会按结构自动写，特例手改）。
