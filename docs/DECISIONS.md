# Decisions

This log distinguishes accepted architectural decisions from proposals and unresolved implementation questions. Historical decisions are retained where useful; superseded choices are marked explicitly.

## Accepted

### U-Machine semantics and core

- `U(O,S)`: `O` = Atom (operation), `S` = Quantum or Atom (data). `O` is always Atom.
- Quantum = reference to a cell in quantum storage. `U` returns a Quantum.
- `I` = collapse: irreversible; repeated `I` returns the same Atom.
- No-Cloning: Quantum references are use-once (linear). Basis atoms `|0>`, `|1>` copy freely; superposition atoms are linear.
- Symbol/Integer/Bytes are links into a dictionary; vectors/gates live in a Vector Store (similarity search allowed, fidelity metric, deterministic exact scan if it affects state).
- Cell kinds: E (collapse whole chain), C (one layer / correlated in groups).
- Entanglement groups: shared state; collapsing one member collapses all (C: correlated result, E: own chain).
- QED = separate WASM instance with its own linear memory.
- QM = abstract interface; implementations: QM-emu (WASM), PQM (hypothetical), physical QM.
- U-Node = 128 bits; salts stored in a parallel QM table.
- First draw is final; draw only in an epoch strictly later than the cell's creation epoch; `H(epoch, seed)` commitment.
- `Q^-1` variant B1: consumes the measured cell, returns a new Quantum with probability p.
- UDL (pseudo-Lisp syntax, WASM target) is the description language.
- Hash: SHA-256 (single block), domain-separated; commitments are 256-bit, salts are truncated to 64 bits.
- Keep Core (A) in hand-written WAT while it remains small and auditable.
- Host-language type systems do not enforce Object/Subject identity or numeric-reference linearity; the core must enforce these invariants.
- Keep the independent JavaScript reference model test-only.
- Do not introduce another language into the core before semantics are frozen. Preserve UDL → U-IR → WASM backend ordering.
- Do not claim universal WASM determinism. Current evidence: V8/Node, Wasmtime through Python bindings, and Host B's Rust embedding (Wasmtime 51.0.2; Cranelift, Winch, Pulley; with and without fuel) agree byte for byte on one recorded corpus (`READINESS.md`); other versions, the release profile and other platforms are untested.

### Standalone Host B and runtime

- **Selected:** standalone Host B is implemented in Rust.
- **Selected:** Wasmtime is the standalone Host B WASM runtime.
- **Selected:** the canonical U-Machine executable remains WASM; host language must not define core semantics or format.
- **Selected:** the standalone architecture does not require Cosmos SDK.

### Consensus and IPC

- **Selected:** PoI is the U-Machine-owned consensus and invariant architecture.
- **Selected:** CometBFT is the initial BFT coordination/finality backend, integrated through ABCI.
- **Selected:** the CometBFT-specific integration is isolated behind a replaceable Rust consensus adapter.
- **Selected:** CometBFT and the Rust ABCI application communicate over Unix Domain Socket.
- **Selected:** use the Protobuf schema corresponding to the pinned CometBFT release.
- **Selected:** shared memory is not used in the initial IPC design.
- **Selected:** no Go Gateway is introduced between CometBFT and Rust Host B.

These decisions define the architecture baseline. They do not claim that Rust Host B, the ABCI adapter, PoI, or distributed consensus are already implemented or production-ready.

## Superseded decisions

- **Superseded:** Go Host B embedded in Cosmos SDK.
- **Superseded:** Cosmos SDK as the standalone UGODAI node application framework.
- **Superseded:** PoI replacing CometBFT immediately as the initial consensus engine. The current baseline instead uses CometBFT as the initial BFT backend behind a PoI-owned architecture; the complete PoI protocol remains to be specified.

The historical rationale and current direction are documented in `docs/COMPONENTS-LANGS.md` and `docs/CONSENSUS.md`.

## Proposals (not yet accepted)

- QEM lives inside each QED.
- Group salt = `H(sorted member salts)`.
- Specific persistent storage engine and page/index layout.
- Specific canonical state commitment construction.
- Specific gas/resource accounting model.
- Wasmtime fuel is not independent of the compilation strategy (observed with =51.0.2: Winch meters differently from Cranelift and Pulley). A consensus gas schedule must pin the strategy and Wasmtime version, or meter per exported call.
- Detailed cryptographic identity, key management, and CIE implementation.
- Binary operations by currying with closure atoms: `U(add, 3)` yields an Atom `Closure(add, 3)`; `U(Closure(add,3), 4)` yields 7. Keeps "O is always Atom"; needs no new cell structure. Implemented in 1.1-dev (`core/src/05-primitives.wat`, `tests/core/binary.mjs`) for Integer add, sub, mul; awaiting confirmation. The alternative (arguments as a list inside a cell) is not implemented.

## Open

- Turing completeness is unproven. Integer arithmetic exists (see the proposal above), but there are no conditionals and no recursion or iteration, which a constructive proof would need.
- Formal definition of Quantum superposition.
- Groups across QED (QSI protocol); QSI trust boundary.
- Exact CometBFT release and matching ABCI schema.
- Rust ABCI server implementation and compatibility of candidate crates.
- ABCI connection concurrency and request ordering.
- PoI protocol: validator/evidence model, invariant set, proposal validity, agreement, and finality semantics.
- Which component executes transitions and which verifies them.
- Canonical state commitment and serialization boundary.
- State persistence and recovery model.
- Deterministic epoch/seed derivation. The seed must be unknown when cells are created and must not be biasable by a block proposer (for example by choosing block contents).
- Content-addressed AtomID, 256-bit seeds, hiding commitments (the core currently uses 64-bit seeds).
- Relation identity versus use-once cells: Relations are declared first-class with persistent identity and may take part in further Relations, but a Quantum cell is consumed by its first use as S. How persistent Relation identity relates to linear cells (and whether a Relation is a cell, an Atom, or a separate entity) is not defined.
- Resource/gas accounting and Wasmtime configuration.
- Protocol and execution-module version coordination.
- Segmentation (SegmentID/PageID/NodeID) and capacity.
- Criteria that would trigger replacing or generating the WAT core.
