/* 十字阵「严格下界」计算器：穷举所有 |D| ≤ K 的删集，用完整 BFS 判定可解性。
 *
 *   node tools/cross-lower.js --max 2
 *
 * 实测结论：
 *   k=0：1 个盘面 → 无解（c1 一步都动不了）
 *   k=1：64 个盘面（排除 c1）→ 全部穷尽、全部无解 ⇒ 严格下界 ≥ 2
 *   k=2：2016 个盘面 → 单个盘面状态数可达数百万（cap 30 万也跑不完），穷举法到此为止
 *
 * 为什么下界抬不起来（别再来回试）：
 *   c1 的最短路径是 34 步单调 R/D，脚印并集 |S| 能从 106（先右后下）压到 78（锯齿 RDRD…）。
 *   最紧的容量约束是 k ≥ (|S| - 80)/5：|S|=106 时给 6，但 c1 改走锯齿路（78 格）就归零 ——
 *   脚印之外还有 322 格，"让路块停车"够用。删块的双重收益（既减障碍又腾停车位）+ 已走过区域
 *   的分时复用，把所有面积/停车位型论证都消解掉了。所以最小值只能靠「上界下压」实测，不能靠
 *   「下界 + 二分」：给定 k 判定"是否存在可解删集"是 C(65,k) 的存在性搜索（k=8 时 4.4e9）。
 *
 * 得到的是严格下界：若 K 档全部无解，则最少删块数 ≥ K+1。
 */
const fs = require('fs');
const path = require('path');
const E = require('./cross-engine.js');

const SRC = path.join(__dirname, '..', '..', '待处理', '十字阵.txt');

function readPieces() {
  const txt = fs.readFileSync(SRC, 'utf8').replace(/^\uFEFF/, '');
  const src = JSON.parse(txt.slice(txt.indexOf('{')));
  return src.pieces.map(p => ({ id: p.id, x: p.x, y: p.y }));
}

/** 在 pieces 上跑完整 BFS；cap 用来防止状态爆炸（爆了就当「未判定」） */
function judge(pieces, cap) {
  const r = E.bfs(pieces, cap);
  return r.trunc ? 'unknown' : (r.ok ? 'solvable' : 'unsolvable');
}

/** 枚举大小为 k 的删集 */
function* combos(arr, k, start = 0, acc = []) {
  if (acc.length === k) { yield acc.slice(); return; }
  for (let i = start; i < arr.length; i++) {
    acc.push(arr[i]);
    yield* combos(arr, k, i + 1, acc);
    acc.pop();
  }
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const maxK = +(argOf('--max', 2));
  const cap = +(argOf('--cap', 400000));
  const base = readPieces();
  // c1 是目标块，删掉它没有意义，直接排除出候选
  const ids = base.map(p => p.id).filter(i => i !== 'c1');
  const t0 = Date.now();

  for (let k = 0; k <= maxK; k++) {
    let sol = 0, uns = 0, unk = 0, firstHit = null, n = 0;
    for (const del of combos(ids, k)) {
      n++;
      const left = base.filter(p => !del.includes(p.id));
      const v = judge(left, cap);
      if (v === 'solvable') { sol++; if (!firstHit) firstHit = del; }
      else if (v === 'unsolvable') uns++;
      else unk++;
      if (n % 200 === 0) {
        console.log('  k=' + k + ' ' + n + ' 个候选，可解 ' + sol + '，无解 ' + uns +
          '，未判定 ' + unk + '，' + ((Date.now() - t0) / 1000).toFixed(0) + 's');
      }
    }
    console.log('k=' + k + ' 共 ' + n + ' 个删集：可解 ' + sol + '，无解 ' + uns + '，未判定 ' + unk +
      (firstHit ? '  ← 首个可解：' + firstHit.join(',') : ''));
    if (sol > 0) { console.log('★ 下界 = ' + k + '（这一档已经可解）'); break; }
    if (unk > 0) { console.log('⚠ 有未判定档，下界不成立'); break; }
  }
  console.log('用时 ' + ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
