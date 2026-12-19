// Independent check of the WAT SHA-256 and everything built on it, against node:crypto.
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
const mod = await WebAssembly.compile(readFileSync(process.env.WASM || new URL('../build/uos.wasm', import.meta.url)));
const x = (await WebAssembly.instantiate(mod)).exports;
let pass = 0, fail = 0;
const t = (n, ok, e = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${ok ? '' : e}`); };
const sha = (b) => createHash('sha256').update(b).digest();
const IN = 50000, OUT = 52000;
const mem = () => new Uint8Array(x.memory.buffer);
const run = (bytes) => { mem().set(bytes, IN); const ok = x.sha256(IN, bytes.length, OUT); return [ok, Buffer.from(mem().slice(OUT, OUT + 32))]; };
const be64 = (v) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt.asUintN(64, BigInt(v))); return b; };
const scratchClean = () => !mem().slice(33280, 33632).some(v => v);

// known answers
let [ok, d] = run(Buffer.from('abc'));
t('KAT "abc"', ok === 1 && d.toString('hex') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
[ok, d] = run(Buffer.alloc(0));
t('KAT empty', d.toString('hex') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
// every length 0..55 against node:crypto
let all = true, bad = -1;
for (let n = 0; n <= 55; n++) for (let k = 0; k < 20; k++) { const m = randomBytes(n); const [o, r] = run(m);
  if (o !== 1 || !r.equals(sha(m))) { all = false; bad = n; } }
t('1120 random messages, lengths 0..55, match node:crypto', all, `len ${bad}`);
t('length 56 refused (single-block limit)', x.sha256(IN, 56, OUT) === 0);
t('scratch is zero after hashing', scratchClean());
// h64 and commitments against the documented message format
const h64js = (dom, a, b, c, d) => sha(Buffer.concat([Buffer.from([dom]), be64(a), be64(b), be64(c), be64(d)])).subarray(0, 8).readBigUInt64BE();
let same = true;
for (const [dom, a, b, c, d] of [[1, 0n, 0n, 0n, 0n], [1, 123n, 456n, 0n, 0n], [2, 1n, 3n, 1n, 7n], [3, -5n, 2n ** 63n, 9n, 0n], [4, 2n ** 64n - 1n, 1n, 0n, 0n]])
  if (BigInt.asUintN(64, x.qm_hash64(dom, a, b, c, d)) !== h64js(dom, a, b, c, d)) same = false;
t('qm_hash64 matches SHA-256(dom|a|b|c|d) truncated', same);
x.qm_set_qed(1n);
x.qm_begin_epoch(222n);
t('qm_epoch_commit == SHA-256(5|epoch|seed|0|0)', x.qm_epoch_commit(1, OUT) === 1 &&
  Buffer.from(mem().slice(OUT, OUT + 32)).equals(sha(Buffer.concat([Buffer.from([5]), be64(1), be64(222), be64(0), be64(0)]))));
t('qm_check_epoch accepts the seed, rejects others', x.qm_check_epoch(1, 222n) === 1 && x.qm_check_epoch(1, 223n) === 0 && x.qm_check_epoch(1, 0n) === 0);
t('scratch is zero after commitments', scratchClean());
// avalanche sanity: flipping one seed bit changes ~half of the commitment bits
const c1 = (() => { x.qm_begin_epoch(1000n); x.qm_epoch_commit(2, OUT); return Buffer.from(mem().slice(OUT, OUT + 32)); })();
const c2 = (() => { x.qm_begin_epoch(1001n); x.qm_epoch_commit(3, OUT); return Buffer.from(mem().slice(OUT, OUT + 32)); })();
let diff = 0; for (let i = 0; i < 32; i++) { let v = c1[i] ^ c2[i]; while (v) { diff += v & 1; v >>= 1; } }
t('commitments of adjacent seeds differ in ~128 of 256 bits', diff > 90 && diff < 166, `diff=${diff}`);

// ---- protocol-level checks: salts and draws follow the documented formulas (independent JS model) ----
{
  const fresh = async () => { const y = (await WebAssembly.instantiate(mod)).exports; y.qm_set_qed(1n); return y; };
  const salt = (y, id) => new DataView(y.memory.buffer).getBigUint64(10240 + (id - 1) * 8, true);
  const dv = (y) => new DataView(y.memory.buffer);
  // chain salts: leaf over Integer 3, then a child over it
  const y = await fresh();
  const neg = y.atom_intern(0, 1n), a3 = y.atom_intern(1, 3n);
  const q1 = y.u_node_new(neg, a3), q2 = y.u_node_new(neg, q1);
  const base1 = h64js(2, 1n, 3n, 1n, 0n);                    // leaf: type=Integer(1), data=3, qed=1, nonce=0
  const s1 = h64js(3, base1, 1n, 0n, 0n);                    // child: base, dat(O)=1, kind=0, type(O)=0
  const s2 = h64js(3, s1, 1n, 0n, 0n);
  t('cell salts follow H(2|leaf) then H(3|parent salt, O, kind, type)', salt(y, q1) === s1 && salt(y, q2) === s2,
    `got ${salt(y, q1)} ${salt(y, q2)} want ${s1} ${s2}`);
  // draws: bit == ( H(1|seed|salt) >> 34 ) < p1, and it really depends on the seed
  const H = 759250125, p1 = BigInt(H) * BigInt(H) >> 30n;
  let match = true, seen = new Set(), detail = '';
  for (let i = 0; i < 48; i++) {
    const z = await fresh(); z.qm_begin_epoch(1n);
    const v = z.vs_put(H, 0, H, 0), c = z.qm_load(v);
    const seed = BigInt(1000 + i * 7919); z.qm_begin_epoch(seed);
    const r = z.i_measure(c); const bit = Number(z.atom_data(r));
    const base = h64js(2, 2n, BigInt(v), 1n, 0n), sc = h64js(3, base, 2n, 0n, 0n);
    const want = (h64js(1, seed, sc, 0n, 0n) >> 34n) < p1 ? 1 : 0;
    if (salt(z, c) !== sc || bit !== want) { match = false; detail = `i=${i} salt=${salt(z, c)} want=${sc} bit=${bit} want=${want}`; }
    seen.add(bit);
  }
  t('draw outcome == (H(1|seed|salt) >> 34) < p1 for 48 seeds', match, detail);
  t('draw outcome varies with the seed (|+> gives both 0 and 1)', seen.size === 2);
  // same seed, same salt -> same outcome; different salt (other cell) -> independent draw
  const z = await fresh(); z.qm_begin_epoch(1n);
  const v = z.vs_put(H, 0, H, 0); const cs = []; for (let i = 0; i < 40; i++) cs.push(z.qm_load(v));
  z.qm_begin_epoch(777n); const bits = cs.map(c => Number(z.atom_data(z.i_measure(c))));
  const ones = bits.reduce((a, b) => a + b, 0);
  t('40 loads of |+> in one epoch are not all equal (salts differ)', ones > 5 && ones < 35, `ones=${ones}`);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
