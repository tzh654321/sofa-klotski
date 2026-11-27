'use strict';
// 手绘「展览开幕」扩展：固定其双工位骨架，仅加一件必须跨场搬运的展品；有限测落点/终点。
const K=require('../sofa-klotski.js'),{make,audit}=require('./freedom-playable.cjs');
const base={name:'展厅扩建草图',note:'',w:5,h:5,roles:['调度员','底座','展品','北桩','南桩','外展品'],attrs:[3,1,2,0,0,2],start:[3,13,12,7,17],shapes:[null,null,null,null,[[0,0],[0,1]],null]};
const starts=[0,1,4,5,6,8,9,14,15,16,18,19,21,22,23,24];
const goals=[0,1,4,5,6,8,9,14,15,16,18,19,21,22,23,24];
let tried=0,passes=0;
for(const s of starts){if(base.start.includes(s))continue;
 for(const g of goals){if(g===s||base.start.includes(g)||g===10||g===21||g===6)continue;
  const level=make({...base,start:[...base.start,s],goals:[[0,10],[1,21],[2,6],[5,g]]});
  const L=K.parse(level),r=K.solve(L,K.initialState(level),level.goals,{quick:false,maxNodes:180000});tried++;
  if(!r.ok||r.moves.length<=95)continue;
  const pushes=r.moves.filter(m=>m.t==='p'),long=pushes.filter(m=>m.chain.length>=3).length;
  if(pushes.length<18||long<2)continue;
  try{const a=audit(level),ex=a.freedom.table.filter(v=>!v.meets);if(ex.length>1)continue;
   passes++;console.log(JSON.stringify({start:s,goal:g,steps:a.freedom.base,hands:a.solution.hands,pushes:a.freedom.pushes,chains:a.freedom.chains,long,reverse:a.freedom.reverseBlocked,score:a.meta.score,exceptions:ex}));
  }catch(e){console.log('audit incomplete',s,g,e.message)}
 }
}
console.log('checked',tried,'passes',passes);
