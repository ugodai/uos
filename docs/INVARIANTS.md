# Invariants and the tests that check them

| Invariant | Test(s) | Notes |
|---|---|---|
| No-Cloning: Quantum ref is use-once | T1, T8 | consumed/grouped cells cannot be S |
| Acyclic: S refers to an existing cell | T4 | append-only graph |
| I irreversible; repeat gives same result | T2, T6 | |
| Chain E collapses fully; C one layer | T2, T3 | |
| Draw only after creation epoch (anti-grinding) | T5 | single and group draws |
| First draw is final | T6 | cached in record |
| Group: one draw, order-independent result | T7 | id/flip anticorrelated |
| Verification detects tampering | T9 | result, record commit |
| Wrong seed never verifies | T10 | commitment H(epoch, seed) |
| Transfer is move-only; grouped/drawn refused | T11 | |
| Deterministic: same inputs -> identical memory | T12 | |
| Failed calls do not alter cell/graph state | T13 | see T13 note |
| A successful export is importable (transfer loses no state) | T14, fuzz | refusal happens before the head is consumed |
| Closure application is total: malformed closures and wrong argument types are refused, never trap | binary.mjs | cell stays live |
| Identity independent of physical address | (none) | salts/hashes use logical data; not tested |

## Additional coverage (`make check`)
`tests/core/fuzz.mjs` checks use-once, acyclicity, monotonic states, result/state consistency, group coherence,
zone isolation, failure atomicity and replay determinism over random sequences.
`tests/core/capacity.mjs` checks all table limits. See docs/READINESS.md.

## Not covered
Independent semantic model, draw distribution quality, adversarial hosts, cross-instance verification with different local ids,
`vs_nearest` tie-breaking, phase canonicalization edge cases.

## Cryptographic status
Hash: SHA-256, verified against node:crypto (`tests/core/sha256.mjs`). Salts and the draw input use 64 bits; seeds are 64-bit.
Not yet addressed: content-addressed AtomID, multi-block hashing, 256-bit seeds, hiding commitments. Do not use for consensus before these are decided.
