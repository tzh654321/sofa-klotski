/* 求解器共用件：切片驱动生成器、把数字华容道的动作翻成引擎走法 */
(function (global) {
  'use strict';

  /** 把生成器一片一片跑完：每片 ~40ms，让浏览器刷新界面 / 响应「终止」 */
  function drive(gen, ctx, onProgress) {
    return new Promise((resolve, reject) => {
      const step = () => {
        if (ctx && ctx.stopped && ctx.stopped()) { resolve({ stopped: true }); return; }
        const t0 = Date.now();
        try {
          for (;;) {
            const r = gen.next();
            if (r.done) { resolve(r.value); return; }
            if (r.value && onProgress) onProgress(r.value);
            if (Date.now() - t0 > 40) break;
          }
        } catch (e) { reject(e); return; }
        setTimeout(step, 0);
      };
      step();
    });
  }

  /** 数字华容道的「空格滑动」序列 → 引擎走法（逐步校验合法） */
  function slidesToEngine(K, L, st, slides) {
    let cur = st.map(x => ({ x: x.x, y: x.y, ori: x.ori }));
    const moves = [], states = [];
    for (const sm of slides) {
      const dx = sm.step === 1 ? -1 : sm.step === -1 ? 1 : 0;
      const dy = sm.step === 4 ? -1 : sm.step === -4 ? 1 : 0;
      const g = K.grid(L, cur);
      const c = sm.to & 3, r = sm.to >> 2;
      const i = g[r * L.w + c];
      if (i < 0) return null;
      const mv = K.moves(L, cur).find(m => m.i === i && (m.t === 'm' || m.t === 'p') && m.dx === dx && m.dy === dy);
      if (!mv) return null;
      cur = K.apply(cur, mv);
      moves.push(mv); states.push(cur);
    }
    return { moves, states };
  }

  const U = { drive, slidesToEngine };
  global.SolverUtil = U;
  if (typeof module !== 'undefined' && module.exports) module.exports = U;
})(typeof window !== 'undefined' ? window : globalThis);
