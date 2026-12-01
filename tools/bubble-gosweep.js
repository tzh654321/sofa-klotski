/* 气泡关：给定盘面，按「分值」而不是「步数」挑目标位。
 *
 *   node tools/bubble-gosweep.js --spec tools/bubble-scan.json --min 0.7 [--top 12]
 *
 * 先用一次直径 BFS 拿到每个（块, 目标位）的最短步数，只对够长的那些跑完整评分
 * （评分需要反向 BFS 数岔路，比较贵）。结果写 tools/bubble-best.json。
 */
const fs = require('fs');
const path = require('path');
const SH = require('../shapes.js');
const K = require('../sofa-klotski.js');
const F = require('./bubble-forge.js');

const argv = process.argv.slice(2);
const argOf = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };

const seed = JSON.parse(fs.readFileSync(path.resolve(argOf('--spec')), 'utf8'));
const spec0 = seed.spec || seed;
const MINR = +(argOf('--min') || 0.7);
const CAP = +(argOf('--cap') || 1200000);
const OUT = argOf('--out') || path.join(__dirname, 'bubble-best.json');

function posDists(spec, ti, cap) {
  const lv0 = F.build({ ...spec, goal: null });
  const p = lv0.pieces[ti];
  const dummy = { piece: p.id, cells: p.cells.map(q => [q.c + p.x, q.r + p.y]) };
  const raw = SH.resolve(JSON.parse(JSON.stringify({ ...lv0, goals: [dummy] })));
  const L = K.parse(raw), st = K.initialState(raw);
  const keyOf = K.makeKeyer(L, K.tagsFor(L, raw.goals));
  const dist = new Map([[keyOf(st), 0]]);
  const q = [st];
  let head = 0, trunc = false;
  const per = new Map();
  while (head < q.length) {
    const s = q[head++];
    const d = dist.get(keyOf(s)), pk = s[ti].x + ',' + s[ti].y;
    const prev = per.get(pk);
    if (prev === undefined || d < prev) per.set(pk, d);
    for (const mv of K.moves(L, s, K.grid(L, s))) {
      const ns = K.apply(s, mv), nk = keyOf(ns);
      if (dist.has(nk)) continue;
      dist.set(nk, d + 1); q.push(ns);
    }
    if (dist.size > cap) { trunc = true; break; }
  }
  return { per, x0: st[ti].x, y0: st[ti].y, states: dist.size, trunc };
}

const cands = [];
for (let ti = 0; ti < spec0.pieces.length; ti++) {
  const r = posDists(spec0, ti, CAP);
  if (r.trunc) { console.log(`块${ti} 截断（态 ${r.states}），跳过`); continue; }
  let mx = 0;
  for (const d of r.per.values()) if (d > mx) mx = d;
  for (const [k, d] of r.per) {
    if (d < mx * MINR || d < 20) continue;
    const [x, y] = k.split(',').map(Number);
    cands.push({ ti, d, goal: { piece: ti, dx: x - r.x0, dy: y - r.y0 } });
  }
  console.log(`块${ti}：最大 ${mx} 步，纳入 ${[...r.per.values()].filter(d => d >= mx * MINR && d >= 20).length} 个目标位`);
}
cands.sort((a, b) => b.d - a.d);
console.log(`候选 ${cands.length} 个，逐个评分…`);

const scored = [];
for (const c of cands) {
  const e = F.report(F.build({ ...spec0, goal: c.goal }), CAP);
  if (e.truncated || e.depth < 0) continue;
  scored.push({ spec: { ...spec0, goal: c.goal }, ...e });
  if (e.score >= 66) console.log(`  ★ 分 ${e.score} 步 ${e.depth} 手 ${e.hands} 块${c.ti}(${c.goal.dx},${c.goal.dy}) 回访 ${e.cognition.revisits} 撤退 ${e.cognition.retreats} 铺垫 ${e.cognition.maxSetup}`);
}
scored.sort((a, b) => b.score - a.score || b.depth - a.depth);
console.log('\n== 前 12 ==');
for (const s of scored.slice(0, 12)) {
  console.log(`分 ${s.score}/${s.grade} 步 ${s.depth} 手 ${s.hands} 回访 ${s.cognition.revisits} ` +
    `撤退 ${s.cognition.retreats} 铺垫 ${s.cognition.maxSetup} 诱惑 ${(+s.cognition.temptation).toFixed(0)} ` +
    `parts ${JSON.stringify(s.parts)}`);
}
if (scored[0]) {
  const out = { ...scored[0] };
  delete out.moves;
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(`\n最佳 ${scored[0].score} 分 / ${scored[0].depth} 步 → ${OUT}`);
}
