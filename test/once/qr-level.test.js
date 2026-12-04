/* 回归：待处理/二维码.txt → 40_二维码.json
 *   node test/once/qr-level.test.js
 *
 * 约束：初始态就是完整可扫的 SOFA 二维码（version 5, 37×37, ERROR_CORRECT_L, mask 0），
 *       全部 105 块可动；单滑块单目标（游码→目标格），目标态不要求是二维码。
 *       参考解 350 步 / 58 手：目标格在「单块窗口」内不可达，必须让周围码点块接力腾路，
 *       故反复换手（hands 高）。用轻量接力求解（单状态内存、无搜索树）构造，回放合法。 */
const fs = require('fs');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const K = require('../../sofa-klotski.js');
const SH = require('../../shapes.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};

// SOFA QR v5 矩阵（python-qrcode: version=5, EC=L, mask=0, border=0）
const QR_MATRIX = [
  "1111111000100010001000100010001111111",
  "1000001001000100010001000100001000001",
  "1011101010010001000100010001001011101",
  "1011101001001100110011001100101011101",
  "1011101001001100110011001100101011101",
  "1000001000111011101110111011101000001",
  "1111111010101010101010101010101111111",
  "0000000010010001000100010001000000000",
  "1110111110001000100010001000111000100",
  "0010000101011101110111011101110010100",
  "1101001111011011101110111011101000001",
  "1011010110001110111011101110100010100",
  "0101011101110011001100110011001110101",
  "1110100011010011001100110011000101010",
  "0001111110100100010001000100010111110",
  "1001000101110001000100010001011101011",
  "0010101110101000100010001000110011110",
  "0101000000111101110111011101110010110",
  "0100001010111011101110111011101000001",
  "0011010011101110111011101110100010111",
  "0010101010010011001100110011001110100",
  "0101110101110011001100110011000101000",
  "0001101000100100010001000100010111111",
  "1100010001010001000100010001011101000",
  "1011111001001000100010001000110011111",
  "0110100110011101110111011101110010110",
  "1010001110011011101110111011101000011",
  "0111000101001110111011101110100010110",
  "1011111100010011001100110011111110101",
  "0000000011110011001100110010100011000",
  "1111111011000100010001000100101011111",
  "1000001010110001000100010001100011011",
  "1011101011001000100010001000111111101",
  "1011101000111101110111011100010000110",
  "1011101010111011101110111010111010001",
  "1000001011001110111011101111001000111",
  "1111111010110011001100110011000010101",
];

const FILE = path.join(__dirname, '..', '..', 'levels', '40_二维码.json');
const rec = LIO.read(FILE);
const lv = rec.level;

console.log('[1] 文件层：命名 / 棋盘 / 单目标 / 全块可动');
ok(rec.name === '二维码' && rec.id === '待分类-40', '命名与 id', [rec.name, rec.id]);
ok(lv.w === 37 && lv.h === 37, '37×37 棋盘', [lv.w, lv.h]);
ok(lv.pieces.length === 105, '105 个自定义码点块', lv.pieces.length);
ok(lv.goals.length === 1 && lv.goals[0].piece && Array.isArray(lv.goals[0].cells),
  '单滑块单目标', lv.goals && Object.keys(lv.goals[0] || {}));
const movable = lv.pieces.filter(p => !p.lock), locked = lv.pieces.filter(p => p.lock);
ok(movable.length === 105 && locked.length === 0, '全部 105 块可动（无锁定块）', [movable.length, locked.length]);
ok(lv.pieces.every(p => p.chainOnly !== true && p.onceOnly !== true), '全是普通滑块（非被动/一次被动）');
ok(lv.pieces.find(p => p.id === lv.goals[0].piece), '目标块存在');
ok(lv.pieces.every(p => p.shape === 'custom' && p.rot === false), '都是不可旋转自绘块');

console.log('[2] 二维码矩阵：初始态就是完整可扫 SOFA 码');
function gridOf(cellsSet) {
  return QR_MATRIX.map((_, y) => {
    let s = '';
    for (let x = 0; x < lv.w; x++) s += cellsSet.has(x + ',' + y) ? '1' : '0';
    return s;
  });
}
const goalSet = new Set(lv.goals[0].cells.map(c => c[0] + ',' + c[1]));
ok(goalSet.size === 1, '目标只有一格（1×1 游码目标位）');
const raw = SH.resolve(JSON.parse(JSON.stringify(lv))), L = K.parse(raw), st0 = K.initialState(raw);
const occ0 = new Set();
L.pieces.forEach((p, i) => K.pieceCells(L, st0, i).forEach(([x, y]) => occ0.add(x + ',' + y)));
const ti = L.pieces.findIndex(p => p.id === lv.goals[0].piece);
const goalKey = goalSet.values().next().value;
// 初始占格 == 完整二维码矩阵（开局可扫）
const initGrid = gridOf(occ0);
ok(initGrid.join('\n') === QR_MATRIX.join('\n'), '初始态占格 == 完整 SOFA 二维码矩阵（可解码）');
ok(!K.isGoal(L, st0, raw.goals), '开局未达成（游码不在目标位）');

console.log('[3] 引擎层：参考解回放 / 手数 / 接力必要性 / 占格合法');
ok(occ0.size === QR_MATRIX.join('').split('').filter(c => c === '1').length,
  '开局占格数 == 二维码黑格数', occ0.size);
const moves = rec.solution.moves;
ok(moves.length === 350, '参考解 350 步', moves.length);
ok(rec.solution.hands === 58 && rec.solution.hands >= 30, '58 手（≥30 手要求）', rec.solution.hands);
ok(K.handsOf(L, undefined, moves).length === 58, '引擎复核 hands=58');
ok(rec.solution.optimal === false, '标注非最优（参考解口径）');
let st = st0, illegal = 0, grid = K.grid(L, st);
for (const m of moves) {
  const ms = K.moves(L, st, grid);
  if (!ms.some(x => x.i === m.i && x.t === m.t && x.dx === m.dx && x.dy === m.dy &&
    JSON.stringify(x.chain || []) === JSON.stringify(m.chain || []))) illegal++;
  st = K.apply(st, m); grid = K.grid(L, st);
}
ok(illegal === 0, '全块可动盘面回放零非法步', illegal);
ok(K.isGoal(L, st, raw.goals), '回放结束游码到达目标');
// 窗口优化：只激活目标块时的 BFS 状态数应很小（证明"惰性块规约"有效）
const lock = new Set();
L.pieces.forEach((p, i) => { if (i !== ti) K.pieceCells(L, st0, i).forEach(([x, y]) => lock.add(x + ',' + y)); });
const goalKey2 = goalKey;
const [gx, gy] = goalKey2.split(',').map(Number);
const sx = L.pieces[ti].x, sy = L.pieces[ti].y;
const dist = new Map([[sx + ',' + sy, 0]]), q = [[sx, sy]];
while (q.length) {
  const [x, y] = q.shift(), d = dist.get(x + ',' + y);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
    if (dist.has(k) || lock.has(k) || nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
    dist.set(k, d + 1); q.push([nx, ny]);
  }
}
ok(dist.size < 400, '游码单块可达格极少（' + dist.size + ' < 400，被码点墙围住）');
ok(!dist.has(goalKey2), '目标格单块窗口不可达（→ 必须多块接力腾路，hands 才高）');

console.log('[4] 关卡包与页面');
const packs = fs.readFileSync(path.join(__dirname, '..', '..', 'levelpacks.js'), 'utf8');
ok(packs.includes('待分类-40'), '关卡包含 待分类-40');
(async () => {
  const { launch } = require('../cdp');
  let b;
  try {
    b = await launch(path.join(__dirname, '..', '..', 'index.html'));
    const r = JSON.parse(await b.evalJs(`(function(){
      const e=lib.find(x=>(x.name||'')==='二维码');
      if(!e)return JSON.stringify({err:'level not found'});
      loadLevel(e.level); mode='play';
      return JSON.stringify({pieces:L.pieces.length, goal:document.querySelectorAll('#gGoalTop path,#gGoalTop rect').length});
    })()`));
    ok(!r.err, '页面载入二维码关', r.err);
    ok(r.pieces === 105, '页面绘制 105 块', r.pieces);
  } catch (e) { ok(false, '页面载入异常', String(e && e.message || e)); }
  if (b) b.close();
  console.log('ALL PASS ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
