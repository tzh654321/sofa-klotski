/* 27_长路 回归：反向打乱长解关的约束 + 解法可回放 */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
let pass=0,fail=0;
const ok=(c,m,x)=>{c?(pass++,console.log('  ok  '+m)):(fail++,console.log('  FAIL '+m+(x!==undefined?'  '+JSON.stringify(x):'')));};
const ROOT=path.join(__dirname,'..');
const rec=JSON.parse(fs.readFileSync(path.join(ROOT,'levels','27_长路.json'),'utf8'));

console.log('\n[1] 约束：边缘间隔锁块 + 非旋转连通块');
ok(rec.name==='长路','名字');
ok(rec.level.w===5&&rec.level.h===9,'棋盘 5x9',rec.level.w+'x'+rec.level.h);
const locks=rec.level.pieces.filter(p=>p.lock);
ok(locks.length===12,'12 个锁定边刺',locks.length);
// 锁块都在边缘且间隔（坐标和为偶数在顶/底、或 x=0/4 且 y 偶数）
const edgeOk=locks.every(p=>(p.y===0||p.y===8)&&p.x%2===0 || (p.x===0||p.x===4)&&p.y%2===0);
ok(edgeOk,'锁块在四边且间隔排列',locks.map(p=>p.x+','+p.y));
// 非锁块都不能旋转（oris===1）；自定义块 cells 必须 4-连通
const r=SH.resolve(JSON.parse(JSON.stringify(rec.level))),L=K.parse(r),st=K.initialState(r);
const rotatable=L.pieces.filter(p=>p.oris.length>1);
ok(rotatable.length===0,'所有块不可旋转',rotatable.map(p=>p.id+':'+p.oris.length));
function connected(cells){
  const set=new Set(cells.map(c=>c[0]+','+c[1])),seen=new Set(),q=[cells[0]];
  seen.add(q[0][0]+','+q[0][1]);
  while(q.length){const [x,y]=q.shift();
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const k=(x+dx)+','+(y+dy);
      if(set.has(k)&&!seen.has(k)){seen.add(k);q.push([x+dx,y+dy]);}}}
  return seen.size===set.size;
}
const customBad=L.pieces.filter(p=>p.custom&&!connected(p.desc.map(d=>[d.c,d.r])));
ok(customBad.length===0,'自定义块 4-连通（不跨块相连）',customBad.map(p=>p.id));

console.log('\n[2] 布局合法');
const used=new Set();let bad=0;
for(let i=0;i<L.pieces.length;i++)for(const [c,rr] of K.pieceCells(L,st,i)){
  const k=c+','+rr;if(c<0||rr<0||c>=L.w||rr>=L.h||used.has(k))bad++;used.add(k);
}
ok(bad===0,'无越界/重叠',bad);

console.log('\n[3] 解法合法且达成目标');
const mv=rec.solution.moves;
let cur=st,illegal=-1;
for(let z=0;z<mv.length;z++){
  if(!K.moves(L,cur).some(x=>JSON.stringify(x)===JSON.stringify(mv[z]))){illegal=z;break;}
  cur=K.apply(cur,mv[z]);
}
ok(illegal===-1,'逐走法合法',illegal);
ok(K.isGoal(L,cur,r.goals),'回放达成目标');
ok(mv.length===rec.solution.steps&&rec.solution.hands===K.mergeMoves(mv).length,'solution 字段一致');

console.log('\n[4] 长解与估算口径');
ok(mv.length>=50,'步数 >=50',mv.length);
ok(rec.meta.estimated===true&&rec.solution.optimal===false,'标注估算/非最优',
  {estimated:rec.meta.estimated,optimal:rec.solution.optimal});
ok(typeof rec.meta.score==='number'&&rec.meta.score>0,'有难度分',rec.meta.score);

console.log('\n[5] 现有关卡保留');
ok(fs.existsSync(path.join(ROOT,'levels','26_刺笼.json')),'26_刺笼 保留未动');

console.log('\n结果: '+pass+' passed, '+fail+' failed');
if(fail)process.exit(1);
