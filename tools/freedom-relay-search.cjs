// 搜索紧凑的 1×1 多目标题；最终用正式引擎复核，不把筛选器的上限当作无解。
'use strict';
const fs=require('node:fs');
const [seedArg='1',runsArg='300',out]=process.argv.slice(2);
let seed=+seedArg;const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32*n)|0;
function search(w,h,start,attrs,goals,limit=320000){
 const n=start.length,N=w*h,next=Array.from({length:N},(_,c)=>[c%w<w-1?c+1:-1,c%w?c-1:-1,c+w<N?c+w:-1,c>=w?c-w:-1]);
 const mul=start.map((_,i)=>N**i),key=p=>p.reduce((s,c,i)=>s+c*mul[i],0),actors=attrs.flatMap((a,i)=>a===3?[i]:[]);
 const queue=[key(start)],index=new Map([[queue[0],0]]),ds=[0],ps=[0],cs=[0],result=new Map(),occ=new Int8Array(N),p=new Int8Array(n);
 for(let head=0;head<queue.length;head++){
  let q=queue[head];occ.fill(-1);for(let i=0;i<n;i++){p[i]=q%N;q=Math.floor(q/N);occ[p[i]]=i;}
  if(goals){if(goals.every(([i,c])=>p[i]===c))return {steps:ds[head]};if(ds[head]===limit)continue;}
  else for(const inds of [[0,1],[0,2],[1,2],[0,1,2]]){
   const cells=inds.map(i=>p[i]),k=inds.join('')+':'+cells.join(',');
   if(!result.has(k))result.set(k,{goals:inds.map((i,j)=>[i,cells[j]]),steps:ds[head],pushes:ps[head],chains:cs[head]});
  }
  for(const i of actors)for(let d=0;d<4;d++){
   let c=p[i],delta=0,count=0,passive=false,once=false,bad=false;
   while(true){const x=next[c][d];if(x<0){bad=true;break;}const o=occ[c];delta+=(x-c)*mul[o];count++;if(count>1){passive||=attrs[o]===2;once||=attrs[o]===1;}const k=occ[x];if(k<0)break;if(attrs[k]===0||(attrs[k]===1&&count>1)){bad=true;break;}c=x;}
   if(bad)continue;const k=queue[head]+delta;if(index.has(k))continue;if(queue.length>=320000)return {unknown:true};index.set(k,queue.length);queue.push(k);ds.push(ds[head]+1);ps.push(ps[head]+(count>1));cs.push(cs[head]+(once&&passive));
  }
 }
 return goals?{steps:null}:result;
}
let best=-Infinity,records=[];
for(let it=0;it<+runsArg;it++){
 const w=5+rand(2),h=4+rand(2),attrs=[[3,1,2,0],[3,1,2,0,0],[3,1,2,0,2],[3,1,2,0,1]][rand(4)],start=[];
 while(start.length<attrs.length){const c=rand(w*h);if(!start.includes(c))start.push(c);}
 const m=search(w,h,start,attrs);if(!(m instanceof Map))continue;
 const candidates=[...m.values()].filter(c=>c.steps>=18&&c.pushes>=6&&c.chains&&c.goals.some(([i,g])=>i!==0&&g!==start[i]));
 candidates.sort((a,b)=>b.steps+b.pushes-a.steps-a.pushes);
 for(const cand of candidates.slice(0,18)){
  const table=[];let bad=0;
  outer:for(let i=0;i<attrs.length;i++)for(let a=0;a<4;a++)if(a!==attrs[i]){
   const at=[...attrs];at[i]=a;const r=search(w,h,start,at,cand.goals,a>attrs[i]?cand.steps-1:320000);
   if(r.unknown||((a>attrs[i])!==Number.isInteger(r.steps)))bad++;
   if(bad>2)break outer;table.push({i,from:attrs[i],to:a,steps:r.steps,unknown:!!r.unknown});
  }
  if(bad>2)continue;
  const score= -bad*50+cand.steps+1.4*cand.pushes+2*cand.chains;
  const row={w,h,start,attrs,...cand,bad,score,table};
  if(score>best){best=score;console.log(JSON.stringify(row));}
  records.push(row);records.sort((a,b)=>b.score-a.score);records=records.slice(0,120);
 }
}
if(out)fs.writeFileSync(out,JSON.stringify(records,null,1)+'\n');
console.log('筛选完成：',records.length);
