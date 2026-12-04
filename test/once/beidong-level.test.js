/* 回归：待处理/被动块.txt → 28_被动推演.json
 *   node test/once/beidong-level.test.js
 *
 * 约束：5×4 棋盘（面积 20）；只用 1×1/1×2/2×1/2×2 的普通/被动块；单块单目标；
 *       通用 BFS 最优解步数 = 56；解法回放达标；页面能载入并显示被动块样式。 */
const fs = require('fs');
const FIND = require('../_find.js');      // 关卡文件可以随便搬/改名，按名字找
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const K = require('../../sofa-klotski.js');
const SH = require('../../shapes.js');
const { launch, sleep } = require('../cdp.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};
const FOUND = FIND.byName('被动推演');
if (!FOUND) { console.log('跳过：找不到「被动推演」'); process.exit(0); }
const FILE = FOUND.file;
const rec = LIO.read(FILE);
const lv = rec.level;

console.log('[1] 文件层：结构 / 形状 / 档位 / 目标');
ok(rec.name === '被动推演' && rec.id === '待分类-28', '命名与 id', [rec.name, rec.id]);
ok(lv.w === 5 && lv.h === 4, '5×4 棋盘', [lv.w, lv.h]);
const allowed = new Set(['1x1', '1x2', '2x1', '2x2']);
ok(lv.pieces.every(p => allowed.has(p.shape)), '块型只在 1×1/1×2/2×1/2×2', lv.pieces.map(p=>p.shape));
ok(lv.pieces.every(p => p.lock !== true), '没有锁定块');
ok(lv.pieces.every(p => p.chainOnly === true || !p.chainOnly), '每块明确普通或被动');
const passive = lv.pieces.filter(p => p.chainOnly);
ok(passive.length >= 1, '至少一块被动块', passive.length);
ok(lv.pieces.some(p => !p.chainOnly), '至少一块普通块');
ok(lv.goals.length === 1, '恰好一条目标', lv.goals.length);
ok(lv.goals[0].piece && Array.isArray(lv.goals[0].cells) && lv.goals[0].cells.length >= 1,
  '目标是单块 + 占格', lv.goals[0]);

console.log('[2] 引擎层：占格合法 / 步数 / 解法回放');
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), st = K.initialState(raw);
const used = new Set(); let bad = 0;
L.pieces.forEach((p, i) => K.pieceCells(L, st, i).forEach(([x, y]) => {
  const k = x + ',' + y;
  if (x < 0 || y < 0 || x >= L.w || y >= L.h || used.has(k)) bad++;
  used.add(k);
}));
ok(bad === 0, '开局占格不越界不重叠', bad);
ok(!K.isGoal(L, st, raw.goals), '开局尚未达成');
const res = K.analyze(L, st, raw.goals, { maxNodes: 300000 });
ok(res.depth === 56, '通用 BFS 最短 56 步', res.depth);
ok(res.truncated === false && res.estimated !== true, '完整枚举（非估算/截断）',
  { truncated: res.truncated, states: res.states });
ok(rec.meta.score === 59 && rec.meta.depth === 56 && rec.meta.hands === 39,
  'meta 分数/步数/手数一致', { score: rec.meta.score, depth: rec.meta.depth, hands: rec.meta.hands });
ok(rec.solution.optimal === true && rec.solution.steps === 56, '解法标记最优且 56 步',
  { optimal: rec.solution.optimal, steps: rec.solution.steps });
let s = st, illegal = 0, pushedPassive = 0;
const passiveIdx = new Set(L.pieces.map((p, i) => p.chainOnly ? i : -1).filter(i => i >= 0));
for (const m of rec.solution.moves) {
  if (!K.moves(L, s).some(x => x.i === m.i && x.t === m.t && (m.t !== 'm' || (x.dx === m.dx && x.dy === m.dy)))) illegal++;
  if (m.t === 'p' && (m.chain || []).some(i => passiveIdx.has(i))) pushedPassive++;
  s = K.apply(s, m);
}
ok(illegal === 0, '解法回放零非法步', illegal);
ok(K.isGoal(L, s, raw.goals), '回放结束达成目标');
ok(pushedPassive >= 1, '解法确实顶到了被动块（机制真实参与）', pushedPassive);

console.log('[3] 关卡包一致性');
global.window = {};
require('../../levelpacks.js');
const e = global.window.LEVELPACKS.flatMap(p => p.levels).find(x => x.name === '被动推演');
ok(!!e, '关卡包含本关');
ok(e && e.key === '待分类-28', '包内 key 正确（file 可随目录调整）', e && [e.file, e.key]);
ok(e && e.meta && e.meta.score === rec.meta.score, '包内分数同步', e && e.meta && e.meta.score);
ok(e && e.solution && e.solution.file && e.solution.steps === rec.solution.steps, '包内带解法元信息 + 解法文件引用',
  e && e.solution);

console.log('[4] 页面层：载入 / 被动块样式');
(async () => {
  const b = await launch(path.join(__dirname, '..', '..', 'index.html'));
  await sleep(700);
  await b.evalJs(`(function(){
    const e=lib.find(x=>x.name==='被动推演');
    if(!e) throw new Error('lib 里找不到被动推演');
    loadLibEntry(lib.indexOf(e));
  })()`);
  await sleep(600);
  const info = JSON.parse(await b.evalJs(`JSON.stringify({
    name: raw && raw.name,
    pieces: L && L.pieces.length,
    chainOnly: L && L.pieces.filter(p=>p.chainOnly).length,
    passiveMarks: document.querySelectorAll('#gPieces [data-part="chain"]').length,
    goalMarks: document.querySelectorAll('#gGoalTop *').length
  })`));
  ok(info.name === '被动推演', '页面载入的是本关', info.name);
  ok(info.pieces === 8 && info.chainOnly === 2, '页面块数/被动块数正确', info);
  ok(info.goalMarks > 0, '目标亮点已画出', info.goalMarks);
  b.close();
  console.log('\n' + (fail ? `FAILED  ${pass} passed, ${fail} failed` : `ALL PASS  ${pass} passed, 0 failed`));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
