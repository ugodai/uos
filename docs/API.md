# UOS System API 1.0

WASM exports of `build/uos.wasm`. All values are `i32` unless noted. Failures return `0`
(`-1` where noted) and change no cell/graph state (see T13 note in MVP-1.0.md).

## Refs
- Atom ref: tag bit 31 set (`0x80000000 | handle`). Quantum ref: node id (1-based, tag 0).
- Atom types: 0 Symbol, 1 Integer, 2 Vector (link into Vector Store), 3 Basis (0/1), 4 Closure (partially applied binary operation).
- Symbols (primitives): 1 `neg` (Integer), 2 `load` (Vector), 3 `id` (Basis), 4 `flip` (Basis), 5 `add`, 6 `sub`, 7 `mul` (Integer, curried).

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
| `qm_epoch()`, `qm_epoch_commit(e,out)`, `qm_check_epoch(e,seed)` | epoch number; copies the 32-byte commitment SHA-256(5\|e\|seed\|0\|0) to `out` (1/0); 1/0 |
| `qm_set_qed(id:i64)` | QED identity mixed into salts |

A draw is allowed only in an epoch strictly later than the cell's (group's) creation epoch.

## Verify (1 ok, 0 mismatch, -1 inconclusive)
`qm_verify_result(z)` / `qm_verify_result_seed(z,seed)`, `qm_verify_group(g)` / `qm_verify_group_seed(g,seed)`,
`qm_verify_seed(z,seed)` (single draw record), `qm_record_commit(z,out)` (copies the cell's 32-byte draw commitment; 0 if no draw yet).
Variants without `_seed` read seeds from this instance's own table (self-consistency only);
independent validation must use `_seed` with a seed from consensus.

## Transfer (QSI)
`qed_export(z,buf,cap)->len`: moves a live, ungrouped, undrawn chain into `buf`; consumes the head.
`qed_import(buf)->head`: rebuilds it (salts preserved, creation epoch reset). Buffer: 32-byte header + 24 bytes/cell.
The host must not keep a copy of the buffer (trust boundary, not enforced by UOS).

## Introspection
`u_node_o/s(id)`, `u_node_kind(id)` (-1 invalid), `u_state(id)` (0 live, 1 consumed, 2 measured; -1 invalid),
`u_count()`, `u_seal()` (blocks all further construction).

## Hashing
SHA-256, single block (messages up to 55 bytes). All inputs are domain-separated: `SHA-256(dom:1 | a:8 | b:8 | c:8 | d:8)`, fields big-endian.

| dom | Use | Fields (a, b, c, d) | Kept |
|---|---|---|---|
| 1 | draw | seed, salt, 0, 0 | top 30 of the first 64 bits |
| 2 | leaf salt | atom type, atom data, qed id, nonce | first 64 bits |
| 3 | child salt | parent salt, data of O, kind, type of O | first 64 bits |
| 4 | group salt | lower member salt, higher member salt, 0, 0 | first 64 bits |
| 5 | commitment | epoch, seed, 0, 0 | all 256 bits |

Exports for verification: `sha256(ptr,len,out)` (len <= 55; 1 ok, 0 refused) and `qm_hash64(dom,a,b,c,d)`.
The transfer buffer for `qed_export`/`qed_import` must lie at or above 46080 (outside all zones).

## Binary operations (curried)
`add`, `sub` and `mul` take two Integers. Applying one to an Integer `a` (`U(add, a)`, then `I`) yields a Closure atom;
applying `Closure(op, a)` to an Integer `b` yields `op(a, b)` (so `sub` gives `a - b`, with `a` the argument given first).
A Closure is an immutable classical value, freely copyable, and its payload is `op handle << 32 | arg handle`
(handles are local to the instance). Integer arithmetic wraps modulo 2^64. Either argument may be an unmeasured
Quantum chain. A malformed Closure, or a non-Integer argument, is refused (the cell stays live). A chain whose operation
is a Closure cannot be exported (`qed_export` refuses non-Symbol operations).
This is a proposal implemented for evaluation; see `DECISIONS.md`.
