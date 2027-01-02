/**
 * The normals along a flat polyline (x, y, x, y …), for what is drawn beside it: a track's bed
 * (render/rail), a tunnel's walls (render/bores).
 *
 * @module render/mitre
 */

/** The left unit normal of segment k of a flat polyline. */
export const leftOf = (pts: ReadonlyArray<number>, k: number): readonly [number, number] => {
  const dx = pts[2 * k + 2]! - pts[2 * k]!,
    dy = pts[2 * k + 3]! - pts[2 * k + 1]!,
    l = Math.hypot(dx, dy) || 1
  return [-dy / l, dx / l]
}

/** The mitred left normal at vertex k of a polyline of `n` vertices, scaled so a strip keeps its width round a bend. */
export const mitre = (
  pts: ReadonlyArray<number>,
  n: number,
  k: number,
): readonly [number, number] => {
  const a = leftOf(pts, Math.max(0, k - 1)),
    b = leftOf(pts, Math.min(n - 2, k))
  const mx = a[0] + b[0],
    my = a[1] + b[1],
    ml = Math.hypot(mx, my) || 1
  const scale = 1 / ml / Math.max((mx * b[0] + my * b[1]) / ml, 0.5)
  return [mx * scale, my * scale]
}
