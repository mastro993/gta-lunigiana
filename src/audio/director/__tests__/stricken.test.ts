import assert from "node:assert/strict"
import { test } from "node:test"

import { VEHICLES, type VehicleModel } from "../../../sim/vehicles.ts"
import type { Zone } from "../../../sim/zones.ts"
import { dbToGain } from "../../acoustics.ts"
import type { Happening, HeardVehicle } from "../../types.ts"
import { MOST_DB } from "../levels.ts"
import { dyingEngine } from "../stricken.ts"
import { away, car, MEADOW, PANDA, rig, wallHit, world } from "../testing.ts"

const FPS = 60
const at = away(MEADOW, 6)

/** The player's car 100 hitting parked `model` `id` at `at`, `speed` m/s. */
const into = (id: number, model: VehicleModel, speed = 6): Happening => ({
  kind: "impact",
  hit: "car",
  ...at,
  speed,
  mass: PANDA / 2,
  car: 100,
  other: id,
  body: { model: "panda", zone: "front" },
  otherBody: { model, zone: "side" },
})
/** A parked car knocked along. */
const parked = (id: number, model: VehicleModel = "panda", more: Partial<HeardVehicle> = {}) =>
  car(id, model, at, { running: false, rpm: 0, vx: 0.5, ...more })

/** Whether horn `id` sounds, frame by frame for `seconds`, with `vehicles` and what `happens` on the first. */
const horns = (
  director: ReturnType<typeof rig>,
  id: number,
  seconds: number,
  vehicles: ReadonlyArray<HeardVehicle> = [],
  happenings: ReadonlyArray<Happening> = [],
): Array<boolean> =>
  Array.from({ length: Math.round(seconds * FPS) }, (_, k) => {
    director.hear(world(MEADOW, { vehicles, happenings: k === 0 ? happenings : [] }))
    return director.held().has(`horn:${id}`)
  })
const on = (heard: ReadonlyArray<boolean>) => heard.filter(Boolean).length / FPS
/** Cars 1–40 that sound a horn within a second of `hit`. */
const sounding = (hit: (id: number) => ReturnType<typeof horns>) =>
  Array.from({ length: 40 }, (_, i) => i + 1).filter((id) => on(hit(id)) > 0)
const alarmed = sounding((id) => horns(rig(), id, 0.1, [parked(id)], [into(id, "panda")]))

test("a parked car hit sounds its alarm on its horn, some cars' only: 25–30 s, on as long as off, 1–3 times a second, within the horn's cap", () => {
  assert.ok(alarmed.length > 10 && alarmed.length < 30, `${alarmed.length} of 40`)
  const director = rig(),
    id = alarmed[0]!
  // The car drops out of what is heard as it comes to rest; a second hit while it sounds adds nothing.
  const heard = [
    ...horns(director, id, 1, [parked(id)], [into(id, "panda")]),
    ...horns(director, id, 1, [parked(id)], [into(id, "panda")]),
    ...horns(director, id, 38),
  ]
  const last = heard.lastIndexOf(true) / FPS,
    presses = heard.filter((h, k) => h && heard[k - 1] !== true).length
  assert.ok(last > 25 && last < 30, `${last} s`)
  assert.ok(Math.abs(on(heard) / (last - on(heard)) - 1) < 0.1, `${on(heard)} s of ${last}`)
  assert.ok(presses / last > 1 && presses / last < 3, `${presses} presses`)
  // Another hit once it is silent sets it off again.
  assert.ok(on(horns(director, id, 1, [parked(id)], [into(id, "panda")])) > 0.3)
  assert.ok(director.held().size > 0)
})

test("beside the ears an alarm plays at most MOST_DB.horn over gain 1", () => {
  const director = rig(),
    id = alarmed[0]!,
    near = away(MEADOW, 1)
  director.hear(
    world(MEADOW, { vehicles: [{ ...parked(id), ...near }], happenings: [into(id, "panda")] }),
  )
  assert.ok(director.held().get(`horn:${id}`)!.at.gain <= dbToGain(MOST_DB.horn) + 1e-9)
})

test("no alarm in a car being driven, driven before, burnt out, drowned or of a model that has none; one is cut by its thief, its fire and the water that drowns it", () => {
  const id = alarmed[0]!,
    hit = [into(id, "panda")]
  assert.equal(on(horns(rig(), id, 1, [car(id, "panda", at)], hit)), 0, "driven")
  const left = rig()
  left.hear(world(MEADOW, { vehicles: [car(id, "panda", at)] }))
  assert.equal(on(horns(left, id, 1, [parked(id)], hit)), 0, "driven before")
  assert.equal(on(horns(rig(), id, 1, [parked(id, "panda", { damage: 1 })], hit)), 0, "a shell")
  assert.equal(on(horns(rig(), id, 1, [parked(id, "panda", { drowned: true })], hit)), 0, "drowned")
  for (const model of ["ape", "truck", "tractor", "bus", "carabinieri"] as const)
    assert.equal(on(horns(rig(), id, 1, [parked(id, model)], [into(id, model)])), 0, model)
  for (const end of [
    car(id, "panda", at),
    parked(id, "panda", { damage: 1, burning: true }),
    parked(id, "panda", { drowned: true }),
  ]) {
    const director = rig()
    assert.ok(on(horns(director, id, 0.3, [parked(id)], hit)) > 0)
    assert.equal(on(horns(director, id, 2, [end])), 0)
  }
})

test("a nose crushed at 14 m/s jams some cars' horns on for 3–8 s, once a car; a softer hit, a side or an earlier crush does not", () => {
  const crash = (
    id: number,
    speed: number,
    zone: Zone = "front",
    director = rig(),
    seconds = 0.1,
  ) =>
    horns(
      director,
      id,
      seconds,
      [car(id, "panda", at)],
      [{ ...wallHit(at, speed, id, zone), material: "masonry" }],
    )
  const stuck = sounding((id) => crash(id, 14))
  assert.ok(stuck.length > 5 && stuck.length < 20, `${stuck.length} of 40`)
  for (const id of stuck.slice(0, 3)) {
    const director = rig(),
      heard = crash(id, 14, "front", director, 10)
    assert.ok(on(heard) >= 3 && on(heard) <= 8.1, `${on(heard)} s`)
    assert.equal(heard.indexOf(false), heard.lastIndexOf(true) + 1, "in one go")
    assert.equal(on(crash(id, 16, "front", director)), 0, "again")
    assert.equal(on(crash(id, 8)), 0, "softer")
    assert.equal(on(crash(id, 14, "side")), 0, "a side")
    for (const wreck of [{ damage: 1 }, { drowned: true }]) {
      const dead = horns(
        rig(),
        id,
        0.1,
        [car(id, "panda", at, { ...wreck, running: false })],
        [{ ...wallHit(at, 14, id), material: "masonry" }],
      )
      assert.equal(on(dead), 0, `a wreck: ${JSON.stringify(wreck)}`)
    }
    const sunk = rig()
    assert.ok(on(crash(id, 14, "front", sunk)) > 0)
    const under = car(id, "panda", at, { running: false, drowned: true })
    assert.equal(on(horns(sunk, id, 1, [under])), 0, "cut by the water")
  }
})

test("pressing the horn of a car whose horn is jammed takes one of the horn's three places, not two", () => {
  const director = rig(),
    id = Array.from({ length: 40 }, (_, i) => i + 1).find((i) => {
      const own = car(i, "panda", at, { mine: true })
      return on(horns(rig(), i, 0.1, [own], [{ ...wallHit(at, 14, i), material: "masonry" }])) > 0
    })!,
    others = alarmed.filter((other) => other !== id).slice(0, 2),
    vehicles = [car(id, "panda", at, { mine: true }), ...others.map((other) => parked(other))],
    happenings = [
      { ...wallHit(at, 14, id), material: "masonry" as const },
      ...others.map((other, k) => ({ ...into(other, "panda"), car: 200 + k })),
    ]
  director.hear(world(at, { vehicles, happenings, horn: true }, id))
  for (const key of [id, ...others]) assert.ok(director.held().has(`horn:${key}`), `${key}`)
})

test("a destroyed engine coughs out: its revs fall under idle, it misfires and catches, and it is silent within 3 s", () => {
  const director = rig()
  const engine = () => {
    const sound = director.held().get("engine:1")?.sound
    return sound?.kind === "engine" ? sound : undefined
  }
  const running = car(1, "panda", at, { rpm: 4000, load: 1, damage: 0.9 }),
    dead = { ...running, rpm: 0, load: 0, damage: 1, running: false, burning: true }
  director.hear(world(MEADOW, { vehicles: [running] }))
  const heard = Array.from({ length: 4 * FPS }, () => {
    director.hear(world(MEADOW, { vehicles: [dead] }))
    return engine()
  })
  const sounds = heard.filter((sound) => sound !== undefined)
  assert.ok(sounds.length > 1.5 * FPS && sounds.length < 3 * FPS, `${sounds.length} frames`)
  assert.equal(heard.at(-1), undefined)
  sounds.reduce((a, b) => (assert.ok(b.rpm <= a.rpm), b))
  assert.ok(sounds[0]!.rpm > 3000 && sounds.at(-1)!.rpm < VEHICLES.panda.engine.idle)
  const catches = sounds.filter((s, k) => !s.misfire && sounds[k - 1]?.misfire === true).length
  assert.ok(catches >= 3, `${catches} coughs`)
  // One switched off whole just stops, and a wreck met already burning has no engine left.
  const other = rig()
  other.hear(world(MEADOW, { vehicles: [running] }))
  other.hear(world(MEADOW, { vehicles: [{ ...running, running: false }] }))
  assert.equal(other.held().has("engine:1"), false)
  const late = rig()
  late.hear(world(MEADOW, { vehicles: [dead] }))
  assert.equal(late.held().has("engine:1"), false)
  assert.equal(dyingEngine("panda", 4000, Number.NaN), undefined)
})

test("a drowned engine stops dead with no cough, in a car that burns too", () => {
  const running = car(1, "panda", at, { rpm: 4000, load: 1 }),
    drowned = { ...running, rpm: 0, load: 0, running: false, drowned: true }
  for (const dead of [drowned, { ...drowned, damage: 1, burning: true }]) {
    const director = rig()
    director.hear(world(MEADOW, { vehicles: [running] }))
    assert.ok(director.held().has("engine:1"))
    director.hear(world(MEADOW, { vehicles: [dead] }))
    assert.equal(director.held().has("engine:1"), false, JSON.stringify(dead.burning))
  }
})
