/* landmark 核心安全性：fast 后继与引擎逐态对拍、截断不可报穷尽。 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js'),Core=require('../solvers/landmark-core.js');
const files=['levels/依旧横刀立马/06_横！刀！立！马！.json','levels/依旧横刀立马/03_哼哼叨叨李婉妈妈.json'];
const rng0=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
for(const file of files){const rec=JSON.parse(fs.readFileSync(path.join(__dirname,'..',file),'utf8')),raw=SH.resolve(rec.level),L=K.parse(raw),start=K.initialState(raw),G=Core.geometry(L,raw.goals),fast=G.fast;
 for(let seed=1;seed<=3;seed++){let s=start;const r=rng0(seed);for(let step=0;step<24;step++){if(G.fast){const packed=G.encode(s),a=G.next(packed).map(e=>G.exact(e.s)).sort(),b=K.moves(L,s).map(m=>G.exact(G.encode(K.apply(s,m)))).sort();assert.deepEqual(a,b,file+' fast mismatch seed '+seed+' step '+step);}const ms=K.moves(L,s);if(!ms.length)break;s=K.apply(s,ms[Math.floor(r()*ms.length)]);}}
 console.log(path.basename(file),'fast',fast,'successor parity ok');}
// 2×2 one-cell shortest path is one hand; cap 1 truncates actor closure and must not become exhausted.
const raw={w:2,h:2,pieces:[{id:'a',x:0,y:0,shape:'1x1'}],goals:[{piece:'a',cells:[[0,1]]}]},L=K.parse(raw),s=K.initialState(raw);
const incomplete=Core.solve(L,s,raw.goals,{handCap:1,walkEvery:0,maxNodes:30,timeout:1000,cacheNodes:0});
assert.equal(incomplete.ok,false);assert.notEqual(incomplete.reason,'exhausted');
const complete=Core.solve(L,s,raw.goals,{handCap:20,walkEvery:0,maxNodes:30,timeout:1000,cacheNodes:0});assert(complete.ok);assert.equal(complete.steps,1);
console.log('closure cap avoids false exhausted; full cap solves 2×2');
console.log('ALL PASS');
