import assert from "node:assert/strict"
import { test } from "node:test"

import { Matrix4, Vector3 } from "three"

import { DECK_LANE, DECK_Z, OVER } from "../../sim/__tests__/viaduct.ts"
import {
  Game,
  GameClock,
  PlayerView,
  type PoseValue,
  setup,
  update,
  Weather,
  type WeatherValue,
} from "../../sim/index.ts"
import { boreAt, groundZ, roadLevel } from "../../sim/map/ground.ts"
import { graph, MAP } from "../../sim/map/index.ts"
import { alongLane, edgeIndex, laneOf, lanePoint, walkSide, roadOf } from "../../sim/route.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { airAt, celsiusAt } from "../../sim/sky/climate.ts"
import { parkedCar, pedestrian } from "../../sim/spawning.ts"
import { press } from "../../sim/testing-controls.ts"
import {
  BATTISTI,
  battistiTraffic,
  door,
  drown,
  LOOK,
  ON_BATTISTI,
  stage,
} from "../../sim/testing.ts"
import type { WeatherDetail } from "../graphics.ts"
import { yOf } from "../ground.ts"
import { render } from "../index.ts"
import { drawing } from "./drawing.ts"

/** 08:00 on 10 January 2027. */
const MORNING = utcFromRome(daysFromCivil(2027, 1, 10) * DAY + 8 * 3600)
/** Via Cesare Battisti's height, m a.s.l. */
const STREET = groundZ(ON_BATTISTI.x, ON_BATTISTI.y, 150)

/** The air on Via Battisti at `celsius`, clear and nearly calm, with snow down to `snowLine` m a.s.l., set after each step's own weather. */
const weatherOf = (celsius: number, snowLine: number) =>
  Game.System(
    "Test/Cold",
    {
      resources: {
        clock: Game.System.writeResource(GameClock),
        weather: Game.System.writeResource(Weather),
      },
    },
    ({ resources }) => {
      resources.clock.update((clock) => ({ ...clock, seconds: MORNING }))
      resources.weather.update((was): WeatherValue => {
        const clear = { ...was, cloud: 0, wind: 0.5, precip: 0, anomaly: 0, snowLine }
        return { ...clear, anomaly: celsius - celsiusAt(airAt(MORNING, clear), STREET) }
      })
    },
  )

/** A pose `m` metres along Via Battisti from ON_BATTISTI, heading along it. */
const along = (m: number): PoseValue => ({
  ...ON_BATTISTI,
  x: ON_BATTISTI.x + Math.cos(ON_BATTISTI.angle) * m,
  y: ON_BATTISTI.y + Math.sin(ON_BATTISTI.angle) * m,
})

/** Higher over the ground than any puff of a Panda's exhaust rises, lower than a grown person breathes out, m. */
const MOUTH = 1.4

interface Conditions {
  readonly celsius?: number
  readonly snowLine?: number
  readonly level?: WeatherDetail
  /** Where the player stands by. */
  readonly player?: PoseValue
  /** What becomes of its vehicles once the cast is out. */
  readonly damage?: typeof drown
}
/**
 * Three seconds of `cast` at 30 frames a second in air of `celsius` with snow down to `snowLine`, at Weather detail `level`:
 * the prints laid, and the most puffs in the air at once more than 3 m from the player, who stands by and breathes, and within
 * 30 m: of exhaust, and of breath, over MOUTH (a dead engine's driver gets out and walks off breathing).
 */
const drawn = (cast: Parameters<typeof stage>[1], conditions: Conditions = {}) => {
  const { celsius = 5, snowLine = 6000, level = "high", player = along(8), damage } = conditions,
    { runtime, effects, people } = drawing(1),
    air = Game.Schedule(weatherOf(celsius, snowLine)),
    matrix = new Matrix4(),
    at = new Vector3()
  effects.cold.detail(level)
  effects.trails.detail(level)
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(player, cast)).ok)
  if (damage !== undefined) assert.ok(runtime.tick(damage).ok)
  let exhaust = 0,
    breath = 0
  for (let n = 0; n < 90; n++) {
    assert.ok([update, update, air, render].every((schedule) => runtime.tick(schedule).ok))
    const { mesh } = effects.cold.vapour,
      heights = Array.from({ length: mesh.count }, (_, i) => {
        mesh.getMatrixAt(i, matrix)
        at.setFromMatrixPosition(matrix)
        const away = Math.hypot(at.x - player.x, at.z + player.y)
        return away > 3 && away < 30 ? [at.y - yOf(groundZ(at.x, -at.z, STREET))] : []
      }).flat(),
      low = heights.filter((h) => h < MOUTH).length
    exhaust = Math.max(exhaust, low)
    breath = Math.max(breath, heights.length - low)
  }
  return { exhaust, breath, prints: effects.cold.prints.count, effects, people }
}

/** Someone walking along `edge` from abreast of (x, y), at its walking side. */
const walkerOn = (edge: number, x: number, y: number) => {
  const lane = laneOf(edge, true),
    side = walkSide(roadOf(edge))
  return pedestrian(
    LOOK,
    { ...lanePoint(lane, alongLane(lane, x, y), side), angle: Math.atan2(lane.dy, lane.dx) },
    { edge, forward: true, side },
    { mood: "walk", until: 0, fx: 0, fy: 0 },
  )
}
const passerBy = () => walkerOn(BATTISTI.edge, ON_BATTISTI.x, ON_BATTISTI.y)

test("DrawEffects lets exhaust out of a running engine in air at 5 °C at Weather detail High: none at 15 °C or at Low, none from a parked car or a dead engine", () => {
  const running = () => ({ traffic: [battistiTraffic(0xb8312b)] })
  assert.ok(drawn(running()).exhaust > 0, "a car waiting for the player in its way")
  assert.equal(drawn(running(), { celsius: 15 }).exhaust, 0, "15 °C")
  assert.equal(drawn(running(), { level: "low" }).exhaust, 0, "Low")
  assert.equal(drawn(running(), { damage: drown }).exhaust, 0, "its engine drowned")
  const parked = { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] }
  assert.equal(drawn(parked).exhaust, 0, "parked")
})

test("DrawEffects lets exhaust out of the car the player sits in, and none once its engine is dead", () => {
  const { runtime, effects } = drawing(1, press(0, "action")),
    cars = [parkedCar("panda", 0xb8312b, ON_BATTISTI)],
    air = Game.Schedule(weatherOf(5, 6000))
  effects.cold.detail("high")
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(door(ON_BATTISTI), { cars })).ok)
  /** The puffs in the air after `seconds` more. */
  const after = (seconds: number) => {
    for (let n = 0; n < 30 * seconds; n++)
      assert.ok([update, update, air, render].every((schedule) => runtime.tick(schedule).ok))
    return effects.cold.vapour.mesh.count
  }
  assert.ok(after(4) > 0)
  assert.equal(runtime.inspect(PlayerView)?.mode, "driving")
  assert.ok(runtime.tick(drown).ok)
  assert.equal(after(4), 0)
  assert.equal(runtime.inspect(PlayerView)?.mode, "driving", "still sitting in it")
})

test("DrawEffects shows a passer-by's breath in air at 5 °C at Weather detail High: none at 15 °C or at Low, none from the dead", () => {
  assert.ok(drawn({ peds: [passerBy()] }).breath > 0)
  assert.equal(drawn({ peds: [passerBy()] }, { celsius: 15 }).breath, 0, "15 °C")
  assert.equal(drawn({ peds: [passerBy()] }, { level: "low" }).breath, 0, "Low")
  assert.equal(drawn({ bodies: [passerBy()] }).breath, 0, "dead")
})

test("DrawEffects lays a passer-by's footprints in the snow from Weather detail Low, in a ring apart from the tyre marks' and the tracks': none at Off or on bare ground", () => {
  const snowLine = STREET - 300,
    { prints, effects } = drawn({ peds: [passerBy()] }, { snowLine, level: "low" })
  assert.ok(prints >= 3, `${prints} prints in 3 s`)
  const off = drawn({ peds: [passerBy()] }, { snowLine, level: "off" })
  assert.equal(off.prints, 0, "Off")
  assert.equal(effects.marks.count, off.effects.marks.count, "the marks as without them")
  assert.equal(effects.trails.tracks.count, 0)
  assert.equal(drawn({ peds: [passerBy()] }, { level: "low" }).prints, 0, "bare")
})

// Regression: the verge a bridge's walkers keep to lies past its slab, and their prints fell on the road under it.
test("nobody walking over a bridge leaves a print on the road under it", () => {
  const walker = walkerOn(DECK_LANE.edge, OVER.x, OVER.y),
    { effects, people } = drawn({ peds: [walker] }, { snowLine: 0, level: "low", player: OVER })
  assert.ok(
    [...people.entries()].some(([, node]) => node.walked > 2 && node.position.y > yOf(DECK_Z - 1)),
  )
  const { prints } = effects.cold,
    p = prints.mesh.geometry.getAttribute("position").array
  for (let v = 0; v < prints.count * 4; v++)
    assert.ok(
      p[v * 3 + 1]! > yOf(DECK_Z - 1),
      `vertex ${v} ${(yOf(DECK_Z) - p[v * 3 + 1]!).toFixed(1)} m under the deck`,
    )
})

// The SR445's tunnel by Groppoli, its road's point nearest the middle, found by geometry.
test("nobody walking through a road tunnel leaves a print, snow lying on the hill over it", () => {
  const SR445 = { x: -2330, y: 4420 },
    bored = graph.trafficEdges.filter((e) => MAP.roads[graph.edgeRoad(e)]!.tunnel === true),
    edge = edgeIndex(bored).nearest(SR445.x, SR445.y),
    lane = laneOf(edge, true),
    middle = lanePoint(lane, lane.length / 2, 0),
    player = { ...middle, angle: Math.atan2(lane.dy, lane.dx) }
  assert.notEqual(
    boreAt(middle.x, middle.y, roadLevel(graph.edgeRoad(edge), middle.x, middle.y)!),
    undefined,
  )
  const walker = walkerOn(edge, middle.x, middle.y),
    { prints, people } = drawn({ peds: [walker] }, { snowLine: 0, level: "low", player })
  assert.ok(
    [...people.entries()].some(([, node]) => node.walked > 2),
    "they walk on through it",
  )
  assert.equal(prints, 0)
})
