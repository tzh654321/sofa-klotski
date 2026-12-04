/* 回归：待处理/气泡.txt 难关版 → 38_沸点.json
 *   node test/once/bubble-hard-level.test.js
 *
 * 约束（气泡.txt）：只由像素化空心圆滑块组成；全普通块；单块单目标；尽可能难。
 * 本关：13×13，七个等大空心圆（12 格菱形圆环，圆心留空），通用 BFS 最短 73 步 / 59 手 / 64 分。
 */
const fs = require('fs'), path = require('path');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const K = require('../../sofa-klotski.js'), SH = require('../../shapes.js');
const { launch, sleep } = require('../cdp.js');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : ''))); };

const ID = '待分类-38';
const DEPTH = 73, HANDS = 59, SCORE = 64;

// 按 id 定位（并行会话会改文件名/name），不写死路径
const LEVELS_DIR = path.join(__dirname, '..', '..', 'levels');
function findById(id) {
  const walk = d => {
    for (const f of fs.readdirSync(d)) {
      const q = path.join(d, f);
      if (fs.statSync(q).isDirectory()) { const r = walk(q); if (r) return r; continue; }
      if (!f.endsWith('.json')) continue;
      try { const r = LIO.read(q); if (r.id === id) return { rec: r, file: q }; } catch (e) { }
    }
    return null;
  };
  const hit = walk(LEVELS_DIR);
  if (!hit) throw new Error('找不到 id=' + id + ' 的关卡');
  return hit;
}
const { rec, file } = findById(ID), lv = rec.level;

console.log('[1] 文件层：命名 / 全普通 / 空心圆 / 单目标');
ok(!!rec.name && rec.set === '待分类', '命名与关卡集', [rec.name, rec.set, path.basename(file)]);
ok(lv.pieces.length >= 5, '至少 5 个气泡', lv.pieces.length);
ok(lv.pieces.every(p => !p.lock && !p.chainOnly && !p.onceOnly), '全部普通块（无锁定/被动）');
ok(lv.pieces.every(p => p.rot === false), '气泡不自转（只有平移）');
ok(lv.goals.length === 1 && lv.goals[0].piece && Array.isArray(lv.goals[0].cells), '单块单目标');

/* 像素化空心圆：正方形包围盒、非满、4 连通一整块、圆心留空、洞被环包住 */
function ringCheck(cells) {
  const set = new Set(cells.map(q => q.c + ',' + q.r));
  const w = Math.max(...cells.map(q => q.c)) + 1, h = Math.max(...cells.map(q => q.r)) + 1;
  const comps = K.components(cells.map(q => [q.c, q.r])).length;
  // 洞：盒内不接触盒边界的空区
  const seen = new Set(); let hole = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = x + ',' + y;
    if (set.has(k) || seen.has(k)) continue;
    let edge = false; const st = [[x, y]]; seen.add(k);
    while (st.length) {
      const [cx, cy] = st.pop();
      if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) edge = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const kk = nx + ',' + ny;
        if (set.has(kk) || seen.has(kk)) continue;
        seen.add(kk); st.push([nx, ny]);
      }
    }
    if (!edge) hole++;
  }
  return { w, h, comps, hole, n: cells.length };
}
const rings = lv.pieces.map(p => ringCheck(p.cells));
ok(rings.every(r => r.w === r.h && r.h >= 3), '每块包围盒是正方形', rings.map(r => r.w + '×' + r.h));
ok(rings.every(r => r.comps === 1), '每块 4 连通、是一整块（不会被画成断线框）', rings.map(r => r.comps));
ok(rings.every(r => r.hole === 1), '每块都有一个被完全包住的洞（真空心圆）', rings.map(r => r.hole));
ok(rings.every(r => r.n < r.w * r.h), '每块都不是实心方块', rings.map(r => r.n + '/' + r.w * r.h));

console.log('[2] 引擎层：占格 / 精确 BFS / 回放');
const raw = SH.resolve(JSON.parse(JSON.stringify(lv))), L = K.parse(raw), st = K.initialState(raw);
const occ = new Set(); let bad = 0;
L.pieces.forEach((p, i) => K.pieceCells(L, st, i).forEach(([x, y]) => {
  const k = x + ',' + y;
  if (x < 0 || y < 0 || x >= L.w || y >= L.h || occ.has(k)) bad++;
  occ.add(k);
}));
ok(bad === 0, '开局占格不越界不重叠', bad);
ok(!K.isGoal(L, st, raw.goals), '开局尚未达成');
const t0 = Date.now();
const res = K.analyze(L, st, raw.goals, { maxNodes: 400000 });
const d = K.difficulty(res);
ok(res.depth === DEPTH, `通用 BFS 最短 ${DEPTH} 步`, res.depth);
ok(!res.truncated && d && !d.estimated, '完整枚举（非截断/估算）', res.states);
ok(res.hands === HANDS, `${HANDS} 手`, res.hands);
ok(d && d.score === SCORE && d.grade === '困难', `${SCORE} 分 / 困难`, d && [d.score, d.grade]);
ok(rec.meta && rec.meta.depth === DEPTH && rec.meta.hands === HANDS && rec.meta.score === SCORE,
  'meta 步数/手数/分数一致', rec.meta && [rec.meta.depth, rec.meta.hands, rec.meta.score]);
ok(res.states === rec.meta.states, '态数与 meta 一致', [res.states, rec.meta.states]);
console.log(`       （${res.states} 态 / ${Date.now() - t0}ms）`);
ok(rec.solution.optimal === true && rec.solution.steps === DEPTH, '解法标记最优且步数一致');
ok(rec.solution.moves.length === DEPTH, '解法步数 = moves 长度');
let s = st, il = 0;
for (const m of rec.solution.moves) {
  if (!K.moves(L, s).some(x => x.i === m.i && x.t === m.t && (m.t !== 'm' || (x.dx === m.dx && x.dy === m.dy)))) il++;
  s = K.apply(s, m);
}
ok(il === 0, '解法回放零非法步', il);
ok(K.isGoal(L, s, raw.goals), '回放结束达成目标');
// 更难：比现有两关气泡关都难
ok(DEPTH > 76 || (d.score > 60), '比 31_汽水开盖（76 步 / 60 分）更难', [DEPTH, d.score]);

console.log('[3] 关卡包一致性');
global.window = {};
require('../../levelpacks.js');
const e = global.window.LEVELPACKS.flatMap(p => p.levels).find(x => x.key === ID);
ok(!!e, '包内有关卡', e && [e.name, e.file]);
ok(e && e.meta && e.meta.depth === DEPTH, '包内步数同步', e && e.meta && e.meta.depth);
ok(e && e.solution && e.solution.file && e.solution.steps === DEPTH, '包内带解法元信息 + 解法文件引用');

console.log('[4] 页面层：载入 / 目标绘制 / 截图');
(async () => {
  const b = await launch(path.join(__dirname, '..', '..', 'index.html'));
  await sleep(800);
  await b.evalJs(`(function(){const e=lib.find(x=>x.key===${JSON.stringify(ID)});if(!e)throw new Error('找不到');loadLibEntry(lib.indexOf(e));})()`);
  await sleep(800);
  const info = JSON.parse(await b.evalJs(`JSON.stringify({name:raw&&raw.name,pieces:L&&L.pieces.length,
     goalMarks:document.querySelectorAll('#gGoalTop *').length,
     mw:raw&&raw.w, mh:raw&&raw.h})`));
  ok(info.name === rec.name, '页面载入本关', info.name);
  ok(info.pieces === 7 && info.mw === 13 && info.mh === 13, '页面块数与棋盘尺寸正确', info);
  ok(info.goalMarks > 0, '页面画出目标圆环', info.goalMarks);
  fs.mkdirSync(path.join(__dirname, '..', '..', 'shots'), { recursive: true });
  const shot = path.join(__dirname, '..', '..', 'shots', 'bubble-hard.png');
  await b.shot(shot);
  ok(fs.statSync(shot).size > 10000, '截图已生成', fs.statSync(shot).size);
  b.close();
  console.log('\n' + (fail ? `FAILED ${pass} passed, ${fail} failed` : `ALL PASS ${pass} passed, 0 failed`));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
