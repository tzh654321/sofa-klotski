/* 在「整关仍然临界」的前提下，一面一面地加墙（锁定块），把绕行路线拉长。
 *
 *   node tools/freedom-wallgrow.cjs --w 13 --h 8 [--col 3] [--steps 40] [--cap 200000]
 *
 * 为什么加墙有效：这类关的分主要吃
 *   hands = max(手数, 0.6·junctions + 2·pushChanges + 0.25·pushes)
 * 而 junctions（状态空间代理）随「可达格数 / 绕行长度」一起涨，墙正好是唯一能
 * 无成本拉长绕行、又不破坏四属性结构的东西 —— 每加一面墙，英雄的必经路就长一格。
 *
 * 每加一面墙都要重新跑 freedom-check.check()：新墙升档必须真的缩短路线，
 * 否则（比如墙加在没人去的角落）这一面就白加，会被拒绝。
 */
const F = require('./freedom-check.js');
const K = require('./../sofa-klotski.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const W = +arg('w', 13), H = +arg('h', 8);
const COL = arg('col', '3');            // 初始墙柱的 x（可留空 = 不加初始柱）
const STEPS = +arg('steps', 40);
const CAP = +arg('cap', 200000);
const NAMEA = ['锁定', '一次被动', '被动', '普通'];

const GOAL = (H - 1) * W + (W - 3);

function levelOf(cells, attrs) {
  const pieces = cells.map((c, i) => {
    const p = { id: i === 0 ? 'hero' : 'p' + i, x: c % W, y: (c / W) | 0, ori: 0, shape: '1x1', name: NAMEA[attrs[i]] };
    if (attrs[i] === 0) p.lock = true;
    if (attrs[i] === 1) p.onceOnly = true;
    if (attrs[i] === 2) p.chainOnly = true;
    return p;
  });
  return { w: W, h: H, pieces, goals: [{ piece: 'hero', cells: [[GOAL % W, (GOAL / W) | 0]] }] };
}

function scoreOf(cells, attrs) {
  const raw = levelOf(cells, attrs);
  const L = K.parse(raw), st = K.initialState(raw);
  const a = K.analyze(L, st, raw.goals, { maxNodes: CAP });
  if (!a || a.depth < 0) return null;
  const d = K.difficulty(a);
  return { score: d.score, steps: a.depth, pushes: a.cognition.pushes, junc: a.cognition.junctions, parts: d.parts };
}

function check(cells, attrs) {
  return F.check({ w: W, h: H, cells, attrs, heroIdx: 0, goalCell: GOAL, minSteps: 1, cap: CAP });
}

/* 初始布局：英雄 + 墙柱 + 口袋（箱 / 被动 / 墙） */
const cells = [0], attrs = [3];
if (COL !== '') {
  const cx = +COL;
  for (let y = 0; y <= H - 3; y++) { const c = y * W + cx; if (c !== 0 && c !== GOAL) { cells.push(c); attrs.push(0); } }
}
cells.push((H - 1) * W + (W - 2), (H - 1) * W + (W - 4), (H - 2) * W + (W - 3));
attrs.push(1, 2, 0);

let ck = check(cells, attrs);
if (!ck.ok) { console.error('初始布局不临界：', ck.why, ck.i); process.exit(1); }
let best = { cells: cells.slice(), attrs: attrs.slice(), ...scoreOf(cells, attrs), steps0: ck.steps };
console.log('起点 分', best.score, '| 步', best.steps, '| 墙', cells.length - 4);

for (let it = 0; it < STEPS; it++) {
  let cand = null;
  for (let c = 0; c < W * H; c++) {
    if (best.cells.includes(c) || c === GOAL) continue;
    const cs = best.cells.concat([c]), as = best.attrs.concat([0]);
    const r = check(cs, as);
    if (!r.ok) continue;
    const e = scoreOf(cs, as);
    if (!e) continue;
    const v = e.score + 0.05 * e.steps;
    if (!cand || v > cand.v) cand = { v, cs, as, e, c };
  }
  if (!cand) { console.log('没有能加的墙了'); break; }
  const curV = best.score + 0.05 * best.steps;
  if (cand.v <= curV) { console.log('再加墙不再涨分，停'); break; }
  best = { cells: cand.cs, attrs: cand.as, ...cand.e };
  console.log('  +墙', (cand.c % W) + ',' + ((cand.c / W) | 0), '→ 分', best.score, '| 步', best.steps, '| 墙', best.cells.length - 4);
}

console.log('\n=== 最好 ===');
console.log(JSON.stringify({ w: W, h: H, goal: GOAL, cells: best.cells, attrs: best.attrs,
  score: best.score, steps: best.steps, pushes: best.pushes, junc: +best.junc.toFixed(2) }));
