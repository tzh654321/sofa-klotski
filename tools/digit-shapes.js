/* digit-shapes.js —— 「完美正方形」边长数字的字形与挖空格集合
 *
 *   这些数字是**真实从 cells 里挖掉**的（块变成自定义复杂形状），
 *   不是 evenodd 美术洞。本模块只负责算「某个边长的块要挖掉哪些格」，
 *   供生成器/校验器共用。
 *
 *   字形：5×7 精细点阵（大方块）/ 3×5 紧凑点阵（<16 的小方块），
 *   笔画缩放 p 按块大小自适应；含闭合环的数字挖空后块会分成多块，
 *   本关允许「跨块相连」。
 */
const K = require('../sofa-klotski.js');

const FINE = {
  0: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100']
};
const SMALL = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111']
};
const GAP = 1, MARGIN = 1;

function scaleFor(gw, gh, gap, side, text, margin) {
  const w = gw * text.length + gap * (text.length - 1);
  return Math.min(Math.floor((side - 2 * margin) / w), Math.floor((side - 2 * margin) / gh), 4);
}

/** 边长 side 的块要挖掉哪些格：[c,r,w,h] 矩形（真实从 cells 删除） */
function digitRects(side) {
  const text = String(side);
  if (side < 6) return null;                     // 2×2、4×4 太小，不刻
  let glyph = FINE, gw = 5, gh = 7, margin = MARGIN;
  let p = side < 16 ? 0 : scaleFor(gw, gh, GAP, side, text, margin);
  if (p < 1) { glyph = SMALL; gw = 3; gh = 5; margin = side <= 6 ? 0 : 1;
    p = scaleFor(gw, gh, GAP, side, text, margin); }
  if (p < 1) return null;

  const cells = [];
  let ox = 0;
  for (const ch of text) {
    const rows = glyph[ch];
    for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++)
      if (rows[r][c] === '1') cells.push([ox + c, r]);
    ox += gw + GAP;
  }
  const wide = gw * text.length + GAP * (text.length - 1);
  const bx = Math.floor((side - wide * p) / 2), by = Math.floor((side - gh * p) / 2);
  const real = [];
  for (const [gx, gy] of cells) for (let dy = 0; dy < p; dy++) for (let dx = 0; dx < p; dx++)
    real.push([bx + gx * p + dx, by + gy * p + dy]);
  return K.rectRuns(real).map(([c, r, w, h]) => [c, r, w, h]);
}

/** 挖空格集合（Set of "c,r"），便于校验 */
function digitCells(side) {
  const rects = digitRects(side);
  if (!rects) return null;
  const out = new Set();
  for (const [c, r, w, h] of rects) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) out.add(x + ',' + y);
  return out;
}

module.exports = { FINE, SMALL, digitRects, digitCells };
