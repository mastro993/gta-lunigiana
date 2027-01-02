import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeVectors } from "./chunk-cut.ts"
import { checkTunnels } from "./tunnel-checks.ts"

// Map check (pnpm test:map): every road tunnel of Lunigiana; tunnels-cesena.map-test.ts and
// tunnels-l.map-test.ts check the other built regions', tunnels.test.ts four of Lunigiana's.
test("Lunigiana: every road in a tunnel drawn at its floor, its bore under the hill along both sides, a portal or a head wall clear of every other road at every mouth the hill stands over, else a reason by geometry for none, the roads at grade round each mouth over the terrain and their painted lines over them", () => {
  // Aulla's part brought 80 tunnels and 72 mouths; 5 open as crowded, 3 of them the Galleria
  // Barbarasco's, each of the A15's twin bores' faces standing on the other carriageway (accepted:
  // no rule for twin bores). The paths' and steps' tunnels fitted under what they cross then sank
  // Aulla station's three ramps to its underpass, under the ground (+215 wall triangles of 293), and
  // dipped Aulla's covered car park's two aisles under the footways over them: one opens on a
  // portal stood back 2 m at (-12965.8, 5378.3), the other's face would stand on the covered aisle
  // joining their ends (crowded). A way in a tunnel ending where another runs through it is a
  // junction in the bore, no mouth: 5 such ends left the mouths (both station ramps' at the
  // underpass, read low before they sank, buried after; three paths' under houses).
  // Sarzana's part brought 235 tunnels and 304 mouths, under the A12's and the A15's embankments,
  // Sarzana's streets and Vezzano Ligure's tracks. Via Termo's 29.3 m underpass under Vezzano
  // Ligure's four tracks rises to a head wall's height only 14.5 m in from its east mouth, past the
  // 14 m its box reaches: low. A mouth holding at its floor the corners behind it of the cells its
  // approach's carriageway runs in ahead of its face (`mouthClaim`, issue #20), the bank no longer
  // climbs the cell over the mouth: none of the 7 mouths it buried is buried now, 5 open mouths of
  // Sarzana's get a head wall, and 26 throats and boxes run 1–6 m farther in, to where the bank
  // stands over them again (heads 38 -> 43, buried 7 -> 0, low 211 -> 215, crowded 25 -> 23); the
  // bores' walls are cut where the ground over their first metres is lower (30196 -> 29716). The
  // same round's rail and water fixes moved the ground over 10 bores' ends and the Galleria
  // Calcinara's profile (31135800) by up to 3.1 m: 29764. With the paths at grade on the terrain
  // as drawn, the footway 1462688623 no longer sinks 0.92 m into the hold beside the west mouth of
  // Sarzana's service tunnel 376037643, out of the room its head wall takes: heads 43 -> 44,
  // crowded 23 -> 22. With a path or steps at grade fitted from its clearance under a deck or over a
  // bore (the path pass, issue #20), Vezzano Ligure station's stair stubs 1419380924 and 1419380925
  // sink under the stairs over them, their mouths buried (buried 0 -> 2), and the ground round three
  // mouths moves: one gets a portal, two are no longer crowded (portals 41 -> 42, crowded 22 -> 20,
  // low 215 -> 214, walls 29764 -> 29768).
  // Bagnone's part brought 26 tunnels (none of the 374 before moved), every one an OSM way of its
  // extract tagged tunnel=yes or tunnel=building_passage: 9 building passages (Bagnone's Via Ponte
  // Vecchio, Via Antonio Noceti, Via Casamenti and Località San Rocco among them, Via delle
  // Fontane at (-12634, 15017)) and 17 footways, paths and two minor roads at layer -1 (the
  // Porticato 1508798366, the Scaléri 61506871, Via Santa Maria, a path at (-13150, 22217)), about
  // 343 m together, under the houses and arcades of Bagnone's old town and a few villages. Their 30
  // mouths are 19 housed and 11 low, none a portal, head wall, buried or crowded (tunnels 374 ->
  // 400, passages 140 -> 149, metres 10295 -> 10640, walls 29768 -> 30408, mouths 427 -> 457,
  // housed 105 -> 124, low 214 -> 225; walls were 30450 on the part's build before its streams'
  // widths and the lakes' fix moved the ground over some bores).
  // Comano's part brought 6 tunnels (none before moved): the SS665's 36 m bore under the spur at
  // (-2122, 18198) (way 80936380), the only road tunnel; 4 building passages, two of Prota's
  // (699089029, 699089032), Crespiano's (700792671) and Castello's path (1154306776); and a path at
  // layer -1 under Cattognana's houses (1162993762). Of their ends 4 are mouths, the SS665's 2
  // portals and 2 housed; the rest end on another way in the bore (on Bagnone's totals: tunnels 400 -> 406, passages 149 -> 153, metres 10640 -> 10718, walls
  // 30408 -> 30560, mouths 457 -> 461, portals 42 -> 44, housed 124 -> 126).
  // Pontremoli's part (issue #24) brought 97 tunnels, 42 of them passages, 2570 m and 102 mouths: 32
  // portals more, 7 head walls, 1 buried, 10 housed, 47 low and 5 crowded (looked at drawn in the
  // browser at 8 texels a metre): head walls under the A15's embankment for a secondary road's bore at
  // (-18868, 21492) and Via Casello's at (-17415, 19770); portals on the paths' tunnels by Cavezzana
  // Gordana (x -23800...-23000, y 22800...22900) and on a track's at (-20757, 23095); the SS62's three
  // ways under the station's tracks, about 220 m, whose ends meet inside the bore (no mouth at the
  // joints), crowded at the north mouth (-19621, 24416) and open at the south one (-19673, 24212),
  // where an unclassified road at grade stands 8 m over the bore 3 m past its face; and the passages
  // under the old towns' houses. The Cisa part (issue #25) brought 24 tunnels, 10 of them building
  // passages, 8264 m and 24 mouths. 20 of the mouths are portals, on the A15's tunnels: the Valico della Cisa's south mouths at
  // (-15870.3, 33502.5) and (-15897, 33512.3) (its bores run on under Emilia, with no mouth at
  // the border), Cucchero's, Polina's, Montelungo's and Punta Monte's twin bores (the A15's tunnels
  // 39887758, 39887769, 122617258, 39887722, 39888037, 85489556, 85489569, 39888132, 85526644),
  // and a service road's at (-20754, 27961) and (-20720, 27945) (85526654); they stand beside Pontremoli's Galleria
  // Morana's in the browser (shots at 3 to 10 texels a metre: the same cut into the hill and
  // portal face). The 4 open mouths are the two ends of two short tunnels at layer -1, a tertiary
  // road's 10 m under the rail at (-22425, 27220) (607875348) and a track's 13 m at (-16364, 30544)
  // (755443812): 2 housed and 2 low, no head wall, buried or crowded.
  // The coast's part (issue #21) brought 46 tunnels, 619 m (drawn and looked at in the browser, 2026-12-09:
  // the head walls at (-11152, -10020) and (-8005, -11980) square on the A12's embankment, the crowded
  // mouth at (-9368, -9428), the low one at Luni's subway (-9083, -9689), a house-covered one at
  // (-5126, -9517)): 26 building passages (20 footways and
  // paths, 6 service roads: Castelnuovo Magra's (-9000, -7000), Ortonovo's (-5100, -9500),
  // Montemarcello's (-13100, -12860) and Luni Mare's) and 20 others, the roads and tracks under the
  // embankments of the A12 and the Genova-Pisa (the Luni subway 316839392 and the footway under Via
  // Palmiro Togliatti 757275375 among them). Of their 40 mouths 14 are head walls, on 9 roads (the
  // tracks 204103253, 204103255, 204103645 and 281573092, the service road 204103382, the
  // unclassified 126255580, 135653677 and 205932312 and the residential 204102651), and 26 open: 8
  // under a house, 14 under too low a bank and 4 crowded; no portal. The terrain the part moved
  // changes an earlier open mouth from low to crowded (low 225 + 14 - 1, crowded 20 + 4 + 1); the
  // portal of 1364364910 at (-18099, -1036), a head wall for a while once the A12's deck 84164887
  // over the A15 stood 5.6 m low (the motorway pass fitted the longer A12 first, road-levels.ts's
  // `unmet`), is a portal as before the part (portals 44, heads 44 + 14). The walls grow by 1287 triangles.
  // The Coast's and Cisa's parts together (measured on the merged build, 2026-12-10) gave the sums of what each
  // brought, every count and the walls to the triangle; the metres, each part's rounded, 1 under.
  // Zeri's part (issue #26) brought 5 tunnels, 4 of them building passages, 70 m and 2 mouths (walls
  // 69838 -> 69954: 116 triangles, 115 before paths at grade met every bridge's end at its level).
  // The passages are OSM ways tagged tunnel=building_passage under
  // Zeri's old houses: the service alleys 700612000 (4 m, at (-30327, 20333)), 700612004 (8 m, at
  // (-29232, 21161)) and 910149483 (16 m, at (-28675, 20718)) and Via Sant' Agostino 1263084701
  // (6 m, at (-30289, 20410)); each ends on a street at grade at both ends, so none has a mouth. The
  // one with mouths is Via Braga's service driveway 851480950 (tunnel=yes, layer -1, 36 m, from
  // (-27301, 18024) to (-27317, 18055)), which runs under the house at its middle by Via Rossano
  // (-27309, 18039): both its mouths open housed, as the Cisa's short layer -1 tunnels' do (no
  // portal, head wall, buried or crowded; mouths 627 -> 629, housed 146 -> 148).
  // With the terrain brought under the at-grade carriageways (issue #211), the hill over the bores
  // where such a road runs over them came down to it (walls 69954 -> 69864), and past the 12 m held
  // round its joint the north mouth of the primary's tunnel 81880660 at (-13545.5, 6106), under the
  // motorway's carriageway 311223875 5.7 m from it, takes a portal where it took a head wall (portals
  // 96 -> 97, heads 65 -> 64).
  // Since the 2019 CTR's road surfaces in a tunnel fit only the roads in a tunnel (issue #128), Via
  // Torre's bore 85960328 takes its own 5.8 m (4.5 before) and the service road's 81203382 3.8 m
  // (3.5), and the SP di Tresana over the Galleria Barbarasco 6.8 m (11), so the portal of 85957092's
  // south mouth stands at the mouth, no longer 34 m back from its face wall on the SP (no mouth
  // changes kind; walls 69864 -> 69870). With the roads lying on their hillsides up to their
  // relaxed grade (ADR 0014), the ground over some bores beside them moved (no mouth changes kind;
  // walls 69870 -> 69894), and again with side roads held at the main road's level across its
  // carriageway (junction overlaps: walls 69894 -> 69909). With the roads fitted again where a
  // pinned junction left a bore short (issue #244), the track's bore 99473496 and 99473497 and the
  // service road's 378473973 sink up to 5.3 m to pass under what they cross, and the north joint of
  // the service bore 438625870 comes down 1 m: a bank now stands over their mouths. The track's
  // north mouth (-15539.7, -4373.8), 378473973's north (-15778.3, -2658.5) and 438625870's north
  // (-21109.4, 1923.7, crowded before) get head walls; the track's south (-15555.2, -4421.3) and
  // 378473973's south (-15791.7, -2673.1) have a way climbing beside them, so stay open (heads
  // 64 -> 67, low 287 -> 283, crowded 30 -> 31). Their walls and those of five bores whose ground
  // moved: 69909 -> 69901.
  // With a way's end indoors held level with its bore's other end (issue #247), three bores that end
  // at a station's lift keep their floor there, where they climbed to the ground: 1419380934's end
  // at Vezzano (-19248, -3828), low before, and 1442181029's and 1442181030's at Pontremoli
  // (-19393, 23430) and (-19366, 23433), crowded before, are buried now. Five bores by such ends draw
  // 2 to 5 wall triangles more or fewer (walls 69901 -> 69892).
  // With a rail bridge over an underpass reaching only as far along it as its own track needs, 11 pieces of track beside one
  // lie at grade again and the bank stands over the underpasses' mouths: 8 low mouths at Sarzana (-13556.6, -5898.2), Santo
  // Stefano (-17319.5, -4547.1), (-17339.6, -4555.3), (-17629.7, -2267.4), (-17673.8, -2242.6) and Vezzano (-19091, -3767.2),
  // (-19100.7, -3774.9), (-19110.9, -3745.1) are 5 head walls and 3 crowded (heads 67 -> 72, low 282 -> 274, crowded 29 ->
  // 32, and, with the railway's bends laid as curves, walls 69892 -> 69897).
  // With each river as wide as its own channel by reach, the ground over the bores beside one moved (no
  // mouth changes kind; walls 69897 -> 70017).
  // With the roads' bends laid as curves and their levels to the centimetre, the ground moves a few centimetres over the bores:
  // Via Casello's mouth (-18056, 20181) gets a portal where it had a head wall and (-18375, 22295), crowded before, a head wall
  // (portals 97 -> 98, crowded 32 -> 31, metres 22239 -> 22241, walls 70017 -> 70354).
  // The walls rise to ROOF over the road, meet at the mitre of each bend and are cut where the floor goes level (bores.ts): walls 70354 -> 72011.
  assert.deepEqual(checkTunnels(wholeVectors()), {
    tunnels: 578,
    passages: 235,
    metres: 22241,
    walls: 72011,
    mouths: 629,
    portals: 98,
    heads: 72,
    buried: 6,
    housed: 148,
    low: 274,
    crowded: 31,
  })
})
