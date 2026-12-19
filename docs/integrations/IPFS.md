# U-IPFS — InterPlanetary File System Integration

**Status:** Proposed
**Scope:** Future integration; not implemented in UOS 1.0.0.

## 1. Purpose

U-IPFS defines an optional content-addressed storage and retrieval backend for UOS data. It uses IPFS and IPLD mechanisms where appropriate while preserving UOS logical identity and data semantics.

IPFS provides content addressing and distribution. It does not, by itself, provide UOS identity, authorization, confidentiality, guaranteed availability, or semantic validity.

## 2. Core identity distinction

The following identifiers must remain distinct:

- **Persistent UOS Identity:** identity of a logical UOS entity across storage locations and content revisions.
- **Content Identifier (CID):** identifier for a particular content-addressed representation.
- **Storage/Provider Location:** information about where content may be retrieved.
- **Runtime Reference:** temporary in-process reference or handle.

A content update may produce a new CID without changing the logical UOS identity. A CID must never be treated as proof of authorship or authorization.

## 3. Goals

- Store and retrieve immutable content-addressed representations.
- Verify retrieved bytes against their CID and expected codec/hash parameters.
- Represent versioned UOS object snapshots and provenance references.
- Support IPLD-compatible structured representations where suitable.
- Keep storage policy, confidentiality, and authorization under UOS control.
- Allow an alternative storage backend without changing UOS identity semantics.

## 4. Non-goals

- Making every UOS Object immutable.
- Treating an IPFS CID as a persistent UOS entity ID.
- Assuming content is private because it is addressed by a CID.
- Guaranteeing persistence merely because content was added or pinned once.
- Making IPFS responsible for UOS authorization or consensus.

## 5. Data model

A UOS object manifest may reference one or more content versions:

```text
U-Object
  persistent_id: UOS logical identity
  current_version: version reference
  versions:
    - version_id
      content_cid
      codec
      hash_algorithm
      schema_version
      provenance_ref
  storage_relations: optional provider/pinning references
```

This is a conceptual model. The canonical serialization and schema must be specified before implementation.

## 6. Serialization and IPLD

The adapter must define a deterministic, versioned serialization profile for the UOS data it exports. IPLD codecs such as DAG-CBOR may be evaluated for structured data. The profile must specify:

- canonical field representation and ordering rules where applicable;
- integer and byte-string encoding constraints;
- schema/version identifiers;
- treatment of optional and nullable fields;
- representation of Atom, Quantum, Object, Subject, and Relation references;
- cycle handling and graph traversal rules;
- maximum sizes and validation limits.

Do not assume that a UOS relational graph is identical to an IPLD Merkle DAG. A serializer must preserve UOS graph semantics explicitly, including cycles or shared references if the UOS model permits them.

## 7. Read and write flows

### Write

1. Validate the UOS object and applicable invariants.
2. Produce a versioned canonical representation.
3. Apply encryption when confidentiality is required, before content is sent to untrusted/public storage.
4. Add the resulting bytes to the IPFS backend.
5. Verify the returned CID against the expected content and codec profile.
6. Create/update the UOS version manifest, preserving the Persistent UOS Identity.
7. Record the storage event and provenance according to policy.

### Read

1. Resolve the requested UOS identity/version to a CID through a trusted manifest or authorized resolver.
2. Retrieve content from an available provider.
3. Verify the content against the CID and expected codec/hash parameters.
4. Decrypt only when the caller is authorized and the required key is available.
5. Decode and validate the schema and UOS invariants.
6. Return the reconstructed representation without treating the CID as an authorization grant.

## 8. Mutable naming and versioning

Mutable naming systems (for example, IPNS) may be used as discovery pointers, not as the canonical identity of a UOS entity. Resolved records must be validated for freshness, signature/authority, and policy before use.

Version history should be represented explicitly. Updating a pointer must not erase prior version evidence where retention is required.

## 9. Storage and availability

Pinning and provider discovery are operational storage concerns. UOS must distinguish:

- content integrity (bytes match the CID);
- availability (content can currently be retrieved);
- retention commitment (a provider is expected or contracted to retain it);
- authorization (the caller may access the content);
- confidentiality (content is encrypted for intended readers).

A successful add operation does not guarantee long-term availability. Retention policy, replication, monitoring, and recovery must be specified separately.

## 10. Security requirements

- Treat retrieved content and metadata as untrusted until verified and validated.
- Verify CIDs and codec/hash parameters.
- Encrypt sensitive content before publication; do not rely on obscure CIDs for secrecy.
- Separate encryption keys from content identifiers and storage credentials.
- Avoid publishing sensitive metadata, graph topology, or identifying information unintentionally.
- Enforce authorization before returning plaintext or key material.
- Protect manifests and mutable pointers against unauthorized substitution and replay.
- Apply size, depth, and resource limits when decoding DAGs.
- Do not interpret CID possession as ownership or permission.

## 11. Adapter boundary

The initial prototype may use a maintained IPFS implementation such as Kubo through its supported API. The UOS-facing contract should remain implementation-neutral and expose operations conceptually equivalent to:

- `put(content, profile) -> CID`
- `get(CID, limits) -> content`
- `pin(CID, policy)` / `unpin(CID)`
- `resolve(name) -> signed/versioned reference`
- `verify(CID, content) -> result`

Exact API, authentication, transport, and daemon lifecycle must be documented for the selected backend. Do not expose an unrestricted daemon administrative API to UOS applications.

## 12. Acceptance tests

| ID | Scenario | Expected result |
|---|---|---|
| T-IPFS-01 | Serialize a valid UOS object | Deterministic representation for the same profile/input |
| T-IPFS-02 | Add representation | CID returned and independently verifiable |
| T-IPFS-03 | Retrieve by CID | Original bytes recovered |
| T-IPFS-04 | Corrupt retrieved bytes | Verification fails |
| T-IPFS-05 | Update object content | New content version/CID; persistent identity unchanged |
| T-IPFS-06 | Decode unsupported schema | Explicit rejection |
| T-IPFS-07 | Retrieve encrypted content without key/authority | No plaintext disclosure |
| T-IPFS-08 | Content unavailable | Availability error; no false integrity/availability claim |
| T-IPFS-09 | Resolve stale or substituted mutable pointer | Rejected according to freshness/authority policy |

## 13. Open decisions

- Canonical UOS serialization profile and IPLD codec.
- Whether the first backend is Kubo and which API version is supported.
- Manifest format and signing model.
- Encryption envelope and key-management interface (expected to integrate with U-TPM, but not be TPM-dependent).
- Pinning, replication, retention, and garbage-collection policy.
- Representation of cyclic/shared UOS graph structures.
