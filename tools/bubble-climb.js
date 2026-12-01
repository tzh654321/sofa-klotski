/* 气泡关爬山：以某份 spec 为种子，微调块位/目标位，用精确 BFS 分值做接受准则。
 *
 *   node tools/bubble-climb.js --seed tools/bubble-seed.json --rounds 200 --cap 400000
 *
 * 种子文件：{ w,h,pieces:[{n,R,r,x,y}], goal:{piece,dx,dy} }
 * 结果写 tools/bubble-best.json。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const F = require('./bubble-forge.js');

const argv = process.argv.slice(2);
const argOf = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };

const seedFile = argOf('--seed');
const ROUNDS = +(argOf('--rounds') || 200);
const CAP = +(argOf('--cap') || 400000);
const OUT = argOf('--out') || path.join(__dirname, 'bubble-best.json');
const MIN_DEPTH = +(argOf('--min-depth') || 30);

let seed = JSON.parse(fs.readFileSync(path.resolve(seedFile), 'utf8'));
const W = seed.w, H = seed.h;
const rng = F.mulberry(+(argOf('--random') || 2024));

function legal(spec) {
  const occ = new Set();
  for (const p of spec.pieces) {
    const cs = F.cellsOf(p);
    const w = Math.max(...cs.map(q => q.c)) + 1, h = Math.max(...cs.map(q => q.r)) + 1;
    if (p.x < 0 || p.y < 0 || p.x + w > W || p.y + h > H) return false;
    for (const q of cs) {
      const k = (p.x + q.c) + ',' + (p.y + q.r);
      if (occ.has(k)) return false;
      occ.add(k);
    }
  }
  const tp = spec.pieces[spec.goal.piece];
  const cs = F.cellsOf(tp);
  const w = Math.max(...cs.map(q => q.c)) + 1, h = Math.max(...cs.map(q => q.r)) + 1;
  const gx = tp.x + spec.goal.dx, gy = tp.y + spec.goal.dy;
  if (gx < 0 || gy < 0 || gx + w > W || gy + h > H) return false;
  return true;
}

function evalSpec(spec) {
  const lv = F.build(spec);
  const chk = F.check(lv);
  if (chk.bad) return null;
  const r = F.report(lv, CAP);
  if (r.depth < 0 || r.truncated) return { ...r, ok: false };
  return { ...r, ok: true };
}

let cur = { spec: seed, ...evalSpec(seed) };
if (!cur.ok) { console.error('种子本身不可评：', cur.depth, cur.truncated); process.exit(1); }
console.log(`种子：步 ${cur.depth} 手 ${cur.hands} 态 ${cur.states} 分 ${cur.score}/${cur.grade} 回访 ${cur.cognition.revisits}`);
let best = cur;
fs.writeFileSync(OUT, JSON.stringify({ spec: best.spec, ...best }, null, 1));

for (let r = 0; r < ROUNDS; r++) {
  const spec = JSON.parse(JSON.stringify(cur.spec));
  // 一次动 1~2 个块 + 三成概率动目标
  const nMut = 1 + (rng() < 0.3 ? 1 : 0);
  for (let j = 0; j < nMut; j++) {
    const i = Math.floor(rng() * spec.pieces.length);
    const p = spec.pieces[i];
    const d = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rng() * 4)];
    p.x += d[0]; p.y += d[1];
  }
  if (rng() < 0.3) {
    const g = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rng() * 4)];
    spec.goal.dx += g[0]; spec.goal.dy += g[1];
  }
  if (!legal(spec)) continue;
  const e = evalSpec(spec);
  if (!e.ok || e.depth < MIN_DEPTH) continue;
  const better = e.score > best.score || (e.score === best.score && e.depth > best.depth && e.hands >= best.hands);
  if (better) {
    best = { spec, ...e };
    fs.writeFileSync(OUT, JSON.stringify({ spec: best.spec, ...best }, null, 1));
    console.log(`  +${r}: 分 ${e.score}/${e.grade} 步 ${e.depth} 手 ${e.hands} 态 ${e.states} ` +
      `回访 ${e.cognition.revisits} 撤退 ${e.cognition.retreats} 铺垫 ${e.cognition.maxSetup} 诱惑 ${(+e.cognition.temptation).toFixed(0)}`);
  }
  // 以最优为基准继续（贪心），偶尔从次优游走
  cur = better ? best : cur;
  if (rng() < 0.35) cur = { spec: best.spec, ...best };
}
console.log(`\n最佳：分 ${best.score} 步 ${best.depth} 手 ${best.hands} 态 ${best.states}`);
