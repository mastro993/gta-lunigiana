import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing, segD2 } from "../../../sim/collide.ts"
import { type Building, MAP } from "../../../sim/map/index.ts"
import { placeAt } from "../../../sim/map/tiles.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { terrainY } from "../../ground.ts"
import { PALETTE } from "../../palette.ts"
import { chimneysOf } from "../chimneys.ts"
import { churchFrontOf } from "../church-front.ts"
import { columnsOf, doorEdge, storeysOf } from "../facades.ts"
import { lookOf, topOf } from "../recipes.ts"
import { hides, stairsOf } from "../stairs.ts"
import { pointOn, type Wall, wallsOf } from "../walls.ts"
import {
  CHEVRON,
  CURVED,
  detailsOf,
  drawn,
  facesOf,
  house,
  L,
  oblong,
  placed,
  RHOMBOID,
} from "./shapes.ts"

const { x: X, y: Y } = MAP.spawns.player

/** A house 12 m along the street and 20 m deep, its front to the south. */
const deep = (more: Partial<Building> = {}): Building =>
  house({ outer: placed(oblong(12, 20), 0, X, Y), h: 9, front: 0, ...more })
/** The middles of `faces`, (x east, y north, render y). */
const middles = (faces: ReturnType<typeof facesOf>) =>
  faces.map(({ at }) => ({
    x: (at[0]! + at[3]! + at[6]!) / 3,
    y: -(at[2]! + at[5]! + at[8]!) / 3,
    h: (at[1]! + at[4]! + at[7]!) / 3,
  }))

test("a church has a rose window over an arched portal on the gable its street runs by, whichever way it faces", () => {
  for (const [front, side] of [
    [0, -1],
    [2, 1],
  ] as const) {
    const b = deep({ type: "church", h: 12, front }),
      { eave, details } = lookOf(b),
      { rose, portal, wall } = churchFrontOf(b, lookOf(b), details.rose!)!
    assert.ok(rose !== undefined && portal !== undefined)
    assert.ok(rose.r > 1 && rose.h - rose.r > portal.head && rose.h + rose.r < topOf(b) + 0.6)
    assert.ok(portal.head < eave)
    // It looks the way the front does, its middle under the ridge.
    assert.ok(Math.abs(wall.dx + side) < 1e-6 && Math.abs(wall.ax - X - 6) < 1e-6)
    const glass = middles(facesOf(detailsOf(b), PALETTE.windowGlass))
    assert.ok(glass.length > 0)
    const face = side < 0 ? Y : Y + 20
    for (const { y } of glass) assert.ok((y - face) * side > 0.4 && (y - face) * side < 0.6)
  }
})

// Regression: the front's back stopped at the roof, so past the walls' corners the ground behind showed through it.
test("a church's front has a back down to the ground, past the walls' corners too", () => {
  const b = deep({ type: "church", h: 12 }),
    { span } = churchFrontOf(b, lookOf(b), 1)!,
    back = facesOf(detailsOf(b), PALETTE.stoneLight)
      .concat(facesOf(detailsOf(b), PALETTE.limestone))
      // Upright faces in the wall's own line.
      .filter(
        ({ at, up }) =>
          Math.abs(up) < 1e-6 && [at[2]!, at[5]!, at[8]!].every((z) => Math.abs(z + Y) < 1e-6),
      ),
    xs = back.flatMap(({ at }) => [at[0]!, at[3]!, at[6]!]),
    low = back.flatMap(({ at }) => [at[1]!, at[4]!, at[7]!])
  assert.ok(Math.max(...xs) - Math.min(...xs) > 12.6)
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - (span[1] - span[0])) < 1e-6)
  assert.ok(Math.min(...low) < terrainY(X + 6, Y - 1))
})

// Regression: the screen's gable started at the roof's rise, a parapet's on a flat roof but the
// ridge's on one hipped all round, so the front stood up to 3.6 m over the ridge, bare.
test("a church's front under a roof hipped all round rises from its eaves, no higher over the ridge than a gable's front", () => {
  for (const [name, shape, front] of [
    ["curved", CURVED, 1],
    ["rhomboid", RHOMBOID, 0],
    ["chevron", CHEVRON, 2],
  ] as const) {
    const b = house({ type: "church", h: 12, outer: placed(shape, 0, X, Y), front }),
      look = lookOf(b),
      { tops } = churchFrontOf(b, look, 1)!,
      tip = Math.max(...tops.map(([, h]) => h))
    assert.equal(look.roof.form, "skeleton", name)
    for (const [, h] of [tops[0]!, tops.at(-1)!])
      assert.ok(
        h > look.eave && h < look.eave + 1,
        `${name}: a corner ${h - look.eave} m over the eaves`,
      )
    assert.ok(
      tip > look.eave + 0.6 && tip <= look.eave + look.roof.rise + 0.6 + 1e-9,
      `${name}: its tip ${tip - look.eave - look.roof.rise} m over the ridge`,
    )
  }
})

test("a church's front stands on a free end of its nave: not on one another building stands against, nor on a side its street runs by", () => {
  const front = (more: Partial<Building>) => {
    const b = deep({ type: "church", h: 12, ...more }),
      { ay } = churchFrontOf(b, lookOf(b), 1)?.wall ?? {}
    return ay === undefined ? undefined : Math.round(ay - Y)
  }
  assert.equal(front({ front: 0 }), 0)
  assert.equal(front({ front: 1, shared: [0] }), 20)
  assert.ok([0, 20].includes(front({ front: 1 })!))
  assert.equal(front({ front: 1, shared: [0, 2] }), undefined)
  // The west end of a nave that runs east, where its street runs along its side.
  const nave = house({ type: "church", h: 12, front: 0, outer: placed(oblong(24, 12), 0, X, Y) })
  assert.ok(Math.abs(churchFrontOf(nave, lookOf(nave), 1)!.wall.ax - X) < 1e-6)
  // An annex, a sacristy or a chapel, has none.
  const roses = (b: Building) => facesOf(detailsOf(b), PALETTE.windowGlass).length
  assert.ok(roses(deep({ type: "church" })) > 0)
  assert.equal(roses(deep({ type: "church", annexOf: 77 })), 0)
})

test("a bell tower has dark arches on all its walls, the ones other buildings stand against too, clear of its windows", () => {
  const b = house({
      type: "bell-tower",
      h: 24,
      outer: placed(oblong(5, 5), 0, X, Y),
      shared: [1, 2],
    }),
    { eave } = lookOf(b),
    arches = middles(facesOf(detailsOf(b), PALETTE.tunnelDark)),
    on = [
      arches.filter(({ y }) => y < Y),
      arches.filter(({ x }) => x > X + 5),
      arches.filter(({ y }) => y > Y + 5),
      arches.filter(({ x }) => x < X),
    ]
  // Two arches of six faces to a wall.
  assert.deepEqual(
    on.map((faces) => faces.length),
    [12, 12, 12, 12],
  )
  const low = Math.min(
    ...facesOf(detailsOf(b), PALETTE.tunnelDark).flatMap(({ at }) => [at[1]!, at[4]!, at[7]!]),
  )
  assert.ok(low > eave - 4 && low < eave - 3)
  const glass = facesOf(drawn(b).solid, PALETTE.windowGlass)
  assert.ok(glass.length > 0)
  for (const { at } of glass) assert.ok(Math.max(at[1]!, at[4]!, at[7]!) < low)
})

test("a castle's merlons stand all round its walls and its courtyard, over the parapet, and never outside them", () => {
  const court = [[X + 8, Y + 8, X + 8, Y + 12, X + 16, Y + 12, X + 16, Y + 8]],
    castle = (holes?: ReadonlyArray<ReadonlyArray<number>>) =>
      house({
        type: "castle",
        h: 12,
        outer: placed(oblong(24, 20), 0, X, Y),
        ...(holes === undefined ? {} : { holes }),
      }),
    /** The tops of the merlons: the faces looking up at the very top, two to one. */
    merlons = (b: Building) =>
      middles(facesOf(detailsOf(b))).filter(({ h }) => h > topOf(b) + 0.9 - 1e-6).length / 2
  // One to every 2.1 m of wall: 11 and 10 to a side, 4 and 2 to the courtyard's.
  assert.equal(merlons(castle()), 2 * (11 + 10))
  assert.equal(merlons(castle(court)), 2 * (11 + 10) + 2 * (4 + 2))
  for (const { x, y } of middles(facesOf(detailsOf(castle(court))))) {
    assert.ok(x > X - 1e-6 && x < X + 24 + 1e-6 && y > Y - 1e-6 && y < Y + 20 + 1e-6)
    assert.ok(!(x > X + 8.01 && x < X + 15.99 && y > Y + 8.01 && y < Y + 11.99))
  }
})

test("a round tower drawn in walls shorter than a merlon has battlements too, with gaps between them", () => {
  const ring = Array.from({ length: 20 }, (_, k) => [
      X + 2.5 * Math.cos((k * Math.PI) / 10),
      Y + 2.5 * Math.sin((k * Math.PI) / 10),
    ]).flat(),
    b = house({ type: "castle", h: 12, outer: ring }),
    tops = facesOf(detailsOf(b)).filter(({ at, up }) => up > 0.99 && at[1]! > topOf(b) + 0.5)
  // Walls of 0.78 m: a merlon on one in three.
  assert.equal(tops.length / 2, 7)
})

test("a tower house's corbels run round its eaves but along no wall another building stands against", () => {
  const corbels = (shared?: ReadonlyArray<number>) =>
    middles(
      facesOf(
        detailsOf(
          house({ type: "tower-house", h: 13, ...(shared === undefined ? {} : { shared }) }),
        ),
        PALETTE.stoneLight,
      ),
    )
  assert.ok(corbels().some(({ x }) => x > X + 12.3))
  assert.ok(corbels([1]).every(({ x }) => x <= X + 12 + 1e-6))
})

test("a palazzo's cornice runs under its eaves, along a wall another building stands against only where that one ends far lower", () => {
  // A real house by the spawn, and a palazzo 10 m deep against its longest wall.
  const near: Array<Building> = []
  buildingsIn(X - 200, Y - 200, X + 200, Y + 200, (_i, b) => void near.push(b))
  const [n, wall] = near
      .map((b) => [b, wallsOf(b.outer).toSorted((a, c) => c.len - a.len)[0]!] as const)
      .find(([b, w]) => {
        const [x, y] = pointOn(w, w.len / 2, -0.4)
        return near.filter((o) => pointInRing(x, y, o.outer)).length === 1 && b.h > 5
      })!,
    corners = [pointOn(wall, wall.len, 0), pointOn(wall, 0, 0)],
    outer = [...corners, pointOn(wall, 0, 10), pointOn(wall, wall.len, 10)].flat(),
    /** The faces of the cornice of one ending `over` m over that house, on the wall between them. */
    between = (over: number, shared = [0]) => {
      const b = house({ type: "palazzo", z0: n.z0, h: n.h + over, outer, shared }),
        [party] = wallsOf(outer) as [Wall],
        { eave } = lookOf(b)
      return middles(facesOf(detailsOf(b), PALETTE.limestone)).filter(({ x, y, h }) => {
        const out = (x - party.ax) * party.dy - (y - party.ay) * party.dx
        return out > 0.3 && h > eave - 1 && h < eave
      }).length
    }
  assert.ok(between(1, []) > 0, "on a wall of its own")
  assert.equal(between(1), 0)
  assert.ok(between(6) > 0, "over the lower house")
})

test("most borgo houses have one chimney, over the ridge and inside the walls, under a hipped roof over any outline too; an annex and a flat roof have none", () => {
  const caps = (b: Building) => middles(facesOf(detailsOf(b), PALETTE.stoneDark))
  let smoking = 0
  for (let id = 1; id <= 100; id++)
    for (const outer of [oblong(12, 7), oblong(6, 6), L, RHOMBOID, CURVED]) {
      const b = house({ id, type: "borgo", h: 7, outer: placed(outer, 0, X, Y) }),
        tops = caps(b)
      if (tops.length > 0) smoking++
      for (const { x, y, h } of tops)
        assert.ok(pointInRing(x, y, b.outer) && h > topOf(b) + 0.6 && h < topOf(b) + 1)
      // The caps are drawn where `chimneysOf` says, which the smoke rises from.
      const chimneys = chimneysOf(b, lookOf(b))
      for (const { x, y, h } of tops)
        assert.ok(chimneys.some((c) => Math.hypot(x - c.x, y - c.y) < 0.6 && h <= c.top + 1e-6))
      for (const c of chimneys)
        assert.ok(
          tops.some(({ x, y, h }) => Math.hypot(x - c.x, y - c.y) < 0.6 && h > c.top - 1e-6),
        )
      assert.equal(caps({ ...b, annexOf: 1000 }).length, 0)
    }
  assert.ok(smoking > 335 && smoking < 435, `${smoking} of 500`)
  assert.equal(caps(house({ type: "school", h: 9 })).length, 0)
})

test("some borgo doors are arched, every palazzo's is, and no villetta's", () => {
  const arched = (type: Building["type"]) => {
    let count = 0
    for (let id = 1; id <= 100; id++) if (lookOf(house({ id, type })).arched) count++
    return count
  }
  assert.ok(arched("borgo") > 25 && arched("borgo") < 55, `${arched("borgo")} of 100`)
  assert.equal(arched("palazzo"), 100)
  assert.equal(arched("villetta"), 0)
})

test("near the spawn outside stairs climb a storey, off the street's wall, clear of every building and road, and no window shows through them", () => {
  let some = 0
  const near: Array<Building> = []
  buildingsIn(X - 1500, Y - 1500, X + 1500, Y + 1500, (_i, b) => void near.push(b))
  for (const b of near) {
    const look = lookOf(b),
      stairs = look.stairs ? stairsOf(b, look.eave) : undefined
    if (stairs === undefined) continue
    some++
    const wall = wallsOf(b.outer)[stairs.edge]!,
      { count, height } = storeysOf(b, look.eave),
      what = `${b.type} ${b.id}`,
      [s0, s1] = stairs.span
    assert.ok(b.type === "borgo" || b.type === "farmhouse", what)
    assert.ok(stairs.edge !== doorEdge(b) && b.shared?.includes(stairs.edge) !== true, what)
    assert.ok(Math.abs(stairs.landing - look.eave + (count - stairs.storey) * height) < 1e-9, what)
    assert.ok(s0 > 0.1 && s1 < wall.len - 0.1, what)
    const climb = stairs.landing - terrainY(...pointOn(wall, stairs.door, 1))
    assert.ok(climb >= 1.6 && climb <= 3.8, `${what}: ${climb} m`)
    for (let s = s0; s <= s1; s += 0.5) {
      const [x, y] = pointOn(wall, s, 1.1)
      buildingsIn(x, y, x, y, (_i, n) =>
        assert.ok(!pointInRing(x, y, n.outer), `${what}: in ${n.id}`),
      )
      const { ids, items } = placeAt(x, y).vectors.roads
      for (const [n, id] of ids.entries()) {
        const { w: wide, bridge, tunnel } = MAP.roads[id]!,
          { pts } = items[n]!
        if (bridge === true || tunnel === true) continue
        for (let k = 0; k + 3 < pts.length; k += 2)
          assert.ok(
            segD2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!) >= (wide / 2) ** 2,
            `${what}: on road ${id}`,
          )
      }
    }
    // The column under the landing has its ground floor's window behind the stairs.
    const column = columnsOf(b, stairs.edge, wall.len)[stairs.column]!
    assert.ok(hides(stairs, column.s, column.half, stairs.landing - 1.5), what)
    assert.ok(!hides(stairs, column.s, column.half, stairs.landing + 0.1), what)
  }
  assert.ok(some > 10, `${some} stairs`)
})

test("a metato has its wood stacked against a wall that is not its door's", () => {
  const b = house({ type: "metato", h: 4, outer: placed(oblong(5, 4), 0, X, Y), front: 0 }),
    wood = middles(facesOf(detailsOf(b), PALETTE.shutterBrown))
  assert.ok(wood.length > 0 && wood.every(({ y }) => y > Y + 4 - 1e-6))
})
