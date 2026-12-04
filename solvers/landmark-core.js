/* 关键节点快速搜索：真实手闭包、局部短接与起点代价共享；不声称最优。 */
(function(root){
'use strict';
const K=typeof module==='object'&&module.exports?require('../sofa-klotski.js'):root.Klotski;
const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
class Heap{
 constructor(){this.a=[];this.seq=0;}
 push(n,f){const z={n,f,seq:this.seq++},a=this.a;let j=a.length;a.push(z);while(j){const p=(j-1)>>1;if(a[p].f<f||(a[p].f===f&&a[p].seq<z.seq))break;a[j]=a[p];j=p;}a[j]=z;}
 pop(){const a=this.a;if(!a.length)return null;const r=a[0],z=a.pop();if(a.length){let j=0;while(2*j+1<a.length){let c=2*j+1;if(c+1<a.length&&(a[c+1].f<a[c].f||(a[c+1].f===a[c].f&&a[c+1].seq<a[c].seq)))c++;if(a[c].f>z.f||(a[c].f===z.f&&a[c].seq>z.seq))break;a[j]=a[c];j=c;}a[j]=z;}return r.n;}
 get length(){return this.a.length;}
}
const clone=s=>s.map(p=>({x:p.x,y:p.y,ori:p.ori}));
function exactKey(s){return s.map(p=>`${p.x},${p.y},${p.ori}`).join(';');}
function valid(L,s){if(!Array.isArray(s)||s.length!==L.pieces.length)return false;const seen=new Set();for(let i=0;i<s.length;i++){const p=s[i];if(!Number.isInteger(p.x)||!Number.isInteger(p.y)||!Number.isInteger(p.ori)||p.ori<0||p.ori>=L.pieces[i].oris.length)return false;for(const [x,y]of K.pieceCells(L,s,i)){if(x<0||y<0||x>=L.w||y>=L.h||seen.has(y*L.w+x))return false;seen.add(y*L.w+x);}}return true;}
function sameIntent(a,b){return a.i===b.i&&a.t===b.t&&a.dx===b.dx&&a.dy===b.dy&&a.x===b.x&&a.y===b.y&&a.ori===b.ori&&a.d===b.d;}
function replay(L,start,goals,path){let s=clone(start);const moves=[];for(let j=0;j<path.length;j++){const m=path[j],got=K.moves(L,s).find(v=>sameIntent(v,m));if(!got)return {ok:false,reason:'illegal-move',at:j,move:m};moves.push(got);s=K.apply(s,got);}return {ok:K.isGoal(L,s,goals),state:s,moves};}
function geometry(L,goals){
 const area=L.w*L.h,n=L.pieces.length;
 const simple=!L.nested&&area<=96&&L.pieces.every(p=>!p.rotPlay&&!p.pair&&!p.sector&&p.oris.length===1);
 if(!simple){const key=K.makeKeyer(L,K.tagsFor(L,goals));return {fast:false,encode:clone,decode:clone,key,exact:exactKey,next(s,actor){const a=K.moves(L,s).filter(m=>actor==null||m.i===actor).map(m=>({s:K.apply(s,m),m}));a.complete=true;return a;},goal:s=>K.isGoal(L,s,goals),h:s=>K.heuristic(L,s,goals)};}
 const masks=L.pieces.map(p=>Array.from({length:area},(_,c)=>{const x=c%L.w,y=c/L.w|0,cs=p.oris[0].cells;if(cs.some(([a,b])=>x+a>=L.w||y+b>=L.h))return null;const z=[0,0,0];for(const [a,b]of cs){const t=(y+b)*L.w+x+a;z[t>>>5]|=1<<(t&31);}return z;}));
 const next=Array.from({length:area},(_,c)=>dirs.map(([dx,dy])=>{const x=c%L.w+dx,y=(c/L.w|0)+dy;return x<0||y<0||x>=L.w||y>=L.h?-1:y*L.w+x;}));
 const tag=K.tagsFor(L,goals),groups=[];
 for(let i=0;i<n;i++){const p=L.pieces[i],sig=JSON.stringify([p.oris[0].cells,p.lock,p.chainOnly,p.onceOnly,tag[i]]);let g=groups.find(g=>g.sig===sig);if(!g)groups.push(g={sig,ids:[]});g.ids.push(i);}
 const goals0=(Array.isArray(goals)?goals:[goals]).map(g=>K.goalNorm(L,g));
 // 一般目标仍走正式判定；最常见的精确单块泊位走常数时间判定。
 const homes=goals0.every(g=>g&&g.kind==='place'&&g.pieces.length===1&&g.spots.length===1)?goals0.map(g=>{const i=g.pieces[0],xs=g.spots[0].map(x=>x[0]),ys=g.spots[0].map(x=>x[1]),c=Math.min(...xs)+L.w*Math.min(...ys),m=masks[i][c];if(!m)return null;const expected=g.spots[0].reduce((a,[x,y])=>{a[y*L.w+x]=1;return a;},{});if(g.spots[0].length!==L.pieces[i].oris[0].cells.length||L.pieces[i].oris[0].cells.some(([x,y])=>!expected[c+x+y*L.w]))return null;return [i,c];}):null;
 const usable=homes&&homes.every(Boolean);
 const decode=s=>Array.from(s,c=>({x:c%L.w,y:c/L.w|0,ori:0}));
 return {fast:true,encode:s=>Uint16Array.from(s,p=>p.y*L.w+p.x),decode,
 exact:s=>String.fromCharCode(...s),
 key(s){let k='';for(const g of groups){const a=g.ids.map(i=>s[i]);if(a.length>1)a.sort((a,b)=>a-b);k+=String.fromCharCode(...a);}return k;},
 goal:s=>usable?homes.every(([i,c])=>s[i]===c):K.isGoal(L,decode(s),goals),
 h(s){if(!usable)return K.heuristic(L,decode(s),goals);let h=0;for(const [i,c]of homes)h+=Math.abs(s[i]%L.w-c%L.w)+Math.abs((s[i]/L.w|0)-(c/L.w|0));return h;},
 next(s,actor){
  const out=[],oc=Array.from(s,(c,i)=>masks[i][c]);
  for(let i=actor==null?0:actor;i<(actor==null?n:actor+1);i++){
   if(L.pieces[i].lock||L.pieces[i].onceOnly||L.pieces[i].chainOnly)continue;
   for(let d=0;d<4;d++){
    const chain=[i],hit=new Uint8Array(n);hit[i]=1;let bad=false;
    for(let q=0;q<chain.length&&!bad;q++){
     const a=chain[q],c=next[s[a]][d],m=c<0?null:masks[a][c];if(!m){bad=true;break;}
     for(let j=0;j<n;j++)if(!hit[j]&&((m[0]&oc[j][0])||(m[1]&oc[j][1])||(m[2]&oc[j][2]))){const p=L.pieces[j];if(p.lock||(p.onceOnly&&a!==i)){bad=true;break;}chain.push(j);hit[j]=1;}
    }
    if(bad)continue;
    const z=s.slice();for(const j of chain)z[j]=next[s[j]][d];
    const [dx,dy]=dirs[d];out.push({s:z,m:chain.length===1?{i,t:'m',dx,dy}:{i,t:'p',dx,dy,chain}});
   }
  }
  out.complete=true;return out;
 }};
}

function environment(L,start,goals,opts={}){
 const G=geometry(L,goals),cache=new Map(),limit=opts.cacheNodes??3000;
 let generated=0,cacheHits=0;
 function edges(s){
  const k=G.exact(s);if(cache.has(k)){cacheHits++;return cache.get(k);}
  const first=G.next(s),out=[],actors=[...new Set(first.filter(e=>e.m.t==='m'||e.m.t==='p').map(e=>e.m.i))];
   let complete=true;
  for(const actor of actors){
   const root={s,parent:-1,m:null},nodes=[root],seen=new Set([G.exact(s)]),cap=opts.handCap??200;
   for(let q=0;q<nodes.length;q++){
    const cur=nodes[q];
    for(const e of q===0?first.filter(e=>e.m.i===actor&&(e.m.t==='m'||e.m.t==='p')):G.next(cur.s,actor)){
     if(e.m.t!=='m'&&e.m.t!=='p')continue;
     const k2=G.exact(e.s);if(seen.has(k2))continue;seen.add(k2);
     const item={s:e.s,parent:q,m:e.m},id=nodes.length;nodes.push(item);
     const path=[];for(let j=id;j>0;j=nodes[j].parent)path.push(nodes[j].m);path.reverse();out.push({s:e.s,moves:path});
     if(nodes.length>=cap){complete=false;break;}
    }
    if(nodes.length>=cap){complete=false;break;}
   }
  }
  for(const e of first)if(e.m.t!=='m'&&e.m.t!=='p')out.push({s:e.s,moves:[e.m]});
  generated+=out.length;out.complete=complete;
  if(limit>0){if(cache.size>=limit)cache.delete(cache.keys().next().value);cache.set(k,out);}
  return out;
 }
 return {G,edges,stats:()=>({generated,cacheHits,cacheEntries:cache.size})};
}
function pathFrom(nodes,id){const chunks=[];for(let j=id;nodes[j].parent>=0;j=nodes[j].parent)chunks.push(nodes[j].edge);return chunks.reverse().flat();}
function distTo(G,s,t){if(G.fast){let z=0;for(let i=0;i<s.length;i++)if(s[i]!==t[i])z++;return z;}let z=0;for(let i=0;i<s.length;i++)if(s[i].x!==t[i].x||s[i].y!==t[i].y||s[i].ori!==t[i].ori)z++;return z;}

// 目标不同的短段不能共用局部 g 值；只共享合法后继缓存，起点代价表只属于总起点。
function* segment(env,start,target,goalsHit,opts){
 const {G,edges}=env,key=G.exact(target),nodes=[{s:start,parent:-1,edge:[],g:0}],seen=new Map([[G.exact(start),0]]),heap=new Heap();heap.push(0,0);
 let expanded=0,incomplete=false;
 while(heap.length&&expanded<opts.cap&&Date.now()<opts.deadline){
  const id=heap.pop(),node=nodes[id];if(seen.get(G.key(node.s))!==id)continue;expanded++;
  if(G.key(node.s)===key)return {ok:true,moves:pathFrom(nodes,id),state:node.s,hands:node.g,expanded,optimal:false};
  if(goalsHit(node.s))return {hit:true,moves:pathFrom(nodes,id),state:node.s,expanded};
  const successors=edges(node.s);if(!successors.complete)incomplete=true;
  for(const e of successors){
   if(goalsHit(e.s))return {hit:true,moves:pathFrom(nodes,id).concat(e.moves),state:e.s,expanded};
   const k=G.key(e.s),g=node.g+1,old=seen.get(k);if(old!=null&&nodes[old].g<=g)continue;
   const j=nodes.length;nodes.push({s:e.s,parent:id,edge:e.moves,g});seen.set(k,j);heap.push(j,g+opts.weight*distTo(G,e.s,target));
  }
  if(expanded%64===0)yield {phase:'segment',expanded};
 }
 return {ok:false,reason:incomplete?'incomplete':heap.length?'limit':'exhausted',expanded};
}

function* solveGen(L,start,goals,opts={}){
 if(!goals||(Array.isArray(goals)&&!goals.length))return {ok:false,reason:'no-goals'};
 if(!valid(L,start))return {ok:false,reason:'invalid-state'};
 const t0=Date.now(),deadline=t0+(opts.timeout??120000),env=environment(L,start,goals,opts),{G,edges}=env;
 const rnd=(()=>{let seed=opts.seed??1;return()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;})();
 const initial=G.encode(start),nodes=[{s:initial,parent:-1,edge:[],g:0,h:G.h(initial)}],bestG=new Map([[G.key(initial),0]]),heap=new Heap();
 heap.push(0,nodes[0].h*(opts.weight??5));
 let expanded=0,provisional=0,lastWalk=-1,walks=0,merged=0,segments=0,graphIncomplete=false;
 const landmarks=[];
 const merge=opts.merge??5,threshold=opts.threshold??20,spread=opts.spread??50;
 const proofCap=opts.proofCap??50000,proofMax=opts.proofDepth??threshold;
 const proofNodes=[{s:initial,d:0}],proofSeen=new Map([[G.key(initial),0]]);let proofHead=0,proofBroken=false;
 function* proveFar(targetKey){
  if(proofBroken)return {status:'unknown'};
  const first=proofSeen.get(targetKey);if(first!=null&&proofNodes[first].d<=proofMax)return {status:'near',depth:proofNodes[first].d};
  while(proofHead<proofNodes.length){
   const node=proofNodes[proofHead];
   if(node.d>=proofMax){proofHead++;continue;}
   if(proofNodes.length>=proofCap){proofBroken=true;return {status:'unknown'};}
   const successors=edges(node.s);
   if(!successors.complete){proofBroken=true;return {status:'unknown'};}
   let found=Infinity;
   for(const e of successors){
    const k=G.key(e.s);if(proofSeen.has(k))continue;
    const d=node.d+1;
    if(d<=proofMax&&k===targetKey)found=Math.min(found,d);
    if(proofNodes.length>=proofCap){proofBroken=true;return found<=proofMax?{status:'near',depth:found}:{status:'unknown'};}
    proofSeen.set(k,proofNodes.length);proofNodes.push({s:e.s,d});
   }
   proofHead++;
   if(found<=proofMax)return {status:'near',depth:found};
   if(proofHead%128===0)yield {phase:'short-proof',expanded:proofHead,stored:proofNodes.length};
  }
  return {status:'far'};
 }
 const radius=new Set([G.exact(initial)]);
 function* addRadius(state){
  const q=[{s:state,d:0}],seen=new Set([G.exact(state)]);let h=0;
  while(h<q.length){const cur=q[h++];radius.add(G.exact(cur.s));if(cur.d>=merge)continue;
   for(const e of edges(cur.s)){const k=G.exact(e.s);if(!seen.has(k)){seen.add(k);q.push({s:e.s,d:cur.d+1});}if(q.length>=(opts.mergeCap??300))break;}
   if(h%64===0)yield {phase:'merge',expanded};if(q.length>=(opts.mergeCap??300))break;
  }
 }
 const anchors=[{state:initial,path:[]}],anchorKeys=new Set([G.key(initial)]);
  const finish=(path,source)=>{
  const checked=replay(L,start,goals,path);if(!checked.ok)throw Error('关键节点解法回放失败 '+JSON.stringify(checked));
  const canonical=checked.moves;
  return {ok:true,moves:canonical,steps:canonical.length,hands:K.mergeMoves(canonical).length,optimal:false,source,landmarks:landmarks.length,provisional,walks,merged,segments,visited:expanded,ms:Date.now()-t0,...env.stats()};
 };
 function enqueueCandidate(state,path,isLandmark){
  const key=G.key(state),hands=K.mergeMoves(path).length;
  if(hands<=threshold){merged++;return false;}
  if(bestG.has(key)&&bestG.get(key)<=hands){merged++;return false;}
  bestG.set(key,hands);const saved=G.fast?state.slice():clone(state),h=G.h(state),j=nodes.length;
  nodes.push({s:saved,parent:0,edge:path,g:hands,h});heap.push(j,(opts.greedy?0:hands)+(opts.weight??5)*h);
  if(isLandmark)landmarks.push({key,s:saved,path,hands,proofDepth:proofMax});else provisional++;
   if(!anchorKeys.has(key)){anchorKeys.add(key);anchors.push({state:saved,path});if(anchors.length>(opts.maxAnchors??1200))anchors.splice(1,1);}
  return true;
 }
 if(G.goal(initial))return finish([],'already-goal');
 const maxNodes=opts.maxNodes??200000,walkEvery=opts.walkEvery??300,maxWalks=opts.maxWalks??80;
 while(heap.length&&expanded<maxNodes&&Date.now()<deadline){
  const id=heap.pop(),node=nodes[id],nk=G.key(node.s);if(bestG.get(nk)!==node.g)continue;
  expanded++;
  if(G.goal(node.s))return finish(pathFrom(nodes,id),'hand-search');
  const successors=edges(node.s);if(!successors.complete)graphIncomplete=true;
  for(const e of successors){
   if(G.goal(e.s))return finish(pathFrom(nodes,id).concat(e.moves),'hand-search');
   const k=G.key(e.s),g=node.g+1;if(bestG.has(k)&&bestG.get(k)<=g)continue;
   bestG.set(k,g);const j=nodes.length,h=G.h(e.s);nodes.push({s:e.s,parent:id,edge:e.moves,g,h});
   heap.push(j,(opts.greedy?0:g)+(opts.weight??5)*h+(opts.randomTie??0.15)*rnd());
  }
  if(walkEvery!==0&&expanded-lastWalk>=walkEvery&&walks<maxWalks){
   lastWalk=expanded;walks++;const anchor=anchors[Math.floor(rnd()*anchors.length)],prefix=anchor.path;let s=anchor.state,path=[],visited=new Set([G.key(s)]),last=-1;
   for(let step=0;step<spread&&Date.now()<deadline;step++){
    let pool=edges(s).filter(e=>e.moves[0].i!==last&&!visited.has(G.key(e.s)));if(!pool.length)pool=edges(s).filter(e=>!visited.has(G.key(e.s)));if(!pool.length)break;
    let choice;if(rnd()<0.15){const h=G.h(pool[0].s),min=Math.min(h,...pool.map(e=>G.h(e.s))),near=pool.filter(e=>G.h(e.s)===min);choice=near[Math.floor(rnd()*near.length)];}else choice=pool[Math.floor(rnd()*pool.length)];
    s=choice.s;path.push(...choice.moves);last=choice.moves[0].i;visited.add(G.key(s));
    if(G.goal(s))return finish(prefix.concat(path),'walk-hit');
    if(step%8===7)yield {phase:'walk',expanded,walks,landmarks:landmarks.length,provisional};
   }
    const key=G.exact(s);
    if(radius.has(key)){merged++;}
    else {
     segments++;
     let bridge=null;
     if(segments%8===1){bridge=yield* segment(env,initial,s,G.goal,{cap:opts.landmarkNodes??10000,weight:opts.landmarkWeight??4,deadline});if(bridge.hit)return finish(bridge.moves,'landmark-bridge-hit');}
     const candidatePath=bridge&&bridge.ok?bridge.moves:prefix.concat(path);
     const isKey=!!(bridge&&bridge.ok&&K.mergeMoves(bridge.moves).length>threshold);
     const added=enqueueCandidate(s,candidatePath,isKey);
     if(added&&isKey)yield* addRadius(s);
    }
   }
  
    if(expanded%64===0)yield {phase:'search',expanded,frontier:heap.length,stored:nodes.length,landmarks:landmarks.length,provisional,walks,merged,ms:Date.now()-t0};
  if(nodes.length>(opts.maxStored??maxNodes*12))break;
 }
 return {ok:false,reason:Date.now()>=deadline?'timeout':expanded>=maxNodes?'limit':heap.length?'memory-limit':graphIncomplete?'incomplete':'exhausted',visited:expanded,landmarks:landmarks.length,provisional,walks,merged,segments,ms:Date.now()-t0,...env.stats()};
}

function solve(L,start,goals,opts){const gen=solveGen(L,start,goals,opts);let r;do{r=gen.next();if(!r.done&&opts?.onProgress)opts.onProgress(r.value);}while(!r.done);return r.value;}
const api={solve,solveGen,geometry,environment,replay,valid,sameIntent,exactKey,Heap};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Landmark=api;
})(typeof window==='object'?window:globalThis);
