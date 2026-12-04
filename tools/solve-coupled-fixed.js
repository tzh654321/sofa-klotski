'use strict';
// 03: decompose the two 4x5 halves while the shared z4 pawn stays fixed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const FILE=path.join(__dirname,'../levels/依旧横刀立马/03_哼哼叨叨李婉妈妈.json');
const rec=JSON.parse(fs.readFileSync(FILE,'utf8')),raw=SH.resolve(rec.level),L=K.parse(raw),start=K.initialState(raw);
const Z=L.of.z4, hero=L.of.hero, u3=L.of.u3;
const leftIds=[],rightIds=[];
for(let i=0;i<L.pieces.length;i++){if(i===Z)continue;if(L.pieces[i].lock)continue;const x=start[i].x;if(x<4)leftIds.push(i);else rightIds.push(i);}
function makeLocal(ids,shift,goalPiece){
 const pieces=ids.map(i=>{const p=structuredClone(raw.pieces[i]);p.x-=shift;return p;});
 const z=structuredClone(raw.pieces[Z]);z.x=3-shift;z.y=4;delete z.cells;z.shape='1x1';z.rot=false;z.ori=0;z.id='z4';z.lock=true;
 const lid=pieces.length;pieces.push(z);
 return {raw:{w:4,h:5,pieces,goals:[{piece:goalPiece,cells:[[1,3],[2,3],[1,4],[2,4]]}]},ids,lz:lid};
}
const LEFT=makeLocal(leftIds,0,'hero'),RIGHT=makeLocal(rightIds,5,'u3');
for(const bd of [LEFT,RIGHT]){const pcs=bd.raw.pieces;const z=pcs[bd.lz];z.x=3;z.y=4;}
function solveOne(bd,cap){
 const LL=K.parse(bd.raw),s=K.initialState(bd.raw),r=K.solve(LL,s,bd.raw.goals,{quick:false,maxNodes:cap});
 return {LL,s,r};
}
const a=solveOne(LEFT,3000000),b=solveOne(RIGHT,3000000);
console.log(JSON.stringify({left:LEFT.ids.length,leftOk:a.r.ok,leftReason:a.r.reason,leftSteps:a.r.moves?.length,leftVisited:a.r.visited,right:RIGHT.ids.length,rightOk:b.r.ok,rightReason:b.r.reason,rightSteps:b.r.moves?.length,rightVisited:b.r.visited}));
if(!a.r.ok||!b.r.ok)process.exit(1);
function lift(bd,sol,shift){
 const out=[];
 for(const m of sol.moves){
  if(m.i===bd.lz)throw Error('local solution moved shared z4; coupling not handled');
  const g=bd.ids[m.i];
  const q={...m,i:g};
  if(m.chain)q.chain=m.chain.map(j=>j===bd.lz?Z:bd.ids[j]);
  if(m.ids)q.ids=m.ids.map(j=>j===bd.lz?Z:bd.ids[j]);
  if(m.j!=null)q.j=m.j===bd.lz?Z:bd.ids[m.j];
  out.push(q);
 }
 return out;
}
const moves=lift(LEFT,a.r,0).concat(lift(RIGHT,b.r,5));
let st=start;
for(let k=0;k<moves.length;k++){
 const q=K.moves(L,st).find(x=>x.i===moves[k].i&&x.t===moves[k].t&&x.dx===moves[k].dx&&x.dy===moves[k].dy&&JSON.stringify(x.chain||[])===JSON.stringify(moves[k].chain||[]));
 assert(q,'illegal '+k+' '+JSON.stringify(moves[k]));st=K.apply(st,q);
}
assert(K.isGoal(L,st,raw.goals),'not goal');
const out={solver:'split-coupling-fixed',optimal:false,steps:moves.length,hands:K.mergeMoves(moves).length,local:{left:a.r.moves.length,right:b.r.moves.length},moves};
fs.writeFileSync(path.join(__dirname,'coupled-03-solution.json'),JSON.stringify(out,null,1)+'\n');
if(process.argv.includes('--write')){rec.solution=out;fs.writeFileSync(FILE,JSON.stringify(rec,null,1)+'\n');}
console.log(JSON.stringify({ok:true,steps:moves.length,hands:out.hands}));
