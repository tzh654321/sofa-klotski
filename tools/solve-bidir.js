/* 双向 BFS 求解器（目标反向 BFS 相遇）
 * ─────────────────────────────────────────────────────────────
 * 针对正向 A* 因启发式平坦而退化的深水关：
 *   1. 构造「目标态种子」：把目标块放到目标格，其余块尽量不冲突（贪心 packing）；
 *   2. 反向 BFS：从种子出发用 K.moves 扩展（走法可逆，正反邻居集合相同），记录 distBack；
 *   3. 正向 BFS：从初始态扩展，遇到 distBack 中的状态即相遇；
 *   4. 拼路径：start→相遇（正向 parent）+ 相遇→种子（反向 parent 的逆走法）；
 *   5. 引擎逐帧回放验证，每步必须是合法走法，且最终达标。
 *
 * 用法: node tools/solve-bidir.js <level.json> [--out file] [--cap N] [--timeout ms] [--seed N]
 */
const fs = require('fs');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

const argv = process.argv.slice(2);
const FILE = argv[0];
if (!FILE || !fs.existsSync(FILE)) { console.error('用法: node tools/solve-bidir.js <level.json> [opts]'); process.exit(2); }
const argOf = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? +(argv[i + 1] || d) : d; };
const CAP = argOf('--cap', 150000), TIMEOUT = argOf('--timeout', 120000), SEED = argOf('--seed', 1);
const argS = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

const rec = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const lv = rec.level || rec;
const raw = SH.resolve(JSON.parse(JSON.stringify(lv)));
const L = K.parse(raw), goal = lv.goals;
const keyer = K.makeKeyer(L, K.tagsFor(L, goal));
const start = K.initialState(raw);
const keyOf = s => keyer(s);
// 紧凑状态：Int16Array [x,y,ori]*n，省内存（每态 20块 仅 120B vs 对象数组 ~1KB）
const pack = s => { const a = new Int16Array(s.length * 3); for (let i = 0; i < s.length; i++) { a[i*3]=s[i].x; a[i*3+1]=s[i].y; a[i*3+2]=s[i].ori; } return a; };
const unpack = a => { const s = new Array(a.length/3); for (let i = 0; i < s.length; i++) s[i] = { x:a[i*3], y:a[i*3+1], ori:a[i*3+2] }; return s; };
const t0 = Date.now(); const deadline = () => Date.now() - t0 > TIMEOUT;

/** 逆走法：把 mv 反向（走法可逆）。平移反号；推链反号后 chain 不变（发起块仍在链首，方向反）。 */
function inverse(mv) {
  if (mv.t === 'm') return { ...mv, dx: -mv.dx, dy: -mv.dy };
  if (mv.t === 'p') {
    // 推链反向：原链尾成为发起块，chain 反转，方向反号
    const chain = mv.chain || [mv.i];
    return { i: chain[chain.length - 1], t: 'p', dx: -mv.dx, dy: -mv.dy, chain: chain.slice().reverse() };
  }
  if (mv.t === 'ps') return { ...mv, dx: -mv.dx, dy: -mv.dy };
  if (mv.t === 'cr') return { t: 'cr', i: mv.i, j: mv.j, ids: mv.ids, poses: [mv.B, mv.A].map(p => ({ x: p.x, y: p.y, ori: p.ori })), d: 1 - mv.d, pivot: mv.pivot };
  return null;
}
const movesOf = st => K.moves(L, st, K.grid(L, st));

/** 构造目标态种子：目标块放目标格，其余块保持初始；冲突者移到合法空位。 */
function buildSeed() {
  const seeds = [];
  for (const g0 of goal) {
    const g = K.goalNorm(L, g0);
    if (!g || g.kind !== 'place') continue;
    const ti = g.pieces[0], sp = g.spots[0];
    seeds.push({ ti, tx: Math.min(...sp.map(c => c[0])), ty: Math.min(...sp.map(c => c[1])) });
  }
  if (!seeds.length) return null;
  const targetSet = new Set();
  for (const sd of seeds) for (const g0 of goal) {
    const g = K.goalNorm(L, g0);
    if (g.pieces[0] !== sd.ti) continue;
    for (const [x, y] of g.spots[0]) targetSet.add(x + ',' + y);
  }
  // 多次随机尝试：目标块放位，其余块按面积降序试探合法空位
  for (let attempt = 0; attempt < 200; attempt++) {
    let st = start.map(p => ({ ...p }));
    for (const sd of seeds) { st[sd.ti].x = sd.tx; st[sd.ti].y = sd.ty; }
    // 只处理与目标区冲突的块，按面积降序；其余块完全保持原位
    const tgtSet = new Set();
    for (const sd of seeds) for (const [x, y] of K.pieceCells(L, st, sd.ti)) tgtSet.add(x + ',' + y);
    const order = st.map((_, i) => i).filter(i => !seeds.some(sd => sd.ti === i) &&
      K.pieceCells(L, st, i).some(([x, y]) => tgtSet.has(x + ',' + y)));
    order.sort((a, b) => K.pieceCells(L, st, b).length - K.pieceCells(L, st, a).length);
    let ok = true;
    const occ = new Set();
    const conflictSet = new Set(order);
    // 先占目标块 + 所有不冲突的块（保持原位）
    for (const sd of seeds) for (const [x, y] of K.pieceCells(L, st, sd.ti)) {
      if (x < 0 || y < 0 || x >= L.w || y >= L.h || occ.has(x + ',' + y)) { ok = false; break; }
      occ.add(x + ',' + y);
    }
    for (let i = 0; i < st.length; i++) {
      if (seeds.some(sd => sd.ti === i) || conflictSet.has(i)) continue;
      for (const [x, y] of K.pieceCells(L, st, i)) occ.add(x + ',' + y);
    }
    if (!ok) continue;
    for (const i of order) {
      const cs = K.pieceCells(L, st, i).map(([x, y]) => ({ c: x - st[i].x, r: y - st[i].y }));
      // 优先原位，再随机扫描
      const ox = st[i].x, oy = st[i].y;
      const starts = [];
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) starts.push([x, y]);
      starts.sort((a, b) => (Math.abs(a[0]-ox)+Math.abs(a[1]-oy)) - (Math.abs(b[0]-ox)+Math.abs(b[1]-oy)));
      const cand = starts;
      let placed = false;
      for (const [x, y] of cand) {
        let fit = true;
        for (const q of cs) { const gx = x + q.c, gy = y + q.r;
          if (gx < 0 || gy < 0 || gx >= L.w || gy >= L.h || occ.has(gx + ',' + gy)) { fit = false; break; } }
        if (fit) { st[i].x = x; st[i].y = y; for (const q of cs) occ.add((x + q.c) + ',' + (y + q.r)); placed = true; break; }
      }
      if (!placed) { ok = false; break; }
    }
    if (ok && K.isGoal(L, st, goal)) return { st, seed: seeds[0], seeds };
  }
  return null;
}

const built = buildSeed();
if (!built) { console.log(JSON.stringify({ ok: false, reason: 'cannot build goal seed' })); process.exit(1); }
const seedState = built.st;
console.error('seed built:', built.seeds.map(x=>x.ti+'@'+x.tx+','+x.ty).join(' '),
  'goalNow', K.isGoal(L, seedState, goal));

/* ── 反向 BFS：从种子扩展（走法可逆），记录 {parentKey, mvToChild, dist} ── */
const back = new Map([[keyOf(seedState), { st: pack(seedState), parent: null, mv: null, d: 0 }]]);
let bq = [keyOf(seedState)], bh = 0;
while (bh < bq.length && back.size < CAP && !deadline()) {
  const k = bq[bh++], node = back.get(k);
  const stObj = unpack(node.st);
  for (const mv of movesOf(stObj)) {
    if (mv.t !== 'm') continue; // 反向只用纯平移（严格可逆），推链不可逆会毁掉路径
    const ns = K.apply(stObj, mv), nk = keyOf(ns);
    if (back.has(nk)) continue;
    back.set(nk, { st: pack(ns), parent: k, mv, d: node.d + 1 });
    bq.push(nk);
  }
}
console.error('backward BFS done: states', back.size, 'maxDist', (()=>{let m=0;for(const n of back.values())if(n.d>m)m=n.d;return m;})(), 'ms', Date.now() - t0);

/* ── 正向 BFS：从 start 扩展，遇 distBack 即停 ── */
const fwd = new Map([[keyOf(start), { st: pack(start), parent: null, mv: null, d: 0 }]]);
let fq = [keyOf(start)], fh = 0, meet = null;
const startKey = keyOf(start);
while (fh < fq.length && fwd.size < CAP && !deadline()) {
  const k = fq[fh++], node = fwd.get(k);
  if (back.has(k) && k !== startKey) {
    // keyer 归一化同构块 → key 相同不代表状态相同；必须精确比对 packed 状态
    const a = fwd.get(k).st, b = back.get(k).st;
    let same = a.length === b.length;
    for (let j = 0; same && j < a.length; j++) if (a[j] !== b[j]) same = false;
    if (same) { meet = k; break; }
  }
  const stObj = unpack(node.st);
  for (const mv of movesOf(stObj)) {
    const ns = K.apply(stObj, mv), nk = keyOf(ns);
    if (fwd.has(nk)) continue;
    fwd.set(nk, { st: pack(ns), parent: k, mv, d: node.d + 1 });
    fq.push(nk);
  }
}
if (!meet) { console.log(JSON.stringify({ ok: false, reason: 'no meet', back: back.size, fwd: fwd.size, ms: Date.now() - t0 })); process.exit(1); }

/* ── 拼路径 ── */
// start→meet：正向 mv 序列（全程合法）
let path = [], cur = meet;
while (cur !== startKey) { const nd = fwd.get(cur); path.push(nd.mv); cur = nd.parent; }
path.reverse();
// meet→goal：不用逆走法（推链不可逆），改为从相遇点正向求解到目标。
// 相遇点在反向 BFS 里离目标态近（back 距离小），这段求解更容易。
{
  const meetState = unpack(fwd.get(meet).st);
  const q = K.quickSolve(L, meetState, goal, { maxNodes: CAP, weight: 6 });
  if (!q.ok || !q.moves) {
    console.log(JSON.stringify({ ok: false, reason: 'meet→goal quickSolve failed', backDist: back.get(meet).d,
      fwdDist: fwd.get(meet).d, ms: Date.now() - t0 }));
    process.exit(1);
  }
  path = path.concat(q.moves);
}

/* ── 回放验证 ── */
let st = K.initialState(raw), illegal = 0;
for (const m of path) {
  const ms = K.moves(L, st, K.grid(L, st));
  if (!ms.some(x => x.i === m.i && x.t === m.t && x.dx === m.dx && x.dy === m.dy &&
    JSON.stringify(x.chain || []) === JSON.stringify(m.chain || []))) {
    illegal++;
    if (illegal <= 3) console.error('ILLEGAL step', path.indexOf(m), JSON.stringify(m), 'fwdLen', fwd.get(meet).d);
  }
  st = K.apply(st, m);
}
console.error('path steps', path.length, 'illegal', illegal, 'goal', K.isGoal(L, st, goal),
  'fwd', fwd.get(meet).d, 'back', back.get(meet).d, 'ms', Date.now() - t0);
if (illegal) {
  console.log(JSON.stringify({ ok: false, reason: 'illegal inverse moves', illegal, steps: path.length }));
  process.exit(1);
}
const code = K.encodeMoves(path), hands = K.handsOf(L, null, path).length;
const out = { ok: K.isGoal(L, st, goal), steps: path.length, hands, code,
  meet: { fwd: fwd.get(meet).d, back: back.get(meet).d }, backStates: back.size, fwdStates: fwd.size,
  ms: Date.now() - t0, moves: path };
console.log(JSON.stringify({ ok: out.ok, steps: out.steps, hands, meet: out.meet, ms: out.ms }));
const outFile = argS('--out', null);
if (outFile) { fs.writeFileSync(outFile, JSON.stringify(out, null, 1)); console.error('wrote', outFile); }
