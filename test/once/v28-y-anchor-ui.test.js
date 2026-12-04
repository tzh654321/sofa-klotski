/* 「Y 阵」页面回归：载入、命名配色、目标脚印、面板难度与最短步、块不叠放、解法回放、截图
 *   node test/once/v28-y-anchor-ui.test.js
 */
const path = require('path');
const { launch, sleep } = require('../cdp.js');

(async () => {
  const b = await launch(path.join(__dirname, '..', '..', 'index.html'));
  const ev = b.evalJs;
  let pass = 0, fail = 0;
  const ok = (c, m, x) => {
    c ? (pass++, console.log('  ok  ' + m))
      : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
  };

  /* 「Y 阵」2026-11-22 被归档到 levels/_trash/，关卡包里已经没有它了 —— 跳过而不是报红 */
  const hasY = await ev(`lib.some(e=>e.name==='Y 阵')`);
  if (!hasY) {
    console.log('SKIP  「Y 阵」已归档（levels/_trash/合移位/14_Y阵.json），页面回归跳过');
    await b.close();
    process.exit(0);
  }

  console.log('[1] 从关卡库载入 Y 阵');
  await ev(`loadLibEntry(lib.findIndex(e=>e.name==='Y 阵')); void 0`);
  await sleep(450);
  const s = JSON.parse(await ev(`JSON.stringify({
    name: raw.name, w: L.w, h: L.h,
    pieces: raw.pieces.length,
    names: [...new Set(raw.pieces.map(p=>p.name))].sort(),
    gold: raw.pieces.filter(p=>p.color==='#e8b923').map(p=>p.name),
    hero: raw.pieces.filter(p=>p.hero).map(p=>p.id),
    goals: raw.goals.length,
    spots: raw.goals[0].cells.length,
    piece: raw.goals[0].piece,
    fills: document.querySelectorAll('#gPieces [data-part="fill"]').length,
    goalMarks: document.querySelectorAll('#gGoalTop *').length,
    score: document.getElementById('dfScore').textContent,
    depth: document.getElementById('dfDepth').textContent
  })`));
  ok(s.name === 'Y 阵' && s.w === 10 && s.h === 9, '载入的是 10×9 的 Y 阵', [s.name, s.w, s.h]);
  ok(s.pieces === 7, '7 块滑块', s.pieces);
  ok(s.fills >= 7, '每块都画在棋盘上了', s.fills);
  ok(s.names.length === 7 && s.names.indexOf('主叉') >= 0, '滑块名是 主叉 + Y1..Y7', s.names);
  ok(JSON.stringify(s.gold) === '["主叉"]' && JSON.stringify(s.hero) === '["y2"]', '金色主叉 = 目标块', [s.gold, s.hero]);
  ok(s.goals === 1 && s.spots === 5 && s.piece === 'y2', '一条目标、5 格脚印、指向 y2', s);
  ok(s.goalMarks > 0, '目标脚印画出来了', s.goalMarks);
  ok(/66/.test(s.score) && /极难/.test(s.score), '面板显示 66 · 极难', s.score);
  ok(/91/.test(s.depth), '面板显示最短 91 步', s.depth);

  console.log('\n[2] 页面里的初始局面不许叠放（渲染与引擎一致）');
  const ov = JSON.parse(await ev(`(()=>{
    const st = K.initialState(window.resolveShapes(raw));
    const seen = new Map(); const dup = [];
    let out = 0;
    for (let i = 0; i < L.pieces.length; i++) for (const [c, r] of K.pieceCells(L, st, i)) {
      const k = c + ',' + r;
      if (c < 0 || r < 0 || c >= L.w || r >= L.h) out++;
      if (seen.has(k)) dup.push([k, L.pieces[seen.get(k)].id, L.pieces[i].id]); else seen.set(k, i);
    }
    return JSON.stringify({ dup: dup.length, sample: dup.slice(0, 3), out, cells: seen.size });
  })()`));
  ok(ov.dup === 0, '任何两块的格子都不重叠', ov);
  ok(ov.out === 0, '没有块出界', ov.out);
  ok(ov.cells === 39, '总计 39 格被占', ov.cells);
  await b.shot(path.join(__dirname, '..', '..', 'shots', 'y-array.png'));

  console.log('\n[3] 关卡文件里的参考解（播放按钮）');
  // loadLibEntry 会把磁盘上那份 solution 放进 fileSolution，开局点「播放」直接放
  const r = JSON.parse(await ev(`JSON.stringify({
    has: !!fileSolution, steps: fileSolution && fileSolution.steps,
    hands: fileSolution && fileSolution.hands,
    btn: document.getElementById('btnPlay').textContent,
    title: document.getElementById('btnPlay').title
  })`));
  ok(r.has && r.steps === 91 && r.hands === 55, '参考解是 91 步 / 55 手', r);
  ok(/参考解法 91 步/.test(r.btn), '按钮写着「参考解法 91 步」', r.btn);
  ok(/已验证最短/.test(r.title), '悬停里说明这份解是证过最短的', r.title);
  await ev(`document.getElementById('btnPlay').click(), void 0`);
  await sleep(300);
  const p2 = JSON.parse(await ev(`JSON.stringify({
    steps: solution && solution.moves && solution.moves.length,
    rows: document.querySelectorAll('#steps > *').length
  })`));
  ok(p2.steps === 91 && p2.rows === 55, '点播放后载入 91 步、步骤列表按 55 手渲染', p2);
  const fin = await ev(`(()=>{
    let st = K.initialState(window.resolveShapes(raw));
    for (const m of fileSolution.moves) st = K.apply(st, m);
    return K.isGoal(L, st, raw.goals);
  })()`);
  ok(fin === true, '91 步在页面引擎里回放后达成目标');
  console.log('\n[4] 解法和盘面对不上时必须被拒绝（不能满屏飞出棋盘）');
  const guard = JSON.parse(await ev(`(()=>{
    // 伪造一份「错配解法」：第一步直接把某块推出棋盘 40 格
    const bad = { moves: fileSolution.moves.map((m, k) => k === 0 ? { ...m, t: 'm', dx: 40, dy: 0 } : m), optimal: false };
    restoreSolution(bad);
    const refused = solution === null;
    // 再走「播放」按钮那条路：fileSolution 被替换成坏解后点播放
    const old = fileSolution;
    fileSolution = bad;
    document.getElementById('btnPlay').click();
    const stillNull = solution === null;
    let oob = 0;
    for (let i = 0; i < L.pieces.length; i++) for (const [c, r] of K.pieceCells(L, st, i)) {
      if (c < 0 || r < 0 || c >= L.w || r >= L.h) oob++;
    }
    fileSolution = old;
    return JSON.stringify({ refused, stillNull, oob });
  })()`));
  ok(guard.refused === true, 'restoreSolution 把出界解法拒了', guard);
  ok(guard.stillNull === true, '点「播放」也不会拿坏解演示', guard);
  ok(guard.oob === 0, '棋盘上没有任何块被推出界', guard);

  ok(b.errors.length === 0, '没有未捕获异常', b.errors.slice(0, 3));

  b.close();
  console.log('\n' + (fail ? 'FAILED  ' + fail + ' / ' + (pass + fail) : 'ALL PASS  ' + pass + ' 条'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
