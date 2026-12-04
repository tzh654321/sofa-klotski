'use strict';
// Exploit the exact mirrored 4x5 subboards in the 9x5 coupled variant.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const FILE=path.join(__dirname,'../levels/依旧横刀立马/03_哼哼叨叨李婉妈妈.json');
const rec=JSON.parse(fs.readFileSync(FILE,'utf8')),raw=SH.resolve(rec.level),L=K.parse(raw),start=K.initialState(raw);
const leftIds=['zhang','hero','zhao','guan','huang','z1','z2','z4'];
const rightIds=['u2','u3','u4','u5','u6','u7','u8','z4'];
const li=leftIds.map(id=>L.of[id]),ri=rightIds.map(id=>L.of[id]);
assert(li.every(Number.isInteger)&&ri.every(Number.isInteger));
const shared=L.of.z4,localPieces=leftIds.map((id,j)=>{
 const src=structuredClone(raw.pieces[li[j]]);
 src.x-=j===7?0:0;
 if(j===7){delete src.cells;src.shape='1x1';src.rot=false;src.ori=0;}
 return src;
});
const localRaw={w:4,h:5,pieces:localPieces,goals:[{piece:'hero',cells:[[1,3],[2,3],[1,4],[2,4]]}]};
const LL=K.parse(localRaw),ls=K.initialState(localRaw),goal=localRaw.goals;
function sameLocal(global,loc){
 for(let j=0;j<7;j++){
  const a=global[li[j]],b=global[ri[j]],q=loc[j];
  if(a.x!==q.x||a.y!==q.y||a.ori!==q.ori||b.x!==q.x+5||b.y!==q.y||b.ori!==q.ori)return false;
 }
 return global[shared].x===loc[7].x&&global[shared].y===loc[7].y;
}
// Confirm the initial two subboards are identical copies and the shared mover aligns with both.
assert(sameLocal(start,ls),'subboards are not exact mirrored copies');
const localSol=K.solve(LL,ls,goal,{quick:false,maxNodes:+(process.argv[2]||1500000)});
assert(localSol.ok,'local puzzle failed: '+localSol.reason);
const localPath=localSol.moves;let local=ls.map(p=>({...p})),global=start.map(p=>({...p})),moves=[];
function matchProjected(st,expected){return sameLocal(st,expected);}
function expandLocal(m,expected){
 const actors=m.i===7?[shared]:[li[m.i],ri[m.i]];
 const dirs=K.moves(L,global).filter(q=>actors.includes(q.i)&&q.dx===m.dx&&q.dy===m.dy);
 for(const q of dirs){const next=K.apply(global,q);if(matchProjected(next,expected)){global=next;moves.push(q);return true;}}
 for(const first of dirs){
  const s1=K.apply(global,first),ms1=K.moves(L,s1).filter(q=>actors.includes(q.i)&&q.dx===m.dx&&q.dy===m.dy);
  for(const second of ms1){const s2=K.apply(s1,second);if(matchProjected(s2,expected)){global=s2;moves.push(first,second);return true;}}
 }
 return false;
}
for(let k=0;k<localPath.length;k++){
 const m=localPath[k],expected=K.apply(local,m);
 assert(expandLocal(m,expected),'could not lift local step '+k+' '+JSON.stringify(m));
 local=expected;assert(sameLocal(global,local),'mirror invariant lost at local step '+k);
}
assert(K.isGoal(LL,local,goal));assert(K.isGoal(L,global,raw.goals));
for(const m of moves)assert(K.moves(L,start).some(()=>true)); // replay checked immediately below
let check=start;for(let k=0;k<moves.length;k++){const q=K.moves(L,check).find(x=>x.i===moves[k].i&&x.t===moves[k].t&&x.dx===moves[k].dx&&x.dy===moves[k].dy&&JSON.stringify(x.chain||[])===JSON.stringify(moves[k].chain||[]));assert(q,'global replay illegal '+k);check=K.apply(check,q);}assert(K.isGoal(L,check,raw.goals));
const out={solver:'mirrored-coupled-subboards',optimal:false,steps:moves.length,hands:K.mergeMoves(moves).length,localSteps:localPath.length,moves};
console.log(JSON.stringify({ok:true,localSteps:localPath.length,steps:moves.length,hands:out.hands,sharedPushes:moves.filter(m=>m.i===shared).length},null,1));
if(process.argv.includes('--write')){rec.solution=out;fs.writeFileSync(FILE,JSON.stringify(rec,null,1)+'\n');}
fs.writeFileSync(path.join(__dirname,'coupled-03-solution.json'),JSON.stringify(out,null,1)+'\n');
