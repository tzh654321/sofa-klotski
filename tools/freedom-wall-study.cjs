'use strict';
// 手绘主体：两锁块与两接力块横排成墙，棋盘边缘仅留绕行口。有限测试起终点邻格。
const {make,audit}=require('./freedom-playable.cjs');
const K=require('../sofa-klotski.js');
const W=6,H=6,roles=['调度员','接力箱','托盘','北挡座','南挡座'],attrs=[3,1,2,0,0];
const xy=c=>[c%W,Math.floor(c/W)];
function level(start,goal){return make({name:'回廊调度',note:'两根锁定挡座与接力块组成横墙。调度员只能绕外沿换边，接力箱和托盘必须重新排序才能一起归位。',w:W,h:H,roles,attrs,start,goals:goal.map((c,i)=>[i,c])});}
const starts=[30,31,24,25,32,33,26,27].map(h=>[h,20,21,19,22]);
const goals=[[5,10,9],[4,10,9],[11,10,9],[5,16,15],[4,16,15],[11,16,15],[0,10,9],[35,10,9],[5,22,21],[4,22,21]];
let tested=0,best=[];
for(const s of starts)for(const g of goals){
 if(new Set(s).size<5||new Set(g).size<3)continue;
 const lv=level(s,g),L=K.parse(lv),r=K.solve(L,K.initialState(lv),lv.goals,{quick:false,maxNodes:150000});tested++;
 if(!r.ok||r.moves.length<24)continue;
 const pushes=r.moves.filter(m=>m.t==='p').length;if(pushes<7)continue;
 try{const a=audit(lv),f=a.freedom,ex=f.table.filter(x=>!x.meets);if(!f.chains||!f.reverseBlocked||ex.length>1)continue;
  const score=f.base+2*f.pushes+5*f.chains-20*ex.length;best.push({s,g,steps:f.base,pushes:f.pushes,chains:f.chains,score,ex,lv,a});best.sort((x,y)=>y.score-x.score);best=best.slice(0,5);console.log(JSON.stringify({s,g,steps:f.base,pushes:f.pushes,chains:f.chains,exceptions:ex}));
 }catch(e){}
}
console.log('已筛',tested,'候选');
