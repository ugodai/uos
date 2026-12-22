//! Host B integration tests. They need the built core: run `make` in the repository root first
//! (the path can be overridden with UOS_WASM).

use sha2::{Digest, Sha256};
use uos_host::{Core, CoreConfig, CoreModule, MEMORY_BYTES, Outcome};

fn wasm_path() -> std::path::PathBuf {
    std::env::var("UOS_WASM").map(Into::into).unwrap_or_else(|_| std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../build/uos.wasm"))
}

fn module(cfg: CoreConfig) -> CoreModule {
    let p = wasm_path();
    assert!(p.exists(), "{} not found: build the core first (`make` in the repository root)", p.display());
    CoreModule::from_file(&p, cfg).expect("load core")
}

fn core(cfg: CoreConfig) -> Core {
    module(cfg).instantiate().expect("instantiate")
}

/// Call an export that returns a value and return it as i128.
fn run(c: &mut Core, name: &str, args: &[i128]) -> i128 {
    c.call(name, args).unwrap().unwrap() as i128
}

#[test]
fn the_core_has_no_imports_and_exactly_one_memory_page() {
    let mut c = core(CoreConfig::default());
    assert_eq!(c.snapshot().len(), MEMORY_BYTES);
    let ex = c.exports();
    for name in ["u_node_new", "i_measure", "qed_export", "qed_import", "qm_begin_epoch", "atom_intern", "memory"] {
        assert!(ex.iter().any(|e| e == name), "missing export {name}");
    }
}

#[test]
fn the_module_hash_pin_accepts_the_right_module_and_refuses_another() {
    let bytes = std::fs::read(wasm_path()).unwrap();
    let good: [u8; 32] = Sha256::digest(&bytes).into();
    assert!(CoreModule::from_bytes(&bytes, CoreConfig { expected_sha256: Some(good), ..Default::default() }).is_ok());
    let mut bad = good;
    bad[0] ^= 1;
    let err = CoreModule::from_bytes(&bytes, CoreConfig { expected_sha256: Some(bad), ..Default::default() }).err().unwrap();
    assert!(err.to_string().contains("hash mismatch"), "{err}");
}

#[test]
fn a_module_that_declares_imports_is_refused() {
    // (module (import "env" "f" (func)))
    let wasm = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60, 0x00, 0x00, 0x02, 0x09, 0x01, 0x03, b'e', b'n', b'v', 0x01, b'f', 0x00, 0x00];
    let err = CoreModule::from_bytes(&wasm, CoreConfig::default()).err().expect("must refuse");
    assert!(err.to_string().contains("no imports"), "{err}");
}

#[test]
fn host_errors_are_errors_not_traps_and_leave_the_state_alone() {
    let mut c = core(CoreConfig::default());
    let h = c.state_sha256();
    assert!(c.call("no_such_export", &[]).is_err());
    assert!(c.call("u_node_new", &[1]).is_err(), "wrong arity");
    assert!(c.call("u_node_new", &[1 << 40, 0]).is_err(), "value does not fit an i32 parameter");
    assert!(c.call("qm_begin_epoch", &[1i128 << 70]).is_err(), "value does not fit an i64 parameter");
    assert_eq!(c.state_sha256(), h);
}

#[test]
fn no_cloning_and_chain_evaluation_through_the_host() {
    let mut c = core(CoreConfig::default());
    let neg = run(&mut c, "atom_intern", &[0, 1]); // Symbol 1 = neg
    let a3 = run(&mut c, "atom_intern", &[1, 3]);
    let q1 = run(&mut c, "u_node_new", &[neg, a3]);
    let q2 = run(&mut c, "u_node_new", &[neg, q1]);
    assert_eq!((q1, q2), (1, 2));
    assert_eq!(run(&mut c, "u_node_new", &[neg, q1]), 0, "q1 is consumed");
    let r = run(&mut c, "i_measure", &[q2]);
    assert_eq!(run(&mut c, "atom_data", &[r]), 3);
    assert_eq!(run(&mut c, "i_measure", &[q2]), r, "the second measurement returns the same atom");
}

#[test]
fn binary_operations_through_the_host() {
    let mut c = core(CoreConfig::default());
    let add = run(&mut c, "atom_intern", &[0, 5]);
    let a3 = run(&mut c, "atom_intern", &[1, 3]);
    let a4 = run(&mut c, "atom_intern", &[1, 4]);
    let q = run(&mut c, "u_node_new", &[add, a3]);
    let clo = run(&mut c, "i_measure", &[q]);
    assert_eq!(run(&mut c, "atom_type", &[clo]), 4, "U(add, 3) measures to a closure atom");
    let q = run(&mut c, "u_node_new", &[clo, a4]);
    let seven = run(&mut c, "i_measure", &[q]);
    assert_eq!(run(&mut c, "atom_data", &[seven]), 7);
}

#[test]
fn two_instances_fed_the_same_calls_have_the_same_state_and_the_same_fuel() {
    let m = module(CoreConfig { fuel_per_call: Some(10_000_000), ..Default::default() });
    let (mut a, mut b) = (m.instantiate().unwrap(), m.instantiate().unwrap());
    for c in [&mut a, &mut b] {
        c.call("qm_begin_epoch", &[7]).unwrap();
        c.call("vs_put", &[759250125, 0, 759250125, 0]).unwrap();
        c.call("qm_load", &[1]).unwrap();
    }
    assert_eq!(a.state_sha256(), b.state_sha256());
    assert_eq!(a.last_fuel(), b.last_fuel());
    assert!(a.last_fuel().unwrap() > 0);
}

#[test]
fn running_out_of_fuel_traps_and_the_state_is_rolled_back() {
    // sha256 of a 55-byte message copies the message into scratch memory and then compresses: with a small budget
    // it fails after it has already written to memory.
    let m = module(CoreConfig { fuel_per_call: Some(1_500), ..Default::default() });
    let mut c = m.instantiate().unwrap();
    c.write(50_000, &[0x61; 55]).unwrap();
    let before = c.state_sha256();
    let out = c.call_transactional("sha256", &[50_000, 55, 52_000]).unwrap();
    assert_eq!(out, Outcome::OutOfFuel);
    assert_eq!(c.state_sha256(), before, "a partially executed call must leave no trace");

    // the same call with a sufficient budget succeeds and writes the digest
    let m2 = module(CoreConfig { fuel_per_call: Some(50_000_000), ..Default::default() });
    let mut d = m2.instantiate().unwrap();
    d.write(50_000, &[0x61; 55]).unwrap();
    assert_eq!(d.call_transactional("sha256", &[50_000, 55, 52_000]).unwrap(), Outcome::Returned(Some(1)));
    assert_eq!(d.read(52_000, 32).unwrap(), Sha256::digest([0x61u8; 55]).to_vec(), "digest matches an independent SHA-256");
}

#[test]
fn snapshot_and_restore_round_trip() {
    let mut c = core(CoreConfig::default());
    let s0 = c.snapshot();
    c.call("atom_intern", &[1, 42]).unwrap();
    assert_ne!(c.snapshot(), s0);
    c.restore(&s0).unwrap();
    assert_eq!(c.snapshot(), s0);
    assert!(c.restore(&s0[1..]).is_err());
}

/// Needs `cargo test --features winch,pulley`.
#[cfg(all(feature = "winch", feature = "pulley"))]
#[test]
fn every_strategy_ends_in_the_same_state_although_fuel_is_metered_differently() {
    use uos_host::Strategy;
    let (mut states, mut fuel) = (vec![], vec![]);
    for strategy in [Strategy::Cranelift, Strategy::Winch, Strategy::Pulley] {
        let mut c = module(CoreConfig { strategy, fuel_per_call: Some(10_000_000), ..Default::default() }).instantiate().unwrap();
        let mut total = 0;
        for (name, args) in [("qm_begin_epoch", vec![7]), ("vs_put", vec![759250125, 0, 759250125, 0]), ("qm_load", vec![1]), ("qm_begin_epoch", vec![8])] {
            c.call(name, &args).unwrap();
            total += c.last_fuel().unwrap();
        }
        let cell = c.call("qm_load", &[1]).unwrap().unwrap() as i128;
        c.call("qm_begin_epoch", &[9]).unwrap();
        c.call("i_measure", &[cell]).unwrap();
        total += c.last_fuel().unwrap();
        states.push(c.state_sha256());
        fuel.push((strategy.to_string(), total));
    }
    assert!(states.windows(2).all(|w| w[0] == w[1]), "state must not depend on the compilation strategy");
    // Fuel is only reported: it is NOT asserted equal. Observed with Wasmtime 51.0.2: Cranelift == Pulley, Winch differs.
    eprintln!("fuel by strategy for the same script: {fuel:?}");
}
