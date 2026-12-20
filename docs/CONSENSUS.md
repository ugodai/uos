# PoI and CometBFT Integration

> Status: Architecture baseline; protocol specification and implementation pending  
> Scope: Standalone UGODAI / U-Machine node  
> Last updated: 2026-12-20

## 1. Purpose

This document defines the boundary between U-Machine-owned Proof of Invariant (PoI) architecture and the initial BFT backend, CometBFT.

The key rule is:

**PoI owns U-Machine-specific validity, invariant semantics, and the long-term consensus architecture. CometBFT is the initial BFT coordination/finality backend behind a replaceable adapter.**

This document does not claim that PoI is already a complete, implemented consensus protocol.

## 2. Selected architecture

```text
                    UGODAI NODE
                         │
              ┌──────────▼──────────┐
              │      PoI Layer      │
              │                     │
              │ Invariant Semantics │
              │ Application Rules  │
              │ State Transition    │
              │ Commitment Contract │
              └──────────┬──────────┘
                         │
              ┌──────────▼──────────┐
              │ Consensus Adapter   │
              │ Rust                │
              └──────────┬──────────┘
                         │ ABCI
                  Unix Domain Socket
                         │
              ┌──────────▼──────────┐
              │     CometBFT        │
              │                     │
              │ BFT coordination    │
              │ Validator voting    │
              │ Proposal agreement  │
              │ Finality            │
              └─────────────────────┘

              Host B: Rust + Wasmtime
              executes the canonical U-Machine WASM module
              and participates through the specified application contract.
```

The diagram shows logical responsibilities, not a final process topology for every PoI component. The initial deployment uses CometBFT and the Rust application/Host B as separate processes connected through ABCI over UDS.

## 3. Responsibility boundaries

### U-Machine Core

- Defines the machine's operation semantics.
- Enforces core-level identity, reference, and linearity invariants.
- Remains implemented in WAT for the current small core.

### Host B

- Executes the canonical WASM module using Wasmtime.
- Supplies explicitly defined host services.
- Manages deterministic application execution and state access.
- Does not delegate domain semantics to CometBFT.

### PoI

- Defines which U-Machine state transitions are admissible.
- Defines the invariant/evidence model relevant to agreement.
- Defines the application-level state transition and commitment contract.
- Owns the long-term consensus architecture.

The precise PoI protocol, validator model, evidence format, and finality rules remain to be specified.

### CometBFT

- Provides the initial BFT coordination and finality mechanism.
- Communicates with the application through ABCI.
- Must not become the source of U-Machine identity, Relation semantics, or invariant definitions.

### Consensus Adapter

- Maps ABCI requests and responses to the internal PoI/Host B contract.
- Keeps CometBFT-specific protocol types out of the core semantic model.
- Is replaceable if another BFT backend is adopted.

## 4. ABCI integration

The selected integration is a Rust ABCI application connected to CometBFT over Unix Domain Socket.

The exact ABCI method set depends on the pinned CometBFT release. The implementation must use that release's authoritative Protobuf definitions and conformance requirements. Do not rely on legacy ABCI method names or third-party crate compatibility without verification.

Before implementation, specify:
- request/response mapping;
- connection roles and concurrency;
- proposal preparation and validation policy;
- deterministic execution boundary;
- state transition application;
- commit and state commitment semantics;
- error and recovery behavior.

## 5. Determinism and state agreement

Every operation that can affect committed application state must be deterministic across validators.

The application must not rely on uncontrolled:
- wall-clock time;
- network responses;
- unseeded randomness;
- nondeterministic iteration order;
- runtime-dependent host calls;
- concurrency races.

All consensus-relevant inputs must be explicit and protocol-defined.

The WASM core's deterministic behavior does not by itself prove determinism of Host B, PoI, persistence, or the complete node.

## 6. State transition lifecycle

The following is a conceptual lifecycle, not a finalized ABCI method mapping:

1. Receive candidate transactions/proposal data.
2. Perform deterministic syntactic and semantic checks.
3. Evaluate PoI-defined invariants and admissibility.
4. Participate in BFT agreement through CometBFT.
5. Apply the agreed state transition deterministically.
6. Persist state and expose the canonical state commitment.

The final design must define how invalid transactions are handled without creating validator divergence or avoidable liveness failures. Proposal rejection policy must be tested against CometBFT's application requirements.

## 7. State commitment

The canonical state commitment is not yet selected.

Open design questions include:
- whether the commitment covers a complete QED memory image, structured state, or content-addressed pages;
- canonical serialization and ordering;
- versioning and migration;
- how state is restored and verified;
- how commitment computation is made identical across validators.

Do not equate a CometBFT application hash with a cryptographic proof of every U-Machine invariant. The commitment format and invariant evidence model must be specified.

## 8. Replaceability requirement

CometBFT-specific types and transport details must terminate at the Consensus Adapter.

The internal PoI application contract must be independent of:
- CometBFT Go implementation details;
- ABCI transport choice;
- protobuf-generated type names;
- a particular BFT backend's internal data structures.

Replacing CometBFT may require a new adapter and backend-specific deployment work, but must not require redefining U-Machine semantics or rewriting the WASM core.

## 9. Explicit non-goals

- Cosmos SDK is not a required application framework for the standalone node.
- This design does not claim that CometBFT itself implements PoI.
- This design does not claim that PoI's complete consensus protocol is implemented.
- This design does not establish production security or consensus readiness.
- Shared memory is not part of the initial integration.

## 10. Related documents

- [Components, Languages and Runtime Boundaries](./COMPONENTS-LANGS.md)
- [IPC](./IPC.md)
- [Architecture](./ARCHITECTURE.md)
- [Decisions](./DECISIONS.md)
