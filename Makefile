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
check: test capacity sha256 fuzz

.PHONY: all test fuzz capacity sha256 check clean
clean:
	rm -rf build
