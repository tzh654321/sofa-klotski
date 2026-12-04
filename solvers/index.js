/* 求解器注册表 —— 一个求解器 = 一个文件，关卡 JSON 里用 `solvers` 声明用哪一个（或哪几个）
 *
 *   solvers: ["bfs"]                通用 BFS / A*
 *   solvers: ["p15"]                4×4 数字华容道（PDB / 分层）
 *   solvers: ["loom","shuffle"]     织布机（加权 A* 扫权重）＋ 打乱逆序
 *   solvers: ["lockstep","shuffle"] 单空位连环（闭环构造）＋ 打乱逆序
 *   solvers: ["hanoi"]              嵌套盘（整盘搬动的宏动作解，来自关卡文件）
 *
 * 每个求解器文件自己 `SOLVERS.register({...})`，这里只负责按 id 取、按声明选。
 * 页面与 node 共用：都用本文件 + 各自的求解器文件。
 */
(function (global) {
  'use strict';
  const byId = {};
  const order = [];

  function register(s) {
    if (!s || !s.id) throw new Error('求解器缺少 id');
    if (byId[s.id]) throw new Error('求解器 id 重复：' + s.id);
    byId[s.id] = s; order.push(s.id);
  }
  function get(id) { return byId[id] || null; }
  function list() { return order.map(id => byId[id]); }

  /** 关卡声明的求解器（按声明顺序）；没写就退回 bfs
   *  声明了但没注册（多半是加了 solvers/xxx.js 却忘了在 index.html 里加 <script>）
   *  时大声警告一句，别让界面只显示一个空白的「求解器」。 */
  function declared(rec) {
    const lv = rec && (rec.level || rec);
    const ids = lv && Array.isArray(lv.solvers) ? lv.solvers : null;
    const out = [], missing = [];
    (ids && ids.length ? ids : ['bfs']).forEach(id => { const s = get(id); if (s) out.push(s); else missing.push(id); });
    if (missing.length && typeof console !== 'undefined') {
      console.warn('求解器没注册：' + missing.join(', ') + '（检查 index.html 的 <script src="solvers/…">）');
    }
    return out;
  }

  const API = { register, get, list, declared, get map() { return byId; } };
  global.SOLVERS = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
