'use strict';
// 手工比较：在展览开幕的中央口袋里放入少量可移动形状，并增加第二个目标。
const K=require('../sofa-klotski.js'),S=require('../shapes.js');
const {make,audit}=require('./freedom-playable.cjs');
const shapes={one:[[0,0]],vert:[[0,0],[0,1]],horiz:[[0,0],[1,0]],corner:[[0,0],[1,0],[0,1]],zig:[[0,0],[0,1],[1,1]]};
const roles=['调度员','底座','展品','北桩','南桩','观众','设备','侧展品','侧桩'];
const attrs=[3,1,2,0,0,2,0,1,0];
const configs=[
 ['双角展柜',[3,13,12,7,17,0,22,8,4],[[1,16],[2,11],[7,6]],['one','one','one','one','one','chainOnly','one','vert','one']],
 ['左侧展柜',[3,13,12,7,17,0,22,8,4],[[1,16],[2,11],[7,5]],['one','one','one','one','one','chainOnly','one','vert','one']],
 ['右侧展柜',[3,13,12,7,17,0,22,8,4],[[1,16],[2,11],[7,9]],['one','one','one','one','one','chainOnly','one','vert','one']],
 ['角托盘',[3,13,12,7,17,0,22,8,4],[[1,16],[2,11],[7,6]],['one','one','corner','one','one','chainOnly','one','one','one']],
 ['竖托盘',[3,13,12,7,17,0,22,8,4],[[1,16],[2,11],[7,6]],['one','one','vert','one','one','chainOnly','one','one','one']],
 ['横托盘',[3,13,12,7,17,0,22,8,4],[[1,16],[2,11],[7,6]],['one','one','horiz','one','one','chainOnly','one','one','one']],
 ['侧箱转运',[3,13,12,7,17,0,22,8,4],[[1,16],[2,11],[7,6]],['one','one','one','one','one','chainOnly','one','vert','one']],
];
function build([name,start,goals,ss]){const level={name,w:5,h:5,roles,attrs, start,goals,shapes:ss.map(x=>shapes[x])};return level;}
for(const c of configs){const spec=build(c);try{const l=make(spec),r=audit(l),p=r.solution.moves.filter(m=>m.t==='p');console.log(c[0],JSON.stringify({steps:r.freedom.base,pushes:r.freedom.pushes,chains:r.freedom.chains,patterns:new Set(p.map(m=>[m.dx,m.dy,...m.chain].join(','))).size,exceptions:r.freedom.table.filter(x=>!x.meets)}));}catch(e){console.log(c[0],'skip',e.message)}}
