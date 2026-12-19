# Decisions

## Accepted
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

## Proposals (not yet accepted)
- QEM lives inside each QED.
- Group salt = H(sorted member salts).

## Open
- Binary ops (`add`): list-in-cell vs currying. Turing completeness unproven.
- Formal definition of Quantum superposition; Relation as separate entity?
- Groups across QED (QSI protocol); QSI trust boundary.
- Which invariants PoI verifies; PoI vs CometBFT integration.
- Segmentation (SegmentID/PageID/NodeID) and capacity.
