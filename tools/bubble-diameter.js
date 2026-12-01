/* 算一个盘面的「直径」：整块最远能推到哪儿 —— 也就是把目标设在最远处时的最短步数。
 *
 *   node tools/bubble-diameter.js --w 13 --h 13 --p "5:2:0@3,3 5:2:0@4,8 ..." --t 0
 *   node tools/bubble-diameter.js --spec tools/bubble-best.json --t 0 [--score]
 *
 * 做法：一次正向 BFS（键按「目标块单独打标签」建，避免同形块被合并），
 * 遍历所有可达局面取目标块位置的最大距离。--score 再用该目标跑完整评分。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const F = require('./bubble-forge.js');

const argv = process.argv.slice(2);
const argOf = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const has = k => argv.includes(k);

function parsePiece(s) {
  const [shape, pos] = s.split('@');
  const [x, y] = pos.split(',').map(Number);
  const nums = shape.split(':').map(Number);
  const p = { x, y };
  if (nums.length === 1) { p.n = nums[0]; p.t = 1.4; }
  else if (nums.length === 2) { p.n = nums[0]; p.t = nums[1]; }
  else { p.n = nums[0]; p.R = nums[1]; p.r = nums[2]; }
  return p;
}

let spec;
if (argOf('--spec')) {
  const r = JSON.parse(fs.readFileSync(path.resolve(argOf('--spec')), 'utf8'));
  spec = r.spec || r;
} else {
  spec = {
    w: +(argOf('--w') || 13), h: +(argOf('--h') || 13),
    pieces: (argOf('--p') || '').trim().split(/\s+/).filter(Boolean).map(parsePiece)
  };
}
const ti = +(argOf('--t') || 0);
const cap = +(argOf('--cap') || 1200000);

const lv0 = F.build({ ...spec, goal: null });
// 给目标块单独打标签，别让它和同形块在键里互换
const dummy = { piece: lv0.pieces[ti].id, cells: lv0.pieces[ti].cells.map(q => [q.c + lv0.pieces[ti].x, q.r + lv0.pieces[ti].y]) };
const lv = { ...lv0, goals: [dummy] };
const raw = require('../shapes.js').resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), st = K.initialState(raw);
const keyOf = K.makeKeyer(L, K.tagsFor(L, raw.goals));

const t0 = Date.now();
const dist = new Map([[keyOf(st), 0]]);
const seen = new Map([[keyOf(st), st]]);
const q = [st];
let head = 0, trunc = false;
/* 目标只要求「目标块在这组格子」，所以同一个目标位可能对应多个局面；
 * 真正的步数是这些局面里的最小值 —— 对每个目标位取 min，再取最大值。 */
const perPos = new Map();
while (head < q.length) {
  const s = q[head++];
  const d = dist.get(keyOf(s));
  const k = s[ti].x + ',' + s[ti].y;
  const prev = perPos.get(k);
  if (prev === undefined || d < prev) perPos.set(k, d);
  for (const mv of K.moves(L, s, K.grid(L, s))) {
    const ns = K.apply(s, mv), nk = keyOf(ns);
    if (dist.has(nk)) continue;
    dist.set(nk, d + 1); seen.set(nk, ns); q.push(ns);
  }
  if (dist.size > cap) { trunc = true; break; }
}
let best = { d: 0, x: st[ti].x, y: st[ti].y };
for (const [k, d] of perPos) {
  if (d > best.d) { const [x, y] = k.split(',').map(Number); best = { d, x, y }; }
}
const ms = Date.now() - t0;
console.log(`态 ${dist.size}${trunc ? '(截断)' : ''} 直径 ${best.d} 步` +
  `  目标块 ${ti} 从 (${st[ti].x},${st[ti].y}) 到 (${best.x},${best.y})  ${ms}ms`);

if (has('--score') && best.d > 0) {
  const spec2 = { ...spec, goal: { piece: ti, dx: best.x - st[ti].x, dy: best.y - st[ti].y } };
  const lv2 = F.build(spec2);
  const r = F.report(lv2, cap);
  console.log(`评分：步 ${r.depth} 手 ${r.hands} 态 ${r.states} 分 ${r.score}/${r.grade} ` +
    `回访 ${r.cognition.revisits} 撤退 ${r.cognition.retreats} 铺垫 ${r.cognition.maxSetup} ` +
    `诱惑 ${(+r.cognition.temptation).toFixed(0)} 新意 ${(+r.cognition.sequenceNovelty).toFixed(2)}`);
  const out = { spec: spec2, ...r };
  delete out.moves;
  fs.writeFileSync(path.join(__dirname, 'bubble-diam.json'), JSON.stringify(out, null, 1));
}
