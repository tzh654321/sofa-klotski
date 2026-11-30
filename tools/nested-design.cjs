'use strict';

// Exact design search for 3x3 sliding frames with movable 4x4 inner puzzles.
// Goals are only global empty cells. Inner reachability and outer parity use K.moves.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const K = require('../sofa-klotski.js');
const SH = require('../shapes.js');

const SIDE=18, BOX=6, INNER=4, N=SIDE*SIDE;
const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
const bitCount=x=>{let n=0;for(;x;x&=x-1)n++;return n;};
const idx=(x,y)=>y*SIDE+x;
const xy=k=>[k%SIDE,Math.floor(k/SIDE)];
const anchor=slot=>[6*(slot%3),6*Math.floor(slot/3)];
const slotNeighbors=Array.from({length:9},(_,a)=>Array.from({length:9},(_,b)=>b)
  .filter(b=>Math.abs(a%3-b%3)+Math.abs((a/3|0)-(b/3|0))===1));
const keyOuter=a=>a.join(',');

function extract(level, lockC7Singles=false) {
  const raw=SH.resolve(structuredClone(level)), L=K.parse(raw), start=K.initialState(raw);
  const abs=start.map((_,i)=>K.pieceCells(L,start,i));
  const border=new Set();
  for(let y=0;y<6;y++)for(let x=0;x<6;x++)if(!x||!y||x===5||y===5)border.add(x+','+y);
  const frames=[];
  for(let i=0;i<abs.length;i++) {
    const {x,y}=start[i];
    if(abs[i].length!==20||!abs[i].every(([a,b])=>border.has((a-x)+','+(b-y))))continue;
    assert.equal(x%6,0);assert.equal(y%6,0);
    const slot=x/6+3*(y/6), children=[];
    for(let j=0;j<abs.length;j++)if(j!==i&&abs[j].every(([a,b])=>a>x&&a<x+5&&b>y&&b<y+5)) {
      const p=structuredClone(raw.pieces[j]);
      p.x-=x+1;p.y-=y+1;
      if(lockC7Singles && raw.pieces[i].id==='c7' && ['u55','u56','u57','u58'].includes(p.id))p.lock=true;
      children.push(p);
    }
    frames.push({id:raw.pieces[i].id,slot,children});
  }
  frames.sort((a,b)=>a.slot-b.slot);
  assert.equal(frames.length,8);
  const used=new Set(frames.map(f=>f.id));
  for(const f of frames)for(const p of f.children){assert(!used.has(p.id));used.add(p.id);}
  assert.equal(used.size,raw.pieces.length);
  const initial=Array(9).fill(-1);
  frames.forEach((f,i)=>initial[f.slot]=i);
  const initialGrid=K.grid(L,start);
  const initialOccupied=new Uint8Array(N);
  for(let i=0;i<N;i++)initialOccupied[i]=initialGrid[i]>=0?1:0;
  return {raw,L,start,frames,initial,initialOccupied};
}

function enumerateInner(frame, cap=1000000) {
  const raw={w:4,h:4,pieces:frame.children};
  const L=K.parse(raw),start=K.initialState(raw),key=K.makeKeyer(L);
  const queue=[{s:start,prev:-1,mv:null}],seen=new Map([[key(start),0]]),exact=new Map();
  for(let h=0;h<queue.length;h++){
    const s=queue[h].s,g=K.grid(L,s);let mask=0;
    for(let c=0;c<16;c++)if(g[c]===-1)mask|=1<<c;
    if(!exact.has(mask))exact.set(mask,h);
    for(const m of K.moves(L,s,g)){
      const n=K.apply(s,m),k=key(n);if(seen.has(k))continue;
      if(queue.length>=cap)throw Error(frame.id+' local state count exceeded '+cap);
      const q=queue.length;seen.set(k,q);queue.push({s:n,prev:h,mv:m});
    }
  }
  const witness=new Int32Array(1<<16);witness.fill(-1);
  for(const [mask,q] of exact)for(let sub=mask;;sub=(sub-1)&mask){
    if(witness[sub]<0)witness[sub]=q;
    if(sub===0)break;
  }
  const trace=mask=>{
    const q0=exact.get(mask);if(q0==null)return null;
    const out=[];for(let q=q0;queue[q].prev>=0;q=queue[q].prev)out.push(queue[q].mv);
    return out.reverse();
  };
  return {id:frame.id,children:frame.children,L,states:queue.length,masks:[...exact.keys()],exact,witness,trace};
}

function outerGraph(initial) {
  const states=[initial.slice()], seen=new Map([[keyOuter(initial),0]]), parent=[null];
  for(let h=0;h<states.length;h++){
    const a=states[h],blank=a.indexOf(-1);
    for(const source of slotNeighbors[blank]){
      const b=a.slice(),frame=b[source];b[blank]=frame;b[source]=-1;
      const k=keyOuter(b);if(seen.has(k))continue;
      seen.set(k,states.length);parent.push({prev:h,frame,source,destination:blank});states.push(b);
    }
  }
  const trace=state=>{
    let q=seen.get(keyOuter(state));if(q==null)return null;
    const out=[];while(parent[q]){const p=parent[q];out.push({frame:p.frame,source:p.source,destination:p.destination});q=p.prev;}
    return out.reverse();
  };
  return {states,seen,trace};
}

function reqMask(x,y,goals) {
  let mask=0;
  for(const k of goals){
    const [gx,gy]=xy(k),a=gx-x,b=gy-y;
    if(a<0||b<0||a>=6||b>=6)continue;
    if(a===0||b===0||a===5||b===5)return -1;
    mask|=1<<((b-1)*4+a-1);
  }
  return mask;
}
function frameCanBeEmpty(inner,x,y,goals){
  const m=reqMask(x,y,goals);return m>=0&&inner.witness[m]>=0;
}
function placeFrame(occ,x,y,mask){
  for(let r=0;r<6;r++)for(let c=0;c<6;c++){
    if(c===0||r===0||c===5||r===5)occ[idx(x+c,y+r)]=1;
    else if(!(mask&(1<<((r-1)*4+c-1))))occ[idx(x+c,y+r)]=1;
  }
}
function candidateEmpty(layout, frames, masksByFrame) {
  const occ=new Uint8Array(N);
  for(const p of layout)placeFrame(occ,p.x,p.y,masksByFrame[p.frame]);
  const goals=[];
  for(let k=0;k<N;k++)if(!occ[k]&&layout.initialOccupied[k])goals.push(k);
  return goals;
}
function buildLayout(state,source,destination,offset) {
  const [sx,sy]=anchor(source),[dx,dy]=anchor(destination);
  const vx=Math.sign(dx-sx),vy=Math.sign(dy-sy);
  const out=[];
  for(let slot=0;slot<9;slot++){
    if(slot===source||slot===destination)continue;
    const [x,y]=anchor(slot);out.push({slot,frame:state[slot],x,y});
  }
  out.push({slot:-1,frame:state[source],x:sx+vx*offset,y:sy+vy*offset,source,destination,offset});
  return out;
}

function evaluate(goals,inners,outer,stopAtTwo=false) {
  const fixed=Array.from({length:9},()=>new Uint8Array(8));
  for(let slot=0;slot<9;slot++){
    const [x,y]=anchor(slot);
    for(let f=0;f<8;f++)fixed[slot][f]=frameCanBeEmpty(inners[f],x,y,goals)?1:0;
  }
  const moving=new Map();
  const moveOk=(f,src,dst,off)=>{
    const [x0,y0]=anchor(src),[x1,y1]=anchor(dst),x=x0+Math.sign(x1-x0)*off,y=y0+Math.sign(y1-y0)*off;
    const k=f+':'+src+':'+dst+':'+off;
    if(!moving.has(k))moving.set(k,frameCanBeEmpty(inners[f],x,y,goals)?1:0);
    return moving.get(k);
  };
  let aligned=0,partial=0;const examples=[],partialKeys=new Set();
  for(const state of outer.states){
    let bad=0;
    for(let slot=0;slot<9;slot++)if(state[slot]>=0&&!fixed[slot][state[slot]])bad|=1<<slot;
    if(!bad){aligned++;if(examples.length<20)examples.push({kind:'aligned',state:state.slice()});if(stopAtTwo&&aligned>1)return {aligned,partial,examples};}
    const dst=state.indexOf(-1);
    for(const src of slotNeighbors[dst]){
      const f=state[src];
      let otherBad=bad&~((1<<src)|(1<<dst));
      if(otherBad)continue;
      for(let off=1;off<6;off++){
        if(!moveOk(f,src,dst,off))continue;
        // Both endpoint slots are open around the single frame in transit.
        const physical=state.slice();physical[src]=-1;physical[dst]=-1;
        const [x0,y0]=anchor(src),[x1,y1]=anchor(dst);
        const x=x0+Math.sign(x1-x0)*off,y=y0+Math.sign(y1-y0)*off;
        const key=physical.join(',')+'|'+f+'@'+x+','+y;
        if(partialKeys.has(key))continue;partialKeys.add(key);
        partial++;
        if(examples.length<20)examples.push({kind:'partial',state:state.slice(),source:src,destination:dst,offset:off,frame:f});
        if(stopAtTwo&&partial>1)return {aligned,partial,examples};
      }
    }
  }
  return {aligned,partial,examples};
}

function rng(seed){let s=seed>>>0||1;return()=>((s=Math.imul(s,1664525)+1013904223|0)>>>0)/4294967296;}
const asCoords=ks=>ks.map(xy);
function main(){
  const args=process.argv.slice(2),arg=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
  const file=arg('--file',path.join(__dirname,'../levels/25_嵌套.json'));
  const rec=JSON.parse(fs.readFileSync(file,'utf8')), data=extract(rec.level||rec,args.includes('--lock-c7-singles'));
  const inners=data.frames.map(f=>enumerateInner(f,+arg('--cap',1000000)));
  const outer=outerGraph(data.initial), random=rng(+arg('--seed',3958)),tries=+arg('--tries',100);
  const summary={inner:inners.map(x=>({id:x.id,states:x.states,holeMaps:x.masks.length,holes:bitCount(x.masks[0])})),outerReachable:outer.states.length};
  console.error(JSON.stringify(summary));
  let best=null, stats={tested:0,tooFewClues:0,aligned:0,multiplePartial:0,noPartial:0};
  for(let t=0;t<tries;t++){
    const state=outer.states[Math.floor(random()*outer.states.length)],dst=state.indexOf(-1);
    const src=slotNeighbors[dst][Math.floor(random()*slotNeighbors[dst].length)],off=1+Math.floor(random()*5);
    const masks=inners.map(x=>x.masks[Math.floor(random()*x.masks.length)]);
    const layout=buildLayout(state,src,dst,off);
    layout.initialOccupied=data.initialOccupied;
    const goals=candidateEmpty(layout,data.frames,masks);
    stats.tested++;
    if(goals.length<6){stats.tooFewClues++;continue;}
    const res=evaluate(goals,inners,outer,true);
    if(res.aligned)stats.aligned++;
    if(res.partial===0)stats.noPartial++;
    if(res.partial>1)stats.multiplePartial++;
    if(res.aligned!==0||res.partial!==1)continue;
    const exact=evaluate(goals,inners,outer,false);
    if(exact.aligned!==0||exact.partial!==1)continue;
    const candidate={goals,masks,state:state.slice(),source:src,destination:dst,offset:off,frame:state[src],layout,counts:exact};
    if(!best||goals.length<best.goals.length)best=candidate;
    console.error('unique candidate',t+1,'goals',goals.length,'frame',data.frames[candidate.frame].id,'move',src,'>',dst,'offset',off);
    break;
  }
  if(!best){console.error('search stats',JSON.stringify(stats));throw Error('No unique partial solution found; increase --tries or redesign local pieces');}
  const assigned=new Array(8);
  for(const p of best.layout)assigned[p.frame]={slot:p.slot,x:p.x,y:p.y,mask:best.masks[p.frame]};
  const paths=inners.map((x,i)=>x.trace(best.masks[i]));
  // Discard terminal hole maps whose local witness cannot be replayed with its fixed outer frame.
  for(let fi=0;fi<8;fi++){
    const frame=frames[fi],loc={w:4,h:4,pieces:frame.children},ll=K.parse(loc),st=K.initialState(loc);
    const replay=path=>{let s=st;for(const m of path){if(!K.moves(ll,s).some(q=>JSON.stringify(q)===JSON.stringify(m)))return false;s=K.apply(s,m);}return true;};
    if(!replay(paths[fi]))throw Error(frame.id+' local witness failed replay');
  }
  const output={
    ...summary,
    counts:{aligned:best.counts.aligned,partial:best.counts.partial},
    goals:best.goals.map(xy),
    answer:{outerState:best.state,outerMoves:outer.trace(best.state),partial:{frame:data.frames[best.frame].id,source:best.source,destination:best.destination,offset:best.offset},
      frames:data.frames.map((f,i)=>({id:f.id,...assigned[i],emptyMask:best.masks[i],innerMoves:paths[i]}))}
  };
  const text=JSON.stringify(output,null,2)+'\n';
  if(args.includes('--write'))fs.writeFileSync(arg('--write',path.join(__dirname,'nested-candidate.json')),text);
  console.log(text);
}
if(require.main===module)main();
module.exports={extract,enumerateInner,outerGraph,evaluate,frameCanBeEmpty,reqMask,candidateEmpty,buildLayout,anchor};
