import assert from "node:assert/strict"
import { test } from "node:test"

import { screenAxes } from "../../../sim/view.ts"
import {
  absorptionAt,
  CABIN,
  type Cabin,
  EAR_HEIGHT,
  gainToDb,
  groundLoss,
} from "../../acoustics.ts"
import { hear } from "../hearing.ts"

/** Ears over open, flat ground. */
const ears = {
  x: 0,
  y: 0,
  z: EAR_HEIGHT,
  vx: 0,
  vy: 0,
  right: screenAxes(0).right,
  absorption: absorptionAt(15),
}

/** The reverb send of a car `metres` south, with the listener in a street `street` 0…1 and maybe a cabin. */
const wet = (metres: number, street: number, cabin?: Cabin) =>
  hear({
    ears,
    source: { x: 0, y: -metres, z: 0.8 },
    db: 90,
    rMin: 2,
    height: 1.2,
    delta: 0,
    forest: 0,
    ambient: 35,
    street,
    cabin,
  }).placement.wet

test("no reverb in the open at any distance; in a street it rises 3 dB per doubling of distance, capped, and drops with gaps and in a cabin", () => {
  for (const metres of [1, 10, 40, 300]) assert.equal(wet(metres, 0), 0, `${metres} m`)
  assert.ok(wet(5, 1) > 0)
  assert.ok(Math.abs(gainToDb(wet(20, 1) / wet(10, 1)) - 3) < 0.1)
  assert.equal(wet(40, 1), wet(200, 1), "capped")
  assert.equal(wet(1, 1), wet(2, 1), "floored")
  assert.ok(wet(20, 0.5) < wet(20, 1) / 3)
  assert.ok(wet(20, 1, CABIN.panda) < wet(20, 1))
})

test("a sound that skips the cabin (the own car's crash) plays open, but its tail comes back through the cabin like an outside sound's", () => {
  const at = (bare?: boolean) =>
    hear({
      ears,
      source: { x: 0, y: -20, z: 0.8 },
      db: 90,
      rMin: 2,
      height: 1.2,
      delta: 0,
      forest: 0,
      ambient: 35,
      street: 1,
      cabin: CABIN.panda,
      bare,
    })
  const through = at(),
    bare = at(true)
  assert.ok(
    Math.abs(gainToDb(bare.placement.gain / through.placement.gain) - CABIN.panda.loss) < 1e-9 &&
      bare.placement.cutoff > CABIN.panda.cutoff,
  )
  assert.ok(
    Math.abs(
      bare.placement.gain * bare.placement.wet - through.placement.gain * through.placement.wet,
    ) < 1e-12,
    "the same tail",
  )
  assert.equal(bare.shell, CABIN.panda)
  assert.equal(through.shell, undefined)
})

test("a source aloft (thunder's channel) takes no ground effect; snow on the ground takes up to 12 dB more and half the street's reverb", () => {
  const at = (more: { readonly aloft?: boolean; readonly snow?: number }) =>
    hear({
      ears,
      source: { x: 0, y: -100, z: 0.8 },
      db: 90,
      rMin: 2,
      height: 1.2,
      delta: 0,
      forest: 0,
      ambient: 35,
      street: 1,
      ...more,
    })
  const bare = at({}),
    aloft = at({ aloft: true }),
    snowy = at({ snow: 1 }),
    half = at({ snow: 0.5 })
  assert.ok(
    Math.abs(aloft.level - bare.level - groundLoss(bare.r, 1.2)) < 1e-9 &&
      groundLoss(bare.r, 1.2) > 4,
    `${aloft.level - bare.level} dB`,
  )
  assert.ok(
    Math.abs(bare.level - snowy.level - 12) < 1e-9 && Math.abs(bare.level - half.level - 6) < 1e-9,
  )
  assert.ok(Math.abs(snowy.placement.wet / bare.placement.wet - 0.5) < 1e-9)
  assert.equal(
    at({ aloft: true, snow: 1 }).level,
    aloft.level,
    "nothing of the ground under a channel kilometres up",
  )
})

// The hour's bells are ranked by it (`loudestTowers` in world.ts): not by a hair may the way in the clear be the quieter one.
test("what stands in the way only takes away: no edge and no woods make a source louder than in the clear, whatever else is on the way", () => {
  for (const metres of [0, 1, 7.3, 90, 812.7, 5000, 41234.5])
    for (const height of [0, 1.6, 23.4, 300])
      for (const snow of [0, 0.37, 1])
        for (const cabin of [undefined, CABIN.ape, CABIN.atr220])
          for (const loss of [undefined, 12.3]) {
            const level = (delta: number, forest: number) =>
              hear({
                ears,
                source: { x: metres * 0.6, y: metres * -0.8, z: EAR_HEIGHT + height },
                db: 118,
                rMin: 5,
                height,
                snow,
                loss,
                delta,
                forest,
                ambient: 35,
                street: 0,
                cabin,
              }).level
            const clear = level(0, 0)
            for (const delta of [0, 1e-12, 0.003, 0.05, 0.3, 1, 1.01, 900])
              for (const forest of [0, 9.9, 10, 19.9, 20, 133.3, 200, 9000])
                assert.ok(
                  level(delta, forest) <= clear,
                  `${metres} m off, ${delta} m deep, ${forest} m of woods`,
                )
          }
})
