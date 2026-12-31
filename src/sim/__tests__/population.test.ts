import assert from "node:assert/strict"
import { test } from "node:test"

import { Keyboard } from "@typeonce/ritmo-browser"
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { midpointOf } from "../edges.ts"
import {
  Animal,
  bindings,
  DEFAULT_START,
  Follows,
  Game,
  KeyboardInput,
  makeRuntime,
  Pedestrian,
  Pose,
  SetClock,
  SetWeather,
  setup,
} from "../index.ts"
import { edgeAt, nodeAt } from "../map/__tests__/graph-at.ts"
import { graph, MAP } from "../map/index.ts"
import { PEOPLED, peopledIndex, residentsAlong, residentsNear } from "../population/density.ts"
import { FEMALE, lookOf } from "../population/looks.ts"
import { PLACES, randomParty } from "../population/parties.ts"
import {
  allowsModel,
  endNode,
  laneOf,
  lanePoint,
  laneSide,
  nextTrafficEdge,
  nextWalkEdge,
  roadOf,
  trafficIndex,
  walkIndex,
  walkSide,
} from "../route.ts"
import type { Age, Look } from "../schema.ts"
import { romeDay } from "../sky/calendar.ts"
import { REGIME_SPECS } from "../sky/regimes.ts"
import { pedestrian, trafficCar } from "../spawning.ts"
import { ANIMALS } from "../systems/populate-animals.ts"
import { PEDESTRIANS, peopleOut, TRAFFIC } from "../systems/populate.ts"
import { start } from "../testing.ts"
import { VIEW_REACH } from "../view.ts"
import { BUSIEST, FINE, FIVIZZANO, GRAGNOLA, ISOLATED, rome, RURAL, share, VINCA } from "./spots.ts"

/** The darker skin tones `lookOf` draws for a few people (looks.ts `DARKER_SKIN`). */
const DARKER_SKIN: ReadonlySet<number> = new Set([0xa8704f, 0x8a5a3c, 0x6b4630, 0x4a2f20])

/** The people out and the free animals, as setup leaves them. */
const Startup = Game.Inspector(
  "Test/Startup",
  {
    queries: {
      people: Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Pedestrian] }),
      animals: Game.Query({
        selection: { pose: Game.Query.read(Pose), animal: Game.Query.read(Animal) },
        without: [Follows],
      }),
    },
  },
  ({ queries }) => ({
    people: queries.people.each().map(({ data }) => data.pose.get()),
    animals: queries.animals
      .each()
      .map(({ data }) => ({ ...data.pose.get(), species: data.animal.get().species })),
  }),
)

const mean = (xs: ReadonlyArray<number>) => xs.reduce((a, b) => a + b, 0) / xs.length

test("looks: sexes, heights, hair and clothes by age, as the people of the Lunigiana villages", () => {
  const random = Random.make(7)
  const draw = (age: Age) => Array.from({ length: 6000 }, () => lookOf(random, age))
  const kids = draw("kid"),
    adults = draw("adult"),
    elders = draw("elder")
  for (const [age, looks] of [
    ["kid", kids],
    ["adult", adults],
    ["elder", elders],
  ] as const) {
    assert.ok(looks.every((l) => l.age === age))
    assert.ok(
      Math.abs(share(looks, (l) => l.female) - FEMALE[age]) < 0.03,
      `${age}: ${share(looks, (l) => l.female)} female`,
    )
    // A dress is the skirt in the shirt's colour.
    assert.ok(looks.filter((l) => l.outfit === "dress").every((l) => l.pants === l.shirt))
  }
  const men = adults.filter((l) => !l.female),
    women = adults.filter((l) => l.female)
  assert.ok(
    Math.abs(mean(men.map((l) => l.height)) - 1.75) < 0.01 &&
      Math.abs(mean(women.map((l) => l.height)) - 1.62) < 0.01,
  )
  assert.ok(
    [...adults, ...elders].every((l) => l.height > 1.35 && l.height < 2.05),
    "grown-ups within ±3 sd",
  )
  assert.ok(
    mean(elders.filter((l) => !l.female).map((l) => l.height)) <
      mean(men.map((l) => l.height)) - 0.03,
    "elders shorter",
  )
  assert.ok(
    kids.every((l) => l.height >= 1 && l.height < 1.45),
    "kids 1.00–1.45 m",
  )
  assert.ok(
    men.every((l) => l.outfit === "trousers" || l.outfit === "shorts") &&
      men.every((l) => l.hairdo === "short" || l.hairdo === "bald"),
  )
  const elderMen = elders.filter((l) => !l.female)
  assert.ok(
    elderMen.every((l) => l.outfit === "trousers"),
    "no shorts on elder men",
  )
  assert.ok(
    Math.abs(share(elderMen, (l) => l.hairdo === "bald") - 0.4) < 0.03 &&
      Math.abs(share(elderMen, (l) => l.hairdo === "cap") - 0.3) < 0.03,
  )
  assert.ok(
    share(
      elders.filter((l) => l.female),
      (l) => l.outfit !== "trousers",
    ) > 0.7,
    "elder women mostly in a skirt or dress",
  )
  assert.ok(share(women, (l) => l.hairdo === "long") > 0.4)
  // Variety: many skins (a few darker), many shirts; elders' hair has greyed.
  const all = [...kids, ...adults, ...elders]
  assert.ok(
    new Set(all.map((l) => l.skin)).size >= 8 && new Set(adults.map((l) => l.shirt)).size >= 10,
  )
  assert.ok(
    new Set(elders.filter((l) => !l.female).map((l) => l.hair)).size === 3,
    "elder men grey, white or salt and pepper",
  )
})

test("parties: kids only ever go out with a grown-up; the people out are about Fivizzano's ages", () => {
  const random = Random.make(3)
  const parties = Array.from({ length: 20000 }, () => randomParty(random))
  const people: Array<Look> = parties.flatMap((p) => [
    p.leader,
    ...p.people.map((f) => f.look),
    ...(p.neighbour === undefined ? [] : [p.neighbour.look]),
  ])
  assert.ok(
    parties.every((p) => p.leader.age !== "kid"),
    "a kid never leads",
  )
  for (const p of parties) {
    const kids = p.people.filter((f) => f.look.age === "kid")
    assert.ok(
      kids.length === 0 ||
        (kids.length === p.people.length && kids.length <= 2 && p.dog === undefined),
      "kids come in families of one or two",
    )
    assert.ok(kids.every((k) => Math.abs(k.side) === PLACES.kid.side && k.back === PLACES.kid.back))
    if (kids.length === 2)
      assert.equal(kids[0]!.side, -kids[1]!.side, "two kids walk one on each side")
    for (const f of p.people.filter((f) => f.look.age !== "kid")) {
      assert.ok(
        Math.abs(f.side) === PLACES.partner.side &&
          f.back === PLACES.partner.back &&
          f.look.age === p.leader.age,
        "a pair walks side by side, of an age",
      )
    }
    if (p.dog !== undefined)
      assert.ok(
        p.dog.look.species === "dog" &&
          Math.abs(p.dog.side) === PLACES.dog.side &&
          p.dog.back === PLACES.dog.back,
      )
  }
  // Fivizzano, 1 January 2025 (ISTAT): 7.7 % under 15, 53.8 % aged 15–64, 38.5 % over 65.
  const mix = {
    kid: share(people, (l) => l.age === "kid"),
    adult: share(people, (l) => l.age === "adult"),
    elder: share(people, (l) => l.age === "elder"),
  }
  assert.ok(
    Math.abs(mix.kid - 0.077) < 0.015 &&
      Math.abs(mix.adult - 0.538) < 0.03 &&
      Math.abs(mix.elder - 0.385) < 0.03,
    JSON.stringify(mix),
  )
  assert.ok(share(parties, (p) => p.dog !== undefined) > 0.08, "dogs on a lead")
})

test("parties: a family shares its origin, and a parent's natural hair runs in its kids", () => {
  const random = Random.make(3)
  const parties = Array.from({ length: 200000 }, () => randomParty(random))
  const darker = (l: Look) => DARKER_SKIN.has(l.skin)
  const families = parties.filter((p) => p.people[0]?.look.age === "kid"),
    pairs = parties.filter(
      (p) => p.people[0]?.look.age === "adult" || p.people[0]?.look.age === "elder",
    )
  assert.ok(
    families.length > 10000 && families.filter((p) => darker(p.leader)).length > 200,
    `${families.length} families`,
  )
  for (const p of families)
    for (const kid of p.people)
      assert.equal(darker(kid.look), darker(p.leader), "a kid has its parent's origin")
  // A pair is mostly of one origin: a darker-skinned leader's partner is too in about nine pairs of ten.
  const led = pairs.filter((p) => darker(p.leader))
  assert.ok(
    led.length > 500 && share(led, (p) => darker(p.people[0]!.look)) > 0.85,
    `${led.length} pairs led by a darker-skinned grown-up`,
  )
  // A kid's hair is its parent's natural shade or one fairer, where the parent's has not greyed and is not dyed.
  const ladder = [0x17161a, 0x2b1d14, 0x4a3222, 0x6e4a2e, 0x9c7a4a, 0xd4a85e]
  const natural = families.filter((p) => ladder.includes(p.leader.hair))
  assert.ok(natural.length > 5000, `${natural.length} families with a parent's natural hair`)
  for (const p of natural)
    for (const kid of p.people) {
      const step = ladder.indexOf(kid.look.hair) - ladder.indexOf(p.leader.hair)
      assert.ok(
        step === 0 || step === 1,
        `kid's hair ${kid.look.hair.toString(16)} by a parent's ${p.leader.hair.toString(16)}`,
      )
    }
  // Kids are still fairer than the grown-ups they walk with, as `KIDS_HAIR` has them.
  const kidsHair = natural.flatMap((p) => p.people.map((k) => ladder.indexOf(k.look.hair)))
  assert.ok(mean(kidsHair) > mean(natural.map((p) => ladder.indexOf(p.leader.hair))) + 0.3)
})

test("density: at the busiest hour as many people are out as live nearby, and nobody on a country road or by a lone house", () => {
  const spots = [
    [-1751, 3360],
    [2273, -2620],
    [-34, -300],
    [-412, 438],
    [1804, 721],
    [RURAL.x, RURAL.y],
  ] as const
  // Gragnola, Vinca, Monzone Alto, Monzone's start, Equi Terme, the SR445.
  assert.deepEqual(
    spots.map(([x, y]) => peopleOut(x, y, romeDay(BUSIEST), FINE)),
    [17, 15, 10, 6, 8, 0],
  )
  assert.ok(residentsNear(ISOLATED.x, ISOLATED.y, 140) > 5, "people live by the isolated lane")
  assert.equal(
    peopledIndex.around(ISOLATED.x, ISOLATED.y, [0, PEDESTRIANS.spawn[1]]).length,
    0,
    "but none of its streets is peopled",
  )
})

test("people by the hour: Fivizzano's centre has next to nobody out at 03:00 on a working day, and its most at 11:00 on a Saturday", () => {
  const { x, y } = FIVIZZANO
  assert.ok(peopleOut(x, y, romeDay(rome(2026, 10, 22, 3)), FINE) <= 2, "03:00 on a Thursday")
  assert.equal(
    peopleOut(x, y, romeDay(rome(2026, 10, 24, 11)), FINE),
    PEDESTRIANS.max,
    "11:00 on a Saturday",
  )
})

test("people by the kind of day: at 09:00 Gragnola has more out on a Saturday than on a working day, and fewest on a holiday, a Saturday one too", () => {
  const at9 = (m: number, d: number) =>
    peopleOut(GRAGNOLA.x, GRAGNOLA.y, romeDay(rome(2026, m, d, 9)), FINE)
  const thursday = at9(10, 22),
    saturday = at9(10, 24),
    sunday = at9(10, 25),
    liberationDaySaturday = at9(4, 25)
  assert.deepEqual([thursday, saturday, sunday, liberationDaySaturday], [12, 14, 10, 10])
})

test("walk choice: walkers keep to the streets people live on, and some still walk out of the village", () => {
  const walks = new Set(graph.walkEdges)
  const anyWay = (node: number, arrived: number, random: Random.Random) => {
    const edge =
      random.pick(graph.edgesAt(node).filter((e) => e !== arrived && walks.has(e))) ?? arrived
    return { edge, forward: graph.edgeA(edge) === node }
  }
  // 200 walkers from the centre, 1.5 km each: the share of the way on peopled streets, and how many end 300 m or more away.
  const stroll = (from: Vec2.Vec2, choose: typeof nextWalkEdge) => {
    const random = Random.make(5)
    let peopled = 0,
      all = 0,
      away = 0
    for (let walker = 0; walker < 200; walker++) {
      let step = { edge: walkIndex.nearest(from.x, from.y), forward: random.next() < 0.5 }
      for (
        let gone = 0;
        gone < 1500;
        step = choose(endNode(step.edge, step.forward), step.edge, random)
      ) {
        const length = graph.edgeLength(step.edge)
        gone += length
        all += length
        if (residentsAlong(step.edge) >= PEOPLED) peopled += length
      }
      if (Vec2.distance(nodeAt(endNode(step.edge, step.forward)), from) > 300) away++
    }
    return { peopled: peopled / all, away: away / 200 }
  }
  for (const centre of [GRAGNOLA, VINCA]) {
    const kept = stroll(centre, nextWalkEdge),
      loose = stroll(centre, anyWay)
    assert.ok(
      kept.peopled > 0.85 && kept.peopled > loose.peopled + 0.2,
      `${centre.x}: ${JSON.stringify({ kept, loose })}`,
    )
  }
  assert.ok(stroll(GRAGNOLA, nextWalkEdge).away > 0.1, "some walk out of Gragnola")
})

test("walk choice: a walker turns back only at a dead end", () => {
  const end = graph.walkEdges
    .map((e) => edgeAt(e))
    .flatMap((e) => [e.a, e.b])
    .find((n) => graph.edgesAt(n).filter((e) => graph.walkEdges.includes(e)).length === 1)!
  const only = graph.edgesAt(end).find((e) => graph.walkEdges.includes(e))
  const step = nextWalkEdge(end, only!, Random.make(1))
  assert.equal(step.edge, only)
  assert.equal(step.forward, graph.edgeA(only!) === end, "back out of the dead end")
})

test("first fill: at the start the village is already peopled, in view as well as out of it, and its cats are out", () => {
  const at = MAP.spawns.player
  const target = peopleOut(at.x, at.y, romeDay(DEFAULT_START), FINE)
  const cats = Math.min(
    ANIMALS.cat.max,
    Math.round(residentsNear(at.x, at.y, ANIMALS.cat.reach) * ANIMALS.cat.perResident),
  )
  // On foot the camera shows about 45 m round the player: they see the share of the people out that lives that near.
  const inView =
    (target * residentsNear(at.x, at.y, 45)) / residentsNear(at.x, at.y, PEDESTRIANS.despawn)
  assert.ok(
    target >= 4 && cats >= 1 && inView >= 1,
    `${target} people out, ${cats} cats, ${inView.toFixed(1)} in view at the start`,
  )
  const seeds = Array.from({ length: 16 }, (_, k) => k + 1)
  let near = 0,
    catsNear = 0
  for (const seed of seeds) {
    const made = makeRuntime({
      seed,
      services: Game.Runtime.services(
        Game.Runtime.service(KeyboardInput, Keyboard.scripted(bindings, [])),
      ),
    })
    assert.ok(made.ok && made.value.tick(setup).ok)
    const { people: all, animals } = made.value.inspect(Startup)
    const d = (p: Vec2.Vec2) => Vec2.distance(p, at)
    assert.ok(
      all.length >= target && all.length <= target + 2,
      `seed ${seed}: ${all.length} people out of a target of ${target}`,
    )
    assert.ok(
      all.every((p) => d(p) >= 4),
      "nobody on top of the player",
    )
    near += all.filter((p) => d(p) < 45).length
    const free = animals.filter((a) => a.species === "cat")
    assert.equal(free.length, cats, `seed ${seed}: cats out`)
    catsNear += free.filter((a) => d(a) < 45).length
  }
  const mean = near / seeds.length
  assert.ok(
    Math.abs(mean - inView) < 1,
    `${mean.toFixed(2)} people within 45 m on average, against ${inView.toFixed(2)}`,
  )
  assert.ok(catsNear > 0, "cats within 45 m")
})

test("first fill at night: at 03:00 on a working day nobody is out at the start, and its cats still are", () => {
  const made = makeRuntime({
    seed: 1,
    start: rome(2026, 10, 22, 3),
    services: Game.Runtime.services(
      Game.Runtime.service(KeyboardInput, Keyboard.scripted(bindings, [])),
    ),
  })
  assert.ok(made.ok && made.value.tick(setup).ok)
  const { people, animals } = made.value.inspect(Startup)
  assert.equal(people.length, 0)
  assert.ok(
    animals.some((a) => a.species === "cat"),
    "cats out",
  )
})

/** A Panda standing at the middle of traffic edge `edge`'s forward lane, routed on along it. */
const pandaOn = (edge: number) => {
  const step = { edge, forward: true },
    lane = laneOf(edge, true),
    side = laneSide(step, "panda")
  return trafficCar(
    "panda",
    0x8b8170,
    { ...lanePoint(lane, lane.length / 2, side), angle: Ops.atan2(lane.dy, lane.dx) },
    0,
    { ...step, side },
    nextTrafficEdge(endNode(edge, true), edge, "panda", Random.make(1)),
  )
}

test("too many traffic: when the target falls, no car goes in view, and those out of view go, the farthest first, down to the target", () => {
  const at = { ...FIVIZZANO, angle: 0 }
  // Traffic edges a Panda fits, their middles 20 m apart or more: `n` of them from `band[0]` to `band[1]` m round the player.
  const edgesIn = (band: readonly [number, number], n: number) => {
    const chosen: Array<number> = []
    for (const e of trafficIndex.around(at.x, at.y, band))
      if (
        allowsModel(e, "panda") &&
        chosen.every((c) => Vec2.distance(midpointOf(c), midpointOf(e)) >= 20)
      )
        chosen.push(e)
    assert.ok(chosen.length >= n, `${chosen.length} edges ${band[0]}–${band[1]} m out`)
    return chosen.slice(0, n)
  }
  const near = edgesIn([20, 70], 5),
    out = edgesIn([110, 300], 15)
  // 03:00 on a Thursday: a target of 1, under the 5 in view; 12:00 on a Sunday: 11, with 6 of those out of view kept.
  for (const [seconds, target] of [
    [rome(2026, 10, 22, 3), 1],
    [rome(2026, 10, 25, 12), 11],
  ] as const) {
    const game = start([], [at, { traffic: [...near, ...out].map(pandaOn) }])
    const staged = game.world().vehicles.filter((v) => v.traffic)
    assert.equal(staged.length, 20)
    game.runtime.send(SetClock, { seconds, rate: 0 })
    game.run(30)
    const left = new Set(
      game
        .world()
        .vehicles.filter((v) => v.traffic)
        .map((v) => v.id),
    )
    const inView = staged.filter((v) => Vec2.distance(v, at) < VIEW_REACH)
    assert.equal(inView.length, 5)
    assert.ok(
      inView.every((v) => left.has(v.id)),
      "none in view goes",
    )
    assert.equal(
      left.size,
      Math.max(Math.min(TRAFFIC.max, target), inView.length),
      `the target ${target}`,
    )
    // The out-of-view cars that stay are the nearest.
    const kept = staged.filter((v) => Vec2.distance(v, at) >= VIEW_REACH && left.has(v.id))
    const gone = staged.filter((v) => !left.has(v.id))
    const farthestKept = Math.max(0, ...kept.map((v) => Vec2.distance(v, at)))
    assert.ok(
      gone.every((v) => Vec2.distance(v, at) > farthestKept),
      "the farthest go first",
    )
  }
})

test("too many people: when the hour's count falls, or a thunderstorm comes, nobody in view goes home, and the parties out of view go, the farthest first, their followers with them", () => {
  const at = { ...GRAGNOLA, angle: 0 }
  const random = Random.make(1)
  const walking = { mood: "walk", until: 1_000_000, fx: 0, fy: 0 } as const
  const edgesIn = (band: readonly [number, number], n: number) => {
    const chosen: Array<number> = []
    for (const e of peopledIndex.around(at.x, at.y, band))
      if (chosen.every((c) => Vec2.distance(midpointOf(c), midpointOf(e)) >= 15)) chosen.push(e)
    assert.ok(chosen.length >= n, `${chosen.length} edges ${band[0]}–${band[1]} m out`)
    return chosen.slice(0, n)
  }
  const partyOn = (edge: number) => {
    const lane = laneOf(edge, true),
      side = walkSide(roadOf(edge)),
      angle = Ops.atan2(lane.dy, lane.dx),
      route = { edge, forward: true, side }
    const place = (s: number) => ({ ...lanePoint(lane, lane.length / 2, side + s), angle })
    const { side: beside, back } = PLACES.partner
    return {
      leader: pedestrian(lookOf(random, "adult"), place(0), route, walking),
      people: [
        {
          draft: pedestrian(lookOf(random, "adult"), place(beside), route, walking),
          side: beside,
          back,
        },
      ],
    }
  }
  const parties = [...edgesIn([20, 70], 2), ...edgesIn([100, 130], 4)].map(partyOn)
  // The busiest hour puts out 17, more than are staged; a thunderstorm keeps 0.6 of them in.
  for (const [seconds, regime, count, kept] of [
    [rome(2026, 10, 22, 3), "clear", 0, 0],
    [rome(2026, 10, 22, 7), "clear", 7, 1],
    [BUSIEST, "storm", 7, 1],
  ] as const) {
    assert.equal(peopleOut(at.x, at.y, romeDay(seconds), REGIME_SPECS[regime]), count)
    const game = start([], [at, { parties }], { alone: true })
    const staged = game.world().peds
    assert.equal(staged.length, 12)
    game.runtime.send(SetClock, { seconds, rate: 0 })
    game.runtime.send(SetWeather, { regime, settle: true })
    game.run(30)
    const left = new Set(game.world().peds.map((p) => p.id))
    const unseen = staged.filter((p) => Vec2.distance(p, at) >= VIEW_REACH)
    assert.equal(unseen.length, 8)
    assert.ok(
      staged.filter((p) => !unseen.includes(p)).every((p) => left.has(p.id)),
      "nobody in view goes",
    )
    const stay = new Set(
      unseen
        .filter((p) => p.leader === undefined)
        .sort((a, b) => Vec2.distance(a, at) - Vec2.distance(b, at))
        .slice(0, kept)
        .map((p) => p.id),
    )
    for (const p of unseen)
      assert.equal(
        left.has(p.id),
        stay.has(p.leader ?? p.id),
        `${p.id} ${Vec2.distance(p, at).toFixed(0)} m out`,
      )
  }
})
