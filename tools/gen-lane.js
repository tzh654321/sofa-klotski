const LIO = require('./levelio.js');
/* 生成「阡陌交通」关卡：13×13 的石墩点阵（偶数行列交叉点是锁定块），往 1 格宽的走廊里塞
 * 1×n / n×1 的长条普通块；目标取「某根长条最深可达的那份脚印」（全枚举 BFS，depth 就是最短步数）。
 *
 *   node tools/gen-lane.js --seed 5 --min-len 5 --max-len 6 --dry     # 只看版面
 *   node tools/gen-lane.js --seed 5 --min-len 5 --max-len 6 --no 18 --name 阡陌交通
 *
 * 落盘后照例：node tools/recompute.js --file <json> && node tools/build-levelpacks.js
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

const W = 13, H = 13;
const isPillar = (c, r) => (c % 2 === 0) && (r % 2 === 0);

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 贪心塞条：随机方向/长度/位置，能放就放，直到 600 次尝试都用完 */
function packBars(seed, minLen, maxLen) {
  const rnd = rng(seed * 2654435761 + 1);
  const used = new Set();
  const bars = [];
  for (let round = 0; round < 600; round++) {
    const len = minLen + Math.floor(rnd() * (maxLen - minLen + 1));
    const horiz = rnd() < 0.5;
    const c0 = Math.floor(rnd() * (W - (horiz ? len : 1) + 1));
    const r0 = Math.floor(rnd() * (H - (horiz ? 1 : len) + 1));
    const cells = [];
    for (let t = 0; t < len; t++) cells.push(horiz ? [c0 + t, r0] : [c0, r0 + t]);
    if (!cells.every(([c, r]) => c >= 0 && r >= 0 && c < W && r < H && !isPillar(c, r))) continue;
    if (cells.some(([c, r]) => used.has(c + ',' + r))) continue;
    cells.forEach(([c, r]) => used.add(c + ',' + r));
    bars.push({ len, horiz, c0, r0 });
  }
  return bars;
}

/** 开局自检：长条之间/与石墩不许重叠，不许出界 */
function checkLayout(bars) {
  const seen = new Set(), bad = [];
  bars.forEach((b, i) => {
    for (let t = 0; t < b.len; t++) {
      const c = b.c0 + (b.horiz ? t : 0), r = b.r0 + (b.horiz ? 0 : t);
      const k = c + ',' + r;
      if (c < 0 || r < 0 || c >= W || r >= H) bad.push('出界 ' + k);
      else if (isPillar(c, r)) bad.push('压到石墩 ' + k);
      else if (seen.has(k)) bad.push('重叠 ' + k + ' (条 ' + (i + 1) + ')');
      else seen.add(k);
    }
  });
  return bad;
}

/** 目标块的脚印可不可以落在这一组格子上（长条只能整体平移，形状必须一致） */
function toLevel(bars, goalIdx, goalCells) {
  const pieces = bars.map((b, i) => ({
    id: 'b' + (i + 1), x: b.c0, y: b.r0, ori: 0, shape: 'custom',
    color: i === goalIdx ? '#e8b923' : (b.horiz ? '#4a7fd4' : '#6f9be8'),
    name: i === goalIdx ? '主道' : ((b.horiz ? '横' : '竖') + b.len),
    hero: i === goalIdx,
    cells: Array.from({ length: b.len }, (_, t) => ({ c: b.horiz ? t : 0, r: b.horiz ? 0 : t })),
    rot: false
  }));
  for (let c = 0; c < W; c += 2) for (let r = 0; r < H; r += 2) {
    pieces.push({ id: 'p' + c + '_' + r, x: c, y: r, ori: 0, shape: '1x1',
      color: '#2b2f3a', name: '石墩', hero: false, lock: true });
  }
  const lv = { name: '阡陌交通', w: W, h: H, pieces, goals: [] };
  if (goalCells) lv.goals = [{ piece: 'b' + (goalIdx + 1), cells: goalCells.map(q => [q[0], q[1]]) }];
  return lv;
}

/** 全枚举 BFS：返回每个「块 + 脚印」的最短距离，取最深的那一个当目标 */
function deepest(level, cap) {
  const raw = SH.resolve(JSON.parse(JSON.stringify(level)));
  const L = K.parse(raw), st0 = K.initialState(raw);
  const keyOf = K.makeKeyer(L, { kind: 'none' });
  const start = keyOf(st0);
  const dist = new Map([[start, 0]]), seen = new Map([[start, st0]]);
  const q = [start];
  let head = 0;
  while (head < q.length) {
    const k = q[head++], s = seen.get(k), d = dist.get(k);
    for (const mv of K.moves(L, s)) {
      const ns = K.apply(s, mv), nk = keyOf(ns);
      if (dist.has(nk)) continue;
      dist.set(nk, d + 1); seen.set(nk, ns); q.push(nk);
    }
    if (dist.size > cap) return { truncated: true, states: dist.size };
  }
  const best = new Map();
  for (const [k, d] of dist) {
    const st = seen.get(k);
    for (let i = 0; i < L.pieces.length; i++) {
      if (L.pieces[i].lock) continue;
      const cs = K.pieceCells(L, st, i);
      const key = i + '|' + K.cellsKey(cs);
      const cur = best.get(key);
      if (!cur || d < cur.d) best.set(key, { i, d, cells: cs });
    }
  }
  let top = null;
  for (const v of best.values()) if (!top || v.d > top.d) top = v;
  return { truncated: false, states: dist.size, goal: top, L };
}

const argv = process.argv.slice(2);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };   // k 自带 -- 前缀
const has = k => argv.indexOf(k) >= 0;

function main() {
  const seed = +argOf('--seed', 5), minLen = +argOf('--min-len', 5), maxLen = +argOf('--max-len', 6);
  const cap = +argOf('--cap', 200000);
  const bars = packBars(seed, minLen, maxLen);
  const bad = checkLayout(bars);
  if (bad.length) { console.log('❌ 摆条自检失败：' + bad.slice(0, 3).join(' / ')); return; }
  const lv0 = toLevel(bars, -1, null);
  const r = deepest(lv0, cap);
  if (r.truncated) { console.log('❌ 状态数超过 ' + cap + '（这一版走廊太松），换个 seed/长度再试'); return; }
  const top = r.goal;
  console.log('13×13 · 长条 ' + bars.length + ' 根（占 ' + bars.reduce((s, b) => s + b.len, 0) +
    '/120 格）· 状态 ' + r.states + ' · 最深目标：' + r.L.pieces[top.i].id + ' 第 ' + top.d + ' 步');

  if (has('--dry') || has('--show')) {
    const g = Array.from({ length: H }, () => Array(W).fill('·'));
    for (let c = 0; c < W; c += 2) for (let rr = 0; rr < H; rr += 2) g[rr][c] = '#';
    bars.forEach((b, i) => {
      for (let t = 0; t < b.len; t++) {
        const c = b.c0 + (b.horiz ? t : 0), rr = b.r0 + (b.horiz ? 0 : t);
        g[rr][c] = i === top.i ? 'G' : String.fromCharCode(97 + (i % 26));
      }
    });
    console.log('\n开局（G = 主道，小写 = 其它长条，# = 石墩）：');
    console.log(g.map((row, i) => String(i).padStart(2) + ' ' + row.join('')).join('\n'));
    console.log('目标脚印：' + top.cells.map(q => '(' + q[0] + ',' + q[1] + ')').join(' '));
  }
  if (has('--dry')) return;

  const lv = toLevel(bars, top.i, top.cells);
  const no = String(argOf('--no', '33')).padStart(2, '0');
  const name = argOf('--name', '阡陌交通');
  const set = argOf('--set', '待分类');
  const file = argOf('--file', no + '_' + name.replace(/\s+/g, '') + '.json');
  const note = argOf('--note',
    '13×13 的石墩点阵（偶数行列的交叉点是固定石墩），走廊只有一格宽；长条只能整根平移，' +
    '要挪动一根，它要走的那条走廊、以及被它挡住的横向走廊都得先让开。' +
    '目标是把金色的「主道」挪到盘面另一头的同一条走廊上 —— 最短 ' + top.d + ' 步。');
  lv.note = note;
  const rec = {
    set, id: set + '-' + no, name, origin: '石墩点阵 + 长条',
    lvKey: null, note, tip: '长条走廊 · ' + W + '×' + H, source: 'gen-lane',
    level: lv, meta: null, solution: null
  };
  const dir = set === '待分类' ? path.join(__dirname, '..', 'levels') : path.join(__dirname, '..', 'levels', set);
  const dest = path.join(dir, file);
  fs.writeFileSync(dest, LIO.recText(rec), 'utf8');
  console.log('\n写入 ' + dest);
  console.log('下一步：node tools/recompute.js --file ' + path.relative(path.join(__dirname, '..'), dest).replace(/\\/g, '/'));
  console.log('然后：  node tools/build-levelpacks.js');
}

if (require.main === module) main();
module.exports = { packBars, toLevel, deepest, checkLayout, rng, W, H, isPillar };
