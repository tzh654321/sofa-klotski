'use strict';
// 手绘窄口：右侧发车，中间接力，左右各有回转位。只测明确列出的落点与挡座。
const {make,audit}=require('./freedom-playable.cjs');
const K=require('../sofa-klotski.js'), SH=require('../shapes.js');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const w=7,h=6,cell=([x,y])=>y*w+x;
const sketch={w,h,name:'窄口掉头',note:'木箱和托盘都要归位。窄口只容一列通过，送过口不等于已经排好。',roles:['调度员','接力箱','托盘','北挡座','南挡座'],attrs:[3,1,2,0,0],start:[[5,0],[4,2],[3,2],[3,1],[3,3]].map(cell)};
const variants=[
 ['基准',4,[1,2],[2,4],[2,2]],
 ['箱靠南',4,[1,2],[2,5],[2,2]],
 ['箱靠西',4,[1,2],[1,4],[2,2]],
 ['托盘退一格',4,[1,2],[2,4],[1,2]],
 ['托盘偏北',4,[1,2],[2,4],[2,1]],
 ['调度员偏南',4,[1,3],[2,4],[2,2]],
 ['调度员偏北',4,[1,1],[2,4],[2,2]],
 ['南挡座加长',5,[1,2],[2,4],[2,2]],
 ['南挡座缩短',3,[1,2],[2,4],[2,2]],
 ['北侧交接',4,[1,2],[2,1],[2,2]],
 ['窄口回送',4,[1,2],[2,4],[4,2]],
 ['右侧归箱',4,[1,2],[4,4],[2,2]],
];
function inspect(v){
 const [label,bottom,hero,box,cart]=v;
 const goals=[hero,box,cart].map((p,i)=>[i,cell(p)]);
 if(new Set(goals.map(g=>g[1])).size!==3)return;
 const level=make({...sketch,goals,shapes:[null,null,null,null,Array.from({length:bottom-2},(_,i)=>[0,i])]});
 const raw=SH.resolve(structuredClone(level)),L=K.parse(raw),s=K.initialState(raw);
 const r=K.solve(L,s,raw.goals,{quick:false,maxNodes:700000});
 if(!r.ok||r.moves.length<18){console.log(label,r.ok?r.moves.length:r.reason);return;}
 const a=audit(level),f=a.freedom;
 const roles=i=>level.pieces[i].name;
 const pushes=new Set(r.moves.filter(m=>m.t==='p').map(m=>[m.dx,m.dy,...m.chain].join(','))).size;
 console.log(label,JSON.stringify({steps:f.base,pushes:f.pushes,types:pushes,chains:f.chains,reverse:f.reverseBlocked,exceptions:f.table.filter(t=>!t.meets).map(t=>[roles(t.i),t.from,t.to,t.steps])}));
 return {level,...a,types:pushes};
}
const names=process.argv.slice(2).filter(x=>x!=='--write');
for(const v of variants){
 if(names.length&&!names.includes(v[0]))continue;
 const r=inspect(v);if(!r||!process.argv.includes('--write'))continue;
 assert.equal(names.length,1);
 assert(r.freedom.base>45&&r.freedom.pushes>=10&&r.freedom.chains&&r.freedom.reverseBlocked);
 assert(r.freedom.table.filter(t=>!t.meets).length<=1);
 delete r.types;
 const rec={set:'待分类',id:'待分类-22',lvKey:'freedom-bay-22',name:sketch.name,origin:'手绘双工位',note:sketch.note,source:'designed',...r};
 fs.writeFileSync(path.join(__dirname,'../levels/22_窄口掉头.json'),JSON.stringify(rec,null,1)+'\n',{flag:'wx'});
}
