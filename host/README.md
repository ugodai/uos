# Host (component B) — not started

Go host embedded in the Cosmos SDK node. See `docs/COMPONENTS.md` (sections 4 and 9).

Scope when started: run the core module through an embedded WASM runtime, deliver epoch seeds from consensus,
move chains between QEDs, drive verification. Nothing here may define or alter core semantics.

Rules:
- The WASM runtime is not selected (candidates and criteria: COMPONENTS.md, section 4).
- Treat the core's exported interface (`docs/API.md`) as provisional until UDL/U-IR are frozen.
- Determinism outside the core (map order, goroutines, time) is this component's responsibility.
- Before relying on any runtime, run the shared corpus against it and compare linear memory byte for byte
  (COMPONENTS.md, section 8).
