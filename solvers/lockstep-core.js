/* 单孔连环求解引擎（window.Lockstep）——由 solvers/lockstep.js 调用，不自己注册求解器。
 *
 * 闭环生成三循环，不依赖打乱记录。只吃「恰好 1 个空位」的密铺盘。 */
(function (global, K) {
  'use strict';

  const reverse = a => a.slice().reverse();
  const inverseWord = a => reverse(a).map(g => g ^ 1);
  const identity = n => Array.from({ length: n }, (_, i) => i);
  const fail = reason => ({ ok: false, reason });
  const cache = new Map();

  function compile(cells, neighbors, root) {
    const vertices = [root], tree = new Map([[root, null]]);
    for (const c of vertices) for (const v of neighbors(c)) if (!tree.has(v)) {
      tree.set(v, c);
      vertices.push(v);
    }
    const n = vertices.length;
    const id = new Map(vertices.map((c, i) => [c, i]));
    const toRoot = vertices.map(c => {
      const out = [];
      for (; c !== null; c = tree.get(c)) out.push(id.get(c));
      return out;
    });
    const loops = [];
    function addLoop(seq) {
      for (const path of [seq, reverse(seq)]) {
        const slots = identity(n);
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i];
          [slots[a], slots[b]] = [slots[b], slots[a]];
        }
        const perm = new Int16Array(n);
        slots.forEach((j, i) => { perm[j] = i; });
        loops.push({ path, perm });
      }
    }

    // 05 的四条股道两两组成环。两对无共同股道的环共享一个非孔格，
    // 它们的交换子正好给出三循环。03/04 用生成树的基本闭环。
    const junctions = cells.filter(c => neighbors(c).length > 2);
    if (junctions.length === 2 && neighbors(root).length === 4 &&
        cells.every(c => neighbors(c).length === 2 || neighbors(c).length === 4)) {
      const other = junctions.find(c => c !== root);
      const tracks = [];
      for (const first of neighbors(root)) {
        const path = [root, first];
        while (path[path.length - 1] !== other) {
          const next = neighbors(path[path.length - 1]).find(c => c !== path[path.length - 2]);
          if (next == null || path.includes(next)) return null;
          path.push(next);
        }
        tracks.push(path.map(c => id.get(c)));
      }
      for (let i = 0; i < tracks.length; i++) for (let j = i + 1; j < tracks.length; j++) {
        addLoop(tracks[i].concat(reverse(tracks[j]).slice(1)));
      }
    } else {
      for (const u of vertices) for (const v of neighbors(u)) {
        if (u < v && tree.get(u) !== v && tree.get(v) !== u) {
          addLoop(reverse(toRoot[id.get(u)]).concat(toRoot[id.get(v)]));
        }
      }
    }
    if (!loops.length || loops.length > 24) return null;

    // 在有序三元组上搜索共轭，而不是搜索棋盘排列。全覆盖是完备性证书：
    // 任意偶排列均可用三循环生成，奇排列则不可能由二分网格上的闭环产生。
    const code = (a, b, c) => (a * n + b) * n + c;
    const parent = new Int16Array(n ** 3).fill(-1);
    const seeds = [], queue = [];
    function seed(word) {
      const perm = identity(n);
      for (const g of word) for (let i = 1; i < n; i++) perm[i] = loops[g].perm[perm[i]];
      const changed = perm.flatMap((j, i) => i !== j ? [i] : []);
      if (changed.length !== 3) return;
      const a = changed[0], b = perm[a], c = perm[b];
      for (const k of [code(a, b, c), code(b, c, a), code(c, a, b)]) if (parent[k] === -1) {
        parent[k] = -2 - seeds.length;
        seeds.push(word);
        queue.push(k);
      }
    }
    for (let i = 0; i < loops.length; i++) for (let j = 0; j < loops.length; j++) {
      if (i === j || i === (j ^ 1)) continue;
      seed([i, j, i ^ 1, j ^ 1]);
      for (let k = 0; k < loops.length; k++) if (k !== i && k !== (i ^ 1) && k !== j && k !== (j ^ 1)) {
        seed([i, k, j, k ^ 1, i ^ 1, k, j ^ 1, k ^ 1]);
      }
    }
    for (const key of queue) {
      const a = Math.floor(key / (n * n)), b = Math.floor(key / n) % n, c = key % n;
      for (let g = 0; g < loops.length; g++) {
        const p = loops[g].perm, next = code(p[a], p[b], p[c]);
        if (parent[next] === -1) {
          parent[next] = g;
          queue.push(next);
        }
      }
    }
    if (queue.length !== (n - 1) * (n - 2) * (n - 3)) return null;
    return { cells: vertices, toRoot, id, loops, code, parent, seeds, triples: queue.length };
  }

  /** 输入为 K.parse 的结果、当前局面、关卡目标。不更改传入对象。 */
  function solve(level, state, goals) {
    if (!level || !level.plainScramble || !Array.isArray(level.pieces)) return fail('unsupported');
    const { w, h } = level;
    if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w * h > 4096) return fail('unsupported');
    if (!Array.isArray(state) || state.length !== level.pieces.length) return fail('invalid-state');
    const inBoard = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < w && y >= 0 && y < h;
    const board = new Int32Array(w * h).fill(-1);
    const walls = new Uint8Array(w * h), movables = [];
    for (let i = 0; i < state.length; i++) {
      const p = state[i], lock = level.pieces[i].lock;
      if (!p || !Number.isInteger(p.x) || !Number.isInteger(p.y) || !Number.isInteger(p.ori) || p.ori < 0 || p.ori > 3) return fail('invalid-state');
      for (const [x, y] of K.pieceCells(level, state, i)) {
        const c = y * w + x;
        if (!inBoard(x, y) || board[c] !== -1) return fail('invalid-state');
        board[c] = i;
        if (lock) walls[c] = 1;
        else movables.push(c);
      }
    }
    if (movables.length < 3 || movables.length > 79) return fail('unsupported');
    const neighbors = c => K.DIRS4.flatMap(([dx, dy]) => {
      const x = c % w + dx, y = Math.floor(c / w) + dy;
      return inBoard(x, y) && !walls[y * w + x] ? [y * w + x] : [];
    });
    const cells = [movables[0]], seen = new Set(cells);
    for (const c of cells) for (const v of neighbors(c)) if (!seen.has(v)) {
      seen.add(v);
      cells.push(v);
    }
    if (cells.length !== movables.length + 1 || movables.some(c => !seen.has(c))) return fail('unsupported');
    cells.sort((a, b) => a - b);
    const root = cells.find(c => neighbors(c).length >= 3);
    if (root == null) return fail('unsupported');

    const groups = [], used = new Set(), goalCells = new Set();
    for (const goal of Array.isArray(goals) ? goals : [goals]) {
      // goalNorm 会忽略不存在的块并把 need 归一为 any/all；先把不支持的写法拒绝掉。
      if (!goal || goal.empty || goal.bottom) return fail('unsupported-goals');
      const refs = Array.isArray(goal.pieces) ? goal.pieces : [goal.piece];
      if (!refs.length || refs.some(ref => (typeof ref !== 'string' && !Number.isInteger(ref)) || K.pieceIdx(level, ref) < 0)) return fail('unsupported-goals');
      const rawSpots = Array.isArray(goal.spots) ? goal.spots : [goal.cells];
      if (rawSpots.some(spot => !Array.isArray(spot) || spot.length !== 1 || !Array.isArray(spot[0]) || !inBoard(...spot[0]))) return fail('unsupported-goals');
      const g = K.goalNorm(level, goal);
      if (!g || g.kind !== 'place' || g.pieces.length !== refs.length || g.need !== g.pieces.length || g.pieces.length !== g.spots.length) return fail('unsupported-goals');
      const dest = g.spots.map(([[x, y]]) => y * w + x);
      for (const c of dest) {
        if (!seen.has(c) || goalCells.has(c)) return fail('unsupported-goals');
        goalCells.add(c);
      }
      for (const i of g.pieces) {
        if (level.pieces[i].lock || used.has(i)) return fail('unsupported-goals');
        used.add(i);
      }
      groups.push({ pieces: g.pieces, dest });
    }
    if (used.size !== movables.length) return fail('unsupported-goals');
    if (K.isGoal(level, state, goals)) return { ok: true, moves: [], steps: 0, hands: 0, optimal: false };

    const key = w + 'x' + h + ':' + cells.join(',');
    if (!cache.has(key)) {
      if (cache.size === 4) cache.delete(cache.keys().next().value);
      cache.set(key, compile(cells, neighbors, root));
    }
    const graph = cache.get(key);
    if (!graph) return fail('unsupported');
    const { cells: vertices, id, toRoot, loops, code, parent, seeds, triples } = graph;
    const n = vertices.length, slots = vertices.map(c => board[c]);
    const goalHole = cells.find(c => !goalCells.has(c));
    const fromTarget = toRoot[id.get(goalHole)];
    const targetDestination = identity(n);
    for (let j = 1; j < fromTarget.length; j++) targetDestination[fromTarget[j]] = fromTarget[j - 1];
    const target = new Int32Array(n).fill(-1), moves = [];
    let hole = slots.indexOf(-1), run = null;
    function walk(path) {
      for (let k = 1; k < path.length; k++) {
        const from = path[k], piece = slots[from], u = vertices[hole], v = vertices[from];
        const dx = u % w - v % w, dy = Math.floor(u / w) - Math.floor(v / w);
        // 连续同向的孔位交换等价于引擎的一次直线推链。
        if (!run || run.dx !== dx || run.dy !== dy) {
          run = { i: piece, t: 'm', dx, dy };
          moves.push(run);
        } else if (run.t === 'm') {
          run.chain = [piece, run.i];
          run.i = piece;
          run.t = 'p';
        } else {
          run.i = piece;
          run.chain.unshift(piece);
        }
        slots[hole] = piece;
        slots[from] = -1;
        hole = from;
      }
    }

    // 把起点孔与目标孔都归一到根。目标组先保留已经落在同组格中的棋子。
    walk(toRoot[hole]);
    for (const group of groups) {
      const remain = new Set(group.pieces), waiting = [];
      group.dest = group.dest.map(c => targetDestination[id.get(c)]);
      for (const c of group.dest) {
        if (remain.delete(slots[c])) target[c] = slots[c];
        else waiting.push(c);
      }
      [...remain].forEach((p, i) => { target[waiting[i]] = p; });
    }
    const slotOf = new Map(slots.map((p, i) => [p, i]));
    const ranks = Array.from(target.slice(1), p => slotOf.get(p));
    let odd = false;
    for (let i = 0; i < ranks.length; i++) for (let j = i + 1; j < ranks.length; j++) if (ranks[i] > ranks[j]) odd = !odd;
    if (odd) {
      const group = groups.find(g => g.dest.length > 1);
      if (!group) return { ...fail('unsolvable'), certificate: 'parity' };
      const [a, b] = group.dest;
      [target[a], target[b]] = [target[b], target[a]];
    }

    function cycle(a, b, c) {
      const word = [];
      let q = code(a, b, c);
      while (parent[q] >= 0) {
        const g = parent[q] ^ 1, p = loops[g].perm;
        word.push(g);
        [a, b, c] = [p[a], p[b], p[c]];
        q = code(a, b, c);
      }
      for (const g of word.concat(seeds[-2 - parent[q]], inverseWord(word))) walk(loops[g].path);
    }
    for (let p = 1; p < n; p++) if (slots[p] !== target[p]) {
      const q = slots.indexOf(target[p]);
      let r = target.indexOf(slots[p]);
      // p、q 构成对换时，借用另一个未就位点；偶排列不会只剩一对。
      if (r === q) for (r = p + 1; r < n && (r === q || slots[r] === target[r]); r++);
      if (q <= p || r <= p || r === n) throw Error('三循环分解异常');
      cycle(q, p, r);
      if (slots[p] !== target[p]) throw Error('三循环作用方向异常');
    }
    walk(reverse(fromTarget));
    return { ok: true, moves, steps: moves.length, hands: K.mergeMoves(moves).length, optimal: false, triples };
  }

  const api = { solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Lockstep = api;
})(typeof window !== 'undefined' ? window : globalThis,
   // 本文件在 solvers/ 下：node 里要往上找到仓库根的内核
   typeof module !== 'undefined' && module.exports ? require('../sofa-klotski.js') : window.Klotski);
