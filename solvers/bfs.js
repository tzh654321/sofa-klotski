/* 求解器：通用 BFS / A*（广度优先 + 快速解上界剪枝）
 *
 * 先跑一次加权 A* 拿一条快速解当上界，再 BFS 只展开比它浅的分支 ——
 * 既证明最短，又省掉大半状态。状态数超过上限时退化成「快速解，未证明最短」。
 */
(function (global) {
  'use strict';
  const U = global.SolverUtil;

  const S = {
    id: 'bfs',
    label: 'BFS / A*（通用）',
    note: '先跑一次加权 A* 拿快速解当上界，再用 BFS 只展开比它短的分支 —— 既证明最短，又省掉大半状态。' +
      '状态数超过上限时只给快速解（不证明最短）。',
    modes: null,
    async run(ctx) {
      const { K, L, st, goals } = ctx;
      if (!goals || !goals.length) return { error: '这一关还没有目标' };
      const cap = ctx.maxNodes || 900000;
      const t0 = Date.now();
      const gen = K.solveGen(L, st, goals, { maxNodes: cap });
      const t1 = Date.now();
      const out = await U.drive(gen, ctx, p => ctx.progress({
        text: '求解中…',
        pct: (p.phase === 'quick' ? 2 + 16 * Math.min(1, (p.visited || 0) / 20000)
          : p.phase === 'bfs' ? 18 + 78 * Math.min(1, (p.visited || 0) / 150000) : 20),
        detail: p.visited ? '展开 ' + (p.visited || 0).toLocaleString() + ' 个状态' : '准备…'
      }));
      if (out && out.stopped) return { cancelled: true };
      if (!out) return { error: '求解没有返回结果' };
      if (!out.ok) {
        return {
          error: out.reason === 'limit'
            ? '枚举到内存上限（' + cap.toLocaleString() + ' 态）仍没找到解'
            : '此局面无解：穷尽 ' + (out.visited || 0).toLocaleString() + ' 个可达状态'
        };
      }
      return {
        moves: out.moves, states: out.states, visited: out.visited,
        optimal: !!out.optimal, viaQuick: !!out.viaQuick,
        ms: Date.now() - t1,
        note: out.viaQuick
          ? (out.optimal ? '先跑快速解再剪枝：已证明没有更短的' : '状态数太多，这是快速解，未证明最短')
          : ''
      };
    }
  };

  global.SOLVERS.register(S);
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
