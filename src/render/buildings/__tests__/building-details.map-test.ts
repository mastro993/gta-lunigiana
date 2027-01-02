// The details on the real maps (issue #162, docs/specs/building-types.md): the three monuments the
// spec names show theirs, and most churches have a front.
import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { PALETTE } from "../../palette.ts"
import { LampField } from "../../sky/lamp-field.ts"
import { LAMP_UNIFORMS } from "../../sky/lamp-light.ts"
import type { StreetLamp } from "../../sky/lamp-places.ts"
import { streetLampOf } from "../../sky/lamps.ts"
import { floatsOf } from "../../sky/textures.ts"
import { residentAround } from "../../testing.ts"
import { churchFrontOf } from "../church-front.ts"
import { clearOfFronts } from "../front-lamps.ts"
import { lookOf, topOf } from "../recipes.ts"
import { stairsOf } from "../stairs.ts"
import { wallsOf } from "../walls.ts"
import { detailsOf, facesOf } from "./shapes.ts"

/** The buildings of `type` over (x, y). */
const at = (x: number, y: number, type: Building["type"]): Array<Building> => {
  const found: Array<Building> = []
  residentAround([{ x, y }], 60)
  buildingsIn(x, y, x, y, (_i, b) => {
    if (b.type === type && pointInRing(x, y, b.outer)) found.push(b)
  })
  assert.ok(found.length > 0, `no ${type} at ${x}, ${y}`)
  return found
}

test("Sarzana's cathedral has a rose window on the west end of its nave", () => {
  const [b] = at(-13402, -5505, "church"),
    { rose, portal, wall } = churchFrontOf(b!, lookOf(b!), lookOf(b!).details.rose!)!
  assert.ok(rose !== undefined && rose.r > 1.5 && portal !== undefined)
  // Its outside, (dy, −dx), looks west.
  assert.ok(wall.dy < -0.5)
  assert.ok(facesOf(detailsOf(b!), PALETTE.windowGlass).length > 0)
})

test("Pontremoli's Campanone has a belfry: arches on every wall of the tower and of the lantern over it", () => {
  const tower = at(-19768, 23968, "bell-tower")
  assert.equal(tower.length, 2)
  for (const b of tower) {
    const walls = wallsOf(b.outer),
      arches = walls.reduce((sum, { len }) => sum + (len > 4.2 ? 2 : 1), 0)
    // An arch is six faces.
    assert.equal(facesOf(detailsOf(b), PALETTE.tunnelDark).length, 6 * arches)
  }
})

test("the Fortezza di Sarzanello has battlements round its walls", () => {
  const [b] = at(-12701, -5173, "castle"),
    round = wallsOf(b!.outer).reduce((sum, { len }) => sum + len, 0),
    tops = facesOf(detailsOf(b!)).filter(
      ({ at: p, up }) => up > 0.99 && p[1]! > topOf(b!) + 0.9 - 1e-6,
    )
  // Two faces to a merlon's top, a merlon to every 2.1 m but for the corners.
  assert.ok(tops.length / 2 > (0.8 * round) / 2.1, `${tops.length / 2} merlons on ${round} m`)
})

test("four churches in five, and two chapels in three, have a front with a rose window", (t) => {
  for (const [type, least] of [
    ["church", 0.8],
    ["chapel", 0.66],
  ] as const) {
    const all = wholeMap().buildings.filter((b) => b.type === type && b.annexOf === undefined),
      fronts = all.filter((b) => {
        const look = lookOf(b)
        return churchFrontOf(b, look, look.details.rose!)?.rose !== undefined
      })
    t.diagnostic(`${type}: ${fronts.length} of ${all.length}`)
    assert.ok(fronts.length > least * all.length, `${type}: ${fronts.length} of ${all.length}`)
  }
})

// Regression: nine wall lanterns, hung on a wall skewed to its church's front or set back from it, stood inside the front.
test("no wall lantern stands in a church's front, and each on one hangs from its face", (t) => {
  const { buildings, lamps } = wholeMap(),
    lanterns = lamps.map(streetLampOf).map(clearOfFronts)
  let on = 0
  for (const b of buildings) {
    if ((b.type !== "church" && b.type !== "chapel") || b.annexOf !== undefined) continue
    const look = lookOf(b),
      front = churchFrontOf(b, look, look.details.rose!)
    if (front === undefined) continue
    const { wall, span } = front
    for (const { x, y, nx, ny } of lanterns) {
      const dx = x - wall.ax,
        dy = y - wall.ay,
        s = dx * wall.dx + dy * wall.dy,
        out = dx * wall.dy - dy * wall.dx
      if (s < span[0] || s > span[1] || out < -1 || out > 1.1) continue
      // The lanterns of its side walls hang past the corners.
      if (nx * wall.dy - ny * wall.dx < 0.7) continue
      on++
      assert.ok(Math.abs(out - 1) < 1e-6, `${b.type} ${b.id}: a lantern ${out} m out`)
    }
  }
  t.diagnostic(`${on} lanterns on fronts`)
  assert.ok(on > 20)
})

// Regression: 204 flights over falling ground climbed over 2 m a metre, 67 of them on end, and 18 lanterns hung over a flight.
test("outside stairs climb no steeper than 1.5 m a metre, and no lantern hangs over them", (t) => {
  const cells = new Map<string, Array<StreetLamp>>(),
    cellOf = (x: number, y: number) => `${Math.floor(x / 50)}_${Math.floor(y / 50)}`
  for (const lamp of wholeMap().lamps.map(streetLampOf)) {
    const key = cellOf(lamp.x, lamp.y)
    cells.set(key, [...(cells.get(key) ?? []), lamp])
  }
  let flights = 0
  for (const b of wholeMap().buildings) {
    const look = lookOf(b),
      stairs = look.stairs ? stairsOf(b, look.eave) : undefined
    if (stairs === undefined) continue
    flights++
    const wall = wallsOf(b.outer)[stairs.edge]!,
      [s0, s1] = stairs.span,
      run = s1 - s0 - 1.5
    assert.ok(stairs.landing - stairs.foot <= 1.5 * run + 1e-6, `${b.id}: ${run} m of run`)
    for (const [dx, dy] of [-50, 0, 50].flatMap((x) => [-50, 0, 50].map((y) => [x, y] as const)))
      for (const lamp of cells.get(cellOf(wall.ax + dx, wall.ay + dy)) ?? []) {
        const x = lamp.x - wall.ax,
          y = lamp.y - wall.ay,
          s = x * wall.dx + y * wall.dy,
          out = x * wall.dy - y * wall.dx
        assert.ok(s < s0 || s > s1 || out < 0 || out > 1.1, `${b.id}: a lantern over its stairs`)
      }
  }
  t.diagnostic(`${flights} flights`)
  assert.ok(flights > 2500)
})

// Regression: the light stayed where the map build hangs the lantern, behind the front's face on two churches.
test("the light of a lantern on a church's front stands out from it, not behind the front's face", () => {
  const moved = wholeMap()
    .lamps.map(streetLampOf)
    .map((lamp) => ({ lamp, clear: clearOfFronts(lamp) }))
    .toSorted(
      (a, b) =>
        Math.hypot(b.clear.x - b.lamp.x, b.clear.y - b.lamp.y) -
        Math.hypot(a.clear.x - a.lamp.x, a.clear.y - a.lamp.y),
    )
  for (const { lamp, clear } of moved.slice(0, 3)) {
    assert.ok(Math.hypot(clear.x - lamp.x, clear.y - lamp.y) > 0.6)
    residentAround([lamp], 200)
    const field = new LampField(),
      list = floatsOf(LAMP_UNIFORMS.uLampList.value)
    field.follow(lamp.x, lamp.y)
    const off = Math.min(
      ...field.lamps.map((_, k) =>
        Math.hypot(
          list[4 * k]! - clear.x - 0.4 * clear.nx,
          -list[4 * k + 2]! - clear.y - 0.4 * clear.ny,
        ),
      ),
    )
    // The list holds 32-bit floats.
    assert.ok(off < 0.01, `the nearest light is ${off} m from its place`)
  }
})
