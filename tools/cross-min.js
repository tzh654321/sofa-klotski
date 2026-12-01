/* 十字阵「最少删块数」的批量搜索器
 *
 *   node tools/cross-min.js --base c7,c14,... --drop c33        # 从基础删集去掉一块，多 seed 搜
 *   node tools/cross-min.js --del c7,c14,... --w 160            # 直接搜一个删集
 *   node tools/cross-min.js --deleted                            # 打印当前关卡的删集
 *
 * 束搜索是启发式：搜不到 ≠ 无解。这里只是把「多候选 × 多种子」批量化，
 * 免得每次手敲 gen-cross-array.js。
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

const argv = process.argv.slice(2);
const has = k => argv.includes(k);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const listOf = (k, d) => { const v = argOf(k, null); return v ? v.split(',').map(s => s.trim()).filter(Boolean) : d; };

function search(del, opt) {
  const base = readPieces();
  const left = base.filter(p => !del.includes(p.id));
  const t0 = Date.now();
  for (const seed of opt.seeds) {
    const r = E.beam(left, { W: opt.w, MAXD: opt.maxd, seed });
    const ms = Date.now() - t0;
    if (r.ok) return { ok: true, depth: r.depth, states: r.states, path: r.path, ids: left.map(p => p.id), seed, ms, del };
    if (ms > opt.budget) return { ok: false, states: r.states, ms, timeout: true, del };
  }
  return { ok: false, ms: Date.now() - t0, del };
}

if (require.main === module) {
  const opt = {
    w: +(argOf('--w', 110)), maxd: +(argOf('--maxd', 900)),
    seeds: listOf('--seeds', ['11', '22', '33']).map(Number),
    budget: +(argOf('--budget', 120000)),
  };
  const base = readPieces();

  if (has('--deleted')) {
    const lv = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'levels', '36_十字阵.json'), 'utf8'));
    const ids = new Set(lv.level.pieces.map(p => p.id));
    const del = base.map(p => p.id).filter(i => !ids.has(i));
    console.log('当前关卡删 ' + del.length + ' 块：' + del.join(','));
    return;
  }

  const dels = [];
  const one = listOf('--del', null);
  if (one) dels.push(one);
  const b = listOf('--base', null);
  if (b) {
    const drop = listOf('--drop', null);
    for (const d of (drop || b)) dels.push(b.filter(x => x !== d));
  }
  if (!dels.length) { console.log('用 --del 或 --base/--drop'); return; }

  let best = null;
  for (const del of dels) {
    const r = search(del, opt);
    const tag = del.length + ' 删' + (r.ok ? ' ★ ' + r.depth + ' 步' : ' ✗');
    console.log(tag + '  [' + del.join(',') + '] ' + ((r.ms / 1000).toFixed(0)) + 's');
    if (r.ok && (!best || r.depth < best.depth)) best = r;
    if (has('--stop')) break;
  }
  if (best) {
    fs.writeFileSync(path.join(__dirname, 'cross-min-hit.json'),
      JSON.stringify({ del: best.del, depth: best.depth, ids: best.ids, path: best.path }, null, 1));
    console.log('\n★ 命中 ' + best.depth + ' 步，删 ' + best.del.length + ' 块 → tools/cross-min-hit.json');
  }
}

module.exports = { readPieces, search };
