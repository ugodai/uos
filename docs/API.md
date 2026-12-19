# UOS System API 1.0

WASM exports of `build/uos.wasm`. All values are `i32` unless noted. Failures return `0`
(`-1` where noted) and change no cell/graph state (see T13 note in MVP-1.0.md).

## Refs
- Atom ref: tag bit 31 set (`0x80000000 | handle`). Quantum ref: node id (1-based, tag 0).
- Atom types: 0 Symbol, 1 Integer, 2 Vector (link into Vector Store), 3 Basis (0/1).
- Symbols (primitives): 1 `neg` (Integer), 2 `load` (Vector), 3 `id` (Basis), 4 `flip` (Basis).

## Stores
| Export | Meaning |
|---|---|
| `atom_intern(type, data:i64)` | Atom ref, deduplicated; 0 if full |
| `atom_data(ref)->i64`, `atom_type(ref)` | read an atom; type -1 if invalid |
| `vs_put(a_re,a_im,b_re,b_im)` | store a normalized 1-qubit state (Q1.30), phase-canonicalized, deduplicated; id or 0 |
| `vs_link(id)` | Atom (type 2) linking to a stored vector |
| `vs_fidelity(p,q)` | F=\|<p\|q>\|^2 in Q1.30; -1 on invalid id |
| `vs_nearest(q)` | id of max fidelity (ties -> smaller id); exact scan |

## Build
| Export | Meaning |
|---|---|
| `u_node_new(o,s)` | `U(O,S)`, kind E. O: Atom; S: Quantum (live, ungrouped; consumed) or Atom. Returns Quantum ref |
| `u_node_new_c(o,s)` | same, kind C |
| `qm_load(vec)` | `U(load, link(vec))`: a cell in superposition of the stored state |
| `qm_entangle(z1,z2,vec)` | pair group over `vec`; both live, ungrouped; returns group id |

## Measure
| Export | Meaning |
|---|---|
| `i_measure(z)` | E: collapse whole chain to Atom. C: atom S -> Atom; Quantum S -> new C cell over the evaluated inner chain. Grouped: one shared draw, all members collapse. Repeat returns the same result |

## Epochs
| Export | Meaning |
|---|---|
| `qm_begin_epoch(seed:i64)` | new epoch (id or 0); seed must come from consensus |
| `qm_epoch()`, `qm_epoch_commit(e)->i64`, `qm_check_epoch(e,seed)` | epoch number; commitment H(e,seed); 1/0 |
| `qm_set_qed(id:i64)` | QED identity mixed into salts |

A draw is allowed only in an epoch strictly later than the cell's (group's) creation epoch.

## Verify (1 ok, 0 mismatch, -1 inconclusive)
`qm_verify_result(z)` / `qm_verify_result_seed(z,seed)`, `qm_verify_group(g)` / `qm_verify_group_seed(g,seed)`,
`qm_verify_seed(z,seed)` (single draw record), `qm_record_commit(z)->i64`.
Variants without `_seed` read seeds from this instance's own table (self-consistency only);
independent validation must use `_seed` with a seed from consensus.

## Transfer (QSI)
`qed_export(z,buf,cap)->len`: moves a live, ungrouped, undrawn chain into `buf`; consumes the head.
`qed_import(buf)->head`: rebuilds it (salts preserved, creation epoch reset). Buffer: 32-byte header + 24 bytes/cell.
The host must not keep a copy of the buffer (trust boundary, not enforced by UOS).

## Introspection
`u_node_o/s(id)`, `u_node_kind(id)` (-1 invalid), `u_state(id)` (0 live, 1 consumed, 2 measured; -1 invalid),
`u_count()`, `u_seal()` (blocks all further construction).
