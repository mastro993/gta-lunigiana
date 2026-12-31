import assert from "node:assert/strict"
import { test } from "node:test"

import { Keyboard } from "@typeonce/ritmo-browser"
import { Random, Vec2 } from "@typeonce/ritmo-math"

import { GRAGNOLA, rome } from "../../__tests__/spots.ts"
import {
  bindings,
  Follows,
  Game,
  KeyboardInput,
  makeRuntime,
  Pedestrian,
  Person,
  Pose,
  SetClock,
  SetWeather,
  setup,
} from "../../index.ts"
import { buildingsIn } from "../../map/vectors.ts"
import { noTrains } from "../../rail/testing.ts"
import { distanceToEdge, roadOf, walkIndex, walkSide } from "../../route.ts"
import { romeDay } from "../../sky/calendar.ts"
import { REGIME_SPECS } from "../../sky/regimes.ts"
import { pedestrian } from "../../spawning.ts"
import { FillPeople, peopleOut } from "../../systems/populate.ts"
import { stage, start } from "../../testing.ts"
import { VIEW_REACH } from "../../view.ts"
import { lookOf } from "../looks.ts"
import { facedIn, radiusOf, ring } from "../rings.ts"
import { barsAround, shopsAround, type Venue } from "../venues.ts"

/** The people out: where each stands, what it is doing and about what point, its age, and whether it follows a leader. */
const Out = Game.Inspector(
  "Test/Out",
  {
    queries: {
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          ped: Game.Query.read(Pedestrian),
          person: Game.Query.read(Person),
          follows: Game.Query.optional(Follows),
        },
      }),
    },
  },
  ({ queries }) =>
    queries.people.each().map(({ data }) => ({
      ...data.pose.get(),
      mood: data.ped.get().mood,
      age: data.person.get().age,
      follower: data.follows.present,
    })),
)

/** The middle of the front of each building within `r` m of `at` whose sign `is` holds: where its door is. */
const doors = (at: Vec2.Vec2, r: number, is: (sign: string) => boolean) => {
  const found: Array<Vec2.Vec2> = []
  buildingsIn(at.x - r, at.y - r, at.x + r, at.y + r, (_, b) => {
    if (b.sign === undefined || !is(b.sign) || b.front === undefined) return
    const n = b.outer.length,
      k = 2 * b.front
    found.push({
      x: (b.outer[k]! + b.outer[(k + 2) % n]!) / 2,
      y: (b.outer[k + 1]! + b.outer[(k + 3) % n]!) / 2,
    })
  })
  return found
}

/** Gragnola's first fill at `seconds`, on game seed `seed`: the people setup puts out round the player standing at its centre. */
const fillGragnola = (seconds: number, seed: number) => {
  const made = makeRuntime({
    seed,
    start: seconds,
    services: Game.Runtime.services(
      Game.Runtime.service(KeyboardInput, Keyboard.scripted(bindings, [])),
    ),
  })
  assert.ok(made.ok && made.value.tick(noTrains, setup).ok)
  const runtime = made.value
  assert.ok(runtime.tick(stage({ ...GRAGNOLA, angle: 0 })).ok)
  assert.ok(runtime.tick(Game.Schedule(FillPeople, Game.Schedule.applyDeferred())).ok)
  return runtime.inspect(Out)
}

test("activities: at noon on a working day Gragnola's people run errands at its shops and none stands in a group; at 22:00 they talk in groups at its bars and squares, nobody waits at a shop, and no kid or elder is out", () => {
  const shops = doors(GRAGNOLA, 160, (sign) => sign !== "hotel"),
    bars = doors(GRAGNOLA, 160, (sign) => sign === "bar")
  assert.ok(shops.length >= 5 && bars.length >= 2, `${shops.length} shops, ${bars.length} bars`)
  const squares = walkIndex
    .around(GRAGNOLA.x, GRAGNOLA.y, [0, 160])
    .filter((e) => /^(Piazza|Piazzale|Piazzetta|Largo)\b/.test(roadOf(e).name ?? ""))
  assert.ok(squares.length > 0, "Gragnola has squares")
  const by = (p: Vec2.Vec2, spots: ReadonlyArray<Vec2.Vec2>, reach: number) =>
    spots.some((s) => Vec2.distance(p, s) < reach)
  const onSquare = (p: Vec2.Vec2) =>
    squares.some((e) => distanceToEdge(e, p.x, p.y) < walkSide(roadOf(e)) + 2)
  /** What Gragnola's people do at `seconds`, over 8 seeds: errands at a shop's door, talk at a bar or in a square, and groups. */
  const mix = (seconds: number) => {
    const fills = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => fillGragnola(seconds, seed))
    const people = fills.flat()
    const talking = (p: (typeof people)[number]) => p.mood === "chat"
    // A group: three or more talking within a ring's width of one another (two are neighbours on a doorstep, or friends).
    const grouped = fills.flatMap((fill) =>
      fill.filter(
        (p) =>
          talking(p) && fill.filter((o) => talking(o) && Vec2.distance(o, p) < 1.7).length >= 3,
      ),
    )
    return {
      people,
      errand: people.filter((p) => p.mood === "errand" && by(p, shops, 2.5)),
      waiting: people.filter((p) => p.mood === "errand"),
      evening: people.filter((p) => talking(p) && (by(p, bars, 4) || onSquare(p))),
      atBars: people.filter((p) => talking(p) && by(p, bars, 4)),
      grouped,
    }
  }
  const noon = mix(rome(2026, 10, 22, 12)),
    late = mix(rome(2026, 10, 22, 22))
  const report = JSON.stringify(
    Object.fromEntries(
      Object.entries({ noon, late }).map(([hour, m]) => [
        hour,
        Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.length])),
      ]),
    ),
  )
  const share = (part: ReadonlyArray<unknown>, of: ReadonlyArray<unknown>) =>
    part.length / of.length
  // Noon: people wait at the shops' doors on an errand, and every one who waits is at a door; nobody stands in a group.
  assert.ok(share(noon.errand, noon.people) >= 0.15, `errands at noon: ${report}`)
  assert.equal(noon.errand.length, noon.waiting.length, `waiting away from a shop: ${report}`)
  assert.equal(noon.grouped.length, 0, `groups at noon: ${report}`)
  // 22:00: nobody runs an errand; groups talk at the bars and in the squares; the kids and the elders are in.
  assert.equal(late.waiting.length, 0, `errands at 22:00: ${report}`)
  assert.ok(share(late.evening, late.people) >= 0.3, `evenings out at 22:00: ${report}`)
  assert.ok(late.atBars.length >= 2 && late.grouped.length >= 3, `groups at 22:00: ${report}`)
  assert.ok(
    late.people.every((p) => p.age === "adult"),
    `only adults out at 22:00: ${JSON.stringify(late.people.map((p) => p.age))}`,
  )
})

test("rain: one waiting at a shop's door or talking in a group goes home as the count falls like anyone out, out of view and the farthest first; in view it stays, still waiting or talking", () => {
  const at = { ...GRAGNOLA, angle: 0 }
  const random = Random.make(1)
  const routeBy = (venue: Venue) => ({
    edge: venue.edge,
    forward: true,
    side: walkSide(roadOf(venue.edge)),
  })
  const errand = (shop: Venue) =>
    pedestrian(lookOf(random, "adult"), { x: shop.x, y: shop.y, angle: 0 }, routeBy(shop), {
      mood: "errand",
      until: 1_000_000,
      fx: shop.door.x,
      fy: shop.door.y,
    })
  // Three friends round a bar's spot, facing in pairs as the sim stands them.
  const friends = (bar: Venue) => {
    const spots = ring(bar, 0, 3, radiusOf(3))
    return spots.map((spot, k) => {
      const faced = spots[facedIn(k, 3)]!
      return pedestrian(lookOf(random, "adult"), spot, routeBy(bar), {
        mood: "chat",
        until: 1_000_000,
        fx: faced.x,
        fy: faced.y,
      })
    })
  }
  const apart = (venues: ReadonlyArray<Venue>, from: ReadonlyArray<Venue>) =>
    venues.filter((v) => from.every((o) => Vec2.distance(v, o) > 5))
  const [barNear] = barsAround(at.x, at.y, [20, 60]),
    [barFar] = barsAround(at.x, at.y, [95, 120])
  assert.ok(barNear !== undefined && barFar !== undefined, "a bar in view and one out of it")
  const shopNear = apart(shopsAround(at.x, at.y, [20, 80]), [barNear])[0]!,
    shopsFar = apart(shopsAround(at.x, at.y, [95, 125]), [barFar]).slice(0, 3)
  assert.equal(shopsFar.length, 3)
  const peds = [...friends(barNear), errand(shopNear), ...friends(barFar), ...shopsFar.map(errand)]
  // Thursday 19:00, the shops still open and the bars' evening begun, under a thunderstorm.
  const seconds = rome(2026, 10, 22, 19)
  const count = peopleOut(at.x, at.y, romeDay(seconds), REGIME_SPECS.storm)
  const game = start([], [at, { peds }], { alone: true })
  const staged = game.world().peds
  const seen = staged.filter((p) => Vec2.distance(p, at) < VIEW_REACH)
  assert.ok(
    seen.length === 4 && count >= seen.length && count < staged.length,
    `${count} out under the storm, ${staged.length} staged, ${seen.length} in view`,
  )
  game.runtime.send(SetClock, { seconds, rate: 0 })
  game.runtime.send(SetWeather, { regime: "storm", settle: true })
  game.run(30)
  const left = new Map(game.world().peds.map((p) => [p.id, p]))
  for (const p of seen)
    assert.equal(left.get(p.id)?.mood, p.mood, `${p.id} in view still ${p.mood}`)
  const stay = new Set(
    staged
      .filter((p) => !seen.includes(p))
      .sort((a, b) => Vec2.distance(a, at) - Vec2.distance(b, at))
      .slice(0, count - seen.length)
      .map((p) => p.id),
  )
  for (const p of staged.filter((q) => !seen.includes(q)))
    assert.equal(left.has(p.id), stay.has(p.id), `${p.id} ${Vec2.distance(p, at).toFixed(0)} m out`)
})
