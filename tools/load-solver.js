/* 关卡 → 求解器的解析（node 侧）
 *
 * 求解器一个文件一个，放在 solvers/ 下，id 与文件名同名（bfs / p15 / loom / lockstep / shuffle / hanoi / file）。
 * 关卡 JSON 用 `level.solvers: ["hanoi"]` 声明「我这关用哪一个（或哪几个）」——
 * 页面和工具都只认这个声明，不再靠 solver 别名、文件名或块数去猜。
 *
 *   solversOf(level)            → ['hanoi']（没写就是 ['bfs']）
 *   loadSolver(level, id)       → 载入 solvers/<id>.js 的求解器对象（含 run(ctx)）
 *   runSolver(level, id, opts)  → 在 node 里真跑一次，返回 {moves, note, …}
 *   findLevelBySolver(dir, id)  → 在某个关卡集里按声明找关卡（不依赖文件名/编号/name）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'solvers');

/** 关卡声明的求解器 id 列表；缺省 bfs */
function solversOf(level) {
  const ids = level && Array.isArray(level.solvers) ? level.solvers : null;
  return ids && ids.length ? ids.slice() : ['bfs'];
}

/** 求解器文件路径（相对仓库根），例如 solvers/hanoi.js */
function solverFileOf(id) { return 'solvers/' + id + '.js'; }

/** 载入求解器（缓存），返回其导出对象 */
function loadSolver(level, id) {
  const theId = id || solversOf(level)[0];
  const abs = path.join(ROOT, solverFileOf(theId));
  if (!fs.existsSync(abs)) throw new Error('求解器不存在：' + abs);
  // 先保证注册表可用（每个求解器文件自己 SOLVERS.register）
  if (!global.SOLVERS) {
    global.window = global.window || global;
    require(path.join(DIR, 'index.js'));
    require(path.join(DIR, '_util.js'));
  }
  delete require.cache[require.resolve(abs)];
  const mod = require(abs);
  if (!mod || typeof mod.run !== 'function') throw new Error('求解器没有 run(ctx)：' + abs);
  return mod;
}

/** node 里跑一次求解器：自己拼一个最小 ctx（不碰 DOM） */
async function runSolver(level, id, opts) {
  opts = opts || {};
  const K = require('../sofa-klotski.js');
  const SH = require('../shapes.js');
  const raw = SH.resolve(JSON.parse(JSON.stringify(level)));
  const L = K.parse(raw), st = K.initialState(raw);
  const s = loadSolver(level, id);
  const msgs = [];
  const ctx = {
    K, SH, raw, L, st, goals: raw.goals, mode: opts.mode || null,
    maxNodes: opts.maxNodes || 900000,
    say(m) { msgs.push(String(m)); if (opts.onSay) opts.onSay(m); },
    progress(p) { if (opts.onProgress) opts.onProgress(p); },
    stopped() { return !!(opts.stopped && opts.stopped()); },
    fileSolution() { return opts.solution || null; },
    loadFileMoves: async () => opts.solution || null,
    shuffle: opts.shuffle || {},
    lockstep: require('../solvers/lockstep-core.js'),
    p15: { Puzzle15: require('../solvers/p15-core.js'), Puzzle15PDB: require('../solvers/p15-pdb.js') }
  };
  const out = await s.run(ctx);
  return Object.assign({ solver: s.id, messages: msgs }, out);
}

/** 在 levels/<relDir>/ 下按声明找关卡；返回 [{file, abs, rec}] 或 null */
function findLevelBySolver(relDir, id) {
  const dir = path.join(ROOT, 'levels', relDir);
  if (!fs.existsSync(dir)) return null;
  const hits = [];
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name[0] === '_') continue;
      const q = path.join(d, e.name);
      if (e.isDirectory()) { walk(q, rel + e.name + '/'); continue; }
      if (!e.name.endsWith('.json')) continue;
      let rec;
      try { rec = require('./levelio.js').read(q); } catch (e2) { continue; }   // hydrate：解法按需解压
      const lv = rec.level || rec;
      if (solversOf(lv).indexOf(id) >= 0) {
        hits.push({ file: ('levels/' + relDir + '/' + rel + e.name).split(path.sep).join('/'), abs: q, rec });
      }
    }
  };
  walk(dir, '');
  return hits.length ? hits : null;
}

module.exports = { solversOf, solverFileOf, loadSolver, runSolver, findLevelBySolver, ROOT, DIR };
