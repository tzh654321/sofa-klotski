'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const rec=JSON.parse(fs.readFileSync(path.join(__dirname,'../levels/25_嵌套.json'),'utf8'));
const raw=SH.resolve(rec.level),L=K.parse(raw),s=K.initialState(raw);
const frames=L.nested || require('./nested-design.cjs').extract(raw).frames.map(f=>({
 id:f.id,i:L.of[f.id],ids:f.children.map(p=>L.of[p.id]),
}));
assert(frames&&frames.length===8);
function checkMove(state,m){assert(K.moves(L,state).some(x=>JSON.stringify(x)===JSON.stringify(m)),'illegal '+JSON.stringify(m));return K.apply(state,m);}
function validate(d){
 const goals=d.goals.map(c=>Array.isArray(c)?c:[c%18,c/18|0]);raw.goals=[{empty:goals}];
 let cur=s.map(p=>({...p}));
 const slots=()=>{const a=Array(9).fill(-1);for(let f=0;f<8;f++){const p=cur[frames[f].i];assert.equal(p.x%6,0);assert.equal(p.y%6,0);a[p.x/6+3*p.y/6]=f;}return a;};
 for(const step of d.answer.outerMoves){
  const st=slots(),f=step.frame,src=step.source,dst=step.destination,dir=dst-src,dx=dir===1?1:dir===-1?-1:0,dy=dir===3?1:dir===-3?-1:0,fi=frames[f].i;
  assert.equal(st[src],f);assert.equal(st[dst],-1);
  for(let n=0;n<6;n++)cur=checkMove(cur,{i:fi,t:'p',dx,dy,chain:[fi,...frames[f].ids]});
 }
 const part=d.answer.partial,partFi=frames.findIndex(x=>x.id===part.frame),src=part.source,dst=part.destination;
 const [sx,sy]=[6*(src%3),6*Math.floor(src/3)];
 for(const f of d.answer.frames){
  const fi=frames.findIndex(x=>x.id===f.id),fr=frames[fi],p=cur[fr.i];
  const px=f.slot===-1?sx:p.x,py=f.slot===-1?sy:p.y;
  if(f.slot!==-1){assert.equal(px,f.x);assert.equal(py,f.y);}
  for(const m of f.innerMoves){const global={...m,i:fr.ids[m.i]};if(m.chain)global.chain=m.chain.map(j=>fr.ids[j]);if(m.ids)global.ids=m.ids.map(j=>fr.ids[j]);if(m.j!=null)global.j=fr.ids[m.j];if(m.x!=null){global.x+=px+1;global.y+=py+1;}if(m.pivot)global.pivot={x:m.pivot.x+px+1,y:m.pivot.y+py+1};if(m.poses){global.poses=m.poses.map(q=>({...q,x:q.x+px+1,y:q.y+py+1}));[global.A,global.B]=global.poses;}cur=checkMove(cur,global);}
 }
 const fi=partFi,dir=dst-src,dx=dir===1?1:dir===-1?-1:0,dy=dir===3?1:dir===-3?-1:0;
 for(let n=0;n<part.offset;n++)cur=checkMove(cur,{i:frames[fi].i,t:'p',dx,dy,chain:[frames[fi].i,...frames[fi].ids]});
 const occ=new Set();for(let i=0;i<L.pieces.length;i++)for(const [x,y] of K.pieceCells(L,cur,i)){assert(x>=0&&y>=0&&x<18&&y<18);const k=x+18*y;assert(!occ.has(k));occ.add(k);}
 assert(K.isGoal(L,cur,raw.goals),'goal false');return {cur,goals};
}
if(require.main===module){const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const out=validate(d);console.log('verified',out.goals.length,'empty goals; all moves legal; goal true');}
module.exports={validate};
