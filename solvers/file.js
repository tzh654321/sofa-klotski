/* 求解器：回放关卡文件里存的参考解（不搜索）
 *
 * 给「通用搜索跑不动、但作者已经用专用工具算好一条解」的关用：
 * 直接解压 solution.code，逐步校验合法性，走到终局。
 */
(function (global) {
  'use strict';

  const S = {
    id: 'file',
    label: '关卡文件参考解',
    note: '不搜索：直接回放关卡文件里存好的那条解（作者用专用工具算的）。会逐步校验，走不通就不认。',
    modes: null,
    async run(ctx) {
      const { K, L, st, goals } = ctx;
      const sol = ctx.fileSolution && ctx.fileSolution();
      if (!sol) return { error: '关卡文件里没有解法' };
      const fileSol = await ctx.loadFileMoves();     // 返回的是 solution 对象，走法在 .moves 上
      const moves = fileSol && fileSol.moves;
      if (!moves || !moves.length) return { error: '解法文件加载失败' };
      let cur = st;
      for (let i = 0; i < moves.length; i++) {
        const mv = moves[i];
        const ok = (mv.t === 'm' || mv.t === 'p')
          ? K.chainShift(L, cur, K.grid(L, cur), mv.i, mv.dx, mv.dy)
          : true;
        if (!ok) return { error: '第 ' + i + ' 步对不上当前局面（关卡改过？）' };
        cur = K.apply(cur, mv);
      }
      if (goals && goals.length && !K.isGoal(L, cur, goals)) return { error: '预存解走完没到目标' };
      return { moves, optimal: !!sol.optimal, note: '关卡文件里的解（' + moves.length + ' 单位步）' };
    }
  };

  global.SOLVERS.register(S);
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
