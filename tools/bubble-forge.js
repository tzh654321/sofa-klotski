/* 气泡（像素化空心圆）关卡锻造台 —— 待处理/气泡.txt
 *
 *   node tools/bubble-forge.js --rings                    # 圆环目录
 *   node tools/bubble-forge.js --eval levels/_lab/32_水星沸腾.json
 *   node tools/bubble-forge.js --spec tools/bubble-spec.json
 *
 * 规则（气泡.txt）：只由不同大小的像素化空心圆滑块组成、全普通块、单块单目标、尽可能难。
 *
 * 圆环两种写法：
 *   { n, t }      —— bbox n、壁厚 t（R = n/2，r = R - t），圆润厚壁
 *   { n, R, r }   —— 直接给半径/洞半径；R 可以小于 (n-1)/2（菱形圆，占格少、更松）
 * 两种都要求 comp=1（4 连通一整块）且 hole≥1（圆心留空）。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

/* ── 圆环 ─────────────────────────────────────────────────────── */
function ring(n, t, r0) {
  const c = (n - 1) / 2;
  const R = r0 === undefined ? n / 2 : t;
  const r = r0 === undefined ? R - t : r0;
  const cells = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d2 = (x - c) * (x - c) + (y - c) * (y - c);
    if (d2 > r * r && d2 <= R * R) cells.push({ c: x, r: y });
  }
  return cells;
}
function cellsOf(p) { return p.r === undefined ? ring(p.n, p.t === undefined ? 1.4 : p.t) : ring(p.n, p.R, p.r); }

function ringInfo(n, t, r0) {
  const cells = ring(n, t, r0);
  const key = new Set(cells.map(q => q.c + ',' + q.r));
  let comp = 0; const seen = new Set();
  for (const q of cells) {
    const k = q.c + ',' + q.r;
    if (seen.has(k)) continue;
    comp++; const q2 = [q]; seen.add(k);
    while (q2.length) {
      const u = q2.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const kk = (u.c + dx) + ',' + (u.r + dy);
        if (key.has(kk) && !seen.has(kk)) { seen.add(kk); q2.push({ c: u.c + dx, r: u.r + dy }); }
      }
    }
  }
  let hole = 0; const hseen = new Set();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = x + ',' + y;
    if (key.has(k) || hseen.has(k)) continue;
    let edge = false; const q2 = [{ c: x, r: y }]; hseen.add(k);
    while (q2.length) {
      const u = q2.pop();
      if (u.c === 0 || u.r === 0 || u.c === n - 1 || u.r === n - 1) edge = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cx = u.c + dx, cy = u.r + dy;
        if (cx < 0 || cy < 0 || cx >= n || cy >= n) continue;
        const kk = cx + ',' + cy;
        if (key.has(kk) || hseen.has(kk)) continue;
        hseen.add(kk); q2.push({ c: cx, r: cy });
      }
    }
    if (!edge) hole++;
  }
  return { n, t, cells: cells.length, comp, hole };
}

/* ── 关卡装配 ─────────────────────────────────────────────────── */
const PALETTE = ['#00a2e8', '#8a5cf6', '#ffb03a', '#ed1c24', '#52c41a', '#eb2f96', '#13c2c2', '#fa8c16', '#2f54eb'];

/** spec = { w,h, pieces:[{n,t|R,r,x,y,name?,color?}], goal:{piece,dx,dy} } */
function build(spec) {
  const pieces = spec.pieces.map((p, i) => ({
    id: p.id || ('b' + i),
    x: p.x, y: p.y, ori: 0, shape: 'custom', color: p.color || PALETTE[i % PALETTE.length],
    name: p.name || ('气泡' + p.n + '×' + p.n), hero: false,
    cells: cellsOf(p), rot: false
  }));
  const goals = [];
  if (spec.goal) {
    const tgt = pieces[spec.goal.piece];
    const gx = tgt.x + spec.goal.dx, gy = tgt.y + spec.goal.dy;
    goals.push({
      piece: tgt.id,
      cells: tgt.cells.map(q => [q.c + gx, q.r + gy]),
      label: spec.goal.label || '推到位'
    });
  }
  return { name: spec.name || '气泡阵', w: spec.w, h: spec.h, goals, pieces };
}

function check(level) {
  const raw = SH.resolve(JSON.parse(JSON.stringify(level)));
  const L = K.parse(raw), st = K.initialState(raw);
  const occ = new Set(); let bad = 0;
  L.pieces.forEach((p, i) => K.pieceCells(L, st, i).forEach(([x, y]) => {
    const k = x + ',' + y;
    if (x < 0 || y < 0 || x >= L.w || y >= L.h || occ.has(k)) bad++;
    occ.add(k);
  }));
  return { raw, L, st, bad, fill: occ.size / (L.w * L.h) };
}

function report(level, cap) {
  const { raw, L, st, bad, fill } = check(level);
  if (bad) return { bad };
  const t0 = Date.now();
  const res = K.analyze(L, st, raw.goals, { maxNodes: cap || 1200000 });
  const d = K.difficulty(res);
  return {
    depth: res.depth, hands: res.hands, states: res.states, truncated: res.truncated,
    paths: res.paths, fill: +fill.toFixed(3), ms: Date.now() - t0,
    cognition: res.cognition, score: d && d.score, grade: d && d.grade,
    parts: d && d.parts, estimate: !!res.estimate, moves: res.moves
  };
}

function upperBound(level, weight, nodes) {
  const { raw, L, st } = check(level);
  const q = K.quickSolve(L, st, raw.goals, { maxNodes: nodes || 60000, weight: weight || 8 });
  return q && q.ok ? q.moves.length : -1;
}

/* 漫游：一边搅乱棋盘，一边记录「目标块离老家最远」的位置（亲手走到的，必然可解） */
function roamWalk(L, st, tip, rng, steps, pOwn) {
  let s = st;
  const home = { x: st[tip].x, y: st[tip].y };
  let best = { x: home.x, y: home.y, d: 0 };
  const dist = q => Math.abs(q.x - home.x) + Math.abs(q.y - home.y);
  for (let i = 0; i < steps; i++) {
    const ms = K.moves(L, s);
    if (!ms.length) break;
    const own = ms.filter(m => m.i === tip && m.t === 'm');
    let pick;
    if (own.length && rng() < (pOwn === undefined ? 0.55 : pOwn)) {
      const scored = own.map(m => ({ m, d: Math.abs(s[tip].x + m.dx - home.x) + Math.abs(s[tip].y + m.dy - home.y) }));
      if (rng() < 0.7) { scored.sort((a, b) => b.d - a.d); pick = scored[Math.floor(rng() * Math.min(2, scored.length))].m; }
      else pick = own[Math.floor(rng() * own.length)];
    } else {
      const others = ms.filter(m => m.i !== tip && !(m.chain || []).includes(tip));
      const pool = others.length && rng() < 0.75 ? others : ms;
      pick = pool[Math.floor(rng() * pool.length)];
    }
    s = K.apply(s, pick);
    const d = dist(s[tip]);
    if (d > best.d) best = { x: s[tip].x, y: s[tip].y, d };
  }
  return best;
}

function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const argv = process.argv.slice(2);
const argOf = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const has = k => argv.includes(k);

function main() {
  if (has('--rings')) {
    for (const [n, R, r] of [[5, 2, 0], [5, 2.5, 1], [7, 3, 1.5], [7, 3, 2], [9, 4, 2], [9, 4, 2.5], [11, 5, 3], [11, 5, 3.5], [13, 6, 4]]) {
      const i = ringInfo(n, R, r);
      console.log(`n=${n} R=${R} r=${r}: ${i.cells} 格, comp=${i.comp}, hole=${i.hole}`);
    }
    return;
  }
  const ev = argOf('--eval');
  if (ev) {
    const rec = JSON.parse(fs.readFileSync(path.resolve(ev), 'utf8'));
    const r = report(rec.level, +(argOf('--cap') || 1200000));
    delete r.moves;
    console.log(JSON.stringify(r));
    return;
  }
  const sf = argOf('--spec');
  if (sf) {
    const spec = JSON.parse(fs.readFileSync(path.resolve(sf), 'utf8'));
    const r = report(build(spec), +(argOf('--cap') || 1200000));
    delete r.moves;
    console.log(JSON.stringify(r));
  }
}

module.exports = { ring, ringInfo, cellsOf, build, report, check, upperBound, roamWalk, mulberry, PALETTE };
if (require.main === module) main();

/* ASCII 预览：每块一个字母，目标位置用大写同字母 */
function ascii(level) {
  const g = Array.from({ length: level.h }, () => new Array(level.w).fill('.'));
  const ch = i => String.fromCharCode(97 + i % 26);
  level.pieces.forEach((p, i) => p.cells.forEach(q => {
    const x = p.x + q.c, y = p.y + q.r;
    if (x >= 0 && y >= 0 && x < level.w && y < level.h) g[y][x] = ch(i);
  }));
  (level.goals || []).forEach(gl => {
    const i = level.pieces.findIndex(p => p.id === gl.piece);
    if (i < 0) return;
    gl.cells.forEach(([x, y]) => { if (x >= 0 && y >= 0 && x < level.w && y < level.h) g[y][x] = ch(i).toUpperCase(); });
  });
  return g.map((r, y) => String(y).padStart(2) + ' ' + r.join('')).join('\n');
}
module.exports.ascii = ascii;
