  ;; ================= epochs =================
  (func (export "qm_set_qed") (param $q i64) (i64.store (global.get $HDR_QED) (local.get $q)))

  (func (export "qm_begin_epoch") (param $seed i64) (result i32)
    (local $e i32)
    (local.set $e (i32.load (global.get $HDR_EPOCH)))
    (if (i32.ge_u (local.get $e) (global.get $MAX_EPOCHS)) (then (return (i32.const 0))))
    (local.set $e (i32.add (local.get $e) (i32.const 1)))
    (i64.store (i32.add (global.get $EPOCHS_BASE)
                        (i32.mul (i32.sub (local.get $e) (i32.const 1)) (i32.const 8)))
               (local.get $seed))
    (call $commit_store (local.get $e) (local.get $seed) (call $ecommit_slot (local.get $e)))
    (i64.store (global.get $HDR_SEED) (local.get $seed))
    (i32.store (global.get $HDR_EPOCH) (local.get $e))
    (local.get $e))

  (func (export "qm_epoch") (result i32) (i32.load (global.get $HDR_EPOCH)))

  ;; copies the 32-byte commitment H(epoch, seed) to $out; 1 ok, 0 unknown epoch
  (func (export "qm_epoch_commit") (param $e i32) (param $out i32) (result i32)
    (if (i32.or (i32.eqz (local.get $e)) (i32.gt_u (local.get $e) (i32.load (global.get $HDR_EPOCH))))
      (then (return (i32.const 0))))
    (call $copy32 (local.get $out) (call $ecommit_slot (local.get $e)))
    (i32.const 1))

  (func (export "qm_check_epoch") (param $e i32) (param $seed i64) (result i32)
    (if (i32.or (i32.eqz (local.get $e)) (i32.gt_u (local.get $e) (i32.load (global.get $HDR_EPOCH))))
      (then (return (i32.const 0))))
    (call $commit_eq (local.get $e) (local.get $seed) (call $ecommit_slot (local.get $e))))

  (func $seed_of (param $e i32) (param $seed i64) (param $ext i32) (result i64)
    (if (local.get $ext) (then (return (local.get $seed))))
    (i64.load (i32.add (global.get $EPOCHS_BASE)
                       (i32.mul (i32.sub (local.get $e) (i32.const 1)) (i32.const 8)))))
