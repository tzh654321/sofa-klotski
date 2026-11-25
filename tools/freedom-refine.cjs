/* 在「整关已经临界」的前提下做局部搜索，把解拉长 / 把手数拉高。
 *
 *   node tools/freedom-refine.cjs --w 7 --h 7 --cells 0,47,45,39 --goal 46 --attrs 3120 \
 *        [--steps 4000] [--cap 400000] [--near 2]
 *
 * 每一步只在「候选格」里挪一块（或改一块的档位），**必须整关仍然临界**才接受；
 * 接受准则 = 目标函数变好，或者按温度小概率接受（模拟退火）。
 * 目标函数 = 步数 + 2·手数 + 0.5·块数（块数多 → temptation 高，v3 的 choice 项吃这个）。
 */
const F = require('./freedom-check.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const W = +arg('w', 7), H = +arg('h', 7), GOAL = +arg('goal', 46);
let cells = (arg('cells', '0,47,45,39')).split(',').map(Number);
let attrs = (arg('attrs', '3120')).split('').map(Number);
const STEPS = +arg('steps', 3000);
const CAP = +arg('cap', 300000);
const NEAR = +arg('near', 2);
const SEED = +arg('seed', 1);

function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const rand = rngOf(SEED), ri = n => Math.floor(rand() * n);

const obj = (r, n) => r.steps + 2 * r.hands + 0.5 * n;

function evaluate(cs, as) {
  const p = F.solvePath(W, H, cs, as, 0, GOAL, { cap: CAP });
  if (!p.ok || p.unknown) return null;
  const c = F.check({ w: W, h: H, cells: cs, attrs: as, heroIdx: 0, goalCell: GOAL, minSteps: 1, cap: CAP });
  if (!c.ok) return null;
  return { cells: cs, attrs: as, steps: p.steps, hands: p.hands, obj: obj(p, cs.length), by: p.by };
}

/** 候选格：离任一滑块或终点切比雪夫距离 ≤ NEAR 的空格（远处空格几乎没意义） */
function candCells(cs) {
  const set = new Set();
  const pts = cs.concat([GOAL]);
  for (const c of pts) {
    const x = c % W, y = (c / W) | 0;
    for (let dx = -NEAR; dx <= NEAR; dx++) {
      for (let dy = -NEAR; dy <= NEAR; dy++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const t = ny * W + nx;
        if (t === GOAL || cs.includes(t)) continue;
        set.add(t);
      }
    }
  }
  return [...set];
}

let cur = evaluate(cells, attrs);
if (!cur) { console.error('起点不满足临界性'); process.exit(1); }
let best = cur;
console.log('起点', cur.steps, '步', cur.hands, '手 | 目标函数', cur.obj.toFixed(1));

for (let it = 0; it < STEPS; it++) {
  const cs = candCells(cur.cells);
  if (!cs.length) break;
  const kind = rand();
  let nc = cur.cells.slice(), na = cur.attrs.slice();
  if (kind < 0.75) {
    const i = ri(nc.length);
    nc[i] = cs[ri(cs.length)];
  } else {
    const i = ri(na.length);
    na[i] = ri(4);
    if (na[0] !== 3) continue;                    // 英雄必须还是普通块，否则没意义
    const need = [0, 1, 2, 3].every(a => na.indexOf(a) >= 0);
    if (!need) continue;
  }
  if (new Set(nc).size !== nc.length) continue;
  const r = evaluate(nc, na);
  if (!r) continue;
  const T = 1.2 * (1 - it / STEPS) + 0.05;
  if (r.obj >= cur.obj || rand() < Math.exp((r.obj - cur.obj) / T)) cur = r;
  if (r.obj > best.obj) {
    best = r;
    console.log('  it' + it, best.steps, '步', best.hands, '手 | 目标函数', best.obj.toFixed(1),
      JSON.stringify({ cells: best.cells, attrs: best.attrs }));
  }
}

console.log('\n=== 最好 ===');
console.log(JSON.stringify({ w: W, h: H, goal: GOAL, cells: best.cells, attrs: best.attrs, steps: best.steps, hands: best.hands }));
