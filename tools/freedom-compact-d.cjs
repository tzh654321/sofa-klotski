'use strict';
const fs = require('node:fs');
const K = require('../sofa-klotski.js');
const {forms} = require('./freedom-compact-shapes.cjs');
const flags = ['lock','onceOnly','chainOnly'];
const w=5,h=4, start=[5,13,11,12,2], goals=[[0,19],[1,18],[2,3]], attr=[3,1,2,0,0];
const xy=c=>[c%w,Math.floor(c/w)];
function make(layout, attrs, marks, shapes) {
  return {w,h,name:'错位分拣',pieces:layout.map((c,i)=>{const [x,y]=xy(c);const a=attrs[i];return {id:'p'+i,x,y,ori:0,shape:shapes[i].length===1?'1x1':'custom',cells:shapes[i],name:['分拣员','木箱','托盘','中桩','北桩','副手'][i],color:['#ffb03a','#d9a441','#8a7fd0','#3f4756','#3f4756','#5fa8d3'][i],...(i===0?{hero:true}:{}),...(a<3?{[flags[a]]:true}:{})};}),goals:marks.map(([i,c])=>{const [x,y]=xy(c);return {piece:'p'+i,cells:shapes[i].map(([dx,dy])=>[x+dx,y+dy])};})};
}
function mutate(raw,i,to){const r=structuredClone(raw);for(const f of flags)delete r.pieces[i][f];if(to<3)r.pieces[i][flags[to]]=true;return r;}
function assess(raw,attrs,maxBad, min=12) {
  const L=K.parse(raw), s=K.initialState(raw), occ=new Set(), targ=new Set();
  for(const c of raw.pieces.flatMap((_,i)=>K.pieceCells(L,s,i))) { const [x,y]=c; if(x<0||y<0||x>=w||y>=h||occ.has(''+c))return;occ.add(''+c); }
  for(const c of raw.goals.flatMap(g=>g.cells)) { const [x,y]=c;if(x<0||y<0||x>=w||y>=h||targ.has(''+c))return;targ.add(''+c); }
  const solve=(l,st)=>K.solve(l,st,raw.goals,{maxNodes:500000,quick:false});
  const r=solve(L,s);if(!r.ok||!r.optimal||r.moves.length<min)return;
  const actors=new Set(r.moves.map(m=>m.i)); if(attrs.filter(a=>a===3).length!==actors.size)return;
  const swapped=K.parse(mutate(mutate(raw,1,2),2,1));
  let state=s, trains=[], pushes=[];
  const contact=(i,j,m)=>K.pieceCells(L,state,i).some(([x,y])=>K.pieceCells(L,state,j).some(([a,b])=>a===x+m.dx&&b===y+m.dy));
  r.moves.forEach((m,k)=>{
    if(m.t==='p')pushes.push(k+1);
    if(m.chain?.includes(1)&&m.chain.includes(2)&&contact(m.i,1,m)&&!contact(m.i,2,m)&&contact(1,2,m)&&!K.chainShift(swapped,state,K.grid(swapped,state),m.i,m.dx,m.dy))trains.push({step:k+1,move:m,before:state});
    state=K.apply(state,m);
  });
  if(!trains.length||pushes.length<5)return;
  const steps=r.moves.length, table=[];let exceptions=0;
  for(const i of [2,1,3,4,0,5].filter(i=>i<attrs.length))for(let to=0;to<4;to++)if(to!==attrs[i]){
    const v=solve(K.parse(mutate(raw,i,to)),s);if(v.ok?!v.optimal:v.reason!=='unsolvable')return;
    const n=v.ok?v.moves.length:null, valid=to>attrs[i]?n!==null&&n<steps:n===null;
    if(!valid && ++exceptions>maxBad)return;
    table.push({i,from:attrs[i],to,steps:n,visited:v.visited,exhausted:v.reason==='unsolvable',valid});
  }
  return {raw,attrs,steps,hands:r.hands,pushes,trains,exceptions,table,moves:r.moves};
}
const hit=[];
const out='tools/freedom-compact-d-candidates.json';
function save(row){hit.push(row);fs.writeFileSync(out,JSON.stringify(hit,null,2)+'\n');console.log(JSON.stringify({base:row.steps,hands:row.hands,pushes:row.pushes.length,trains:row.trains.map(t=>t.step),exceptions:row.exceptions,starts:row.raw.pieces.map(x=>x.x+w*x.y),shapes:row.raw.pieces.map(x=>x.cells.length),goals:row.raw.goals}));}
const singles=start.map(()=>forms[0]);
const baseline=assess(make(start,attr,goals,singles),attr,0);
if(!baseline)throw Error('D baseline audit failed');
save(baseline);
for(let i=0;i<start.length;i++)for(const shape of forms.slice(1)) {
  const shapes=singles.slice();shapes[i]=shape;
  const row=assess(make(start,attr,goals,shapes),attr,1);if(row)save(row);
}
if(process.argv.includes('--two')){
  for(const active of [3,4])for(let g=0;g<w*h;g++){
    if(goals.some(z=>z[1]===g)||start[active]===g)continue;
    const attrs=attr.slice();attrs[active]=3;
    const row=assess(make(start,attrs,[...goals,[active,g]],singles),attrs,2);if(row)save(row);
  }
}
