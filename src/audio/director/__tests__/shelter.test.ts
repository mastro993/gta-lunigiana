import assert from "node:assert/strict"
import { test } from "node:test"

import { SR445, tunnelAt } from "../../../render/mouths/__tests__/tunnels.ts"
import { BELOW, BENEATH } from "../../../sim/__tests__/viaduct.ts"
import { atGrade, groundZ, terrainZ } from "../../../sim/map/ground.ts"
import { MAP } from "../../../sim/map/index.ts"
import { tileKey } from "../../../sim/map/kinds.ts"
import { setTileSource, tileFromDisk } from "../../../sim/map/source.ts"
import { dropTile, tilesOver } from "../../../sim/map/tiles.ts"
import { alongLane, laneOf, lanePoint } from "../../../sim/route.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { VEHICLES } from "../../../sim/vehicles.ts"
import { dbToGain, gainToDb, mixGain } from "../../acoustics.ts"
import { skyAt } from "../../index.ts"
import { rainQuiet } from "../../synth/rain.ts"
import { HELD, residentAround } from "../../testing.ts"
import type { Heard } from "../../types.ts"
import { rainDb, SHELTER } from "../levels.ts"
import { at, CALM, car, FRAME, GRAGNOLA, MEADOW, raining, rig, world } from "../testing.ts"

// The SR445's 172 m tunnel by Groppoli (src/render/mouths/__tests__/tunnels.ts), its middle 86 m from either mouth under 28 m of
// hill, and its viaduct west of Gragnola over the road under it (src/sim/__tests__/viaduct.ts), its slab 7.8 m across.
residentAround([SR445, BENEATH], HELD)

const [, id] = tunnelAt(SR445)
const east = MAP.derived.mouths.filter((m) => m.road === id).reduce((a, b) => (b.x > a.x ? b : a))
const [ox, oy] = [Math.cos(east.angle), Math.sin(east.angle)]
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
    const wet = { weather: raining(10) }
    assert.deepEqual(weatherAt(bore(-20), wet, driving), [
      "wind",
      "rain",
      ...(driving ? ["roof"] : []),
    ])
    assert.deepEqual(weatherAt(bore(-20), {}, driving), ["wind", "crickets"])
    for (const d of [SHELTER.deep, MIDDLE])
      for (const more of [wet, {}])
        assert.deepEqual(weatherAt(bore(d), more, driving), [], `${d} m in, driving ${driving}`)
  }
})

test("on a hot July afternoon the cicadas sing in the wood on a road tunnel's approach, not 50 m and more into it", () => {
  // 15:00 on 15 July under a clear sky, in the month's normal air: 31 °C at the mouth.
  const sky = skyAt(utcFromRome(daysFromCivil(2026, 7, 15) * DAY + 15 * 3600)),
    weather = { ...CALM, cloud: 0, anomaly: 0 }
  const cicadas = (d: number) => {
    const director = rig()
    director.hear(there(bore(d), { sky, weather }))
    return director.held().has("cicadas")
  }
  assert.deepEqual([-20, SHELTER.deep, MIDDLE].map(cicadas), [true, false, false])
})

test("walking into a road tunnel in the rain and back out, the rain fades out and comes back smoothly, by no more than 4% of its gain a metre", () => {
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
    assert.ok(step <= 0.04 * open, `${(step / open).toFixed(3)} of the open's gain at step ${k}`)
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

test("under a bridge's deck wider than 6 m the rain bed plays at least 6 dB under the rain beside it, and the roof of a car there does not drum", () => {
  const lane = laneOf(BELOW, true),
    start = alongLane(lane, BENEATH.x, BENEATH.y)
  /** The road below `metres` past BENEATH northward, on its own level under the deck. */
  const road = (metres: number) => {
    const at = lanePoint(lane, start + metres, 0)
    return { ...at, z: atGrade(at.x, at.y) }
  }
  // The deck spans the road below from about 5 m south of BENEATH to 1 m north of it.
  const under = road(-2),
    beside = road(-12)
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
