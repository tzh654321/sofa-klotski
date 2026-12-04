/* landmark 求解器：关卡 JSON 声明 solvers:["landmark"] 即走这里。 */
(function(global){
'use strict';
const U=global.SolverUtil;
const S={
 id:'landmark',
 label:'关键节点（随机远点 + 短桥）',
 note:'从起点和已验证关键节点随机走若干手，对远盘面求起点短解；短解超过阈值才登记关键节点，并用5手半径去重。找到目标即停。得到的是可回放解，不证明最短。',
 modes:null,
 async run(ctx){
  const {K,L,st,goals}=ctx;
  if(!goals||!goals.length)return {error:'这一关还没有目标'};
  const Core=global.Landmark||require('../solvers/landmark-core.js');
  const opts={timeout:ctx.timeout||120000,maxNodes:ctx.maxNodes||160000,weight:7,walkEvery:100,maxWalks:200,maxAnchors:400,spread:60,handCap:80,cacheNodes:400,landmarkNodes:8000,mergeCap:200,
   onProgress(p){if(p&&ctx.progress)ctx.progress({text:'关键节点搜索…',pct:Math.min(96,5+90*Math.min(1,(p.expanded||0)/160000)),detail:'近路 '+((p.walks||0))+' / 关键节点 '+(p.landmarks||0)});}};
  let out;
  try{out=Core.solve(L,st,goals,opts);}catch(e){return {error:String(e.message||e).slice(0,160)};}
  if(!out||!out.ok)return {error:out?('搜索上限：'+out.reason+'（已扩展 '+(out.visited||0)+' 态，未证明无解）'):'没有返回结果'};
  const checked=Core.replay(L,st,goals,out.moves);
  if(!checked.ok)return {error:'候选解法回放不合法'};
  return {moves:checked.moves,visited:out.visited,optimal:false,note:'关键节点构造解 '+out.hands+' 手；可回放，不证明最短。'};
 }
};
global.SOLVERS.register(S);
if(typeof module!=='undefined'&&module.exports)module.exports=S;
})(typeof window!=='undefined'?window:globalThis);
