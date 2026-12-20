  ;; ================= refs =================
  (func $ref_is_atom (param $r i32) (result i32)
    (i32.ne (i32.and (local.get $r) (global.get $TAG_ATOM)) (i32.const 0)))

  ;; ================= atom store =================
  (func $atom_addr (param $h i32) (result i32)
    (i32.add (global.get $ATOMS_BASE)
             (i32.mul (i32.sub (local.get $h) (i32.const 1)) (i32.const 16))))

  (func $atom_ok (param $r i32) (result i32)
    (local $h i32)
    (local.set $h (i32.and (local.get $r) (i32.const 0x7FFFFFFF)))
    (i32.and (call $ref_is_atom (local.get $r))
             (i32.and (i32.ne (local.get $h) (i32.const 0))
                      (i32.le_u (local.get $h) (i32.load (global.get $HDR_ATOMS))))))

  (func $atom_type (param $r i32) (result i32)
    (i32.load (call $atom_addr (i32.and (local.get $r) (i32.const 0x7FFFFFFF)))))
  (func $atom_dat (param $r i32) (result i64)
    (i64.load offset=8 (call $atom_addr (i32.and (local.get $r) (i32.const 0x7FFFFFFF)))))

  (func $atom_intern (export "atom_intern") (param $type i32) (param $data i64) (result i32)
    (local $i i32) (local $n i32) (local $p i32)
    (local.set $n (i32.load (global.get $HDR_ATOMS)))
    (local.set $i (i32.const 1))
    (block $end
      (loop $scan
        (br_if $end (i32.gt_u (local.get $i) (local.get $n)))
        (local.set $p (call $atom_addr (local.get $i)))
        (if (i32.and (i32.eq (i32.load (local.get $p)) (local.get $type))
                     (i64.eq (i64.load offset=8 (local.get $p)) (local.get $data)))
          (then (return (i32.or (local.get $i) (global.get $TAG_ATOM)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $scan)))
    (if (i32.ge_u (local.get $n) (global.get $MAX_ATOMS)) (then (return (i32.const 0))))
    (local.set $n (i32.add (local.get $n) (i32.const 1)))
    (local.set $p (call $atom_addr (local.get $n)))
    (i32.store (local.get $p) (local.get $type))
    (i64.store offset=8 (local.get $p) (local.get $data))
    (i32.store (global.get $HDR_ATOMS) (local.get $n))
    (i32.or (local.get $n) (global.get $TAG_ATOM)))

  (func (export "atom_data") (param $r i32) (result i64)
    (if (i32.eqz (call $atom_ok (local.get $r))) (then (return (i64.const 0))))
    (call $atom_dat (local.get $r)))
  (func (export "atom_type") (param $r i32) (result i32)
    (if (i32.eqz (call $atom_ok (local.get $r))) (then (return (i32.const -1))))
    (call $atom_type (local.get $r)))

  (func $same_atom (param $a i32) (param $b i32) (result i32)
    (if (i32.eqz (i32.and (call $atom_ok (local.get $a)) (call $atom_ok (local.get $b))))
      (then (return (i32.const 0))))
    (i32.and (i32.eq (call $atom_type (local.get $a)) (call $atom_type (local.get $b)))
             (i64.eq (call $atom_dat (local.get $a)) (call $atom_dat (local.get $b)))))
