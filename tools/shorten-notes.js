/* 关卡描述瘦身：只留「来源 / 特征（多大、几块、多长、长什么样）」
 *
 *   node tools/shorten-notes.js [--dry]
 *
 * 目标是 20 字上下（不是硬标准）。原来的长段说明里，尺寸/块数/步数这些
 * 都能从关卡数据直接算出来，比手写更不会过期；手写只保留真正有辨识度的特征。
 */
const fs = require('fs');
const path = require('path');
const LIO = require('./levelio.js');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

const ROOT = path.join(__dirname, '..', 'levels');
const DRY = process.argv.includes('--dry');

/* 手写特征：只给真正有辨识度的关写，其余自动生成 */
const OVERRIDE = {
  '完美正方形': '112×112 · 21 块拼成完美正方形',
  '汉诺塔': '五层同心环，整块搬进右厅',
  '汉诺塔之mc肝帝': '五层同心环 · 只有中间一行是走廊',
  '沸点': '七个等大空心泡 · 最挤的气泡关',
  '汽水开盖': '五个大气泡 + 一个小气泡',
  '金鱼冒泡': '三个小气泡 + 一个大泡泡',
  '二维码': '初始版面就是一整张二维码',
  '字母表': '初始版面是像素字母表',
  '十字阵': '65 个十字块铺满 20×20',
  '十字阵·小': '10×10 版的十字阵',
  '阡陌交通': '13×13 石墩点阵里的长走廊',
  '刺笼': '12 根锁定刺 + 1×2 主角',
  '狼烟四起2-1': '社区文本关 · 11 颗乱石归位',
  '2^4': '4×4 上 4 个 2×2，只有 2 个朝向',
  '嵌套': '八个框套在一起，搬动要一层层来',
  '五货换场': '五件货物各有各的位置',
  '双工位交接': '两个工位来回倒手',
  '借力': '靠被动块传力',
  '借大力': '一条长推链借力',
  '被动推演': '两块被动块当支点',
  '深夜食堂': '一堆小件挤在柜台里',
  '家具城': '沙发要绕开家具',
  '万里征途': '一千多步的长征',
  '月相': '扇形块像月亮一样转'
};

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const q = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name[0] !== '_' || e.name === '_lab') walk(q, out); continue; }
    if (e.name.endsWith('.json')) out.push(q);
  }
}

function shapeOf(lv, rec0name) {
  let L = null;
  try { L = K.parse(SH.resolve(JSON.parse(JSON.stringify(lv)))); } catch (e) { return null; }
  const n = L.pieces.length;
  const locks = L.pieces.filter(p => p.lock).length;
  const movers = n - locks;
  let trait;
  if (/^迷宫/.test(lv.name || rec0name)) trait = '迷宫';
  else if (lv.nested) trait = '嵌套 ' + lv.nested.frames.length + ' 框搬环';
  else if (lv.solver === 'loom') trait = '织布机 ' + n + ' 块';
  else if (lv.w === 4 && lv.h === 4 && n === 15) trait = '数字华容道 ' + n + ' 块';
  else if (lv.shuffle && L.plainScramble) trait = '单空位连环 ' + n + ' 块';
  else if (lv.shuffle) trait = '随机打乱 ' + n + ' 块';
  else if (/^仓库番|^狼烟/.test(rec0name)) trait = '推箱子 ' + movers + ' 箱';
  else if (locks && locks >= n / 2) trait = '锁墙 + ' + movers + ' 块';
  else trait = n + ' 块';
  return trait;
}

function stepsOf(rec) {
  const m = rec.meta || {};
  if (m.depth > 0) return '最短 ' + m.depth + ' 步';
  if (rec.solution && rec.solution.steps > 0) return '参考 ' + rec.solution.steps + ' 步';
  return '';
}

function build(rec) {
  const lv = rec.level;
  const name = rec.name || lv.name || '';
  const base = OVERRIDE[name];
  const trait = shapeOf(lv, name);
  const st = stepsOf(rec);
  if (base) return base;
  const parts = [lv.w + '×' + lv.h, trait, st].filter(Boolean);
  let txt = parts.join(' · ');
  if (txt.length > 24) txt = [lv.w + '×' + lv.h, trait].join(' · ');
  return txt;
}

const files = [];
walk(ROOT, files);
let changed = 0, longest = 0, worst = '';
for (const f of files) {
  let rec;
  try { rec = LIO.read(f); } catch (e) { continue; }
  if (!rec || !rec.level) continue;
  const txt = build(rec);
  const old = rec.note || '';
  if (old === txt && (rec.level.note || '') === txt) continue;
  rec.note = txt;
  rec.level.note = txt;
  changed++;
  if (txt.length > longest) { longest = txt.length; worst = rec.name + '：' + txt; }
  if (!DRY) LIO.write(f, rec);
}
console.log('改写描述 ' + changed + ' / ' + files.length + '，最长 ' + longest + ' 字（' + worst + '）' + (DRY ? '（干跑）' : ''));
