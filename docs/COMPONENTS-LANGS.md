# Components, Languages and Runtime Boundaries

> Status: Accepted architecture baseline, implementation pending  
> Scope: U-Machine / UOS standalone node  
> Last updated: 2026-12-20

The U-Machine core defines machine semantics. Host languages, WASM runtimes, transports, and consensus infrastructure must execute or coordinate those semantics without redefining them.

## 1. Goals

- Keep the trusted U-Machine core small and auditable.
- Keep the canonical executable format independent of the host language.
- Keep state semantics and Relation identity independent of physical storage and runtime handles.
- Separate execution determinism, application-state determinism, and consensus safety.
- Keep the standalone UGODAI node independent of Cosmos SDK.
- Make the BFT backend replaceable behind a PoI-owned integration boundary.
- Use an independent reference model for differential tests, never as a production consensus implementation.

## 2. Component map

| Component | Responsibility | Technology | Status |
|---|---|---|---|
| Core (A) | Minimal U-Machine instruction semantics | Hand-written WAT; canonical artifact is validated WASM | Current implementation |
| Host B | Runtime integration, I/O boundary, state access, epoch/seed inputs, node services | Rust | Selected; implementation pending |
| WASM runtime | Execute the canonical module | Wasmtime | Selected for standalone Host B |
| PoI | U-Machine-specific validity, invariant and consensus architecture | Protocol/implementation not yet frozen | Strategic architecture |
| BFT backend | Initial distributed agreement and finality mechanism | CometBFT | Selected initial backend; integration pending |
| ABCI adapter | Translate CometBFT ABCI requests into the Host B / PoI application contract | Rust | Selected; implementation pending |
| IPC transport | Local CometBFT-to-application transport | Unix Domain Socket | Selected |
| Wire encoding | ABCI message encoding | Protobuf | Selected, exact CometBFT schema version to pin |
| Reference Model (D) | Independent semantic oracle for differential tests | JavaScript, existing test environment | Test-only |
| UDL | User/developer-facing description language | Not selected; semantics first | Planned |
| U-IR | Language-independent intermediate representation | Specification first | Planned |
| WASM backend | Lower U-IR to canonical WASM | WASM output; implementation language not selected | Planned |

## 3. Core (A): hand-written WAT

### Decision

Keep the core in hand-written WAT while it remains small and auditable. The current core is approximately one thousand lines.

This is intentional. WAT keeps the trusted source close to the executed WebAssembly module and avoids adding a general-purpose compiler to the trusted source-to-binary path.

The canonical executable artifact is the validated WASM binary. The WAT source is its reviewable, human-authored representation. Build and release procedures must make source-to-binary generation reproducible.

### Revisit trigger

Reassess hand-written WAT if complexity grows materially, particularly with binary operations, conditional control flow, recursion, or substantially more complex memory-management and dispatch logic. Line count alone is not decisive.

No second implementation language is to be introduced into the core merely for ergonomics.

## 4. Host B: Rust + Wasmtime

### Decision

The standalone UGODAI Host B is implemented in Rust and embeds Wasmtime to execute the canonical U-Machine WASM module.

Host B owns runtime integration and application services. It must not redefine U-Machine instruction semantics, persistent identity, Relation semantics, or the canonical WASM interface.

### Responsibilities

- Instantiate and configure the WASM module.
- Provide only explicitly specified host capabilities/imports.
- Enforce resource limits and execution boundaries.
- Manage application state and persistence through a separately specified state contract.
- Supply deterministic inputs such as epoch values and seeds from the agreed protocol.
- Expose the application contract consumed by the PoI / ABCI integration.
- Report deterministic execution outcomes and state commitments.

The exact persistence engine, state serialization, gas/resource accounting, and host API remain open design items.

### Determinism

Wasmtime does not by itself make the whole node deterministic. The host must control clocks, randomness, environment access, iteration order, concurrency, imports, and any other observable inputs that can affect state.

The current WASM module has been exercised on V8/Node, and a recorded corpus of 48,300 steps was replayed on Wasmtime (Python bindings, default configuration) with identical return values and identical linear-memory hashes after every step; the scope and limits of this evidence are in `READINESS.md`. The Rust embedding (Wasmtime 51.0.2 with Cranelift, Winch and the Pulley interpreter, with and without fuel metering) replayed the same corpus with identical results. Universal cross-runtime determinism is not established: other Wasmtime versions, the release profile, other platforms and inputs beyond this corpus remain untested. Fuel metering differs between Winch and Cranelift, so a gas schedule cannot rely on Wasmtime fuel without pinning the strategy and version. Keep running identical sequences under V8 and Wasmtime and compare outputs, traps, and linear memory byte-for-byte wherever the memory contract requires equivalence.

## 5. Consensus boundary: PoI and CometBFT

### Decision

The standalone architecture does not use Cosmos SDK as its application framework.

PoI is the U-Machine-owned consensus and invariant architecture. CometBFT is selected as the initial BFT backend and is integrated through ABCI. The CometBFT dependency must remain behind a replaceable adapter.

This is not a claim that the complete PoI protocol has already been specified or implemented. In particular, the division between invariant validation, proposal validity, BFT agreement, finality, and state commitment must be specified before production use.

### Separation of responsibilities

- U-Machine defines execution semantics.
- Host B executes the canonical WASM module and manages application state.
- PoI defines U-Machine-specific validity and invariant rules, plus the intended consensus architecture.
- CometBFT supplies the initial BFT coordination and finality mechanism.
- The ABCI adapter translates protocol requests; it must not become the owner of domain semantics.

Do not describe PoI as a thin validation overlay on CometBFT. Equally, do not claim that PoI already replaces CometBFT: the current selected implementation uses CometBFT as the initial BFT backend.

## 6. ABCI adapter and IPC

The Rust ABCI adapter connects the application to CometBFT using the ABCI protocol over a Unix Domain Socket. Protobuf schemas and generated types must be pinned to the exact CometBFT release selected by the project.

The adapter must implement the protocol version actually supported by that release. Do not assume that an older Rust ABCI crate supports the required ABCI++ methods without compatibility tests.

The implementation must account for CometBFT's separate ABCI connection roles and their concurrency/ordering requirements. The exact connection handling is specified in `IPC.md`.

Shared memory is not part of the initial design. It may be reconsidered only if profiling demonstrates that UDS is a material bottleneck.

## 7. Object and Subject identity; linearity

Host-language type systems, including Rust's traits and ownership model, do not by themselves establish U-Machine identity or linearity rules where references are numeric cell indices in tables.

The core must enforce the relevant invariants:
- Object and Subject identity rules are defined by machine semantics.
- Numeric references are validated against the relevant table and state.
- Linearity constraints are checked by core operations.
- Host wrappers may improve ergonomics but are not the source of truth.

## 8. Language freeze and implementation order

Do not introduce a second implementation language into the core before semantics are frozen.

```text
UDL
  ↓
U-IR
  ↓
WASM backend
  ↓
Host integration
```

The host language must not leak into UDL semantics, U-IR structure, canonical WASM interfaces, identity rules, memory layout, or state-transition semantics.

## 9. Reference Model (D): differential testing only

Keep the heterogeneous reference model out of the production consensus path. JavaScript remains the practical reference-model language because the existing tests already use it.

Apply identical valid and invalid operation sequences to the reference model and WASM module. Compare observable results, errors/traps, and resulting state; compare memory byte-for-byte where the representation is intended to match.

## 10. Considered but not selected

- **Go Host B + Cosmos SDK:** not selected for the standalone architecture. It offers a mature application framework and ecosystem, but would make Cosmos SDK's application lifecycle and state abstractions foundational dependencies. Cosmos/IBC interoperability may still be pursued separately.
- **Go Gateway between CometBFT and Rust Host B:** not selected. It adds a process and another protocol boundary without a demonstrated requirement.
- **Shared memory IPC:** not selected for the initial implementation. UDS is simpler to operate, isolate, and recover.
- **A second production implementation of the core:** not selected; independent implementation remains test-only.

## 11. Decision summary

1. Keep Core (A) in hand-written WAT while it remains small and auditable.
2. Use Rust for standalone Host B.
3. Use Wasmtime as the standalone Host B WASM runtime.
4. Keep the canonical executable format as WASM and the core semantics host-language-independent.
5. Use CometBFT as the initial BFT backend for PoI, through ABCI.
6. Implement the ABCI adapter in Rust and connect it to CometBFT over Unix Domain Socket.
7. Use Protobuf schemas pinned to the selected CometBFT version.
8. Keep the CometBFT adapter replaceable; PoI owns U-Machine-specific validity and invariant semantics.
9. Do not use Cosmos SDK as a required part of the standalone execution or consensus path.
10. Keep the JavaScript reference model test-only.
11. Do not claim cross-runtime determinism until the V8/Wasmtime differential suite passes.
12. Do not introduce a second language into the core before UDL and U-IR semantics are frozen.

## 12. Open items

- Exact CometBFT release and corresponding ABCI schema.
- Rust ABCI server implementation strategy and crate compatibility.
- ABCI connection concurrency and request ordering.
- PoI protocol, validator/evidence model, and finality semantics.
- State serialization, canonical state commitment, and persistence engine.
- Deterministic epoch/seed derivation.
- Resource/gas accounting and Wasmtime configuration.
- Host API and capability boundary.
- Recovery behavior after Host B or CometBFT process failure.
- UDL and U-IR semantic contracts.

## Related documents

- [Architecture](./ARCHITECTURE.md)
- [Decisions](./DECISIONS.md)
- [Consensus](./CONSENSUS.md)
- [IPC](./IPC.md)
- [Invariants](./INVARIANTS.md)
- [MVP 1.0](./MVP-1.0.md)
