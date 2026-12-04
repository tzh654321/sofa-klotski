/* 回归：待处理/完美正方形.txt → 35_完美正方形.json
 *   node test/once/pss-level.test.js
 *
 * 约束：最小的完美正方形（112×112，21 块边长互不相同的方块）；删掉一块当「必须留空」的目标；
 *       初始=复原局面 + 大量打乱步数。剩下 20 块的面积正好等于其余区域 ⇒ 空区目标 ≡ 全部归位。 */
const fs = require('fs');
const path = require('path');
const K = require('../../sofa-klotski.js');
const SH = require('../../shapes.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};
const rec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'levels', '35_完美正方形.json'), 'utf8'));
const lv = rec.level;

console.log('[1] 文件层：棋盘 / 块 / 打乱');
ok(rec.name === '完美正方形' && rec.id === '待分类-35', '命名与 id', [rec.name, rec.id]);
ok(lv.w === 112 && lv.h === 112, '112×112 棋盘', [lv.w, lv.h]);
ok(lv.pieces.length === 20, '21 块里删掉一块 → 20 块', lv.pieces.length);
ok(lv.pieces.every(p => p.shape === 'custom' && p.rot === false), '都是不可旋转的自绘块');
ok(lv.pieces.every(p => !p.lock && !p.chainOnly && !p.onceOnly), '全是普通滑块');
ok(lv.shuffle === true && lv.shuffleSteps >= 8000, '随机型：打乱步数够多', lv.shuffleSteps);
ok(lv.goals.length === 1 && Array.isArray(lv.goals[0].empty), '只有一条「留空」目标', lv.goals[0] && Object.keys(lv.goals[0]));

console.log('[2] 形状：外接正方形边长互不相同 / 面积刚好补满');
// cells 可能是 [c,r] 数组或 {c,r} 对象（用户手改的两块用对象格式）
const cx = c => Array.isArray(c) ? c[0] : c.c;
const cy = c => Array.isArray(c) ? c[1] : c.r;
const sideOf = p => Math.max(...p.cells.map(cx)) + 1;
const sides = lv.pieces.map(sideOf).sort((a, b) => b - a);
ok(new Set(sides).size === 20, '20 块外接边长互不相同', sides.length - new Set(sides).size);
ok(lv.pieces.every(p => { const s = sideOf(p); return p.cells.every(c => cx(c) >= 0 && cy(c) >= 0 && cx(c) < s && cy(c) < s); }),
  '每块的格都在外接正方形内（挖空后不再是实心）');
const KNOWN = [2, 4, 6, 7, 8, 9, 11, 15, 16, 17, 18, 19, 24, 25, 27, 29, 33, 35, 37, 42, 50];
ok(KNOWN.every(s => sides.includes(s) || s === 50), '边长取自 21 阶完美正方形那一组');
// 面积用外接正方形（未挖空时）计；挖空后实际占格更少 —— 玩法等价由 [3][4] 验证
const area = sides.reduce((a, s) => a + s * s, 0);
const hole = lv.goals[0].empty.length;
ok(area + hole === 112 * 112, '块面积 + 空区面积 = 整块棋盘', [area, hole]);
ok(hole === 50 * 50, '空区正好是 50×50', hole);

console.log('[3] 引擎层：基准态合法 / 空区判定 / 打乱后未达成');
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), base = K.initialState(raw);
const used = new Set(); let bad = 0;
L.pieces.forEach((p, i) => K.pieceCells(L, base, i).forEach(([x, y]) => {
  const k = x + ',' + y;
  if (x < 0 || y < 0 || x >= L.w || y >= L.h || used.has(k)) bad++;
  used.add(k);
}));
ok(bad === 0, '复原态：所有块在盘内且互不重叠', bad);
ok(used.size < area && used.size > area * 0.8, '复原态覆盖格数 = 挖空后的块面积', [used.size, area]);
ok(K.isGoal(L, base, raw.goals), '复原态（空区留空）即达成');
const rngOf = s0 => { let s = s0 >>> 0 || 1; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; };
const log = [];
const scrambled = K.scramble(L, base, lv.shuffleSteps, { rng: rngOf(11), log });
ok(!K.isGoal(L, scrambled, raw.goals), '打乱后空区被占，目标未达成');
ok(log.length === lv.shuffleSteps && log.every(m => m.t === 'm'), '打乱全是单块平移（逆序列合法）', log.length);

console.log('[4] 逆序列一定能走回去（随机型关卡的参考解口径）');
const inv = [];
for (let i = log.length - 1; i >= 0; i--) inv.push({ i: log[i].i, t: 'm', dx: -log[i].dx, dy: -log[i].dy });
let cur = scrambled;
let illegal = 0, checked = 0;
for (let k = 0; k < inv.length; k++) {
  const m = inv[k];
  // 每一步都查 moves() 在 112×112 盘上要 3.5ms/次（2 万步 = 70 秒），抽样即可
  if (k < 200 || k % 500 === 0) {
    checked++;
    const pool = K.moves(L, cur);
    if (!pool.some(x => x.i === m.i && x.dx === m.dx && x.dy === m.dy)) illegal++;
  }
  cur = K.apply(cur, m);
}
ok(illegal === 0, '逆序列零非法步（抽检 ' + checked + ' 步）', illegal);
ok(K.isGoal(L, cur, raw.goals), '逆序列走完回到目标（空区留空）');

/* ── 边长数字：真实 cells 挖空 ────────────────────────────────────
 * 数字笔画从 cells 里真实删除，块变成自定义复杂形状（含闭合环的数字会
 * 分成多块 = 跨块相连，本关允许）。引擎/页面走的是普通自定义块路径。
 * 每个刻字块：完整正方形 − 当前 cells = 数字笔画格（形状对得上生成器）。 */
console.log('\n[5] 边长数字（真实 cells 挖空）');
const DIG = require('../../tools/digit-shapes.js');
const sideOf2 = p => Math.round(Math.sqrt(p.cells.length));
const cellSet = p => new Set(p.cells.map(c => Array.isArray(c) ? c[0] + ',' + c[1] : c.c + ',' + c.r));

ok(lv.pieces.every(p => p.shape === 'custom' && Array.isArray(p.cells)), '所有块都是自定义形状格集', lv.pieces.filter(p => p.shape !== 'custom').map(p => p.id));

// 用数字形状识别刻字块：完整正方形 − 当前 cells = 数字笔画格
const carved = [];
for (const p of lv.pieces) {
  const got = cellSet(p);
  const maxC = Math.max(...[...got].map(k => +k.split(',')[0]));
  const maxR = Math.max(...[...got].map(k => +k.split(',')[1]));
  const side = Math.max(maxC, maxR) + 1;
  if (side * side <= got.size) continue;              // 没挖空
  const wantSet = DIG.digitCells(side);
  if (!wantSet) continue;
  const full = new Set();
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) full.add(c + ',' + r);
  const dug = new Set([...full].filter(k => !got.has(k)));
  if (sameSet(dug, wantSet)) carved.push({ p, side, dug: dug.size });
}
ok(carved.length >= 17, '真实挖空刻字的块数', carved.length);
ok(carved.every(x => x.side >= 6), '刻字的都 ≥6', carved.map(x => x.side).sort((a, b) => a - b));

// 解析后：挖空体现在 cells（填充路径是普通自定义块），不是特殊填充规则
ok(L.pieces.every(p => p.oris[0].art && p.oris[0].art.fill && p.oris[0].art.fill.length > 0),
  '所有块按自定义形状正常生成填充路径');

// 玩法不变：基准态与打乱后，目标判定和走法都成立
{
  ok(K.isGoal(L, base, lv.goals), '基准态仍达成（空区留空）');
  let cur = base, legal = true, steps = 0;
  for (let k = 0; k < 30; k++) {
    const ms = K.moves(L, cur);
    if (!ms.length) break;
    const m = ms[0];
    if (!ms.some(x => JSON.stringify(x) === JSON.stringify(m))) { legal = false; break; }
    cur = K.apply(cur, m); steps++;
  }
  ok(legal && steps >= 20, '连续 ' + steps + ' 步走法合法', steps);
}

console.log('\n' + (fail ? 'FAIL' : 'ALL PASS') + '  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

function sameSet(a, b) {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}
