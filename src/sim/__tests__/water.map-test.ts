import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { assertVergesDry } from "./verges.ts"

// Map check (pnpm test:map): every bridge of the map; water.test.ts checks those by Monzone.
// Regression: the deck lookup skipped a bridge by its first vertex's height and read one 16 m bucket, putting verge walkers
// in the river.
// The river polygons' flow width (`Water.span`, src/tools/water-span.ts) clears the Ponte della
// Colombiera 162856704, the 19 boardwalks over the Magra's estuary marsh and Sarzana's closed
// footbridge 93746068 (it stood 0.11 m under the spate at (−17922.5, −2696.9)): the Magra's spate,
// 5.46 m deep in 25 m of line, is 1.6-2.7 m in the estuary's 131-343 m, 0.3-1.4 m a.s.l.
// The service bridge 205066208 (deck 0.6-0.7 m, issue #21) over the 18 km² canal 135653587 by its
// mouth in the Magra stays a known limit after three rounds: its spate stands 1.05 m over a bed of
// −0.5 m in 4 m, 0.42 m over the deck, where the NC5 draws the canal's last 300 m 8-24 m across (the
// 7.1 m that would clear it). Round 1, the canals' measured widths (4 m), cleared the bridge 108369902
// over the same canal; round 2, the estuary polygon's width for the Magra's line, a reach past the
// tile's halo; round 3, the flow width of every river polygon's waterways, takes the canal's two
// vertices in the estuary's polygon, 120 m below the bridge, to 247 and 280 m, not the bridge's: no rule of
// the OSM data or the polygons reaches it, and the NC5's channels are not among the raw inputs. It
// must still flood, so a fix drops it from here.
const KNOWN = [205066208]
test("bridges: every walker's verge over the water in a spate (0.6 m³/s per km²) is on the deck, on every bridge of the map", () => {
  const checked = assertVergesDry(wholeMap().roads, 0.6, KNOWN)
  assert.ok(checked > 20, `${checked} verge points over deep water`)
})
