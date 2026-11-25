/* 属性临界性检查器（1×1 滑块专用，0.1ms 级）
 *
 * 自由度排序：普通 > 被动(chainOnly) > 一次被动(onceOnly) > 锁定(lock)
 *
 * 一关算「属性临界」当且仅当：
 *   ① 每个滑块，**降一档就无解**（把所有更低档都试一遍，都必须彻底搜不到解）
 *   ② 每个滑块，**升一档就变简单**（所有更高档解出来的最短步数都严格更少）
 *
 * 走法规则必须和 sofa-klotski.js 的 chainShift 完全一致：
 *   - 锁定：完全不动，被推到就直接作废
 *   - 一次被动：只在「发起块直接撞上来」这一下被推动；被直接撞到时会继续把力传下去
 *   - 被动：自己不走，但被推时会把力继续传下去
 *   - 普通：自己可以主动走/推
 */
const ATTR = { lock: 0, onceOnly: 1, chainOnly: 2, normal: 3 };
const NAMES = ['锁定', '一次被动', '被动', '普通'];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const UP = { 0: [1, 2, 3], 1: [2, 3], 2: [3], 3: [] };
const DOWN = { 0: [], 1: [0], 2: [1, 0], 3: [2, 1, 0] };

/** 推链：返回参与移动的滑块下标数组，非法返回 null（规则见文件头） */
function pushOne1(pos, occ, attrs, o, dx, dy, w, h) {
  const set = new Set([o]);
  const q = [o];
  while (q.length) {
    const pI = q.pop();
    const c = pos[pI];
    const x = c % w, y = (c / w) | 0;
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return null;
    const hit = occ[ny * w + nx];
    if (hit === -1 || set.has(hit)) continue;
    const a = attrs[hit];
    if (a === ATTR.lock) return null;
    if (a === ATTR.onceOnly && pI !== o) return null;   // 间接受力：一次被动块不动，整推作废
    set.add(hit);
    q.push(hit);   // 一次被动被「直接撞到」时照样传力（只是不能间接受力）
  }
  for (const pI of set) {
    if (attrs[pI] === ATTR.lock) return null;
    const c = pos[pI];
    const x = c % w, y = (c / w) | 0;
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return null;
    const t = ny * w + nx;
    if (occ[t] !== -1 && !set.has(occ[t])) return null;
  }
  return [...set];
}

/** 状态键：每块一个 UTF-16 字符（格子号 < 65536）。
 *  ⚠ 别再用「k = k*64 + 格子号」：15 块时 64^15 ≈ 1e27，早超过 2^53，
 *  键会互相撞车、状态被误判为已访问 —— 实测 17×8 十五块那关最短解被算成 38 步（引擎是 26 步）。 */
function keyOf(pos) {
  let k = '';
  for (let i = 0; i < pos.length; i++) k += String.fromCharCode(pos[i]);
  return k;
}

/**
 * 求最短步数。
 * @returns {{ok:true,steps:number}|{ok:false,exhausted:true}|{unknown:true}}
 */
function solve1(w, h, start, attrs, heroIdx, goalCell, opt) {
  opt = opt || {};
  const cap = opt.cap || 300000;
  const n = start.length;
  const occ = new Int8Array(w * h);
  const startKey = keyOf(start);
  const isGoal = pos => pos[heroIdx] === goalCell;

  if (isGoal(start)) return { ok: true, steps: 0 };

  const seen = new Set([startKey]);
  let frontier = [start.slice()];
  let depth = 0;

  const pushOne = (pos, o, dx, dy) => pushOne1(pos, occ, attrs, o, dx, dy, w, h);

  while (frontier.length) {
    const next = [];
    depth++;
    for (const pos of frontier) {
      occ.fill(-1);
      for (let i = 0; i < n; i++) occ[pos[i]] = i;
      for (let o = 0; o < n; o++) {
        if (attrs[o] !== ATTR.normal) continue;           // 只有普通块能主动走
        for (const [dx, dy] of DIRS) {
          const c = pos[o];
          const x = c % w, y = (c / w) | 0;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const t = ny * w + nx;
          const hit = occ[t];
          let chain;
          if (hit === -1) chain = [o];
          else {
            chain = pushOne(pos, o, dx, dy);
            if (!chain || chain.length < 2) continue;     // 推不动；或只有自己（上面已处理）
          }
          const np = pos.slice();
          for (const pI of chain) np[pI] += dy * w + dx;
          const k = keyOf(np);
          if (seen.has(k)) continue;
          if (isGoal(np)) return { ok: true, steps: depth };
          seen.add(k);
          if (seen.size > cap) return { unknown: true, visited: seen.size };
          next.push(np);
        }
      }
    }
    frontier = next;
  }
  return { ok: false, exhausted: true, visited: seen.size };
}

/** 一关的完整临界性检查。spec = {w,h,cells,attrs,heroIdx,goalCell,minSteps,cap} */
function check(spec) {
  const { w, h, cells, attrs, heroIdx, goalCell } = spec;
  const minSteps = spec.minSteps || 1;
  const cap = spec.cap || 300000;
  const base = solve1(w, h, cells, attrs, heroIdx, goalCell, { cap });
  if (!base.ok) return { ok: false, why: 'base-unsolvable', base };
  if (base.unknown) return { ok: false, why: 'base-unknown' };
  if (base.steps < minSteps) return { ok: false, why: 'too-short', steps: base.steps };

  const detail = [];
  for (let i = 0; i < cells.length; i++) {
    const a = attrs[i];
    for (const b of UP[a]) {
      const at = attrs.slice(); at[i] = b;
      const r = solve1(w, h, cells, at, heroIdx, goalCell, { cap });
      if (r.unknown) return { ok: false, why: 'upgrade-unknown', i, b };
      if (!r.ok) return { ok: false, why: 'upgrade-unsolvable', i, b, r };
      if (r.steps >= base.steps) return { ok: false, why: 'upgrade-not-shorter', i, b, got: r.steps, base: base.steps };
      detail.push({ i, from: a, to: b, steps: r.steps });
    }
    for (const d of DOWN[a]) {
      const at = attrs.slice(); at[i] = d;
      const r = solve1(w, h, cells, at, heroIdx, goalCell, { cap });
      if (r.unknown) return { ok: false, why: 'downgrade-unknown', i, d };
      if (r.ok) return { ok: false, why: 'downgrade-solvable', i, d, got: r.steps };
      detail.push({ i, from: a, to: d, steps: null });
    }
  }
  return { ok: true, steps: base.steps, detail };
}

module.exports = { ATTR, NAMES, UP, DOWN, solve1, check, keyOf };

/* ── 通用版（任意形状的块）─────────────────────────────────────────
 * spec = { w, h, pieces: [{ cells: [[dx,dy],…], attr }], start: [[x,y],…], heroIdx, goalCell }
 * 规则与 solve1 / 引擎 chainShift 完全一致（含「一次被动被直接撞到会传力」这条新语义）。
 */
function solveG(w, h, pieces, start, heroIdx, goalCell, opt) {
  opt = opt || {};
  const cap = opt.cap || 300000;
  const n = pieces.length;
  const occ = new Int8Array(w * h);

  const keyOf = pos => {
    let k = '';
    for (let i = 0; i < n; i++) k += String.fromCharCode(pos[i][0] * 256 + pos[i][1]);   // 宽高 ≤ 256
    return k;
  };
  const fillOcc = pos => {
    occ.fill(-1);
    for (let i = 0; i < n; i++) {
      for (const [dx, dy] of pieces[i].cells) occ[(pos[i][1] + dy) * w + pos[i][0] + dx] = i;
    }
  };
  const isGoal = pos => {
    const [gx, gy] = [goalCell % w, (goalCell / w) | 0];
    return pos[heroIdx][0] === gx && pos[heroIdx][1] === gy;
  };

  function chainOf(pos, p, dx, dy) {
    const set = new Set([p]);
    const q = [p];
    while (q.length) {
      const pI = q.pop();
      for (const [cx, cy] of pieces[pI].cells) {
        const nx = pos[pI][0] + cx + dx, ny = pos[pI][1] + cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) return null;
        const o = occ[ny * w + nx];
        if (o === -1 || set.has(o)) continue;
        const a = pieces[o].attr;
        if (a === ATTR.lock) return null;
        if (a === ATTR.onceOnly && pI !== p) return null;   // 一次被动不能间接受力
        set.add(o); q.push(o);                              // 被直接撞到时照常传力
      }
    }
    for (const pI of set) {
      for (const [cx, cy] of pieces[pI].cells) {
        const nx = pos[pI][0] + cx + dx, ny = pos[pI][1] + cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) return null;
        const o = occ[ny * w + nx];
        if (o !== -1 && !set.has(o)) return null;
      }
    }
    return [...set];
  }

  const startPos = start.map(p => p.slice());
  if (isGoal(startPos)) return { ok: true, steps: 0 };
  const seen = new Set([keyOf(startPos)]);
  let frontier = [startPos], depth = 0;

  while (frontier.length) {
    const next = [];
    depth++;
    for (const pos of frontier) {
      fillOcc(pos);
      for (let p = 0; p < n; p++) {
        if (pieces[p].attr !== ATTR.normal) continue;
        for (const [dx, dy] of DIRS) {
          // 先看目标格是否有东西；没有就单块移动
          let blocked = false;
          for (const [cx, cy] of pieces[p].cells) {
            const nx = pos[p][0] + cx + dx, ny = pos[p][1] + cy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) { blocked = 'oob'; break; }
            const o = occ[ny * w + nx];
            if (o !== -1 && o !== p) { blocked = true; break; }
          }
          let chain;
          if (blocked === 'oob') continue;
          if (!blocked) chain = [p];
          else {
            chain = chainOf(pos, p, dx, dy);
            if (!chain || chain.length < 2) continue;
          }
          const np = pos.map(q => q.slice());
          for (const pI of chain) { np[pI][0] += dx; np[pI][1] += dy; }
          const k = keyOf(np);
          if (seen.has(k)) continue;
          if (isGoal(np)) return { ok: true, steps: depth };
          seen.add(k);
          if (seen.size > cap) return { unknown: true, visited: seen.size };
          next.push(np);
        }
      }
    }
    frontier = next;
  }
  return { ok: false, exhausted: true, visited: seen.size };
}

module.exports.solveG = solveG;

/* ── 带路径的 1×1 求解：除了最短步数，还给出「手数」（发起块换了多少次）──
 * v3 难度里 planning/choice 都吃手数，所以搜索「更难关」时必须能拿到它。
 */
function solvePath(w, h, start, attrs, heroIdx, goalCell, opt) {
  opt = opt || {};
  const cap = opt.cap || 300000;
  const n = start.length;
  const occ = new Int8Array(w * h);
  const enc = pos => { let k = ''; for (let i = 0; i < n; i++) k += String.fromCharCode(pos[i]); return k; };
  const isGoal = pos => pos[heroIdx] === goalCell;
  if (isGoal(start)) return { ok: true, steps: 0, hands: 0, by: [] };

  const states = [start.slice()];
  const parent = [-1], movBy = [-1], movD = [null];
  const seen = new Map([[enc(start), 0]]);
  for (let head = 0; head < states.length; head++) {
    const pos = states[head];
    occ.fill(-1);
    for (let i = 0; i < n; i++) occ[pos[i]] = i;
    for (let o = 0; o < n; o++) {
      if (attrs[o] !== ATTR.normal) continue;
      for (const [dx, dy] of DIRS) {
        const c = pos[o], x = c % w, y = (c / w) | 0;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const hit = occ[ny * w + nx];
        let chain;
        if (hit === -1) chain = [o];
        else {
          chain = pushOne1(pos, occ, attrs, o, dx, dy, w, h);
          if (!chain || chain.length < 2) continue;
        }
        const np = pos.slice();
        for (const pI of chain) np[pI] += dy * w + dx;
        const k = enc(np);
        if (seen.has(k)) continue;
        const id = states.length;
        seen.set(k, id);
        states.push(np); parent.push(head); movBy.push(o); movD.push([dx, dy]);
        if (isGoal(np)) {
          const seq = [], mv = [];
          for (let cur = id; cur > 0; cur = parent[cur]) { seq.push(movBy[cur]); mv.push(movD[cur]); }
          seq.reverse(); mv.reverse();
          let hands = 0, last = -1;
          for (const b of seq) { if (b !== last) { hands++; last = b; } }
          return { ok: true, steps: seq.length, hands, by: seq, mv };
        }
        if (states.length > cap) return { unknown: true, visited: states.length };
      }
    }
  }
  return { ok: false, exhausted: true, visited: states.length };
}

module.exports.solvePath = solvePath;
