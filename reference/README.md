# Reference model (component D) — not started, test-only

An independently expressed model of the core semantics for differential testing
(`docs/COMPONENTS-LANGS.md`, section 9). It must never be used in the consensus path.

Rules:
- Write it from the specification (`docs/`), not by transliterating `core/src/*.wat`.
- Same operation sequences go to the model and to the WASM module; compare return values, errors and,
  where the layout is meant to be identical, memory byte for byte.
- JavaScript, to reuse the existing test environment (`tests/lib/common.mjs`).
