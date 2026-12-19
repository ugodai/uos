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
| Identity independent of physical address | (none) | salts/hashes use logical data; not tested |

## Not covered by any test
Randomized/fuzz sequences, capacity-limit behaviour, vs_nearest tie-breaking, phase canonicalization edge cases,
cross-instance verification with different local ids.

## Not for consensus
`$splitmix` is not cryptographic. Replace with SHA-256/BLAKE3 (planned 1.1) before any validator use.
