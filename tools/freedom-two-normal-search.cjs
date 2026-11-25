// 在5×4紧凑棋盘上寻找两个普通块协作的四属性临界多目标局面。
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict');
const F=require('./freedom-check.js');
let seed=+(process.argv[2]||6137),runs=+(process.argv[3]||10000),out=process.argv[4]||'tools/freedom-two-normal-candidates.json';
const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*n)|0;
const W=5,H=4,N=20,ATTR=[3,3,1,2,0],dirs=[[1,0],[-1,0],[0,1],[0,-1]],mul=ATTR.map((_,i)=>N**i),cap=90000;
function solve(start,attrs,goals){
 let key0=start.reduce((s,x,i)=>s+x*mul[i],0),queue=[key0],dist=new Uint8Array(N**ATTR.length),seen=new Uint8Array(N**ATTR.length);seen[key0]=1;
 const occ=new Int8Array(N),pos=new Int8Array(ATTR.length),actor=attrs.map((a,i)=>a===3?i:-1).filter(i=>i>=0);let pushes=0,maxPush=0;
 for(let h=0;h<queue.length;h++){
  let k=queue[h];for(let i=0;i<ATTR.length;i++){pos[i]=k%N;k=(k/N)|0;occ[pos[i]]=i;}
  if(goals.every(([i,c])=>pos[i]===c))return {steps:dist[queue[h]],visited:queue.length};
  for(const i of actor)for(const [dx,dy]of dirs){
   let c=pos[i],delta=0,chain=0,bad=false;
   for(;;){const x=c%W+dx,y=(c/W|0)+dy;if(x<0||x>=W||y<0||y>=H){bad=true;break;}const nc=y*W+x,o=occ[c];delta+=(nc-c)*mul[o];chain++;
    const hit=occ[nc];if(hit<0)break;if(attrs[hit]===0||(attrs[hit]===1&&o!==i)){bad=true;break;}c=nc;
   }
   if(bad)continue;const nk=queue[h]+delta;if(seen[nk])continue;seen[nk]=1;dist[nk]=dist[queue[h]]+1;queue.push(nk);
   if(queue.length>=cap)return {unknown:true,visited:queue.length};
  }
 }
 return {steps:null,visited:queue.length};
}
function mutate(attrs,i,to){const b=attrs.slice();b[i]=to;return b;}
let best=-1,hits=[];
for(let it=0;it<runs;it++){
 const start=[];while(start.length<5){const c=rand(N);if(!start.includes(c))start.push(c);}
 const goals=[[0,rand(N)]];if(goals[0][1]===start[0])continue;
 const ix=1+rand(4);goals.push([ix,rand(N)]);if(goals[1][1]===start[ix]||goals[1][1]===goals[0][1])continue;
 if(rand(2)) {const j=1+rand(4);if(!goals.some(g=>g[0]===j)&&start[j]!==goals[0][1]&&start[j]!==goals[1][1])goals.push([j,rand(N)]);}
 const b=solve(start,ATTR,goals);if(b.unknown||b.steps<20||b.steps>55)continue;
 let pushes=0; // base replay and mutation screening
 const failed=[];let all=true;
 for(let i=0;i<ATTR.length&&all;i++)for(let to=0;to<4;to++)if(to!==ATTR[i]){
  const r=solve(start,mutate(ATTR,i,to),goals);
  const ok=to>ATTR[i]?!r.unknown&&r.steps!==null&&r.steps<b.steps:!r.unknown&&r.steps===null;
  if(!ok){failed.push({i,to,steps:r.steps,unknown:r.unknown});all=false;break;}
 }
 if(!all)continue;
 // calculate actual base push and required normal→once→passive chain with producer engine F.
 const ss=F.solve1(W,H,start,ATTR,0,goals[0][1],{cap});
 const score=b.steps+goals.length*7;
 if(score>best){best=score;console.log(JSON.stringify({it,start,attrs:ATTR,goals,steps:b.steps,visited:b.visited,goalsCount:goals.length,tableValid:true}));}
 const rec={start,attrs:ATTR,goals,steps:b.steps,visited:b.visited,independentHeroSolve:ss};hits.push(rec);hits.sort((a,b)=>b.steps+2*b.goals.length-a.steps-2*a.goals.length);hits=hits.slice(0,30);
 if(out)fs.writeFileSync(out,JSON.stringify(hits,null,1)+'\n');
}
console.log('完成，合格候选',hits.length);
