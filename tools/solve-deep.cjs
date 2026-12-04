/* 深水关求解：分层宏动作搜索（lane-clearance macros）。
 *
 * 动机（来自 03/06 的实测）：
 *   - 引擎 heuristic 对这类关初始只有 6 左右，且整条依赖链是"要先搬走一串挡块"，
 *     静态距离完全无法表达；加权 A* 跑 20 万节点仍在原地。
 *   - 但这类盘面有个共同结构：目标块被一条"一维受限通道"卡住，要让开通道，
 *     只能把通道里/旁的块沿各自的可行方向推开。
 *
 * 做法：
 *   1. 底层仍然是真实 K.moves（连锁推动、旋转都照引擎规则）；
 *   2. 上层用"单块闭包"做宏动作：从当前局面出发，只沿同一块的一系列合法走法，
 *      求出它所有可达位置（每步都真实合法），把"这条宏动作"当作一步；
 *   3. 宏动作按"该块到目标位的距离下降"排序做最佳优先，同时保留随机远跳；
 *   4. 任何成功路径都逐步用 K.moves 回放校验，绝不接受跨过非法状态的捷径。
 *
 *   node tools/solve-deep.cjs <关卡.json> [--timeout 秒] [--out file]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const io = require('./levelio.js');

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** 单块闭包：只动第 i 块（沿途可推别人），返回所有可达状态与路径 */
function pieceClosure(L, st, i, cap) {
  const key = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  const out = new Map();
  const start = { s: st.map(p => ({ ...p })), path: [] };
  out.set(key(start.s), start);
  const q = [start];
  for (let h = 0; h < q.length && out.size < (cap || 400); h++) {
    const cur = q[h];
    for (const mv of K.moves(L, cur.s)) {
      if (mv.i !== i) continue;
      if (mv.t !== 'm' && mv.t !== 'p') continue;
      const ns = K.apply(cur.s, mv);
      const k = key(ns);
      if (out.has(k)) continue;
      const node = { s: ns, path: cur.path.concat([mv]) };
      out.set(k, node);
      q.push(node);
    }
  }
  return [...out.values()];
}

function goalDist(L, st, goals, i) {
  // 第 i 块到它自己目标的包围盒曼哈顿距离；没有目标返回 0
  for (const g of goals) {
    const c = K.goalNorm(L, g);
    if (!c || c.kind !== 'place' || !c.pieces.includes(i)) continue;
    const cur = K.pieceCells(L, st, i);
    const box = cs => {
      let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
      for (const [x, y] of cs) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return [x0, y0, x1, y1];
    };
    const a = box(cur);
    let best = Infinity;
    for (const sp of c.spots) {
      const b = box(sp);
      const d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
      if (d < best) best = d;
    }
    return best === Infinity ? 0 : best;
  }
  return 0;
}

function totalDist(L, st, goals) {
  let h = 0;
  for (const g of goals) h += K.goalDistance(L, st, g);
  return h;
}

function solve(raw, opts) {
  const L = K.parse(raw), start = K.initialState(raw), goals = raw.goals;
  const deadline = Date.now() + (opts.timeoutMs || 60000);
  const n = L.pieces.length;
  const key = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  if (K.isGoal(L, start, goals)) return { ok: true, moves: [], states: 1 };

  const seen = new Map([[key(start), 0]]);
  const nodes = [{ s: start, path: [], g: 0, h: totalDist(L, start, goals) }];
  const heap = [[nodes[0].h, 0]];
  let expanded = 0, macros = 0;
  const push = (node) => {
    const id = nodes.length;
    nodes.push(node);
    heap.push([node.g + (opts.weight || 3) * node.h, id]);
    // 简易下滤：保持最小堆
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]]; k = p;
    }
    return id;
  };
  const pop = () => {
    if (!heap.length) return -1;
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top[1];
  };

  let guard = 0;
  while (heap.length && Date.now() < deadline && expanded < (opts.maxNodes || 200000)) {
    const id = pop();
    if (id < 0) break;
    const node = nodes[id];
    expanded++;
    if (K.isGoal(L, node.s, goals)) return { ok: true, moves: node.path, states: seen.size, expanded, macros };
    // 对每块做一次宏动作（单块闭包），取"离目标更近/更远"的若干代表状态
    const order = [...Array(n).keys()].filter(i => !L.pieces[i].lock);
    if (++guard % 3 === 0) order.reverse();
    for (const i of order) {
      const clo = pieceClosure(L, node.s, i, opts.closureCap || 120);
      const scored = clo.map(c => ({ c, h: totalDist(L, c.s, goals), d: goalDist(L, node.s, goals, i) - goalDist(L, c.s, goals, i) }))
        .sort((a, b) => b.d - a.d || a.h - b.h);
      const take = scored.slice(0, opts.branch || 2);
      // 也留一个随机远跳到清单末尾，避免只走"看起来更近"的方向
      if (scored.length > take.length && expanded % 5 === 0) take.push(scored[Math.floor(Math.random() * scored.length)]);
      for (const { c, h } of take) {
        const k = key(c.s);
        if (seen.has(k) && seen.get(k) <= node.g + 1) continue;
        seen.set(k, node.g + 1);
        macros++;
        push({ s: c.s, path: node.path.concat(c.path), g: node.g + 1, h });
        if (K.isGoal(L, c.s, goals)) return { ok: true, moves: node.path.concat(c.path), states: seen.size, expanded, macros };
      }
    }
    if (expanded % 500 === 0) {
      const t = totalDist(L, node.s, goals);
      if (opts.onProgress) opts.onProgress({ expanded, states: seen.size, h: t, macros });
    }
  }
  return { ok: false, reason: Date.now() >= deadline ? 'timeout' : 'limit', states: seen.size, expanded, macros };
}

function verify(raw, start, moves) {
  const L = K.parse(raw);
  let s = start.map(p => ({ ...p }));
  for (let k = 0; k < moves.length; k++) {
    const mv = moves[k];
    if (!K.moves(L, s).some(q => q.i === mv.i && q.t === mv.t && (q.dx === mv.dx && q.dy === mv.dy))) return { ok: false, at: k };
    s = K.apply(s, mv);
  }
  return { ok: K.isGoal(L, s, raw.goals), state: s };
}

function main() {
  const args = process.argv.slice(2);
  const file = args[0];
  const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  if (!file) throw Error('用法: node tools/solve-deep.cjs <关卡.json> [--timeout 120]');
  const rec = io.read(file), raw = SH.resolve(rec.level || rec);
  const L = K.parse(raw), start = K.initialState(raw);
  const t0 = Date.now();
  const out = solve(raw, {
    timeoutMs: (+arg('timeout', 120)) * 1000,
    maxNodes: +arg('maxnode', 200000),
    closureCap: +arg('closure', 120),
    branch: +arg('branch', 2),
    weight: +arg('weight', 3),
    onProgress: p => { if (Date.now() - (main.last || 0) > 5000) { main.last = Date.now(); process.stderr.write(JSON.stringify(p) + '\n'); } }
  });
  const ms = Date.now() - t0;
  if (!out.ok) { console.log(JSON.stringify({ ok: false, ...out, ms })); process.exitCode = 1; return; }
  const chk = verify(raw, start, out.moves);
  const result = { ok: chk.ok, steps: out.moves.length, hands: K.mergeMoves(out.moves).length, states: out.states, expanded: out.expanded, macros: out.macros, ms, moves: out.moves };
  console.log(JSON.stringify({ ...result, moves: out.moves.length }));
  if (!chk.ok) { console.error('回放失败 at ' + chk.at); process.exitCode = 1; return; }
  if (arg('out', null)) fs.writeFileSync(arg('out'), JSON.stringify(result, null, 1) + '\n');
}

if (require.main === module) main();
module.exports = { solve, verify, pieceClosure };
