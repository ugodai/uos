  ;; ================= vector store (1 qubit, Q1.30) =================
  (func $vec_addr (param $id i32) (result i32)
    (i32.add (global.get $VS_BASE)
             (i32.mul (i32.sub (local.get $id) (i32.const 1)) (i32.const 16))))
  (func $vec_ok (param $id i32) (result i32)
    (i32.and (i32.ne (local.get $id) (i32.const 0))
             (i32.le_u (local.get $id) (i32.load (global.get $HDR_VECS)))))
  (func $vf (param $id i32) (param $k i32) (result i64)
    (i64.extend_i32_s (i32.load (i32.add (call $vec_addr (local.get $id))
                                         (i32.shl (local.get $k) (i32.const 2))))))
  (func $sq (param $x i64) (result i64) (i64.mul (local.get $x) (local.get $x)))
  (func $abs64 (param $x i64) (result i64)
    (select (i64.sub (i64.const 0) (local.get $x)) (local.get $x)
            (i64.lt_s (local.get $x) (i64.const 0))))

  (func $isqrt (param $n i64) (result i64)
    (local $res i64) (local $bit i64)
    (local.set $bit (i64.const 0x4000000000000000))
    (block $d1 (loop $l1
      (br_if $d1 (i64.le_u (local.get $bit) (local.get $n)))
      (local.set $bit (i64.shr_u (local.get $bit) (i64.const 2)))
      (br $l1)))
    (block $d2 (loop $l2
      (br_if $d2 (i64.eqz (local.get $bit)))
      (if (i64.ge_u (local.get $n) (i64.add (local.get $res) (local.get $bit)))
        (then
          (local.set $n (i64.sub (local.get $n) (i64.add (local.get $res) (local.get $bit))))
          (local.set $res (i64.add (i64.shr_u (local.get $res) (i64.const 1)) (local.get $bit))))
        (else
          (local.set $res (i64.shr_u (local.get $res) (i64.const 1)))))
      (local.set $bit (i64.shr_u (local.get $bit) (i64.const 2)))
      (br $l2)))
    (local.get $res))

  (func $vs_put (export "vs_put") (param $ar i32) (param $ai i32) (param $br i32) (param $bi i32)
        (result i32)
    (local $m2 i64) (local $mag i64) (local $nr i64) (local $ni i64)
    (local $ar64 i64) (local $ai64 i64) (local $br64 i64) (local $bi64 i64)
    (local $i i32) (local $n i32) (local $p i32)
    (local.set $ar64 (i64.extend_i32_s (local.get $ar)))
    (local.set $ai64 (i64.extend_i32_s (local.get $ai)))
    (local.set $br64 (i64.extend_i32_s (local.get $br)))
    (local.set $bi64 (i64.extend_i32_s (local.get $bi)))
    (if (i64.gt_u
          (call $abs64
            (i64.sub
              (i64.add (i64.add (call $sq (local.get $ar64)) (call $sq (local.get $ai64)))
                       (i64.add (call $sq (local.get $br64)) (call $sq (local.get $bi64))))
              (global.get $ONE60)))
          (global.get $NORM_TOL))
      (then (return (i32.const 0))))
    (local.set $m2 (i64.add (call $sq (local.get $ar64)) (call $sq (local.get $ai64))))
    (if (i64.eqz (local.get $m2))
      (then
        (local.set $nr (call $isqrt (i64.add (call $sq (local.get $br64)) (call $sq (local.get $bi64)))))
        (local.set $ni (i64.const 0))
        (local.set $mag (i64.const 0)))
      (else
        (local.set $mag (call $isqrt (local.get $m2)))
        (local.set $nr (i64.div_s
          (i64.add (i64.mul (local.get $br64) (local.get $ar64))
                   (i64.mul (local.get $bi64) (local.get $ai64)))
          (local.get $mag)))
        (local.set $ni (i64.div_s
          (i64.sub (i64.mul (local.get $bi64) (local.get $ar64))
                   (i64.mul (local.get $br64) (local.get $ai64)))
          (local.get $mag)))))
    (local.set $ar (i32.wrap_i64 (local.get $mag)))
    (local.set $ai (i32.const 0))
    (local.set $br (i32.wrap_i64 (local.get $nr)))
    (local.set $bi (i32.wrap_i64 (local.get $ni)))
    (local.set $n (i32.load (global.get $HDR_VECS)))
    (local.set $i (i32.const 1))
    (block $end
      (loop $scan
        (br_if $end (i32.gt_u (local.get $i) (local.get $n)))
        (local.set $p (call $vec_addr (local.get $i)))
        (if (i32.and
              (i32.and (i32.eq (i32.load (local.get $p)) (local.get $ar))
                       (i32.eq (i32.load offset=4 (local.get $p)) (local.get $ai)))
              (i32.and (i32.eq (i32.load offset=8 (local.get $p)) (local.get $br))
                       (i32.eq (i32.load offset=12 (local.get $p)) (local.get $bi))))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))
    (if (i32.ge_u (local.get $n) (global.get $MAX_VECS)) (then (return (i32.const 0))))
    (local.set $n (i32.add (local.get $n) (i32.const 1)))
    (local.set $p (call $vec_addr (local.get $n)))
    (i32.store (local.get $p) (local.get $ar))
    (i32.store offset=4 (local.get $p) (local.get $ai))
    (i32.store offset=8 (local.get $p) (local.get $br))
    (i32.store offset=12 (local.get $p) (local.get $bi))
    (i32.store (global.get $HDR_VECS) (local.get $n))
    (local.get $n))

  (func $vs_link (export "vs_link") (param $id i32) (result i32)
    (if (i32.eqz (call $vec_ok (local.get $id))) (then (return (i32.const 0))))
    (call $atom_intern (global.get $T_VECTOR) (i64.extend_i32_u (local.get $id))))

  ;; F = |<p|q>|^2 in Q1.30; -1 on invalid id
  (func $vs_fidelity (export "vs_fidelity") (param $p i32) (param $q i32) (result i32)
    (local $re i64) (local $im i64) (local $f i64)
    (if (i32.eqz (i32.and (call $vec_ok (local.get $p)) (call $vec_ok (local.get $q))))
      (then (return (i32.const -1))))
    (local.set $re
      (i64.add
        (i64.add (i64.mul (call $vf (local.get $p) (i32.const 0)) (call $vf (local.get $q) (i32.const 0)))
                 (i64.mul (call $vf (local.get $p) (i32.const 1)) (call $vf (local.get $q) (i32.const 1))))
        (i64.add (i64.mul (call $vf (local.get $p) (i32.const 2)) (call $vf (local.get $q) (i32.const 2)))
                 (i64.mul (call $vf (local.get $p) (i32.const 3)) (call $vf (local.get $q) (i32.const 3))))))
    (local.set $im
      (i64.add
        (i64.sub (i64.mul (call $vf (local.get $p) (i32.const 0)) (call $vf (local.get $q) (i32.const 1)))
                 (i64.mul (call $vf (local.get $p) (i32.const 1)) (call $vf (local.get $q) (i32.const 0))))
        (i64.sub (i64.mul (call $vf (local.get $p) (i32.const 2)) (call $vf (local.get $q) (i32.const 3)))
                 (i64.mul (call $vf (local.get $p) (i32.const 3)) (call $vf (local.get $q) (i32.const 2))))))
    (local.set $re (i64.shr_s (local.get $re) (i64.const 30)))
    (local.set $im (i64.shr_s (local.get $im) (i64.const 30)))
    (local.set $f (i64.shr_u (i64.add (call $sq (local.get $re)) (call $sq (local.get $im)))
                             (i64.const 30)))
    (if (i64.gt_u (local.get $f) (i64.const 0x40000000))
      (then (local.set $f (i64.const 0x40000000))))
    (i32.wrap_i64 (local.get $f)))

  (func (export "vs_nearest") (param $q i32) (result i32)
    (local $i i32) (local $n i32) (local $best i32) (local $bf i32) (local $f i32)
    (if (i32.eqz (call $vec_ok (local.get $q))) (then (return (i32.const 0))))
    (local.set $n (i32.load (global.get $HDR_VECS)))
    (local.set $bf (i32.const -1))
    (local.set $i (i32.const 1))
    (block $end
      (loop $scan
        (br_if $end (i32.gt_u (local.get $i) (local.get $n)))
        (if (i32.ne (local.get $i) (local.get $q))
          (then
            (local.set $f (call $vs_fidelity (local.get $q) (local.get $i)))
            (if (i32.gt_s (local.get $f) (local.get $bf))
              (then (local.set $bf (local.get $f)) (local.set $best (local.get $i))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))
    (local.get $best))

  ;; P(bit=1) of a stored vector, Q1.30
  (func $p1_of (param $vid i32) (result i64)
    (i64.shr_u (i64.add (call $sq (call $vf (local.get $vid) (i32.const 2)))
                        (call $sq (call $vf (local.get $vid) (i32.const 3))))
               (i64.const 30)))

  ;; pure: the only place where an outcome is computed
  (func $draw_bit (param $p1 i64) (param $salt i64) (param $seed i64) (result i32)
    (i64.lt_u (i64.shr_u (call $h64 (i32.const 1) (local.get $seed) (local.get $salt)
                                    (i64.const 0) (i64.const 0))
                         (i64.const 34))
              (local.get $p1)))
