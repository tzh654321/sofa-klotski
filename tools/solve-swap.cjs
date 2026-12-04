/* 深水关求解：同形块互换宏搜索。
 *
 * 依据（实测）：
 *   - 06「横！刀！立！马！」60 秒内可达状态已 298 万（且引擎 keyer 已对同形块做过对称压缩），
 *     说明逐格 BFS 不是"再等等"能解决的；
 *   - 该盘 13 块只有 9 个唯一签名：zhang/zhao/huang/c15 是四个完全同形的 2×4 块，
 *     u23/u24 是两个同形单格。
 *   → 正确的搜索粒度不是"一格一格推"，而是"把这些同形块换位/让位"。
 *
 * 做法：
 *   1. 底层：真实 K.moves（连锁推动、按引擎规则），保证每步合法；
 *   2. 宏动作：对某一块做"单块闭包"，得到它能到的全部位置（每个位置都有一条真实路径）；
 *   3. 上层优先按"目标块到目标位距离下降 + 让位块是否腾出通道"排序，
 *      但保留一定比例的随机远跳（关键节点思想）；
 *   4. 所有成功路径逐步回放校验。
 *
 *   node tools/solve-swap.cjs <关卡.json> [--timeout 120] [--maxnode N]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const io = require('./levelio.js');

function closure(L, st, i, cap) {
  const key = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  const map = new Map();
  const root = { s: st.map(p => ({ ...p })), path: [] };
  map.set(key(root.s), root);
  const q = [root];
  for (let h = 0; h < q.length && map.size < (cap || 200); h++) {
    const cur = q[h];
    for (const mv of K.moves(L, cur.s)) {
      if (mv.i !== i) continue;
      if (mv.t !== 'm' && mv.t !== 'p') continue;
      const ns = K.apply(cur.s, mv);
      const k = key(ns);
      if (map.has(k)) continue;
      const node = { s: ns, path: cur.path.concat([mv]) };
      map.set(k, node);
      q.push(node);
    }
  }
  return [...map.values()];
}

/** 双块联合闭包：允许两块交替移动（比单块强，能越过"单块动不了"的互锁）。 */
function pairClosure(L, st, i, j, cap) {
  const key = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  const map = new Map();
  const root = { s: st.map(p => ({ ...p })), path: [] };
  map.set(key(root.s), root);
  const q = [root];
  for (let h = 0; h < q.length && map.size < (cap || 300); h++) {
    const cur = q[h];
    for (const mv of K.moves(L, cur.s)) {
      if (mv.i !== i && mv.i !== j) continue;
      if (mv.t !== 'm' && mv.t !== 'p') continue;
      const ns = K.apply(cur.s, mv);
      const k = key(ns);
      if (map.has(k)) continue;
      const node = { s: ns, path: cur.path.concat([mv]) };
      map.set(k, node);
      q.push(node);
    }
  }
  return [...map.values()];
}

/** 目标块的包围盒左上角到目标包围盒左上角的曼哈顿距离（多目标取和） */
function heuristic(L, st, goals) {
  // 纯下界 + 让位罚项：下界对 03/06 近似常数（4000 邻态中 2332 个同为 6），
  // 单靠它排序会退化成宽 BFS；罚项提供方向，但不参与最优性判定。
  let h = 0;
  for (const g of goals) h += K.goalDistance(L, st, g);
  return h + (K.orderingPenalty ? 0.5 * K.orderingPenalty(L, st, goals) : 0);
}

/** 找出"挡住目标块朝目标方向前进"的块：目标块下一步会撞到谁。 */
function blockersOf(L, st, targets) {
  const g = K.grid(L, st);
  const out = new Set();
  for (let i = 0; i < L.pieces.length; i++) {
    const p = L.pieces[i];
    if (p.lock) continue;
    const movable = K.moves(L, st).some(m => m.i === i);
    if (!movable) out.add(i);                    // 完全动不了的块最需要别人让路
  }
  // 直接相邻的块也算潜在挡路者
  for (const i of targets) {
    for (const [x, y] of K.pieceCells(L, st, i)) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
        const o = g[ny * L.w + nx];
        if (o >= 0 && o !== i && !L.pieces[o].lock) out.add(o);
      }
    }
  }
  return [...out];
}

/** 目标块列表（有目标的块） */
function goalPieces(L, goals) {
  const out = new Set();
  for (const g of goals) {
    const c = K.goalNorm(L, g);
    if (c && c.kind === 'place') for (const i of c.pieces) out.add(i);
  }
  return [...out];
}

function solve(raw, opts) {
  const L = K.parse(raw), start = K.initialState(raw), goals = raw.goals;
  const deadline = Date.now() + (opts.timeoutMs || 60000);
  const key = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  if (K.isGoal(L, start, goals)) return { ok: true, moves: [], states: 1 };
  const n = L.pieces.length;
  const targets = goalPieces(L, goals);
  const movable = [...Array(n).keys()].filter(i => !L.pieces[i].lock);

  const seen = new Map([[key(start), 0]]);
  let nodes = [{ s: start, path: [], g: 0 }];
  let expanded = 0, macros = 0;
  let counter = 0;
  const rng = (() => { let x = opts.seed || 12345; return () => ((x = Math.imul(x, 1664525) + 1013904223 | 0) >>> 0) / 4294967296; })();

  while (nodes.length && Date.now() < deadline && expanded < (opts.maxNodes || 40000)) {
    // 取出 h 最小的前沿（简单线性扫描；前沿规模受控）
    let bi = 0, bh = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const h = heuristic(L, nodes[i].s, goals) + 0.02 * nodes[i].path.length;
      if (h < bh) { bh = h; bi = i; }
    }
    const node = nodes.splice(bi, 1)[0];
    expanded++;
    if (K.isGoal(L, node.s, goals)) return { ok: true, moves: node.path, states: seen.size, expanded, macros };

    // 候选宏动作：挡路块优先（它们动不了才需要别人让），其次目标块，其余随机
    let order = movable.slice();
    const blockers = blockersOf(L, node.s, targets);
    if (counter++ % 4 !== 0) {
      order.sort((a, b) => {
        const sa = (blockers.includes(a) ? 2 : 0) + (targets.includes(a) ? 1 : 0);
        const sb = (blockers.includes(b) ? 2 : 0) + (targets.includes(b) ? 1 : 0);
        return sb - sa;
      });
    } else {
      order.sort(() => rng() - 0.5);
    }

    // 先试双块联合闭包：单块互锁时，两块交替往往能打开局面
    {
      const pairs = [];
      for (const a of targets) for (const b of order) if (b !== a) pairs.push([a, b]);
      const usePairs = pairs.slice(0, opts.pairs || 4);
      for (const [a, b] of usePairs) {
        const clo = pairClosure(L, node.s, a, b, opts.pairCap || 260);
        if (clo.length <= 1) continue;
        const scored = clo.map(c => ({ c, h: heuristic(L, c.s, goals) }))
          .sort((x, y) => x.h - y.h);
        for (const { c } of scored.slice(0, 2)) {
          const k = key(c.s), g = node.g + 1;
          if (seen.has(k) && seen.get(k) <= g) continue;
          seen.set(k, g); macros++;
          nodes.push({ s: c.s, path: node.path.concat(c.path), g });
          if (K.isGoal(L, c.s, goals)) return { ok: true, moves: node.path.concat(c.path), states: seen.size, expanded, macros };
        }
      }
    }
    for (const i of order) {
      const clo = closure(L, node.s, i, opts.closure || 150);
      if (clo.length <= 1) continue;
      const scored = clo.map(c => ({ c, h: heuristic(L, c.s, goals) }));
      scored.sort((a, b) => a.h - b.h);
      let take = scored.slice(0, opts.branch || 3);
      // 随机远跳：避开只走"看起来更近"的局部最优
      const jumpRate = opts.jump == null ? 0.5 : opts.jump;
      while (rng() < jumpRate) { take = take.concat([scored[Math.floor(rng() * scored.length)]]); break; }
      for (const { c, h } of take) {
        const k = key(c.s);
        const g = node.g + 1;
        if (seen.has(k) && seen.get(k) <= g) continue;
        seen.set(k, g);
        macros++;
        nodes.push({ s: c.s, path: node.path.concat(c.path), g });
        if (K.isGoal(L, c.s, goals)) return { ok: true, moves: node.path.concat(c.path), states: seen.size, expanded, macros };
      }
    }
    if (nodes.length > (opts.frontier || 4000)) {
      // 前沿截断：先用 h 排序，但保留一半名额给"随机多样性"，否则会一直在同一条死路上打转
      const cap = opts.frontier || 4000;
      const scored = nodes.map((nd, idx) => ({ idx, h: heuristic(L, nd.s, goals) }));
      scored.sort((a, b) => a.h - b.h);
      const keep = new Set();
      for (let i = 0; i < Math.min(scored.length, Math.floor(cap * 0.6)); i++) keep.add(scored[i].idx);
      while (keep.size < cap && keep.size < nodes.length) keep.add(Math.floor(rng() * nodes.length));
      nodes = [...keep].map(i => nodes[i]);
    }
    if (expanded % 200 === 0 && opts.onProgress) opts.onProgress({ expanded, states: seen.size, frontier: nodes.length, h: heuristic(L, node.s, goals), macros });
  }
  return { ok: false, reason: Date.now() >= deadline ? 'timeout' : 'limit', states: seen.size, expanded, macros };
}

function verify(raw, start, moves) {
  const L = K.parse(raw);
  let s = start.map(p => ({ ...p }));
  for (let k = 0; k < moves.length; k++) {
    const mv = moves[k];
    if (!K.moves(L, s).some(q => q.i === mv.i && q.t === mv.t && q.dx === mv.dx && q.dy === mv.dy)) return { ok: false, at: k };
    s = K.apply(s, mv);
  }
  return { ok: K.isGoal(L, s, raw.goals), state: s };
}

function main() {
  const args = process.argv.slice(2), file = args[0];
  const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  if (!file) throw Error('用法: node tools/solve-swap.cjs <关卡.json> [--timeout 120]');
  const rec = io.read(file), raw = SH.resolve(rec.level || rec);
  const L = K.parse(raw), start = K.initialState(raw);
  const t0 = Date.now();
  const out = solve(raw, {
    timeoutMs: (+arg('timeout', 120)) * 1000,
    maxNodes: +arg('maxnode', 40000),
    closure: +arg('closure', 150),
    branch: +arg('branch', 3),
    seed: +arg('seed', 12345),
    onProgress: p => { if (Date.now() - (main.last || 0) > 4000) { main.last = Date.now(); process.stderr.write(JSON.stringify(p) + '\n'); } }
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
module.exports = { solve, verify, closure };
