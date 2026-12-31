import assert from "node:assert/strict"
import { test } from "node:test"

import { groundZ } from "../../../sim/map/ground.ts"
import { MAP } from "../../../sim/map/index.ts"
import { CROSSINGS } from "../../../sim/rail/crossings.ts"
import { LINES, pointAt } from "../../../sim/rail/lines.ts"
import { TRAINS } from "../../../sim/rail/models.ts"
import { railBridge, RIOLO } from "../../../sim/rail/testing.ts"
import { axesAt, followYaw } from "../../../sim/view.ts"
import { absorptionAt, dbToGain, gainToDb, panOf, spreading } from "../../acoustics.ts"
import { skyAt } from "../../index.ts"
import { curveAt, switchesBetween } from "../../places/track.ts"
import { heardCrossings, trainRevs } from "../../rail.ts"
import { engineTargets, timbre } from "../../synth/engine.ts"
import { axleOffsets, bogieOffsets } from "../../synth/rail.ts"
import { residentAround } from "../../testing.ts"
import { seatOf } from "../index.ts"
import { CAPS, echoes, LEVELS, MOST_DB } from "../levels.ts"
import { rollingOf } from "../rail.ts"
import {
  at,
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
    director.hear(world(at, { trains: [train(1, s + 27.8, { v: FAST })] }))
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

test("a train's brakes squeal braking to a stand, not at speed", () => {
  const director = rig()
  director.hear(world(beside(OPEN, 15), { trains: [train(1, OPEN, { v: 2, brake: 0.6 })] }))
  assert.ok(director.held().has("brakes:1"))
  director.hear(world(beside(OPEN, 15), { trains: [train(1, OPEN, { v: 12, brake: 0.6 })] }))
  assert.equal(director.held().has("brakes:1"), false)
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
  // The player's own, from under the cab, through it.
  const mine = rig()
  mine.hear(world(beside(nose - 2.5, 0), { trains: [train(1, nose, { v: 15 }, true)] }, 1))
  assert.ok(mine.held().get("curveSqueal:1")!.at.cutoff <= 1200)
  // At its loudest, 100 dB(A) 7.5 m from the track: the lower end of the 100–110 measured round tight curves.
  const at7 = LEVELS.curveSqueal.db - spreading(7.5, LEVELS.curveSqueal.rMin)
  assert.ok(Math.abs(at7 - 100) <= 0.5, `${at7}`)
})

test("in a train's cab the ears ride over its rails, on a rail bridge 20 m over the valley too, behind the cab", () => {
  const t = train(1, railBridge(), {}, true),
    cab = beside(railBridge() - 2.5, 0)
  const heard = world(cab, { trains: [t] }, 1)
  const seat = seatOf(heard)
  assert.ok(Math.abs(seat.ground - (t.cab + 1.2)) < 1e-9 && seat.inside === "atr220")
  // Regression: the ears fell to the valley floor under the deck (no vehicle had the listener's id).
  assert.ok(seat.ground - groundZ(cab.x, cab.y) > 15, `${seat.ground - groundZ(cab.x, cab.y)}`)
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

test("H in a train's cab holds its horn, through the cab; an AI train's whistle 20 m away plays at its cap and echoes", () => {
  const t = train(1, OPEN, {}, true),
    cab = beside(OPEN - 2.5, 0)
  const director = rig()
  director.hear({ ...world(cab, { trains: [t] }, 1), horn: true })
  const horn = director.held().get("trainHorn:1")
  assert.ok(horn !== undefined && horn.at.cutoff <= 1200 && horn.at.gain > 1)
  director.hear(world(cab, { trains: [t] }, 1))
  assert.equal(director.held().has("trainHorn:1"), false)
  // On foot H sounds no train's horn.
  director.hear({ ...world(cab, { trains: [train(1, OPEN)] }), horn: true })
  assert.equal(director.held().has("trainHorn:1"), false)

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
  const horn = (ridden: typeof bore) => ridden.held.get("trainHorn:1")!.at.wet
  assert.ok(bore.bore === 1 && horn(bore) > 0.25, `${horn(bore)}`)
  assert.ok(open.bore === 0 && horn(open) === 0, `${horn(open)}`)
})

// Regression: a train wholly in a tunnel radiated its whole length from one portal, and none of it while a
// car was in the open, so the wheels jumped 2.4–2.8 dB as its last car went in, and fell 9–16 dB as its nose left a short tunnel.
test("a train's wheels roll on with no jump as its cars pass into and out of a tunnel's portals", () => {
  for (const tunnel of LINE.tunnels.filter((t) => t.to - t.from < 300))
    for (const portal of [tunnel.from, tunnel.to])
      for (const off of [20, 40, 60]) {
        const ears = {
          ...beside(portal - 15, off),
          vx: 0,
          vy: 0,
          right: { x: 1, y: 0 },
          absorption: absorptionAt(15),
        }
        const z = groundZ(ears.x, ears.y) + 1.6
        let last: number | undefined
        for (let s = portal - 20; s <= portal + 80; s += FAST / 60) {
          const rolling = rollingOf({ ...ears, z }, train(1, s, { v: FAST }))
          const { source } = rolling!,
            r = Math.hypot(source.x - ears.x, source.y - ears.y, source.z - z)
          const level = rolling!.level.db - rolling!.loss - spreading(r, rolling!.level.rMin)
          if (last !== undefined)
            assert.ok(
              Math.abs(level - last) < 1,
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
    gains.push(gainToDb(director.held().get("rails:1")!.at.gain))
  }
  for (let i = 1; i < gains.length; i++)
    assert.ok(Math.abs(gains[i]! - gains[i - 1]!) <= 3, `frame ${i}: ${gains[i - 1]} → ${gains[i]}`)
})

test("a train deep in the long tunnel is not heard through 440 m of hill; one in a short tunnel is heard from its portal, not through the hill over it", () => {
  const deep = DEEP,
    over = pointAt(LINE, deep)
  const director = rig()
  director.hear(world(over, { trains: [train(1, deep, { v: FAST, power: 1 })] }))
  // Regression: through the hill its wheels and engines were only 15 dB down.
  assert.deepEqual(
    [...director.held().keys()].filter((k) => /^(engine:1:|rails:1|brakes:1)/.test(k)),
    [],
  )

  // Over the middle of the 271 m tunnel past Equi Terme, 37 m of rock over it: the train wholly in the tunnel, its nose 60 m on
  // toward +s, each car heard at its nearer portal.
  const tunnel = LINE.tunnels.find((t) => t.to - t.from > 250 && t.to - t.from < 300)!,
    middle = (tunnel.from + tunnel.to) / 2
  const t = train(1, middle + 60, { v: FAST, power: 1 }),
    top = pointAt(LINE, middle)
  // A view whose screen-right runs along the line, so the portals sit hard left and right of the ears.
  const yaw = followYaw(top.angle + Math.PI / 2),
    right = axesAt(yaw).right
  assert.ok(right.x * Math.cos(top.angle) + right.y * Math.sin(top.angle) > 0.99)
  // At night in still air the background is the stillest, 28 dB, whatever the hill's usual wind: the train, 20.1 dB at the
  // ears through its portal 137 m off, is held 7 dB over the masking cull, and so is its cab's power pack through the portal.
  const short = rig(),
    heard = world(top, { trains: [t], sky: skyAt(at(23)), weather: { ...CALM, wind: 0 } })
  short.hear({ ...heard, listener: { ...heard.listener, yaw } })
  const rails = short.held().get("rails:1")
  assert.ok(rails !== undefined, "heard")
  const portals = [tunnel.from, tunnel.to].map((s) => {
    const p = pointAt(LINE, s)
    return panOf(p.x - top.x, p.y - top.y, right)
  })
  assert.ok(Math.abs(Math.abs(rails.at.pan) - 0.85) < 0.05, `${rails.at.pan} ${portals}`)
  // Its cab's power pack, 85 m from the nearer portal, through it: quieter than straight through the 37 m of rock over it.
  const open = rig()
  open.hear({
    ...heard,
    trains: [{ ...t, cars: t.cars.map((car) => ({ ...car, tunnel: false })) }],
    listener: { ...heard.listener, yaw },
  })
  const through = gainToDb(open.held().get("engine:1:0")!.at.gain),
    portal = gainToDb(short.held().get("engine:1:0")!.at.gain)
  assert.ok(portal < through - 3, `${portal} ${through}`)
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
