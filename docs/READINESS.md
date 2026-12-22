# Readiness for use (1.1 plan)

| # | Criterion | Status |
|---|---|---|
| 1 | Verified: invariant fuzzing, capacity limits | DONE for the MVP surface (see below) |
| 2 | Cryptographic: real hash replaces `$splitmix` (salts, commitments, group salt) | DONE (SHA-256). Open: AtomID content addressing, 256-bit seeds, hiding commitments |
| 3 | Functional: binary operations | DONE for Integer add, sub, mul by currying with closure atoms (proposal, awaiting confirmation). Not addressed: conditionals, recursion; Turing completeness is unproven |
| 4 | Integration: Rust Host B with Wasmtime, ABCI adapter over UDS, versioned API, QSI trust boundary, groups across QED | IN PROGRESS: Host B H0 (embedding, hash pin, limits, snapshots, replay) implemented; ABCI adapter, persistence, seed delivery, gas schedule, versioned API TODO |

## What the checks cover (`make check`)
- `tests/core/run.mjs`: 29 scenario tests (T1–T13).
- `tests/core/capacity.mjs`: every table fills, overflow is refused, no write outside its zone, 256-cell chain transfer.
- `tests/core/sha256.mjs`: SHA-256 against node:crypto (KAT and 1120 random messages), salt/draw/commitment formulas against an independent JS model, scratch zeroing.
- `tests/core/binary.mjs`: closure semantics against a BigInt model (400 random expressions with lazy operands and 64-bit wrapping), malformed closures, export refusal.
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

- `qed_export` consumed the head of a chain that `qed_import` then refused (a cell with a non-Symbol operation, or a leaf atom
  type above Basis), so the state was lost. Found by a fuzz property ("a successful export is importable into a fresh
  instance"), now fixed: `qed_export` refuses such chains before consuming anything. Covered by T14 and by the fuzz property.
- Mutation testing of the binary-operation tests exposed a gap (a closure payload with a sign bit set on otherwise valid handles was not tested); covered now.

## Hand-written WAT: revisit trigger (COMPONENTS-LANGS, section 3)
Binary operations were one of the listed triggers. Assessment: the core is 1,134 lines including comments; binary operations
added about 40 lines to `05-primitives` and `00-header` and one atom type, with no new control-flow structure or memory management.
Hand-written WAT is still reviewable and covered by an independent model. Reassess when conditionals, recursion or
iteration are added.

## Cross-runtime evidence (2026-12-20)
300 seeded random sequences (48,300 steps, 18,050 with a nonzero result, including closure operations) were recorded on V8 (Node 22.24.0, V8 12.4) and
replayed on Wasmtime through `wasmtime` 51.0.0 for Python (Linux 6.18, x86-64, Python 3.12.3).
After every step the return value and the SHA-256 of the entire 64 KiB linear memory were compared: no difference.
Negative controls: a changed expected return value and a changed expected memory hash are both reported; a different
module is refused by a hash guard.

What this supports: the module behaved identically on these two engines on this corpus, including traps (none occurred).

What it does not support, and no claim is made about:
- other engines, versions, platforms (the Wasmtime strategies were covered later, see Host B evidence);
- the Rust embedding (covered later, see Host B evidence); the harness here used the Python bindings;
- inputs outside the generator's distribution; the corpus is produced by the same generator as the fuzz test;
- floating-point behaviour (the module uses none) and host imports (the module has none).
Reproduce: `pip install wasmtime && make crossruntime`.

## Host B evidence (2026-12-21)
The Rust embedding (`host/`, crate `wasmtime =51.0.2`, Rust 1.97.1, Linux x86-64, unoptimized `dev` profile) replayed the
same V8 trace (300 sequences, 48,300 steps) and compared every return value and the SHA-256 of the whole memory after
every step. Configuration: module pinned by hash, no imports, one 64 KiB memory, SIMD/relaxed SIMD/multi-memory/memory64
off. Result: no difference with Cranelift, Winch and the Pulley interpreter, each with and without fuel metering.
Negative controls: a changed expected value, a changed expected memory hash and a different module are all reported
(exit codes 1, 1 and 2).

Fuel is not strategy-independent. For the same calls, Cranelift and Pulley report identical fuel per operation, while
Winch reports different amounts (for example `qm_begin_epoch`: 11,002 against 10,650). Results and memory are identical;
only the metering differs. A gas schedule based on Wasmtime fuel therefore needs a pinned strategy and Wasmtime version,
or must meter per exported call instead.

Fuel use is dominated by hashing. Observed per call with Cranelift (min / mean / max): `qm_begin_epoch` 11,002 (constant),
`u_node_new` 16 / 6,849 / 22,291, `qm_load` 15 / 6,224 / 23,220, `i_measure` 24 / 1,229 / 71,075,
`vs_put` 56 / 485 / 959. These are measurements on this corpus, not a schedule.

Not covered: the release profile, other CPU architectures and operating systems, other Wasmtime versions, inputs outside the
generator's distribution, and the ABCI adapter. Reproduce: `make host-replay-strategies`.
