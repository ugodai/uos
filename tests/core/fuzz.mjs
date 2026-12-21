// Model-free fuzz: random call sequences (valid and garbage) + invariant checks after every step.
import { loadModule, instantiate, MAP, GAPS as CORE_GAPS, BUF } from '../lib/common.mjs';
import { rngOf, genOp, apply, INITIAL_ATOMS } from '../lib/ops.mjs';
const mod = await loadModule();
const SEEDS = +(process.env.SEEDS || 300), STEPS = +(process.env.STEPS || 150);
const Z = MAP;
// the region between the last zone and the transfer buffer must also stay zero
const GAPS = [...CORE_GAPS, [MAP.tail, BUF]];
const fails = [];
const fail = (seed, step, msg) => { fails.push(`seed ${seed} step ${step}: ${msg}`); };

const slice = (x, a, n) => Buffer.from(new Uint8Array(x.memory.buffer, a, n)).toString('base64');
// Allowed append-only effects are excluded: interned atoms/vectors, cell draw records, and
// group draw fields (+20 draw_epoch, +24 bit) with their commitments ("first draw is final").
const groupsMasked = (x) => { const u = Buffer.from(new Uint8Array(x.memory.buffer, Z.groups, 2048));
  for (let g = 0; g < 64; g++) u.fill(0, g * 32 + 20, g * 32 + 28); return u.toString('base64'); };
const strictSnap = (x) => [slice(x, Z.nodes, 4096), slice(x, Z.results, 3072), groupsMasked(x),
  slice(x, 0, 8), slice(x, 16, 40)].join('|');

function check(x, seed, step, prev) {
  const dv = new DataView(x.memory.buffer);
  const cnt = dv.getInt32(0, true);
  if (cnt < 0 || cnt > 256 || cnt < prev.cnt) fail(seed, step, `count ${prev.cnt}->${cnt}`);
  const seenS = new Map(), st = [0];
  for (let i = 1; i <= Math.min(cnt, 256); i++) {
    const a = Z.nodes + (i - 1) * 16, s = dv.getUint32(a + 4, true), g = dv.getInt32(a + 8, true);
    const b = dv.getUint8(a + 12), state = b >> 4, kind = b & 15;
    st[i] = state;
    if (state > 2) fail(seed, step, `node ${i} state ${state}`);
    if (kind > 1) fail(seed, step, `node ${i} kind ${kind}`);
    const old = prev.st[i];
    if (old !== undefined && old !== state && old !== 0) fail(seed, step, `node ${i} state ${old}->${state}`);
    const res = dv.getInt32(Z.results + (i - 1) * 4, true);
    if ((res !== 0) !== (state === 2)) fail(seed, step, `node ${i} result/state mismatch (res=${res} state=${state})`);
    if (!(s & 0x80000000)) {
      if (!(s >= 1 && s < i)) fail(seed, step, `node ${i} S=${s} not acyclic`);
      else { if (seenS.has(s)) fail(seed, step, `cell ${s} consumed twice (${seenS.get(s)},${i})`); seenS.set(s, i); }
    }
  }
  for (const [s] of seenS) { if (st[s] !== 1) fail(seed, step, `cell ${s} is S of another but state ${st[s]}`); }
  const byGroup = new Map();
  for (let i = 1; i <= cnt; i++) { const g = dv.getInt32(Z.nodes + (i - 1) * 16 + 8, true);
    if (g) { if (st[i] === 1) fail(seed, step, `grouped ${i} consumed`);
      (byGroup.get(g) || byGroup.set(g, []).get(g)).push(st[i]); } }
  for (const [g, ss] of byGroup) if (new Set(ss).size > 1) fail(seed, step, `group ${g} mixed states ${ss}`);
  for (const [lo, hi] of GAPS) { const u = new Uint8Array(x.memory.buffer, lo, hi - lo);
    if (u.some(v => v)) { fail(seed, step, `gap ${lo}-${hi} written`); break; } }
  prev.cnt = cnt; prev.st = st;
}

let totalOps = 0, okOps = 0, closures = 0, closureApplied = 0; const tally = {};
for (let seed = 1; seed <= SEEDS; seed++) {
  const rng = rngOf(seed);
  const x = await instantiate(mod), y = await instantiate(mod);
  x.qm_set_qed(1n); y.qm_set_qed(1n);
  const pool = [], poolY = [], log = [];
  for (const [t, d] of INITIAL_ATOMS) { pool.push(x.atom_intern(t, d)); poolY.push(y.atom_intern(t, d)); log.push(['atom', t, d]); }
  const prev = { cnt: 0, st: [] };
  for (let step = 0; step < STEPS; step++) {
    const op = genOp(rng, x, pool);
    // strict failure atomicity for state-changing calls
    const before = ['u','uc','load','ent','i','exp','imp'].includes(op[0]) ? strictSnap(x) : null;
    let ret;
    try { ret = apply(x, pool, op); } catch (e) { fail(seed, step, `trap in ${op[0]}: ${e.message}`); break; }
    // no-loss property: a successful export consumes the head, so it must be importable into a fresh instance
    if (op[0] === 'exp' && ret > 0) {
      const yy = await instantiate(mod);
      new Uint8Array(yy.memory.buffer).set(new Uint8Array(x.memory.buffer, BUF, 32 + 24 * ret), BUF);
      const h = yy.qed_import(BUF);
      if (!h || yy.u_count() !== ret) fail(seed, step, `export of ${ret} cells (head ${op[1]}) is not importable: import=${h}`);
    }
    if (op[0] === 'i' && ret < 0 && x.atom_type(ret) === 4) closures++;
    if (op[0] === 'i' && ret < 0 && x.atom_type(ret) === 1 && x.u_state(op[1]) === 2) {
      const o = x.u_node_o(op[1]); if (o < 0 && x.atom_type(o) === 4) closureApplied++; }
    totalOps++; if (ret) okOps++; (tally[op[0]] ||= [0, 0])[ret ? 1 : 0]++;
    log.push(op);
    if (before && ret === 0) {
      const after = strictSnap(x);
      if (after !== before) {
        // allowed: epoch-independent draws recorded / atoms interned are outside this snapshot
        fail(seed, step, `failed ${op[0]}(${op.slice(1)}) changed core state`);
      }
    }
    check(x, seed, step, prev);
    if (fails.length > 30) break;
  }
  // honest verification must never report a mismatch
  const cnt = x.u_count();
  for (let c = 1; c <= cnt; c++) { const v = x.qm_verify_result(c); if (v === 0) fail(seed, -1, `verify_result(${c}) = 0 on honest run`); }
  for (let g = 1; g <= 64; g++) { const v = x.qm_verify_group(g); if (v === 0) fail(seed, -1, `verify_group(${g}) = 0 on honest run`); }
  // determinism: replay on a second instance
  const mapY = new Map();
  for (const op of log) {
    let o = op;
    if (op[0] === 'atom') apply(y, poolY, op);
    else apply(y, poolY, op);
  }
  // atoms in pool were referenced by value (refs are deterministic), so replaying the same ops is valid
  const a = Buffer.from(new Uint8Array(x.memory.buffer)), b = Buffer.from(new Uint8Array(y.memory.buffer));
  if (!a.equals(b)) fail(seed, -1, 'replay produced different memory');
  if (fails.length > 30) break;
}
console.log('per-op [failed, ok]:', JSON.stringify(tally));
console.log(`closures created: ${closures}, closures applied: ${closureApplied}`);
console.log(`ops: ${totalOps}, successful: ${okOps}, seeds: ${SEEDS}, steps: ${STEPS}`);
if (fails.length) { console.log(`FAIL (${fails.length}):\n` + fails.slice(0, 30).join('\n')); process.exit(1); }
console.log('fuzz: all invariants held');
