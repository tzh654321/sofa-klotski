'use strict';
const K=require('../sofa-klotski.js'),S=require('../shapes.js');
const {make,audit}=require('./freedom-playable.cjs');
const name='错峰转运',note='两处货位共用一条换边路线。接力箱、托盘和挡路的货件都要到位。';
const vertical=[[0,0],[0,1]];
// 左上和右下为回转位；额外货物要先让出通道、再返回独立终点。
const sketches=[
 // [调度员,接力箱,托盘,北桩,南桩,货件,副货件], [接力箱,托盘,货件,副货件]
 [[3,13,12,7,17,16,8],[16,11,6,18]],
 [[3,13,12,7,17,16,8],[21,6,11,18]],
 [[3,13,12,7,17,16,14],[21,6,11,18]],
 [[3,13,12,7,17,16,6],[21,11,8,16]],
 [[3,13,12,7,17,16,6],[21,6,11,16]],
 [[20,13,12,7,17,16,8],[21,6,11,18]],
 [[20,13,12,7,17,16,14],[21,6,11,18]],
 [[3,13,12,7,17,16,1],[21,6,8,11]],
 [[3,13,12,7,17,11,8],[21,6,16,18]],
 [[3,13,12,7,17,11,18],[21,6,16,8]],
 [[3,13,12,7,17,11,18],[16,6,21,8]],
 [[3,13,12,7,17,16,23],[21,6,11,8]],
 [[3,13,12,7,17,16,18],[21,6,11,8]],
 [[3,13,12,7,17,11,6],[21,6,16,8]],
];
function design(i,f){const [start,g]=sketches[i];return make({name,note,w:5,h:5,start,attrs:[3,1,2,0,0,2,f],shapes:[null,null,null,null,vertical],roles:['调度员','接力箱','托盘','北挡座','南挡座','西货件','东货件'],goals:[1,2,5,6].map((p,j)=>[p,g[j]])});}
function solve(level,cap=500000){const raw=S.resolve(structuredClone(level)),L=K.parse(raw);return K.solve(L,K.initialState(raw),raw.goals,{quick:false,maxNodes:cap});}
if(require.main===module){
 const args=process.argv.slice(2);
 if(args.length){console.log(audit(design(+args[0],+args[1])).freedom);}
 else for(let i=0;i<sketches.length;i++)for(const f of [2,1]){
  const r=solve(design(i,f),250000);if(!r.ok){console.log(i,f,r.reason,r.visited);continue;}
  const p=r.moves.filter(m=>m.t==='p');console.log(i,f,r.moves.length,p.length,p.filter(m=>m.chain.length>=3).map(m=>m.chain.join('')).join(','),r.visited);
 }
}
module.exports={design,solve};
