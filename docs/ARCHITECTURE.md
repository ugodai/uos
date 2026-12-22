# UOS Architecture

> Status: Architecture baseline; implementation status varies by component.

## 1. Architectural overview

UOS is the operating system for the U-Machine. It is Relation-native: Relations are first-class computational entities with persistent identity and semantic significance. The system is designed to keep machine semantics independent of host language, runtime, storage layout, and consensus backend.

```text
                 UGODAI NODE
                      │
          ┌───────────▼───────────┐
          │       PoI Layer       │
          │                       │
          │ Invariant semantics   │
          │ Application validity  │
          │ State transition      │
          └───────────┬───────────┘
                      │
          ┌───────────▼───────────┐
          │    Host B (Rust)      │
          │                       │
          │ Wasmtime              │
          │ U-Machine WASM Core   │
          │ State / persistence   │
          └───────────┬───────────┘
                      │
               Consensus Adapter
                      │ ABCI / UDS
                      │
          ┌───────────▼───────────┐
          │     CometBFT          │
          │ Initial BFT backend   │
          └───────────────────────┘
```

The diagram is a logical responsibility map. The exact process topology and internal PoI/Host B API remain subject to implementation design.

## 2. Layers and responsibilities

| Layer | Responsibility | Boundary |
|---|---|---|
| U-Machine Core | Operation semantics, cell/reference rules, core invariants | WAT source / canonical WASM binary |
| Runtime | Execute the canonical WASM module | Wasmtime in standalone Host B |
| Host B | Host services, deterministic inputs, state access, persistence integration | Rust application contract |
| PoI | U-Machine-specific validity, invariant semantics, consensus architecture | Backend-independent contract |
| Consensus Adapter | Translate backend protocol to internal application contract | ABCI-specific adapter |
| BFT backend | Initial distributed agreement and finality | CometBFT |
| IPC | Local process communication | Protobuf ABCI over UDS |

## 3. Relation-native state model

Relations are first-class entities with their own identity and may participate in other Relations. This does not imply that every U-Node must contain or reference a Relation entity.

Logical identity must remain independent of:
- physical memory addresses;
- table positions or storage offsets;
- process-local handles;
- runtime-specific references.

The exact persistent representation and canonical serialization are separate design decisions.

## 4. Execution path

```text
UDL (planned)
  ↓
U-IR (planned)
  ↓
WASM backend (planned)
  ↓
Canonical WASM module
  ↓
Wasmtime / Rust Host B
  ↓
PoI-defined validation and state-transition contract
```

The current core remains hand-written WAT while it is small and auditable. The UDL, U-IR, and compiler/backend stages are planned and must not be described as implemented unless repository evidence changes.

## 5. Consensus boundary

PoI owns U-Machine-specific invariant and validity semantics and the long-term consensus architecture. CometBFT is the initial BFT backend and is accessed through a replaceable Rust ABCI adapter.

CometBFT does not define:
- Relation semantics;
- Object/Subject identity;
- U-Machine operation semantics;
- canonical state representation;
- PoI invariant definitions.

The complete PoI protocol and state commitment contract remain open. See [CONSENSUS.md](./CONSENSUS.md).

## 6. IPC boundary

CometBFT communicates with the Rust ABCI application using ABCI over Unix Domain Socket, with Protobuf messages matching the pinned CometBFT release.

Shared memory is not used in the initial architecture. See [IPC.md](./IPC.md).

## 7. Determinism and invariants

Consensus-relevant execution must be deterministic across validators. Control all external inputs, ordering, randomness, clocks, host calls, and concurrency that can affect committed state.

The current WASM module has been exercised on V8/Node and, through Python bindings, on Wasmtime for one recorded corpus with identical results (`READINESS.md`). The Rust embedding of Host B replayed the same corpus identically under three Wasmtime strategies. This is not a universal determinism claim (`READINESS.md`).

Core invariants include no-cloning/linearity, irreversible `I`, first-draw-final, epoch restrictions, acyclicity, atomicity, deterministic state-affecting operations, and identity independence from physical addresses. See [INVARIANTS.md](./INVARIANTS.md).

## 8. Implementation status

The v1.0.0 MVP remains a single-instance deterministic emulator and is not for consensus use. Rust Host B, Wasmtime integration, PoI distributed protocol, CometBFT ABCI adapter, and UDS deployment are architectural selections/plans until implemented and tested.

## 9. UOS core internals (logical layers)

Inside the core (`core/src/`), UOS is organised in the following logical layers:

```text
System API
  -> QEM  (cell states, use-once, groups, C/E collapse)
  -> QM   (abstract interface + capabilities)
       -> QM-emu (WASM) | PQM (hypothetical) | physical QM
```

| Component | Responsibility |
|---|---|
| System API | single boundary between WASM code and UOS |
| QEM | cell states (live/consumed/measured), use-once, groups, C/E collapse, atomicity |
| QM | cell storage, salts, draw records |
| Atom/Vector Store | dictionary; immutable vectors; fidelity search |
| QSF | global epochs, reproducible order, seeds supplied by the protocol (Host B / PoI) |
| QSI | move chains between QED (move-only) |
| Verification | replay, commitment checks |

QSF and the epoch/seed input are specified in the core as an interface (`qm_begin_epoch`); who derives the seed
and how is a protocol question that is still open (see DECISIONS.md).

## Related documents

- [Components and Languages](./COMPONENTS-LANGS.md)
- [Consensus](./CONSENSUS.md)
- [IPC](./IPC.md)
- [Decisions](./DECISIONS.md)
