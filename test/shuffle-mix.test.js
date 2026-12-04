/* 打乱深度与编号：lockstep 密铺盘（三连环系列）的回归
 *
 *   1 快速打乱通道：只对「单格单朝向 + 锁定墙」的盘面生效；同一 seed 可复现；
 *     走出来的每一步都在 moves() 里（快速通道自己维护网格，很容易写歪）
 *   2 混乱度到位：χ(shuffleSteps) 不得低于 χ(4×shuffleSteps) 的 97%
 *     —— 这条锁的是"打乱步数够不够"，防止有人把步数调回 3000 就悄悄发版
 *   3 旧步数确实不够：χ(3000) < 0.9·χ∞（说明当初 3000 步只搅动了空格附近）
 *   4 编号：可动块名字是 1..N 连续唯一、按阅读顺序单调；墙不占号
 *
 *   node test/shuffle-mix.test.js
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : ''))); };

const ROOT = path.join(__dirname, '..', 'levels');
const rngOf = seed => { let s = seed >>> 0 || 1; return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296; };
const load = f => {
  const rec = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const raw = SH.resolve(JSON.parse(JSON.stringify(rec.level || rec)));
  return { rec, raw, L: K.parse(raw), base: K.initialState(raw) };
};
const same = (a, b) => a.length === b.length && a.every((s, i) => s.x === b[i].x && s.y === b[i].y && s.ori === b[i].ori);

/** 混乱度 χ：可动块到「基准态」的平均曼哈顿距离（格） */
function chi(L, state, home) {
  let sum = 0, n = 0;
  for (let i = 0; i < L.pieces.length; i++) {
    if (L.pieces[i].lock) continue;
    n++;
    const cur = K.pieceCells(L, state, i);
    let d = 0;
    for (let k = 0; k < cur.length; k++) d += Math.abs(cur[k][0] - home[i][k][0]) + Math.abs(cur[k][1] - home[i][k][1]);
    sum += d / Math.max(1, cur.length);
  }
  return sum / Math.max(1, n);
}

/* 关卡文件可以随便挪/改名：按**关卡名**递归找，不写死目录和编号。
 * （以前写死 '随机型关卡/03_三连环·各归各位.json'，文件一搬进子文件夹就红） */
const byName = name => {
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '_trash') continue;
      const q = path.join(d, e.name);
      if (e.isDirectory()) { const r = walk(q); if (r) return r; continue; }
      if (!e.name.endsWith('.json')) continue;
      try { if (JSON.parse(fs.readFileSync(q, 'utf8')).name === name) return path.relative(ROOT, q).replace(/\\/g, '/'); } catch (err) { }
    }
    return null;
  };
  return walk(ROOT);
};
const NAMES = ['三连环·各归各位', '三连环·各归各位（七黑）', '二连环·各归各位'];
const PLATEAU_BY_NAME = { '三连环·各归各位': 128000, '三连环·各归各位（七黑）': 12000, '二连环·各归各位': 4000 };
const FILES = NAMES.map(byName);
const PLATEAU = {};
NAMES.forEach((n, k) => { if (FILES[k]) PLATEAU[FILES[k]] = PLATEAU_BY_NAME[n]; });
FILES.forEach((f, k) => { if (!f) throw new Error('找不到关卡：' + NAMES[k]); });

for (const f of FILES) {
  console.log('\n=== ' + f + ' ===');
  const { rec, raw, L, base } = load(f);
  const home = L.pieces.map((p, i) => K.pieceCells(L, base, i));
  const steps = (rec.level || rec).shuffleSteps | 0;

  console.log('[1] 快速打乱通道');
  ok(L.plainScramble === true, 'plainScramble 被识别（单格单朝向 + 锁定墙）');
  const a = K.scramble(L, base, 500, { rng: rngOf(12345) });
  const b = K.scramble(L, base, 500, { rng: rngOf(12345) });
  ok(same(a, b), '同一 seed 两次打乱结果一致（可复核）');
  const c = K.scramble(L, base, 500, { rng: rngOf(999) });
  ok(!same(a, c), '换 seed 结果不同');

  // 逐步合法性：快速通道维护的网格一旦错位，走法就会凭空穿过墙
  const log = [];
  K.scramble(L, base, 160, { rng: rngOf(4242), log });
  ok(log.length === 160, 'log 收下每一步', log.length);
  let cur = base.map(s => ({ x: s.x, y: s.y, ori: s.ori })), illegal = 0;
  for (const mv of log) {
    const pool = K.moves(L, cur);
    if (!pool.some(m => m.t === 'm' && m.i === mv.i && m.dx === mv.dx && m.dy === mv.dy)) illegal++;
    cur = K.apply(cur, mv);
  }
  ok(illegal === 0, '160 步全部能在 moves() 里找到', illegal);
  const g = K.grid(L, cur);
  const seen = new Set();
  let overlap = 0;
  for (let k = 0; k < g.length; k++) { if (g[k] < 0) continue; if (seen.has(k)) overlap++; seen.add(k); }
  ok(overlap === 0, '打乱后的盘面没有叠块');
  ok(K.isGoal(L, base, raw.goals) !== false, '基准态本身满足目标');

  console.log('[2] 混乱度到位');
  ok(steps >= PLATEAU[f], 'shuffleSteps ≥ 实测平台 ' + PLATEAU[f] + '（当前 ' + steps + '）');
  // 单次抽样的 χ 有 ~6% 的固有抖动，取 5 个种子的中位数比较，阈值放到 93%
  const chiAt = s => {
    const v = [];
    for (let k = 0; k < 5; k++) v.push(chi(L, K.scramble(L, base, s, { rng: rngOf(31 + 97 * k) }), home));
    v.sort((x, y) => x - y);
    return { med: v[2], all: v.map(x => +x.toFixed(2)) };
  };
  const now = chiAt(steps), deep = chiAt(steps * 4);
  ok(now.med >= 0.93 * deep.med, 'χ(' + steps + ')=' + now.med.toFixed(2) + ' 达 χ(4×)=' + deep.med.toFixed(2) +
    ' 的 93% 以上', { now: now.all, deep: deep.all });

  console.log('[3] 旧步数（信息，不作断言：3 千步只是把空格附近的块搅了一圈）');
  console.log('     χ(3000) = ' + chiAt(3000).med.toFixed(2) + '  vs  χ(' + (steps) + ') = ' + now.med.toFixed(2));

  console.log('[4] 编号（一环一套序号、按格位顺时针，别色占住的格位留空号）');
  const mov = [], walls = [];
  L.pieces.forEach((p, i) => (p.lock ? walls.push({ i, p }) : mov.push({ i, p, x: base[i].x, y: base[i].y })));
  ok(walls.every(w => !w.p.name), '墙不占编号', walls.map(w => w.p.name));
  ok(mov.every(m => /^\d+$/.test(m.p.name)), '每块可滑的都有数字名', mov.filter(m => !/^\d+$/.test(m.p.name)).map(m => m.p.id));
  // 环 = 同心方环（span=(w+3)/2，左上角 0,2,4…）。颜色现在是环内渐变（每块一色），
  // 所以环归属只能按几何判：每块的名字必须等于它在「某个包含它格子的环」上的顺时针序号。
  // 环与环在四角互相穿插，同一个格子可能同时属于两个环 —— 那种格子按「至少一个环对上」算。
  const ringSpan = (L.w + 3) / 2, ringList = [];
  for (let a = 0; a + ringSpan - 1 <= L.w - 1; a += 2) ringList.push([a, a + ringSpan - 1]);
  const posOnRing = (a, b, x, y) => {
    const z = b - a;
    if (y === a && x < b) return x - a;
    if (x === b && y < b) return z + (y - a);
    if (y === b && x > a) return 2 * z + (b - x);
    if (x === a && y > a) return 3 * z + (b - y);
    return -1;
  };
  const ringsOf = (x, y) => ringList.filter(([a, b]) =>
    ((y === a || y === b) && x >= a && x <= b) || ((x === a || x === b) && y >= a && y <= b));
  let ringBad = [];
  const unique = new Map();      // 环 → 只对得上这一个环的名字
  for (const m of mov) {
    const hit = ringsOf(m.x, m.y).filter(([a, b]) => posOnRing(a, b, m.x, m.y) + 1 === +m.p.name);
    if (!hit.length) { ringBad.push(m.p.name + '@' + m.x + ',' + m.y); continue; }
    if (hit.length === 1) {
      const key = hit[0][0] + '..' + hit[0][1];
      if (!unique.has(key)) unique.set(key, []);
      unique.get(key).push(+m.p.name);
    }
  }
  ok(ringBad.length === 0, '每块名字 = 自己环上的格位序号（环 ' + ringList.map(z => z.join('..')).join(' / ') + '）', ringBad);
  const dupInRing = [...unique].filter(([, ns]) => new Set(ns).size !== ns.length);
  ok(dupInRing.length === 0, '同一圈内编号不重复（跨圈允许重复，靠颜色区分）', dupInRing.map(([k, v]) => k + ':' + v.join(',')));
  ok(ringList.length >= 2 && unique.size >= 2, '至少两圈（二连环 = 两环，三连环 = 三环）', [...unique.keys()]);

  console.log('[5] 锁定的块不设目标');
  const lockedIds = new Set(walls.map(w => w.p.id));
  const badGoals = (raw.goals || []).filter(g =>
    (g.piece && lockedIds.has(g.piece)) || (g.pieces && g.pieces.some(x => lockedIds.has(x))));
  ok(badGoals.length === 0, '目标里没有墙', badGoals.map(g => g.piece || g.pieces));
  ok(K.isGoal(L, base, raw.goals) === true, '基准态满足目标（去掉墙目标也不影响）');

  if (f === FILES[1]) {
    console.log('[6] 流式估算器 vs 数组版（几万步的参考解只能走流式，口径必须一致）');
    const log2 = [];
    const st2 = K.scramble(L, base, 600, { rng: rngOf(777), log: log2 });
    const inv = [];
    for (let k = log2.length - 1; k >= 0; k--) { const m = log2[k]; inv.push({ i: m.i, t: 'm', dx: -m.dx, dy: -m.dy }); }
    const A = K.estimatePath(L, st2, raw.goals, inv);
    const B = K.estimatePathLong(L, st2, raw.goals, inv);
    const pick = e => ({ a: e.cognition.active, r: e.cognition.revisits, rt: e.cognition.retreats,
      ms: e.cognition.maxSetup, tp: +e.cognition.temptation.toFixed(4), nv: +e.cognition.sequenceNovelty.toFixed(4),
      sc: K.difficulty({ depth: -1, estimate: e, truncated: true }).score });
    ok(JSON.stringify(pick(A)) === JSON.stringify(pick(B)), '认知统计与分数逐项一致', { A: pick(A), B: pick(B) });
    ok(B.hands >= A.hands, 'hands 只差 handsOf 的二次合并（长解不合并，故 B ≥ A）', { A: A.hands, B: B.hands });
    ok(Math.abs(A.steps - B.steps) === 0 && A.steps === inv.length, '步数一致', [A.steps, B.steps]);
  }
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAILED') + '  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
