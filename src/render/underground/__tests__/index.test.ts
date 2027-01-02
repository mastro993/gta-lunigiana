import assert from "node:assert/strict"
import { test } from "node:test"

import { boreAt, groundZ } from "../../../sim/map/ground.ts"
import { yOf } from "../../ground.ts"
import { viewAxes } from "../../pipeline.ts"
import { residentAround } from "../../testing.ts"
import { Underground } from "../index.ts"
import { ROOF, SECTION_UNIFORMS } from "../section.ts"
import { read } from "./field.ts"

// When the earth section opens (src/render/underground/index.ts) for a car on the way to a tunnel, or
// over one, seen by the home camera.
const BACK = viewAxes(0).back
const CAR = { height: 1.5, reach: 2, rail: false }

type Point = readonly [number, number]

/** Drives a car straight from `from` to `to`, its first ground nearest `z` m a.s.l., at `speed` m/s and `fps` frames a second; `seen` gets each frame it is outside any tunnel. Returns how far the section came down at most. */
const drive = (
  from: Point,
  to: Point,
  z: number,
  speed: number,
  fps: number,
  seen: (x: number, y: number, feet: number) => void = () => {},
): number => {
  residentAround([{ x: from[0], y: from[1] }], 300)
  const under = new Underground(),
    way = Math.hypot(to[0] - from[0], to[1] - from[1]),
    heading = [(to[0] - from[0]) / way, (to[1] - from[1]) / way] as const
  let level = z,
    most = 0
  for (let s = 0, now = 0; s < way; s += speed / fps, now += 1 / fps) {
    const x = from[0] + heading[0] * s,
      y = from[1] + heading[1] * s
    level = groundZ(x, y, level)
    const feet = yOf(level)
    under.follow({ ...CAR, x, y, feet, heading, speed }, BACK, now, 1 / fps, false)
    most = Math.max(most, under.open)
    if (under.open > 0 && boreAt(x, y, level) === undefined) seen(x, y, feet)
  }
  under.shut()
  return most
}

test("the section stands over a car outside the tunnel: on a road that comes down to its mouth; on one that runs over the tunnel it stays shut", () => {
  // The road by Vezzano that falls 11 m over its last 50 to the mouth.
  const most = drive([-17107, -1297.5], [-17099.1, -1248.6], 21.5, 14, 60, (x, y, feet) => {
    const { cover, level } = read(x, y),
      over = SECTION_UNIFORMS.uSectionOpen.value.x
    assert.ok(
      feet + CAR.height <= level + over || cover <= over,
      `(${x}, ${y}): the car's top ${feet + CAR.height - level} m over the section, come down to ${over}`,
    )
  })
  assert.equal(most, 1)
  // The SS63, whose look ahead meets a tunnel it does not enter.
  assert.equal(drive([-1035, 7447.7], [-1035, 7395], 266.1, 22, 60), 0)
})

test("the trench opens through no ground a car outside the tunnel stands on, on a path that runs before it", () => {
  const most = drive([-12225.8, 6343.2], [-12231.4, 6381], 78.6, 12, 60, (x, y, feet) => {
    const { inside, level } = read(x, y)
    if (!inside || feet < level - ROOF + 0.15) return
    // The view followed on from under the car, down to the tunnel's floor.
    for (
      let t = 0;
      feet - BACK.y * t > read(x - BACK.x * t, y + BACK.z * t).level - ROOF;
      t += 0.5
    ) {
      const at = read(x - BACK.x * t, y + BACK.z * t)
      if (feet - BACK.y * t > at.level) continue
      assert.ok(
        at.out >= SECTION_UNIFORMS.uSectionOpen.value.y - 0.8,
        `(${x}, ${y}): ${t} m on, ${at.out} m outside the walls`,
      )
    }
  })
  assert.ok(most > 0)
})

test("at a low frame rate the section still opens: a field being worked out is finished before the next is begun", () => {
  // Galleria Montelungo's south end, on the motorway.
  const most = drive([-17440, 30888], [-17540, 30879], 688.7, 36, 10)
  assert.equal(most, 1)
})

test("as the player goes in, the trench opens smoothly, and what stands out of the mouth goes before it once they are in", () => {
  // The SR445's tunnel by Groppoli, from its east mouth.
  residentAround([{ x: -2240, y: 4371.5 }], 300)
  const under = new Underground(),
    open = SECTION_UNIFORMS.uSectionOpen.value,
    FPS = 60,
    SPEED = 10,
    heading = [Math.cos(2.64), Math.sin(2.64)] as const
  let level = groundZ(-2228.3, 4365, 0),
    last: number | undefined,
    inside = 0
  for (let s = 0, now = 0; inside < FPS; s += SPEED / FPS, now += 1 / FPS) {
    assert.ok(s < 120, "it comes into the tunnel")
    const x = -2228.3 + heading[0] * s,
      y = 4365 + heading[1] * s
    level = groundZ(x, y, level)
    const walker = { ...CAR, x, y, feet: yOf(level), heading, speed: SPEED }
    if (under.follow(walker, BACK, now, 1 / FPS, false)) inside++
    else if (under.open === 1)
      assert.ok(open.z < -2, `${s} m: the road to the mouth stays, ${open.z}`)
    if (last !== undefined && under.open === 1)
      assert.ok(Math.abs(open.z - last) < 0.6, `${s} m: from ${last} to ${open.z} in a frame`)
    last = under.open === 1 ? open.z : undefined
  }
  assert.equal(open.z, open.y, "once in, as wide for what stands out of the mouth")
  under.shut()
})
