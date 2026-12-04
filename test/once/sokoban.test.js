/* 推箱子关卡集回归：8 张截图 + 1 段社区文本改编的华容道关
 *   node test/once/sokoban.test.js
 *
 * 校验：墙=锁定块 / 箱=一次被动块 / 玩家=普通块 / 目标=多落点任意匹配 /
 *       箱子不能自己走、只能被直接推且一次只推一个 / 预存解法回放真的把箱子推到亮点 /
 *       棋盘裁到最小。
 */
const fs = require('fs');
const path = require('path');
const K = require('../../sofa-klotski.js');
const { resolve } = require('../../shapes.js');
global.window = global;
require('../../levelpacks.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};

const pack = LEVELPACKS.find(p => p.set === '推箱子');
console.log('[1] 关卡集');
ok(!!pack, '有「推箱子」关卡集');
const all = pack ? pack.levels : [];
// 解法按需加载：主包只有 steps/hands，走法在 solutions/<关卡集>.js —— 测试要把走法接回来
global.LEVELSOLUTIONS = {};
const SOL_DIR = path.join(__dirname, '..', '..', 'solutions');
for (const f of fs.readdirSync(SOL_DIR)) if (f.endsWith('.js')) require(path.join(SOL_DIR, f));
/* LEVELSOLUTIONS[key] 是**压缩串**，不是走法数组：得按这一关的起始局面解压
 * （以前直接赋给 solution.moves，于是 for…of 迭代的是字符串里的字符，apply 当场炸） */
for (const l of all) {
  if (!l.solution || l.solution.moves || !LEVELSOLUTIONS[l.key]) continue;
  const raw0 = resolve(JSON.parse(JSON.stringify(l.level)));
  l.solution.moves = K.decodeMoves(K.parse(raw0), K.initialState(raw0), LEVELSOLUTIONS[l.key]);
}
// 9 关社区/移植关（墙=锁定、箱=一次被动、玩家=普通）+ 2 关「四属性」手工关（展览开幕/杂物清理）：
// 后者用的是 普通→一次被动→被动 可推、普通→被动→一次被动 不可推 的推链规则，不是推箱子移植关，
// 所以只在前者上套「砖墙/木箱/推箱人 + 一条 goal」那套约定，后者单独一节体检。
// 名字只要求「仓库番 N」（N=1..7 / 241，中间空格可有可无）+ 社区关「狼烟四起2-1」；
// 文件放哪一层、叫什么前缀都不管（levels 里可以随便挪）
const PORT_NAME = /^仓库番 ?(\d+|241)$/;
const PORTS = all.filter(l => PORT_NAME.test(l.name) || l.name === '狼烟四起2-1');
const HAND = all.filter(l => PORTS.indexOf(l) < 0);
ok(PORTS.length === 9, '9 关移植/社区关（STAGE 1 ROOM 1~7 + STAGE 25 ROOM 241 + 社区文本「狼烟四起 2-1」）', PORTS.length);
ok(HAND.length === 2 && HAND.map(l => l.name).sort().join(',') === '展览开幕,杂物清理',
  '另有 2 关四属性手工关（展览开幕 / 杂物清理）', HAND.map(l => l.name));
// 1~8 关是老游戏「仓库番」移植（第 8 关按原游戏 ROOM 号叫 241），第 9 关是社区文本关
{
  const norm = nm => String(nm).replace(/\s+/g, '');
  const got = PORTS.map(l => norm(l.name)).sort();
  const want = ['仓库番1', '仓库番2', '仓库番3', '仓库番4', '仓库番5', '仓库番6', '仓库番7', '仓库番241', '狼烟四起2-1'].sort();
  ok(JSON.stringify(got) === JSON.stringify(want), '名字区分移植关（仓库番 N）与社区关（与顺序无关）', PORTS.map(l => l.name));
}
ok(PORTS.every(l => /^推箱子\//.test(l.file) && /\.json$/.test(l.file)) &&
  new Set(PORTS.map(l => l.file)).size === PORTS.length,
  '移植/社区关一关一文件（都在 推箱子/ 下，路径不重复）', PORTS.map(l => l.file));
ok(HAND.every(l => /\.json$/.test(l.file)) && new Set(HAND.map(l => l.file)).size === HAND.length,
  '手工关也是一关一文件', HAND.map(l => l.file));
const lvDir = path.join(__dirname, '..', '..', 'levels');
const lists = [];
for (const d of fs.readdirSync(lvDir)) {
  const p = path.join(lvDir, d, '_list.json');
  if (fs.existsSync(p)) lists.push(d + '/_list.json');
}
ok(lists.length === 0, '全库都不再有 _list.json（目录即清单）', lists);
const sokobanFiles = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const q = path.join(d, e.name);
  if (e.isDirectory()) walk(q); else if (e.name.endsWith('.json')) sokobanFiles.push(q);
} })(path.join(lvDir, '推箱子'));
ok(sokobanFiles.length === 11, '推箱子目录（含子文件夹）里 11 个关卡文件（9 移植 + 2 手工）', sokobanFiles.length);

console.log('\n[2] 每关的块语义');
for (const lv of PORTS) {
  const raw = resolve(JSON.parse(JSON.stringify(lv.level)));
  const L = K.parse(raw), st = K.initialState(raw);
  const walls = L.pieces.filter(p => p.lock);
  const boxes = L.pieces.filter(p => p.onceOnly);
  const actors = L.pieces.filter(p => !p.lock && !p.chainOnly && !p.onceOnly);
  ok(walls.length > 0, lv.name + ' 有锁定墙块', walls.length);
  ok(boxes.length > 0, lv.name + ' 有一次被动箱块', boxes.length);
  ok(actors.length === 1 && actors[0].id === 'player', lv.name + ' 只有一个普通块（玩家）', actors.map(p => p.id));
  ok(boxes.every(p => !p.chainOnly), lv.name + ' 箱子不再带旧的被动标记');
  ok(walls.length + boxes.length + actors.length === L.pieces.length, lv.name + ' 每块只属于一种档位');
  // 两套口径：移植关（仓库番）= 砖墙/木箱/推箱人；社区关 = 岩壁/乱石/石匠，一眼能分开
  const PAL = /狼烟四起/.test(lv.name)
    ? { wall: ['岩壁', '#3f4756'], box: ['乱石', '#a08b6a'], player: ['石匠', '#ffb03a'] }
    : { wall: ['砖墙', '#9c3a2e'], box: ['木箱', '#d9a441'], player: ['推箱人', '#3f7fd6'] };
  ok(walls.every(p => p.name === PAL.wall[0] && p.color === PAL.wall[1]),
    lv.name + ' 墙统一叫「' + PAL.wall[0] + '」/ 同色');
  ok(boxes.every(p => p.name === PAL.box[0] && p.color === PAL.box[1]),
    lv.name + ' 箱统一叫「' + PAL.box[0] + '」/ 同色');
  ok(actors.every(p => p.name === PAL.player[0] && p.color === PAL.player[1]),
    lv.name + ' 玩家统一叫「' + PAL.player[0] + '」/ 同色');
  ok(walls.every(p => p.oris[0].cells.length >= 1), lv.name + ' 墙块都是多格横条/单格');
  ok(boxes.every(p => p.oris[0].cells.length === 1), lv.name + ' 箱子都是 1×1');
  ok(actors.every(p => p.oris[0].cells.length === 1), lv.name + ' 玩家是 1×1');
  ok(walls.every(p => !p.rotPlay), lv.name + ' 墙不可转');
  ok(boxes.every(p => p.rotPlay !== true), lv.name + ' 箱子不可转');
  // 紧挨的墙必须合成一块：墙格 4 连通分量数 == 墙块数
  const wc = [];
  for (let i = 0; i < L.pieces.length; i++)
    if (L.pieces[i].lock) for (const [c, r] of K.pieceCells(L, st, i)) wc.push(c + ',' + r);
  const ws = new Set(wc), seen = new Set();
  let comps = 0;
  for (const k of wc) {
    if (seen.has(k)) continue;
    comps++; const q = [k]; seen.add(k);
    while (q.length) {
      const [c, r] = q.pop().split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = (c + dx) + ',' + (r + dy);
        if (ws.has(n) && !seen.has(n)) { seen.add(n); q.push(n); }
      }
    }
  }
  ok(comps === walls.length, lv.name + ' 相邻墙已合并（4 连通分量 = 墙块数）', [comps, walls.length]);
}

console.log('\n[3] 目标：一条 goal、任意箱子占任意亮点');
for (const lv of PORTS) {
  const raw = resolve(JSON.parse(JSON.stringify(lv.level)));
  const L = K.parse(raw), st = K.initialState(raw);
  const boxIds = L.pieces.filter(p => p.onceOnly).map(p => p.id);
  const goals = raw.goals;
  ok(goals.length === 1, lv.name + ' 只有一条目标');
  const g = goals[0];
  ok(Object.keys(g).sort().join(',') === 'need,pieces,spots' && g.need === 'all',
    lv.name + ' 目标是 {pieces,spots,need:"all"}（几块全到位、位置可换）', Object.keys(g));
  ok(Array.isArray(g.pieces) && g.pieces.length === boxIds.length &&
    g.pieces.every(id => boxIds.indexOf(id) >= 0), lv.name + ' goal.pieces 就是全部箱子', g.pieces);
  ok(Array.isArray(g.spots) && g.spots.length === boxIds.length, lv.name + ' 亮点数 = 箱子数',
    [g.spots && g.spots.length, boxIds.length]);
  ok(g.spots.every(s => s.length === 1), lv.name + ' 每个亮点占 1 格');
  const norm = K.goalNorm(L, g);
  ok(norm && norm.kind === 'place' && norm.need === boxIds.length, lv.name + ' 引擎按「全部匹配」判定');
  ok(!K.isGoal(L, st, goals), lv.name + ' 开局还没把箱子推完');
  if (lv.name === '仓库番 3') {
    // 截图里 (2,5) 有一只「已经站在亮点上」的蓝灰木箱，夹在第 3、4 个亮点之间
    const starts = lv.level.pieces.filter(p => p.onceOnly);
    const spotCells = new Set(g.spots.map(s => s[0][0] + ',' + s[0][1]));
    ok(boxIds.length === 5 && g.spots.length === 5, 'ROOM 3 补回 5 箱 5 亮点', [boxIds.length, g.spots.length]);
    ok(starts.some(p => p.x === 2 && p.y === 5), 'ROOM 3 漏掉的木箱补在 (2,5)');
    ok(starts.filter(p => spotCells.has(p.x + ',' + p.y)).length === 1,
      'ROOM 3 恰有 1 只木箱开局已站在亮点上',
      starts.filter(p => spotCells.has(p.x + ',' + p.y)).length);
  }
}

console.log('\n[4] 布局与最小棋盘');
for (const lv of PORTS) {
  const raw = resolve(JSON.parse(JSON.stringify(lv.level)));
  const L = K.parse(raw), st = K.initialState(raw);
  const used = new Set(); let bad = 0;
  for (let i = 0; i < L.pieces.length; i++) {
    for (const [c, r] of K.pieceCells(L, st, i)) {
      const k = c + ',' + r;
      if (c < 0 || r < 0 || c >= L.w || r >= L.h || used.has(k)) bad++;
      used.add(k);
    }
  }
  ok(bad === 0, lv.name + ' 不越界不重叠', bad);
  // ROOM 6 按截图的真实版面录入 11×9 5 箱；其余关仍裁到最小包围盒
  const compact = lv.name === '仓库番 6' ? (L.w === 11 && L.h === 9)
    : lv.name === '仓库番 241' ? (L.w === 8 && L.h === 4)
    : lv.name === '狼烟四起2-1' ? (L.w === 9 && L.h === 9)
    : (L.w <= 8 && L.h <= 7);
  ok(compact, lv.name + ' 棋盘尺寸符合该关版面（' + L.w + '×' + L.h + '）', [L.w, L.h]);
  const boxIdx = L.pieces.map((p, i) => p.onceOnly ? i : -1).filter(i => i >= 0);
  const playerIdx = L.pieces.findIndex(p => p.id === 'player');
  const ms = K.moves(L, st);
  ok(ms.some(m => m.i === playerIdx), lv.name + ' 玩家能主动走');
  ok(!ms.some(m => boxIdx.indexOf(m.i) >= 0 && (m.t === 'm' || m.t === 'r')),
    lv.name + ' 箱子不会自己产生走法');
  ok(ms.filter(m => m.t === 'p').every(m => (m.chain || []).filter(i => boxIdx.indexOf(i) >= 0).length <= 1),
    lv.name + ' 没有任何一步能连推两个箱子');
}

console.log('\n[5] 解法回放：直接推真的把箱子推到亮点');
for (const lv of PORTS) {
  const raw = resolve(JSON.parse(JSON.stringify(lv.level)));
  const L = K.parse(raw);
  let st = K.initialState(raw);
  const boxIdx = new Set(L.pieces.map((p, i) => p.onceOnly ? i : -1).filter(i => i >= 0));
  let pushes = 0, maxBoxesPerPush = 0;
  for (const m of (lv.solution && lv.solution.moves) || []) {
    if (m.t === 'p') {
      const n = (m.chain || []).filter(i => boxIdx.has(i)).length;
      if (n) pushes++;
      maxBoxesPerPush = Math.max(maxBoxesPerPush, n);
    }
    st = K.apply(st, m);
  }
  ok(pushes > 0, lv.name + ' 解法里用到了直接推箱子', pushes);
  ok(maxBoxesPerPush === 1, lv.name + ' 每次推只带动一个箱子（没有连推）', maxBoxesPerPush);
  ok(K.isGoal(L, st, raw.goals), lv.name + ' 回放结束所有箱子都归位');
  ok(lv.solution.steps === lv.solution.moves.length, lv.name + ' 记录的步数与解法一致',
    [lv.solution.steps, lv.solution.moves.length]);
}

console.log('\n[5.5] 四属性手工关：推链档位齐全、解法可回放');
for (const lv of HAND) {
  const raw = resolve(JSON.parse(JSON.stringify(lv.level)));
  const L = K.parse(raw), st = K.initialState(raw);
  const P = L.pieces;
  ok(P.some(p => p.lock), lv.name + ' 有锁定墙');
  ok(P.some(p => p.onceOnly), lv.name + ' 有一次被动块（箱子）');
  ok(P.some(p => p.chainOnly), lv.name + ' 有被动块');
  ok(P.some(p => !p.lock && !p.onceOnly && !p.chainOnly), lv.name + ' 有普通块（发起块）');
  // 设计点就是这条档位链：普通 → 一次被动 → 被动 可以推；普通 → 被动 → 一次被动 推不动。
  // 引擎侧由 chainShift 保证（见 test/once-passive.test.js），这里只体检「四个档位都在」。
  ok((raw.goals || []).length > 0, lv.name + ' 有目标');
  ok(!K.isGoal(L, st, raw.goals), lv.name + ' 开局未达成');
  ok(!!(lv.solution && lv.solution.moves && lv.solution.moves.length),
    lv.name + ' 存了解法（' + (lv.solution ? lv.solution.steps + ' 步' : '无') + '）');
  let cur = K.initialState(raw);
  for (const m of (lv.solution && lv.solution.moves) || []) cur = K.apply(cur, m);
  ok(K.isGoal(L, cur, raw.goals), lv.name + ' 解法回放后达成目标');
}

console.log('\n[6] 生成器 MAPS 与八关截图文件逐格一致（重新导入不会再退回旧版面）');
{
  const { MAPS, buildLevel } = require('../../tools/gen-sokoban.js');
  const sig = lv => {
    const r = resolve(JSON.parse(JSON.stringify(lv)));
    const LL = K.parse(r), ss = K.initialState(r);
    const out = [];
    LL.pieces.forEach((p, i) => {
      const tag = p.lock ? 'w' : (p.onceOnly || p.chainOnly ? 'b' : 'p');
      for (const [c, rr] of K.pieceCells(LL, ss, i)) out.push(tag + ':' + c + ',' + rr);
    });
    (lv.goals || []).forEach(g => (g.spots || []).forEach(s =>
      s.forEach(([c, rr]) => out.push('s:' + c + ',' + rr))));
    return out.sort().join('|');
  };
  for (const spec of MAPS) {
    const gen = buildLevel(spec);
    const lv = all.find(x => x.name === '仓库番 ' + (spec.label || spec.room));
    ok(!!lv && sig(gen) === sig(lv.level), 'ROOM ' + spec.room + ' 墙/箱/人/亮点逐格一致',
      lv ? [gen.w + '×' + gen.h, lv.level.w + '×' + lv.level.h] : '缺关卡');
  }
}

console.log('\n' + (fail ? 'FAILED  ' + fail + ' / ' + (pass + fail) : 'ALL PASS  ' + pass + ' 条'));
process.exit(fail ? 1 : 0);
