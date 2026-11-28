/* 给盘面上的可动块重编序号（墙不占号）
 *
 *   node tools/renumber-pieces.js --file <关> [--mode colorring|read|ring] [--write]
 *
 * 三种口径：
 *   colorring（三色螺旋用这个）：一色一圈，按**格位**顺时针编号，左上角 = 1。
 *                每个块只数自己那一圈的格位；被别色块占住的格位留空号 ——
 *                所以红圈是 1..24 但缺 9、15（那两个格位上蹲着黄块和青块）。
 *                这跟「红环 1–24」的手工编号逐格一致：红(6,2) 是黄块 → 红圈跳过 9。
 *   read：阅读顺序 —— 只看可动的单格块，按「先上后下、先左后右」数 1,2,3…
 *         墙（lock）不占号：墙不会动，给它编号只会让玩家以为它能推。
 *   ring：外环→内环，每环按剩余格位连续编号（不留空号）。
 * 三种口径都只改 name（显示用），id 保持不变 —— 页面高亮、写盘都按 id/key 走。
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

function ringT(a, b, x, y) {
  const S = b - a;
  if (y === a && x < b) return x - a;
  if (x === b && y < b) return S + (y - a);
  if (y === b && x > a) return 2 * S + (b - x);
  if (x === a && y > a) return 3 * S + (b - y);
  return -1;
}
const onRing = (a, b, x, y) => x >= a && x <= b && y >= a && y <= b && (x === a || x === b || y === a || y === b);

const file = path.resolve(String(arg('file')));
const mode = String(arg('mode', 'read'));
const rings = String(arg('rings', '0:6,2:8,4:10')).split(',').map(s => s.split(':').map(Number));
const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
const lv = rec.level || rec;
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw);
const base = K.initialState(raw);

const movable = [];
let walls = 0, others = 0;
for (let i = 0; i < L.pieces.length; i++) {
  const p = L.pieces[i];
  if (p.lock) { walls++; p.name = ''; continue; }             // 墙不编号，名字清掉
  if (p.oris.length !== 1 || p.oris[0].cells.length !== 1) { others++; p.name = ''; continue; }
  movable.push({ i, x: base[i].x, y: base[i].y, color: p.color });
}

let ringGroups = null;
if (mode === 'colorring') {
  // 一色一圈：用该色块的包围盒当环（三色螺旋里每色恰好是一个正方形环）
  const byColor = new Map();
  for (const m of movable) {
    if (!byColor.has(m.color)) byColor.set(m.color, []);
    byColor.get(m.color).push(m);
  }
  ringGroups = [];
  for (const [color, list] of byColor) {
    const xs = list.map(m => m.x), ys = list.map(m => m.y);
    const a = Math.min(...xs), b = Math.max(...xs);
    const a2 = Math.min(...ys), b2 = Math.max(...ys);
    if (a !== a2 || b !== b2) { console.log('  ！' + color + ' 的包围盒不是正方形，退回连续环编号'); continue; }
    for (const m of list) {
      const t = ringT(a, b, m.x, m.y);
      m.name = t < 0 ? '' : String(t + 1);      // t+1 = 该环的格位序号（1 起）
    }
    ringGroups.push({ color, a, b, list });
  }
}

if (mode === 'ring') {
  for (const m of movable) {
    m.ring = -1; m.t = 1e9;
    for (let k = 0; k < rings.length; k++) {
      const [a, b] = rings[k];
      if (!onRing(a, b, m.x, m.y)) continue;
      const t = ringT(a, b, m.x, m.y);
      if (t < 0) continue;
      m.ring = k; m.t = t; break;
    }
  }
  movable.sort((u, v) => (u.ring - v.ring) || (u.t - v.t) || (u.y - v.y) || (u.x - v.x));
} else if (mode !== 'colorring') {
  movable.sort((u, v) => (u.y - v.y) || (u.x - v.x));
}
if (mode !== 'colorring') movable.forEach((m, n) => { m.name = String(n + 1); });

console.log('=== ' + (rec.name || path.basename(file)) + ' · ' + mode + ' ===');
if (mode === 'ring') {
  rings.forEach(([a, b], k) => {
    const seg = movable.filter(m => m.ring === k);
    console.log('  环 ' + k + ' [' + a + '..' + b + ']：' + seg.length + ' 块 → ' +
      (seg.length ? seg[0].name + '…' + seg[seg.length - 1].name : '（空）'));
  });
}
if (mode === 'colorring' && ringGroups) {
  for (const g of ringGroups) {
    const per = 4 * (g.b - g.a);
    const have = g.list.filter(m => m.name).length;
    const gaps = [];
    for (let t = 0; t < per; t++) {
      if (!g.list.some(m => +m.name === t + 1)) gaps.push(t + 1);
    }
    console.log('  ' + g.color + ' 环 [' + g.a + '..' + g.b + ']：' + per + ' 个格位，' + have +
      ' 块，缺号 ' + (gaps.length ? gaps.join(',') : '无'));
  }
}
const stray = movable.filter(m => m.ring === -1);
if (mode === 'ring' && stray.length) console.log('  ！不在任何环上：' + stray.length + ' 块');
console.log('  编号 ' + movable.length + ' 块；墙 ' + walls + ' 块（不编号）；其他 ' + others + ' 块');
console.log('  ' + movable.map(m => (m.name || '—') + '@' + m.x + ',' + m.y).join('  '));

if (has('write')) {
  for (const m of movable) lv.pieces[m.i].name = m.name;
  for (const p of lv.pieces) if (p.lock && p.name) p.name = '';
  rec.level = lv;
  fs.writeFileSync(file + '.tmp', JSON.stringify(rec, null, 1) + '\n');
  fs.renameSync(file + '.tmp', file);
  console.log('  已写入 ' + path.relative(path.join(__dirname, '..'), file));
}
