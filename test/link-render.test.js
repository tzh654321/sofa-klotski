/* 回归：多分量块（隔块相连）的连线画法
 *
 *   node test/link-render.test.js
 *
 * 规则（用户 2026-12-03 定的口径）：
 *   · 每段画一个**中心点**，段与段之间是**中心连中心**的直线（最小生成树）；
 *   · 唯一的例外是「斜角相连」——两段正好共用一个格角点，这时优先把它们连起来，
 *     而且线走那个**共用点**（中心 → 共角 → 中心）；
 *   · 远距离、不相接的两段保持中心连中心，效果不变。
 *
 * 这个测试守：中心点数量、共角对真的拐到共用点、远距离对是直线、没有多余的线。
 */
const path = require('path');
const K = require('../sofa-klotski.js');
const { launch, sleep } = require('./cdp.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : ''))); };

/** 把 path 的 d 拆成折线（每条 M…L… 一段） */
const SPLIT = `(function(d){
  const out = []; let cur = null;
  for (const t of (d.match(/[ML]|-?[0-9.]+/g) || [])) {
    if (t === 'M') { cur = []; out.push(cur); }
    else if (t === 'L') { /* 继续往当前折线里加 */ }
    else if (cur) cur.push(+t);
  }
  return out;
})`;

const build = rects => {
  const cells = [];
  for (const [x, y, w, h] of rects) for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) cells.push({ c, r });
  return cells;
};

const CASES = {
  /* L 形条 + 右下角 1×1：共用角 (3,1)，两块中心 (1.5,0.5)/(3.5,1.5) 与共角不共线，
   * 所以「走共用点」一定能看出一个拐点 */
  '共角对': {
    rects: [[0, 0, 3, 1], [3, 1, 1, 1], [8, 6, 2, 2]],
    shared: [3, 1]
  },
  /* 八段围一圈：全都不相接 → 全部是中心连中心 */
  '一圈': {
    rects: [[5, 0, 3, 2], [2, 2, 2, 2], [9, 2, 2, 2], [0, 5, 2, 3], [11, 5, 2, 3], [2, 9, 2, 2], [9, 9, 2, 2], [5, 11, 3, 2]],
    shared: null
  }
};

(async () => {
  const b = await launch(path.join(__dirname, '..', 'index.html'));

  for (const [name, spec] of Object.entries(CASES)) {
    const cells = build(spec.rects);
    const comps = K.components(cells.map(c => [c.c, c.r]));
    const lv = { name: '连线-' + name, w: 13, h: 13, goals: [],
      pieces: [{ id: 'r0', x: 0, y: 0, ori: 0, shape: 'custom', color: '#8a5cf6', name: '', hero: false, cells, rot: false }] };
    const got = JSON.parse(await b.evalJs(`(function(){
      loadLevel(${JSON.stringify(lv)}); mode='play'; sel=null;
      const sh = shapeCache(L.pieces[0].oris[0], L.pieces[0]);
      const paths = [...document.querySelectorAll('#board path[data-part="link"]')];
      const p = paths[paths.length - 1];              // 最后一层是本色细线
      return JSON.stringify({
        dots: document.querySelectorAll('#board circle[data-part="link"]').length,
        d: p ? p.getAttribute('d') : '',
        lines: p ? ${SPLIT}(p.getAttribute('d')) : [],
        cents: sh.cents, segs: sh.segs.length,
        fills: paths.map(x => x.getAttribute('fill'))
      });
    })()`));

    console.log('\n[' + name + '] ' + comps.length + ' 段');
    // 三点折线（中心→共角→中心）如果不写 fill="none"，默认会被填成**黑三角**（用户报过的 bug）
    ok(got.fills.length > 0 && got.fills.every(f => f === 'none'),
      '连线的每一层都是 fill="none"（不会出现黑三角）', got.fills);
    ok(got.dots === comps.length, '每段一个中心点', { 点: got.dots, 段: comps.length });
    ok(got.lines.length === comps.length - 1, '线段数 = 段数 − 1（最小生成树）', got.lines.length);

    if (spec.shared) {
      const [sx, sy] = spec.shared;
      const through = got.lines.some(L => {
        for (let k = 0; k + 1 < L.length; k += 2) {
          const ax = L[k], ay = L[k + 1], bx = L[k + 2], by = L[k + 3];
          const cross = (bx - ax) * (sy - ay) - (by - ay) * (sx - ax);
          if (Math.abs(cross) > 1e-9) continue;
          const dot = (sx - ax) * (bx - ax) + (sy - ay) * (by - ay);
          const len = (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
          if (dot >= -1e-9 && dot <= len + 1e-9) return true;
        }
        return false;
      });
      ok(through || got.lines.some(L => L.length >= 6 && L[2] === sx && L[3] === sy),
        '斜角相连的两段：线经过共用点 (' + sx + ',' + sy + ')', got.d);
      // 那条共角连线必须是「中心 → 共角 → 中心」的三点折线
      const kinked = got.lines.filter(L => L.length >= 6).some(L => Math.abs(L[2] - sx) < 1e-9 && Math.abs(L[3] - sy) < 1e-9);
      ok(kinked, '共角那条是三点折线（中心→共角→中心）', got.lines.filter(L => L.length >= 6));
      // 剩下那条（远距离）必须是两点直线
      ok(got.lines.filter(L => L.length === 4).length >= 1, '远距离的两段仍是两点直线（效果不变）',
        got.lines.filter(L => L.length === 4));
    } else {
      ok(got.lines.every(L => L.length === 4), '全都不相接 → 每条都是两点直线', got.lines.map(L => L.length));
      // 每条线两端都落在某两段的中心上
      const key = (x, y) => x.toFixed(3) + ',' + y.toFixed(3);
      const cents = new Set(got.cents.map(c => key(c[0], c[1])));
      ok(got.lines.every(L => cents.has(key(L[0], L[1])) && cents.has(key(L[L.length - 2], L[L.length - 1]))),
        '线段的两个端点都是段的中心', got.lines);
    }
    await sleep(200);
    await b.shot(path.join(__dirname, '..', 'shots', 'link-' + (spec.shared ? 'touch' : 'ring') + '.png'));
  }

  await b.close();
  console.log('\n' + (fail ? `FAILED ${pass} passed, ${fail} failed` : `ALL PASS ${pass} passed, 0 failed`));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
