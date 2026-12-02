/* levels.js — 老内置关的兼容层
 *
 * 12 个历史 key（classic / sofaSeat / quJingTongYou…）原来各有一份手写几何，
 * 和 levels/*.json 重复维护，改一边忘一边就会漂移。现在统一从 levelpacks.js 取：
 *   - 浏览器里 levelpacks.js 在 levels.js 之后加载，所以工厂函数在**调用时**才查
 *     window.LEVELPACKS（不能在建表时查，那时还是 undefined）；
 *   - node 里第一次调用时临时把 window 指向 globalThis，再 require 关卡包。
 * 关卡名、备注、meta 仍以 levels/**.json 为唯一真相。
 *
 * blank 是编辑器「清空棋盘」和几个老脚本要的空白盘，没有对应关卡文件，单独保留。
 */
(function (global) {
  'use strict';

  const KEYS = [
    'classic', 'yinQingYuanQue', 'fifteen',
    'lockedGate', 'ambush', 'furnitureMall', 'sofaSeat',
    'hengDaoWanMa', 'shangXiaHui', 'quJingTongYou',
    'wanLiZhengTu', 'cengCengSheKa'
  ];

  function packs() {
    if (global.LEVELPACKS) return global.LEVELPACKS;
    if (typeof require === 'function') {
      const hadWindow = Object.prototype.hasOwnProperty.call(global, 'window');
      const oldWindow = global.window;
      global.window = global;
      try { require('./levelpacks.js'); }
      catch (e) { /* 关卡包缺失时返回空盘，由调用方/测试报错 */ }
      finally {
        if (hadWindow) global.window = oldWindow;
        else delete global.window;
      }
    }
    return global.LEVELPACKS || [];
  }

  const clone = x => JSON.parse(JSON.stringify(x));

  function fromPack(key) {
    for (const p of packs()) {
      for (const lv of p.levels) {
        if (lv.key !== key) continue;
        const out = clone(lv.level);
        if (lv.meta) out.meta = clone(lv.meta);
        return out;
      }
    }
    return null;
  }

  const LEVELS = {};
  for (const k of KEYS) {
    LEVELS[k] = () => fromPack(k) || { name: k, w: 4, h: 5, pieces: [], goals: [] };
  }
  // 「空盘」这一关已经从关卡库删掉了（编辑器里改用「清空棋盘」按钮）。
  LEVELS.blank = () => ({ name: '空盘', w: 4, h: 5, pieces: [], goals: [] });

  global.LEVELS = LEVELS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
