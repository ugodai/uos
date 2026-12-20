# UOS architecture (draft 0.1)

Implementation languages, the host and the consensus boundary are defined in `docs/COMPONENTS.md`.
This document describes the logical layers; the core in `core/` implements QEM, QM, the stores, QSI and verification.

    Applications -> WASM modules -> WASM runtime
      -> UOS: System API | QEM | QSF | QSI | Verification
      -> QM (abstract interface + capabilities)
         -> QM-emu (WASM) | PQM (hypothetical) | physical QM

| Component | Responsibility |
|---|---|
| System API | single boundary between WASM code and UOS |
| QEM | cell states (live/consumed/measured), use-once, groups, C/E collapse, atomicity |
| QM | cell storage, salts, draw records |
| Atom/Vector Store | dictionary; immutable vectors; fidelity search |
| QSF | global epochs, reproducible order, seeds from consensus |
| QSI | move chains between QED (move-only) |
| Verification | replay, commitment checks |

## Invariants
no-cloning; irreversible I; first-draw-final; draw-after-creation-epoch; acyclic;
atomic (check first, effects last); deterministic (no f64 in consensus path);
identity independent of physical address.
