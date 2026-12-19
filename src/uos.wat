;; UOS skeleton (M0 in progress). Memory map: docs/MVP-1.0.md
;; Consolidated implementation to be merged here from the design sketches.
(module
  (memory (export "memory") 1)
  (global $HDR_COUNT i32 (i32.const 0))   ;; node_count
  (func (export "u_count") (result i32)
    (i32.load (global.get $HDR_COUNT))))
