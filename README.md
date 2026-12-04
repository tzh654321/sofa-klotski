# 沙发华容道

html构建的滑块解谜，拥有可旋转的沙发等异形滑块，多样的目标设置与滑块属性组成丰富的玩法。

![alt](docs/level.png)
![alt](docs/sokoban-3.png)
![alt](docs/nested.png)

推荐用 `serve.bat`（或 `npm run serve`）启动，双击 `index.html` 启动将无法保存关卡修改；重建关卡包 `npm run build`；测试 `npm test`，纯 Node 用 `npm run test:fast`。

## 目录

| 路径 | 作用 |
|---|---|
| `levels/` | 一关一个 json。`levels/` 根目录 = 「待分类」，子文件夹 = 关卡集，可以继续套子目录； |
| `levelpacks.js` | 构建产物（首屏数据，不含解法） |
| `solutions/` | 构建产物：每个关卡集一条，存该集所有关的**压缩解法串**（点「播放」时才加载） |
| `solvers/` | 求解器，一个文件一个；关卡 JSON 用 `level.solvers` 声明用哪个。见 `solvers/README.md` |
| `lib/` | 运行时共用模块 |
| `lab/` | 研究/实验代码 |
| `tools/` | 构建 / 求解 / 造关脚本 |
| `test/` | 回归 |

> AI不要再修改这个文件


