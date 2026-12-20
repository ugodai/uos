# Tests

| Path | Purpose |
|---|---|
| `tests/lib/common.mjs` | shared harness: module loading (`$WASM` overrides the path), reporter, memory map, constants |
| `tests/core/run.mjs` | acceptance scenarios T1–T13 |
| `tests/core/capacity.mjs` | every table fills, overflow refused, no write outside zones |
| `tests/core/sha256.mjs` | SHA-256 against node:crypto; salt, draw and commitment formulas against an independent model |
| `tests/core/fuzz.mjs` | random call sequences with invariants checked after every step |

Run all with `make check`. Planned (see `docs/COMPONENTS.md`, section 10): differential tests against
`reference/`, cross-runtime tests, host determinism tests.
