/* 气泡关批量猎取：多套板面/尺寸组合 → 随机紧凑铺盘 → 漫游定目标 → BFS 量步数。
 *
 *   node tools/bubble-hunt.js tools/bubble-configs.json --trials 12 --walk 1500 --screen 150000
 *
 * 输出：每个配置的最佳若干候选（按步数），以及最终全量评分的前几名。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const F = require('./bubble-forge.js');

const argv = process.argv.slice(2);
const argOf = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const cf = argv[0];
const configs = JSON.parse(fs.readFileSync(path.resolve(cf), 'utf8'));
const TRIALS = +(argOf('--trials') || 10);
const WALK = +(argOf('--walk') || 1500);
const SCREEN = +(argOf('--screen') || 150000);
const CAP = +(argOf('--cap') || 1200000);
const TOPFULL = +(argOf('--full') || 3);
const ONLY = argOf('--only');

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

function specOf(W, H, pieces, goal) { return { w: W, h: H, pieces, goal }; }

const all = [];
for (const cfg of configs) {
  if (ONLY && !cfg.name.includes(ONLY)) continue;
  const { w: W, h: H, pieces } = cfg;
  const rng = F.mulberry(cfg.seed || 1);
  const cands = [];
  let packed = 0, locked = 0, short = 0;
  for (let t = 0; t < (cfg.trials || TRIALS); t++) {
    const ps = pack(rng, pieces, W, H);
    if (!ps) continue;
    packed++;
    const lv0 = F.build(specOf(W, H, ps, null));
    const { L, st } = F.check(lv0);
    if (K.moves(L, st).length < 3) { locked++; continue; }
    // 目标块：中等大小的几块里随机
    const order = ps.map((p, i) => ({ i, c: F.cellsOf(p).length })).sort((a, b) => a.c - b.c);
    const mid = order.slice(0, Math.max(1, Math.ceil(order.length / 2)));
    const ti = mid[Math.floor(rng() * mid.length)].i;
    const b = F.roamWalk(L, st, ti, rng, WALK);
    if (b.d < 4) { short++; continue; }
    const spec = specOf(W, H, ps, { piece: ti, dx: b.x - ps[ti].x, dy: b.y - ps[ti].y });
    const lv = F.build(spec);
    const r = F.report(lv, SCREEN);
    if (r.depth < 0) { short++; continue; }
    cands.push({ cfg: cfg.name, depth: r.depth, states: r.states, hands: r.hands, spec, man: b.d });
  }
  cands.sort((a, b) => b.depth - a.depth);
  console.log(`${cfg.name}: 铺成 ${packed}/${cfg.trials || TRIALS} 锁死 ${locked} 太短/无解 ${short} ` +
    `最佳 ${cands[0] ? cands[0].depth : '-'} 步（态 ${cands[0] ? cands[0].states : '-'}）`);
  all.push(...cands.slice(0, 2));
}
all.sort((a, b) => b.depth - a.depth);
console.log('\n== 全量评分 ==');
for (const c of all.slice(0, TOPFULL)) {
  const r = F.report(F.build(c.spec), CAP);
  console.log(`${c.cfg}: 步 ${r.depth} 手 ${r.hands} 态 ${r.states}${r.truncated ? '(截断)' : ''} 分 ${r.score} ` +
    `回访 ${r.cognition && r.cognition.revisits} 诱惑 ${r.cognition && (+r.cognition.temptation).toFixed(0)} ${r.ms}ms`);
  if (!r.truncated && r.depth > 0) {
    const out = { cfg: c.cfg, spec: c.spec, ...r };
    delete out.moves;
    fs.writeFileSync(path.join(__dirname, 'bubble-hit.json'), JSON.stringify(out, null, 1));
  }
}
