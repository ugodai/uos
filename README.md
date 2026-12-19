# UOS — U-Machine Operating System

Part of the UGODAI Network. UOS is the operating system for the U-Machine;
it is distinct from the fundamental operation `U` and from the U-Machine itself.

**Status:** v1.0.0 (MVP): single-instance, deterministic emulation; `make check` passes. **Not for consensus use** (non-cryptographic mixer).

## Notation (accepted)

    R = U(O, S)

- `O` — Atom (Symbol): the operation.
- `S` — Quantum (cell reference) or Atom: the data.
- `U` always yields a Quantum (cell). `I` collapses it, irreversibly, to an Atom.

## Layout

- `docs/ARCHITECTURE.md` — layers and components
- `docs/API.md` — System API 1.0
- `docs/INVARIANTS.md` — invariants and covering tests
- `docs/READINESS.md` — path to usable (1.1 plan, current status)
- `docs/DECISIONS.md` — accepted decisions vs. proposals vs. open questions
- `docs/MVP-1.0.md` — scope, memory map, System API, acceptance tests T1–T13
- `src/uos.wat` — WebAssembly Text implementation (WAT is the only implementation language)
- `tests/` — acceptance tests

## Build

    npm install wabt   # or use wabt's wat2wasm
    make     make    make make test   # Node >= 18

## Rules for contributors

1. Examples/explanations: pseudo-Lisp. Implementation: WAT.
2. Do not claim Turing completeness without a constructive proof.
3. Logical identity must not depend on physical addresses.
4. Do not present proposals as decisions; record them in `docs/DECISIONS.md`.
