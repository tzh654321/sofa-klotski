/* 在小范围内微调手工设计的版面（只挪活动块，石桩与终点不动）
 *
 *   node tools/freedom-tune.cjs --map design.txt [--dh 1] [--dw 1] [--top 12]
 *
 * 输入 ASCII：`.` 空　`#` 石桩　`H` 行者　`B` 木箱(一次被动)　`C` 随从(被动)
 *             `G` 终点　`A` 助手(第二个普通块)
 *
 * 对每个活动块，在「原位 ±dw / ±dh」的矩形里各试一个落点，做笛卡尔积：
 *   ① 仍要过 freedom-check 的整关临界性（降档无解 / 升档更短）
 *   ② 统计步数、手数、长推链（≥3 块）次数、以及仓库 v3 分数
 * 按（长推链数, 步数, 分数）排序输出 —— 人工在里面挑"看起来最像设计意图"的那个。
 *
 * 为什么要小范围：手工版面决定的是「结构」（谁堵谁、从哪边进），
 * 微调只负责把坐标摆到一个恰好能同时满足 12~18 条临界性约束的位置；
 * 大范围随机搜出来的东西结构是随机的，可玩性也就没了。
 */
const fs = require('fs');
const F = require('./freedom-check.js');
const K = require('../sofa-klotski.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const MAPFILE = arg('map', null);
const DW = +arg('dw', 1), DH = +arg('dh', 1);
const TOP = +arg('top', 12);
const CAP = +arg('cap', 600000);

let lines = fs.readFileSync(MAPFILE, 'utf8').replace(/\r/g, '').split('\n').filter(l => l.trim().length);
const H = lines.length, W = Math.max(...lines.map(l => l.length));

const ATTR = { '#': 0, B: 1, C: 2, H: 3, A: 3 };
const fixed = [];          // 石桩：永远不动
let goal = -1;
const mob = [];            // {ch, cell, attr}
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const ch = lines[y][x] || '.';
    const c = y * W + x;
    if (ch === 'G') { goal = c; continue; }
    if (ch === '#') { fixed.push(c); continue; }
    if (ch in ATTR) mob.push({ ch, cell: c, attr: ATTR[ch] });
  }
}
const heroIdx = mob.findIndex(m => m.ch === 'H');

function evaluate(pos) {
  const cells = fixed.concat(pos.map(p => p.cell));
  const attrs = fixed.map(() => 0).concat(pos.map(p => p.attr));
  // 英雄在 cells 里的下标要跟着 fixed 一起平移
  const hi = fixed.length + heroIdx;
  const p = F.solvePath(W, H, cells, attrs, hi, goal, { cap: CAP });
  if (!p.ok || p.unknown) return null;
  const ck = F.check({ w: W, h: H, cells, attrs, heroIdx: hi, goalCell: goal, minSteps: 1, cap: CAP });
  if (!ck.ok) return null;
  // 长推链计数
  let pos2 = cells.slice(), occ = new Int8Array(W * H), trains = 0;
  for (let k = 0; k < p.steps; k++) {
    const bi = p.by[k], dx = p.mv[k][0], dy = p.mv[k][1];
    occ.fill(-1); pos2.forEach((c, i) => occ[c] = i);
    const set = new Set([bi]), q = [bi];
    while (q.length) {
      const pI = q.pop(), cc = pos2[pI], x = cc % W, y = (cc / W) | 0;
      const hh = occ[(y + dy) * W + (x + dx)];
      if (hh === -1 || set.has(hh)) continue;
      if (attrs[hh] === 0) break;
      if (attrs[hh] === 1 && pI !== bi) break;
      set.add(hh); q.push(hh);
    }
    if (set.size >= 3) trains++;
    for (const pI of set) pos2[pI] += dy * W + dx;
  }
  // 仓库分
  const pieces = cells.map((c, i) => {
    const q = { id: i === hi ? 'hero' : 'p' + i, x: c % W, y: (c / W) | 0, ori: 0, shape: '1x1', name: 'x' };
    if (attrs[i] === 0) q.lock = true;
    if (attrs[i] === 1) q.onceOnly = true;
    if (attrs[i] === 2) q.chainOnly = true;
    if (i === hi) q.hero = true;
    return q;
  });
  const raw = { w: W, h: H, pieces, goals: [{ piece: 'hero', cells: [[goal % W, (goal / W) | 0]] }] };
  let score = null;
  try {
    const L = K.parse(raw), st = K.initialState(raw);
    const a = K.analyze(L, st, raw.goals, { maxNodes: CAP });
    if (a && a.depth >= 0) score = K.difficulty(a).score;
  } catch (e) { /* 引擎算不出来就算了，不影响临界性结论 */ }
  return { pos: pos.map(q => q.cell), steps: p.steps, hands: p.hands, trains, score, attrs, cells, hi };
}

/* 每个活动块的可选落点（原位 ±DW / ±DH，不能压到石桩/终点/别的活动块） */
const choices = mob.map(m => {
  const x0 = m.cell % W, y0 = (m.cell / W) | 0;
  const out = [];
  for (let dy = -DH; dy <= DH; dy++) {
    for (let dx = -DW; dx <= DW; dx++) {
      const x = x0 + dx, y = y0 + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const c = y * W + x;
      if (c === goal || fixed.includes(c)) continue;
      out.push({ cell: c, attr: m.attr });
    }
  }
  return out;
});

let total = 1;
for (const c of choices) total *= c.length;
console.log('变体总数 ' + total + '（每个活动块 ±' + DW + '/' + DH + '）');

const hits = [];
const idx = new Array(mob.length).fill(0);
for (let n = 0; n < total; n++) {
  // 展开序号
  let t = n;
  const pick = [];
  for (let i = 0; i < mob.length; i++) { pick.push(choices[i][t % choices[i].length]); t = Math.floor(t / choices[i].length); }
  const cellsSet = new Set(pick.map(p => p.cell));
  if (cellsSet.size !== pick.length) continue;
  const r = evaluate(pick);
  if (r) hits.push(r);
}
hits.sort((a, b) => (b.trains - a.trains) || (b.steps - a.steps) || ((b.score || 0) - (a.score || 0)));

console.log('临界变体 ' + hits.length + ' 个');
const draw = (r) => {
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  for (const c of fixed) g[(c / W) | 0][c % W] = '#';
  g[(goal / W) | 0][goal % W] = 'G';
  r.cells.forEach((c, i) => {
    const x = c % W, y = (c / W) | 0;
    g[y][x] = i === r.hi ? 'H' : r.attrs[i] === 1 ? 'B' : r.attrs[i] === 2 ? 'C' : 'A';
  });
  return g.map(row => row.join('')).join('\n');
};
for (const r of hits.slice(0, TOP)) {
  console.log('\n--- 步 ' + r.steps + ' · 手 ' + r.hands + ' · 长推链 ' + r.trains + ' · 分 ' + (r.score == null ? '?' : r.score));
  console.log(draw(r));
}
