// Records random call sequences executed on V8 (Node): per step the operation, its return value and a hash of the
// whole linear memory. replay_wasmtime.py replays the same operations on another engine and compares.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadModule, instantiate, WASM_PATH, BUF } from '../lib/common.mjs';
import { rngOf, genOp, apply, INITIAL_ATOMS } from '../lib/ops.mjs';

const SEEDS = +(process.env.SEEDS || 300), STEPS = +(process.env.STEPS || 150);
const OUT = process.env.TRACE || 'build/trace.json';
const mod = await loadModule();
const memHash = (x) => createHash('sha256').update(new Uint8Array(x.memory.buffer)).digest('hex').slice(0, 16);
const enc = (v) => (typeof v === 'bigint' ? `${v}n` : v);          // i64 arguments travel as "123n"

const sequences = [];
for (let seed = 1; seed <= SEEDS; seed++) {
  const rng = rngOf(seed), x = await instantiate(mod), pool = [];
  x.qm_set_qed(1n);
  const ops = [], ret = [], mem = [];
  const run = (op) => {
    let r; try { r = apply(x, pool, op); } catch (e) { r = 'trap'; }
    ops.push(op.map(enc)); ret.push(r === undefined ? null : r); mem.push(memHash(x));
  };
  for (const [t, d] of INITIAL_ATOMS) run(['atom', t, d]);
  for (let s = 0; s < STEPS; s++) run(genOp(rng, x, pool));
  sequences.push({ seed, ops, ret, mem });
}
const meta = {
  generator: 'V8', node: process.version, v8: process.versions.v8,
  module_sha256: createHash('sha256').update(readFileSync(WASM_PATH)).digest('hex'),
  seeds: SEEDS, steps: STEPS, buf: BUF, preamble: 'qm_set_qed(1) before the first operation',
};
mkdirSync(OUT.replace(/[^/]*$/, '') || '.', { recursive: true });
writeFileSync(OUT, JSON.stringify({ meta, sequences }));
const steps = sequences.reduce((a, s) => a + s.ops.length, 0), nz = sequences.reduce((a, s) => a + s.ret.filter(v => v).length, 0);
console.log(`trace: ${sequences.length} sequences, ${steps} steps (${nz} with nonzero result) -> ${OUT}`);
console.log(`engine: node ${process.version}, V8 ${process.versions.v8}; module sha256 ${meta.module_sha256.slice(0, 16)}`);
