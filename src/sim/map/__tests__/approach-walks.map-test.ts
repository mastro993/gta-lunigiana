// Whoever walks a road at grade off a bridge's deck or out of a tunnel, or down onto it, stays on that
// road (`footZ`, the level kept from step to step), on every built region (regions.ts). The ground model
// held them on the deck's or the floor's level past its end while the road climbed away, and under the
// hill where the map's 4 m grid could not cut the steps out of an underpass into it: 57 walks ended
// 1–6.5 m under their way on Lunigiana and Cesena (`leadsOff` in ground-buckets.ts). And whoever goes
// down the middle of a tunnel, on foot or on wheels, stays on its floor, whatever climbs off it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { latticeGround } from "../../../tools/build-ground.ts"
import type { JoinedMap } from "../../../tools/map-file.ts"
import { HALO, isBored } from "../kinds.ts"
import { REGIONS } from "./regions.ts"

/** How far a walker may stand under its road's surface, m, unless within OWN of its profile (under a hill the map did not cut). */
const UNDER = 1
const OWN = 0.5

/** How far a walker goes a step, m: the player's sprint over one step of the clock. */
const STEP = 0.09

/**
 * The ways whose walkers still end up under them, by region: each climbs 1–6 m within a metre or two
 * of the deck or the bore (80–590%), or, the path 1080632727, through the A12's level inside its
 * carriageway (docs/map/limits-accepted.md). Each must still fail, so a fix drops it.
 */
const KNOWN: Readonly<Record<string, ReadonlyArray<number>>> = {
  lunigiana: [376997637, 1024278559, 1080632727, 1311862948, 1458092754, 1532960888],
  cesena: [766535150, 1442543995],
}

/** The ground of `map`. */
const groundOf = ({ heightmap: hm, roads, railway, areas }: JoinedMap) =>
  latticeGround(
    hm,
    (n) => hm.data[n]!,
    roads,
    railway.platforms.map(({ area, axis, top }) => ({ rings: areas[area]!.rings, axis, top })),
  )

/** The roads at grade of `map` a walker ends up under, both ways along the HALO m from each deck or tunnel they meet, and how many such ways there are. */
const fallen = (map: JoinedMap) => {
  const { footZ, roadLevel } = groundOf(map)
  const keyOf = (pts: ArrayLike<number>, k: number) => `${pts[2 * k]},${pts[2 * k + 1]}`
  const lifted = new Set<string>()
  for (const r of map.roads) {
    if (r.bridge !== true && r.tunnel !== true) continue
    for (let k = 0; k < r.z.length; k++)
      if (k === 0 || k === r.z.length - 1 || isBored(r)) lifted.add(keyOf(r.pts, k))
  }
  const out = new Map<number, string>()
  let ends = 0
  map.roads.forEach((r, i) => {
    if (r.bridge === true || r.tunnel === true) return
    const n = r.z.length - 1
    for (let end = 0; end < 2 * n; end++) {
      // From each vertex on toward the road's last, then from each back toward its first.
      const step = end < n ? 1 : -1,
        from = end < n ? end : end - n + 1,
        to = end < n ? n : 0
      if (!lifted.has(keyOf(r.pts, from))) continue
      ends++
      // The way out from the deck or the bore: its points and its profile there.
      const way: Array<readonly [number, number, number]> = []
      for (let j = from; j !== to; j += step) {
        const ax = r.pts[2 * j]!,
          ay = r.pts[2 * j + 1]!,
          ex = r.pts[2 * (j + step)]! - ax,
          ey = r.pts[2 * (j + step) + 1]! - ay,
          count = Math.ceil(Math.sqrt(ex * ex + ey * ey) / STEP)
        for (let q = 0; q < count; q++)
          way.push([
            ax + (ex * q) / count,
            ay + (ey * q) / count,
            r.z[j]! + ((r.z[j + step]! - r.z[j]!) * q) / count,
          ])
        if (way.length * STEP > HALO) break
      }
      for (const inward of [false, true]) {
        const line = inward ? way.toReversed() : way
        if (line.length === 0) continue
        const [x0, y0, z0] = line[0]!
        let level = inward ? (roadLevel(i, x0, y0) ?? z0) : z0
        for (const [x, y, z] of line) {
          level = footZ(x, y, level)
          if (z - level > OWN && roadLevel(i, x, y)! - level > UNDER) {
            out.set(
              r.id,
              `${r.cls} ${r.id} at ${z.toFixed(1)} m, its walker at ${level.toFixed(1)} m at (${x.toFixed(1)}, ${y.toFixed(1)})`,
            )
            break
          }
        }
      }
    }
  })
  return { ends, out }
}

for (const [region, read, skip] of REGIONS)
  test(
    `approach walks: on ${region}, whoever walks a road at grade off a deck or out of a tunnel, or back, stays on it`,
    { skip },
    () => {
      const { ends, out } = fallen(read()),
        known = KNOWN[region] ?? []
      assert.ok(ends > 0, "no approach to walk")
      assert.deepEqual(
        [...out].filter(([id]) => !known.includes(id)).map(([, line]) => line),
        [],
      )
      assert.deepEqual(
        known.filter((id) => !out.has(id)),
        [],
        "a known fall no longer falls: drop it from KNOWN",
      )
    },
  )

/** How far off its floor someone in the middle of a tunnel may stand, m: a mouth's blend with the ground before it. */
const OFF = 0.6

/**
 * The tunnels whose middle someone leaves, by region: each drops 2–4 m within a few metres of its
 * mouth (40–150%), under another way, and the blend at its mouth holds them on that one's level.
 */
const KNOWN_OFF: Readonly<Record<string, ReadonlyArray<number>>> = {
  lunigiana: [1311862950],
  cesena: [1442543997, 1442544012, 1442547826, 1564622924],
}

/** The tunnels' middles of `map` someone leaves the floor of, on foot or on wheels, either way, by how far, and how many tunnels there are. */
const left = (map: JoinedMap) => {
  const { groundZ, roadLevel } = groundOf(map)
  const out = new Map<number, string>()
  let tunnels = 0
  map.roads.forEach((r, i) => {
    if (r.tunnel !== true) return
    tunnels++
    const line: Array<readonly [number, number]> = []
    for (let k = 0; k + 1 < r.z.length; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        ex = r.pts[2 * k + 2]! - ax,
        ey = r.pts[2 * k + 3]! - ay,
        count = Math.ceil(Math.sqrt(ex * ex + ey * ey) / STEP)
      // Half a step off its vertices: the line across a mouth is the ground's before it.
      for (let q = 0.5; q < count; q++) line.push([ax + (ex * q) / count, ay + (ey * q) / count])
    }
    for (const way of [line, line.toReversed()])
      for (const verges of [true, false]) {
        let level = roadLevel(i, ...way[0]!)!
        for (const [x, y] of way) {
          level = groundZ(x, y, level, verges)
          const off = level - roadLevel(i, x, y)!
          if (Math.abs(off) <= OFF) continue
          out.set(
            r.id,
            `${r.cls} ${r.id}: ${off.toFixed(1)} m off its floor at (${x.toFixed(1)}, ${y.toFixed(1)})`,
          )
          break
        }
      }
  })
  return { tunnels, out }
}

for (const [region, read, skip] of REGIONS)
  test(
    `approach walks: on ${region}, whoever goes down the middle of a tunnel stays on its floor`,
    { skip },
    () => {
      const { tunnels, out } = left(read()),
        known = KNOWN_OFF[region] ?? []
      assert.ok(tunnels > 0, "no tunnel to go through")
      assert.deepEqual(
        [...out].filter(([id]) => !known.includes(id)).map(([, line]) => line),
        [],
      )
      assert.deepEqual(
        known.filter((id) => !out.has(id)),
        [],
        "a known fall no longer falls: drop it from KNOWN_OFF",
      )
    },
  )
