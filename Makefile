WAT2WASM ?= npx wat2wasm
build/uos.wasm: src/uos.wat
	mkdir -p build
	$(WAT2WASM) src/uos.wat -o build/uos.wasm
clean:
	rm -rf build
test: build/uos.wasm
	node tests/run.mjs
