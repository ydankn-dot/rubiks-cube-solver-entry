# Rubik's Cube solver

A from-scratch two-phase solver (Kociemba's algorithm) for make.fun's
"Build the best Rubik's Cube solver, 29 November 2026" bounty
(rubiks-cube-solver-01-run-20261129).

One program, `main.ts`, answers a set of ten scrambled cubes: it reads
`/input/<id>/cube.txt` and writes `/output/<id>/solution.txt` for each. The
solver (`solver.ts`) searches phase 1 to the G1 subgroup and phase 2 inside
it, iterative-deepening on total length, with joint orientation/slice and
permutation/slice pruning tables. The search budget is a fixed node count,
never the clock, so two runs write the same bytes.

Local practice score (kit `grade-local`, `--driver process`): **658,015**
of 1,000,000 — house baseline two-phase 1.0.0 scores 564,967 on the same
set. All ten instances answered, deterministic (regrade reproduced byte
for byte). One run takes about 16 s on this machine, inside the 60 s wall.

## Run

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22 or later, nothing to install. `LICENSE` is MIT.
