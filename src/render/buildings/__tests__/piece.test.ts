import assert from "node:assert/strict"
import { test } from "node:test"

import { BUILDING_TYPES, type BuildingType } from "../../../sim/map/building-types.ts"
import { type Building, heightAt, MAP } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { linear } from "../../geometry.ts"
import { terrainY, yOf } from "../../ground.ts"
import { codeOf } from "../../material-code.ts"
import { PALETTE } from "../../palette.ts"
import { RHYTHMS } from "../facades.ts"
import { slabShare } from "../historic.ts"
import { STONE } from "../materials.ts"
import { lookOf, topOf } from "../recipes.ts"
import { bodyOf, detailsOf, drawn, facesOf, house, isTile, oblong, over, placed } from "./shapes.ts"

const { x: X, y: Y } = MAP.spawns.player

/** The buildings whose first corner lies within `reach` m of the spawn (by Monzone station), read from the tiles there. */
const nearSpawn = (reach: number): Array<Building> => {
  const found: Array<Building> = []
  buildingsIn(X - reach, Y - reach, X + reach, Y + reach, (_i, b) => {
    if (Math.hypot(b.outer[0]! - X, b.outer[1]! - Y) <= reach) found.push(b)
  })
  return found
}

/** A quad on a wall: the wall's edge, how far out it stands, its middle and its span along the wall, and its foot and head. */
interface Opening {
  readonly edge: number
  readonly out: number
  readonly x: number
  readonly y: number
  readonly from: number
  readonly to: number
  readonly low: number
  readonly high: number
}
/** What stands on the walls of `b`, a box square to the axes: the quads held 4 to 9 cm out from them, and those of the glow layer. */
const onWalls = (b: Building) => {
  const sink = drawn(b),
    [x0, y0, x1, , , y1] = b.outer as [number, number, number, number, number, number]
  const quads = (tris: typeof sink.solid) =>
    facesOf(tris).flatMap(({ at, up }, t): Array<Opening> => {
      if (t % 2 === 1 || Math.abs(up) > 1e-6) return []
      const xs = [at[0]!, at[3]!, at[6]!],
        ys = [-at[2]!, -at[5]!, -at[8]!],
        hs = [at[1]!, at[4]!, at[7]!],
        [w, e, s, n] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
        off = [y0 - n, w - x1, s - y1, x0 - e],
        edge = off.findIndex((d) => d > 0.04 && d < 0.09)
      if (edge < 0) return []
      const [from, to] = edge % 2 === 0 ? [w, e] : [s, n]
      return [
        {
          edge,
          out: off[edge]!,
          x: (w + e) / 2,
          y: (s + n) / 2,
          from,
          to,
          low: Math.min(...hs),
          high: Math.max(...hs),
        },
      ]
    })
  return { solid: quads(sink.solid), glow: quads(sink.glow) }
}
const edgesOf = (quads: ReadonlyArray<Opening>) =>
  [...new Set(quads.map((q) => q.edge))].sort((a, b) => a - b)
/** Of the quads on a villetta's walls, its door: 2.2 m tall. */
const doorsOf = (quads: ReadonlyArray<Opening>) =>
  quads.filter((q) => Math.abs(q.high - q.low - RHYTHMS.villetta.door.h) < 1e-6)

test("a wall another building stands against carries no window and no door; the door is on the middle of the front", () => {
  const openings = (more: Partial<Building>) => {
    const { solid } = onWalls(house(more))
    return { walls: edgesOf(solid), doors: edgesOf(doorsOf(solid)) }
  }
  assert.deepEqual(openings({}), { walls: [0, 1, 2, 3], doors: [0] })
  assert.deepEqual(openings({ front: 3 }), { walls: [0, 1, 2, 3], doors: [3] })
  assert.deepEqual(openings({ shared: [0, 1] }), { walls: [2, 3], doors: [2] })
  assert.deepEqual(openings({ shared: [1, 2], front: 0 }), { walls: [0, 3], doors: [0] })
  assert.deepEqual(openings({ shared: [0, 1, 2, 3] }), { walls: [], doors: [] })
  // 15 m of front take five columns: the door is the third.
  const [door, ...more] = doorsOf(onWalls(house({ outer: placed(oblong(15, 10), 0, X, Y) })).solid)
  assert.equal(more.length, 0)
  assert.ok(Math.abs(door!.x - X - 7.5) < 1e-6)
})

/** Types whose windows never light up: nobody lives or works in them, or they have none. */
const DARK: ReadonlySet<BuildingType> = new Set<BuildingType>([
  "shed",
  "garage",
  "barn",
  "metato",
  "ruin",
  "construction",
  "bell-tower",
  "tower",
  "castle",
  "industrial",
  "silo",
  "substation",
  "greenhouse",
])

test("about half the windows of every type people live or work in are lit at night, warm white or amber, and none of the others'; nothing else shines but a public building's own board", () => {
  const lit = [PALETTE.windowLit, PALETTE.windowAmber]
  for (const type of BUILDING_TYPES) {
    let windows = 0,
      panes = 0
    for (let id = 1; id <= 30; id++) {
      const b = house({ id, type, h: 9 }),
        { glow } = drawn(b),
        { board } = lookOf(b).details,
        shines = [...lit, ...(board === undefined ? [] : [board.hex, board.stripe])].map(linear),
        // The front's ground storey holds the door, a portico, a garage or a board; a beach club's other walls its cabins.
        walls = onWalls(b),
        aside = (q: Opening) =>
          type === "beach-club" ? q.edge === 0 && q.high - q.low < 2 : q.edge !== 0
      panes += walls.glow.filter(aside).length
      // What a window hangs on its wall, shutters or glass.
      if (!DARK.has(type)) windows += walls.solid.filter((q) => q.out < 0.06 && aside(q)).length
      if (DARK.has(type)) assert.equal(glow.position.length, 0, type)
      for (let v = 0; v < glow.color.length; v += 3)
        assert.ok(
          shines.some((rgb) => rgb.every((c, k) => glow.color[v + k] === c)),
          `${type}: a colour in the glow layer that is neither a lit window's nor its board's`,
        )
    }
    if (DARK.has(type)) continue
    assert.ok(windows > 80, `${type}: ${windows} windows`)
    assert.ok(
      panes > 0.35 * windows && panes < 0.65 * windows,
      `${type}: ${panes} lit of ${windows}`,
    )
  }
})

// Regression: sheds and garages standing alone in the fields lit their windows all night like houses.
test("round the spawn no shed, garage, barn or building out of use lights a window", () => {
  const seen = new Map<string, number>()
  for (const b of nearSpawn(1500)) {
    if (!DARK.has(b.type) && b.disused !== true) continue
    assert.equal(drawn(b).glow.position.length, 0, `${b.type} ${b.id}`)
    seen.set(b.type, (seen.get(b.type) ?? 0) + 1)
  }
  for (const type of ["shed", "garage", "barn"] as const)
    assert.ok((seen.get(type) ?? 0) > 0, `no ${type} among ${JSON.stringify([...seen])}`)
})

test("no window stands in the ground, over the door or past the eaves, however deep the house is dug in", () => {
  for (const type of ["villetta", "borgo", "condominio", "school"] as const)
    for (const [dug, h] of [
      [0, 6],
      [2, 6],
      [4, 12],
    ] as const) {
      const b = house({ type, h, z0: heightAt(X, Y) - dug }),
        { eave } = lookOf(b),
        { solid } = onWalls(b),
        what = `${type}, ${dug} m dug in`
      assert.ok(solid.length > 0, `${what}: no opening`)
      for (const q of solid)
        assert.ok(
          q.low > terrainY(q.x, q.y) - 0.3 && q.high <= eave - 0.19,
          `${what}: ${q.low} to ${q.high}, the ground ${terrainY(q.x, q.y)}, the eaves ${eave}`,
        )
      const columns = solid.filter((q) => q.out < 0.06)
      for (const [k, a] of columns.entries())
        for (const c of columns.slice(k + 1))
          assert.ok(
            a.edge !== c.edge ||
              a.to <= c.from ||
              c.to <= a.from ||
              a.high < c.low ||
              c.high < a.low,
            `${what}: two openings overlap on wall ${a.edge}`,
          )
    }
})

// Regression: where the ground outside stood over the eaves the door was drawn upside down, up to 7.3 m over the roof.
test("a front the ground climbs to the eaves of has no door", () => {
  const dug = house({ z0: heightAt(X, Y) - 8.5 })
  assert.ok(terrainY(X, Y) > lookOf(dug).eave - 1.7, "the ground stands at its eaves")
  assert.equal(doorsOf(onWalls(dug).solid).length, 0)
  const { solid } = onWalls(dug)
  assert.ok(solid.every((q) => q.high <= lookOf(dug).eave))
})

test("a church's windows hang under its eaves, a shut barn of any height has its own, and a borgo house's keep no line", () => {
  const church = house({ type: "church", h: 12 }),
    { under, h } = RHYTHMS.church.windows,
    head = lookOf(church).eave - under
  const windows = onWalls(church).solid.filter((q) => Math.abs(q.high - q.low - h) < 1e-6)
  assert.ok(windows.length >= 4 && windows.every((q) => Math.abs(q.high - head) < 1e-6))
  // Regression: a head put exactly at the margin under the eaves was dropped for a rounding.
  for (let tall = 24; tall <= 90; tall++)
    assert.ok(
      onWalls(house({ type: "barn", h: tall / 10, annexOf: 77 })).solid.length > 4,
      `${tall / 10} m`,
    )
  const counts = new Set<number>()
  for (let id = 1; id <= 20; id++)
    counts.add(onWalls(house({ id, type: "borgo" })).solid.filter((q) => q.out < 0.06).length)
  assert.ok(counts.size > 3, "some of its windows are walled up")
})

test("a building out of use shuts its shutters, goes dark and dulls, still made of what it was", () => {
  for (const type of ["villetta", "palazzina", "school"] as const) {
    const used = house({ type }),
      left = house({ type, disused: true })
    assert.ok(onWalls(used).glow.length > 0 && onWalls(left).glow.length === 0, type)
    assert.ok(onWalls(left).solid.length > 0)
    for (const colour of ["wallHex", "roofHex", "doorHex"] as const) {
      const [is, was] = [lookOf(left)[colour], lookOf(used)[colour]]
      assert.notEqual(is, was, `${type}'s ${colour}`)
      assert.equal(codeOf(is), codeOf(was), `${type}'s ${colour}: its material`)
    }
    assert.notEqual(codeOf(lookOf(left).wallHex), 0, `${type}'s walls are made of something`)
  }
  // Its roller shutters are down: no glass shows.
  const { solid } = drawn(house({ type: "palazzina", disused: true }))
  assert.equal(facesOf(solid, PALETTE.windowGlass).length, 0)
})

test("an annex takes the look of its house, whatever its own id", () => {
  const { roofHex, wallHex, shutterHex } = lookOf(house({ id: 77 }))
  for (let id = 100; id < 120; id++) {
    const annex = lookOf(house({ id, annexOf: 77 }))
    assert.deepEqual(
      [annex.roofHex, annex.wallHex, annex.shutterHex],
      [roofHex, wallHex, shutterHex],
    )
  }
})

// Regression: a villa is of the historic family, whose homes are stone, but nearly every one is new: 1,430 plastered houses turned to rubble.
test("a villa is plastered, a borgo house mostly bare stone", () => {
  const stone = new Set<number>(STONE)
  let bare = 0
  for (let id = 1; id <= 100; id++) {
    assert.ok(!stone.has(lookOf(house({ id, type: "villa" })).wallHex))
    if (stone.has(lookOf(house({ id, type: "borgo" })).wallHex)) bare++
  }
  assert.ok(bare > 50 && bare < 100, `${bare} of 100`)
})

test("slabs' share rises up the valley, and most of the Zerasco's old roofs are slabs", () => {
  assert.equal(slabShare(0, 0), 0.08)
  assert.equal(slabShare(-13900, -5700), 0.08)
  assert.ok(Math.abs(slabShare(-3500, 15000) - 0.14) < 1e-9)
  assert.ok(Math.abs(slabShare(-19750, 24000) - 0.2) < 1e-9)
  assert.ok(Math.abs(slabShare(-29000, 21000) - 0.68) < 1e-9)
})

test("a flat roof is a floor that is no tile behind a parapet all round it and round its courtyard, out of use too", () => {
  const court = [[X + 4, Y + 3, X + 4, Y + 6, X + 8, Y + 6, X + 8, Y + 3]]
  for (const more of [{ holes: court }, { holes: court, disused: true as const }]) {
    const b = house({ type: "borgo", h: 9, ...more }),
      { eave, roof } = lookOf(b),
      { solid } = drawn(b),
      faces = facesOf(solid)
    assert.equal(roof.form, "flat")
    for (const { up, rgb } of faces) if (up > 1e-6) assert.ok(!isTile(rgb))
    assert.ok(Math.abs(over(faces, X + 2, Y + 2)! - eave) < 1e-9)
    assert.equal(over(faces, X + 6, Y + 4.5), undefined, "the courtyard is open")
    // Both faces of the wall over the floor, on each of the eight edges.
    const walls = faces.filter(
      ({ at, up }) =>
        Math.abs(up) < 1e-6 && Math.max(at[1]!, at[4]!, at[7]!) > eave + roof.rise - 1e-9,
    )
    assert.ok(roof.rise === 0.9 && walls.length === 8 * 2 * 2, `${walls.length} faces of parapet`)
  }
})

test("near the spawn the walls and the roof of each building stand up to its `topOf` and no higher, and its details little over them", () => {
  let some = 0
  for (const b of nearSpawn(600)) {
    const highest = (position: ReadonlyArray<number>) =>
        position.reduce((most, v, k) => (k % 3 === 1 ? Math.max(most, v) : most), -Infinity),
      top = highest(bodyOf(b).position)
    assert.ok(
      Math.abs(top - topOf(b)) < 0.05,
      `${b.type} ${b.id}: drawn to ${top}, topOf ${topOf(b)}`,
    )
    // The gable of a flat church's front stands the highest over its roof.
    assert.ok(highest(detailsOf(b).position) < topOf(b) + 4, `${b.type} ${b.id}'s details`)
    assert.ok(topOf(b) > yOf(b.z0) + b.h - 0.05)
    some++
  }
  assert.ok(some > 200, `${some} buildings`)
})
