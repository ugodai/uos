# Components, Languages and Runtime Boundaries

> Status: Architecture decision record  
> Scope: U-Machine / UOS implementation components  
> Last updated: 2026-12-20

This document defines the current language and runtime strategy for U-Machine components. It separates the semantics of the machine from implementation-language and host-runtime choices.

The central rule is:

**The U-Machine core defines semantics. Implementation languages, WASM runtimes, and node infrastructure execute those semantics; they must not define or silently alter them.**

## 1. Goals

The component-language strategy must:

- keep the trusted execution core small and auditable;
- avoid introducing implementation languages before the machine semantics are stable;
- keep the core format independent of the host language;
- distinguish execution correctness from runtime portability and consensus correctness;
- support both a standalone UGODAI node and possible integration with a Cosmos SDK node;
- use an independent reference model to strengthen testing without putting a second implementation in the consensus path.

## 2. Component map

| Component | Responsibility | Current language / technology | Status |
|---|---|---|---|
| Core (A) | Defines and executes the minimal U-Machine instruction semantics | Hand-written WAT | Current implementation direction |
| Host (B) | Provides the process, runtime integration, I/O boundary, and node-facing services | Rust + Wasmtime, or Go + embedded WASM runtime | Conditional decision |
| Reference Model (D) | Independently models semantics for differential testing | JavaScript (existing test environment) | Test-only |
| UDL | User/developer-facing language for describing U-Machine programs or structures | Not selected / semantics first | Planned |
| U-IR | Language-independent intermediate representation | Specification first; implementation language later | Planned |
| WASM backend | Compiles or lowers U-IR into the canonical executable module | WASM output; backend implementation language not yet selected | Planned |
| Consensus integration | Validates and agrees on state transitions | PoI | Architectural direction; details remain open |

The labels A, B, and D are component identifiers used in the current architecture discussion. They do not imply that every component is already implemented.

## 3. Core (A): hand-written WAT

### Decision

Keep the core in hand-written WebAssembly Text Format (WAT) while it remains small and its instruction set remains simple. The current core is approximately one thousand lines.

This is an intentional choice, not a temporary preference for an older toolchain.

### Rationale

- The WAT source is close to the WebAssembly module that is actually executed.
- The core can be reviewed without introducing a general-purpose compiler into the trusted source-to-binary path.
- A small, explicit instruction set keeps the trusted implementation surface limited.
- The executable module, its validation rules, and its observable semantics can be treated as a tightly controlled artifact.

WAT is text syntax for WebAssembly. The canonical executable artifact is the validated WASM binary; the WAT source is its reviewable human-authored representation. Build and release procedures must make the relationship between source and binary reproducible and auditable.

### Revisit trigger

Reassess hand-written WAT if the core grows materially in complexity, especially when adding features such as:

- binary operations;
- conditional control flow;
- recursion;
- substantially more complex memory-management or dispatch logic.

Growth in line count alone is not the only criterion. The key question is whether manual WAT continues to be easier to audit and less error-prone than a generated implementation.

No second implementation language should be introduced into the core merely for stylistic or ergonomic reasons.

## 4. Host (B): select by integration boundary

The host language is an integration decision. It must not influence the U-Machine instruction semantics, U-IR, or canonical WASM module format.

### 4.1 Standalone UGODAI node

**Preferred direction: Rust + Wasmtime.**

Use this combination when UGODAI runs its own standalone node and the host owns the WASM execution lifecycle.

Reasons:

- Wasmtime provides a dedicated WebAssembly runtime suitable for embedding.
- Rust provides a natural implementation environment for a standalone systems component.
- The host can expose a narrow, explicit boundary around the core.

This is a host implementation choice, not a requirement that the core be rewritten in Rust.

### 4.2 Host integrated into a Cosmos SDK node

**Preferred direction: Go + an embedded WASM environment, following the CosmWasm integration model.**

Use this combination when the host must live inside a Cosmos SDK application and participate in its process and module lifecycle.

Reasons:

- Go aligns with the surrounding Cosmos SDK node.
- An embedded WASM environment can provide the execution boundary without making Go part of the core.
- Integration constraints, operational tooling, and node lifecycle are more important here than language preference.

This option does not establish that Go is part of the consensus path.

### 4.3 Decision rule

| Deployment context | Host direction |
|---|---|
| Standalone UGODAI node | Rust + Wasmtime |
| Host embedded in Cosmos SDK node | Go + embedded WASM runtime (e.g. CosmWasm-style integration) |

Do not choose between Rust and Go in isolation from the deployment architecture.

## 5. Reference Model (D): differential testing only

### Decision

Use a heterogeneous implementation only as an independent reference model for tests. It must not be part of the production consensus path.

JavaScript is the current practical choice because the existing tests already run in a JavaScript environment.

### Purpose

The reference model provides an independently expressed version of the specified semantics. It can detect disagreements that invariant-focused fuzzing may not expose.

The key technique is differential testing:

1. Generate a sequence of valid and invalid operations.
2. Initialize the reference model and WASM module from equivalent initial states.
3. Apply the same sequence to both.
4. Compare observable results, errors, and resulting state.
5. Where the memory representation is intended to be identical, compare memory byte-for-byte.

Randomized sequences should include boundary values, repeated operations, invalid indices, aliasing-sensitive cases, and sequences that exercise Object/Subject/Relation constraints.

### Why not a second production implementation?

A second implementation in the consensus path would add:

- another implementation whose semantics must be maintained;
- another potential source of divergence;
- additional language and toolchain dependencies;
- a larger audit and release surface.

A test-only reference model captures much of the value of independent implementation while avoiding those costs in production.

The reference model is an oracle for differential testing only to the extent that its expected behavior is independently specified. It must not simply duplicate the WASM implementation line by line.

## 6. Object and Subject identity; linearity

Rust traits do not, by themselves, establish the separation of Object and Subject identities in U-Machine.

The relevant references are numeric cell indices in a table, not Rust values with distinct ownership or type identities. Consequently, Rust's type system and trait structure cannot be treated as the enforcement mechanism for U-Machine's identity or linearity rules.

**The core must enforce the relevant invariants.**

In particular:

- Object and Subject identity rules must be defined by the machine semantics.
- Numeric references must be validated against the relevant table and state.
- Linearity constraints must be checked by core operations.
- Host-language wrappers may improve ergonomics or catch mistakes early, but they are not the source of truth.

Do not claim that using Rust traits prevents Object and Subject identity confusion.

## 7. Language freeze and implementation order

### Decision

Do not introduce a second implementation language before the semantics are frozen.

The intended order is:

```text
UDL
  ↓
U-IR
  ↓
WASM backend
  ↓
Host integration
```

The exact implementation language of the host is a later deployment decision. It must not leak into or determine:

- UDL semantics;
- U-IR structure;
- the canonical WASM interface;
- Object, Subject, or Relation identity rules;
- memory layout or state-transition semantics.

The core format must remain language-independent.

### Practical consequence

Do not start a Rust or Go rewrite of the core while UDL and U-IR semantics are still changing. Continue with the small WAT core and the existing JavaScript test environment until the relevant contracts are stable.

## 8. Cross-runtime determinism

### Current evidence

The WASM module has currently been tested on V8 through Node.js.

Therefore, the supported statement is:

**The current module has been exercised on V8/Node. Cross-runtime determinism across all WASM engines has not yet been established.**

Do not claim universal WASM determinism on the basis of V8-only tests.

### Required validation

Run the same test sequences against:

- V8 through Node.js;
- Wasmtime.

For each test case, compare:

- initial memory;
- operation inputs and ordering;
- return values;
- error or trap behavior;
- final linear memory, byte-for-byte where the memory contract requires equivalence.

The test corpus should include deterministic fixed vectors as well as seeded randomized sequences. Record runtime versions, module hash, test seed, and result so that failures can be reproduced.

A Python `wasmtime` package may be a convenient way to run Wasmtime in a constrained development environment, but it is only a test harness option. Its availability or use is not itself evidence of determinism.

### Limits of the claim

Passing a finite cross-runtime test suite is useful empirical evidence, not a proof for every possible execution.

A broader claim requires a clearly specified deterministic subset and an audit of all observable sources of nondeterminism, including host calls, clocks, randomness, floating-point behavior if used, and runtime-dependent behavior.

## 9. Consensus boundary: PoI

### Architectural direction

Proof of Invariant (PoI) is intended to be the primary consensus mechanism, not an overlay on CometBFT.

Until the PoI architecture and its integration boundary are settled, do not state that Go is part of the consensus path.

The host-language decision and the consensus design are separate decisions:

- Rust or Go may be selected for a host based on deployment integration.
- The core semantics remain independent of that choice.
- PoI defines the intended consensus direction.
- Cosmos SDK integration, if used, must not silently redefine the core or imply that CometBFT is the consensus authority.

### Open questions

The following require explicit design and validation before implementation claims are made:

- What exact state transition or invariant evidence does PoI validate?
- Which component executes transitions and which component verifies them?
- What is the canonical state commitment and serialization boundary?
- How are protocol versions and execution-module versions coordinated?
- What is the relationship, if any, between a Cosmos SDK application lifecycle and PoI consensus?

## 10. Testing strategy

| Test class | Primary target | Purpose |
|---|---|---|
| Core invariant tests | WAT module | Validate identity, reference, and state invariants |
| Fuzzing | WAT module | Explore operation sequences and boundary conditions |
| Differential tests | WAT module vs. JS reference model | Detect semantic disagreement |
| Cross-runtime tests | V8 vs. Wasmtime | Detect runtime-dependent behavior |
| Reproducibility tests | Build pipeline | Verify source-to-binary reproducibility |
| Consensus tests | PoI components | Validate agreement and state-transition rules |

These test classes are complementary. Passing invariant fuzzing does not replace differential testing, and passing cross-runtime tests does not establish consensus correctness.

## 11. Decision summary

### Accepted decisions

1. Keep Core (A) in hand-written WAT while it remains small and auditable.
2. Use Rust + Wasmtime for a standalone UGODAI host.
3. Use Go + an embedded WASM environment when the host is integrated into a Cosmos SDK node.
4. Keep heterogeneous implementation (D) test-only.
5. Do not introduce a second language before semantics are frozen.
6. Keep UDL → U-IR → WASM backend as the implementation sequence.
7. Treat V8/Node as the only currently tested runtime; validate Wasmtime with identical sequences and byte-for-byte memory comparisons before making cross-runtime claims.
8. Treat PoI as the intended primary consensus mechanism, not as an assumed CometBFT overlay.
9. Do not assume Go is part of the consensus path.

### Open / pending validation

- Cross-runtime determinism on Wasmtime.
- The final UDL and U-IR semantic contracts.
- The exact host integration architecture for each deployment target.
- The PoI protocol and its state-transition / verification boundary.
- The criteria that would trigger replacing or generating the WAT core.

## 12. Related documents

- [Architecture](./ARCHITECTURE.md)
- [API](./API.md)
- [Invariants](./INVARIANTS.md)
- [Readiness](./READINESS.md)
- [Decisions](./DECISIONS.md)
- [MVP 1.0](./MVP-1.0.md)

Update those documents when a decision in this file changes. In particular, record decision history and status changes in `DECISIONS.md`; this document describes the current component-language strategy and does not replace the decision log.
