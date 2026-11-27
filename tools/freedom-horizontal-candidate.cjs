'use strict';
const K=require('../sofa-klotski.js'),S=require('../shapes.js');
const {audit}=require('./freedom-playable.cjs');
const W=5,H=6;
const pieces=[
 {id:'p0',x:3,y:0,shape:'1x1',hero:true,name:'调度员'},
 {id:'p1',x:2,y:0,shape:'1x1',onceOnly:true,name:'一次展架'},
 {id:'p2',x:1,y:1,shape:'custom',cells:[[1,0],[0,1],[1,1]],lock:true,name:'L形锁架'},
 {id:'p3',x:3,y:2,shape:'1x1',chainOnly:true,name:'展品A'},
 {id:'p4',x:1,y:3,shape:'1x1',chainOnly:true,name:'展品B'},
 {id:'p5',x:2,y:3,shape:'1x1',onceOnly:true,name:'一次展架B'},
 {id:'p6',x:2,y:4,shape:'custom',cells:[[0,0],[1,0]],lock:true,name:'横挡座'},
];
const level={name:'错峰展线',w:W,h:H,pieces,goals:[['p0',28],['p1',4],['p5',19],['p3',20],['p4',15]].map(([piece,c])=>({piece,cells:[[c%W,Math.floor(c/W)]],label:piece+'到位'}))};
const L=K.parse(S.resolve(level)),start=K.initialState(S.resolve(level));
const r=K.solve(L,start,level.goals,{quick:false,maxNodes:1000000});
console.log('solve',r.ok?r.moves.length:r.reason,r.visited);
if(r.ok){let p=r.moves.filter(m=>m.t==='p');console.log('push',p.length,'chains',p.filter(m=>m.chain.length>=3).map(m=>m.chain),'hands',r.hands);}
try{const a=audit(level);console.log(JSON.stringify(a.freedom,null,1));}catch(e){console.log('audit',e.message);}
module.exports={level};
