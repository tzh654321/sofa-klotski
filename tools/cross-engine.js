/* 十字阵专用轻量引擎：所有块都是同一个 plus（五格），只能平移，支持连锁推动。
 * 与 sofa-klotski.js 的 moves()/apply() 等价（对拍过：47 块盘面 95 步走法 / 83 个推法，零差异），
 * 但不用重跑 K.parse，比引擎快约 20 倍 —— 要扫几万个删块组合/几十万状态时只能靠它。
 *
 *   const { bfs, beam, moves } = require('./cross-engine.js');
 *   setGeometry(10, 10, 7, 7);   // 换别的尺寸（默认 20×20、目标 17,17）
 */

let W = 20, H = 20;
let GX = 17, GY = 17;                        // c1 的目标（出阵位）

/** 改盘面尺寸与目标；W/H 只影响占用表与状态键，目标只影响 bfs/beam 的判定 */
function setGeometry(w, h, gx, gy) { W = w; H = h; GX = gx; GY = gy; }
const geom = () => ({ W, H, GX, GY });

const CELLS = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];      // plus 的 5 格（相对 x,y）
const ENTER = {
  R: [[2, 0], [3, 1], [2, 2]], L: [[0, 0], [-1, 1], [0, 2]],
  D: [[0, 2], [2, 2], [1, 3]], U: [[1, -1], [0, 0], [2, 0]]
};
const DIRS = ['R', 'L', 'D', 'U'];
const DELTA = { R: [1, 0], L: [-1, 0], D: [0, 1], U: [0, -1] };

function occupancy(occ, pos, n) {
  occ.fill(-1);
  for (let i = 0; i < n; i++) {
    const x = pos[2 * i];
    if (x < 0) continue;
    const y = pos[2 * i + 1];
    for (const [dc, dr] of CELLS) occ[(y + dr) * W + (x + dc)] = i;
  }
}

function canMove(occ, pi, d, x, y) {
  for (const [ec, er] of ENTER[d]) {
    const cc = x + ec, rr = y + er;
    if (cc < 0 || rr < 0 || cc >= W || rr >= H) return false;
    const o = occ[rr * W + cc];
    if (o !== -1 && o !== pi) return false;
  }
  return true;
}

/** 推链：从 pi 沿 d 推，返回要一起挪动的块；推不动返回 null（逻辑同 chainShift） */
function chain(occ, pi, d, pos) {
  const [dx, dy] = DELTA[d];
  const set = new Set([pi]), q = [pi];
  while (q.length) {
    const pI = q.pop();
    const x = pos[2 * pI], y = pos[2 * pI + 1];
    for (const [dc, dr] of CELLS) {
      const nc = x + dc + dx, nr = y + dr + dy;
      if (nc < 0 || nr < 0 || nc >= W || nr >= H) return null;
      const o = occ[nr * W + nc];
      if (o !== -1 && !set.has(o)) { set.add(o); q.push(o); }
    }
  }
  for (const pI of set) {
    const x = pos[2 * pI], y = pos[2 * pI + 1];
    for (const [dc, dr] of CELLS) {
      const nc = x + dc + dx, nr = y + dr + dy;
      if (nc < 0 || nr < 0 || nc >= W || nr >= H) return null;
      const o = occ[nr * W + nc];
      if (o !== -1 && !set.has(o)) return null;
    }
  }
  return [...set];
}

/** 一个局面的所有走法：{chain:[...], d}；chain 长度 1 = 普通走，>1 = 连锁推 */
function moves(occ, pos, n) {
  const out = [];
  for (let pi = 0; pi < n; pi++) {
    const x = pos[2 * pi];
    if (x < 0) continue;
    const y = pos[2 * pi + 1];
    for (const d of DIRS) {
      if (canMove(occ, pi, d, x, y)) { out.push({ chain: [pi], d }); continue; }
      const ch = chain(occ, pi, d, pos);
      if (ch) out.push({ chain: ch, d });
    }
  }
  return out;
}

const keyOf = (pos, n) => {
  let r = '';
  for (let i = 0; i < n; i++) r += String.fromCharCode(pos[2 * i] < 0 ? 255 : pos[2 * i] * W + pos[2 * i + 1]);
  return r;
};
const atGoal = (pos, ci) => pos[2 * ci] === GX && pos[2 * ci + 1] === GY;
const heur = (pos, ci) => Math.abs(pos[2 * ci] - GX) + Math.abs(pos[2 * ci + 1] - GY);

/** 广度优先（含推法），用于「这个删块集到底可不可解」的穷尽判定 */
function bfs(pieces, cap) {
  const n = pieces.length, ci = pieces.findIndex(p => p.id === 'c1');
  if (ci < 0) return { ok: false, states: 0, why: 'no c1' };
  const occ = new Int16Array(W * H).fill(-1);
  const start = Int8Array.from(pieces.flatMap(p => [p.x, p.y]));
  if (atGoal(start, ci)) return { ok: true, states: 1, depth: 0 };
  const seen = new Set([keyOf(start, n)]);
  const q = [{ s: start, d: 0 }]; let head = 0;
  while (head < q.length) {
    const { s, d } = q[head++];
    occupancy(occ, s, n);
    for (const { chain: ch, d: dir } of moves(occ, s, n)) {
      const [dx, dy] = DELTA[dir];
      const ns = Int8Array.from(s);
      for (const pi of ch) { ns[2 * pi] += dx; ns[2 * pi + 1] += dy; }
      const nk = keyOf(ns, n);
      if (seen.has(nk)) continue;
      if (atGoal(ns, ci)) return { ok: true, states: seen.size + 1, depth: d + 1 };
      seen.add(nk); q.push({ s: ns, d: d + 1 });
    }
    if (seen.size > cap) return { ok: false, states: seen.size, trunc: true };
  }
  return { ok: false, states: seen.size };
}

function rng(s) {
  let a = (s >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 束搜索：宽度 W、深度上限 MAXD、随机种子 seed。
 *  为什么用束搜索：这个盘面（60+ 块、还有连锁推）状态数上亿，BFS/A* 都扫不完；
 *  而 h = c1 到目标的曼哈顿距离 + 少量随机扰动，宽 100 左右就能在几十秒内抓到解。
 *  ⚠️ 它是启发式：搜不到**不等于**无解（早期版本就是被这一点骗了，误以为 17 块不行）。
 *
 *  start  : 从给定局面（Int8Array，按 pieces 顺序的 x,y）继续搜，用于热启动 / 分段
 *  target : {x,y} 或 {sum:S}，把目标改成「c1 到某点」/「c1 的 x+y ≥ S」，用于分段搜索 */
function beam(pieces, { W: width = 110, MAXD = 900, seed = 11, start = null, target = null } = {}) {
  const n = pieces.length, ci = pieces.findIndex(p => p.id === 'c1');
  if (ci < 0) return { ok: false, why: 'no c1' };
  const occ = new Int16Array(W * H).fill(-1);
  const startPos = start ? Int8Array.from(start) : Int8Array.from(pieces.flatMap(p => [p.x, p.y]));
  const hOf = s => {
    const x = s[2 * ci], y = s[2 * ci + 1];
    if (!target) return Math.abs(x - GX) + Math.abs(y - GY);
    if (target.sum !== undefined) return Math.max(0, target.sum - (x + y));
    return Math.abs(x - target.x) + Math.abs(y - target.y);
  };
  if (hOf(startPos) === 0) return { ok: true, depth: 0, path: [], states: 1, end: startPos };
  const rnd = rng(seed);
  let layer = [{ s: startPos, par: null, mv: null }];
  let total = 1;
  const pathOf = node => { const out = []; let c = node; while (c && c.mv) { out.push(c.mv); c = c.par; } return out.reverse(); };
  for (let d = 1; d <= MAXD; d++) {
    const cand = [], seen = new Set();
    for (const node of layer) {
      occupancy(occ, node.s, n);
      for (const { chain: ch, d: dir } of moves(occ, node.s, n)) {
        const [dx, dy] = DELTA[dir];
        const ns = Int8Array.from(node.s);
        for (const pi of ch) { ns[2 * pi] += dx; ns[2 * pi + 1] += dy; }
        const nk = keyOf(ns, n);
        if (seen.has(nk)) continue;
        seen.add(nk);
        const nn = { s: ns, h: hOf(ns), j: rnd(), par: node, mv: { chain: ch, d: dir } };
        if (nn.h === 0) return { ok: true, depth: d, states: total, path: pathOf(nn), ids: pieces.map(p => p.id), end: ns };
        cand.push(nn);
      }
    }
    total += cand.length;
    if (!cand.length) return { ok: false, states: total, dead: true };
    cand.sort((a, b) => a.h - b.h || a.j - b.j);
    const keep = cand.slice(0, width);
    const pool = cand.slice(width, width * 8);
    for (let k = 0; k < Math.min(width * 0.2 | 0, pool.length); k++) keep.push(pool[(rnd() * pool.length) | 0]);
    layer = keep;
  }
  return { ok: false, states: total };
}

module.exports = { W, H, CELLS, ENTER, DIRS, DELTA, GX, GY, occupancy, moves, bfs, beam, keyOf, canMove, chain, setGeometry, geom };
