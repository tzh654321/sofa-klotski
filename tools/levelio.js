/* 关卡记录读写 —— 解法在磁盘上只存一条压缩串（`solution.code`）
 *
 *   写：recText(rec) 把 `solution.moves`（对象数组）换成 `solution.code`，再序列化
 *   读：hydrate(rec) 给 `solution` 挂一个**惰性** `moves` getter，
 *       第一次访问 `solution.moves` 时才按关卡起始局面解压
 *
 * 这样磁盘 / 网络里的解法体积只剩 1/9 左右（全库 1.2 MB → 140 KB），
 * 而搜索、回放、测试里到处写的 `solution.moves` 一行都不用改。
 * getter 是非枚举的，所以 JSON.stringify(rec) 不会把解压出来的走法又写回去。
 */
const fs = require('fs');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

/** 惰性把 solution.moves 变成「按需解压」 */
function hydrate(rec) {
  const sol = rec && rec.solution;
  if (!sol) return rec;
  if (Array.isArray(sol.moves)) {                 // 旧文件 / 内存里新建的解：补一条 code 备用
    if (!sol.code) { try { sol.code = K.encodeMoves(sol.moves); } catch (e) { } }
    return rec;
  }
  if (!sol.code || !rec.level) return rec;
  let cache = null;
  Object.defineProperty(sol, 'moves', {
    enumerable: false, configurable: true,
    get() {
      if (cache) return cache;
      const raw = SH.resolve(JSON.parse(JSON.stringify(rec.level)));
      const L = K.parse(raw), st = K.initialState(raw);
      cache = K.decodeMoves(L, st, sol.code);
      return cache;
    }
  });
  return rec;
}

/** 读一个关卡文件（已 hydrate） */
function read(file) {
  return hydrate(JSON.parse(fs.readFileSync(file, 'utf8')));
}

/** 记录 → 可以直接写盘的文本（moves 换成 code）
 *  大文件写**单行紧凑 JSON**：112×112 的完美正方形缩进后会从 96KB 撑到 418KB；
 *  小文件保留 1 空格缩进，diff 才看得懂。 */
const COMPACT_OVER = 40 * 1024;
function recText(rec) {
  const copy = JSON.parse(JSON.stringify(rec));
  const s = copy.solution;
  if (s && Array.isArray(s.moves)) {
    if (!s.code) s.code = K.encodeMoves(s.moves);
    delete s.moves;
  }
  if (s && s.code && s.steps == null) s.steps = 0;
  const flat = JSON.stringify(copy);
  return (flat.length > COMPACT_OVER ? flat : JSON.stringify(copy, null, 1)) + '\n';
}

function write(file, rec) {
  fs.writeFileSync(file, recText(rec), 'utf8');
  return rec;
}

module.exports = { hydrate, read, recText, write, encode: K.encodeMoves, decode: K.decodeMoves };
