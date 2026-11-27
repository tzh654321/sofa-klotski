'use strict';
const K=require('../sofa-klotski.js'),F=require('./freedom-offset-relays.cjs'),M=require('./freedom-playable.cjs');
const v=F.spec(F.layouts.find(x=>x[0]==='横轨')[1]);v.start[5]=6;v.shapes[5]=[[1,0],[0,1],[1,1]];
const level=M.make({...v,name:'横轨',goals:[28,4,19,20,15].map((x,i)=>[i,x])});
for(const [i,a] of [[5,1],[5,2],[5,3],[6,1],[6,2],[6,3]]){
 const l=structuredClone(level),p=l.pieces[i];for(const f of ['lock','onceOnly','chainOnly'])delete p[f];if(a<3)p[['lock','onceOnly','chainOnly'][a]]=true;
 const L=K.parse(l),s=K.initialState(l),r=K.quickSolve(L,s,l.goals,{maxNodes:500000,weight:4});let ok=false;
 if(r.ok){let t=s;for(const m of r.moves){if(!K.moves(L,t).some(x=>JSON.stringify(x)===JSON.stringify(m)))throw Error('illegal');t=K.apply(t,m)}ok=K.isGoal(L,t,l.goals)}
 console.log(i,a,r.ok?r.moves.length:r.reason,r.visited,ok)
}
