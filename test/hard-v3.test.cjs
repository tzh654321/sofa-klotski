const LIO = require('../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');const c={console};c.window=c;c.globalThis=c;vm.createContext(c);for(const f of ['sofa-klotski.js','shapes.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),c);const K=c.Klotski,rows=[];
/* 选关：不再按「目录 + 编号前缀」找文件（levels 里的文件可以随便挪/改名）。
 * 改成按**数据特征**挑：状态空间 ≥ 1.8 万（20k 预算里一定截断）的关里取两关，
 * 再加一关超长解（≥ 800 步）验长尾。 */
const LEVELS = path.join(__dirname, '..', 'levels');
function allLevels() {
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      if (f === '_trash') continue;
      const q = path.join(d, f);
      if (fs.statSync(q).isDirectory()) { walk(q); continue; }
      if (!f.endsWith('.json')) continue;
      try {
        const rec = LIO.read(q);
        if (!rec || !rec.level) continue;
        out.push({ file: q, name: rec.name, rec, states: (rec.meta && rec.meta.states) || 0, steps: (rec.solution && rec.solution.steps) || 0,
          w: rec.level.w | 0, h: rec.level.h | 0, nested: !!rec.level.nested,
          shuffle: !!(rec.level.shuffle || (rec.level.solvers || []).indexOf('shuffle') >= 0) });
      } catch (e) { }
    }
  })(LEVELS);
  return out;
}
const pool = allLevels();
/* 只挑**小盘**的大状态空间关：4×5 / 4×7 这种，20k 预算必截断、估算又便宜。
 * （大盘 + 嵌套盘会把内存吃光，那些关有各自的回归） */
const small = x => !/_lab/.test(x.file) && !x.nested && !x.shuffle && x.w * x.h <= 80;
const hard = pool.filter(x => small(x) && x.states >= 18000 && x.steps >= 30 && x.steps <= 400)
  .sort((a, b) => b.states - a.states || a.file.localeCompare(b.file));
const longOne = pool.filter(x => small(x) && x.steps >= 800).sort((a, b) => b.steps - a.steps)[0];
assert(hard.length >= 2, '库里至少有 2 关小盘状态空间 ≥ 1.8 万');
assert(longOne, '库里至少有一关小盘长解 ≥ 800 步');
const picked = [hard[0], hard[1], longOne];
console.log('选中的关：' + picked.map(x => x.name + '(' + x.steps + '步)').join(' / '));

for (const sel of picked) {
 const e = sel.rec, raw=c.resolveShapes(JSON.parse(JSON.stringify(e.level))), L=K.parse(raw), s=K.initialState(raw), t=Date.now();
 const r=K.analyze(L,s,raw.goals,{maxNodes:20000,estimateNodes:100000,candidateMoves:e.solution?.moves}),d=K.difficulty(r);
 assert(d && d.version===3 && d.estimated && d.score<100);assert(r.estimate);assert.equal(r.depth,-1);assert.equal(r.estimate.optimal,false);
 rows.push({name:e.name,score:d.score,parts:d.parts,states:r.states,steps:r.estimate.steps,hands:r.estimate.hands,cognition:r.estimate.cognition,ms:Date.now()-t});
 console.log(JSON.stringify(rows.at(-1)));
}
assert.notEqual(rows[0].score,rows[1].score);
const long=n=>K.difficulty({depth:n,hands:n,cognition:{active:8,revisits:n,retreats:100,maxSetup:100,temptation:1000,measured:true}}).score;
assert(long(500)>long(200));assert(long(2000)>long(500));
fs.writeFileSync(path.join(__dirname,'hard-v3-results.json'),JSON.stringify(rows,null,2));console.log('v3高难长尾与预算估算通过');
