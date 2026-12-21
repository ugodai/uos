# Tests

| Path | Purpose |
|---|---|
| `tests/lib/common.mjs` | shared harness: module loading (`$WASM` overrides the path), reporter, memory map, constants |
| `tests/core/run.mjs` | acceptance scenarios T1–T13 |
| `tests/core/capacity.mjs` | every table fills, overflow refused, no write outside zones |
| `tests/core/sha256.mjs` | SHA-256 against node:crypto; salt, draw and commitment formulas against an independent model |
| `tests/core/binary.mjs` | binary operations (closure atoms) against a BigInt model, malformed closures |
| `tests/core/fuzz.mjs` | random call sequences with invariants checked after every step |
| `tests/lib/ops.mjs` | random call-sequence generator/executor shared by the fuzz test and the trace generator |
| `tests/crossruntime/` | records a V8 trace and replays it on Wasmtime (`make crossruntime`, needs `pip install wasmtime`) |

Run all with `make check` (the cross-runtime check is separate because it needs the Python package).

Planned (see `docs/COMPONENTS-LANGS.md`, sections 4 and 9): differential tests against
`reference/`, host determinism tests, and cross-runtime tests of the Rust embedding.
