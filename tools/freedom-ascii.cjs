/* ASCII 版面 → 求解 + 临界性 + 解法叙事
 *
 *   node tools/freedom-ascii.cjs map.txt          # 读文件
 *   node tools/freedom-ascii.cjs --inline "...." ...
 *
 * 字符：`.` 空地　`#` 石桩(锁定)　`H` 行者(普通)　`B` 木箱(一次被动)
 *       `C` 随从(被动)　`G` 终点　`A` 助手(第二个普通块)
 *
 * 输出：基线步数 / 手数、每一手的发起块与推链（用来人工核对"这段是不是靠木箱传力"）、
 *       以及 freedom-check 的整关临界性结论。设计版面时靠它快速看"解法像不像我想的那样"。
 */
const fs = require('fs');
const F = require('./freedom-check.js');
const K = require('../sofa-klotski.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

let lines;
const file = argv[0] && !argv[0].startsWith('--') ? argv[0] : null;
if (file) lines = fs.readFileSync(file, 'utf8').replace(/\r/g, '').split('\n').filter(l => l.length);
else lines = (arg('inline', '') || '').split('|');
lines = lines.map(l => l.replace(/^\s+|\s+$/g, '')).filter(l => l.length);
const H = lines.length, W = Math.max(...lines.map(l => l.length));

const ATTR = { '#': 0, B: 1, C: 2, H: 3, A: 3 };
const cells = [], attrs = [];
let heroIdx = -1, goal = -1;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const ch = lines[y][x] || '.';
    if (ch === '.') continue;
    if (ch === 'G') { goal = y * W + x; continue; }
    if (!(ch in ATTR)) continue;
    if (ch === 'H') heroIdx = cells.length;
    cells.push(y * W + x);
    attrs.push(ATTR[ch]);
  }
}
if (heroIdx < 0 || goal < 0) { console.error('缺 H 或 G'); process.exit(1); }

const show = (pos) => {
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((lines[y][x] || '.') === '#') g[y][x] = '#';
  g[(goal / W) | 0][goal % W] = 'G';
  const nm = i => i === heroIdx ? 'H' : attrs[i] === 1 ? 'B' : attrs[i] === 2 ? 'C' : 'A';
  cells.forEach((c, i) => { const x = pos[i] % W, y = (pos[i] / W) | 0; g[y][x] = nm(i); });
  return g.map(r => r.join('')).join('\n');
};

console.log('=== 开局 ===');
console.log(show(cells));

const p = F.solvePath(W, H, cells, attrs, heroIdx, goal, { cap: 600000 });
if (!p.ok) {
  console.log('\n无解' + (p.unknown ? '（节点超限）' : ''));
  process.exit(2);
}
console.log('\n最短 ' + p.steps + ' 步 / ' + p.hands + ' 手');

/* 复放：把每一步的推链标出来，长链（≥3 块）就是"靠箱子传力"的那几手 */
const nm = i => i === heroIdx ? 'H' : attrs[i] === 1 ? 'B' : attrs[i] === 2 ? 'C' : 'A';
let pos = cells.slice(), occ = new Int8Array(W * H);
let trains = 0, pushes = 0;
for (let k = 0; k < p.steps; k++) {
  const bi = p.by[k], [dx, dy] = p.mv[k];
  occ.fill(-1); pos.forEach((c, i) => occ[c] = i);
  // 复算这条推链（与 engine 同规则）
  const set = new Set([bi]), q = [bi];
  while (q.length) {
    const pI = q.pop(), cc = pos[pI], x = cc % W, y = (cc / W) | 0;
    const hh = occ[(y + dy) * W + (x + dx)];
    if (hh === -1 || set.has(hh)) continue;
    if (attrs[hh] === 0) break;
    if (attrs[hh] === 1 && pI !== bi) break;
    set.add(hh); q.push(hh);
  }
  const chain = [...set];
  if (chain.length >= 3) { trains++; console.log('  ' + String(k + 1).padStart(2) + '  ' + nm(bi) + ' 推 ' + chain.map(nm).join('→')); }
  else if (chain.length === 2) pushes++;
  for (const pI of chain) pos[pI] += dy * W + dx;
}
console.log('\n=== 终局 ===');
console.log(show(pos));
console.log('\n长推链（≥3 块）' + trains + ' 次，二块推 ' + pushes + ' 次');

const ck = F.check({ w: W, h: H, cells, attrs, heroIdx, goalCell: goal, minSteps: 1, cap: 600000 });
console.log('\n临界性：' + (ck.ok ? '全满足（基线 ' + ck.steps + ' 步）' : ck.why + '  i=' + ck.i + ' → ' + F.NAMES[ck.to || ck.b]));
