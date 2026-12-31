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
  exitOf,
  onPlatform,
  platformDoors,
  spotAt,
  WAIT_OFF,
  waitingAt,
  waitSpot,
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

test("platforms: a train standing at Monzone opens the passenger door 11.75 m behind a nose that reaches its platform, not the one past its end", () => {
  const { width, passengerDoor } = TRAINS.atr220
  for (const facing of [1, -1] as const) {
    const s = stopOf(station, facing)
    const doors = platformDoors(
      station,
      { line: line.index, s, prev: s, v: 0, facing, power: 0, brake: 0 },
      "atr220",
    )
    // Monzone's platform on the station's side is shorter than the 32 m between the doors about its middle.
    assert.equal(doors.length, 1)
    const door = doors[0]!,
      backs = [passengerDoor, trainLength("atr220") - passengerDoor].map((back) =>
        pointAt(line, s - facing * back),
      )
    assert.ok(
      backs.some(
        (at) =>
          Math.abs(Ops.hypot(door.pose.x - at.x, door.pose.y - at.y) - (width / 2 + 0.6)) < 1e-9,
      ),
    )
    assert.ok(
      offLine(door.pose.x, door.pose.y) > 0 && onPlatform(station, door.pose.x, door.pose.y),
    )
  }
})

test("platforms: the way off Monzone's platform reaches the street clear of walls and the track, and none leads off Gragnola's walkway", () => {
  const exit = exitOf(station)!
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
  assert.equal(exitOf(named("Gragnola")), undefined)
})
