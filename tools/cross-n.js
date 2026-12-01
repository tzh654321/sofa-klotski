/* 任意 N×N 的「十字密铺」盘面 + 最少删块数
 *
 *   node tools/cross-n.js --n 10
 *   node tools/cross-n.js --n 10 --max 4 --w 80 --maxd 400
 *
 * ── 盘面怎么来的 ──
 *   十字块（五格 plus）按 x ≡ 2y (mod 5) 的格子点铺，块的 3×3 边界框要落在盘内
 *   （所以 x,y ≤ N-3）。N=20 时是 65 块 / 325 格；N=10 时是 13 块 / 65 格。
 *   c1 是左上角 (0,0) 那一个，目标在右下角 (N-3,N-3)。
 *
 * ── 怎么判「最少删几块」──
 *   k 从 0 往上，枚举 C(块数-1, k) 个删集：
 *     k=0 用完整 BFS —— 原盘几乎刚性，状态数只有个位数，能真正穷尽，所以「无解」是严格结论；
 *     k≥1 先用 BFS（cap 小），截断了就用束搜索找解（搜到即真，搜不到不等于无解）。
 *   第一个命中的 k 就是答案的上界；若它上面每一档都被完整 BFS 否掉，答案就是严格的。
 *
 * ── 实测（本工具跑出来的）──
 *   N=8  → 8 块，最少删 ? 块
 *   N=10 → 13 块，k=0 严格无解（2 个局面），删 1 块（c7）48 步可解 ⇒ **最少 = 1**
 *   N=20 → 65 块，k=0/1 无解，最少 ≤ 8（见 gen-cross-array.js / cross-min-chain.json）
 */
const fs = require('fs');
const path = require('path');
const E = require('./cross-engine.js');

const argv = process.argv.slice(2);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };

function board(n) {
  const pieces = [];
  let k = 0;
  for (let y = 0; y + 2 < n; y++)
    for (let x = 0; x + 2 < n; x++)
      if (((x - 2 * y) % 5 + 5) % 5 === 0) pieces.push({ id: 'c' + (++k), x, y });
  return pieces;
}

function* combos(arr, k, start = 0, acc = []) {
  if (acc.length === k) { yield acc.slice(); return; }
  for (let i = start; i < arr.length; i++) { acc.push(arr[i]); yield* combos(arr, k, i + 1, acc); acc.pop(); }
}

if (require.main === module) {
  const n = +(argOf('--n', 10));
  const maxK = +(argOf('--max', 6));
  const width = +(argOf('--w', 80));
  const maxd = +(argOf('--maxd', 400));
  const cap = +(argOf('--cap', 200000));

  const base = board(n);
  E.setGeometry(n, n, n - 3, n - 3);
  const ids = base.map(p => p.id).filter(i => i !== 'c1');
  console.log(n + '×' + n + '：' + base.length + ' 块，占 ' + base.length * 5 + '/' + n * n + ' 格，空 ' + (n * n - base.length * 5) + ' 格');

  const g = Array.from({ length: n }, () => Array(n).fill('.'));
  for (const p of base) for (const [dc, dr] of E.CELLS) g[p.y + dr][p.x + dc] = p.id === 'c1' ? '#' : String(p.id.slice(1) % 10);
  console.log('   ' + Array.from({ length: n }, (_, i) => i % 10).join(''));
  g.forEach((row, y) => console.log(String(y).padStart(2) + ' ' + row.join('')));

  const t0 = Date.now();
  for (let k = 0; k <= Math.min(maxK, ids.length); k++) {
    let hit = null, strictNo = 0, trunc = 0, nSet = 0;
    for (const del of combos(ids, k)) {
      nSet++;
      const left = base.filter(p => !del.includes(p.id));
      const r0 = E.bfs(left, cap);
      if (r0.ok) { if (!hit || r0.depth < hit.depth) hit = { del, depth: r0.depth, by: 'bfs' }; continue; }
      if (!r0.trunc) { strictNo++; continue; }
      trunc++;
      const rb = E.beam(left, { W: width, MAXD: maxd, seed: 11 });
      if (rb.ok && (!hit || rb.depth < hit.depth)) hit = { del, depth: rb.depth, by: 'beam' };
    }
    console.log('k=' + k + '  ' + nSet + ' 个删集：严格无解 ' + strictNo + ' / BFS 截断 ' + trunc +
      ' → ' + (hit ? '★ ' + hit.depth + ' 步 [' + hit.del.join(',') + ']（' + hit.by + '）' : '没找到') +
      '  ' + ((Date.now() - t0) / 1000).toFixed(0) + 's');
    if (hit) {
      fs.writeFileSync(path.join(__dirname, '..', '.tmp', 'cross-' + n + '-hit.json'),
        JSON.stringify({ n, del: hit.del, depth: hit.depth, ids: base.filter(p => !hit.del.includes(p.id)).map(p => p.id) }, null, 1));
      const allStrict = strictNo === nSet - (hit ? 0 : 0) - trunc;
      console.log('  最少删块数 = ' + k + (k === 0 ? '（不用删）' : '') +
        (trunc === 0 ? '，本档全部穷尽' : '，本档有 ' + trunc + ' 个盘面 BFS 截断（靠束搜索找到的解，仍是真解）'));
      break;
    }
    if (trunc > 0) console.log('  ⚠ 有 BFS 截断档，"无解"不再是严格结论');
  }
}

module.exports = { board };
