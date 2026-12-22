# UOS: U-machine Operating System

Part of the UGODAI Network.

UOS is the operating system for the U-Machine. It is distinct from the fundamental operation `U` and from the U-Machine itself.

**UOS is a Relation-native operating system:** its architectural model treats Relations as first-class computational entities with persistent identity and semantic significance.

**Status:** v1.0.0 (MVP) with 1.1 work in progress (SHA-256, fuzz and capacity tests): single-instance, deterministic emulation; `make check` passes. **Not for consensus use.** Hashing is SHA-256 (verified against `node:crypto`), but seeds are 64-bit and the distributed PoI architecture described in the design documents is not implemented.

## Notation

```text
R = U(O, S)
```      
- `O` — Atom (Symbol Object): the Operation.
- `S` — (Subject in superposition) of         
         Quantum:  cell reference       
         and Atom: the (collapsed quantum) data.     
- `U` always yields a Quantum (cell reference).
- `R` is another Subject in superposition.     

Subject — a first-class Object capable of being in different states (Subject, Object, Relation – Subject-Subject operation).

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

## Implementation direction

The selected standalone-node direction is:

```text
U-Machine Core (WAT)
        │
        ▼
   WASM module
        │
        ▼
Host B (Rust + Wasmtime)
        │
        ├── PoI application semantics and invariant validation
        │
        └── Consensus adapter
                 │
          ABCI over Unix Domain Socket
                 │
             CometBFT
```

- **Core:** hand-written WAT while it remains small and auditable.
- **Executable:** validated WASM binary.
- **Host B:** Rust.
- **WASM runtime:** Wasmtime.
- **Initial BFT backend:** CometBFT, integrated through ABCI.
- **Local IPC:** Unix Domain Socket (UDS).
- **Wire encoding:** Protobuf, following the selected CometBFT ABCI protocol version.
- **Consensus architecture:** PoI owns U-Machine-specific validity and invariant semantics. CometBFT is the initial BFT coordination/finality backend, not the definition of U-Machine semantics.

Cosmos SDK is not part of the selected standalone execution or consensus architecture. This does not preclude future interoperability with Cosmos networks or IBC.

The CometBFT integration is a planned architecture, not an implemented or production-ready consensus feature.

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

## Components

| Directory | Component | Technology | Status |
|---|---|---|---|
| `core/` | A: core, defines and executes the U-Machine semantics | hand-written WAT, canonical artifact is WASM | implemented |
| `host/` | B: Host B and ABCI adapter | Rust, Wasmtime | H0 implemented (embedding, limits, snapshots, replay); ABCI adapter not started |
| `reference/` | D: independent reference model, test-only | JavaScript | not started |
| `tests/` | acceptance, capacity, hash and fuzz tests; shared harness in `tests/lib/` | JavaScript | implemented |
| `docs/` | specification, decisions, architecture | Markdown | |

## Layout

- `docs/ARCHITECTURE.md` — system layers and component boundaries
- `docs/COMPONENTS-LANGS.md` — languages, runtimes, and implementation boundaries
- `docs/CONSENSUS.md` — PoI and CometBFT integration boundary
- `docs/IPC.md` — ABCI transport and process communication
- `docs/API.md` — System API of the core
- `docs/INVARIANTS.md` — invariants and covering tests
- `docs/READINESS.md` — readiness status, known defects, next steps
- `docs/DECISIONS.md` — accepted decisions, proposals, and open questions
- `docs/MVP-1.0.md` — MVP scope, memory map, acceptance tests T1–T13
- `FUTURE.md` — proposed future capabilities
- `core/src/*.wat` — the core, one file per layer:

  | File | Contents |
  |---|---|
  | `00-header` | memory, header fields, zone map, constants |
  | `01-hash` | SHA-256, domain-separated hashes, `H(epoch, seed)` commitment |
  | `02-atoms` | refs, Atom Store |
  | `03-vectors` | Vector Store, fidelity, draw primitive |
  | `04-nodes` | 128-bit cell layout, states, accessors for salts/records/groups |
  | `05-primitives` | operation table (neg, load, id, flip; curried add, sub, mul with closure atoms) |
  | `06-epochs` | epochs, seeds, commitments |
  | `07-build` | `U`: cell creation, salts, `qm_load` |
  | `08-draws` | reproducible draws (cell and group) |
  | `09-entangle` | entanglement groups |
  | `10-measure` | `I`: chain evaluation, group collapse |
  | `11-verify` | replay and verification |
  | `12-qsi` | export/import between QED |
  | `13-accessors` | introspection, seal |

  The files are concatenated in name order into one module (`build/uos.wat`). WAT has no includes, and
  function order fixes function indices, so keep the numeric prefixes. Compiler errors refer to `build/uos.wat` lines.

## Build and test

```bash
npm install wabt        # provides wat2wasm
make                    # build/uos.wasm
make check              # all tests
```

Node.js >= 18. `WASM=/path/to/other.wasm node tests/core/run.mjs` runs a test against another build of the module.
Differential tests against the reference model are planned, not implemented.

## Rules for Contributors

1. Examples and explanations: pseudo-Lisp. Implementation: WAT.
2. Do not claim Turing completeness without a constructive proof.
3. Logical identity must not depend on physical addresses.
4. Do not present proposals as decisions; record them in `docs/DECISIONS.md`.
5. Do not claim cryptographic security without an implemented and independently verified mechanism.
6. Preserve the distinction between architectural concepts, proposed capabilities, and implemented functionality.
7. Treat Relations as first-class entities; do not reduce the architecture to conventional object storage or graph connectivity.
8. Do not claim cross-runtime determinism without equivalent tests and byte-for-byte state comparison across the relevant execution engines.
9. Do not introduce Cosmos SDK as a required dependency of the standalone U-Machine architecture without a new explicit decision.
