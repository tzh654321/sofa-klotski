/* 密铺滑块盘（三连环 / 二连环 / 织布机这类）的可走图结构分析
 *
 *   node tools/solve-lockstep.js --file <关>
 *
 * 只做结构体检，不解题 —— 求解请用 `solvers/lockstep-core.js`（闭环生成三循环 + 共轭 BFS 完备性
 * 证书 + 三循环分解，见 test/lockstep-solver.test.js）。
 * 这个工具的价值在于：新盘面能不能交给 solvers/lockstep-core.js，看这里的度数分布就知道。
 *   - 度数 0 的格 = 被墙彻底封死，等于不存在；
 *   - 交汇点（度数 ≥3）数量决定闭环怎么取：2 个交界点就是 θ 图（走廊两两成环）；
 *     其它形状走生成树的基本闭环；
 *   - 空位（可走但没块）数量决定「孔游标」的自由度：只剩 1 个时几乎无冗余，
 *     环旋转会成为唯一有效的动作。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); if (i < 0) return d; const v = process.argv[i + 1]; return v && v[0] !== '-' ? v : true; };

const file = path.resolve(String(arg('file')));
if (!fs.existsSync(file)) { console.error('找不到 ' + file); process.exit(2); }
const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
const raw = SH.resolve(JSON.parse(JSON.stringify(rec.level)));
const L = K.parse(raw), base = K.initialState(raw);
const W = L.w, H = L.h, N = L.pieces.length;
const g0 = K.grid(L, base);
const cells = [], at = new Map();
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = g0[y * W + x];
  if (i < 0 || !L.pieces[i].lock) { at.set(x + ',' + y, cells.length); cells.push([x, y]); }
}
const nb = cells.map(([x, y]) => K.DIRS4.map(([dx, dy]) => at.get((x + dx) + ',' + (y + dy))).filter(v => v != null));
const deg = nb.map(a => a.length);
const jun = deg.map((d, i) => d >= 3 ? i : -1).filter(i => i >= 0);

const hist = {};
for (const d of deg) hist[d] = (hist[d] || 0) + 1;
const free = deg.map((d, i) => d > 0 && g0[cells[i][1] * W + cells[i][0]] < 0 ? i : -1).filter(i => i >= 0);

console.log('=== ' + (rec.name || path.basename(file)) + '（' + W + '×' + H + '，' + N + ' 块）===');
console.log('  可走格 ' + cells.length + '，度数分布 ' + JSON.stringify(hist));
console.log('  交汇点 ' + jun.length + '：' + jun.map(c => '(' + cells[c] + ')').join(' '));
console.log('  空位 ' + free.length + ' 个' + (free.length ? '：' + free.map(c => '(' + cells[c] + ')').join(' ') : ''));
const mv = K.moves(L, base);
console.log('  基准态走法 ' + mv.length + '（推链 ' + mv.filter(m => m.t === 'p').length + '）');
console.log('');
console.log('  交给 solvers/lockstep-core.js：' + (L.plainScramble ? '可以（全是单格单朝向块 + 锁定墙）' : '不行（有异形/可转/推链块）'));
console.log('  闭环来源：' + (jun.length === 2 ? 'θ 图，走廊两两成环' : '生成树的基本闭环'));
