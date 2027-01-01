/**
 * The leaves of a round crown: leaf clumps standing out of a core, so its outline is broken by
 * foliage and not by a polyhedron's straight edges (#334). A crown's form is its lobes, icosahedra,
 * which are its hull too (`render/tree-models`). Each lobe's core is the lobe shrunk about its
 * middle, and each clump the lobe shrunk toward its seat, a corner or a face's middle: a convex body
 * shrunk toward a point of its own stays inside it, so no clump leaves the hull, and a clump on a
 * corner reaches the corner itself. The clumps on the crown's top, its base and its widest point come
 * first and do, so the crown's height and reach are the lobes' own. The others sit a little deeper
 * with their tops cut low (`SIT`, `BLUNT`), on a core whose corners lie at uneven depths (`UNEVEN`):
 * they swell out of the crown by a quarter of their size or so, where whole ones on an even core
 * stand on it like boxes on a ball.
 *
 * A wood draws thousands of crowns, twice with the shadow pass, so a clump is the 10 triangles (12
 * on a face) that can show: its cap, and its underside drawn to one point in the core.
 *
 * @module render/leaf-clumps
 */
import { type BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from "three"

import { hash01 } from "../tools/geometry.ts"
import { Triangles } from "./geometry.ts"

/** A lobe of a round crown (an icosahedron), m as grown. */
export type Lobe = readonly [x: number, y: number, z: number, rx: number, ry: number, rz: number]

/** How a crown's leaves gather. */
export interface Foliage {
  /** A clump's size over its lobe's, drawn between the two for each clump. */
  readonly clump: readonly [least: number, most: number]
  /** The core's size over its lobe's: the smaller, the deeper the gaps between the clumps. */
  readonly core: number
}

/** A clump's radius at most, as a share of the crown's reach (TUNED on the previews): a tall lobe's are smaller for its size, so no edge of an outline runs past 1.2 m on a crown 3 m wide each way. */
const WIDEST = 0.42
/** The smallest clump's size over the largest's at most, where the cap (`WIDEST`) has cut the largest down. */
const EVEN = 0.85
/** How much shorter than its lobe's a core's corner may be, a clump's rim be drawn in, and a clump sit toward its lobe's middle, as shares: each by a draw of its own, so no two clumps match (TUNED on the previews). */
const UNEVEN = 0.12
const RAGGED = 0.15
const SIT = 0.1
/** How high a clump on a corner stands over its middle, as a share of its size: whole, it would end in the corner's point (TUNED on the previews). */
const BLUNT = 0.88

/** The icosahedron's 12 corners, and its 20 faces as corners counter-clockwise seen from outside. */
const CORNERS: Array<Vector3> = []
const FACES: Array<readonly [number, number, number]> = []
{
  const at = new IcosahedronGeometry(1, 0).getAttribute("position")
  const corner = (v: number) => {
    const p = new Vector3().fromBufferAttribute(at, v)
    const k = CORNERS.findIndex((c) => c.distanceToSquared(p) < 1e-6)
    return k < 0 ? CORNERS.push(p) - 1 : k
  }
  for (let v = 0; v < at.count; v += 3) FACES.push([corner(v), corner(v + 1), corner(v + 2)])
}

/** The corner after `a` and `b` in the face that holds them in that order. */
const third = (a: number, b: number): number => {
  for (const face of FACES) {
    const k = face.indexOf(a)
    if (k >= 0 && face[(k + 1) % 3] === b) return face[(k + 2) % 3]!
  }
  throw new Error(`no face from corner ${a} to ${b}`)
}

/** Where a clump may sit on a lobe: a point of its surface, and the corners round it counter-clockwise seen from outside. */
interface Seat {
  readonly at: Vector3
  readonly round: ReadonlyArray<number>
}
const SEATS: ReadonlyArray<Seat> = [
  ...CORNERS.map((at, k) => {
    const round = [FACES.find((face) => face[0] === k || face[1] === k || face[2] === k)!].map(
      (face) => face[(face.indexOf(k) + 1) % 3]!,
    )
    while (round.length < 5) round.push(third(k, round.at(-1)!))
    return { at, round }
  }),
  ...FACES.map(([a, b, c]) => ({
    at: new Vector3().add(CORNERS[a]!).add(CORNERS[b]!).add(CORNERS[c]!).divideScalar(3),
    round: [a, third(b, a), b, third(c, b), c, third(a, c)],
  })),
]
/** The icosahedron's faces' distance from its middle. */
const INRADIUS = SEATS.at(-1)!.at.length()

/** Point `p` of the unit lobe, where `lobe` has it. */
const onLobe = ([x, y, z, rx, ry, rz]: Lobe, p: Vector3): Vector3 =>
  new Vector3(x + p.x * rx, y + p.y * ry, z + p.z * rz)

/** How far out of `lobe` point `p` lies, as a share of the lobe: 1 on its surface, less inside it. */
const outOf = ([x, y, z, rx, ry, rz]: Lobe, p: Vector3): number => {
  const q = new Vector3((p.x - x) / rx, (p.y - y) / ry, (p.z - z) / rz)
  return Math.max(...SEATS.slice(CORNERS.length).map(({ at }) => at.dot(q))) / INRADIUS ** 2
}

/** How deep in another lobe a seat may lie and still hold a clump, as a share of that lobe. */
const SUNK = 0.93

/**
 * `clumps` seats spread over the crown of `lobes`, each with its lobe: the crown's top, its base and
 * its widest point, then each time the seat furthest from every one chosen, a face's only where it
 * lies a quarter further than any corner's (a corner's clump stands out more).
 */
const seatsOf = (lobes: ReadonlyArray<Lobe>, clumps: number) => {
  const free = lobes.flatMap((lobe) =>
    SEATS.map((seat) => ({
      lobe,
      seat,
      at: onLobe(lobe, seat.at),
      worth: seat.round.length === 5 ? 1.25 : 1,
    })).filter(({ at }) => lobes.every((other) => other === lobe || outOf(other, at) > SUNK)),
  )
  const most = (of: (seat: (typeof free)[number]) => number) =>
    free.reduce((a, b) => (of(b) > of(a) + 1e-9 ? b : a))
  const chosen = new Set([
    most(({ at }) => at.y),
    most(({ at }) => -at.y),
    most(({ at }) => Math.hypot(at.x, at.z)),
  ])
  while (chosen.size < clumps)
    chosen.add(
      most(({ at, worth }) => worth * Math.min(...[...chosen].map((s) => s.at.distanceTo(at)))),
    )
  return chosen
}

/**
 * The leaves of a crown of `lobes`, in their space, coloured `hex`: `clumps` clumps (3 or more)
 * gathered as `foliage` says over the lobes' cores, `seed` drawing what varies. Each vertex carries
 * its lobe's `axis` (x, z), which a kind's form narrows it about (`FORM` in render/sky/season).
 */
export const leafClumps = (
  lobes: ReadonlyArray<Lobe>,
  clumps: number,
  { clump, core }: Foliage,
  hex: number,
  seed: number,
): BufferGeometry => {
  const widest = WIDEST * Math.max(...lobes.map(([x, , z, rx]) => Math.hypot(x, z) + rx))
  let draws = 0
  const draw = () => hash01(seed, draws++)
  /** A share drawn between 1 less `most` and 1. */
  const less = (most: number) => 1 - most * draw()
  const out = new Triangles()
  const axis: Array<number> = []
  const tri = ([x, , z]: Lobe, a: Vector3, b: Vector3, c: Vector3) => {
    out.tri(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, hex)
    axis.push(x, z, x, z, x, z)
  }
  for (const lobe of lobes) {
    const corners = CORNERS.map((at) =>
      onLobe(lobe, at.clone().multiplyScalar(core * less(UNEVEN))),
    )
    for (const [a, b, c] of FACES) tri(lobe, corners[a]!, corners[b]!, corners[c]!)
  }
  for (const [n, { lobe, seat }] of [...seatsOf(lobes, clumps)].entries()) {
    // The first three keep the crown's height and reach (`seatsOf`), the base's the smallest a clump
    // gets: a big one hangs under the crown as a cone.
    const whole = n < 3
    const most = Math.min(clump[1], widest / Math.max(...lobe.slice(3))),
      least = Math.min(clump[0], EVEN * most)
    const size = n === 1 ? least : whole ? most : least + (most - least) * draw(),
      turn = 0.15 + 0.5 * draw()
    const middle = seat.at.clone().multiplyScalar((1 - size) * (whole ? 1 : less(SIT)))
    /** Point `p` of the unit lobe, where the clump has it. */
    const at = (p: Vector3) => onLobe(lobe, p.clone().multiplyScalar(size).add(middle))
    // The rim: between each two of the corners round the seat, as far on as the clump's turn and a draw.
    const rim = seat.round.map((k, m) => {
      const on = turn + 0.3 * (draw() - 0.5)
      return at(
        CORNERS[k]!.clone()
          .lerp(CORNERS[seat.round[(m + 1) % seat.round.length]!]!, on)
          .multiplyScalar(less(RAGGED)),
      )
    })
    const top = at(seat.at.clone().multiplyScalar(whole || seat.round.length > 5 ? 1 : BLUNT)),
      foot = at(seat.at.clone().negate())
    rim.forEach((a, m) => {
      const b = rim[(m + 1) % rim.length]!
      tri(lobe, top, a, b)
      tri(lobe, foot, b, a)
    })
  }
  const leaves = out.geometry()
  leaves.setAttribute("axis", new Float32BufferAttribute(axis, 2))
  return leaves
}
