/* 把一份气泡 spec 落成正式关卡文件（levels/NN_名字.json）。
 *
 *   node tools/make-bubble-level.js --spec tools/bubble-seed2.json --file levels/38_沸点.json \
 *        --id 待分类-38 --name 沸点 --note "..." --tip "..."
 *
 * 只写文件层（含 goal 的 cells），meta/solution 交给 tools/recompute.js。
 */
const fs = require('fs');
const path = require('path');
const F = require('./bubble-forge.js');
const LIO = require('./levelio.js');

const argv = process.argv.slice(2);
const argOf = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };

const spec = JSON.parse(fs.readFileSync(path.resolve(argOf('--spec')), 'utf8'));
const file = path.resolve(argOf('--file'));
const rec = {
  set: argOf('--set') || '待分类',
  id: argOf('--id'),
  lvKey: null,
  name: argOf('--name'),
  origin: argOf('--origin') || '待处理/气泡.txt',
  note: argOf('--note') || '',
  tip: argOf('--tip') || '',
  source: 'designed',
  level: null,
  meta: null,
  solution: null
};

const COLORS = JSON.parse(argOf('--colors') || '["#00a2e8","#ffb03a","#8a5cf6","#52c41a","#ed1c24","#13c2c2","#eb2f96","#fa8c16","#2f54eb"]');
const lv = F.build(spec);
lv.name = rec.name;
lv.note = rec.note;
lv.pieces.forEach((p, i) => {
  p.id = 'b' + i;
  p.color = COLORS[i % COLORS.length];
  p.name = i === spec.goal.piece ? '金泡' : '气泡';
});
// 目标块 id 跟着换
lv.goals.forEach(g => { g.piece = 'b' + spec.goal.piece; });
rec.level = lv;

fs.writeFileSync(file, LIO.recText(rec), 'utf8');
console.log('写入 ' + file);
console.log(F.ascii(lv));
console.log(`块 ${lv.pieces.length} 格 ${lv.pieces.reduce((a, p) => a + p.cells.length, 0)} 盘 ${lv.w}×${lv.h}`);
