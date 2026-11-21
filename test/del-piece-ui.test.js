/* 回归：删除块后，画面上对应的块必须真的消失
 *   node test/del-piece-ui.test.js
 *
 * 根因：节点复用版 render 只遍历 L.pieces.length 个索引，删块后数组变短，
 * 尾部多余的 pieceNodes 节点仍挂在 gPieces 上，从不被回收 —— 数据里块没了，
 * 画面却还画着。这里用真实页面断言 pieces/nodes/DOM 三者同步。 */
const path = require('path');
const { launch, sleep } = require('./cdp.js');

(async () => {
  const b = await launch(path.join(__dirname, '..', 'index.html'));
  const ev = b.evalJs;
  await sleep(800);
  let pass = 0, fail = 0;
  const ok = (c, m, x) => {
    c ? (pass++, console.log('  ok  ' + m))
      : (fail++, console.log('  FAIL  ' + m + (x !== undefined ? ' -> ' + JSON.stringify(x) : '')));
  };
  const stat = () => ev(`JSON.stringify({
    pieces: L.pieces.length,
    nodes: pieceNodes.length,
    dom: document.getElementById('gPieces').childNodes.length
  })`).then(JSON.parse);
  const load5 = () => ev(`loadLevel({name:"删块",w:6,h:4,goals:[],pieces:[
    {id:"a",x:0,y:0,ori:0,shape:"1x1",name:"A"},
    {id:"b",x:1,y:0,ori:0,shape:"1x1",name:"B"},
    {id:"c",x:2,y:0,ori:0,shape:"1x1",name:"C"},
    {id:"d",x:3,y:0,ori:0,shape:"1x1",name:"D"},
    {id:"e",x:4,y:0,ori:0,shape:"1x1",name:"E"}]}); void 0`);

  console.log('[1] 删尾部块：块数/缓存节点/DOM 同步减少');
  await load5(); await sleep(350);
  const s0 = await stat();
  ok(s0.pieces === 5 && s0.nodes === 5 && s0.dom === s0.nodes * 3,
    '初始 5 块，DOM 节点数匹配', s0);
  await ev(`delPiece(4); void 0`); await sleep(300);
  const s1 = await stat();
  ok(s1.pieces === 4 && s1.nodes === 4 && s1.dom === s1.nodes * 3,
    '删 1 块后不再残留节点（回归点）', s1);

  console.log('[2] 删中间块 + 连续删：始终同步');
  await ev(`delPiece(1); delPiece(2); void 0`); await sleep(300);
  const s2 = await stat();
  ok(s2.pieces === 2 && s2.nodes === 2 && s2.dom === s2.nodes * 3,
    '连续删中间块后同步', s2);

  console.log('[3] 删到 0 块：画面清空');
  await ev(`delPiece(1); delPiece(0); void 0`); await sleep(300);
  const s3 = await stat();
  ok(s3.pieces === 0 && s3.nodes === 0 && s3.dom === 0, '全删光后 DOM 无残留', s3);

  console.log('[4] 删后新增：下标重用不出错');
  await ev(`loadLevel({name:"x",w:6,h:4,goals:[],pieces:[
    {id:"p",x:0,y:0,shape:"1x1"},{id:"q",x:1,y:0,shape:"1x1"}]}); void 0`);
  await sleep(250);
  await ev(`delPiece(1); void 0`); await sleep(200);
  await ev(`addPiece(3,0,'1x1'); void 0`); await sleep(300);
  const s4 = await stat();
  ok(s4.nodes === s4.pieces, '新增后缓存节点仍与块数一致', s4);

  ok(b.errors.length === 0, '没有未捕获异常', b.errors);
  b.close();
  console.log('\n' + (fail ? 'FAILED  ' + pass + ' passed, ' + fail + ' failed' : 'ALL PASS  ' + pass + ' passed, 0 failed'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
