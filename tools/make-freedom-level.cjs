/* 把「属性临界」搜索出来的布局写成正式关卡文件
 *
 *   node tools/make-freedom-level.cjs --cells "22,25,26,18,32" --goal 31 --w 6 --h 6 \
 *        --attrs 32210 --name 四重奏 --file "levels/21_四重奏.json"
 *
 * attrs 编码：3=普通 2=被动 1=一次被动 0=锁定；第 0 个一定是英雄（普通）。
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const W = +arg('w', 6), H = +arg('h', 6);
const CELLS = arg('cells', '').split(',').map(Number);
const GOAL = +arg('goal', 0);
const ATTRS = (arg('attrs', '32210')).split('').map(Number);
const NAME = arg('name', '四重奏');
const FILE = arg('file', null);
const NOTE = arg('note', '');

const STYLE = {
  3: { names: ['助手', '同伴'], color: '#5fa8d3' },
  2: { names: ['随从', '侍从'], color: '#8a7fd0' },   // 被动：只被推，会传力
  1: { names: ['木箱', '木箱'], color: '#d9a441' },   // 一次被动：只被直接撞
  0: { names: ['石桩', '石桩'], color: '#3f4756' },   // 锁定
};

const used = {};
const pieces = CELLS.map((c, i) => {
  const st = STYLE[ATTRS[i]];
  const k = ATTRS[i];
  used[k] = (used[k] || 0);
  const nm = st.names[Math.min(used[k], st.names.length - 1)];
  used[k]++;
  const base = {
    id: i === 0 ? 'hero' : 'p' + i,
    x: c % W, y: (c / W) | 0, ori: 0, shape: '1x1',
    color: i === 0 ? '#ffb03a' : st.color,
    name: i === 0 ? '行者' : nm,
  };
  if (i === 0) base.hero = true;
  if (ATTRS[i] === 0) base.lock = true;
  if (ATTRS[i] === 1) base.onceOnly = true;
  if (ATTRS[i] === 2) base.chainOnly = true;
  return base;
});

const level = {
  name: NAME,
  w: W, h: H,
  goals: [{ piece: 'hero', cells: [[GOAL % W, (GOAL / W) | 0]], label: '终点' }],
  pieces,
  note: NOTE || ('四属性临界：' + W + '×' + H + '，' + pieces.length + ' 个滑块。'),
};

const rec = {
  set: '待分类',
  id: '待分类-' + (arg('nn', '00')),
  name: NAME,
  origin: '属性临界设计',
  lvKey: 'freedom-' + NAME,
  note: level.note,
  source: 'designed',
  tip: level.note,
  level,
  meta: { score: null, grade: null, scoringVersion: 3, estimated: true },
  solution: null,
};

/* 把「每块 × 每档」的完整结果算出来存进关卡文件：测试拿它跟引擎逐条对拍，
 * 既锁住这关的性质，也锁住引擎的规则（规则一改，这张表就对不上）。 */
{
  const F = require('./freedom-check.js');
  const table = [];
  const base = F.solve1(W, H, CELLS, ATTRS, 0, GOAL, { cap: 400000 });
  for (let i = 0; i < CELLS.length; i++) {
    for (const b of F.UP[ATTRS[i]].concat(F.DOWN[ATTRS[i]])) {
      const at = ATTRS.slice(); at[i] = b;
      const r = F.solve1(W, H, CELLS, at, 0, GOAL, { cap: 400000 });
      table.push({ i, from: ATTRS[i], to: b, steps: r.ok ? r.steps : null });
    }
  }
  rec.freedom = { base: base.ok ? base.steps : null, attrs: ATTRS, table };
}

// 先用引擎解一遍，确认可解并记录步数（正式难度由 tools/recompute.js 算）
const L = K.parse(level);
const st = K.initialState(level);
const res = K.solve(L, st, level.goals, { maxNodes: 400000 });
console.log('引擎求解：', res.ok ? ('步数 ' + res.moves.length + ' / 手 ' + res.hands) : ('无解 ' + res.reason));

const out = FILE || path.join('levels', NAME + '.json');
fs.writeFileSync(out, JSON.stringify(rec));
console.log('已写出', out);
