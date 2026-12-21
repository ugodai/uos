// Binary operations by currying (closure atoms), against an independent model: BigInt, 64-bit wrapping.
import { loadModule, instantiate, reporter, BUF } from '../lib/common.mjs';
import { rngOf } from '../lib/ops.mjs';
const mod = await loadModule();
const { t, done } = reporter();
const W = (v) => BigInt.asIntN(64, v);
const SYM = { neg: 1n, add: 5n, sub: 6n, mul: 7n };
const OPS = { add: (a, b) => W(a + b), sub: (a, b) => W(a - b), mul: (a, b) => W(a * b) };
const session = async () => { const x = await instantiate(mod); x.qm_set_qed(1n);
  const s = {}; for (const k of Object.keys(SYM)) s[k] = x.atom_intern(0, SYM[k]); return { x, s }; };
const val = (x, a) => BigInt.asIntN(64, x.atom_data(a));
const isAtom = (r) => r < 0;                                    // atom refs carry the tag bit (negative as i32)

// ---- fixed cases
{
  const { x, s } = await session();
  const a3 = x.atom_intern(1, 3n), a4 = x.atom_intern(1, 4n);
  const c1 = x.u_node_new(s.add, a3), clo = x.i_measure(c1);
  t('U(add,3) measures to a closure atom', isAtom(clo) && x.atom_type(clo) === 4);
  const r = x.i_measure(x.u_node_new(clo, a4));
  t('Closure(add,3) applied to 4 is 7', val(x, r) === 7n);
  t('a closure is freely copyable (same closure applied to another argument)',
    val(x, x.i_measure(x.u_node_new(clo, x.atom_intern(1, 10n)))) === 13n);
  const sub = x.i_measure(x.u_node_new(s.sub, a3));
  t('sub: Closure(sub,3) applied to 4 is 3-4 = -1 (first argument is the one given first)',
    val(x, x.i_measure(x.u_node_new(sub, a4))) === -1n);
  const mul = x.i_measure(x.u_node_new(s.mul, a3));
  t('mul: Closure(mul,3) applied to 4 is 12', val(x, x.i_measure(x.u_node_new(mul, a4))) === 12n);
  const big = x.atom_intern(1, 2n ** 63n - 1n), one = x.atom_intern(1, 1n);
  const addBig = x.i_measure(x.u_node_new(s.add, big));
  t('add wraps modulo 2^64', val(x, x.i_measure(x.u_node_new(addBig, one))) === -(2n ** 63n));
  const mulBig = x.i_measure(x.u_node_new(s.mul, x.atom_intern(1, 2n ** 62n)));
  t('mul wraps modulo 2^64', val(x, x.i_measure(x.u_node_new(mulBig, a4))) === 0n);
  // lazy operands: both arguments are unmeasured Quantum chains
  const q1 = x.u_node_new(s.neg, a3), cl2 = x.i_measure(x.u_node_new(s.add, q1));     // closure over -3
  const q2 = x.u_node_new(s.neg, a4);
  t('closure over a lazy first operand and a lazy second operand: -3 + -4 = -7',
    val(x, x.i_measure(x.u_node_new(cl2, q2))) === -7n);
}
// ---- refusals leave the cell live and never trap
{
  const { x, s } = await session();
  const a3 = x.atom_intern(1, 3n), a4 = x.atom_intern(1, 4n), bas = x.atom_intern(3, 1n);
  const clo = x.i_measure(x.u_node_new(s.add, a3));
  const live0 = (c) => x.i_measure(c) === 0 && x.u_state(c) === 0;
  t('add over a Basis atom is refused', live0(x.u_node_new(s.add, bas)));
  t('closure applied to a Basis atom is refused', live0(x.u_node_new(clo, bas)));
  t('closure applied to a closure is refused', live0(x.u_node_new(clo, clo)));
  t('neg applied to a closure is refused', live0(x.u_node_new(s.neg, clo)));
  const h = (r) => BigInt(r & 0x7fffffff);
  const mk = (d) => x.atom_intern(4, d);
  const bad = [
    ['op slot points to an Integer', mk((h(a3) << 32n) | h(a3))],
    ['op slot is a Symbol that is not add/sub/mul', mk((h(s.neg) << 32n) | h(a3))],
    ['argument slot points to a Symbol', mk((h(s.add) << 32n) | h(s.add))],
    ['handles are zero', mk(0n)],
    ['handles are out of range', mk((9999n << 32n) | 9999n)],
    ['sign bits set in the payload', mk(0xFFFFFFFFFFFFFFFFn)],
    ['sign bit set on an otherwise valid payload (would be a second spelling of the same closure)', mk(((h(s.add) | 0x80000000n) << 32n) | h(a3))],
    ['sign bit set on the argument slot of a valid payload', mk((h(s.add) << 32n) | h(a3) | 0x80000000n)],
  ];
  for (const [name, b] of bad) t(`malformed closure refused: ${name}`, live0(x.u_node_new(b, a4)));
  const c = x.u_node_new(clo, a4);
  t('export refuses a chain whose operation is a closure; the head stays live',
    x.qed_export(c, BUF, 1024) === 0 && x.u_state(c) === 0);
}
// ---- random expression trees against the model
const PICK = [0n, 1n, -1n, 3n, -7n, 255n, 2n ** 31n, 2n ** 62n, 2n ** 63n - 1n, -(2n ** 63n)];
const gen = (rng, d) => { const r = rng();
  if (d === 0 || r < 0.3) return { k: 'int', v: PICK[Math.floor(rng() * PICK.length)] };
  if (r < 0.45) return { k: 'neg', e: gen(rng, d - 1) };
  return { k: 'bin', op: ['add', 'sub', 'mul'][Math.floor(rng() * 3)], a: gen(rng, d - 1), b: gen(rng, d - 1) }; };
const model = (e) => e.k === 'int' ? W(e.v) : e.k === 'neg' ? W(-model(e.e)) : OPS[e.op](model(e.a), model(e.b));
// Core evaluation. int/neg stay lazy (Atom or unmeasured Quantum chain); a bin is staged: measure U(op,a) to a
// closure, then measure U(closure,b). Both operands may be Quantum cells.
const build = (x, s, e, measured) => {
  if (e.k === 'int') return x.atom_intern(1, e.v);
  if (e.k === 'neg') return x.u_node_new(s.neg, build(x, s, e.e, measured));
  const a = build(x, s, e.a, measured), b = build(x, s, e.b, measured);
  const c1 = x.u_node_new(s[e.op], a), clo = x.i_measure(c1); measured.push(c1);
  if (!isAtom(clo)) return 0;
  const c2 = x.u_node_new(clo, b), r = x.i_measure(c2); measured.push(c2);
  return r;
};
let ok = true, bad = '', verifyOk = true, detOk = true, N = 400;
const nonTrivial = new Set();
for (let i = 1; i <= N; i++) {
  const e = gen(rngOf(i), 4), want = model(e);
  const run = async () => { const { x, s } = await session(); const measured = [];
    let r = build(x, s, e, measured); if (r > 0) { measured.push(r); r = x.i_measure(r); }
    return { x, r, measured }; };
  const { x, r, measured } = await run();
  if (!isAtom(r) || val(x, r) !== want) { ok = false; bad = `expr #${i}: got ${isAtom(r) ? val(x, r) : r}, want ${want}`; break; }
  if (e.k === 'bin') nonTrivial.add(want);
  if (measured.some((c) => x.qm_verify_result(c) === 0)) verifyOk = false;
  if (i <= 40) { const y = (await run()).x;
    if (!Buffer.from(new Uint8Array(x.memory.buffer)).equals(Buffer.from(new Uint8Array(y.memory.buffer)))) detOk = false; }
}
t(`${N} random expressions (neg/add/sub/mul, lazy operands, 64-bit wrapping) equal the model`, ok, bad);
t(`the model results are not trivial (${nonTrivial.size} distinct values from binary roots)`, nonTrivial.size > 20);
t('honest verification never reports a mismatch on the measured cells', verifyOk);
t('two instances running the same expression end with identical memory', detOk);
done();
