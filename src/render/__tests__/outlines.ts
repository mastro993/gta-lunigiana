/** The outline a crown shows the game's camera, for its tests: its longest straight edge, and its width at each height. */
import type { BufferGeometry } from "three"

/** The camera's elevation over the ground, as the view has it. */
const ELEVATION = Math.PI / 6
/** The headings a crown is looked at from: every 45° round it, off its models' own symmetries. */
const HEADINGS = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4 + 0.1)

type Point = readonly [x: number, y: number]
/** A triangle in the picture, counter-clockwise. */
type Shape = readonly [Point, Point, Point]
/** A triangle's corners, m: x, y up, z. */
export type Triangle = ReadonlyArray<readonly [x: number, y: number, z: number]>

/** The leaves of tree model `model` as triangles, its crown `reach` m wide each way and `aspect` times as high; `shape` moves a vertex in crown space first. */
export const leavesOf = (
  model: BufferGeometry,
  reach: number,
  aspect: number,
  shape: (
    at: readonly [number, number, number],
    axis: Point,
  ) => readonly [number, number, number] = (at) => at,
): Array<Triangle> => {
  const at = model.getAttribute("position"),
    leaf = model.getAttribute("leaf"),
    axis = model.getAttribute("axis")
  const triangles: Array<Triangle> = []
  for (let v = 0; v < at.count; v += 3)
    if (leaf.getX(v) === 1)
      triangles.push(
        [v, v + 1, v + 2].map((k) => {
          const [x, y, z] = shape(
            [at.getX(k), at.getY(k), at.getZ(k)],
            [axis.getX(k), axis.getY(k)],
          )
          return [x * reach, y * reach * aspect, z * reach] as const
        }),
      )
  return triangles
}

const cross = ([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)

/** `triangles` as the camera at `heading` sees them, m in the picture; those edge on left out. */
const seen = (triangles: ReadonlyArray<Triangle>, heading: number): Array<Shape> => {
  const c = Math.cos(heading),
    s = Math.sin(heading)
  return triangles.flatMap((triangle) => {
    const [a, b, d] = triangle.map(([x, y, z]): Point => [
      x * c + z * s,
      y * Math.cos(ELEVATION) + (z * c - x * s) * Math.sin(ELEVATION),
    ]) as [Point, Point, Point]
    const area = cross(a, b, d)
    if (Math.abs(area) < 1e-6) return []
    return [area > 0 ? [a, b, d] : [a, d, b]]
  })
}

/** The share of segment `a`–`b` that lies inside `shape`, from and to. */
const within = (a: Point, b: Point, shape: Shape): readonly [from: number, to: number] => {
  let from = 0,
    to = 1
  for (let k = 0; k < 3; k++) {
    const atA = cross(shape[k]!, shape[(k + 1) % 3]!, a),
      atB = cross(shape[k]!, shape[(k + 1) % 3]!, b)
    if (atA < 0 && atB < 0) return [0, 0]
    if (atA < 0) from = Math.max(from, atA / (atA - atB))
    else if (atB < 0) to = Math.min(to, atA / (atA - atB))
  }
  return from < to ? [from, to] : [0, 0]
}

/** The longest straight edge, m, of the outline `triangles` show from any of the headings: a stretch of a triangle's edge with nothing just past it. */
export const longestEdge = (triangles: ReadonlyArray<Triangle>): number => {
  let longest = 0
  for (const heading of HEADINGS) {
    const shapes = seen(triangles, heading)
    for (const shape of shapes)
      for (let k = 0; k < 3; k++) {
        const a = shape[k]!,
          b = shape[(k + 1) % 3]!
        const length = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (length <= longest) continue
        // Two millimetres out of the triangle, which its own inside never covers.
        const out = [(0.002 * (b[1] - a[1])) / length, (-0.002 * (b[0] - a[0])) / length] as const
        const covered = shapes
          .map((other) =>
            within([a[0] + out[0], a[1] + out[1]], [b[0] + out[0], b[1] + out[1]], other),
          )
          .toSorted((one, other) => one[0] - other[0])
        let at = 0
        for (const [from, to] of [...covered, [1, 1] as const]) {
          longest = Math.max(longest, (from - at) * length)
          at = Math.max(at, to)
        }
      }
  }
  return longest
}

/** The outline's height is read in this many steps a metre, from `LOWEST` m under the crown's base. */
const STEPS = 8
const LOWEST = -3

/** How wide, m, the outline of `triangles` is at each height of the picture, the mean of 16 headings: the same for a crown however it is turned, near enough (`apart`). */
export const widths = (triangles: ReadonlyArray<Triangle>): Float64Array => {
  const N = 12 * STEPS,
    HEADS = 16,
    mean = new Float64Array(N)
  for (let n = 0; n < HEADS; n++) {
    const left = new Float64Array(N).fill(Infinity),
      right = new Float64Array(N).fill(-Infinity)
    for (const shape of seen(triangles, (n * 2 * Math.PI) / HEADS + 0.1))
      for (let k = 0; k < 3; k++) {
        const a = shape[k]!,
          b = shape[(k + 1) % 3]!
        const [[ax, ay], [bx, by]] = a[1] <= b[1] ? [a, b] : [b, a]
        for (let j = Math.ceil((ay - LOWEST) * STEPS); j <= (by - LOWEST) * STEPS; j++) {
          const x = ax + ((bx - ax) * (j / STEPS + LOWEST - ay)) / (by - ay || 1)
          left[j] = Math.min(left[j]!, x)
          right[j] = Math.max(right[j]!, x)
        }
      }
    for (let j = 0; j < N; j++) mean[j]! += Math.max(0, right[j]! - left[j]!) / HEADS
  }
  return mean
}

/** How far apart two crowns' `widths` are: the share of the wider's at each height the other lacks. */
export const apart = (one: Float64Array, other: Float64Array): number => {
  let lacks = 0,
    all = 0
  for (const [j, width] of one.entries()) {
    lacks += Math.abs(width - other[j]!)
    all += Math.max(width, other[j]!)
  }
  return lacks / all
}
