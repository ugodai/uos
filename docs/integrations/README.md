# UOS External Integration Architecture

**Status:** Proposed architecture; no integration described here is part of the UOS 1.0.0 MVP.

This directory specifies four optional integration boundaries. They extend UOS without redefining its computational notation, entity model, or existing System API.

| Integration | Primary responsibility | UOS architectural concern |
|---|---|---|
| [WASI](WASI.md) | Portable component execution and controlled host-resource access | Execution boundary |
| [IPFS](IPFS.md) | Content-addressed persistence and retrieval | Content storage and distribution |
| [TPM 2.0](TPM.md) | Hardware-protected keys, measurements, and attestation | Hardware-rooted trust |
| [seL4](SEL4.md) | Kernel-enforced isolation and capability-mediated resource access | Execution isolation |

## Shared principles

1. **UOS owns its semantics.** External systems implement mechanisms; they do not redefine `U(O,S)`, Atom, Quantum, Subject, Object, or Relation.
2. **Identity is not location.** A persistent UOS identity is distinct from a WASI handle, IPFS CID, TPM key, seL4 capability, memory address, or runtime identifier.
3. **References are not authority.** Possessing an identifier or reference does not by itself authorize an operation.
4. **Capabilities are not interchangeable.** UOS authorization, WASI resource handles, and seL4 capabilities have different semantics and lifetimes. Adapters must map them explicitly and conservatively.
5. **Fail closed at security boundaries.** Missing, invalid, stale, or unverifiable evidence must not silently grant access.
6. **Cryptographic claims require implementation and verification.** A planned interface is not a security guarantee.
7. **Optional means optional.** The existing single-instance UOS MVP must continue to operate without these integrations.
8. **No consensus claim.** None of these integrations turns the current MVP (a single-instance emulation) into a consensus mechanism.

## Dependency direction

The intended dependency direction is:

```text
UOS semantics and System API
          |
          v
Integration contracts and policy
          |
          +---- WASI adapter / component boundary
          +---- IPFS storage adapter
          +---- TPM 2.0 trust-service adapter
          +---- seL4 platform adapter
```

An integration may depend on UOS contracts, but UOS core semantics must not depend on a particular vendor, runtime, daemon, device, or kernel implementation.

## Implementation language and MVP boundary

The current MVP identifies WAT as its implementation language. These documents specify future boundaries only. A production WASI, IPFS, TPM, or seL4 adapter may require a host runtime, native system service, or separately maintained implementation. Such work must be proposed explicitly, versioned independently, and recorded in `docs/DECISIONS.md`; it must not be smuggled into the WAT-only MVP.

## Suggested implementation order

1. Specify and test the UOS-facing contracts without external dependencies.
2. Prototype WASI component execution and explicit resource grants.
3. Prototype IPFS serialization, CID verification, and retrieval.
4. Add TPM-backed key operations and attestation evidence.
5. Add an seL4 platform backend for kernel-enforced isolation.
6. Test the combined trust and execution path end to end.

This is a suggested order, not an accepted release commitment.
