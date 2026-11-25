'use strict';
// 手绘窄口原型的有限双调度员草图：左、右工位分别要到位，固定其余四件。
const K=require('../sofa-klotski.js'),{make,audit}=require('./freedom-playable.cjs');
const base={name:'双工位·双调度',note:'两位调度员分守两侧，必须分别把接力箱与托盘送过窄口并换位。',w:5,h:5,roles:['东调度员','接力箱','托盘','北挡座','南挡座','西调度员'],attrs:[3,1,2,0,0,3],start:[20,13,12,7,17],goals:[[0,10],[1,21],[2,11]],shapes:[null,null,null,null,[[0,0],[0,1]],null]};
const plans=[
 ['左上接班',0,4],['左侧接班',5,24],['北门换手',2,22],['西南回送',15,4],
 ['东门交接',24,0],['上沿回转',3,21],['下沿回转',23,1],['中位交接',1,23],
 ['西侧终点',5,20],['北角终点',4,0],['南角终点',20,4],['双门换手',9,15],
 ['北中接班',2,21],['西口回送',10,24],['东下回送',22,5],['底线交换',21,3],
];
for(const [name,start,goal] of plans){
 const s=[...base.start,start];if(new Set(s).size!==s.length||s.includes(goal)||base.goals.some(x=>x[1]===goal))continue;
 const goals=[...base.goals,[5,goal]],level=make({...base,name, start:s,goals}),L=K.parse(level),r=K.solve(L,K.initialState(level),level.goals,{quick:false,maxNodes:180000});
 if(!r.ok){console.log(name,r.reason,r.visited);continue;}
 if(r.moves.length<42)continue;
 const movers=new Set(r.moves.map(m=>m.i).filter(i=>i===0||i===5));
 if(movers.size<2||r.moves.filter(m=>m.t==='p').length<8)continue;
 try{const a=audit(level),bad=a.freedom.table.filter(t=>!t.meets);console.log(name,JSON.stringify({steps:a.freedom.base,hands:a.solution.hands,pushes:a.freedom.pushes,chains:a.freedom.chains,score:a.meta.score,actorCount:movers.size,exceptions:bad}));}catch(e){console.log(name,'audit incomplete',e.message);}
}
