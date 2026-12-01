/* 气泡关手摆 + 即时预览。
 *   node tools/bubble-draw.js --w 15 --h 13 --p "5:2:0@0,1 5:2:0@7,3 ..." --t 0 --g "3:7,-5" [--bfs]
 *   node tools/bubble-draw.js --spec tools/bubble-spec.json [--bfs]
 *
 * --p 每块写 n:R:r@x,y（用 R:r 省略就是 n:t 厚壁）；
 * --t 目标块序号（0 起）；--g 目标位置 dx,dy（相对目标块起点）。
 * --bfs 跑精确 BFS（默认上限 120 万态）。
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
if (argOf('--spec')) spec = JSON.parse(fs.readFileSync(path.resolve(argOf('--spec')), 'utf8'));
else {
  const W = +(argOf('--w') || 15), H = +(argOf('--h') || 13);
  const pieces = (argOf('--p') || '').trim().split(/\s+/).filter(Boolean).map(parsePiece);
  const t = argOf('--t'), g = argOf('--g');
  spec = { w: W, h: H, pieces };
  if (t !== null && g) {
    const [dx, dy] = g.split(',').map(Number);
    spec.goal = { piece: +t, dx, dy };
  }
}

const lv = F.build(spec);
console.log(F.ascii(lv));
const chk = F.check(lv);
console.log(`填充 ${(chk.fill * 100).toFixed(1)}%  重叠/出界 ${chk.bad}  开局走法 ${K.moves(chk.L, chk.st).length}`);
if (chk.bad) {
  const occ = new Map(); const dup = [];
  lv.pieces.forEach((p, i) => p.cells.forEach(q => {
    const k = (p.x + q.c) + ',' + (p.y + q.r);
    if (occ.has(k)) dup.push(k + ` (块${occ.get(k)}/${i})`); else occ.set(k, i);
  }));
  console.log('冲突：' + dup.slice(0, 12).join(' '));
  process.exit(0);
}
if (has('--bfs') && spec.goal) {
  const r = F.report(lv, +(argOf('--cap') || 1200000));
  console.log(`步 ${r.depth}${r.truncated ? '(截断)' : ''} 手 ${r.hands} 态 ${r.states} 分 ${r.score}${r.grade ? '/' + r.grade : ''} ` +
    `回访 ${r.cognition && r.cognition.revisits} 撤退 ${r.cognition && r.cognition.retreats} 铺垫 ${r.cognition && r.cognition.maxSetup} ` +
    `诱惑 ${r.cognition && (+r.cognition.temptation).toFixed(0)} 新意 ${r.cognition && (+r.cognition.sequenceNovelty).toFixed(2)} ${r.ms}ms`);
}
