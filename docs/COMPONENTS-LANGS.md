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
- support a UGODAI node built on the Cosmos SDK, with Proof of Invariant (PoI) as its own consensus mechanism;
- use an independent reference model to strengthen testing without putting a second implementation in the consensus path.
 
## 2. Component map
 
| Component | Responsibility | Current language / technology | Status |
|---|---|---|---|
| Core (A) | Defines and executes the minimal U-Machine instruction semantics | Hand-written WAT | Current implementation direction |
| Host (B) | Provides the runtime integration, the I/O boundary, epoch and seed delivery, chain transfer between QEDs, and node-facing services | Go + embedded WASM runtime (candidate: wazero) | Language decided; runtime selection pending evaluation |
| Node framework | Application framework, modules, state store | Cosmos SDK (Go) | Decided; version and stability to be confirmed (see section 9) |
| Reference Model (D) | Independently models semantics for differential testing | JavaScript (existing test environment) | Test-only |
| UDL | User/developer-facing language for describing U-Machine programs or structures | Not selected / semantics first | Planned |
| U-IR | Language-independent intermediate representation | Specification first; implementation language later | Planned |
| WASM backend | Compiles or lowers U-IR into the canonical executable module | WASM output; backend implementation language not yet selected | Planned |
| Consensus integration | Validates and agrees on state transitions | PoI engine replacing CometBFT as the consensus engine | Architectural direction decided; details remain open |
 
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
 
## 4. Host (B): Go, embedded in the Cosmos SDK node
 
### Decision
 
The UGODAI node is built on the Cosmos SDK, with PoI replacing CometBFT as the consensus engine (see section 9). The host therefore lives in the same Go process and lifecycle as the node. **The host language is Go.**
 
The host must not influence the U-Machine instruction semantics, U-IR, or the canonical WASM module format. The core is not rewritten in Go; Go only embeds and drives the WASM module.
 
### WASM runtime inside the host
 
The runtime is **not yet selected**. Candidates:
 
| Candidate | Notes | Status |
|---|---|---|
| wazero | Pure Go, no CGO. Its documentation states compliance with WebAssembly Core 1.0 and 2.0 and offers an interpreter and a compiler mode | Not evaluated by this project. The core uses bulk-memory instructions (`memory.fill`), a Wasm 2.0 feature, so support must be tested, not assumed |
| Wasmtime via Go bindings | Provides configuration for deterministic execution (NaN canonicalization, relaxed SIMD, fuel) | Not evaluated; binding maturity and CGO implications unknown |
 
Selection criteria:
 
- byte-for-byte identical results to the other runtimes on the shared test corpus (section 8);
- no non-deterministic imports available to the module (the core currently has no imports);
- acceptable operational footprint (CGO or not);
- a workable gas-accounting strategy (see section 9, open questions).
 
### Considered, not selected
 
- **Rust + Wasmtime host.** This was the preferred direction for a standalone node that owns the WASM execution lifecycle. It is not selected, because the node, the SDK, and the consensus integration point are in Go, and a Rust host would add an FFI boundary without a corresponding benefit. Revisit only if the Cosmos SDK dependency is dropped.
- **CosmWasm-style integration.** To our understanding, CosmWasm pairs a Go chain with a separately implemented Rust VM. Adopting that model would reintroduce Rust at the host boundary. This understanding has not been re-verified here; confirm before relying on it.
 
### What Go does not solve
 
Choosing a deterministic WASM core does not make the node deterministic. Non-determinism now concentrates in the Go host and the consensus engine: map iteration order, goroutine scheduling, wall-clock time, and any unseeded randomness. Host and consensus code that influences state must be written and reviewed with this in mind. The core's determinism guarantees apply only to the core.
 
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
 
Host-language type systems, including Go's and Rust's, do not by themselves establish the separation of Object and Subject identities in U-Machine.
 
The relevant references are numeric cell indices in a table, not host-language values with distinct ownership or type identities. Consequently, no host-language type system or trait structure can be treated as the enforcement mechanism for U-Machine's identity or linearity rules.
 
**The core must enforce the relevant invariants.**
 
In particular:
 
- Object and Subject identity rules must be defined by the machine semantics.
- Numeric references must be validated against the relevant table and state.
- Linearity constraints must be checked by core operations.
- Host-language wrappers may improve ergonomics or catch mistakes early, but they are not the source of truth.
 
Do not claim that a host-language type system prevents Object and Subject identity confusion.
 
## 7. Language freeze and implementation order
 
### Decision
 
Do not introduce a second implementation language into the core before the semantics are frozen.
 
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
 
The host language (Go) is fixed by the deployment architecture, but it must not leak into or determine:
 
- UDL semantics;
- U-IR structure;
- the canonical WASM interface;
- Object, Subject, or Relation identity rules;
- memory layout or state-transition semantics.
 
The core format must remain language-independent.
 
### Practical consequence
 
Do not start a Go or Rust rewrite of the core while UDL and U-IR semantics are still changing. Continue with the small WAT core and the existing JavaScript test environment until the relevant contracts are stable. Host work in Go may proceed against the current WASM interface, but it must treat that interface as provisional.
 
## 8. Cross-runtime determinism
 
### Current evidence
 
The WASM module has currently been tested on V8 through Node.js.
 
Therefore, the supported statement is:
 
**The current module has been exercised on V8/Node. Cross-runtime determinism across all WASM engines has not yet been established.**
 
Do not claim universal WASM determinism on the basis of V8-only tests.
 
### Required validation
 
Run the same test sequences against:
 
- V8 through Node.js;
- the runtime(s) under evaluation for the Go host (wazero in interpreter mode and in compiler mode);
- optionally Wasmtime, as an additional independent engine.
 
For each test case, compare:
 
- initial memory;
- operation inputs and ordering;
- return values;
- error or trap behavior;
- final linear memory, byte-for-byte where the memory contract requires equivalence.
 
The test corpus should include deterministic fixed vectors as well as seeded randomized sequences. Record runtime versions, module hash, test seed, and result so that failures can be reproduced.
 
The Go-hosted runtimes should be exercised from Go test code, because that is the configuration the node will use. A Python `wasmtime` package or other convenient harness is only a test option; its availability or use is not itself evidence of determinism.
 
### Limits of the claim
 
Passing a finite cross-runtime test suite is useful empirical evidence, not a proof for every possible execution.
 
A broader claim requires a clearly specified deterministic subset and an audit of all observable sources of nondeterminism, including host calls, clocks, randomness, floating-point behavior if used, and runtime-dependent behavior. The core currently uses no floating point and no imports, which narrows the audit for the core but not for the host.
 
## 9. Consensus boundary: PoI on the Cosmos SDK
 
### Architectural direction
 
The UGODAI node is a standalone node built on the Cosmos SDK. Proof of Invariant (PoI) is its own consensus mechanism: it is intended to be the primary consensus, not an overlay on CometBFT.
 
### What the Cosmos SDK documentation says
 
The Cosmos SDK v2 architecture decision record (ADR 75, which is in draft status) describes the consensus component as swappable: CometBFT is the default engine, but other engines can be used. It also states that ABCI, vote extensions, and PrepareProposal/ProcessProposal are CometBFT primitives to which v2 is not tied.
 
Consequences for this project:
 
- The ABCI++ methods listed in early UGODAI specifications (PrepareProposal, ProcessProposal, ExtendVote, VerifyVoteExtension, FinalizeBlock, Commit) describe integration with CometBFT. They are not the integration boundary for PoI. The boundary is the SDK's consensus component.
- Feasibility is indicated, not proven: a third-party engine advertises itself as a drop-in replacement for CometBFT on SDK v2. This project has not evaluated it.
 
### Version risk (not resolved)
 
In the sources reviewed for this record, the v2 core components carried beta versions. Whether SDK v2 is stable as of this record's date has **not** been established. Do not bind the architecture to v2 APIs until its release status is confirmed. If v2 is not suitable, the fallback (a v0.5x SDK line with a modified consensus integration) must be assessed separately; no assessment has been made.
 
### Language of the PoI engine
 
This record does not decide the implementation language of the PoI engine. If it is implemented in-process under the SDK's consensus component, it is Go. If it were out-of-process, it could be another language. Until decided, do not state that PoI is or is not in Go.
 
### Open questions
 
The following require explicit design and validation before implementation claims are made:
 
- What exact state transition or invariant evidence does PoI validate?
- Which component executes transitions and which component verifies them?
- What is the canonical state commitment and serialization boundary (for example, a hash over a QED's linear memory, or content-addressed pages)?
- What does the Cosmos SDK store persist: a snapshot of core memory, or individual structures?
- How are protocol versions and execution-module versions coordinated?
- How is the epoch seed derived from consensus output, so that it is unpredictable when cells are created?
- What gas or resource-accounting model applies to core calls? The core's loops are bounded by construction (fixed table sizes), but no accounting model has been designed, and metering support of the selected runtime has not been checked.
- How does the SDK module lifecycle relate to PoI finality?
 
## 10. Testing strategy
 
| Test class | Primary target | Purpose |
|---|---|---|
| Core invariant tests | WAT module | Validate identity, reference, and state invariants |
| Fuzzing | WAT module | Explore operation sequences and boundary conditions |
| Differential tests | WAT module vs. JS reference model | Detect semantic disagreement |
| Cross-runtime tests | V8 vs. Go-hosted runtime(s), optionally Wasmtime | Detect runtime-dependent behavior |
| Host determinism tests | Go host and consensus code | Detect non-determinism outside the core (map order, concurrency, time) |
| Reproducibility tests | Build pipeline | Verify source-to-binary reproducibility |
| Consensus tests | PoI components | Validate agreement and state-transition rules |
 
These test classes are complementary. Passing invariant fuzzing does not replace differential testing, and passing cross-runtime tests does not establish consensus correctness.
 
## 11. Decision summary
 
### Accepted decisions
 
1. Keep Core (A) in hand-written WAT while it remains small and auditable.
2. The UGODAI node is a standalone node built on the Cosmos SDK, with its own PoI consensus replacing CometBFT as the consensus engine.
3. The host (B) is written in Go and embedded in the Cosmos SDK node, with an embedded WASM runtime. The runtime is selected later by evaluation.
4. Keep heterogeneous implementation (D) test-only.
5. Do not introduce a second language into the core before semantics are frozen.
6. Keep UDL → U-IR → WASM backend as the implementation sequence.
7. Treat V8/Node as the only currently tested runtime; validate the candidate Go-hosted runtime(s) with identical sequences and byte-for-byte memory comparisons before making cross-runtime claims.
8. Treat PoI as the primary consensus mechanism, not as a CometBFT overlay. The early ABCI++ method list does not define the PoI integration boundary.
 
### Considered, not selected
 
- Rust + Wasmtime as the host language (revisit only if the Cosmos SDK dependency is dropped).
- CosmWasm-style integration (would reintroduce Rust at the host boundary; to be re-verified before reconsidering).
 
### Open / pending validation
 
- Choice of WASM runtime for the Go host (wazero or alternative) and its determinism on the shared corpus.
- Stability and suitability of Cosmos SDK v2, and the fallback if unsuitable.
- Language and process model of the PoI engine.
- The PoI protocol and its state-transition / verification boundary.
- State commitment, what the SDK store persists, gas accounting, and epoch-seed derivation.
- The final UDL and U-IR semantic contracts.
- The criteria that would trigger replacing or generating the WAT core.
 
## 12. Related documents
 
- [Architecture](./ARCHITECTURE.md)
- [API](./API.md)
- [Invariants](./INVARIANTS.md)
- [Readiness](./READINESS.md)
- [Decisions](./DECISIONS.md)
- [MVP 1.0](./MVP-1.0.md)
 
Update those documents when a decision in this file changes. In particular, record decision history and status changes in `DECISIONS.md`; this document describes the current component-language strategy and does not replace the decision log.
 
