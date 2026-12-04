/* 普通块也要能被推：`level.hasPush` 判据不许再退回「只有被动块才推」
 *   node test/v31-push-normal.test.js
 *
 * 背景：有人为了 112×112 大盘的性能，把 hasPush 写成 some(chainOnly||onceOnly)，
 * 于是**全部普通块的盘面都不再生成 t:'p' 走法** —— 01_阴晴圆缺 存档解里的 7 次推
 * 直接变成非法步，气泡/嵌套那批关的最短解也被顶长 10 步以上（全量 9 个文件红）。
 * 这条测试把「普通块可推」钉死，顺便盯住十字阵那 83 个开局推法。
 */
const fs = require('fs');
const LIO = require('../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};
const load = f => {
  const rec = LIO.read(f);
  const raw = SH.resolve(JSON.parse(JSON.stringify(rec.level)));
  const L = K.parse(raw);
  return { rec, raw, L, st: K.initialState(raw) };
};
/* 关卡可能被挪进子文件夹（待分类 → 看上去比较常规的关），按文件名递归找，别写死路径 */
const LEVELS_DIR = path.join(__dirname, '..', 'levels');
function findLevel(fileName) {
  const walk = dir => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name[0] === '_') continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) { const hit = walk(p); if (hit) return hit; continue; }
      if (ent.name === fileName) return p;
    }
    return null;
  };
  const hit = walk(LEVELS_DIR);
  if (!hit) throw new Error('找不到关卡文件：' + fileName);
  return hit;
}

console.log('[1] hasPush 的判据');
{
  // 只有普通块的盘面：必须有 hasPush（否则永远没有推法）
  const { L } = load(findLevel('01_阴晴圆缺.json'));
  ok(L.pieces.every(p => !p.chainOnly && !p.onceOnly), '01 关全是普通块（没有被动/一次被动）');
  ok(L.hasPush === true, '全普通块的盘面 hasPush 必须为真', L.hasPush);

  // 全是锁定块的盘面：没有可推的块
  const locked = {
    name: 't', w: 4, h: 4, goals: [],
    pieces: [
      { id: 'w1', x: 0, y: 0, ori: 0, shape: '1x1', lock: true },
      { id: 'w2', x: 2, y: 2, ori: 0, shape: '1x1', lock: true }
    ]
  };
  const rawL = SH.resolve(JSON.parse(JSON.stringify(locked)));
  const LL = K.parse(rawL);
  ok(LL.hasPush === false, '全是锁定块时 hasPush 为假', LL.hasPush);
}

console.log('\n[2] 普通块的推法真的会生成');
{
  const { rec, raw, L, st } = load(findLevel('01_阴晴圆缺.json'));
  const pushes = rec.solution.moves.filter(m => m.t === 'p');
  ok(pushes.length > 0, '存档解里含推法（本关 7 次）', pushes.length);

  // 走到第一次推之前，那一步必须仍然合法
  const k = rec.solution.moves.findIndex(m => m.t === 'p');
  let s = K.initialState(raw);
  for (let i = 0; i < k; i++) s = K.apply(s, rec.solution.moves[i]);
  const m = rec.solution.moves[k];
  const legal = K.moves(L, s).some(x => x.i === m.i && x.t === m.t && x.dx === m.dx && x.dy === m.dy);
  ok(legal, '第 ' + (k + 1) + ' 步（推法）在当前引擎里仍合法', [m, legal]);

  // 整条解法逐步合法
  let s2 = K.initialState(raw), bad = null;
  for (let i = 0; i < rec.solution.moves.length; i++) {
    const mv = rec.solution.moves[i];
    if (!K.moves(L, s2).some(x => x.i === mv.i && x.t === mv.t && x.dx === mv.dx && x.dy === mv.dy)) { bad = i; break; }
    s2 = K.apply(s2, mv);
  }
  ok(bad === null, '整条存档解法逐步合法', bad);
  ok(K.isGoal(L, s2, raw.goals), '回放结束达标');
}

console.log('\n[3] 十字阵：开局就有大量推法');
{
  const { L, st } = load(findLevel('36_十字阵.json'));
  const mv = K.moves(L, st);
  ok(L.hasPush === true, 'hasPush 为真', L.hasPush);
  ok(mv.filter(m => m.t === 'p').length > 0, '开局存在推法', mv.filter(m => m.t === 'p').length);
  ok(mv.filter(m => m.t === 'p').every(m => Array.isArray(m.chain) && m.chain.length >= 2), '推法都带 chain（至少两块一起动）');
  // 连锁：至少有一条推链长度 ≥ 3（真的「连锁」而不只是推一块）
  const longest = Math.max(...mv.filter(m => m.t === 'p').map(m => m.chain.length));
  ok(longest >= 3, '存在 3 块以上的连锁推（最长 ' + longest + ' 块）', longest);
}

console.log('\n[4] 原盘 65 块：一步都推不动（密铺刚性）');
{
  const txt = fs.readFileSync(path.join(__dirname, '..', '..', '待处理', '十字阵.txt'), 'utf8').replace(/^\uFEFF/, '');
  const src = JSON.parse(txt.slice(txt.indexOf('{')));
  const raw = SH.resolve(JSON.parse(JSON.stringify(src)));
  const L = K.parse(raw), st = K.initialState(raw);
  const mv = K.moves(L, st);
  ok(mv.length === 1, '原盘开局只有 1 步合法走法', mv.length);
  ok(mv.filter(m => m.t === 'p').length === 0, '原盘开局没有任何推法', mv);
}

console.log('\n' + (fail ? 'FAILED  ' + fail + ' / ' + (pass + fail) : 'ALL PASS  ' + pass + ' 条'));
process.exit(fail ? 1 : 0);
