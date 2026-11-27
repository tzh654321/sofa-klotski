/* v29：自绘画布展开后的视口交互
 *  ① 放大后浮层被裁到舞台可见区里 —— 不能盖住右侧工具栏（fixed 浮层躲不进 .stage 的 overflow）
 *  ② 格子与棋盘始终对齐（浮层只裁可见范围，不挪 left/top）
 *  ③ 浮层上双指张开放大、两指中点拖动平移（和棋盘上的一致），且落第二指时撤销这一笔笔迹
 *  ④ 单指点按仍然画一格（双指逻辑没误伤）
 *  ⑤ 收起后回到侧栏，裁剪清空
 *   node test/v29-paint-viewport.test.js
 */
const path = require('path');
const { launch, sleep } = require('D:/code/hrd/sofa-klotski/test/cdp.js');
const ROOT = 'D:/code/hrd/sofa-klotski';

(async () => {
  const b = await launch(path.join(ROOT, 'index.html'));
  const ev = b.evalJs, send = b.send;
  let pass = 0, fail = 0;
  const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : ''))); };
  const near = (a, c, eps) => Math.abs(a - c) <= eps;

  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await sleep(800);

  /* 触控点：必须落在浮层当前可见区域里，否则会被 clip 掉、命不中 */
  const visible = async () => JSON.parse(await ev(`(function(){
    const p = document.getElementById('paint').getBoundingClientRect();
    const s = svg.parentElement.getBoundingClientRect();
    return JSON.stringify({
      left: Math.max(p.left, s.left), right: Math.min(p.right, s.right),
      top: Math.max(p.top, s.top), bottom: Math.min(p.bottom, s.bottom),
    });})()`));
  const cellOfBtn = async i => JSON.parse(await ev(`(function(){
    const b = document.querySelectorAll('#paint button')[${i}];
    if (!b) return 'null';
    const r = b.getBoundingClientRect();
    const p = cellAt(r.left + r.width / 2, r.top + r.height / 2);
    return JSON.stringify({ x: p.x, y: p.y, w: paintW });
  })()`));

  console.log('[1] 放大后浮层不越出舞台（不盖工具栏）');
  await ev(`document.querySelector('#tabs [data-mode="edit"]').click()`);
  await sleep(200);
  await ev(`loadLibEntry(lib.findIndex(e=>e.name==='四重奏'))`);
  await sleep(900);
  await ev(`document.getElementById('btnPaintBig').click()`);
  await sleep(400);
  {
    const base = JSON.parse(await ev(`JSON.stringify({
      clip: getComputedStyle(document.getElementById('paint')).clipPath,
      aside: document.querySelector('aside').getBoundingClientRect().left })`));
    ok(base.clip === 'none', '不放大时不需要裁剪', base.clip);

    await ev(`(function(){ const r = svg.getBoundingClientRect();
      zoomAt(r.left + r.width / 2, r.top + r.height / 2, 3); })()`);
    await sleep(400);
    const g = JSON.parse(await ev(`(function(){
      const p = document.getElementById('paint'), r = p.getBoundingClientRect();
      const s = svg.parentElement.getBoundingClientRect();
      const a = document.querySelector('aside').getBoundingClientRect();
      return JSON.stringify({ z: view.z, clip: getComputedStyle(p).clipPath,
        pRight: r.right, pTop: r.top, pBottom: r.bottom,
        sRight: s.right, sTop: s.top, sBottom: s.bottom, asideLeft: a.left });})()`));
    ok(g.z > 2.5, '已放大到 ' + g.z.toFixed(2) + ' 倍', g.z);
    ok(g.pRight > g.sRight + 10, '（前提）浮层本身确实伸出舞台：右边界 ' +
      g.pRight.toFixed(0) + ' > ' + g.sRight.toFixed(0), [g.pRight, g.sRight]);
    ok(g.clip !== 'none', '浮层按舞台做了裁剪', g.clip);

    const m = /inset\(([-\d.]+)px ([-\d.]+)px ([-\d.]+)px ([-\d.]+)px\)/.exec(g.clip);
    ok(!!m, 'clip 是 inset(上 右 下 左)', g.clip);
    if (m) {
      const [top, right, bottom, left] = m.slice(1).map(Number);
      ok(near(right, g.pRight - g.sRight, 2), '右侧裁掉 ' + right.toFixed(0) + 'px（正好等于伸出量）',
        [right, g.pRight - g.sRight]);
      ok(top >= 0 && bottom >= 0 && left >= 0, '四边都是非负内缩', [top, right, bottom, left]);
      ok(near(top, g.sTop - g.pTop, 2), '上方裁到最后正好落在舞台顶边',
        [top, g.sTop - g.pTop]);
    }

    const hit = async (x, y) => ev(`(function(){ const t = document.elementFromPoint(${x}, ${y});
      return t ? (t.closest('aside') ? 'aside' : t.closest('#paint') ? 'paint' : t.tagName) : 'null'; })()`);
    ok(await hit(Math.round(g.asideLeft + 40), Math.round(g.sTop + 200)) === 'aside',
      '工具栏中间点得到（没被浮层盖住）');
    ok(await hit(Math.round(g.sRight - 40), Math.round(g.sTop + 200)) === 'paint',
      '舞台内的棋盘区域仍然点得到画布');
    // 放大以后棋盘滚到中间，标题栏那一条也不该被画布盖住
    ok(await hit(Math.round(g.sRight / 2), 20) !== 'paint', '标题栏点不到画布', await hit(Math.round(g.sRight / 2), 20));
  }

  console.log('\n[2] 格子与棋盘对齐（裁剪不挪位置）');
  {
    const a0 = await cellOfBtn(0);
    ok(a0 && near(a0.x, 0.5, 0.02) && near(a0.y, 0.5, 0.02), '左上角那格的按钮中心 = 格 (0,0) 的中心', a0);
    const i = 24;                              // 7×7 的中间格
    const a1 = await cellOfBtn(i);
    ok(a1 && near(a1.x, (i % 7) + 0.5, 0.02) && near(a1.y, Math.floor(i / 7) + 0.5, 0.02),
      '第 ' + i + ' 格按钮中心 = 格 (' + (i % 7) + ',' + Math.floor(i / 7) + ') 的中心', a1);
  }

  console.log('\n[3] 浮层上双指张开 = 放大，且不留笔迹');
  {
    const v = await visible();
    const cx = (v.left + v.right) / 2, cy = (v.top + v.bottom) / 2;
    const pt = (x, y, id) => ({ x, y, id, radiusX: 12, radiusY: 12, force: 1 });
    const z0 = await ev('view.z');
    const px0 = await ev('paintCells.filter(v=>v>=0).length');
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(cx - 40, cy, 1)] });
    await sleep(70);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(cx - 40, cy, 1), pt(cx + 40, cy, 2)] });
    await sleep(70);
    for (const d of [70, 110, 150]) {
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(cx - d, cy, 1), pt(cx + d, cy, 2)] });
      await sleep(60);
    }
    const z1 = await ev('view.z');
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(250);
    ok(z1 > z0 * 1.5, '两指张开 → 放大（' + z0.toFixed(2) + ' → ' + z1.toFixed(2) + '）', [z0, z1]);
    ok(await ev('paintCells.filter(v=>v>=0).length') === px0,
      '落第二指时把这一笔撤销了（画布格数 ' + px0 + ' 不变）', await ev('paintCells.filter(v=>v>=0).length'));
    ok(await ev(`(function(){ const r = document.getElementById('paint').getBoundingClientRect();
        const s = svg.parentElement.getBoundingClientRect();
        return r.right > s.right + 5 && getComputedStyle(document.getElementById('paint')).clipPath !== 'none'; })()`),
      '缩放后裁剪跟着重算（仍然不越界）');
  }

  console.log('\n[4] 两指一起拖动 = 平移');
  {
    const v = await visible();
    const cy = (v.top + v.bottom) / 2;
    const sx = Math.max(v.left + 80, 60), ex = Math.min(v.right - 80, v.right - 20);
    const mid0 = (sx + ex) / 2;
    const pt = (x, y, id) => ({ x, y, id, radiusX: 12, radiusY: 12, force: 1 });
    const vx0 = await ev('view.x');
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(sx, cy, 1)] });
    await sleep(60);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(sx, cy, 1), pt(ex, cy, 2)] });
    await sleep(60);
    for (const off of [-80, -160, -240]) {
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(sx + off, cy, 1), pt(ex + off, cy, 2)] });
      await sleep(60);
    }
    const vx1 = await ev('view.x');
    const k = await ev('scaleNow()');          // 一格现在占多少屏幕 px
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(250);
    const want = 240 / k;                      // 中点左移 240px = 平移 240/k 格
    ok(near(vx1 - vx0, want, Math.max(0.02, want * 0.25)),
      '两指左移 240px → 平移 ' + (vx1 - vx0).toFixed(3) + ' 格（应≈' + want.toFixed(3) + '）', [vx0, vx1, k]);
    ok(await ev('paintCells.filter(v=>v>=0).length') === 0, '平移整段没有误画');
    const a0 = await cellOfBtn(0);
    ok(a0 && near(a0.x, 0.5, 0.02) && near(a0.y, 0.5, 0.02), '平移后仍然对齐（格 0 的中心没漂）', a0);
  }

  console.log('\n[5] 单指点按仍然画一格');
  {
    // 先退回 1 倍：放大到 11 倍时一屏连一格都放不下，找不到"完整可见"的按钮
    await ev(`resetView(); applyView()`);
    await sleep(300);
    const v = await visible();
    // 取可见区里第一个完整落在里面的按钮
    const idx = await ev(`(function(){
      const s = svg.parentElement.getBoundingClientRect();
      const bs = [...document.querySelectorAll('#paint button')];
      for (let i = 0; i < bs.length; i++) {
        const r = bs[i].getBoundingClientRect();
        if (r.width > 8 && r.left > s.left + 2 && r.right < s.right - 2 && r.top > s.top + 2 && r.bottom < s.bottom - 2) return i;
      }
      return -1; })()`);
    ok(idx >= 0, '找到一格完整可见的按钮（下标 ' + idx + '）', idx);
    if (idx >= 0) {
      const r = JSON.parse(await ev(`JSON.stringify(document.querySelectorAll('#paint button')[${idx}].getBoundingClientRect())`));
      const px = Math.round(r.left + r.width / 2), py = Math.round(r.top + r.height / 2);
      const n0 = await ev('paintCells.filter(v=>v>=0).length');
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py, id: 1, radiusX: 10, radiusY: 10, force: 1 }] });
      await sleep(80);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(250);
      const n1 = await ev('paintCells.filter(v=>v>=0).length');
      ok(n1 === n0 + 1, '单指点一下就画一格（' + n0 + ' → ' + n1 + '）', [n0, n1]);
    }
  }

  console.log('\n[6] 收起后回到侧栏，裁剪清空');
  {
    await ev(`document.getElementById('btnPaintBig').click()`);
    await sleep(300);
    const r = JSON.parse(await ev(`JSON.stringify({
      clip: document.getElementById('paint').style.clipPath || getComputedStyle(document.getElementById('paint')).clipPath,
      inAside: !!document.getElementById('paint').closest('aside'),
      big: paintBig })`));
    ok(!r.big && r.inAside, '画布回到右侧栏里', r);
    ok(r.clip === 'none' || r.clip === '', '裁剪已清空（回到侧栏不带着舞台的裁切）', r.clip);
  }

  b.close();
  console.log('\n' + (fail ? 'FAILED  ' + fail + ' failed, ' + pass + ' passed' : 'ALL PASS  ' + pass + ' passed, 0 failed'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
