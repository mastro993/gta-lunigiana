import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { OVER } from "../../__tests__/viaduct.ts"
import { crossesAny, wallsAlong } from "../../body.ts"
import { settle } from "../../chassis.ts"
import { UNDAMAGED } from "../../damage.ts"
import { footZ } from "../../map/ground.ts"
import { ONE_LEVEL } from "../../map/kinds.ts"
import { wallsNear } from "../../map/walls.ts"
import { door as beside, ON_BATTISTI } from "../../testing.ts"
import { ENTER_GAP } from "../../tuning.ts"
import { VEHICLES } from "../../vehicles.ts"
import {
  BOARD_SPEED,
  boarded,
  boardingAt,
  cabOf,
  cabSides,
  doorsOf,
  exitSpot,
  trainInReach,
  vehicleInReach,
} from "../boarding.ts"
import { LINES, pointAt } from "../lines.ts"
import { TRAINS, trainLength } from "../models.ts"
import { MONZONE, stopOf, underRoad } from "../testing.ts"

const line = LINES[MONZONE.line]!,
  LENGTH = trainLength("atr220"),
  { door, width } = TRAINS.atr220
const S = stopOf(MONZONE.station, 1)
const motion = (v = 0, facing: 1 | -1 = 1) => ({
  line: line.index,
  s: S,
  prev: S,
  v,
  facing,
  power: 0.4,
  brake: 0,
})
/** A point `out` m from a door, square off the track. */
const outFrom = (d: { x: number; y: number; s: number; side: 1 | -1 }, out: number) => {
  const { angle } = pointAt(line, d.s)
  return { x: d.x + Ops.sin(angle) * d.side * out, y: d.y - Ops.cos(angle) * d.side * out }
}

test("boarding: a train's crew doors are 2.5 m behind each nose on each side of its body, the active cab's first", () => {
  const doors = doorsOf(line, motion(), "atr220")
  assert.deepEqual(
    doors.map((d) => [d.end, d.side]),
    [
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
    ],
  )
  for (const d of doors) {
    const at = pointAt(line, d.s)
    assert.ok(Math.abs(Ops.hypot(d.x - at.x, d.y - at.y) - width / 2) < 1e-9)
    // Right of +s for side 1.
    assert.ok(((d.x - at.x) * Ops.sin(at.angle) - (d.y - at.y) * Ops.cos(at.angle)) * d.side > 0)
  }
  assert.ok(
    Math.abs(doors[0]!.s - (S - door)) < 1e-9 && Math.abs(doors[2]!.s - (S - LENGTH + door)) < 1e-9,
  )
  assert.deepEqual(cabSides(1), [-1, 1])
  assert.deepEqual(cabSides(-1), [1, -1])
})

test("boarding: a door is in reach within ENTER_GAP of it, the nearest, while the train moves slower than 1.5 m/s", () => {
  const doors = doorsOf(line, motion(), "atr220"),
    far = doors[3]!
  const at = outFrom(far, 1),
    trains = (v: number) => [{ motion: motion(v), model: "atr220" as const }]
  const found = trainInReach(at, far.z, trains(0), (t) => t)
  assert.ok(found?.door.end === 1 && found.door.side === -1)
  assert.ok(Math.abs(found.gap - 1) < 1e-9)
  assert.ok(trainInReach(at, far.z, trains(BOARD_SPEED - 0.01), (t) => t) !== undefined)
  assert.equal(
    trainInReach(at, far.z, trains(BOARD_SPEED), (t) => t),
    undefined,
    "too fast",
  )
  assert.equal(
    trainInReach(outFrom(far, ENTER_GAP + 0.1), far.z, trains(0), (t) => t),
    undefined,
    "too far",
  )
  assert.equal(
    trainInReach(at, far.z + 2, trains(0), (t) => t),
    undefined,
    "off its level",
  )
})

test("vehicleInReach: a car within ENTER_GAP is in reach only from ground on its wheels' level (within 2 m, ONE_LEVEL): not from a road under its deck, nor from a deck over it", () => {
  const car = {
      model: "panda" as const,
      pose: ON_BATTISTI,
      chassis: settle("panda", ON_BATTISTI, () => 100),
      damage: UNDAMAGED,
    },
    at = beside(ON_BATTISTI)
  const reach = (ground: number) => vehicleInReach(at, ground, [car], (c) => c)
  assert.equal(reach(100), car, "beside it")
  assert.equal(reach(100 + ONE_LEVEL - 0.05), car, "a step up")
  assert.equal(reach(100 - ONE_LEVEL + 0.05), car, "a step down")
  // The SR445's viaduct by Gragnola stands 6.07 m over the road under it.
  assert.equal(reach(100 - 6.07), undefined, "from the road under its deck")
  assert.equal(reach(100 + 6.07), undefined, "from a deck over it")
})

// Merge of #98 and #99: getting in reads only the walk walls the person meets on their own level (`meets`), so a wall round the
// low space under a deck does not keep someone on the deck from a car beside them there.
test("vehicleInReach: a walk wall on another level between the person and a car on theirs keeps them out only on its own level", () => {
  const w = VEHICLES.panda.width / 2
  /** Across `wall`, a Panda parallel to it 0.6 m off one side and the person 0.3 m off the other, both on ground at `z`. */
  const across = (wall: { ax: number; ay: number; bx: number; by: number }, z: number) => {
    const length = Ops.hypot(wall.bx - wall.ax, wall.by - wall.ay),
      nx = -(wall.by - wall.ay) / length,
      ny = (wall.bx - wall.ax) / length,
      mx = (wall.ax + wall.bx) / 2,
      my = (wall.ay + wall.by) / 2,
      pose = {
        x: mx + nx * (w + 0.6),
        y: my + ny * (w + 0.6),
        angle: Ops.atan2(wall.by - wall.ay, wall.bx - wall.ax),
      }
    return {
      at: { x: mx - nx * 0.3, y: my - ny * 0.3 },
      axis: { x: pose.x, y: pose.y },
      car: {
        model: "panda" as const,
        pose,
        chassis: settle("panda", pose, () => z),
        damage: UNDAMAGED,
      },
    }
  }
  // The walls round the low space under the SR445's viaduct by Gragnola carry their ground's level; the first, found by geometry,
  // with nothing else on the deck's level or on its own between the two.
  const blocked = (z: number, p: ReturnType<typeof across>) =>
    crossesAny(
      wallsAlong("walk", p.at.x, p.at.y, p.axis.x - p.at.x, p.axis.y - p.at.y, 0.5, z),
      p.at,
      p.axis,
    )
  const wall = wallsNear("walk", OVER.x - 150, OVER.y - 150, OVER.x + 150, OVER.y + 150)
    .filter((s) => s.level !== undefined && Ops.hypot(s.bx - s.ax, s.by - s.ay) > 1)
    .map((s) => ({ ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, level: s.level! }))
    .find(
      (s) =>
        !blocked(s.level + ONE_LEVEL + 1, across(s, s.level + ONE_LEVEL + 1)) &&
        blocked(s.level, across(s, s.level)),
    )
  assert.ok(wall !== undefined, "a wall with a level under the viaduct")
  const deck = wall.level + ONE_LEVEL + 1,
    over = across(wall, deck)
  assert.equal(
    vehicleInReach(over.at, deck, [over.car], (c) => c),
    over.car,
    "on a level over the wall, it stands between them in plan only",
  )
  const own = across(wall, wall.level)
  assert.equal(
    vehicleInReach(own.at, wall.level, [own.car], (c) => c),
    undefined,
    "on the wall's own level, it keeps them out",
  )
})

test("boarding: the action gets into the nearer of a car and a train's door", () => {
  const d = doorsOf(line, motion(), "atr220")[0]!,
    at = outFrom(d, 1.5)
  const car = (gap: number) => {
    // A Panda beyond the person, square off the track, its near side `gap` m away.
    const { angle } = pointAt(line, d.s),
      off = 1.5 + gap + 0.8
    const pose = {
      x: d.x + Ops.sin(angle) * d.side * off,
      y: d.y - Ops.cos(angle) * d.side * off,
      angle,
    }
    return { model: "panda" as const, pose, chassis: settle("panda", pose), damage: UNDAMAGED }
  }
  const train = [{ motion: motion(), model: "atr220" as const }]
  assert.equal(
    boardingAt(
      at,
      d.z,
      [car(1)],
      (c) => c,
      train,
      (t) => t,
    )?.kind,
    "vehicle",
  )
  assert.equal(
    boardingAt(
      at,
      d.z,
      [car(1.9)],
      (c) => c,
      train,
      (t) => t,
    )?.kind,
    "train",
  )
  assert.equal(
    boardingAt(
      at,
      d.z,
      [car(1)],
      (c) => c,
      [],
      (t: (typeof train)[number]) => t,
    )?.kind,
    "vehicle",
  )
})

test("boarding: boarded at the far cab a train's active cab is that one: its nose at the old tail, facing the other way, the power pulling as it did", () => {
  const was = motion(0.3, 1)
  assert.equal(boarded(was, "atr220", 0), was)
  const now = boarded(was, "atr220", 1)
  assert.deepEqual(now, { ...was, s: S - LENGTH, prev: S - LENGTH, facing: -1, power: -0.4 })
  // The cab's driver's place moved to that end, facing the other way.
  const a = cabOf(line, was, "atr220"),
    b = cabOf(line, now, "atr220")
  assert.ok(Math.abs(Ops.hypot(a.x - b.x, a.y - b.y) - (LENGTH - 2 * door)) < 0.5)
  assert.ok(Math.abs(Math.abs(a.angle - b.angle) - Math.PI) < 0.05)
})

test("boarding: at Monzone someone gets out of the cab 0.6 m out from its door, the side asked first, facing the cab's way", () => {
  for (const side of [1, -1] as const) {
    const spot = exitSpot(line, motion(), "atr220", 0, [side, side > 0 ? -1 : 1])!,
      d = doorsOf(line, motion(), "atr220").find((x) => x.end === 0 && x.side === side)!
    const want = outFrom(d, 0.6)
    assert.ok(Ops.hypot(spot.x - want.x, spot.y - want.y) < 1e-9, `side ${side}`)
    assert.equal(spot.angle, cabOf(line, motion(), "atr220").angle)
  }
})

test("boarding: getting out along a station's platforms, the player steps down on their side whichever is asked first; the driver keeps the order", () => {
  const away = MONZONE.side > 0 ? -1 : 1
  const sideOf = (p: { readonly x: number; readonly y: number }) => {
    const at = pointAt(line, S - door)
    return Math.sign((p.x - at.x) * Ops.sin(at.angle) - (p.y - at.y) * Ops.cos(at.angle))
  }
  assert.equal(sideOf(exitSpot(line, motion(), "atr220", 0, [away, MONZONE.side])!), away)
  assert.equal(
    sideOf(exitSpot(line, motion(), "atr220", 0, [away, MONZONE.side], true)!),
    MONZONE.side,
    "the platforms' side",
  )
})

test("boarding: under a road bridge someone gets out of the cab onto the track's level beside it, not the deck above; only someone on the track's level there, not on the deck, gets in", () => {
  const under = { ...motion(), s: underRoad() + door, prev: underRoad() + door }
  const spot = exitSpot(line, under, "atr220", 0, [1, -1])!,
    rail = pointAt(line, underRoad()).z
  assert.ok(Math.abs(footZ(spot.x, spot.y, rail) - rail) < 2, "beside the track")
  assert.ok(footZ(spot.x, spot.y) - rail > 2, "the deck over it")
  const d = doorsOf(line, under, "atr220")[0]!,
    at = outFrom(d, 1)
  const trains = [{ motion: under, model: "atr220" as const }]
  assert.ok(footZ(at.x, at.y) - d.z > 2, "the deck stands over the rail there")
  assert.equal(
    trainInReach(at, footZ(at.x, at.y), trains, (t) => t),
    undefined,
    "from the deck",
  )
  assert.ok(
    trainInReach(at, d.z, trains, (t) => t),
    "from beside the track",
  )
})
