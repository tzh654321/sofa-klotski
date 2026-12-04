/* 关键节点求解器的横向基准：已有参考解的难关 vs 只有快速解的关。
 *
 *   node tools/benchmark-landmark.cjs [--timeout 秒] [--only 名字片段]
 *
 * 只做测量，不证明最优。limit/timeout 表示“该预算内没解出”，不是无解。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const io = require('./levelio.js');
const Core = require('../solvers/landmark-core.js');

const ROOT = path.join(__dirname, '..');
const CASES = [
  'levels/推箱子/09_狼烟四起2-1.json',
  'levels/23_五货换场.json',
  'levels/推箱子/仓库番/06_仓库番6.json',
  'levels/推箱子/仓库番/04_仓库番4.json',
  'levels/比较常规的关/03_家具城.json',
  'levels/推箱子/18_展览开幕.json',
  'levels/推箱子/仓库番/08_仓库番241.json',
  'levels/合移位/13_格之调.json',
  'levels/推箱子/仓库番/02_仓库番2.json',
  'levels/推箱子/仓库番/07_仓库番7.json',
  'levels/推箱子/17_杂物清理.json',
  'levels/依旧横刀立马/03_哼哼叨叨李婉妈妈.json',
  'levels/依旧横刀立马/06_横！刀！立！马！.json'
];

function benchOne(rel, budgetMs) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return { file: rel, status: 'missing' };
  const rec = io.read(abs);
  const raw = SH.resolve(rec.level || rec);
  const L = K.parse(raw), start = K.initialState(raw);
  const ref = rec.solution && rec.solution.steps ? rec.solution.steps : null;
  const t0 = Date.now();
  let out = null, err = null;
  try {
    out = Core.solve(L, start, raw.goals, {
      timeout: budgetMs, maxNodes: 300000, weight: 8,
      walkEvery: 120, maxWalks: 200, spread: 60, handCap: 80,
      cacheNodes: 400, landmarkNodes: 8000
    });
  } catch (e) { err = String((e && e.message) || e); }
  const ms = Date.now() - t0;
  const base = { file: rel, name: rec.name || path.basename(rel), ref, ms };
  if (err) return { ...base, status: 'error', reason: err };
  if (!out || !out.ok) return { ...base, status: (out && out.reason) || 'unknown', visited: out && out.visited };
  const chk = Core.replay(L, start, raw.goals, out.moves);
  if (!chk.ok) return { ...base, status: 'replay-failed' };
  return {
    ...base, status: 'ok', steps: out.moves.length, hands: out.hands,
    visited: out.visited, landmarks: out.landmarks,
    vsRef: ref ? +(ref / out.moves.length).toFixed(2) : null,
    msPerStep: +(ms / Math.max(1, out.moves.length)).toFixed(2)
  };
}

function main() {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const budgetMs = (+arg('timeout', 40)) * 1000;
  const only = arg('only', null);
  const rows = [];
  for (const rel of CASES) {
    if (only && !rel.includes(only)) continue;
    process.stderr.write('· ' + path.basename(rel) + ' … ');
    const r = benchOne(rel, budgetMs);
    process.stderr.write(r.status + '\n');
    rows.push(r);
  }
  const summary = { timeoutSec: budgetMs / 1000, rows };
  const out = path.join(__dirname, 'benchmark-landmark.json');
  fs.writeFileSync(out, JSON.stringify(summary, null, 1) + '\n');
  console.log(JSON.stringify(summary, null, 1));
}

if (require.main === module) main();
module.exports = { benchOne, CASES };
