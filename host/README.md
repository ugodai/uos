# Host B (component B) — selected, not started

Rust host that embeds Wasmtime to execute the canonical U-Machine WASM module, and the Rust ABCI adapter that
connects the application to CometBFT over a Unix Domain Socket.
See `docs/COMPONENTS-LANGS.md` (sections 4 to 6), `docs/CONSENSUS.md` and `docs/IPC.md`.

Nothing here may define or alter core semantics, identity rules or the canonical WASM interface.

Before implementation:
- Pin the exact CometBFT release and its ABCI Protobuf schema; do not assume a Rust ABCI crate supports the
  required methods without compatibility tests (`docs/COMPONENTS-LANGS.md`, section 6).
- Specify connection roles, concurrency and ordering (`docs/IPC.md`, section 6).
- Provide the module only the host capabilities that are explicitly specified; the core has no imports today.
- Control every consensus-relevant input: clocks, randomness, iteration order, concurrency.
- Run the shared test corpus under V8 and Wasmtime and compare return values, traps and linear memory byte for
  byte before any cross-runtime determinism claim.
- The core's exported interface (`docs/API.md`) is provisional until UDL and U-IR are frozen.
