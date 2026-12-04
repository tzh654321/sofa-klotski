/* 「Y 阵」回归：只含 Y 形滑块（长条 + 末端两撇）、开局不重叠、单块单目标、解可回放、难度真算
 *   node test/once/v28-y-anchor.test.js
 *
 * 这一关是用 tools/gen-y-anchor.js 从 seed 生成的，所以这里既校验关卡文件本身，
 * 也校验「生成器重跑能得到同一份版面」——手改关卡文件会让两边对不上。
 * 另外重点盯一条：**自绘块的 cells 必须归一化到左上角**（K.parse 会 norm 但不动 x/y），
 * 否则块会凭空平移、和邻居叠在一起（曾经真的这样出过一版废关卡）。
 */
const fs = require('fs');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const K = require('../../sofa-klotski.js');
const SH = require('../../shapes.js');
const G = require('../../tools/gen-y-anchor.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};

const FILE = path.join(__dirname, '..', '..', 'levels', '合移位', '14_Y阵.json');
/* 这一关 2026-11-22 被归档到 levels/_trash/合移位/（关卡集重新编号），
 * 文件不在就跳过 —— 别让归档动作把整条回归打成红的。 */
if (!fs.existsSync(FILE)) {
  console.log('SKIP  14_Y阵 已归档（levels/_trash/合移位/14_Y阵.json），本回归跳过');
  process.exit(0);
}
const rec = LIO.read(FILE);
const lv = rec.level;
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), st0 = K.initialState(raw);

/* 四朝向 × n=2..6 的标准 Y 格集（都归一化到最小 c/r 为 0） */
const CANON = new Map();          // cellsKey -> 长条长度 n
for (let n = 2; n <= 6; n++) for (let d = 0; d < 4; d++) {
  CANON.set(K.cellsKey(G.anchorCells(n, d).map(q => [q.c, q.r])), n);
}
const shapeOf = cells => {
  const mc = Math.min(...cells.map(q => q[0])), mr = Math.min(...cells.map(q => q[1]));
  return CANON.get(K.cellsKey(cells.map(q => [q[0] - mc, q[1] - mr])));
};

console.log('[1] 入册信息');
ok(rec.set === '合移位' && rec.id === '合移位-14', 'set/id 是 合移位 / 合移位-14', [rec.set, rec.id]);
ok(rec.name === 'Y 阵' && lv.name === 'Y 阵', '关卡名是 Y 阵', [rec.name, lv.name]);
ok(rec.tip === 'Y 形滑块 · 10×9', 'tip 标明形状与尺寸', rec.tip);
ok(rec.source === 'gen-y-anchor', '记录生成器来源', rec.source);
ok(lv.w === 10 && lv.h === 9, '棋盘 10×9', [lv.w, lv.h]);
ok(lv.pieces.length === 7, '7 块滑块', lv.pieces.length);

console.log('\n[2] 每一块都只能是 Y 形（长条 + 末端两撇）');
const bad = [], lens = [];
for (const p of lv.pieces) {
  const cells = p.cells.map(q => [q.c | 0, q.r | 0]);
  const n = shapeOf(cells);
  if (!n) bad.push(p.id); else lens.push(n);
  ok(cells.every(q => q[0] >= 0 && q[1] >= 0) &&
    Math.min(...cells.map(q => q[0])) === 0 && Math.min(...cells.map(q => q[1])) === 0,
    p.id + ' 的 cells 已归一化到左上角（否则引擎会把它整体挪走）', cells.slice(0, 3));
  ok(p.shape === 'custom' && !p.lock && !p.onceOnly && !p.chainOnly, p.id + ' 是普通自绘块（不可锁、不被动）');
  ok(!p.rot && p.ori === 0, p.id + ' 不旋转（四朝向当四种固定形状）');
}
ok(bad.length === 0, '没有形状外的滑块（含旋转变种）', bad);
ok(lens.length === lv.pieces.length && lens.every(n => n >= 3 && n <= 6), '长条长度都在 3~6', lens);
ok(lv.pieces.every(p => p.name === '主叉' || /^Y\d+$/.test(p.name)), '命名：主叉 / Y1..Y7',
  lv.pieces.map(p => p.name));
ok(lv.pieces.filter(p => p.name === '主叉').length === 1 &&
  lv.pieces.find(p => p.name === '主叉').color === G.GOAL_COLOR, '主叉用金色标出', G.GOAL_COLOR);
ok(lv.pieces.filter(p => p.hero).map(p => p.id).join('') === 'y2', 'hero 标在主叉上');

console.log('\n[3] 开局不许叠放 / 出界（上一版就是在这里翻车的）');
const seen = new Map(), dup = [], out = [];
for (let i = 0; i < L.pieces.length; i++) {
  for (const [c, r] of K.pieceCells(L, st0, i)) {
    const k = c + ',' + r;
    if (c < 0 || r < 0 || c >= L.w || r >= L.h) out.push([L.pieces[i].id, k]);
    if (seen.has(k)) dup.push([k, seen.get(k), L.pieces[i].id]); else seen.set(k, L.pieces[i].id);
  }
}
ok(dup.length === 0, '任何两块的格子都不重叠', dup);
ok(out.length === 0, '没有块出界', out);
ok(seen.size === lv.pieces.reduce((s, p) => s + p.cells.length, 0), '占格总数 = 各块格数之和', seen.size);
ok(K.moves(L, st0).length > 0, '开局至少有一种走法（不是死盘）', K.moves(L, st0).length);

console.log('\n[4] 只有一条目标，且是「某块的一整份脚印」');
ok(lv.goals.length === 1, '恰好一条目标', lv.goals.length);
const g = lv.goals[0];
ok(!!g && g.piece === 'y2' && Array.isArray(g.cells), '目标指向 y2，用 cells 写脚印', g);
const norm = K.goalNorm(L, g);
ok(!!norm && norm.kind === 'place' && norm.need === 1, '引擎按「整块占格完全一致」判定', norm && norm.kind);
const goalCells = g.cells.map(q => [q[0], q[1]]);
const gp = lv.pieces.find(p => p.id === 'y2');
ok(goalCells.length === gp.cells.length, '目标格数 = 主叉格数（不是单格覆盖）', [goalCells.length]);
ok(!!shapeOf(goalCells) && shapeOf(goalCells) === shapeOf(gp.cells.map(q => [q.c, q.r])),
  '目标脚印和主叉形状完全一致（纯平移可达）');
ok(!K.isGoal(L, st0, raw.goals), '开局还没达成');

console.log('\n[5] 存的解法能逐步回放并达标');
const sol = rec.solution;
ok(sol && sol.solver === 'bfs-optimal' && sol.optimal === true, '解法来源 bfs-optimal（证过最短）', sol && sol.solver);
ok(sol.steps === 91 && sol.moves.length === sol.steps, '91 步最短解', [sol.steps, sol.moves.length]);
let st = st0;
for (const mv of sol.moves) st = K.apply(st, mv);
ok(K.isGoal(L, st, raw.goals), '回放结束主叉正好落在那份脚印上');

console.log('\n[6] 难度：真跑一遍 analyze，分数必须 > 50');
const t0 = Date.now();
const a = K.analyze(L, st0, raw.goals, { maxNodes: 200000 });
const d = K.difficulty(a);
ok(!a.truncated, '状态空间可全枚举（不是估的）', a.states);
ok(a.depth === 91, '最短 91 步', a.depth);
ok(a.states === rec.meta.states && a.hands === rec.meta.hands && a.paths === rec.meta.paths,
  '与文件里 meta 逐字段一致', [a.states, a.hands, a.paths, rec.meta.states, rec.meta.hands, rec.meta.paths]);
ok(d && d.score === rec.meta.score && d.grade === rec.meta.grade, '难度分与文件一致', d && d.score);
ok(d.score > 50, 'v3 难度分 > 50（要求）', d.score);
ok(d.grade === '极难', '评级是极难', d.grade);

console.log('\n[7] 生成器重跑得到同一份版面');
const cfg = { w: 10, h: 9, pieces: 7, seed: 20510, minLen: 3, maxLen: 6 };
const gen = G.genAnchors(cfg);
ok(gen.pieces.length === lv.pieces.length, '块数与生成器一致', [gen.pieces.length, lv.pieces.length]);
ok(gen.pieces.every((p, i) => p.x === lv.pieces[i].x && p.y === lv.pieces[i].y), '每块的落点与生成器一致');
ok(gen.pieces.every((p, i) => JSON.stringify(p.cells) === JSON.stringify(
  lv.pieces[i].cells.map(q => ({ c: q.c, r: q.r })))), '每块的格集逐格一致（长度与朝向都对得上）');
ok(G.checkLayout(gen).length === 0, '生成器自检（不重叠/不出界）通过');

console.log('\n耗时 ' + (Date.now() - t0) + 'ms（含一次全枚举）');
console.log('\n' + (fail ? 'FAILED  ' + fail + ' / ' + (pass + fail) : 'ALL PASS  ' + pass + ' 条'));
process.exit(fail ? 1 : 0);
