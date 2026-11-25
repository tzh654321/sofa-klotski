'use strict';
// 双工位原型的定向微调：保留一个锁座，令另一个锁座升为第二普通调度员。
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const {make}=require('./freedom-playable.cjs'),F=require('./freedom-check.js');
const W=5,H=5,base={name:'双工位双调度候选',note:'',w:W,h:H,roles:['东调度员','接力箱','托盘','北挡座','西调度员'],attrs:[3,1,2,0,3],shapes:[null,null,null,null,null]};
const dirs=[1,-1,W,-W],starts=[17,16,18,12,22,7,6,8,11,13,21,23,2,3,4,15,20,24];
const targets=Array.from({length:25},(_,c)=>c).filter(c=>![20,13,12,7].includes(c));
let seen=0,candidates=[];
for(const st of starts){if([20,13,12,7].includes(st))continue;
 const start=[20,13,12,7,st];if(new Set(start).size!==5)continue;
 for(const goal of targets){if(start.includes(goal))continue;
  const goals=[[0,10],[1,21],[2,11],[4,goal]];if(new Set(goals.map(x=>x[1])).size!==4)continue;
  const level=make({...base,start,goals}),L=K.parse(level),r=K.solve(L,K.initialState(level),level.goals,{quick:false,maxNodes:100000});seen++;
  if(!r.ok||r.moves.length<40)continue;
  const attrs=base.attrs,table=[];let pass=true;
  outer:for(let i=0;i<5;i++)for(let to=0;to<4;to++)if(to!==attrs[i]){
   const a=attrs.slice();a[i]=to;const lv=make({...base,start,attrs:a,goals}),M=K.parse(lv),z=K.solve(M,K.initialState(lv),lv.goals,{quick:false,maxNodes:160000});const n=z.ok?z.moves.length:null;
   const good=to>attrs[i]?z.ok&&z.optimal&&n<r.moves.length:z.reason==='unsolvable';
   if(!good){pass=false;break outer;}table.push([i,to,n]);
  }
  if(!pass)continue;
  const push=r.moves.filter(m=>m.t==='p');if(push.length<8)continue;
  const cand={start,goals,steps:r.moves.length,pushes:push.length,moveKinds:new Set(push.map(m=>[m.dx,m.dy,...m.chain].join(','))).size};
  candidates.push(cand);console.log(JSON.stringify(cand));
 }
}
console.log('checked',seen,'qualified',candidates.length);
