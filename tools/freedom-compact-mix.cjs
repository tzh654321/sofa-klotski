const fs = require('node:fs');
const K = require('../sofa-klotski.js');
const args = process.argv.slice(2);
const N = +args[0] || 12000;
let rng = +args[1] || 29378;
const output = args[2] || 'tools/freedom-compact-mix-candidates.json';
const pick = n => { rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5; return (rng >>> 0) % n; };
const ids = ['hero','box','cart','post'];
const names = ['领班','木箱','推车','石桩'];
const colors = ['#ffb03a','#d9a441','#8a7fd0','#3f4756'];
const base = [3,1,2,0];
const variants = base.flatMap((a,i) => [0,1,2,3].filter(b=>a!==b).map(b=>[i,b]));
const forms = [[[0,0]],[[0,0],[1,0]],[[0,0],[0,1]],[[0,0],[1,0],[0,1]],[[0,0],[0,1],[1,1]],[[0,0],[1,0],[1,1]],[[1,0],[0,1],[1,1]],[[0,0],[1,0],[0,1],[1,1]]];
const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
const subsets = [[0,1],[0,2],[1,2],[0,1,2]];
function calcGeo(w,h,shapes) {
  const area=w*h;
  return shapes.map(form=>Array.from({length:area},(_,p)=>{
    const x=p%w,y=(p/w)|0;
    if(form.some(([dx,dy])=>x+dx>=w||y+dy>=h))return null;
    const cells=form.map(([dx,dy])=>(y+dy)*w+x+dx);
    const mask=cells.reduce((m,c)=>m|(1<<c),0);
    const nb=dirs.map(([dx,dy])=>x+dx<0||x+dx>=w||y+dy<0||y+dy>=h||form.some(([fx,fy])=>x+dx+fx>=w||y+dy+fy>=h)?-1:p+dx+dy*w);
    return {cells,mask,nb};
  }));
}
function graph(geo,area,start,attrs) {
  const mul=[1,area,area**2,area**3], num=area**4;
  const steps=new Uint8Array(num), push=new Uint8Array(num), chain=new Uint8Array(num), phase=new Uint8Array(num), last=new Uint8Array(num), queue=[];
  let startKey=start.reduce((a,p,i)=>a+p*mul[i],0);
  const ix=[0,0,0,0], occ=[0,0,0,0], nbs=[0,0,0,0], dest=[0,0,0,0];
  const normal=attrs.map((x,i)=>x===3?i:-1).filter(i=>i>=0);
  const at=subsets.map(()=>new Map());
  let rev=0;
  queue.push(startKey); steps[startKey]=1;
  for(let q=0;q<queue.length;q++){
    const key=queue[q];
    for(let i=0;i<4;i++){ix[i]=((key/mul[i])|0)%area;occ[i]=geo[i][ix[i]].mask;}
    for(let si=0;si<subsets.length;si++){
      const dest=subsets[si].reduce((s,i)=>s+ix[i]*mul[i],0);
      if(!at[si].has(dest))at[si].set(dest,key);
      else if(steps[at[si].get(dest)]===steps[key] && chain[key]>chain[at[si].get(dest)])at[si].set(dest,key);
    }
    for(let d=0;d<4;d++){
      for(let i=0;i<4;i++){nbs[i]=geo[i][ix[i]].nb[d];dest[i]=nbs[i]<0?0:geo[i][nbs[i]].mask;}
      for(const actor of normal){
        let group=1<<actor,todo=group,newKey=key,good=true,reversePossible=false;
        const trueChain=actor===0 && !!(dest[0]&occ[1]) && !(dest[0]&occ[2]) && !!(dest[1]&occ[2]);
        if(actor===0 && dest[0]&occ[2] && !(dest[0]&occ[1]) && dest[2]&occ[1] && nbs[2]>=0 && nbs[1]>=0 && !(dest[0]&occ[3]) && !(dest[2]&occ[3]) && !(dest[1]&occ[3]))reversePossible=true;
        while(todo){
          const bit=todo&-todo,i=31-Math.clz32(bit);todo^=bit;
          if(nbs[i]<0){good=false;break;}
          newKey+=(nbs[i]-ix[i])*mul[i];
          for(let j=0;j<4;j++)if(!(group&(1<<j))&&dest[i]&occ[j]){
            if(attrs[j]===0||(attrs[j]===1&&i!==actor)){good=false;break;}
            group|=1<<j;todo|=1<<j;
          }
          if(!good)break;
        }
        if(!good){if(reversePossible)rev++;continue;}
        const pushed=group!==(1<<actor), token=pushed?1+group*4+d:0;
        const ch=chain[key]+(trueChain?1:0),pn=push[key]+(pushed?1:0),ph=phase[key]+(pushed&&last[key]!==token?1:0);
        if(steps[newKey] && (steps[newKey]<steps[key]+1 || chain[newKey]*512+phase[newKey]*16+push[newKey]>=ch*512+ph*16+pn))continue;
        if(!steps[newKey])queue.push(newKey);
        steps[newKey]=steps[key]+1;chain[newKey]=ch;push[newKey]=pn;phase[newKey]=ph;last[newKey]=pushed?token:last[key];
      }
    }
  }
  return {steps,push,chain,phase,at,rev,seen:queue.length};
}
function mutation(raw,i,to){
  const copy=structuredClone(raw);
  const p=copy.pieces[i]; delete p.lock; delete p.onceOnly; delete p.chainOnly;
  if(to!==3)p[['lock','onceOnly','chainOnly'][to]]=true;
  return copy;
}
function check(raw){
  function solve(r){const lv=K.parse(r);return K.solve(lv,K.initialState(r),r.goals,{maxNodes:1000000,quick:false});}
  const origin=solve(raw);
  if(!origin.ok||!origin.optimal)return null;
  const steps=origin.moves.length;
  const tab=variants.map(([i,to])=>{const z=solve(mutation(raw,i,to));const n=z.ok?z.moves.length:null;const exhausted=z.reason==='unsolvable';return {i,from:base[i],to,steps:n,exhausted,states:z.visited,valid:to>base[i]?!!z.optimal&&n<steps:exhausted};});
  const lev=K.parse(raw), st=K.initialState(raw);
  let state=st, trains=[], pushes=[], reverseWitness=null;
  function touches(lev,state,i,j,dx,dy) {const tar=K.pieceCells(lev,state,j);return K.pieceCells(lev,state,i).some(([x,y])=>tar.some(([a,b])=>a===x+dx&&b===y+dy));}
  const swapped=K.parse(mutation(mutation(raw,1,2),2,1));
  function witness(s,k) {
    const g=K.grid(lev,s);
    for(const [dx,dy] of dirs)if(touches(lev,s,0,2,dx,dy)&&!touches(lev,s,0,1,dx,dy)&&touches(lev,s,2,1,dx,dy)&&K.chainShift(lev,s,g,0,dx,dy)===null&&K.chainShift(swapped,s,g,0,dx,dy)?.length===3){reverseWitness={stepsBefore:k,state:s,dx,dy};return;}
  }
  origin.moves.forEach((m,k)=>{
    if(!reverseWitness)witness(state,k);
    const {dx,dy}=m;
    if(m.chain?.length>1)pushes.push({at:k+1,chain:m.chain,dx,dy});
    if(m.i===0 && m.chain?.length===3 && touches(lev,state,0,1,dx,dy)&&!touches(lev,state,0,2,dx,dy)&&touches(lev,state,1,2,dx,dy))trains.push(k+1);
    state=K.apply(state,m);
  });
  if(!reverseWitness){
    const q=[{state:st,walk:[]}],key=K.makeKeyer(lev),seen=new Set([key(st)]);
    for(let h=0;h<q.length&&!reverseWitness;h++) {const v=q[h];witness(v.state,v.walk.length);if(reverseWitness){reverseWitness.prefix=v.walk;break;}for(const m of K.moves(lev,v.state)){const s=K.apply(v.state,m),k=key(s);if(!seen.has(k)){seen.add(k);q.push({state:s,walk:v.walk.concat(m)});}}}
  }
  if(!trains.length||!reverseWitness)return null;
  return {raw,steps,tab,path:origin.moves,trains,pushes,reverseWitness,exceptions:tab.filter(x=>!x.valid).length};
}
function search(){
  let out=[];
  for(let t=0;t<N;t++){
    const w=4+pick(2), h=4+pick(2), area=w*h;
    const shapes=[forms[pick(4)],forms[pick(4)],forms[pick(6)],forms[pick(4)]];
    if(shapes.slice(0,3).every(x=>x.length===1))continue;
    const geo=calcGeo(w,h,shapes);
    const start=[]; let used=0;
    for(let i=0;i<4;i++){
      const choices=geo[i].flatMap((g,p)=>g&&!(g.mask&used)?[p]:[]);
      if(!choices.length)break;
      const p=choices[pick(choices.length)];start.push(p);used|=geo[i][p].mask;
    }
    if(start.length<4)continue;
    const g=graph(geo,area,start,base);
    if(!g.rev)continue;
    const pool=[];
    for(let s=0;s<subsets.length;s++)for(const [t,k] of g.at[s]){
      if(g.steps[k]<9||g.steps[k]>35||!g.chain[k]||g.push[k]<5||g.phase[k]<3)continue;
      const diff=subsets[s].filter(i=>((k/area**i)|0)%area!==start[i]).length;
      if(diff<2)continue;
      pool.push({s,t,k,exceptions:0});
    }
    if(!pool.length)continue;
    let left=pool;
    for(const [i,b] of [[2,1],[3,1],[1,2],[1,0],[2,0],[3,2],[3,3],[2,3],[1,3],[0,0],[0,1],[0,2]]){
      const a=base.slice();a[i]=b;
      const v=graph(geo,area,start,a);
      left=left.filter(c=>{
        const z=v.at[c.s].get(c.t), step=z===undefined?Infinity:v.steps[z];
        if(b>base[i]?step>=g.steps[c.k]:step<Infinity)c.exceptions++;
        return c.exceptions<=2;
      });
      if(!left.length)break;
    }
    left.sort((a,b)=>a.exceptions-b.exceptions||g.phase[b.k]-g.phase[a.k]||g.push[b.k]-g.push[a.k]||g.steps[a.k]-g.steps[b.k]);
    for(const c of left.slice(0,2)){
      const goal=subsets[c.s].map(i=>{const x=((c.k/area**i)|0)%area;return {piece:ids[i],cells:geo[i][x].cells.map(j=>[j%w,(j/w)|0]),label:'泊位'};});
      const raw={w,h,name:'临时泊位',pieces:start.map((p,i)=>({id:ids[i],name:names[i],color:colors[i],x:p%w,y:(p/w)|0,cells:shapes[i],ori:0,...(i===0?{hero:true}:{[['lock','onceOnly','chainOnly'][base[i]]]:true})})),goals:goal};
      const checked=check(raw);
      if(!checked||checked.pushes.length<5||checked.exceptions>2)continue;
      const phases=checked.pushes.filter((p,i,a)=>i===0||p.dx!==a[i-1].dx||p.dy!==a[i-1].dy||''+p.chain!==''+a[i-1].chain).length;
      checked.phases=phases;
      checked.rank=checked.exceptions*200-phases*10-checked.trains.length*2+Math.abs(15-checked.steps);
      out.push(checked);out.sort((a,b)=>a.rank-b.rank);out=out.slice(0,10);
      if(out.includes(checked)){
        fs.writeFileSync(output,JSON.stringify(out,null,2)+'\n');
        console.log(JSON.stringify({t,rank:checked.rank,steps:checked.steps,push:checked.pushes.length,trains:checked.trains,exceptions:checked.exceptions,w,h,phases,raw}));
      }
      if(checked.exceptions===0&&phases>=5&&checked.steps<=23&&checked.pushes.length>=6)break;
    }
  }
}
if(require.main===module)search();
module.exports={check};
