// Whoever walks a road at grade off a bridge's deck or out of a tunnel, or down onto it, stays on that
// road (`footZ`, the level kept from step to step), on every built region (regions.ts). The ground model
// held them on the deck's or the floor's level past its end while the road climbed away, and under the
// hill where the map's 4 m grid could not cut the steps out of an underpass into it: 57 walks ended
// 1–6.5 m under their way on Lunigiana and Cesena (`leadsOff` in ground-buckets.ts).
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

/** The roads at grade of `map` a walker ends up under, each way along their last HALO m to a deck or a tunnel, and how many such ends there are. */
const fallen = (map: JoinedMap) => {
  const hm = map.heightmap
  const { footZ, roadLevel } = latticeGround(
    hm,
    (n) => hm.data[n]!,
    map.roads,
    map.railway.platforms.map(({ area, axis, top }) => ({
      rings: map.areas[area]!.rings,
      axis,
      top,
    })),
  )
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
    for (const from of [0, n]) {
      if (!lifted.has(keyOf(r.pts, from))) continue
      ends++
      // The way out from the deck or the bore: its points and its profile there.
      const way: Array<readonly [number, number, number]> = []
      for (let j = from, step = from === 0 ? 1 : -1; j !== n - from; j += step) {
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
