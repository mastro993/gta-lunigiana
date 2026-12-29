import assert from "node:assert/strict"
import { test } from "node:test"

import { SIGNS } from "../../../sim/map/building-types.ts"
import { type Building, heightAt, MAP } from "../../../sim/map/index.ts"
import { PERSON_HEIGHT } from "../../../sim/tuning.ts"
import { terrainY } from "../../ground.ts"
import { PALETTE } from "../../palette.ts"
import { columnsOf, storeysOf } from "../facades.ts"
import { covers, frontageOf } from "../frontage.ts"
import { lookOf } from "../recipes.ts"
import { builtOver, lanternOver, overRoad, stripOf } from "../room.ts"
import { TRADES } from "../signs.ts"
import { type Wall, wallsOf } from "../walls.ts"
import { drawn, facesOf, house, oblong, placed } from "./shapes.ts"

const { x: SPAWN_X, y: SPAWN_Y } = MAP.spawns.player

/** A front 16 m long at (x, y), and the strip 3 m deep before it. */
const beforeAt = (x: number, y: number) => {
  const [wall] = wallsOf(placed(oblong(16, 10), 0, x, y)) as [Wall]
  return { wall, strip: stripOf(wall, [0, 16], [0.4, 1.1, 1.8, 2.6, 3]) }
}
/** The nearest spot by the spawn, on a grid of 5 m, with no building, road or lantern before such a front. */
const [X, Y] = (() => {
  const spots = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6]
    .flatMap((i, _k, all) => all.map((j) => [SPAWN_X + 5 * i, SPAWN_Y + 5 * j] as const))
    .toSorted(
      (a, b) =>
        Math.hypot(a[0] - SPAWN_X, a[1] - SPAWN_Y) - Math.hypot(b[0] - SPAWN_X, b[1] - SPAWN_Y),
    )
  return spots.find(([x, y]) => {
    const { wall, strip } = beforeAt(x, y)
    return !builtOver(strip) && !overRoad(strip) && !lanternOver(wall, [0, 16], 3)
  })!
})()

/** A house 16 m along its street, its front to the south, three storeys tall. */
const long = (more: Partial<Building> = {}): Building =>
  house({
    type: "palazzina",
    outer: placed(oblong(16, 10), 0, X, Y),
    h: 10,
    front: 0,
    ...more,
  })
/** The corners of `faces`: x east, m out from the front, render y. */
const corners = (faces: ReturnType<typeof facesOf>) =>
  faces.flatMap(({ at }) =>
    [0, 3, 6].map((k) => ({ x: at[k]!, out: Y + at[k + 2]!, h: at[k + 1]! })),
  )
/** What `b` shows of `hex` by day and at night, on its front alone. */
const shown = (b: Building, hex: number) => {
  const { solid, glow } = drawn(b)
  return {
    day: corners(facesOf(solid, hex)).filter(({ out }) => out > 0),
    night: corners(facesOf(glow, hex)).filter(({ out }) => out > 0),
  }
}
const heads = (points: ReadonlyArray<{ readonly h: number }>) => {
  const hs = points.map(({ h }) => h)
  return [Math.min(...hs), Math.max(...hs)] as const
}

test("each trade's sign is a board in its colours over the door, solid by day and lit at night; shops with no trade have none", () => {
  for (const sign of SIGNS) {
    const b = long({ sign }),
      { board } = TRADES[sign],
      frontage = frontageOf(b, lookOf(b))!
    if (sign === "shopfront") {
      assert.equal(board, undefined)
      assert.equal(frontage.board, undefined)
      continue
    }
    const { door } = frontage
    for (const hex of [board!.hex, board!.stripe]) {
      const { day, night } = shown(b, hex)
      assert.ok(day.length > 0 && night.length > 0, `${sign} shows its colours`)
      // The pane stands before the solid it lights.
      const out = (points: typeof day) => Math.max(...points.map((p) => p.out))
      assert.ok(out(night) > out(day.filter((p) => p.out < 0.35)), sign)
    }
    const [low, high] = heads(shown(b, board!.hex).night)
    assert.ok(low > door.head && high < lookOf(b).eave, `${sign}: ${low} to ${high}`)
    const xs = shown(b, board!.hex).night.map(({ x }) => x)
    assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - X - door.s) < 1e-6, sign)
  }
})

test("a pharmacy alone has a green cross, a post office alone a letter box", () => {
  const cross = (b: Building) => {
    const { night } = shown(b, PALETTE.pharmacyGreen),
      [low, high] = night.length === 0 ? [0, 0] : heads(night)
    return high - low
  }
  // As tall as its arms are long; the stripe behind it is lower.
  assert.ok(Math.abs(cross(long({ sign: "pharmacy" })) - 1.4) < 1e-6)
  for (const sign of SIGNS) {
    if (sign !== "pharmacy") assert.equal(cross(long({ sign })), 0, sign)
    const box = shown(long({ sign }), PALETTE.signalRed).day.filter(
      ({ h, out }) => out > 0.35 && h < terrainY(X + 8, Y - 1) + 1.5,
    )
    assert.equal(box.length > 0, sign === "post", sign)
  }
})

test("shop windows take the front's ground storey, lit whole at night; every other opening stays", () => {
  const plain = long(),
    shop = long({ sign: "shopfront" }),
    frontage = frontageOf(shop, lookOf(shop))!,
    { bays, door, wall } = frontage
  assert.ok(bays.length >= 4, `${bays.length} shop windows`)
  for (const [k, { span, foot, head }] of bays.entries()) {
    assert.ok(span[0] > 0.3 && span[1] < wall.len - 0.3)
    assert.ok(span[1] <= door.s - door.half - 0.3 || span[0] >= door.s + door.half + 0.3)
    assert.ok(k === 0 || span[0] > bays[k - 1]!.span[1])
    assert.ok(foot > terrainY(X + span[0], Y - 1) && head > foot + 0.99)
  }
  // Two triangles to a window's pane.
  const panes = (b: Building, high: boolean) =>
    facesOf(drawn(b).glow).filter(({ at }) => at[1]! > bays[0]!.head + 0.5 === high)
  assert.deepEqual(panes(shop, true), panes(plain, true))
  const front = panes(shop, false).filter(({ at }) => Y + at[2]! > 0.01)
  assert.equal(front.length, 2 * bays.length)
  // No column has moved: the lanterns the map build hangs between them stay clear.
  assert.deepEqual(columnsOf(shop, 0, 16), columnsOf(plain, 0, 16))
})

test("no window shows through a shop window, an arch or a board", () => {
  const b = long({ sign: "shop" }),
    frontage = frontageOf(b, lookOf(b))!,
    [bay] = frontage.bays,
    { heights, span } = frontage.board!
  assert.ok(covers(frontage, bay!.span[0], 0.6, bay!.foot + 0.2, bay!.head - 0.2))
  assert.ok(covers(frontage, span[0], 0.6, heights[0] - 1, heights[0] + 0.1))
  assert.ok(!covers(frontage, span[0], 0.6, heights[1] + 0.1, heights[1] + 1.5))
  assert.ok(!covers(frontage, bay!.span[0] - 2, 0.6, bay!.foot, bay!.head))
})

test("a shop out of use keeps its board unlit, its shutters down and no awning", () => {
  for (const sign of SIGNS) {
    const b = long({ sign, disused: true }),
      { glow, solid } = drawn(b)
    assert.equal(glow.position.length, 0, sign)
    const { board } = TRADES[sign]
    if (board !== undefined) assert.ok(facesOf(solid, board.hex).length > 0, sign)
    assert.equal(frontageOf(b, lookOf(b))!.awnings, undefined)
  }
  const { day } = shown(long({ sign: "shopfront", disused: true }), PALETTE.rollerShutter)
  assert.ok(day.length > 0)
})

test("a ruin, a building site and a building with every wall shared show no sign", () => {
  for (const more of [
    { type: "ruin" },
    { type: "construction" },
    { shared: [0, 1, 2, 3], front: undefined },
  ] as const) {
    const { front: _front, ...b } = long({ sign: "bar" }),
      on = { ...b, ...more } as Building
    assert.equal(frontageOf(on, lookOf(on)), undefined)
  }
})

/** Sheds with `sign`, dug ever deeper into the hill, so that their eaves come down the front to the ground. */
const sunk = (sign: "bar" | "pharmacy"): Array<Building> =>
  Array.from({ length: 50 }, (_, k) =>
    long({ sign, type: "shed", h: 2, z0: heightAt(X, Y) - 3 - k / 10 }),
  )

test("under low eaves the board hangs lower and is less tall, but never within 1.9 m of the ground nor over the eaves", () => {
  let [whole, less, none] = [0, 0, 0]
  for (const b of sunk("bar")) {
    const { eave } = lookOf(b),
      board = frontageOf(b, lookOf(b))!.board
    if (board === undefined) {
      none++
      continue
    }
    const [low, high] = board.heights
    if (high - low > 0.99) whole++
    else less++
    assert.ok(high <= eave - 0.19 && high - low >= 0.45 - 1e-9, `${b.z0}: ${low} to ${high}`)
    for (const s of board.span) assert.ok(low - terrainY(X + s, Y - 1) > 1.89, `${b.z0}`)
  }
  assert.ok(whole > 0 && less > 3 && none > 0, `${whole} whole, ${less} less tall, ${none} none`)
})

test("under low eaves a pharmacy's cross shrinks with its board: under the eaves, and no nearer the ground", () => {
  let shrunk = 0
  for (const b of sunk("pharmacy")) {
    const board = frontageOf(b, lookOf(b))!.board
    if (board === undefined) continue
    const [low, high] = heads(shown(b, PALETTE.pharmacyGreen).night)
    if (high - low < 1.39) shrunk++
    assert.ok(high < lookOf(b).eave, `${b.z0}`)
    for (const s of board.span) assert.ok(low - terrainY(X + s, Y - 1) > 1.89, `${b.z0}`)
  }
  assert.ok(shrunk > 3, `${shrunk} shrunk`)
})

test("shop windows leave the storey over the street its windows, however far the ground stands up the wall", () => {
  const z0 = heightAt(X, Y)
  for (let up = 0; up <= 6; up += 0.1) {
    const more = { h: 13, z0: z0 - up },
      shop = long({ ...more, sign: "shopfront" }),
      { shutterHex, eave } = lookOf(shop),
      { door } = frontageOf(shop, lookOf(shop))!,
      { height } = storeysOf(shop, eave),
      // The windows of a storey whose floor lies half a storey over the street, or more.
      upper = (b: Building) =>
        facesOf(drawn(b).solid, shutterHex)
          .filter(({ at }) => Y + at[2]! > 0.01)
          .map(({ at }) => Math.max(at[1]!, at[4]!, at[7]!))
          .filter((head) => head > door.ground + height / 2 + 0.9 + 1.45)
    assert.deepEqual(upper(shop), upper(long(more)), `${up} m up the wall`)
  }
})

test("every awning clears a walker's head and every road, wherever its front stands", () => {
  let [hung, left, under] = [0, 0, 0]
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) {
      const [x, y] = [SPAWN_X + 3 * i, SPAWN_Y + 3 * j],
        b = long({ sign: "bar", outer: placed(oblong(16, 10), 0, x, y), z0: heightAt(x, y) }),
        { bays, wall } = frontageOf(b, lookOf(b))!,
        canvas = facesOf(drawn(b).solid, PALETTE.awningRed)
      for (const { at } of canvas)
        for (const k of [0, 3, 6]) {
          const [px, py] = [at[k]!, -at[k + 2]!]
          assert.ok(at[k + 1]! - terrainY(px, py) > PERSON_HEIGHT, `low at ${px}, ${py}`)
        }
      for (const { span } of bays) {
        const over = (outs: ReadonlyArray<number>) => overRoad(stripOf(wall, span, outs)),
          drawnHere = canvas.some(
            ({ at }) =>
              Math.min(at[0]!, at[3]!, at[6]!) < x + span[0] + 0.01 &&
              Math.max(at[0]!, at[3]!, at[6]!) > x + span[1] - 0.01,
          )
        if (drawnHere) hung++
        else left++
        if (drawnHere) assert.ok(!over([0, 0.55, 1.1]), `over a road at ${x + span[0]}, ${y}`)
        if (over([0, 0.55]) && !over([1.1])) under++
      }
    }
  // Each case is met: level and rising ground, and a road under the canvas alone.
  assert.ok(hung > 100 && left > 100 && under > 0, `${hung} hung, ${left} left out, ${under} under`)
})

test("a town hall has a portico, a balcony over its door and the flag; its annexes have none", () => {
  const b = long({ type: "town-hall", h: 12 }),
    flag = shown(b, PALETTE.flagGreen).day,
    { door, bays, fill } = frontageOf(b, lookOf(b))!
  assert.ok(fill === "arches" && bays.length >= 4)
  assert.ok(facesOf(drawn(b).solid, PALETTE.archDark).length > 0)
  // Green at the wall, white, then red, over a passer-by's head.
  const outs = (hex: number) => Math.max(...shown(b, hex).day.map(({ out }) => out))
  assert.ok(outs(PALETTE.flagGreen) < outs(PALETTE.flagRed) && outs(PALETTE.flagRed) < 2.6)
  assert.ok(heads(flag)[0] > terrainY(X + 8, Y - 1) + 2.3)
  // Its flag gives no light.
  assert.equal(shown(b, PALETTE.flagRed).night.length, 0)
  // The balcony's parapet, 1 m out over the door's head.
  const rail = shown(b, PALETTE.limestone).day.filter(({ out }) => out > 0.9)
  assert.ok(rail.length > 0 && heads(rail)[0] > door.head)
  assert.equal(shown(long({ type: "town-hall", annexOf: 77 }), PALETTE.flagGreen).day.length, 0)
})

test("a barracks has its dark blue board and the flag, a school and a hospital a canopy on posts under theirs", () => {
  const police = long({ type: "police" })
  assert.ok(shown(police, PALETTE.carabinieriBlue).night.length > 0)
  assert.ok(shown(police, PALETTE.flagRed).day.length > 0)
  for (const type of ["school", "hospital"] as const) {
    const b = long({ type }),
      slab = shown(b, PALETTE.canopySlab).day,
      [low, high] = heads(slab)
    assert.ok(Math.max(...slab.map(({ out }) => out)) > 2.5, type)
    // Its posts stand in the ground, and the board hangs over it.
    assert.ok(low < terrainY(X + 8, Y - 2.3), type)
    assert.ok(high <= frontageOf(b, lookOf(b))!.board!.heights[0], type)
    assert.equal(shown(b, PALETTE.flagGreen).day.length, 0)
  }
})

test("no canopy hangs over a road", () => {
  // The street by the spawn, which the front at the spawn stands on.
  assert.ok(overRoad(beforeAt(SPAWN_X, SPAWN_Y).strip))
  const on = { outer: placed(oblong(16, 10), 0, SPAWN_X, SPAWN_Y) }
  assert.ok(facesOf(drawn(long({ type: "school" })).solid, PALETTE.canopySlab).length > 0)
  assert.equal(facesOf(drawn(long({ type: "school", ...on })).solid, PALETTE.canopySlab).length, 0)
})
