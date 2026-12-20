#!/usr/bin/env python3
"""Replay a trace recorded on V8 (gen_trace.mjs) on Wasmtime; compare every return value and the hash of the
whole linear memory after every step. Exit code 1 on any difference.

Requires:  pip install wasmtime
Usage:     python3 tests/crossruntime/replay_wasmtime.py build/trace.json build/uos.wasm
"""
import hashlib
import importlib.metadata
import json
import sys

from wasmtime import Engine, Module, Store, Instance

NAMES = {  # trace op -> export
    "atom": "atom_intern", "vs_put": "vs_put", "u": "u_node_new", "uc": "u_node_new_c", "load": "qm_load",
    "ent": "qm_entangle", "epoch": "qm_begin_epoch", "i": "i_measure", "exp": "qed_export",
    "imp": "qed_import", "seal": "u_seal",
}


def i32(v):
    return None if v is None else ((v + 2**31) % 2**32) - 2**31


def arg(a):
    return int(a[:-1]) if isinstance(a, str) else a  # "123n" is an i64


def main(trace_path, wasm_path):
    trace = json.load(open(trace_path))
    meta = trace["meta"]
    wasm = open(wasm_path, "rb").read()
    if hashlib.sha256(wasm).hexdigest() != meta["module_sha256"]:
        print("module hash differs from the one the trace was recorded with; refusing to compare")
        return 2
    buf = meta["buf"]
    engine = Engine()
    module = Module(engine, wasm)
    bad = checked = 0
    first = []
    for seq in trace["sequences"]:
        store = Store(engine)
        ex = Instance(store, module, []).exports(store)
        mem = ex["memory"]
        ex["qm_set_qed"](store, 1)
        fn = {k: ex[v] for k, v in NAMES.items()}
        for k, (op, want, wmem) in enumerate(zip(seq["ops"], seq["ret"], seq["mem"])):
            name, a = op[0], [arg(x) for x in op[1:]]
            try:
                if name == "nop":
                    got = 0
                elif name == "exp":
                    got = i32(fn["exp"](store, a[0], buf, a[1]))
                elif name == "imp":
                    got = i32(fn["imp"](store, buf))
                elif name == "seal":
                    fn["seal"](store)
                    got = None
                else:
                    got = i32(fn[name](store, *a))
            except Exception as e:  # a trap is an observable outcome; V8 recorded 'trap' too
                got = "trap"
            h = hashlib.sha256(mem.read(store, 0, 65536)).hexdigest()[:16]
            checked += 1
            if got != want or h != wmem:
                bad += 1
                if len(first) < 10:
                    first.append(f"seed {seq['seed']} step {k} {op}: ret {got!r} vs {want!r}, memory {'same' if h == wmem else 'DIFFERENT'}")
                break  # state has diverged; later steps are meaningless
    print(f"v8 (node {meta['node']}, V8 {meta['v8']}) vs wasmtime-py {importlib.metadata.version('wasmtime')}")
    print(f"sequences: {len(trace['sequences'])}, steps compared: {checked}, sequences with a difference: {bad}")
    for line in first:
        print("  DIFF", line)
    print("cross-runtime: identical on this corpus" if not bad else "cross-runtime: DIFFERENCES FOUND")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2]))
