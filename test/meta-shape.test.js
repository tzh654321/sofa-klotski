/* 关卡记录的「形状」约束（快，不起 Chrome）
 *
 *   node test/meta-shape.test.js
 *
 * 守的是几条由用户定下的规矩，任何新关/新工具写出来的文件都必须满足：
 *   ① meta 里不再有「搜索用时」（ms / elapsed / time / cost 这类计时字段）；
 *   ② level.solvers 必须声明，且每个 id 都有 solvers/<id>.js、能被 loadSolver 载入；
 *   ③ note（关卡描述）要短：只写来源/特征，超过 40 字就是又写论文了；
 *   ④ 解法在磁盘上只存压缩串 solution.code，不再存 moves 数组（且能被 levelio 解出来）。
 */
const fs = require('fs');
const path = require('path');
const LIO = require('../tools/levelio.js');
const LS = require('../tools/load-solver.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 400) : ''))); };

const ROOT = path.join(__dirname, '..');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== '_trash') walk(p); continue; }
    if (e.name.endsWith('.json')) files.push(p);
  }
})(path.join(ROOT, 'levels'));

console.log('[1] 读取 ' + files.length + ' 个关卡文件');
const recs = [], badJson = [];
for (const f of files) {
  try { recs.push({ f: path.relative(ROOT, f).replace(/\\/g, '/'), rec: LIO.read(f) }); }
  catch (e) { badJson.push([f, e.message]); }
}
ok(badJson.length === 0, '每个文件都能读（JSON + hydrate）', badJson.slice(0, 3));

console.log('\n[2] meta 里没有「搜索用时」');
{
  const TIME_KEYS = ['ms', 'elapsed', 'elapsedMs', 'time', 'timeMs', 'cost', 'solveMs', 'searchMs', 'took'];
  const hits = [];
  for (const { f, rec } of recs) {
    const m = rec.meta;
    if (!m || typeof m !== 'object') continue;
    for (const k of TIME_KEYS) if (k in m) hits.push(f + ' · meta.' + k);
    // 嵌套一层也查（sample / shuffle / estimate 里塞过 ms）
    for (const [k, v] of Object.entries(m)) {
      if (v && typeof v === 'object' && !Array.isArray(v))
        for (const k2 of TIME_KEYS) if (k2 in v) hits.push(f + ' · meta.' + k + '.' + k2);
    }
  }
  ok(hits.length === 0, '没有 meta.ms / elapsed / time 之类的计时字段', hits.slice(0, 5));
}

console.log('\n[3] 每关都声明求解器，且求解器文件真的在');
{
  const ids = new Set();
  const noDecl = [], unknown = [];
  for (const { f, rec } of recs) {
    const list = rec.level && rec.level.solvers;
    if (!Array.isArray(list) || !list.length) { noDecl.push(f); continue; }
    for (const id of list) {
      ids.add(id);
      if (!fs.existsSync(path.join(ROOT, 'solvers', id + '.js'))) unknown.push(f + ' · ' + id);
    }
  }
  ok(noDecl.length === 0, '每关都有 level.solvers', noDecl.slice(0, 4));
  ok(unknown.length === 0, '声明的求解器都有对应文件', unknown.slice(0, 4));
  const broken = [];
  for (const id of ids) {
    try {
      const s = LS.loadSolver(null, id);
      if (!s || typeof s.run !== 'function' || !s.label) broken.push(id);
    } catch (e) { broken.push(id + '：' + e.message); }
  }
  ok(broken.length === 0, '用到的 ' + ids.size + ' 个求解器都能载入并带 run()', broken);
  console.log('     用到的求解器：' + [...ids].sort().join(' / '));
}

console.log('\n[4] 关卡描述要短');
{
  const L = s => [...(s || '')].length;
  const long = [], longTip = [];
  for (const { f, rec } of recs) {
    if (L(rec.note) > 40) long.push([f, L(rec.note)]);
    if (L(rec.level && rec.level.note) > 40) long.push([f + ' · level.note', L(rec.level.note)]);
    if (L(rec.tip) > 90) longTip.push([f, L(rec.tip)]);
  }
  ok(long.length === 0, 'note ≤ 40 字（只写来源/特征）', long.slice(0, 6));
  ok(longTip.length === 0, 'tip ≤ 90 字', longTip.slice(0, 4));
}

console.log('\n[5] 磁盘上的解法只存压缩串');
{
  const withMoves = [], noCode = [];
  let sols = 0;
  for (const { f, rec } of recs) {
    const s = rec.solution;
    if (!s) continue;
    // hydrate 之后内存里有 moves，但**文件里**不该有：直接从文本查
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (/"moves"\s*:/.test(text)) withMoves.push(f);
    if (s.steps > 0) {
      sols++;
      if (!s.code) noCode.push(f);
    }
  }
  ok(withMoves.length === 0, '文件里没有 solution.moves 数组（全走 code）', withMoves.slice(0, 4));
  ok(noCode.length === 0, sols + ' 条解法都带压缩串 code', noCode.slice(0, 4));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASS'}  ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
