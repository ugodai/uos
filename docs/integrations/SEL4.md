# U-seL4 — seL4 Microkernel Integration

**Status:** Proposed
**Scope:** Future platform integration; not implemented in UOS 1.0.0.

## 1. Purpose

U-seL4 defines a possible platform backend in which seL4 supplies kernel-enforced isolation, address-space management, IPC, scheduling primitives, and capability-mediated access to kernel objects for selected UOS components.

seL4 is a microkernel, not a drop-in runtime for the current WebAssembly module. Integrating UOS with seL4 requires a platform port, user-level services, and a carefully specified boundary between UOS semantics and kernel mechanisms.

## 2. Goals

- Explore seL4 as a trusted isolation substrate for UOS services.
- Map selected UOS resource grants to least-privilege seL4 capabilities.
- Keep UOS logical identity independent of TCBs, CSpaces, object slots, and physical memory.
- Use seL4's documented kernel interfaces rather than reproducing kernel security mechanisms in UOS.
- Preserve the ability to run the current UOS emulator on other hosts.

## 3. Non-goals

- Replacing UOS semantics with seL4 object semantics.
- Claiming UOS is formally verified because it runs on seL4.
- Treating every UOS Subject as exactly one seL4 TCB.
- Treating a capability slot or CPtr as a persistent identifier.
- Assuming kernel isolation alone enforces application-level semantic invariants.

## 4. Architectural position

```text
UOS applications and services
             |
     UOS semantic services
             |
   U-seL4 platform adapter
             |
       seL4 user space
             |
          seL4 kernel
             |
           hardware
```

The UOS core may run as one or more user-level components, depending on the chosen deployment. The adapter and service decomposition must be validated against actual seL4 boot, memory-management, IPC, and runtime requirements.

## 5. Concept mapping

| UOS concept | Possible seL4 mechanism | Important distinction |
|---|---|---|
| Subject | Application/service identity plus one or more TCBs | A Subject is not a TCB |
| Execution context | TCB and address-space state | Runtime context is not persistent identity |
| Memory Object | Frames and VSpace mappings | Physical frame identity is not logical Object identity |
| Capability | UOS authorization decision represented by a restricted kernel capability grant | Different capability semantics and lifecycle |
| Relation | UOS-managed relation; may describe IPC or resource association | No generic seL4 Relation object |
| IPC | Endpoint/notification and message protocol | IPC authority does not establish semantic authorization by itself |
| Resource authority | CSpace-held capabilities | CPtr/slot values are local references, not durable IDs |

This table is an adapter guide, not a claim of one-to-one equivalence.

## 6. Capability translation

A UOS policy decision may cause a trusted platform service to mint, copy, or distribute a restricted seL4 capability. The adapter must ensure:

1. The UOS Subject and requested operation are authenticated in the current invocation context.
2. UOS policy authorizes the specific Object/Relation/action.
3. The seL4 capability refers to the intended kernel object and grants no more rights than approved.
4. Capability transfer follows explicit delegation rules.
5. Revocation is implemented through a defined mechanism (for example, capability derivation/revocation structures or controlled teardown), not assumed from deleting a UOS record.
6. Kernel references never escape as persistent UOS identities.

A capability that has already been copied into another CSpace may not be revoked merely by deleting the original user-space handle. The design must account for derivation, authority distribution, and revocation semantics.

## 7. Isolation model

Candidate isolation boundaries include:

- separate address spaces for security-sensitive services;
- separate TCBs for independently scheduled execution;
- restricted CSpaces containing only required capabilities;
- controlled IPC endpoints;
- memory mapping policies for shared buffers;
- explicit lifecycle and teardown procedures.

The actual decomposition must minimize the trusted computing base and avoid granting a generic manager service unrestricted authority without a documented reason.

## 8. Determinism and scheduling

seL4 provides kernel mechanisms; it does not automatically make a UOS deployment deterministic. Scheduling, interrupts, device behavior, concurrency, IPC ordering, and external inputs can affect execution.

If deterministic replay or reproducibility is required, UOS must define the relevant execution model and record or constrain nondeterministic inputs. Do not infer determinism from using seL4.

## 9. Verification boundary

seL4 has formal verification results for specific kernel versions, configurations, and assumptions. Those results do not automatically extend to UOS, its adapters, device drivers, user-level services, or application code.

Any UOS assurance claim must identify:

- exact seL4 version and configuration;
- hardware and boot assumptions;
- trusted user-level components;
- adapter code and verification status;
- properties actually proved or tested;
- excluded components and residual risks.

## 10. Boot and platform dependencies

A practical port must select and document:

- supported architecture and board/platform;
- boot path and bootloader assumptions;
- seL4 configuration and kernel build;
- initial task/root task responsibilities;
- memory and device management services;
- timer, interrupt, and console support;
- IPC and scheduling configuration;
- build and reproducibility process.

These are platform-port decisions and should not be hidden inside the generic UOS core specification.

## 11. Error and failure model

The adapter must distinguish policy denial, missing capability, invalid object reference, IPC failure, component death, resource exhaustion, and kernel/platform failure. On service failure, protected state transitions must remain consistent; recovery must not silently broaden authority.

## 12. Acceptance tests

| ID | Scenario | Expected result |
|---|---|---|
| T-SEL4-01 | Start isolated UOS service | Service runs in intended address space/TCB context |
| T-SEL4-02 | Grant least-privilege resource capability | Only granted kernel operations succeed |
| T-SEL4-03 | Attempt access without capability | Kernel denies access |
| T-SEL4-04 | Transfer delegated capability | Rights do not exceed delegation policy |
| T-SEL4-05 | Revoke/teardown delegated authority | Defined revocation procedure prevents further use |
| T-SEL4-06 | Terminate isolated service | Other services remain isolated and operational |
| T-SEL4-07 | Pass kernel CPtr as persistent UOS identity | Rejected/not treated as persistent identity |
| T-SEL4-08 | Inject IPC/service failure | Explicit failure; protected invariants remain valid |

## 13. Open decisions

- Target hardware architecture and reference platform.
- seL4 version/configuration and build system.
- UOS deployment shape: single root task, multiple services, or hybrid.
- Which UOS services belong inside the trusted computing base.
- Capability derivation, delegation, and revocation design.
- Whether the WASI runtime itself runs as an isolated seL4 user-level service.
- Verification and assurance targets for the adapter and user-level components.
