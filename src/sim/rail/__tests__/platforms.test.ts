import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Random } from "@typeonce/ritmo-math"

import { BUSIEST, FINE, rome } from "../../__tests__/spots.ts"
import { crossesAny, wallsAlong } from "../../body.ts"
import { DEFAULT_START } from "../../index.ts"
import { footZ } from "../../map/ground.ts"
import { MAP } from "../../map/index.ts"
import { alongLane, laneOf, lanePoint } from "../../route.ts"
import { romeDay } from "../../sky/calendar.ts"
import { REGIME_SPECS } from "../../sky/regimes.ts"
import { ownSide } from "../bodies.ts"
import { LINES, linesNear, pointAt } from "../lines.ts"
import { TRAINS, trainLength } from "../models.ts"
import { passengerLook } from "../passengers.ts"
import {
  exitFrom,
  exitsOf,
  onPlatform,
  platformDoors,
  towardStairs,
  spotAt,
  WAIT_OFF,
  waitingAt,
  waitSpot,
  walks,
} from "../platforms.ts"
import { MONZONE, stopOf } from "../testing.ts"

const line = LINES[MONZONE.line]!,
  { station, side, s0, s1 } = MONZONE,
  mid = (s0 + s1) / 2
/** The first station of `name` on any line (an index into `MAP.railway.stations`). */
const named = (name: string) => MAP.railway.stations.findIndex((st) => st.name === name)
/** How far (x, y) lies off Monzone's line, m, + on the station's side. */
const offLine = (x: number, y: number) => {
  const near = linesNear(x, y, 20).find((p) => p.line === line.index)!,
    at = pointAt(line, near.s)
  return ((x - at.x) * Ops.sin(at.angle) - (y - at.y) * Ops.cos(at.angle)) * side
}

test("platforms: as many wait for a line's train as its station's length, the hour and the weather call for, none where nobody waits on a platform", () => {
  // Monzone's 104 m station: 3 at the busiest hour, 2 at the game's start (08:00 on a working day, 0.6 of the most out).
  assert.equal(waitingAt(station, romeDay(BUSIEST), FINE), 3)
  assert.equal(waitingAt(station, romeDay(DEFAULT_START), FINE), 2)
  // The rain keeps 0.45 of them in, a thunderstorm 0.6, as it does the people in the streets.
  assert.equal(waitingAt(station, romeDay(BUSIEST), REGIME_SPECS.rain), 2)
  assert.equal(waitingAt(station, romeDay(BUSIEST), REGIME_SPECS.storm), 1)
  // Luni's 46 m halt 2, Equi Terme's 136 m station the most, 4; Gragnola's trains call along a walkway between its tracks.
  assert.equal(waitingAt(named("Luni"), romeDay(BUSIEST), FINE), 2)
  assert.equal(waitingAt(named("Equi Terme"), romeDay(BUSIEST), FINE), 4)
  assert.equal(waitingAt(named("Gragnola"), romeDay(BUSIEST), FINE), 0)
})

test("platforms: late at night only adults wait for a train or get off one, as only adults are out; by day elders too", () => {
  const random = Random.make(1)
  const ages = (hour: number) =>
    new Set(
      Array.from(
        { length: 200 },
        () => passengerLook(random, romeDay(rome(2026, 10, 22, hour))).age,
      ),
    )
  assert.deepEqual(ages(23.5), new Set(["adult"]))
  assert.deepEqual(ages(10), new Set(["adult", "elder"]))
})

test("platforms: a passenger waits behind the yellow line on the station's platform, facing the track, never by the track or across it", () => {
  const spot = spotAt(station, mid, 3.5)!
  assert.ok(onPlatform(station, spot.pose.x, spot.pose.y))
  assert.ok(Math.abs(offLine(spot.pose.x, spot.pose.y) - 3.5) < 0.01)
  // Facing the track: a step ahead brings it nearer the line.
  const ahead = {
    x: spot.pose.x + Ops.cos(spot.pose.angle),
    y: spot.pose.y + Ops.sin(spot.pose.angle),
  }
  assert.ok(Math.abs(offLine(ahead.x, ahead.y) - 2.5) < 0.01)
  // Its footing is the platform's top, a little over the rail head.
  const rail = pointAt(line, mid).z
  assert.ok(spot.z > rail + 0.1 && spot.z < rail + 0.5, `${spot.z} over a rail head at ${rail}`)
  assert.equal(spotAt(station, mid, 2), undefined, "by the platform's edge")
  const random = Random.make(1)
  for (let k = 0; k < 50; k++) {
    const drawn = waitSpot(random, station, () => true)!
    const off = offLine(drawn.pose.x, drawn.pose.y)
    assert.ok(off >= WAIT_OFF[0] - 1e-6 && off <= WAIT_OFF[1] + 1e-6, `${off} m off the line`)
    assert.ok(onPlatform(station, drawn.pose.x, drawn.pose.y))
  }
})

/** The doors a train running `facing` opens at station `index`, stopped there. */
const doorsAt = (index: number, facing: 1 | -1) => {
  const s = stopOf(index, facing)
  return platformDoors(
    index,
    { line: MAP.railway.stations[index]!.line, s, prev: s, v: 0, facing, power: 0, brake: 0 },
    "atr220",
  )
}
/** The station of `name` on line `on` (an index into `MAP.railway.stations`). */
const stationOn = (name: string, on: number) =>
  MAP.railway.stations.findIndex((st) => st.name === name && st.line === on)

test("platforms: a train standing at Monzone opens its two passenger doors, 11.75 m behind each nose, onto the platform", () => {
  const { width, passengerDoor } = TRAINS.atr220
  for (const facing of [1, -1] as const) {
    const s = stopOf(station, facing),
      doors = doorsAt(station, facing)
    assert.equal(doors.length, 2)
    for (const [k, back] of [passengerDoor, trainLength("atr220") - passengerDoor].entries()) {
      const { x, y } = doors[k]!.pose,
        at = pointAt(line, s - facing * back),
        out = Ops.hypot(x - at.x, y - at.y)
      // 0.6 m off its side, or at the platform's edge where that lies farther out.
      assert.ok(out >= width / 2 + 0.6 - 1e-9 && out < WAIT_OFF[0], `${out} m off the line`)
      assert.ok(offLine(x, y) > 0 && onPlatform(station, x, y))
    }
  }
})

// Regression: Pontremoli's edge lies 2.1–2.6 m off its lines, so no door ever opened there and its passengers waited for good.
test("platforms: doors open across the gap to Pontremoli's platform; one past the end of Filattiera's, over the rail bed, stays shut", () => {
  for (const on of [1, 4, 6])
    for (const facing of [1, -1] as const) {
      assert.equal(doorsAt(stationOn("Pontremoli", on), facing).length, 2)
      assert.equal(doorsAt(stationOn("Filattiera", on), facing).length, 1)
    }
})

// Regression: a way off led through a wall along Pontremoli's platform on line 2.
test("platforms: no way off leads through a wall, and nobody waits where there is none", () => {
  const index = stationOn("Pontremoli", 2)
  assert.deepEqual(exitsOf(index), [])
  assert.equal(waitingAt(index, romeDay(BUSIEST), FINE), 0)
})

// Regression: the ways off led over Sarzana's next track and through its bridge; then it had none, and nobody waited there.
test("platforms: Sarzana's, between its tracks, is left by the subway's stairs on it, and as many wait there as at any long station", () => {
  for (const on of [1, 3, 4, 5]) {
    const index = stationOn("Sarzana", on),
      [exit, ...more] = exitsOf(index)
    assert.ok(exit !== undefined && more.length === 0)
    assert.ok(exit.stairs)
    for (const { x, y } of [exit.via, exit.end]) assert.ok(onPlatform(index, x, y))
    for (const facing of [1, -1] as const)
      for (const door of doorsAt(index, facing)) assert.ok(walks(index, door, exit.via))
    assert.equal(waitingAt(index, romeDay(BUSIEST), FINE), 4)
  }
})

// Regression: the way off led down a 1.9 m drop at Arcola, where the ramp of its subway cuts the platform between the doors.
test("platforms: each door of a train at Arcola has a way off on its own side of the ramp that cuts the platform", () => {
  const index = stationOn("Arcola", 4),
    ways = exitsOf(index)
  assert.equal(ways.length, 2)
  for (const door of doorsAt(index, 1)) {
    const exit = exitFrom(index, door)!
    assert.ok(!exit.stairs && walks(index, door, exit.via))
    assert.equal(ways.filter(({ via }) => walks(index, door, via)).length, 1)
  }
})

test("platforms: someone leaving Sarzana's platform makes for the stairs, then in; Monzone is left by the street", () => {
  const index = stationOn("Sarzana", 1),
    { via, end } = exitsOf(index)[0]!,
    door = doorsAt(index, 1)[0]!
  assert.deepEqual(towardStairs(index, door), via)
  assert.deepEqual(towardStairs(index, { ...door, pose: { ...via, angle: 0 } }), end)
  assert.equal(towardStairs(station, doorsAt(station, 1)[0]!), undefined)
})

test("platforms: the way off Monzone's platform reaches the street clear of walls and the track, and none leads off Gragnola's walkway", () => {
  const exit = exitsOf(station)[0]!
  assert.ok(onPlatform(station, exit.via.x, exit.via.y))
  // From the way point straight to the verge of its walk edge: no walk wall and no track at grade in the way.
  const lane = laneOf(exit.edge, true),
    along = Math.max(0, Math.min(lane.length, alongLane(lane, exit.via.x, exit.via.y))),
    verge = lanePoint(lane, along, exit.side)
  const leg = Ops.hypot(verge.x - exit.via.x, verge.y - exit.via.y)
  assert.ok(leg > 5 && leg < 40, `${leg} m to the street`)
  assert.equal(ownSide(exit.via, verge), verge)
  const z = footZ(exit.via.x, exit.via.y, pointAt(line, mid).z)
  const walls = wallsAlong(
    "walk",
    exit.via.x,
    exit.via.y,
    verge.x - exit.via.x,
    verge.y - exit.via.y,
    0.35,
    z,
  )
  assert.ok(!crossesAny(walls, exit.via, verge))
  assert.deepEqual(exitsOf(named("Gragnola")), [])
})
