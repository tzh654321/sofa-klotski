/* 关键节点快速求解 CLI；默认输出候选结果，不改关卡文件。 */
'use strict';
const fs=require('node:fs');
const K=require('../sofa-klotski.js'),SH=require('../shapes.js');
const Core=require('../solvers/landmark-core.js');
const io=require('./levelio.js');
async function main(){
 const args=process.argv.slice(2),file=args[0],arg=(k,d)=>args.includes('--'+k)?args[args.indexOf('--'+k)+1]:d;
 if(!file)throw Error('用法: node tools/solve-landmark.js <关卡.json> [--out 结果.json] [--timeout 毫秒] [--weight 5]');
 const rec=io.read(file),raw=SH.resolve(rec.level||rec),L=K.parse(raw),start=K.initialState(raw);let last=0;
 const opts={seed:+arg('seed',1),spread:+arg('spread',50),threshold:+arg('thresh',20),merge:+arg('merge',5),weight:+arg('weight',5),maxNodes:+arg('maxnode',200000),maxStored:+arg('stored',1000000),timeout:+arg('timeout',120000),handCap:+arg('handcap',150),cacheNodes:+arg('cache',1500),walkEvery:+arg('walk-every',300),maxWalks:+arg('maxwalks',80),maxAnchors:+arg('maxanchors',1200),segmentNodes:+arg('segment',250),landmarkNodes:+arg('landmark-nodes',5000),landmarkWeight:+arg('landmark-weight',2),mergeCap:+arg('mergecap',200),greedy:args.includes('--greedy'),proofCap:+arg('proofcap',50000),proofDepth:+arg('proofdepth',null)||undefined,onProgress(p){if(Date.now()-last>5000){last=Date.now();console.error(JSON.stringify(p));}}};
 const result=Core.solve(L,start,raw.goals,opts);
 if(result.ok){const check=Core.replay(L,start,raw.goals,result.moves);if(!check.ok)throw Error('候选未通过真实引擎回放');result.code=K.encodeMoves(result.moves);}
 result.parameters=opts;delete result.parameters.onProgress;
 console.log(JSON.stringify({...result,moves:result.moves?.length}));
 if(arg('out',null))fs.writeFileSync(arg('out'),JSON.stringify(result,null,1)+'\n');
 if(!result.ok)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports=Core;
