/* 双向搜索：正向从起点、反向从"构造的目标态"同时扩展。
 *
 * 适用：目标只约束指定块到位，其余块自由 ⇒ 可以显式构造一个目标态作为反向种子。
 * 03「哼哼叨叨李婉妈妈」正是这种结构（已用 K.isGoal 验证构造种子合法）。
 *
 * 为什么能削减：这类关 h 近似常数，单项搜索退化成宽 BFS（03 实测 45 秒探索 158 万状态、
 * 深度才 36）；双向各扩一半深度，宽度按深度指数增长时收益极大。
 *
 *   node tools/solve-bidir2.cjs <关卡.json> [--timeout 120] [--seed 构造种子数]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const io = require('./levelio.js');

const clone = s => s.map(p => ({ x: p.x, y: p.y, ori: p.ori }));
const keyOf = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');

/** 构造一个满足目标的状态：把有目标的块放到目标位，被挤占的其它块挪到就近空位。 */
function buildSeeds(raw, L, start, goals) {
  const placed = [];
  for (const g of goals) {
    const c = K.goalNorm(L, g);
    if (!c || c.kind !== 'place') continue;
    const i = c.pieces[0];
    let x0 = Infinity, y0 = Infinity;
    for (const [x, y] of c.spots[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); }
    placed.push({ i, x: x0, y: y0 });
  }
  if (!placed.length) return [];

  const s = clone(start);
  const isPlaced = new Set(placed.map(p => p.i));
  for (const p of placed) s[p.i] = { x: p.x, y: p.y, ori: 0 };

  // 收集重叠：把不动的"挤占块"挪到最近的空位（只做种子，不要求路径合法）
  const occ = () => {
    const g = new Int16Array(L.w * L.h).fill(-1);
    for (let i = 0; i < s.length; i++) for (const [x, y] of K.pieceCells(L, s, i)) {
      const k = y * L.w + x;
      if (k >= 0 && k < g.length) g[k] = g[k] === -1 ? i : -2;   // -2 = 冲突
    }
    return g;
  };
  const mover = [];
  for (let i = 0; i < s.length; i++) if (!isPlaced.has(i)) mover.push(i);
  // 按面积从大到小安置，先放大的更容易成功
  mover.sort((a, b) => L.pieces[b].oris[0].cells.length - L.pieces[a].oris[0].cells.length);
  for (const i of mover) {
    const g = occ();
    let clash = false;
    for (const [x, y] of K.pieceCells(L, s, i)) {
      const k = y * L.w + x;
      if (k < 0 || k >= g.length || g[k] === -2) { clash = true; break; }
      // 与已放好的目标块冲突
      const o = g[k];
      if (o >= 0 && o !== i && isPlaced.has(o)) { clash = true; break; }
    }
    if (!clash) continue;
    // 找一个能放下它的空位
    let found = null;
    for (let y = 0; y <= L.h - 1 && !found; y++) {
      for (let x = 0; x <= L.w - 1 && !found; x++) {
        const ox = s[i].x, oy = s[i].y;
        s[i] = { x, y, ori: s[i].ori };
        const cells = K.pieceCells(L, s, i);
        let ok = cells.every(([cx, cy]) => cx >= 0 && cy >= 0 && cx < L.w && cy < L.h && g[cy * L.w + cx] < 0);
        if (ok) found = { x, y };
        s[i] = { x: ox, y: oy, ori: s[i].ori };
      }
    }
    if (found) s[i] = { x: found.x, y: found.y, ori: s[i].ori };
  }
  // 校验：无重叠且达标
  const seen = new Set();
  for (let i = 0; i < s.length; i++) for (const [x, y] of K.pieceCells(L, s, i)) {
    const k = y * L.w + x;
    if (k < 0 || k >= L.w * L.h || seen.has(k)) return [];
    seen.add(k);
  }
  return K.isGoal(L, s, goals) ? [s] : [];
}

function solve(raw, opts) {
  const L = K.parse(raw), start = K.initialState(raw), goals = raw.goals;
  const deadline = Date.now() + (opts.timeoutMs || 60000);
  if (K.isGoal(L, start, goals)) return { ok: true, moves: [], note: 'already-goal' };

  const seeds = buildSeeds(raw, L, start, goals);
  if (!seeds.length) return { ok: false, reason: 'no-seed' };

  // 正向：key → {parent, mv}
  const fwd = new Map([[keyOf(start), { parent: null, mv: null, s: start }]]);
  const fq = [keyOf(start)];
  // 反向：从每个种子出发
  const back = new Map();
  const bq = [];
  for (const sd of seeds) { const k = keyOf(sd); back.set(k, { parent: null, mv: null, s: sd }); bq.push(k); }

  let meet = null;
  let fh = 0, bh = 0;
  const pathOf = (map, k) => {
    const out = [];
    let cur = k;
    while (map.get(cur) && map.get(cur).parent != null) {
      out.push(map.get(cur).mv);
      cur = map.get(cur).parent;
    }
    return out.reverse();
  };
  const pathBack = (map, k) => {
    const out = [];
    let cur = k;
    while (map.get(cur) && map.get(cur).parent != null) {
      out.push(map.get(cur).mv);
      cur = map.get(cur).parent;
    }
    return out;
  };

  while ((fh < fq.length || bh < bq.length) && Date.now() < deadline) {
    // 每次扩较小的一侧
    const growF = (fq.length - fh) <= (bq.length - bh);
    if (growF) {
      const k = fq[fh++], node = fwd.get(k);
      for (const mv of K.moves(L, node.s)) {
        const ns = K.apply(node.s, mv), nk = keyOf(ns);
        if (fwd.has(nk)) continue;
        fwd.set(nk, { parent: k, mv, s: ns });
        if (back.has(nk)) { meet = { k: nk }; break; }
        fq.push(nk);
      }
    } else {
      const k = bq[bh++], node = back.get(k);
      for (const mv of K.moves(L, node.s)) {
        const ns = K.apply(node.s, mv), nk = keyOf(ns);
        if (back.has(nk)) continue;
        back.set(nk, { parent: k, mv, s: ns });
        if (fwd.has(nk)) { meet = { k: nk }; break; }
        bq.push(nk);
      }
    }
    if (meet) break;
    if (fq.length + bq.length > (opts.maxStates || 3000000)) break;
  }

  if (!meet) return { ok: false, reason: Date.now() >= deadline ? 'timeout' : 'limit', fwd: fq.length, back: bq.length };

  const pre = pathOf(fwd, meet.k);
  // 反向路径要反着接：从 meet 沿 parent 走到种子，再把每步反向
  const backPath = [];
  let cur = meet.k;
  while (back.get(cur) && back.get(cur).parent != null) {
    const node = back.get(cur);
    // node.mv 是从 parent 到 cur 的走法；反向需要逆走法
    backPath.push(inverse(node.mv));
    cur = node.parent;
  }
  const moves = pre.concat(backPath);
  return { ok: true, moves, fwd: fq.length, back: bq.length };
}

/** 走法求逆（推链要反转 chain 并以原链尾为发起块） */
function inverse(mv) {
  if (mv.t === 'm') return { i: mv.i, t: 'm', dx: -mv.dx, dy: -mv.dy };
  if (mv.t === 'p') {
    const chain = (mv.chain || [mv.i]).slice().reverse();
    return { i: chain[0], t: 'p', dx: -mv.dx, dy: -mv.dy, chain };
  }
  return null;
}

function verify(raw, start, moves) {
  const L = K.parse(raw);
  let s = clone(start);
  for (let k = 0; k < moves.length; k++) {
    const mv = moves[k];
    const got = K.moves(L, s).find(q => q.i === mv.i && q.t === mv.t && q.dx === mv.dx && q.dy === mv.dy);
    if (!got) return { ok: false, at: k, mv };
    s = K.apply(s, got);
  }
  return { ok: K.isGoal(L, s, raw.goals) };
}

function main() {
  const args = process.argv.slice(2), file = args[0];
  const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  if (!file) throw Error('用法: node tools/solve-bidir2.cjs <关卡.json>');
  const rec = io.read(file), raw = SH.resolve(rec.level || rec);
  const start = K.initialState(raw);
  const t0 = Date.now();
  const out = solve(raw, { timeoutMs: (+arg('timeout', 60)) * 1000, maxStates: +arg('maxstates', 3000000) });
  const ms = Date.now() - t0;
  if (!out.ok) { console.log(JSON.stringify({ ok: false, ...out, ms })); process.exitCode = 1; return; }
  const chk = verify(raw, start, out.moves);
  console.log(JSON.stringify({ ok: chk.ok, steps: out.moves.length, hands: K.mergeMoves(out.moves).length, fwd: out.fwd, back: out.back, ms, replayAt: chk.at }));
  if (!chk.ok) process.exitCode = 1;
  else if (arg('out', null)) fs.writeFileSync(arg('out'), JSON.stringify({ solver: 'bidir-constructed', optimal: false, steps: out.moves.length, hands: K.mergeMoves(out.moves).length, moves: out.moves }, null, 1) + '\n');
}

if (require.main === module) main();
module.exports = { solve, verify, buildSeeds };
