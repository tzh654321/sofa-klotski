/* 逐块「长出」临界关：每次加一块（或改一块的档位），要求整关仍然
 *   ① 四档齐全（或至少含指定的档位集合）
 *   ② 每块降档必无解、升档必更短  —— 用 freedom-check.check() 全量验
 * 目标函数 = 步数 + 2·手数（手数越多，仓库 v3 难度里的 planning/choice 才涨得动）
 *
 *   node tools/freedom-grow.cjs --w 7 --h 7 --cells 0,47,45,39 --goal 46 --attrs 3120 \
 *        [--to 7] [--beam 2] [--cand 6] [--cap 400000]
 *
 * 输出：JSON 行（每行一个候选），最后打印最好的那个。
 */
const F = require('./freedom-check.js');
const solvePath = F.solvePath;

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };

const W = +arg('w', 7), H = +arg('h', 7);
const GOAL = +arg('goal', 46);
const ATTRS0 = (arg('attrs', '3120')).split('').map(Number);
const CELLS0 = (arg('cells', '0,47,45,39')).split(',').map(Number);
const TO = +arg('to', 7);          // 长到几块为止
const BEAM = +arg('beam', 2);      // 每层保留几个候选
const CAND = +arg('cand', 6);      // 进入下一层的候选上限
const CAP = +arg('cap', 400000);
const NEED = (arg('need', '0123')).split('').map(Number);   // 必须出现的档位

const objOf = r => (r.ok ? r.steps + 2 * r.hands : -1);
const hasAll = attrs => NEED.every(a => attrs.indexOf(a) >= 0);

function evalCfg(cells, attrs) {
  const p = solvePath(W, H, cells, attrs, 0, GOAL, { cap: CAP });
  if (!p.ok || p.unknown) return null;
  const c = F.check({ w: W, h: H, cells, attrs, heroIdx: 0, goalCell: GOAL, minSteps: 1, cap: CAP });
  if (!c.ok) return null;
  return { cells, attrs, steps: p.steps, hands: p.hands, by: p.by };
}

function show(r) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let s = '';
    for (let x = 0; x < W; x++) {
      const c = y * W + x;
      const i = r.cells.indexOf(c);
      if (i === 0) s += 'H ';
      else if (i > 0) s += 'BCLN'[r.attrs[i]] + ' ';
      else if (c === GOAL) s += 'G ';
      else s += '. ';
    }
    rows.push(s);
  }
  return rows.join('\n');
}

let beam = [];
const start = evalCfg(CELLS0, ATTRS0);
if (start) { beam = [start]; console.log('起点', start.steps, '步', start.hands, '手'); }
else {
  // 起点本身不临界（比如换了棋盘尺寸）——先只要求可解
  const p = solvePath(W, H, CELLS0, ATTRS0, 0, GOAL, { cap: CAP });
  if (!p.ok) { console.error('起点不可解'); process.exit(1); }
  beam = [{ cells: CELLS0, attrs: ATTRS0, steps: p.steps, hands: p.hands }];
  console.log('起点（未查临界性）', p.steps, '步', p.hands, '手');
}

let best = beam.slice().sort((a, b) => objOf(b) - objOf(a))[0];

for (let n = beam[0].cells.length; n < TO; n++) {
  const pool = [];
  for (const st of beam) {
    for (let c = 0; c < W * H; c++) {
      if (st.cells.includes(c) || c === GOAL) continue;
      for (let a = 0; a <= 3; a++) {
        const cells = st.cells.concat([c]);
        const attrs = st.attrs.concat([a]);
        if (!hasAll(attrs)) continue;
        const r = evalCfg(cells, attrs);
        if (r) pool.push(r);
      }
    }
    // 同时试「改已有块的档位」（不加块，只换属性）
    for (let i = 0; i < st.cells.length; i++) {
      for (let a = 0; a <= 3; a++) {
        if (a === st.attrs[i]) continue;
        const attrs = st.attrs.slice(); attrs[i] = a;
        if (!hasAll(attrs)) continue;
        const r = evalCfg(st.cells.slice(), attrs);
        if (r) pool.push(r);
      }
    }
  }
  pool.sort((a, b) => objOf(b) - objOf(a));
  if (!pool.length) { console.log('第', n + 1, '块：没有候选，停在这里'); break; }
  beam = pool.slice(0, BEAM);
  if (objOf(pool[0]) > objOf(best)) best = pool[0];
  console.log('→', n + 1, '块：候选', pool.length, '| 本轮最好', pool[0].steps, '步', pool[0].hands, '手',
    '| 全局最好', best.steps, '步', best.hands, '手');
  console.log(JSON.stringify({ cells: pool[0].cells, attrs: pool[0].attrs, steps: pool[0].steps, hands: pool[0].hands }));
}

console.log('\n=== 最好 ===');
console.log(JSON.stringify({ w: W, h: H, goal: GOAL, cells: best.cells, attrs: best.attrs, steps: best.steps, hands: best.hands }));
console.log(show(best));
