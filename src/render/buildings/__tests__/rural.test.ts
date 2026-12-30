import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing } from "../../../sim/collide.ts"
import { type Building, heightAt, MAP } from "../../../sim/map/index.ts"
import { terrainY, yOf } from "../../ground.ts"
import { PALETTE } from "../../palette.ts"
import { columnsOf, storeysOf } from "../facades.ts"
import { covers, frontageOf } from "../frontage.ts"
import { openFrontOf } from "../open-front.ts"
import { lookOf, topOf } from "../recipes.ts"
import { overRoad } from "../room.ts"
import {
  beforeAt,
  detailsOf,
  drawn,
  facesOf,
  house,
  L,
  oblong,
  openSpot,
  over,
  placed,
  WEDGE,
} from "./shapes.ts"

/** Where a front stands with nothing before it. */
const [X, Y] = openSpot(16, 10)
/** The highest ground 1 m before a front 16 m long there, render y. */
const HIGHEST = Math.max(
  ...Array.from({ length: 33 }, (_, k) => terrainY(X + k / 2, Y - 1)),
  ...Array.from({ length: 33 }, (_, k) => terrainY(X + k / 2, Y)),
)

/** A building 16 m along its street and 10 m deep, its front to the south. */
const long = (more: Partial<Building> = {}): Building =>
  house({ outer: placed(oblong(16, 10), 0, X, Y), z0: heightAt(X, Y), front: 0, ...more })
const farmhouse = (more: Partial<Building> = {}) => long({ type: "farmhouse", h: 9, ...more })
/** A barn whose eaves stand `tall` m over the highest ground before its front. */
const barn = (tall: number, more: Partial<Building> = {}): Building =>
  long({ type: "barn", h: HIGHEST + tall - yOf(heightAt(X, Y)), ...more })
/** The corners of `faces`: x east, m inside the front, render y. */
const corners = (faces: ReturnType<typeof facesOf>) =>
  faces.flatMap(({ at }) =>
    [0, 3, 6].map((k) => ({ x: at[k]!, inside: -at[k + 2]! - Y, h: at[k + 1]! })),
  )

test("a barn tall enough for hay stands open on brick piers under its wall, with no door or window", () => {
  const b = barn(6),
    { eave, wallHex, doorHex } = lookOf(b),
    { piers, head } = openFrontOf(b, eave)!,
    { solid, glow } = drawn(b),
    brick = corners(facesOf(solid, PALETTE.tileWorn)).filter(({ inside }) => inside < 1e-6)
  // Four bays of 4 m: a pier at each corner and three between.
  assert.equal(piers.length, 5)
  assert.ok(piers[0]![0] === 0 && Math.abs(piers[4]![1] - 16) < 1e-9)
  for (const [s0, s1] of piers)
    assert.ok(brick.some(({ x }) => Math.abs(x - X - s0) < 1e-6 || Math.abs(x - X - s1) < 1e-6))
  // The wall over them starts at their heads.
  const front = corners(facesOf(solid, wallHex)).filter(({ inside }) => Math.abs(inside) < 1e-6),
    between = front.filter(({ x }) => x > X + 1 && x < X + 15)
  assert.ok(between.every(({ h }) => h > head - 1e-6))
  assert.equal(facesOf(solid, doorHex).length + facesOf(solid, PALETTE.windowGlass).length, 0)
  assert.equal(glow.position.length, 0)
})

test("a hay barn's bay, its piers and its hay stand inside its walls: nothing reaches out where the game's people walk", () => {
  let stacks = 0
  for (let id = 1; id <= 20; id++) {
    const { solid } = drawn(barn(6, { id })),
      hay = facesOf(solid, PALETTE.grassDry)
    if (hay.length > 0) stacks++
    for (const hex of [PALETTE.tileWorn, PALETTE.archDark, PALETTE.grassDry])
      for (const { x, inside } of corners(facesOf(solid, hex)))
        assert.ok(inside > -1e-6 && inside < 10 && x > X - 1e-6 && x < X + 16 + 1e-6)
  }
  assert.ok(stacks > 15, `hay in ${stacks} of 20`)
})

test("a low barn, for animals, is shut: its windows, and a tiled canopy over its wide door", () => {
  // Its bays would be 3.3 m tall, then 3.5.
  assert.equal(openFrontOf(barn(4), lookOf(barn(4)).eave), undefined)
  assert.ok(openFrontOf(barn(4.2), lookOf(barn(4.2)).eave) !== undefined)
  const { solid } = drawn(barn(4)),
    canopy = corners(facesOf(detailsOf(barn(4)), PALETTE.tileOld))
  assert.ok(facesOf(solid, PALETTE.windowGlass).length > 0)
  assert.ok(canopy.length > 0 && Math.min(...canopy.map(({ inside }) => inside)) < -1)
  for (const { x, h } of canopy) assert.ok(h > terrainY(x, Y - 1) + 2.8 && h < lookOf(barn(4)).eave)
})

test("a tall barn is shut where it has no room to open: an annex, a tenant's, a short front, a bay that would cross another wall", () => {
  const open = (b: Building) => openFrontOf(b, lookOf(b).eave) !== undefined
  assert.ok(open(barn(6)))
  assert.ok(!open(barn(6, { annexOf: 77 })))
  assert.ok(!open(barn(6, { sign: "shop" })))
  assert.ok(!open(barn(6, { outer: placed(oblong(4.5, 10), 0, X, Y) })))
  assert.ok(!open(barn(6, { outer: placed(oblong(16, 3), 0, X, Y) })))
  assert.ok(!open(barn(6, { shared: [0, 1, 2, 3], front: undefined })))
})

test("a works has a metal canopy over each of its doors", () => {
  const b = long({ type: "industrial", h: 8, outer: placed(oblong(18, 12), 0, X, Y) }),
    doors = columnsOf(b, 0, 18),
    slab = facesOf(detailsOf(b), PALETTE.metalRoof)
  assert.equal(doors.length, 2)
  for (const { s } of doors) {
    const height = over(slab, X + s, Y - 1)!
    assert.ok(height > terrainY(X + s, Y - 1) + 4.6 && height < lookOf(b).eave)
  }
  // Between them the wall is bare.
  assert.equal(over(slab, X + 9, Y - 1), undefined)
})

// Regression: the 5 m a front needs for a public building's board kept the canopy off a works' and a cowshed's door too.
test("a works and a cowshed with a front under 5 m have a canopy over their door too", () => {
  const outer = placed(oblong(4.5, 10), 0, X, Y)
  for (const [b, hex] of [
    [long({ type: "industrial", h: 8, outer }), PALETTE.metalRoof],
    [barn(4, { outer }), PALETTE.tileOld],
  ] as const) {
    const [door] = columnsOf(b, 0, 4.5)
    assert.ok(over(facesOf(detailsOf(b), hex), X + door!.s, Y - 1) !== undefined, b.type)
  }
})

test("a works' skylights lie along both slopes of its roof, just over the metal and clear of its ends", () => {
  for (const [outer, strips] of [
    [oblong(40, 10), 2],
    [oblong(40, 20), 4],
    [oblong(5, 5), 0],
    [oblong(40, 5), 0],
  ] as const) {
    const b = long({ type: "industrial", h: 8, outer: placed(outer, 0, X, Y) }),
      { solid } = drawn(b),
      glass = facesOf(solid, PALETTE.greenhouseGlass),
      metal = facesOf(solid, lookOf(b).roofHex)
    assert.equal(glass.length, 2 * strips, outer.join())
    for (const { at, up } of glass) {
      const x = (at[0]! + at[3]! + at[6]!) / 3,
        y = -(at[2]! + at[5]! + at[8]!) / 3,
        off = over(glass, x, y)! - over(metal, x, y)!
      assert.ok(up > 0.9 && off > 0.05 && off < 0.07, `${off} m over the metal`)
      for (const k of [0, 3, 6]) assert.ok(pointInRing(at[k]!, -at[k + 2]!, b.outer))
      assert.ok(Math.max(at[1]!, at[4]!, at[7]!) < topOf(b) + 0.05)
    }
  }
  // Over each wing of an L.
  const wings = long({ type: "industrial", h: 8, outer: placed(L, 0, X, Y) })
  assert.ok(facesOf(drawn(wings).solid, PALETTE.greenhouseGlass).length >= 4)
})

test("a works under one slope, its outline no rectangle, has panes in rows, each whole on its roof and off its courtyard", () => {
  const outer = WEDGE.map((v) => 3 * v),
    court = [[X + 10, Y + 10, X + 10, Y + 16, X + 20, Y + 16, X + 20, Y + 10]],
    b = long({ type: "industrial", h: 8, outer: placed(outer, 0, X, Y), holes: court }),
    { solid } = drawn(b),
    panes = facesOf(solid, PALETTE.greenhouseGlass),
    metal = facesOf(solid, lookOf(b).roofHex)
  assert.equal(lookOf(b).roof.form, "shed")
  assert.ok(panes.length >= 8, `${panes.length / 2} panes`)
  for (const { at } of panes)
    for (const k of [0, 3, 6]) {
      const [x, y] = [at[k]!, -at[k + 2]!]
      assert.ok(pointInRing(x, y, b.outer) && !pointInRing(x, y, court[0]!))
      const off = at[k + 1]! - over(metal, x, y)!
      assert.ok(off > 0.05 && off < 0.07, `${off} m over the metal`)
    }
})

// Regression: only a pane's corners and its middle were looked at, so one crossed a notch or a courtyard that lay between them.
test("no pane crosses a notch in its works' outline, nor a courtyard smaller than itself", () => {
  const wedge = WEDGE.map((v) => 3 * v),
    panesOf = (outer: Array<number>, holes?: Array<Array<number>>) => {
      const b = long({
        type: "industrial",
        h: 8,
        outer: placed(outer, 0, X, Y),
        ...(holes && { holes: holes.map((hole) => placed(hole, 0, X, Y)) }),
      })
      assert.equal(lookOf(b).roof.form, "shed")
      return facesOf(drawn(b).solid, PALETTE.greenhouseGlass)
    },
    whole = panesOf(wedge)
  // A quarter of the way along the first pane, off its middle: 0.4 m wide.
  const { at } = whole[0]!,
    [x, y] = [0.75 * at[0]! + 0.25 * at[6]! - X, -0.75 * at[2]! - 0.25 * at[8]! - Y],
    [x0, x1, y0, y1] = [x - 0.2, x + 0.2, y - 0.2, y + 0.2]
  assert.ok(over(whole, X + x, Y + y) !== undefined)
  const court = panesOf(wedge, [[x0, y0, x0, y1, x1, y1, x1, y0]])
  assert.ok(court.length > 0)
  assert.equal(over(court, X + x, Y + y), undefined)
  // The same, open to the south.
  const notched = panesOf([0, 0, x0, 0, x0, y1, x1, y1, x1, 0, ...wedge.slice(2)])
  assert.ok(notched.length > 0)
  assert.equal(over(notched, X + x, Y + y), undefined)
})

test("a works' canopy hangs over the road its door gives onto, high over any van, and a cowshed's does not", () => {
  const { x, y } = MAP.spawns.player,
    on = { outer: placed(oblong(16, 10), 0, x, y), z0: heightAt(x, y) }
  assert.ok(overRoad(beforeAt(x, y)))
  const slab = (b: Building, hex: number) => facesOf(detailsOf(b), hex).filter(({ up }) => up > 0.9)
  const works = slab(long({ type: "industrial", h: 9, ...on }), PALETTE.metalRoof)
  assert.ok(works.length > 0)
  for (const { at } of works) assert.ok(at[1]! > terrainY(at[0]!, -at[2]!) + 3.5)
  assert.equal(slab(long({ type: "barn", h: 3.6, ...on }), PALETTE.tileOld).length, 0)
})

test("a greenhouse is glass between steel bars over any depth, never a flat roof", () => {
  for (const outer of [oblong(20, 6), oblong(60, 40)]) {
    const b = long({ type: "greenhouse", h: 3, outer: placed(outer, 0, X, Y) }),
      { eave, roof } = lookOf(b),
      bars = facesOf(detailsOf(b), PALETTE.canopyGrey)
    assert.equal(roof.form, "gable")
    assert.ok(bars.some(({ up }) => up > 0.9) && bars.some(({ up }) => Math.abs(up) < 1e-6))
    for (const { at } of bars) assert.ok(Math.max(at[1]!, at[4]!, at[7]!) < eave + roof.rise + 0.1)
  }
})

// Regression: a greenhouse under one slope, its outline no rectangle, had bars on its walls alone.
test("a greenhouse under one slope has bars up it and up its high walls, each on its glass and off its courtyard", () => {
  const court = [X + 10, Y + 10, X + 10, Y + 16, X + 20, Y + 16, X + 20, Y + 10],
    b = long({
      type: "greenhouse",
      h: 3,
      outer: placed(
        WEDGE.map((v) => 3 * v),
        0,
        X,
        Y,
      ),
      holes: [court],
    }),
    { eave, roof } = lookOf(b),
    { solid } = drawn(b),
    glass = facesOf(solid, PALETTE.greenhouseGlass),
    bars = facesOf(solid, PALETTE.canopyGrey),
    onRoof = bars.filter(({ up }) => up > 0.9),
    high = (faces: typeof bars) => Math.max(...faces.flatMap(({ at }) => [at[1]!, at[4]!, at[7]!]))
  assert.equal(roof.form, "shed")
  assert.ok(onRoof.length > 30, `${onRoof.length / 2} bars`)
  for (const { at } of onRoof) {
    const middle = [0, 1, 2].map((k) => (at[k]! + at[k + 3]! + at[k + 6]!) / 3),
      [x, y] = [middle[0]!, -middle[2]!]
    assert.ok(pointInRing(x, y, b.outer) && !pointInRing(x, y, court))
    const off = middle[1]! - over(glass, x, y)!
    assert.ok(off > 0.05 && off < 0.07, `${off} m over the glass`)
  }
  assert.ok(high(bars.filter(({ up }) => Math.abs(up) < 1e-6)) > eave + 0.9 * roof.rise)
})

test("a silo has steel hoops all the way round, up to its eaves", () => {
  const ring = Array.from({ length: 12 }, (_, k) => [
      X + 2 * Math.cos((k * Math.PI) / 6),
      Y + 2 * Math.sin((k * Math.PI) / 6),
    ]).flat(),
    { front: _front, ...b } = long({ type: "silo", h: 10, outer: ring }),
    hoops = facesOf(detailsOf(b), PALETTE.canopyGrey)
  // One to every 2.2 m, two faces on each of its 12 walls.
  assert.equal(hoops.length, 5 * 12 * 2)
  for (const { at } of hoops) assert.ok(Math.max(at[1]!, at[4]!, at[7]!) < lookOf(b).eave)
})

test("some farmhouses have a loggia of arches at an end of their top storey, and no window behind it", () => {
  let [some, left] = [0, 0]
  for (let id = 1; id <= 200; id++) {
    const b = farmhouse({ id }),
      look = lookOf(b),
      { loggia } = frontageOf(b, look) ?? { loggia: [] }
    assert.equal(loggia.length > 0, look.loggia)
    if (loggia.length === 0) continue
    some++
    const { count, height } = storeysOf(b, look.eave),
      floor = look.eave - height,
      frontage = frontageOf(b, look)!
    assert.ok(count > 1 && loggia.length <= 3)
    if (loggia[0]!.span[0] < 1) left++
    else assert.ok(loggia.at(-1)!.span[1] > 15)
    for (const { span, foot, head } of loggia) {
      assert.ok(foot > floor && head < look.eave && span[0] > 0.3 && span[1] < 15.7)
      assert.ok(covers(frontage, (span[0] + span[1]) / 2, 0.4, foot + 0.5, foot + 1.6))
      // The storey under it keeps its windows.
      const portico = frontage.bays.length > 0
      if (!portico) assert.ok(!covers(frontage, span[0], 0.4, floor - 2.1, floor - 1))
    }
  }
  assert.ok(some > 40 && some < 100, `${some} of 200`)
  assert.ok(left > 0.3 * some && left < 0.7 * some, `${left} of ${some} at the first end`)
})

test("a loggia has as many arches as its front has room for, three at most, and leaves the rest of the front its windows", () => {
  const counts = new Set<number>()
  for (let wide = 5; wide < 30; wide += 0.13)
    for (let id = 1; id <= 20; id++) {
      const b = farmhouse({ id, outer: placed(oblong(wide, 10), 0, X, Y) }),
        spans = frontageOf(b, lookOf(b))?.loggia.map(({ span }) => span) ?? []
      if (spans.length === 0) continue
      counts.add(spans.length)
      assert.ok(spans.at(-1)![1] - spans[0]![0] < wide - 2.7, `${wide} m`)
      for (const [s0, s1] of spans) assert.ok(s1 - s0 > 1.39 && s1 - s0 < 2.21, `${wide} m`)
    }
  assert.deepEqual(
    [...counts].toSorted((a, c) => a - c),
    [1, 2, 3],
  )
})

test("a farmhouse of one storey, an annex and one with a tenant have no loggia", () => {
  for (let id = 1; id <= 40; id++)
    for (const more of [{ h: 3.5 }, { annexOf: 77 }, { sign: "hotel" }] as const) {
      const b = farmhouse({ id, ...more })
      assert.equal(frontageOf(b, lookOf(b))?.loggia.length ?? 0, 0, JSON.stringify(more))
    }
})

test("farmhouses differ: some have a portico, a loggia or outside stairs, and most a chimney", () => {
  const looks = Array.from({ length: 200 }, (_, id) => lookOf(farmhouse({ id }))),
    share = (has: (look: (typeof looks)[number]) => boolean) => looks.filter(has).length / 200
  for (const has of [
    share(({ portico }) => portico),
    share(({ loggia }) => loggia),
    share(({ stairs }) => stairs),
  ])
    assert.ok(has > 0.2 && has < 0.6, `${has}`)
  assert.ok(share(({ chimneys }) => chimneys > 0) > 0.6)
})
