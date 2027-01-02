// The checks lamps.test.ts (the lamps by Monzone) and lamps.map-test.ts (every lamp of the map) share, each over the
// lamps it is handed.
import assert from "node:assert/strict"

import { pointInRing } from "../../../sim/collide.ts"
import { boxOf } from "../../../sim/map/__tests__/overpass-checks.ts"
import { type Area, type Building, type Road, roadClassOf } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { columnsOf, eaveOf } from "../../buildings/facades.ts"
import { emptySink, type Sink, type Triangles } from "../../geometry.ts"
import { terrainY } from "../../ground.ts"
import { LIT, SQUARE_REACH, squaresOf, type StreetLamp } from "../lamp-places.ts"
import { lampPiece } from "../lamps.ts"

type Lamp = StreetLamp

/** The wall (building and edge) the lamp's bracket meets: the outer edge through its mount point with its outward normal. */
const wallOf = (lamp: Lamp) => {
  const wx = lamp.x - lamp.nx * 0.6,
    wy = lamp.y - lamp.ny * 0.6
  let found: { building: Building; edge: number; len: number; along: number } | undefined
  buildingsIn(wx - 1, wy - 1, wx + 1, wy + 1, (_i, b) => {
    const ring = b.outer
    for (let k = 0; k < ring.length; k += 2) {
      const ax = ring[k]!,
        ay = ring[k + 1]!,
        bx = ring[(k + 2) % ring.length]!,
        by = ring[(k + 3) % ring.length]!
      const len = Math.hypot(bx - ax, by - ay),
        tx = (bx - ax) / len,
        ty = (by - ay) / len
      const along = (wx - ax) * tx + (wy - ay) * ty,
        off = (wx - ax) * ty - (wy - ay) * tx
      if (
        Math.abs(off) < 0.01 &&
        along >= 0 &&
        along <= len &&
        Math.abs(lamp.nx - ty) < 1e-9 &&
        Math.abs(lamp.ny + tx) < 1e-9
      )
        found = { building: b, edge: k / 2, len, along }
    }
  })
  return found
}

/** Asserts that each of the wall lanterns `walls` hangs 0.6 m out from a house wall between its openings, 2.7–4.2 m over the street, under the eaves, outside every house. */
export const assertOnWalls = (walls: ReadonlyArray<Lamp>): void => {
  for (const lamp of walls) {
    const wall = wallOf(lamp)
    assert.ok(
      wall !== undefined,
      `lamp at ${lamp.x.toFixed(1)}, ${lamp.y.toFixed(1)}: no wall behind it`,
    )
    const b = wall.building
    assert.notEqual(b.type, "ruin")
    for (const { s, half } of columnsOf(b, wall.edge, wall.len))
      assert.ok(Math.abs(wall.along - s) >= half + 0.2, "clear of the openings")
    const ground = terrainY(lamp.x - lamp.nx * 0.6 + lamp.nx, lamp.y - lamp.ny * 0.6 + lamp.ny),
      up = lamp.h - ground
    assert.ok(up >= 2.69 && up <= 4.21, `lantern ${up.toFixed(2)} m up`)
    assert.ok(lamp.h + 0.3 < eaveOf(b), "the bracket under the eaves")
    buildingsIn(lamp.x, lamp.y, lamp.x, lamp.y, (_i, other) =>
      assert.ok(!pointInRing(lamp.x, lamp.y, other.outer), "the lantern hangs outside"),
    )
  }
}

/** The lit streets among `roads`: those out of tunnels whose class gets lamps. */
export const litOf = (roads: ReadonlyArray<Road>): Array<Road> =>
  roads.filter((r) => r.tunnel !== true && LIT[roadClassOf(r)] !== undefined)

/** The farthest a wall lantern hangs from the edge of its lit carriageway, m. */
const OFF_STREET = 6.6
/** The farthest a wall lantern hangs from the edge of its square, m. */
const OFF_SQUARE = SQUARE_REACH + 0.6

/** Metres from (x, y) to the nearest edge of `ring`. */
export const toRing = (x: number, y: number, ring: ReadonlyArray<number>): number => {
  let least = Number.MAX_VALUE
  for (let k = 0; k < ring.length; k += 2) {
    const ax = ring[k]!,
      ay = ring[k + 1]!,
      dx = ring[(k + 2) % ring.length]! - ax,
      dy = ring[(k + 3) % ring.length]! - ay,
      t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    least = Math.min(least, Math.hypot(ax + dx * t - x, ay + dy * t - y))
  }
  return least
}

/** Asserts that each of the wall lanterns `walls` stands by a lit carriageway of `lit` in a village, or by a named square among `areas`, and no two of them within 18 m. */
export const assertOnLitStreets = (
  walls: ReadonlyArray<Lamp>,
  lit: ReadonlyArray<Road>,
  areas: ReadonlyArray<Area>,
): void => {
  const edges = squaresOf(areas).flatMap(({ rings }) => rings)
  const boxes = lit.map((r) => boxOf(r.pts))
  for (const lamp of walls) {
    let road = Number.MAX_VALUE
    for (const [i, r] of lit.entries()) {
      const [x0, y0, x1, y1] = boxes[i]!,
        reach = r.w / 2 + OFF_STREET
      if (lamp.x < x0 - reach || lamp.y < y0 - reach || lamp.x > x1 + reach || lamp.y > y1 + reach)
        continue
      for (let k = 0; k + 3 < r.pts.length; k += 2) {
        const ax = r.pts[k]!,
          ay = r.pts[k + 1]!,
          dx = r.pts[k + 2]! - ax,
          dy = r.pts[k + 3]! - ay,
          l2 = dx * dx + dy * dy || 1
        const t = Math.min(1, Math.max(0, ((lamp.x - ax) * dx + (lamp.y - ay) * dy) / l2))
        road = Math.min(road, Math.hypot(ax + dx * t - lamp.x, ay + dy * t - lamp.y) - r.w / 2)
      }
    }
    if (edges.some((ring) => toRing(lamp.x, lamp.y, ring) < OFF_SQUARE)) continue
    assert.ok(
      road < OFF_STREET,
      `lamp at (${lamp.x}, ${lamp.y}) ${road === Number.MAX_VALUE ? `over ${OFF_STREET}` : road.toFixed(1)} m from the nearest lit carriageway, by no square`,
    )
    let near = 0
    buildingsIn(lamp.x - 40, lamp.y - 40, lamp.x + 40, lamp.y + 40, () => near++)
    assert.ok(near >= 4, "in a village")
  }
  const sorted = [...walls].sort((a, b) => a.x - b.x)
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && sorted[j]!.x - sorted[i]!.x < 18; j++) {
      assert.ok(
        Math.hypot(sorted[j]!.x - sorted[i]!.x, sorted[j]!.y - sorted[i]!.y) >= 18,
        "18 m apart",
      )
    }
  }
}

/** The boxes (36 vertices each) of `tris`, in a lamp's own frame: out from the wall (u), up (y) and across (v), each as [min, max]. */
export const boxesOf = (tris: Triangles, lamp: Lamp) => {
  const p = tris.position,
    found: Array<{ u: [number, number]; y: [number, number]; v: [number, number] }> = []
  for (let b = 0; b < p.length; b += 36 * 3) {
    const box: { u: [number, number]; y: [number, number]; v: [number, number] } = {
      u: [Infinity, -Infinity],
      y: [Infinity, -Infinity],
      v: [Infinity, -Infinity],
    }
    for (let i = b; i < b + 36 * 3; i += 3) {
      const dx = p[i]! - lamp.x,
        dz = p[i + 2]! + lamp.y,
        u = dx * lamp.nx - dz * lamp.ny,
        v = dx * lamp.ny + dz * lamp.nx
      for (const [k, value] of [
        ["u", u],
        ["y", p[i + 1]!],
        ["v", v],
      ] as const)
        box[k] = [Math.min(box[k][0], value), Math.max(box[k][1], value)]
    }
    found.push(box)
  }
  return found
}

/** `lamp`'s piece drawn into a sink of its own. */
export const drawnLamp = (lamp: Lamp): Sink => {
  const sink = emptySink()
  lampPiece(lamp).draw(() => sink, 0, 0)
  return sink
}

/** Asserts that each lantern of `lamps` is whole by day: solid from its foot to its cap on its axis, all of it inside the glass lit at night. */
export const assertLanternsWhole = (lamps: ReadonlyArray<Lamp>): void => {
  for (const [i, lamp] of lamps.entries()) {
    const sink = drawnLamp(lamp)
    const solid = boxesOf(sink.solid, lamp),
      [glass] = boxesOf(sink.glow, lamp)
    assert.ok(glass !== undefined && sink.glow.position.length === 36 * 3, "one glass box")
    const axis = solid.filter((b) => b.u[0] < 0 && b.u[1] > 0 && b.v[0] < 0 && b.v[1] > 0)
    const foot = Math.min(...axis.map((b) => b.y[0])),
      cap = Math.max(...axis.filter((b) => b.y[0] < glass.y[1] + 0.01).map((b) => b.y[1]))
    assert.ok(foot < glass.y[0] && cap > glass.y[1], "foot under the glass, cap over it")
    for (let y = foot; y <= cap; y += 0.01)
      assert.ok(
        axis.some((b) => b.y[0] <= y + 1e-6 && b.y[1] >= y - 1e-6),
        `lamp ${i}: solid at ${(y - lamp.h).toFixed(2)} m from its centre`,
      )
    for (const b of solid.filter((b) => b.y[0] > glass.y[0] - 1e-6 && b.y[1] < glass.y[1] + 1e-6)) {
      for (const k of ["u", "v"] as const)
        assert.ok(
          b[k][0] >= glass[k][0] + 0.01 && b[k][1] <= glass[k][1] - 0.01,
          `lamp ${i}: the body 1 cm or more inside the glass (${k})`,
        )
    }
  }
}
