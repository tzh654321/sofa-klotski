/* 「阡陌交通」回归：13×13 石墩点阵 + 只新增 1×n / n×1 长条、单块单目标
 *   node test/v29-lane.test.js
 *
 * 这一关是 tools/gen-lane.js 生成的（seed 5 / 长条 5~6 格），所以既校验关卡文件，
 * 也校验生成器重跑一致；同时盯住「不许压石墩 / 不许重叠 / 解法不出界」。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const G = require('../tools/gen-lane.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};

const FILE = path.join(__dirname, '..', 'levels', '_lab', '33_阡陌交通.json');
const rec = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const lv = rec.level;
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), st0 = K.initialState(raw);

console.log('[1] 入册信息');
ok(rec.set === '待分类' && rec.id === '待分类-33', 'set/id 是 待分类 / 待分类-33', [rec.set, rec.id]);
ok(rec.name === '阡陌交通' && lv.name === '阡陌交通', '关卡名是阡陌交通', [rec.name, lv.name]);
ok(rec.tip === '长条走廊 · 13×13', 'tip 标明玩法与尺寸', rec.tip);
ok(rec.source === 'gen-lane', '记录生成器来源', rec.source);
ok(lv.w === 13 && lv.h === 13, '棋盘 13×13', [lv.w, lv.h]);

console.log('\n[2] 只多了 1×n / n×1 的长条，石墩保持原样');
const pillars = lv.pieces.filter(p => p.lock);
const bars = lv.pieces.filter(p => !p.lock);
ok(pillars.length === 49, '49 个石墩（13×13 的偶数交叉点）', pillars.length);
ok(pillars.every(p => p.shape === '1x1' && p.x % 2 === 0 && p.y % 2 === 0 && !p.rot),
  '石墩都是 1×1、落在偶数行列交叉点、不旋转');
const badShape = [];
for (const b of bars) {
  const cs = b.cells.map(q => [q.c | 0, q.r | 0]);
  const mc = Math.min(...cs.map(q => q[0])), mr = Math.min(...cs.map(q => q[1]));
  const w = Math.max(...cs.map(q => q[0])) - mc, h = Math.max(...cs.map(q => q[1])) - mr;
  const straight = (h === 0 && w === cs.length - 1) || (w === 0 && h === cs.length - 1);
  if (!straight || mc !== 0 || mr !== 0 || cs.length < 2) badShape.push(b.id);
  ok(b.shape === 'custom' && !b.lock && !b.onceOnly && !b.chainOnly && !b.rot, b.id + '（' + b.name + '）是普通自绘长条、不旋转');
}
ok(badShape.length === 0, '每根长条都是「一格宽、整格对齐」的直条', badShape);
ok(bars.every(b => b.name === '主道' || /^[横竖]\d+$/.test(b.name)), '命名：横N / 竖N + 主道', bars.map(b => b.name));
ok(bars.filter(b => b.name === '主道').length === 1 && bars.find(b => b.name === '主道').hero === true,
  '只有一根「主道」，且标了 hero');

console.log('\n[3] 开局不许重叠 / 压石墩 / 出界');
const seen = new Map(), dup = [], out = [], onPillar = [];
const pillarSet = new Set(pillars.map(p => p.x + ',' + p.y));
for (let i = 0; i < L.pieces.length; i++) {
  for (const [c, r] of K.pieceCells(L, st0, i)) {
    const k = c + ',' + r;
    if (c < 0 || r < 0 || c >= L.w || r >= L.h) out.push([L.pieces[i].id, k]);
    if (seen.has(k)) dup.push([k, seen.get(k), L.pieces[i].id]); else seen.set(k, L.pieces[i].id);
    if (!L.pieces[i].lock && pillarSet.has(k)) onPillar.push([L.pieces[i].id, k]);
  }
}
ok(dup.length === 0, '没有两块重叠', dup);
ok(out.length === 0, '没有块出界', out);
ok(onPillar.length === 0, '没有长条压在石墩上', onPillar);
ok(seen.size === lv.pieces.reduce((s, p) => s + (p.cells ? p.cells.length : 1), 0), '占格数 = 各块格数之和', seen.size);
ok(K.moves(L, st0).length > 0, '开局至少有一种走法', K.moves(L, st0).length);

console.log('\n[4] 只有一条目标，指向主道的一份完整脚印');
ok(lv.goals.length === 1, '恰好一条目标', lv.goals.length);
const g = lv.goals[0];
const gate = lv.pieces.find(p => p.name === '主道');
ok(g.piece === gate.id, '目标指主道 ' + gate.id, g.piece);
ok(g.cells.length === gate.cells.length, '目标格数 = 主道格数', [g.cells.length, gate.cells.length]);
const norm = K.goalNorm(L, g);
ok(norm && norm.kind === 'place' && norm.need === 1, '引擎按「整块占格完全一致」判定', norm && norm.kind);
const gsC = Math.min(...g.cells.map(q => q[0])), gsR = Math.min(...g.cells.map(q => q[1]));
const shape = (cells, mc, mr) => K.cellsKey(cells.map(q => [q[0] - mc, q[1] - mr]));
ok(shape(g.cells, gsC, gsR) === shape(gate.cells.map(q => [q.c, q.r]),
  Math.min(...gate.cells.map(q => q.c)), Math.min(...gate.cells.map(q => q.r))),
  '目标脚印和主道形状一致（纯平移可达）');
ok(!K.isGoal(L, st0, raw.goals), '开局还没达成');

console.log('\n[5] 存的解法能回放、不出界、不叠放');
const sol = rec.solution;
ok(sol && sol.solver === 'bfs-optimal' && sol.optimal === true, '解法来源 bfs-optimal（证过最短）', sol && sol.solver);
ok(sol.steps === 24 && sol.moves.length === 24, '24 步最短解', [sol.steps, sol.moves.length]);
let st = st0, oob = 0, dup2 = 0;
for (const mv of sol.moves) {
  st = K.apply(st, mv);
  const s2 = new Set();
  for (let i = 0; i < L.pieces.length; i++) {
    for (const [c, r] of K.pieceCells(L, st, i)) {
      if (c < 0 || r < 0 || c >= L.w || r >= L.h) oob++;
      const k = c + ',' + r;
      if (s2.has(k)) dup2++; else s2.add(k);
    }
  }
}
ok(oob === 0 && dup2 === 0, '回放全程不出界、不叠放', [oob, dup2]);
ok(K.isGoal(L, st, raw.goals), '回放结束主道正好落在目标脚印上');

console.log('\n[6] 难度与 meta 一致（这一关本身就浅，21 分）');
const t0 = Date.now();
const a = K.analyze(L, st0, raw.goals, { maxNodes: 200000 });
const d = K.difficulty(a);
ok(!a.truncated, '状态空间可全枚举（不是估的）', a.states);
ok(a.depth === 24 && a.states === 20720, '24 步 / 20720 态', [a.depth, a.states]);
ok(a.states === rec.meta.states && a.hands === rec.meta.hands && a.paths === rec.meta.paths,
  '与文件里 meta 逐字段一致', [a.states, a.hands, a.paths]);
ok(d && d.score === rec.meta.score && d.grade === rec.meta.grade, '分数与文件一致', d && d.score);
ok(d.score > 0, '有分（' + d.score + ' · ' + d.grade + '，单格走廊这一族的上限就在 20 上下）', d.score);

console.log('\n[7] 生成器重跑得到同一份版面');
const bars2 = G.packBars(5, 5, 6);
ok(bars2.length === bars.length, '长条数与生成器一致', [bars2.length, bars.length]);
ok(bars2.every((b, i) => b.len === bars[i].cells.length && b.c0 === bars[i].x && b.r0 === bars[i].y),
  '每根长条的长度与落点和生成器一致');
const r2 = G.deepest(G.toLevel(bars2, -1, null), 200000);
ok(r2.goal && r2.goal.d === 24 && K.cellsKey(r2.goal.cells) === K.cellsKey(g.cells),
  '重跑选出的目标与文件里的一致', r2.goal && r2.goal.d);

console.log('\n耗时 ' + (Date.now() - t0) + 'ms（含一次全枚举）');
console.log('\n' + (fail ? 'FAILED  ' + fail + ' / ' + (pass + fail) : 'ALL PASS  ' + pass + ' 条'));
process.exit(fail ? 1 : 0);
