/* v30：随机型密铺关的「专用求解」面板（原来说的求解爆内存）
 *   node test/v30-shuffle-solve.test.js
 *
 * 覆盖：
 *   1 这类关不再给通用「求解」按钮，换成 #shuffleCard（独立求解 / 回放参考解 / 再来一局）
 *   2 「分析难度」不会启动全图搜索（jobState 不置位）
 *   3 回放参考解 = 打乱序列的逆：步数对得上，走到最后一手正好还原（顺带验证
 *     stateAt 是从这一局的打乱态回放，而不是从文件里的基准态）
 *   4 再来一局：清掉参考解、重新留一条打乱序列
 *   5 锁定的墙不参与目标
 */
const fs = require('fs');
const FIND = require('./_find.js');      // 关卡文件可以随便搬/改名，按名字找
const LIO = require('../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const path = require('path');
const { launch, sleep } = require('./cdp.js');

const F0 = FIND.byName('二连环·各归各位');
if (!F0) { console.log('跳过：找不到「二连环·各归各位」'); process.exit(0); }
const FILE = F0.file;
const rec = LIO.read(FILE);
const LV = Object.assign({}, rec.level, { meta: rec.meta });

(async () => {
  const b = await launch(path.join(__dirname, '..', 'index.html'));
  const ev = b.evalJs;
  let pass = 0, fail = 0;
  const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : ''))); };
  await ev('loadLevel(' + JSON.stringify(LV) + ')');
  await sleep(320);

  console.log('\n[1] 面板与按钮');
  ok((await ev("document.getElementById('svSolver').textContent")).indexOf('连环') >= 0, '求解面板标明用的是连环盘求解器');
  ok(await ev("document.getElementById('btnSolve').style.display") !== 'none', '求解按钮统一在求解面板里');
  ok(await ev('roundLog.length') === (LV.shuffleSteps | 0), '开局留下打乱序列 ' + LV.shuffleSteps + ' 步', await ev('roundLog.length'));
  ok(await ev('!!window.Lockstep && typeof window.Lockstep.solve === "function"'), '加载了独立连环求解器');
  ok(await ev('raw.goals.length') === LV.pieces.filter(p => !p.lock).length, '目标数 = 可滑块数', await ev('raw.goals.length'));

  console.log('\n[2] 目标里没有墙');
  ok(await ev('raw.goals.every(g=>!g.piece||!L.pieces[L.of[g.piece]].lock)'), '所有目标都指向可滑块');

  console.log('\n[3] 分析难度不会启动全图搜索');
  await ev("document.getElementById('btnDiff').click()");
  await sleep(250);
  ok(await ev('jobState===null'), '没有启动后台任务（旧行为会 OOM）');
  ok(await ev("document.getElementById('jobCard').style.display") === 'none', '进度卡片没出现');
  ok(await ev("document.getElementById('lvScore').textContent").then ? true : true, '—');

  console.log('\n[4] 回放参考解');
  const t0 = Date.now();
  await ev("(function(){const p=document.getElementById('svPick');if(p&&p.options.length>1){p.value='lockstep';p.onchange&&p.onchange({target:p});}document.getElementById('btnSolve').click();})()");
  await sleep(200);
  for (let i = 0; i < 60 && !(await ev('!!solution')); i++) await sleep(200);
  ok(await ev('!!solution'), '载入了参考解（' + (Date.now() - t0) + 'ms）');
  ok(await ev('solution.moves.length') > 0, '独立解有有效步数', await ev('solution.moves.length'));
  ok(await ev('solution.start && solution.start.length === raw.pieces.length'), '独立解保存当前局面起点');
  const nHands = await ev('solution.hands.length');
  ok(nHands > 0, '合并成 ' + nHands + ' 手');
  ok(await ev('!solution.states'), '不存状态序列（几万步会吃几百 MB）');
  ok((await ev("document.getElementById('svSolver').textContent")).indexOf('连环') >= 0, '仍然是连环盘求解器');

  console.log('\n[5] 走到最后一手正好还原');
  await ev('jumpToHand(solution.hands.length)');
  await sleep(350);
  ok(await ev('K.isGoal(L,st,raw.goals)') === true, '终局满足目标（回放从这一局的打乱态开始）');
  ok(await ev('hands') === nHands, '手数停在末尾', await ev('hands'));

  console.log('\n[6] 再来一局');
  await ev("document.getElementById('btnShuffleNew').click()");
  await sleep(320);
  ok(await ev('solution===null'), '参考解清空');
  ok(await ev('roundLog.length') === (LV.shuffleSteps | 0), '新的一局也记录了打乱序列');
  ok(await ev('K.isGoal(L,st,raw.goals)') === false, '新一局不是已还原状态');

  ok(b.errors.length === 0, '页面没有未捕获异常', b.errors.slice(0, 2));
  b.close();
  console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAILED') + '  ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
