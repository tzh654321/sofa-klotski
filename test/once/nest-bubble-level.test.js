/* 回归：巨泡重做版 → 32_巨泡.json（23×23，壁厚统一2的大圆+洞内3错落气泡，32步/46分） */
const fs=require('fs'),path=require('path');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const K=require('../../sofa-klotski.js'),SH=require('../../shapes.js');
const {launch,sleep}=require('../cdp.js');
let pass=0,fail=0;
const ok=(c,m,x)=>{c?(pass++,console.log('  ok  '+m)):(fail++,console.log('  FAIL  '+m+(x!==undefined?' -> '+JSON.stringify(x):'')));};
/* 按 id 在 levels/ 里找文件：关卡被挪目录/改名都不会假红（仓库约定：别写死路径/名字） */
function findLevel(name) {
  const root = path.join(__dirname,'..','..','levels');
  const hit = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { if (f !== '_trash') walk(p); }
      else if (f.endsWith('.json')) {
        try { const j = LIO.read(p); if ((j.name || '') === name) hit.push(p); } catch (e) { }
      }
    }
  })(root);
  return hit[0] || null;
}
const FILE=findLevel('巨泡');
if(!FILE){ console.log('跳过：叫「巨泡」的关卡已经不在正式关卡目录里（被移到 _trash 之类）——体检没有对象可查'); process.exit(0); }
const rec=LIO.read(FILE),lv=rec.level;

console.log('[1] 结构：大棋盘 / 气泡占满 / 壁厚一致 / 空心 / 单目标');
ok(rec.name==='巨泡'&&rec.id==='待分类-32','命名与 id',[rec.name,rec.id]);
ok(lv.w===23&&lv.h===23,'23×23 大正方形棋盘',[lv.w,lv.h]);
ok(lv.pieces.length===4,'4 个气泡（1大+3小）',lv.pieces.length);
const sizes=lv.pieces.map(p=>p.cells.length).sort((a,b)=>b-a);
ok(JSON.stringify(sizes)===JSON.stringify([124,28,28,28]),'大圆124格+三个小气泡各28格',sizes);
// 壁厚一致：每个气泡的"格数/包围盒"符合环带厚度2（bbox边长 - 洞 = 4）
function wallThickness(p){
  const w=Math.max(...p.cells.map(q=>q.c))+1,h=Math.max(...p.cells.map(q=>q.r))+1;
  return (w-1)/2; // 半径
}
const outer=lv.pieces.find(p=>p.cells.length===124);
const ow=Math.max(...outer.cells.map(q=>q.c))+1,oh=Math.max(...outer.cells.map(q=>q.r))+1;
ok(ow===21&&oh===21,'大圆直径21、几乎占满棋盘',[ow,oh]);
// 三个小气泡 bbox 都是 7×7（R3），壁厚 = 3-1 = 2；大圆 bbox 21（R10），壁厚 = 10-8 = 2
const smalls=lv.pieces.filter(p=>p.cells.length===28);
ok(smalls.length===3&&smalls.every(p=>{const w=Math.max(...p.cells.map(q=>q.c))+1;return w===7;}),'三个小气泡直径7');
// 壁厚一致：用格数验证——R环带壁厚2的格数 = 圆面积差
ok(lv.pieces.every(p=>{const w=Math.max(...p.cells.map(q=>q.c))+1,R=(w-1)/2,rin=R-2;
  let cnt=0;for(let y=0;y<w;y++)for(let x=0;x<w;x++){const d=Math.hypot(x-R,y-R);if(d<=R+0.01&&d>=rin-0.01)cnt++;}
  return cnt===p.cells.length;}),'每个气泡壁厚都=2（格数符合环带公式）');
ok(lv.pieces.every(p=>{const w=Math.max(...p.cells.map(q=>q.c))+1,h=Math.max(...p.cells.map(q=>q.r))+1;return p.cells.length<w*h;}),'每块中心留空（空心圆）');
ok(lv.pieces.every(p=>!p.lock&&!p.chainOnly&&!p.onceOnly),'全普通块');
ok(lv.goals.length===1,'单目标');
// 三个小气泡应错落（中心不同位置），而非同心叠在一起
const centers=smalls.map(p=>[p.x+(Math.max(...p.cells.map(q=>q.c))+1)/2,p.y+(Math.max(...p.cells.map(q=>q.r))+1)/2]);
const distinct=new Set(centers.map(c=>c.map(v=>Math.round(v)).join(',')));
ok(distinct.size===3,'三个小气泡错落摆放（中心各不相同）',centers);

console.log('[2] 引擎层：占格 / 32步 / 回放');
const raw=SH.resolve(JSON.parse(JSON.stringify(lv))),L=K.parse(raw),st=K.initialState(raw);
const occ=new Set();let bad=0;
L.pieces.forEach((p,i)=>K.pieceCells(L,st,i).forEach(([x,y])=>{const k=x+','+y;if(x<0||y<0||x>=L.w||y>=L.h||occ.has(k))bad++;occ.add(k);}));
ok(bad===0,'开局占格不越界不重叠',bad);
ok(!K.isGoal(L,st,raw.goals),'开局尚未达成');
const res=K.analyze(L,st,raw.goals,{maxNodes:100000});
ok(res.depth===32,'通用 BFS 最短 32 步',res.depth);
ok(!res.truncated&&res.estimated!==true,'完整枚举（非截断/估算）',res.states);
ok(rec.meta.score===46&&rec.meta.depth===32,'meta 46分/32步一致',[rec.meta.score,rec.meta.depth]);
let s=st,il=0;for(const m of rec.solution.moves){if(!K.moves(L,s).some(x=>x.i===m.i&&x.t===m.t&&(m.t!=='m'||(x.dx===m.dx&&x.dy===m.dy))))il++;s=K.apply(s,m);}
ok(il===0&&K.isGoal(L,s,raw.goals),'解法回放零非法且达标',il);
ok(res.depth>=15&&res.depth<=60,'难度适中（非极限也非过简）',res.depth);

console.log('[3] 关卡包与页面');
global.window={};require('../../levelpacks.js');
const e=global.window.LEVELPACKS.flatMap(p=>p.levels).find(x=>x.name==='巨泡');
// 关卡从 levels/ 挪进 levels/_lab/ 后 file 带目录前缀，比对文件名即可
ok(!!e&&/32_巨泡\.json$/.test(e.file)&&e.key==='待分类-32','包内 file/key 正确',e&&[e.file,e.key]);
(async()=>{
 const b=await launch(path.join(__dirname,'..','..','index.html'));
 await sleep(700);
 await b.evalJs(`(function(){const e=lib.find(x=>x.name==='巨泡');if(!e)throw new Error('找不到');loadLibEntry(lib.indexOf(e));})()`);
 await sleep(700);
 const info=JSON.parse(await b.evalJs(`JSON.stringify({name:raw&&raw.name,pieces:L&&L.pieces.length,w:L&&L.w,h:L&&L.h})`));
 ok(info.name==='巨泡'&&info.pieces===4&&info.w===23,'页面载入 23×23 四气泡',info);
 b.close();
 console.log('\n'+(fail?`FAILED ${pass} passed, ${fail} failed`:`ALL PASS ${pass} passed, 0 failed`));
 process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
