# Host B (component B): milestone H0 implemented

Rust host that embeds Wasmtime to execute the canonical U-Machine WASM module, and (later) the ABCI adapter that
connects the application to CometBFT over a Unix Domain Socket.
See `docs/COMPONENTS-LANGS.md` (sections 4 to 6), `docs/CONSENSUS.md` and `docs/IPC.md`.

Nothing here may define or alter core semantics, identity rules or the canonical WASM interface.

## What exists (H0)
`uos-host` crate: `src/lib.rs` (library), `src/bin/replay.rs`, `tests/core.rs`.

- **Module pinning.** `CoreModule` refuses a module whose SHA-256 differs from the expected one.
- **No imports.** A module that declares any import is refused; the core has none.
- **Resource limits.** One instance, one memory of exactly 64 KiB, growth trapped. Optional per-call fuel.
- **Restricted engine.** SIMD, relaxed SIMD, multi-memory and memory64 are off; threads are not compiled in.
  Bulk memory stays on (the core uses `memory.fill`).
- **State = linear memory.** The core's globals are immutable, so its whole state is the 64 KiB memory:
  `state_sha256()` is a state commitment, `snapshot()`/`restore()` copy it, and `call_transactional()` rolls the
  state back when a call traps or runs out of fuel (a trapped instance is otherwise left in an undefined state).
- **Strict arguments.** Values that do not fit the export's i32/i64 parameter are rejected, never truncated.
- **Strategies.** Cranelift (default). Winch and Pulley (an interpreter) behind the cargo features `winch` and `pulley`,
  for determinism checks only.
- **`replay`.** Replays a trace recorded on V8 (`tests/crossruntime/gen_trace.mjs`) and compares every return value and
  the SHA-256 of the whole memory after every step. `--fuel N` turns metering on and prints a per-operation fuel report;
  `--strategy` selects the compilation strategy. Exit codes: 0 identical, 1 differences, 2 refused or error.

Evidence and its limits: `docs/READINESS.md` (Host B evidence).

## Build and run
Rust 1.97 or newer (the crate pins `wasmtime =51.0.2`). The core must be built first (`make` in the repository root).

    make host-test                 # cargo test
    make host-replay               # V8 trace replayed on the Rust embedding (Cranelift)
    make host-replay-strategies    # the same with Winch and Pulley, and with fuel metering

## Not here yet (all open design items)
- Persistence format and storage of state (what leaves the memory, and where it is kept).
- Gas schedule. Note: Wasmtime fuel is not independent of the compilation strategy (see READINESS.md).
- Epoch and seed delivery, and how the seed is derived from consensus output.
- The ABCI adapter. Before starting it: pin the exact CometBFT release and its ABCI Protobuf schema, and verify the
  chosen Rust ABCI crate with compatibility tests (`docs/COMPONENTS-LANGS.md`, section 6); do not assume a crate supports
  the required methods. Specify connection roles, concurrency and ordering (`docs/IPC.md`, section 6).
- Versioned host API; the core's exported interface (`docs/API.md`) stays provisional until UDL and U-IR are frozen.
- Determinism outside the core: clocks, randomness, iteration order and concurrency in host code.
