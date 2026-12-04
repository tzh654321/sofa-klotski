/* 求解器：汉诺塔 / 嵌套盘（整盘搬动的宏动作）
 *
 * 单格 BFS 在嵌套盘上组合爆炸（200 万节点 / 153 秒仍无解）；
 * tools/solve-hanoi.js 把「整盘搬动」当宏动作，2^N-1 次递归搬动，
 * 展开成引擎能回放的单格走法存进关卡 solution。这里直接载入并校验，秒出。
 * 整盘搬动层面最优，不保证单格最短 —— 界面必须这么写。
 */
(function (global) {
  'use strict';

  const S = {
    id: 'hanoi',
    label: '汉诺塔（整盘搬动）',
    note: '把「整盘搬动」当一次宏动作递归求解（2^N−1 次），再展开成单格走法。' +
      '整盘搬动层面最优，<b>不保证单格最短</b>。',
    modes: null,
    async run(ctx) {
      const { K, L, st, goals } = ctx;
      const sol = await ctx.loadFileMoves();          // 返回的是 solution 对象，走法在 .moves 上
      const moves = sol && sol.moves;
      if (!moves || !moves.length) return { error: '关卡文件里没有汉诺塔解法' };
      let cur = st;
      for (const m of moves) cur = K.apply(cur, m);
      if (goals && goals.length && !K.isGoal(L, cur, goals)) return { error: '预存解对不上当前局面' };
      const frames = new Set((L.nested || []).map(f => f.i));
      const macro = moves.filter(m => frames.has(m.i)).length;
      return {
        moves,
        states: null,
        statesLabel: macro + ' 次整盘搬动',
        note: '整盘搬动最优，不保证单格最短（' + moves.length + ' 单位步）'
      };
    }
  };

  global.SOLVERS.register(S);
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
