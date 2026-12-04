/* 求解器：随机型关卡 —— 回放本局打乱序列的逆
 *
 * 这类关每次载入 / 复位都重新打乱（几十块、几万步），通用全图搜索会把开放表撑爆。
 * 但「怎么打乱的」记在 roundLog 里，倒过来走一遍就是一条一定走得回去的解。
 * 不保证最短，也不需要最短 —— 它只是让你看到一局怎么解开。
 */
(function (global) {
  'use strict';

  const S = {
    id: 'shuffle',
    label: '打乱逆序回放',
    note: '随机型关卡每局都重新打乱：把这一局的打乱记录倒过来走一遍，就是一条必然走得回去的参考解。' +
      '<b>不保证最短</b>，也不能用来算难度分。',
    modes: null,
    async run(ctx) {
      const { K, L, st, goals } = ctx;
      const sh = ctx.shuffle || {};
      const log = sh.log;
      if (!log || !log.length) return { error: '这一局没有打乱记录（先复位重新出题）' };
      const inv = [];
      for (let k = log.length - 1; k >= 0; k--) {
        const m = log[k];
        inv.push({ i: m.i, t: 'm', dx: -m.dx, dy: -m.dy });
      }
      // 从基准态开始走：起点必须是打乱前的局面
      const start = (sh.start || st).map(p => ({ x: p.x, y: p.y, ori: p.ori }));
      let cur = start.map(p => ({ ...p }));
      for (let i = 0; i < inv.length; i++) {
        const m = inv[i];
        const ch = K.chainShift(L, cur, K.grid(L, cur), m.i, m.dx, m.dy);
        if (!ch) return { error: '逆序列第 ' + i + ' 步对不上（局面被手动改过？）' };
        cur = K.apply(cur, m);
      }
      if (goals && goals.length && !K.isGoal(L, cur, goals)) return { error: '逆序列走完没到目标' };
      return { moves: inv, start, states: null, note: '打乱序列的逆（' + inv.length + ' 单步，不保证最短）' };
    }
  };

  global.SOLVERS.register(S);
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
