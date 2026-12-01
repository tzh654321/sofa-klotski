/* 十字阵：20×20 上几乎铺满的「十字块」密铺，只做删块处理，问最少删几块才有解
 *
 *   node tools/gen-cross-array.js --check
 *   node tools/gen-cross-array.js --del c7,c14,... --build
 *
 * ── 盘面为什么一步都动不了 ──
 *   十字块（五格 plus）按 x ≡ 2y (mod 5) 的格子点密铺，325/400 格被占，空位只剩外圈 75 格。
 *   任何一块要动一格，都要「前进方向那 3 格」空着，而那 3 格在密铺里全归邻居 ——
 *   实际开局全盘只有 1 步合法走法（右下角 c64 能往下挪一格），c1 一个方向都动不了。所以要删块。
 *
 * ── 走廊构造：删 18 块一定可解 ──
 *   把 c1 走过之处的整份脚印并起来叫走廊，与走廊相交的非 c1 块全删掉，c1 就能直着走过去。
 *   在 (0,0)→(17,17) 的单调路径上做分支限界，最小值 18（路径 R×14 DDRDRDRDD×11，34 步）。
 *   四方向、长度=34 的搜索同样得 18（83M 节点穷尽）。
 *
 * ── 18 远不是最少：删块会掏出空地，剩下的块能自己走进去让路 ──
 *   删 18 块之后的 47 块盘面上，有 58 处能完整放下一整块的空位。
 *   沿「上一档删集再还回一块」逐档下压（束搜索，tools/cross-min.js）实测：
 *       18 块 → 34 步（直走）        17 → 81 / 109 / 126 步
 *       16 → 188 步                  15 → 240 步        14 → 230 步
 *       13 → 152 步                  12 → 386 步        11 → 492 步
 *       10 → 395 步                   9 → 346 步         8 → 614 步  ← 当前关卡
 *   7 块的 8 个候选（8 块删集各还回一块）全部没搜到解。
 *   ⚠️ 束搜索是启发式（宽 100~200、每档几十万~几百万状态），**搜不到不等于无解**。
 *
 * ── 下界抬不起来（这就是为什么本题只能「上界下压」而不能「下界 + 二分」）──
 *   ① 穷举：k=0（1 个盘面）、k=1（64 个）全部无解并穷尽；k=2 起单盘面状态数就上百万，
 *      C(65,4)=63 万 —— 见 tools/cross-lower.js，穷举法到此为止。
 *   ② 容量论证：c1 的最短路径是 34 步单调 R/D，脚印并集 |S| 从 106（先右后下）到 78（锯齿）。
 *      能得到的最紧约束是 k ≥ (|S|-80)/5（|S|=106 时 = 6），但 c1 有权改走锯齿路把它归零 ——
 *      78 格的脚印之外还有 322 格，"让路块停车"完全够用，一块都不用删。
 *      「删块的双重收益」（既减障碍又腾停车位）+「已走过区域分时复用」把面积/停车位型
 *      下界全部消解掉。严格下界只能证到 2。
 *   ③ "给定 k 是否存在可解删集"是 C(65,k) 的存在性搜索（k=8 时 4.4e9），二分也压不下来；
 *      能可靠判定的是「给定删集可不可解」（搜到解即真）。所以正确形态是沿已知可行删集逐块减。
 *
 * ── 关卡 ──
 *   当前关卡 = 删 8 块那一版（57 块 / 614 步 / 80 分），解由 tools/cross-engine.js 的束搜索给出，
 *   落盘前逐步过 K.moves/K.apply 校验、末尾 K.isGoal 校验。
 *   配套工具：cross-min.js（批量下压）· cross-lower.js（穷举下界）· cross-beam2.js（可动性启发）
 *            cross-warm.js（前缀热启动）· cross-stage.js（分段束搜索）
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const E = require('./cross-engine.js');

const { W, H, CELLS } = E;
const SRC = path.join(__dirname, '..', '..', '待处理', '十字阵.txt');
const OUT = path.join(__dirname, '..', 'levels', '36_十字阵.json');

const argv = process.argv.slice(2);
const has = k => argv.includes(k);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };

function readSource() {
  const txt = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(txt.slice(txt.indexOf('{')));
}
const toPieces = src => src.pieces.map(p => ({ id: p.id, x: p.x, y: p.y }));

/** 初始空格里有多少位置能完整放下一整块（plus） */
function freePlusSpots(pieces) {
  const occ = new Int16Array(W * H).fill(-1);
  for (const p of pieces) for (const [dc, dr] of CELLS) occ[(p.y + dr) * W + (p.x + dc)] = 1;
  const spots = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let okp = true;
    for (const [dc, dr] of CELLS) {
      const c = x + dc, r = y + dr;
      if (c < 0 || r < 0 || c >= W || r >= H || occ[r * W + c] !== -1) { okp = false; break; }
    }
    if (okp) spots.push([x, y]);
  }
  return spots;
}

/** 开局合法走法数（0 = 一步都动不了） */
function legalMoveCount(pieces) {
  const occ = new Int16Array(W * H).fill(-1);
  E.occupancy(occ, Int8Array.from(pieces.flatMap(p => [p.x, p.y])), pieces.length);
  return E.moves(occ, Int8Array.from(pieces.flatMap(p => [p.x, p.y])), pieces.length).length;
}

/** 走廊覆盖：c1 走一条路，路上每个落点的整份脚印之并 → 与之相交的非 c1 块数（= 要删的块） */
function minCorridor(pieces, maxLen) {
  const idIndex = new Map(pieces.map((p, i) => [p.id, i]));
  const occ = new Int16Array(W * H).fill(-1);
  for (const p of pieces) for (const [dc, dr] of CELLS) occ[(p.y + dr) * W + (p.x + dc)] = idIndex.get(p.id);
  const cf = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = []; let bad = false;
    for (const [dc, dr] of CELLS) {
      const c = x + dc, r = y + dr;
      if (c < 0 || r < 0 || c >= W || r >= H) { bad = true; break; }
      const o = occ[r * W + c];
      if (o >= 0 && pieces[o].id !== 'c1') s.push(o);
    }
    cf.set(x + ',' + y, bad ? null : s);
  }
  let best = Infinity, bestPath = null, nodes = 0;
  const four = has('--four');
  const limit = +(argOf('--longest', 34));
  const walk = (x, y, mask, cost, trail) => {
    nodes++;
    const add = cf.get(x + ',' + y);
    if (add === null) return;                       // c1 在这里放不下（出界）
    let nm = mask, nc = cost;
    if (add.length) {
      nm = new Uint32Array(mask);
      for (const i of add) { const b = 1 << (i & 31), w = i >> 5; if (!(nm[w] & b)) { nm[w] |= b; nc++; } }
    }
    if (nc >= best) return;
    if (x === E.GX && y === E.GY) { best = nc; bestPath = trail.slice(); return; }
    if (trail.length + Math.abs(E.GX - x) + Math.abs(E.GY - y) > limit) return;
    const last = trail[trail.length - 1];
    const opts = four ? [['R', 1, 0], ['D', 0, 1], ['L', -1, 0], ['U', 0, -1]] : [['R', 1, 0], ['D', 0, 1]];
    const back = { R: 'L', L: 'R', D: 'U', U: 'D' };
    for (const [d, dx, dy] of opts) {
      if (last && d === back[last]) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      trail.push(d); walk(nx, ny, nm, nc, trail); trail.pop();
    }
  };
  walk(0, 0, new Uint32Array(3), 0, []);
  let del = [];
  if (bestPath) {
    const u = new Set();
    (cf.get('0,0') || []).forEach(i => u.add(pieces[i].id));
    let x = 0, y = 0;
    for (const s of bestPath) { x += s === 'R' ? 1 : 0; y += s === 'D' ? 1 : 0; (cf.get(x + ',' + y) || []).forEach(i => u.add(pieces[i].id)); }
    del = [...u];
  }
  return { best, path: bestPath, del, nodes };
}

/** 把束搜索给出的 (chain,dir) 序列翻译成引擎走法，并逐步校验 */
function verifySolution(src, del, path) {
  const lv = JSON.parse(JSON.stringify(src));
  lv.pieces = lv.pieces.filter(p => !del.includes(p.id));
  const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
  const L = K.parse(raw);
  let st = K.initialState(raw);
  const moves = [];
  for (const step of path) {
    const [dx, dy] = E.DELTA[step.d];
    // ⚠️ chain 的第一个元素才是「发起块」，排序会把它丢掉 —— 必须先把 i 取出来再排
    const i = step.chain[0];
    const ch = step.chain.slice().sort((a, b) => a - b);
    const mv = ch.length === 1 ? { i, t: 'm', dx, dy } : { i, t: 'p', dx, dy, chain: ch };
    const sig = ch => (ch || []).slice().sort((p, q) => p - q).join(',');
    const legal = K.moves(L, st).some(x => x.i === mv.i && x.t === mv.t && x.dx === mv.dx && x.dy === mv.dy &&
      sig(x.chain) === sig(mv.chain));
    if (!legal) throw new Error('第 ' + (moves.length + 1) + ' 步非法（' + JSON.stringify(mv) + '）');
    st = K.apply(st, mv);
    moves.push(mv);
  }
  if (!K.isGoal(L, st, raw.goals)) throw new Error('解法走完没达标');
  return { moves, L, raw };
}

function build(src, del, sol) {
  const TINT = ['#3f5b9e', '#3f7f9e', '#3f8f7a', '#6a7fa8', '#7a6fa0'];
  const lv = { name: '十字阵', w: src.w, h: src.h, goals: [], pieces: [] };
  for (const p of src.pieces) {
    if (del.includes(p.id)) continue;
    const q = { ...p };
    if (p.id === 'c1') { q.name = '破阵者'; q.color = '#e2243b'; q.hero = true; }
    else { q.name = '十字柱'; q.color = TINT[(p.x + p.y) % 5]; q.hero = false; }
    lv.pieces.push(q);
  }
  lv.goals = src.goals.map(g => ({ ...g, label: '出阵位' }));
  const note = '原盘是 20×20 上几乎铺满的 65 个十字块（五格密铺，只有外圈留了 75 个空格），' +
    '红块「破阵者」在左上角、要走到右下的出阵位——开局一步都动不了（全盘只有右下角那格能往下挪），' +
    '整盘几乎是刚性的，必须删块。删块会掏出空地，剩下的块能自己走进去让路，所以真正需要的删块数比' +
    '「清出一条直走廊」的 18 块少得多。沿「上一档删集再还回一块」逐档下压，实测删 18（直走廊）、17、16、15、14、' +
    '13、12、11、10、9、8 块都有解；再试 7 块的 8 个候选（8 块删集各还回一块）都没搜到。' +
    '本关用的是 ' + del.length + ' 块这一档（' + lv.pieces.length + ' 块盘面）。' +
    '破阵者仍是纯单调地右 17、下 17 走完全程，参考解 ' + sol.moves.length + ' 步（未证明最短）。';
  const rec = {
    set: '待分类', id: '待分类-36', lvKey: null, name: '十字阵',
    origin: '待处理/十字阵.txt',
    tip: '20×20 · ' + lv.pieces.length + ' 块十字石 · 破阵者出阵 · 参考解 ' + sol.moves.length +
      ' 步（原盘只删 ' + del.length + ' 块即可解）',
    note, source: 'designed',
    level: { ...lv, note },
    meta: null,
    solution: { solver: 'beam', optimal: false, steps: sol.moves.length, hands: 0, moves: sol.moves }
  };
  fs.writeFileSync(OUT, JSON.stringify(rec, null, 1) + '\n', 'utf8');
  return rec;
}

/** 用关卡里存的解法重算 meta（不跑 analyze：50+ 块局面状态数太大） */
function scoreFile() {
  const { execFileSync } = require('child_process');
  execFileSync(process.execPath, [path.join(__dirname, 'score-solution.js'), OUT], { stdio: 'inherit' });
  const rec = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  fs.writeFileSync(OUT, JSON.stringify(rec, null, 1) + '\n', 'utf8');
  return rec;
}

if (require.main === module) {
  const src = readSource();
  const base = toPieces(src);
  console.log('原盘：' + src.w + '×' + src.h + '、' + base.length + ' 块、占 ' + base.length * 5 + '/' + (W * H) + ' 格');
  console.log('开局合法走法数：' + legalMoveCount(base));
  console.log('初始空格里能完整放下一整块的位置：' + freePlusSpots(base).length + ' 处（原始盘面没有免费停车位）');

  const delArg = argOf('--del', null);
  if (delArg) {
    const del = delArg.split(',').map(s => s.trim()).filter(Boolean);
    const left = base.filter(p => !del.includes(p.id));
    console.log('\n按给定删块集：删 ' + del.length + ' 块 → 剩 ' + left.length + ' 块');
    console.log('  这副盘面里能放下一整块的位置：' + freePlusSpots(left).length + ' 处（块能挪进去让路）');
    const t0 = Date.now();
    let sol = null;
    const seeds = (argOf('--seeds', '11,22,33') + '').split(',').map(Number);
    for (const seed of seeds) {
      const r = E.beam(left, { W: +(argOf('--w', 110)), MAXD: +(argOf('--maxd', 900)), seed });
      console.log('  束搜索 seed ' + seed + ' → ' + (r.ok ? '★ ' + r.depth + ' 步' : '没搜到') +
        '（' + ((Date.now() - t0) / 1000).toFixed(0) + 's）');
      if (r.ok) { sol = r; break; }
      if (Date.now() - t0 > 240000) break;
    }
    if (!sol) throw new Error('这几个种子都没搜到解：换 --seeds / 调大 --w 再试（不代表无解）');
    const ver = verifySolution(src, del, sol.path);
    console.log('  逐步校验通过：' + ver.moves.length + ' 步（含推法 ' +
      ver.moves.filter(m => m.t === 'p').length + ' 个）');
    if (has('--build')) {
      const rec = build(src, del, ver);
      console.log('已写 ' + path.relative(path.join(__dirname, '..'), OUT) + '（' + rec.level.pieces.length + ' 块）');
      const scored = scoreFile();
      console.log('meta：' + scored.meta.score + ' 分 · ' + scored.meta.grade + ' · ' +
        scored.solution.steps + ' 步 / ' + scored.meta.hands + ' 手');
    }
    return;
  }

  if (has('--check')) {
    const t0 = Date.now();
    const r = minCorridor(base, +(argOf('--longest', 34)));
    console.log('\n走廊构造：最少删 ' + r.best + ' 块（' + r.nodes + ' 节点，' +
      ((Date.now() - t0) / 1000).toFixed(1) + 's）——这只是「直着走」的上界，不是最小删块数');
    console.log('路径：' + (r.path || []).join(''));
    console.log('删除集（' + r.del.length + '）：' + r.del.join(' '));
    return;
  }
  console.log('\n用 --check 看走廊构造，或 --del a,b,c --build 按指定删块集重建关卡');
}

module.exports = { readSource, toPieces, freePlusSpots, legalMoveCount, minCorridor, verifySolution, build, OUT };
