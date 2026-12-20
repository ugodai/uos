# Inter-Process Communication: ABCI over Unix Domain Socket

> Status: Selected architecture; implementation pending  
> Scope: CometBFT ↔ Rust Host B / PoI application  
> Last updated: 2026-12-20

## 1. Decision

Use **Unix Domain Socket (UDS)** for local communication between CometBFT and the Rust ABCI application.

Use the ABCI protocol and the Protobuf schema corresponding to the exact pinned CometBFT release.

Do not use shared memory in the initial implementation.

## 2. Logical topology

```text
┌──────────────────────────┐
│      CometBFT (Go)       │
│                          │
│  BFT consensus and P2P   │
└────────────┬─────────────┘
             │
       ABCI over UDS
             │
┌────────────▼─────────────┐
│ Rust ABCI application    │
│                          │
│ Protocol adapter         │
│ PoI application contract │
│ Host B / Wasmtime        │
│ State and persistence   │
└──────────────────────────┘
```

This is a logical view. The exact process split between the ABCI server, Host B, and PoI internals may evolve, provided the protocol and semantic boundaries remain stable.

## 3. Why UDS

UDS provides a local, permission-controllable process boundary without requiring a network listener.

Benefits for the initial system:
- clear process isolation;
- straightforward request/response transport;
- OS-managed connection lifecycle;
- simpler operational and crash diagnosis than a custom shared-memory protocol;
- no need to design shared-memory ownership, synchronization, and recovery semantics.

UDS has transport and copying overhead. This is accepted initially; optimize only after profiling demonstrates a material bottleneck.

## 4. Why not shared memory initially

Shared memory would require additional design for:
- buffer ownership and lifetime;
- synchronization and memory ordering;
- concurrent readers/writers;
- backpressure;
- process crash detection and stale-buffer recovery;
- versioning and compatibility;
- protection against malformed or partially written shared data.

These costs are not justified before measurements show that UDS is a bottleneck.

Shared memory may be reconsidered later as an optimization, without changing U-Machine semantics or the internal PoI application contract.

## 5. Protocol and framing

The wire protocol is ABCI for the selected CometBFT release. Use the corresponding authoritative `.proto` definitions and generated Rust types.

Do not invent or independently redefine message framing. Follow CometBFT's documented ABCI socket transport requirements for the pinned version.

The exact CometBFT version and schema revision must be recorded in the implementation lock/configuration and tested in CI.

## 6. Connections and concurrency

The ABCI server must support the connection roles and concurrency model required by the selected CometBFT release. Do not assume that one sequential connection is sufficient.

Before implementation, verify:
- how many connections CometBFT opens;
- which request types use each connection;
- ordering guarantees within each connection;
- whether requests can be concurrent;
- which operations share application state;
- how the adapter serializes state-mutating operations;
- how read-only and mempool checks are isolated from committed state.

The server must not introduce nondeterministic state mutation through request scheduling.

## 7. Socket lifecycle and security

The implementation/deployment design must specify:
- socket path and directory ownership;
- filesystem permissions;
- startup ordering and readiness;
- stale socket cleanup;
- reconnect behavior;
- graceful shutdown;
- timeout policy;
- behavior when either process crashes;
- log and diagnostic correlation.

The socket must be accessible only to the intended local service identity. Do not expose the ABCI socket to untrusted local users.

## 8. Error handling and backpressure

The adapter must distinguish:
- malformed protocol messages;
- invalid application inputs;
- deterministic application rejection;
- transient transport failure;
- internal runtime failure;
- unrecoverable state/persistence failure.

Do not silently swallow panics or async task failures. Define how failures are surfaced to CometBFT and how the application recovers without changing committed state inconsistently.

Bound message sizes and queues. Backpressure behavior must be explicit.

## 9. Performance policy

Do not assume UDS is a performance bottleneck or that shared memory would materially improve end-to-end throughput.

Benchmark realistic ABCI request sizes and workloads. Measure:
- request/response latency;
- serialization/deserialization cost;
- queueing and scheduling;
- state execution time;
- persistence and commitment time.

Only consider shared memory if profiling identifies transport/copy overhead as a material contributor.

## 10. Related documents

- [Consensus](./CONSENSUS.md)
- [Components, Languages and Runtime Boundaries](./COMPONENTS-LANGS.md)
- [Architecture](./ARCHITECTURE.md)
