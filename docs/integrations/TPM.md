# U-TPM — Trusted Platform Module 2.0 Integration

**Status:** Proposed
**Scope:** Future integration; not implemented in UOS 1.0.0.

## 1. Purpose

U-TPM defines an optional hardware-backed trust service using TPM 2.0. It provides access to TPM-backed key operations, platform measurements, sealing, and attestation evidence through a narrow UOS-facing interface.

A TPM can protect keys and report measured platform state. It does not prove that an application is benign, that a semantic claim is true, or that a remote verifier should trust the platform without evaluating evidence and policy.

## 2. Goals

- Use TPM 2.0 for protected key generation and cryptographic operations where supported.
- Support measured-boot evidence and PCR-based quotes.
- Support policy-bound sealing/unsealing for selected secrets.
- Define local and remote attestation flows using established formats/protocol guidance.
- Keep UOS persistent identity independent of a particular TPM device.
- Provide algorithm and device portability through a broker/provider abstraction.

## 3. Non-goals

- Implementing TPM command protocol or cryptographic primitives from scratch.
- Treating an endorsement key, storage key, or attestation key as the UOS logical identity.
- Assuming TPM presence guarantees secure boot or trustworthy measurements.
- Treating a TPM quote as proof of application-level correctness.
- Requiring every UOS installation to have a physical TPM; software/test backends may be used for development, clearly marked as non-hardware trust.

## 4. Architecture

```text
UOS services / policy
          |
       U-TPM API
          |
     U-TPM broker
          |
  TPM Software Stack / provider
          |
      TPM 2.0 device
```

The broker mediates access, validates caller authorization, applies key-use policy, and normalizes provider errors. Applications must not receive unrestricted access to TPM administrative operations.

## 5. Identity model

Keep these concepts separate:

- Persistent UOS Identity: logical identity of a UOS entity.
- Cryptographic Key Identity: reference/fingerprint for a public key and its algorithm.
- TPM Object: a TPM-managed key or object with TPM-specific lifecycle and attributes.
- Attestation Identity: key/context used to produce attestation evidence.
- Device Identity: platform-specific identity, subject to privacy and provisioning policy.

A UOS identity may be associated with one or more public keys over time. Key rotation or hardware replacement must not silently change the logical identity. Rebinding requires an authenticated migration/recovery policy and auditable evidence.

## 6. Proposed services

| Service | Responsibility |
|---|---|
| Key management | Create/load/evict keys under approved templates and policies |
| Sign/verify | Perform signing with supported TPM-backed keys; verify using public-key mechanisms |
| Seal/unseal | Protect small secrets under explicit TPM policy and platform conditions |
| PCR read | Read selected PCR values and associated bank information |
| Quote | Produce a nonce-bound quote over selected PCRs |
| Randomness | Request TPM random bytes where appropriate; validate provider behavior and limits |
| Attestation packaging | Package evidence for a verifier; not decide trust by itself |

The exact supported algorithms and key templates must be negotiated with the target TPM and recorded. Do not promise that every TPM supports every algorithm or key attribute.

## 7. Key lifecycle and policy

Every key reference must have explicit metadata:

- algorithm and key type;
- permitted operations;
- exportability and TPM residency expectations;
- parent/protection hierarchy where relevant;
- authorization policy reference;
- creation and rotation metadata;
- revocation/deactivation status;
- recovery and migration rules.

Private key material should remain inside the TPM when the selected operation supports it. A key handle is not a durable UOS identity and may become invalid after TPM reset, object eviction, or provider lifecycle changes.

## 8. Sealing

Sealing may bind a secret to TPM policy conditions, including selected PCR state where appropriate. This creates an availability trade-off: firmware, boot configuration, or software updates can change measurements and prevent unsealing.

Therefore:

- define recovery and re-provisioning before production use;
- avoid sealing irreplaceable user data to brittle PCR assumptions;
- separate data encryption keys from TPM wrapping/protection keys;
- test upgrade, recovery, reset, and hardware-replacement paths.

## 9. Attestation flow

A remote attestation flow should include:

1. Verifier issues a fresh unpredictable nonce/challenge.
2. UOS obtains the required PCR values and a TPM quote bound to the nonce.
3. UOS packages quote, event log, certificate/credential chain, and relevant metadata.
4. Verifier validates signatures, nonce freshness, credential chain, event-log replay, and measurement policy.
5. Verifier returns a policy decision or attestation result.
6. UOS applies its own authorization policy to that result, including expiry and scope.

Use established TPM 2.0 specifications and the IETF RATS architecture as design references. Do not invent a bespoke attestation trust protocol unless a documented gap requires it.

## 10. Privacy and security requirements

- Do not expose stable hardware identifiers by default.
- Use nonce-bound evidence to resist replay.
- Validate credential chains and measurement logs at the verifier.
- Restrict key use through TPM and UOS policy.
- Separate attestation, signing, storage, and data-encryption keys where appropriate.
- Protect authorization secrets and avoid logging them.
- Handle TPM clear/reset, lockout, unavailable device, and resource exhaustion explicitly.
- Treat quotes as evidence to be evaluated, not as an automatic allow decision.
- Clearly distinguish hardware TPM from emulator/software test provider.

## 11. Provider interface

A conceptual UOS-facing API may expose:

- `create-key(template, policy) -> key-ref`
- `sign(key-ref, digest) -> signature`
- `public-key(key-ref) -> public-key`
- `seal(secret, policy) -> sealed-blob`
- `unseal(sealed-blob, policy-context) -> secret`
- `read-pcr(selection) -> measurements`
- `quote(selection, nonce, attestation-key) -> quote-evidence`

These are semantic operations, not a final ABI. The final interface must specify ownership, authorization, output encoding, algorithm negotiation, cancellation, error handling, and secure-memory requirements.

## 12. Acceptance tests

| ID | Scenario | Expected result |
|---|---|---|
| T-TPM-01 | Create key with approved template | Key reference and public metadata returned |
| T-TPM-02 | Sign and verify a test digest | Signature verifies against returned public key |
| T-TPM-03 | Unauthorized caller requests signing | Denied; key operation not performed |
| T-TPM-04 | Seal and unseal under matching policy | Secret recovered in authorized context |
| T-TPM-05 | Unseal under non-matching policy | Unseal fails closed |
| T-TPM-06 | Quote with fresh nonce | Quote binds selected PCRs and nonce |
| T-TPM-07 | Replay quote with stale nonce | Verifier rejects replay |
| T-TPM-08 | TPM unavailable/reset | Explicit error/recovery path; no false hardware assurance |
| T-TPM-09 | Software test provider used | Evidence clearly marked non-hardware-backed |

## 13. Open decisions

- Target TPM devices and supported algorithm profile.
- TPM Software Stack/provider and deployment model.
- Attestation evidence format and verifier responsibilities.
- PCR selection and event-log policy.
- Key hierarchy, rotation, recovery, and hardware replacement.
- Whether a software TPM is used in CI and how its results are labelled.
