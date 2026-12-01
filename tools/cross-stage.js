/* 分段束搜索：把「34 步长路」切成几段，每段只要求 c1 的 x+y 到一个台阶。
 *
 *   node tools/cross-stage.js --del c7,c14,... [--steps 8,16,24,30] [--w 110]
 *
 * 为什么：一次束搜索要维持 34 步的启发，宽 110 在删块少（更挤）的盘面上会被
 * 「先铺垫几十步、曼哈顿距离不动」的段落拖死。切段后每段的目标只有 8 步远，
 * 束宽能集中在该段的局部突破上。代价是分段贪心 —— 某一段走错就没有回头路，
 * 所以每段都跑多个种子。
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

function stageBeam(pieces, stages, opt) {
  let start = null, path = [];
  for (let i = 0; i < stages.length; i++) {
    const target = stages[i];
    let hit = null;
    for (const seed of opt.seeds) {
      const r = E.beam(pieces, { W: opt.w, MAXD: opt.maxd, seed, start, target });
      if (r.ok) { hit = r; break; }
      if (opt.verbose) console.log('  段 ' + (i + 1) + ' seed ' + seed + ' ✗ ' + r.states + ' 状态');
    }
    if (!hit) return { ok: false, stage: i, stages, path };
    if (opt.verbose) console.log('  段 ' + (i + 1) + (target ? '（x+y≥' + target.sum + '）' : '（终点）') +
      ' ✓ +' + hit.path.length + ' 步');
    path = path.concat(hit.path);
    start = hit.end;
  }
  return { ok: true, path };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const del = (argOf('--del', '') || '').split(',').map(s => s.trim()).filter(Boolean);
  const steps = (argOf('--steps', '8,16,24,30')).split(',').map(Number);
  const opt = {
    w: +(argOf('--w', 110)), maxd: +(argOf('--maxd', 400)),
    seeds: (argOf('--seeds', '11,22,33')).split(',').map(Number),
    verbose: !argv.includes('--quiet'),
  };
  const base = readPieces();
  const pieces = base.filter(p => !del.includes(p.id));
  const stages = steps.map(s => ({ sum: s })).concat([null]);
  console.log('盘面：删 ' + del.length + ' 块、剩 ' + pieces.length + ' 块；分段 ' + steps.join('/') + '/终点');
  const t0 = Date.now();
  const r = stageBeam(pieces, stages, opt);
  const ms = Date.now() - t0;
  if (r.ok) {
    console.log('★ 总 ' + r.path.length + ' 步（' + (ms / 1000).toFixed(0) + 's）');
    fs.writeFileSync(path.join(__dirname, 'cross-stage-hit.json'),
      JSON.stringify({ del, depth: r.path.length, ids: pieces.map(p => p.id), path: r.path }, null, 1));
    console.log('已写 tools/cross-stage-hit.json');
  } else {
    console.log('✗ 第 ' + (r.stage + 1) + ' 段没解出（不代表无解），已走 ' + r.path.length + ' 步');
  }
}

module.exports = { stageBeam };
