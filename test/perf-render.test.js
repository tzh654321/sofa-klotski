/* 渲染性能 & 路径合并的等价性
 *
 * 背景：35_完美正方形（112×112，20 块正方形，10044 格）
 *   1) 每块填充原来是「一格一条子路径」→ 全库 10044 条，一件 42×42 就 1764 条；实测重绘 17fps
 *   2) 「空出 50×50」的空格目标是 2500 个带 pattern 的 <rect>；光这一项就把整关压到 14.5fps
 * 现在：填充/描边走矩形合并 + 共线边合并，空格目标画成一条合并路径。
 *
 * 这个文件守两件事：
 *   [1] 合并后的路径与「逐格画」几何完全等价（体积全库检查，不是抽样）
 *   [2] 页面里大盘关的重绘帧率不低于阈值，且空格目标不再一格一个节点
 *
 * node test/perf-render.test.js
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : ''))); };

/* ── 把路径字符串还原成几何，用来比对 ─────────────────────────── */
/** 填充里的纯方块子路径（M c r h w v h h -w z）→ 格集合 */
function cellsFromFill(d) {
  const out = new Set();
  const re = /M(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)h(\d+)v(\d+)h-(\d+)/g;
  let m;
  while ((m = re.exec(d))) {
    const c = +m[1], r = +m[2], w = +m[3], h = +m[4];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.add((c + x) + ',' + (r + y));
  }
  return out;
}
/** 描边里的直线段 → 单位边集合（端点无序归一化，和 expectOf 同一口径） */
function edgesFromStroke(d) {
  const out = new Set();
  const unit = (x1, y1, x2, y2) => {
    const a = x1 + ',' + y1, b = x2 + ',' + y2;
    return a < b ? a + '|' + b : b + '|' + a;
  };
  const re = /M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)/g;
  let m;
  while ((m = re.exec(d))) {
    const x1 = +m[1], y1 = +m[2], x2 = +m[3], y2 = +m[4];
    if (y1 === y2) {                                  // 水平段展开成单位边
      const a = Math.min(x1, x2), b = Math.max(x1, x2);
      for (let x = a; x < b; x++) out.add(unit(x, y1, x + 1, y1));
    } else if (x1 === x2) {
      const a = Math.min(y1, y2), b = Math.max(y1, y2);
      for (let y = a; y < b; y++) out.add(unit(x1, y, x1, y + 1));
    }
  }
  return out;
}
/** 逐格画的期望结果（就是改动前 artOf 的写法）；边按无序端点归一化 */
function expectOf(cells) {
  const set = new Set(cells.map(([c, r]) => c + ',' + r));
  const fill = new Set(set);
  const edges = new Set();
  const key = (x1, y1, x2, y2) => {
    const a = x1 + ',' + y1, b = x2 + ',' + y2;
    return a < b ? a + '|' + b : b + '|' + a;
  };
  for (const [c, r] of cells) {
    if (!set.has(c + ',' + (r - 1))) edges.add(key(c, r, c + 1, r));
    if (!set.has((c + 1) + ',' + r)) edges.add(key(c + 1, r, c + 1, r + 1));
    if (!set.has(c + ',' + (r + 1))) edges.add(key(c + 1, r + 1, c, r + 1));
    if (!set.has((c - 1) + ',' + r)) edges.add(key(c, r + 1, c, r));
  }
  return { fill, edges };
}
const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

/* ── [1] 全库几何等价 ─────────────────────────────────────────── */
console.log('[1] 合并后的 fill / stroke 与逐格画完全等价（全库每一个朝向）');
{
  const ROOT = path.join(__dirname, '..', 'levels');
  const files = [];
  const scan = dir => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) { if (f[0] !== '_' || f === '_lab') scan(p); }
      else if (f.endsWith('.json')) files.push(p);
    }
  };
  scan(ROOT);
  ok(files.length > 50, '扫到关卡文件', files.length);

  let oris = 0, plainOris = 0, worstCells = 0, bad = [];
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    let L;
    try { L = K.parse(j.level || j); } catch (e) { continue; }
    for (const p of L.pieces) {
      for (const o of p.oris) {
        oris++;
        // ori.desc 才是「格内容」（c/r + arc/seg/disc）；ori.cells 只是 [c,r] 坐标
        const plain = o.desc.filter(q => q.seg == null && !q.disc && !q.arc).map(q => [q.c, q.r]);
        if (plain.length !== o.desc.length || !plain.length) continue;   // 只验纯方块分支
        plainOris++;
        worstCells = Math.max(worstCells, plain.length);
        const exp = expectOf(plain);
        const gotFill = cellsFromFill(o.art.fill);
        const gotEdge = edgesFromStroke(o.art.stroke);
        if (!sameSet(exp.fill, gotFill)) bad.push({ f: path.basename(f), id: p.id, what: 'fill' });
        if (!sameSet(exp.edges, gotEdge)) bad.push({ f: path.basename(f), id: p.id, what: 'stroke' });
      }
    }
  }
  ok(bad.length === 0, '所有纯方块朝向的填充/轮廓都等价', bad.slice(0, 3));
  ok(plainOris > 200, '覆盖到的纯方块朝向数', plainOris);
  // 完美正方形的 42 块边长数字已改成真实 cells 挖空（1764→1512），不再是满方块
  ok(worstCells >= 1400, '库里最大的单件方块（格数）', worstCells);
}

/* ── [2] 路径体积：大块必须被合并成常数级 ─────────────────────── */
console.log('\n[2] 大块路径体积');
{
  const cells = [];
  for (let r = 0; r < 42; r++) for (let c = 0; c < 42; c++) cells.push({ c, r });
  const art = K.artOf(cells);
  ok((art.fill.match(/M/g) || []).length === 1, '42×42 方块：填充只有 1 条子路径（原来 1764 条）',
    (art.fill.match(/M/g) || []).length);
  ok((art.stroke.match(/M/g) || []).length === 4, '42×42 方块：轮廓只有 4 段（原来 168 段）',
    (art.stroke.match(/M/g) || []).length);
  ok(art.fill.length < 40, '填充路径长度 < 40 字符', art.fill);

  // 凹形/多分量：合并不能跨分量，也不能跨空行
  const L = K.artOf([{ c: 0, r: 0 }, { c: 1, r: 0 }, { c: 0, r: 1 }, { c: 3, r: 0 }]);
  const got = cellsFromFill(L.fill);
  ok(sameSet(got, new Set(['0,0', '1,0', '0,1', '3,0'])), 'L 形 + 孤立格：格子集合不变', L.fill);
  ok((L.fill.match(/M/g) || []).length === 3, 'L 形合并成 2 块 + 孤立 1 块', L.fill);
}

/* ── [3] 页面实测：大盘关重绘帧率 + 空格目标节点数 ────────────── */
(async () => {
  const { launch, sleep } = require('./cdp');
  console.log('\n[3] 页面：35_完美正方形 连续重绘帧率 / 空格目标节点数');
  let b;
  try {
    b = await launch(path.join(__dirname, '..', 'index.html'));
    const ev = b.evalJs;
    const res = JSON.parse(await ev(`(async function(){
      const e = lib.find(x => (x.name||'')==='完美正方形');
      if (!e) return JSON.stringify({ err: 'level not found' });
      loadLevel(e.level); mode = 'play';
      await new Promise(r => setTimeout(r, 300));
      const out = {
        ghostNodes: gGhost.childNodes.length,
        topNodes: gGoalTop.childNodes.length,
        // 边长数字已从 cells 真实挖空（复杂自定义形状），不再有 evenodd 洞
        holeRects: 0,
        eoPaths: document.querySelectorAll('#gPieces path[fill-rule="evenodd"]').length,
        holedPieces: 0,
        artSubpaths: L.pieces.reduce((a, p) => a + (p.oris[0].art.fill.match(/M/g)||[]).length, 0),
        artFillKB: +(L.pieces.reduce((a, p) => a + p.oris[0].art.fill.length, 0) / 1024).toFixed(1)
      };
      // 连续拖动大块 700ms，统计 rAF 帧率
      const x0 = st[0].x;
      out.fps = await new Promise(res => {
        const t0 = performance.now(); let n = 0;
        const f = () => { st[0].x = x0 + (n % 6); render(); n++;
          if (performance.now() - t0 < 700) requestAnimationFrame(f);
          else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); };
        requestAnimationFrame(f);
      });
      st[0].x = x0; render();
      return JSON.stringify(out);
    })()`));
    ok(!res.err, '找到并载入关卡', res.err);
    ok(res.ghostNodes <= 2, '空格目标的斜纹只有一条路径（原来 2500 个 rect）', res.ghostNodes);
    // 边长数字改成真实 cells 挖空后，块的自定义轮廓边界变多（实测 278）；
    // 仍远低于改造前的 10044，阈值放宽到 400 防退化。
    ok(res.artSubpaths <= 400,
      '全关填充子路径 ≤ 400（原来 10044；真实挖空后实测 278）', { 子路径: res.artSubpaths });
    // 边长数字改成真实 cells 挖空后轮廓变复杂（实测 3.6KB、60fps），
    // 仍远低于改造前的 130KB，阈值放宽到 5KB 防退化。
    ok(res.artFillKB <= 5, '全关填充路径 ≤ 5KB（原来 130KB；真实挖空后约 3.6KB）', res.artFillKB);
    ok(res.fps >= 45, '连续重绘帧率 ≥ 45fps（改动前实测 17fps）', res.fps);
    ok(res.eoPaths === 0, '边长数字走真实 cells 挖空，页面无 evenodd 洞', { eo: res.eoPaths });
    console.log('   实测：' + res.fps + 'fps · 子路径 ' + res.artSubpaths + '（含镂空洞 ' + res.holeRects +
      '）· 填充 ' + res.artFillKB + 'KB');
  } catch (e) {
    ok(false, '页面实测跑不起来', String(e && e.message || e));
  }
  if (b) b.close();

  console.log('\n[3] 首屏预算：包体 < 10 MB、关卡包解析 < 1000 ms');
  {
    // 首屏脚本 = index.html 里 <script src> 列出的那些（含 solvers/ 下的求解器）
    const FIRST = ['sofa-klotski.js', 'shapes.js', 'lib/legacy-keys.js', 'levelpacks.js',
      'levelstore.js',
      'solvers/p15-core.js', 'solvers/p15-pdb.js', 'solvers/lockstep-core.js',
      'solvers/index.js', 'solvers/_util.js', 'solvers/bfs.js', 'solvers/file.js',
      'solvers/hanoi.js', 'solvers/lockstep.js', 'solvers/shuffle.js', 'solvers/loom.js', 'solvers/p15.js'];
    let total = 0;
    const missing = [];
    for (const f of FIRST) {
      const p = path.join(__dirname, '..', f);
      if (!fs.existsSync(p)) { missing.push(f); continue; }
      total += fs.statSync(p).size;
    }
    ok(missing.length === 0, 'index.html 声明的首屏脚本都在（' + FIRST.length + ' 个）', missing);
    const mb = total / 1048576;
    ok(mb < 10, '首屏脚本总量 < 10 MB（实际 ' + mb.toFixed(2) + ' MB）', +mb.toFixed(2));

    // 模拟浏览器：干净上下文里执行 levelpacks.js，耗时 ≈ 解析 + 执行（关卡继续膨胀会先撞这条）
    const vm = require('vm');
    const sandbox = { window: {} };
    sandbox.window.window = sandbox.window;
    const t0 = process.hrtime.bigint();
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'levelpacks.js'), 'utf8'),
      sandbox, { filename: 'levelpacks.js' });
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    ok(ms < 1000, '关卡包解析 + 执行 < 1000 ms（实际 ' + ms.toFixed(0) + ' ms）', +ms.toFixed(0));
    const packs = sandbox.window.LEVELPACKS;
    ok(Array.isArray(packs) && packs.length > 0, '解析后能拿到关卡包', packs && packs.length);
  }

  console.log(`\n${fail ? 'FAILED' : 'ALL PASS'}  ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
