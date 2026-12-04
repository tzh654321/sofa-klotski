/* 求解器：4×4 数字华容道（15 块 + 1 个空格）
 *
 * 三种模式：
 *   fast  加权 A*（w=4），八秒预算
 *   opt   IDA* + 四个模式库（PDB）求最短，模式库在后台线程并行构建
 *   layer 分三层逐层摆好（先 1/2/3/4 那圈，再下一圈，最后两行）
 * 动作是「空格滑动」，最后统一翻译成引擎走法。
 */
(function (global) {
  'use strict';
  const U = global.SolverUtil;

  const P15_GROUPS = [[1, 2, 3, 4], [5, 9, 13], [6, 7, 8, 10, 14], [11, 12, 15]];
  let pdbs = null, poolState = 'unknown';

  function workerOK() {
    if (poolState !== 'unknown') return poolState === 'ok';
    try { const w = new global.Worker('solvers/p15-worker.js'); w.terminate(); poolState = 'ok'; }
    catch (e) { poolState = 'no'; }
    return poolState === 'ok';
  }

  function info(ctx) {
    const P = global.Puzzle15;
    if (!P) return null;
    try { return P.detect(ctx.L, ctx.st, ctx.goals); } catch (e) { return null; }
  }

  /* 建四个模式库：能用 worker 就并行建（界面不卡），否则主线程切片建。
   * 有看门狗：worker 起不来 / 半路挂掉时 15s 后自动退回主线程，别把界面吊死。 */
  function buildPDBs(ctx) {
    return new Promise(resolve => {
      if (pdbs) { resolve(pdbs); return; }
      const P = global.Puzzle15PDB;
      if (!P || typeof P.build !== 'function') { resolve(null); return; }
      const total = P15_GROUPS.length;
      let settled = false;
      const finish = list => { if (settled) return; settled = true; pdbs = list; resolve(list); };
      const mainThread = () => {
        if (settled) return;
        const out = []; let i = 0;
        const step = () => {
          if (settled) return;
          if (i >= total) { finish(out); return; }
          ctx.say('构建模式库 ' + (i + 1) + '/' + total + '（主线程）…');
          setTimeout(() => {
            try { out.push(P.build(P15_GROUPS[i])); } catch (e) { finish(null); return; }
            i++; step();
          }, 20);
        };
        step();
      };
      if (!workerOK()) { mainThread(); return; }
      const out = new Array(total);
      let finished = 0;
      const timer = setTimeout(() => {
        if (settled) return;
        poolState = 'no';                 // 这次算 worker 不可靠，后面走主线程
        mainThread();
      }, 15000);
      for (let k = 0; k < total; k++) {
        let w;
        try { w = new global.Worker('solvers/p15-worker.js'); }
        catch (e) { clearTimeout(timer); poolState = 'no'; mainThread(); return; }
        w.onmessage = ev => {
          const d = ev.data;
          if (d.cmd !== 'pdb') return;
          if (settled) { w.terminate(); return; }
          out[k] = { dist: d.dist, tiles: d.tiles, k: d.k, size: d.size, maxD: d.maxD };
          finished++;
          ctx.say('构建模式库 ' + finished + '/' + total + '（后台线程并行）…');
          w.terminate();
          if (finished === total) { clearTimeout(timer); finish(out); }
        };
        w.onerror = () => { w.terminate(); if (!settled) { clearTimeout(timer); poolState = 'no'; mainThread(); } };
        w.postMessage({ cmd: 'pdb', tiles: P15_GROUPS[k] });
      }
    });
  }

  async function solveOpt(ctx, inf) {
    const P = global.Puzzle15;
    ctx.say('准备模式数据库…');
    const db = await buildPDBs(ctx);
    if (!db) return { ok: false, reason: '模式库不可用（缺少 solvers/p15-pdb.js 或 worker）' };
    return new Promise(resolve => {
      if (!workerOK()) {
        ctx.say('搜索中（无 worker，界面会卡住）…');
        setTimeout(() => resolve(P.solve15(inf.start, inf.goal, { weight: 1, timeLimitMs: 60000, pdbs: db })), 30);
        return;
      }
      const w = new global.Worker('solvers/p15-worker.js');
      w.onmessage = ev => {
        const d = ev.data;
        if (d.cmd === 'iter') ctx.say('搜索中…当前阈值 ' + d.bound + ' 手，已展开 ' + d.expanded.toLocaleString() + ' 节点');
        else if (d.cmd === 'done') { w.terminate(); resolve(d.r); }
      };
      w.onerror = () => {
        w.terminate();
        ctx.say('后台线程出错，已退回主线程');
        resolve(P.solve15(inf.start, inf.goal, { weight: 1, timeLimitMs: 60000, pdbs: db }));
      };
      ctx.say('搜索中…（模式库就绪，已证明下界 ' + P.rootHeuristic(inf.start, inf.goal, db) + ' 手）');
      w.postMessage({ cmd: 'solve', mode: 'opt', start: inf.start, goal: inf.goal, weight: 1, timeLimitMs: 60000, pdbs: db, progress: true });
    });
  }

  function solveFast(ctx, inf, mode) {
    const P = global.Puzzle15;
    return new Promise(resolve => {
      ctx.say('计算中…');
      setTimeout(() => resolve(mode === 'fast'
        ? P.solve15astar(inf.start, inf.goal, { weight: 4, timeLimitMs: 8000 })
        : P.solve15layered(inf.start, inf.goal, { weight: 3, timeLimitMs: 8000 })), 30);
    });
  }

  const S = {
    id: 'p15',
    label: '4×4 数字华容道（PDB / 分层）',
    note: '快速解 = 加权 A*；最短解 = IDA* + 四个模式库（后台线程并行建库）；' +
      '分层解 = 分三层逐层摆好。最短解会证明最优，另外两种不保证。',
    modes: [
      { id: 'fast', label: '快速解' },
      { id: 'opt', label: '最短解' },
      { id: 'layer', label: '分层解' }
    ],
    /** 已建好的模式库（没建就是 null）—— 调试/测试用 */
    get pdbs() { return pdbs ? pdbs.map(p => [p.k, p.size, p.maxD]) : null; },
    async run(ctx) {
      const inf = info(ctx);
      if (!inf) return { error: '当前不是 4×4 数字华容道局面（4×4 / 15 块 / 单目标格）' };
      const mode = ctx.mode || 'fast';
      const res = mode === 'opt' ? await solveOpt(ctx, inf) : await solveFast(ctx, inf, mode);
      if (!res || !res.ok) {
        const why = !res ? '未知错误'
          : res.reason === 'timeout' ? '超出时间预算'
            : res.reason === 'unsolvable' ? '奇偶性判定无解（不可能是合法打乱）' : res.reason;
        return {
          status: res && res.reason === 'unsolvable' ? 'unsolvable' : 'limit',
          error: (mode === 'opt' ? '最短解失败' : '求解失败') + '：' + why +
            (res && res.expanded ? '（展开 ' + res.expanded.toLocaleString() + ' 节点' +
              (res.lowerBound ? '，已证明下界 ≥ ' + res.lowerBound + ' 手' : '') + '）' : '') +
            (mode === 'opt' ? '　这一局太深，换「分层解」或「快速解」' : '')
        };
      }
      const t = U.slidesToEngine(ctx.K, ctx.L, ctx.st, res.moves);
      if (!t) return { error: '动作翻译失败（滑步对不上棋盘）' };
      const tag = mode === 'opt' ? '最短解' : (mode === 'layer' ? '分层解' : '快速解');
      return {
        moves: t.moves, states: [ctx.st.map(x => ({ ...x }))].concat(t.states),
        visited: res.expanded, optimal: !!res.optimal,
        note: tag + (res.fallback ? '（回退）' : '') + ' · 展开 ' + (res.expanded || 0).toLocaleString() +
          ' 节点 · ' + Math.round(res.ms) + 'ms' + (res.optimal ? ' · 已证明最短' : '')
      };
    }
  };

  global.SOLVERS.register(S);
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
