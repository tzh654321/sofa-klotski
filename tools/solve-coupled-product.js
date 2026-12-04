'use strict';
// 03: two 4x5 subboards joined by one two-cell shared pawn z4.
// Local graphs are exact K.moves graphs; the only coupled edges are z4 moves,
// which must happen on both sides with the same delta.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const FILE=path.join(__dirname,'../levels/依旧横刀立马/03_哼哼叨叨李婉妈妈.json');
const rec=JSON.parse(fs.readFileSync(FILE,'utf8')),raw=SH.resolve(rec.level),L=K.parse(raw),start=K.initialState(raw);
const left=['zhang','hero','zhao','guan','huang','z1','z2','z4'];
const right=['u2','u3','u4','u5','u6','u7','u8','z4'];
const li=left.map(id=>L.of[id]),ri=right.map(id=>L.of[id]);
const Z=7, shared=li[Z];
assert.equal(ri[Z],shared);
const goalLeft={piece:'hero',cells:[[1,3],[2,3],[1,4],[2,4]]};
const goalRight={piece:'u3',cells:[[1,3],[2,3],[1,4],[2,4]]};
function localBoard(ids,shift,goal){
 const pieces=ids.map((id,j)=>{
  const p=structuredClone(raw.pieces[L.of[id]]);
  p.x-=shift;p.y-=0;
  if(j===Z){delete p.cells;p.shape='1x1';p.rot=false;p.ori=0;}
  return p;
 });
 const lr={w:4,h:5,pieces,goals:[goal]};
 return {raw:lr,L:K.parse(lr),start:K.initialState(lr)};
}
function buildGraph(bd){
 const {L:LL,start:ls}=bd,key=s=>s.map(p=>p.x+','+p.y+','+p.ori).join(';');
 const idx=new Map([[key(ls),0]]),states=[ls],edges=[];
 for(let h=0;h<states.length;h++){
  const s=states[h],out=[];
  for(const m of K.moves(LL,s)){
   const n=K.apply(s,m),k=key(n);
   let j=idx.get(k);
   if(j===undefined){j=states.length;idx.set(k,j);states.push(n);}
   const zBefore=s[Z],zAfter=n[Z];
   out.push({to:j,m,dz:[zAfter.x-zBefore.x,zAfter.y-zBefore.y],chain:m.chain||[m.i]});
  }
  edges.push(out);
  if(states.length>400000)throw Error('local graph too large');
 }
 return {states,edges,index:idx};
}
const GL=buildGraph(localBoard(left,0,goalLeft)),GR=buildGraph(localBoard(right,5,goalRight));
console.log(JSON.stringify({left:GL.states.length,right:GR.states.length}));
const LL=localBoard(left,0,goalLeft).L,LR=localBoard(right,5,goalRight).L;
const goalL=new Set(),goalR=new Set();
for(let i=0;i<GL.states.length;i++)if(K.isGoal(LL,GL.states[i],[goalLeft]))goalL.add(i);
for(let i=0;i<GR.states.length;i++)if(K.isGoal(LR,GR.states[i],[goalRight]))goalR.add(i);
console.log(JSON.stringify({goalLeftStates:goalL.size,goalRightStates:goalR.size}));
// product BFS
const nR=GR.states.length,cap=+process.argv[2]||8000000;
const seen=new Map(),startPair=0*nR+0,queue=[startPair],parent=new Map();
seen.set(startPair,0);
let found=-1,head=0;
const pack=(a,b)=>a*nR+b;
while(head<queue.length){
 const pk=queue[head++],a=Math.floor(pk/nR),b=pk-a*nR;
 if(goalL.has(a)&&goalR.has(b)){found=pk;break;}
 if(queue.length>cap)break;
 for(const e of GL.edges[a]){
  if(e.dz[0]||e.dz[1])continue;
  const np=pack(e.to,b);
  if(!parent.has(np)){parent.set(np,{prev:pk,mv:{side:'L',e}});queue.push(np);}
 }
 for(const e of GR.edges[b]){
  if(e.dz[0]||e.dz[1])continue;
  const np=pack(a,e.to);
  if(!parent.has(np)){parent.set(np,{prev:pk,mv:{side:'R',e}});queue.push(np);}
 }
 for(const eL of GL.edges[a]){
  if(!eL.dz[0]&&!eL.dz[1])continue;
  for(const eR of GR.edges[b]){
   if(eR.dz[0]!==eL.dz[0]||eR.dz[1]!==eL.dz[1])continue;
   const np=pack(eL.to,eR.to);
   if(!parent.has(np)){parent.set(np,{prev:pk,mv:{side:'Z',eL,eR}});queue.push(np);}
  }
 }
 if(head%200000===0)console.log(JSON.stringify({head,queue:queue.length}));
}
if(found<0){console.log(JSON.stringify({ok:false,reason:'limit',visited:queue.length}));process.exit(1);}
const steps=[];
for(let cur=found;cur!==startPair;){const p=parent.get(cur);steps.push(p.mv);cur=p.prev;}
steps.reverse();
// lift to global moves
let g=start.map(p=>({...p})),moves=[];
const leftLocal={w:4,h:5,pieces:left.map((id,j)=>raw.pieces[li[j]]),goals:[goalLeft]};
function lift(mv){
 if(mv.side==='L'||mv.side==='R'){
  const e=mv.e,ids=mv.side==='L'?li:ri,shift=mv.side==='L'?0:5;
  const actor=ids[e.m.i];
  const chain=(e.m.chain||[e.m.i]).map(i=>ids[i]);
  const dx=e.m.dx||0,dy=e.m.dy||0;
  const cand=K.moves(L,g).find(q=>q.i===actor&&(q.dx===dx&&q.dy===dy)&&(q.t==='m'||q.t==='p'));
  assert(cand,'lift single failed '+JSON.stringify(e.m));
  g=K.apply(g,cand);moves.push(cand);return;
 }
 const idsL=li,idsR=ri;
 const actor=shared,dx=Math.sign(mv.eL.dz[0]),dy=Math.sign(mv.eL.dz[1]);
 const cand=K.moves(L,g).find(q=>q.i===actor&&(q.dx===dx&&q.dy===dy)&&(q.t==='m'||q.t==='p'));
 assert(cand,'lift shared failed');
 g=K.apply(g,cand);moves.push(cand);
}
for(const mv of steps)lift(mv);
assert(K.isGoal(L,g,raw.goals),'final not goal');
let chk=start;for(let k=0;k<moves.length;k++){const q=K.moves(L,chk).find(x=>x.i===moves[k].i&&x.t===moves[k].t&&x.dx===moves[k].dx&&x.dy===moves[k].dy&&JSON.stringify(x.chain||[])===JSON.stringify(moves[k].chain||[]));assert(q,'replay illegal '+k);chk=K.apply(chk,q);}
assert(K.isGoal(L,chk,raw.goals));
const out={solver:'product-coupled',optimal:false,steps:moves.length,hands:K.mergeMoves(moves).length,moves};
console.log(JSON.stringify({ok:true,steps:moves.length,hands:out.hands,visited:queue.length}));
fs.writeFileSync(path.join(__dirname,'coupled-03-solution.json'),JSON.stringify(out,null,1)+'\n');
if(process.argv.includes('--write')){rec.solution=out;fs.writeFileSync(FILE,JSON.stringify(rec,null,1)+'\n');}
