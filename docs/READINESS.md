# Readiness for use (1.1 plan)

| # | Criterion | Status |
|---|---|---|
| 1 | Verified: invariant fuzzing, capacity limits | DONE for the MVP surface (see below) |
| 2 | Cryptographic: real hash replaces `$splitmix` (salts, commitments, group salt) | DONE (SHA-256). Open: AtomID content addressing, 256-bit seeds, hiding commitments |
| 3 | Functional: binary operations (decision: list-in-cell vs currying) | TODO, open design question |
| 4 | Integration: versioned API, QSI trust boundary, groups across QED | TODO |

## What the checks cover (`make check`)
- `tests/run.mjs`: 29 scenario tests (T1–T13).
- `tests/capacity.mjs`: every table fills, overflow is refused, no write outside its zone, 256-cell chain transfer.
- `tests/sha256.mjs`: SHA-256 against node:crypto (KAT and 1120 random messages), salt/draw/commitment formulas against an independent JS model, scratch zeroing.
- `tests/fuzz.mjs`: random valid/garbage call sequences with invariants after every step
  (use-once, acyclicity, monotonic state, result/state consistency, group coherence, zone gaps, failure atomicity,
  honest verification never reports a mismatch, replay determinism).
  Mutation check: 4 of 5 injected bugs were caught; the 5th was an equivalent mutant.

## What they do not cover
- Semantic correctness against an independent model (fuzz checks invariants, not values).
- Statistical quality of draws (distribution vs. amplitudes).
- Adversarial inputs to a validator (seed grinding by a malicious host, malformed buffers beyond type checks).

## Bugs found by this work
- `qed_import` refused valid 256-cell chains because its Atom Store capacity estimate was too conservative; now exact.
- Known remaining conservatism: `$i_group` reserves `members + 1` atoms.

- A draw that ignored the seed survived all tests until `tests/sha256.mjs` checked draws against the formula (found by mutation testing).
