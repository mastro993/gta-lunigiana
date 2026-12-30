import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { wayClear } from "../body.ts"
import { MENDS_BEYOND } from "../breaches.ts"
import type { EnclosureKind } from "../map/kinds.ts"
import { Breaches, Game } from "../schema.ts"
import { parkedCar, pedestrian } from "../spawning.ts"
import { inSight } from "../systems/senses.ts"
import { BATTISTI, LOOK, rolling, start, teleport } from "../testing.ts"
import { across, siteOf } from "./enclosures.ts"

const KMH = 1 / 3.6
const SITES: Readonly<Record<EnclosureKind, ReturnType<typeof siteOf>>> = {
  wall: siteOf("wall"),
  fence: siteOf("fence"),
  hedge: siteOf("hedge"),
}
const BreachList = Game.Inspector(
  "Test/BreachList",
  { resources: { breaches: Game.System.readResource(Breaches) } },
  ({ resources }) => resources.breaches.get(),
)

/** A Panda rolling square at the `kind`'s site at `kmh`, 2.2 m short of it, the player well off to its side, run for a second. */
const drive = (kind: EnclosureKind, kmh: number) => {
  const site = SITES[kind],
    aside = across({ ...site, angle: site.angle + Math.PI / 2 }, 30)
  const played = start(
    [],
    [{ ...aside, angle: 0 }, { cars: [rolling("panda", across(site, -4), kmh * KMH, 0)] }],
    { alone: true },
  )
  played.run(60)
  const car = played.world().vehicles[0]!
  /** How far past the enclosure its middle got, m. */
  const past = (car.x - site.x) * Ops.cos(site.angle) + (car.y - site.y) * Ops.sin(site.angle)
  const hits = played.heard.impacts.filter((i) => i.hit === "wall")
  return { ...played, site, car, past, hits, breaches: () => played.runtime.inspect(BreachList) }
}

test("a Panda is stopped by a fence at 18 km/h, a hedge at 8 and a garden wall at 50, and goes through a fence at 24 and a hedge at 13", () => {
  for (const [kind, kmh] of [
    ["fence", 18],
    ["hedge", 8],
    ["wall", 50],
  ] as const) {
    const { past, breaches, hits } = drive(kind, kmh)
    assert.ok(past < 0, `${kind} at ${kmh} km/h: ${past.toFixed(2)} m past it`)
    assert.deepEqual(breaches(), [])
    assert.ok(hits.every((h) => h.broke === undefined))
  }
  for (const [kind, kmh] of [
    ["fence", 24],
    ["hedge", 13],
  ] as const) {
    const { breaches, hits } = drive(kind, kmh)
    assert.equal(breaches().length, 1, `${kind} at ${kmh} km/h`)
    assert.equal(hits[0]?.broke?.kind, kind)
  }
})

test("a break says how fast the car hit and what it lost: at 50 km/h a Panda goes on through a fence at 46, only scuffed", () => {
  const { car, hits, past } = drive("fence", 50)
  const [hit, ...more] = hits
  assert.equal(more.length, 0, "one contact is one hit")
  assert.ok(Math.abs(hit!.speed / KMH - 50) < 1.5, `hit at ${(hit!.speed / KMH).toFixed(1)} km/h`)
  assert.ok(Math.abs((hit!.speed - hit!.broke!.lost) / KMH - 46) < 1.5)
  assert.ok(past > 5, `${past.toFixed(1)} m past the fence`)
  assert.equal(car.damage.amount, 0)
})

test("a breach lets people walk and see through, is kept by a save, and mends once the player is over 400 m off", () => {
  const { site, runtime, run, breaches } = drive("hedge", 40)
  const [a, b] = [across(site, -2), across(site, 2)]
  assert.ok(!wayClear(a, b) && !inSight(a, b), "the hedge on the map stands")
  assert.ok(wayClear(a, b, undefined, breaches()) && inSight(a, b, undefined, breaches()))
  const saved = runtime.snapshot()
  assert.ok(saved.ok)
  const again = start()
  assert.ok(again.runtime.restore(JSON.parse(JSON.stringify(saved.value)) as typeof saved.value).ok)
  assert.deepEqual(again.runtime.inspect(BreachList), breaches())
  for (const [off, left] of [
    [MENDS_BEYOND - 5, 1],
    [MENDS_BEYOND + 5, 0],
  ] as const) {
    assert.ok(runtime.tick(Game.Schedule(teleport({ ...across(site, 0), x: site.x + off }))).ok)
    run(1)
    assert.equal(breaches().length, left, `the player ${off} m off`)
  }
})

test("a car that comes back through a breach off its middle pays for the end it takes with it, unlike one still on the pass that made it", () => {
  const site = SITES.fence
  const middle = { x: site.x - Ops.sin(site.angle), y: site.y + Ops.cos(site.angle), r: 1.4 }
  for (const [since, paid] of [
    [-1000, 1],
    [0, 0],
  ] as const) {
    const old = Game.System(
      `Test/Old${since}`,
      { resources: { breaches: Game.System.writeResource(Breaches) } },
      ({ resources }) => resources.breaches.set([{ ...middle, since }]),
    )
    const { run, heard, runtime } = start(
      [],
      [
        { ...across({ ...site, angle: site.angle + Math.PI / 2 }, 60), angle: 0 },
        { cars: [rolling("panda", across(site, -4), 50 * KMH, 0)] },
      ],
      { alone: true },
    )
    assert.ok(runtime.tick(Game.Schedule(old)).ok)
    run(30)
    assert.equal(
      heard.impacts.filter((i) => i.broke !== undefined).length,
      paid,
      `made at ${since}`,
    )
  }
})

test("a person standing before a fence goes through it with the car that hits them", () => {
  const site = SITES.fence,
    aside = across({ ...site, angle: site.angle + Math.PI / 2 }, 30),
    at = across(site, -0.8)
  const { run, world, heard } = start(
    [],
    [
      { ...aside, angle: 0 },
      {
        cars: [rolling("panda", across(site, -4), 60 * KMH, 0)],
        peds: [
          pedestrian(
            LOOK,
            at,
            { ...BATTISTI, side: 0 },
            { mood: "look", until: 600, fx: at.x, fy: at.y },
          ),
        ],
      },
    ],
    { alone: true },
  )
  run(60)
  const car = world().vehicles[0]!
  assert.ok(heard.impacts.some((i) => i.hit === "person"))
  assert.ok(heard.impacts.some((i) => i.broke?.kind === "fence"))
  assert.ok((car.x - site.x) * Ops.cos(site.angle) + (car.y - site.y) * Ops.sin(site.angle) > 3)
})

test("a breach a car stands in stays open however far the player goes", () => {
  const site = SITES.hedge
  const { runtime, run } = start(
    [],
    [{ ...across(site, -20), angle: 0 }, { cars: [parkedCar("panda", 0xffffff, across(site, 0))] }],
    { alone: true },
  )
  const open = (x: number) =>
    Game.System(
      `Test/Open${x}`,
      { resources: { breaches: Game.System.writeResource(Breaches) } },
      ({ resources }) =>
        resources.breaches.set([
          { x: site.x, y: site.y, r: 1.25, since: 0 },
          { x: site.x + x, y: site.y, r: 1.25, since: 0 },
        ]),
    )
  assert.ok(runtime.tick(Game.Schedule(open(20))).ok)
  const away = { ...across(site, 0), x: site.x + MENDS_BEYOND + 60 }
  assert.ok(runtime.tick(Game.Schedule(teleport(away))).ok)
  run(1)
  assert.deepEqual(runtime.inspect(BreachList), [{ x: site.x, y: site.y, r: 1.25, since: 0 }])
})

test("people see over a garden wall and through a fence, not through a hedge; none of the three lets them walk or strike through", () => {
  for (const [kind, seen] of [
    ["wall", true],
    ["fence", true],
    ["hedge", false],
  ] as const) {
    const [a, b] = [across(SITES[kind], -1), across(SITES[kind], 1)]
    assert.equal(inSight(a, b), seen, kind)
    assert.equal(wayClear(a, b), false, kind)
  }
})
