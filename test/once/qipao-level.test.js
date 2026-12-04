/* 回归：待处理/气泡.txt → 34_气泡.json
 *   node test/once/qipao-level.test.js
 *
 * 约束：只由像素化空心圆（1 格厚的环）组成；只由普通滑块构成；单滑块单目标；
 *       环必须是 4 连通的一整块（否则页面会把一块画成几段 + 连线）；最优 60 步。 */
const fs = require('fs');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const K = require('../../sofa-klotski.js');
const SH = require('../../shapes.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};
/* 按 id 在 levels/ 里找文件：关卡被挪目录/改名都不会假红（仓库约定：别写死路径/名字） */
function findLevel(name) {
  const root = path.join(__dirname, '..', '..', 'levels');
  const hit = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { if (f !== '_trash') walk(p); }
      else if (f.endsWith('.json')) {
        try { const j = LIO.read(p); if ((j.name || '') === name) hit.push(p); } catch (e) { }
      }
    }
  })(root);
  return hit[0] || null;
}
const FILE = findLevel('气泡');
if (!FILE) {
  console.log('跳过：叫「气泡」的关卡已经不在正式关卡目录里（被移到 _trash 之类）——体检没有对象可查');
  process.exit(0);
}
const rec = LIO.read(FILE);
const lv = rec.level;

console.log('[1] 文件层：命名 / 棋盘 / 块型');
ok(rec.name === '气泡' && rec.id === '待分类-34', '命名与 id', [rec.name, rec.id]);
ok(lv.w === 17 && lv.h === 17, '17×17 棋盘', [lv.w, lv.h]);
ok(lv.pieces.length === 4, '四个气泡', lv.pieces.length);
ok(lv.pieces.every(p => p.shape === 'custom' && p.rot === false), '都是自绘块且不可旋转');
ok(lv.pieces.every(p => !p.lock && !p.chainOnly && !p.onceOnly), '全是普通滑块（没有锁定/被动）');
ok(lv.goals.length === 1, '单滑块单目标', lv.goals.length);

console.log('[2] 形状：空心环 + 4 连通');
const ring = lv.pieces[0].cells;
ok(ring.length >= 16, '一个环至少 16 格', ring.length);
const bboxW = Math.max(...ring.map(c => c.c)) + 1;
const bboxH = Math.max(...ring.map(c => c.r)) + 1;
ok(ring.length < bboxW * bboxH, '确实是空心（格数 < 外接方框）', [ring.length, bboxW * bboxH]);
for (let i = 0; i < lv.pieces.length; i++) {
  const cs = lv.pieces[i].cells.map(c => [c.c, c.r]);
  ok(K.components(cs).length === 1, '第 ' + (i + 1) + ' 个环是 4 连通的一整块', K.components(cs).length);
  ok(JSON.stringify(lv.pieces[i].cells) === JSON.stringify(ring), '四个环形状一致');
  const set = new Set(cs.map(c => c[0] + ',' + c[1]));
  let hole = 0;
  for (let r = 0; r < bboxH; r++) for (let c = 0; c < bboxW; c++) if (!set.has(c + ',' + r)) hole++;
  ok(hole >= 9, '第 ' + (i + 1) + ' 个环中间是空的（≥9 格）', hole);
}

console.log('[3] 引擎层：占格 / 目标 / 最优解');
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), st = K.initialState(raw);
const used = new Set(); let bad = 0;
L.pieces.forEach((p, i) => K.pieceCells(L, st, i).forEach(([x, y]) => {
  const k = x + ',' + y;
  if (x < 0 || y < 0 || x >= L.w || y >= L.h || used.has(k)) bad++;
  used.add(k);
}));
ok(bad === 0, '所有块都在盘内且互不重叠', bad);
ok(!K.isGoal(L, st, raw.goals), '开局未达成');
ok(raw.goals[0].cells.length === ring.length, '目标格数 = 环的格数（整块对整块）');
const t0 = Date.now();
const r = K.solve(L, st, raw.goals, { maxNodes: 400000 });
ok(!!r && r.ok, '能解出（' + (Date.now() - t0) + 'ms）');
ok(r.moves.length === 60 && r.optimal, '最优 60 步', r.moves.length);
ok(rec.solution && rec.solution.steps === 60 && rec.solution.optimal, '文件里存的就是这 60 步最优解');
let cur = st;
for (const m of rec.solution.moves) cur = K.apply(cur, m);
ok(K.isGoal(L, cur, raw.goals), '存档解法回放后达成目标');

console.log('\n' + (fail ? 'FAIL' : 'ALL PASS') + '  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
