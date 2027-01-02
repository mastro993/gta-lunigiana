import assert from "node:assert/strict"
import { test } from "node:test"

import { Random } from "@typeonce/ritmo-math"
import { Box3, BufferGeometry, Mesh, Vector3 } from "three"

import { FIRST_GUNS } from "../../sim/carried.ts"
import type { AimingValue, AnimalValue, Look } from "../../sim/index.ts"
import { atGrade } from "../../sim/map/ground.ts"
import { MAP } from "../../sim/map/index.ts"
import { lookOf } from "../../sim/population/looks.ts"
import { LOOK } from "../../sim/testing.ts"
import { AnimalNode, frameAnimal, markings } from "../animals.ts"
import { poolRadius, SPREAD } from "../blood.ts"
import { solidMaterial } from "../geometry.ts"
import { drawnY, groundY, zOf } from "../ground.ts"
import { armedWith, GunInHand, gunIn, raisedNow, slungOn } from "../gun-in-hand.ts"
import { type Doing, framePerson, PersonNode } from "../people.ts"
import { longSleeves, PERSON_FRAMES } from "../person-figure.ts"
import { shownProxy, vectorsAround } from "../testing.ts"

const bounds = (geometry: BufferGeometry): Box3 => {
  geometry.computeBoundingBox()
  return geometry.boundingBox!
}
const KID: Look = {
  ...LOOK,
  age: "kid",
  female: true,
  outfit: "dress",
  hairdo: "long",
  height: 1.2,
}
const NONNO: Look = { ...LOOK, age: "elder", outfit: "trousers", hairdo: "cap", height: 1.7 }
const NONNA: Look = {
  ...LOOK,
  age: "elder",
  female: true,
  outfit: "skirt",
  hairdo: "bun",
  height: 1.58,
}
/** Gragnola's centre: a village street, where the sim spawns people. */
const GRAGNOLA = { x: -1751, y: 3360 }

test("a person stands on the ground in every frame, as tall as its look (the hair or cap a few cm over)", () => {
  for (const look of [
    LOOK,
    KID,
    NONNO,
    NONNA,
    { ...LOOK, hairdo: "bald" as const, outfit: "shorts" as const },
  ]) {
    const node = new PersonNode(look, solidMaterial)
    for (const frame of PERSON_FRAMES) {
      const box = bounds(node.frames.get(frame))
      assert.ok(
        Math.abs(box.min.y) < 1e-6,
        `${look.age} ${frame}: the lowest foot on the ground, not ${box.min.y}`,
      )
      if (frame === "stand")
        assert.ok(
          box.max.y > look.height - 0.08 && box.max.y < look.height + 0.08,
          `${look.age}: ${box.max.y} m tall`,
        )
    }
  }
})

/** How many geometries `work` makes: three gives each the next `id`. */
const geometriesMade = (work: () => void): number => {
  const before = new BufferGeometry().id
  work()
  return new BufferGeometry().id - before - 1
}

// Regression: every person who appeared had all nine frames built at once, 1.2 ms and 198 KB, though most show a few.
test("a frame is made when it is first shown, and freeing a figure makes none", () => {
  const cow: AnimalValue = { species: "cow", coat: 0xf2f0ea, patch: 0x1c1c1c, size: 1 }
  for (const [who, make] of [
    ["a person", () => new PersonNode(LOOK, solidMaterial, 3)],
    ["a cow", () => new AnimalNode(cow, solidMaterial, 3)],
  ] as const) {
    let node: PersonNode | AnimalNode = make()
    assert.equal(
      geometriesMade(() => (node = make())),
      2,
      `${who}: the standing frame and the pool`,
    )
    const shows = (speed: number, at: number) => {
      node.speed = speed
      node.walked = at
      return geometriesMade(() => node.pose())
    }
    assert.equal(shows(0, 0), 0, `${who}: standing, nothing more`)
    assert.equal(shows(1.4, 0), 1, `${who}: the first step it takes`)
    assert.equal(shows(1.4, 0.01), 0, `${who}: the same step again`)
    assert.equal(
      geometriesMade(() => node.dispose()),
      0,
      `${who}: freed`,
    )
  }
})

test("a figure's frames are the same bytes whatever order they are first shown in", () => {
  const bytes = (geometry: BufferGeometry) => {
    assert.equal(geometry.index, null, "no index")
    return ["position", "normal", "color"].map((name) => geometry.getAttribute(name).array)
  }
  const same = <Frame extends string>(
    names: ReadonlyArray<Frame>,
    make: () => { readonly frames: { get: (frame: Frame) => BufferGeometry } },
    what: string,
  ) => {
    const forward = make(),
      backward = make(),
      want = new Map(names.map((name) => [name, bytes(forward.frames.get(name))]))
    for (const name of names.toReversed()) {
      assert.deepEqual(bytes(backward.frames.get(name)), want.get(name), `${what} ${name}`)
      assert.deepEqual(bytes(make().frames.get(name)), want.get(name), `${what} ${name} alone`)
    }
  }
  const random = Random.make(5)
  for (const age of ["kid", "adult", "elder"] as const)
    for (let k = 0; k < 4; k++) {
      const look = lookOf(random, age)
      same(PERSON_FRAMES, () => new PersonNode(look, solidMaterial, k), `${age} ${k}`)
    }
  // A cow's patches are drawn from its seed: every frame has them in the same places.
  for (const species of ["dog", "cat", "cow", "pig"] as const)
    same(
      ["stand", "step1", "step2"] as const,
      () =>
        new AnimalNode({ species, coat: 0xf2f0ea, patch: 0x1c1c1c, size: 1.1 }, solidMaterial, 9),
      species,
    )
})

test("a kid is narrower than an adult; an elder stoops", () => {
  const shoulders = (look: Look) => {
    const node = new PersonNode(look, solidMaterial),
      box = bounds(node.frames.get("stand"))
    return { width: box.max.z - box.min.z, front: box.max.x }
  }
  assert.ok(shoulders(KID).width < shoulders(LOOK).width, "a kid is narrower")
  assert.ok(
    shoulders(NONNO).front > shoulders({ ...NONNO, age: "adult" }).front + 0.05,
    "an elder's head and shoulders lean forward",
  )
})

test("frame choice: shock holds the head, chat gestures by turns, flight and speed run, walking steps by distance, swimmers stroke", () => {
  const doing = (over: Partial<Doing>): Doing => ({
    mood: "walk",
    lying: false,
    speed: 1.4,
    walked: 0,
    clock: 0,
    phase: 0,
    height: 1.75,
    swimming: false,
    ...over,
  })
  const strokes = [0, 0.6, 1.3, 1.9, 2.6].map((clock) =>
    framePerson(doing({ swimming: true, mood: "flee", speed: 0, clock })),
  )
  assert.deepEqual(
    [...new Set(strokes)].sort(),
    ["swim1", "swim2"],
    "a swimmer strokes, whatever its mood",
  )
  assert.equal(framePerson(doing({ swimming: true, lying: true })), "stand", "the dead float lying")
  assert.equal(framePerson(doing({ mood: "shock", speed: 0 })), "shock")
  assert.equal(framePerson(doing({ mood: "look", speed: 0 })), "stand")
  const talk = [0, 0.5, 1.2, 1.7, 2.3, 2.9].map((clock) =>
    framePerson(doing({ mood: "chat", speed: 0, clock })),
  )
  assert.deepEqual(
    [...new Set(talk)].sort(),
    ["stand", "talk"],
    "a talker stands and gestures by turns",
  )
  assert.notDeepEqual(
    [0, 1.2, 2.3].map((clock) => framePerson(doing({ mood: "chat", speed: 0, clock }))),
    [0, 1.2, 2.3].map((clock) => framePerson(doing({ mood: "chat", speed: 0, clock, phase: 0.5 }))),
    "two talkers' phases differ",
  )
  const run = [0, 0.8, 1.6, 2.4].map((walked) =>
    framePerson(doing({ mood: "flee", speed: 4, walked })),
  )
  assert.ok(
    run.every((f) => f === "run1" || f === "run2") && new Set(run).size === 2,
    `a flight runs: ${run}`,
  )
  assert.equal(
    framePerson(doing({ mood: "walk", speed: 3, walked: 0 })),
    "run1",
    "a follower catching up runs",
  )
  const walk = [0, 0.2, 0.4, 0.55, 0.75, 0.95, 1.15, 1.3].map((walked) =>
    framePerson(doing({ walked })),
  )
  assert.deepEqual([...new Set(walk)].sort(), ["stand", "walk1", "walk2"])
  assert.equal(
    framePerson(doing({ lying: true, mood: "flee", speed: 3 })),
    "stand",
    "the down and dead lie on the standing frame",
  )
  assert.ok(
    ["struggle1", "struggle2"].includes(
      framePerson(doing({ dragged: true, mood: "flee", clock: 0.4 })),
    ),
    "a living held body struggles",
  )
  assert.notEqual(
    framePerson(doing({ dragged: true, lying: true, dead: false, clock: 0.4 })),
    "stand",
    "an alive body on the ground struggles",
  )
  assert.equal(
    framePerson(doing({ dragged: true, lying: true, dead: true })),
    "stand",
    "a dead dragged body stays limp",
  )
  assert.equal(framePerson(doing({ dragging: true, walked: 0 })), "drag1")
  assert.equal(framePerson(doing({ gesture: "angry" })), "angry")
  assert.equal(framePerson(doing({ gesture: "confused" })), "confused")
  assert.equal(frameAnimal(false, 1, 0, 0.3), "step1")
  assert.equal(frameAnimal(false, 0, 0.5, 0.3), "stand")
  assert.equal(frameAnimal(true, 3, 0, 0.3), "stand")
})

test("a blood pool grows as √t to its full size over SPREAD seconds and lies just over the ground under the body", () => {
  assert.equal(poolRadius(0, 0.8), 0)
  assert.ok(
    Math.abs(poolRadius(SPREAD / 4, 0.8) - 0.4) < 1e-9,
    "a quarter of the time: half the radius",
  )
  assert.equal(poolRadius(SPREAD, 0.8), 0.8)
  assert.equal(poolRadius(60, 0.8), 0.8)

  const node = new PersonNode(LOOK, solidMaterial, 7)
  node.place(GRAGNOLA.x, GRAGNOLA.y, 0.7, atGrade(GRAGNOLA.x, GRAGNOLA.y))
  node.lie(false, false)
  assert.equal(node.pool.visible, false, "the living do not bleed")
  node.lie(true, false)
  assert.equal(node.pool.visible, false, "nor the knocked down")
  node.lie(false, true)
  assert.equal(node.pool.visible, true)
  const reach = (seconds: number) => {
    node.bleed(seconds)
    node.updateMatrixWorld(true)
    const p = node.pool.geometry.getAttribute("position"),
      centre = node.pool.localToWorld(new Vector3().fromBufferAttribute(p, 0))
    let far = 0
    for (let i = 1; i < p.count; i++) {
      const corner = node.pool.localToWorld(new Vector3().fromBufferAttribute(p, i))
      far = Math.max(far, Math.hypot(corner.x - centre.x, corner.z - centre.z))
      const over = corner.y - drawnY(corner.x, -corner.z, node.position.y)
      assert.ok(over > 0.04 && over < 0.06, `a corner ${over} m over the ground`)
    }
    return far
  }
  const early = reach(SPREAD / 4),
    full = reach(SPREAD)
  assert.ok(early > 0.3 && early <= 0.4 + 1e-6, `${early} m after ${SPREAD / 4} s`)
  assert.ok(full > 0.6 && full <= 0.8 + 1e-6, `${full} m when full`)
})

/** The roads of the tiles within 2 km of the player's start (by Monzone station), in the map's order. */
const ROADS = vectorsAround([MAP.spawns.player], 2000).roads.items

/** Where each corner of a dead body's full-grown pool lies, in world space, the body at map (x, y) facing `angle` with its footing `footing` (m a.s.l.). */
const poolCorners = (x: number, y: number, angle: number, footing: number) => {
  const node = new PersonNode(LOOK, solidMaterial, 5)
  node.place(x, y, angle, footing)
  node.lie(false, true)
  node.bleed(SPREAD)
  node.updateMatrixWorld(true)
  const p = node.pool.geometry.getAttribute("position")
  return {
    node,
    corners: Array.from({ length: p.count - 1 }, (_, i) =>
      node.pool.localToWorld(new Vector3().fromBufferAttribute(p, i + 1)),
    ),
  }
}

// Regression: corners past a deck's edge were draped on the ground below it, so the pool hung a red spike 2–16 m off the bridge.
test("a blood pool by a bridge deck's edge lies flat on the deck, and one on a steep road still follows the road", () => {
  let checked = false
  for (const road of ROADS) {
    if (road.bridge !== true) continue
    const [ax, ay, bx, by] = road.pts as [number, number, number, number]
    const len = Math.hypot(bx - ax, by - ay),
      ux = (bx - ax) / len,
      uy = (by - ay) / len
    if (len < 6) continue
    // A body 0.3 m inside the deck's left edge at its first segment's middle, lying along the road; the ground 2 m past the
    // edge is at least 2 m under the deck.
    const off = road.w / 2 - 0.3,
      x = (ax + bx) / 2 - uy * off,
      y = (ay + by) / 2 + ux * off
    const deck = groundY(x, y)
    if (groundY(x - uy * 2.3, y + ux * 2.3, deck) > deck - 2) continue
    const { node, corners } = poolCorners(x, y, Math.atan2(uy, ux), zOf(deck))
    if (Math.abs(node.position.y - deck) > 0.05) continue
    for (const c of corners)
      assert.ok(
        Math.abs(c.y - deck) < 0.5,
        `bridge ${road.id}: a corner ${c.y - deck} m off the deck`,
      )
    checked = true
    break
  }
  assert.ok(checked, "a bridge high over the ground")

  // The first at-grade road climbing at over 20 % for 6 m or more: the pool drapes over its slope.
  const steep = ROADS.flatMap((road) =>
    road.bridge === true || road.tunnel === true
      ? []
      : road.z.slice(1).flatMap((z1, k) => {
          const [ax, ay, bx, by] = road.pts.slice(2 * k, 2 * k + 4) as [
              number,
              number,
              number,
              number,
            ],
            len = Math.hypot(bx - ax, by - ay)
          const grade = (z1 - road.z[k]!) / len
          return len > 6 && grade > 0.2
            ? [{ x: (ax + bx) / 2, y: (ay + by) / 2, angle: Math.atan2(by - ay, bx - ax), grade }]
            : []
        }),
  )[0]!
  const { node, corners } = poolCorners(steep.x, steep.y, steep.angle, atGrade(steep.x, steep.y))
  for (const c of corners) {
    const over = c.y - drawnY(c.x, -c.z, node.position.y)
    assert.ok(over > 0.04 && over < 0.06, `on the steep road a corner ${over} m over the ground`)
  }
  // The corners climb along the road about as steeply as the road (a least-squares slope): the
  // pool's full size spans too little of a 20 % road for its rise alone to tell.
  const along = corners.map(
    (c) => (c.x - steep.x) * Math.cos(steep.angle) + (-c.z - steep.y) * Math.sin(steep.angle),
  )
  const mean = (v: ReadonlyArray<number>) => v.reduce((a, b) => a + b, 0) / v.length
  const ma = mean(along),
    my = mean(corners.map((c) => c.y))
  const slope =
    mean(corners.map((c, i) => (along[i]! - ma) * (c.y - my))) /
    mean(along.map((a) => (a - ma) ** 2))
  assert.ok(
    slope > steep.grade * 0.75,
    `the pool slopes with the road: ${slope} along a road climbing ${steep.grade}`,
  )
})

test("a dead body lies flat on the ground, a person on its face along its heading, an animal on its side", () => {
  const flat = (node: PersonNode | AnimalNode) => {
    node.lie(false, true)
    node.updateMatrixWorld(true)
    return new Box3().setFromObject(node.body)
  }
  const person = flat(new PersonNode(LOOK, solidMaterial))
  assert.ok(
    Math.abs(person.min.y) < 1e-6 && person.max.y < 0.6,
    `a person lies ${person.min.y}…${person.max.y} m`,
  )
  assert.ok(person.max.x > LOOK.height - 0.1, "head forward, along the heading")
  const cow = flat(
    new AnimalNode({ species: "cow", coat: 0xf2f0ea, patch: 0x1c1c1c, size: 1 }, solidMaterial),
  )
  assert.ok(
    Math.abs(cow.min.y) < 1e-6 && cow.max.y < 0.75,
    `a cow lies ${cow.min.y}…${cow.max.y} m`,
  )
})

test("animal models are their species' size, scaled by the animal's, in their markings", () => {
  const size = (a: AnimalValue) => {
    const box = bounds(new AnimalNode(a, solidMaterial).frames.get("stand"))
    return { long: box.max.x - box.min.x, tall: box.max.y, low: box.min.y }
  }
  const near = (got: number, want: number, what: string) =>
    assert.ok(Math.abs(got - want) / want < 0.2, `${what}: ${got} vs ${want}`)
  const dog = size({ species: "dog", coat: 0xc49a6c, patch: 0xeee8dc, size: 1 })
  near(dog.long, 0.8 + 0.15, "dog nose to tail") // 0.8 m nose to rump, its tail behind
  const cat = size({ species: "cat", coat: 0x8a857c, patch: 0x4e4a45, size: 1 })
  near(cat.long, 0.45, "cat long")
  const cow = size({ species: "cow", coat: 0x7a6e64, patch: 0x7a6e64, size: 1 })
  near(cow.long, 2.3, "cow long")
  near(cow.tall, 1.42, "cow to the horns")
  const pig = size({ species: "pig", coat: 0xe8b4a0, patch: 0xe8b4a0, size: 1.15 })
  near(pig.long, 1.2 * 1.15, "a big pig")
  near(pig.tall, 0.7 * 1.15, "a big pig's back")
  for (const s of [dog, cat, cow, pig]) assert.ok(Math.abs(s.low) < 1e-6, "feet on the ground")

  assert.equal(markings({ species: "pig", coat: 0x2b2624, patch: 0xefe6dc, size: 1 }), "belt")
  assert.equal(markings({ species: "cow", coat: 0xf2f0ea, patch: 0x1c1c1c, size: 1 }), "patches")
  assert.equal(markings({ species: "cat", coat: 0x8a857c, patch: 0x4e4a45, size: 1 }), "stripes")
  assert.equal(markings({ species: "dog", coat: 0x1c1a19, patch: 0xeee8dc, size: 1 }), "points")
  assert.equal(markings({ species: "dog", coat: 0x1c1a19, patch: 0x1c1a19, size: 1 }), "plain")
})

/** The box `node`'s x-ray proxy fills now, in the node's frame (the node unplaced). */
const proxyBox = (node: PersonNode): Box3 => {
  node.updateMatrixWorld(true)
  const proxy = shownProxy(node)
  assert.ok(proxy !== undefined, "a proxy shows")
  return new Box3().setFromObject(proxy)
}
const encloses = (outer: Box3, inner: Box3, what: string) => {
  for (const axis of ["x", "z"] as const) {
    assert.ok(
      outer.min[axis] <= inner.min[axis] && outer.max[axis] >= inner.max[axis],
      `${what}: ${axis} ${inner.min[axis]}…${inner.max[axis]} out of the proxy`,
    )
  }
  assert.ok(outer.max.y >= inner.max.y, `${what}: its top out of the proxy`)
}

// Regression: a person's proxy enclosed all seven frames (a shock's elbows, a run's strides), so the walking player's reached
// 0.66 m sideways into walls; and it turned with the body when down, reaching 0.53 m into the ground.
test("the player's x-ray proxy fits the gait shown: the walk's strides walking, the run's running, the body lying down", () => {
  const node = new PersonNode(LOOK, solidMaterial)
  const gait = (speed: number, walked: number) => {
    node.speed = speed
    node.walked = walked
    node.pose()
    return proxyBox(node)
  }
  assert.equal(shownProxy(node), undefined, "no proxy until one shows")
  node.showXray(true)
  const walk = gait(1.4, 0)
  for (const frame of ["stand", "walk1", "walk2"] as const)
    encloses(walk, bounds(node.frames.get(frame)), frame)
  for (const walked of [0.2, 0.4, 0.55, 0.75])
    assert.ok(
      gait(1.4, walked).equals(walk),
      "one box through the walk cycle: it does not jump every half step",
    )
  assert.ok(
    walk.max.z < 0.45 && walk.min.z > -0.45,
    `walking, it reaches ${walk.min.z}…${walk.max.z} m sideways`,
  )
  assert.ok(walk.max.x < 0.55, `walking, it reaches ${walk.max.x} m forward, not the run's stride`)
  assert.ok(
    Math.abs(walk.min.y - 0.15) < 1e-6,
    `its bottom ${walk.min.y} m over the ground at the feet`,
  )
  const run = gait(4, 0)
  for (const frame of ["run1", "run2"] as const)
    encloses(run, bounds(node.frames.get(frame)), frame)
  assert.ok(
    run.max.z < 0.45 && run.min.z > -0.45,
    `running, it reaches ${run.min.z}…${run.max.z} m sideways`,
  )

  node.lie(true, false)
  node.pose()
  node.updateMatrixWorld(true)
  const lying = proxyBox(node),
    body = new Box3().setFromObject(node.body)
  assert.ok(
    lying.min.y >= 0.1,
    `lying down, its bottom ${lying.min.y} m over the ground, not in it`,
  )
  encloses(lying, body, "the body lying down")
  assert.ok(lying.max.y < 0.5, `lying down, its top ${lying.max.y} m`)

  node.showXray(false)
  assert.equal(shownProxy(node), undefined, "hidden")
  assert.ok(
    node.children.every((child) => child === node.body || child === node.pool || !child.visible),
    "every proxy hidden",
  )
})

test("only an actor that shows its x-ray silhouette builds the proxy: no animal does", () => {
  const cat = new AnimalNode(
    { species: "cat", coat: 0x1a1918, patch: 0x1a1918, size: 0.85 },
    solidMaterial,
  )
  cat.lie(false, false)
  cat.pose()
  assert.equal(shownProxy(cat), undefined)
  assert.ok(
    cat.children.length === 2 && cat.children.includes(cat.body) && cat.children.includes(cat.pool),
    "nothing but its body and pool",
  )
})

// Regression: a dress sets the pants to the shirt's colour, so every dress was drawn with long sleeves.
test("about a third of the young and grown wear long sleeves, in a dress or not; elders all do", () => {
  const random = Random.make(3)
  for (const age of ["kid", "adult"] as const) {
    const looks = Array.from({ length: 4000 }, () => lookOf(random, age))
    for (const dress of [true, false]) {
      const some = looks.filter((look) => (look.outfit === "dress") === dress),
        share = some.filter(longSleeves).length / some.length
      assert.ok(
        some.length > 100 && share > 0.2 && share < 0.45,
        `${age}, ${dress ? "a dress" : "no dress"}: ${share} in long sleeves`,
      )
    }
  }
  assert.ok(Array.from({ length: 200 }, () => lookOf(random, "elder")).every(longSleeves))
})

test("a gun lies in the right hand, hanging at the side and held up ahead, and goes where it cannot be used", () => {
  const node = new PersonNode(LOOK, solidMaterial)
  const gun = (raised: number) => {
    node.armed = { gun: "basco92", raised, shaky: false }
    node.pose()
    const held = node.body.children.find((child) => child instanceof GunInHand)!
    const ahead = new Vector3(1, 0, 0).applyQuaternion(held.quaternion)
    return { held, at: held.position, ahead }
  }
  const low = gun(0)
  assert.ok(low.ahead.y < -0.9, "the barrel down")
  assert.ok(low.at.y > 0.35 * LOOK.height && low.at.y < 0.5 * LOOK.height, `${low.at.y} m up`)
  const up = gun(1)
  assert.ok(up.ahead.x > 0.99, "the barrel ahead")
  assert.ok(up.at.y > 0.7 * LOOK.height && up.at.x > 0.4, `${up.at.x}, ${up.at.y}`)
  assert.ok(up.at.z > 0, "on the right")
  // Half raised, it is between the two.
  const half = gun(0.5)
  assert.ok(half.ahead.x > 0.3 && half.ahead.y < -0.3)

  node.lie(true, false)
  node.pose()
  assert.equal(half.held.visible, false)
  node.lie(false, false)
  assert.equal(gun(1).held.visible, true)
  node.armed = undefined
  node.pose()
  assert.equal(half.held.visible, false)
  assert.equal(node.body.geometry, node.frames.get("stand"))
})

test("the player's x-ray silhouette encloses the gun in hand at every step, so none of it shows in the open", () => {
  const node = new PersonNode({ ...LOOK, age: "adult" }, solidMaterial)
  node.showXray(true)
  for (const raised of [0, 0.5, 1])
    for (const speed of [0, 1.5, 4])
      for (const walked of [0, 0.4, 0.8, 1.2, 1.6, 2.2]) {
        Object.assign(node, { speed, walked, armed: { gun: "basco92", raised, shaky: false } })
        node.pose()
        node.updateMatrixWorld(true)
        const gun = node.body.children.find((part) => part instanceof GunInHand)!
        const [held, box] = [gun, shownProxy(node)!].map((mesh) =>
          new Box3().setFromObject(mesh, true),
        )
        assert.ok(box!.containsBox(held!), `raised ${raised}, ${speed} m/s, ${walked} m on`)
      }
})

test("a blow that staggers the player leaves the gun in their hand", () => {
  const node = new PersonNode({ ...LOOK, age: "adult" }, solidMaterial)
  node.armed = { gun: "basco92", raised: 1, shaky: false }
  node.combat = { _tag: "stagger", since: 0, until: 30 }
  node.clock = 0.1
  node.pose()
  assert.equal(node.body.children.find((part) => part instanceof GunInHand)?.visible, true)
})

test("shaking hands let a raised gun drop and bring it back", () => {
  const held = { gun: "basco92", raised: 1, shaky: true } as const
  const ups = Array.from({ length: 30 }, (_, step) => raisedNow(held, step / 60))
  assert.ok(Math.max(...ups) <= 1 && Math.max(...ups) > 0.95)
  assert.ok(Math.min(...ups) < 0.9 && Math.min(...ups) > 0.8)
  assert.equal(raisedNow({ ...held, shaky: false }, 0.1), 1)
})

test("a long gun is carried in the arms when in hand and slung on the back when not, inside the x-ray silhouette", () => {
  const node = new PersonNode({ ...LOOK, age: "adult" }, solidMaterial)
  node.showXray(true)
  const meshes = () => node.body.children.filter((part) => part instanceof Mesh && part.visible)
  const inside = (say: string) => {
    node.updateMatrixWorld(true)
    const box = new Box3().setFromObject(shownProxy(node)!, true)
    for (const part of meshes())
      assert.ok(box.containsBox(new Box3().setFromObject(part, true)), say)
  }
  node.sling(["schietti12", "motosega42"])
  node.pose()
  assert.equal(meshes().length, 2)
  for (const part of meshes()) {
    const { min, max } = new Box3().setFromObject(part, true)
    assert.ok(max.x < 0, "behind the back")
    assert.ok(min.y > 0.2 * LOOK.height, "clear of the ground")
    assert.ok(max.y - min.y > 0.4, "up the back, not across it")
  }
  inside("on the back")

  node.sling(["schietti12"])
  for (const raised of [0, 0.5, 1])
    for (const speed of [0, 4]) {
      Object.assign(node, { speed, armed: { gun: "motosega42", raised, shaky: false } })
      node.pose()
      const held = node.body.children.find((part) => part instanceof GunInHand)!,
        ahead = new Vector3(1, 0, 0).applyQuaternion(held.quaternion)
      assert.ok(ahead.x > 0.7, `the barrel ahead, carried or up: ${ahead.x}`)
      assert.ok(
        new Box3().setFromObject(held, true).min.y > 0.4,
        `clear of the ground: ${new Box3().setFromObject(held, true).min.y}`,
      )
      assert.equal(meshes().length, 2, "the one in hand and the one on the back")
      inside(`${raised} raised at ${speed} m/s`)
    }
  node.sling([])
  assert.equal(meshes().length, 1)
})

test("the long guns on the back are those not in the hand", () => {
  const guns = (held: number) => ({
    slots: [
      { gun: "basco92", rounds: 15 },
      null,
      { gun: "schietti12", rounds: 8 },
      { gun: "motosega42", rounds: 100 },
    ] as const,
    held,
    last: -1,
    stock: FIRST_GUNS.stock,
    shot: 0,
    wheel: null,
    lock: null,
  })
  const armed = { gun: "schietti12", raised: 0, shaky: false } as const
  assert.deepEqual(slungOn(guns(2), armed), ["motosega42"])
  assert.deepEqual(slungOn(guns(2), undefined), ["schietti12", "motosega42"], "put out of hand")
  assert.deepEqual(slungOn(guns(0), { ...armed, gun: "basco92" }), ["schietti12", "motosega42"])
  assert.deepEqual(slungOn(undefined, undefined), [])

  // The Razzo 7 with no rocket in it is drawn without its warhead, in hand and on the back.
  const empty = (rounds: number) => ({
    ...guns(3),
    slots: [{ gun: "basco92", rounds: 15 }, null, null, { gun: "razzo7", rounds }] as const,
  })
  assert.deepEqual(slungOn(empty(0), undefined), ["razzo7Empty"])
  assert.deepEqual(slungOn(empty(1), undefined), ["razzo7"])
  const aiming = { raised: 0 } as AimingValue
  assert.equal(armedWith(empty(0), aiming, undefined, 600)!.gun, "razzo7Empty")
  assert.equal(armedWith(empty(1), aiming, undefined, 600)!.gun, "razzo7")
  const hand = { x: 0, y: 1, z: 0, angle: Math.PI / 2 }
  const ahead = (gun: "razzo7" | "razzo7Empty") => {
    const shape = gunIn(gun, hand)
    shape.computeBoundingBox()
    return shape.boundingBox!.max.x
  }
  assert.ok(ahead("razzo7") - ahead("razzo7Empty") > 0.25, "the warhead out in front")
})

test("a figure let go frees the guns on its back", () => {
  const node = new PersonNode({ ...LOOK, age: "adult" }, solidMaterial)
  node.sling(["schietti12", "motosega42"])
  const slung = node.body.children.filter((part) => part instanceof Mesh && part.visible)
  let freed = 0
  for (const mesh of slung as Array<Mesh>) mesh.geometry.addEventListener("dispose", () => freed++)
  node.dispose()
  assert.deepEqual([slung.length, freed], [2, 2])
})
