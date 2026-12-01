/* 热启动搜索：拿上一档（多删一块）的解当前缀，在新盘面（少删一块）上续搜。
 *
 *   node tools/cross-warm.js --hit tools/cross-min-hit.json --add c60 [--back 6] [--seeds 11,22]
 *
 * 为什么有用：每减一块，可行解的大部分走法是能复用的，只有「新加回来的那块」
 * 挡路的地方需要重排。整条重搜要几百秒，从第一个非法步往回退几格再续搜通常几十秒。
 * 前缀不保证最优 —— 只是把「已经验证过的走法」当免费线索用。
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

const key = ch => ch.slice().sort((a, b) => a - b).join(',');

/** 在新盘面上重放旧解，返回最长合法前缀的状态与步数 */
function replay(pieces, oldIds, oldPath) {
  const idOf = new Map(pieces.map((p, i) => [p.id, i]));
  let pos = Int8Array.from(pieces.flatMap(p => [p.x, p.y]));
  const n = pieces.length;
  const occ = new Int16Array(E.W * E.H).fill(-1);
  const states = [pos];
  for (let s = 0; s < oldPath.length; s++) {
    const step = oldPath[s];
    const chNew = step.chain.map(i => idOf.get(oldIds[i])).filter(i => i !== undefined);
    if (chNew.length !== step.chain.length) return { pos: states[states.length - 1], steps: s, states, bad: 'id-missing' };
    E.occupancy(occ, pos, n);
    const hit = E.moves(occ, pos, n).find(m => m.d === step.d && key(m.chain) === key(chNew));
    if (!hit) return { pos, steps: s, states, bad: 'illegal' };
    const [dx, dy] = E.DELTA[step.d];
    const np = Int8Array.from(pos);
    for (const pi of hit.chain) { np[2 * pi] += dx; np[2 * pi + 1] += dy; }
    pos = np;
    states.push(pos);
  }
  return { pos, steps: oldPath.length, states };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const hitPath = argOf('--hit', path.join(__dirname, 'cross-min-hit.json'));
  const add = (argOf('--add', '') || '').split(',').map(s => s.trim()).filter(Boolean);
  const back = +(argOf('--back', 6));
  const seeds = (argOf('--seeds', '11,22,33')).split(',').map(Number);
  const width = +(argOf('--w', 110));
  const hit = JSON.parse(fs.readFileSync(hitPath, 'utf8'));
  const del = hit.del.filter(id => !add.includes(id));      // 少删 = 把 add 加回盘面
  const base = readPieces();
  const pieces = base.filter(p => !del.includes(p.id));
  console.log('新盘面：删 ' + del.length + ' 块、剩 ' + pieces.length + ' 块' + (add.length ? '（加回 ' + add.join(',') + '）' : ''));
  const rp = replay(pieces, hit.ids, hit.path);
  console.log('旧解可复用前缀：' + rp.steps + '/' + hit.path.length + ' 步' + (rp.bad ? '（' + rp.bad + '）' : ''));
  const t0 = Date.now();
  let best = null;
  for (let b = 0; b <= back; b++) {
    const from = Math.max(0, rp.steps - b);
    const start = rp.states[from];
    for (const seed of seeds) {
      const r = E.beam(pieces, { W: width, MAXD: 1200, seed, start });
      const ms = Date.now() - t0;
      if (r.ok) {
        const full = hit.path.slice(0, from).concat(r.path);
        console.log('★ 从第 ' + from + ' 步续搜命中：总 ' + full.length + ' 步（倒退 ' + b + '，seed ' + seed + '，' + (ms / 1000).toFixed(0) + 's）');
        best = { del, add, depth: full.length, ids: pieces.map(p => p.id), path: full };
        break;
      }
      console.log('  倒退 ' + b + ' seed ' + seed + ' ✗（' + (ms / 1000).toFixed(0) + 's）');
      if (ms > 600000) break;
    }
    if (best) break;
  }
  if (best) {
    fs.writeFileSync(path.join(__dirname, 'cross-warm-hit.json'), JSON.stringify(best, null, 1));
    console.log('已写 tools/cross-warm-hit.json');
  } else {
    console.log('未命中（不代表无解）');
  }
}
