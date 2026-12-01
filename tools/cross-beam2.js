/* 十字阵的加强束搜索：在 h 里加入「c1 当前可动方向数」，比纯曼哈顿距离更能引导。
 *
 *   纯 h = |dx|+|dy| 的问题：它不知道「往前一步要先让路」，会把大量宽度花在
 *   c1 被彻底卡住的局面上。加上可动性惩罚后，同样宽度明显更容易抓到解。
 */
const { W, H, CELLS, ENTER, DIRS, DELTA, GX, GY, occupancy, moves, canMove, chain, keyOf } = require('./cross-engine.js');

function rng(s) {
  let a = (s >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mobility(occ, pos, ci) {
  let c = 0;
  const x = pos[2 * ci], y = pos[2 * ci + 1];
  for (const d of DIRS) if (canMove(occ, ci, d, x, y) || chain(occ, ci, d, pos)) c++;
  return c;
}

/** 束搜索 v2。heuristic = 曼哈顿 + wMob*(4-可动方向) + wLag*(进度回退) */
function beam2(pieces, { width = 120, MAXD = 1200, seed = 11, wMob = 9, noise = 0.35 } = {}) {
  const n = pieces.length, ci = pieces.findIndex(p => p.id === 'c1');
  if (ci < 0) return { ok: false, why: 'no c1' };
  const occ = new Int16Array(W * H).fill(-1);
  const start = Int8Array.from(pieces.flatMap(p => [p.x, p.y]));
  if (start[2 * ci] === GX && start[2 * ci + 1] === GY) return { ok: true, depth: 0, path: [], states: 1 };
  const rnd = rng(seed);
  const pathOf = node => { const out = []; let c = node; while (c && c.mv) { out.push(c.mv); c = c.par; } return out.reverse(); };
  let layer = [{ s: start, par: null, mv: null }], total = 1;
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
        if (ns[2 * ci] === GX && ns[2 * ci + 1] === GY) {
          const nn = { s: ns, par: node, mv: { chain: ch, d: dir } };
          return { ok: true, depth: d, states: total + cand.length, path: pathOf(nn), ids: pieces.map(p => p.id) };
        }
        cand.push({ s: ns, par: node, mv: { chain: ch, d: dir } });
      }
    }
    total += cand.length;
    if (!cand.length) return { ok: false, states: total, dead: true };
    for (const c of cand) {
      occupancy(occ, c.s, n);
      const h = Math.abs(c.s[2 * ci] - GX) + Math.abs(c.s[2 * ci + 1] - GY) + wMob * (4 - mobility(occ, c.s, ci));
      c.h = h; c.j = rnd();
    }
    cand.sort((a, b) => a.h - b.h || a.j - b.j);
    const keep = cand.slice(0, width);
    const pool = cand.slice(width, width * 10);
    for (let k = 0; k < Math.min((width * noise) | 0, pool.length); k++) keep.push(pool[(rnd() * pool.length) | 0]);
    layer = keep;
  }
  return { ok: false, states: total };
}

module.exports = { beam2, mobility };
