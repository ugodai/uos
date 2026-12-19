# UOS MVP 1.0
Single-instance, deterministic, verifiable emulation. Not networked, not for consensus.

## Memory map (1 page = 64 KiB)
| Zone | Offset | Size |
|---|---|---|
| Header | 0 | 56 B |
| Nodes (16 B x 256) | 4096 | 4096 |
| Results (4 x 256) | 8192 | 1024 |
| Created epochs (4 x 256) | 9216 | 1024 |
| Salts (8 x 256) | 10240 | 2048 |
| Atom Store (16 x 256) | 12288 | 4096 |
| Vector Store (16 x 256) | 16384 | 4096 |
| Groups (32 x 64) | 20480 | 2048 |
| Draw records (32 x 256) | 22528 | 8192 |
| Epoch seeds (8 x 64) | 30720 | 512 |
| Epoch commits (8 x 64) | 31744 | 512 |
| Group commits (8 x 64) | 32768 | 512 |

## System API
atom-intern, vs-put, u, u-c, load, entangle, begin-epoch, i,
verify-result, verify-group, check-epoch, export, import.
Failures return 0 (-1 in verification) and leave state unchanged.

## Acceptance
T1 no-cloning; T2 chain-E; T3 chain-C; T4 acyclic; T5 grinding; T6 first-draw-final;
T7 pair (id/flip); T8 grouped-not-S; T9 verify; T10 wrong-seed; T11 transfer;
T12 determinism (identical memory on two instances); T13 atomicity (failure leaves memory byte-identical).

## Milestones
M0 DONE: consolidated uos.wat compiles, tests/run.mjs passes (29 checks) | M1 T1-T6,T8 | M2 T7,T9,T10 | M3 T11-T13 | M4 docs, tag 1.0.

## Notes on T13 (refined)
A failed call leaves nodes, states, groups and results unchanged. Two append-only effects are permitted:
interned atoms in the Atom Store, and draw records (first draw is final by design).
`tests/run.mjs` checks byte-identical memory for failures that occur before any such effect.

## Known limits (M0)
- Tests are smoke tests written by the author of the code; not independent review.
- `$splitmix` is not cryptographic; `H(epoch, seed)` binds but does not hide.
- Only unary primitives (neg, id, flip, load). No binary ops; Turing completeness unproven.
- Replay verification can intern atoms; verification returns -1 if the Atom Store is full.
