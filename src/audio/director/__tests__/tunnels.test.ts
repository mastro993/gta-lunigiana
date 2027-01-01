import assert from "node:assert/strict"
import { test } from "node:test"

import { SR445, tunnelAt } from "../../../render/mouths/__tests__/tunnels.ts"
import { groundZ } from "../../../sim/map/ground.ts"
import { MAP } from "../../../sim/map/index.ts"
import { LINES, pointAt } from "../../../sim/rail/lines.ts"
import { VEHICLES } from "../../../sim/vehicles.ts"
import { gainToDb } from "../../acoustics.ts"
import { HELD, residentAround } from "../../testing.ts"
import { beside, CALM, car, FRAME, FULL, rig, train, world } from "../testing.ts"

// The SR445's 172 m tunnel by Groppoli (src/render/mouths/__tests__/tunnels.ts), and the Lucca–Aulla's shortest, 67 m.
const LINE = LINES[0]!,
  SHORT = LINE.tunnels.reduce((a, b) => (b.to - b.from < a.to - a.from ? b : a)),
  // The first ends at its one mouth: it starts off the line.
  FIRST = LINE.tunnels[0]!
residentAround([SR445, beside(SHORT.from, 0), beside(FIRST.to, 0)], HELD)

const [road, id] = tunnelAt(SR445)
const east = MAP.derived.mouths.filter((m) => m.road === id).reduce((a, b) => (b.x > a.x ? b : a))
const [ox, oy] = [Math.cos(east.angle), Math.sin(east.angle)]
/** Its length, m. */
const LONG = Math.hypot(road.pts[0]! - road.pts.at(-2)!, road.pts[1]! - road.pts.at(-1)!)
const WEST = MAP.derived.mouths.find((m) => m.road === id && m !== east)!.z
/** The road's surface `d` m in from the tunnel's east mouth (out of it where negative), `side` m to its right. */
const bore = (d: number, side = 0) => {
  const x = east.x - ox * d - oy * side,
    y = east.y - oy * d + ox * side
  // The west mouth lies 2.7 m under this one: the ground on the road's own level, not the hill's.
  return { x, y, z: groundZ(x, y, east.z + ((WEST - east.z) * d) / LONG) }
}
type Spot = ReturnType<typeof bore>

/** A Panda's engine and horn at `source` heard from `ears`, dB of gain, once settled. */
const heardAt = (ears: Spot, source: Spot, weather = CALM) => {
  const director = rig(),
    panda = car(1, "panda", source, { z: source.z + VEHICLES.panda.cg, ...FULL }),
    heard = world(ears, {
      weather,
      vehicles: [panda],
      happenings: [{ kind: "honk", car: 1, model: "panda", x: source.x, y: source.y }],
    })
  director.hear({ ...heard, listener: { ...heard.listener, z: ears.z } })
  const [horn] = director.take("honk")
  assert.ok(horn !== undefined)
  return { horn: gainToDb(horn.at.gain), engine: director.held().get("engine:1")?.at.gain ?? 0 }
}

/** The most `levels` steps from one to the next, dB. */
const worstStep = (levels: ReadonlyArray<number>): number =>
  Math.max(...levels.slice(1).map((level, k) => Math.abs(level - levels[k]!)))
/** Metre by metre from 8.5 m out of a mouth to 8.5 m in: never on the mouth itself. */
const ACROSS = Array.from({ length: 18 }, (_, k) => k - 8.5)

// Regression: only ears inside the bore heard along it, so a horn 20 m in jumped 20.7 dB as they crossed the mouth.
test("a horn in a road tunnel runs on as the ears pass its mouth, no step over 3 dB a metre, snow outside or not", () => {
  for (const weather of [CALM, { ...CALM, snowLine: 0 }])
    for (const d of [20, 40]) {
      const step = worstStep(ACROSS.map((at) => heardAt(bore(at), bore(d), weather).horn))
      assert.ok(step <= 3, `${step.toFixed(1)} dB a metre, the horn ${d} m in`)
    }
})

test("a horn runs on as its car passes a road tunnel's mouth, no step over 3 dB a metre, heard from before the mouth, beside it and inside", () => {
  for (const [name, ears] of Object.entries({
    before: bore(-25),
    beside: bore(-10, 20),
    inside: bore(20),
  })) {
    const step = worstStep(ACROSS.map((at) => heardAt(ears, bore(at)).horn))
    assert.ok(step <= 3, `${step.toFixed(1)} dB a metre from ${name}`)
  }
})

test("a car driving off past a tunnel's far mouth is heard back through it, from before the near mouth as from inside", () => {
  const far = ACROSS.map((at) => heardAt(bore(-10), bore(LONG - at)).horn),
    near = ACROSS.map((at) => heardAt(bore(at), bore(LONG + 15)).horn)
  assert.ok(worstStep(far) <= 3, `its car over the far mouth: ${worstStep(far).toFixed(1)} dB`)
  assert.ok(worstStep(near) <= 3, `the ears over the near one: ${worstStep(near).toFixed(1)} dB`)
})

test("a car in a road tunnel is heard out of its mouth: fainter off to the side than as far before it, and not through the hill over it", () => {
  const middle = bore(LONG / 2),
    // On the hill 28 m over it, and as far off as it before the mouth of another 28 m in.
    over = heardAt({ ...middle, z: middle.z + 28 }, middle).horn,
    before = heardAt(bore(-28), bore(28)).horn,
    side = heardAt(bore(0, 28), bore(28)).horn
  assert.ok(before - side > 5 && before - side < 30, `${before} before, ${side} beside`)
  assert.ok(before - over > 15, `${before} before, ${over} over it`)
})

// Regression: only a road tunnel's bore was looked for round the ears, so a horn behind the train stepped up to 11 dB at the portal.
test("a car's horn 30 m before a railway tunnel runs on in the player's own cab as it rides in and out, no step over 3 dB in 40 cm", () => {
  for (const [portal, way] of [
    [SHORT.from, 1],
    [SHORT.to, -1],
  ] as const) {
    const at = beside(portal - way * 30, 6),
      horn = { ...at, z: groundZ(at.x, at.y) }
    for (const facing of [1, -1] as const) {
      const levels = Array.from({ length: 60 }, (_, k) => {
        const s = portal + way * (0.4 * k - 8),
          cab = train(1, s + 2.5 * facing, { v: 10, facing }, true),
          director = rig()
        director.hear(
          world(
            beside(s, 0),
            {
              trains: [cab],
              vehicles: [car(2, "panda", horn)],
              happenings: [{ kind: "honk", car: 2, model: "panda", x: horn.x, y: horn.y }],
            },
            1,
          ),
        )
        return gainToDb(director.take("honk")[0]?.at.gain ?? 0)
      })
      const step = worstStep(levels)
      assert.ok(step <= 3, `${step.toFixed(1)} dB at portal ${portal.toFixed(0)}, facing ${facing}`)
    }
  }
})

/** A gain in dB, all under −45 dB alike: fainter than the beds, a voice fades out steeply into them. */
const audible = (gain: number): number => Math.max(-45, gainToDb(gain))

/** Train 1 with its nose at `s` and full power on, whistling as its brakes ease off the hold, heard from `ears`: its near pack's, its wheels', its brakes', their air's and its horn's gain, dB. */
const trainAt = (ears: { readonly x: number; readonly y: number }, s: number, facing: 1 | -1) => {
  const director = rig(),
    nose = pointAt(LINE, s)
  director.hear(world(ears, { trains: [train(1, s, { v: 4, brake: 1, facing })] }))
  director.hear(
    world(ears, {
      trains: [train(1, s, { v: 4, power: 1, brake: 0.6, facing })],
      happenings: [{ kind: "whistle", train: 1, x: nose.x, y: nose.y, z: nose.z, urgent: false }],
    }),
  )
  const gain = (key: string) => audible(director.held().get(key)?.at.gain ?? 0),
    [horn] = director.take("trainHonk"),
    [air] = director.take("airBrake"),
    // Its brakes squeal only at a walk, where its wheels are faint.
    walking = rig()
  walking.hear(world(ears, { trains: [train(1, s, { v: 1, brake: 1, facing })] }))
  return {
    pack: gain("engine:1:0"),
    wheels: gain("rails:1"),
    brakes: audible(walking.held().get("brakes:1")?.at.gain ?? 0),
    air: audible(air?.at.gain ?? 0),
    horn: audible(horn?.at.gain ?? 0),
  }
}

// Regression: a pack stepped up to 27.7 dB as its car crossed a portal of the 67 m tunnel, the wheels up to 26.3, and a horn out
// of a portal while its car's middle was still in was not heard at all.
test("a train's power packs, wheels, brakes, their air and horn run on as they pass a portal, no step over 3 dB in 10 cm", () => {
  const half = train(1, SHORT.from).cars[0]!.length / 2
  for (const [portal, out] of [
    [SHORT.from, -1],
    [SHORT.to, 1],
  ] as const)
    for (const facing of [1, -1] as const)
      for (const along of [60, 15, -20, -60])
        for (const off of [-40, 8, 30]) {
          const ears = beside(portal + along * out, off)
          // As the nose, the front car's middle and its rear end pass the portal.
          for (const at of [0, half, 2 * half]) {
            const s = portal + facing * at,
              before = trainAt(ears, s - 0.05, facing),
              after = trainAt(ears, s + 0.05, facing)
            for (const part of ["pack", "wheels", "brakes", "air", "horn"] as const) {
              const step = Math.abs(after[part] - before[part])
              assert.ok(
                step <= 3,
                `${part} ${step.toFixed(1)} dB at portal ${portal.toFixed(0)}, facing ${facing}, ${at.toFixed(1)} m past, ears ${along}, ${off}`,
              )
            }
          }
        }
})

/** 80 km/h, m/s. */
const RIDE = 80 / 3.6
/** The most any of `levels`' voices steps in one 60th of a second of a ride `from` … `to` m along, after a second at its start, dB. */
const worstOf = (
  [from, to]: readonly [number, number],
  hear: (at: number, director: ReturnType<typeof rig>) => ReadonlyArray<number>,
): number => {
  const director = rig()
  for (let k = 0; k < 60; k++) hear(from, director)
  const frames = Array.from({ length: Math.ceil((to - from) / (RIDE * FRAME)) }, (_, k) =>
    hear(from + k * RIDE * FRAME, director),
  )
  return Math.max(
    ...frames[0]!.map((_, voice) => worstStep(frames.map((levels) => levels[voice]!))),
  )
}

// Regression: the way through the mouth was measured at once while the straight one still eased toward an older measure, so a
// pack going in dropped up to 8.9 dB in a frame: only one director over a ride's frames hears it.
test("a train's power packs at 80 km/h run on from frame to frame into a tunnel and out, for ears beside, behind and before its portal", () => {
  const { cars } = train(1, SHORT.from),
    whole = cars.reduce((sum, { length }) => sum + length, 0)
  for (const [portal, out] of [
    [SHORT.from, -1],
    [SHORT.to, 1],
    [FIRST.to, 1],
  ] as const)
    for (const facing of [1, -1] as const)
      for (const [name, [along, off]] of Object.entries({
        beside: [0, 20],
        behind: [-10, 12],
        "farther behind": [-30, 25],
        before: [15, 8],
      } as const)) {
        const ears = beside(portal + along * out, off),
          step = worstOf([-30, whole + 30], (at, director) => {
            director.hear(
              world(ears, {
                trains: [train(1, portal + facing * at, { v: RIDE, power: 1, facing })],
              }),
            )
            return [0, 1].map((k) => audible(director.held().get(`engine:1:${k}`)?.at.gain ?? 0))
          })
        assert.ok(
          step <= 2.5,
          `${step.toFixed(1)} dB a frame ${name} portal ${portal.toFixed(0)}, facing ${facing}`,
        )
      }
})

/** A Panda's horn at `source` heard from `ears` in one more frame of `director`, dB. */
const honk = (ears: Spot, source: Spot, director: ReturnType<typeof rig>) => {
  const heard = world(ears, {
    happenings: [{ kind: "honk", car: 1, model: "panda", x: source.x, y: source.y }],
    vehicles: [car(1, "panda", source, { z: source.z + VEHICLES.panda.cg })],
  })
  director.hear({ ...heard, listener: { ...heard.listener, z: ears.z } })
  return [audible(director.take("honk")[0]?.at.gain ?? 0)]
}

test("a car's horn at 80 km/h runs on from frame to frame into a road tunnel and out, as do the ears that drive in or out past one", () => {
  for (const way of [1, -1])
    for (const [name, still] of Object.entries({
      beside: bore(0, 20),
      behind: bore(10, 14),
      before: bore(-25),
      inside: bore(20),
    })) {
      const source = worstOf([-30, 30], (at, director) => honk(still, bore(way * at), director)),
        ears = worstOf([-30, 30], (at, director) => honk(bore(way * at), still, director))
      assert.ok(source <= 2.5, `${source.toFixed(1)} dB a frame, heard from ${name}, ${way}`)
      assert.ok(ears <= 2.5, `${ears.toFixed(1)} dB a frame, the horn ${name}, ${way}`)
    }
})

test("a horn that comes back out of a road tunnel runs on, soon after it went in or once its way over the hill is forgotten", () => {
  const ears = bore(10, 14)
  for (const seconds of [0.2, 3]) {
    const director = rig(),
      turn = 15 / RIDE,
      levels: Array<number> = []
    // In from 15 m before the mouth to 15 m past it, a stop there, and back.
    for (let t = -1; t < 4 * turn + seconds; t += FRAME) {
      const along = Math.max(0, t) * RIDE,
        back = Math.max(0, t - 2 * turn - seconds) * RIDE,
        [level] = honk(ears, bore(-15 + Math.min(30, along) - back), director)
      if (t >= 0) levels.push(level!)
    }
    const step = worstStep(levels)
    assert.ok(step <= 2.5, `${step.toFixed(1)} dB a frame, back after ${seconds} s`)
  }
})
