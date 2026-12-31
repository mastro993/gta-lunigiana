// What the modern homes and the coast carry (issue #164): balconies, roller shutters, garages,
// terraces, the seaside's own recipes and the beach clubs.
import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing, segD2 } from "../../../sim/collide.ts"
import { type Building, heightAt, MAP } from "../../../sim/map/index.ts"
import { placeAt } from "../../../sim/map/tiles.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { terrainY } from "../../ground.ts"
import { PALETTE } from "../../palette.ts"
import { residentAround } from "../../testing.ts"
import { balconiesOf } from "../balconies.ts"
import { clubOf } from "../beach-club.ts"
import { fittingsOf } from "../details.ts"
import { columnsOf, doorEdge, storeysOf } from "../facades.ts"
import { frontageOf } from "../frontage.ts"
import type { Look } from "../materials.ts"
import { lookOf, topOf } from "../recipes.ts"
import { pointOn, wallsOf } from "../walls.ts"
import { CURVED, detailsOf, drawn, facesOf, house, oblong, openSpot, placed } from "./shapes.ts"

const [X, Y] = openSpot(16, 10, true)
/** Ids enough for each choice of a recipe to come up. */
const IDS = Array.from({ length: 60 }, (_, k) => k + 1)

/** A block 16 m along its street, its front to the south, three storeys tall. */
const block = (more: Partial<Building> = {}): Building =>
  house({
    type: "palazzina",
    outer: placed(oblong(16, 10), 0, X, Y),
    z0: heightAt(X, Y),
    h: 10,
    front: 0,
    ...more,
  })
const hung = (b: Building, more: Partial<Look> = {}) => {
  const look = { ...lookOf(b), ...more }
  return balconiesOf(b, look, frontageOf(b, look))
}

/** Whether a road at grade runs over (x, y). */
const onRoad = (x: number, y: number): boolean => {
  const { ids, items } = placeAt(x, y).vectors.roads
  return ids.some((id, n) => {
    const { w, bridge, tunnel } = MAP.roads[id]!,
      { pts } = items[n]!
    if (bridge === true || tunnel === true) return false
    for (let k = 0; k + 3 < pts.length; k += 2)
      if (segD2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!) < (w / 2) ** 2) return true
    return false
  })
}

test("a block's balconies hang one over another on every upper storey, front and back, before its windows; a villetta's one over its door", () => {
  const rail = PALETTE.railingIron,
    b = block(),
    { eave } = lookOf(b),
    { count, height } = storeysOf(b, eave),
    pairs = hung(b, { balconies: { span: 2, gap: 1, back: true, rail } })
  assert.equal(count, 3)
  // Five columns of windows: two balconies of two, on two storeys, on two walls.
  assert.equal(pairs.length, 2 * 2 * 2)
  assert.deepEqual([...new Set(pairs.map((p) => p.edge))], [0, 2])
  for (const { edge, span, storey, floor, wall } of pairs) {
    const behind = columnsOf(b, edge, wall.len).filter(({ s }) => s > span[0] && s < span[1])
    assert.equal(behind.length, 2)
    assert.ok(storey > 0 && Math.abs(floor - eave + (count - storey) * height) < 1e-9)
  }
  const band = hung(b, { balconies: { span: Infinity, rail } })
  assert.equal(band.length, 2)
  assert.ok(band.every(({ span }) => span[1] - span[0] > 14))
  const villetta = block({ type: "villetta", outer: placed(oblong(12, 10), 0, X, Y), h: 6.6 }),
    [only, ...more] = hung(villetta, { balconies: { span: 1, rail } }),
    door = columnsOf(villetta, 0, 12).find((c) => c.door)!
  assert.equal(more.length, 0)
  assert.ok(only!.span[0] < door.s - door.half && only!.span[1] > door.s + door.half)
})

test("no balcony hangs on a wall another building stands against, on an annex or on a single storey", () => {
  const balconies = { span: 2, gap: 1, back: true, rail: 0 } as const
  assert.deepEqual(
    [...new Set(hung(block({ shared: [2] }), { balconies }).map((p) => p.edge))],
    [0],
  )
  // With its street's wall shared the door, and the balconies, go round to the back.
  const { front: _, ...free } = block()
  for (const { edge } of hung({ ...free, shared: [0] }, { balconies })) assert.equal(edge, 2)
  assert.equal(hung(block({ shared: [0, 1, 2, 3] }), { balconies }).length, 0)
  assert.equal(hung(block({ annexOf: 77 }), { balconies }).length, 0)
  assert.equal(hung(block({ h: 3.5 }), { balconies }).length, 0)
  // A real house's longest wall with a block's front before it: none where 0.9 m apart, some where 3 m.
  const near: Array<Building> = []
  buildingsIn(X - 200, Y - 200, X + 200, Y + 200, (_i, b) => void near.push(b))
  const facing = (n: Building, apart: number) => {
      const wall = wallsOf(n.outer).toSorted((a, c) => c.len - a.len)[0]!,
        outer = [
          [wall.len, apart],
          [0, apart],
          [0, apart + 10],
          [wall.len, apart + 10],
        ].flatMap(([s, out]) => pointOn(wall, s!, out!))
      return hung(block({ outer, z0: n.z0 + 2 }), { balconies: { span: 1, rail: 0 } }).length
    },
    apart = near.filter((n) => facing(n, 3) > 0)
  assert.ok(apart.length > 0)
  for (const n of apart) assert.equal(facing(n, 0.9), 0, `before ${n.type} ${n.id}`)
  // A row house between two others, over every id's own choice.
  let some = 0
  for (const id of IDS)
    for (const { edge } of hung(block({ id, type: "row-house", shared: [1, 3], h: 6.8 }))) {
      assert.ok(edge === 0 || edge === 2)
      some++
    }
  assert.ok(some > 0)
})

test("a balcony has a slab and a railing seen from both sides, and its window opens down to its floor", () => {
  const b = block(),
    { rail } = lookOf(b).balconies!,
    { balconies } = fittingsOf(b, lookOf(b)),
    { solid } = drawn(b)
  assert.ok(balconies.length > 0)
  for (const { floor, span } of balconies.filter(({ edge }) => edge === 0)) {
    const front = facesOf(solid, rail).filter(
      ({ at }) =>
        [2, 5, 8].every((k) => Math.abs(at[k]! + Y - 1.1) < 1e-6) &&
        Math.abs(Math.min(at[1]!, at[4]!, at[7]!) - floor) < 1e-6 &&
        Math.abs(Math.min(at[0]!, at[3]!, at[6]!) - X - span[0]) < 1e-6 &&
        Math.abs(Math.max(at[0]!, at[3]!, at[6]!) - X - span[1]) < 1e-6,
    )
    // Two faces out and two in.
    assert.equal(front.length, 4)
    const glass = facesOf(solid, PALETTE.windowGlass).filter(
      ({ at }) => Math.abs(Math.min(at[1]!, at[4]!, at[7]!) - floor - 0.1) < 1e-6,
    )
    assert.ok(glass.length > 0, "a French window")
  }
})

test("some villette have roller shutters and some leaves, in the colours of each", () => {
  let rolled = 0
  for (const id of IDS) {
    const b = house({ id }),
      { rollers, shutterHex } = lookOf(b)
    assert.equal(shutterHex === PALETTE.rollerShutter, rollers)
    // A roller shutter leaves glass under it.
    assert.equal(facesOf(drawn(b).solid, PALETTE.windowGlass).length > 0, rollers)
    if (rollers) rolled++
  }
  assert.ok(rolled > 6 && rolled < 40, `${rolled} of ${IDS.length}`)
})

test("a house by a road may have a garage door beside its own, clear of it and of every window; one off the road, a narrow one or a shop none", () => {
  let some = 0
  const garages = (b: Building) => {
    const frontage = frontageOf(b, { ...lookOf(b), garage: true })
    return frontage?.fill === "garage" ? frontage.bays : []
  }
  for (const type of ["villetta", "row-house", "palazzina"] as const) {
    const b = block({ type }),
      [bay, ...more] = garages(b),
      door = columnsOf(b, 0, 16).find((c) => c.door)!
    assert.ok(bay !== undefined && more.length === 0, type)
    const [s0, s1] = bay.span
    assert.ok(s1 - s0 > 1.89 && s1 - s0 < 2.51 && bay.head - bay.foot > 2.19)
    assert.ok(s0 > 0.3 && s1 < 15.7 && (s1 < door.s - door.half || s0 > door.s + door.half))
    const { front: _, ...off } = b
    assert.equal(garages(off).length, 0)
    assert.equal(garages(block({ type, sign: "bar" })).length, 0)
    assert.equal(garages(block({ type, outer: placed(oblong(4.5, 10), 0, X, Y) })).length, 0)
    for (const id of IDS) {
      const { solid } = drawn(block({ type, id })),
        doors = facesOf(solid, PALETTE.garageDoor)
      if (doors.length > 0) some++
      const xs = doors.flatMap(({ at }) => [at[0]!, at[3]!, at[6]!]),
        head = Math.max(...doors.flatMap(({ at }) => [at[1]!, at[4]!, at[7]!]))
      for (const hex of [PALETTE.windowGlass, lookOf(block({ type, id })).shutterHex])
        for (const { at } of doors.length === 0 ? [] : facesOf(solid, hex)) {
          const x = (at[0]! + at[3]! + at[6]!) / 3,
            low = Math.min(at[1]!, at[4]!, at[7]!)
          const onFront = at[2]! + Y > 0.01
          assert.ok(
            !onFront || low >= head || x < Math.min(...xs) || x > Math.max(...xs),
            `${type} ${id}: a window in the garage's door`,
          )
        }
    }
  }
  assert.ok(some > 0)
})

test("a flat roof's terrace is paved, railed off but on a shared wall, and shaded where it has room; a pitched roof has none", () => {
  const terraces = IDS.map((id) => block({ id, type: "condominio", shared: [1] })).filter(
    (b) => lookOf(b).terrace,
  )
  assert.ok(terraces.length > 0)
  for (const b of terraces) {
    const { roof, eave } = lookOf(b)
    assert.equal(roof.form, "flat")
    const iron = facesOf(detailsOf(b), PALETTE.railingIron).map(({ at }) => at),
      rails = iron.filter((at) => Math.max(at[1]!, at[4]!, at[7]!) > topOf(b) + 0.4)
    const on = (at: ReadonlyArray<number>, x: number) =>
      [0, 3, 6].every((k) => Math.abs(at[k]! - x) < 1e-6)
    assert.ok(rails.some((at) => on(at, X)))
    assert.ok(!rails.some((at) => on(at, X + 16)))
    const cloth = facesOf(detailsOf(b)).filter(
      ({ up, at }) => up > 0.99 && at[1]! > eave + 2.2 && at[1]! < eave + 2.5,
    )
    assert.equal(cloth.length, 2)
    for (const { at } of cloth)
      for (const k of [0, 3, 6]) assert.ok(pointInRing(at[k]!, -at[k + 2]!, b.outer))
  }
  for (const id of IDS) {
    const { terrace, roof } = lookOf(house({ id }))
    assert.ok(!terrace || roof.form === "flat")
  }
})

test("a villetta no rectangle or wings fit keeps the terrace its flat roof would have, else it is hipped all round", () => {
  const looks = IDS.map((id) =>
    lookOf(house({ id, outer: placed(CURVED, 0, X, Y), z0: heightAt(X, Y) })),
  )
  const terraced = looks.filter(({ terrace }) => terrace).length
  // A villetta's recipe lays a terrace on 60% of its flat roofs.
  assert.ok(terraced > 0.4 * IDS.length && terraced < 0.8 * IDS.length, `${terraced} terraces`)
  for (const { roof, terrace } of looks) assert.equal(roof.form, terrace ? "flat" : "skeleton")
})

/** The seafront of Marina di Carrara, its clubs and the villette behind it. */
const SEAFRONT = { x: -8450, y: -13150 }
const bySea = (type: Building["type"], reach: number): Array<Building> => {
  const { x, y } = SEAFRONT,
    found: Array<Building> = []
  residentAround([SEAFRONT], reach + 100)
  buildingsIn(x - reach, y - reach, x + reach, y + reach, (_i, b) => {
    if (b.type === type) found.push(b)
  })
  return found
}

test("a villetta by the sea takes the coast's look, one inland its own", () => {
  const coast = bySea("villetta", 500)
  assert.ok(coast.length > 5, `${coast.length} villette`)
  const share = (all: ReadonlyArray<Building>) =>
      all.filter((b) => lookOf(b).shutterHex === PALETTE.awningBlue).length,
    inland = IDS.map((id) => house({ id }))
  // The same houses, moved to the sea.
  const moved = inland.map((b) => ({ ...b, outer: coast[0]!.outer }))
  assert.equal(share(inland), 0)
  assert.ok(share(moved) > 10)
  assert.ok(moved.some((b) => lookOf(b).roof.form === "flat"))
  assert.ok(share(coast) > 0)
})

test("a beach club has a veranda on its side to the sea and cabins on the others, with no window among them", () => {
  const clubs = bySea("beach-club", 400)
  assert.ok(clubs.length > 20, `${clubs.length} clubs`)
  let verandas = 0,
    cabins = 0
  for (const b of clubs) {
    const club = clubOf(b),
      walls = wallsOf(b.outer),
      what = `club ${b.id}`
    if (club.veranda !== undefined) {
      const { dx, dy } = walls[club.veranda]!
      verandas++
      // Marina di Carrara's sea lies to the south-west.
      assert.ok(-dy + dx > 0, `${what}: its veranda looks inland`)
      assert.ok(!club.cabins.includes(club.veranda))
    }
    assert.ok(!club.cabins.includes(doorEdge(b)))
    const glass = facesOf(drawn(b).solid, PALETTE.windowGlass)
    for (const k of club.cabins) {
      cabins++
      assert.ok(b.shared?.includes(k) !== true)
      const [x, y] = pointOn(walls[k]!, walls[k]!.len / 2, 0),
        { dx, dy, len } = walls[k]!
      for (const { at } of glass) {
        const px = (at[0]! + at[3]! + at[6]!) / 3 - x,
          py = -(at[2]! + at[5]! + at[8]!) / 3 - y,
          out = px * dy - py * dx
        assert.ok(Math.abs(out - 0.05) > 0.01 || Math.abs(px * dx + py * dy) > len / 2, what)
      }
    }
  }
  assert.ok(verandas > clubs.length / 3, `${verandas} verandas on ${clubs.length} clubs`)
  assert.ok(cabins > clubs.length / 2, `${cabins} walls of cabins on ${clubs.length} clubs`)
})

test("near the spawn no balcony hangs at a walker's head, over a road, in another building or before a sign's board", () => {
  const near: Array<Building> = []
  buildingsIn(X - 1000, Y - 1000, X + 1000, Y + 1000, (_i, b) => {
    if (["villetta", "row-house", "palazzina", "condominio"].includes(b.type)) near.push(b)
  })
  let some = 0
  for (const b of near) {
    const { frontage, balconies } = fittingsOf(b, lookOf(b)),
      what = `${b.type} ${b.id}`
    for (const { edge, wall, span, floor } of balconies) {
      some++
      for (let s = span[0]; s <= span[1]; s += 0.5) {
        const [x, y] = pointOn(wall, s, 1.1)
        assert.ok(floor - 0.25 > terrainY(x, y) + 2, what)
        buildingsIn(x, y, x, y, (_i, n) => assert.ok(!pointInRing(x, y, n.outer), what))
        assert.ok(!onRoad(x, y), `${what}: over a road`)
      }
      const board = frontage?.edge === edge ? frontage.board : undefined
      assert.ok(
        board === undefined ||
          floor - 0.25 >= board.heights[1] ||
          span[1] <= board.span[0] ||
          span[0] >= board.span[1],
        `${what}: before its board`,
      )
    }
  }
  assert.ok(some > 50, `${some} balconies`)
  // A board over the door of a low block hangs where the first floor's balcony would.
  const balconies = { span: 1, rail: 0 } as const,
    storeys = (more: Partial<Building>) => hung(block(more), { balconies }).map((p) => p.storey)
  for (let dug = -2; dug <= 2; dug += 0.1) {
    const more = { z0: block().z0 - dug, h: 9.5 }
    if (storeys(more).length === 2 && storeys({ ...more, sign: "bar" }).length === 1) return
  }
  assert.fail("no board takes a balcony's place")
})
