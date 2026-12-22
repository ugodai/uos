//! Host B, milestone H0.
//!
//! Embeds Wasmtime and executes the canonical U-Machine core module (`build/uos.wasm`).
//! The host does not define or alter core semantics; it only
//!   * pins the module by SHA-256 and refuses any other module,
//!   * gives the module no imports (the core has none; anything else must be specified first),
//!   * limits resources (one 64 KiB memory, one instance; optional per-call fuel),
//!   * exposes the core's whole state as its linear memory, so a state commitment is a hash of that memory
//!     and a failed call can be rolled back by restoring a snapshot.
//!
//! What is deliberately NOT here: persistence format, gas schedule, epoch/seed delivery, ABCI. Those are open
//! design items (`docs/COMPONENTS-LANGS.md`, `docs/IPC.md`).

use anyhow::{Context, Result, anyhow, bail, ensure};
use sha2::{Digest, Sha256};
use wasmtime::{Config, Engine, Instance, Memory, Module, Store, StoreLimits, StoreLimitsBuilder, Trap, Val, ValType};

/// Size of the core's linear memory: exactly one WASM page.
pub const MEMORY_BYTES: usize = 65_536;

/// How Wasmtime turns the module into executable code. Cranelift is the default and the production candidate.
/// Winch (baseline compiler) and Pulley (portable interpreter) exist for cross-strategy determinism checks and
/// need the `winch` / `pulley` cargo features.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Strategy {
    #[default]
    Cranelift,
    Winch,
    Pulley,
}

impl std::str::FromStr for Strategy {
    type Err = anyhow::Error;
    fn from_str(s: &str) -> Result<Self> {
        match s {
            "cranelift" => Ok(Self::Cranelift),
            "winch" => Ok(Self::Winch),
            "pulley" => Ok(Self::Pulley),
            other => bail!("unknown strategy `{other}` (cranelift, winch, pulley)"),
        }
    }
}

impl std::fmt::Display for Strategy {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            Self::Cranelift => "Cranelift",
            Self::Winch => "Winch",
            Self::Pulley => "Pulley (interpreter)",
        })
    }
}

#[derive(Clone, Debug, Default)]
pub struct CoreConfig {
    pub strategy: Strategy,
    /// Refuse a module whose SHA-256 differs from this one.
    pub expected_sha256: Option<[u8; 32]>,
    /// Fuel budget per call. `None` disables metering.
    pub fuel_per_call: Option<u64>,
}

/// A WASM trap raised by a call (including running out of fuel). After a trap the instance state is undefined.
#[derive(Debug)]
pub struct TrapError {
    pub trap: Trap,
    /// Full diagnostic text, including the WASM backtrace.
    pub detail: String,
}

impl std::fmt::Display for TrapError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "wasm trap: {}", self.trap)
    }
}

impl std::error::Error for TrapError {}

/// True if the error is a WASM trap (as opposed to a host error such as a bad argument).
pub fn is_trap(e: &anyhow::Error) -> bool {
    e.downcast_ref::<TrapError>().is_some()
}

/// Result of a call made through [`Core::call_transactional`].
#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    /// The call returned; `None` for functions without a result. i32 results are sign-extended.
    Returned(Option<i64>),
    /// Fuel ran out. The state was restored to what it was before the call.
    OutOfFuel,
    /// Any other trap. The state was restored.
    Trapped(String),
}

fn engine_config(cfg: &CoreConfig) -> Result<Config> {
    let mut c = Config::new();
    c.consume_fuel(cfg.fuel_per_call.is_some());
    match cfg.strategy {
        Strategy::Cranelift => {}
        Strategy::Winch => {
            ensure!(cfg!(feature = "winch"), "the `winch` cargo feature is not enabled");
            c.strategy(wasmtime::Strategy::Winch);
        }
        Strategy::Pulley => {
            ensure!(cfg!(feature = "pulley"), "the `pulley` cargo feature is not enabled");
            c.target("pulley64").map_err(|e| anyhow!("{e}"))?;
        }
    }
    // The core uses no floating point; canonicalizing NaNs anyway removes one source of divergence
    // (Winch does not implement this option, and the core does not need it).
    if cfg.strategy != Strategy::Winch {
        c.cranelift_nan_canonicalization(true);
    }
    // Restrict the engine to the feature set the core needs (it uses bulk memory, `memory.fill`).
    // Threads are not compiled in at all (the `threads` feature is off), so they cannot be enabled.
    c.wasm_simd(false);
    c.wasm_relaxed_simd(false);
    c.wasm_multi_memory(false);
    c.wasm_memory64(false);
    Ok(c)
}

/// A validated, compiled core module. Share it between instances.
pub struct CoreModule {
    engine: Engine,
    module: Module,
    sha256: [u8; 32],
    cfg: CoreConfig,
}

impl CoreModule {
    pub fn from_bytes(bytes: &[u8], cfg: CoreConfig) -> Result<Self> {
        let sha256: [u8; 32] = Sha256::digest(bytes).into();
        if let Some(expected) = cfg.expected_sha256 {
            ensure!(
                expected == sha256,
                "module hash mismatch: expected {}, got {}",
                hex::encode(expected),
                hex::encode(sha256)
            );
        }
        let engine = Engine::new(&engine_config(&cfg)?).map_err(|e| anyhow!("{e}"))?;
        let module = Module::from_binary(&engine, bytes).map_err(|e| anyhow!("{e}")).context("module validation/compilation")?;
        let imports: Vec<String> = module.imports().map(|i| format!("{}.{}", i.module(), i.name())).collect();
        ensure!(imports.is_empty(), "the core must have no imports, found: {imports:?}");
        Ok(Self { engine, module, sha256, cfg })
    }

    pub fn from_file(path: &std::path::Path, cfg: CoreConfig) -> Result<Self> {
        let bytes = std::fs::read(path).with_context(|| format!("reading {}", path.display()))?;
        Self::from_bytes(&bytes, cfg)
    }

    pub fn sha256(&self) -> [u8; 32] {
        self.sha256
    }

    pub fn instantiate(&self) -> Result<Core> {
        let limits = StoreLimitsBuilder::new().memory_size(MEMORY_BYTES).memories(1).instances(1).trap_on_grow_failure(true).build();
        let mut store = Store::new(&self.engine, limits);
        store.limiter(|l: &mut StoreLimits| l);
        let instance = Instance::new(&mut store, &self.module, &[]).map_err(|e| anyhow!("{e}"))?;
        let memory = instance.get_memory(&mut store, "memory").ok_or_else(|| anyhow!("module does not export `memory`"))?;
        ensure!(memory.data_size(&store) == MEMORY_BYTES, "unexpected memory size {}", memory.data_size(&store));
        Ok(Core { store, instance, memory, fuel_per_call: self.cfg.fuel_per_call, last_fuel: None })
    }
}

/// One instance of the core (one QED). The whole state is the linear memory.
pub struct Core {
    store: Store<StoreLimits>,
    instance: Instance,
    memory: Memory,
    fuel_per_call: Option<u64>,
    last_fuel: Option<u64>,
}

impl Core {
    /// Fuel consumed by the most recent call (None if metering is off).
    pub fn last_fuel(&self) -> Option<u64> {
        self.last_fuel
    }

    pub fn exports(&mut self) -> Vec<String> {
        self.instance.exports(&mut self.store).map(|e| e.name().to_string()).collect()
    }

    /// Call an export. Arguments are converted by the export's parameter types: an i32 parameter takes values in
    /// `-2^31..2^32`, an i64 parameter takes values in `-2^63..2^64`; anything else is rejected, never truncated.
    /// A trap is returned as an error; after a trap the instance state is undefined (use `call_transactional`).
    pub fn call(&mut self, name: &str, args: &[i128]) -> Result<Option<i64>> {
        let func = self.instance.get_func(&mut self.store, name).ok_or_else(|| anyhow!("no export named `{name}`"))?;
        let ty = func.ty(&self.store);
        let params: Vec<ValType> = ty.params().collect();
        ensure!(params.len() == args.len(), "`{name}` takes {} arguments, got {}", params.len(), args.len());
        let mut vals = Vec::with_capacity(args.len());
        for (p, &a) in params.iter().zip(args) {
            vals.push(match p {
                ValType::I32 => {
                    ensure!((-(1i128 << 31)..(1i128 << 32)).contains(&a), "argument {a} does not fit an i32");
                    Val::I32(a as i32)
                }
                ValType::I64 => {
                    ensure!((-(1i128 << 63)..(1i128 << 64)).contains(&a), "argument {a} does not fit an i64");
                    Val::I64(a as i64)
                }
                other => bail!("`{name}` has unsupported parameter type {other:?}"),
            });
        }
        let mut results = vec![Val::I32(0); ty.results().len()];
        if let Some(f) = self.fuel_per_call {
            self.store.set_fuel(f).map_err(|e| anyhow!("{e}"))?;
        }
        let r = func.call(&mut self.store, &vals, &mut results);
        if let Some(f) = self.fuel_per_call {
            self.last_fuel = self.store.get_fuel().ok().map(|left| f - left);
        }
        if let Err(e) = r {
            return Err(match e.downcast_ref::<Trap>() {
                Some(t) => anyhow::Error::new(TrapError { trap: *t, detail: format!("{e:#}") }),
                None => anyhow!("{e:#}"),
            });
        }
        Ok(match results.first() {
            None => None,
            Some(Val::I32(v)) => Some(*v as i64),
            Some(Val::I64(v)) => Some(*v),
            Some(other) => bail!("`{name}` returned unsupported type {other:?}"),
        })
    }

    /// Like [`Core::call`], but a trap (including running out of fuel) restores the state to what it was
    /// before the call. Host errors (unknown export, bad arguments) are `Err` and leave the state untouched.
    pub fn call_transactional(&mut self, name: &str, args: &[i128]) -> Result<Outcome> {
        let before = self.snapshot();
        match self.call(name, args) {
            Ok(r) => Ok(Outcome::Returned(r)),
            Err(e) => match e.downcast_ref::<TrapError>() {
                Some(t) => {
                    let outcome = if t.trap == Trap::OutOfFuel { Outcome::OutOfFuel } else { Outcome::Trapped(t.to_string()) };
                    self.restore(&before)?;
                    Ok(outcome)
                }
                None => Err(e),
            },
        }
    }

    /// The whole state of the core.
    pub fn snapshot(&self) -> Vec<u8> {
        self.memory.data(&self.store).to_vec()
    }

    pub fn restore(&mut self, snapshot: &[u8]) -> Result<()> {
        ensure!(snapshot.len() == MEMORY_BYTES, "snapshot has {} bytes", snapshot.len());
        self.memory.data_mut(&mut self.store).copy_from_slice(snapshot);
        Ok(())
    }

    /// SHA-256 of the entire linear memory: the state commitment of this instance.
    pub fn state_sha256(&self) -> [u8; 32] {
        Sha256::digest(self.memory.data(&self.store)).into()
    }

    pub fn read(&self, offset: usize, len: usize) -> Result<Vec<u8>> {
        let data = self.memory.data(&self.store);
        ensure!(offset.checked_add(len).is_some_and(|e| e <= data.len()), "read out of bounds");
        Ok(data[offset..offset + len].to_vec())
    }

    pub fn write(&mut self, offset: usize, bytes: &[u8]) -> Result<()> {
        let data = self.memory.data_mut(&mut self.store);
        ensure!(offset.checked_add(bytes.len()).is_some_and(|e| e <= data.len()), "write out of bounds");
        data[offset..offset + bytes.len()].copy_from_slice(bytes);
        Ok(())
    }
}
