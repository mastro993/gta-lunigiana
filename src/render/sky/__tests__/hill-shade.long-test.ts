import assert from "node:assert/strict"
import { test } from "node:test"

import { heightAt, MAP } from "../../../sim/map/index.ts"
import { skyDirection } from "../../../sim/sky/astro.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { sunOver } from "../../../sim/sky/day.ts"
import { yOf } from "../../ground.ts"
import { clearOfHills, NODES } from "../hill-shade.ts"
import type { Aim } from "../light.ts"

/** Monzone station. */
const X = -494,
  Y = 437
const { cell, x0, y0 } = MAP.coarse
const I0 = Math.floor((X - x0) / cell) - NODES / 2,
  J0 = Math.floor((Y - y0) / cell) - NODES / 2
const at = (hour: number) => utcFromRome(daysFromCivil(2026, 12, 21) * DAY + hour * 3600)

/** The height the sun is seen from over map point (x, y), as the shader takes it from `field`. */
const clears = (field: Float32Array, x: number, y: number): number => {
  const u = (x - x0) / cell - I0,
    v = (y - y0) / cell - J0,
    i = Math.floor(u),
    j = Math.floor(v),
    node = (a: number, b: number) => field[(j + b) * NODES + i + a]!,
    south = node(0, 0) + (node(1, 0) - node(0, 0)) * (u - i),
    north = node(0, 1) + (node(1, 1) - node(0, 1)) * (u - i)
  return south + (north - south) * (v - j)
}

/** Whether the exact 4 m terrain hides `sun` from the ground at (x, y), by more than half a metre. */
const hidden = (x: number, y: number, sun: Aim): boolean => {
  const d = skyDirection(sun.azimuth, 0),
    slope = Math.tan((sun.elevation * Math.PI) / 180),
    z = heightAt(x, y)
  for (let s = 12; z + s * slope < 2020; s += s < 1000 ? 8 : 32)
    if (heightAt(x + d.x * s, y + d.y * s) > z + s * slope + 0.5) return true
  return false
}

test("on 21 December the hills shade Monzone station until about 10:00 and from 14:00, and no sunlit ground round it, as the exact terrain does", () => {
  const station: Array<boolean> = []
  let shaded = 0,
    sunlit = 0,
    missed = 0,
    speckled = 0
  for (let hour = 9; hour <= 15; hour += 0.5) {
    const sun = sunOver(at(hour)),
      toward = skyDirection(sun.azimuth, sun.elevation),
      field = clearOfHills(I0, J0, sun)
    station.push(yOf(heightAt(X, Y)) < clears(field, X, Y))
    for (let y = Y - 400; y <= Y + 400; y += 50)
      for (let x = X - 400; x <= X + 400; x += 50) {
        const east = (heightAt(x + 4, y) - heightAt(x - 4, y)) / 8,
          north = (heightAt(x, y + 4) - heightAt(x, y - 4)) / 8
        // Ground turned away from the sun is dark either way.
        if (toward.z - east * toward.x - north * toward.y <= 0) continue
        const shade = yOf(heightAt(x, y)) < clears(field, x, y),
          real = hidden(x, y, sun)
        if (real) shaded++
        else sunlit++
        if (real && !shade) missed++
        if (shade && !real) speckled++
      }
  }
  // 9:00, 9:30, then sunlit from 10:00 to 13:30, then 14:00 on.
  assert.deepEqual(
    station,
    Array.from({ length: 13 }, (_, k) => k < 2 || k > 9),
  )
  assert.ok(speckled <= sunlit * 0.005, `${speckled} of ${sunlit} sunlit points shaded`)
  assert.ok(missed <= shaded * 0.13, `${missed} of ${shaded} shaded points sunlit`)
})
