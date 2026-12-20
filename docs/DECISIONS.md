# Decisions

## Accepted

### Machine
- `U(O,S)`: O = Atom (operation), S = Quantum or Atom (data). O is always Atom.
- Quantum = reference to a cell in quantum storage. U returns a Quantum.
- `I` = collapse: irreversible; repeated `I` returns the same Atom.
- No-Cloning: Quantum refs are use-once (linear). Basis atoms |0>,|1> copy freely; superposition atoms are linear.
- Symbol/Integer/Bytes are links into a dictionary; vectors/gates live in a Vector Store (similarity search allowed, fidelity metric, deterministic exact scan if it affects state).
- Cell kinds: E (collapse whole chain), C (one layer / correlated in groups).
- Entanglement groups: shared state; collapsing one member collapses all (C: correlated result, E: own chain).
- QED = separate WASM instance with its own linear memory.
- QM = abstract interface; implementations: QM-emu (WASM), PQM (hypothetical), physical QM.
- U-Node = 128 bits; salts stored in a parallel QM table.
- First draw is final; draw only in an epoch strictly later than the cell's creation epoch; `H(epoch, seed)` commitment.
- `Q^-1` variant B1: consumes the measured cell, returns a new Quantum with probability p.
- UDL (pseudo-Lisp syntax, WASM target) is the description language.
- Hash: SHA-256 (single block), domain-separated; commitments 256-bit, salts truncated to 64 bits (1.1).

### Architecture (2026-12-20, see `docs/COMPONENTS.md`)
- UGODAI is a standalone node built on the Cosmos SDK; PoI replaces CometBFT as the consensus engine.
- The ABCI++ method list in early specifications describes integration with CometBFT; it is not the PoI integration boundary.
- Core (A): hand-written WAT while it stays small and auditable; revisit triggers are in COMPONENTS.md, section 3.
- Host (B): Go, embedded in the node, with an embedded WASM runtime. The runtime is selected later by evaluation.
- Reference model (D): test-only, never in the consensus path.
- No second implementation language in the core before the semantics are frozen. Order: UDL, U-IR, WASM backend, host integration.
- Cross-runtime determinism is claimed only after identical sequences run on the candidate runtimes with byte-for-byte memory comparison. Today only V8/Node is tested.

## Considered, not selected
- Rust + Wasmtime as the host (revisit only if the Cosmos SDK dependency is dropped).
- CosmWasm-style integration (would reintroduce Rust at the host boundary; its structure should be re-verified before reconsidering).

## Proposals (not yet accepted)
- QEM lives inside each QED.
- Group salt = H(sorted member salts).
- Binary operations by currying with closure atoms: `U(add, 3)` yields an Atom `Closure(add, 3)`; `U(Closure(add,3), 4)` yields 7. Keeps "O is always Atom"; needs no new cell structure.

## Open
- Binary ops and the rest of what Turing completeness needs (conditionals, recursion); completeness is unproven.
- Formal definition of Quantum superposition; Relation as separate entity?
- Groups across QED (QSI protocol); QSI trust boundary.
- Which invariants PoI verifies; language and process model of the PoI engine.
- Cosmos SDK v2: stability as of today (sources reviewed showed beta components) and the fallback if unsuitable.
- Choice of WASM runtime for the Go host (wazero or another) and its determinism on the shared corpus.
- State commitment and what the SDK store persists; gas accounting; epoch-seed derivation from consensus output.
- Segmentation (SegmentID/PageID/NodeID) and capacity beyond one page.
- Content-addressed AtomID; 256-bit seeds; hiding commitments.
