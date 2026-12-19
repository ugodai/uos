  ;; ================= mixer / commitments =================
  (func $splitmix (param $x i64) (result i64)
    (local $z i64)
    (local.set $z (i64.add (local.get $x) (i64.const 0x9E3779B97F4A7C15)))
    (local.set $z (i64.mul (i64.xor (local.get $z) (i64.shr_u (local.get $z) (i64.const 30)))
                           (i64.const 0xBF58476D1CE4E5B9)))
    (local.set $z (i64.mul (i64.xor (local.get $z) (i64.shr_u (local.get $z) (i64.const 27)))
                           (i64.const 0x94D049BB133111EB)))
    (i64.xor (local.get $z) (i64.shr_u (local.get $z) (i64.const 31))))

  ;; H(epoch, seed)
  (func $commit (param $e i32) (param $seed i64) (result i64)
    (call $splitmix (i64.xor (call $splitmix (i64.extend_i32_u (local.get $e)))
                             (local.get $seed))))
