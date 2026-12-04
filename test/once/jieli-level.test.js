/* 回归：待处理/被动块.txt → 27_借力.json（「解尽可能步数多」那一版）
 *   node test/once/jieli-level.test.js
 *
 * 约束：4×5 棋盘；只用 1×1/1×2/2×1/2×2 的普通/被动块；单块单目标；
 *       最优解 184 步（A* 证明最优，另用全枚举 BFS 复核过：2816424 态，最高 184）；
 *       解法里必须真的推动被动块（否则这关跟普通滑块没区别）。 */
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
// 按内容特征定位关卡（4×5 / 11块 / 2被动 / 184步），不写死文件名：
// 该关在并行会话里被反复改名（27_借力 → 30_借大力（临时名称）等），硬编码路径会 ENOENT。
const LEVELS_DIR = path.join(__dirname, '..', '..', 'levels');
function findJieli() {
  const walk = dir => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name[0] === '_') continue;          // _trash / _lab 里的旧副本不算
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) { const hit = walk(p); if (hit) return hit; continue; }
      if (!ent.name.endsWith('.json')) continue;
      try {
        const r = LIO.read(p);
        const l = r.level;
        if (!l || l.w !== 4 || l.h !== 5) continue;
        if (l.pieces.length !== 11) continue;
        if (l.pieces.filter(p => p.chainOnly).length !== 2) continue;
        if (!r.solution || r.solution.steps !== 184) continue;
        return r;
      } catch (e) { /* 跳过非关卡 json */ }
    }
    return null;
  };
  const hit = walk(LEVELS_DIR);
  if (hit) return hit;
  throw new Error('找不到 4×5 / 11块 / 2被动 / 184步 的借力关');
}
const rec = findJieli();
const lv = rec.level;

console.log('[1] 文件层：结构 / 形状 / 档位 / 目标');
ok(!!rec.name && !!rec.id, '命名与 id 存在', [rec.name, rec.id]);
ok(lv.w === 4 && lv.h === 5, '4×5 棋盘', [lv.w, lv.h]);
const allowed = new Set(['1x1', '1x2', '2x1', '2x2']);
ok(lv.pieces.every(p => allowed.has(p.shape)), '块型只在 1×1/1×2/2×1/2×2', lv.pieces.map(p => p.shape));
ok(lv.pieces.every(p => p.lock !== true), '没有锁定块（规则只允许普通/被动）');
const passive = lv.pieces.filter(p => p.chainOnly);
ok(passive.length >= 1 && passive.length < lv.pieces.length, '普通块与被动块都在', passive.length + '/' + lv.pieces.length);
ok(lv.goals.length === 1 && lv.goals[0].cells.length === 2, '恰好一条目标，且是 2 格长条', lv.goals[0]);

console.log('[2] 引擎层：占格合法 / 开局状态');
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
ok(K.moves(L, st).length >= 4, '开局就有多个走法', K.moves(L, st).length);

console.log('[3] 解法：184 步、最优、能回放');
const t0 = Date.now();
const r = K.solve(L, st, raw.goals, { maxNodes: 600000 });
const ms = Date.now() - t0;
ok(!!r && r.ok, '能解出（' + ms + 'ms）');
ok(r.moves.length === 184 && r.optimal, '最优解 184 步', r.moves.length);
ok(rec.solution && rec.solution.steps === 184 && rec.solution.optimal, '文件里存的就是这 184 步最优解');
let cur = st;
for (const m of rec.solution.moves) cur = K.apply(cur, m);
ok(K.isGoal(L, cur, raw.goals), '存档解法回放后达成目标');

console.log('[4] 机制：解法必须真的推动被动块');
const touched = new Set();
for (const m of rec.solution.moves) {
  touched.add(m.i);
  if (m.chain) m.chain.forEach(i => touched.add(i));
}
const pushed = [...touched].filter(i => L.pieces[i].chainOnly);
ok(pushed.length === passive.length, '两块被动块都被推过', pushed.map(i => L.pieces[i].id));
const pushMoves = rec.solution.moves.filter(m => m.t === 'p' || m.chain).length;
ok(pushMoves >= 10, '推链步数 ≥ 10（这关的「借力」就在这里）', pushMoves);

console.log('\n' + (fail ? 'FAIL' : 'ALL PASS') + '  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
