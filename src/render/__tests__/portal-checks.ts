// The checks of road tunnels' portals and head walls as drawn that tunnels.test.ts and the tunnels
// map tests share (through tunnel-checks.ts): an open mouth crowned over the road's clear height, or
// a head wall's opening at the bore's width and clear height, open to the throat's end, in the road
// bridges' colour, its top where its shape puts it; or no portal at all. Where they stand, and why
// none stands, are render/mouths' (src/render/mouths/__tests__/mouth-checks.ts).
import assert from "node:assert/strict"

import { boreAt } from "../../sim/map/ground.ts"
import type { Road } from "../../sim/map/index.ts"
import { emptySink, type Piece, type Sink } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { type Mouth, standingAt } from "../mouths/__tests__/mouth-checks.ts"
import { measured } from "../mouths/index.ts"
import { boreOf } from "../mouths/shapes.ts"
import { PALETTE } from "../palette.ts"
import { portalPieces } from "../portals.ts"
import { checkFloorShows, intoMouth, trianglesOf } from "./rail-checks.ts"

/** How far the camera's line falls a metre along the ground: it looks 30° down (render/pipeline). */
const VIEW_FALL = Math.tan(Math.PI / 6)

/** `piece` drawn whole into one sink. */
export const drawn = (piece: Piece): Sink => {
  const all = emptySink()
  piece.draw(() => all, 0, Math.max(0, piece.pts.length / 2 - 2))
  return all
}

/** The portal or head wall standing at map point (x, y). */
export const portalAt = (x: number, y: number): Piece => {
  const piece = portalPieces().find(({ pts }) => pts[0] === x && pts[1] === y)
  assert.ok(piece !== undefined, `no portal at (${x}, ${y})`)
  return piece
}

/**
 * The portal or head wall standing at `mouth`, drawn, open: a level line into it (`intoMouth`) at
 * each of `open` (m left of its line, m over its floor) meets nothing of it short of its throat's
 * end, and at each of `shut` meets its face; and nothing of it lies over the road's surface in its
 * throat (`boreAt`), on its line and by the walls: all along where the road falls, and where it
 * rises as far in as the view, 30° down, sees it under the mouth's crown (a track's rises 4.3 m over
 * its 40 m, its lining's sides level). Gives where the open ones end: in the dark or not.
 */
const checkOpen = (
  mouth: Mouth,
  open: ReadonlyArray<readonly [number, number]>,
  shut: ReadonlyArray<readonly [number, number]>,
): Array<boolean> => {
  const { solid } = drawn(portalAt(mouth.x, mouth.y)),
    at = standingAt(mouth.x, mouth.y),
    end = at.portal.thick + measured(at).throat,
    floor = yOf(at.z),
    where = `the mouth at (${mouth.x.toFixed(1)}, ${mouth.y.toFixed(1)})`
  for (const [b, h] of shut) {
    const hit = intoMouth(solid, at, b, floor + h)
    assert.ok(hit.at < 1e-3, `${where}, ${b} m left at ${h} m: open, met ${hit.at.toFixed(2)} m in`)
  }
  const ux = Math.cos(at.angle),
    uy = Math.sin(at.angle),
    by = at.portal.mouth[0]![0] - 0.2,
    crown = at.portal.mouth.at(-1)![1],
    road = [-by, 0, by].flatMap((b) => {
      let near = at.z
      return Array.from({ length: Math.floor(end) }, (_, k) => {
        const d = k + 1,
          x = at.x - ux * d - uy * b,
          y = at.y - uy * d + ux * b
        // Out of the bore round its bend: the last height read, which the lining keeps under.
        near = boreAt(x, y, near)?.floor ?? near
        return { x, y, h: yOf(near), d }
      }).filter(({ h, d }) => h <= floor || h + d * VIEW_FALL <= floor + crown)
    })
  checkFloorShows(trianglesOf(solid, PALETTE.stoneDark), road, where)
  return open.map(([b, h]) => {
    const hit = intoMouth(solid, at, b, floor + h)
    assert.ok(
      hit.at >= end - 1e-6,
      `${where}, ${b} m left at ${h} m: met a wall ${hit.at.toFixed(2)} m in, short of its throat's end ${end.toFixed(2)} m`,
    )
    return hit.dark
  })
}

/** The dark of `solid`: none, or facing out of the hill at `mouth`. */
const checkDark = (solid: Sink["solid"], mouth: Mouth): number => {
  const dark = trianglesOf(solid, PALETTE.tunnelDark),
    ox = Math.cos(mouth.angle),
    oy = Math.sin(mouth.angle)
  for (const [a, b, c] of dark) {
    // The triangle's normal across (x, z of three space) against the way out (map ox, oy is three ox, −oy).
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    assert.ok((nx * ox - nz * oy) / Math.hypot(nx, nz) > 0.8, "facing out of the hill")
  }
  return dark.length
}

/** The top of `solid` (what stands at `mouth`, drawn) where its shape puts it: its cornice's, over the floor it stands on (`standingAt`). */
const checkTop = (solid: Sink["solid"], mouth: Mouth): void => {
  const { z, portal } = standingAt(mouth.x, mouth.y)
  let top = Number.NEGATIVE_INFINITY
  for (let t = 1; t < solid.position.length; t += 3) top = Math.max(top, solid.position[t]!)
  assert.ok(
    Math.abs(top - (yOf(z) + portal.high + portal.cornice.high)) < 1e-6,
    `the portal at (${mouth.x.toFixed(1)}, ${mouth.y.toFixed(1)}): its top ${(top - yOf(z)).toFixed(2)} m over its floor, its shape's ${(portal.high + portal.cornice.high).toFixed(2)} m`,
  )
}

/**
 * The portal at `mouth` of road `road` (where it stands: the road's end, or stood back into the
 * tunnel): its mouth open over its road as wide as the bore and over the road's clearance (OSM's
 * `maxheight`, 4 m untagged) to its throat's end, the dark there only over the bore's walls (its
 * arch's springing over the floor there) and facing out of the hill, its face round the mouth in `face`'s colour
 * (concrete on the main, provincial and unclassified roads, old stone on the rest), its top where
 * its shape puts it.
 */
export const checkPortal = (road: Road, mouth: Mouth, face: number): void => {
  const { solid } = drawn(portalAt(mouth.x, mouth.y)),
    at = standingAt(mouth.x, mouth.y),
    { portal } = at,
    { throat, fall } = measured(at),
    [[half, spring]] = portal.mouth as [[number, number]],
    // The bore's walls over the floor at the throat's end, over the mouth's.
    walls = spring - fall * (portal.thick + throat),
    crown = portal.mouth.at(-1)![1],
    clear = road.maxheight ?? 4
  const ends = checkOpen(
    mouth,
    [
      [0, 1],
      [half - 0.1, 1],
      [0.1 - half, 1],
      [0, clear + 0.1],
      [0, crown - 0.1],
    ],
    [
      [half + 0.1, 1],
      [0, crown + 0.1],
    ],
  )
  assert.deepEqual(
    ends,
    [1, 1, 1, clear + 0.1, crown - 0.1].map((h) => h > walls),
    "the dark past its throat over the bore's walls alone",
  )
  assert.ok(checkDark(solid, mouth) >= 2, "the dark over the bore's walls")
  assert.ok(trianglesOf(solid, face).length >= 6, "its face in the road bridges' colour")
  checkTop(solid, mouth)
}

/**
 * The head wall at `mouth`, the end of road `road`: its opening as wide as the bore and flat at its
 * clear height (OSM's `maxheight`, 4 m untagged) over its floor, open to its throat's end with no
 * dark past it (its road runs on between the bore's walls) but over them where its floor falls; a face in `face`'s colour (concrete on
 * the main, provincial and unclassified roads, old stone on the rest); and its top where its shape
 * puts it.
 */
export const checkHeadWall = (road: Road, mouth: Mouth, face: number): void => {
  const { solid } = drawn(portalAt(mouth.x, mouth.y)),
    { half, clear } = boreOf(road),
    where = `the head wall at (${mouth.x.toFixed(1)}, ${mouth.y.toFixed(1)})`
  checkOpen(
    mouth,
    [
      [half - 0.05, clear - 0.05],
      [0.05 - half, clear - 0.05],
      [0, 1],
    ],
    [
      [0, clear + 0.05],
      [half + 0.05, 1],
      [-half - 0.05, 1],
    ],
  )
  const falls = measured(standingAt(mouth.x, mouth.y)).fall > 0
  assert.equal(checkDark(solid, mouth), falls ? 2 : 0, `${where}: dark over a falling floor alone`)
  assert.ok(trianglesOf(solid, face).length >= 6, `${where}: its face in the road bridges' colour`)
  checkTop(solid, mouth)
}

/** No portal stands within 5 m of map point (x, y). */
export const checkNoPortal = (x: number, y: number): void => {
  const near = portalPieces().filter(({ pts }) => Math.hypot(pts[0]! - x, pts[1]! - y) < 5)
  assert.equal(near.length, 0, `a portal by (${x}, ${y})`)
}
