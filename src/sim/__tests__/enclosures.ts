/**
 * A stretch of fence, of hedge and of garden wall of the built map with open, level ground either side
 * of it, for the tests that drive at one, look over one and walk through one: found by geometry, so they
 * survive a map rebuild.
 *
 * @module sim/__tests__/enclosures
 */
import assert from "node:assert/strict"

import { Ops } from "@typeonce/ritmo-math"

import { distanceToSegment } from "../collide.ts"
import { atGrade } from "../map/ground.ts"
import { type Segment, wallsNear } from "../map/index.ts"
import type { EnclosureKind } from "../map/kinds.ts"
import { tilesOver, tileVectors } from "../map/tiles.ts"
import { waterUnder } from "../water/rivers.ts"

/** Where Aulla's villette stand, and how far round them to look, m. */
const AULLA = { x: -12675, y: 6525, reach: 1200 }
/** Ground clear of any other wall before and past the enclosure, along the way square to it, m, and either side of that way. */
const BEFORE = 9
const PAST = 7
const SIDE = 1.6

/** A spot on an enclosure: its middle, and the angle of the way square across it. */
export interface Site {
  readonly x: number
  readonly y: number
  readonly angle: number
}

/** The point `along` m past the enclosure at `site` (before it under 0), heading across it. */
export const across = ({ x, y, angle }: Site, along: number) => ({
  x: x + Ops.cos(angle) * along,
  y: y + Ops.sin(angle) * along,
  angle,
})

/** Whether the way across `site`, on `own`, is clear, dry and near level from `BEFORE` m before to `PAST` m past it. */
const clear = (site: Site, own: Segment): boolean => {
  const z = atGrade(site.x, site.y)
  for (let d = -BEFORE; d <= PAST; d += 0.5) {
    const p = across(site, d)
    if (
      Math.abs(atGrade(p.x, p.y) - z) > 0.25 ||
      waterUnder(p.x, p.y, 0, atGrade(p.x, p.y)) !== undefined
    )
      return false
    for (const w of wallsNear("drive", p.x - SIDE, p.y - SIDE, p.x + SIDE, p.y + SIDE)) {
      // The enclosure's own pieces lie on its line.
      const mine = [
        [w.ax, w.ay],
        [w.bx, w.by],
      ].every(([x, y]) => distanceToSegment(own.ax, own.ay, own.bx, own.by, x!, y!) < 0.11)
      if (!mine && distanceToSegment(w.ax, w.ay, w.bx, w.by, p.x, p.y) < SIDE) return false
    }
  }
  return true
}

/** The first straight stretch of `kind` of 5 m or more within `reach` m of (x, y) along either axis (round Aulla's villette by default) with a clear way across its middle. */
export const siteOf = (kind: EnclosureKind, { x, y, reach } = AULLA): Site => {
  for (const key of tilesOver(x - reach, y - reach, x + reach, y + reach))
    for (const { kind: of, height, pts } of tileVectors(key).barriers.items) {
      if (of !== kind || height !== undefined) continue
      for (let k = 0; k + 3 < pts.length; k += 2) {
        const [ax, ay, bx, by] = [pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!]
        if (Ops.hypot(bx - ax, by - ay) < 5) continue
        const site = {
          x: (ax + bx) / 2,
          y: (ay + by) / 2,
          angle: Ops.atan2(by - ay, bx - ax) + Math.PI / 2,
        }
        const near = Math.abs(site.x - x) <= reach && Math.abs(site.y - y) <= reach
        if (near && clear(site, { ax, ay, bx, by })) return site
      }
    }
  return assert.fail(`no ${kind} with a clear way across it`)
}
