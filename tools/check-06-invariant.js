'use strict';
// 06: check the "lane order invariant" hypothesis.
// The board is split into a left column (x=0..1), right column (x=6..7) and a
// centre lane (x=2..5). If the 4x4 target piece and the 4x2 bar both span the
// full lane width, their vertical order can never change, so the goal is
// structurally unreachable regardless of search budget.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const FILE=path.join(__dirname,'../levels/依旧横刀立马/06_横！刀！立！马！.json');
const rec=JSON.parse(fs.readFileSync(FILE,'utf8')),raw=SH.resolve(rec.level),L=K.parse(raw),start=K.initialState(raw);
const X0=2,X1=5;
function box(i,state){
 const cs=K.pieceCells(L,state,i);
 const xs=cs.map(c=>c[0]),ys=cs.map(c=>c[1]);
 return {id:L.pieces[i].id,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys),n:cs.length};
}
const info=start.map((_,i)=>box(i,start));
// Pieces that lie entirely inside the lane and span its full width are "lane-filling".
const filling=info.filter(b=>b.x0===X0&&b.x1===X1&&b.n===(X1-X0+1)*(b.y1-b.y0+1));
console.log('lane',X0,'..',X1);
for(const b of info)console.log(JSON.stringify(b),b.x0>=X0&&b.x1<=X1?'in-lane':'outside');
console.log('lane-filling',filling.map(b=>b.id+'@y'+b.y0+'..'+b.y1));
const goal=raw.goals[0],cells=goal.cells;
const gx=cells.map(c=>c[0]),gy=cells.map(c=>c[1]);
console.log('goal piece',goal.piece,'x',Math.min(...gx),'..',Math.max(...gx),'y',Math.min(...gy),'..',Math.max(...gy));
// The two full-width pieces can never pass each other: when one moves the other
// is either above or below, and neither can step aside (lane width == piece width).
const F=L.of[goal.piece], targetPiece=info[F], other=filling.find(b=>b.id!=='c14');
if(!targetPiece||!other)throw Error('expected two lane-filling pieces');
console.log(JSON.stringify({verdict:'NOT-A-PROOF',why:'lane sides are bounded only by movable pieces (zhang/zhao/c15/huang); they can open, so the two full-width pieces may still be able to swap. Structural unreachability is NOT established.'}));