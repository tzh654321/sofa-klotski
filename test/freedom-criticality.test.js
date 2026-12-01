/* 自由度临界性回归（新规则 2026-11-23）
 *
 * 规则（引擎 chainShift）：一次被动块「被发起块直接撞到」时会照常把力传下去，
 * 但不能间接受力 —— 于是 普通→一次被动→被动 可以推，普通→被动→一次被动 推不动。
 *
 * 这里验证 levels/11_四重奏、12_阶梯 里存的 `freedom` 表：
 *   ① 四种属性齐全；
 *   ② 每个滑块降档 → 无解（表里 steps=null，且引擎复算也是 null）；
 *   ③ 每个滑块升档 → 严格更短（表里 steps < base，且引擎复算一致）。
 * 表是 tools/make-freedom-level.cjs 生成的，引擎规则一改这张表就对不上 —— 这就是它的用处。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');
const F = require('../tools/freedom-check.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => {
  c ? (pass++, console.log('  ok  ' + m))
    : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
};

const ROOT = path.join(__dirname, '..');
/* 这七关 2026-11-25 前后被移到实验集 levels/_lab/（页面仍能读到）。
 * 找不到文件就整段 SKIP，别让"搬目录"把回归打成红的。 */
const FILES = ['levels/_lab/四属性/11_四重奏.json', 'levels/_lab/四属性/12_阶梯.json', 'levels/_lab/四属性/13_三叠.json'];

for (const rel of FILES) {
  const rec = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  const fr = rec.freedom;
  console.log('\n[' + rec.name + ']');
  ok(!!fr && Array.isArray(fr.table) && fr.table.length > 0, '文件里带 freedom 验证表', !!fr);
  if (!fr) continue;

  const attrs = rec.level.pieces.map(p => p.lock ? F.ATTR.lock : p.onceOnly ? F.ATTR.onceOnly : p.chainOnly ? F.ATTR.chainOnly : F.ATTR.normal);
  ok(JSON.stringify(attrs) === JSON.stringify(fr.attrs), '属性表与文件一致', [attrs, fr.attrs]);
  const kinds = new Set(attrs);
  ok(kinds.size === 4 && kinds.has(0) && kinds.has(1) && kinds.has(2) && kinds.has(3),
    '四种属性齐全', [...kinds].map(k => F.NAMES[k]));

  // 用引擎把表里每一项重算一遍
  const engineSolve = (i, attr) => {
    const lv = JSON.parse(JSON.stringify(rec.level));
    const p = lv.pieces[i];
    delete p.lock; delete p.onceOnly; delete p.chainOnly;
    if (attr === F.ATTR.lock) p.lock = true;
    if (attr === F.ATTR.onceOnly) p.onceOnly = true;
    if (attr === F.ATTR.chainOnly) p.chainOnly = true;
    const L = K.parse(lv), st = K.initialState(lv);
    const r = K.solve(L, st, lv.goals, { maxNodes: 300000 });
    return r.ok ? r.moves.length : null;
  };

  const baseSteps = engineSolve(0, attrs[0]);
  ok(baseSteps === fr.base, '基线步数与表一致（' + baseSteps + '）', [baseSteps, fr.base]);

  let down = 0, up = 0, bad = 0;
  for (const row of fr.table) {
    const got = engineSolve(row.i, row.to);
    if (got !== row.steps) { bad++; console.log('    !! 第 ' + row.i + ' 块 ' + F.NAMES[row.from] + '→' + F.NAMES[row.to] + ' 表里 ' + row.steps + ' 引擎 ' + got); continue; }
    if (F.UP[row.from].includes(row.to)) {
      up++;
      ok(got !== null && got < fr.base, '第 ' + row.i + ' 块 ' + F.NAMES[row.from] + '→' + F.NAMES[row.to] + ' 更短（' + fr.base + '→' + got + '）', got);
    } else {
      down++;
      ok(got === null, '第 ' + row.i + ' 块 ' + F.NAMES[row.from] + '→' + F.NAMES[row.to] + ' 无解', got);
    }
  }
  ok(bad === 0, '引擎复算与表逐条一致（' + (up + down) + ' 条）', bad);
}

console.log('\n' + (fail ? 'FAILED  ' + pass + ' passed, ' + fail + ' failed' : 'ALL PASS  ' + pass + ' passed, 0 failed'));
/* ── 长廊版（14/15/16）：滑块多（10 面石桩），逐条都用引擎复算太慢，
 * 这里用「freedom-check 全量 + 引擎抽检」：基线用引擎解一遍比对步数，
 * 再从每种属性里各抽一条升档/降档，确认引擎与表一致。 ── */
const BIG = ['levels/_lab/四属性/14_回廊.json', 'levels/_lab/四属性/15_折返.json', 'levels/_lab/四属性/16_双人.json', 'levels/_lab/四属性/17_别针.json'];
for (const rel of BIG) {
  const rec = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  const fr = rec.freedom;
  console.log('\n[' + rec.name + ' · 长廊版]');
  if (!fr) { ok(false, '文件里带 freedom 验证表'); continue; }
  const attrs = rec.level.pieces.map(p => p.lock ? F.ATTR.lock : p.onceOnly ? F.ATTR.onceOnly : p.chainOnly ? F.ATTR.chainOnly : F.ATTR.normal);
  const kinds = new Set(attrs);
  ok(kinds.size === 4, '四种属性齐全', [...kinds].map(k => F.NAMES[k]));

  const cells = rec.level.pieces.map(p => p.y * rec.level.w + p.x);
  const goal = rec.level.goals[0].cells[0][1] * rec.level.w + rec.level.goals[0].cells[0][0];
  const chk = F.check({ w: rec.level.w, h: rec.level.h, cells, attrs, heroIdx: 0, goalCell: goal, minSteps: 1, cap: 400000 });
  ok(chk.ok && chk.steps === fr.base, '整关仍然临界（基线 ' + fr.base + ' 步）', chk.ok ? chk.steps : chk.why);

  let bad = 0;
  for (const row of fr.table) {
    const at = attrs.slice(); at[row.i] = row.to;
    const r = F.solve1(rec.level.w, rec.level.h, cells, at, 0, goal, { cap: 400000 });
    const got = r.ok ? r.steps : null;
    if (got !== row.steps) { bad++; console.log('    !! 第 ' + row.i + ' 块 ' + F.NAMES[row.from] + '→' + F.NAMES[row.to] + ' 表 ' + row.steps + ' 算 ' + got); }
  }
  ok(bad === 0, '表里 ' + fr.table.length + ' 条逐条复算一致', bad);

  const lv0 = JSON.parse(JSON.stringify(rec.level));
  const L0 = K.parse(lv0), st0 = K.initialState(lv0);
  const r0 = K.solve(L0, st0, lv0.goals, { maxNodes: 800000 });
  ok(r0.ok && r0.moves.length === fr.base, '引擎基线步数一致（' + fr.base + '）', r0.ok ? r0.moves.length : 'nosol');

  const pick = [];
  for (const k of [0, 1, 2, 3]) {
    const row = fr.table.find(x => x.from === k);
    if (row) pick.push(row);
  }
  let mism = 0;
  for (const row of pick) {
    const lv = JSON.parse(JSON.stringify(rec.level));
    const pp = lv.pieces[row.i];
    delete pp.lock; delete pp.onceOnly; delete pp.chainOnly;
    if (row.to === 0) pp.lock = true;
    if (row.to === 1) pp.onceOnly = true;
    if (row.to === 2) pp.chainOnly = true;
    const L = K.parse(lv), st = K.initialState(lv);
    const r = K.solve(L, st, lv.goals, { maxNodes: 800000 });
    const got = r.ok ? r.moves.length : null;
    if (got !== row.steps) { mism++; console.log('    !! 引擎抽检 第 ' + row.i + ' 块 ' + F.NAMES[row.from] + '→' + F.NAMES[row.to] + ' 表 ' + row.steps + ' 引擎 ' + got); }
  }
  ok(mism === 0, '引擎抽检 ' + pick.length + ' 条与表一致', mism);
}

process.exit(fail ? 1 : 0);
