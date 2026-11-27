'use strict';
// 两段错口挡轨。草图优先：锁门把两段横轨错开，普通调度员要绕外沿，
// 一次被动接力箱和被动托盘在不同阶段分别排入三联推。
const K=require('../sofa-klotski.js'), F=require('./freedom-playable.cjs');
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const W=5,H=6,N=W*H, dirs=[[1,0],[-1,0],[0,1],[0,-1]];
const layouts=[
 ['错口','..#H.|..#..|..CA.|.DB..|..%..|..%..'],
 ['夹具','..#H.|..#..|.DCA.|..B..|..%..|..%..'],
 ['横轨','..AH.|..#..|.##C.|.DB..|..%%.|.....'],
 ['反弯','..#H.|..#..|..CA.|.BD%.|...%.|.....'],
 ['交叉','..#H.|..#..|..CA.|.DB..|.%%..|.....'],
 ['货闩','..#H.|..#..|..CA.|.DB..|..%..|.E%..'],
 ['内袋','..#H.|..#..|..CA.|E.DB.|..%..|.%%..'],
 ['窄柜','..#H.|..#..|.ECA.|.DB..|..%%.|.....']
];
function spec(rows){const chars=rows.replaceAll('|','');A.equal(chars.length,N);const ids=[...'HABCDE#%'].filter(c=>chars.includes(c));const ix=Object.fromEntries(ids.map((c,i)=>[c,i]));const start=ids.map(id=>chars.indexOf(id));const shapes=ids.map((id,i)=>[...chars].flatMap((c,s)=>c===id?[[s%W-start[i]%W,(s/W|0)-(start[i]/W|0)]]:[]));const attrs=ids.map(c=>c==='H'?3:c==='A'||c==='B'?1:c==='#'||c==='%'?0:2);return {w:W,h:H,ids,ix,start,attrs,shapes,roles:ids};}
function graph(v,goals=[],ban=0,limit=450000){const {start,attrs,shapes}=v,n=start.length,mul=start.map((_,i)=>N**i),nb=Array.from({length:N},(_,c)=>dirs.map(([dx,dy])=>{const x=c%W+dx,y=(c/W|0)+dy;return x>=0&&x<W&&y>=0&&y<H?y*W+x:-1;})),geom=shapes.map(ss=>Array.from({length:N},(_,c)=>ss.map(([dx,dy])=>{const x=c%W+dx,y=(c/W|0)+dy;return x>=0&&x<W&&y>=0&&y<H?y*W+x:-1;}))),root=start.reduce((s,c,i)=>s+c*mul[i],0),q=[root],seen=new Set(q),depth=[0],traits=[0],pushes=[0],occ=new Int8Array(N),pos=new Int8Array(n),act=attrs.flatMap((a,i)=>a===3?[i]:[]);
 for(let h=0;h<q.length;h++){let key=q[h];occ.fill(-1);for(let i=0;i<n;i++){const c=key%N;key=Math.floor(key/N);pos[i]=c;for(const j of geom[i][c])occ[j]=i;}if(goals.length&&goals.every(([i,c])=>pos[i]===c))return {steps:depth[h],states:q.length};for(const i of act)for(let d=0;d<4;d++){let list=[i],mask=1<<i,k=q[h],bad=false;for(let t=0;t<list.length&&!bad;t++){const j=list[t],dest=nb[pos[j]][d];if(dest<0){bad=true;break;}k+=(dest-pos[j])*mul[j];for(const c of geom[j][dest]){if(c<0){bad=true;break;}const o=occ[c];if(o<0||mask&(1<<o))continue;if(attrs[o]===0||(attrs[o]===1&&j!==i)){bad=true;break;}mask|=1<<o;list.push(o);}}if(bad||seen.has(k))continue;let f=0;if(list.length>=3){if(list.some(j=>attrs[j]===1)&&list.some(j=>attrs[j]===2))f|=1;if(list[1]!==undefined&&attrs[list[1]]===2&&list.slice(2).some(j=>attrs[j]===2))f|=2;if(list.some(j=>attrs[j]===0))f|=4;}if(f&ban)continue;q.push(k);seen.add(k);depth.push(depth[h]+1);traits.push(traits[h]|f);pushes.push(pushes[h]+(list.length>1));if(q.length>=limit)return {unknown:true,states:q.length};}}
 return {steps:null,states:q.length,q,depth,traits,pushes,mul};}
function goalsFor(v,g){return Object.entries(g).map(([id,c])=>[v.ix[id],c]);}
function auditFull(v,goals,label){const level=F.make({...v,name:label,note:'两段锁轨的开口错开，货物不能始终保持原推链顺序。',goals});return {level,...F.audit(level)};}
module.exports={spec,graph,auditFull,layouts};
