/* 用模拟退火找「属性临界」布局：目标函数 = 满足的约束条数
 *
 *   node tools/freedom-hillclimb.cjs [--w 6] [--h 6] [--restarts 20] [--iters 4000] [--seed 1]
 *
 * 约束（每满足一条 +1，基础分：本关可解 +3）：
 *   每个滑块 × 每个更高档：可解且最短步数严格更少
 *   每个滑块 × 每个更低档：彻底无解
 */
const F = require('./freedom-check.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const W = +arg('w', 6), H = +arg('h', 6);
const RESTARTS = +arg('restarts', 30), ITERS = +arg('iters', 3000), SEED = +arg('seed', 1);
/* 滑块属性表：3=普通 2=被动 1=一次被动 0=锁定；--attrs 可换（默认 H,C1,C2,B,L） */
const ATTRS = (arg('attrs', '32210')).split('').map(Number);
const LENW = +(arg('lenw', 0.4));   // 解越长越优先（0 = 只看约束）
const HARD = (arg('hard', '')) || '';          // 需要加权的「i>b」约束，逗号分隔，如 "3>2,2>1"
const CAP = 120000;

function rngOf(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const rand = rngOf(SEED);
const ri = n => Math.floor(rand() * n);

function score(st) {
  const { cells, goal } = st;
  const base = F.solve1(W, H, cells, ATTRS, 0, goal, { cap: CAP });
  if (!base.ok || base.unknown) return { s: 0, base };
  let s = 3 + LENW * Math.min(base.steps, 40), why = [];
  for (let i = 0; i < cells.length; i++) {
    const a = ATTRS[i];
    for (const b of F.UP[a]) {
      const at = ATTRS.slice(); at[i] = b;
      const r = F.solve1(W, H, cells, at, 0, goal, { cap: CAP });
      const w = HARD.split(',').includes(i + '>' + b) ? 6 : 1;
      if (r.ok && !r.unknown && r.steps < base.steps) s += w;
      else why.push('U' + i + '>' + b);
    }
    for (const d of F.DOWN[a]) {
      const at = ATTRS.slice(); at[i] = d;
      const r = F.solve1(W, H, cells, at, 0, goal, { cap: CAP });
      if (!r.ok && r.exhausted) s++;
      else why.push('D' + i + '>' + d);
    }
  }
  return { s, base, why };
}

function mutate(st) {
  const cells = st.cells.slice();
  let goal = st.goal;
  const r = rand();
  if (r < 0.85) {
    const i = ri(cells.length);
    const c = ri(W * H);
    if (cells.includes(c) || c === goal) return null;
    cells[i] = c;
  } else {
    const c = ri(W * H);
    if (cells.includes(c) || c === goal) return null;
    goal = c;
  }
  return { cells, goal };
}

let best = null;
for (let rs = 0; rs < RESTARTS; rs++) {
  let cur = null;
  for (let t = 0; t < 200 && !cur; t++) {
    const used = new Set(), cells = [];
    while (cells.length < ATTRS.length) {
      const c = ri(W * H);
      if (used.has(c)) continue;
      used.add(c); cells.push(c);
    }
    const goal = ri(W * H);
    if (used.has(goal)) continue;
    cur = { cells, goal };
  }
  if (!cur) continue;
  let curS = score(cur).s;
  let localBest = { st: cur, s: curS };
  for (let it = 0; it < ITERS; it++) {
    const nx = mutate(cur);
    if (!nx) continue;
    const ns = score(nx).s;
    const T = 1.2 * (1 - it / ITERS) + 0.05;
    if (ns >= curS || rand() < Math.exp((ns - curS) / T)) { cur = nx; curS = ns; }
    if (ns > localBest.s) localBest = { st: nx, s: ns };
    if (localBest.s >= 3 + 20) break;         // 全满足（3 基础 + 15 条约束，其中 1 条按 6 倍计）
  }
  if (!best || localBest.s > best.s) best = { st: localBest.st, s: localBest.s };
  console.log('restart', rs, '本批最好', localBest.s, '/ 18 | 全局', best.s);
  if (best.s >= 3 + 15 + 5 * HARD.split(',').filter(Boolean).length) break;
}
const r = score(best.st);
console.log('\n最终', best.s, '/ 18 · 步数', r.base.ok ? r.base.steps : '-', '| 未满足', (r.why || []).join(','));
console.log(JSON.stringify({ cells: best.st.cells, goal: best.st.goal, attrs: ATTRS, steps: r.base.ok ? r.base.steps : null }));
