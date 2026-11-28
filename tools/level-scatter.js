#!/usr/bin/env node
/* 从现有 levelpacks.js 的 meta / solution 生成散点图报告，不重跑任何求解。
 * 用法：node tools/level-scatter.js   → 输出 tools/level-scatter.html
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'levelpacks.js'));

const SETS = ['待分类', '华容之书', '合移位', '推箱子', '迷宫', '随机型关卡'];
const COLOR = {
  '待分类': '#8f8bf0', '华容之书': '#4fc9a0', '合移位': '#6cb4f0',
  '推箱子': '#f0b449', '迷宫': '#ef9275', '随机型关卡': '#e88bb0'
};

/* ---------- 取数：除 _lab 外，用已经算好的 meta.score / solution.steps / solution.hands ---------- */
const all = global.LEVELPACKS.flatMap(p => p.levels.map(l => ({ set: p.set, ...l })));
const rows = [];
const skipped = [];

for (const l of all) {
  if (l.set === '_lab') continue;                       // 按要求排除 lab
  const score = l.meta && typeof l.meta.score === 'number' ? l.meta.score : null;
  const sol = l.solution;
  if (score == null || !sol || typeof sol.steps !== 'number') {
    // 随机型关卡没有单局最短解：用 sample.perRound 的平均较短解步数补一个「平均」点
    const pr = l.meta && l.meta.sample && l.meta.sample.perRound;
    if (pr && pr.length) {
      const avg = pr.reduce((a, b) => a + b.depth, 0) / pr.length;
      rows.push({
        n: l.name, s: l.set, x: +avg.toFixed(1), h: null, y: score,
        k: 2, note: pr.length + ' 轮抽样平均较短解（非最短解），无手数',
        set: l.set
      });
    } else skipped.push(l.set + '/' + l.name + '（无分数或无解数据）');
    continue;
  }
  const optimal = sol.optimal !== false && sol.solver === 'bfs-optimal';
  rows.push({
    n: l.name, s: l.set, x: sol.steps, h: sol.hands, y: score,
    k: optimal ? 0 : 1,
    note: optimal ? 'BFS 精确最短解' : (sol.solver || '较短解') + ' · 非最优' + (l.meta.estimated ? ' · 难度分为估算' : '')
  });
}

/* ---------- 统计 ---------- */
function pearson(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = ys[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
  return sxy / Math.sqrt(sxx * syy);
}
function ranks(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const out = new Array(a.length);
  for (let i = 0; i < idx.length;) {
    let j = i; while (j < idx.length && idx[j][0] === idx[i][0]) j++;
    const rk = (i + j - 1) / 2 + 1;
    for (let k = i; k < j; k++) out[idx[k][1]] = rk;
    i = j;
  }
  return out;
}
const spearman = (x, y) => pearson(ranks(x), ranks(y));
const lg = a => a.map(v => Math.log10(v + 1));

const core = rows.filter(d => d.h != null);                    // 两张图共用的 65 关
const exact = core.filter(d => d.k === 0);                    // 56 关精确最短解
const stat = {
  n: rows.length, nCore: core.length, nExact: exact.length,
  skipped,
  stepPearson: pearson(core.map(d => d.x), core.map(d => d.y)),
  stepLogPearson: pearson(lg(core.map(d => d.x)), core.map(d => d.y)),
  stepSpearman: spearman(core.map(d => d.x), core.map(d => d.y)),
  handPearson: pearson(core.map(d => d.h), core.map(d => d.y)),
  handLogPearson: pearson(lg(core.map(d => d.h)), core.map(d => d.y)),
  handSpearman: spearman(core.map(d => d.h), core.map(d => d.y)),
  exStepSpearman: spearman(exact.map(d => d.x), exact.map(d => d.y)),
  exHandSpearman: spearman(exact.map(d => d.h), exact.map(d => d.y)),
  exStepLog: pearson(lg(exact.map(d => d.x)), exact.map(d => d.y)),
  exHandLog: pearson(lg(exact.map(d => d.h)), exact.map(d => d.y)),
  h1: core.filter(d => d.h === 1),
  bySet: SETS.map(s => {
    const g = core.filter(d => d.s === s);
    return g.length ? { s, n: g.length, step: g.reduce((a, b) => a + b.x, 0) / g.length,
      hand: g.reduce((a, b) => a + b.h, 0) / g.length, score: g.reduce((a, b) => a + b.y, 0) / g.length } : null;
  }).filter(Boolean)
};

/* ---------- 输出 HTML ---------- */
const DATA = JSON.stringify(rows);
const STAT = JSON.stringify(stat);
const COL = JSON.stringify(COLOR);

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>关卡步数 / 手数 与难度分散点图</title>
<style>
:root{--bg:#16151c;--surface:#1e1d26;--line:#35333f;--fg:#eae8f2;--mut:#a7a3b6;--dim:#77738a;--acc:#8f8bf0}
@media (prefers-color-scheme:light){:root{--bg:#faf9fc;--surface:#fff;--line:#e4e1ec;--fg:#26232f;--mut:#5f5b6e;--dim:#8c889a;--acc:#534ab7}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.65 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif}
.wrap{max-width:1120px;margin:0 auto;padding:32px 24px 64px}
h1{font-size:22px;font-weight:500;margin:0 0 6px}
h2{font-size:16px;font-weight:500;margin:34px 0 12px}
.sub{color:var(--mut);font-size:13px;margin:0 0 22px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:18px 0 8px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.card .l{color:var(--mut);font-size:12px}.card .v{font-size:25px;font-weight:500;margin-top:4px}
.card .n{color:var(--dim);font-size:12px;margin-top:2px}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin-bottom:18px}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px}
.bar .ttl{font-size:14px;font-weight:500;margin-right:auto}
button{background:transparent;color:var(--fg);border:1px solid var(--line);border-radius:7px;padding:4px 11px;font-size:12px;cursor:pointer}
button.on{background:var(--acc);border-color:var(--acc);color:#fff}
.legend{display:flex;flex-wrap:wrap;gap:13px;font-size:12px;color:var(--mut);margin:8px 0 2px}
.legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:-1px}
svg{display:block;width:100%;height:auto;overflow:visible}
.tip{position:absolute;pointer-events:none;z-index:9;background:var(--surface);border:1px solid var(--line);
  border-radius:8px;padding:8px 11px;font-size:12px;line-height:1.55;color:var(--fg);opacity:0;transition:opacity .08s;max-width:240px}
.tip b{font-weight:500}.tip .m{color:var(--mut)}
.note{color:var(--mut);font-size:13px}.note b{color:var(--fg);font-weight:500}
ul{color:var(--mut);font-size:13px;padding-left:20px}ul li{margin:7px 0}ul b{color:var(--fg);font-weight:500}
table{border-collapse:collapse;width:100%;font-size:12px}th,td{text-align:left;padding:5px 9px;border-bottom:1px solid var(--line)}
th{color:var(--mut);font-weight:500;position:sticky;top:0;background:var(--surface)}
td.n{text-align:right;font-variant-numeric:tabular-nums}
.scroll{max-height:360px;overflow:auto;border:1px solid var(--line);border-radius:8px}
details{margin-top:10px}summary{cursor:pointer;color:var(--mut);font-size:13px}
code{background:var(--surface);border:1px solid var(--line);border-radius:4px;padding:1px 5px;font-size:12px}
</style>
</head>
<body>
<div class="wrap">
<h1>关卡「最短步数 / 手数」与难度分</h1>
<p class="sub">数据取自 <code>levelpacks.js</code> 已有的 <code>meta.score</code> 与 <code>solution.steps / hands</code>，未重跑求解。排除 <code>_lab</code> 关卡集。</p>

<div class="cards">
  <div class="card"><div class="l">进入图表的关卡</div><div class="v" id="cN"></div><div class="n" id="cN2"></div></div>
  <div class="card"><div class="l">手数 ↔ 难度分 Spearman ρ</div><div class="v" id="cH"></div><div class="n">全样本 / 精确最短解</div></div>
  <div class="card"><div class="l">步数 ↔ 难度分 Spearman ρ</div><div class="v" id="cS"></div><div class="n">全样本 / 精确最短解</div></div>
  <div class="card"><div class="l">手数 = 1 的关卡</div><div class="v" id="c1"></div><div class="n" id="c1n"></div></div>
</div>

<h2>图 1 · 最短步数 × 难度分</h2>
<div class="panel" style="position:relative">
  <div class="bar"><span class="ttl">横轴：最短步数（对数刻度）</span>
    <button data-ch="0" data-mode="log" class="on">对数</button><button data-ch="0" data-mode="lin">线性</button></div>
  <div class="legend" id="lg0"></div>
  <svg id="ch0" role="img" aria-label="最短步数与难度分的散点图"></svg>
  <div class="tip" id="tip0"></div>
</div>

<h2>图 2 · 手数 × 难度分</h2>
<div class="panel" style="position:relative">
  <div class="bar"><span class="ttl">横轴：手数（对数刻度）</span>
    <button data-ch="1" data-mode="log" class="on">对数</button><button data-ch="1" data-mode="lin">线性</button></div>
  <div class="legend" id="lg1"></div>
  <svg id="ch1" role="img" aria-label="手数与难度分的散点图"></svg>
  <div class="tip" id="tip1"></div>
</div>

<h2>简要分析</h2>
<div class="panel">
<ul>
<li><b>难度分主要由「手数」决定，而不是步数。</b> 手数与分数 Spearman ρ = <span id="a1"></span>（仅精确最短解 <span id="a2"></span>），
步数只有 <span id="a3"></span>（精确解 <span id="a4"></span>）。这不是偶然：v3 难度模型里
<code>length / planning / endurance</code> 全部以 hands 为自变量，所以这里更接近「验证模型按设计工作」，
而不是独立证明「手数多的关更难」。</li>
<li><b>关系是对数式的，不是线性的。</b> 线性 Pearson 只有 <span id="a5"></span>（步）/ <span id="a6"></span>（手），
取 log 后升到 <span id="a7"></span> / <span id="a8"></span>。原因是 20,268 步的「汉诺塔之mc肝帝」、
1,348 步的「万里征途」把线性轴拉长了 3~4 个数量级；对数轴下大多数关才铺得开。</li>
<li><b>x = 1 手那一竖条是评分口径的已知盲点。</b> <span id="a9"></span> 关（推箱子 9、迷宫 3、待分类 2）
玩家全程一次连续拖动就算 1 手，分数被 <code>gate = min(1, hands/10)</code> 压到 <span id="a10"></span>，
哪怕「狼烟四起2-1」要 203 步。它们的真实工作量被低估，图上表现为左下角一簇垂直堆叠的点。</li>
<li><b>宏动作类关是最大离群点。</b> 「汉诺塔」906 步仅 31 手 / 26 分，「汉诺塔之mc肝帝」20,268 步 5,515 手 / 87 分
—— 步手比从 0.03 到 3.7 相差百倍，说明「步数」在这类关里几乎不携带难度信息。</li>
<li><b>估算点确实在制造噪声。</b> 去掉 9 关非最优/估算解后，两个 ρ 都明显上升
（步 <span id="a3"></span>→<span id="a4"></span>，手 <span id="a1"></span>→<span id="a2"></span>），
所以这些点在图上用空心圈标出，看趋势时建议优先看实心点。</li>
</ul>
<p class="note">图例：<b>实心圆</b> = BFS 精确最短解；<b>空心圆</b> = 较短解 / 难度分估算；<b>菱形</b> = 随机型关卡多轮抽样的平均较短解（无手数，不进图 2）。
颜色只表示关卡集，不承担数据区分。虚线为 log 线性拟合，仅示意趋势。</p>
</div>

<h2>数据明细</h2>
<div class="panel">
<details open><summary>展开 / 收起全部关卡数据</summary>
<div class="scroll" style="margin-top:10px"><table id="tbl">
<thead><tr><th>关卡集</th><th>关卡</th><th class="n">最短步数</th><th class="n">手数</th><th class="n">难度分</th><th>数据口径</th></tr></thead>
<tbody></tbody></table></div></details>
<p class="note" style="margin-top:10px">未进入图表：<span id="skip"></span></p>
</div>
</div>

<script>
const DATA=${DATA}, STAT=${STAT}, COL=${COL};
const DARK=matchMedia('(prefers-color-scheme: dark)').matches;
const C=DARK?{line:'#35333f',mut:'#a7a3b6',dim:'#77738a',fg:'#eae8f2',surface:'#1e1d26'}
            :{line:'#e4e1ec',mut:'#5f5b6e',dim:'#8c889a',fg:'#26232f',surface:'#ffffff'};
const SETS=Object.keys(COL), NS='http://www.w3.org/2000/svg';
const el=(t,a)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);return e;};
const f=n=>n==null?'—':(typeof n==='number'?(Number.isInteger(n)?n.toLocaleString():n.toFixed(1)):n);
const $$=id=>document.getElementById(id);

$$('cN').textContent=STAT.n; $$('cN2').textContent='图 1 全部 / 图 2 有手数的 '+STAT.nCore+' 关';
$$('cH').textContent=STAT.handSpearman.toFixed(2); $$('cS').textContent=STAT.stepSpearman.toFixed(2);
$$('c1').textContent=STAT.h1.length; $$('c1n').textContent='分数 '+Math.min(...STAT.h1.map(d=>d.y))+'~'+Math.max(...STAT.h1.map(d=>d.y));
const put=(id,v)=>{const e=$$(id);if(e)e.textContent=v;};
['a1:handSpearman','a2:exHandSpearman','a3:stepSpearman','a4:exStepSpearman','a5:stepPearson','a6:handPearson','a7:stepLogPearson','a8:handLogPearson']
  .forEach(p=>{const [id,k]=p.split(':');put(id,STAT[k].toFixed(2));});
put('a9',STAT.h1.length); put('a10',Math.min(...STAT.h1.map(d=>d.y))+'~'+Math.max(...STAT.h1.map(d=>d.y))+' 分');
$$('skip').textContent=STAT.skipped.join('、')||'无';

for(const ci of [0,1]){
  const lg=$$('lg'+ci);
  SETS.forEach(s=>{const sp=document.createElement('span');sp.innerHTML='<i style="background:'+COL[s]+'"></i>'+s;lg.appendChild(sp);});
  ['实心圆 · 精确最短','空心圆 · 较短/估算','菱形 · 抽样平均'].forEach(t=>{
    const sp=document.createElement('span');sp.textContent=(t[0]==='实'?'● ':t[0]==='空'?'○ ':'◆ ')+t.slice(t.indexOf('·')+2);lg.appendChild(sp);
  });
}

const W=1000,H=430,L=62,R=20,T=18,B=52;
const pw=W-L-R, ph=H-T-B;
function fit(pts){const n=pts.length,mx=pts.reduce((a,b)=>a+b[0],0)/n,my=pts.reduce((a,b)=>a+b[1],0)/n;
 let sxy=0,sxx=0;for(const [x,y] of pts){sxy+=(x-mx)*(y-my);sxx+=(x-mx)**2;}
 const a=sxy/sxx;return [a,my-a*mx];}
function draw(ci,mode){
  const svg=$$('ch'+ci); svg.innerHTML=''; svg.setAttribute('viewBox','0 0 '+W+' '+H);
  const key=ci===0?'x':'h';
  const pts=DATA.filter(d=>d[key]!=null);
  const xs=pts.map(d=>d[key]);
  const xmax=Math.max(...xs);
  const tx=v=>mode==='log'?Math.log10(v+1):v;
  const tmax=mode==='log'?Math.log10(xmax+1):xmax;
  const X=v=>L+(tx(v)/tmax)*pw, Y=v=>T+ph-(v/100)*ph;
  const ticks=mode==='log'?[0,1,3,10,30,100,300,1000,3000,10000,30000].filter(v=>v<=xmax):
    [0,.25,.5,.75,1].map(q=>Math.round(xmax*q));
  ticks.forEach(v=>{
    const x=X(v); if(x>L+pw+1)return;
    svg.appendChild(el('line',{x1:x,y1:T,x2:x,y2:T+ph,stroke:C.line,'stroke-width':.6}));
    const t=el('text',{x,y:T+ph+20,'text-anchor':'middle',fill:C.dim,'font-size':11});t.textContent=f(v);svg.appendChild(t);
  });
  for(let v=0;v<=100;v+=20){
    const y=Y(v);
    svg.appendChild(el('line',{x1:L,y1:y,x2:L+pw,y2:y,stroke:C.line,'stroke-width':.6}));
    const t=el('text',{x:L-10,y:y+4,'text-anchor':'end',fill:C.dim,'font-size':11});t.textContent=v;svg.appendChild(t);
  }
  svg.appendChild(el('line',{x1:L,y1:T+ph,x2:L+pw,y2:T+ph,stroke:C.mut,'stroke-width':1}));
  svg.appendChild(el('line',{x1:L,y1:T,x2:L,y2:T+ph,stroke:C.mut,'stroke-width':1}));
  const xl=el('text',{x:L+pw/2,y:H-10,'text-anchor':'middle',fill:C.mut,'font-size':12});
  xl.textContent=ci===0?'最短步数（步）'+(mode==='log'?' · 对数':''):'手数（手）'+(mode==='log'?' · 对数':'');svg.appendChild(xl);
  const yl=el('text',{x:14,y:T+ph/2,'text-anchor':'middle',fill:C.mut,'font-size':12,transform:'rotate(-90 14 '+(T+ph/2)+')'});
  yl.textContent='难度分';svg.appendChild(yl);
  if(mode==='log'){
    const [a,b]=fit(pts.map(d=>[tx(d[key]),d.y]));
    const x1=0,x2=tmax,y1=Math.max(0,Math.min(100,b)),y2=Math.max(0,Math.min(100,a*tmax+b));
    svg.appendChild(el('line',{x1:L+(x1/tmax)*pw,y1:Y(y1),x2:L+(x2/tmax)*pw,y2:Y(y2),
      stroke:C.mut,'stroke-width':1.4,'stroke-dasharray':'6 5',opacity:.75}));
  }
  const tip=$$('tip'+ci), panel=svg.parentNode;
  pts.forEach((d,i)=>{
    let x=X(d[key]);
    if(ci===1&&d.h===1) x+=((i*37)%13-6)*0.9;
    const y=Y(d.y), c=COL[d.s]||'#8f8bf0';
    let node;
    if(d.k===2){
      const s=5, p=[[x,y-s],[x+s,y],[x,y+s],[x-s,y]].map(q=>q.join(',')).join(' ');
      node=el('polygon',{points:p,fill:c,stroke:C.fg,'stroke-width':1,opacity:.9});
    }else if(d.k===1){
      node=el('circle',{cx:x,cy:y,r:5,fill:'transparent',stroke:c,'stroke-width':1.8,opacity:.95});
    }else{
      node=el('circle',{cx:x,cy:y,r:4.5,fill:c,stroke:C.surface,'stroke-width':.8,opacity:.9});
    }
    const ttl=el('title');ttl.textContent=d.s+' / '+d.n+'\\n'+(ci===0?'步数 ':'手数 ')+f(d[key])+' · 难度分 '+d.y+'\\n'+d.note;
    node.appendChild(ttl);
    node.addEventListener('mouseenter',e=>{
      const r=panel.getBoundingClientRect();
      tip.innerHTML='<b>'+d.n+'</b> <span class="m">'+d.s+'</span><br>'+
        (ci===0?'最短步数':'手数')+' '+f(d[key])+' · 难度分 <b>'+d.y+'</b><br><span class="m">'+d.note+'</span>';
      tip.style.left=Math.min(e.clientX-r.left+14,r.width-250)+'px';
      tip.style.top=Math.max(e.clientY-r.top-10,6)+'px';tip.style.opacity=1;
    });
    node.addEventListener('mouseleave',()=>{tip.style.opacity=0;});
    svg.appendChild(node);
  });
  const names=['汉诺塔之mc肝帝','万里征途','汉诺塔','狼烟四起2-1','镜在眼前','六柱连城'];
  pts.forEach(d=>{ if(!names.includes(d.n))return;
    const x=X(d[key])+((ci===1&&d.h===1)?4:0), y=Y(d.y);
    const t=el('text',{x:x+8,y:y-7,fill:C.mut,'font-size':11});t.textContent=d.n;svg.appendChild(t);
  });
}
draw(0,'log');draw(1,'log');
document.querySelectorAll('button[data-ch]').forEach(b=>b.onclick=()=>{
  const ci=+b.dataset.ch;
  document.querySelectorAll('button[data-ch="'+ci+'"]').forEach(x=>x.classList.remove('on'));
  b.classList.add('on'); draw(ci,b.dataset.mode);
});
const tb=$$('tbl').querySelector('tbody');
DATA.slice().sort((a,b)=>SETS.indexOf(a.s)-SETS.indexOf(b.s)||b.y-a.y).forEach(d=>{
  const tr=document.createElement('tr');
  tr.innerHTML='<td>'+d.s+'</td><td>'+d.n+'</td><td class="n">'+f(d.x)+'</td><td class="n">'+f(d.h)+'</td><td class="n">'+d.y+'</td><td style="color:var(--mut)">'+d.note+'</td>';
  tb.appendChild(tr);
});
</script>
</body></html>`;

const out = path.join(__dirname, 'level-scatter.html');
fs.writeFileSync(out, html, 'utf8');
console.log('已生成', out);
console.log('样本', rows.length, '关（图 2 用', core.length, '关）；跳过', skipped.length, '关');
console.log('精确最短', exact.length, '关；hands=1', stat.h1.length, '关');
console.log('COMPACT=' + JSON.stringify(rows.map(d => [d.n, d.s, d.x, d.h, d.y, d.k])));
