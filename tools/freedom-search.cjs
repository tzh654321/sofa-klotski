/* 随机搜索「属性临界」的小关：同时含 普通 / 被动 / 一次被动 / 锁定 四种滑块，
 * 且每个滑块降档无解、升档更快。
 *
 *   node tools/freedom-search.cjs [--w 6] [--h 6] [--n 4000] [--seed 1] [--min 6] [--out D:/tmp/x.json]
 */
const fs = require('fs');
const F = require('./freedom-check.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const W = +arg('w', 6), H = +arg('h', 6);
const N = +arg('n', 4000), SEED = +arg('seed', 1), MIN = +arg('min', 6);
const OUT = arg('out', null);

function rngOf(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const rand = rngOf(SEED);
const ri = n => Math.floor(rand() * n);

const ATTRS = [F.ATTR.normal, F.ATTR.normal, F.ATTR.chainOnly, F.ATTR.onceOnly, F.ATTR.lock];

const hits = [];
for (let t = 0; t < N; t++) {
  // 位置：5 个不重复的格子；英雄落在左/上，目标落在右/下（让解至少有一点长度）
  const used = new Set();
  const cells = [];
  while (cells.length < 5) {
    const c = ri(W * H);
    if (used.has(c)) continue;
    used.add(c); cells.push(c);
  }
  const heroCell = cells[0];
  const hx = heroCell % W, hy = (heroCell / W) | 0;
  // 目标：随机取一个离英雄够远的空格
  let goal = -1, bestD = -1;
  for (let c = 0; c < W * H; c++) {
    if (used.has(c)) continue;
    const d = Math.abs((c % W) - hx) + Math.abs(((c / W) | 0) - hy);
    if (d > bestD) { bestD = d; goal = c; }
  }
  if (goal < 0 || bestD < 3) continue;
  const r = F.check({ w: W, h: H, cells, attrs: ATTRS, heroIdx: 0, goalCell: goal, minSteps: MIN });
  if (r.ok) {
    hits.push({ w: W, h: H, cells, attrs: ATTRS, goal, steps: r.steps, detail: r.detail });
    console.log('候选 #' + hits.length, '步', r.steps, '| 格', cells.join(','), '目标', goal);
    if (hits.length >= 12) break;
  }
}
console.log('\n命中', hits.length, '/', N);
if (OUT && hits.length) fs.writeFileSync(OUT, JSON.stringify(hits, null, 1));
