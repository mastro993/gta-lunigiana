import assert from "node:assert/strict"
import { test } from "node:test"

import { Random } from "@typeonce/ritmo-math"

import { GUN_KEYS, GUNS } from "../guns.ts"
import { STEP } from "../schema.ts"
import { cooled, heated, scattered, shaky, spreadOf, swung } from "../spread.ts"
import { WALK_SPEED } from "../tuning.ts"

const gun = "basco92",
  { aimed, hip, widest } = GUNS[gun]
/** Standing still, unhurt, the gun up and cold. */
const REST = { raised: 1, heat: 0, speed: 0, health: 100 }
/** A step in which nothing opens the spread, long after the last shot. */
const QUIET = { sinceShot: 1000, hit: false, swing: 0 }

const close = (got: number, want: number, say: string) =>
  assert.ok(Math.abs(got - want) <= 0.05 * want, `${say}: ${got}°, not ${want}°`)

test("at rest the spread is the gun's own: its aimed width raised, its hip's with the gun down", () => {
  assert.equal(spreadOf(gun, REST), aimed)
  assert.equal(spreadOf(gun, { ...REST, raised: 0 }), hip)
})

test("each cause alone opens the spread by its own amount, raised and from the hip", () => {
  for (const raised of [0, 1]) {
    const opened = (change: Partial<typeof REST>) =>
      spreadOf(gun, { ...REST, raised, ...change }) - spreadOf(gun, { ...REST, raised })
    close(opened({ heat: heated(gun, 0) }), 0.9, "a shot")
    close(opened({ speed: WALK_SPEED }), 1.5, "a walk")
    close(opened({ speed: WALK_SPEED / 2 }), 0.75, "half a walk")
    close(opened({ health: 29 }), 2, "shaking hands")
    close(
      opened({ heat: cooled(gun, 0, { ...QUIET, swing: 270 }) }),
      1.5,
      "a swing at 270° a second",
    )
    if (raised === 1) {
      close(opened({ heat: cooled(gun, 0, { ...QUIET, hit: true }) }), 3, "a hit taken")
      close(
        opened({ heat: cooled(gun, 0, { ...QUIET, swing: 360 }) }),
        3,
        "a swing at 360° a second",
      )
      close(opened({ heat: cooled(gun, 0, { ...QUIET, swing: 9000 }) }), 3, "the fastest swing")
    }
  }
  assert.equal(cooled(gun, 0, { ...QUIET, swing: 180 }), 0, "a slow swing opens nothing")
  assert.ok(!shaky(30) && shaky(29))
})

test("a steady swing is as fast however seldom the pointer moves, and a small start of it is none", () => {
  const radian = Math.PI / 180
  /** The fastest the aim reads over a second of turning at `rate` degrees a second, the pointer moving every `every` steps. */
  const read = (rate: number, every: number) => {
    let swing = 0,
      most = 0
    for (let step = 1; step <= STEP.hz; step++) {
      swing = swung(swing, step % every === 0 ? rate * radian * STEP.dt * every : 0)
      most = Math.max(most, swing)
    }
    return most
  }
  for (const every of [1, 2, 3]) {
    assert.ok(read(150, every) < 180, `150° a second, ${read(150, every)} at every ${every} steps`)
    assert.ok(read(360, every) > 355, `360° a second, ${read(360, every)} at every ${every} steps`)
  }
  assert.ok(swung(0, 15 * radian) < 180)
})

test("nothing opens the spread past the gun's widest", () => {
  let heat = 0
  for (let shot = 0; shot < 20; shot++) heat = heated(gun, heat)
  for (const raised of [0, 1])
    assert.equal(spreadOf(gun, { raised, heat, speed: 5.5, health: 10 }), widest)
})

test("the spread closes at the gun's pace from 0.12 s after the last shot", () => {
  const hot = heated(gun, heated(gun, 0))
  assert.equal(cooled(gun, hot, { ...QUIET, sinceShot: 7 }), hot)
  const closed = hot - cooled(gun, hot, { ...QUIET, sinceShot: 8 })
  close(closed / STEP.dt, GUNS[gun].closes, "a second's closing")
  assert.equal(cooled(gun, 0.01, QUIET), 0)
})

test("every gun's ring opens from the hip, with a shot, and with a walk by its class's amount", () => {
  /** What a walk opens each class's by, degrees: the spec's. */
  const walking = {
    pistol: 1.5,
    revolver: 1.5,
    smg: 0.5,
    shotgun: 0.5,
    assault: 1.5,
    tactical: 1.5,
    sniper: 4,
    lmg: 3,
    launcher: 1.5,
  }
  for (const key of GUN_KEYS) {
    const row = GUNS[key],
      at = (change: Partial<typeof REST>) => spreadOf(key, { ...REST, ...change })
    assert.equal(at({}), row.aimed, key)
    assert.equal(at({ raised: 0 }), row.hip, key)
    for (const raised of [0, 1]) {
      const opened = (change: Partial<typeof REST>) => at({ raised, ...change }) - at({ raised })
      // Never past the widest, which the hip's width may already be near.
      const room = row.widest - at({ raised })
      close(opened({ heat: heated(key, 0) }), Math.min(room, row.opens), `${key}'s shot`)
      close(opened({ speed: WALK_SPEED }), Math.min(room, walking[row.class]), `${key}'s walk`)
    }
  }
})

test("bullets land all over the ring and never outside it, as often in its outer half", () => {
  const random = Random.make(7)
  for (const spread of GUN_KEYS.flatMap((key) => [
    GUNS[key].aimed,
    GUNS[key].hip,
    GUNS[key].widest,
  ])) {
    const off = Array.from(
      { length: 2000 },
      () => (Math.abs(scattered(random, 1, spread) - 1) * 180) / Math.PI,
    )
    assert.ok(Math.max(...off) <= spread + 1e-9, `a bullet ${Math.max(...off)}° off in ${spread}°`)
    const outer = off.filter((angle) => angle > spread / 2).length / off.length
    assert.ok(outer >= 0.45 && outer <= 0.55, `${outer} of the bullets in the outer half`)
  }
})
