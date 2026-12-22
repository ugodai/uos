# Component A (core): assembled from core/src/*.wat (sorted by name) between '(module' and ')'.
# WAT has no include mechanism, so function ORDER is the file order (it fixes function indices).
WAT2WASM ?= npx wat2wasm
SRC := $(sort $(wildcard core/src/*.wat))

all: build/uos.wasm

build/uos.wat: $(SRC)
	mkdir -p build
	{ echo '(module'; cat $(SRC); echo ')'; } > $@

build/uos.wasm: build/uos.wat
	$(WAT2WASM) build/uos.wat -o build/uos.wasm

test: build/uos.wasm
	node tests/core/run.mjs
fuzz: build/uos.wasm
	node tests/core/fuzz.mjs
capacity: build/uos.wasm
	node tests/core/capacity.mjs
sha256: build/uos.wasm
	node tests/core/sha256.mjs
binary: build/uos.wasm
	node tests/core/binary.mjs
check: test capacity sha256 binary fuzz

.PHONY: all test fuzz capacity sha256 binary check clean
clean:
	rm -rf build

# Cross-runtime check (optional, needs `pip install wasmtime`): V8 trace replayed on Wasmtime.
crossruntime: build/uos.wasm
	node tests/crossruntime/gen_trace.mjs
	python3 tests/crossruntime/replay_wasmtime.py build/trace.json build/uos.wasm
.PHONY: crossruntime

# Host B (needs Rust >= 1.97, `cargo` on PATH; the core must be built first).
host-test: build/uos.wasm
	cd host && cargo test
host-replay: build/uos.wasm
	node tests/crossruntime/gen_trace.mjs
	cd host && cargo run --quiet --bin replay -- ../build/trace.json ../build/uos.wasm $(REPLAY_ARGS)
host-replay-strategies: build/uos.wasm
	node tests/crossruntime/gen_trace.mjs
	cd host && for s in cranelift winch pulley; do \
	  cargo run --quiet --features winch,pulley --bin replay -- ../build/trace.json ../build/uos.wasm --strategy $$s $(REPLAY_ARGS) || exit 1; \
	  cargo run --quiet --features winch,pulley --bin replay -- ../build/trace.json ../build/uos.wasm --strategy $$s --fuel 1000000000 $(REPLAY_ARGS) > ../build/fuel_$$s.txt || exit 1; \
	  grep -v "^  " ../build/fuel_$$s.txt; \
	done
.PHONY: host-test host-replay host-replay-strategies
