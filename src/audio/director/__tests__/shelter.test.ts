import assert from "node:assert/strict"
import { test } from "node:test"

import { SR445, tunnelAt } from "../../../render/mouths/__tests__/tunnels.ts"
import { BELOW, BENEATH } from "../../../sim/__tests__/viaduct.ts"
import { atGrade, groundZ, terrainZ } from "../../../sim/map/ground.ts"
import { MAP, type MouthEntry } from "../../../sim/map/index.ts"
import { tileKey } from "../../../sim/map/kinds.ts"
import { setTileSource, tileFromDisk } from "../../../sim/map/source.ts"
import { dropTile, tilesOver } from "../../../sim/map/tiles.ts"
import { alongLane, laneOf, lanePoint } from "../../../sim/route.ts"
import type { WeatherValue } from "../../../sim/schema.ts"
import { VEHICLES } from "../../../sim/vehicles.ts"
import { dbToGain, gainToDb, mixGain } from "../../acoustics.ts"
import { skyAt } from "../../index.ts"
import { rainQuiet } from "../../synth/rain.ts"
import { HELD, residentAround } from "../../testing.ts"
import type { Heard } from "../../types.ts"
import { rainDb, SHELTER } from "../levels.ts"
import {
  at,
  CALM,
  car,
  CLEAR,
  FRAME,
  GRAGNOLA,
  MEADOW,
  on,
  person,
  raining,
  rig,
  world,
} from "../testing.ts"

// The SR445's 172 m tunnel by Groppoli (src/render/mouths/__tests__/tunnels.ts), its middle 86 m from either mouth under 28 m of
// hill, and its viaduct west of Gragnola over the road under it (src/sim/__tests__/viaduct.ts), its slab 7.8 m across.
residentAround([SR445, BENEATH], HELD)

const [, id] = tunnelAt(SR445)
const [west, east] = MAP.derived.mouths.filter((m) => m.road === id).sort((a, b) => a.x - b.x) as [
  MouthEntry,
  MouthEntry,
]
// Out from mouth to mouth: the road bends a few degrees in the tunnel's first 20 m, and the rest is straight.
const way = Math.hypot(east.x - west.x, east.y - west.y),
  [ox, oy] = [(east.x - west.x) / way, (east.y - west.y) / way]
/** The tunnel's floor `d` m in from its east mouth along its way (out of it, on its approach, where negative). */
const bore = (d: number) => {
  const x = east.x - ox * d,
    y = east.y - oy * d
  return { x, y, z: groundZ(x, y, east.z) }
}
/** The tunnel's middle. */
const MIDDLE = 86
/** The beds the weather plays, and the roof's drumming. */
const WEATHER = ["wind", "rain", "roof", "crickets"]

/** The listener standing at `spot` (its z the ground under their feet), or sitting in their Panda there. */
const there = (
  spot: { readonly x: number; readonly y: number; readonly z: number },
  more: Partial<Heard> = {},
  driving = false,
): Heard => {
  const own = car(5, "panda", spot, { mine: true, z: spot.z + VEHICLES.panda.cg }),
    heard = world(
      spot,
      { ...more, vehicles: [...(driving ? [own] : []), ...(more.vehicles ?? [])] },
      driving ? 5 : undefined,
    )
  return { ...heard, listener: { ...heard.listener, z: spot.z } }
}

/** A Panda's honk from `from`, heard at `spot` in `weather`: its gain, its reverb send and the reverb the listener is in. */
const honk = (
  spot: Parameters<typeof there>[0],
  from: Parameters<typeof there>[0],
  weather: Heard["weather"] = CALM,
) => {
  const director = rig(),
    horn = car(1, "panda", from, { z: from.z + VEHICLES.panda.cg })
  director.hear(
    there(spot, {
      weather,
      vehicles: [horn],
      happenings: [{ kind: "honk", car: 1, model: "panda", x: from.x, y: from.y }],
    }),
  )
  const [played] = director.take("honk")
  assert.ok(played !== undefined)
  return { gain: played.at.gain, wet: played.at.wet, bore: director.bore() }
}
/** The ground at (x, y). */
const ground = (at: { readonly x: number; readonly y: number }) => ({
  ...at,
  z: groundZ(at.x, at.y),
})

/** What of the weather plays with the listener at `spot`, on foot or driving, in `more`'s world. */
const weatherAt = (
  spot: Parameters<typeof there>[0],
  more: Partial<Heard>,
  driving: boolean,
): ReadonlyArray<string> => {
  const director = rig()
  director.hear(there(spot, more, driving))
  return WEATHER.filter((k) => director.held().has(k))
}

test("50 m and more into a road tunnel, on foot or driving, no wind, rain or crickets play and no roof drums; out on its approach they all do", () => {
  for (const driving of [false, true]) {
    const wet = { weather: raining(10) },
      night = { sky: skyAt(on(8, 15, 23)) }
    assert.deepEqual(weatherAt(bore(-20), wet, driving), [
      "wind",
      "rain",
      ...(driving ? ["roof"] : []),
    ])
    assert.deepEqual(weatherAt(bore(-20), night, driving), ["wind", "crickets"])
    for (const d of [SHELTER.deep, MIDDLE])
      for (const more of [wet, night])
        assert.deepEqual(weatherAt(bore(d), more, driving), [], `${d} m in, driving ${driving}`)
  }
})

test("on a hot July afternoon the cicadas sing in the wood on a road tunnel's approach, not 50 m and more into it", () => {
  // 15:00 on 15 July under a clear sky, in the month's normal air: 31 °C at the mouth.
  const sky = skyAt(on(7, 15, 15)),
    weather = { ...CLEAR, anomaly: 0 }
  const cicadas = (d: number) => {
    const director = rig()
    director.hear(there(bore(d), { sky, weather }))
    return director.held().has("cicadas")
  }
  assert.deepEqual([-20, SHELTER.deep, MIDDLE].map(cicadas), [true, false, false])
})

test("walking into a road tunnel in the rain and back out, the rain fades out and comes back smoothly, by no more than 5% of its gain a metre", () => {
  const director = rig(),
    pace = 1.4,
    walk = Array.from({ length: 61 }, (_, k) => k - 5),
    gains: Array<number> = []
  for (const d of [...walk, ...walk.toReversed()]) {
    director.hear(there(bore(d), { weather: raining(10) }), 1, 1 / pace)
    gains.push(director.held().get("rain")?.at.gain ?? 0)
  }
  const open = gains[0]!
  assert.ok(open > 0)
  gains.forEach((gain, k) => {
    const step = k === 0 ? 0 : Math.abs(gain - gains[k - 1]!)
    assert.ok(step <= 0.05 * open, `${(step / open).toFixed(3)} of the open's gain at step ${k}`)
  })
  // Silent from 50 m in, and the way out mirrors the way in.
  assert.equal(gains[walk.indexOf(SHELTER.deep)], 0)
  const back = gains.slice(walk.length).toReversed()
  gains.slice(0, walk.length).forEach((gain, k) => assert.ok(Math.abs(gain - back[k]!) < 1e-9))
})

test("a horn sounded in a road tunnel rings with the bore's reverb; in the open meadow it plays dry, and in a walled street with the street's", () => {
  const inBore = honk(bore(MIDDLE), bore(MIDDLE - 10)),
    open = honk(ground(MEADOW), ground({ x: MEADOW.x, y: MEADOW.y - 10 })),
    walled = honk(ground(GRAGNOLA), ground({ x: GRAGNOLA.x, y: GRAGNOLA.y - 10 }))
  assert.deepEqual({ wet: open.wet, bore: open.bore }, { wet: 0, bore: 0 })
  // As wet as the most enclosed street, 10 m off (a fully wet send there is 8 dB over 1).
  assert.ok(inBore.bore === 1 && inBore.wet > 2.4, JSON.stringify(inBore))
  assert.ok(walled.bore === 0 && walled.wet > 2.4, JSON.stringify(walled))
})

test("driving into a road tunnel, the own engine and tyres ring in its bore: up over its first 10 m to about the 3.4 dB measured in a car, their direct sound as in the open", () => {
  const [open, ...inside] = [-20, 2, 5, 10, MIDDLE].map((d) => {
    const director = rig(),
      heard = there(bore(d), {}, true)
    // Two frames, 2 s apart: the engine catches after its starter.
    director.hear(
      {
        ...heard,
        vehicles: heard.vehicles.map((v) => ({ ...v, vx: -ox * 16.7, vy: -oy * 16.7, rpm: 3000 })),
      },
      2,
      2,
    )
    return ["engine:5", "tyres:5"].map((key) => {
      const { gain, wet } = director.held().get(key)!.at
      // The bore's return joins the direct sound, a fully wet send 12 dB under it, by the bore's share of the reverb.
      return { gain, rise: 10 * Math.log10(1 + (wet * dbToGain(-12)) ** 2 * director.bore()) }
    })
  })
  open!.forEach(({ gain, rise }, k) => {
    assert.equal(rise, 0)
    const rises = [rise, ...inside.map((heard) => heard[k]!.rise)]
    rises.slice(1).forEach((r, i) => assert.ok(r >= rises[i]!, `${rises}`))
    // The 172 m tunnel against the 120 m one of Ren et al. 2024.
    assert.ok(Math.abs(rises.at(-1)! - 3.4) < 0.6, `${rises}`)
    for (const heard of inside) assert.ok(Math.abs(gainToDb(heard[k]!.gain / gain)) < 0.5)
  })
})

test("a horn in the listener's own bore comes along it, not over the hill: as loud as the same horn as far off in the open meadow, snow outside or not", () => {
  for (const d of [10, 30]) {
    const inBore = honk(bore(MIDDLE), bore(MIDDLE - d)),
      snowed = honk(bore(MIDDLE), bore(MIDDLE - d), { ...CALM, snowLine: 0 }),
      open = honk(ground(MEADOW), ground({ x: MEADOW.x, y: MEADOW.y - d }))
    const apart = gainToDb(inBore.gain) - gainToDb(open.gain)
    assert.ok(Math.abs(apart) < 3, `${d} m: ${apart.toFixed(1)} dB from the meadow's`)
    assert.deepEqual(snowed, inBore)
  }
})

test("from inside a road tunnel, with only the tiles round it in memory, the hour's bells and a strike 3 km off play, reading no tile out of memory", () => {
  const ears = bore(MIDDLE),
    // What the game holds round the listener: the tiles within 1.5 km (`KEEP` in src/stream.ts); the rest are let go.
    held = new Set(tilesOver(ears.x - 1500, ears.y - 1500, ears.x + 1500, ears.y + 1500))
  setTileSource(undefined)
  for (const { i, j } of MAP.tiles) if (!held.has(tileKey(i, j))) dropTile(tileKey(i, j))
  try {
    const bells = rig()
    bells.hear(there(ears, { sky: skyAt(at(9)) }), 15 * 60)
    assert.ok(bells.take("bell").length > 0, "the 09:00 bells")
    const storm = rig()
    storm.hear(
      there(ears, {
        happenings: [
          { kind: "lightning", x: ears.x - 3000, y: ears.y, bolt: true, power: 1, seed: 3 },
        ],
      }),
    )
    storm.hear(there(ears), 20 * 60)
    assert.ok(storm.take("thunder").length > 0, "the thunder arrives")
  } finally {
    setTileSource(tileFromDisk)
  }
})

test("on the hill over a road tunnel nothing changes: the wind and the rain play as in the open, the street's reverb", () => {
  const { x, y } = bore(MIDDLE),
    hill = { x, y, z: terrainZ(x, y) }
  assert.ok(hill.z - bore(MIDDLE).z > 20, "the hill stands over the bore")
  const director = rig()
  director.hear(there(hill, { weather: raining(10) }))
  const rain = director.held().get("rain")
  assert.ok(rain?.sound.kind === "rain" && director.held().has("wind"))
  const unsheltered = mixGain(rainDb(rain.sound.rate), 0) * dbToGain(rainQuiet(rain.sound.rate))
  assert.ok(Math.abs(rain.at.gain - unsheltered) < 1e-12)
  assert.equal(director.bore(), 0)
})

const lane = laneOf(BELOW, true),
  start = alongLane(lane, BENEATH.x, BENEATH.y)
/** The road under the viaduct `metres` past BENEATH northward, on its own level under the deck. */
const road = (metres: number) => {
  const at = lanePoint(lane, start + metres, 0)
  return { ...at, z: atGrade(at.x, at.y) }
}
// The deck spans the road below from about 5 m south of BENEATH to 1 m north of it.
const UNDER = road(-2),
  BESIDE = road(-12)

test("under a bridge's deck wider than 6 m the rain bed plays at least 6 dB under the rain beside it, and the roof of a car there does not drum", () => {
  const under = UNDER,
    beside = BESIDE
  const heard = (spot: Parameters<typeof there>[0], driving: boolean) => {
    const director = rig()
    director.hear(there(spot, { weather: raining(10) }, driving), 30, FRAME)
    return director.held()
  }
  const rainDbAt = (spot: Parameters<typeof there>[0]) =>
    gainToDb(heard(spot, false).get("rain")!.at.gain)
  assert.ok(
    rainDbAt(beside) - rainDbAt(under) >= SHELTER.rain - 1e-9,
    `${rainDbAt(beside).toFixed(2)} beside, ${rainDbAt(under).toFixed(2)} under`,
  )
  assert.ok(heard(beside, true).has("roof"))
  assert.equal(heard(under, true).has("roof"), false)
  assert.ok(heard(under, true).has("rain"))
})

test("in a road tunnel's bore and under a bridge's deck the tyres roll on a dry road after rain and a step does not crunch in snow; on the tunnel's approach and beside the deck they meet the weather", () => {
  const wet: WeatherValue = { ...CALM, wet: 1 },
    snowy: WeatherValue = { ...CALM, snowLine: 0 }
  /** What the tyres of a Panda at 14 m/s at `spot` roll on in `weather`, heard from there. */
  const tyres = (spot: Parameters<typeof there>[0], weather: WeatherValue) => {
    const director = rig(),
      panda = car(1, "panda", spot, { z: spot.z + VEHICLES.panda.cg, vx: 14 })
    director.hear(there(spot, { vehicles: [panda], weather }))
    const sound = director.held().get("tyres:1")?.sound
    return sound?.kind === "tyres" ? { wet: sound.wet, snow: sound.snow } : undefined
  }
  /** Whether the steps of someone walking a second at 2.2 m/s along `way` (a spot `m` m along it) crunch in `weather`: all, none, or some (undefined). */
  const crunch = (way: (m: number) => Parameters<typeof there>[0], weather: WeatherValue) => {
    const director = rig()
    for (let i = 0; i <= 60; i++) {
      const spot = way(2.2 * i * FRAME)
      director.hear(there(spot, { people: [person(9, spot, { vx: 2.2, z: spot.z })], weather }))
    }
    const steps = director.take("step").map((p) => p.sound.kind === "step" && p.sound.snow)
    assert.ok(steps.length > 0, "steps")
    return steps.every(Boolean) ? true : steps.some(Boolean) ? undefined : false
  }
  const ways = {
    sheltered: {
      "in the bore": (m: number) => bore(MIDDLE + m),
      "under the deck": (m: number) => road(-2 - m),
    },
    open: {
      "on the approach": (m: number) => bore(-20 - m),
      "beside the deck": (m: number) => road(-12 - m),
    },
  }
  for (const [name, way] of Object.entries(ways.sheltered)) {
    assert.deepEqual(tyres(way(0), wet), { wet: 0, snow: 0 }, `dry ${name}`)
    assert.deepEqual(tyres(way(0), snowy), { wet: 0, snow: 0 }, `bare ${name}`)
    assert.equal(crunch(way, snowy), false, `no crunch ${name}`)
  }
  for (const [name, way] of Object.entries(ways.open)) {
    assert.deepEqual(tyres(way(0), wet), { wet: 1, snow: 0 }, `wet ${name}`)
    assert.equal(tyres(way(0), snowy)?.snow, 1, `white ${name}`)
    assert.equal(crunch(way, snowy), true, `a crunch ${name}`)
  }
})
