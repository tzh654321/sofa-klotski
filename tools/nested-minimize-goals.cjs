'use strict';
/* 在保持「解唯一」的前提下尽量减少 25_嵌套 的目标空格
 *
 *   node tools/nested-minimize-goals.cjs              # 只搜索并打印，不写盘
 *   node tools/nested-minimize-goals.cjs --write      # 写 tools/nested-candidate.json
 *
 * 判据用 nested-design.evaluate()：aligned===0（没有第二个「全对齐」的外层排列）
 * 且 partial===1（恰好一条「某框停在两格之间」的构造解）。目标空格只出现在
 * {empty:[...]} 里；减少空格=放宽目标，故回放必然仍成立，唯一性才是约束。
 * 必须用 --lock-c7-singles 模式抽取（c7 内关在真实局面里状态爆炸，设计搜索时
 * 把它的 4 个单格块视为锁定，候选记录 nested-candidate.json 就是这么生成的）。
 */
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const D = require('./nested-design.cjs');
const ROOT = path.join(__dirname, '..');
const level = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels/25_嵌套.json'), 'utf8'));
const candPath = path.join(__dirname, 'nested-candidate.json');
const cand = JSON.parse(fs.readFileSync(candPath, 'utf8'));
const data = D.extract(level.level, true);
const inners = data.frames.map(f => D.enumerateInner(f, 1000000));
const outer = D.outerGraph(data.initial);
const idx = (x, y) => y * 18 + x;
const xy = k => [k % 18, Math.floor(k / 18)];
const uniq = goals => { const r = D.evaluate(goals, inners, outer, false); return r.aligned === 0 && r.partial === 1; };
const start = cand.goals.map(g => Array.isArray(g) ? idx(g[0], g[1]) : g);
assert(uniq(start), '当前候选必须已满足唯一性');

function greedy(order) {
  let goals = start.slice(), changed = true;
  while (changed) { changed = false;
    for (const g of order) { const i = goals.indexOf(g); if (i < 0) continue;
      const trial = goals.filter(x => x !== g);
      if (uniq(trial)) { goals = trial; changed = true; }
    }
  }
  return goals;
}
const orders = [start, start.slice().reverse(), start.slice().sort((a, b) => a - b)];
for (let s = 0; s < 3; s++) orders.push(start.slice().sort(() => Math.random() - 0.5));
let best = null;
for (const order of orders) { const g = greedy(order); if (!best || g.length < best.length) best = g; }
const out = { ...cand, goals: best.map(xy) };
console.log(JSON.stringify({ from: start.length, to: best.length, counts: D.evaluate(best, inners, outer, false) }, null, 1));
if (process.argv.includes('--write')) { fs.writeFileSync(candPath, JSON.stringify(out, null, 2) + '\n'); console.log('已写', candPath); }
else console.log('加 --write 写回 tools/nested-candidate.json，再跑 nested-save-design.cjs --write 落盘');
