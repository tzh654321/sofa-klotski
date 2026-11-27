'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),{make,chainCases}=require('./freedom-playable.cjs');
const flags=['lock','onceOnly','chainOnly'];
const attrs=[3,1,2,0,0,1,1,2];
const level=make({name:'五货换场',note:'五件货物都有指定位置。中央两座挡架隔开左右货区，侧边通道也要留给货物换向。',w:5,h:5,
 roles:['调度员','接力箱','主展品','北挡架','南挡架','西侧货件','东侧货件','周转托盘'],
 start:[3,13,12,7,17,5,9,16],attrs,shapes:[null,null,null,null,[[0,0],[0,1]]],goals:[[1,2],[2,21],[5,20],[6,4],[7,0]]});
level.pieces[5].color='#2e8b83';level.pieces[6].color='#4079b2';level.pieces[7].color='#b05888';
const parse=l=>[K.parse(l),K.initialState(l)];
const [L,start]=parse(level);
function replay(l,moves){const [M,st]=parse(l);let s=st;for(const m of moves){assert(K.moves(M,s).some(x=>JSON.stringify(x)===JSON.stringify(m)));s=K.apply(s,m);}assert(K.isGoal(M,s,l.goals));}
function restricted(reject){
 const key=K.makeKeyer(L,K.tagsFor(L,level.goals)),seen=new Set([key(start)]),q=[start];
 for(let at=0;at<q.length;at++){
  const s=q[at];if(K.isGoal(L,s,level.goals))return {solvable:true,visited:seen.size};
  for(const m of K.moves(L,s)){if(reject(m))continue;const n=K.apply(s,m),k=key(n);if(!seen.has(k)){seen.add(k);q.push(n);}}
 }
 return {solvable:false,visited:seen.size};
}
function main(){
 chainCases();
 const base=K.solve(L,start,level.goals,{quick:false,maxNodes:450000});assert(base.optimal&&base.moves.length===136);replay(level,base.moves);
  assert.equal(new Set(attrs).size,4);
 const pushes=base.moves.filter(m=>m.t==='p');assert.equal(pushes.length,32);
 const trains=base.moves.flatMap((m,i)=>m.chain?.length===3?[{step:i+1,chain:m.chain,dx:m.dx,dy:m.dy}]:[]);assert.equal(trains.length,4);
 const proofs={withoutRelay:restricted(m=>m.chain?.length>=3&&attrs[m.chain[1]]===1&&m.chain.slice(2).some(i=>attrs[i]===2)),withoutDoublePassive:restricted(m=>m.chain?.length>=3&&m.chain.slice(1).every(i=>attrs[i]===2))};
 assert(!proofs.withoutRelay.solvable&&!proofs.withoutDoublePassive.solvable);
 console.log('推链验证',JSON.stringify({trains,proofs}));
 const table=[];
 for(const [i,from] of attrs.entries())for(let to=0;to<4;to++){
  if(from===to)continue;
  const v=structuredClone(level),p=v.pieces[i];for(const f of flags)delete p[f];if(to<3)p[flags[to]]=true;
  const [M,st]=parse(v);let r;
  if(to>from){
   for(const weight of [4,2,12]){r=K.quickSolve(M,st,v.goals,{maxNodes:260000,weight});if(r.ok&&r.moves.length<base.moves.length)break;}
   if(!r.ok||r.moves.length>=base.moves.length)r=K.solve(M,st,v.goals,{quick:false,maxNodes:650000});
  }else r=K.solve(M,st,v.goals,{quick:false,maxNodes:450000});
  if(r.ok)replay(v,r.moves);
  const steps=r.moves?.length??null;
  const status=to>from&&r.ok&&steps<base.moves.length?'shorter':r.reason==='unsolvable'?'unsolvable':r.ok&&r.optimal?'solvable':'unknown';
  const meets=to>from?status==='shorter':status==='unsolvable';
  const row={i,from,to,steps,visited:r.visited,optimal:!!r.optimal,status,meets};table.push(row);console.log(JSON.stringify(row));
 }
 const analysis=K.analyze(L,start,level.goals,{maxNodes:450000}),difficulty=K.difficulty(analysis);
 const record={set:'待分类',id:'待分类-23',lvKey:'freedom-five-cargo-23',name:level.name,origin:'四属性进阶设计',note:level.note,source:'designed',level,
  freedom:{base:base.moves.length,attrs,pushes:pushes.length,chains:trains.length,trains,proofs,table},
  meta:{...difficulty,depth:base.moves.length,hands:base.hands,scoringVersion:3},solution:{solver:'bfs',optimal:true,steps:base.moves.length,hands:base.hands,moves:base.moves}};
 const file=path.join(__dirname,'../levels/23_五货换场.json');
 if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify(record,null,1)+'\n',{flag:'wx'});
 if(process.argv.includes('--verify'))assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),record);
}
if(require.main===module)main();
