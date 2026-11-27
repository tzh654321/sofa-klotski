'use strict';
// 对已手绘定型的 5×6 横轨版面做高上限逐项复核；不生成新布局。
const K=require('../sofa-klotski.js'),S=require('../shapes.js'),A=require('node:assert/strict');
const flags=['lock','onceOnly','chainOnly'];
const level=require('./freedom-horizontal-candidate.cjs').level;
const CAP=+(process.argv[2]||5000000);
const raw=S.resolve(structuredClone(level)),L=K.parse(raw),start=K.initialState(raw);
const solve=lv=>{const r=K.solve(K.parse(S.resolve(structuredClone(lv))),K.initialState(S.resolve(structuredClone(lv))),lv.goals,{quick:false,maxNodes:CAP});A(r.ok?r.optimal:r.reason==='unsolvable','搜索未穷尽：'+r.reason+' '+r.visited);return r;};
const attr=p=>p.lock?0:p.onceOnly?1:p.chainOnly?2:3;
const attrs=level.pieces.map(attr),base=solve(level);console.log('基线',base.moves.length,'访问',base.visited,'手',base.hands,'属性',attrs);
const table=[];
for(let i=0;i<attrs.length;i++)for(let to=0;to<4;to++)if(to!==attrs[i]){
 const v=structuredClone(level),p=v.pieces[i];for(const f of flags)delete p[f];if(to<3)p[flags[to]]=true;
 const r=solve(v),n=r.ok?r.moves.length:null,meets=to>attrs[i]?n<base.moves.length:n===null;table.push({i,from:attrs[i],to,steps:n,visited:r.visited,meets});console.log(i,attrs[i]+'>'+to,n,r.visited,meets?'OK':'FAIL');
}
let s=start,pushes=[],trains=[];for(let k=0;k<base.moves.length;k++){const m=base.moves[k];if(m.t==='p'){pushes.push({step:k+1,chain:m.chain,dx:m.dx,dy:m.dy});if(m.chain.length>=3)trains.push(k+1);}s=K.apply(s,m);}
console.log(JSON.stringify({base:base.moves.length,visited:base.visited,pushes:pushes.length,trains,table,exceptions:table.filter(x=>!x.meets)},null,1));
