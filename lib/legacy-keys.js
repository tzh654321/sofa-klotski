/* lib/legacy-keys.js —— 12 个历史 key 的别名表（**不含任何关卡数据**）
 *
 * 以前这里叫 levels.js，里面是 13 关的手写几何，和 levels/*.json 重复维护、会漂移。
 * 现在关卡的唯一真相是 levels/**.json（构建成 levelpacks.js），这份文件只剩一张
 * 「老名字 → 关卡包里的 key」的对照表，供老测试/老脚本按 `LV.classic()` 这种方式取关：
 *   - 浏览器：levelpacks.js 先加载，函数**调用时**才查 window.LEVELPACKS（建表时还是 undefined）；
 *   - node：第一次调用时临时把 window 指向 globalThis，再 require 关卡包。
 * blank（空盘）是编辑器「清空棋盘」用的合成盘，没有对应关卡文件，单独保留。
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
      try { require('../levelpacks.js'); }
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
