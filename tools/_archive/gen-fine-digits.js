/* gen-fine-digits.js —— 「完美正方形」精细镂空数字
 *
 *   背景：旧版 3×5 粗像素字（gen-pixel-digits.js）笔画太糙，且只刻 ≥18 的块。
 *   新版要求：除 2×2、4×4 太小无法刻外，所有方块都要把「边长」镂空嵌进去，
 *   且字形更精细。
 *
 *   字体：5×7 精细点阵（比 3×5 分辨率高，笔画 1 格即可辨认），10 个数字齐全。
 *   笔画缩放 p：按块边长自适应，让数字在块里占比适中；小方块 p=1，大方块 p 更大，
 *   但整体比旧 3×5×p 更精细（字形本身 5×7 而非 3×5）。
 *
 *   用法：
 *     node tools/gen-fine-digits.js            # 干跑表格
 *     node tools/gen-fine-digits.js --write     # 写回 levels/35_完美正方形.json
 *     node tools/gen-fine-digits.js --check     # 校验
 *     node tools/gen-fine-digits.js --preview   # 输出 SVG 到 tools/inbox/fine-digits-preview.svg
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');

/* 5×7 精细点阵数字（'1'=挖掉）。比 3×5 多两行两列，笔画更细、字形更接近常规字体。 */
const GLYPH = {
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
const GW = 5, GH = 7;
const GAP = 1;                       // 字距（字格）
const MARGIN_MIN = 1;                // 洞到块边至少留 1 格

/** 数字串 → 字格坐标 */
function glyphCells(text) {
  const out = [];
  let ox = 0;
  for (const ch of text) {
    const rows = GLYPH[ch];
    if (!rows) throw new Error('没有这个数字的字形: ' + ch);
    for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++)
      if (rows[r][c] === '1') out.push([ox + c, r]);
    ox += GW + GAP;
  }
  return out;
}

/* 3×5 紧凑点阵（小方块用；笔画 1 格）——比 5×7 省空间，6 格块也能刻 */
const GLYPH_SMALL = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111']
};

/** 在给定字形/边距下能取的最大笔画 p */
function scaleFor(gw0, gh0, gap0, side, text, margin) {
  const gw = gw0 * text.length + gap0 * (text.length - 1);
  return Math.min(Math.floor((side - 2 * margin) / gw), Math.floor((side - 2 * margin) / gh0), 4);
}

/** 一块（边长 side 正方形）该刻的洞 */
function holesFor(side) {
  const text = String(side);
  // 2×2、4×4 明确无法刻；其余（≥6）都要刻
  if (side < 6) return { skipped: true, side, text };

  // 大块用 5×7 精细字（留 1 格边）；小块（<16）用 3×5，避免一位数字在块里过于细长
  let useGlyph = GLYPH, gw0 = GW, gh0 = GH, gap0 = GAP, margin = MARGIN_MIN;
  let p = side < 16 ? 0 : scaleFor(gw0, gh0, gap0, side, text, margin);
  if (p < 1) {
    useGlyph = GLYPH_SMALL; gw0 = 3; gh0 = 5; gap0 = 1; margin = side <= 6 ? 0 : 1;
    p = scaleFor(gw0, gh0, gap0, side, text, margin);
  }
  if (p < 1) return { skipped: true, side, text };

  const cells = [];
  let ox0 = 0;
  for (const ch of text) {
    const rows = useGlyph[ch];
    for (let r = 0; r < gh0; r++) for (let c = 0; c < gw0; c++)
      if (rows[r][c] === '1') cells.push([ox0 + c, r]);
    ox0 += gw0 + gap0;
  }
  const gw = gw0 * text.length + gap0 * (text.length - 1);
  const ox = Math.floor((side - gw * p) / 2);
  const oy = Math.floor((side - gh0 * p) / 2);
  const real = [];
  for (const [gx, gy] of cells) for (let dy = 0; dy < p; dy++) for (let dx = 0; dx < p; dx++)
    real.push([ox + gx * p + dx, oy + gy * p + dy]);
  const rects = K.rectRuns(real).map(([c, r, w, h]) => [c, r, w, h]);
  return { skipped: false, side, text, p, font: gw0 + 'x' + gh0, rects, box: [ox, oy, gw * p, gh0 * p] };
}

function main() {
  const argv = process.argv.slice(2);
  const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const FILE = path.resolve(__dirname, '..', argOf('--file', 'levels/35_完美正方形.json'));
  const WRITE = argv.includes('--write'), CHECK = argv.includes('--check'), PREVIEW = argv.includes('--preview');
  const doc = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const lv = doc.level || doc;
  console.log('文件：' + path.relative(path.join(__dirname, '..'), FILE) + '  块数：' + lv.pieces.length);
  console.log('边长  id     字体     p  数字框(本地)         洞数');
  console.log('----------------------------------------------------------');
  const results = [];
  let changed = 0, mismatch = 0, skipped = 0;
  for (const p of lv.pieces) {
    const cs = p.cells || [];
    const side = Math.round(Math.sqrt(cs.length));
    const isSquare = side * side === cs.length && (() => {
      const s = new Set(cs.map(([c, r]) => c + ',' + r));
      for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) if (!s.has(c + ',' + r)) return false;
      return true;
    })();
    if (!isSquare) { skipped++; continue; }
    const res = holesFor(side);
    results.push({ p, side, res });
    if (res.skipped) { skipped++; if (p.holes) { delete p.holes; changed++; }
      console.log(String(side).padStart(4) + '  ' + String(p.id).padEnd(6) + '  —        跳过'); continue; }
    const want = res.rects, got = p.holes || null;
    const same = got && got.length === want.length && want.every((q, i) => q.every((v, j) => v === got[i][j]));
    console.log(String(side).padStart(4) + '  ' + String(p.id).padEnd(6) + '  ' + res.font.padEnd(6) + '  ' + String(res.p).padEnd(2) + ' ' + JSON.stringify(res.box).padEnd(20) + want.length);
    if (CHECK) { if (!same) { mismatch++; console.log('        ✗ 与文件不一致'); } }
    if (!same) { p.holes = want; changed++; }
  }
  console.log('');
  if (CHECK) { console.log(mismatch ? '不一致 ' + mismatch + ' 块' : '✓ 一致'); process.exit(mismatch ? 1 : 0); }
  if (PREVIEW) {
    // 拼一个 SVG：每块按边长比例画，块内画洞（evenodd）
    let x = 0, y = 0, maxH = 0, parts = [];
    for (const { p, side, res } of results) {
      if (res.skipped) continue;
      if (x + side > 560) { x = 0; y += maxH + 20; maxH = 0; }
      const scale = 2;
      const px = x * scale, py = y * scale, ss = side * scale;
      let path = 'M0 0H' + side + 'V' + side + 'H0Z';
      for (const [c, r, w, h] of res.rects) path += 'M' + c + ' ' + r + 'h' + w + 'v' + h + 'h-' + w + 'z';
      parts.push('<g transform="translate(' + px + ',' + py + ') scale(' + scale + ')">' +
        '<path d="' + path + '" fill="' + p.color + '" fill-rule="evenodd" stroke="#fff" stroke-width="0.15"/>' +
        '<text x="' + (side / 2) + '" y="' + (side + 3) + '" fill="#fff" font-size="3" text-anchor="middle">' + side + '</text></g>');
      x += side + 6; maxH = Math.max(maxH, side);
    }
    const W = 580, H = y + maxH + 16;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><rect width="100%" height="100%" fill="#1a1a1a"/>' + parts.join('') + '</svg>';
    fs.writeFileSync(path.join(__dirname, 'inbox', 'fine-digits-preview.svg'), svg);
    console.log('预览：tools/inbox/fine-digits-preview.svg (' + W + 'x' + H + ')');
  }
  if (WRITE) {
    if (!changed) { console.log('没有变化'); process.exit(0); }
    fs.writeFileSync(FILE, JSON.stringify(doc));
    console.log('写回：' + changed + ' 块更新，' + skipped + ' 块跳过');
  } else if (!CHECK && !PREVIEW) console.log('干跑：' + changed + ' 块需更新');
}
if (require.main === module) main();
module.exports = { GLYPH, glyphCells, holesFor, GW, GH };
