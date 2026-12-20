# Readiness for use (1.1 plan)

| # | Criterion | Status |
|---|---|---|
| 1 | Verified: invariant fuzzing, capacity limits | DONE for the MVP surface (see below) |
| 2 | Cryptographic: real hash replaces `$splitmix` (salts, commitments, group salt) | DONE (SHA-256). Open: AtomID content addressing, 256-bit seeds, hiding commitments |
| 3 | Functional: binary operations (decision: list-in-cell vs currying) | TODO, open design question |
| 4 | Integration: Rust Host B with Wasmtime, ABCI adapter over UDS, versioned API, QSI trust boundary, groups across QED | TODO (architecture selected, see `COMPONENTS-LANGS.md`, `CONSENSUS.md`, `IPC.md`) |

## What the checks cover (`make check`)
- `tests/core/run.mjs`: 29 scenario tests (T1–T13).
- `tests/core/capacity.mjs`: every table fills, overflow is refused, no write outside its zone, 256-cell chain transfer.
- `tests/core/sha256.mjs`: SHA-256 against node:crypto (KAT and 1120 random messages), salt/draw/commitment formulas against an independent JS model, scratch zeroing.
- `tests/crossruntime/`: a V8 trace replayed on Wasmtime (optional, `make crossruntime`, needs `pip install wasmtime`); see the evidence below.
- `tests/core/fuzz.mjs`: random valid/garbage call sequences with invariants after every step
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

- A draw that ignored the seed survived all tests until `tests/core/sha256.mjs` checked draws against the formula (found by mutation testing).

## Known open defect
`qed_export` consumes the head of a chain that `qed_import` then refuses when a cell has a non-Symbol operation
(for example an Integer atom as O) or the leaf atom type is above Basis. The state is lost. Found by a fuzz
property ("a successful export is importable into a fresh instance"); the fix is to refuse such chains in
`qed_export` before consuming anything. Not fixed in this commit.

## Cross-runtime evidence (2026-12-20)
300 seeded random sequences (47,400 steps, 17,111 with a nonzero result) were recorded on V8 (Node 22.24.0, V8 12.4) and
replayed on Wasmtime through `wasmtime` 51.0.0 for Python (Linux 6.18, x86-64, Python 3.12.3).
After every step the return value and the SHA-256 of the entire 64 KiB linear memory were compared: no difference.
Negative controls: a changed expected return value and a changed expected memory hash are both reported; a different
module is refused by a hash guard.

What this supports: the module behaved identically on these two engines on this corpus, including traps (none occurred).

What it does not support, and no claim is made about:
- other engines, versions, platforms, or Wasmtime compilation strategies (Cranelift, Winch, Pulley); only the default configuration was run;
- the Rust embedding that Host B will use (fuel, memory limits, imports); the harness used the Python bindings;
- inputs outside the generator's distribution; the corpus is produced by the same generator as the fuzz test;
- floating-point behaviour (the module uses none) and host imports (the module has none).
Reproduce: `pip install wasmtime && make crossruntime`.
