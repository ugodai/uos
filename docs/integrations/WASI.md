# U-WASI — WebAssembly System Interface Integration

**Status:** Proposed
**Scope:** Future integration; not implemented in UOS 1.0.0.

## 1. Purpose

U-WASI defines how UOS applications and services can execute as WebAssembly components and obtain explicitly granted host resources through the WebAssembly System Interface (WASI).

WASI is an execution-environment interface. It is not the UOS ontology, identity system, authorization policy, or source of semantic truth.

## 2. Goals

- Preserve the existing UOS core and System API.
- Support portable WebAssembly component execution through a selected WASI runtime.
- Expose host resources only through explicit, least-privilege grants.
- Keep UOS identities and Relations independent of component instances and runtime handles.
- Make runtime, WASI-version, and interface dependencies explicit.

## 3. Non-goals

- Replacing the UOS core with WASI.
- Treating a WASI handle as a UOS identity or authorization token.
- Assuming sandboxing proves application correctness or semantic authorization.
- Mandating one runtime or WASI version before a compatibility prototype.

## 4. Architectural boundary

```text
UOS application / service
          |
     UOS System API
          |
      U-WASI host
       adapter
          |
 WebAssembly Component Model
          |
      WASI runtime
          |
 Explicitly granted host resources
```

The adapter may run outside the current WAT module. The current WAT-only MVP contract remains unchanged unless a separate decision explicitly revises it.

## 5. Responsibility split

| Concern | Owner |
|---|---|
| UOS operation semantics and state | UOS core |
| Subject, Object, Relation identity | UOS core / identity model |
| Semantic authorization and invariants | UOS policy boundary |
| Component ABI and resource imports | Component Model / WASI |
| Sandboxing and execution | WASI runtime and host platform |
| Physical resource implementation | Host environment |

Runtime isolation and UOS authorization are complementary controls, not substitutes.

## 6. Capability and resource mapping

A UOS policy decision may authorize the adapter to provide a narrowly scoped WASI resource or interface. The resulting WASI resource handle is an implementation-level access path; it is not itself proof that the caller satisfies every UOS semantic condition.

| UOS concept | Possible WASI-side representation | Constraint |
|---|---|---|
| Subject | Component instance / authenticated invocation context | Not equivalent to a UOS Subject identity |
| Object | Resource exposed through an imported interface | Resource identity remains UOS-managed where applicable |
| Relation | UOS-managed semantic record | No direct generic WASI equivalent |
| Capability | Explicit grant translated into restricted resource access | No implicit authority conversion |
| Execution context | Component instance and runtime state | Runtime identity is not persistent identity |

The adapter must avoid ambient authority. It must not expose unrestricted filesystem, network, clock, randomness, or process access by default.

## 7. Component lifecycle

The proposed lifecycle is:

1. Resolve the component artifact and its declared interface/version requirements.
2. Validate the artifact format and any configured integrity/provenance evidence.
3. Establish the invocation Subject and applicable UOS policy context.
4. Evaluate requested resource grants before instantiation or before the relevant resource is exposed.
5. Instantiate the component with only the approved imports/resources.
6. Execute calls through a versioned adapter contract.
7. Revoke or close resources when the grant or component lifetime ends, to the extent supported by the runtime.
8. Record required audit/provenance events without leaking secrets.

## 8. Version and runtime strategy

Target the WebAssembly Component Model and select a reference runtime through a documented compatibility decision. WASI Preview 2 / WASI 0.2 and newer WASI releases must be evaluated against the chosen runtime and toolchain; do not assume interface or async-model parity across versions.

The adapter must declare supported WASI interfaces and versions. Unsupported imports must fail explicitly rather than being silently emulated with broader host privileges.

## 9. Error model

At minimum, distinguish:

- invalid component or incompatible interface;
- unsupported WASI version or import;
- policy denial;
- unavailable host resource;
- resource revoked or expired;
- runtime trap or component failure;
- adapter/internal failure.

A failed authorization or resource acquisition must not leave a partially committed protected UOS state transition.

## 10. Security requirements

- Default deny for host resources.
- Least privilege and explicit resource grants.
- No implicit equivalence between WASI handles and UOS capabilities.
- Validate component/interface compatibility before execution.
- Bound resource lifetime and close resources on teardown.
- Treat component input and output as untrusted until validated by UOS rules.
- Do not claim cryptographic identity, attestation, or provenance from WASI alone.
- Keep secrets out of logs and diagnostic errors.

## 11. Proposed interface shape

The final WIT package must be derived from the existing UOS System API, not invented independently. The following is a conceptual shape, not a committed ABI:

```wit
package ugodai:uos@0.1.0;

interface invocation {
    record operation-request {
        operation: u32,
        subject-ref: u32,
        input-ref: u32,
    }

    record operation-result {
        result-ref: u32,
    }

    invoke: func(request: operation-request)
        -> result<operation-result, uos-error>;

    variant uos-error {
        invalid-reference,
        unauthorized,
        unsupported-operation,
        execution-failed,
    }
}
```

The integer references above are placeholders only. Before implementation, define their width, lifetime, validation, ownership, and relationship to the current memory map and System API. Do not expose raw memory offsets as durable identities.

## 12. Acceptance tests

| ID | Scenario | Expected result |
|---|---|---|
| T-WASI-01 | Instantiate compatible UOS component | Component starts successfully |
| T-WASI-02 | Invoke an existing UOS operation through adapter | Result matches core behavior |
| T-WASI-03 | Provide an explicitly granted resource | Only granted operations succeed |
| T-WASI-04 | Request an ungranted resource | Denied; no protected state change |
| T-WASI-05 | Present a WASI handle as UOS authority | No implicit authorization |
| T-WASI-06 | Runtime lacks an optional WASI interface | Clear unsupported/unavailable error |
| T-WASI-07 | Component traps during invocation | Failure is contained; state invariants hold |
| T-WASI-08 | Close or revoke resource grant | Subsequent access is denied where revocation is supported |

## 13. Open decisions

- Reference runtime and supported versions.
- Whether the first adapter wraps the current core module or composes it as a Component Model component.
- Exact WIT package and versioning policy.
- Resource-grant representation and revocation semantics.
- Whether async interfaces are required in the first integration milestone.
