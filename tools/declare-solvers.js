/* 给每个关卡写上 level.solvers —— 声明用哪一个（或哪几个）求解器
 *
 *   node tools/declare-solvers.js [--dry]
 *
 * 判定只看关卡自己（不再让页面去猜）：
 *   solver==='hanoi' / solverJs=solve-hanoi.js / 有 nested  → ["hanoi"]
 *   solver==='loom'                                        → ["loom","shuffle"]
 *   4×4 / 15 块 / 单格目标                                  → ["p15"]
 *   shuffle 且 满盘只差一格（密铺单空位）                    → ["lockstep","shuffle"]
 *   其它 shuffle                                           → ["shuffle"]
 *   其余                                                    → ["bfs"]
 */
const fs = require('fs');
const path = require('path');
const LIO = require('./levelio.js');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

const ROOT = path.join(__dirname, '..', 'levels');
const DRY = process.argv.includes('--dry');

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const q = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name[0] !== '_' || e.name === '_lab') walk(q, out); continue; }
    if (e.name.endsWith('.json')) out.push(q);
  }
}

function isP15(lv) {
  return lv.w === 4 && lv.h === 4 && Array.isArray(lv.pieces) && lv.pieces.length === 15;
}

/** 是不是「单格滑块 + 锁墙 + 只差一个空格」的密铺盘（lockstep 只吃这种） */
function plainSlide(lv) {
  try {
    const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
    const L = K.parse(raw);
    return !!L.plainScramble;
  } catch (e) { return false; }
}

function declare(rec) {
  const lv = rec.level;
  if (!lv) return ['bfs'];
  if (lv.solver === 'hanoi' || lv.nested) return ['hanoi'];
  if (typeof lv.solverJs === 'string' && /solve-hanoi/.test(lv.solverJs)) return ['hanoi'];
  if (lv.solver === 'loom') return ['loom', 'shuffle'];
  if (isP15(lv)) return ['p15'];
  if (lv.shuffle) {
    // 单空位密铺盘可以用闭环三循环独立构造任意局面的解；其它随机关只能回放打乱逆序
    return plainSlide(lv) ? ['lockstep', 'shuffle'] : ['shuffle'];
  }
  return ['bfs'];
}

const files = [];
walk(ROOT, files);
const stat = {};
let changed = 0;
for (const f of files) {
  let rec;
  try { rec = LIO.read(f); } catch (e) { continue; }
  if (!rec || !rec.level) continue;
  const want = declare(rec);
  const now = Array.isArray(rec.level.solvers) ? rec.level.solvers : null;
  const same = now && now.length === want.length && now.every((x, i) => x === want[i]);
  const key = want.join('+');
  stat[key] = (stat[key] || 0) + 1;
  if (same) continue;
  rec.level.solvers = want;
  changed++;
  if (!DRY) LIO.write(f, rec);
}
console.log('写入 solvers 的关卡：' + changed + ' / ' + files.length + (DRY ? '（干跑）' : ''));
Object.keys(stat).sort((a, b) => stat[b] - stat[a]).forEach(k => console.log('  ' + k.padEnd(18) + stat[k] + ' 关'));
