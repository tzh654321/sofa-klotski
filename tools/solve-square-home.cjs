/* 完美正方形：目标态唯一 = 每块回到原位。
 *
 * 证明（面积计数，不依赖搜索）：
 *   20 块的外接方框面积之和 = 10044 = 112² - 50² = 目标区以外的全部格数。
 *   目标要求左上 50×50 全空，所以所有块必须完整落在其余区域；
 *   方框面积之和恰好用满该区域，因此没有任何空隙可以挪动排列 ——
 *   目标排列只有“基准排列”一种（每块回到它原始的位置）。
 *
 * 求解：把每块搬回原位。
 *   1. 只动一块的 BFS：从当前位置走到它的原位（其它块当作障碍）；
 *   2. 顺序从“离原位最近/最容易”的块开始，搬成功就固定；
 *   3. 卡住时，把挡路的一块临时挪到空出来的 50×50 角落，再重试。
 *
 *   node tools/solve-square-home.cjs [--steps N] [--seed S] [--rounds R] [--write]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const io = require('./levelio.js');

const FILE = path.join(__dirname, '../levels/观赏/35_完美正方形.json');
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function rngOf(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; }

function setup(raw) {
  const L = K.parse(raw), W = L.w, H = L.h, N = W * H;
  const shapes = L.pieces.map(p => p.oris[0].cells.map(([c, r]) => [c, r]));
  const boxes = shapes.map(cs => {
    const xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    return { x0, y0, w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1 };
  });
  const goal = new Uint8Array(N);
  for (const g of raw.goals) if (g.empty) for (const [x, y] of g.empty) goal[y * W + x] = 1;
  return { L, W, H, N, shapes, boxes, goal };
}

function grid(env, s) {
  const { W, H, N, shapes } = env;
  const occ = new Int16Array(N).fill(-1);
  for (let i = 0; i < s.length; i++) for (const [c, r] of shapes[i]) {
    const x = s[i].x + c, y = s[i].y + r;
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    const t = y * W + x;
    if (occ[t] !== -1) return null;
    occ[t] = i;
  }
  return occ;
}

const fits = (env, occ, i, x, y) => {
  const { W, H, shapes } = env;
  for (const [c, r] of shapes[i]) {
    const gx = x + c, gy = y + r;
    if (gx < 0 || gy < 0 || gx >= W || gy >= H) return false;
    const o = occ[gy * W + gx];
    if (o !== -1 && o !== i) return false;
  }
  return true;
};
const paint = (env, occ, i, x, y, v) => { const { W, shapes } = env; for (const [c, r] of shapes[i]) occ[(y + r) * W + (x + c)] = v; };

/** 只推第 i 块：从 (x0,y0) 走到 test 成立的任一位置 */
function walkTo(env, occ, i, x0, y0, test, cap = 40000) {
  const { W } = env;
  if (test(x0, y0)) return [];
  paint(env, occ, i, x0, y0, -1);
  try {
    const prev = new Map([[y0 * W + x0, -1]]);
    const q = [[x0, y0]];
    for (let h = 0; h < q.length; h++) {
      if (q.length > cap) return null;
      const [x, y] = q[h];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (prev.has(k)) continue;
        if (!fits(env, occ, i, nx, ny)) continue;
        prev.set(k, y * W + x);
        if (test(nx, ny)) {
          const out = [];
          let cx = nx, cy = ny;
          while (cx !== x0 || cy !== y0) {
            const p = prev.get(cy * W + cx), px = p % W, py = (p - px) / W;
            out.push({ i, t: 'm', dx: cx - px, dy: cy - py });
            cx = px; cy = py;
          }
          return out.reverse();
        }
        q.push([nx, ny]);
      }
    }
    return null;
  } finally { paint(env, occ, i, x0, y0, i); }
}

function solve(scrambled, raw, log, orderMode) {
  const env = setup(raw);
  const home = K.initialState(raw).map(p => ({ x: p.x, y: p.y, ori: p.ori }));
  let s = scrambled.map(p => ({ x: p.x, y: p.y, ori: p.ori }));
  let occ = grid(env, s);
  if (!occ) throw Error('初始局面非法');
  const moves = [];
  const commit = (mvs) => {
    for (const mv of mvs) {
      paint(env, occ, mv.i, s[mv.i].x, s[mv.i].y, -1);
      s[mv.i] = { x: s[mv.i].x + mv.dx, y: s[mv.i].y + mv.dy, ori: 0 };
      paint(env, occ, mv.i, s[mv.i].x, s[mv.i].y, mv.i);
      moves.push(mv);
    }
  };
  const atHome = i => s[i].x === home[i].x && s[i].y === home[i].y;
  let lastProgress = -1, stagnant = 0;

  for (let round = 0; round < 6000; round++) {
    const pending = s.map((_, i) => i).filter(i => !atHome(i));
    if (!pending.length) break;
    if (pending.length === lastProgress) { if (++stagnant > 40) break; } else { stagnant = 0; lastProgress = pending.length; }
    // 试：哪块能直接回原位（已归位的不动）。
    // 顺序可切换：不同顺序会把不同块先固定住，一种卡死时另一种常能走通。
    let acted = false;
    const area = i => env.boxes[i].w * env.boxes[i].h;
    const dist = i => Math.abs(s[i].x - home[i].x) + Math.abs(s[i].y - home[i].y);
    const tries = pending.slice().sort((a, b) => {
      const mode = orderMode || 'small';
      if (mode === 'big') return area(b) - area(a);
      if (mode === 'far') return dist(b) - dist(a);
      if (mode === 'near') return dist(a) - dist(b);
      return area(a) - area(b);
    });
    for (const i of tries) {
      const path = walkTo(env, occ, i, s[i].x, s[i].y, (x, y) => x === home[i].x && y === home[i].y);
      if (path) {
        commit(path);
        if (log && path.length) log('归位 ' + env.L.pieces[i].id + '（' + path.length + ' 步）');
        acted = true;
        break;
      }
    }
    if (acted) continue;

    // 都不行：把一块挡路的块临时挪到目标空角。
    // 优先挪"最挡路"的：它到目标区的距离最近、或体积最大的先试；小块也保留作候选。
    let freed = false;
    const slots = cornerSlots(env, occ, s, s.map((_, i) => i));
    slots.sort((a, b) => {
      const ba = env.boxes[a.i], bb = env.boxes[b.i];
      return (bb.w * bb.h) - (ba.w * ba.h);
    });
    for (const slot of slots) {
      const path = walkTo(env, occ, slot.i, s[slot.i].x, s[slot.i].y, (px, py) => px === slot.x && py === slot.y);
      if (!path || !path.length) continue;
      commit(path);
      if (log) log('腾位：把 ' + env.L.pieces[slot.i].id + ' 移到角落（' + path.length + ' 步）');
      freed = true;
      break;
    }
    if (!freed) break;
  }

  const bad = s.map((_, i) => atHome(i) ? -1 : i).filter(i => i >= 0);
  if (bad.length) throw Error('仍有 ' + bad.length + ' 块未归位');
  return moves;
}

/** 目标空角里所有可行的临时落点，小块优先（试全部，不只看第一块）。 */
function cornerSlots(env, occ, s, pending) {
  const { W, H, goal, boxes } = env;
  const out = [];
  const cand = pending.slice().sort((a, b) => boxes[a].w * boxes[a].h - boxes[b].w * boxes[b].h);
  for (const i of cand) {
    const b = boxes[i];
    for (let y = 0; y + b.h <= H; y++) {
      for (let x = 0; x + b.w <= W; x++) {
        let inGoal = true;
        for (let r = 0; r < b.h && inGoal; r++) for (let c = 0; c < b.w; c++) if (!goal[(y + r) * W + x + c]) { inGoal = false; break; }
        if (!inGoal) continue;
        if (!fits(env, occ, i, x, y)) continue;
        out.push({ i, x, y });
      }
    }
  }
  return out;
}

function verify(raw, start, moves) {
  const L = K.parse(raw);
  let s = start.map(p => ({ ...p }));
  for (let k = 0; k < moves.length; k++) {
    const mv = moves[k];
    if (!K.moves(L, s).some(q => q.i === mv.i && q.t === mv.t && q.dx === mv.dx && q.dy === mv.dy)) return { ok: false, at: k, mv };
    s = K.apply(s, mv);
  }
  return { ok: K.isGoal(L, s, raw.goals), state: s };
}

function main() {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const rec = io.read(FILE), raw = SH.resolve(rec.level);
  const L = K.parse(raw), base = K.initialState(raw);
  const steps = +arg('steps', rec.level.shuffleSteps || 20000);
  const seed = +arg('seed', 7);
  const rounds = +arg('rounds', 1);
  // 先验证“目标唯一”的面积论断
  const env = setup(raw);
  const boxArea = env.boxes.reduce((a, b) => a + b.w * b.h, 0);
  const outside = 112 * 112 - 50 * 50;
  const uniqueness = { boxArea, outside, equal: boxArea === outside };
  const results = [];
  let best = null;
  for (let r = 0; r < rounds; r++) {
    const rng = rngOf(seed * 1000 + r * 37 + 11);
    const t0 = Date.now();
    const sc = K.scramble(L, base, steps, { rng });
    const scrambleMs = Date.now() - t0;
    const start = sc.map(p => ({ x: p.x, y: p.y, ori: 0 }));
    const t1 = Date.now();
    let mvs = null, err = null, used = null;
    // 贪心"先归位"会因顺序不同而卡在不同块上；换几种顺序重启，任一成功即采用。
    for (const mode of (arg('orders', 'small,big,near,far') || 'small').split(',')) {
      try {
        const cand = solve(start, raw, null, mode);
        if (cand && verify(raw, start, cand).ok) { mvs = cand; used = mode; err = null; break; }
        err = 'mode ' + mode + ' 未走通';
      } catch (e) { err = String((e && e.message) || e); }
    }
    const solveMs = Date.now() - t1;
    if (err && !mvs) { results.push({ round: r, ok: false, reason: err, scrambleMs, solveMs }); continue; }
    const chk = verify(raw, start, mvs);
    if (!chk.ok) { results.push({ round: r, ok: false, reason: 'replay failed', detail: chk, solveMs }); continue; }
    results.push({ round: r, ok: true, steps: mvs.length, hands: K.mergeMoves(mvs).length, order: used, scrambleMs, solveMs });
    if (!best || mvs.length < best.moves.length) best = { round: r, moves: mvs, steps: mvs.length };
  }
  console.log(JSON.stringify({ board: [L.w, L.h], shuffleSteps: steps, seed, uniqueness, results }, null, 1));
  if (best && args.includes('--write')) {
    const out = { solver: 'square-home-restore', optimal: false, steps: best.steps, hands: K.mergeMoves(best.moves).length, shuffle: { steps, seed, round: best.round }, moves: best.moves };
    fs.writeFileSync(path.join(__dirname, 'square-solution.json'), JSON.stringify(out, null, 1) + '\n');
  }
}

if (require.main === module) main();
module.exports = { solve, verify, setup };
