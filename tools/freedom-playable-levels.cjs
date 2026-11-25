// 生成待分类四属性关；已有文件仅允许与生成结果完全一致。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {audit,make,chainCases}=require('./freedom-playable.cjs');
const specs=[
 {id:18,name:'双桩换位',w:5,h:5,start:[3,13,12,7,17],attrs:[3,1,2,0,0],goals:[[0,10],[1,16],[2,11]],roles:['调度员','木箱','托盘','北桩','南桩'],note:'两根石桩夹着中央通道。让木箱和托盘各自到位，再让调度员停进左侧标记。'},
 {id:19,name:'转角交接',w:5,h:4,start:[19,11,6,10],attrs:[3,1,2,0],goals:[[0,0],[1,19],[2,14]],roles:['领班','木箱','推车','挡桩'],note:'木箱要停在领班的起点，推车留在它上方。三个标记必须同时到位。'},
 {id:20,name:'南北交班',w:5,h:4,start:[5,13,11,12,2],attrs:[3,1,2,0,0],goals:[[0,19],[1,18],[2,3]],roles:['搬运员','木箱','托盘','西桩','东桩'],note:'下方终点要先交给搬运员。木箱与托盘各占一处标记；两根石桩让反向挤压成为死路。'},
 {id:21,name:'折臂入库',w:5,h:5,start:[24,12,2,5],attrs:[3,1,2,0],goals:[[0,13],[2,18]],roles:['领班','木箱','折臂','挡座'],shapes:[null,[[0,0],[0,1]],[[0,0],[0,1],[1,1]],[[0,0],[1,0],[0,1]]],note:'折臂要停进右下角，领班则要退到它上方。长木箱没有自己的终点，但换方向前要给它留出空间。'},
];
chainCases();
for(const spec of specs){
 const level=make(spec),result=audit(level), f=result.freedom;
 assert(f.chains>=1&&f.pushes>=6&&f.reverseBlocked);
 const exceptions=f.table.filter(r=>!r.meets);assert(exceptions.length<=1);
 const record={set:'待分类',id:'待分类-'+spec.id,lvKey:'freedom-playable-'+spec.id,name:spec.name,origin:'四属性设计',note:spec.note,source:'designed',level,...result};
 const out=path.join(__dirname,'../levels',spec.id+'_'+spec.name+'.json');
 console.log(spec.name,JSON.stringify({steps:f.base,pushes:f.pushes,chains:f.chains,exceptions}));
 if(process.argv.includes('--write')){
  const data=JSON.stringify(record,null,1)+'\n';
  if(fs.existsSync(out))assert.equal(fs.readFileSync(out,'utf8'),data,'拒绝覆盖内容不一致的关卡');
  else fs.writeFileSync(out,data,{flag:'wx'});
 }
}
