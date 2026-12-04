/* 「十字阵·小」回归：10×10 十字密铺 + 删 1 块的最少删块数（本轮研究结论）
 *   node test/once/v30-cross10.test.js
 *
 * 研究结论：
 *   ① 10×10 用同一套 x ≡ 2y (mod 5) 规则铺出 13 块，占 65/100 格，外圈 35 格空；
 *   ② 开局整盘只有 1 步合法走法，c1 一个方向都动不了 —— 完整 BFS 穷尽只有 2 个可达局面，
 *      所以「不删块」是**严格无解**，最少删块数 ≥ 1；
 *   ③ 删掉 (6,3) 的 c7 之后 12 块盘面可解（**45 步，BFS 最优**，引擎逐步校验）⇒ 最少删块数 = 1，已证；
 *   ④ 对比：「清一条直走廊」要删 6 块（c3/c2/c5/c7/c10/c12），实际只删 1 块 ——
 *      其余 5 块全是自己挪开的。
 */
const fs = require('fs');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const K = require('../../sofa-klotski.js');
const SH = require('../../shapes.js');
const E = require('../../tools/cross-engine.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};

const N = 10;
E.setGeometry(N, N, N - 3, N - 3);

const board = n => {
  const ps = []; let k = 0;
  for (let y = 0; y + 2 < n; y++)
    for (let x = 0; x + 2 < n; x++)
      if (((x - 2 * y) % 5 + 5) % 5 === 0) ps.push({ id: 'c' + (++k), x, y });
  return ps;
};

const FILE = path.join(__dirname, '..', '..', 'levels', '37_十字阵·小.json');
const rec = LIO.read(FILE);
/* 关卡正在重做（文件被重画、解法还没重算）时跳过：解法缺失由主回归 levelpacks 报，别在这里重复红 */
if (!rec.solution || !(rec.solution.steps > 0)) {
  console.log('SKIP  十字阵·小 目前没有解法（关卡正在改版 / 待 recompute），本体检跳过');
  process.exit(0);
}
const lv = rec.level;
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw);
const st0 = K.initialState(raw);
const base = board(N);
const DEL = ['c7'];

console.log('[1] 入册信息');
ok(rec.set === '待分类' && rec.id === '待分类-37', 'set/id 是 待分类 / 待分类-37', [rec.set, rec.id]);
ok(rec.name === '十字阵·小' && lv.name === '十字阵·小', '关卡名是十字阵·小', [rec.name, lv.name]);
ok(lv.w === N && lv.h === N, '棋盘 10×10', [lv.w, lv.h]);
ok(lv.pieces.length === base.length - DEL.length, '删 1 块后剩 12 块', [lv.pieces.length, base.length]);

console.log('\n[2] 密铺本身');
ok(base.length === 13, '10×10 密铺 13 块', base.length);
{
  const occ = new Map();
  let dup = 0, oob = 0;
  for (const p of base) for (const [dc, dr] of E.CELLS) {
    const c = p.x + dc, r = p.y + dr;
    if (c < 0 || r < 0 || c >= N || r >= N) oob++;
    const k = c + ',' + r;
    if (occ.has(k)) dup++; else occ.set(k, p.id);
  }
  ok(dup === 0 && oob === 0, '13 块互不重叠、全在盘内', { dup, oob });
  ok(occ.size === 65, '占 65 / 100 格', occ.size);
  ok(base[0].id === 'c1' && base[0].x === 0 && base[0].y === 0, 'c1 在左上角 (0,0)');
}

console.log('\n[3] 不删块 = 严格无解（完整 BFS 穷尽）');
{
  const r = E.bfs(base, 100000);
  ok(!r.trunc, '原盘 BFS 没有截断（真穷尽）', r.trunc);
  ok(!r.ok && r.states === 2, '原盘只有 2 个可达局面、够不到目标', r.states);
  const occ = new Int16Array(N * N).fill(-1);
  const pos = Int8Array.from(base.flatMap(p => [p.x, p.y]));
  E.occupancy(occ, pos, base.length);
  ok(E.moves(occ, pos, base.length).length === 1, '开局只有 1 步合法走法', E.moves(occ, pos, base.length).length);
}

console.log('\n[4] 游戏里的 12 块盘面');
{
  const isPlus = p => {
    const cs = (p.cells || []).map(q => (q.c !== undefined ? [q.c, q.r] : q));
    const mc = Math.min(...cs.map(a => a[0])), mr = Math.min(...cs.map(a => a[1]));
    const norm = cs.map(a => [a[0] - mc, a[1] - mr]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    return JSON.stringify(norm) === JSON.stringify([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]);
  };
  ok(lv.pieces.every(isPlus), '12 块都是同一个十字五格形状');
  ok(lv.pieces.every(p => p.rot === false), '全部 rot:false');
  ok(lv.pieces.filter(p => p.id === 'c1')[0].hero === true, 'c1 是主角');
  const seen = new Map();
  let dup = 0, oob = 0;
  for (let i = 0; i < L.pieces.length; i++) for (const [c, r] of K.pieceCells(L, st0, i)) {
    if (c < 0 || r < 0 || c >= L.w || r >= L.h) oob++;
    const k = c + ',' + r;
    if (seen.has(k)) dup++; else seen.set(k, i);
  }
  ok(dup === 0 && oob === 0, '开局不重叠、不出界', { dup, oob });
  ok(seen.size === 12 * 5, '占格数 = 12×5', seen.size);
}

console.log('\n[5] 只删了 c7（在 (6,3)）');
{
  const gone = base.map(p => p.id).filter(id => !lv.pieces.some(p => p.id === id));
  ok(gone.length === 1 && gone[0] === 'c7', '恰好少 1 块且是 c7', gone);
  const p = base.find(q => q.id === 'c7');
  ok(p.x === 6 && p.y === 3, 'c7 原位置 (6,3)', [p.x, p.y]);
}

console.log('\n[6] 解法：逐步合法、回放达标');
{
  const sv = rec.solution;
  ok(sv && sv.optimal === true, '标明是 BFS 最优解（12 块盘面能穷尽）', sv && sv.solver);
  ok(sv.moves.length === sv.steps && sv.steps === 45, '45 步', [sv.steps, sv.moves.length]);
  ok(sv.moves.filter(m => m.t === 'p').length > 0, '解法里有连锁推', sv.moves.filter(m => m.t === 'p').length);
  let st = K.initialState(raw), bad = null;
  const sig = ch => (ch || []).slice().sort((p, q) => p - q).join(',');
  for (let k = 0; k < sv.moves.length; k++) {
    const m = sv.moves[k];
    const legal = K.moves(L, st).some(x => x.i === m.i && x.t === m.t && x.dx === m.dx && x.dy === m.dy && sig(x.chain) === sig(m.chain));
    if (!legal) { bad = { k: k + 1, m }; break; }
    st = K.apply(st, m);
  }
  ok(!bad, '每一步都是引擎认可的合法走法', bad);
  ok(K.isGoal(L, st, raw.goals), '回放结束正好落在出阵位');
  ok(rec.meta.score >= 30 && rec.meta.score <= 60, '难度分在中等区间（实际 ' + rec.meta.score + '）', rec.meta.score);
}

console.log('\n[7] 走廊对比：直走要删 6 块，实际只删 1 块');
{
  const occMap = new Map();
  for (const p of base) for (const [dc, dr] of E.CELLS) occMap.set((p.x + dc) + ',' + (p.y + dr), p.id);
  let best = Infinity;
  const go = (x, y, path) => {
    if (x === N - 3 && y === N - 3) {
      const s = new Set();
      const add = (px, py) => { for (const [dc, dr] of E.CELLS) { const id = occMap.get((px + dc) + ',' + (py + dr)); if (id && id !== 'c1') s.add(id); } };
      let cx = 0, cy = 0; add(0, 0);
      for (const d of path) { if (d === 'R') cx++; else cy++; add(cx, cy); }
      if (s.size < best) best = s.size;
      return;
    }
    if (x < N - 3) { path.push('R'); go(x + 1, y, path); path.pop(); }
    if (y < N - 3) { path.push('D'); go(x, y + 1, path); path.pop(); }
  };
  go(0, 0, []);
  ok(best === 6, '直走廊覆盖 6 块', best);
  ok(DEL.length === 1 && DEL.length < best, '本关只删 1 块，比走廊构造少 5 块', [DEL.length, best]);
}

console.log('\n' + (fail ? 'FAILED  ' + fail + ' / ' + (pass + fail) : 'ALL PASS  ' + pass + ' 条'));
process.exit(fail ? 1 : 0);
