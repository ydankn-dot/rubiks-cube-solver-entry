// solver.ts — a Rubik's Cube solver built from scratch for this competition.
// Herbert Kociemba's two-phase algorithm, implemented here from the algorithm's
// published description: phase 1 reaches the subgroup G1 (all corners and edges
// oriented, middle-slice edges in the middle slice) and phase 2 solves inside G1.
// Search is iterative-deepening (shortest total length first) with a deterministic
// node budget — no clock, no network, no randomness — so two runs agree byte for
// byte. Plain JavaScript in a .ts file (Node 22 type-strips; no TS-only syntax).
//
// The cube model below (facelet order, the six face turns) is the competition's
// own input specification, as the kit's cube definition states it.

export const FACES = 'URFDLB';
const OPP = [3, 4, 5, 0, 1, 2]; // opposite face of U R F D L B

// The six face turns as cubie permutations and orientation changes.
const BASIC_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const BASIC_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const BASIC_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const BASIC_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

// Facelet positions of each corner and edge (Kociemba's 54-letter order).
const _f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [_f('U', 9), _f('R', 1), _f('F', 3)], [_f('U', 7), _f('F', 1), _f('L', 3)],
  [_f('U', 1), _f('L', 1), _f('B', 3)], [_f('U', 3), _f('B', 1), _f('R', 3)],
  [_f('D', 3), _f('F', 9), _f('R', 7)], [_f('D', 1), _f('L', 9), _f('F', 7)],
  [_f('D', 7), _f('B', 9), _f('L', 7)], [_f('D', 9), _f('R', 9), _f('B', 7)],
];
const EDGE_FACELET = [
  [_f('U', 6), _f('R', 2)], [_f('U', 8), _f('F', 2)], [_f('U', 4), _f('L', 2)], [_f('U', 2), _f('B', 2)],
  [_f('D', 6), _f('R', 8)], [_f('D', 2), _f('F', 8)], [_f('D', 4), _f('L', 8)], [_f('D', 8), _f('B', 8)],
  [_f('F', 6), _f('R', 4)], [_f('F', 4), _f('L', 6)], [_f('B', 6), _f('L', 4)], [_f('B', 4), _f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// ---- cubie cube: cp/co (8 corners), ep/eo (12 edges) ----
// A cube is four plain arrays; moves multiply on the right, as the kit defines.
export function solvedCube() {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

export function applyFaceTurn(c, face) {
  const p = BASIC_CP[face], o = BASIC_CO[face], q = BASIC_EP[face], r = BASIC_EO[face];
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[i] = c.cp[p[i]]; co[i] = (c.co[p[i]] + o[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = c.ep[q[i]]; eo[i] = (c.eo[q[i]] + r[i]) % 2; }
  c.cp = cp; c.co = co; c.ep = ep; c.eo = eo;
  return c;
}

// Move number m = face * 3 + power (0 quarter, 1 half, 2 counter-quarter).
export function applyMove(c, m) {
  const face = (m / 3) | 0;
  const times = (m % 3) + 1;
  for (let k = 0; k < times; k++) applyFaceTurn(c, face);
  return c;
}

export function applyMoves(c, moves) {
  for (const m of moves) applyMove(c, m);
  return c;
}

export function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

export function toFacelets(c) {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}

// The cube a facelet string names, or null when it names none a cube can be in.
export function fromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedCube();
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (toFacelets(c) !== s) return null;
  return c;
}

export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// ---- coordinates ----
// Phase 1: twist (corner orientation, 3^7), flip (edge orientation, 2^11),
// slice (positions of the four middle-slice edges, C(12,4)).
// Phase 2 (inside G1): cp (corner permutation, 8!), ep (UD-edge permutation, 8!),
// sp (middle-slice edge permutation, 4!).

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
// Binomial coefficients C[n][k] for n <= 12.
const C = [];
for (let n = 0; n <= 12; n++) {
  C.push(new Array(13).fill(0));
  C[n][0] = 1;
  for (let k = 1; k <= n; k++) C[n][k] = C[n - 1][k - 1] + C[n - 1][k];
}

function twistOf(co) {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + co[i];
  return t;
}
function twistToCo(t) {
  const co = new Array(8).fill(0);
  let s = 0;
  for (let i = 6; i >= 0; i--) { co[i] = t % 3; s += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (s % 3)) % 3;
  return co;
}
function flipOf(eo) {
  let f = 0;
  for (let i = 0; i < 11; i++) f = (f << 1) | eo[i];
  return f;
}
function flipToEo(f) {
  const eo = new Array(12).fill(0);
  let s = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = f & 1; s += eo[i]; f >>= 1; }
  eo[11] = s % 2;
  return eo;
}
function sliceOf(ep) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) pos.push(i);
  const raw = C[pos[0]][1] + C[pos[1]][2] + C[pos[2]][3] + C[pos[3]][4];
  return 494 - raw; // solved (E edges at 8,9,10,11) maps to 0
}
function sliceToEp(sl) {
  let rem = 494 - sl;
  const pos = [0, 0, 0, 0];
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (C[p + 1][k] <= rem) p++;
    pos[k - 1] = p;
    rem -= C[p][k];
  }
  const ep = new Array(12);
  let u = 0;
  for (let i = 0; i < 12; i++) {
    const at = pos.indexOf(i);
    ep[i] = at >= 0 ? 8 + at : u++;
  }
  return ep;
}
function permToIndex(p) {
  let idx = 0;
  for (let i = 0; i < p.length - 1; i++) {
    let c = 0;
    for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) c++;
    idx += c * FACT[p.length - 1 - i];
  }
  return idx;
}
function indexToPerm(idx, n) {
  const p = new Array(n);
  const used = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    let c = (idx / f) | 0;
    idx -= c * f;
    let k = -1;
    for (let j = 0; j < n; j++) {
      if (!used[j]) { if (c === 0) { k = j; break; } c--; }
    }
    p[i] = k;
    used[k] = true;
  }
  return p;
}
function cpOf(cp) { return permToIndex(cp); }
function epOf(ep) { return permToIndex(ep.slice(0, 8)); } // UD edges, valid in G1
function spOf(ep) { return permToIndex(ep.slice(8).map((v) => v - 8)); } // E edges, valid in G1

// ---- move tables, built once from representative cubes ----
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16]; // U U2 U' D D2 D' R2 F2 L2 B2
let TWIST_MOVE, FLIP_MOVE, SLICE_MOVE; // [coord * 18 + move]
let CP_MOVE, EP_MOVE, SP_MOVE; // [coord * 10 + phase-2 move index]
let FLIP_SLICE_PRUN, TWIST_SLICE_PRUN; // combined phase-1 pruning tables
let CP_PRUN, EP_PRUN, SP_PRUN; // phase-2 pruning tables
let CP_SP_PRUN, EP_SP_PRUN; // combined phase-2 pruning tables

function buildMoveTables() {
  TWIST_MOVE = new Uint16Array(2187 * 18);
  FLIP_MOVE = new Uint16Array(2048 * 18);
  SLICE_MOVE = new Uint16Array(495 * 18);
  for (let t = 0; t < 2187; t++) {
    for (let m = 0; m < 18; m++) {
      const c = solvedCube();
      c.co = twistToCo(t);
      applyMove(c, m);
      TWIST_MOVE[t * 18 + m] = twistOf(c.co);
    }
  }
  for (let f = 0; f < 2048; f++) {
    for (let m = 0; m < 18; m++) {
      const c = solvedCube();
      c.eo = flipToEo(f);
      applyMove(c, m);
      FLIP_MOVE[f * 18 + m] = flipOf(c.eo);
    }
  }
  for (let s = 0; s < 495; s++) {
    for (let m = 0; m < 18; m++) {
      const c = solvedCube();
      c.ep = sliceToEp(s);
      applyMove(c, m);
      SLICE_MOVE[s * 18 + m] = sliceOf(c.ep);
    }
  }
  CP_MOVE = new Uint16Array(40320 * 10);
  EP_MOVE = new Uint16Array(40320 * 10);
  SP_MOVE = new Uint16Array(24 * 10);
  for (let i = 0; i < 40320; i++) {
    for (let g = 0; g < 10; g++) {
      const c = solvedCube();
      c.cp = indexToPerm(i, 8);
      applyMove(c, P2_MOVES[g]);
      CP_MOVE[i * 10 + g] = cpOf(c.cp);
    }
  }
  for (let i = 0; i < 40320; i++) {
    for (let g = 0; g < 10; g++) {
      const c = solvedCube();
      c.ep = indexToPerm(i, 8).concat([8, 9, 10, 11]);
      applyMove(c, P2_MOVES[g]);
      EP_MOVE[i * 10 + g] = epOf(c.ep);
    }
  }
  for (let i = 0; i < 24; i++) {
    for (let g = 0; g < 10; g++) {
      const c = solvedCube();
      c.ep = [0, 1, 2, 3, 4, 5, 6, 7].concat(indexToPerm(i, 4).map((v) => v + 8));
      applyMove(c, P2_MOVES[g]);
      SP_MOVE[i * 10 + g] = spOf(c.ep);
    }
  }
}

// Breadth-first depths from the solved coordinate. `moveOf` maps (coord, move)
// to the next coord; `moves` is the move count (table stride).
function bfsPrune(size, moveCount, moveOf) {
  const prun = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  prun[0] = 0;
  queue[0] = 0;
  let head = 0, tail = 1;
  while (head < tail) {
    const s = queue[head++];
    const d = prun[s];
    for (let m = 0; m < moveCount; m++) {
      const ns = moveOf(s, m);
      if (prun[ns] < 0) { prun[ns] = d + 1; queue[tail++] = ns; }
    }
  }
  return prun;
}

// Joint depths of two coordinates that move together (a pair table).
function bfsPair(n1, n2, moveCount, move1, move2) {
  const size = n1 * n2;
  const prun = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  prun[0] = 0;
  queue[0] = 0;
  let head = 0, tail = 1;
  while (head < tail) {
    const s = queue[head++];
    const d = prun[s];
    const a = (s / n2) | 0, b = s % n2;
    for (let m = 0; m < moveCount; m++) {
      const ns = move1[a * moveCount + m] * n2 + move2[b * moveCount + m];
      if (prun[ns] < 0) { prun[ns] = d + 1; queue[tail++] = ns; }
    }
  }
  return prun;
}

function buildPruneTables() {
  // Joint (orientation, slice) depths prune phase 1 far better than the three
  // separate tables: each already bounds the depth to orient and slice jointly.
  FLIP_SLICE_PRUN = bfsPair(2048, 495, 18, FLIP_MOVE, SLICE_MOVE);
  TWIST_SLICE_PRUN = bfsPair(2187, 495, 18, TWIST_MOVE, SLICE_MOVE);
  CP_PRUN = bfsPrune(40320, 10, (s, g) => CP_MOVE[s * 10 + g]);
  EP_PRUN = bfsPrune(40320, 10, (s, g) => EP_MOVE[s * 10 + g]);
  SP_PRUN = bfsPrune(24, 10, (s, g) => SP_MOVE[s * 10 + g]);
  // Joint (permutation, slice) depths prune phase 2 the same way.
  CP_SP_PRUN = bfsPair(40320, 24, 10, CP_MOVE, SP_MOVE);
  EP_SP_PRUN = bfsPair(40320, 24, 10, EP_MOVE, SP_MOVE);
}

let TABLES_READY = false;
export function initTables() {
  if (TABLES_READY) return;
  buildMoveTables();
  buildPruneTables();
  TABLES_READY = true;
}

function h1Of(tw, fl, sl) {
  const a = FLIP_SLICE_PRUN[fl * 495 + sl];
  const b = TWIST_SLICE_PRUN[tw * 495 + sl];
  const x = a < 0 ? 0 : a, y = b < 0 ? 0 : b;
  return x > y ? x : y;
}
function h2Of(cp, ep, sp) {
  const a = CP_SP_PRUN[cp * 24 + sp];
  const b = EP_SP_PRUN[ep * 24 + sp];
  const x = a < 0 ? 0 : a, y = b < 0 ? 0 : b;
  return x > y ? x : y;
}

// ---- search ----
// Node-count budget only (never the clock), so two runs agree exactly.
// Move pruning: never the same face twice in a row, and never face X, its
// opposite, face X again (opposite faces commute, so X Y X shortens to Y plus
// at most one X move). Both preserve at least one shortest solution.

let NODES = 0;
let NODE_LIMIT = 0;
let BUDGET_OUT = false;
let SOL_MOVES = null;
let SOL_LEN = 0;
let FOUND_D2 = 0;
let G1_VISITS = 0;
let D2_CALLS = 0;
let D2_NODES = 0;
const PATH1 = new Int8Array(24);
const PATH2 = new Int8Array(24);
let INIT = null; // the scrambled cube, for replaying a phase-1 path to G1 coords

function replayCoords(d) {
  const c = { cp: INIT.cp.slice(), co: INIT.co.slice(), ep: INIT.ep.slice(), eo: INIT.eo.slice() };
  for (let i = 0; i < d; i++) applyMove(c, PATH1[i]);
  return [cpOf(c.cp), epOf(c.ep), spOf(c.ep)];
}

function dfs2(cp, ep, sp, d, maxD, prevF, prevPrevF) {
  if (BUDGET_OUT) return false;
  if (++NODES > NODE_LIMIT) { BUDGET_OUT = true; return false; }
  if (cp === 0 && ep === 0 && sp === 0) { FOUND_D2 = d; return true; }
  if (d === maxD) return false;
  const a = CP_SP_PRUN[cp * 24 + sp];
  const b = EP_SP_PRUN[ep * 24 + sp];
  const h = (a < 0 ? 0 : a) > (b < 0 ? 0 : b) ? (a < 0 ? 0 : a) : (b < 0 ? 0 : b);
  if (d + h > maxD) return false;
  for (let gi = 0; gi < 10; gi++) {
    const m = P2_MOVES[gi];
    const f = (m / 3) | 0;
    if (f === prevF) continue;
    if (f === prevPrevF && OPP[f] === prevF) continue;
    const cp2 = CP_MOVE[cp * 10 + gi];
    const ep2 = EP_MOVE[ep * 10 + gi];
    const sp2 = SP_MOVE[sp * 10 + gi];
    PATH2[d] = m;
    if (dfs2(cp2, ep2, sp2, d + 1, maxD, f, prevF)) return true;
    if (BUDGET_OUT) return false;
  }
  return false;
}

// Phase-1 search to exactly depth d1, trying phase 2 only at the leaves:
// a solution whose phase-1 part is shorter is found by the iteration with
// that smaller d1, so nothing is lost, and the tight bound d + h1 > d1 keeps
// the tree small (at depth d only moves that can still reach G1 within
// d1 - d survive).
function dfs1d(tw, fl, sl, d, d1, rem2, prevF, prevPrevF) {
  if (BUDGET_OUT) return false;
  if (++NODES > NODE_LIMIT) { BUDGET_OUT = true; return false; }
  if (d === d1) {
    if (tw === 0 && fl === 0 && sl === 0) {
      G1_VISITS++;
      const [cp, ep, sp] = replayCoords(d);
      const h2 = h2Of(cp, ep, sp);
      // Phase 2 as its own iterative deepening: try the lower bound first,
      // where the pruning is tightest, and only then allow longer finishes.
      // A single dive to the full remaining depth explodes (measured: one
      // leaf burned 5M nodes), while the bound-first attempts stay small.
      for (let lim = h2; lim <= rem2; lim++) {
        const before = NODES;
        FOUND_D2 = 0;
        const ok2 = dfs2(cp, ep, sp, 0, lim, -1, -1);
        D2_CALLS++;
        D2_NODES += NODES - before;
        if (ok2) {
          SOL_MOVES = Array.from(PATH1.slice(0, d)).concat(Array.from(PATH2.slice(0, FOUND_D2)));
          SOL_LEN = d + FOUND_D2;
          return true;
        }
        if (BUDGET_OUT) return false;
      }
    }
    return false;
  }
  if (d + h1Of(tw, fl, sl) > d1) return false;
  for (let m = 0; m < 18; m++) {
    const f = (m / 3) | 0;
    if (f === prevF) continue;
    if (f === prevPrevF && OPP[f] === prevF) continue;
    const tw2 = TWIST_MOVE[tw * 18 + m];
    const fl2 = FLIP_MOVE[fl * 18 + m];
    const sl2 = SLICE_MOVE[sl * 18 + m];
    PATH1[d] = m;
    if (dfs1d(tw2, fl2, sl2, d + 1, d1, rem2, f, prevF)) return true;
    if (BUDGET_OUT) return false;
  }
  return false;
}

// One total length L: every phase-1 depth d1 in turn, phase 2 filling the
// rest. A solution found here has length at most L (usually exactly L, since
// a shorter one would have been found by the caller's earlier round at that
// smaller length). Returns { moves, spent, budgetOut, proven } — proven
// means no solution of length at most L exists (within two-phase search).
// d1Max caps the phase-1 depths tried: a solution of length L with phase 1
// deeper than d1Max is missed, so callers only cap it where a deeper phase 1
// would leave phase 2 too short to matter.
function searchAtLength(tw, fl, sl, L, nodeLimit, d1Max) {
  let spent = 0;
  const d1lb = h1Of(tw, fl, sl);
  const d1hi = d1Max !== undefined ? Math.min(d1Max, L) : L;
  for (let d1 = d1lb; d1 <= d1hi; d1++) {
    const rem = nodeLimit - spent;
    if (rem <= 0) return { moves: null, spent, budgetOut: true, proven: false };
    NODES = 0; NODE_LIMIT = rem; BUDGET_OUT = false; SOL_MOVES = null;
    dfs1d(tw, fl, sl, 0, d1, L - d1, -1, -1);
    spent += NODES;
    if (SOL_MOVES) return { moves: SOL_MOVES, spent, budgetOut: false, proven: false };
    if (BUDGET_OUT) return { moves: null, spent, budgetOut: true, proven: false };
  }
  return { moves: null, spent, budgetOut: false, proven: true };
}

// First solution with length at most maxL: try 21 first — a solution there is
// near-certain for a random cube and quick to find (measured: under 2M nodes
// on the practice set) — and fall back to the full search at maxL, which
// covers cubes whose optimum is 22. Never proves anything about shorter
// lengths; that is the improvement pass's job. Returns { moves, spent,
// budgetOut }.
function searchFirst(tw, fl, sl, maxL, nodeLimit) {
  let spent = 0;
  if (maxL >= 21) {
    const r = searchAtLength(tw, fl, sl, 21, Math.min(nodeLimit, 4000000), 13);
    spent += r.spent;
    if (r.moves) return { moves: r.moves, spent, budgetOut: false };
    if (r.budgetOut && spent >= nodeLimit) return { moves: null, spent, budgetOut: true };
  }
  const r = searchAtLength(tw, fl, sl, maxL, nodeLimit - spent);
  spent += r.spent;
  return { moves: r.moves, spent, budgetOut: r.budgetOut };
}

// Solve one cube. First a quick dive for any solution (at most 22 moves),
// then the remaining budget hunts for the shortest solution under that length.
// Returns { moves (array of move numbers) or null, spent }.
export function solveOne(facelets, nodeBudget, improve = true) {
  const cube = fromFacelets(facelets.trim());
  if (cube === null) return { moves: null, spent: 0, error: 'cube.txt names no cube' };
  INIT = cube;
  const tw = twistOf(cube.co), fl = flipOf(cube.eo), sl = sliceOf(cube.ep);
  let spent = 0;
  let best = null;
  const r = searchFirst(tw, fl, sl, 22, nodeBudget);
  spent += r.spent;
  if (r.moves) best = r.moves;
  if (!best) return { moves: null, spent };
  // Improve one length at a time: a round at best.length - 1 either finds a
  // shorter solution (then try again from the new length) or proves none
  // shorter exists, or runs out of budget. Rounds from the top down, never
  // from the phase-1 lower bound up — proving no solution at tiny lengths is
  // pure waste once a solution is in hand.
  if (improve) {
    while (best.length > 14 && spent < nodeBudget) {
      const s = searchAtLength(tw, fl, sl, best.length - 1, nodeBudget - spent);
      spent += s.spent;
      if (s.moves) best = s.moves;
      else break;
    }
  }
  // Self-check: the answer must solve the cube, or it is worth nothing.
  const check = { cp: cube.cp.slice(), co: cube.co.slice(), ep: cube.ep.slice(), eo: cube.eo.slice() };
  applyMoves(check, best);
  if (!isSolved(check)) return { moves: null, spent, error: 'internal: solution does not solve the cube' };
  return { moves: best, spent };
}

// Solve a whole set within one node budget. Pass 1 finds a solution for every
// cube; pass 2 spends what is left shortening the longest solutions first.
// Returns [{ id, moves }] in the input order.
export function solveAll(items, totalBudget) {
  initTables();
  const results = items.map((it) => ({ id: it.id, moves: null, spent: 0 }));
  let spent = 0;
  for (let i = 0; i < items.length; i++) {
    const cap = Math.min(10000000, Math.max(0, totalBudget - spent));
    const r = solveOne(items[i].facelets, cap, false);
    results[i].moves = r.moves;
    results[i].spent = r.spent;
    spent += r.spent;
    if (!r.moves) return { results, spent, ok: false };
  }
  // Improvement pass, longest solutions first, fair shares with rollover.
  const order = results.map((_, i) => i).sort((a, b) => results[b].moves.length - results[a].moves.length);
  for (let k = 0; k < order.length; k++) {
    if (spent >= totalBudget) break;
    const i = order[k];
    const share = Math.floor((totalBudget - spent) / (order.length - k));
    if (share <= 0) break;
    if (results[i].moves.length <= 14) continue;
    const cube = fromFacelets(items[i].facelets.trim());
    INIT = cube;
    const tw = twistOf(cube.co), fl = flipOf(cube.eo), sl = sliceOf(cube.ep);
    let cur = results[i].moves.length;
    let shareLeft = share;
    while (cur > 14 && shareLeft > 0) {
      const s = searchAtLength(tw, fl, sl, cur - 1, shareLeft);
      spent += s.spent;
      shareLeft -= s.spent;
      if (s.moves) {
        const check = { cp: cube.cp.slice(), co: cube.co.slice(), ep: cube.ep.slice(), eo: cube.eo.slice() };
        applyMoves(check, s.moves);
        if (isSolved(check)) { results[i].moves = s.moves; cur = s.moves.length; continue; }
      }
      break;
    }
  }
  return { results, spent, ok: results.every((r) => r.moves !== null) };
}

// ---- test hooks (not used by main.ts) ----
export function getTables() {
  initTables();
  return { TWIST_MOVE, FLIP_MOVE, SLICE_MOVE, CP_MOVE, EP_MOVE, SP_MOVE, FLIP_SLICE_PRUN, TWIST_SLICE_PRUN, CP_PRUN, EP_PRUN, SP_PRUN, CP_SP_PRUN, EP_SP_PRUN, P2_MOVES };
}
export function coordsOf(facelets) {
  const c = fromFacelets(facelets.trim());
  if (!c) return null;
  return { tw: twistOf(c.co), fl: flipOf(c.eo), sl: sliceOf(c.ep), cp: cpOf(c.cp), ep: epOf(c.ep), sp: spOf(c.ep) };
}
export function h1(coords) { return h1Of(coords.tw, coords.fl, coords.sl); }
export function debugSearchFirst(facelets, maxL, nodeLimit) {
  const cube = fromFacelets(facelets.trim());
  INIT = cube;
  G1_VISITS = 0; D2_CALLS = 0; D2_NODES = 0;
  const r = searchFirst(twistOf(cube.co), flipOf(cube.eo), sliceOf(cube.ep), maxL, nodeLimit);
  return { ...r, g1Visits: G1_VISITS, d2Calls: D2_CALLS, d2Nodes: D2_NODES };
}
export function debugSearchAtLength(facelets, L, nodeLimit, d1Max) {
  const cube = fromFacelets(facelets.trim());
  INIT = cube;
  G1_VISITS = 0; D2_CALLS = 0; D2_NODES = 0;
  const r = searchAtLength(twistOf(cube.co), flipOf(cube.eo), sliceOf(cube.ep), L, nodeLimit, d1Max);
  return { ...r, g1Visits: G1_VISITS, d2Calls: D2_CALLS, d2Nodes: D2_NODES };
}
