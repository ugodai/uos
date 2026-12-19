// Capacity limits: every table fills, overflows are refused (0), no write outside its zone.
import { readFileSync } from 'node:fs';
const mod = await WebAssembly.compile(readFileSync(process.env.WASM || new URL('../build/uos.wasm', import.meta.url)));
const inst = async () => (await WebAssembly.instantiate(mod)).exports;
let pass = 0, fail = 0;
const t = (n, ok, e = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${ok ? '' : e}`); };
const GAPS = [[56, 4096], [31232, 31744], [32256, 32768], [33280, 65536]];
const clean = (x) => GAPS.every(([a, b]) => !new Uint8Array(x.memory.buffer, a, b - a).some(v => v));
const Q = 1073741824;

{ const x = await inst(); let last = 1;
  for (let i = 0; i < 256; i++) last = x.atom_intern(1, BigInt(i)); const over = x.atom_intern(1, 999n);
  t('atoms: 256 fit, 257th refused, dedup still works', last !== 0 && over === 0 && x.atom_intern(1, 5n) !== 0, `last=${last} over=${over}`);
  t('atoms: no stray writes', clean(x)); }
{ const x = await inst(); const neg = x.atom_intern(0, 1n), a = x.atom_intern(1, 3n); let ok = 0;
  for (let i = 0; i < 256; i++) if (x.u_node_new(neg, a)) ok++; const over = x.u_node_new(neg, a);
  t('nodes: 256 fit, 257th refused', ok === 256 && over === 0 && x.u_count() === 256, `ok=${ok} over=${over}`);
  t('nodes: no stray writes', clean(x));
  x.qm_begin_epoch(1n); x.qm_begin_epoch(2n);
  t('nodes: measuring the last cell works', x.i_measure(256) !== 0); t('nodes: no stray writes after I', clean(x)); }
{ const x = await inst(); let ok = 0, last = 0;
  for (let i = 0; i < 400 && ok < 256; i++) { const th = (i + 1) * Math.PI / 2 / 401;
    const id = x.vs_put(Math.round(Math.cos(th) * Q), 0, Math.round(Math.sin(th) * Q), 0); if (id) { ok++; last = id; } }
  const over = x.vs_put(Q, 0, 0, 0);
  t('vectors: 256 fit, 257th refused', ok === 256 && over === 0, `ok=${ok} over=${over}`);
  t('vectors: nearest/fidelity valid at the boundary', x.vs_nearest(last) !== 0 && x.vs_fidelity(1, last) >= 0);
  t('vectors: no stray writes', clean(x)); }
{ const x = await inst(); const idn = x.atom_intern(0, 3n), a = x.atom_intern(1, 3n), v = x.vs_put(Q, 0, 0, 0);
  const cs = []; for (let i = 0; i < 130; i++) cs.push(x.u_node_new_c(idn, a));
  let g = 0; for (let i = 0; i < 65; i++) if (x.qm_entangle(cs[2 * i], cs[2 * i + 1], v)) g++;
  t('groups: 64 fit, 65th refused', g === 64, `g=${g}`); t('groups: no stray writes', clean(x)); }
{ const x = await inst(); let e = 0; for (let i = 0; i < 70; i++) if (x.qm_begin_epoch(BigInt(i + 1))) e++;
  t('epochs: 64 fit, 65th refused', e === 64 && x.qm_epoch() === 64, `e=${e}`);
  t('epochs: commit/check at the boundary', x.qm_check_epoch(64, 64n) === 1 && x.qm_check_epoch(65, 65n) === 0);
  t('epochs: no stray writes', clean(x)); }
{ // export capacity: a 256-long chain
  const x = await inst(); const neg = x.atom_intern(0, 1n); let r = x.atom_intern(1, 3n), n = 0;
  for (let i = 0; i < 256; i++) { r = x.u_node_new(neg, r); if (r) n++; else break; }
  const y = await inst(); const need = 32 + 24 * 256;
  const small = x.qed_export(r, 40000, need - 1);
  t('export: capacity check refuses small buffer (state unchanged)', small === 0 && x.u_state(r) === 0);
  const len = x.qed_export(r, 40000, need);
  t('export: 256-cell chain exports', len === 256 && x.u_state(r) === 1, `len=${len}`);
  new Uint8Array(y.memory.buffer).set(new Uint8Array(x.memory.buffer, 40000, need), 40000);
  const h = y.qed_import(40000);
  t('import: 256-cell chain rebuilds', h === 256 && y.u_count() === 256, `h=${h}`);
  t('import into a nonempty instance is refused whole', y.qed_import(40000) === 0 && y.u_count() === 256);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
