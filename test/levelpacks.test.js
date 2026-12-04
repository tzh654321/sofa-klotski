/* 关卡包：一关一文件 + 打包数据一致
 *   1 目录结构：一个关卡集 = 一个文件夹，一关 = 一个 json
 *   2 每个文件都能解析、棋盘不越界不重叠、有名字
 *   3 文件里存了难度信息和解法；解法回放能到目标
 *   4 levelpacks.js 与文件夹内容一致（改了文件忘了重新打包会被这条抓住）
 *   5 四套关卡集齐全；华容之书的关都有来历（origin）
 *   node test/levelpacks.test.js
 */
const fs = require('fs');
const LIO = require('../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const { resolve } = require('../shapes.js');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : ''))); };

const ROOT = path.join(__dirname, '..', 'levels');
const SETS = ['待分类', '华容之书', '合移位', '推箱子', '迷宫', '随机型关卡'];
/* 「待分类」不是文件夹：没归类的关直接平铺在 levels/ 根目录 */
const ROOT_SET = '待分类';

global.window = global;            // 让 levelpacks.js（给浏览器写的脚本）能在 node 里跑
global.window = global;
require('../levelpacks.js');
const PACKS = global.LEVELPACKS;

/* 解法按需加载：主包只有 steps/hands，走法在 solutions/<关卡集>.js。
 * 测试里一次性全读进来（浏览器里是点「参考解法」时才注入）。 */
const SOL_DIR = path.join(__dirname, '..', 'solutions');
if (fs.existsSync(SOL_DIR)) {
  for (const f of fs.readdirSync(SOL_DIR)) {
    if (f.endsWith('.js')) require(path.join(SOL_DIR, f));
  }
}
const SOLS = global.LEVELSOLUTIONS || {};
const SOL = require('./_sol.js');

console.log('[1] 目录结构：关卡集 = 文件夹（待分类 = 根目录），一关 = 一个文件');
/* `_lab`（实验关）要算进来：页面能读到它；其它 `_xxx`（_trash 等）仍然跳过。
 * 与 tools/build-levelpacks.js 的 SET_WHITELIST 保持一致。 */
const LAB = '_lab';
const dirs = fs.readdirSync(ROOT).filter(d =>
  fs.statSync(path.join(ROOT, d)).isDirectory() && (d[0] !== '_' || d === LAB));
ok(dirs.length >= 5, 'levels/ 下有关卡集文件夹', dirs);
SETS.filter(s => s !== ROOT_SET).forEach(s => ok(dirs.indexOf(s) >= 0, '有「' + s + '」文件夹'));
ok(!fs.existsSync(path.join(ROOT, ROOT_SET)), '「待分类」不再是一个文件夹（关平铺在根目录）');

console.log('\n[2] 每个关卡文件都能用');
let bad = [];
const files = [];
const scanDir = (dir, rel) => {
  for (const f of fs.readdirSync(dir).filter(x => x[0] !== '_')) {
    // 关卡集里允许再套子文件夹（如 华容之书/中分最长）；根目录下的子文件夹本身就是关卡集，
    // 由下面按 dirs 逐个扫，别在这里重复进
    if (fs.statSync(path.join(dir, f)).isDirectory()) {
      if (rel) scanDir(path.join(dir, f), rel + '/' + f);
      continue;
    }
    if (!f.endsWith('.json')) continue;
    const p = path.join(dir, f);
    files.push(rel ? rel + '/' + f : f);
    try {
      const r = LIO.read(p);
      if (!r.name || !r.level) throw new Error('缺 name/level');
      const raw = resolve(JSON.parse(JSON.stringify(r.level)));
      const L = K.parse(raw), st = K.initialState(raw);
      if (L.w < 1 || L.h < 1) throw new Error('棋盘尺寸');
      const g = K.grid(L, st);
      if (g.some(v => v < -1 || v >= L.pieces.length)) throw new Error('占格表非法');
      const cellCount = K.pieces || null;
      // 叠放/越界检查：每个块的所有格都必须落在棋盘内
      for (let i = 0; i < L.pieces.length; i++) {
        for (const [c, rr] of K.pieceCells(L, st, i)) {
          if (c < 0 || rr < 0 || c >= L.w || rr >= L.h) throw new Error('块越界 ' + r.name);
        }
      }
    } catch (e) { bad.push((rel ? rel + '/' : '') + f + '：' + e.message); }
  }
};
scanDir(ROOT, null);                                  // 根目录 = 待分类
for (const set of dirs) scanDir(path.join(ROOT, set), set);
ok(bad.length === 0, '全部 ' + files.length + ' 个关卡文件合法', bad.slice(0, 4));

console.log('\n[3] 难度信息 + 解法');
const all = PACKS.reduce((a, p) => a.concat(p.levels), []);
// 主包里不能带走法；测试把走法从 solutions/ 接回来再回放
const packHasMoves = all.filter(l => l.solution && l.solution.moves && l.solution.moves.length);
for (const l of all) {
  // 解法在包里只是一条压缩串，这里解压成走法数组再往下走
  if (l.solution && !l.solution.moves && SOLS[l.key]) {
    const mv = SOL.decode(l.level, SOLS[l.key]);
    if (mv && mv.length) l.solution.moves = mv;
  }
}
const withMeta = all.filter(l => l.meta && l.meta.score != null);
const withSol = all.filter(l => l.solution && l.solution.steps > 0);
console.log('     ' + all.length + ' 关：有难度分 ' + withMeta.length + '，有解法 ' + withSol.length);
// 空盘是工具关、4阶数字华容道走抽样估算；「祭」「思之弥艰」在 120 万态上限内证不出最短解，
// v2 评分模型对"没证明出来的局面"直接不给分（不再编下限），所以允许 4 关没有分数
const noScore = all.filter(l => !(l.meta && l.meta.score != null)).map(l => l.set + '/' + l.name);
// 允许少数确实拿不到可信分数的关：未解深水关、以及只有未优化逆序上界的拼接关。
// 这些关的 meta.score 必须是 null，而不是 0 或凭随机轨迹估出的分。
const ALLOW_NO_SCORE = 8;
ok(withMeta.length >= all.length - ALLOW_NO_SCORE, '几乎每关都有难度分', { 无分: noScore });
// 随机型关卡每局都不一样，不存单一解法（难度分来自抽样）
const noSol = all.filter(l => !(l.solution && l.solution.steps > 0));
// 例外：2^4 是无目标的工具关（不能评分也不能求解）；_lab 的三连环系列是随机型实验关。
// 展览开幕 / 杂物清理 曾有解却被推箱 A* 误判 unsolvable（它把 onceOnly / chainOnly
// 都当单格箱子，无法表达「普通→一次被动→被动 可推 / 普通→被动→一次被动 不可推」）。
// solve-sokoban.js 已改走引擎原生 BFS，两关分别 95 / 49 步解出并回放达标，不再需要例外。
const KNOWN_UNSOLVABLE = ['2^4',
  '三连环·各归各位', '三连环·同色归位',
  '三连环·各归各位（七黑）', '三连环·同色归位（七黑）',
  '水星沸腾',
  // 03/06：landmark 求解器在有限预算内未取得完整解，meta.unsolved=true；
  // 这是“尚未解出”，不是“证明无解”，也不计分。
  '哼哼叨叨李婉妈妈', '横！刀！立！马！',
  // 十字阵系列：铺满盘面的十字块没有可解路线（原始文件只删 8 块才可解），属已知无解展示关。
  '十字阵', '十字阵·小'];
// 只含“打乱逆序上界”、没有可信难度分的随机型关，也不该有解法。
const NO_SCORE_UNSOLVED = all.filter(l => l.meta && l.meta.status === 'not-a-score').map(l => l.name);
const unknownNoSol = noSol.filter(l => !(l.level && l.level.shuffle) && !KNOWN_UNSOLVABLE.includes(l.name) && !NO_SCORE_UNSOLVED.includes(l.name));
ok(unknownNoSol.length === 0,
  '除随机型与已知无解关外每关都有解法', { 无解: noSol.map(l => l.name) });
// 抽三关把解法回放一遍，必须真的达成目标
let solved = 0, tried = 0;
for (const l of all.filter(x => x.solution && x.solution.steps > 0).slice(0, 60)) {
  if (tried >= 4) break;
  const mv = SOL.movesOf(l);
  if (!mv || !mv.length) continue;
  tried++;
  const raw = resolve(JSON.parse(JSON.stringify(l.level)));
  let st = K.initialState(raw);
  for (const m of mv) st = K.apply(st, m);
  const L = K.parse(raw);
  if (K.isGoal(L, st, raw.goals)) solved++;
  else console.log('     ' + l.name + ' 的解法没到目标');
}
ok(solved === tried, '随机抽的解法都能走到终点（' + solved + '/' + tried + '）', [solved, tried]);

console.log('\n[3.5] 开局局面必须干净：块之间不重叠、不出界');
// 自绘块的 cells 必须归一化到左上角（K.parse 会 norm 但不动 x/y）——
// 忘了归一化就会让块凭空平移、和邻居叠在一起，看着「叠放」、其实根本拖不动。
const dirty = [];
for (const l of all) {
  const raw = resolve(JSON.parse(JSON.stringify(l.level)));
  const L = K.parse(raw), st = K.initialState(raw);
  const seen = new Map();
  let dup = 0, out = 0;
  for (let i = 0; i < L.pieces.length; i++) {
    for (const [c, r] of K.pieceCells(L, st, i)) {
      const k = c + ',' + r;
      if (c < 0 || r < 0 || c >= L.w || r >= L.h) out++;
      if (seen.has(k)) dup++; else seen.set(k, i);
    }
  }
  if (dup || out) dirty.push({ 关: l.set + '/' + l.name, 重叠: dup, 出界: out });
}
ok(dirty.length === 0, '没有关卡在开局就叠块/出界', dirty.slice(0, 5));

console.log('\n[3.6] 存的解法回放时也不许出界 / 叠放');
// 「文件里的解法」和「这一关」不是同一版时（改过盘面、旧包配新关），播出来就是块满屏飞。
// 所以解法必须自己走一遍：每一步都在盘内、任何两块不重叠、最后真的达标。
const badSol = [];
for (const l of all) {
  if (!(l.solution && l.solution.moves && l.solution.moves.length)) continue;
  const raw = resolve(JSON.parse(JSON.stringify(l.level)));
  const L = K.parse(raw);
  let st = K.initialState(raw), oob = 0, dup = 0, badIdx = 0;
  for (const m of l.solution.moves) {
    if (!(m.i >= 0 && m.i < L.pieces.length)) { badIdx++; continue; }
    st = K.apply(st, m);
    const seen = new Set();
    for (let i = 0; i < L.pieces.length; i++) {
      for (const [c, r] of K.pieceCells(L, st, i)) {
        if (c < 0 || r < 0 || c >= L.w || r >= L.h) oob++;
        const k = c + ',' + r;
        if (seen.has(k)) dup++; else seen.add(k);
      }
    }
  }
  const goal = K.isGoal(L, st, raw.goals);
  if (oob || dup || badIdx || !goal) badSol.push({ 关: l.set + '/' + l.name, 出界: oob, 重叠: dup, 越界下标: badIdx, 达标: goal });
}
ok(badSol.length === 0, '每关存的解法都在盘内、不叠放、能达标', badSol.slice(0, 5));

console.log('\n[4] levelpacks.js 与文件夹一致');
const inPack = new Set();
PACKS.forEach(p => p.levels.forEach(l => inPack.add(l.file)));
const inDir = new Set(files);
const missing = files.filter(f => !inPack.has(f));
const extra = [...inPack].filter(f => !inDir.has(f));
ok(missing.length === 0, '文件夹里的每一关都打包进去了（改完记得 node tools/build-levelpacks.js）', missing.slice(0, 4));
ok(extra.length === 0, '打包数据里没有已删除的关', extra.slice(0, 4));

console.log('\n[4.5] 解法按需加载 + 首屏体积');
ok(packHasMoves.length === 0, '主包不带走法（首屏只加载关卡数据）', packHasMoves.slice(0, 3).map(l => l.name));
const needSol = all.filter(l => l.solution && l.solution.file);
const missingSol = needSol.filter(l => !(SOLS[l.key] && SOLS[l.key].length));
ok(needSol.length > 0, '有需要按需加载的解法', needSol.length);
ok(missingSol.length === 0, '每关的走法都在 solutions/ 里', missingSol.slice(0, 4).map(l => l.name));
const solStale = Object.keys(SOLS).filter(k => !all.some(l => l.key === k));
ok(solStale.length === 0, 'solutions/ 里没有已删除关的残留', solStale.slice(0, 4));
const packKB = fs.statSync(path.join(__dirname, '..', 'levelpacks.js')).size / 1024;
ok(packKB < 900, 'levelpacks.js 首屏预算 < 900 KB（当前 ' + packKB.toFixed(0) + ' KB）', packKB);

console.log('\n[5] 关卡集与来历');
SETS.forEach(s => {
  const p = PACKS.find(x => x.set === s);
  ok(!!p, '有关卡集「' + s + '」（可以暂时是空的）');
});
const book = PACKS.find(p => p.set === '华容之书');
ok(book && book.levels.length >= 30, '华容之书 ≥30 关', book && book.levels.length);
ok(book && book.levels.every(l => l.origin), '华容之书每关都记着来历（悬停能看到原名）');
const spec = PACKS.find(p => p.set === '随机型关卡');
const names2 = spec ? spec.levels.map(l => l.name) : [];
ok(spec && names2.indexOf('4阶数字华容道') >= 0 && names2.indexOf('织布机') >= 0,
  '4阶数字华容道、织布机在「随机型关卡」里', names2);
ok(!names2.some(n => n === '空盘'), '「空盘」已经删掉了', names2);
const shuffles = all.filter(l => l.level && l.level.shuffle);
ok(shuffles.length >= 2 && shuffles.every(l => (l.level.shuffleSteps | 0) > 0),
  '随机型关卡都带「打乱步数」属性', shuffles.map(l => l.name + ':' + l.level.shuffleSteps));
ok(spec && spec.levels.every(l => l.level.shuffle), '随机型关卡集里每一关都是随机的');
const seen = new Set();
let dup = [];
all.forEach(l => { if (seen.has(l.name)) dup.push(l.name); seen.add(l.name); });
ok(dup.length === 0, '关卡名字不重复', dup);

console.log('\n[5.5] 关卡里不再用斜半圆');
// 斜半圆是一整块 art：弧凸出到相邻格 0.207，占格表和真实几何对不上（引擎只按格子判碰撞）。
// 统一换成「小圆 + 两弓形」（每个组件都整格装在格子里），见 tools/replace-diagsemi.js
const semi = all.filter(l => (l.level.pieces || []).some(p => p.shape === 'diagSemi'));
ok(semi.length === 0, '没有关卡再用斜半圆', semi.map(l => l.name));

console.log('\n[6] levels.js 兼容层与关卡包一致');
/* levels.js 现在只是老 key（classic / sofaSeat…）→ 关卡包的兼容映射，
 * 不再单独维护一份几何。这里保证映射没写错、返回的是可安全修改的副本。 */
const LV = require('../lib/legacy-keys.js');
const normLv = lv => JSON.stringify((lv.pieces || []).map(p => [p.id, p.x, p.y, p.ori, p.shape || '', p.cells || null, p.lock ? 1 : 0, p.name]));
const lvKeys = Object.keys(LV).filter(k => typeof LV[k] === 'function' && k !== 'blank');
const noPackKey = lvKeys.filter(k => !all.some(l => l.key === k));
ok(noPackKey.length === 0, 'levels.js 的每个老 key 都能在关卡包里找到', noPackKey);
const drift = [];
all.filter(l => l.key && typeof LV[l.key] === 'function').forEach(l => {
  const code = LV[l.key]();
  if (normLv(code) !== normLv(l.level)) drift.push(l.name);
});
ok(drift.length === 0, '兼容层返回的布局和关卡包一致', drift.slice(0, 4));
if (lvKeys.length) {
  const a = LV[lvKeys[0]](), b = LV[lvKeys[0]]();
  if (a.pieces && a.pieces.length) a.pieces[0].x = -999;
  ok(!b.pieces || !b.pieces.length || b.pieces[0].x !== -999, '每次返回新副本（改一盘不会污染关卡包）');
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAILED') + '  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
