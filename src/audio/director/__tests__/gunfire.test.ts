import assert from "node:assert/strict"
import { test } from "node:test"

import { groundZ } from "../../../sim/map/ground.ts"
import { dbToGain, SPEED_OF_SOUND } from "../../acoustics.ts"
import type { Happening } from "../../types.ts"
import { MOST_DB } from "../levels.ts"
import { away, GRAGNOLA, MEADOW, rig, SOUTH, STATION, world } from "../testing.ts"

interface Spot {
  readonly x: number
  readonly y: number
}

/** A Basco 92's shot `r` m south of `spot`, from the muzzle 1.4 m up. */
const shot = (spot: Spot, r: number): Happening => {
  const at = away(spot, r, SOUTH)
  return { kind: "shot", gun: "basco92", shooter: 1, ...at, z: groundZ(at.x, at.y) + 1.4 }
}

/** The plays of one shot `r` m from the ears at `spot`: the direct sound first, its echoes after. */
const heard = (spot: Spot, r = 0) => {
  const director = rig()
  director.hear(world(spot, { happenings: [shot(spot, r)] }))
  return director.take("gunshot")
}

test("the player's own shot plays at once, at its cap; a far one later by its travel, quieter and duller", () => {
  const [own] = heard(MEADOW),
    [far] = heard(MEADOW, 300)
  assert.equal(own!.delay, 0)
  assert.equal(own!.at.gain, dbToGain(MOST_DB.gunshot))
  assert.ok(Math.abs(far!.delay - 300 / SPEED_OF_SOUND) < 0.01, `${far!.delay}`)
  assert.ok(far!.at.gain < own!.at.gain / 2, `${far!.at.gain} against ${own!.at.gain}`)
  assert.ok(far!.at.cutoff < own!.at.cutoff / 2, `${far!.at.cutoff} Hz against ${own!.at.cutoff}`)
})

test("a shot answers off the rock faces round Monzone station, quieter than itself; in walled Gragnola none, and its reverb rings", () => {
  const [direct, ...echoes] = heard(STATION)
  assert.ok(echoes.length > 0, "echoes")
  for (const echo of echoes) {
    assert.equal(echo.sound, direct!.sound, "the same take, pitch and level")
    assert.ok(echo.delay > 0.2 && echo.at.gain < direct!.at.gain / 3, JSON.stringify(echo))
  }
  const walled = heard(GRAGNOLA)
  assert.equal(walled.length, 1)
  assert.ok(walled[0]!.at.wet > 1, `${walled[0]!.at.wet}`)
  assert.equal(heard(MEADOW)[0]!.at.wet, 0)
})

test("shots in a row never repeat a take, and vary in pitch and level", () => {
  const director = rig()
  for (let i = 0; i < 20; i++) director.hear(world(MEADOW, { happenings: [shot(MEADOW, 0)] }))
  const sounds = director
    .take("gunshot")
    .map((p) => p.sound)
    .filter((s) => s.kind === "gunshot")
  assert.equal(sounds.length, 20)
  assert.ok(sounds.every((s, i) => i === 0 || s.take !== sounds[i - 1]!.take))
  assert.ok(new Set(sounds.map((s) => s.pitch)).size > 10)
  assert.ok(new Set(sounds.map((s) => s.db)).size > 10)
})
