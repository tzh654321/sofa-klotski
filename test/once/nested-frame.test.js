'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const LIO = require('../../tools/levelio.js');   // 解法是压缩串，读盘要 hydrate
const K=require('../../sofa-klotski.js'),S=require('../../shapes.js');
const rec=LIO.read(path.join(__dirname,'../../levels/25_嵌套.json'));
const raw=S.resolve(rec.level),L=K.parse(raw);let s=K.initialState(raw);
assert.equal(L.nested.length,8);assert(!K.isGoal(L,s,raw.goals));
function step(m){assert(K.moves(L,s).some(q=>JSON.stringify(q)===JSON.stringify(m)),'illegal move '+JSON.stringify(m));s=K.apply(s,m);}
const frame=L.pieces.findIndex(p=>p.id==='c2'),children=L.nested.find(f=>f.id==='c2').ids;
const before=children.map(i=>[s[i].x,s[i].y]);
step({i:frame,t:'p',dx:0,dy:1,chain:[frame,...children]});
assert.deepEqual(children.map(i=>[s[i].x,s[i].y]),before.map(([x,y])=>[x,y+1]));
// While one frame is off grid, no other frame can start and the contents remain independently movable.
assert(K.moves(L,s).every(m=>m.i===frame||children.includes(m.i)));
const ci=children.find(j=>K.moves(L,s).some(m=>m.i===j)),one=K.moves(L,s).find(m=>m.i===ci);assert(one);
const childBefore=children.map(i=>[s[i].x,s[i].y]);step(one);
assert.deepEqual(children.map(i=>[s[i].x,s[i].y])[0].length,2);
assert.deepEqual([s[frame].x,s[frame].y],[6,1]);
// Complete the vertical frame slide and verify the frame plus every child shift atomically again.
const now=K.moves(L,s).find(m=>m.i===frame&&m.dx===0&&m.dy===1);assert(now);const b2=children.map(i=>[s[i].x,s[i].y]);step(now);
assert.deepEqual([s[frame].x,s[frame].y],[6,2]);assert.deepEqual(children.map(i=>[s[i].x,s[i].y]),b2.map(([x,y])=>[x,y+1]));
// Entire board remains collision-free.
const occ=new Set();for(let i=0;i<L.pieces.length;i++)for(const [x,y]of K.pieceCells(L,s,i)){assert(x>=0&&y>=0&&x<L.w&&y<L.h);const k=x+18*y;assert(!occ.has(k));occ.add(k);}
// Stored construction solution must replay from the true initial state and meet only-empty goals.
const stored=LIO.read(path.join(__dirname,'../../levels/25_嵌套.json')),raw2=S.resolve(stored.level),L2=K.parse(raw2);let solved=K.initialState(raw2);for(const m of stored.solution.moves){assert(K.moves(L2,solved).some(x=>JSON.stringify(x)===JSON.stringify(m)),'stored solution illegal');solved=K.apply(solved,m);}assert(K.isGoal(L2,solved,raw2.goals));
console.log('ALL PASS nested frame movement / inner isolation / collision / stored solution');
