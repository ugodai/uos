// Model-free fuzz: random call sequences (valid and garbage) + invariant checks after every step.
import { readFileSync } from 'node:fs';
const mod = await WebAssembly.compile(readFileSync(process.env.WASM || new URL('../build/uos.wasm', import.meta.url)));
const SEEDS = +(process.env.SEEDS || 300), STEPS = +(process.env.STEPS || 150);
const BUF = 40000;
const rngOf = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const Z = { nodes: 4096, results: 8192, created: 9216, salts: 10240, groups: 20480, gcommit: 32768 };
const GAPS = [[56, 4096], [31232, 31744], [32256, 32768], [33280, 40000]];
const ONE = 1073741824, H = 759250125;
const VECS = [[ONE,0,0,0],[0,0,ONE,0],[H,0,H,0],[H,0,0,H],[ONE>>1,0,Math.round(ONE*0.866),0],[1,2,3,4],[ONE,ONE,0,0]];
const fails = [];
const fail = (seed, step, msg) => { fails.push(`seed ${seed} step ${step}: ${msg}`); };

function genOp(rng, x, pool) {
  const R = (n) => Math.floor(rng() * n);
  const cnt = x.u_count();
  const cell = () => R(cnt + 3);
  const anyS = () => rng() < .6 ? cell() : rng() < .8 ? pool[R(pool.length)] : (R(2 ** 32) | 0);
  const anyO = () => rng() < .8 ? pool[R(pool.length)] : (R(2 ** 32) | 0);
  const r = rng();
  if (r < .08) { const t = R(5) , d = BigInt(R(6)); return ['atom', t, d]; }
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
function apply(x, pool, op) {
  switch (op[0]) {
    case 'atom': { const a = x.atom_intern(op[1], op[2]); if (a) pool.push(a); return a; }
    case 'vs_put': return x.vs_put(op[1], op[2], op[3], op[4]);
    case 'u': return x.u_node_new(op[1], op[2]);
    case 'uc': return x.u_node_new_c(op[1], op[2]);
    case 'load': return x.qm_load(op[1]);
    case 'ent': return x.qm_entangle(op[1], op[2], op[3]);
    case 'epoch': return x.qm_begin_epoch(op[1]);
    case 'i': return x.i_measure(op[1]);
    case 'exp': return x.qed_export(op[1], BUF, op[2]);
    case 'imp': return x.qed_import(BUF);
    case 'seal': return x.u_seal();
    default: return 0;
  }
}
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
    if (step >= 0 && lo !== 33280 && u.some(v => v)) { fail(seed, step, `gap ${lo}-${hi} written`); break; } }
  prev.cnt = cnt; prev.st = st;
}

let totalOps = 0, okOps = 0; const tally = {};
for (let seed = 1; seed <= SEEDS; seed++) {
  const rng = rngOf(seed);
  const x = (await WebAssembly.instantiate(mod)).exports, y = (await WebAssembly.instantiate(mod)).exports;
  x.qm_set_qed(1n); y.qm_set_qed(1n);
  const pool = [], poolY = [], log = [];
  for (const [t, d] of [[0,1n],[0,2n],[0,3n],[0,4n],[1,3n],[1,-7n],[3,0n],[3,1n]]) { pool.push(x.atom_intern(t, d)); poolY.push(y.atom_intern(t, d)); log.push(['atom', t, d]); }
  const prev = { cnt: 0, st: [] };
  for (let step = 0; step < STEPS; step++) {
    const op = genOp(rng, x, pool);
    // strict failure atomicity for state-changing calls
    const before = ['u','uc','load','ent','i','exp','imp'].includes(op[0]) ? strictSnap(x) : null;
    let ret;
    try { ret = apply(x, pool, op); } catch (e) { fail(seed, step, `trap in ${op[0]}: ${e.message}`); break; }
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
console.log(`ops: ${totalOps}, successful: ${okOps}, seeds: ${SEEDS}, steps: ${STEPS}`);
if (fails.length) { console.log(`FAIL (${fails.length}):\n` + fails.slice(0, 30).join('\n')); process.exit(1); }
console.log('fuzz: all invariants held');
