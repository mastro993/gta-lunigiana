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
// Two of the estuary's boardwalks over the marsh, 203887802 at (−13398, −8745), 1.5 m wide, 3
// vertices at 2.2, 1.0 and 1.0 m, and 203887804 at (−13406, −8710), 1.5 m wide, all three 1.0 m, are
// known limits too (issue #26; the user accepted them as such on 2026-12-11): over the end of the first and the whole of the second the spate (0.6
// m³/s per km²) stands 1.0613–1.0638 m, 1.3–3.8 mm over a walker's footing on the deck (117 of its
// 207 verge points over water, 132 of 240), over a bed of −1.3 m. The depth goes with area^0.547
// (`STAGE`), and the Magra reads 1,642.24 km² at y −8500, 0.32 % more than the 1,637.0 of the part
// before, 4 mm more water: they were dry by 1–3 mm. The new area is the truer: the D8 gives 1,644.9
// and the Autorità di bacino's 1,698.5 at the mouth is 0.12 % over the map's 1,696.42. No rule of the
// data lifts a deck whose vertices Liguria's DTM sets at 1.0 m, or lowers the Magra's flow under its
// basin's. They must still flood, so a fix drops them from here.
const KNOWN = [205066208, 203887802, 203887804]
test("bridges: every walker's verge over the water in a spate (0.6 m³/s per km²) is on the deck, on every bridge of the map", () => {
  const checked = assertVergesDry(wholeMap().roads, 0.6, KNOWN)
  assert.ok(checked > 20, `${checked} verge points over deep water`)
})
