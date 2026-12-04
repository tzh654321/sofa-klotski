/* 求解器：织布机（8×8 / 36 块）—— 加权 A* 逐个权重试
 *
 * 通用 BFS 连第一层都铺不完。同一局面 w=10 可能十几万节点都出不来、w=5 十几秒就通，
 * 换权重比加预算管用。拿到的是**一条真解**（能回放），不保证最短。
 */
(function (global) {
  'use strict';
  const U = global.SolverUtil;

  const WEIGHTS = [5, 8, 11, 14];
  const CAP = 60000;                       // 每个权重的展开上限（约 400MB 峰值）

  const S = {
    id: 'loom',
    label: '织布机（加权 A* 扫权重）',
    note: '局面太多，通用枚举跑不完：这里用加权 A* 逐个权重试（5 / 8 / 11 / 14），' +
      '十几秒到一分钟拿到一条<b>能走通的解</b>，不证明最短。',
    modes: null,
    async run(ctx) {
      const { K, L, st, goals } = ctx;
      if (!goals || !goals.length) return { error: '这一关还没有目标' };
      const t0 = Date.now();
      for (let i = 0; i < WEIGHTS.length; i++) {
        const w = WEIGHTS[i];
        if (ctx.stopped && ctx.stopped()) return { cancelled: true };
        const gen = K.quickSolveGen(L, st, goals, { maxNodes: CAP, weight: w });
        const out = await U.drive(gen, ctx, p => ctx.progress({
          text: '织布机求解中…（权重 ' + w + '，第 ' + (i + 1) + '/' + WEIGHTS.length + ' 次）',
          pct: 4 + 92 * Math.min(1, (p.visited || 0) / CAP),
          detail: '展开 ' + (p.visited || 0).toLocaleString() + ' 个局面 · ' +
            ((p.elapsed || 0) / 1000).toFixed(1) + 's'
        }));
        if (out && out.stopped) return { cancelled: true };
        if (out && out.ok) {
          return {
            moves: out.moves, states: out.states, visited: out.visited,
            note: '快速解，未证明最短（权重 ' + w + '，' + ((Date.now() - t0) / 1000).toFixed(1) + 's）'
          };
        }
      }
      return { error: '四个权重都没在预算内解出来：可以点「复位」换一道打乱再试，或先把几条线拨顺' };
    }
  };

  global.SOLVERS.register(S);
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
