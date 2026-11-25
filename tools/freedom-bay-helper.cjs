'use strict';
// 手绘双工位扩展：向左加一条窄运输道，让第二个普通调度员必须主动通过并回送。
const {make,audit}=require('./freedom-playable.cjs');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const base={name:'双工位·双调度',note:'两名调度员分守窄道两侧。右侧调度员先让木箱接上托盘的力送过窄口，再拆开推链；左侧调度员负责看守并交换回程次序。',w:6,h:5,roles:['东调度员','接力箱','托盘','北挡座','南挡座','西调度员'],attrs:[3,1,2,0,0,3],start:[21,16,15,9,18,24],shapes:[null,null,null,null,[[0,0],[0,1]],null]};
const goals=[13,26,14];
const tests=[
 ['下道穿行',0,24],['上道回送',24,0],['右道穿行',5,29],['右道回送',29,5],
 ['中道穿行',2,20],['中道回送',20,2],['贴门北行',8,26],['贴门南行',26,8],
 ['双侧交接',6,29],['右端换位',27,6],['中心调度',12,24],['底边交接',25,1],
];
for(const [label,start,goal]of tests){
 try{
  const level=make({...base,start:[...base.start,start],goals:[[0,goals[0]],[1,goals[1]],[2,goals[2]],[5,goal]]});
  const raw=SH.resolve(structuredClone(level)),L=K.parse(raw),s=K.initialState(raw),r=K.solve(L,s,raw.goals,{quick:false,maxNodes:500000});
  if(!r.ok){console.log(label,r.reason);continue;}
  const a=audit(level),f=a.freedom,ex=f.table.filter(x=>!x.meets);
  console.log(label,JSON.stringify({start,goal,steps:f.base,hands:a.solution.hands,pushes:f.pushes,chains:f.chains,reverse:f.reverseBlocked,score:a.meta.score,exceptions:ex.map(x=>[x.i,x.from,x.to,x.steps])}));
 }catch(e){console.log(label,'skip',e.message);}
}
