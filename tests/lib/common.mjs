// Shared test harness. Tests target the built module (build/uos.wasm, or $WASM) and nothing else.
import { readFileSync } from 'node:fs';

export const WASM_PATH = process.env.WASM || new URL('../../build/uos.wasm', import.meta.url);
export const loadModule = () => WebAssembly.compile(readFileSync(WASM_PATH));
export const instantiate = async (mod) => (await WebAssembly.instantiate(mod)).exports;

// PASS/FAIL reporter. done() prints totals and sets the exit code.
export function reporter() {
  let pass = 0, fail = 0;
  const t = (name, ok, extra = '') => {
    ok ? pass++ : fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${ok ? '' : extra}`);
  };
  const done = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
  return { t, done };
}

// Memory map of the core (docs/MVP-1.0.md). Offsets are part of the test contract, not of the API.
export const MAP = {
  nodes: 4096, results: 8192, created: 9216, salts: 10240, atoms: 12288, vectors: 16384,
  groups: 20480, records: 22528, epochs: 30720, ktab: 32768, scratch: 33280,
  ecommit: 33792, gcommit: 35840, rcommit: 37888, tail: 46080,
};
// Regions the core must never write (the hash scratch must also be zero between calls).
export const GAPS = [[56, 4096], [31232, 32768], [33024, 33792]];
export const BUF = 50000;        // transfer buffer: outside every zone
export const ONE = 1073741824;   // 1.0 in Q1.30
export const H = 759250125;      // 1/sqrt(2) in Q1.30
