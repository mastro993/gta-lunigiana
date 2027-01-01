import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { AT_MONZONE, LENGTH, line, NEXT, S, WAY } from "../../__tests__/railway.ts"
import { BUSIEST } from "../../__tests__/spots.ts"
import { distanceToEdge } from "../../edges.ts"
import { DEFAULT_START, Down, Game, Passenger, SetClock, SetWeather } from "../../index.ts"
import { MAP } from "../../map/index.ts"
import { tileKey } from "../../map/kinds.ts"
import { setTileSource, tileFromDisk } from "../../map/source.ts"
import { dropTile, provideTile, STEP_REACH, tilesOver } from "../../map/tiles.ts"
import { laneOf, lanePoint } from "../../route.ts"
import { romeDay } from "../../sky/calendar.ts"
import { pedestrian } from "../../spawning.ts"
import { LOOK, start } from "../../testing.ts"
import { VIEW_REACH } from "../../view.ts"
import { linesNear, pointAt } from "../lines.ts"
import { TRAINS } from "../models.ts"
import { exitsOf, onPlatform, spotAt, trackBeside, WAIT_OFF, waitingAt } from "../platforms.ts"
import { trainDraft } from "../service.ts"
import { offHead, stairheads } from "../stairheads.ts"
import { aiTrain, MONZONE, passengerAt, stopOf } from "../testing.ts"

const { station } = MONZONE,
  mid = (MONZONE.s0 + MONZONE.s1) / 2
/** Where the player starts, facing east. */
const START = { ...MAP.spawns.player, angle: 0 }
/** How far (x, y) lies off Monzone's line, m. */
const offLine = (x: number, y: number) =>
  linesNear(x, y, 50).find((p) => p.line === line.index)?.distance ?? Infinity
/** The s of each passenger door of a train with its nose at s facing `facing`. */
const doorsAt = (s: number, facing: 1 | -1) => {
  const { passengerDoor } = TRAINS.atr220
  return [s - facing * passengerDoor, s - facing * (LENGTH - passengerDoor)]
}
test("passengers: those waiting on Monzone's platform at the start get in the train dwelling there before it leaves", () => {
  const game = start([], undefined, { trains: true })
  const first = game.world()
  const waiting = first.peds.filter((p) => p.passenger === station)
  // 08:00 on a working day: 2 wait for the Lucca–Aulla line's train, behind the yellow line.
  assert.equal(waiting.length, waitingAt(station, romeDay(DEFAULT_START), first.weather))
  assert.equal(waiting.length, 2)
  for (const p of waiting) {
    assert.equal(p.mood, "wait")
    assert.ok(offLine(p.x, p.y) >= 2.8 - 1e-6 && onPlatform(station, p.x, p.y))
  }
  const train = first.trains.find((t) => t.line === line.index)!
  assert.equal(train.run?.state, "dwell")
  const last = new Map(waiting.map((p) => [p.id, p]))
  let left: number | undefined
  game.run(70 * S, (frame) => {
    const world = game.world()
    for (const p of world.peds) if (last.has(p.id)) last.set(p.id, p)
    const gone = waiting.filter((p) => !world.peds.some((q) => q.id === p.id))
    const now = world.trains.find((t) => t.id === train.id)!
    if (left === undefined && now.run?.state !== "dwell") {
      left = frame
      // Everyone got in before the doors shut.
      assert.equal(gone.length, waiting.length, `${gone.length} of ${waiting.length} got in`)
    }
  })
  assert.ok(left !== undefined, "the train left")
  // Each got in at a passenger door: last seen beside one, by the train's body on the platform's side.
  const doors = doorsAt(train.s, train.facing).map((s) => pointAt(line, s))
  for (const p of last.values()) {
    assert.ok(doors.some((d) => Ops.hypot(p.x - d.x, p.y - d.y) < 3.1))
    assert.ok(offLine(p.x, p.y) < 3.1, `${offLine(p.x, p.y)} m off the line`)
  }
})

test("passengers: a train coming to a stand at Monzone lets people off at its doors, who walk off the platform to the street", () => {
  // 5 m short of its stop, to come to a stand there; the player watching from the platform, so nobody goes home out of view.
  const watching = spotAt(station, mid, 4.8)!.pose
  const game = start([], [watching, { trains: [aiTrain(AT_MONZONE - WAY * 5, WAY)] }], {
    trains: true,
  })
  const before = new Set(game.world().peds.map((p) => p.id))
  let opened: number | undefined
  const off: Array<number> = []
  game.run(15 * S, (frame) => {
    const world = game.world()
    if (opened !== undefined) return
    const train = world.trains[0]!
    if (train.run?.state !== "dwell") return
    opened = frame
    const doors = doorsAt(train.s, train.facing).map((s) => pointAt(line, s))
    for (const p of world.peds) {
      // Out of a door onto the platform, making for its way off (the passers-by Populate brings come out of view).
      if (before.has(p.id) || !doors.some((d) => Ops.hypot(p.x - d.x, p.y - d.y) < 3)) continue
      assert.equal(p.mood, "alight")
      assert.equal(p.passenger, station)
      assert.ok(onPlatform(station, p.x, p.y))
      off.push(p.id)
    }
  })
  assert.ok(opened !== undefined, "the train came to a stand")
  assert.equal(off.length, waitingAt(station, romeDay(DEFAULT_START), game.world().weather))
  // Within a minute each reached the street: walking on the verge of its walk edge.
  const reached = new Set<number>()
  game.run(60 * S, () => {
    for (const p of game.world().peds)
      if (
        off.includes(p.id) &&
        p.passenger === undefined &&
        distanceToEdge(p.route.edge, p.x, p.y) < Math.abs(p.route.side) + 1
      )
        reached.add(p.id)
  })
  assert.equal(reached.size, off.length, `${reached.size} of ${off.length} reached the street`)
})

test("passengers: a train the player drives, or left standing at the platform, takes nobody on", () => {
  // A train with no driver (as one the player stole and left) standing at the platform, its doors where an AI train's would be.
  const standing = trainDraft("atr220", { line: line.index, s: AT_MONZONE, facing: WAY, v: 0 })
  const game = start([], [START, { trains: [standing], peds: [passengerAt(LOOK, mid + 8, 3.5)] }], {
    trains: true,
  })
  const id = game.world().peds[0]!.id
  game.run(20 * S)
  const p = game.world().peds.find((q) => q.id === id)!
  assert.equal(p.mood, "wait")
  assert.equal(p.passenger, station)
})

test("passengers: one still on its way to a door when the doors shut steps back behind the yellow line to wait", () => {
  // 2.2 m off the line, inside the yellow line, making for a door that has shut: no train stands there now.
  const spot = spotAt(station, mid + 8, 3.5)!,
    track = trackBeside(station, spot.pose.x, spot.pose.y),
    k = 2.2 / Ops.hypot(spot.pose.x - track.x, spot.pose.y - track.y)
  const edge = {
    x: track.x + (spot.pose.x - track.x) * k,
    y: track.y + (spot.pose.y - track.y) * k,
    angle: spot.pose.angle,
  }
  const exit = exitsOf(station)[0]!
  const boarding = Game.Command.extend(
    pedestrian(
      LOOK,
      edge,
      { edge: exit.edge, forward: true, side: exit.side },
      { mood: "board", until: 0, fx: track.x, fy: track.y },
      spot.z,
    ),
    [Passenger, { station, leaving: false }],
  )
  const game = start([], [START, { peds: [boarding] }], { alone: true })
  assert.ok(offLine(edge.x, edge.y) < 2.3)
  game.run(3 * S)
  const p = game.world().peds[0]!
  assert.equal(p.mood, "wait")
  assert.equal(p.passenger, station)
  assert.ok(offLine(p.x, p.y) >= WAIT_OFF[0], `${offLine(p.x, p.y)} m off the line`)
  assert.ok(onPlatform(station, p.x, p.y))
})

test("passengers: one whose reaction runs out on the platform waits on, one carried off it walks on as anyone", () => {
  // Both looking at something for half a second: one on the platform, one on the street the way off leads to.
  const exit = exitsOf(station)[0]!,
    lane = laneOf(exit.edge, true),
    street = lanePoint(lane, lane.length / 2, exit.side)
  const carried = Game.Command.extend(
    pedestrian(
      LOOK,
      { ...street, angle: 0 },
      { edge: exit.edge, forward: true, side: exit.side },
      { mood: "look", until: 30, fx: street.x, fy: street.y },
    ),
    [Passenger, { station, leaving: false }],
  )
  const game = start(
    [],
    [START, { peds: [passengerAt(LOOK, mid + 8, 3.5, "look", 30), carried] }],
    { alone: true },
  )
  const [on, off] = game.world().peds
  assert.ok(on !== undefined && off !== undefined && !onPlatform(station, off.x, off.y))
  game.run(S)
  const now = game.world().peds
  const waits = now.find((p) => p.id === on.id)!,
    walks = now.find((p) => p.id === off.id)!
  assert.equal(waits.mood, "wait")
  assert.equal(waits.passenger, station)
  // Facing its track again.
  assert.ok(offLine(waits.fx, waits.fy) < 0.01)
  assert.equal(walks.mood, "walk")
  assert.equal(walks.passenger, undefined)
})

test("passengers: when a thunderstorm brings the count down, those waiting out of view go home, the farthest first; in view they wait on", () => {
  // Three wait about Monzone's middle, as many as the busiest hour wants in fine weather; a thunderstorm wants 1.
  const staged = [mid - 8, mid, mid + 8].map((s) => passengerAt(LOOK, s, 3.5))
  // The player on the line 110 m on from the middle, out of view of all three, or on the platform among them.
  const away = { ...pointAt(line, mid + 110), angle: 0 }
  for (const [player, kept] of [
    [away, 1],
    [spotAt(station, mid, 4.8)!.pose, 3],
  ] as const) {
    const game = start([], [player, { peds: staged }], { alone: true })
    const before = game.world().peds
    assert.equal(before.length, 3)
    const seen = before.filter((p) => Ops.hypot(p.x - player.x, p.y - player.y) < VIEW_REACH)
    assert.equal(seen.length, kept === 1 ? 0 : 3)
    game.runtime.send(SetClock, { seconds: BUSIEST, rate: 0 })
    game.runtime.send(SetWeather, { regime: "storm", settle: true })
    game.run(2 * S)
    const left = game.world().peds
    assert.equal(left.length, kept)
    // Out of view, the nearest stays.
    const nearest = before.reduce((a, b) =>
      Ops.hypot(b.x - player.x, b.y - player.y) < Ops.hypot(a.x - player.x, a.y - player.y) ? b : a,
    )
    assert.ok(left.some((p) => p.id === nearest.id))
    for (const p of left) assert.equal(p.mood, "wait")
  }
})

// Regression: someone whose reaction ran out as they got off made straight for the street from where they stood, across the track
// or into a wall.
test("passengers: one startled as they got off walks on by the way off to the street; one knocked down leaves too, waiting no more", () => {
  const exit = exitsOf(station)[0]!
  const startled = passengerAt(LOOK, mid - 8, 3.5, "look", 30, true),
    knocked = Game.Command.extend(passengerAt(LOOK, mid + 8, 3.5), [Down, { until: S }])
  const game = start([], [START, { peds: [startled, knocked] }], { alone: true })
  const [a, b] = game.world().peds.map((p) => p.id)
  const find = (id: number | undefined) => game.world().peds.find((p) => p.id === id)!
  game.run(S)
  assert.equal(find(a).mood, "alight")
  assert.deepEqual([find(a).fx, find(a).fy], [exit.via.x, exit.via.y])
  let reached = false
  game.run(30 * S, () => {
    const { x, y, passenger } = find(a)
    reached ||= passenger === undefined && Ops.hypot(x - exit.end.x, y - exit.end.y) < 1
  })
  assert.ok(reached, "at the street's verge, a passenger no more")
  assert.equal(find(b).mood, "walk")
  assert.equal(find(b).passenger, undefined)
})

// Regression: whoever got in was replaced within half a second, out of view, by another who got in the same train, 25 in one stop.
test("passengers: while a train stands with its doors open nobody new comes to wait for it; once it has left the platform fills again", () => {
  const away = { ...pointAt(line, mid + 110), angle: 0 }
  const leaves = 20 * S
  const game = start(
    [],
    [away, { trains: [aiTrain(AT_MONZONE, WAY, 0, leaves)], peds: [passengerAt(LOOK, mid, 3.5)] }],
    { trains: true },
  )
  const seen = new Set<number>()
  const note = () => {
    for (const p of game.world().peds) if (p.passenger === station) seen.add(p.id)
  }
  game.run(leaves - 4 * S, note)
  assert.equal(seen.size, 1)
  game.run(10 * S, note)
  assert.ok(seen.size > 1, "the platform fills once the doors have shut")
})

// Regression: the passengers' system worked out the doors of every AI train dwelling on the map, and the way off the platform
// of every station one came to a stand at, reading the ground there, past the tiles the host keeps: "map tile i_j not loaded".
test("passengers: a train coming to a stand at a station far off reads no tile beyond the player's reach", () => {
  // 5 m short of its stop at Monzone's neighbour, 2 km and more from the player.
  const far = stopOf(NEXT, WAY)
  assert.ok(
    Ops.hypot(pointAt(line, far).x - START.x, pointAt(line, far).y - START.y) > 2 * STEP_REACH,
  )
  const game = start([], [START, { trains: [aiTrain(far - WAY * 5, WAY)] }], { trains: true })
  // The host holds the tiles round the player alone.
  const kept = tilesOver(
    START.x - STEP_REACH,
    START.y - STEP_REACH,
    START.x + STEP_REACH,
    START.y + STEP_REACH,
  )
  let dwelt = false
  try {
    for (const key of kept) provideTile(tileFromDisk(key))
    setTileSource(undefined)
    for (const { i, j } of MAP.tiles) if (!kept.includes(tileKey(i, j))) dropTile(tileKey(i, j))
    game.run(20 * S, () => {
      dwelt ||= game.world().trains[0]?.run?.state === "dwell"
    })
  } finally {
    setTileSource(tileFromDisk)
  }
  assert.ok(dwelt, "the train came to a stand there and dwells")
})

// Regression: someone running from something on a platform between tracks ran along their route, over the tracks to the street.
test("passengers: on Sarzana's platform between the tracks one who takes fright runs down the stairs, and one whose fright is over waits on; neither sets foot on a track", () => {
  const sarzana = MAP.railway.stations.findIndex((s) => s.name === "Sarzana"),
    { s0, s1 } = MAP.railway.stations[sarzana]!,
    middle = (s0 + s1) / 2,
    { end } = exitsOf(sarzana)[0]!
  const scared = (s: number, until: number) =>
    passengerAt(LOOK, s, 3.9, "flee", until, false, sarzana)
  const from = { ...spotAt(sarzana, middle, 3.9)!.pose }
  const game = start([], [from, { peds: [scared(middle - 4, 20 * S), scared(middle + 8, S)] }], {
    alone: true,
  })
  const [runs, stays] = game.world().peds.map((p) => p.id)
  let last = Infinity
  game.run(20 * S, () => {
    for (const p of game.world().peds) {
      assert.deepEqual(linesNear(p.x, p.y, 1.75), [], `at (${p.x}, ${p.y})`)
      if (p.id === runs) last = Ops.hypot(p.x - end.x, p.y - end.y)
    }
  })
  const left = game.world().peds
  assert.ok(!left.some((p) => p.id === runs) && last < 1, `last ${last} m from the stairs`)
  const waits = left.find((p) => p.id === stays)!
  assert.equal(waits.mood, "wait")
  assert.ok(onPlatform(sarzana, waits.x, waits.y))
})

/** Station `name`'s index on line `on`, and the middle of its platform along the line. */
const stationOn = (name: string, on: number) => {
  const index = MAP.railway.stations.findIndex((s) => s.name === name && s.line === on),
    { s0, s1 } = MAP.railway.stations[index]!
  return { index, middle: (s0 + s1) / 2 }
}

// Regression: between two stairheads back to back, one in flight, or walking on after a reaction, went in through the nearest's walls.
test("passengers: from between Santo Stefano's two stairheads one in flight, and one leaving after a reaction, go round them and in by a mouth", () => {
  const { index, middle } = stationOn("Santo Stefano di Magra", 2),
    heads = stairheads().filter(({ name }) => name === "Santo Stefano di Magra")
  for (const leaving of [false, true]) {
    const at = spotAt(index, middle + 2, 3.9)!
    const passenger = leaving
      ? passengerAt(LOOK, middle + 2, 3.9, "look", 1, true, index)
      : passengerAt(LOOK, middle + 2, 3.9, "flee", 20 * S, false, index)
    const game = start([], [{ ...at.pose, y: at.pose.y + 60 }, { peds: [passenger] }], {
      alone: true,
    })
    let under: number | undefined
    game.run(25 * S, () => {
      for (const p of game.world().peds)
        for (const head of heads)
          if (under === undefined && offHead(head, p.x, p.y) === 0)
            under = (p.x - head.x) * head.dx + (p.y - head.y) * head.dy
    })
    assert.equal(game.world().peds.length, 0)
    assert.ok(under !== undefined && under < 0.5, `came in ${under} m from the mouth`)
  }
})

// Regression: one in flight reached the stairs at a full run and could not turn in: it overran Vezzano Ligure's platform.
test("passengers: one in flight from 2 m off the stairs at Vezzano Ligure slows for them, and never overruns the platform onto the track", () => {
  const { index, middle } = stationOn("Vezzano Ligure", 5)
  for (const s of [middle - 22, middle - 21, middle - 20]) {
    const at = spotAt(index, s, 4.9)!,
      scared = passengerAt(LOOK, s, 4.9, "flee", 20 * S, false, index)
    const game = start([], [{ ...at.pose, y: at.pose.y + 60 }, { peds: [scared] }], { alone: true })
    game.run(15 * S, () => {
      for (const p of game.world().peds)
        assert.deepEqual(linesNear(p.x, p.y, 1.8), [], `from ${s}: at (${p.x}, ${p.y})`)
    })
    assert.equal(game.world().peds.length, 0, `from ${s}`)
  }
})
