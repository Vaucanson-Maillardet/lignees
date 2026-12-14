;; Lignées — shortest path through a compact adjacency list (CSR).
;; All pointers are byte offsets, vertices and indexes are unsigned 32-bit words.
;; The caller sizes memory and validates ids before invoking this private ABI.
(module
  (memory (export "memory") 1)
  (func $slot (param $ptr i32) (param $idx i32) (result i32)
    (i32.add (local.get $ptr) (i32.shl (local.get $idx) (i32.const 2))))
  (func (export "search")
    (param $n i32) (param $edges i32) (param $prev i32) (param $queue i32)
    (param $start i32) (param $end i32) (result i32)
    (local $head i32) (local $tail i32) (local $v i32) (local $i i32)
    (local $stop i32) (local $other i32) (local $p i32)
    ;; -1 is unseen. Mark on enqueue to bound the queue to n vertices.
    (memory.fill (local.get $prev) (i32.const 255)
      (i32.shl (local.get $n) (i32.const 2)))
    (i32.store (call $slot (local.get $prev) (local.get $start)) (local.get $start))
    (i32.store (local.get $queue) (local.get $start))
    (local.set $tail (i32.const 1))
    (loop $visit
      (if (i32.eq (local.get $head) (local.get $tail)) (then (return (i32.const 0))))
      (local.set $v (i32.load (call $slot (local.get $queue) (local.get $head))))
      (local.set $head (i32.add (local.get $head) (i32.const 1)))
      (if (i32.eq (local.get $v) (local.get $end)) (then (return (i32.const 1))))
      (local.set $i (i32.load (call $slot (i32.const 0) (local.get $v))))
      (local.set $stop (i32.load offset=4 (call $slot (i32.const 0) (local.get $v))))
      (block $done
        (loop $neighbors
          (br_if $done (i32.ge_u (local.get $i) (local.get $stop)))
          (local.set $other (i32.load (call $slot (local.get $edges) (local.get $i))))
          (local.set $p (call $slot (local.get $prev) (local.get $other)))
          (if (i32.eq (i32.load (local.get $p)) (i32.const -1))
            (then
              (i32.store (local.get $p) (local.get $v))
              (i32.store (call $slot (local.get $queue) (local.get $tail)) (local.get $other))
              (local.set $tail (i32.add (local.get $tail) (i32.const 1)))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $neighbors)))
      (br $visit))
    unreachable))
