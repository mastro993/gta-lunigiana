// Hand-made footprints and buildings the building tests share, and what a drawn building shows.
import { type Building, heightAt, MAP } from "../../../sim/map/index.ts"
import { emptySink, linear, type Triangles } from "../../geometry.ts"
import { drawDetails } from "../details.ts"
import { drawFrontage, frontageOf } from "../frontage.ts"
import { openFrontOf } from "../open-front.ts"
import { drawOverDoor } from "../over-door.ts"
import { buildingPiece } from "../piece.ts"
import { lookOf } from "../recipes.ts"
import { builtOver, lanternOver, overRoad, type Strip, stripOf } from "../room.ts"
import { stairsOf } from "../stairs.ts"
import { wallsOf } from "../walls.ts"

/** Points given in a frame turned `angle` rad about (0, 0), moved to (x, y). */
export const placed = (points: ReadonlyArray<number>, angle = 0, x = 0, y = 0): Array<number> => {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    out: Array<number> = []
  for (let k = 0; k < points.length; k += 2)
    out.push(x + points[k]! * c - points[k + 1]! * s, y + points[k]! * s + points[k + 1]! * c)
  return out
}

/** A rectangle `w` by `d` m, its edges 0 south, 1 east, 2 north, 3 west. */
export const oblong = (w: number, d: number): Array<number> => [0, 0, w, 0, w, d, 0, d]
/** An L of two wings 8 m deep, 20 m and 18 m long. */
export const L = [0, 0, 20, 0, 20, 8, 8, 8, 8, 18, 0, 18]
/** A T: a bar 24 by 8 m, a stem 6 m wide and 10 m long. */
export const T = [0, 0, 24, 0, 24, 8, 15, 8, 15, 18, 9, 18, 9, 8, 0, 8]
/** A U: a bar 24 by 8 m between two wings 7 m wide and 10 m long. */
export const U = [0, 0, 24, 0, 24, 18, 17, 18, 17, 8, 7, 8, 7, 18, 0, 18]
/** A Z: two bars 7 m deep, 14 m long, the upper 9 m along. */
export const Z = [0, 0, 14, 0, 14, 7, 23, 7, 23, 14, 9, 14, 9, 7, 0, 7]
/** An L drawn askew, as the surveys draw old houses: its walls up to 15° off square. */
export const SKEWED = [0, 0, 20, 1.5, 19, 9, 8.5, 8, 9.5, 18, 0.5, 19]
/** Two rectangles, 20 by 10 m and 8 by 14 m, that meet along 5 m of the second's 8 m end. */
export const STEP = [0, 0, 20, 0, 20, 10, 23, 10, 23, 24, 15, 24, 15, 10, 0, 10]
/** An E: a bar 30 by 8 m under three wings, four rectangles. */
export const E = [
  0, 0, 30, 0, 30, 16, 24, 16, 24, 8, 18, 8, 18, 16, 12, 16, 12, 8, 6, 8, 6, 16, 0, 16,
]
/** A triangle, 20 by 16 m. */
export const WEDGE = [0, 0, 20, 0, 0, 16]

/** A villetta 12 by 10 m by the spawn, two storeys tall. */
export const house = (over: Partial<Building> = {}): Building => {
  const { x, y } = MAP.spawns.player
  return {
    id: 1,
    type: "villetta",
    h: 6,
    z0: heightAt(x, y),
    outer: placed(oblong(12, 10), 0, x, y),
    ...over,
  }
}

/** The strip 3 m deep before a front 16 m long that looks south from (x, y). */
export const beforeAt = (x: number, y: number): Strip =>
  stripOf(wallsOf(placed(oblong(16, 10), 0, x, y))[0]!, [0, 16], [0.4, 1.1, 1.8, 2.6, 3])

/** The nearest spot by the spawn, on a grid of 5 m, with no building, road or lantern before such a front. */
export const openGround = (): readonly [number, number] => {
  const { x: X, y: Y } = MAP.spawns.player,
    steps = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6]
  return steps
    .flatMap((i) => steps.map((j) => [X + 5 * i, Y + 5 * j] as const))
    .toSorted((a, b) => Math.hypot(a[0] - X, a[1] - Y) - Math.hypot(b[0] - X, b[1] - Y))
    .find(([x, y]) => {
      const strip = beforeAt(x, y),
        [wall] = wallsOf(placed(oblong(16, 10), 0, x, y))
      return !builtOver(strip) && !overRoad(strip) && !lanternOver(wall!, [0, 16], 3)
    })!
}

/** One building drawn into a fresh sink. */
export const drawn = (b: Building) => {
  const sink = emptySink()
  buildingPiece(b).draw(() => sink, 0, 0)
  return sink
}

/** What stands on the walls and the roof of `b` alone: its front's (`frontage.ts`, `over-door.ts`), then its details (`details.ts`), its stairs among them. */
export const detailsOf = (b: Building): Triangles => {
  const sink = emptySink(),
    look = lookOf(b),
    open = look.details.openFront === true && openFrontOf(b, look.eave) !== undefined,
    frontage = open ? undefined : frontageOf(b, look)
  if (frontage !== undefined) {
    drawFrontage(sink, b, frontage)
    drawOverDoor(sink.solid, b, look, frontage)
  }
  drawDetails(sink.solid, b, look, look.stairs ? stairsOf(b, look.eave) : undefined)
  return sink.solid
}

/** `b` drawn without its details, which the piece draws last. */
export const bodyOf = (b: Building) => {
  const { position, normal, color } = drawn(b).solid,
    end = position.length - detailsOf(b).position.length
  return {
    position: position.slice(0, end),
    normal: normal.slice(0, end),
    color: color.slice(0, end),
  }
}

/** Whether a linear colour is a tile's: red over twice its green, as every tile is, one of a building out of use too, and no floor or wall is under 1.6. */
export const isTile = ([r, g]: ReadonlyArray<number>): boolean => r! > 1.9 * g!

/** The triangles of `tris`: their corners (x, y, z in three space), how far their normal looks up and their linear colour, those of `hex` alone where given. */
export const facesOf = (tris: Pick<Triangles, "position" | "normal" | "color">, hex?: number) => {
  const { position: p, normal, color } = tris,
    rgb = hex === undefined ? undefined : linear(hex),
    faces: Array<{
      readonly at: ReadonlyArray<number>
      readonly up: number
      readonly rgb: ReadonlyArray<number>
    }> = []
  for (let t = 0; t < p.length; t += 9)
    if (rgb === undefined || rgb.every((c, k) => color[t + k] === c))
      faces.push({ at: p.slice(t, t + 9), up: normal[t + 1]!, rgb: color.slice(t, t + 3) })
  return faces
}

/** Render y of the highest of `faces` looking up over map point (x, y); undefined where none covers it. */
export const over = (
  faces: ReturnType<typeof facesOf>,
  x: number,
  y: number,
): number | undefined => {
  let top: number | undefined
  for (const { at, up } of faces) {
    if (up < 1e-6) continue
    const [ax, ah, az, bx, bh, bz, cx, ch, cz] = at as unknown as [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ],
      area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz),
      u = ((bz - cz) * (x - cx) + (cx - bx) * (-y - cz)) / area,
      v = ((cz - az) * (x - cx) + (ax - cx) * (-y - cz)) / area
    if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue
    const h = u * ah + v * bh + (1 - u - v) * ch
    if (top === undefined || h > top) top = h
  }
  return top
}
