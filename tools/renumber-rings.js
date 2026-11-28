/* 同心方环盘面的编号：外环→内环，每环从自己的左上角顺时针数 1,2,3…
 *
 *   node tools/renumber-rings.js --file levels/随机型关卡/03_三连环·各归各位（七黑）.json --rings 0:6,2:8,4:10 [--write]
 *
 * 为什么不是「阅读顺序」：这类盘是三圈同心的方环（螺旋），阅读顺序会在换行处从右端
 * 跳回左端（7 在右上、8 在左下那种），而且墙也占编号，玩家看到的是 1..7、9、11、12…
 * 一路跳号。沿环编号的好处：
 *   - 相邻编号在盘面上真的相邻，一圈数下来是条闭合的路；
 *   - 同一圈（同一种颜色的主带）是连续号段，一眼能看出"这块属于哪一圈"；
 *   - 墙不占号（墙不动，给它编号只会让人以为它能推）。
 * 默认只改 name（显示用），id 保持不变（页面高亮、写盘都按 id/key 走）。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return dflt;
  const v = process.argv[i + 1];
  return v && v[0] !== '-' ? v : true;
}
const has = n => process.argv.indexOf('--' + n) >= 0;

/** 环 [a,b] 上的顺时针序号 t（左上角 = 0，沿上边向右、右边向下、下边向左、左边向上） */
function ringT(a, b, x, y) {
  const L = b - a;
  if (y === a && x < b) return x - a;
  if (x === b && y < b) return L + (y - a);
  if (y === b && x > a) return 2 * L + (b - x);
  if (x === a && y > a) return 3 * L + (b - y);
  return -1;                                     // 不在环上（角点已由前两支覆盖）
}
function ringOf(a, b, x, y) {
  if (x < a || x > b || y < a || y > b) return false;
  return x === a || x === b || y === a || y === b;
}

const file = path.resolve(String(arg('file')));
const rings = String(arg('rings', '0:6,2:8,4:10')).split(',').map(s => s.split(':').map(Number));
const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
const lv = rec.level || rec;
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw);
const base = K.initialState(raw);

const items = [];
let skipped = 0;
for (let i = 0; i < L.pieces.length; i++) {
  const p = L.pieces[i];
  if (p.lock) { skipped++; continue; }                       // 墙不编号
  if (p.oris.length !== 1 || p.oris[0].cells.length !== 1) { skipped++; continue; }
  const x = base[i].x, y = base[i].y;
  let placed = null;
  for (let k = 0; k < rings.length && !placed; k++) {
    const [a, b] = rings[k];
    if (!ringOf(a, b, x, y)) continue;
    const t = ringT(a, b, x, y);
    if (t >= 0) placed = { i, ring: k, t };
  }
  if (!placed) { skipped++; continue; }
  items.push(placed);
}
items.sort((u, v) => (u.ring - v.ring) || (u.t - v.t));
items.forEach((it, n) => { it.name = String(n + 1); });

console.log('=== ' + (rec.name || path.basename(file)) + ' ===');
rings.forEach(([a, b], k) => {
  const seg = items.filter(it => it.ring === k);
  console.log('  环 ' + k + ' [' + a + '..' + b + ']：' + seg.length + ' 块 → ' +
    (seg.length ? seg[0].name + '…' + seg[seg.length - 1].name : '（空）'));
});
console.log('  未编号（墙/异形）：' + skipped + ' 块；共编号 ' + items.length + ' 块');

// 名字必须有、且不重复（页面按 name 显示，重复了玩家分不清）
const names = items.map(it => it.name);
if (new Set(names).size !== names.length) throw new Error('编号重复');
for (const it of items) lv.pieces[it.i].name = it.name;
if (has('prev')) {
  // 打印对照，便于人工核对：编号 → 坐标
  console.log('  ' + items.map(it => it.name + '@' + base[it.i].x + ',' + base[it.i].y).join('  '));
}

if (has('write')) {
  rec.level = lv;
  fs.writeFileSync(file + '.tmp', JSON.stringify(rec, null, 1) + '\n');
  fs.renameSync(file + '.tmp', file);
  console.log('  已写入 ' + path.relative(path.join(__dirname, '..'), file));
}
