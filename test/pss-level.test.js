/* 回归：待处理/完美正方形.txt → 35_完美正方形.json
 *   node test/pss-level.test.js
 *
 * 约束：最小的完美正方形（112×112，21 块边长互不相同的方块）；删掉一块当「必须留空」的目标；
 *       初始=复原局面 + 大量打乱步数。剩下 20 块的面积正好等于其余区域 ⇒ 空区目标 ≡ 全部归位。 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};
const rec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'levels', '35_完美正方形.json'), 'utf8'));
const lv = rec.level;

console.log('[1] 文件层：棋盘 / 块 / 打乱');
ok(rec.name === '完美正方形' && rec.id === '待分类-35', '命名与 id', [rec.name, rec.id]);
ok(lv.w === 112 && lv.h === 112, '112×112 棋盘', [lv.w, lv.h]);
ok(lv.pieces.length === 20, '21 块里删掉一块 → 20 块', lv.pieces.length);
ok(lv.pieces.every(p => p.shape === 'custom' && p.rot === false), '都是不可旋转的自绘块');
ok(lv.pieces.every(p => !p.lock && !p.chainOnly && !p.onceOnly), '全是普通滑块');
ok(lv.shuffle === true && lv.shuffleSteps >= 8000, '随机型：打乱步数够多', lv.shuffleSteps);
ok(lv.goals.length === 1 && Array.isArray(lv.goals[0].empty), '只有一条「留空」目标', lv.goals[0] && Object.keys(lv.goals[0]));

console.log('[2] 形状：边长互不相同 / 面积刚好补满');
const sideOf = p => Math.max(...p.cells.map(c => c[0])) + 1;
const sides = lv.pieces.map(sideOf).sort((a, b) => b - a);
ok(new Set(sides).size === 20, '20 块边长互不相同', sides.length - new Set(sides).size);
ok(lv.pieces.every(p => { const s = sideOf(p); return p.cells.length === s * s; }), '每块都是实心正方形');
const KNOWN = [2, 4, 6, 7, 8, 9, 11, 15, 16, 17, 18, 19, 24, 25, 27, 29, 33, 35, 37, 42, 50];
ok(KNOWN.every(s => sides.includes(s) || s === 50), '边长取自 21 阶完美正方形那一组');
const area = sides.reduce((a, s) => a + s * s, 0);
const hole = lv.goals[0].empty.length;
ok(area + hole === 112 * 112, '块面积 + 空区面积 = 整块棋盘', [area, hole]);
ok(hole === 50 * 50, '空区正好是 50×50', hole);

console.log('[3] 引擎层：基准态合法 / 空区判定 / 打乱后未达成');
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), base = K.initialState(raw);
const used = new Set(); let bad = 0;
L.pieces.forEach((p, i) => K.pieceCells(L, base, i).forEach(([x, y]) => {
  const k = x + ',' + y;
  if (x < 0 || y < 0 || x >= L.w || y >= L.h || used.has(k)) bad++;
  used.add(k);
}));
ok(bad === 0, '复原态：所有块在盘内且互不重叠', bad);
ok(used.size === area, '复原态覆盖的格数 = 块面积', used.size);
ok(K.isGoal(L, base, raw.goals), '复原态（空区留空）即达成');
const rngOf = s0 => { let s = s0 >>> 0 || 1; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; };
const log = [];
const scrambled = K.scramble(L, base, lv.shuffleSteps, { rng: rngOf(11), log });
ok(!K.isGoal(L, scrambled, raw.goals), '打乱后空区被占，目标未达成');
ok(log.length === lv.shuffleSteps && log.every(m => m.t === 'm'), '打乱全是单块平移（逆序列合法）', log.length);

console.log('[4] 逆序列一定能走回去（随机型关卡的参考解口径）');
const inv = [];
for (let i = log.length - 1; i >= 0; i--) inv.push({ i: log[i].i, t: 'm', dx: -log[i].dx, dy: -log[i].dy });
let cur = scrambled;
let illegal = 0, checked = 0;
for (let k = 0; k < inv.length; k++) {
  const m = inv[k];
  // 每一步都查 moves() 在 112×112 盘上要 3.5ms/次（2 万步 = 70 秒），抽样即可
  if (k < 200 || k % 500 === 0) {
    checked++;
    const pool = K.moves(L, cur);
    if (!pool.some(x => x.i === m.i && x.dx === m.dx && x.dy === m.dy)) illegal++;
  }
  cur = K.apply(cur, m);
}
ok(illegal === 0, '逆序列零非法步（抽检 ' + checked + ' 步）', illegal);
ok(K.isGoal(L, cur, raw.goals), '逆序列走完回到目标（空区留空）');

/* ── 镂空数字（纯美术）───────────────────────────────────────────
 * 每个方块内部用 3×5 像素字镂空刻出边长；洞只进填充路径（evenodd），不进 cells。
 * 所以要守住三件事：字形对得上、洞不越界不出块、玩法一点没变。 */
console.log('\n[5] 镂空边长数字');
const DIG = require('../tools/gen-pixel-digits.js');
const SIDE_MIN = 18;                     // 3×5 字两位数字最小要 14 格 + 两边各 2 格边框
const sideOf2 = p => Math.round(Math.sqrt(p.cells.length));

const holed = lv.pieces.filter(p => p.holes && p.holes.length);
const naked = lv.pieces.filter(p => !p.holes || !p.holes.length);
ok(holed.length >= 8, '刻了数字的块数', holed.length);
ok(naked.every(p => sideOf2(p) < SIDE_MIN), '没刻数字的都是小方块（' + SIDE_MIN + ' 以下）',
  naked.map(p => sideOf2(p)).sort((a, b) => a - b));
ok(holed.every(p => sideOf2(p) >= SIDE_MIN), '刻了数字的都够大',
  holed.map(p => sideOf2(p)).sort((a, b) => a - b));

let outOfBlock = 0, tooClose = 0, overlap = 0, shapeBad = 0;
for (const p of holed) {
  const side = sideOf2(p);
  const own = new Set();
  for (const [c, r, w, h] of p.holes) {
    if (c < 0 || r < 0 || c + w > side || r + h > side) outOfBlock++;
    if (c < 2 || r < 2 || c + w > side - 2 || r + h > side - 2) tooClose++;
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) {
      const k = x + ',' + y;
      if (own.has(k)) overlap++;
      own.add(k);
    }
  }
  // 洞的格集合必须正好是「边长数字」按 3×5 字形放大后的样子
  const want = DIG.holesFor(side);
  const wantSet = new Set();
  for (const [c, r, w, h] of want.rects) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) wantSet.add(x + ',' + y);
  if (!sameSet(own, wantSet)) shapeBad++;
}
ok(outOfBlock === 0, '所有洞都在块内', outOfBlock);
ok(tooClose === 0, '洞和块边至少隔 2 格（不留发丝边）', tooClose);
ok(overlap === 0, '洞与洞不重叠', overlap);
ok(shapeBad === 0, '洞的形状 = 3×5 像素数字（边长）', shapeBad);

// 解析后：art 带 eo 标记、填充里正好多出 holes.length 条洞子路径
ok(L.pieces.every((p, i) => !lv.pieces[i].holes ? !p.oris[0].art.eo : p.oris[0].art.eo === true),
  '有洞的块 art.eo = true，其余为假');
{
  const p = L.pieces[lv.pieces.findIndex(q => q.holes && q.holes.length)];
  const n = (p.oris[0].art.fill.match(/M/g) || []).length;
  const holeN = lv.pieces.find(q => q.holes && q.holes.length).holes.length;
  ok(n >= holeN + 1, '填充路径包含 ' + holeN + ' 条洞子路径', n);
}

// 玩法不变：把 holes 全删了重解析，同一盘面的合法走法必须一模一样
{
  const noHoles = JSON.parse(JSON.stringify(raw));
  noHoles.pieces.forEach(p => delete p.holes);
  const L0 = K.parse(noHoles);
  const key = ms => ms.map(m => [m.i, m.t, m.dx, m.dy, m.d || 0, m.ori == null ? '' : m.ori].join(':')).sort().join('|');
  const a = key(K.moves(L, base)), b2 = key(K.moves(L0, base));
  ok(a === b2, '去掉镂空后，复原态的合法走法完全一致', [a === b2]);
  const sa = K.pieceCells(L, base, 3).length, sb = K.pieceCells(L0, base, 3).length;
  ok(sa === sb, '占格数不变（洞不参与碰撞）', [sa, sb]);
}

console.log('\n' + (fail ? 'FAIL' : 'ALL PASS') + '  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

function sameSet(a, b) {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}
