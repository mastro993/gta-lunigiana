import assert from "node:assert/strict"
import { test } from "node:test"

import { applySwell, rollSwell, stillSwell } from "../swell.ts"
import { swellAt } from "./swell-glsl.ts"

/** Off Marinella, some 16 km from the map's origin: where the player stands. */
const FOCUS = { x: -9330, y: -12925 }
/** How far the widest view's corners lie from the player on the ground, m: 54 m of screen at 16:9, the depth doubled by the 30° camera (`WIDEST_VIEW`). */
const CORNER = Math.hypot((54 * 16) / 9 / 2, 54)
const FPS = 60
/** The least change in the sea's brightness that counts as another step: the swell's own slow rise and fall moves it under 0.003 a frame. */
const SEEN = 0.01

/**
 * The most often any of `count` texels at `reach` m round the player changes its step within a second,
 * and the largest share of them that change in one frame, over `seconds` s of a gale whose way is
 * `angleAt(t)`.
 */
const flicker = (
  seconds: number,
  reach: number,
  count: number,
  angleAt: (t: number) => number,
): { readonly most: number; readonly atOnce: number } => {
  const swell = stillSwell(),
    texels = Array.from({ length: count }, (_, k) => ({
      x: FOCUS.x + reach * Math.cos((2 * Math.PI * k) / count),
      y: FOCUS.y + reach * Math.sin((2 * Math.PI * k) / count),
    }))
  let most = 0,
    atOnce = 0,
    last: ReadonlyArray<number> = []
  const changes = texels.map((): Array<number> => [])
  for (let f = 0; f <= seconds * FPS; f++) {
    const angle = angleAt(f / FPS)
    rollSwell(
      swell,
      { x: 12 * Math.cos(angle), y: 12 * Math.sin(angle) },
      FOCUS,
      1 / FPS,
      f === 0 ? "lands" : "rolls",
    )
    applySwell(swell)
    const steps = texels.map(({ x, y }) => swellAt(x, y))
    let now = 0
    steps.forEach((step, k) => {
      if (f === 0 || Math.abs(step - last[k]!) < SEEN) return
      now++
      const mine = changes[k]!
      mine.push(f)
      while (mine[0]! <= f - FPS) mine.shift()
      most = Math.max(most, mine.length)
    })
    atOnce = Math.max(atOnce, now / count)
    last = steps
  }
  return { most, atOnce }
}

test("a texel of the sea changes its step at most 3 times a second and no frame jumps, in a steady gale, as the wind turns the swell and as it turns about, out to the widest view's corners", () => {
  const steady = flicker(60, CORNER, 300, () => 0.5),
    turning = flicker(45, CORNER, 300, (t) => (t === 0 ? 0.5 : 1)),
    about = flicker(30, CORNER, 300, (t) => (t === 0 ? 0.5 : 3.6))
  for (const [name, { most, atOnce }] of Object.entries({ steady, turning, about })) {
    assert.ok(most <= 3, `${name}: ${most} changes in a second`)
    assert.ok(atOnce < 0.15, `${name}: ${(100 * atOnce).toFixed(0)} % of the texels in one frame`)
  }
})

test("the swell runs on with no jump as its offsets wrap, over an hour and more", () => {
  // The groups' offset along the swell wraps after some 69 min at half the waves' speed.
  const swell = stillSwell(),
    wind = { x: -9, y: -7 }
  rollSwell(swell, wind, FOCUS, 0, "lands")
  const texels = Array.from({ length: 200 }, (_, k) => ({ x: FOCUS.x + 0.9 * k, y: FOCUS.y })),
    read = () => (applySwell(swell), texels.map(({ x, y }) => swellAt(x, y)))
  let wraps = 0
  for (let s = 0; s < 10000; s++) {
    const was = { ...swell }
    rollSwell(swell, wind, FOCUS, 1, "rolls")
    if (swell.groups < was.groups) continue
    // The offset wrapped within this second: go through it again frame by frame.
    wraps++
    Object.assign(swell, was)
    let before = read()
    for (let f = 0; f < FPS; f++) {
      rollSwell(swell, wind, FOCUS, 1 / FPS, "rolls")
      const after = read(),
        changed = after.filter((step, k) => step !== before[k]).length
      assert.ok(changed < 0.15 * texels.length, `${changed} texels at once`)
      before = after
    }
  }
  assert.ok(wraps >= 2, `${wraps} wraps`)
})
