/* 单空位连环独立求解器回归：不依赖随机打乱日志。 */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js'),Lock=require('../solvers/lockstep-core.js');
const ROOT=path.join(__dirname,'..'),DIR=path.join(ROOT,'levels','随机型关卡');
const files=fs.readdirSync(DIR).filter(f=>/^0[3-6]_.*\.json$/.test(f));
for(const f of files){
 const rec=JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8')),raw=SH.resolve(rec.level),L=K.parse(raw),base=K.initialState(raw);
 for(let seed=1;seed<=3;seed++){
  let s=K.scramble(L,base,Math.min(120,raw.shuffleSteps|0),{rng:(()=>{let x=seed;return()=>((x=Math.imul(x,1664525)+1013904223|0)>>>0)/4294967296})()});
  const r=Lock.solve(L,s,raw.goals);assert(r.ok,`${f} seed${seed}: ${r.reason}`);let cur=s;
  for(const m of r.moves){assert(K.moves(L,cur).some(x=>JSON.stringify(x)===JSON.stringify(m)),`${f}: 非法步`);cur=K.apply(cur,m);}
  assert(K.isGoal(L,cur,raw.goals),`${f}: 未达标`);
  console.log(f,'seed',seed,r.steps,'步',r.triples,'三元组');
 }
}
console.log('ALL PASS');
