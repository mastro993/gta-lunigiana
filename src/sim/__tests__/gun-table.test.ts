import assert from "node:assert/strict"
import { test } from "node:test"

import { Random } from "@typeonce/ritmo-math"

import { damageAt, type Gun, GUN_CLASSES, GUN_KEYS, GUNS } from "../guns.ts"
import { FULL_HEALTH } from "../index.ts"
import { atGrade } from "../map/ground.ts"
import { flight } from "../shots.ts"
import { scattered } from "../spread.ts"
import { ON_BATTISTI } from "../testing.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { ahead } from "./shooter.ts"

/** How many pulls of `gun`'s trigger, aimed at rest from `away` m up the street, kill somebody standing there. */
const kills = (gun: Gun, away: number, random: Random.Random) => {
  const { aimed, pellets, range, class: gunClass } = GUNS[gun],
    at = ahead(away),
    z = atGrade(ON_BATTISTI.x, ON_BATTISTI.y),
    target = {
      id: 1,
      kind: "person" as const,
      axis: { ax: at.x, ay: at.y, bx: at.x, by: at.y },
      r: PERSON_RADIUS,
      z: atGrade(at.x, at.y),
      height: 1.75,
      still: true,
    }
  let health = FULL_HEALTH,
    pulls = 0
  while (health > 0 && pulls < 100) {
    pulls++
    const hit = Array.from({ length: pellets }, () =>
      flight(
        {
          x: ON_BATTISTI.x,
          y: ON_BATTISTI.y,
          z,
          angle: scattered(random, ON_BATTISTI.angle, aimed),
          climb: (target.z + 1 - z - 1.4) / away,
          range,
          aim: at,
          pierces: GUN_CLASSES[gunClass].pierces,
        },
        [target],
        [],
      ),
    ).filter((ray) => ray.who === target.id)
    health -= Math.round(hit.length * damageAt(gun, away))
  }
  return pulls
}

test("every gun has every column, and kills in the spec's number of hits at 5 m", () => {
  for (const key of GUN_KEYS)
    assert.deepEqual(Object.keys(GUNS[key]), Object.keys(GUNS.basco92), key)
  const random = Random.make(3)
  const hits = {
    basco92: 3,
    pitone: 2,
    basco12: 5,
    kalinka47: 4,
    dragone: 2,
    barile50: 1,
    motosega42: 3,
  } as const
  for (const [gun, want] of Object.entries(hits) as Array<[Gun, number]>)
    assert.equal(kills(gun, 5, random), want, gun)
  const fights = (away: number) =>
    Array.from({ length: 200 }, () => kills("schietti12", away, random))
  const close = fights(5).filter((pulls) => pulls === 1).length
  assert.ok(close >= 180, `one pull of the Schietti 12 kills at 5 m in ${close} fights of 200`)
  const far = fights(12).reduce((sum, pulls) => sum + pulls, 0) / 200
  assert.ok(far >= 3, `${far} pulls at 12 m`)
})

test("every gun keeps to its class: its size, its range and no more than 80 m", () => {
  assert.deepEqual(
    GUN_KEYS.map((key) => [key, GUN_CLASSES[GUNS[key].class].size, GUNS[key].range]),
    [
      ["basco92", "small", 25],
      ["pitone", "small", 25],
      ["basco12", "small", 30],
      ["schietti12", "long", 15],
      ["kalinka47", "long", 50],
      ["dragone", "long", 65],
      ["barile50", "long", 80],
      ["motosega42", "long", 55],
      ["razzo7", "long", 45],
    ],
  )
})

test("rifles and the machine gun pierce two garden walls or vehicles, and only the machine gun is held to a walk", () => {
  const rows = (what: "pierces" | "walks") =>
    GUN_KEYS.filter((key) => GUN_CLASSES[GUNS[key].class][what])
  assert.deepEqual(rows("pierces"), ["kalinka47", "dragone", "barile50", "motosega42"])
  assert.deepEqual(rows("walks"), ["motosega42"])
})
