'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const levelFile=path.join(__dirname,'../levels/25_嵌套.json'),candidateFile=process.argv[2]||path.join(__dirname,'nested-candidate.json');
const rec=JSON.parse(fs.readFileSync(levelFile,'utf8')),candidate=JSON.parse(fs.readFileSync(candidateFile,'utf8'));
rec.level.goals=[{empty:candidate.goals}];
rec.level.note='八个空心框各有一盘 4×4 小关。观察所有必须留空的位置，推断外层框的排列；最终有一个框停在两格之间。';
rec.note=rec.level.note;rec.tip='只看空格线索：先推断八个内关对应的外层位置，再找出那个未对齐的框。';
const raw=SH.resolve(rec.level),L=K.parse(raw),frames=L.nested,moves=[];
assert.equal(frames.length,8);
const addFrame=(frame,dx,dy,n=1)=>{const f=frames[frame];for(let z=0;z<n;z++)moves.push({i:f.i,t:'p',dx,dy,chain:[f.i,...f.ids]});};
const addInner=(frame,m)=>{const f=frames[frame],pose=candidate.answer.frames.find(x=>x.id===f.id),ox=pose.x,oy=pose.y;const q={...m,i:f.ids[m.i]};if(m.chain)q.chain=m.chain.map(i=>f.ids[i]);if(m.ids)q.ids=m.ids.map(i=>f.ids[i]);if(m.j!=null)q.j=f.ids[m.j];if(m.x!=null){q.x+=ox+1;q.y+=oy+1;}if(m.pivot)q.pivot={x:m.pivot.x+ox+1,y:m.pivot.y+oy+1};if(m.poses){q.poses=m.poses.map(p=>({...p,x:p.x+ox+1,y:p.y+oy+1}));[q.A,q.B]=q.poses;}moves.push(q);};
const start=K.initialState(raw);let state=start;
for(const step of candidate.answer.outerMoves){
 const slot=step.source,dest=step.destination,dx=dest-slot===1?1:dest-slot===-1?-1:0,dy=dest-slot===3?1:dest-slot===-3?-1:0;
 assert(dx||dy);addFrame(step.frame,dx,dy,6);
}
const partial=candidate.answer.partial,fi=frames.findIndex(f=>f.id===partial.frame);
for(const f of candidate.answer.frames)if(f.id!==partial.frame){const i=frames.findIndex(q=>q.id===f.id);assert(i>=0);for(const m of f.innerMoves)addInner(i,m);}
const dx=partial.destination-partial.source===1?1:partial.destination-partial.source===-1?-1:0,dy=partial.destination-partial.source===3?1:partial.destination-partial.source===-3?-1:0;assert(dx||dy);addFrame(fi,dx,dy,partial.offset);
const partialFrame=candidate.answer.frames.find(f=>f.id===partial.frame);for(const m of partialFrame.innerMoves)addInner(fi,m);
for(let z=0;z<moves.length;z++){const m=moves[z];if(!K.moves(L,state).some(q=>JSON.stringify(q)===JSON.stringify(m))){console.error('context moves',moves.slice(Math.max(0,z-5),z+3));throw Error('illegal at '+z+' '+JSON.stringify(m));}state=K.apply(state,m);}
assert(K.isGoal(L,state,raw.goals));
for(let i=0;i<L.pieces.length;i++)for(const [x,y]of K.pieceCells(L,state,i))assert(x>=0&&y>=0&&x<L.w&&y<L.h);
rec.solution={solver:'nested-outer-parity',optimal:false,steps:moves.length,hands:K.mergeMoves(moves).length,moves};
rec.meta=null;
if(process.argv.includes('--write'))fs.writeFileSync(levelFile,JSON.stringify(rec,null,1)+'\n');
console.log(JSON.stringify({moves:moves.length,hands:rec.solution.hands,goals:rec.level.goals[0].empty.length,partial,finalGoal:K.isGoal(L,state,raw.goals)},null,1));
