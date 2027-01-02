import assert from "node:assert/strict"
import { test } from "node:test"

import { atGrade, groundZ } from "../../../sim/map/ground.ts"
import { MAP } from "../../../sim/map/index.ts"
import { CROSSINGS } from "../../../sim/rail/crossings.ts"
import { serviceShare } from "../../../sim/rail/dynamics.ts"
import { LINES, pointAt } from "../../../sim/rail/lines.ts"
import { trainLength, TRAINS } from "../../../sim/rail/models.ts"
import { railBridge, RIOLO } from "../../../sim/rail/testing.ts"
import type { TrainMotionValue } from "../../../sim/schema.ts"
import { axesAt } from "../../../sim/view.ts"
import {
  absorptionAt,
  dbToGain,
  gainToDb,
  mixGain,
  panOf,
  spreading,
  sumDb,
} from "../../acoustics.ts"
import { curveAt, switchesBetween } from "../../places/track.ts"
import { heardCrossings, trainRevs } from "../../rail.ts"
import { engineTargets, timbre } from "../../synth/engine.ts"
import {
  axleOffsets,
  bogieOffsets,
  brakesQuiet,
  curveSquealQuiet,
  railsQuiet,
} from "../../synth/rail.ts"
import { residentAround } from "../../testing.ts"
import type { Heard } from "../../types.ts"
import { seatOf } from "../index.ts"
import { CAPS, echoes, ENGINE, type Level, LEVELS, MOST_DB, OWN_TRAIN_DB } from "../levels.ts"
import { rollingOf } from "../rail.ts"
import {
  away,
  beside,
  CALM,
  car,
  HOUSE_WALL,
  MEADOW,
  person,
  raining,
  rig,
  STATION,
  train,
  world,
} from "../testing.ts"

const LINE = LINES[0]!
/** The line's longest tunnel, from Equi Terme toward Pieve San Lorenzo. */
const LONGEST = LINE.tunnels.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a))
/** Deep in it: its middle, 1.6 km from either portal. */
const DEEP = Math.round((LONGEST.from + LONGEST.to) / 2)
/** An open stretch at grade by Equi Terme, straight and clear for 400 m: 100 m short of its platforms, toward the long tunnel. */
const OPEN = (() => {
  const equi = MAP.railway.stations.find((st) => st.name === "Equi Terme")!
  return Math.round(LONGEST.to < equi.s0 ? equi.s0 - 100 : equi.s1 + 100)
})()
const FAST = 80 / 3.6
/** A gain in dB, all under −45 dB alike: fainter than the beds, a voice fades out steeply into them. */
const audible = (gain: number): number => Math.max(-45, gainToDb(gain))

/** Where the tightest curve in the open on line 0 within 4 km of Monzone station starts (`curveAt`: 269 m, past Monzone toward Gragnola). */
const CURVE = (() => {
  let best = { s: 0, r: Infinity }
  for (let s = 0; s <= LINE.length; s += 2) {
    const at = pointAt(LINE, s),
      r = curveAt(LINE.index, s)
    if (Math.hypot(at.x - STATION.x, at.y - STATION.y) <= 4000 && !at.tunnel && r < best.r)
      best = { s, r }
  }
  return best.s
})()

test("a train's two power packs are heard from its end cars, the nearer one louder", () => {
  // The rear end car's middle is 9.8 m from the far nose: stand 15 m out beside it.
  const t = train(1, OPEN, { v: FAST, power: 0.8 })
  const director = rig()
  director.hear(world(beside(t.cars.at(-1)!.s, 15), { trains: [t] }))
  const front = director.held().get("engine:1:0"),
    rear = director.held().get("engine:1:1")
  assert.ok(front !== undefined && rear !== undefined)
  assert.ok(front.sound.kind === "engine" && front.sound.model === "atr220")
  assert.ok(
    gainToDb(rear.at.gain) - gainToDb(front.at.gain) > 6,
    `${front.at.gain} ${rear.at.gain}`,
  )
})

test("a train's wheels are a line source: abreast its rear car it rolls about as loud as abreast its middle", () => {
  const t = train(1, OPEN, { v: FAST }),
    middle = t.cars[1]!.s,
    rear = t.cars[2]!.s
  const heard = (s: number) => {
    const director = rig()
    director.hear(world(beside(s, 10), { trains: [t] }))
    return director.held().get("rails:1")!.at.gain
  }
  // A point source at the train's middle would be 6 dB down 18 m along.
  const drop = gainToDb(heard(middle)) - gainToDb(heard(rear))
  assert.ok(Math.abs(drop) < 2, `${drop}`)
  // Under a rail bridge 22 m over the valley a train rolls as far off as its height: as loud as 22 m beside it at grade, far
  // under 1.5 m beside it. Regression: the line's distance was the ground's alone, so under the deck it played 13 dB louder.
  const passing = (at: { readonly x: number; readonly y: number }, s: number) => {
    const director = rig()
    const listener = { ...at, z: atGrade(at.x, at.y), vx: 0, vy: 0, car: undefined, yaw: 0 }
    director.hear(world(at, { listener, trains: [train(1, s + 27.8, { v: FAST })] }))
    return gainToDb(director.held().get("rails:1")!.at.gain)
  }
  const under = passing(beside(railBridge(), 0), railBridge())
  assert.ok(Math.abs(under - passing(beside(OPEN, 22), OPEN)) < 6, `${under}`)
  assert.ok(passing(beside(OPEN, 1.5), OPEN) - under > 10, `${under}`)
  // The voice is given every axle and the switches round them: on open track none, as the rails are long welded, and over
  // Gragnola's loop its switch.
  const joints = (s: number) => {
    const director = rig()
    director.hear(world(beside(s, 10), { trains: [train(1, s, { v: FAST })] }))
    const rails = director.held().get("rails:1")!.sound
    assert.ok(rails.kind === "rails" && rails.axles.length === axleOffsets("atr220").length)
    assert.equal(rails.v, FAST)
    return rails.joints
  }
  assert.deepEqual(joints(OPEN), [])
  const loop = switchesBetween(0, OPEN, LINE.length)[0]!
  assert.deepEqual(joints(loop), [loop])
})

// The ATR 220's type test (ERATV 13-041-0001-7-001, TSI Noise 2011/229/EU by EN ISO 3095), 7.5 m from the track's centre and
// 1.2 m over the rail: starting at full power, LpAFmax 82 dB(A), the microphone 10 m ahead of the unit as it pulls away past it,
// so one pack is abreast and the other 36 m along; passing at 80 km/h, LpAeq 80 from its front passing to its rear, its packs
// near idle holding that speed (857 rpm, 21 % load: 15.4 dB(A) under full power, rendered), the wheels most of it.
test("a train plays the ATR 220's type test, starting and passing", () => {
  const atRange = (level: Level, r: number) => level.db - spreading(r, level.rMin)
  const standing = train(1, OPEN)
  const apart = Math.abs(standing.cars[0]!.s - standing.cars.at(-1)!.s)
  const starting = sumDb([
    atRange(ENGINE.atr220, 7.5),
    atRange(ENGINE.atr220, Math.hypot(7.5, apart)),
  ])
  assert.ok(Math.abs(starting - 82) < 0.5, `starting: ${starting} dB(A)`)
  const v = 80 / 3.6,
    cruise = { ...ENGINE.atr220, db: ENGINE.atr220.db - 15.4 }
  const mic = {
    ...beside(OPEN, 7.5),
    z: pointAt(LINES[0]!, OPEN).z + 1.2,
    vx: 0,
    vy: 0,
    right: { x: 1, y: 0 },
    absorption: absorptionAt(15),
  }
  const frames: Array<number> = []
  for (let nose = OPEN; nose <= OPEN + trainLength("atr220"); nose += 0.25) {
    const t = train(1, nose, { v })
    const [wheels, ...rest] = rollingOf(mic, t)
    assert.ok(wheels !== undefined && rest.length === 0, "all of it in the open")
    const r = Math.hypot(wheels.source.x - mic.x, wheels.source.y - mic.y, wheels.source.z - mic.z)
    const packs = [t.cars[0]!, t.cars.at(-1)!].map((car) =>
      atRange(cruise, Math.hypot(car.x - mic.x, car.y - mic.y, car.z + 0.8 - mic.z)),
    )
    frames.push(
      sumDb([wheels.level.db - spreading(r, wheels.level.rMin) - railsQuiet(v), ...packs]),
    )
  }
  const passing = sumDb(frames) - 10 * Math.log10(frames.length)
  assert.ok(Math.abs(passing - 80) < 0.3, `passing: ${passing} dB(A)`)
})

test("a train's brakes squeal braking to a stand, not at speed", () => {
  const director = rig()
  director.hear(world(beside(OPEN, 15), { trains: [train(1, OPEN, { v: 1, brake: 0.6 })] }))
  assert.ok(director.held().has("brakes:1"))
  director.hear(world(beside(OPEN, 15), { trains: [train(1, OPEN, { v: 12, brake: 0.6 })] }))
  assert.equal(director.held().has("brakes:1"), false)
})

// Regression: at the 91 dB(A) an ICE3's disc brakes measured 7.5 m off, held to 2 dB over gain 1, a train stopping beside the
// platform drowned the station, and the limiter took up to 0.7 dB of the whole mix.
test("a train's brakes squeal 35 dB under the measured level, chosen by ear: under gain 1 from the platform's edge, in an emergency stop and in the cab too", () => {
  const at7 = LEVELS.brakes.db - spreading(7.5, LEVELS.brakes.rMin)
  assert.ok(Math.abs(at7 - 56) <= 0.5, `${at7}`)
  /** What the voice puts out `metres` from a train at its loudest speed, its brakes at `brake`: its gain less what it plays under its nominal. */
  const plays = (metres: number, brake: number, mine = false) => {
    const director = rig(),
      ears = mine ? beside(OPEN - 2.5, 0) : beside(OPEN, metres)
    director.hear(
      world(ears, { trains: [train(1, OPEN, { v: 1, brake }, mine)] }, mine ? 1 : undefined),
    )
    const held = director.held().get("brakes:1")
    assert.ok(held?.sound.kind === "brakes", `${metres} m off at ${brake}`)
    return gainToDb(held.at.gain) - brakesQuiet(held.sound)
  }
  // An AI train's stop, at about 0.3 of the emergency rate, and an emergency stop; still heard 15 m off.
  assert.ok(plays(3.5, 0.3) < -8, `${plays(3.5, 0.3)}`)
  assert.ok(plays(3.5, 1) < -3, `${plays(3.5, 1)}`)
  assert.ok(plays(15, 0.3) < plays(3.5, 0.3) - 6, `${plays(15, 0.3)}`)
  // The player's own, on the full service brake.
  const own = plays(0, serviceShare(TRAINS.atr220), true)
  assert.ok(own < -5 && own > -10, `${own}`)
})

test("a train's brakes hiss once as they release from holding it, from its wheels: not while they hold, nor easing off a light brake", () => {
  const hold = serviceShare(TRAINS.atr220),
    director = rig(),
    near = beside(OPEN, 15)
  const hear = (motion: Partial<TrainMotionValue>, id = 1) =>
    director.hear(world(near, { trains: [train(id, OPEN, motion)] }))
  hear({ brake: hold })
  hear({ brake: hold })
  assert.equal(director.take("airBrake").length, 0, "held at a stand")
  hear({ brake: hold - 0.01, power: 0.01 })
  const [hiss, ...more] = director.take("airBrake")
  assert.ok(hiss !== undefined && more.length === 0 && hiss.at.gain > 0)
  // From where its wheels roll.
  const ears = {
      ...near,
      z: groundZ(near.x, near.y) + 1.6,
      vx: 0,
      vy: 0,
      right: axesAt(0).right,
      absorption: absorptionAt(15),
    },
    wheels = rollingOf(ears, train(1, OPEN))[0]!.source
  assert.ok(Math.abs(hiss.at.pan - panOf(wheels.x - ears.x, wheels.y - ears.y, ears.right)) < 1e-9)
  hear({ brake: hold / 2, power: 0.3 })
  hear({ brake: 0, power: 0.6 })
  assert.equal(director.take("airBrake").length, 0, "once per release")
  // The AI driver easing off a tenth of the emergency rate at speed vents nothing; nor does a train first heard releasing.
  hear({ v: FAST, brake: 0.1 })
  hear({ v: FAST, brake: 0.05 })
  hear({ brake: hold / 2 }, 2)
  assert.equal(director.take("airBrake").length, 0)
  // The emergency brake easing back to the hold still holds it: no vent until it falls under the hold, then one. Regression:
  // every frame it fell above the hold vented, 23 times at 60 fps from an emergency stop.
  for (const brake of [1, 0.95, 0.9, 0.85, 0.8, hold, hold]) hear({ brake })
  assert.equal(director.take("airBrake").length, 0, "easing back to the hold")
  for (const brake of [1, 0.9, 0.8, hold - 0.02, hold - 0.1, 0.4]) hear({ brake, power: 0.2 })
  assert.equal(director.take("airBrake").length, 1, "released from the emergency brake")
  // The player's own train vents through its cab.
  const cab = rig()
  for (const brake of [hold, 0])
    cab.hear(world(beside(OPEN - 2.5, 0), { trains: [train(1, OPEN, { brake }, true)] }, 1))
  const [own] = cab.take("airBrake")
  assert.ok(own !== undefined && own.at.cutoff <= 1200, JSON.stringify(own?.at))
})

test("a train's wheels squeal round a tight curve on dry rail, from the bogie on it: not on a straight, standing, or on wet or snowy rail", () => {
  // Only its leading bogie on the curve, just in.
  const nose = CURVE + 1 + bogieOffsets("atr220")[0]!
  const round = (motion: Parameters<typeof train>[2], weather = CALM, s = CURVE + 1) => {
    const director = rig()
    director.hear(world(beside(s, 15), { trains: [train(1, nose, motion)], weather }))
    return director.held().get("curveSqueal:1")
  }
  const squeal = round({ v: 15 })
  assert.ok(squeal?.sound.kind === "curveSqueal", JSON.stringify(squeal))
  assert.equal(squeal.sound.radius, curveAt(LINE.index, CURVE + 1))
  assert.ok(squeal.sound.radius < 300)
  assert.equal(round({ v: 0 }), undefined)
  assert.equal(round({ v: 15 }, { ...CALM, wet: 1 }), undefined)
  assert.equal(round({ v: 15 }, { ...CALM, snowLine: 0 }), undefined, "under snow")
  // From that bogie: heard 15 m beside the train's rear, it pans toward the bogie 42 m ahead. Regression: it came from the train's
  // nearest point, straight beside the listener.
  const rear = round({ v: 15 }, CALM, nose - 45)!,
    ears = beside(nose - 45, 15),
    bogie = pointAt(LINE, nose - bogieOffsets("atr220")[0]!)
  assert.ok(
    Math.abs(rear.at.pan - panOf(bogie.x - ears.x, bogie.y - ears.y, axesAt(0).right)) < 1e-9,
    `${rear.at.pan}`,
  )
  const director = rig()
  director.hear(world(beside(OPEN, 15), { trains: [train(1, OPEN, { v: 15 })] }))
  assert.equal(director.held().has("curveSqueal:1"), false)
  // The player's own from its cab, as its brakes are: at its seat's level, through the cab's 1.2 kHz.
  const mine = rig()
  mine.hear(world(beside(nose - 2.5, 0), { trains: [train(1, nose, { v: 15 }, true)] }, 1))
  const own = mine.held().get("curveSqueal:1")!.at
  assert.ok(own.cutoff <= 1200, `${own.cutoff}`)
  assert.ok(Math.abs(own.gain - mixGain(OWN_TRAIN_DB.squeal, 0)) < 1e-9, `${gainToDb(own.gain)}`)
})

// Regression: at the 100 dB(A) measured 7.5 m from tight curves it played 8.8 dB over gain 1 from 15 m, drowned the train's wheels
// and packs, and the limiter took up to 9 dB of the whole mix.
test("a train's wheels squealing round a curve play 25 dB under the measured level, chosen by ear: under gain 1 from 15 m, at their cap close by", () => {
  const nose = CURVE + 1 + bogieOffsets("atr220")[0]!
  /** What the voice puts out at `metres` from the curve: its gain less what it plays under its nominal. */
  const plays = (metres: number) => {
    const director = rig()
    director.hear(world(beside(CURVE + 1, metres), { trains: [train(1, nose, { v: 15 })] }))
    const held = director.held().get("curveSqueal:1")!
    assert.ok(held.sound.kind === "curveSqueal")
    return gainToDb(held.at.gain) - curveSquealQuiet(held.sound)
  }
  const at7 = LEVELS.curveSqueal.db - spreading(7.5, LEVELS.curveSqueal.rMin)
  assert.ok(Math.abs(at7 - 75) <= 0.5, `${at7}`)
  assert.ok(plays(15) < -3, `${plays(15)}`)
  assert.ok(Math.abs(plays(3.5) - MOST_DB.curveSqueal) < 1e-9, `${plays(3.5)}`)
})

test("in a train's cab the ears ride over its rails, on a rail bridge 20 m over the valley too, behind the cab", () => {
  const t = train(1, railBridge(), {}, true),
    cab = beside(railBridge() - 2.5, 0)
  const heard = world(cab, { trains: [t] }, 1)
  const seat = seatOf(heard)
  assert.ok(Math.abs(seat.ground - (t.cab + 1.2)) < 1e-9 && seat.inside === "atr220")
  // Regression: the ears fell to the valley floor under the deck (no vehicle had the listener's id).
  assert.ok(seat.ground - atGrade(cab.x, cab.y) > 15, `${seat.ground - atGrade(cab.x, cab.y)}`)
})

test("the player hears their own train through its cab: its engines from under the end cars, the near one louder, dulled", () => {
  const t = train(1, OPEN, { v: FAST, power: 1 }, true),
    director = rig()
  director.hear(world(beside(OPEN - 2.5, 0), { trains: [t] }, 1))
  const front = director.held().get("engine:1:0")!,
    rear = director.held().get("engine:1:1")!
  assert.ok(front.at.cutoff <= 1200 && rear.at.cutoff <= 1200)
  assert.ok(front.at.gain > rear.at.gain)
  assert.ok(director.held().get("rails:1")!.at.cutoff <= 1200)
})

test("getting into a train's cab and out of it, its steel crew door opens and closes as a car's does, heard bare", () => {
  const director = rig(),
    door = beside(OPEN - 2.5, 2),
    cab = beside(OPEN - 2.5, 0)
  const onFoot = () =>
    world(door, { trains: [train(1, OPEN)], people: [person(1, door, { player: true })] })
  const riding = () => world(cab, { trains: [train(1, OPEN, {}, true)] }, 1)
  const slams = () =>
    director
      .take("door")
      .flatMap((p) =>
        p.sound.kind === "door"
          ? [{ ...p.sound, delay: p.delay, bare: p.at.cutoff > 1200, db: gainToDb(p.at.gain) }]
          : [],
      )
  director.hear(onFoot())
  assert.deepEqual(slams(), [])
  director.hear(riding())
  const getIn = slams()
  assert.deepEqual(
    getIn.map(({ kind, model, open, delay, bare }) => ({ kind, model, open, delay, bare })),
    [
      { kind: "door", model: "truck", open: true, delay: 0, bare: true },
      { kind: "door", model: "truck", open: false, delay: 0.7, bare: true },
    ],
  )
  director.hear(riding(), 30)
  assert.deepEqual(slams(), [], "riding on")
  director.hear(onFoot())
  const getOut = slams()
  assert.deepEqual(
    getOut.map((s) => [s.model, s.open]),
    [
      ["truck", true],
      ["truck", false],
    ],
  )
  // Beside the ears either way, as a car's door is. Regression: from the cab it played from a person's height over the
  // listener's footing, 1.8 m from the ears, 5 dB under the door getting out.
  assert.ok(Math.abs(getIn[0]!.db - getOut[0]!.db) < 0.5, `${getIn[0]!.db} ${getOut[0]!.db}`)
  // Its power packs idle whoever drives: no starter.
  assert.equal(director.take("ignition").length, 0)
})

// Regression: heard through the cab's 24 dB as the 97 dB sources they are outside, compressed by the mix,
// the train's own engines idled 13.8 dB under the wind bed and the cab played 24–25 dB under a car's seat.
test("from its cab the player's own train idles about as loud as a car's own engine idles, over the wind, and runs louder", () => {
  // Each voice's gain less what its own gain law takes off (`engineTargets`), as the cab was tuned on the meter.
  const plays = (held: ReturnType<ReturnType<typeof rig>["held"]>, key: string, quiet: number) =>
    gainToDb(held.get(key)!.at.gain) - quiet
  const gainLaw = (model: "panda" | "atr220", rpm: number, load: number) =>
    gainToDb((0.5 * timbre(model).trim) / engineTargets(timbre(model), rpm, load, false, 0.5).gain)
  const seat = rig(),
    panda = car(1, "panda", MEADOW, { mine: true })
  seat.hear(world(MEADOW, { vehicles: [panda] }, 1), 240)
  const carIdle = plays(seat.held(), "engine:1", gainLaw("panda", panda.rpm, panda.load))
  const cab = (power: number, v: number) => {
    const director = rig()
    director.hear(world(beside(OPEN - 2.5, 0), { trains: [train(1, OPEN, { v, power }, true)] }, 1))
    return director.held()
  }
  const idle = trainRevs(TRAINS.atr220.engine, 0),
    idling = cab(0, 0)
  const packIdle = plays(idling, "engine:1:0", gainLaw("atr220", idle.rpm, idle.load))
  assert.ok(packIdle > carIdle - 3, `the cab idles at ${packIdle} dB, a car's seat at ${carIdle}`)
  assert.ok(packIdle > plays(idling, "wind", 0) + 3, "the engines over the wind")
  // Under full power the pack plays its nominal: as loud as a car's engine at its redline, dulled by the cab.
  const full = cab(1, FAST).get("engine:1:0")!
  assert.ok(gainToDb(full.at.gain) > packIdle + 6 && full.at.cutoff <= 1200)
})

test("H in a train's cab holds its horn's high tone and N the low one, one at a time and as loud, through the cab; an AI train's whistle 20 m away plays at its cap and echoes", () => {
  const t = train(1, OPEN, {}, true),
    cab = beside(OPEN - 2.5, 0)
  const director = rig()
  /** The horns held with the keys as given, in the cab or on foot beside it. */
  const horns = (keys: Partial<Pick<Heard, "horn" | "lowHorn">>, aboard = true) => {
    director.hear(
      aboard
        ? world(cab, { trains: [t], ...keys }, 1)
        : world(cab, { trains: [train(1, OPEN)], ...keys }),
    )
    return [...director.held().values()].filter(({ sound }) => sound.kind === "trainHorn")
  }
  const [horn, ...others] = horns({ horn: true })
  assert.ok(horn !== undefined && horn.at.cutoff <= 1200 && horn.at.gain > 1)
  assert.deepEqual([horn.sound, others], [{ kind: "trainHorn", tone: "high" }, []])
  assert.deepEqual(horns({ lowHorn: true }), [
    { sound: { kind: "trainHorn", tone: "low" }, at: horn.at },
  ])
  // Both held: the lever stands at one of them.
  assert.deepEqual(horns({ horn: true, lowHorn: true }), [horn])
  assert.deepEqual(horns({}), [])
  // On foot neither sounds a train's horn.
  assert.deepEqual(horns({ horn: true, lowHorn: true }, false), [])

  const at = away(MEADOW, 20)
  const ai = rig()
  ai.hear(
    world(MEADOW, {
      happenings: [
        { kind: "whistle", train: 9, x: at.x, y: at.y, z: groundZ(at.x, at.y), urgent: true },
      ],
    }),
  )
  const [direct] = ai.take("trainHonk")
  assert.ok(direct?.sound.kind === "trainHonk" && direct.sound.urgent)
  // Regression: 130 dB at 1 m, it played 14 dB over gain 1 from here.
  assert.ok(Math.abs(direct.at.gain - dbToGain(MOST_DB.trainHonk)) < 1e-9, `${direct.at.gain}`)
  assert.ok(echoes(direct.sound))
  // Regression: the cab's horn played 8.3 dB over gain 1, louder from the sealed cab than an AI train's beside the train.
  assert.ok(horn.at.gain <= direct.at.gain, `the cab ${horn.at.gain}, beside ${direct.at.gain}`)
})

// Regression: played at the box's centre, Via Riolo's bell came 15.6 dB over its level at the posts there and ducked the whole
// mix 8.8 dB on every stroke.
test("a level crossing's bell is no louder at its box's centre than at its arms' posts, where its bells stand", () => {
  const box = CROSSINGS[RIOLO]!,
    ringing = heardCrossings(
      CROSSINGS.map(() => ({ phase: "warning" as const, since: 0, from: 0, demanded: 0 })),
      10,
    ).filter((c) => c.id === RIOLO)
  const at = (p: { readonly x: number; readonly y: number }) => {
    const director = rig()
    director.hear(world(p, { crossings: ringing }))
    return gainToDb(director.held().get(`plBell:${RIOLO}`)!.at.gain)
  }
  const posts = ringing[0]!.posts,
    centre = at(box),
    out = at(away(box, posts))
  assert.ok(posts > 3, `its posts ${posts.toFixed(1)} m out`)
  assert.ok(
    centre - out < 1.5,
    `centre ${centre.toFixed(1)} dB, ${posts.toFixed(1)} m out ${out.toFixed(1)} dB`,
  )
  assert.ok(at(away(box, 3 * posts)) < out - 6, "and fades beyond them")
})

test("a level crossing's bell rings from its box while it says so, one voice per box, two at most", () => {
  const box = (id: number, metres: number, ringing = true) => ({
    id,
    ...away(MEADOW, metres),
    posts: 5,
    ringing,
  })
  const director = rig()
  director.hear(world(MEADOW, { crossings: [box(0, 30)] }))
  const bell = director.held().get("plBell:0")
  assert.ok(bell?.sound.kind === "plBell" && bell.at.pan > 0)
  director.hear(world(MEADOW, { crossings: [box(0, 30, false)] }))
  assert.equal(director.held().has("plBell:0"), false)
  director.hear(world(MEADOW, { crossings: [box(0, 30), box(1, 40), box(2, -50)] }))
  assert.equal(
    [...director.held().keys()].filter((k) => k.startsWith("plBell")).length,
    CAPS.plBell,
  )
})

// Regression: the wind bed blew in the bore as loud as the own wheels, and they lost 4.5 dB to the ground
// effect, the path's ends both under the terrain.
test("riding through a tunnel no wind, rain or crickets play, the cab's horn rings with the bore's reverb, and the own wheels roll as loud as in the open", () => {
  const ride = (s: number) => {
    const director = rig()
    director.hear({
      ...world(
        beside(s - 2.5, 0),
        { trains: [train(1, s, { v: FAST, power: 1 }, true)], weather: raining(10) },
        1,
      ),
      horn: true,
    })
    return { held: director.held(), bore: director.bore() }
  }
  const bore = ride(DEEP),
    open = ride(OPEN)
  assert.ok(open.held.has("wind") && open.held.has("rain"))
  assert.deepEqual(
    ["wind", "rain", "roof", "crickets"].filter((k) => bore.held.has(k)),
    [],
  )
  const wheels = (ridden: typeof bore) => gainToDb(ridden.held.get("rails:1")!.at.gain)
  assert.ok(Math.abs(wheels(bore) - wheels(open)) < 0.5, `${wheels(bore)} ${wheels(open)}`)
  // The bore's tail comes back through the cab, as a street's would; none in the open.
  const horn = (ridden: typeof bore) => ridden.held.get("trainHorn:1:high")!.at.wet
  assert.ok(bore.bore === 1 && horn(bore) > 0.25, `${horn(bore)}`)
  assert.ok(open.bore === 0 && horn(open) === 0, `${horn(open)}`)
})

// Regression: a train wholly in a tunnel radiated its whole length from one portal, and none of it while a
// car was in the open, so the wheels jumped 2.4–2.8 dB as its last car went in, and fell 9–16 dB as its nose left a short tunnel.
test("a train's wheels roll on with no jump as its cars pass into and out of a tunnel's portals", () => {
  for (const tunnel of LINE.tunnels.filter((t) => t.to - t.from < 300))
    for (const portal of [tunnel.from, tunnel.to])
      for (const off of [20, 40, 60]) {
        const ears = beside(portal - 15, off)
        let last: number | undefined
        for (let s = portal - 20; s <= portal + 80; s += FAST / 60) {
          const director = rig()
          director.hear(world(ears, { trains: [train(1, s, { v: FAST })] }))
          const level = audible(director.held().get("rails:1")?.at.gain ?? 0)
          if (last !== undefined)
            assert.ok(
              Math.abs(level - last) < 3,
              `${(level - last).toFixed(2)} dB at s ${s.toFixed(1)}, ${off} m off the portal at ${portal}`,
            )
          last = level
        }
      }
})

// Regression: the wheels borrowed the path of the car they were heard from, so they stepped 16 dB as that point passed from car
// to car into a tunnel.
test("a train's wheels fade into a tunnel 44 m off its portal at most 3 dB a frame", () => {
  // The tunnel past Minucciano-Pieve-Casola's platforms toward Equi Terme, entered at its near portal.
  const minucciano = MAP.railway.stations.find((st) => st.name === "Minucciano-Pieve-Casola")!
  const portal = LINE.tunnels.find((t) => t.from > minucciano.s1)!.from,
    ears = beside(portal, 44)
  residentAround([ears], 400)
  const director = rig(),
    gains: Array<number> = []
  for (let s = portal - 60; s <= portal + 120; s += FAST / 60) {
    director.hear(world(ears, { trains: [train(1, s, { v: FAST })] }))
    gains.push(audible(director.held().get("rails:1")?.at.gain ?? 0))
  }
  for (let i = 1; i < gains.length; i++)
    assert.ok(Math.abs(gains[i]! - gains[i - 1]!) <= 3, `frame ${i}: ${gains[i - 1]} → ${gains[i]}`)
})

test("a train deep in the long tunnel is not heard through 440 m of hill; one in a short tunnel is heard from its portal", () => {
  const deep = DEEP,
    over = pointAt(LINE, deep)
  const director = rig()
  director.hear(world(over, { trains: [train(1, deep, { v: FAST, power: 1 })] }))
  // Regression: through the hill its wheels and engines were only 15 dB down.
  assert.deepEqual(
    [...director.held().keys()].filter((k) => /^(engine:1:|rails:1|brakes:1)/.test(k)),
    [],
  )

  // Off a portal of the 271 m tunnel past Equi Terme, the train wholly in it, its nose 60 m in toward +s: heard from the portal,
  // not from where it is, and quieter than straight through the hill.
  const tunnel = LINE.tunnels.find((t) => t.to - t.from > 250 && t.to - t.from < 300)!,
    s = tunnel.from + 70,
    ears = beside(tunnel.from - 10, 30),
    t = train(1, s, { v: FAST, power: 1 })
  const short = rig()
  short.hear(world(ears, { trains: [t] }))
  const rails = short.held().get("rails:1"),
    pack = short.held().get("engine:1:0")
  assert.ok(rails !== undefined && pack !== undefined, "heard")
  const right = axesAt(0).right,
    portal = pointAt(LINE, tunnel.from),
    middle = t.cars[1]!
  const from = panOf(portal.x - ears.x, portal.y - ears.y, right),
    straight = panOf(middle.x - ears.x, middle.y - ears.y, right)
  assert.ok(
    Math.abs(rails.at.pan - from) < Math.abs(rails.at.pan - straight),
    `${rails.at.pan}: the portal's ${from}, the train's ${straight}`,
  )
  // Its rear pack, nearer the portal, is the louder.
  assert.ok(short.held().get("engine:1:1")!.at.gain > pack.at.gain)
})

// Regression: rewritten as the car's own wall hit, the crash lost the train, so the player driving it heard
// it through the cab at −2.6 dB with a 1.2 kHz lowpass, where their own car's crash plays open at the cap.
test("a car the player's own train strikes crashes and grinds along it as the player's own hit: open, the crash at its cap", () => {
  const t = train(1, OPEN, { v: FAST }, true),
    cab = beside(OPEN - 2.5, 0),
    at = beside(OPEN - 1, 1.6)
  const hit = (speed: number) => ({
    kind: "impact" as const,
    hit: "wall" as const,
    x: at.x,
    y: at.y,
    speed,
    mass: 1,
    car: 7,
    other: 1,
    material: "sheet" as const,
    body: { model: "panda" as const, zone: "side" as const },
  })
  const director = rig()
  director.hear(world(cab, { trains: [t], happenings: [hit(20)] }, 1))
  const [crash] = director.take("crash")
  assert.ok(crash?.at.cutoff === 20000, `${crash?.at.cutoff}`)
  assert.ok(Math.abs(crash.at.gain - dbToGain(MOST_DB.crash)) < 1e-9, `${crash.at.gain}`)
  // Dragged along beside the train it grinds, a soft contact a step, heard as the player's own car's scrape.
  const dragged = car(7, "panda", at, { vx: FAST, vy: 0 })
  director.hear(world(cab, { trains: [t], vehicles: [dragged], happenings: [hit(1)] }, 1))
  assert.equal(director.held().get("scrape:7")?.at.cutoff, 20000)
})

test("a vehicle's crash into a train rings its steel, not the wall beside it; a person a train strikes thuds and groans", () => {
  const director = rig()
  director.hear(
    world(away(HOUSE_WALL, 10), {
      happenings: [
        {
          kind: "impact",
          hit: "wall",
          x: HOUSE_WALL.x,
          y: HOUSE_WALL.y,
          speed: 10,
          mass: 1.015,
          car: 1,
          material: "sheet",
          body: { model: "panda", zone: "front" },
        },
      ],
    }),
  )
  const [crash] = director.take("crash")
  assert.ok(
    crash?.sound.kind === "crash" &&
      crash.sound.against.kind === "wall" &&
      crash.sound.against.material === "sheet",
  )
  const at = away(MEADOW, 10),
    hurt = rig()
  hurt.hear(
    world(MEADOW, {
      people: [person(5, at, { down: true })],
      happenings: [
        { kind: "impact", hit: "person", x: at.x, y: at.y, speed: 15, mass: 108, car: 1, other: 5 },
      ],
    }),
  )
  assert.equal(hurt.take("thud").length, 1)
  assert.equal(hurt.take("groan").length, 1)
})
