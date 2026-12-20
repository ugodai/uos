import { loadModule, instantiate, reporter, MAP, BUF, ONE } from '../lib/common.mjs';
const mod = await loadModule();
const inst = () => instantiate(mod);
const mem = (x) => Buffer.from(new Uint8Array(x.memory.buffer)).toString('base64');
const S = 0x80000000 | 0; // tag bit as i32
const { t, done } = reporter();
const dat = (x, a) => Number(x.atom_data(a));

// standard session: returns state used by several tests
async function session() {
  const x = await inst();
  x.qm_set_qed(1n);
  const neg = x.atom_intern(0, 1n), load = x.atom_intern(0, 2n);
  const id = x.atom_intern(0, 3n), flip = x.atom_intern(0, 4n);
  const a3 = x.atom_intern(1, 3n);
  return { x, neg, id, flip, a3 };
}

// T1 no-cloning, T2 chain-E, T4 acyclic
{
  const { x, neg, a3 } = await session();
  const q1 = x.u_node_new(neg, a3), q2 = x.u_node_new(neg, q1);
  t('T1 no-cloning', q1 === 1 && q2 === 2 && x.u_node_new(neg, q1) === 0 && x.u_state(q1) === 1);
  const r = x.i_measure(q2);
  t('T2 chain-E', dat(x, r) === 3 && x.i_measure(q2) === r && x.u_state(q2) === 2);
  t('T4 acyclic', x.u_node_new(neg, 99) === 0);
}
// T3 chain-C
{
  const { x, neg, a3 } = await session();
  const q4 = x.u_node_new(neg, a3), q5 = x.u_node_new_c(neg, q4);
  const r = x.i_measure(q5);
  t('T3 chain-C: new C cell', r > 0 && x.u_node_kind(r) === 1 && x.u_state(r) === 0, `r=${r}`);
  const a = x.i_measure(r);
  t('T3 chain-C: then atom', dat(x, a) === 3, `a=${a}`);
  const c3 = x.u_node_new_c(neg, a3);
  t('T3 C with atoms -> atom', dat(x, x.i_measure(c3)) === -3);
}
// T5 grinding, T6 first-draw-final, T9/T10 verify
{
  const { x } = await session();
  x.qm_begin_epoch(111n);
  const v = x.vs_put(759250125, 0, 759250125, 0); // |+>
  const c = x.qm_load(v);
  t('T5 grinding: same epoch refused', x.i_measure(c) === 0 && x.u_state(c) === 0);
  x.qm_begin_epoch(222n);
  const r = x.i_measure(c);
  t('T5 draw in later epoch', x.atom_type(r) === 3 && x.u_state(c) === 2);
  x.qm_begin_epoch(333n);
  t('T6 first-draw-final', x.i_measure(c) === r);
  t('T9 verify honest (own)', x.qm_verify_result(c) === 1);
  t('T9 verify honest (seed)', x.qm_verify_result_seed(c, 222n) === 1);
  t('T10 wrong seed never 1', [223n, 0n, 111n, 999n, 5n].every(s => x.qm_verify_result_seed(c, s) !== 1));
  t('T9 epoch commit', x.qm_check_epoch(2, 222n) === 1 && x.qm_check_epoch(2, 223n) === 0);
  // tamper result slot (result slot of node c: MAP.results + (c-1)*4)
  const dv = new DataView(x.memory.buffer);
  const slot = MAP.results + (c - 1) * 4, orig = dv.getInt32(slot, true);
  const other = x.atom_intern(3, BigInt(1 - dat(x, orig)));
  dv.setInt32(slot, other, true);
  t('T9 tampered result -> 0', x.qm_verify_result(c) === 0);
  dv.setInt32(slot, orig, true);
  // tamper record commitment (RCOMMIT table)
  const rc = MAP.rcommit + (c - 1) * 32; const oc = dv.getUint8(rc);   // 256-bit commitment table
  dv.setUint8(rc, oc ^ 1);
  t('T9 tampered commit -> 0', x.qm_verify_result(c) === 0 && x.qm_verify_seed ? x.qm_verify_seed(c, 222n) === 0 : true);
  dv.setUint8(rc, oc);
  t('T9 restored -> 1', x.qm_verify_result(c) === 1);
}
// T7 pair, T8 grouped-not-S, T9 group verify
{
  const { x, neg, id, flip, a3 } = await session();
  x.qm_begin_epoch(1n);
  const one = x.vs_put(0, 0, ONE, 0);
  const A = x.u_node_new_c(id, a3), B = x.u_node_new_c(flip, a3);
  const A2 = x.u_node_new_c(id, a3);
  const g = x.qm_entangle(A, B, one);
  t('T7 entangle', g === 1 && x.qm_entangle(A, A2, one) === 0);
  t('T8 grouped-not-S', x.u_node_new(neg, A) === 0);
  x.qm_begin_epoch(2n);
  const rb = x.i_measure(B); // measure B first
  const ra = x.i_measure(A);
  // T7: basis atoms: id -> |1>, flip -> |0>? id/flip apply to basis atom `a`
  t('T7 pair antiaorrelated', dat(x, ra) === 1 && dat(x, rb) === 0 && x.atom_type(ra) === 3, `ra=${dat(x,ra)} rb=${dat(x,rb)}`);
  t('T9 group verify', x.qm_verify_group(g) === 1 && x.qm_verify_group_seed(g, 2n) === 1);
  t('T10 group wrong seed', x.qm_verify_group_seed(g, 3n) !== 1);
}
// T11 transfer
{
  const A = await session(), B = await session();
  const x = A.x, y = B.x;
  const q1 = x.u_node_new(A.neg, A.a3), q2 = x.u_node_new_c(A.neg, q1);
  const buf = BUF, cap = 1024;
  const n = x.qed_export(q2, buf, cap);
  t('T11 export consumes head', n === 2 && x.u_state(q2) === 1 && x.qed_export(q2, buf, cap) === 0);
  new Uint8Array(y.memory.buffer).set(new Uint8Array(x.memory.buffer, buf, 32 + 24 * n), buf);
  const h = y.qed_import(buf);
  t('T11 import rebuilds', h > 0 && y.u_node_kind(h) === 1 && y.u_state(h) === 0 && y.u_count() === 2);
  const r = y.i_measure(h);
  t('T11 imported chain evaluates', r > 0, `r=${r}`);
  // drawn / grouped refused
  const C = await session();
  C.x.qm_begin_epoch(1n);
  const v = C.x.vs_put(ONE, 0, 0, 0);
  const c = C.x.qm_load(v);
  C.x.qm_begin_epoch(2n); C.x.i_measure(c);
  t('T11 measured not exported', C.x.qed_export(c, buf, cap) === 0);
  const D = await session(); D.x.qm_begin_epoch(1n);
  const v2 = D.x.vs_put(ONE, 0, 0, 0);
  const p = D.x.u_node_new_c(D.id, D.a3), q = D.x.u_node_new_c(D.flip, D.a3);
  D.x.qm_entangle(p, q, v2);
  t('T11 grouped not exported', D.x.qed_export(p, buf, cap) === 0);
  // vector chain transfer
  const E = await session(); E.x.qm_begin_epoch(1n);
  const vv = E.x.vs_put(759250125, 0, 759250125, 0);
  const lc = E.x.qm_load(vv);
  const n2 = E.x.qed_export(lc, buf, cap);
  const F = await session();
  new Uint8Array(F.x.memory.buffer).set(new Uint8Array(E.x.memory.buffer, buf, 32 + 24 * n2), buf);
  const hh = F.x.qed_import(buf);
  t('T11 vector chain transfer', n2 === 1 && hh === 1);
}
// T12 determinism, T13 atomicity
{
  const run = async () => {
    const { x, neg, id, flip, a3 } = await session();
    x.qm_begin_epoch(7n);
    const v = x.vs_put(759250125, 0, 759250125, 0);
    const c = x.qm_load(v), A = x.u_node_new_c(id, a3), B = x.u_node_new_c(flip, a3);
    x.qm_entangle(A, B, v);
    x.qm_begin_epoch(8n); x.i_measure(c); x.i_measure(B);
    return mem(x);
  };
  t('T12 determinism (identical memory)', (await run()) === (await run()));
  const { x, neg, a3 } = await session();
  const before = mem(x);
  x.u_node_new(neg, 5); x.u_node_new(0, a3); x.i_measure(77); x.qm_entangle(1, 2, 1); x.qed_export(3, BUF, 8);
  t('T13 atomicity: failed calls leave memory identical', mem(x) === before);
}
// T14 export never consumes a chain that import would refuse
{
  const { x, neg, a3 } = await session();
  const intAsOp = x.atom_intern(1, 9n);                 // an Integer used as the operation
  const bad1 = x.u_node_new(intAsOp, a3);
  t('T14 export refuses a non-Symbol O and leaves the head live', x.qed_export(bad1, BUF, 1024) === 0 && x.u_state(bad1) === 0);
  const odd = x.atom_intern(4, 5n);                     // atom type above Basis as the leaf
  const bad2 = x.u_node_new(neg, odd);
  t('T14 export refuses a leaf type above Basis and leaves the head live', x.qed_export(bad2, BUF, 1024) === 0 && x.u_state(bad2) === 0);
  const good = x.u_node_new(neg, a3), n = x.qed_export(good, BUF, 1024);
  const y = await inst();
  new Uint8Array(y.memory.buffer).set(new Uint8Array(x.memory.buffer, BUF, 32 + 24 * n), BUF);
  t('T14 a chain that exports can be imported into a fresh instance', n === 1 && y.qed_import(BUF) !== 0 && y.u_count() === 1);
}
done();
