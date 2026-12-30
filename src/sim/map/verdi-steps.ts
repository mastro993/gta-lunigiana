/** Garden wall of pinned OSM building 153201156, with the modeled stair and landing in its frame. */
export const VERDI_STEPS = {
  a: [462.6, -438.1],
  b: [462.4, -424.3],
  base: 44.25,
  foot: 0.75,
  run: 0.31,
  count: 12,
  rise: 0.18,
  end: 6.55,
  inner: 0.2,
  outer: 1.7,
} as const

const { a, b, base, foot, run, count, rise, end, inner, outer } = VERDI_STEPS
const dx = b[0] - a[0],
  dy = b[1] - a[1],
  length = Math.sqrt(dx * dx + dy * dy),
  ux = dx / length,
  uy = dy / length

/** Point along the entrance façade, then out into the garden. */
export const verdiStepPoint = (along: number, out: number): readonly [number, number] => [
  a[0] + ux * along + uy * out,
  a[1] + uy * along - ux * out,
]

/** Top of the actual tread under (x, y), or undefined off the staircase and landing. */
export const verdiStepZ = (x: number, y: number): number | undefined => {
  if (x < 462 || x > 465 || y < -439 || y > -431) return undefined
  const rx = x - a[0],
    ry = y - a[1],
    along = ux * rx + uy * ry,
    out = uy * rx - ux * ry
  if (along < foot || along > end || out < inner || out > outer) return undefined
  return base + Math.min(count, 1 + Math.floor((along - foot) / run)) * rise
}
