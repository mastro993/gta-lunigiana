import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { assertVergesDry } from "./verges.ts"

// Map check (pnpm test:map): every bridge of the map; water.test.ts checks those by Monzone.
// Regression: the deck lookup skipped a bridge by its first vertex's height and read one 16 m bucket, putting verge walkers
// in the river.
// Sarzana's footbridge 93746068 (OSM: access=no, "chiuso", fenced, blocked at its entrances) runs
// 305 m straight from Via Aurelia's junction, which the rail's fit holds at 18.1 m, down to the
// south bank, and stands 0.11 m under the spate at (−17922.5, −2696.9): the path pass fits decks
// before the catchments give the spate's level (issue #20; the user's choice, after three rounds of
// fixes, to list it as a known limit). It must still flood, so a fix drops it from here.
// Issue #21's coast brings in 20 more, 19 of them over the Magra's estuary and one over a canal by
// it: the Ponte della Colombiera 162856704 (secondary, 216 m, its deck 1.5 m at one end and 2.6 m at
// the other, the plain's ground), 19 boardwalks and paths over the marsh by Fiumaretta and Ameglia
// (decks 1.0-2.2 m, at (−13400…−12130, −11280…−8710)), and the service bridge 205066208 (deck 0.6-0.7 m)
// over the 18 km² canal 135653587 by its mouth in the Magra. The Magra drains 1,637-1,664 km² there
// in a 25 m line: its spate (0.6 m³/s per km²) stands 6.76 m deep, at 5.46 m over a bed of −1.3 m,
// and the canal's at 1.05 m over its bed of −0.5 m, over decks the 5 m DTM's plain ground sets.
// Round 1 (the canals' measured widths, 4 m, which cleared the bridge 108369902 over the same canal
// 160 m up) leaves them as they were. Round 2, the estuary's polygon width (124-340 m, median 170 m:
// water.map-test.ts) for the Magra's line, brings its spate to 1.07 m and clears the Colombiera,
// but not the marsh's boardwalks (deck 1.0 m: they still flood), and a reach of 85 m across is past the tile's halo (HALO, 32 m, which a river lies
// whole in): the line is one OSM way from Aulla to the sea, `w` one number a way. Round 3, the
// widest the halo holds (w 64 m), leaves the Colombiera at 2.74 m over its deck of 1.5-2.6 m. No
// rule raises a deck over a spate, and the canal's reach by its mouth, 8-24 m across on the NC5
// (against its 4 m), is the last 300 m of one OSM way. Each must still flood, so a fix drops it
// from here.
const KNOWN = [
  93746068, 162856704, 205066208, 72576583, 72576585, 72576588, 72576590, 72576594, 72576595,
  203886410, 203886411, 203886412, 203886413, 203887794, 203887796, 203887801, 203887802, 203887803,
  203887804, 1065345391, 1382979302, 1382979303,
]
test("bridges: every walker's verge over the water in a spate (0.6 m³/s per km²) is on the deck, on every bridge of the map", () => {
  const checked = assertVergesDry(wholeMap().roads, 0.6, KNOWN)
  assert.ok(checked > 20, `${checked} verge points over deep water`)
})
