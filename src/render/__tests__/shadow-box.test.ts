import assert from "node:assert/strict"
import { test } from "node:test"

import { Vector2, Vector3 } from "three"

import { farTerrainY } from "../ground.ts"
import { VIEW_HEIGHTS, viewAxes } from "../pipeline.ts"
import { type HeldBox, holdBox, shadowBase, shadowFit } from "../shadow-box.ts"
import { terrainAgainst } from "../terrain-ceiling.ts"
import { residentAround } from "../testing.ts"
import { ladder } from "./shadow-steps.ts"

// Regression: sized for flat ground, the shadow box left most of a mountain view unshadowed.
test("the shadow box covers the view's ground rectangle on the flat and the far ground a falling slope shows", () => {
  const axes = viewAxes(0),
    toSun = new Vector3(-0.75, 1, 0.35).normalize(),
    focus = new Vector3(0, 0, 0)
  const flat = shadowFit(focus, axes, 100, 60, toSun, () => 0)
  assert.ok(Math.abs(flat.half - (Math.hypot(100, 60 / Math.sin(Math.PI / 6)) / 2 + 10)) < 1e-9)
  // Ground falling away from the camera at 25° along screen-up (three −z is north, screen-up points south-east).
  const fall = Math.tan((25 * Math.PI) / 180),
    dir = new Vector3(axes.up.x, 0, axes.up.z).normalize()
  const slope = shadowFit(
    focus,
    axes,
    100,
    60,
    toSun,
    (x, z) => -fall * Math.max(0, x * dir.x + z * dir.z),
  )
  assert.ok(slope.half > flat.half + 20, `half ${slope.half} vs ${flat.half}`)
  assert.ok(slope.below < -10, "the far ground lies away from the sun, deeper than the focus")
})

// Regression: only the view's corners and edge midpoints were marched, so a valley seen between them
// (east of Monte Sagro at zoom 5, 600 m deeper along the light) fell past the shadow camera's far plane.
test("the shadow box reaches ground that shows only between the view's edges", () => {
  const axes = viewAxes(0),
    toSun = new Vector3(-0.75, 1, 0.35).normalize(),
    focus = new Vector3(0, 0, 0)
  const right = new Vector3(axes.right.x, 0, axes.right.z).normalize(),
    ahead = new Vector3(axes.up.x, 0, axes.up.z).normalize()
  // A 6 m wide gully 800 m deep, a quarter of the view's width right of centre, beyond the focus.
  const gully = (x: number, z: number) =>
    Math.abs(x * right.x + z * right.z - 25) < 3 && x * ahead.x + z * ahead.z > 0 ? -800 : 0
  assert.ok(shadowFit(focus, axes, 100, 60, toSun, gully).below < -400)
})

test("the shadow box fitted against the terrain's ceilings is the one fitted on the terrain itself, at every zoom and heading, from a mountain to a plain and back", () => {
  let k = 0
  for (const { x, y } of [
    { x: -412, y: 438 },
    { x: -13599, y: -5397 },
    { x: -412, y: 438 },
  ]) {
    residentAround([{ x, y }], 600)
    for (let n = 0; n < 12; n++, k++) {
      const focus = new Vector3(x + 90 * Math.cos(k), 0, -y + 90 * Math.sin(k)),
        zoom = [10, 12, 16][k % 3]!,
        toSun = new Vector3(Math.cos(k), 0.2 + (k % 5) / 4, Math.sin(k)).normalize()
      focus.y = farTerrainY(focus.x, -focus.z)
      const fit = (groundAt: (x: number, z: number, y: number) => number) =>
        shadowFit(focus, viewAxes(0.7 * k), 960 / zoom, 540 / zoom, toSun, groundAt)
      assert.deepEqual(
        fit((gx, gz, h) => terrainAgainst(gx, -gz, h)),
        fit((gx, gz) => farTerrainY(gx, -gz)),
        `view ${k} at (${x}, ${y})`,
      )
    }
  }
})

/** A 1920 × 1080 screen's view, texels (16 a metre on foot); the steps on foot (55.2, 78, 110.3, 156, 220.6 and 300 m); a sun 50° up. */
const SCREEN = new Vector2(960, 540),
  FOOT = shadowBase(SCREEN, 16),
  STEPS = ladder(FOOT),
  SUN = new Vector3(-0.75, 1, 0.35).normalize()
/** `n` frames asking for `need` m. */
const asking = (n: number, need: number): Array<number> => Array.from({ length: n }, () => need)
/** The flat ground's fit for the view at `texelsPerMetre`. */
const flatFit = (texelsPerMetre: number): number =>
  shadowFit(new Vector3(), viewAxes(0), 960 / texelsPerMetre, 540 / texelsPerMetre, SUN, () => 0)
    .half
/** The box after each of `needs`, one 60 fps frame apart, from `box`, on the steps from `base`. */
const held = (box: HeldBox | undefined, needs: ReadonlyArray<number>, base = FOOT): Array<number> =>
  needs.map((need) => (box = holdBox(box, need, base, 1 / 60)).half)

test("the home view's box on foot is its own flat fit, 55.2 m on a 1920 × 1080 screen, and stays so", () => {
  assert.equal(FOOT, flatFit(16))
  assert.equal(FOOT.toFixed(1), "55.2")
  assert.deepEqual(held(undefined, [FOOT, FOOT, FOOT]), [FOOT, FOOT, FOOT])
})

// Regression (#89): sized for each frame's yaw, the box changed size on most degrees of a turn, redrawing every shadow edge.
test("the box grows at once to the step that holds the view's ground with a tenth to spare, and shrinks a second after the view asks for less", () => {
  const start = holdBox(undefined, FOOT, FOOT, 0)
  // 1.2 m over the first step: the second holds it; 72 m: 79.2 with the spare needs the third.
  assert.deepEqual(held(start, [56.4]), [STEPS[1]])
  assert.deepEqual(held(start, [72]), [STEPS[2]])
  // Asking for the second step for 0.95 s keeps the third; by 1.05 s it has dropped to the step that held the most asked meanwhile.
  const settling = held(
    holdBox(start, 72, FOOT, 1 / 60),
    Array.from({ length: 63 }, (_, k) => (k === 30 ? 66 : 57)),
  )
  assert.deepEqual(settling.slice(0, 57), asking(57, STEPS[2]!))
  assert.equal(settling.at(-1), STEPS[1])
  // A need back on the box's own step restarts the wait.
  const back = held(holdBox(start, 72, FOOT, 1 / 60), [...asking(50, 57), 90, ...asking(50, 57)])
  assert.ok(
    back.every((half) => half === STEPS[2]),
    "held through the restart",
  )
})

test("a box more than one step above what the view asks for drops to the view's step at once", () => {
  const wide = holdBox(holdBox(undefined, FOOT, FOOT, 0), 132, FOOT, 1 / 60)
  assert.equal(wide.half, STEPS[3])
  assert.deepEqual(held(wide, [99, 66, 57]), [STEPS[3], STEPS[1], STEPS[1]])
})

// Regression (review of #89): the last step below the cap was 283.7 m on foot (× 1.06) and 297 m at zoom 5
// (× 1.01), and most turns crossed it, redrawing every shadow edge for a texel 6 % or 1 % finer. Today the car's
// ladder (12 texels a metre) would put a step at 280.8 m (× 1.07).
test("no step lands within a tenth of the 300 m cap: the box grows from the step below it straight to the cap, and waits there a second", () => {
  // On foot, in a car and above 16 m/s, 540 texels tall.
  for (const texelsPerMetre of [16, 12, 10]) {
    const base = shadowBase(SCREEN, texelsPerMetre),
      below = ladder(base).at(-2)!
    const start = holdBox(undefined, below, base, 0)
    assert.equal(start.half, below)
    // Outgrown, it takes the cap at once, and a fit still growing toward the cap moves it no more.
    assert.deepEqual(held(start, [below + 5, below * 1.3, 295, 299], base), asking(4, 300))
    // Asked for the step below again, it stands one step above it: it waits, not drops.
    const capped = holdBox(start, 299, base, 1 / 60)
    assert.deepEqual(held(capped, asking(50, below - 1), base), asking(50, 300))
  }
})

test("easing from foot to car and back, the box changes size once each way, never under the view's ground", () => {
  /** The box through `seconds` of the view's height easing from `from` to `to` m as the host eases it (main.ts). */
  const ease = (from: number, to: number, seconds: number) => {
    let box: HeldBox | undefined,
      height = from
    const halves: Array<number> = []
    for (let t = 0; t < seconds; t += 1 / 60) {
      const zoom = SCREEN.y / height,
        need = flatFit(zoom)
      box = holdBox(box, need, shadowBase(SCREEN, zoom), 1 / 60)
      assert.ok(box.half >= need, `${box.half} m holds ${need} m`)
      halves.push(box.half)
      height += Math.abs(to - height) < 0.01 ? to - height : (to - height) * (1 - Math.exp(-3 / 60))
    }
    return halves
  }
  const [, inCar, onFoot] = VIEW_HEIGHTS,
    car = shadowBase(SCREEN, SCREEN.y / inCar)
  for (const [from, to, end] of [
    [onFoot, inCar, car],
    [inCar, onFoot, FOOT],
  ] as const) {
    const halves = ease(from, to, 4)
    assert.equal(
      halves.filter((half, k) => k > 0 && half !== halves[k - 1]).length,
      1,
      `${from} → ${to}: ${[...new Set(halves)].join(", ")}`,
    )
    assert.equal(halves.at(-1), end)
  }
})
