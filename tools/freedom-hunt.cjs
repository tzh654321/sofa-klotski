/* 直接拿「仓库 v3 难度分」当目标函数，在「整关仍然临界」的约束下爬山。
 *
 *   node tools/freedom-hunt.cjs --w 7 --h 7 --cells 0,47,45,39 --goal 46 --attrs 3120 \
 *        [--steps 4000] [--add 3] [--cap 400000] [--seed 1]
 *
 * 为什么用引擎分：这类关的分几乎全来自 pushes / pushChanges / junctions
 *   hands = max(手数, 0.6·junctions + 2·pushChanges + 0.25·pushes)
 *   —— 长推链比单纯的长距离移动值钱得多，光看步数会搜错方向。
 *
 * 变异：挪一块 / 改一块的档位 / 加一块（最多 --add 块）/ 删一块（至少 4 块且四档齐全）。
 * 硬约束：freedom-check.check() 必须整关通过（降档必无解、升档必更短）。
 */
const F = require('./freedom-check.js');
const K = require('./../sofa-klotski.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const W = +arg('w', 7), H = +arg('h', 7), GOAL = +arg('goal', 46);
const STEPS = +arg('steps', 3000);
const CAP = +arg('cap', 400000);
const MAXADD = +arg('add', 0);          // 允许长到 初始块数+MAXADD
const SEED = +arg('seed', 1);
const NEAR = +arg('near', 3);
const NAMEA = ['锁定', '一次被动', '被动', '普通'];

let cells = (arg('cells', '0,47,45,39')).split(',').map(Number);
let attrs = (arg('attrs', '3120')).split('').map(Number);

function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const rand = rngOf(SEED), ri = n => Math.floor(rand() * n);

function levelOf(cs, as) {
  const pieces = cs.map((c, i) => {
    const p = { id: i === 0 ? 'hero' : 'p' + i, x: c % W, y: (c / W) | 0, ori: 0, shape: '1x1', name: NAMEA[as[i]] };
    if (as[i] === 0) p.lock = true;
    if (as[i] === 1) p.onceOnly = true;
    if (as[i] === 2) p.chainOnly = true;
    return p;
  });
  return { w: W, h: H, pieces, goals: [{ piece: 'hero', cells: [[GOAL % W, (GOAL / W) | 0]] }] };
}

function engineScore(cs, as) {
  const raw = levelOf(cs, as);
  const L = K.parse(raw), st = K.initialState(raw);
  const a = K.analyze(L, st, raw.goals, { maxNodes: CAP });
  if (!a || a.depth < 0) return null;
  const d = K.difficulty(a);
  return { score: d.score, parts: d.parts, hands: a.hands, depth: a.depth,
    pushes: a.cognition.pushes, pushChanges: a.cognition.pushChanges, junc: a.cognition.junctions,
    steps: a.depth };
}

/** 完整评价：引擎分 + 临界性（临界不通过 = -Infinity） */
function evaluate(cs, as) {
  const e = engineScore(cs, as);
  if (!e) return null;
  const c = F.check({ w: W, h: H, cells: cs, attrs: as, heroIdx: 0, goalCell: GOAL, minSteps: 1, cap: CAP });
  if (!c.ok) return null;
  return { ...e, cells: cs, attrs: as };
}

function nearCells(cs) {
  const set = new Set();
  for (const c of cs.concat([GOAL])) {
    const x = c % W, y = (c / W) | 0;
    for (let dx = -NEAR; dx <= NEAR; dx++) for (let dy = -NEAR; dy <= NEAR; dy++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = ny * W + nx;
      if (t === GOAL || cs.includes(t)) continue;
      set.add(t);
    }
  }
  return [...set];
}

const ok = (as) => as[0] === 3 && [0, 1, 2, 3].every(a => as.indexOf(a) >= 0);

let cur = evaluate(cells, attrs);
if (!cur) { console.error('起点不满足临界性'); process.exit(1); }
let best = cur;
console.log('起点 分', cur.score, '| 步', cur.depth, '推', cur.pushes, '| 手', cur.hands);

let cheap = { score: cur.score };

for (let it = 0; it < STEPS; it++) {
  const cs = nearCells(cur.cells);
  const kind = rand();
  let nc = cur.cells.slice(), na = cur.attrs.slice(), act = '';
  if (kind < 0.60 && cs.length) {
    nc[ri(nc.length)] = cs[ri(cs.length)];
    act = 'move';
  } else if (kind < 0.80) {
    const i = ri(na.length);
    na[i] = ri(4);
    act = 'attr';
  } else if (kind < 0.92 && nc.length < cells.length + MAXADD) {
    nc.push(cs[ri(cs.length)]);
    na.push(ri(4));
    act = 'add';
  } else if (nc.length > 4) {
    const i = 1 + ri(nc.length - 1);
    nc.splice(i, 1); na.splice(i, 1);
    act = 'del';
  } else continue;
  if (!cs.length) continue;
  if (new Set(nc).size !== nc.length) continue;
  if (!ok(na)) continue;

  /* 先花 16ms 算引擎分：比当前最好差 2 分以上就不做昂贵的临界性检查 */
  const e = engineScore(nc, na);
  if (!e) continue;
  if (e.score < best.score - 2) continue;
  const r = evaluate(nc, na);
  if (!r) continue;

  const T = 1.5 * (1 - it / STEPS) + 0.1;
  if (r.score >= cur.score || rand() < Math.exp((r.score - cur.score) / T)) cur = r;
  if (r.score > best.score) {
    best = r;
    console.log('  it' + it, act, '分', best.score, best.parts.depth, best.parts.choice,
      '| 步', best.depth, '推', best.pushes, '手', best.hands, '| 块', best.cells.length,
      JSON.stringify({ cells: best.cells, attrs: best.attrs }));
  }
}

console.log('\n=== 最好 ===');
console.log(JSON.stringify({ w: W, h: H, goal: GOAL, cells: best.cells, attrs: best.attrs,
  score: best.score, steps: best.depth, pushes: best.pushes, hands: best.hands }));
