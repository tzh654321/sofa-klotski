'use strict';
// 固定手绘开局，只查看接近预定货位的可达组合。
const K=require('../sofa-klotski.js'),S=require('../shapes.js');
const {design,solve}=require('./freedom-transfer-study.cjs');
const {audit}=require('./freedom-playable.cjs');
const near=(c,p)=>Math.abs(c%5-p%5)+Math.abs((c/5|0)-(p/5|0));
for(const i of [1,8,10,13]){
 const level=design(i,2);level.pieces.pop();level.goals.pop();
 const raw=S.resolve(structuredClone(level)),L=K.parse(raw),st=K.initialState(raw);
 const loc=p=>p.x+5*p.y;
 const key=s=>s.reduce((a,p,j)=>j===3||j===4?a:a*25+loc(p),0);
 const queue=[{s:st,d:0,p:0,c:0,mask:0}],seen=new Set([key(st)]),goals=new Map();
 for(const {s,d,p,c,mask} of queue){
  const g=[loc(s[1]),loc(s[2]),loc(s[5])],k=g.join(',');
  if(!goals.has(k))goals.set(k,{g,d,p,c,mask});
  for(const m of K.moves(L,s)){
   const n=K.apply(s,m),nk=key(n);if(seen.has(nk))continue;
   const b=m.chain?.length>=3;
   seen.add(nk);queue.push({s:n,d:d+1,p:p+Number(m.t==='p'),c:c+Number(b),mask:mask|(b?(m.chain.includes(1)?1:2):0)});
  }
 }
 const best=[...goals.values()].filter(x=>x.d>=110&&x.p>=24&&x.c>=3&&x.mask===3&&near(x.g[0],21)<=2&&near(x.g[1],6)<=2).sort((a,b)=>b.d-a.d).slice(0,6);
 console.log(i,seen.size,JSON.stringify(best));
 for(const x of best){
  level.goals=x.g.map((c,j)=>({piece:'p'+[1,2,5][j],cells:[[c%5,c/5|0]]}));
  try{const {freedom:f}=audit(level);console.log(i,x.g,f.base,f.pushes,f.chains,f.reverseBlocked,JSON.stringify(f.table.filter(t=>!t.meets)));}catch(e){console.log(i,x.g,e.message);}
 }
}
