/* 回归：字母表 → 39_字母表.json（5×7 像素字母 S/O/F/A 拼出单词 SOFA，132 步参考解）
 * 大状态空间：通用精确 BFS 会截断，故 meta.estimated=true、depth=null，以参考解为准。 */
const fs=require('fs'),path=require('path');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const {launch,sleep}=require('./cdp.js');
let pass=0,fail=0;
const ok=(c,m,x)=>{c?(pass++,console.log('  ok  '+m)):(fail++,console.log('  FAIL  '+m+(x!==undefined?' -> '+JSON.stringify(x):'')));};
const LEVELS=path.join(__dirname,'..','levels');
function findById(id){for(const f of fs.readdirSync(LEVELS)){if(!f.endsWith('.json'))continue;
  try{const r=JSON.parse(fs.readFileSync(path.join(LEVELS,f),'utf8'));if(r.id===id)return r;}catch(e){}}
  throw new Error('找不到 '+id);}
const rec=findById('待分类-39'),lv=rec.level;

console.log('[1] 结构：像素字母 / 固定桩 / 目标拼词');
ok(rec.name==='字母表'&&rec.id==='待分类-39','命名与 id',[rec.name,rec.id]);
ok(lv.w===25&&lv.h===18,'25×18 棋盘',[lv.w,lv.h]);
const letters=lv.pieces.filter(p=>!p.lock),pegs=lv.pieces.filter(p=>p.lock);
ok(letters.length===4,'4 个字母块',letters.length);
ok(JSON.stringify(letters.map(p=>p.id).sort())===JSON.stringify(['A','F','O','S']),'字母是 S/O/F/A',letters.map(p=>p.id));
ok(pegs.length===2,'2 个散放固定桩',pegs.length);
ok(pegs.every(p=>p.lock),'桩都是锁定块');
ok(letters.every(p=>p.cells.length>=14&&p.cells.length<=20),'字母是 5×7 点阵（14~20 格）',letters.map(p=>p.cells.length));
ok(lv.goals.length===4,'4 条目标（每字母一条）',lv.goals.length);
ok(JSON.stringify(lv.goals.map(g=>g.piece).sort())===JSON.stringify(['A','F','O','S']),'目标针对四个字母',lv.goals.map(g=>g.piece));
// 目标位排成 SOFA 一行（y 相同，x 递增 S<O<F<A）
const gx=g=>Math.min(...g.cells.map(c=>c[0])),gy=g=>Math.min(...g.cells.map(c=>c[1]));
const tgt={};lv.goals.forEach(g=>tgt[g.piece]=g);
ok(['S','O','F','A'].every(ch=>tgt[ch]),'目标含 SOFA 四字母');
const ys=['S','O','F','A'].map(ch=>gy(tgt[ch]));
const xs=['S','O','F','A'].map(ch=>gx(tgt[ch]));
ok(ys.every(y=>y===ys[0]),'目标同一行（拼成单词）',ys);
ok(xs.every((x,i)=>i===0||x>xs[i-1]),'目标列顺序 S→O→F→A',xs);

console.log('[2] 引擎层：占格 / 参考解回放 / 难度口径');
const raw=SH.resolve(JSON.parse(JSON.stringify(lv))),L=K.parse(raw),st=K.initialState(raw);
const occ=new Set();let bad=0;
L.pieces.forEach((p,i)=>K.pieceCells(L,st,i).forEach(([x,y])=>{const k=x+','+y;if(x<0||y<0||x>=L.w||y>=L.h||occ.has(k))bad++;occ.add(k);}));
ok(bad===0,'开局占格不越界不重叠',bad);
ok(!K.isGoal(L,st,raw.goals),'开局尚未拼出单词');
let s=st,il=0;for(const m of rec.solution.moves){if(!K.moves(L,s).some(x=>x.i===m.i&&x.t===m.t&&(m.t!=='m'||(x.dx===m.dx&&x.dy===m.dy))))il++;s=K.apply(s,m);}
ok(il===0,'参考解回放零非法步',il);
ok(K.isGoal(L,s,raw.goals),'回放结束拼出 SOFA');
ok(rec.solution.steps===132&&rec.solution.moves.length===132,'参考解 132 步',rec.solution.steps);
ok(rec.meta.estimated===true&&rec.meta.depth==null,'大状态空间：估算口径（depth 未定）',[rec.meta.estimated,rec.meta.depth]);
ok(rec.meta.score>=30&&rec.meta.score<=70,'难度分适中',rec.meta.score);
// 步数远超曼哈顿距离之和（任务核心难点）
const mh=lv.goals.reduce((sum,g)=>{const p=letters.find(q=>q.id===g.piece);const cgx=Math.min(...p.cells.map(q=>q.c)),cgy=Math.min(...p.cells.map(q=>q.r));
  return sum+Math.abs(p.x-cgx)+Math.abs(p.y-cgy);},0);
ok(132>mh*1.5 && 132-mh>=40,'步数明显大于曼哈顿距离之和（任务难点：形状互卡）',{steps:132,mh,extra:132-mh});

console.log('[3] 关卡包与页面');
global.window={};require('../levelpacks.js');
const e=global.window.LEVELPACKS.flatMap(p=>p.levels).find(x=>x.key==='待分类-39'||x.name==='字母表');
ok(!!e&&e.key==='待分类-39'&&e.file==='39_字母表.json','包内 file/key 正确',e&&[e.name,e.file,e.key]);
(async()=>{
 const b=await launch(path.join(__dirname,'..','index.html'));
 await sleep(700);
 await b.evalJs(`(function(){const e=lib.find(x=>x.key==='待分类-39'||x.name==='字母表');if(!e)throw new Error('找不到');loadLibEntry(lib.indexOf(e));})()`);
 await sleep(700);
 const info=JSON.parse(await b.evalJs(`JSON.stringify({name:raw&&raw.name,pieces:L&&L.pieces.length,
   goalMarks:document.querySelectorAll('#gGoalTop *').length})`));
 ok(info.name==='字母表'&&info.pieces===6&&info.goalMarks>0,'页面载入 6 块并绘制字母目标',info);
 b.close();
 console.log('\n'+(fail?`FAILED ${pass} passed, ${fail} failed`:`ALL PASS ${pass} passed, 0 failed`));
 process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
