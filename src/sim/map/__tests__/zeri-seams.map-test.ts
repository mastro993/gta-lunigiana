// The Zeri part's built seams (issue #26): x −24700 with Pontremoli's part (y 13400…26000), and the
// Cisa's corner it does not play, y 26000 (x −28800…−24700) and x −28800 (y 26000…28133.5). A seam
// is no cut: the SP37, SP36, SP5 and SP25 are one chain across it, a car drives them end to end,
// every road crossing one is a piece that spans it and stands on the ground there, the walls carry
// on and the ground steps across it no more than along the lines beside it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { wholeMap } from "../../../tools/map-file.ts"
import { ROAD_LIFT } from "../ground.ts"
import { heightAt, inPlay, isDrivable, roadClassOf } from "../index.ts"
import { type At, chainsOf, driven, type Piece, ROUNDING } from "./seam-chains.ts"
import { wallsOf } from "./wall-kinds.ts"

const WHOLE = wholeMap()

/** A seam: the line `axis = at` between `from` and `to` on the other axis, m. */
interface Seam {
  readonly name: string
  readonly axis: "x" | "y"
  readonly at: number
  readonly from: number
  readonly to: number
}
const SEAMS: ReadonlyArray<Seam> = [
  { name: "x −24700 (Pontremoli's)", axis: "x", at: -24700, from: 13400, to: 26000 },
  { name: "y 26000 (the Cisa's)", axis: "y", at: 26000, from: -28800, to: -24700 },
  { name: "x −28800 (the Cisa's)", axis: "x", at: -28800, from: 26000, to: 28133.5 },
]

/**
 * Where the roads begin and end (OSM vertices as shipped): the SP36 and SP37's west ends meet at
 * Zeri's junction under Coloretta, the SP37's east end is on Pontremoli's SS62 side, the SP36's at
 * Via Pradalinara's end by Pontremoli, the SP5 leaves the play area at the Passo del Rastrello for
 * Liguria and the SP25 comes in from Airola's side.
 */
const ZERI: At = [-29484, 19941.1],
  SP37_EAST: At = [-20486, 23675.1],
  SP36_EAST: At = [-19589.4, 22308.7],
  RASTRELLO: At = [-32290.8, 17533.8],
  AIROLA: At = [-33924.6, 20485.9]

/** A road of the map as a piece of a line. */
const pieceOf = (r: (typeof WHOLE.roads)[number]): Piece => ({ pts: r.pts, oneway: r.oneway })
const ofRef = (ref: string) => WHOLE.roads.filter((r) => r.ref === ref).map(pieceOf)
/** Every drivable road, one-ways kept. */
const NET = WHOLE.roads.filter((r) => isDrivable(r.cls)).map(pieceOf)

/** The vertices of every segment of `roads` that cross `seam` (a vertex on it counts), with each segment's road and where it meets. */
const crossings = (seam: Seam) => {
  const out: Array<{
    road: (typeof WHOLE.roads)[number]
    k: number
    x: number
    y: number
    z: number
  }> = []
  const [i, j] = seam.axis === "x" ? [0, 1] : [1, 0]
  for (const road of WHOLE.roads)
    for (let k = 0; k + 1 < road.z.length; k++) {
      const a = road.pts[2 * k + i]!,
        b = road.pts[2 * k + 2 + i]!
      if ((a - seam.at) * (b - seam.at) > 0 || a === b) continue
      const t = (seam.at - a) / (b - a),
        along = road.pts[2 * k + j]! + (road.pts[2 * k + 2 + j]! - road.pts[2 * k + j]!) * t
      if (along < seam.from || along > seam.to) continue
      const p = seam.axis === "x" ? [seam.at, along] : [along, seam.at]
      out.push({
        road,
        k,
        x: p[0]!,
        y: p[1]!,
        z: road.z[k]! + (road.z[k + 1]! - road.z[k]!) * t,
      })
    }
  return out
}

test("zeri seams: the SP37 is one chain from Zeri's junction to Pontremoli's side, crossing x −24700 once, and a car drives it both ways", () => {
  const [chain, ...rest] = chainsOf(ofRef("SP37"))
  assert.equal(rest.length, 0, "one chain")
  assert.ok(chain!.holds(ZERI) && chain!.holds(SP37_EAST), "from Zeri's junction to Pontremoli's")
  assert.equal(
    crossings(SEAMS[0]!).filter(({ road }) => road.ref === "SP37").length,
    1,
    "across x −24700 once",
  )
  for (const [from, to] of [
    [ZERI, SP37_EAST],
    [SP37_EAST, ZERI],
  ] as const)
    assert.ok(
      driven(NET, from).some(([x, y]) => Ops.hypot(x - to[0], y - to[1]) <= ROUNDING),
      `a car drives from ${from} to ${to}`,
    )
})

test("zeri seams: Rossano's road, the SP36, is one chain from Zeri's junction to Via Pradalinara's east end, crossing x −24700 once", () => {
  const [chain, ...rest] = chainsOf(ofRef("SP36"))
  assert.equal(rest.length, 0, "one chain")
  assert.ok(chain!.holds(ZERI) && chain!.holds(SP36_EAST))
  assert.equal(crossings(SEAMS[0]!).filter(({ road }) => road.ref === "SP36").length, 1)
})

test("zeri seams: the road over the Passo del Rastrello is driven from the Ligurian border to Zeri and on to Pontremoli, the SP25 from Airola's border to Zeri", () => {
  for (const [name, from] of [
    ["the Rastrello's", RASTRELLO],
    ["the SP25's", AIROLA],
  ] as const) {
    const reach = driven(NET, from)
    for (const to of name === "the Rastrello's" ? [ZERI, SP37_EAST] : [ZERI])
      assert.ok(
        reach.some(([x, y]) => Ops.hypot(x - to[0], y - to[1]) <= ROUNDING),
        `${name} border end reaches ${to}`,
      )
  }
})

test("zeri seams: every road crossing a seam is one piece across it, ends nowhere on it, and every drivable one stands on the ground there", () => {
  for (const seam of SEAMS) {
    const found = crossings(seam)
    assert.ok(found.length > 0, `${seam.name}: no road crosses`)
    const [i, j] = seam.axis === "x" ? [0, 1] : [1, 0]
    for (const road of WHOLE.roads)
      for (const k of [0, road.z.length - 1]) {
        const along = road.pts[2 * k + j]!
        assert.ok(
          Math.abs(road.pts[2 * k + i]! - seam.at) > ROUNDING ||
            along < seam.from ||
            along > seam.to,
          `${seam.name}: road ${road.id} ends on it at ${road.pts[2 * k]}, ${road.pts[2 * k + 1]}`,
        )
      }
    for (const { road, x, y, z } of found) {
      assert.ok(
        inPlay(x, y),
        `${seam.name}: road ${road.id} at ${x.toFixed(1)}, ${y.toFixed(1)} is out of the play area`,
      )
      if (!isDrivable(road.cls) || road.bridge === true || road.tunnel === true) continue
      const ground = heightAt(x, y)
      assert.ok(
        Math.abs(ground - z - ROAD_LIFT[roadClassOf(road)]) < 0.5,
        `${seam.name}: road ${road.id} at ${x.toFixed(1)}, ${y.toFixed(1)}: z ${z.toFixed(2)}, ground ${ground.toFixed(2)}`,
      )
    }
  }
})

test("zeri seams: no wall ends alone on a seam, and walls of every kind cross each", () => {
  const point = (x: number, y: number) => `${Math.round(x * 10)},${Math.round(y * 10)}`
  for (const kind of ["walk", "drive", "shore"] as const) {
    const w = wallsOf(WHOLE.walls, kind).walls,
      ends = new Map<string, number>()
    for (let k = 0; k < w.length; k += 4)
      for (const e of [0, 2]) {
        const p = point(w[k + e]!, w[k + e + 1]!)
        ends.set(p, (ends.get(p) ?? 0) + 1)
      }
    for (const seam of SEAMS) {
      const [i, j] = seam.axis === "x" ? [0, 1] : [1, 0]
      let across = 0
      for (let k = 0; k < w.length; k += 4) {
        const a = w[k + i]!,
          b = w[k + 2 + i]!,
          along = w[k + j]!
        if (along < seam.from || along > seam.to) continue
        if ((a - seam.at) * (b - seam.at) < 0) across++
        for (const e of [0, 2])
          if (Math.abs(w[k + e + i]! - seam.at) <= ROUNDING + 0.05)
            assert.ok(
              ends.get(point(w[k + e]!, w[k + e + 1]!))! > 1,
              `${kind} wall ends alone at ${w[k + e]}, ${w[k + e + 1]} on ${seam.name}`,
            )
      }
      if (kind !== "shore" || seam.axis === "x")
        assert.ok(across > 0, `${kind} walls cross ${seam.name}`)
    }
  }
})

test("zeri seams: the ground steps across a seam no more than along the lines 250 to 1500 m beside it", () => {
  const D = 4
  /** The share of the seam's points where the height across it lies over 1 m outside the heights either side, and the 99th percentile of those steps, m. */
  const steps = (axis: "x" | "y", at: number, from: number, to: number) => {
    const out: Array<number> = []
    for (let t = from; t <= to; t += D) {
      const h = (s: number) => (axis === "x" ? heightAt(at + s, t) : heightAt(t, at + s))
      const across = h(D) - h(-D),
        left = h(-D) - h(-3 * D),
        right = h(3 * D) - h(D)
      out.push(Math.max(across - Math.max(left, right), Math.min(left, right) - across, 0))
    }
    out.sort((a, b) => a - b)
    return {
      over: out.filter((s) => s > 1).length / out.length,
      p99: out[Math.floor(0.99 * (out.length - 1))]!,
    }
  }
  for (const { name, axis, at, from, to } of SEAMS) {
    const seam = steps(axis, at, from, to),
      beside = [-1500, -1000, -500, -250, 250, 500, 1000, 1500].map((o) =>
        steps(axis, at + o, from, to),
      )
    assert.ok(
      seam.over <= Math.max(...beside.map((b) => b.over)),
      `${name}: ${seam.over} of its steps over 1 m`,
    )
    assert.ok(
      seam.p99 <= Math.max(...beside.map((b) => b.p99)),
      `${name}: 99th percentile ${seam.p99} m`,
    )
  }
})
