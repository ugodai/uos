;; UOS 1.0 (M0) -- consolidated. Memory map: docs/MVP-1.0.md
;; R = U(O,S): O = Atom (operation), S = Quantum | Atom (data). U -> Quantum, I -> Atom.
;; Hashing: SHA-256 (single block). Salts are truncated to 64 bits; commitments are 256 bits.
  (memory (export "memory") 1)

  ;; ---- header ----
  (global $HDR_COUNT  i32 (i32.const 0))   ;; nodes
  (global $HDR_SEALED i32 (i32.const 4))
  (global $HDR_ATOMS  i32 (i32.const 8))
  (global $HDR_VECS   i32 (i32.const 12))
  (global $HDR_SEED   i32 (i32.const 16))  ;; i64, current epoch seed
  (global $HDR_GROUPS i32 (i32.const 24))
  (global $HDR_NONCE  i32 (i32.const 32))  ;; i64
  (global $HDR_QED    i32 (i32.const 40))  ;; i64
  (global $HDR_EPOCH  i32 (i32.const 48))

  ;; ---- zones ----
  (global $NODES_BASE   i32 (i32.const 4096))
  (global $RESULTS_BASE i32 (i32.const 8192))
  (global $CREATED_BASE i32 (i32.const 9216))
  (global $SALTS_BASE   i32 (i32.const 10240))
  (global $ATOMS_BASE   i32 (i32.const 12288))
  (global $VS_BASE      i32 (i32.const 16384))
  (global $GROUPS_BASE  i32 (i32.const 20480))
  (global $RECORDS_BASE i32 (i32.const 22528))
  (global $EPOCHS_BASE  i32 (i32.const 30720))
  (global $KTAB         i32 (i32.const 32768))   ;; SHA-256 round constants (256 B, data segment)
  (global $SCRATCH      i32 (i32.const 33280))   ;; hash scratch (352 B), zeroed after every use
  (global $ECOMMIT_BASE i32 (i32.const 33792))   ;; 64 x 32 B  H(epoch, seed)
  (global $GCOMMIT_BASE i32 (i32.const 35840))   ;; 64 x 32 B
  (global $RCOMMIT_BASE i32 (i32.const 37888))   ;; 256 x 32 B, indexed by cell id
  (global $MAX_NODES  i32 (i32.const 256))
  (global $MAX_ATOMS  i32 (i32.const 256))
  (global $MAX_VECS   i32 (i32.const 256))
  (global $MAX_GROUPS i32 (i32.const 64))
  (global $MAX_EPOCHS i32 (i32.const 64))

  (global $TAG_ATOM i32 (i32.const 0x80000000))
  (global $T_SYMBOL i32 (i32.const 0))
  (global $T_INTEGER i32 (i32.const 1))
  (global $T_VECTOR i32 (i32.const 2))
  (global $T_BASIS  i32 (i32.const 3))
  (global $T_CLOSURE i32 (i32.const 4))  ;; partially applied binary operation (see 05-primitives)
  (global $ONE60    i64 (i64.const 0x1000000000000000))
  (global $NORM_TOL i64 (i64.const 0x100000000))
