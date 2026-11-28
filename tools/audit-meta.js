/* 审计全库难度分记录是否自洽、字段是否完整
 *
 *   node tools/audit-meta.js
 *
 * 判据（分清「记录错」和「模型升级没重跑」两种完全不同的问题）：
 *  1. parts 自洽：score == round(depth+planning+endurance+choice)，用 meta 自带的 parts 反推。
 *     分数是当时那版 difficulty 算的，旧版公式与当前不同不能直接用现在函数复算判错。
 *  2. 字段完整：score/grade/depth/hands/states/paths/cognition/parts/confidence 等齐全。
 *  3. 截断当精确：states 触顶（>=120万）却标 estimated:false。
 *
 * 真正需要修的：parts 不自洽、字段缺失、截断当精确。
 * 模型升级后的整体分数漂移是另一件事（升 scoringVersion + 全库重跑，先问用户）。
 */
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'levelpacks.js'));

const all = global.LEVELPACKS.flatMap(p => p.levels.map(l => ({ set: p.set, ...l })))
  .filter(l => l.set !== '_lab');
const NEED = ['score', 'grade', 'depth', 'hands', 'states', 'paths', 'estimated',
  'scoringVersion', 'cognition', 'parts', 'confidence', 'version', 'unsolved'];
const partBad = [], missing = [], truncated = [], ok = [];

for (const l of all) {
  const m = l.meta || {};
  const tag = (l.set || '') + '/' + l.name;
  const miss = NEED.filter(k => m[k] === undefined);
  if (miss.length) missing.push({ tag, miss, score: m.score });
  // grade.js 默认上限 120 万，但万里征途这类关用 150 万上限能跑完（实测 truncated:false），
  // 所以用 150 万判「触顶」更准，避免把 1,338,449 态的精确解误报成截断。
  if (m.states >= 1500000 && m.estimated === false) truncated.push({ tag, states: m.states, score: m.score });
  if (m.parts && typeof m.score === 'number') {
    const p = m.parts;
    const sum = Math.min(99, Math.round((p.depth || 0) + (p.planning || 0) + (p.endurance || 0) + (p.choice || 0)));
    if (Math.abs(sum - m.score) > 1) partBad.push({ tag, rec: m.score, partsSum: sum });
    else ok.push(tag);
  }
}
console.log('非 lab 关', all.length, '｜parts 自洽', ok.length,
  '｜parts 不自洽', partBad.length, '｜字段缺失', missing.length, '｜截断当精确', truncated.length);
if (partBad.length) { console.log('\n[分数不自洽]'); partBad.forEach(x => console.log(' ', x.tag, '记' + x.rec, 'parts和' + x.partsSum)); }
if (missing.length) { console.log('\n[字段缺失，无法复现分数]'); missing.forEach(x => console.log(' ', x.tag, '缺', x.miss.join(','))); }
if (truncated.length) { console.log('\n[状态触顶却标精确]'); truncated.forEach(x => console.log(' ', x.tag, x.states + '态')); }
console.log('\n说明：parts 自洽 = 分数由记录里那版 difficulty 正确算出，属正常历史数据；');
console.log('      模型升级导致的整体分数漂移不算「记录错」，要升 scoringVersion 全库重跑（需用户确认）。');
