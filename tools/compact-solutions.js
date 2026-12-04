/* 一次性迁移：把 levels/ 里所有关卡的 solution.moves 换成压缩串 solution.code，
 * 顺手删掉 meta.ms（搜索用时是构建时的诊断量，不该留在关卡里）。
 *
 *   node tools/compact-solutions.js [--dry]
 */
const fs = require('fs');
const path = require('path');
const LIO = require('./levelio.js');

const ROOT = path.join(__dirname, '..', 'levels');
const DRY = process.argv.includes('--dry');

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const q = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name[0] !== '_' || e.name === '_lab') walk(q, out); continue; }
    if (e.name.endsWith('.json')) out.push(q);
  }
}

const files = [];
walk(ROOT, files);
let moved = 0, cleared = 0, bytes0 = 0, bytes1 = 0;
for (const f of files) {
  let rec;
  try { rec = LIO.read(f); } catch (e) { console.log('跳过（不是关卡）：' + f); continue; }
  if (!rec || !rec.level) continue;
  const before = fs.statSync(f).size;
  let dirty = false;
  const sol = rec.solution;
  if (sol && Array.isArray(sol.moves)) {
    if (!sol.code) sol.code = LIO.encode(sol.moves);
    delete sol.moves;
    dirty = true; moved++;
  }
  if (rec.meta && 'ms' in rec.meta) { delete rec.meta.ms; dirty = true; cleared++; }
  if (!dirty) continue;
  bytes0 += before;
  const text = LIO.recText(rec);
  bytes1 += Buffer.byteLength(text);
  if (!DRY) fs.writeFileSync(f, text, 'utf8');
}
console.log(`关卡 ${files.length} 个：转压缩串 ${moved}，清 meta.ms ${cleared}；` +
  `${(bytes0 / 1024).toFixed(0)} KB → ${(bytes1 / 1024).toFixed(0)} KB` + (DRY ? '（干跑）' : ''));
