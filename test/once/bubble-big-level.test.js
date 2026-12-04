/* 回归：气泡加难版 → 31_气泡阵.json（通用 BFS 最短 76 步 / 60 分困难） */
const fs=require('fs'),path=require('path');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const K=require('../../sofa-klotski.js'),SH=require('../../shapes.js');
const {launch,sleep}=require('../cdp.js');
let pass=0,fail=0;
const ok=(c,m,x)=>{c?(pass++,console.log('  ok  '+m)):(fail++,console.log('  FAIL  '+m+(x!==undefined?' -> '+JSON.stringify(x):'')));};
// 按 id 定位关卡（并行会话会改文件名/name，如 31_气泡阵 → 31_汽水开盖），不写死路径
const LEVELS_DIR=path.join(__dirname,'..','..','levels');
function findById(id){
  // 递归找（levels 的文件可以随便挪进子文件夹），按 id 命中
  const walk=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true})){const q=path.join(d,f.name);
    if(f.isDirectory()){if(f.name==='_trash')continue;const r=walk(q);if(r)return r;continue;}
    if(!f.name.endsWith('.json'))continue;
    try{const j=JSON.parse(fs.readFileSync(q,'utf8'));if(j.id===id)return q;}catch(e){}
  }return null;};
  const hit=walk(LEVELS_DIR); if(hit) return LIO.read(hit);
  throw new Error('找不到 id='+id+' 的关卡');}
const rec=findById('待分类-31'),lv=rec.level;

console.log('[1] 文件层：命名 / 全普通 / 真空心圆 / 更大更多 / 单目标');
ok(!!rec.name&&rec.id==='待分类-31','命名与 id',[rec.name,rec.id]);
ok(lv.w===13&&lv.h===11,'13×11 大棋盘（比旧版 9×9 大）',[lv.w,lv.h]);
ok(lv.pieces.length===6,'6 个气泡（比旧版 4 个多）',lv.pieces.length);
ok(lv.pieces.every(p=>!p.lock&&!p.chainOnly&&!p.onceOnly),'全部普通块');
function isHollowRing(cells){
  const set=new Set(cells.map(q=>q.c+','+q.r));
  const w=Math.max(...cells.map(q=>q.c))+1,h=Math.max(...cells.map(q=>q.r))+1;
  if(w!==h||w<3||cells.length>=w*h)return false;
  if(w%2===1&&set.has(((w-1)/2|0)+','+((h-1)/2|0)))return false;
  return true;
}
ok(lv.pieces.every(p=>isHollowRing(p.cells)),'每块都是真空心圆');
ok(lv.pieces.filter(p=>p.cells.length===12).length===5,'5 个大气泡（5×5菱形环）');
ok(lv.goals.length===1&&lv.goals[0].piece&&Array.isArray(lv.goals[0].cells),'单块单目标');

console.log('[2] 引擎层：占格 / 精确 BFS 76 步 / 回放');
const raw=SH.resolve(JSON.parse(JSON.stringify(lv))),L=K.parse(raw),st=K.initialState(raw);
const occ=new Set();let bad=0;
L.pieces.forEach((p,i)=>K.pieceCells(L,st,i).forEach(([x,y])=>{const k=x+','+y;if(x<0||y<0||x>=L.w||y>=L.h||occ.has(k))bad++;occ.add(k);}));
ok(bad===0,'开局占格不越界不重叠',bad);
ok(!K.isGoal(L,st,raw.goals),'开局尚未达成');
const res=K.analyze(L,st,raw.goals,{maxNodes:1200000});
ok(res.depth===76,'通用 BFS 精确最短 76 步',res.depth);
ok(!res.truncated&&res.estimated!==true,'完整枚举（非截断/估算）',res.states);
ok(rec.meta.score===60&&rec.meta.depth===76&&rec.meta.hands===39,'meta 60分/76步/39手一致',[rec.meta.score,rec.meta.depth,rec.meta.hands]);
ok(rec.solution.optimal===true&&rec.solution.steps===76,'解法标记最优且 76 步');
let s=st,il=0;for(const m of rec.solution.moves){if(!K.moves(L,s).some(x=>x.i===m.i&&x.t===m.t&&(m.t!=='m'||(x.dx===m.dx&&x.dy===m.dy))))il++;s=K.apply(s,m);}
ok(il===0,'解法回放零非法步',il);
ok(K.isGoal(L,s,raw.goals),'回放结束达成目标');
ok(res.depth>36,'比旧气泡关（36步）更难',[res.depth,36]);

console.log('[3] 关卡包一致性');
global.window={};require('../../levelpacks.js');
const e=global.window.LEVELPACKS.flatMap(p=>p.levels).find(x=>x.key==='待分类-31'||x.name===rec.name);
ok(!!e&&e.key==='待分类-31','包内 key 正确',e&&[e.name,e.file,e.key]);
ok(e&&e.meta&&e.meta.depth===76,'包内步数同步',e&&e.meta&&e.meta.depth);
ok(e&&e.solution&&e.solution.file&&e.solution.steps===76,'包内带解法元信息 + 解法文件引用');

console.log('[4] 页面层：载入');
(async()=>{
 const b=await launch(path.join(__dirname,'..','..','index.html'));
 await sleep(700);
 await b.evalJs(`(function(){const e=lib.find(x=>x.key==='待分类-31'||x.name===${JSON.stringify(rec.name)});if(!e)throw new Error('找不到');loadLibEntry(lib.indexOf(e));})()`);
 await sleep(700);
 const info=JSON.parse(await b.evalJs(`JSON.stringify({name:raw&&raw.name,pieces:L&&L.pieces.length,
   goalMarks:document.querySelectorAll('#gGoalTop *').length})`));
 ok(info.name===rec.name&&info.pieces===6&&info.goalMarks>0,'页面载入 6 块并绘制目标',info);
 b.close();
 console.log('\n'+(fail?`FAILED ${pass} passed, ${fail} failed`:`ALL PASS ${pass} passed, 0 failed`));
 process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
