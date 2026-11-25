'use strict';
// 双工位草图的小范围微调。左右各留回转位，中间竖双格锁桩形成窄口。
const {make,audit}=require('./freedom-playable.cjs');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base={name:'双工位交接',note:'两座固定挡座夹出中央窄口。接力箱要送到左下，托盘要送到左上，调度员最终停在左侧中排。',w:5,h:5,roles:['调度员','接力箱','托盘','北挡座','南挡座'],attrs:[3,1,2,0,0],start:[20,13,12,7,17],goals:[[0,10],[1,21],[2,11]],shapes:[null,null,null,null,[[0,0],[0,1]]]};
const selected='托盘北库';
const variants=[
 {label:selected,goals:[[0,10],[1,21],[2,6]]},
 {label:'先下送',start:[20,13,12,7,17],goals:[[0,10],[1,21],[2,11]]},
 {label:'箱西移',start:[20,11,12,7,17],goals:[[0,10],[1,21],[2,11]]},
 {label:'托盘南移',start:[20,13,17,7,17],goals:[[0,10],[1,21],[2,11]]},
 {label:'箱南移',start:[20,18,12,7,17],goals:[[0,10],[1,21],[2,11]]},
 {label:'木箱回库',start:[20,13,12,7,17],goals:[[0,10],[1,16],[2,11]]},
 {label:'调度员中站',start:[20,13,12,7,17],goals:[[0,16],[1,21],[2,11]]},
 {label:'北挡南移',start:[20,13,12,2,17],goals:[[0,10],[1,21],[2,11]]},
 {label:'托盘最南',start:[20,13,22,7,17],goals:[[0,10],[1,21],[2,11]]},
 {label:'托盘偏西',start:[20,13,11,7,17],goals:[[0,10],[1,21],[2,11]]},
];
function withoutJointPush(level){
 const raw=SH.resolve(structuredClone(level)), L=K.parse(raw), start=K.initialState(raw);
 const key=s=>s.map(({x,y,ori})=>`${x},${y},${ori}`).join(';');
 const seen=new Set([key(start)]), queue=[start];
 for(const s of queue){
  assert(!K.isGoal(L,s,raw.goals),'有不需要箱与托盘合推的解');
  for(const m of K.moves(L,s)){
   if(m.chain?.includes(1)&&m.chain.includes(2))continue;
   const t=K.apply(s,m),k=key(t);
   if(!seen.has(k)){seen.add(k);queue.push(t);}
  }
 }
 return seen.size;
}
const write=process.argv.includes('--write');
for(const v of variants){
 if(write&&v.label!==selected)continue;
 const level=make({...base,...v});
 let result;
 try { result=audit(level); } catch(e) { if(v.label===selected)throw e; console.log(v.label,'跳过',e.message); continue; }
 const f=result.freedom;
 const chains=result.solution.moves.filter(m=>m.t==='p').map((m,k)=>({step:result.solution.moves.indexOf(m)+1,chain:m.chain}));
 const exceptions=f.table.filter(x=>!x.meets);
 console.log(v.label,JSON.stringify({steps:f.base,pushes:f.pushes,chains:f.chains,score:result.meta.score,exceptions}));
 if(v.label===selected){
  assert(f.base===64&&f.pushes===11&&f.reverseBlocked&&exceptions.length===0);
   const reachableWithout=withoutJointPush(level);
   console.log('禁止合推后无解，可达状态：',reachableWithout);
  assert(chains.some(x=>x.chain.includes(1)&&x.chain.includes(2)&&x.chain.includes(0)));
  if(process.argv.includes('--write')){
   const rec={set:'待分类',id:'待分类-22',lvKey:'freedom-bay-mix-22',name:base.name,origin:'手绘双工位',note:base.note,source:'designed',level,...result};
   fs.writeFileSync(path.join(__dirname,'../levels/22_双工位交接.json'),JSON.stringify(rec,null,1)+'\n',{flag:'wx'});
  }
 }
}
