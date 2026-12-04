const LIO = require('./levelio.js');
/* 生成「Y 形滑块」关卡：一根长条 + 末端两撇（两撇之间留一格空），不旋转，四朝向当四种固定形状。
 *
 *   node tools/gen-y-anchor.js --seed 9514 --w 10 --h 11 --pieces 9 --min-len 3 --max-len 6 --dry
 *   node tools/gen-y-anchor.js --seed 9514 ... --no 14 --name "Y 阵"      # 落盘
 *
 * 目标怎么定：从开局做一次全枚举 BFS，把「每块 × 每种脚印」的最短距离都算出来，
 * 取**最深**的那一个当目标（脚印 = 该块那一刻的全部格子，写进 goals[0].cells）。
 * 因为引擎的判定是「整块占格完全等于目标格集」，所以目标天然是一份完整脚印。
 * 这样选出来的目标一定可达，depth 就是真最短步数。
 *
 * 落盘后仍然要跑：
 *   node tools/recompute.js --file levels/合移位/14_Y阵.json --cap 400000
 *   node tools/build-levelpacks.js
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

/* ── 确定性随机（mulberry32） ── */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 长条 n 格 + 末端两撇；dir 0 脚朝下（条朝上）1 脚朝左 2 脚朝上 3 脚朝右。
 *  ⚠️ 必须归一化成「最小 c / 最小 r 都是 0」：K.parse 对 custom 块会 norm() 到左上角，
 *  但**不会**同时挪 x/y —— cells 里留着偏移就等于让块凭空平移，直接和别的块叠上（踩过的坑）。 */
function anchorCells(n, dir) {
  const up = [];
  for (let r = 0; r < n; r++) up.push({ c: 1, r });
  up.push({ c: 0, r: n }, { c: 2, r: n });
  const rot = (q, k) => {
    let { c, r } = q;
    const H = n + 1;
    for (let i = 0; i < k; i++) { const nc = H - 1 - r, nr = c; c = nc; r = nr; }
    return { c, r };
  };
  const cells = up.map(q => rot(q, dir));
  const mc = Math.min(...cells.map(q => q.c)), mr = Math.min(...cells.map(q => q.r));
  return cells.map(q => ({ c: q.c - mc, r: q.r - mr }));
}
/** 开局自检：块之间不许重叠、不许出界（生成器的最后一道闸） */
function checkLayout(g) {
  const seen = new Map(), bad = [];
  (g.pieces || []).forEach((p, i) => {
    for (const q of anchorCells(p.n, p.dir)) {
      const c = p.x + q.c, r = p.y + q.r, k = c + ',' + r;
      if (c < 0 || r < 0 || c >= g.w || r >= g.h) bad.push('出界 ' + k + ' (p' + (i + 1) + ')');
      else if (seen.has(k)) bad.push('重叠 ' + k + ' (p' + (seen.get(k) + 1) + '/' + (i + 1) + ')');
      else seen.set(k, i);
    }
  });
  return bad;
}
function bboxOf(cells) {
  return { w: Math.max(...cells.map(q => q.c)) + 1, h: Math.max(...cells.map(q => q.r)) + 1 };
}

/** 随机摆放：每块随机长度/朝向/位置，拒掉重叠 */
function genAnchors(cfg) {
  const { w, h, pieces: P, seed, minLen, maxLen } = cfg;
  const rnd = rng(seed);
  const occupied = new Set();
  const list = [];
  for (let k = 0; k < P; k++) {
    for (let tries = 0; tries < 500; tries++) {
      const n = minLen + Math.floor(rnd() * (maxLen - minLen + 1));
      const dir = Math.floor(rnd() * 4);
      const cells = anchorCells(n, dir);
      const bb = bboxOf(cells);
      const x = Math.floor(rnd() * (w - bb.w + 1)), y = Math.floor(rnd() * (h - bb.h + 1));
      if (x < 0 || y < 0) continue;
      const abs = cells.map(q => [x + q.c, y + q.r]);
      if (abs.some(([c, r]) => occupied.has(c + ',' + r))) continue;
      for (const [c, r] of abs) occupied.add(c + ',' + r);
      list.push({ n, dir, x, y, cells });
      break;
    }
  }
  const g = { w, h, pieces: list };
  const bad = checkLayout(g);
  if (bad.length) throw new Error('摆块自检失败：' + bad.slice(0, 3).join(' / '));
  return g;
}

/* ── 图层：命名 / 配色 ── */
const GOAL_COLOR = '#e8b923';          // 目标块：金色，一眼看出要送哪一块
const PALETTE = ['#00a2e8', '#22b14c', '#b97a57', '#3f48cc', '#a349a4',
  '#ff7f27', '#00c8c8', '#9aa0b5', '#d42b63', '#7fbf3f', '#c08bd8', '#5b6472'];

function toLevel(g, goalIdx, goalCells) {
  const pieces = g.pieces.map((p, i) => ({
    id: 'y' + (i + 1), x: p.x, y: p.y, ori: 0, shape: 'custom',
    color: i === goalIdx ? GOAL_COLOR : PALETTE[i % PALETTE.length],
    name: i === goalIdx ? '主叉' : 'Y' + (i + 1), hero: i === goalIdx,
    cells: p.cells.map(q => ({ c: q.c, r: q.r })), rot: false
  }));
  return {
    name: 'Y 阵', w: g.w, h: g.h,
    goals: [{ piece: 'y' + (goalIdx + 1), cells: goalCells.map(q => [q[0], q[1]]) }],
    pieces
  };
}

/* ── 全枚举 BFS：返回每块每种脚印的最短距离，取最深 ── */
function deepestGoal(L, st0, cap) {
  const keyOf = K.makeKeyer(L, { kind: 'none' });
  const start = keyOf(st0);
  const dist = new Map([[start, 0]]), seen = new Map([[start, st0]]);
  const par = new Map(), mvOf = new Map();
  const q = [start];
  let head = 0;
  while (head < q.length) {
    const k = q[head++], st = seen.get(k), d = dist.get(k);
    for (const mv of K.moves(L, st)) {
      const ns = K.apply(st, mv), nk = keyOf(ns);
      if (dist.has(nk)) continue;
      dist.set(nk, d + 1); seen.set(nk, ns); par.set(nk, k); mvOf.set(nk, mv); q.push(nk);
    }
    if (dist.size > cap) return { truncated: true, states: dist.size };
  }
  const best = new Map();
  for (const [k, d] of dist) {
    const st = seen.get(k);
    for (let i = 0; i < L.pieces.length; i++) {
      const cs = K.pieceCells(L, st, i);
      const key = i + '|' + K.cellsKey(cs);
      const cur = best.get(key);
      if (!cur || d < cur.d) best.set(key, { i, d, cells: cs, stateKey: k });
    }
  }
  let top = null;
  for (const v of best.values()) if (!top || v.d > top.d) top = v;
  if (!top) return { truncated: false, states: dist.size, goal: null };
  const mv = [];
  for (let cur = top.stateKey; par.has(cur); cur = par.get(cur)) mv.push(mvOf.get(cur));
  mv.reverse();
  return { truncated: false, states: dist.size, goal: { ...top, moves: mv } };
}

/* ── CLI ── */
const argv = process.argv.slice(2);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const has = k => argv.indexOf(k) >= 0;

function main() {
  const cfg = {
    seed: +argOf('--seed', 9514), w: +argOf('--w', 10), h: +argOf('--h', 11),
    pieces: +argOf('--pieces', 9), minLen: +argOf('--min-len', 3), maxLen: +argOf('--max-len', 6)
  };
  const cap = +argOf('--cap', 400000);
  const g = genAnchors(cfg);
  if (g.pieces.length !== cfg.pieces) {
    console.log('⚠️ 只放下 ' + g.pieces.length + '/' + cfg.pieces + ' 块（棋盘太挤）');
  }
  // 先建一个「目标 = 0 号块自身脚印」的临时关，只为了拿到 L / 初始局面
  const tmp = toLevel(g, 0, g.pieces[0].cells.map(q => [g.pieces[0].x + q.c, g.pieces[0].y + q.r]));
  const rawTmp = SH.resolve(JSON.parse(JSON.stringify(tmp)));
  const L = K.parse(rawTmp), st0 = K.initialState(rawTmp);
  const res = deepestGoal(L, st0, cap);
  if (res.truncated) { console.log('❌ 状态数超过上限 ' + cap + '，换个小一点的局面'); return; }
  if (!res.goal) { console.log('❌ 没有可达目标'); return; }
  console.log('局面 ' + cfg.w + '×' + cfg.h + '  块 ' + g.pieces.length +
    '  占格 ' + g.pieces.reduce((s, p) => s + p.n + 2, 0) + '  状态 ' + res.states +
    '  最深目标：' + L.pieces[res.goal.i].id + ' 第 ' + res.goal.d + ' 步');

  // 版面目检
  if (has('--dry') || has('--show')) {
    const grid = Array.from({ length: g.h }, () => Array(g.w).fill('.'));
    L.pieces.forEach((p, i) => {
      for (const [c, r] of K.pieceCells(L, st0, i)) grid[r][c] = String.fromCharCode(65 + i);
    });
    const goalSet = new Set(res.goal.cells.map(q => q[0] + ',' + q[1]));
    console.log('\n开局（大写=目标块）：');
    grid.forEach((row, r) => console.log(String(r).padStart(2) + ' ' +
      row.map((ch, c) => goalSet.has(c + ',' + r) ? '★' : ch).join('')));
    console.log('目标脚印：' + res.goal.cells.map(q => '(' + q[0] + ',' + q[1] + ')').join(' '));
  }
  if (has('--dry')) return;

  const lv = toLevel(g, res.goal.i, res.goal.cells);
  const no = String(argOf('--no', '14')).padStart(2, '0');
  const name = argOf('--name', 'Y 阵');
  const set = argOf('--set', '合移位');
  const file = argOf('--file', no + '_' + name.replace(/\s+/g, '') + '.json');
  const nLen = g.pieces.map(p => p.n);
  const note = argOf('--note',
    '只含 Y 形滑块（一根长条 + 末端两撇，两撇间留一格空）及其四向变种，长条 ' +
    Math.min(...nLen) + '~' + Math.max(...nLen) + ' 格；' +
    '块不会转，只能整块平移，所以每一格都得凑出和它一模一样的空位。' +
    '目标是把金色的「主叉」送到盘面深处的那份脚印上 —— 最短 ' + res.goal.d + ' 步。');
  lv.note = note;
  const rec = {
    set, id: set + '-' + no, name, origin: argOf('--origin', 'Y 形滑块 · 深局'),
    lvKey: null, note, tip: 'Y 形滑块 · ' + lv.w + '×' + lv.h, source: 'gen-y-anchor',
    level: lv, meta: null, solution: null
  };
  const dest = path.join(__dirname, '..', 'levels', set, file);
  fs.writeFileSync(dest, LIO.recText(rec), 'utf8');
  console.log('\n写入 ' + dest);
  console.log('下一步：node tools/recompute.js --file ' + path.relative(path.join(__dirname, '..'), dest).replace(/\\/g, '/') + ' --cap ' + cap);
  console.log('然后：  node tools/build-levelpacks.js');
}

if (require.main === module) main();
module.exports = { genAnchors, anchorCells, checkLayout, toLevel, deepestGoal, rng, PALETTE, GOAL_COLOR };
