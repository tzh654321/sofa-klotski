// 用正式引擎复算每个属性变体，并验证保存的参考解。
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const K = require('../sofa-klotski.js'), SH = require('../shapes.js');
const flags = ['lock', 'onceOnly', 'chainOnly'];
const attr = p => p.lock ? 0 : p.onceOnly ? 1 : p.chainOnly ? 2 : 3;
function solve(level) {
  const raw = SH.resolve(structuredClone(level)), L = K.parse(raw), start = K.initialState(raw);
  const r = K.solve(L, start, raw.goals, { quick: false, maxNodes: 700000 });
  assert(r.ok ? r.optimal : r.reason === 'unsolvable', '搜索未穷尽，不可作为证据');
  return { raw, L, start, r };
}
function audit(level) {
  const {raw,L,start,r} = solve(level);
  assert(r.ok && r.moves.length >= 18);
  const attrs = level.pieces.map(attr), base = r.moves.length, table = [], occupied=new Set();
  for(let i=0;i<L.pieces.length;i++)for(const [x,y]of K.pieceCells(L,start,i)){
    const c=y*level.w+x;
    assert(x>=0&&y>=0&&x<level.w&&y<level.h&&!occupied.has(c),'开局重叠或越界');
    occupied.add(c);
  }
  assert.equal(new Set(attrs).size, 4);
  const touches=(s,i,j,m)=>K.pieceCells(L,s,i).some(([x,y])=>K.pieceCells(L,s,j).some(([a,b])=>a===x+m.dx&&b===y+m.dy));
  const directTrain=(s,m,first,second)=>m.chain?.length===3 && attrs[m.i]===3 && m.chain.slice(1).some(i=>attrs[i]===first && touches(s,m.i,i,m) && m.chain.slice(1).some(j=>attrs[j]===second && !touches(s,m.i,j,m) && touches(s,i,j,m)));
  let s = start, pushes = 0, chains = 0;
  for (const m of r.moves) {
    assert(K.moves(L,s).some(v => JSON.stringify(v) === JSON.stringify(m)));
    if (m.t === 'p') {
      pushes++;
      if (directTrain(s,m,1,2)) chains++;
    }
    s = K.apply(s,m);
  }
  assert(K.isGoal(L,s,raw.goals));
  const relaxed={...L,pieces:L.pieces.map(p=>({...p,onceOnly:false}))};
  const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
  const key=s=>s.map(p=>`${p.x},${p.y},${p.ori}`).join(';');
  const queue=[start], seen=new Set([key(start)]);
  let reverseBlocked=false;
  for(let q=0;q<queue.length&&!reverseBlocked;q++){
    const s=queue[q],g=K.grid(L,s);
    for(let i=0;i<attrs.length&&!reverseBlocked;i++) if(attrs[i]===3) for(const [dx,dy] of dirs){
      const chain=K.chainShift(relaxed,s,g,i,dx,dy);
      if(directTrain(s,{i,dx,dy,chain},2,1)&&!K.chainShift(L,s,g,i,dx,dy)){reverseBlocked=true;break;}
    }
    if(!reverseBlocked) for(const m of K.moves(L,s,g)){
      const n=K.apply(s,m),k=key(n);
      if(!seen.has(k)){seen.add(k);queue.push(n);}
    }
  }
  const est = K.estimatePath(L,start,raw.goals,r.moves);
  const d = K.difficulty({depth:-1, estimate:est, truncated:true, states:0});
  for (const [i,from] of attrs.entries()) for (let to=0; to<4; to++) if (to!==from) {
    const variant = structuredClone(level), p=variant.pieces[i];
    for (const k of flags) delete p[k];
    if (to<3) p[flags[to]]=true;
    const {r:v}=solve(variant), steps=v.ok?v.moves.length:null;
    table.push({i,from,to,steps,visited:v.visited,meets:to>from?steps!==null&&steps<base:steps===null});
  }
  return { freedom:{base,attrs,pushes,chains,reverseBlocked,table}, solution:{solver:'bfs',optimal:true,steps:base,hands:r.hands,moves:r.moves}, meta:{...d,hands:r.hands,depth:base,scoringVersion:3} };
}
function make(spec) {
  const {name,note,roles,w,h,start,attrs,goals,shapes}=spec;
  const xy=c=>[c%w,Math.floor(c/w)];
  const pieces=start.map((c,i)=>{
    const [x,y]=xy(c),a=attrs[i];
    return {id:'p'+i,x,y,ori:0,...(shapes?.[i]?{shape:'custom',cells:shapes[i]}:{shape:'1x1'}),name:roles[i],color:i===0?'#ffb03a':['#3f4756','#d9a441','#8a7fd0','#5fa8d3'][a],...(i===0?{hero:true}:{}),...(a<3?{[flags[a]]:true}:{})};
  });
  return {name,note,w,h,pieces,goals:goals.map(([i,c])=>({piece:'p'+i,cells:(shapes?.[i]||[[0,0]]).map(([dx,dy])=>[c%w+dx,Math.floor(c/w)+dy]),label:roles[i]+'到位'}))};
}
function chainCases() {
  for(const [middle,tail,expected] of [[1,2,true],[2,1,false]]) {
    const raw=SH.resolve(make({name:'测试',note:'',roles:['甲','乙','丙'],w:4,h:1,start:[0,1,2],attrs:[3,middle,tail],goals:[[0,1]]}));
    const L=K.parse(raw),s=K.initialState(raw),moves=K.moves(L,s);
    assert.equal(moves.some(m=>m.i===0&&m.dx===1&&m.t==='p'&&m.chain.length===3),expected);
  }
}
if(require.main===module){
  chainCases();
  const pack=process.argv.includes('--pack');
  if(pack){global.window={};require('../levelpacks.js');}
  for(const f of process.argv.slice(2).filter(x=>x!=='--pack')){
    const rec=JSON.parse(fs.readFileSync(f,'utf8')), result=audit(rec.level);
    assert.deepEqual(result.freedom,rec.freedom);assert.deepEqual(result.solution,rec.solution);
    if(pack){const entry=window.LEVELPACKS.find(p=>p.set==='待分类').levels.find(e=>e.id===rec.id);assert.deepEqual(entry.level,rec.level);assert.deepEqual(entry.solution,rec.solution);}
    console.log(rec.name, result.freedom.base, '步',result.freedom.pushes,'推',result.freedom.chains,'三属性链',result.freedom.table.filter(x=>!x.meets));
  }
}
module.exports={audit,make,chainCases};
