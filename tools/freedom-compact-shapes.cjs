'use strict';
// Shape variants of the compact multi-goal concept. Every accepted geometry and
// every attribute mutation is solved by the production Klotski engine.
const fs = require('node:fs');
const K = require('../sofa-klotski.js');
const base = {w:5,h:5,start:[3,13,12,7,17],attrs:[3,1,2,0,0],goals:[[0,10],[1,16],[2,11]],names:['调度员','木箱','托盘','北桩','南桩']};
const forms = [
  [[0,0]], [[0,0],[1,0]], [[0,0],[0,1]],
  [[0,0],[1,0],[0,1]], [[0,0],[1,0],[1,1]], [[0,0],[0,1],[1,1]], [[1,0],[0,1],[1,1]],
  [[0,0],[1,0],[0,1],[1,1]]
];
const flags=['lock','onceOnly','chainOnly'];
function make(shapes){
 const xy=c=>[c%base.w,(c/base.w)|0];
 const pieces=base.start.map((c,i)=>{const [x,y]=xy(c);return {id:'p'+i,x,y,ori:0,shape:'custom',cells:shapes[i],name:base.names[i],color:i===0?'#ffb03a':['#d9a441','#8a7fd0','#3f4756','#3f4756'][i-1],...(i===0?{hero:true}:{}),...(base.attrs[i]<3?{[flags[base.attrs[i]]]:true}:{})};});
 return {name:'双桩换位·异形试验',w:base.w,h:base.h,pieces,goals:base.goals.map(([i,c])=>({piece:'p'+i,cells:shapes[i].map(([dx,dy])=>[c%base.w+dx,((c/base.w)|0)+dy]),label:base.names[i]+'到位'}))};
}
function solve(raw){const L=K.parse(raw),st=K.initialState(raw);return {L,st,r:K.solve(L,st,raw.goals,{quick:false,maxNodes:700000})};}
function mutate(raw,i,to){const r=structuredClone(raw),p=r.pieces[i];for(const f of flags)delete p[f];if(to<3)p[flags[to]]=true;return r;}
function variants(raw,steps){const table=[];for(let i=0;i<base.attrs.length;i++)for(let to=0;to<4;to++)if(to!==base.attrs[i]){const z=solve(mutate(raw,i,to)).r;const n=z.ok?z.moves.length:null;const meets=to>base.attrs[i]?!!z.optimal&&n<steps:z.reason==='unsolvable';table.push({i,from:base.attrs[i],to,steps:n,visited:z.visited,meets});}return table;}
function directAndReverse(raw, L, start, moves){let s=start, uses=[];for(let n=0;n<moves.length;n++){const m=moves[n];if(m.i===0&&m.chain?.length===3&&m.chain.includes(1)&&m.chain.includes(2)){const swapped=structuredClone(raw);for(const f of flags)delete swapped.pieces[1][f];swapped.pieces[1].chainOnly=true;for(const f of flags)delete swapped.pieces[2][f];swapped.pieces[2].onceOnly=true;const LS=K.parse(swapped),forward=K.chainShift(L,s,K.grid(L,s),m.i,m.dx,m.dy),reverse=K.chainShift(LS,s,K.grid(LS,s),m.i,m.dx,m.dy);if(forward?.length===3&&!reverse)uses.push({step:n+1,chain:m.chain,dx:m.dx,dy:m.dy,forward:[3,1,2],reverse:'illegal'});}s=K.apply(s,m);}return uses;}
function check(shapes){const raw=make(shapes),{L,st,r}=solve(raw);if(!r.ok||!r.optimal||r.moves.length<18)return null;const cells=raw.pieces.map((_,i)=>K.pieceCells(L,st,i));const occupied=new Set();for(const cs of cells)for(const [x,y] of cs){const c=y*base.w+x;if(x<0||y<0||x>=base.w||y>=base.h||occupied.has(c))return null;occupied.add(c);}let pushes=0,chainCount=0;for(const m of r.moves)if(m.t==='p'){pushes++;if(m.chain.slice(1).some(i=>base.attrs[i]===1)&&m.chain.slice(1).some(i=>base.attrs[i]===2))chainCount++;}if(pushes<5||!chainCount)return null;const reverseCases=directAndReverse(raw,L,st,r.moves);if(!reverseCases.length)return null;const table=variants(raw,r.moves.length),exceptions=table.filter(q=>!q.meets);if(exceptions.length>1)return null;return {name:'双桩换位·异形试验',w:base.w,h:base.h,shapes,raw,baseSteps:r.moves.length,hands:r.hands,pushes,chainCount,reverseCases,exceptions,table,solution:{optimal:r.optimal,moves:r.moves}};}
function main(){const out=process.argv[2]||'tools/freedom-compact-shapes-candidates.json';const hits=[];let tested=0;for(let a=0;a<forms.length;a++)for(let b=0;b<forms.length;b++)for(let c=0;c<forms.length;c++)for(let d=0;d<forms.length;d++)for(let e=0;e<forms.length;e++){const ids=[a,b,c,d,e];if(ids.every(x=>x===0)||ids.filter(x=>x!==0).length<1)continue;const shapes=ids.map(i=>forms[i]);const h=check(shapes);tested++;if(h){hits.push(h);hits.sort((u,v)=>u.exceptions.length-v.exceptions.length||v.pushes-u.pushes||u.baseSteps-v.baseSteps);fs.writeFileSync(out,JSON.stringify(hits.slice(0,12),null,2)+'\n');console.log(JSON.stringify({tested,steps:h.baseSteps,pushes:h.pushes,chains:h.chainCount,exceptions:h.exceptions.length,shapes:ids,reverse:h.reverseCases[0]}));}if(tested%100===0)console.log('tested',tested,'hits',hits.length);}}
if(require.main===module)main();
module.exports={check,forms};
