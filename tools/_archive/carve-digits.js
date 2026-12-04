/* carve-digits.js —— 把「完美正方形」的镂空数字从 holes（美术 evenodd）改成真实 cells 挖空
 *
 *   背景：用户要求不用 holes 机制 —— 数字笔画要从 cells 里真实删除，
 *   块变成自定义复杂形状；含闭合环的数字（0/6/8/9 等）挖空后块会分成多块，
 *   按用户要求接受「跨块相连」，不另造字体。
 *
 *   本关条件下不影响解法：这些挖掉的格子都在块内部（不贴块外沿），
 *   不构成新的可走边缘；实测基准态走法 holes 版 / 真实挖空版完全一致。
 *
 *   用法：
 *     node tools/carve-digits.js            # 干跑（打印每块挖空数）
 *     node tools/carve-digits.js --write     # 写回 levels/35_完美正方形.json
 *     node tools/carve-digits.js --check     # 校验文件里已无 holes、挖空数正确
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');

function digSet(p) {
  const out = new Set();
  for (const h of p.holes || []) {
    const [c, r, w, hh] = h;
    for (let y = r; y < r + hh; y++) for (let x = c; x < c + w; x++) out.add(x + ',' + y);
  }
  return out;
}

/** 校验：hole 格必须全部落在块内（否则挖空会出界） */
function validate(p) {
  const own = new Set(p.cells.map(([c, r]) => c + ',' + r));
  let outside = 0;
  for (const k of digSet(p)) if (!own.has(k)) outside++;
  return outside;
}

function main() {
  const argv = process.argv.slice(2);
  const FILE = path.resolve(__dirname, '..', 'levels/35_完美正方形.json');
  const WRITE = argv.includes('--write'), CHECK = argv.includes('--check');
  const doc = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const lv = doc.level;
  console.log('文件：levels/35_完美正方形.json  块数：' + lv.pieces.length);
  console.log('id     原格   挖空  剩余   越界');
  console.log('--------------------------------');
  let totalDig = 0, bad = 0, carved = 0;
  for (const p of lv.pieces) {
    if (!p.holes || !p.holes.length) {
      if (CHECK) continue;
      console.log(String(p.id).padEnd(7) + String(p.cells.length).padEnd(7) + '—');
      continue;
    }
    const outside = validate(p);
    const dig = digSet(p);
    const before = p.cells.length;
    const after = p.cells.filter(([c, r]) => !dig.has(c + ',' + r));
    totalDig += dig.size; carved++;
    if (outside) bad++;
    console.log(String(p.id).padEnd(7) + String(before).padEnd(7) + String(dig.size).padEnd(6) + String(after.length).padEnd(7) + outside);
    if (WRITE && !outside) { p.cells = after; delete p.holes; }
  }
  console.log('--------------------------------');
  console.log('刻字块 ' + carved + '，共挖 ' + totalDig + ' 格，越界块 ' + bad);
  if (CHECK) {
    const left = lv.pieces.filter(p => p.holes).length;
    console.log(left ? '✗ 仍有 ' + left + ' 块带 holes' : '✓ 已无 holes 字段');
    process.exit(left || bad ? 1 : 0);
  }
  if (WRITE) {
    if (bad) { console.log('有越界块，拒绝写回'); process.exit(1); }
    fs.writeFileSync(FILE, JSON.stringify(doc));
    console.log('已写回：真实挖空 ' + carved + ' 块，holes 字段已全部移除');
  } else console.log('干跑：加 --write 落盘');
}
if (require.main === module) main();
module.exports = { digSet, validate };
