import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeVectors } from "./chunk-cut.ts"
import { checkTunnelChunks, checkTunnels } from "./tunnel-checks.ts"

// Map check (pnpm test:map), on Cesena: this process picks it on its first line
// (tunnels.map-test.ts checks Lunigiana).

test("Cesena: every road in a tunnel drawn at its floor, its bore under the hill along both sides, a portal or a head wall clear of every other road at every mouth the hill stands over, else a reason by geometry for none, the roads at grade round each mouth over the terrain and their painted lines over them, its chunks as a whole-map build cuts them", () => {
  // The whole region, from the Adriatic coast to Mercato Saraceno: the Secante's cut and cover and
  // the arcades of Cesena's centre, underpasses under the railways and the roads, and the hills'
  // tunnels inland. Counted on the map as built (2026-12-18). With the terrain brought under the
  // at-grade carriageways (issue #211), the hill over the bores where such a road runs over them
  // came down to it, and over the footway tunnel 984450800's mouth at (16300.2, -22060.1), under
  // the primary 25784269's carriageway 6 m from it, too low for a head wall now. No mouth was
  // buried then: the path tunnels that end where a road at grade meets them (the Sottopasso del Mare,
  // the Sottopasso Ravennate) meet it on its level and dip inside, their ramps in the tunnel as OSM
  // maps them (issue #127). With the roads lying on their hillsides up to their relaxed grade (ADR
  // 0014), the primary 25785528 7.8 m from the tertiary tunnel 509621260's mouth at (18246.7,
  // -19723.2) lies up to 1.6 m higher, and the ground over the mouth with it: a portal (crown
  // 4.72 m) where it took a head wall (portals 31 -> 32, heads 66 -> 65, walls 38460 -> 38464).
  // With side roads held at the main road's level across its carriageway (junction overlaps), the
  // ground over a bore moved (no mouth changes kind; walls 38464 -> 38463).
  // With the roads fitted again round a deck or bore a pinned junction left short (issue #244), the
  // garage's service bores 775633109 to 775633116 at (17085, -20875) lie up to 6 m lower, clear of
  // one another, more of their walls under the hill (walls 38463 -> 38607).
  // With the lower of two overlapping carriageways given the ground it lies on (issue #245), the
  // ground among that garage's service roads falls up to 3.8 m at (17096, -20884), and the bores
  // 775633109 and 775633116 draw four wall triangles fewer each (walls 38607 -> 38599).
  // With a way's end indoors held level with its bore's other end (issue #247), the footway tunnel
  // 984450796 keeps its floor to its lift at (16281, -22088), low before: buried now, so one mouth is.
  // The bores 1564622924, 384684909 and 984450800 draw 18 more wall triangles (walls 38599 -> 38617).
  // With the end nearer a crossing making up what the ends' shares leave (issue #297), the service bore
  // 1564619332 at (17685, -7929) and the garage's 775633116 lie 1.2 and 1.0 m lower, clear of the roads
  // over them, more of their walls under the hill (walls 38617 -> 38631).
  // With each river as wide as its own channel by reach, the ground over the bores beside one moved (no
  // mouth changes kind; walls 38631 -> 38609).
  // With the roads' bends laid as curves and their levels to the centimetre, the ground moves a few centimetres over the bores:
  // the unclassified 399672915's two mouths at (-9250, 5002) get head walls where they had portals, and the trunk 34433040's
  // north mouth (-3473, -20360), its portal 5 m in, clear of its twin 8.3 m beside it by centimetres, has no room now
  // (portals 32 -> 29, heads 65 -> 67, crowded 33 -> 34, metres 13298 -> 13299, walls 38609 -> 38877).
  // The walls rise to ROOF over the road, meet at the mitre of each bend and are cut where the floor goes level (bores.ts): walls 38877 -> 39958.
  const whole = wholeVectors()
  checkTunnelChunks(whole)
  assert.deepEqual(checkTunnels(whole), {
    tunnels: 336,
    passages: 125,
    metres: 13299,
    walls: 39958,
    mouths: 374,
    portals: 29,
    heads: 67,
    buried: 1,
    housed: 130,
    low: 113,
    crowded: 34,
  })
})
