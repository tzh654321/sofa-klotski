/* gen-pixel-digits.js —— 给「完美正方形」这类方块关在块身里镂空刻出边长数字
 *
 *   每个方块内部用镂空（洞）写出它的边长，纯美术：`holes` 只进填充路径（evenodd），
 *   不进 cells —— 所以滑块数、可走步数、解法、难度分都不变。
 *
 *   字体：3×5 像素字（与大盘的方块风格一致：只有格、没有曲线），
 *        高度 5 格、宽 3 格、字距 1 格，两位数字共 7 格宽；
 *        缩放 p = min(4, floor((边长-4)/7))，四周至少留 2 格边框，p<2 的块跳过（过小不处理）。
 *
 *   用法：
 *     node tools/gen-pixel-digits.js                 # 只打印表格（干跑）
 *     node tools/gen-pixel-digits.js --write         # 写回 levels/35_完美正方形.json
 *     node tools/gen-pixel-digits.js --check         # 校验文件里的 holes 与重算结果一致
 *     node tools/gen-pixel-digits.js --file xxx.json # 换文件
 */
const fs = require('fs');
const path = require('path');
const K = require('../sofa-klotski.js');

/* 3×5 像素数字（'1' = 挖掉）。列宽固定 3，等宽排布，两位数字之间有 1 格空。 */
const GLYPH = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111']
};
const GW = 3, GH = 5;                 // 单字宽/高（字格）
const MIN_MARGIN = 2;                 // 洞到块边至少留几格
const MAX_SCALE = 4;                  // 一个字格 = 几个格子（再大就太抢戏了）
const MIN_SCALE = 2;                  // 小于 2 的笔画在盘面缩略时直接糊掉 → 小方块不处理

/** 数字串 → 字格坐标集合（[x,y]，x 向右、y 向下，整体宽 3n+n-1） */
function glyphCells(text) {
  const out = [];
  let ox = 0;
  for (const ch of text) {
    const rows = GLYPH[ch];
    if (!rows) throw new Error('没有这个数字的字形: ' + ch);
    for (let r = 0; r < GH; r++) {
      for (let c = 0; c < GW; c++) if (rows[r][c] === '1') out.push([ox + c, r]);
    }
    ox += GW + 1;                     // 字距 1
  }
  return out;
}

/** 一块（边长为 side 的正方形）该刻的洞：本地坐标 [c,r,w,h]，居中、矩形已合并 */
function holesFor(side) {
  const text = String(side);
  const p = Math.min(MAX_SCALE, Math.floor((side - MIN_MARGIN * 2) / (GW * text.length + text.length - 1)));
  if (p < MIN_SCALE) return { skipped: true, p, text };
  const cells = glyphCells(text);
  const gw = GW * text.length + text.length - 1;
  const ox = Math.floor((side - gw * p) / 2);
  const oy = Math.floor((side - GH * p) / 2);
  const real = [];
  for (const [gx, gy] of cells) {
    const c = ox + gx * p, r = oy + gy * p;
    for (let dy = 0; dy < p; dy++) for (let dx = 0; dx < p; dx++) real.push([c + dx, r + dy]);
  }
  const rects = K.rectRuns(real).map(([c, r, w, h]) => [c, r, w, h]);
  return { skipped: false, p, text, rects, box: [ox, oy, gw * p, GH * p] };
}

/* ── 主流程（只在直接 `node tools/gen-pixel-digits.js` 时跑；被 require 时只导出字形工具） ── */
function main() {
  const argv = process.argv.slice(2);
  const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const FILE = path.resolve(__dirname, '..', argOf('--file', 'levels/35_完美正方形.json'));
  const WRITE = argv.includes('--write');
  const CHECK = argv.includes('--check');

  const doc = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const lv = doc.level || doc;
  let changed = 0, mismatch = 0, skipped = 0;

  console.log('文件：' + path.relative(path.join(__dirname, '..'), FILE));
  console.log('块数：' + lv.pieces.length);
  console.log('');
  console.log('边长  块id   字号p  数字框(本地)       洞矩形数');
  console.log('--------------------------------------------------------');

  for (const p of lv.pieces) {
    // 只处理「实心正方形」：cells 恰好是 side×side 的满方
    const cs = p.cells || [];
    const side = Math.round(Math.sqrt(cs.length));
    const isSquare = side * side === cs.length && !p.holes0 &&
      (() => {
        const s = new Set(cs.map(([c, r]) => c + ',' + r));
        for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) if (!s.has(c + ',' + r)) return false;
        return true;
      })();
    if (!isSquare) { skipped++; console.log(String(cs.length).padStart(4) + '  ' + String(p.id).padEnd(6) + '  —      不是实心正方形，跳过'); continue; }

    const res = holesFor(side);
    if (res.skipped) {
      skipped++;
      if (p.holes) { delete p.holes; changed++; }
      console.log(String(side).padStart(4) + '  ' + String(p.id).padEnd(6) + '  <' + MIN_SCALE + '     太小，跳过（过小的块不处理）');
      continue;
    }
    const want = res.rects;
    const got = p.holes || null;
    const same = got && got.length === want.length && want.every((q, i) => q.every((v, j) => v === got[i][j]));
    console.log(String(side).padStart(4) + '  ' + String(p.id).padEnd(6) + '  ' + String(res.p).padEnd(7) +
      JSON.stringify(res.box).padEnd(20) + want.length);
    if (CHECK) { if (!same) { mismatch++; console.log('        ✗ 与文件里的 holes 不一致：' + JSON.stringify(got)); } }
    if (!same) { p.holes = want; changed++; }
  }

  console.log('');
  if (CHECK) {
    console.log(mismatch ? '不一致 ' + mismatch + ' 块' : '✓ 文件里的 holes 与重算结果一致');
    process.exit(mismatch ? 1 : 0);
  }
  if (WRITE) {
    if (!changed) { console.log('没有变化，不写文件'); process.exit(0); }
    fs.writeFileSync(FILE, JSON.stringify(doc));      // 关卡文件是「单行紧凑 JSON」
    console.log('已写回：' + changed + ' 块更新，' + skipped + ' 块跳过，文件 ' + (fs.statSync(FILE).size / 1024).toFixed(1) + 'KB');
  } else {
    console.log('干跑：' + changed + ' 块需要更新（加 --write 落盘），' + skipped + ' 块跳过');
  }
}

if (require.main === module) {
  /* 字体已升级为精细点阵（5×7 / 3×5，除 2×2、4×4 外所有块都刻）：
   * 直接转发到 gen-fine-digits.js，避免两套生成器互相打架。保留本文件仅为向后兼容。 */
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'gen-fine-digits.js'), ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(r.status == null ? 1 : r.status);
}

/* holesFor 也委托给新字体，保证任何 require 本工具的调用方拿到的是当前关卡口径 */
const FINE = require('./gen-fine-digits.js');
module.exports = { GLYPH: FINE.GLYPH, glyphCells: FINE.glyphCells, holesFor: FINE.holesFor, GW: FINE.GW, GH: FINE.GH };
