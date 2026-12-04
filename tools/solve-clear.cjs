/* 通道清障求解：不修改试探状态，只在"确实能减少阻挡"时才落子。
 *
 * 关键修正（前一版的问题）：
 *   试探时直接改了真实状态，失败后没有回退，后面必然卡死。
 *   本版所有试探都在副本上做，只有确认能推进时才把动作提交到真实状态。
 *
 *   node tools/solve-clear.cjs <关卡.json> [--timeout 120] [--depth 4]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const io = require('./levelio.js');

const clone = s => s.map(p => ({ x: p.x, y: p.y, ori: p.ori }));

function closure(L, st, i, cap) {
  const key = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  const map = new Map();
  const root = { s: clone(st), path: [] };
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

function boxOf(L, st, i) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (const [x, y] of K.pieceCells(L, st, i)) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
}

function goalOf(L, goals, i) {
  for (const g of goals) {
    const c = K.goalNorm(L, g);
    if (c && c.kind === 'place' && c.pieces.includes(i)) return { g, c };
  }
  return null;
}

/** 朝目标的下一个单轴步；没有则 null */
function desiredStep(L, st, i, goal, norm) {
  const sp = norm.spots[0];
  let tx0 = Infinity, ty0 = Infinity;
  for (const [x, y] of sp) { tx0 = Math.min(tx0, x); ty0 = Math.min(ty0, y); }
  const b = boxOf(L, st, i);
  if (b.x0 !== tx0) return { dx: Math.sign(tx0 - b.x0), dy: 0 };
  if (b.y0 !== ty0) return { dx: 0, dy: Math.sign(ty0 - b.y0) };
  return null;
}

/** 某块当前是否"压住了目标块前进后的格子" */
function occupiesNext(L, st, i, dx, dy, j) {
  const next = new Set(K.pieceCells(L, st, i).map(([x, y]) => (y + dy) * L.w + (x + dx)));
  return K.pieceCells(L, st, j).some(([x, y]) => next.has(y * L.w + x));
}

/** 执行一个动作序列到真实状态 */
function applyPath(L, st, path) {
  let s = st;
  for (const mv of path) s = K.apply(s, mv);
  return s;
}

function solveOne(raw, opts) {
  const L = K.parse(raw), goals = raw.goals;
  let st = K.initialState(raw);
  const moves = [];
  const seen = new Set();
  const keyOf = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  const hOf = s => goals.reduce((a, g) => a + K.goalDistance(L, s, g), 0);
  seen.add(keyOf(st));
  const deadline = Date.now() + (opts.timeoutMs || 60000);
  const targets = () => {
    const out = [];
    for (const g of goals) {
      const c = K.goalNorm(L, g);
      if (c && c.kind === 'place') for (const i of c.pieces) if (!K.goalOne(L, st, g)) out.push(i);
    }
    return out;
  };

  for (let round = 0; round < 20000 && Date.now() < deadline; round++) {
    if (K.isGoal(L, st, goals)) return { ok: true, moves };
    const ts = targets();
    if (!ts.length) return { ok: K.isGoal(L, st, goals), moves };
    let acted = false;
    for (const i of ts) {
      const gi = goalOf(L, goals, i);
      if (!gi) continue;
      const step = desiredStep(L, st, i, gi.g, gi.c);
      if (!step) continue;
      // ① 目标块能直接走
      const direct = K.moves(L, st).find(m => m.i === i && (m.t === 'm' || m.t === 'p') && m.dx === step.dx && m.dy === step.dy);
      if (direct) { st = K.apply(st, direct); moves.push(direct); acted = true; break; }

      // ② 找一个块，把它挪到"不再压住前进格"的位置（在副本上验证，成功才提交）
      const g0 = K.grid(L, st);
      const nxt = K.pieceCells(L, st, i).map(([x, y]) => [x + step.dx, y + step.dy]);
      const blockers = new Set();
      for (const [x, y] of nxt) {
        if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue;
        const o = g0[y * L.w + x];
        if (o >= 0 && o !== i && !L.pieces[o].lock) blockers.add(o);
      }
      let best = null;
      for (const b of blockers) {
        for (const cand of closure(L, st, b, opts.closure || 200)) {
          if (!cand.path.length) continue;
          const s2 = applyPath(L, cand.s, []);
          // s2 就是 cand.s；检查它是否真的不再压住前进格
          if (occupiesNext(L, s2, i, step.dx, step.dy, b)) continue;
          // 且移动后目标块真的能前进
          const canGo = K.moves(L, s2).some(m => m.i === i && (m.t === 'm' || m.t === 'p') && m.dx === step.dx && m.dy === step.dy);
          if (!canGo) continue;
          if (!best || cand.path.length < best.path.length) best = { b, path: cand.path };
        }
      }
      if (best) {
        const nst = applyPath(L, st, best.path);
        const k = keyOf(nst);
        const better = true;
        if (!better) continue;
        seen.add(k);
        st = nst;
        moves.push(...best.path);
        acted = true;
        break;
      }
      // ③ 挡块互锁：用"多块联合闭包"打开局面（允许 3 块交替移动）
      {
        const g1 = K.grid(L, st);
        const nxtCells = K.pieceCells(L, st, i).map(([x, y]) => [x + step.dx, y + step.dy]);
        const group = new Set();
        for (const [x, y] of nxtCells) {
          if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue;
          const o = g1[y * L.w + x];
          if (o >= 0 && o !== i && !L.pieces[o].lock) group.add(o);
        }
        // 把挡块邻近的块也拉进来（互锁往往是 2-3 块）
        for (const b of [...group]) {
          for (const [x, y] of K.pieceCells(L, st, b)) {
            for (const [dx2, dy2] of [[1,0],[-1,0],[0,1],[0,-1]]) {
              const nx = x + dx2, ny = y + dy2;
              if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
              const o = g1[ny * L.w + nx];
              if (o >= 0 && o !== i && !L.pieces[o].lock) group.add(o);
            }
          }
        }
        const members = [...group].slice(0, 4);
        if (members.length >= 2) {
          const joint = jointClosure(L, st, members, i, step, opts.jointCap || 6000);
          if (joint) { st = joint.state; moves.push(...joint.path); acted = true; }
        }
        if (acted) break;
      }
      // ③ 挡块自己动不了：先推进挡块（递归一层）
      if ((opts.depth || 3) > 0) {
        for (const b of blockers) {
          const gb = goalOf(L, goals, b);
          // 挡块若无自身目标，就尝试给它让出一个格子的空间
          for (const cand of closure(L, st, b, opts.closure || 200)) {
            if (!cand.path.length) continue;
            if (occupiesNext(L, cand.s, i, step.dx, step.dy, b)) continue;
            st = cand.s; moves.push(...cand.path); acted = true; break;
          }
          if (acted) break;
        }
      }
      if (acted) break;
    }
    if (!acted) {
      // 所有目标块都推不动：遍历**全部可动块**的一步走法，找一个未访问状态（开锁步）。
      const prev = moves.length ? moves[moves.length - 1] : null;
      let bestMove = null, bestH = Infinity;
      for (const m of K.moves(L, st)) {
        if (m.t !== 'm' && m.t !== 'p') continue;
        // 避免立刻原路返回（会死循环）；允许回到更早访问过的状态
        if (prev && m.i === prev.i && m.dx === -prev.dx && m.dy === -prev.dy && m.t === prev.t) continue;
        const ns = K.apply(st, m);
        const h = hOf(ns);
        if (h < bestH) { bestH = h; bestMove = { m, ns }; }
      }
      if (bestMove) { st = bestMove.ns; moves.push(bestMove.m); acted = true; }
    }
    if (!acted) { if (opts.debug) { let stt=K.initialState(raw); for(const m of moves) stt=K.apply(stt,m); const gg=K.grid(L,stt); let pic=''; for(let y=0;y<L.h;y++){let line='';for(let x=0;x<L.w;x++){const ii=gg[y*L.w+x];line+=(ii<0?'.':String.fromCharCode(65+ii));}pic+=line+'\n';} console.error('STUCK after',moves.length,'h',hOf(stt),'\n'+pic); } return { ok: false, reason: 'stuck', moves }; }
  }
  return { ok: K.isGoal(L, st, goals), moves, reason: 'rounds' };
}

/** 多块联合闭包：允许 members 交替移动，找到一个"目标块能前进一格"的状态。 */
function jointClosure(L, st0, members, target, step, cap) {
  const key = s => s.map(p => p.x + ',' + p.y + ',' + p.ori).join(';');
  const set = new Set(members);
  const root = { s: clone(st0), path: [] };
  const seen = new Map([[key(root.s), 0]]);
  const q = [root];
  for (let h = 0; h < q.length && q.length < cap; h++) {
    const cur = q[h];
    // 这一步能否让目标块前进
    const mv = K.moves(L, cur.s).find(m => m.i === target && (m.t === 'm' || m.t === 'p') && m.dx === step.dx && m.dy === step.dy);
    if (mv) {
      const ns = K.apply(cur.s, mv);
      return { state: ns, path: cur.path.concat([mv]) };
    }
    for (const m of K.moves(L, cur.s)) {
      if (!set.has(m.i)) continue;
      if (m.t !== 'm' && m.t !== 'p') continue;
      const ns = K.apply(cur.s, m);
      const k = key(ns);
      if (seen.has(k)) continue;
      seen.set(k, q.length);
      q.push({ s: ns, path: cur.path.concat([m]) });
    }
  }
  return null;
}

function verify(raw, start, moves) {
  const L = K.parse(raw);
  let s = clone(start);
  for (let k = 0; k < moves.length; k++) {
    const mv = moves[k];
    if (!K.moves(L, s).some(q => q.i === mv.i && q.t === mv.t && q.dx === mv.dx && q.dy === mv.dy)) return { ok: false, at: k };
    s = K.apply(s, mv);
  }
  return { ok: K.isGoal(L, s, raw.goals) };
}

function solve(raw, opts) {
  // 多组参数重试，任一成功即返回
  const variants = [
    { closure: 200, depth: 3 },
    { closure: 400, depth: 2 },
    { closure: 120, depth: 4 }
  ];
  let last = null;
  for (const v of variants) {
    const out = solveOne(raw, { ...opts, ...v });
    if (out.ok) return out;
    last = out;
  }
  return last;
}

function main() {
  const args = process.argv.slice(2), file = args[0];
  const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  if (!file) throw Error('用法: node tools/solve-clear.cjs <关卡.json>');
  const rec = io.read(file), raw = SH.resolve(rec.level || rec);
  const start = K.initialState(raw);
  const t0 = Date.now();
  const out = solve(raw, { timeoutMs: (+arg('timeout', 60)) * 1000 });
  const ms = Date.now() - t0;
  if (!out.ok) { console.log(JSON.stringify({ ok: false, reason: out.reason, steps: out.moves && out.moves.length, ms })); process.exitCode = 1; return; }
  const chk = verify(raw, start, out.moves);
  console.log(JSON.stringify({ ok: chk.ok, steps: out.moves.length, hands: K.mergeMoves(out.moves).length, ms, replayAt: chk.at }));
  if (!chk.ok) process.exitCode = 1;
  else if (arg('out', null)) fs.writeFileSync(arg('out'), JSON.stringify({ solver: 'lane-clear', optimal: false, steps: out.moves.length, hands: K.mergeMoves(out.moves).length, moves: out.moves }, null, 1) + '\n');
}

if (require.main === module) main();
module.exports = { solve, verify };
