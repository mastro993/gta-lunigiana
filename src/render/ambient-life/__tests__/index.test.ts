import assert from "node:assert/strict"
import { test } from "node:test"

import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { residentAround } from "../../testing.ts"
import { AmbientLife } from "../index.ts"

/** UTC second of `hour` (Rome time) on `month`/`day` 2026. */
const at = (month: number, day: number, hour: number): number =>
  utcFromRome(daysFromCivil(2026, month, day) * DAY + hour * 3600)

/** A calm, mild night. */
const CALM = { precip: 0, wind: 1, windAngle: 0, cloud: 0.2, anomaly: 0 } as const
/** A chestnut wood (423 m); a meadow by the Magra (265 m) with no street lamp near. */
const WOOD = { x: -1300, y: 8700 },
  MEADOW = { x: 600, y: 800 }
residentAround([WOOD, MEADOW], 150)

/** Ten seconds of frames at 60 a second for the player standing at `spot` at game time `t`. */
const play = (life: AmbientLife, spot: { x: number; y: number }, t: number, from = 0) => {
  for (let f = 0; f <= 600; f++) {
    const now = from + f / 60
    life.frame(spot.x, spot.y, t + f / 60, CALM, now)
    life.update(now)
  }
}

test("off, the ambient life hides and gives off nothing; on, an autumn wood drops leaves and a June meadow's night holds fireflies", () => {
  const life = new AmbientLife(() => false),
    november = at(11, 5, 12),
    june = at(6, 20, 22.5)
  assert.deepEqual([life.leaves.mesh.visible, life.fireflies.points.visible], [false, false])
  play(life, WOOD, november)
  play(life, MEADOW, june, 10)
  assert.deepEqual([life.leaves.count, life.fireflies.count], [0, 0])
  life.show(true)
  assert.deepEqual([life.leaves.mesh.visible, life.fireflies.points.visible], [true, true])
  play(life, WOOD, november, 20)
  assert.ok(life.leaves.count > 0, "leaves in the wood")
  assert.equal(life.fireflies.count, 0, "no fireflies at noon")
  play(life, MEADOW, june, 30)
  assert.ok(life.fireflies.count > 30, `${life.fireflies.count} fireflies over the meadow`)
  life.show(false)
  assert.deepEqual([life.leaves.mesh.visible, life.fireflies.points.visible], [false, false])
})

test("under reduced motion the fireflies glow steadily, and flash once it is off again", () => {
  let reduced = true
  const life = new AmbientLife(() => reduced),
    june = at(6, 20, 22.5)
  life.show(true)
  const glows = (now: number) => {
    life.frame(MEADOW.x, MEADOW.y, june, CALM, now)
    const g = life.fireflies.points.geometry.getAttribute("glow")
    return Array.from({ length: life.fireflies.count }, (_, k) => g.getX(k))
  }
  const steady = glows(1)
  assert.ok(steady.length > 30 && steady.every((g) => g === steady[0] && g > 0))
  assert.deepEqual(glows(1.3), steady)
  reduced = false
  const flashing = [1, 1.1, 1.2, 1.3, 1.4, 1.5].flatMap(glows)
  assert.ok(flashing.some((g) => g === 0) && flashing.some((g) => g > 0.9))
})
