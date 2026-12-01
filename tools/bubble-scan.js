/* 气泡关扫描：随机铺盘 → 对每块算「最难目标位」（一次正向 BFS 的直径）→ 排名 → 评分。
 *
 *   node tools/bubble-scan.js tools/bubble-mix.json --trials 10 --cap 500000 --pieces 3
 *
 * 目标位只要求目标块落在某组格子，同一目标位对应多个局面，取 min 距离；
 * 对每个目标位取这个 min，再取最大者 = 该块能做到的最长最短解。
 */
const fs = require('fs');
const path = require('path');
const SH = require('../shapes.js');
const K = require('../sofa-klotski.js');
const F = require('./bubble-forge.js');

const argv = process.argv.slice(2);
const argOf = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const configs = JSON.parse(fs.readFileSync(path.resolve(argv[0]), 'utf8'));
const TRIALS = +(argOf('--trials') || 8);
const CAP = +(argOf('--cap') || 500000);
const PIECES = +(argOf('--pieces') || 3);
const TOP = +(argOf('--top') || 4);
const OUT = argOf('--out') || path.join(__dirname, 'bubble-scan.json');

function pack(rng, pieces, W, H) {
  const order = pieces.map((p, i) => ({ p, i })).sort((a, b) => F.cellsOf(b.p).length - F.cellsOf(a.p).length);
  const grid = Array.from({ length: H }, () => new Array(W).fill(0));
  const out = [];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function rec(d) {
    if (d === order.length) return true;
    const { p, i } = order[d], cells = F.cellsOf(p);
    const w = Math.max(...cells.map(q => q.c)) + 1, h = Math.max(...cells.map(q => q.r)) + 1;
    const opts = [];
    for (let y = 0; y + h <= H; y++) for (let x = 0; x + w <= W; x++) {
      let okp = true;
      for (const q of cells) if (grid[y + q.r][x + q.c]) { okp = false; break; }
      if (okp) opts.push({ x, y });
    }
    shuffle(opts);
    for (const o of opts) {
      cells.forEach(q => grid[o.y + q.r][o.x + q.c] = 1);
      out.push({ ...p, x: o.x, y: o.y, idx: i });
      if (rec(d + 1)) return true;
      out.pop();
      cells.forEach(q => grid[o.y + q.r][o.x + q.c] = 0);
    }
    return false;
  }
  if (!rec(0)) return null;
  return out.sort((a, b) => a.idx - b.idx).map(({ idx, ...p }) => p);
}

/** 目标块 ti 的最难目标位：返回 {d, gx, gy, states, trunc} */
function hardestGoal(spec, ti, cap) {
  const lv0 = F.build({ ...spec, goal: null });
  const p = lv0.pieces[ti];
  const dummy = { piece: p.id, cells: p.cells.map(q => [q.c + p.x, q.r + p.y]) };
  const raw = SH.resolve(JSON.parse(JSON.stringify({ ...lv0, goals: [dummy] })));
  const L = K.parse(raw), st = K.initialState(raw);
  const keyOf = K.makeKeyer(L, K.tagsFor(L, raw.goals));
  const dist = new Map([[keyOf(st), 0]]);
  const q = [st];
  let head = 0, trunc = false;
  const perPos = new Map();
  while (head < q.length) {
    const s = q[head++];
    const k0 = keyOf(s);
    const d = dist.get(k0);
    const pk = s[ti].x + ',' + s[ti].y;
    const prev = perPos.get(pk);
    if (prev === undefined || d < prev) perPos.set(pk, d);
    for (const mv of K.moves(L, s, K.grid(L, s))) {
      const ns = K.apply(s, mv), nk = keyOf(ns);
      if (dist.has(nk)) continue;
      dist.set(nk, d + 1); q.push(ns);
    }
    if (dist.size > cap) { trunc = true; break; }
  }
  let best = { d: 0, gx: st[ti].x, gy: st[ti].y };
  for (const [k, d] of perPos) {
    if (d > best.d) { const [x, y] = k.split(',').map(Number); best = { d, gx: x, gy: y }; }
  }
  return { ...best, states: dist.size, trunc, x0: st[ti].x, y0: st[ti].y };
}

const results = [];
for (const cfg of configs) {
  const { w: W, h: H, pieces } = cfg;
  const rng = F.mulberry(cfg.seed || 1);
  let packed = 0;
  for (let t = 0; t < (cfg.trials || TRIALS); t++) {
    const ps = pack(rng, pieces, W, H);
    if (!ps) continue;
    packed++;
    const spec = { w: W, h: H, pieces: ps };
    const lv0 = F.build(spec);
    const { L, st } = F.check(lv0);
    if (K.moves(L, st).length < 3) continue;
    // 每块都算一遍太贵：随机挑几块（小块优先，它们走的距离长）
    const idxAll = ps.map((p, i) => ({ i, c: F.cellsOf(p).length })).sort((a, b) => a.c - b.c).map(o => o.i);
    const pick = idxAll.slice(0, Math.max(1, PIECES));
    for (const ti of pick) {
      const h = hardestGoal({ ...spec, goal: null }, ti, CAP);
      process.stdout.write(`  块${ti}: 直径 ${h.d} 态 ${h.states}${h.trunc ? '(截断)' : ''}\n`);
      if (h.trunc || h.d < 20) continue;
      results.push({ cfg: cfg.name, ti, depth: h.d, states: h.states, spec, goal: { piece: ti, dx: h.gx - h.x0, dy: h.gy - h.y0 } });
    }
  }
  console.log(`${cfg.name}: 铺成 ${packed}/${cfg.trials || TRIALS}`);
}

results.sort((a, b) => b.depth - a.depth);
console.log('\n== 直径排名 ==');
for (const r of results.slice(0, 10)) console.log(`${r.cfg} 块${r.ti} 直径 ${r.depth} 步 态 ${r.states}`);

console.log('\n== 评分 ==');
const scored = [];
for (const r of results.slice(0, TOP)) {
  const lv = F.build({ ...r.spec, goal: r.goal });
  const e = F.report(lv, 1200000);
  console.log(`${r.cfg} 块${r.ti}: 步 ${e.depth} 手 ${e.hands} 态 ${e.states}${e.truncated ? '(截断)' : ''} 分 ${e.score}/${e.grade} ` +
    `回访 ${e.cognition && e.cognition.revisits} 诱惑 ${e.cognition && (+e.cognition.temptation).toFixed(0)}`);
  if (!e.truncated && e.depth > 0) scored.push({ spec: { ...r.spec, goal: r.goal }, ...e });
}
scored.sort((a, b) => b.score - a.score);
if (scored[0]) {
  const out = { ...scored[0] };
  delete out.moves;
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(`\n最佳 ${scored[0].score} 分 / ${scored[0].depth} 步 → ${OUT}`);
}
