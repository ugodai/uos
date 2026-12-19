  ;; ================= U =================
  ;; checks first, effects last. salt 0 = derive. kind 0 = E, 1 = C.
  (func $new_node_s (param $o i32) (param $s i32) (param $kind i32) (param $salt i64) (result i32)
    (local $n i32) (local $a i32) (local $c i64) (local $base i64)
    (if (i32.load (global.get $HDR_SEALED)) (then (return (i32.const 0))))
    (if (i32.eqz (call $atom_ok (local.get $o))) (then (return (i32.const 0))))
    (if (i32.eqz (call $s_valid (local.get $s))) (then (return (i32.const 0))))
    (if (i32.eqz (call $ref_is_atom (local.get $s)))
      (then
        (if (i32.ne (call $state (local.get $s)) (i32.const 0)) (then (return (i32.const 0))))
        (if (i32.load offset=8 (call $node_addr (local.get $s))) (then (return (i32.const 0))))))
    (local.set $n (i32.load (global.get $HDR_COUNT)))
    (if (i32.ge_u (local.get $n) (global.get $MAX_NODES)) (then (return (i32.const 0))))
    (if (i64.eqz (local.get $salt))
      (then
        (if (call $ref_is_atom (local.get $s))
          (then
            (local.set $c (i64.load (global.get $HDR_NONCE)))
            (i64.store (global.get $HDR_NONCE) (i64.add (local.get $c) (i64.const 1)))
            (local.set $base
              (call $splitmix
                (i64.xor
                  (call $splitmix
                    (i64.xor (i64.shl (i64.extend_i32_u (call $atom_type (local.get $s))) (i64.const 32))
                             (call $atom_dat (local.get $s))))
                  (i64.xor (i64.shl (i64.load (global.get $HDR_QED)) (i64.const 32))
                           (local.get $c))))))
          (else (local.set $base (call $salt_get (local.get $s)))))
        (local.set $salt
          (call $splitmix
            (i64.xor (local.get $base)
              (call $splitmix
                (i64.xor (call $atom_dat (local.get $o))
                         (i64.shl (i64.extend_i32_u (local.get $kind)) (i64.const 56)))))))))
    (i64.store (call $salt_slot (i32.add (local.get $n) (i32.const 1))) (local.get $salt))
    (i32.store (i32.add (global.get $CREATED_BASE) (i32.mul (local.get $n) (i32.const 4)))
               (i32.load (global.get $HDR_EPOCH)))
    (i32.store (i32.add (global.get $RESULTS_BASE) (i32.mul (local.get $n) (i32.const 4)))
               (i32.const 0))
    (local.set $a (i32.add (global.get $NODES_BASE) (i32.mul (local.get $n) (i32.const 16))))
    (i32.store (local.get $a) (local.get $o))
    (i32.store offset=4 (local.get $a) (local.get $s))
    (i32.store offset=8 (local.get $a) (i32.const 0))
    (i32.store offset=12 (local.get $a) (local.get $kind))
    (i32.store (global.get $HDR_COUNT) (i32.add (local.get $n) (i32.const 1)))
    (if (i32.eqz (call $ref_is_atom (local.get $s)))
      (then (drop (call $consume (local.get $s)))))
    (i32.add (local.get $n) (i32.const 1)))

  (func $new_node (param $o i32) (param $s i32) (param $kind i32) (result i32)
    (call $new_node_s (local.get $o) (local.get $s) (local.get $kind) (i64.const 0)))

  (func (export "u_node_new") (param $o i32) (param $s i32) (result i32)
    (call $new_node (local.get $o) (local.get $s) (i32.const 0)))
  (func (export "u_node_new_c") (param $o i32) (param $s i32) (result i32)
    (call $new_node (local.get $o) (local.get $s) (i32.const 1)))

  (func (export "qm_load") (param $vec i32) (result i32)
    (local $link i32) (local $op i32)
    (if (i32.eqz (call $vec_ok (local.get $vec))) (then (return (i32.const 0))))
    (local.set $link (call $vs_link (local.get $vec)))
    (if (i32.eqz (local.get $link)) (then (return (i32.const 0))))
    (local.set $op (call $atom_intern (global.get $T_SYMBOL) (i64.const 2)))
    (if (i32.eqz (local.get $op)) (then (return (i32.const 0))))
    (call $new_node (local.get $op) (local.get $link) (i32.const 0)))
