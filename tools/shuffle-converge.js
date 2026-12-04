const LIO = require('./levelio.js');
/* 随机型关卡：打乱多少步才算「乱透了」
 *
 *   node tools/shuffle-converge.js --file levels/随机型关卡/03_三连环·各归各位（七黑）.json
 *   node tools/shuffle-converge.js --file <关> --seeds 8 --steps 500,1000,...,128000 --write
 *
 * 为什么要这个工具：`shuffleSteps` 拍脑袋定 3000，看起来每块都挪了，实际只搅动了
 * 空格附近的一小片 —— 滑块盘的混合时间随格数平方涨，11×11 密铺盘是几万步量级。
 *
 * 混乱度 χ（每格平均离家距离，单位=格）：
 *   χ(s) = 1/N · Σ_块 Manhattan(块当前格, 块在**基准态**的格)
 *   为什么用基准态而不是 goals：打乱是从基准态出发的随机游走，"乱没乱"问的是
 *   「离开家有多远」，与通关条件无关（同色可互换的版本里 goals 很宽松，拿它量
 *   混乱度会永远只有一两格）。多格异形块逐格对应求平均。
 *   不用「错误块数」：它三千步就顶到 93%，看着"已经乱了"，其实全是挪了一格的邻居。
 *
 * 判稳：χ 在对数步数上单调上升并趋近饱和值 χ∞。
 *   单次抽样的 χ 本身有 ~6% 的抽样噪声（一局随机排列的固有抖动，不是没混匀），
 *   所以用两种口径交叉确认：
 *   - 相邻两档（步数×2）χ 的增幅 < tol；
 *   - χ(s) ≥ 98%·χ∞，χ∞ 取最大三档的均值（阶梯要拉得足够高，否则平台会被截断）。
 * 满足的最小步数就是推荐值；工具把整条曲线打出来，好核对是平台不是巧合。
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
const ROOT = path.join(__dirname, '..');

const SEEDS = Math.max(2, +(arg('seeds', 8)) || 8);
const TOL = Math.max(0.002, +(arg('tol', 0.01)) || 0.01);
const LADDER = String(arg('steps', '1000,2000,4000,8000,16000,32000,64000,128000'))
  .split(',').map(Number).filter(n => n > 0).sort((a, b) => a - b);

function rngOf(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; }

/** 每块的目标格候选：单块目标 = 一个 cells 集合；同色组目标 = 该色所有 spots */
function goalTargets(L, raw) {
  const out = L.pieces.map(() => null);
  const idxOf = L.of;
  for (const g of raw.goals || []) {
    if (g.piece) {
      const i = idxOf[g.piece]; if (i == null) continue;
      out[i] = [g.cells.map(c => [c[0], c[1]])];
    } else if (g.pieces) {
      const cands = (g.spots || []).map(sp => (Array.isArray(sp[0]) ? sp.map(c => [c[0], c[1]]) : [sp]));
      for (const pid of g.pieces) { const i = idxOf[pid]; if (i != null) out[i] = cands; }
    }
  }
  return out;
}

function cellsOf(L, state, i) { return K.pieceCells(L, state, i); }

/** 一块到某个候选目标的距离：逐格 min 匹配再取平均（块≤9 格，枚举置换不必） */
function cellDist(a, b) {
  let sum = 0;
  for (const [c, r] of a) {
    let best = 1e9;
    for (const [cc, rr] of b) best = Math.min(best, Math.abs(c - cc) + Math.abs(r - rr));
    sum += best;
  }
  return sum / Math.max(1, a.length);
}
const sameCells = (a, b) => a.length === b.length &&
  a.map(p => p.join(',')).sort().join(';') === b.map(p => p.join(',')).sort().join(';');

function chaos(L, state, home) {
  let sum = 0, movable = 0;
  for (let i = 0; i < L.pieces.length; i++) {
    if (L.pieces[i].lock) continue;                 // 墙不会动，不计入混乱度
    movable++;
    sum += cellDist(cellsOf(L, state, i), home[i]);
  }
  return { disp: sum / Math.max(1, movable) };
}

/** 错误块数（只作旁证：对 goals 的达标率，不是混乱度） */
function wrongRate(L, state, targets) {
  let wrong = 0, n = 0;
  for (let i = 0; i < L.pieces.length; i++) {
    const t = targets[i]; if (!t || L.pieces[i].lock) continue;
    n++;
    const cur = cellsOf(L, state, i);
    if (!t.some(cand => sameCells(cur, cand))) wrong++;
  }
  return wrong / Math.max(1, n);
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) * (x - m)))); };

const file = path.resolve(String(arg('file')));
const rec = JSON.parse(fs.readFileSync(file, 'utf8'));
const lv = rec.level || rec;
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw);
const base = K.initialState(raw);
const targets = goalTargets(L, raw);
const home = L.pieces.map((p, i) => cellsOf(L, base, i));
const cur = lv.shuffleSteps | 0;

console.log('=== ' + (rec.name || path.basename(file)) + '（' + L.w + '×' + L.h + '，' +
  L.pieces.length + ' 块）===');
console.log('  当前 shuffleSteps = ' + cur + (L.plainScramble ? '（快速打乱通道）' : '（通用 moves 通道）'));
console.log('  步数      混乱度χ(格)   种子sd   相对sd   达标块%');
const rows = [];
for (const s of LADDER) {
  const disp = [], wrong = [];
  for (let k = 0; k < SEEDS; k++) {
    const st = K.scramble(L, base, s, { rng: rngOf(7919 * (k + 1) + s) });
    disp.push(chaos(L, st, home).disp);
    wrong.push(1 - wrongRate(L, st, targets));
  }
  const m = mean(disp), d = sd(disp);
  rows.push({ s, disp: m, sd: d, rel: d / Math.max(1e-9, m), wrong: mean(wrong) * 100 });
  console.log('  ' + String(s).padStart(7) + '   ' + m.toFixed(3).padStart(11) + '   ' +
    d.toFixed(3).padStart(6) + '   ' + (d / Math.max(1e-9, m) * 100).toFixed(1).padStart(5) + '%   ' +
    (mean(wrong) * 100).toFixed(1).padStart(6) + '%');
}

const top3 = rows.slice(-3);
const CHI_INF = mean(top3.map(r => r.disp));
const plateauFrom = rows.find(r => r.disp >= 0.98 * CHI_INF);
let rec0 = null;
if (plateauFrom) {
  // 到位之后再看一档：两档都在 98% 以上才算平台（防单个抽样抖动误判）
  const i0 = rows.indexOf(plateauFrom);
  const nxt = rows[i0 + 1];
  if (nxt && nxt.disp >= 0.98 * CHI_INF) rec0 = { at: plateauFrom.s, chi: plateauFrom.disp };
}
console.log('\n  χ∞ ≈ ' + CHI_INF.toFixed(2) + ' 格（取最大三档均值）；判稳口径：χ ≥ 98%·χ∞ 且下一档也在 98% 以上');
if (!rec0) {
  const last = rows[rows.length - 1], prev = rows[rows.length - 2];
  console.log('  ！到 ' + last.s + ' 步还没平：请加大 --steps（当前 χ=' + last.disp.toFixed(2) +
    '，与上一档 +' + ((last.disp / prev.disp - 1) * 100).toFixed(1) + '%）');
} else {
  console.log('  → 推荐 shuffleSteps = ' + rec0.at + '（χ=' + rec0.chi.toFixed(2) +
    '，χ∞ 的 ' + (rec0.chi / CHI_INF * 100).toFixed(1) + '%；当前文件是 ' + cur + ' 步）');
}

if (has('write') && rec0) {
  lv.shuffleSteps = rec0.at;
  rec.level = lv;
  fs.writeFileSync(file + '.tmp', LIO.recText(rec));
  fs.renameSync(file + '.tmp', file);
  console.log('  已写入 ' + path.relative(ROOT, file) + '  shuffleSteps=' + rec0.at);
}
