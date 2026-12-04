/* 求解器：单空位连环盘（闭环三循环构造任意局面）
 *
 * 真正的算法在 solvers/lockstep-core.js（页面里挂成 window.Lockstep）：闭环三循环 → 有序三元组共轭覆盖 → 三循环分解 → 生成树归孔。
 * 只吃「恰好 1 个空位」的密铺盘；对这类盘它能从**当前局面**独立构造一条解，
 * 不需要本局打乱记录。步数不是最短（三步一组循环，够用就好）。
 */
(function (global) {
  'use strict';

  const S = {
    id: 'lockstep',
    label: '连环盘闭环构造',
    note: '只对「恰好 1 个空位」的闭环密铺盘有效：用闭环三循环把任意局面拆成三步一组，' +
      '从当前盘面独立构造出一条解。步数不是最短。',
    modes: null,
    async run(ctx) {
      const { K, L, st, goals } = ctx;
      const LS = ctx.lockstep;
      if (!LS || !LS.solve) return { error: '这个页面没加载 solvers/lockstep-core.js' };
      if (!L.plainScramble) return { error: '这一关不是单空位密铺盘，闭环构造不适用' };
      const t0 = Date.now();
      const start = st.map(p => ({ x: p.x, y: p.y, ori: p.ori }));
      let result;
      try { result = LS.solve(L, start.map(p => ({ ...p })), goals); }
      catch (e) { return { error: '闭环构造出错：' + e.message }; }
      if (!result || !result.ok) return { error: '闭环构造无法处理这个局面：' + ((result && result.reason) || '') };
      // 逐步校验 + 走到终局
      let cur = start.map(p => ({ ...p }));
      for (const m of result.moves) {
        const ch = (m.t === 'm' || m.t === 'p') ? K.chainShift(L, cur, K.grid(L, cur), m.i, m.dx, m.dy) : true;
        if (!ch) return { error: '闭环构造生成了非法步' };
        cur = K.apply(cur, m);
      }
      if (goals && goals.length && !K.isGoal(L, cur, goals)) return { error: '闭环构造的终局没达标' };
      return {
        moves: result.moves, start, states: null,
        note: '独立构造（非最短）· ' + result.moves.length + ' 单步 · ' + (Date.now() - t0) + 'ms'
      };
    }
  };

  global.SOLVERS.register(S);
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
