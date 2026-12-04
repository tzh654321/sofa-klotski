'use strict';
// 多源目标态双向 BFS，面向第06关的第一次可行性/预算探测。
// 只创建本工具文件；不修改关卡或公共代码。
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const K=require('../sofa-klotski.js');
const SH=require('../shapes.js');

const argv=process.argv.slice(2);
const arg=(name,fallback)=>{const i=argv.indexOf('--'+name);return i<0?fallback:argv[i+1];};
const has=name=>argv.includes('--'+name);
const file=(argv[0]&&!argv[0].startsWith('--'))?argv[0]:path.join(__dirname,'../levels/依旧横刀立马/06_横！刀！立！马！.json');
const CAP=Math.max(100,+arg('cap',200000)|0);
const TIMEOUT=Math.max(1000,+arg('timeout',120000)|0);
const SEEDS=Math.max(1,+arg('seeds',12)|0);
const PACK_TRIES=Math.max(1,+arg('packtries',120)|0);
let seed=+arg('seed',71201)|0;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)|0)>>>0)/4294967296;

const rec=JSON.parse(fs.readFileSync(file,'utf8'));
const raw=SH.resolve(JSON.parse(JSON.stringify(rec.level||rec)));
const L=K.parse(raw),goal=raw.goals,start=K.initialState(raw);
const started=Date.now(),deadline=started+TIMEOUT;
const goalPack=goal.map(g=>K.goalNorm(L,g));
if(goalPack.some(g=>!g||g.kind!=='place'||g.pieces.length!==1||g.spots.length!==1))throw Error('本工具目前要求单块精确终点');
if(L.pieces.some(p=>p.lock||p.onceOnly||p.chainOnly))throw Error('预期全活动、可逆关卡；发现 lock/onceOnly/chainOnly');
const ids=raw.pieces.map(p=>p.id);
const exactKey=s=>s.map(p=>String.fromCharCode((p.ori*L.h+p.y)*L.w+p.x)).join('');
const sameState=(a,b)=>a.length===b.length&&a.every((p,i)=>p.x===b[i].x&&p.y===b[i].y&&p.ori===b[i].ori);
const legalState=s=>{
 const occ=new Set();
 for(let i=0;i<s.length;i++)for(const [x,y]of K.pieceCells(L,s,i)){
  if(x<0||y<0||x>=L.w||y>=L.h)return false;
  const c=x+L.w*y;if(occ.has(c))return false;occ.add(c);
 }
 return true;
};
const targetOf=g=>({i:g.pieces[0],x:Math.min(...g.spots[0].map(c=>c[0])),y:Math.min(...g.spots[0].map(c=>c[1]))});
const targetSpecs=goalPack.map(targetOf);

function packSeed(attempt){
 const st=start.map(p=>({...p}));
 // 将唯一的大目标块放在指定4×4目标位，其它不冲突块尽量保持原地。
 for(const g of targetSpecs){st[g.i].x=g.x;st[g.i].y=g.y;st[g.i].ori=0;}
 const fixed=new Set(targetSpecs.map(x=>x.i));
 const occupied=new Int32Array(L.w*L.h).fill(-1);
 const conflicts=new Set();
 const put=(i)=>{
  let hit=false;
  for(const [x,y]of K.pieceCells(L,st,i)){
   if(x<0||y<0||x>=L.w||y>=L.h)return false;
   if(occupied[y*L.w+x]>=0){hit=true;conflicts.add(i);conflicts.add(occupied[y*L.w+x]);}
  }
  if(hit)return false;
  for(const [x,y]of K.pieceCells(L,st,i))occupied[y*L.w+x]=i;
  return true;
 };
 for(const i of fixed)if(!put(i))return null;
 // 保留原位且未碰目标的棋子。
 for(let i=0;i<L.pieces.length;i++)if(!fixed.has(i))put(i);
 // 清除碰撞棋子已写入的占格，再逐块重新打包。
 for(const i of conflicts)for(const [x,y]of K.pieceCells(L,st,i))if(x>=0&&y>=0&&x<L.w&&y<L.h&&occupied[y*L.w+x]===i)occupied[y*L.w+x]=-1;
 const order=[...conflicts].filter(i=>!fixed.has(i));
 order.sort((a,b)=>K.pieceCells(L,st,b).length-K.pieceCells(L,st,a).length||(rnd()<0.5?-1:1));
 let budget=+(arg('packnodes',10000)|0);
 function place(k){
  if(k>=order.length)return true;
  if(--budget<0)return false;
  const i=order[k],p=L.pieces[i],orig=st[i],ori0=orig.ori;
  const poses=[];
  for(let ori=0;ori<p.oris.length;ori++){
   st[i].ori=ori;const o=p.oris[ori];
   for(let y=0;y<=L.h-o.h;y++)for(let x=0;x<=L.w-o.w;x++)poses.push({x,y,ori});
  }
  poses.sort(()=>rnd()-0.5);
  for(const q of poses){
   st[i].x=q.x;st[i].y=q.y;st[i].ori=q.ori;
   const cells=K.pieceCells(L,st,i);if(cells.some(([x,y])=>occupied[y*L.w+x]>=0))continue;
   for(const [x,y]of cells)occupied[y*L.w+x]=i;
   if(place(k+1))return true;
   for(const [x,y]of cells)occupied[y*L.w+x]=-1;
  }
  st[i].ori=ori0;return false;
 }
 if(!place(0)||!legalState(st)||!K.isGoal(L,st,goal))return null;
 return st;
}

// Try multiple legal packing seeds; dedupe exact seed states.
const seeds=[],seedKeys=new Set();
for(let t=0;t<PACK_TRIES&&seeds.length<SEEDS&&Date.now()<deadline;t++){
 const s=packSeed(t);if(!s)continue;
 const k=exactKey(s);if(seedKeys.has(k))continue;seedKeys.add(k);seeds.push({state:s,attempt:t});
}
if(!seeds.length){console.log(JSON.stringify({ok:false,reason:'no legal goal seeds',packTries:PACK_TRIES,ms:Date.now()-started}));process.exit(1);}

function node(st,parent,mv,root){return {st,parent,mv,root};}
const fNodes=[node(start,-1,null,-1)],fMap=new Map([[exactKey(start),0]]),fQ=[0];
const bNodes=[],bMap=new Map(),bQ=[];
for(let r=0;r<seeds.length;r++){const s=seeds[r].state,k=exactKey(s);if(bMap.has(k))continue;bMap.set(k,bNodes.length);bNodes.push(node(s,-1,null,r));bQ.push(bNodes.length-1);}
function inverseAt(child,parent){
 for(const m of K.moves(L,child))if(sameState(K.apply(child,m),parent))return m;
 return null;
}
function forwardPath(index){const a=[];for(let i=index;fNodes[i].parent>=0;i=fNodes[i].parent)a.push(fNodes[i].mv);return a.reverse();}
function backwardPath(index){const a=[];for(let i=index;bNodes[i].parent>=0;){const nd=bNodes[i],par=bNodes[nd.parent],inv=inverseAt(nd.st,par.st);if(!inv)throw Error('无法反转后向边：'+JSON.stringify(nd.mv));a.push(inv);i=nd.parent;}return a;}
function validate(moves){let s=start.map(p=>({...p}));for(let j=0;j<moves.length;j++){const m=moves[j],legal=K.moves(L,s),mv=legal.find(q=>q.i===m.i&&q.t===m.t&&q.dx===m.dx&&q.dy===m.dy&&q.d===m.d&&q.x===m.x&&q.y===m.y&&q.ori===m.ori&&JSON.stringify(q.chain||[])===JSON.stringify(m.chain||[])&&JSON.stringify(q.ids||[])===JSON.stringify(m.ids||[])&&JSON.stringify(q.poses||[])===JSON.stringify(m.poses||[]));if(!mv)return {ok:false,at:j,move:m};s=K.apply(s,mv);}return {ok:K.isGoal(L,s,goal),state:s};}
let meetF=-1,meetB=-1,expandedF=0,expandedB=0,round=0;
const expandLayer=(side)=>{
 const fwd=side==='f',nodes=fwd?fNodes:bNodes,map=fwd?fMap:bMap,q=fwd?fQ:bQ,opp=fwd?bMap:fMap;
 const layer=q.length,level=q.splice(0,layer);
 for(const ix of level){if(Date.now()>=deadline||fNodes.length+bNodes.length>=CAP)break;const cur=nodes[ix];if(fwd)expandedF++;else expandedB++;
  for(const m of K.moves(L,cur.st)){
   const ns=K.apply(cur.st,m),k=exactKey(ns);if(map.has(k))continue;
   const ni=nodes.length;map.set(k,ni);nodes.push(node(ns,ix,m,cur.root));q.push(ni);
   if(opp.has(k)){if(fwd){meetF=ni;meetB=opp.get(k);}else{meetB=ni;meetF=opp.get(k);}return true;}
  }
 }
 return false;
};
while(meetF<0&&fNodes.length+bNodes.length<CAP&&Date.now()<deadline&&(fQ.length||bQ.length)){
 // Expand the smaller frontier to reduce peak memory; first meeting is valid but not claimed shortest.
 const fwd=!bQ.length||(fQ.length&&fQ.length<=bQ.length);
 if(expandLayer(fwd?'f':'b'))break;
 if(!fQ.length&&!bQ.length)break;
}
if(meetF<0){
 const out={ok:false,reason:Date.now()>=deadline?'timeout':fNodes.length+bNodes.length>=CAP?'limit':'exhausted',forward:fNodes.length,backward:bNodes.length,forwardExpanded:expandedF,backwardExpanded:expandedB,seeds:seeds.length,packAttempts:PACK_TRIES,ms:Date.now()-started};
 console.log(JSON.stringify(out));process.exit(1);
}
const path0=forwardPath(meetF).concat(backwardPath(meetB));
const check=validate(path0);
if(!check.ok){console.log(JSON.stringify({ok:false,reason:'replay-failed',at:check.at,move:check.move,steps:path0.length}));process.exit(1);}
const out={ok:true,solver:'bidir06-multiseed',optimal:false,steps:path0.length,hands:K.mergeMoves(path0).length,seeds:seeds.length,forwardStates:fNodes.length,backwardStates:bNodes.length,forwardExpanded:expandedF,backwardExpanded:expandedB,seedAttempt:seeds[bNodes[meetB].root]?.attempt,ms:Date.now()-started,moves:path0};
console.log(JSON.stringify({...out,moves:out.moves.length}));
const outFile=arg('out',null);if(outFile)fs.writeFileSync(outFile,JSON.stringify(out,null,1)+'\n');
