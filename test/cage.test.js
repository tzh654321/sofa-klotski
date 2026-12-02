/* 26_刺笼 回归：约束「原块不改/目标不改/只新增普通块」+ 解法合法 + 步数 > 基线 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const K = require('../sofa-klotski.js'), SH = require('../shapes.js');

let pass = 0, fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass++; console.log('  ok  ' + msg); }
  else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); }
}

const ROOT = path.join(__dirname, '..');
const rec = JSON.parse(fs.readFileSync(path.join(ROOT, 'levels', '26_刺笼.json'), 'utf8'));
// 基准约束写死（源文件 待处理/刺笼.txt 归档后会移动，测试不能依赖它）：
// 原有 12 个锁定 1×1「刺」在棋盘边缘 + 1 个粉色 1×2 主角 u239，目标 u239 到 (5,5)-(5,6)。
const ORIG_N = 13;
const GOAL = [{ piece: 'u239', cells: [[5, 5], [5, 6]] }];

console.log('\n[1] 约束：原块不改 / 目标不改 / 只新增普通块');
ok(rec.level.pieces.length > ORIG_N, '块数增加', rec.level.pieces.length);
const orig = rec.level.pieces.slice(0, ORIG_N);
ok(orig.filter(p => p.lock).length === 12, '原有 12 个锁定刺', orig.filter(p => p.lock).length);
ok(orig.filter(p => !p.lock).length === 1 && orig.find(p => !p.lock).id === 'u239'
  && orig.find(p => !p.lock).shape === '1x2', '原有 1 个 1×2 主角');
ok(JSON.stringify(rec.level.goals) === JSON.stringify(GOAL), '目标未改', rec.level.goals);
const added = rec.level.pieces.slice(ORIG_N);
ok(added.length > 0 && added.every(p => !p.lock && !p.chainOnly && !p.onceOnly), '新增块全是普通块');

console.log('\n[2] 布局合法');
const raw = SH.resolve(JSON.parse(JSON.stringify(rec.level)));
const L = K.parse(raw), st = K.initialState(raw);
const used = new Set(); let bad = 0;
for (let i = 0; i < L.pieces.length; i++) for (const [c, r] of K.pieceCells(L, st, i)) {
  const k = c + ',' + r;
  if (c < 0 || r < 0 || c >= L.w || r >= L.h || used.has(k)) bad++;
  used.add(k);
}
ok(bad === 0, '无越界/重叠', bad);

console.log('\n[3] 解法合法且达成目标');
const mv = rec.solution.moves;
let cur = st, illegal = -1;
for (let z = 0; z < mv.length; z++) {
  if (!K.moves(L, cur).some(x => JSON.stringify(x) === JSON.stringify(mv[z]))) { illegal = z; break; }
  cur = K.apply(cur, mv[z]);
}
ok(illegal === -1, '逐走法合法', illegal);
ok(K.isGoal(L, cur, raw.goals), '回放达成目标');
// 填满棋盘状态空间过大，精确 BFS 会 OOM；这类关按参考解估算入库，标记 estimated/!optimal。
// 若能小上限穷举出最短则要求一致；否则只校验估算口径的标记正确。
const s = K.solve(L, st, raw.goals, { maxNodes: 300000 });
if (s.ok && s.visited < 300000) {
  ok(s.moves.length === mv.length, '穷举可行时 存储解==最短 (' + mv.length + ' 步)', s.moves.length);
} else {
  ok(rec.meta.estimated === true && rec.solution.optimal === false,
    '穷举不可行时 标记估算/非最优', { estimated: rec.meta.estimated, optimal: rec.solution.optimal });
}
ok(rec.solution.steps === mv.length && rec.solution.hands === K.mergeMoves(mv).length, 'solution 字段一致');

console.log('\n[4] 步数显著大于基线');
// 基线 = 只保留原 13 块（丢掉新增块）
const baseLv = { w: rec.level.w, h: rec.level.h, goals: rec.level.goals,
  pieces: rec.level.pieces.slice(0, ORIG_N) };
const baseRaw = SH.resolve(JSON.parse(JSON.stringify(baseLv)));
const bL = K.parse(baseRaw), bs = K.initialState(baseRaw);
const bsSol = K.solve(bL, bs, baseRaw.goals, { maxNodes: 500000 });
ok(bsSol.ok && mv.length > bsSol.moves.length,
  '新解 ' + mv.length + ' 步 > 基线 ' + (bsSol.ok ? bsSol.moves.length : '?') + ' 步');
ok(mv.length >= 29, '步数 >= 29', mv.length);

console.log('\n[5] meta 自洽');
ok(rec.meta && typeof rec.meta.score === 'number', '有难度分', rec.meta && rec.meta.score);
ok(rec.meta.depth === mv.length || rec.meta.estimated, 'depth 与解法一致或标注估算', rec.meta.depth);

console.log('\n结果: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
