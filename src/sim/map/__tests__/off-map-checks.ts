// The check water.map-test.ts (Lunigiana) and cesena.map-test.ts share: what comes in over the
// grid's edges reaches the map's water.
import assert from "node:assert/strict"

import { Ops } from "@typeonce/ritmo-math"

import type { MapId } from "../../../maps.ts"
import type { OFF_MAP } from "../../../tools/off-map.ts"
import type { Water } from "../index.ts"

/**
 * Each of `entries` is in play and reads its area: at the piece of its name that starts within 10 m
 * of its point, or, where none does, at the one whose first sample is nearest it.
 */
export const inflowsReachPlay = (
  water: ReadonlyArray<Water>,
  entries: (typeof OFF_MAP)[MapId],
): void => {
  for (const { name, at, km2 } of entries) {
    const away = (w: Water) => Ops.hypot(w.pts[0]! - at[0], w.pts[1]! - at[1]),
      pieces = water.filter((w) => w.name === name),
      starting = pieces.filter((w) => away(w) <= 10)
    assert.ok(pieces.length > 0, `${name} at (${at}) has no piece in play`)
    if (starting.length === 0)
      assert.equal(
        entries.filter((entry) => entry.name === name).length,
        1,
        `${name} at (${at}) starts no piece, so it must be the only entry under its name`,
      )
    const nearest = pieces.reduce((a, b) => (away(b) < away(a) ? b : a)),
      most = Math.max(...(starting.length > 0 ? starting : [nearest]).flatMap((w) => w.area))
    assert.ok(
      most >= km2,
      `${name} at (${at}) reads ${most} km² in play, under the ${km2} it brings`,
    )
  }
}
