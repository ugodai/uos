# UOS — U-machine Operating System

Part of the UGODAI Network.

UOS is the operating system for the U-Machine. It is distinct from the fundamental operation `U` and from the U-Machine itself.

**UOS is a Relation-native operating system:** its architectural model treats Relations as first-class computational entities with persistent identity and semantic significance.

**Status:** v1.0.0 (MVP) — single-instance, deterministic emulation; `make check` passes. **Not for consensus use** (uses a non-cryptographic mixer).

## Notation (Accepted)

```text
R = U(O, S)
```

- `O` — Atom (Symbol): the operation.
- `S` — Quantum (cell reference) or Atom: the data.
- `U` always yields a Quantum (cell).
- `I` collapses it, irreversibly, to an Atom.

## Architecture

UOS is designed around a **Relation-Native Computing Architecture**.

Relations are not merely connections between entities. They are first-class computational entities with their own identity, semantics, and potential to participate in further Relations.

This leads to several architectural principles:

- **Relation-Native Computing:** Relations are first-class entities with their own identity. A Relation may participate in other Relations, enabling composable relational structures.
- **Persistent Identity:** Logical identity is independent of physical memory addresses and runtime handles. An entity's identity must remain meaningful beyond its current memory representation.
- **Semantic Integrity:** Types, invariants, and operation constraints provide a foundation for validating system state and execution.
- **Deterministic Execution:** Identical initial states and operation sequences should produce identical results within the defined execution model.
- **Capability-Based Security:** Access and operations are governed by explicit capabilities rather than implicit trust.
- **Cryptography-Native Architecture:** Cryptographic mechanisms are intended to become foundational system primitives for identity, authorization, integrity, and provenance.

These principles define the architectural direction. They do not imply that all corresponding features are implemented in v1.0.0.

## Cryptographic Security Direction

UOS aims to make cryptography a foundational operating-system concern rather than merely a collection of application-level libraries.

The proposed security architecture prioritizes:

- **Cryptographic Identity:** Verifiable identities for Subjects, Objects, Relations, and other relevant system entities.
- **Capability-Based Authorization:** Cryptographically protected and explicitly delegated authority.
- **Integrity Enforcement:** Protection of critical system state and Relations against unauthorized modification.
- **Cryptographic Provenance:** Verifiable origins and histories of important state transitions.
- **Trust and Attestation:** Mechanisms for evaluating component integrity and establishing contextual trust.

A central design objective is **Cryptographic Invariant Enforcement (CIE)**: making cryptographic verification and authorization conditions mandatory prerequisites for operations that require them.

The long-term objective is to integrate cryptographic guarantees into the system's identity and relational model, rather than treating security as an external layer.

Cryptographic security features are planned; they are not implemented or guaranteed by the v1.0.0 MVP.

See [`FUTURE.md`](FUTURE.md) for the proposed security architecture and development directions.

## Layout

- `docs/ARCHITECTURE.md` — layers and components
- `docs/API.md` — System API 1.0
- `docs/INVARIANTS.md` — invariants and covering tests
- `docs/READINESS.md` — path to usable (1.1 plan, current status)
- `docs/DECISIONS.md` — accepted decisions vs. proposals vs. open questions
- `docs/MVP-1.0.md` — scope, memory map, System API, acceptance tests T1–T13
- `src/uos.wat` — WebAssembly Text implementation (WAT is the only implementation language)
- `tests/` — acceptance tests
- `FUTURE.md` — proposed future capabilities and architectural directions

## Build

```bash
npm install wabt   # or use wabt's wat2wasm
make
make test
```

Node.js >= 18.

## Rules for Contributors

1. Examples and explanations: pseudo-Lisp. Implementation: WAT.
2. Do not claim Turing completeness without a constructive proof.
3. Logical identity must not depend on physical addresses.
4. Do not present proposals as decisions; record them in `docs/DECISIONS.md`.
5. Do not claim cryptographic security without an implemented and independently verified mechanism.
6. Preserve the distinction between architectural concepts, proposed capabilities, and implemented functionality.
7. Treat Relations as first-class entities; do not reduce the architecture to conventional object storage or graph connectivity.
8. Do not claim cross-runtime determinism without equivalent tests and byte-for-byte state comparison across the relevant execution engines.
