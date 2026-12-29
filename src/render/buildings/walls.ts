/**
 * A building's walls as lines things stand against: the walls themselves, and the shapes drawn on
 * them or off them (quads, blocks, arches, discs), each at its place along the wall, m from the
 * wall's first corner, and its height, render y.
 *
 * @module render/buildings/walls
 */
import type { Triangles } from "../geometry.ts"

/** How far a building's walls reach under its lowest ground, m. */
export const FOOTING = 0.5

/** A wall of a building's outline, `len` m long from (ax, ay) along the unit (dx, dy); its outside is to the right. */
export interface Wall {
  readonly ax: number
  readonly ay: number
  readonly dx: number
  readonly dy: number
  readonly len: number
}

/** From one end to the other, m along a wall or out from it. */
export type Span = readonly [number, number]

/** The walls of the flat ring `ring`, by edge. */
export const wallsOf = (ring: ReadonlyArray<number>): Array<Wall> => {
  const walls: Array<Wall> = []
  for (let k = 0; k < ring.length; k += 2) {
    const ax = ring[k]!,
      ay = ring[k + 1]!,
      ex = ring[(k + 2) % ring.length]! - ax,
      ey = ring[(k + 3) % ring.length]! - ay,
      len = Math.hypot(ex, ey) || 1
    walls.push({ ax, ay, dx: ex / len, dy: ey / len, len })
  }
  return walls
}

/** The map point `s` m along `wall` and `out` m outside it. */
export const pointOn = (
  { ax, ay, dx, dy }: Wall,
  s: number,
  out: number,
): readonly [number, number] => [ax + dx * s + dy * out, ay + dy * s - dx * out]

/** The point (`s`, `out`) of `wall` at render y `h`, in three space. */
const spot = (wall: Wall, s: number, out: number, h: number): readonly [number, number, number] => {
  const [x, y] = pointOn(wall, s, out)
  return [x, h, -y]
}

/** A stretch of `wall` along `span`, `out` m outside it, between render y `low` and the tops `high0` and `high1` at its ends; it looks out, or `inside`. */
export const panel = (
  tris: Triangles,
  wall: Wall,
  [s0, s1]: Span,
  low: number,
  [high0, high1]: Span,
  hex: number,
  out = 0,
  inside = false,
): void => {
  const way = inside ? -1 : 1
  tris.face(
    spot(wall, s0, out, low),
    spot(wall, s1, out, low),
    spot(wall, s1, out, high1),
    spot(wall, s0, out, high0),
    [wall.dy * way, 0, wall.dx * way],
    hex,
  )
}

/** The face across `wall` at `s` m along it, over `out`, from render y `low` to `high`; it looks along the wall, or back (`way` −1). */
export const across = (
  tris: Triangles,
  wall: Wall,
  s: number,
  [out0, out1]: Span,
  low: number,
  high: number,
  hex: number,
  way: 1 | -1,
): void =>
  tris.face(
    spot(wall, s, out0, low),
    spot(wall, s, out1, low),
    spot(wall, s, out1, high),
    spot(wall, s, out0, high),
    [wall.dx * way, 0, -wall.dy * way],
    hex,
  )

/** A top along `span` of `wall` and over `out`, at the render heights `high0` and `high1` of its ends. */
export const top = (
  tris: Triangles,
  wall: Wall,
  [s0, s1]: Span,
  [out0, out1]: Span,
  [high0, high1]: Span,
  hex: number,
): void =>
  tris.face(
    spot(wall, s0, out0, high0),
    spot(wall, s0, out1, high0),
    spot(wall, s1, out1, high1),
    spot(wall, s1, out0, high1),
    [0, 1, 0],
    hex,
  )

/** A slope along `span` of `wall`, from render y `near` at `out`'s first end to `far` at its other: an awning's. */
export const slope = (
  tris: Triangles,
  wall: Wall,
  [s0, s1]: Span,
  [out0, out1]: Span,
  [near, far]: Span,
  hex: number,
): void =>
  tris.face(
    spot(wall, s0, out0, near),
    spot(wall, s0, out1, far),
    spot(wall, s1, out1, far),
    spot(wall, s1, out0, near),
    [0, 1, 0],
    hex,
  )

/** A block along `span` of `wall` and over `out`, from render y `low` to `high`: its top and its sides, the one against the wall only where it stands clear of it; no camera sees its underside. */
export const block = (
  tris: Triangles,
  wall: Wall,
  span: Span,
  out: Span,
  low: number,
  high: number,
  hex: number,
): void => {
  const tops = [high, high] as const
  panel(tris, wall, span, low, tops, hex, out[1])
  if (out[0] !== 0) panel(tris, wall, span, low, tops, hex, out[0], true)
  across(tris, wall, span[0], out, low, high, hex, -1)
  across(tris, wall, span[1], out, low, high, hex, 1)
  top(tris, wall, span, out, tops, hex)
}

/** A convex shape on `wall`, `out` m off it: its corners (m along the wall, render y), left to right along the foot and back over the head as seen from outside. */
export const shape = (
  tris: Triangles,
  wall: Wall,
  corners: ReadonlyArray<Span>,
  hex: number,
  out: number,
): void => {
  const at = corners.map(([s, h]) => spot(wall, s, out, h))
  for (let k = 2; k < at.length; k++) tris.tri(...at[0]!, ...at[k - 1]!, ...at[k]!, hex)
}

/** Sides of an arch's round head. */
const ARCH = 5
/** An arched opening's corners, `half` m each way from `s`, from render y `low` to the crown at `high`: a round head, flattened where it is wider than tall. */
export const arch = (s: number, half: number, low: number, high: number): Array<Span> => {
  const head = Math.min(half, high - low)
  return [
    [s - half, low],
    [s + half, low],
    ...Array.from({ length: ARCH + 1 }, (_, k): Span => {
      const turn = (k / ARCH) * Math.PI
      return [s + half * Math.cos(turn), high - head + head * Math.sin(turn)]
    }),
  ]
}

/** Sides of a disc. */
const DISC = 8
/** A round window's corners, `r` m round (`s`, render y `h`). */
export const disc = (s: number, h: number, r: number): Array<Span> =>
  Array.from({ length: DISC }, (_, k): Span => {
    const turn = ((k + 0.5) / DISC) * 2 * Math.PI
    return [s + r * Math.cos(turn), h + r * Math.sin(turn)]
  })
