/* 回归：解法压缩串（solution.code）—— 全库每一关都能原样解回去
 *
 *   node test/moves-codec.test.cjs
 *
 * 关卡文件里解法只存一条字符串（K.encodeMoves），回放时 K.decodeMoves 按局面现推推链。
 * 这条测试保证「压缩 → 解压」在 111 关 / 3 万步上逐位等价，并且回放真的到目标。
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

const ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'levelpacks.js'));
for (const f of fs.readdirSync(path.join(ROOT, 'solutions'))) {
  if (f.endsWith('.js')) require(path.join(ROOT, 'solutions', f));
}
const SOLS = global.LEVELSOLUTIONS || {};
const all = window.LEVELPACKS.reduce((a, p) => a.concat(p.levels), []);

let n = 0, moves = 0, chars = 0, json = 0;
const bad = [];
for (const e of all) {
  const code = SOLS[e.key];
  if (typeof code !== 'string' || !code) continue;
  try {
    const raw = SH.resolve(JSON.parse(JSON.stringify(e.level)));
    const L = K.parse(raw), st = K.initialState(raw);
    const mv = K.decodeMoves(L, st, code);
    assert.strictEqual(mv.length, e.solution.steps, '步数与 solution.steps 不符');
    // 再压一次必须一模一样（编码稳定）
    assert.strictEqual(K.encodeMoves(mv), code, '重新压缩结果不一致');
    // 逐步回放：每步都合法（m/p 用引擎自己的 chainShift 判），终局达标
    let s = st;
    for (let i = 0; i < mv.length; i++) {
      const m = mv[i];
      if (m.t === 'm' || m.t === 'p') {
        const ch = K.chainShift(L, s, K.grid(L, s), m.i, m.dx, m.dy);
        assert.ok(ch, '第 ' + i + ' 步非法');
        assert.strictEqual(ch.length === 1 ? 'm' : 'p', m.t, '第 ' + i + ' 步走法类型不符');
      }
      s = K.apply(s, m);
    }
    if (raw.goals && raw.goals.length) assert.ok(K.isGoal(L, s, raw.goals), '回放没到目标');
    n++; moves += mv.length; chars += code.length; json += JSON.stringify(mv).length;
  } catch (err) {
    bad.push(e.name + '：' + err.message);
  }
}
console.log('压缩解法 ' + n + ' 关 / ' + moves + ' 步');
console.log('体积：JSON ' + (json / 1024).toFixed(0) + ' KB → 串 ' + (chars / 1024).toFixed(0) +
  ' KB（' + (json / Math.max(1, chars)).toFixed(1) + '×）');
if (bad.length) {
  console.log('FAILED ' + bad.length + ' 关：');
  bad.slice(0, 8).forEach(b => console.log(' - ' + b));
  process.exit(1);
}
assert.ok(n >= 100, '至少 100 关带解法');
assert.ok(json / chars > 4, '压缩比应该大于 4 倍');
console.log('ALL PASS ' + n + ' 关压缩串往返一致、逐步合法、终局达标');
