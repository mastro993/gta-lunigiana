import assert from "node:assert/strict"
import { test } from "node:test"

import { coarseHeightAt } from "../../../sim/map/coarse.ts"
import { MAP } from "../../../sim/map/index.ts"
import { skyDirection } from "../../../sim/sky/astro.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { sunOver } from "../../../sim/sky/day.ts"
import { yOf } from "../../ground.ts"
import { clearOfHills, EVERY, HILL_UNIFORMS, HillShade, NODES } from "../hill-shade.ts"
import type { Aim } from "../light.ts"
import { floatsOf } from "../textures.ts"

/** Monzone station. */
const X = -494,
  Y = 437
const { cell, x0, y0 } = MAP.coarse
/** The field's south-west node for a field with (X, Y) in its middle. */
const I0 = Math.floor((X - x0) / cell) - NODES / 2,
  J0 = Math.floor((Y - y0) / cell) - NODES / 2
/** UTC second of Rome's `hour` on 21 December 2026. */
const at = (hour: number) => utcFromRome(daysFromCivil(2026, 12, 21) * DAY + hour * 3600)

/** How far the coarse terrain's highest hill toward `sun`, a row of nodes off or more, stands over the sun's ray to the coarse ground at node (i, j), m: a march of its own every 16 m. */
const hidden = (i: number, j: number, sun: Aim): number => {
  const d = skyDirection(sun.azimuth, 0),
    slope = Math.tan((sun.elevation * Math.PI) / 180),
    x = x0 + i * cell,
    y = y0 + j * cell,
    z = coarseHeightAt(x, y)
  let over = -Infinity
  for (let s = cell / Math.max(Math.abs(d.x), Math.abs(d.y)); z + s * slope < 2100; s += 16)
    over = Math.max(over, coarseHeightAt(x + d.x * s, y + d.y * s) - z - s * slope)
  return over
}

test("the field shades the ground a hill hides from the sun, as a march over the terrain does, wherever the sun stands", () => {
  let shaded = 0,
    checked = 0,
    wrong = 0
  // Eight ways round the sky, off the axes and on them: the field follows columns of nodes or rows of them, one way or the other.
  for (let azimuth = 0; azimuth < 360; azimuth += 45)
    for (const elevation of [8, 25]) {
      const sun = { azimuth: azimuth + (elevation === 8 ? 0 : 20), elevation },
        field = clearOfHills(I0, J0, sun)
      for (let j = 1; j < NODES; j += 7)
        for (let i = 1; i < NODES; i += 7) {
          const over = hidden(I0 + i, J0 + j, sun),
            ground = yOf(coarseHeightAt(x0 + (I0 + i) * cell, y0 + (J0 + j) * cell)),
            shade = ground < field[j * NODES + i]!
          checked++
          if (shade) shaded++
          // Within 15 m of the edge the field's lines, a node apart, and its margin may part from the march.
          if (Math.abs(over) > 15 && shade !== over > 0) wrong++
        }
    }
  assert.ok(shaded > checked * 0.1 && shaded < checked * 0.9, `${shaded} of ${checked} shaded`)
  assert.ok(wrong <= checked * 0.005, `${wrong} of ${checked} wrong`)
})

test("a node asks for the same height wherever the field lies, so the shade's edge holds still as the view moves", () => {
  for (const sun of [
    { azimuth: 211, elevation: 16 },
    { azimuth: 95, elevation: 12 },
  ]) {
    const field = clearOfHills(I0, J0, sun),
      moved = clearOfHills(I0 + 12, J0 - 8, sun)
    for (let j = 0; j < NODES - 8; j++)
      for (let i = 12; i < NODES; i++) {
        const a = field[j * NODES + i]!,
          b = moved[(j + 8) * NODES + i - 12]!
        assert.ok(Math.abs(a - b) < 1e-3, `node ${i}, ${j}: ${a} and ${b} m`)
      }
  }
})

test("a sun on the horizon leaves only the heights over every hill toward it, and one under it is taken there", () => {
  const field = clearOfHills(I0, J0, { azimuth: 124, elevation: 0 })
  assert.ok(field.every(Number.isFinite))
  assert.deepEqual(clearOfHills(I0, J0, { azimuth: 124, elevation: -1 }), field)
})

/** The height the shader takes at node (i, j) of the field, between its two moments. */
const taken = (i: number, j: number): number => {
  const { uHills, uHillMix, uHillCorner } = HILL_UNIFORMS,
    k = (j - (uHillCorner.value.y - y0) / cell) * NODES + i - (uHillCorner.value.x - x0) / cell,
    texels = floatsOf(uHills.value)
  return texels[4 * k]! + (texels[4 * k + 1]! - texels[4 * k]!) * uHillMix.value
}

test("the shade sweeps with the clock and never jumps, through the moments the field is worked out for and the view's moves", () => {
  const hills = new HillShade(),
    i = I0 + NODES / 2,
    j = J0 + NODES / 2,
    from = at(9)
  hills.follow(X, Y, from)
  const first = taken(i, j)
  let before = first,
    most = 0
  // Ten game minutes of the morning, a game second a step (10 s of play); the view walks 600 m meanwhile.
  for (let s = 1; s <= 5 * EVERY; s++) {
    hills.follow(X + s, Y, from + s)
    const now = taken(i, j)
    most = Math.max(most, Math.abs(now - before))
    before = now
  }
  assert.ok(first - before > 40, `the shade sank ${first - before} m`)
  assert.ok(most < 1, `at most ${most} m in a step`)
})

test("a jump of the clock or of the view works the field out there at once", () => {
  const hills = new HillShade()
  hills.follow(X, Y, at(9))
  hills.follow(X + 5000, Y, at(14.5))
  const i = I0 + NODES / 2 + 78,
    j = J0 + NODES / 2,
    sun = sunOver(at(14.5)),
    fresh = clearOfHills(i - NODES / 2, J0, sun)[(j - J0) * NODES + NODES / 2]!
  assert.ok(Math.abs(taken(i, j) - fresh) < 1, `${taken(i, j)} and ${fresh} m`)
})
