/* 完美正方形：把目标区里的块逐块迁出。
 *
 * 这一关的结构非常特殊：
 *   - 20 块全是实心方块（只是绘制时镂空数字），只能平移；
 *   - 目标 = 左上 50×50 全空；
 *   - 全盘空余 4026 格，目标区 2500 格，所以“整体把块搬出去”在容积上是可行的。
 *
 * 本脚本按“先算出每块应该去哪、再逐块搬”的方式求解，而不是随机逆序：
 *   1. 目标区外的可用空间按块尺寸从大到小贪心分配落点（first-fit）；
 *   2. 对每块用只动它自己的 BFS 找一条真实路径搬到落点；
 *      路径被别的块挡住时，把挡块临时挪开，搬完再放回近似原位；
 *   3. 全部块都在目标区外即达标，整条路径由正式引擎逐步回放校验。
 *
 *   node tools/solve-square.cjs [--steps 20000] [--seed 7] [--rounds 1] [--write]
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
  const sizes = shapes.map(cs => {
    const xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
    const w = Math.max(...xs) - Math.min(...xs) + 1, h = Math.max(...ys) - Math.min(...ys) + 1;
    return { w, h, area: cs.length };
  });
  const goal = new Uint8Array(N);
  for (const g of raw.goals) if (g.empty) for (const [x, y] of g.empty) goal[y * W + x] = 1;
  return { L, W, H, N, shapes, sizes, goal };
}

function makeGrid(env, s) {
  const { W, H, N, shapes } = env;
  const occ = new Int16Array(N).fill(-1);
  for (let i = 0; i < s.length; i++) {
    for (const [c, r] of shapes[i]) {
      const x = s[i].x + c, y = s[i].y + r;
      if (x < 0 || y < 0 || x >= W || y >= H) return null;
      const t = y * W + x;
      if (occ[t] !== -1) return null;
      occ[t] = i;
    }
  }
  return occ;
}

function fits(env, occ, i, x, y) {
  const { W, H, shapes } = env;
  for (const [c, r] of shapes[i]) {
    const gx = x + c, gy = y + r;
    if (gx < 0 || gy < 0 || gx >= W || gy >= H) return false;
    const o = occ[gy * W + gx];
    if (o !== -1 && o !== i) return false;
  }
  return true;
}

function paint(env, occ, i, x, y, v) {
  const { W, shapes } = env;
  for (const [c, r] of shapes[i]) occ[(y + r) * W + (x + c)] = v;
}

function masked(env, occ, i, x, y) {
  const { W, H, goal, shapes } = env;
  for (const [c, r] of shapes[i]) {
    const gx = x + c, gy = y + r;
    if (gx < 0 || gy < 0 || gx >= W || gy >= H) return true;
    if (goal[gy * W + gx]) return true;
  }
  return false;
}

/** 只动第 i 块：从 (x0,y0) 走到第一个满足 test 的位置。 */
function walk(env, occ, i, x0, y0, test, cap) {
  const { W } = env;
  if (test(x0, y0)) return [];
  paint(env, occ, i, x0, y0, -1);
  try {
    const prev = new Map([[y0 * W + x0, -1]]);
    const q = [[x0, y0]];
    for (let h = 0; h < q.length && q.length <= (cap || 30000); h++) {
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
  } finally {
    paint(env, occ, i, x0, y0, i);
  }
}

/** first-fit 给每块在目标区外找一个落点（大块优先）。
 *  注意：块是“带镂空的方块”，镂空是绘制数字造成的，视觉上仍是整块实心。
 *  所以装箱用外接方框（实心）判断：同一方框内其它块的占用才算冲突。 */
function assignSlots(env, s) {
  const { W, H, sizes, goal } = env;
  const order = s.map((_, i) => i).sort((a, b) => sizes[b].area - sizes[a].area);
  const taken = new Uint8Array(env.N);
  const out = new Array(s.length).fill(null);
  for (const i of order) {
    const bx = boxOf(env.shapes[i]);
    let placed = false;
    search:
    for (let y = H - bx.h; y >= 0; y--) {
      for (let x = W - bx.w; x >= 0; x--) {
        let ok = true;
        for (let r = 0; r < bx.h && ok; r++) {
          const row = (y + r) * W;
          for (let c = 0; c < bx.w; c++) {
            const t = row + x + c;
            if (goal[t] || taken[t]) { ok = false; break; }
          }
        }
        if (!ok) continue;
        for (let r = 0; r < bx.h; r++) {
          const row = (y + r) * W;
          for (let c = 0; c < bx.w; c++) taken[row + x + c] = 1;
        }
        out[i] = { x, y };
        placed = true;
        break search;
      }
    }
    if (!placed) out[i] = null;
  }
  return out;
}

function boxOf(cs) {
  const xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { w: Math.max(...xs) - x0 + 1, h: Math.max(...ys) - y0 + 1 };
}

function solve(scrambled, raw, log) {
  const env = setup(raw);
  let s = scrambled.map(p => ({ x: p.x, y: p.y, ori: p.ori }));
  let occ = makeGrid(env, s);
  if (!occ) throw Error('初始局面非法（重叠或越界）');
  const moves = [];
  const commit = (mvs) => { for (const mv of mvs) { paint(env, occ, mv.i, s[mv.i].x, s[mv.i].y, -1); s[mv.i] = { x: s[mv.i].x + mv.dx, y: s[mv.i].y + mv.dy, ori: 0 }; paint(env, occ, mv.i, s[mv.i].x, s[mv.i].y, mv.i); moves.push(mv); } };

  const slots = assignSlots(env, s);
  const missing = slots.map((v, i) => v ? -1 : i).filter(i => i >= 0);
  if (missing.length) throw Error('无法为 ' + missing.length + ' 块分配目标区外落点');

  // 被占满时先腾出临时区：把最小块临时挪到角落（真实可逆动作）
  for (let round = 0; round < 400; round++) {
    const bad = s.map((_, i) => masked(env, occ, i, s[i].x, s[i].y) ? i : -1).filter(i => i >= 0);
    if (!bad.length) break;
    bad.sort((a, b) => env.sizes[a].area - env.sizes[b].area);
    let moved = false;
    for (const i of bad) {
      const tgt = slots[i];
      if (!tgt) continue;
      const path = walk(env, occ, i, s[i].x, s[i].y, (x, y) => x === tgt.x && y === tgt.y, 200000);
      if (path && path.length) { commit(path); if (log) log('块 ' + env.L.pieces[i].id + ' 就位，' + path.length + ' 步'); moved = true; break; }
      // 路被挡：把挡块临时移到不挡路的位置
      const blockers = new Set();
      for (let y = 0; y < env.H; y++) for (let x = 0; x < env.W; x++) { const o = occ[y * env.W + x]; if (o >= 0 && o !== i) blockers.add(o); }
      let freed = false;
      for (const b of blockers) {
        if (masked(env, occ, b, s[b].x, s[b].y)) continue;
        const away = walk(env, occ, b, s[b].x, s[b].y, (x, y) => {
          const near = Math.abs(x - s[i].x) + Math.abs(y - s[i].y) > 8;
          const targetish = !masked(env, occ, b, x, y);
          return near && targetish;
        }, 20000);
        if (away && away.length) { commit(away); freed = true; if (log) log('临时挪开 ' + env.L.pieces[b].id + '，' + away.length + ' 步'); break; }
      }
      if (freed) { moved = true; break; }
    }
    if (!moved) throw Error('第 ' + round + ' 轮：没有可推进的块');
  }
  const left = s.map((_, i) => masked(env, occ, i, s[i].x, s[i].y) ? i : -1).filter(i => i >= 0);
  if (left.length) throw Error('仍有 ' + left.length + ' 块在目标区');
  return moves;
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
  const results = [];
  let best = null;
  for (let r = 0; r < rounds; r++) {
    const rng = rngOf(seed * 1000 + r * 37 + 11);
    const t0 = Date.now();
    const sc = K.scramble(L, base, steps, { rng });
    const scrambleMs = Date.now() - t0;
    const start = sc.map(p => ({ x: p.x, y: p.y, ori: p.ori }));
    const t1 = Date.now();
    let mv, err = null;
    try { mv = solve(start, raw, m => process.stderr.write('  ' + m + '\n')); } catch (e) { err = String(e.message || e); }
    const solveMs = Date.now() - t1;
    if (err) { results.push({ round: r, ok: false, reason: err, scrambleMs, solveMs }); continue; }
    const chk = verify(raw, start, mv);
    if (!chk.ok) { results.push({ round: r, ok: false, reason: 'replay failed', detail: chk, solveMs }); continue; }
    results.push({ round: r, ok: true, steps: mv.length, hands: K.mergeMoves(mv).length, scrambleMs, solveMs });
    if (!best || mv.length < best.moves.length) best = { round: r, moves: mv, steps: mv.length };
  }
  console.log(JSON.stringify({ board: [L.w, L.h], shuffleSteps: steps, seed, results }, null, 1));
  if (best && args.includes('--write')) {
    const out = { solver: 'square-slot-fill', optimal: false, steps: best.steps, hands: K.mergeMoves(best.moves).length, shuffle: { steps, seed, round: best.round }, moves: best.moves };
    fs.writeFileSync(path.join(__dirname, 'square-solution.json'), JSON.stringify(out, null, 1) + '\n');
    fs.writeFileSync(FILE, io.recText(Object.assign(rec, { solution: out, meta: Object.assign({}, rec.meta, { status: 'has-verified-solution', reference: { type: 'slot-fill-upper-bound', shuffleSteps: steps, seed, optimized: false, provenOptimal: false } }) })));
  }
}

if (require.main === module) main();
module.exports = { solve, verify, setup };
