import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../../sim/collide.ts"
import { type Building, MAP } from "../../../sim/map/index.ts"
import { eaveOf } from "../../buildings/facades.ts"
import { terrainY } from "../../ground.ts"
import { residentAround, vectorsAround } from "../../testing.ts"
import { lightOf } from "../lamp-field.ts"
import { STREET } from "../lamp-light.ts"
import { PAST_WALLS, TABLE, WAYS, wallsRound } from "../lamp-walls.ts"
import { streetLampOf } from "../lamps.ts"

const SPAWN = MAP.spawns.player
residentAround([SPAWN], 500)
const near = vectorsAround([SPAWN], 500),
  buildings = near.buildings.items.map((b) => ({ b, eave: eaveOf(b) })),
  lights = near.lamps.items
    .map(streetLampOf)
    .filter((l) => Math.hypot(l.x - SPAWN.x, l.y - SPAWN.y) < 300)
    .map((lamp) => ({ lamp, at: lightOf(lamp) }))

/** `PAST_WALLS`'s lines, which `pastWalls` copies. */
const GLSL = [
  "vec2 out2 = vec2(from.x, -from.z);",
  "float past = dot(wall.xy, out2);",
  "if (past > 1.0 + wall.w && from.y < wall.z * past) return true;",
]
/** Whether the shader finds a house between a light and the point (dx, dy, dh) from it, in map axes and height. */
const pastWalls = (table: Float32Array, dx: number, dy: number, dh: number): boolean => {
  const turns = Math.atan2(dy, dx) / (2 * Math.PI),
    way = Math.floor((turns - Math.floor(turns)) * WAYS)
  return [0, 1].some((k) => {
    const [qx, qy, drop, margin] = table.subarray(8 * way + 4 * k, 8 * way + 4 * k + 4)
    const past = qx! * dx + qy! * dy
    return past > 1 + margin! && dh < drop! * past
  })
}

/** Whether the straight line from the light to (x, y, h) crosses an outer wall under its eaves, met more than `short` m before its end. */
const crosses = (
  [lx, ly, lh]: readonly [number, number, number],
  x: number,
  y: number,
  h: number,
  short: number,
): boolean => {
  const dx = x - lx,
    dy = y - ly,
    far = Math.hypot(dx, dy)
  return buildings.some(({ b, eave }) => {
    const ring = b.outer
    for (let k = 0; k < ring.length; k += 2) {
      const ax = ring[k]!,
        ay = ring[k + 1]!,
        ex = ring[(k + 2) % ring.length]! - ax,
        ey = ring[(k + 3) % ring.length]! - ay,
        det = dx * ey - dy * ex
      if (det === 0) continue
      const t = ((ax - lx) * ey - (ay - ly) * ex) / det,
        s = ((ax - lx) * dy - (ay - ly) * dx) / det
      if (s >= 0 && s <= 1 && t > 0 && t * far < far - short && lh + (h - lh) * t < eave)
        return true
    }
    return false
  })
}

const tableOf = ([x, y, h]: readonly [number, number, number]): Float32Array => {
  const table = new Float32Array(TABLE)
  assert.ok(wallsRound(x, y, h, STREET.range, table), "every eave known")
  return table
}
const indoors = (x: number, y: number) =>
  buildings.some(({ b }: { b: Building }) => pointInRing(x, y, b.outer))

test("a lamp's light ends at the houses: over the streets and yards round Monzone's lamps the table says so where the straight line to the lamp meets a wall", () => {
  for (const line of GLSL) assert.ok(PAST_WALLS.includes(line), line)
  let wrong = 0,
    dark = 0,
    points = 0
  for (const { at } of lights) {
    const table = tableOf(at)
    for (let dy = -17; dy <= 17; dy += 1.7)
      for (let dx = -17; dx <= 17; dx += 1.7) {
        const x = at[0] + dx,
          y = at[1] + dy
        if (Math.hypot(dx, dy) > STREET.range || indoors(x, y)) continue
        const h = terrainY(x, y),
          truth = crosses(at, x, y, h, 0)
        points++
        if (truth) dark++
        if (pastWalls(table, dx, dy, h - at[2]) !== truth) wrong++
      }
  }
  assert.ok(lights.length > 10 && dark > 0.1 * points && dark < 0.9 * points, `${dark}/${points}`)
  assert.ok(wrong < 0.02 * points, `${wrong} of ${points} points`)
})

test("a front the lamp sees stays lit whole, however aslant: no house shades its own face", () => {
  let wrong = 0,
    metres = 0
  for (const { at } of lights) {
    const table = tableOf(at)
    for (const { b, eave } of buildings) {
      const ring = b.outer
      for (let k = 0; k < ring.length; k += 2) {
        const ax = ring[k]!,
          ay = ring[k + 1]!,
          ex = ring[(k + 2) % ring.length]! - ax,
          ey = ring[(k + 3) % ring.length]! - ay
        // Faces the light: it stands right of travel.
        if ((at[0] - ax) * ey - (at[1] - ay) * ex <= 0) continue
        // Each point stands for its tenth of the wall, m.
        const each = Math.hypot(ex, ey) / 10
        for (let s = 0.05; s < 1; s += 0.1) {
          const x = ax + ex * s,
            y = ay + ey * s,
            h = Math.min(eave - 0.2, terrainY(x, y) + 2)
          if (Math.hypot(x - at[0], y - at[1]) > STREET.range || crosses(at, x, y, h, 0.05))
            continue
          metres += each
          if (pastWalls(table, x - at[0], y - at[1], h - at[2])) wrong += each
        }
      }
    }
  }
  assert.ok(metres > 500, `${metres} m of lit fronts`)
  assert.ok(wrong < 0.01 * metres, `${wrong} of ${metres} m`)
})
