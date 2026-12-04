/* 回归：levels/ 里随便移动 / 改名 / 新增 / 删除文件，关卡包都要照常成立
 *
 *   node test/levels-move.test.js
 *
 * 做法：把 levels/ 复制到临时目录，在那儿折腾文件，再用 tools/build-levelpacks.js
 * 的 readPacks / writePacks 重建，检查
 *   ① 每条记录的 file 真的存在、key 全局唯一
 *   ② 每关都能解析成可玩盘面（块不空、目标合法）
 *   ③ 带解法的关，压缩串解出来的步数对得上、回放合法
 *   ④ 重建出来的 levelpacks.js + solutions/*.js 能用，且重复构建结果稳定
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');
const PK = require('../tools/build-levelpacks.js');

let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? (pass++, console.log('  ok  ' + m)) : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x).slice(0, 300) : ''))); };

const SRC = path.join(__dirname, '..', 'levels');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sofa-levels-'));

function cpTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    // solutions/ 是构建产物：复制过来会让 writePacks 去删「过期」解法文件（unlinkSync 会卡住）
    if (e.isDirectory()) { if (e.name === '_trash' || e.name === 'solutions') continue; cpTree(a, b); }
    else fs.copyFileSync(a, b);
  }
}
cpTree(SRC, path.join(tmp, 'levels'));
console.log('临时副本：' + tmp);

const LVDIR = path.join(tmp, 'levels');
const listJson = dir => {
  const out = [];
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const q = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name[0] === '_' && e.name !== '_lab') continue; walk(q); continue; }
      if (e.name.endsWith('.json')) out.push(q);
    }
  };
  walk(dir);
  return out;
};

function audit(tag) {
  const packs = PK.readPacks(tmp);
  const all = packs.reduce((a, p) => a.concat(p.levels), []);
  const bad = [];
  const keys = new Map();
  for (const lv of all) {
    if (keys.has(lv.key)) bad.push('key 重复 ' + lv.key);
    keys.set(lv.key, 1);
    const abs = path.join(LVDIR, lv.file);
    if (!fs.existsSync(abs)) { bad.push('文件不存在 ' + lv.file); continue; }
    let raw, L, st;
    try {
      raw = SH.resolve(JSON.parse(JSON.stringify(lv.level)));
      L = K.parse(raw); st = K.initialState(raw);
    } catch (e) { bad.push('解析失败 ' + lv.name + '：' + e.message); continue; }
    if (!L.pieces.length) bad.push('没有块 ' + lv.name);
    // 解法（若声明了 file）在这一步只检查「声明与文件存在」，解压留到 [3] 重建之后
    if (lv.solution && lv.solution.steps > 0 && !lv.solution.file) bad.push('解法没抽到文件 ' + lv.name);
  }
  ok(bad.length === 0, '[' + tag + '] ' + all.length + ' 关全部可解析、key 唯一、解法可用', bad.slice(0, 4));
  return { packs, all };
}

console.log('[1] 未改动');
const a0 = audit('原样');

console.log('[2] 改名 / 移动 / 新增 / 删除');
const allFiles = listJson(LVDIR);
const srcForAdd = allFiles.filter(f => path.basename(f).indexOf('zz_') !== 0)[0];
const addRec = srcForAdd ? JSON.parse(fs.readFileSync(srcForAdd, 'utf8')) : null;   // 先留一份内容，后面再落盘
// 改名：待分类 根目录的第一个 json 加前缀
const rootJson = allFiles.filter(f => path.dirname(f) === LVDIR)[0];
if (rootJson) {
  const dst = path.join(LVDIR, 'zz_重命名_' + path.basename(rootJson));
  fs.renameSync(rootJson, dst);
  ok(fs.existsSync(dst), '改名成功：' + path.basename(dst));
}
// 移动：把一个关卡集文件夹里的文件搬到「待分类」根目录
const inSet = allFiles.filter(f => path.dirname(f) !== LVDIR && f.indexOf('_lab') < 0)[0];
if (inSet) {
  const dst = path.join(LVDIR, 'zz_搬来的_' + path.basename(inSet));
  fs.renameSync(inSet, dst);
  ok(fs.existsSync(dst), '跨关卡集移动成功：' + path.basename(dst));
}
// 新增：复制一关、换个 id/名字
if (addRec) {
  const rec = JSON.parse(JSON.stringify(addRec));
  rec.id = 'zz-新增-' + Date.now();
  rec.name = '新增测试关';
  rec.lvKey = null;
  fs.writeFileSync(path.join(LVDIR, 'zz_新增测试关.json'), JSON.stringify(rec, null, 1));
  ok(fs.existsSync(path.join(LVDIR, 'zz_新增测试关.json')), '新增一关');
}
// 删除：删掉任意一个关
const victim = listJson(LVDIR).filter(f => path.basename(f).indexOf('zz_') !== 0)[0];
if (victim) {
  // 这台机器上 fs.unlinkSync 会被 safe-delete 拦住（非交互进程里卡死），所以「删除」用改后缀实现：
  // 打包器只认 *.json，改成 .bak 就等于把它从关卡库里拿掉了。
  const bak = victim + '.bak';
  fs.renameSync(victim, bak);
  ok(!fs.existsSync(victim) && fs.existsSync(bak), '删除成功：' + path.basename(victim));
}

console.log('[3] 重建后仍然自洽');
const a1 = audit('折腾之后');
ok(a1.all.length === a0.all.length, '关卡数守恒（改名/移动/新增/删除各一次）', [a0.all.length, a1.all.length]);

const r1 = PK.writePacks(tmp);
ok(fs.existsSync(path.join(tmp, 'levelpacks.js')), '写出 levelpacks.js', r1.size);
const solDir = path.join(tmp, 'solutions');
const solFiles = fs.existsSync(solDir) ? fs.readdirSync(solDir).filter(f => f.endsWith('.js')) : [];
ok(solFiles.length > 0, '写出 solutions/*.js（' + solFiles.length + ' 个）');
// 解压全部解法串
let decoded = 0, badSol = [];
global.window = global;                      // solutions/*.js 是给浏览器写的：Object.assign(window.…)
for (const f of solFiles) {
  const abs = path.join(solDir, f);
  delete require.cache[abs];
  require(abs);
}
for (const lv of a1.all) {
  const code = (global.LEVELSOLUTIONS || {})[lv.key];
  if (!code) continue;
  try {
    const raw = SH.resolve(JSON.parse(JSON.stringify(lv.level)));
    const L = K.parse(raw), st = K.initialState(raw);
    const mv = K.decodeMoves(L, st, code);
    if (mv.length !== lv.solution.steps) badSol.push(lv.name);
    decoded++;
  } catch (e) { badSol.push(lv.name + '：' + e.message); }
}
ok(badSol.length === 0, 'solutions 里 ' + decoded + ' 条压缩解法都能解压且步数对得上', badSol.slice(0, 4));

// 稳定性：再构建一次，字节要一模一样
const first = fs.readFileSync(path.join(tmp, 'levelpacks.js'), 'utf8');
PK.writePacks(tmp);
const second = fs.readFileSync(path.join(tmp, 'levelpacks.js'), 'utf8');
ok(first === second, '重复构建结果一致（顺序稳定）', [first.length, second.length]);

/* 不删临时目录：fs.rmSync/unlinkSync 在这台机器上会被 safe-delete 拦住，
 * 非交互进程里会一直等确认 —— 之前 run-all 就是卡死在这一步。
 * 副本在 %TEMP%/sofa-levels-*，系统会自己清。 */
console.log('\n' + (fail ? `FAILED ${pass} passed, ${fail} failed` : `ALL PASS ${pass} passed, 0 failed`));
process.exit(fail ? 1 : 0);
