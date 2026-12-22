//! Replays a trace recorded on V8 (tests/crossruntime/gen_trace.mjs) on the Rust embedding of Wasmtime and
//! compares every return value and the SHA-256 of the whole linear memory after every step.
//!
//! Usage: replay <trace.json> <uos.wasm> [--fuel N] [--strategy cranelift|winch|pulley] [--limit N]
//! --limit N replays only the first N sequences (quick checks); the result then says so.
//! With --fuel the core runs with fuel metering (budget N per call) and a per-operation fuel report is printed.
//! Exit code: 0 identical, 1 differences, 2 refused (module hash differs from the trace's) or error.

use std::collections::BTreeMap;

use anyhow::{Context, Result, bail};
use serde_json::Value;
use uos_host::{Core, CoreConfig, CoreModule, Strategy};

fn int(v: &Value) -> Result<i128> {
    match v {
        Value::Number(n) => n.as_i64().map(i128::from).or_else(|| n.as_u64().map(i128::from)).context("non-integer number"),
        Value::String(s) => Ok(s.strip_suffix('n').context("string argument without the `n` suffix")?.parse::<i128>()?),
        other => bail!("unexpected argument {other}"),
    }
}

/// Trace operation -> (export, arguments). `None` means "no call" (nop).
fn map_op(name: &str, a: &[i128], buf: i128) -> Result<Option<(&'static str, Vec<i128>)>> {
    Ok(Some(match name {
        "atom" => ("atom_intern", a.to_vec()),
        "vs_put" => ("vs_put", a.to_vec()),
        "u" => ("u_node_new", a.to_vec()),
        "uc" => ("u_node_new_c", a.to_vec()),
        "load" => ("qm_load", a.to_vec()),
        "ent" => ("qm_entangle", a.to_vec()),
        "epoch" => ("qm_begin_epoch", a.to_vec()),
        "i" => ("i_measure", a.to_vec()),
        "exp" => ("qed_export", vec![a[0], buf, a[1]]),
        "imp" => ("qed_import", vec![buf]),
        "seal" => ("u_seal", vec![]),
        "nop" => return Ok(None),
        other => bail!("unknown trace operation `{other}`"),
    }))
}

#[derive(Default)]
struct FuelStat {
    n: u64,
    min: u64,
    max: u64,
    sum: u128,
}

fn main() -> Result<()> {
    let mut args = std::env::args().skip(1);
    let (trace_path, wasm_path) = (args.next().context("usage: replay <trace.json> <uos.wasm> [--fuel N]")?, args.next().context("missing <uos.wasm>")?);
    let mut fuel = None;
    let mut strategy = Strategy::default();
    let mut limit = usize::MAX;
    while let Some(a) = args.next() {
        match a.as_str() {
            "--fuel" => fuel = Some(args.next().context("--fuel needs a number")?.parse::<u64>()?),
            "--strategy" => strategy = args.next().context("--strategy needs a value")?.parse()?,
            "--limit" => limit = args.next().context("--limit needs a number")?.parse()?,
            other => bail!("unknown option {other}"),
        }
    }
    let trace: Value = serde_json::from_reader(std::fs::File::open(&trace_path).with_context(|| trace_path.clone())?)?;
    let meta = &trace["meta"];
    let want_hash: [u8; 32] = hex::decode(meta["module_sha256"].as_str().context("meta.module_sha256")?)?.try_into().map_err(|_| anyhow::anyhow!("bad hash length"))?;
    let buf = int(&meta["buf"])?;

    let module = match CoreModule::from_file(std::path::Path::new(&wasm_path), CoreConfig { strategy, expected_sha256: Some(want_hash), fuel_per_call: fuel }) {
        Ok(m) => m,
        Err(e) => {
            eprintln!("refusing to compare: {e:#}");
            std::process::exit(2);
        }
    };

    let (mut sequences, mut steps, mut bad) = (0u64, 0u64, 0u64);
    let mut shown = 0;
    let mut stats: BTreeMap<String, FuelStat> = BTreeMap::new();
    for seq in trace["sequences"].as_array().context("sequences")?.iter().take(limit) {
        sequences += 1;
        let mut core: Core = module.instantiate()?;
        core.call("qm_set_qed", &[1])?;
        let ops = seq["ops"].as_array().context("ops")?;
        for (k, op) in ops.iter().enumerate() {
            let op = op.as_array().context("op")?;
            let name = op[0].as_str().context("op name")?;
            let a: Vec<i128> = op[1..].iter().map(int).collect::<Result<_>>()?;
            let mapped = map_op(name, &a, buf)?;
            let called = mapped.is_some();
            let got: Value = match mapped {
                None => Value::from(0),
                Some((export, call_args)) => match core.call(export, &call_args) {
                    Ok(Some(v)) => Value::from(v),
                    Ok(None) => Value::Null,
                    Err(e) if uos_host::is_trap(&e) => Value::from("trap"),
                    Err(e) => return Err(e.context(format!("host error in `{export}` at seed {} step {k}", seq["seed"]))),
                },
            };
            // fuel is only meaningful after a real call (a `nop` makes none)
            if let (true, Some(f)) = (called, core.last_fuel()) {
                let s = stats.entry(name.to_string()).or_default();
                s.min = if s.n == 0 { f } else { s.min.min(f) };
                s.max = s.max.max(f);
                s.sum += f as u128;
                s.n += 1;
            }
            let mem = hex::encode(&core.state_sha256()[..8]);
            steps += 1;
            if got != seq["ret"][k] || mem != seq["mem"][k].as_str().unwrap_or("") {
                bad += 1;
                if shown < 10 {
                    shown += 1;
                    println!("  DIFF seed {} step {k} {op:?}: ret {got} vs {}, memory {}", seq["seed"], seq["ret"][k],
                        if mem == seq["mem"][k].as_str().unwrap_or("") { "same" } else { "DIFFERENT" });
                }
                break; // the state has diverged; later steps mean nothing
            }
        }
    }
    println!("trace: node {}, V8 {}", meta["node"].as_str().unwrap_or("?"), meta["v8"].as_str().unwrap_or("?"));
    println!("host B (wasmtime crate pinned =51.0.2, {strategy}{}) vs trace", if fuel.is_some() { ", fuel metering on" } else { "" });
    println!("sequences: {sequences}{}, steps compared: {steps}, sequences with a difference: {bad}", if limit == usize::MAX { "" } else { " (limited)" });
    if !stats.is_empty() {
        println!("fuel per call (min / mean / max) by operation:");
        for (name, s) in &stats {
            println!("  {name:<8} n={:<6} {:>6} / {:>8.1} / {:>7}", s.n, s.min, s.sum as f64 / s.n as f64, s.max);
        }
    }
    println!("{}", if bad == 0 { "host B: identical to the V8 trace on this corpus" } else { "host B: DIFFERENCES FOUND" });
    std::process::exit(if bad == 0 { 0 } else { 1 });
}
