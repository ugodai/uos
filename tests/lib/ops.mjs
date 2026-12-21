// Random call sequences over the core's exported interface: generator and executor.
// Shared by the fuzz test and the cross-runtime trace generator. Arguments are concrete, so a recorded
// sequence can be replayed on any engine.
import { BUF, ONE, H } from './common.mjs';

export const rngOf = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const VECS = [[ONE,0,0,0],[0,0,ONE,0],[H,0,H,0],[H,0,0,H],[ONE>>1,0,Math.round(ONE*0.866),0],[1,2,3,4],[ONE,ONE,0,0]];

export function genOp(rng, x, pool) {
  const R = (n) => Math.floor(rng() * n);
  const cnt = x.u_count();
  const cell = () => R(cnt + 3);
  const anyS = () => rng() < .6 ? cell() : rng() < .8 ? pool[R(pool.length)] : (R(2 ** 32) | 0);
  const anyO = () => rng() < .8 ? pool[R(pool.length)] : (R(2 ** 32) | 0);
  const r = rng();
  if (r < .08) { const t = R(5), d = BigInt(R(8)); return ['atom', t, d]; }
  if (r < .13) { const v = VECS[R(VECS.length)]; return ['vs_put', ...v]; }
  if (r < .30) return ['u', anyO(), anyS()];
  if (r < .38) return ['uc', anyO(), anyS()];
  if (r < .48) return ['load', R(5)];
  if (r < .56) return ['ent', cell(), cell(), R(5)];
  if (r < .62) return ['epoch', BigInt(R(1000) + 1)];
  if (r < .80) return ['i', cell()];
  if (r < .86) return ['exp', cell(), rng() < .9 ? 1024 : 40];
  if (r < .90) return ['imp'];
  if (r < .9015) return ['seal'];
  return ['nop'];
}
export function apply(x, pool, op) {
  switch (op[0]) {
    case 'atom': { const a = x.atom_intern(op[1], op[2]); if (a) pool.push(a); return a; }
    case 'vs_put': return x.vs_put(op[1], op[2], op[3], op[4]);
    case 'u': return x.u_node_new(op[1], op[2]);
    case 'uc': return x.u_node_new_c(op[1], op[2]);
    case 'load': return x.qm_load(op[1]);
    case 'ent': return x.qm_entangle(op[1], op[2], op[3]);
    case 'epoch': return x.qm_begin_epoch(op[1]);
    case 'i': { const r = x.i_measure(op[1]); if (r < 0) pool.push(r); return r; }   // measured atoms (e.g. closures) become operands
    case 'exp': return x.qed_export(op[1], BUF, op[2]);
    case 'imp': return x.qed_import(BUF);
    case 'seal': return x.u_seal();
    default: return 0;
  }
}

// Atoms every session starts with: [type, data]. Their refs are deterministic, so they can be replayed.
export const INITIAL_ATOMS = [[0, 1n], [0, 2n], [0, 3n], [0, 4n], [0, 5n], [0, 6n], [0, 7n], [1, 3n], [1, -7n], [3, 0n], [3, 1n]];
