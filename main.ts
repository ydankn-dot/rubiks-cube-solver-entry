// main.ts — the entrypoint: node /bot/main.ts (Node 22).
// Reads /input/<id>/cube.txt for i001..i010 and writes each answer as
// /output/<id>/solution.txt, creating /output/<id>/ itself. Deterministic:
// the solver budgets by search nodes, never by the clock, so two runs write
// the same bytes. A cube that somehow fails to solve still gets a valid
// (empty) answer file, so one bad cube can never sink the other nine.
//
// Local run on the practice set:
//   MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { moveName, solveAll } from './solver.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// One node budget for the whole set of ten cubes (see solver.ts: the count of
// search nodes visited, not seconds). Tuned so a run stays well inside the
// 60-second wall on one CPU, with the table build included.
const TOTAL_NODES = 300000000;

const ids = readdirSync(I).sort();
const items = ids.map((id) => ({ id, facelets: readFileSync(join(I, id, 'cube.txt'), 'utf8') }));
const { results } = solveAll(items, TOTAL_NODES);
for (const r of results) {
  mkdirSync(join(O, r.id), { recursive: true });
  const text = r.moves ? r.moves.map(moveName).join(' ') + '\n' : '\n';
  writeFileSync(join(O, r.id, 'solution.txt'), text);
}
