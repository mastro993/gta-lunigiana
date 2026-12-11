# Adding a part to the map

The runbook for adding a part to the map, its tools, and what each part changed. This page
continues [docs/map.md](map.md), which describes the build itself.

## Adding a part

The map grows one part at a time (issue #3 holds the extent, the order of the parts and the runbook
each part follows). A part is a key in `PARTS` (`src/tools/region.ts`) with its rectangles in local
metres, on 100 m multiples, and, where it plays less than them, a mask, a ring `<KEY>_MASK` in
`src/tools/part-masks.ts` (`region.ts` keeps the comment on how it was drawn; it reached the lint's
700 lines with the Zeri's ring): one simple counter-clockwise
ring on 0.1 m inside the rectangles, its edges and all it encloses, with no strip of play or of the
ground beyond it narrower than 2.5 m between two edges, the truck's 2.45 m, since the outline walls
both its sides (`checkMask` throws on any other when a tool loads the region, naming the fault, and the region's test checks every region's; the game does not check them: a mask
round a gap the rectangles leave fails too). The
region's play area is the union of its parts' masks, or rectangles where a part has none, and its
`bounds`, the built terrain, the box round every part's rectangles ([section
2](map.md#2-projection-and-play-area-geometryts-play-areats)). Lunigiana's parts are `lucido`, with no
mask, `fivizzano`, masked off Emilia-Romagna, `fosdinovo`, masked off Carrara's corner, `aulla`,
masked off Liguria's Calice al Cornoviglio and Follo, `sarzana`, masked off La Spezia's and
Lerici's suburbs and the Gulf of La Spezia, `bagnone`, masked off Emilia-Romagna beyond the ridge,
`comano`, masked off Emilia-Romagna beyond the ridge too, with its bend at the Cerreto,
`pontremoli`, with no mask, `coast`, masked to 1 km round its comuni with its sea, bent out once
round the road loops within 150 m of its edge, `cisa`, masked off
Emilia-Romagna beyond the ridge with its bends round the landmarks on the border, the Passo della
Cisa's houses and 13 farm-track loops, and `zeri`, last in `PARTS`, masked to the comuni of Zeri,
Pontremoli and Mulazzo + 1 km and, in Emilia-Romagna, to the regional border, with its bends round
the landmarks on the border, the Passo dei Due Santi's chapel and the Zum Zeri's pistes and 4
farm-track loops. Its sources are its manifest, `data/parts/<part>.json`:
`pick-sheets` writes `ctr`, `pick-lidar` `lidar`
and `dsm2021`, and the rest are written by hand, `dtm10` from the provinces the LiDAR's holes lie in
and the older surveys from `rt-index`'s lists: `ctr2009` the 2009 sheets whose own mapped area
(`AC_a`) meets the part, among the frames `pick-sheets` lists with no 2019 sheet, and `ctr10k` and
`dbt2k` each section or comune by its archive's name with the MD5 and no extension, as `rt-index`
found it (`S_249020_2010_6707_a797…`, `DBT2K_045014_PONTREMOLI_2010_2010_3003_21f4…`). List a
1:10 000 section only where nothing finer maps the part's buildings: its mapped area drops every OSM
building in it, but only on the ground the listing part adds (its rectangles less every earlier
part's, in `PARTS` order; `sectionReach` in `reach.ts`), never on an earlier part's: a section
covers up to 40 km² of the parts beside it, and their OSM buildings stay (the user's choice on
issue #24, for Pontremoli's sections 233040, 233080, 233110 and 233120, which also cover Aulla's
and Bagnone's ground). A comune's DBT applies by the same rule (`comuneReach`): its zones map the
survey's area, which drops every later source's buildings, and the archive is pinned cut to the box
round every part that lists it (the union of their rectangles + 500 m, `dbtRects` in
`manifest.ts`), so a zone cut at that box's edge maps ground whose units the file does not hold.
Pontremoli's zone #28 met the box's north edge and mapped Groppodalosio, Casalina and Previdè, in
the Cisa's part, where the DBT holds no unit: 24 OSM and 1:10 000 buildings went and Groppodalosio's
district lost its parked spots (one house stood within 450 m of the village's node, and Casalina's 7
spots took its parked cars), until the DBT applied only on the ground of the parts that list it:
the district holds 15 spots with the rule. The box round Pontremoli's and Zeri's parts holds 1,079
of Pontremoli's units north of y 26000, up to y 28708, most of them in the Cisa's corner that
Zeri's rectangle covers and the Cisa's part plays (x −28800…−24700, y 26000…28200), so the units
reach beyond the listing parts' play areas, as the 500 m pad always reached 500 m into the
neighbours of Pontremoli's part.
A comune with two DBT surveys, one of 2010–2013 and one of 1988–2006 (the cartoteca's `dbt.2k` index
over Lunigiana and round it lists 20 on 2026-11-03, all in the province of Lucca, Minucciano, Piazza
al Serchio, Sillano, Camporgiano, San Romano in Garfagnana and Vagli Sotto among them), lists the
one that maps the part: `fetch-rt` pins a comune's layers by its ISTAT code alone, and
`readManifest` refuses two of one comune. A part in Liguria's comuni, which have no CTR or land
cover of Regione Toscana's, runs `pnpm fetch-lig <part>` before `pnpm fetch-rt`: the build reads
each of a region's parts' NC5 and land use from `data/raw/lig/<part>/`, and `fetch-rt`'s chain fills
the cells its LiDAR leaves from the part's DTM crops there ([section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). A part on the coast (#21) runs
`pnpm fetch-osm <part>` before `fetch-rt` too, so the order is `fetch-lig`, `fetch-osm`, `fetch-rt`:
the chain's sea step reads the coastline in the part's own extract, and without it the sea's cells
and the shore Liguria's DTM leaves empty fall through to Emilia-Romagna's DTM, which fills them with
junk rather than failing ([Known data limitations](map.md#known-data-limitations)). Its sea floor comes
from the isobaths `fetch-lig` writes (every Liguria part's fetch writes the file, empty inland), its
beaches' material from Spiagge, and a coastal corner past Liguria's border (the retired coast test
region's Carrara wedge) needs its province's 10 m DTM in the manifest. A part that moves the box's
edge makes the earlier parts' tiles there longer, and their ground is fetched again before its own:
Pontremoli's (issue #24) moved the west edge from x −23100 to −24700, so the tiles of column −12 (x
−24000…−22000), which `fetch-rt` had cut at x −23100, run on to their own edge: 6 of Aulla's (j 1…6)
and 6 of Sarzana's (j −5…0) took a strip of Liguria's ground of 470,222–471,865 cells of 2 m each
(134,032 on −12_−5, which the box's south edge cuts). The order was `fetch-lig` for `aulla`,
`sarzana` and `pontremoli`, then `fetch-rt` for the three (2026-12-09: `fetch-lig` 27.5, 36.8 and
16.7 s; `fetch-rt` 180.7, 137.7 and 240.5 s, resident up to 4.98, 4.57 and 6.55 GB, Pontremoli's
with 56 tiles to mosaic, 38 of them gaining cells). The Cisa's part (issue #25) moved the west edge
to x −28800 and the top from y 26000 to 35000, so Pontremoli's tiles of column −13 (x −26000…−24000)
run on to their own edge now and `fetch-lig` and `fetch-rt` for `pontremoli` ran again before the
Cisa's own (2026-12-10: `fetch-lig pontremoli` 29.4 s, `fetch-rt pontremoli` 316.7 s, 3.81 GB
resident, the tiles of column −13 gaining cells, −13_12's 675,873 among them), then `fetch-osm cisa`
(43.1 s, 49,506,843 B, 219,857 nodes, 13,444 ways and 532 relations) and `fetch-rt cisa` (190.1 s,
9.38 GB resident: 1,478 land-cover polygons of the UCS; of the open ground the LiDAR leaves, the
2021 surface model fills 339,166 m² (its rim 242 cells, within −2.3 to 0.2 m of the better source,
602 fitted), 1,513,545 m² of the 1,852,711 m² without LiDAR being canopy, pits, scraps or unmeasured
past the 10 m DTMs; the 10 m DTM 4,615,703 m² (rim 50,686 cells, −16.0 to 17.7 m, 114,090 fitted)
and Emilia-Romagna's DTM 5x5 43,628,947 m² of the box beyond the border (rim 37,607 cells, −14.7 to
14.1 m, 77,158 fitted)). The Zeri's part (issue #26) moved the west edge to x −36300, which reached
the Cisa's tiles of column −15 (x −30000…−28000) too: `fetch-lig zeri` (71.8 s: 39 crops of
Liguria's DTM, tiles i −19…−15 and j 6…13 where Liguria has data, the NC5's layers, 233 land-use
polygons, no beach and no isobath), `fetch-osm zeri` (35.9 s, 38,059,333 B, 174,311 nodes, 10,133
ways and 271 relations) and `fetch-rt zeri` (2,383 s, most of it downloading the earlier parts'
LiDAR archives into an empty cache, 9.54 GB resident: 1,093 land-cover polygons of the UCS; of the
open ground the LiDAR leaves, the 2021 surface model fills 4,335 m², 15,098 m² of the 19,433 m²
without LiDAR being canopy, pits or unmeasured; the 10 m DTM 58,485 m²; Liguria's DTM 54,696,283 m²
(rim −21.7 to 15.6 m, lattice up to 10.5 m); and Emilia-Romagna's DTM 5x5 29,982,368 m² (rim −15.4
to 9.4 m, lattice up to 6.5 m)). `fetch-rt cisa` ran again (162.8 s, 5.51 GB resident): the box's
growth left its tiles −15_15, −15_16 and −15_17 short by 623,672, 623,076 and 325,581 cells (x
−30000…−28800), which it filled (Emilia-Romagna's DTM 5x5 5,964,272 m²), and every one of the
region's 419 tiles holds every cell it needs (`holes.ts`).
The tools below scope a part and check it. `rt-index`, `coverage` and `footprint-check`
write their scratch in `.research/<part>/` (gitignored), `ortho` in `.research/ortho/` unless given
a file, `playtest` in the folder it is given; every request names only the project in its
`User-Agent` (`net.ts`), and the tools print paths relative to the repository. Measured on `lucido`
on 2026-10-29, on `fivizzano`, issue #17's part, on 2026-11-04, on `fosdinovo`, issue #18's, on
2026-11-07, on `aulla`, issue #19's, on 2026-11-16, on `sarzana`, issue #20's, on 2026-11-21, on
`bagnone`, issue #22's, on 2026-12-08, on `comano`, issue #23's, on 2026-12-08 and 2026-12-09 and on
`pontremoli`, issue #24's, on 2026-12-09, on `cisa`, issue #25's, and on `zeri`, issue #26's, on
2026-12-10 (arm64, Node 24.14.1).

- **`pnpm footprint-check <part> [--refresh]`** (`footprint-check.ts`, the report in
  `footprint-report.ts`, geometry in `footprint.ts`) checks what the part's edges cut through: one
  Overpass query over the box round the part's rectangles + 1 km (place nodes, building centres,
  highway ways; cached in `footprint-osm.json`). It judges the part's play area, its mask where it
  has one, else its rectangles' union, cut into straight edges named by the way they face out:
  `E x=4900 y -6100..3900` along a vertical or horizontal line, and on a mask's slanted edge the
  nearest compass point, the bearing and the ends, `NE 53° 800,2000..2000,400`. An edge is cut
  wherever another part's play area starts or stops beside it, and a piece whose outer side lies in
  another part's play area (its mask, or its rectangles without one) is a seam with that part:
  listed, never a finding. It reports the places within 300 m of an edge that is not a seam,
  clusters of 5 or more buildings linked at 50 m with a member within 300 m of one, and the roads
  that leave the play area across such an edge and come back (ways join at shared nodes, so a road
  split into several ways counts); paths and steps are notes, not findings. The play area a road
  leaves, and a place or building lies inside, is every built part's, so a road out through a seam
  runs on a built part and never leaves, and one out and back across another part's edges alone is
  that part's to judge. A road whose way out runs to within 50 m of the query box's edge without
  coming back is listed as unresolved: the 1 km pad is how deep the check sees. It writes
  `footprint.json`, with the mask when the part has one. `lucido`: 32 places, 23 clusters
  (Argigliano, 188 buildings, is cut 2 m inside the east edge), 16 drivable re-entries (the SR445
  runs 780 m outside the north edge), 15 path notes, 7 unresolved roads (the SR445 north, the SP10
  west) and 2 paths; 99 s with the query, 0.2 s cached. `fivizzano`, with its mask (42 vertices, 43
  edges, 2 of them seams with lucido: y 3900 for x −2900…4900 and x 4900 for y −900…3900), over 221
  places, 12,538 buildings and 3,186 highway ways: 15 places, 34 clusters, 40 drivable re-entries,
  12 path notes and 2 unresolved roads (the SS63 north of y 13000 and an unclassified road south of
  the leg's y −900), in 150 s with the query (one Overpass mirror answered 504 and the next served
  it). Every finding on a permanent edge lies on the Serchio side, in Minucciano and Sillano
  Giuncugnano, where the roads belong to the Garfagnana's network and the runbook's road rule cannot
  be met: 14 roads leave and come back there (towards Minucciano town, Sermezzana, Varliano, Piazza
  al Serchio and Ponteccio), and Sermezzana (148 buildings, 90 m out) and Capoli (47, 140 m) lie
  whole outside. The rest lie on edges later parts join: y 3900 west of lucido (#18, joined since),
  x −5300 (#19) and y 13000 (#22, #23) ([Known data limitations](map.md#known-data-limitations)).
  `fosdinovo`, with its final mask (17 vertices, 18 edges, 2 of them seams: x −2900 for y
  −5324.9…3900 with lucido and y 3900 for x −5300…−2900 with Fivizzano), over 125 places, 8,926
  buildings and 2,655 highway ways: 12 places, 55 clusters, 43 drivable re-entries, 4 path notes
  and 6 unresolved roads, in 271 s with the query (one Overpass mirror timed out and the next
  served it). All lie on edges later parts join, x −11500 (#20), y −6100 west of x −4600 (#21) and
  y 3900 west of x −5300 (#19), but on its permanent edges in Carrara: Castelpoggio's houses run on
  in a chain to Noceto, whose 163 buildings cluster 147 m past the south edge (x −4600…−4000),
  Via Giacomo Ricci (61316266) loops out 583 m across y −6100 to Noceto and back, the Ruschetti
  locality and 5 houses stand 104–111 m past x −4000, and the SP73 leaves once, at (−4000, −5563),
  toward Gragnana. On the issue's mask, the line 1 km beyond the comuni alone, the critic found
  Castelpoggio 89 m out and the SP73 out 1,985 m and back, so the mask bends out east of x −4000
  ([section 2](map.md#2-projection-and-play-area-geometryts-play-areats)). `aulla`, with its mask (178
  vertices, 179 edges, 2 of them seams: x −5300 for y 3900…13000 with Fivizzano and y 3900 for x
  −11500…−5300 with Fosdinovo), over 199 places, 15,739 buildings and 4,456 highway ways: 19 places,
  28 clusters, 38 drivable re-entries, 10 path notes and 9 unresolved roads (the A15's two
  carriageways, the SS62, the SS 665 and the SP61 north of y 13000, and the A15's two south of y
  3900 west of x −11500), one Overpass mirror timing out and the next serving it. Every finding lies
  on an edge a later part joins: y 13000 (#22, #24: Villa di Panicale's 123 buildings straddle it,
  and the SP26 by Virgoletta runs out 1,351 m and back), y 3900 west of x −11500 (#20: Via
  Calamazza and the tracks south of Aulla, and houses by Casa Borsi astride it) and the Ligurian
  mask (#20: the SP14 out 928 m and back west of Podenzana, and houses by Il Bosco astride it).
  `sarzana`, with mask R′ before the Via San Venerio bend (297 vertices, 299 edges, 2 of them
  seams: x −11500 for y −6100…3900 with Fosdinovo and y 3900 for x −21568.6…−11500 with Aulla),
  over 195 places, 38,239 buildings and 13,606 highway ways: 11 places, 107 clusters, 70 drivable
  re-entries (many on the edges part 5, #21, joins: x −11500 south of y −6100 and y −8500 east of
  x −15000), 12 path notes, 6 unresolved roads (the A12's two carriageways toward Brugnato across
  y 3900 west of Aulla's mask, an unclassified road there, the A12's two south across y −8500 and
  the SP15 west of x −23100) and a path south across y −8500. The one large cut is Termo's ribbon
  of houses at La Spezia's border, 735 of its 1,549 buildings inside, which the user chose to leave
  cut rather than bend R′ round it; the mask bends
  round the critic's clusters, out where most of a cluster lies inside and in where most lies
  outside, never into the extent's comuni ([section
  2](map.md#2-projection-and-play-area-geometryts-play-areats)). `bagnone`, with its mask when it ran
  (116 vertices, 117 edges, 2 of them seams: y 13000 for x −13500…−5300 with Aulla and for x
  −5300…−4500 with Fivizzano; 122 vertices in the final mask), over 138 places, 5,036 buildings and
  1,834 highway ways: 24 places within 300 m of an edge, 25 clusters, 35 drivable re-entries, 68
  path notes and 2 unresolved roads (tracks leaving across x −13500 at y 23770 and y 25969). Every
  finding lies on an edge a later part joins: x −4500 (#23, joined: Tavernelle, Taponecco and Varano
  101, 104 and 176 m east of it, Tavernelle's 184 buildings cut 2 m from it, 57 of them inside, and
  the SS 665 out 1,865 m and back), x −13500 (#24: Filetto 41 m west of it, Mocrone's 102 buildings
  cut 1 m from it, the SP33 to Gigliana out 2,732 m and back) and y 26000 (#25: paths out 4,421 m
  and back). The critic's choice, to accept the temporary edge at x −4500 or to move it to
  x −3900 (+7.8 km²), went to the user, who kept x −4500. `comano`, with its final mask (201
  vertices, 2 seams: x −4500 for y 13000…22007.1 with Bagnone and y 13000 for x −4500…8939.6 with
  Fivizzano), over 101 places, 3,462 buildings and 1,706 highway ways (box −5500, 12000 to 10000,
  23400): 7 places within 300 m of an edge, all localities but the hamlet Crocetta, 102 m inside, 3
  clusters (56 buildings round (7866, 15362), on Emilia's side of the Cerreto, none inside; the
  pass's 8 buildings, all inside; Crocetta's 10, all inside), 3 drivable re-entries, 69 path notes
  and 1 unresolved road, on OSM fetched 2026-12-08 (one Overpass instance answered 502, and
  overpass-api.de served the retry). The summits' disc bends of 2026-12-09 (the review of #23) moved
  only path notes, 67 before them: the crest path 517878083 now leaves for 29 m, 4 m deep, east of
  Punta Buffanaro (37 m, 14 m deep, across the old bend's cut) and for 13 m by the border's west arm
  there, the paths round Monte La Nuda and Monte Alto leave or come back at the discs' edges, and a
  5 m note is new below Monte La Nuda. The 3 re-entries all run through Emilia's own network, which
  no bend of the mask can clear: 21.1 km by the SP22, the SP15, the Via Succiso–Scalucchia and
  tracks (out at (1104, 21297), back at (5807, 16664)); 12.3 km out by the SP58 to Cerreto Laghi at
  (7628, 15387) and back by the SS63 at (6962, 15879); and 7.9 km of tracks from Ospedalaccio (5807,
  16664) to the SS63. The unresolved road is the SP665R: it leaves the play area 1.5 km north of
  Passo del Lagastrello, at (856, 21336), and does not come back within the 1 km pad. On the mask
  before the Cerreto bend (139 vertices then) the critic found 5 re-entries, the SS63's 73 m poke
  across the edge at the pass and the SP58's 669 m one on top, and 5 of the pass's 8 buildings
  inside; the user chose the bend ([section 2](map.md#2-projection-and-play-area-geometryts-play-areats)).
  `pontremoli`, with no mask (its rectangle, 6 edges, 3 of them seams: x −13500 for y 11900…13000
  and y 11900 for x −22056.2…−13500 with Aulla, x −13500 for y 13000…26000 with Bagnone), over 247
  places, 13,128 buildings and 2,858 highway ways (box −25700, 10900 to −12500, 27000): 16 places
  within 300 m of an edge (the nearest 61 m inside the west edge, Pedarino's), 8 clusters (7 on the
  north edge, the largest Mignegno's 158 buildings 218 m from it, all inside; Ara del Cerro's 8, 191
  m from the west edge, inside), 19 drivable re-entries (8 across the north edge, 9 across the west,
  2 across the south edge's x −24700…−22056.2 leg), no path note and 10 unresolved roads (across y
  26000 the A15's two carriageways, the SS62, the SP38, the SP39 and a track, across y 11900 the
  SP6, across x −24700 3 tracks) and 2 unresolved paths, one Overpass mirror answering 504 and
  another an error page before the next served it. Every finding lies on an edge of the box with no
  part beyond it yet, or on Liguria's: y 26000 (#25: the A15's galleries by Punta Monte leave at x
  −22078 and −22063 and the SS62 at x −19780, 1,425 m out), x −24700 (#26: the SP6 out 3,794 m
  between y 11942 and 12473, the SP36's and SP37's loops out 1,301 and 569 m and tracks out up to
  773 m) and the south edge's two tracks (77389325 and 128931058), out 2,802 m into Calice al
  Cornoviglio and back, which the mask of no part can clear ([Known data
  limitations](map.md#known-data-limitations)). `cisa`, with its mask (487 vertices, 489 edges, 2 of them
  seams: y 26000 for x −24700…−13500 with Pontremoli and for x −13500…−10476 with Bagnone), over
  the box −29800, 25000 to −8000, 36000 (2026-12-10; OSM through the tool's four Overpass
  mirrors): 319 places, 7,783 buildings and 1,885 highway ways, 9 places within 300 m of an edge,
  2 clusters of 5 buildings or more (50 m links) and 11 drivable re-entries, 62 path notes and, not
  back, 4 unresolved roads and 1 unresolved path. The first mask, the border and its landmark
  discs (253 vertices), left 10 places, 2 clusters (the Passo della Cisa's, 5 buildings with 1
  inside and 5 with none), 22 drivable re-entries (13 within 150 m of the border, all tracks, then
  bent), 65 path notes and 4 unresolved roads (the A15's two carriageways, the SS62 and tracks);
  the user chose the Cerreto's bend at the pass and one round of bends round the 13 loops, which
  left the pass's two clusters wholly inside and 11 re-entries: the 87420297 track at the pass, 6 m
  out and crossed by the pass's bend, 6 long loops into Emilia and 4 on the south edge west of x
  −24700 (135977325 among them) ([Known data limitations](map.md#known-data-limitations)). `zeri`, with
  its mask (338 vertices, 3 seams: x −24700 for y 13400…26000 with Pontremoli and y 26000 for x
  −28800…−24700 and x −28800 for y 26000…28133.5 with the Cisa), over the box −37300, 12400 to
  −23700, 29200 (2026-12-10; OSM through the tool's Overpass mirrors): 202 places, 6,874 buildings
  and 2,390 highway ways, 13 places within 300 m of an edge, 4 clusters of 5 buildings or more,
  15 drivable re-entries, 34 path notes and no unresolved road. The first mask, the border, the
  comuni, the landmarks' discs and the bends at the pass and the ski area (238 vertices), left 13
  places, 4 clusters, 17 drivable re-entries (4 within 150 m of the border, then bent), 35 path
  notes and none unresolved; the 15 that stay are known limits ([Known data
  limitations](map.md#known-data-limitations)).
- **`pnpm rt-index <part>`** (`rt-index.ts`, readers in `cartoteca.ts`, the box in
  `rt-index-file.ts`) lists the cartoteca over the box round every cell `fetch-rt` may read for the
  part, + 500 m (`indexBox`): for a Lunigiana part, the EPSG:3003 box round its tiles' squares cut to
  the region's bounds, whose cells its fetch writes (`tileNeed`); for a test region with terrain of
  its own, its rectangles' box, round the mosaic it writes. The tiles' box holds the rectangles' and
  is wider where a rectangle stops short of its tiles' edges or the region's bounds grow past a
  part's rectangles: lucido's alone was its rectangles' to the metre (1586928, 4883839 to 1595866,
  4894945), and in the region Fivizzano grew it reaches 1,101 m further west and 1,100 m further
  east, where its tiles i −2 and 2 run to x −4000 and 6000, and 116 m further north (1585827,
  4883825 to 1596966, 4895061), so lucido's index was taken again; Fivizzano's reaches 1,112 m
  further south than its rectangles', where the leg's tile runs to y −2000, and 40 m further east.
  `pick-lidar` refuses an index whose box is short of today's (`checkIndexBox`), as when a later part
  grows the region's bounds and so the part's tiles' cells. It asks WFS GetFeature on
  `rt_cartoteca.ctr2k` (sheet frames by year), `ctr10k` (section frames by edition), `lidar2k` (the
  tiles' data footprints by lot), `dbt.2k` (a block per comune and survey, its polygon the comune's,
  not the area it maps) and `lidar2k_DSM_autocorrelazione_2021`. The index has no archive names, so
  it asks a text/html
  GetFeatureInfo (`gfiUrl`) inside each tile's own footprint (`insidePoints`: the widest inside
  spans first, clear of the 50–70 m band below the north edge where the server answers nothing, up
  to 16 points, because the server's footprints do not match the WFS's to the metre) for the
  MD5-suffixed DTM archive and the owner, whose licence the answer states (RT: CC BY 4.0; MATTM: CC
  BY-SA 3.0 IT); inside each 2010 CTR 1:10 000 frame for its EPSG:6707 archive and licence
  (`ctr10k`: section, title, flight, archive, licence); and inside each DBT comune for the archive
  of that block's ISTAT code and flight years, among the comune's every survey, and its licence. It
  HEADs every 2009 and 2019 sheet (printing any whose `ctrUrl` is not the index's `fileshp`: none
  is), 1:10 000 section, DTM tile, DBT archive and DSM element and writes `index.json`. `lucido` on
  2026-11-03: 102 CTR frames (30 of 2019, 18 of 2009), 15 CTR 1:10 000 frames, the 2010 edition of 6
  sections (234140 Fivizzano, 234150 Casola in Lunigiana, 249020 Gragnola, 249030 Minucciano, 249060
  Gragnana, 249070 Gorfigliano, 2.59–3.97 MB each), 99 LiDAR tiles (54 of lot 004, 25 of 005, 20 of
  MATTM's 006), 7 DBT blocks (Minucciano 2011 and 1988–2000, Carrara 2000, Casola 1988–1993,
  Fivizzano 1993–2000, Fosdinovo 2000, Massa 2000), 15 DSM elements, all archives named and
  answering 200, every section and DBT block CC BY 4.0, in 1,451.7 s and 135.8 MB, as the server
  answered its GetFeatureInfo 503 after about 67 s that day (14 s on 2026-10-29: the run takes the
  server's time). `pontremoli-town`, the test region retired by #24: 6 CTR frames, all of 1993,
  section 233030 of 2010 (5,513,771 B), Pontremoli's DBT of 2010 (52,357,541 B), 18 LiDAR tiles and 4 DSM elements, in
  234.3 s. `fivizzano` on 2026-11-04, over 1584412, 4888033 to 1601445, 4904126: 200 CTR frames (87
  of 2019, none of 2009), 35 CTR 1:10 000 frames (the 2010 edition of 13 sections), 222 LiDAR tiles
  (163 of lot 004, 8 of 005, 1 of 003 and 4 of 010, RT's, and 45 of MATTM's 006 and one 006 tile,
  23d17, whose GetFeatureInfo names no archive), 12 DBT blocks (Giuncugnano 2011, Minucciano 2011
  and 1988–2000, Piazza al Serchio 2010–2011 and 2000, Sillano 2011 and 2000, Aulla 1998, Casola
  1988–1993, Fivizzano 1993–2000, Fosdinovo 2000, Licciana Nardi 1998) and 42 DSM elements, every
  archive answering, in 39 s; lucido's again, over its tiles' box: 135 CTR frames, 21 CTR 1:10 000
  frames, 130 LiDAR tiles, 7 DBT blocks and 25 DSM elements. `fosdinovo` on 2026-11-07, over
  1578335, 4883730 to 1588962, 4894948: 119 CTR frames (52 of 2019, 14 of 2009), 18 CTR 1:10 000
  frames (the 2010 edition of 9 sections), 122 LiDAR tiles (74 of lot 004, 13 of 005 and 10 of 003,
  RT's, and 24 of MATTM's 006 and the 006 tile 23d17, whose GetFeatureInfo names no archive), 4 DBT
  blocks (Aulla 1998, Carrara 2000, Fivizzano 1993–2000, Fosdinovo 2000) and 20 DSM elements, every
  archive answering, in 28 s; and Fivizzano's again, its box grown 698 m west to its tiles' strip
  (1583714, 4888033 to 1601445, 4904126): 208 CTR frames, 35 CTR 1:10 000 frames and 226 LiDAR
  tiles. `aulla` on 2026-11-16, over 1567652, 4891709 to 1586855, 4903919: 197 CTR frames (104 of
  2019, none of 2009), 24 CTR 1:10 000 frames (the 2010 edition of 12 sections), 284 LiDAR tiles
  (140 of lot 004, 62 of 003 and 12 of 014, RT's, the 003 tile 24c55 among them, whose
  GetFeatureInfo names no archive or owner, so `pick-lidar` skips it; and 70 of MATTM's 006), 5 DBT
  blocks (Aulla 1998, Fivizzano 1993–2000, Fosdinovo 2000, Licciana Nardi 1998, Tresana 1998–2000)
  and 38 DSM elements, every archive answering; and Fosdinovo's again, its tiles' box grown 500 m
  west to x −12000 (1577835, 4883725 to 1588962, 4894948): 119 CTR frames, 18 CTR 1:10 000 frames,
  122 LiDAR tiles, 4 DBT blocks and 20 DSM elements. `sarzana` on 2026-11-21, over 1566746,
  4881203 to 1580987, 4894846: 52 CTR frames (37 of 2019, none of 2009), 20 CTR 1:10 000 frames
  (the 2010 edition of 10 sections), 114 LiDAR tiles (58 of lot 004 and 24 of 003, RT's, and 31 of
  MATTM's 006 and the 006 tile 23c02, whose GetFeatureInfo names no archive), 2 DBT blocks (Aulla
  1998 and Fosdinovo 2000, which its manifest does not list) and 20 DSM elements, every archive
  answering, in 22 s; and lucido's, Fosdinovo's and Aulla's again, over their tiles' boxes grown to
  Sarzana's bounds. `bagnone` on 2026-12-08, over 1575581, 4901794 to 1586723, 4916914: 97 CTR
  frames (52 of 2019, none of 2009), 22 CTR 1:10 000 frames (the 2010 edition of 11 sections), 127
  LiDAR tiles (89 of lot 004, 11 of 003 and 10 of 013, RT's, the 013 tile 24c12, whose
  GetFeatureInfo names no archive, and 16 of MATTM's 006), 2 DBT blocks (Pontremoli 2010 and
  Licciana Nardi 1998, which its manifest does not list) and 32 DSM elements, every archive
  answering, in 27 s; and Aulla's, Fivizzano's again over their tiles' boxes grown to Bagnone's
  (Aulla's: 217 CTR frames, 316 LiDAR tiles and 39 DSM elements; Fivizzano's: 222, 236 and 42).
  `comano` on 2026-12-08, over 1583572, 4901892 to 1600692, 4915113: 77 CTR frames (40 of 2019, none
  of 2009), 18 CTR 1:10 000 frames (the 2010 edition of 9 sections), 73 LiDAR tiles (72 of lot 004
  and 1 of 003), 4 DBT blocks (Sillano 2011 and 2000, Fivizzano 1993–2000 and Licciana Nardi 1998;
  none maps Comano's own ground, so its manifest lists none) and 25 DSM elements, every archive
  answering, in 17 s. Its tiles grow the region's box no further, so no earlier part's index was
  taken again.
  `pontremoli` on 2026-12-09, over 1564928, 4899680 to 1578765, 4916814: 117 CTR frames (62 of
  2019, 44 of 1993, 8 of 2000 and 3 the index gives no year: 6153A, 6153B and 61505), 14 CTR 1:10
  000 frames (the 2010 edition of 14 sections, 216140–233160), 274 LiDAR tiles (143 of lot 004, 39
  of 013, 35 of 014 and 13 of 003, RT's, the 003 tile 24c03, the 013 tile 24c12 and the 014 tiles
  25c41 and 25c57, whose GetFeatureInfo names no archive or owner, so `pick-lidar` skips them; and
  44 of MATTM's 006, the tile 25c09 with no archive), 4 DBT blocks (Pontremoli 2010, Zeri 2010,
  Licciana Nardi 1998 and Tresana 1998–2000, of which its manifest lists the first two) and 38 DSM
  elements, every archive answering; and Aulla's and Sarzana's again over their tiles' boxes grown
  to Pontremoli's (Aulla's, 1565746, 4891689 to 1586855, 4904918: 217 CTR frames, 26 CTR 1:10 000
  frames, 316 LiDAR tiles, 5 DBT blocks and 40 DSM elements; Sarzana's, 1565847, 4881194 to 1580987,
  4894846: 52, 20, 114, 2 and 20). The runs were not timed.
  `cisa` on 2026-12-10 (27.5 s), over 1560761, 4915634 to 1582556, 4925860: 29 CTR frames (none of
  2019, none of 2009), 22 CTR 1:10 000 frames (the 2010 edition of 11 sections, of which 234010
  meets no play area), 130 LiDAR tiles (88 of lot 004 and 21 of 013, RT's, the 013 tiles 26c20 and
  26c21 with no archive; and 21 of MATTM's 006, 4 with no archive), 1 DBT block (Pontremoli 2010)
  and 28 DSM elements, every archive answering. `zeri` on 2026-12-10 (31.4 s), over the box
  1553345, 4901573 to 1566767, 4920681: 10 CTR frames (none of 2019), 20 CTR 1:10 000 frames, 87
  LiDAR tiles (83 of lot 004, RT's, and 4 of lot 014), 2 DBT blocks (Pontremoli 2010 and Zeri
  2010) and 28 DSM elements of 2021, every archive answering; the index lists no sheet of 2019 or
  of 2009.
- **`pnpm pick-sheets <part> [--write]`** keeps the 2019 sheets whose mapped area (`AZR`), clipped
  to the part's rectangles, covers a positive area, and lists the frames that meet the part with
  only older sheets. Without `--write` it prints the difference from the manifest's `ctr`; with it,
  it stores them sorted by name. `lucido`: the 25 sheets of the manifest (8.66 km² of `AZR` in the
  78 km² play area); the 5 dropped (23D02, 23D04–07) lie wholly north of it, and 24 frames meet it
  with only 1987, 1993 or 2009 sheets (22D02–15 of 2009 on the Carrara side; the 12 of them whose
  `AC_a` meets lucido, 22D02–07 and 22D10–15, are its `ctr2009`). `fivizzano`: 52 sheets (16.42 km²
  of `AZR` in its 145.82 km² play area, 24E41's 0.16 km² among them), and 36 frames that meet it
  with only sheets of 1987–2006, none of 2009, in 15.5 s. `fosdinovo`: the issue's 31 sheets, every
  one kept (7.10 km² of `AZR` in its 84.98 km² play area), and 22 frames that meet it with only
  older sheets, 9 of them of 2009 (22C08, 22C16, 22D01, 22D02, 22D09, 22D10, 23C64, 23D57 and
  23D58: its `ctr2009`), the rest of 1987 and 1993, in 9.6 s. `aulla`: 75 of the index's 104
  sheets of 2019 (31.53 km² of `AZR` in its 143.80 km² play area; of the issue's 78 candidates,
  24D09, 24D41 and 24D49 map none of it), and 21 frames that meet it with only older sheets, none
  of 2009. `sarzana`: 21 of the index's 37 sheets of 2019 (4.76 km² of `AZR` in its 119.22 km² play
  area, all in its Tuscan comuni but 0.03; of the issue's 22 candidates, 23C11 maps none of it),
  and 4 frames that meet it with only sheets of 1993 (0116B, 0116C, 61305 and 61306), none of
  2009. `bagnone`: 39 of the index's 52 sheets of 2019 (12.23 km² of `AZR`; of the issue's 41
  candidates, 24C11 and 25C11 map none of it), and 14 frames that meet it with only older sheets, of
  1993 and 1997 (0216A–C, 0217A and B, 60202, 60211, 60901, 6092A–C, 6093A and B and 6169A), none of
  2009, in 17.9 s. `comano`: 29 of the index's 40 sheets of 2019, the issue's 29 candidates (7.40
  km² of `AZR` in its 80.70 km² play area; the 11 others map none of it), and 5 frames that meet it
  with only older sheets, 0735A of 1993 and 60901, 6092B, 6093A and 6093B of 1997, none of 2009, in
  7.3 s.
  `pontremoli`: 40 of the index's 62 sheets of 2019, the issue's 40 candidates (17.32 km² of `AZR`
  in its 157.92 km² play area, 11.0%; the 22 others map none of it), and 21 frames that meet it with
  only older sheets, 1440A and B, 25B05–08, 25B14–16, 25B22, 25B23, 25B31, 25B32, 25B38, 25B40,
  26B62–64, 26C57 and 6169A of 1993 and 61501 of 2000, none of 2009. `cisa`: 0 sheets of 2019
  (no CTR 1:2000 of 2019 maps it) and 29 frames that meet it with only older sheets, of 1993, none
  of 2009. `zeri`: 0 sheets of 2019 and 3 frames that meet the play area with older sheets only
  (1417A, 61414 and 61418, the newest of 1993), none of 2009.
- **`pnpm pick-lidar <part> [--lots 004,005] [--write]`** replays `fetch-rt`'s first-wins mosaic
  (`dtm-mosaic.ts`'s reader) on a one-byte mask of the 1 m cells `fetch-rt` fills for the part. For
  a Lunigiana part those are the cells its tiles need (`partTiles`: each tile's square cut to the
  region's bounds, HALO round it, two 1 m cells a lattice cell each way as `tileCrop` takes them;
  `needMask`), and every other cell of the box round them is out of the replay, so an L's notch tile
  is never a hole; for a test region with terrain of its own, its rectangles' crop (`cropOf`), all
  of it to fill. A cell a tile file in `data/raw/rt/dtm` holds counts as written first, as
  `fetch-rt` keeps it; then every earlier part's manifest tiles write, in `PARTS` order, as
  `fetch-rt` mosaics them before the part's (those the index lists: any other lies past its box);
  then RT's tiles of the named lots, in lot order then by sheet, each kept when it writes a needed
  cell nothing wrote before. MATTM's lots are skipped, with their licence. It refuses an index whose
  box is short of `indexBox`'s, which may lack tiles over the rest. It reports the cells needed and
  held, each tile's area, the holes left for the terrain chain, and the surface model's elements
  whose index footprint meets a hole (`elementsOverHoles`), and without `--write` the difference
  from the manifest's `lidar` and `dsm2021`; `--write` stores both. Run it before the part's first
  `fetch-rt`: after that its own cells are held too, so a run keeps only the tiles a fetch would
  still take (where a grown box adds cells) and `--write` drops the rest; to pick a fetched part
  again from the start, delete its tiles' files first, as to fetch it again. On 2026-11-04 every one
  of the 79,588,544 m² lucido's 30 tiles need is held, so a run keeps none of its tiles. Its numbers
  below are from 2026-10-29, on its rectangles' crop before the tile files; on its tiles' cells
  without them they were not measured again, as 36 of its 66 archives are not in the cache and the
  run needs its index (`rt-index`), both over the network. `lucido` (19 s, 565 MB): the manifest's
  66 tiles; holes 654 734 m² in 5 pieces, the largest 361 141 m², exactly the cells `fetch-rt`'s
  chain fills; elements 249062 and 249064. `fivizzano` (2026-11-04, from the archive cache, its
  index over its tiles' box, a crop of 16,096 × 15,156 m): its 56 tiles need 185.43 km², 29.47 km²
  of them held by lucido's tile files, and lucido's 50 tiles over the crop write 8.89 km² first; of
  lot 004's 163 candidates 91 are kept, and lots 005, 003 and 010 (`--lots 004,005,003,010`, 176
  candidates) keep none more; one hole of 2.55 km² is left along the border with Emilia, centred at
  (10242, 11415), 872 × 3,307 m, under the surface model's elements 234123, 234124 and 234164. Its
  first run, over its rectangles' crop with no held cells and no earlier part, kept 130 tiles and
  left 2.57 km². `fosdinovo` (2026-11-07, `--lots 004,003,005`, 54 s): its 30 tiles need 97.66 km²,
  24.00 km² of them held by tile files, and lucido's and Fivizzano's 39 tiles over the crop write
  17.21 km² first; of the 97 candidates 32 of lot 004 are kept, and lots 003 and 005 keep none; one
  hole of 4.548 km² is left, centred at (−6629, −5574), 4,201 × 1,674 m (in play, 1.92 km² of
  Carrara, 1.83 of Castelnuovo Magra and 0.65 of Luni), under the surface model's elements 249052
  and 249053. Fivizzano's again, for its tiles' strip x −6000…−5300 that Fosdinovo's box adds
  (`--lots 004,005,003,010`, 126 s): its 56 tiles need 193.20 km², 185.44 km² of them held, and 11
  lot-004 tiles new to its manifest fill the rest, leaving no hole. The retired Bagnone ridge test
  region's: 8 of its 13 tiles; one hole of 12.41 km², elements 234011–234014 and 234051. PR #2 had
  found its 65 tiles with a GetFeatureInfo grid 640 m apart, which missed `22d14` of lot 004, a 98 m
  wide 2010 sliver below Picco di Navola (19 518 m² in the crop, local x 3843–3943, y −5750…−5473)
  that `pick-lidar` added: 506 heightmap nodes moved there, 474 of them under 0.5 m and none on
  average, up to 8.4 m on the steep rock face, where the 2010 and 2012 flights classify the ground
  differently. `aulla` (2026-11-16, `--lots 003,014,004`, the flood's flight first, issue #19): a
  crop of 18,266 × 11,274 m; its 60 tiles need 201.32 km², 34.61 km² of them held by tile files, and
  the earlier parts' 42 tiles over the crop write 12.34 km² first; of the 213 candidates (lot 006's
  70 not requested, the 003 tile 24c55 skipped, as no owner or licence is known) 145 are kept, 51 of
  lot 003, 9 of 014 and 85 of 004; two holes of 1.52 km² are left in Liguria past its mask, the
  larger 1.41 km² centred at (−21845, 5799), 608 × 2,360 m, under the surface model's elements
  233153, 233154 and 248034. Fosdinovo's again, for the strip x −12000…−11500 that Aulla's box adds
  to its tiles (`--lots 004,003,005`): its 30 tiles need 102.77 km², 97.66 km² of them held, and 7
  lot-004 tiles new to its manifest fill the rest but for a 348 m² hole at (−12053, −3987), 4 × 87
  m, under the element 248081, which its manifest gained too. `sarzana` (2026-11-21, `--lots
  003,004`): a crop of 13,304 × 12,706 m; its 49 tiles need 165.92 km², 42.32 km² of them held by
  tile files, and the earlier parts' 63 tiles over the crop write 24.04 km² first; of the 82
  candidates 11 are kept, 6 of lot 003 and 5 of 004; two holes of 90.27 km² are left, the larger
  89.78 km² centred at (−18099, −4321), in Liguria, which Liguria's DTM fills, under the surface
  model's elements 248032, 248034, 248042, 248043, 248081, 248082, 248121 and 249094. Its box took
  the earlier parts' again for the strips it adds to their tiles: lucido's manifest gained 16 tiles
  (2 of lot 004, 14 of 005), a hole of 0.18 km² left at (−3663, −7933) under the elements 249091 and
  249104; Fosdinovo's 9, a hole of 9.10 km² left, centred at (−6868, −7191), 7,458 × 1,974 m, under
  248121, 249091, 249094 and 249104; and Aulla's 2 (24b13, 24b21), holes of 4.04 km² left, the
  larger 3.82 km² at (−22754, 6779) in Liguria, under 233113. `bagnone` (2026-12-08, `--lots
  004,013,003`, 93 s): a crop of 10,204 × 14,182 m; its 35 tiles need 141.66 km², 10.96 km² of them
  held by tile files, and the earlier parts' 32 tiles over the crop write 10.25 km² first; of the
  110 candidates (lot 006's 16 not requested, the 013 tile 24c12 skipped, as no owner or licence is
  known) 63 are kept, 57 of lot 004 and 6 of 013, none of 003; two holes of 33.96 km² are left, the
  larger 33.96 km² centred at (−7452, 23830), 9,191 × 5,761 m, along the ridge, under the surface
  model's elements 233041, 233042, 233124, 234011, 234012, 234013, 234014 and 234051. Aulla's again,
  for the strip y 13000…14000 that Bagnone's box adds to its tiles' row j 6 (`--lots 003,014,004`):
  its 60 tiles need 231.51 km², 222.43 km² of them held, 2 tiles new to its manifest (24b13 and
  24b14, lot 014) fill the rest but for a 0.078 km² hole at (−14454, 13969), 667 × 201 m, under the
  element 233124; Fivizzano's again (`--lots 004,005,003,010`): its 56 tiles need 209.87 km², 195.29
  km² of them held, 9 lot-004 tiles new to its manifest (24d01–24d08 and 24e01) fill the rest but
  for two holes of 1.94 km², the larger 1.04 km² at (−800, 13768), 2,134 × 727 m, under 234101,
  234104, 234111 and 234124. `comano` (2026-12-08, `--lots 004`, 25.5 s): a crop of 16,184 × 12,284
  m; its 48 tiles need 193.97 km², 54.44 km² of them held by tile files, and the earlier parts' 54
  tiles over the crop write 12.34 km² first; of the 72 candidates 18 are kept; one hole of 105.24
  km², Emilia and the ridge, is left, centred at (3336, 20036), 14,098 × 10,142 m, under the
  surface model's 16 elements 234011, 234012, 234022, 234023, 234051, 234061–234064, 234072–234074,
  234101, 234104, 234111 and 234124 (the issue's list differs from them by five elements, 234052,
  234091 and 234114 against 234011 and 234124: the tool's footprint rule decides). `pontremoli`
  (2026-12-09, `--lots 013,014,004,003`, 122 s, 855 MB): a crop of 12,900 × 16,196 m; its 56 tiles
  need 204.99 km², 70.57 km² of them held by tile files, and the earlier parts' 87 tiles over the
  crop write 15.76 km² first; of the 226 candidates (lot 006's 44 not requested, the 003 tile 24c03,
  the 013 tile 24c12 and the 014 tiles 25c41 and 25c57 skipped, as no owner or licence is known) 113
  are kept, 27 of lot 013, 19 of 014 and 67 of 004, none of 003; two holes of 2.99 km² in all are
  left, the larger centred at (−23963, 10917), 1,638 × 3,031 m, in Liguria south of the part's edge,
  under the surface model's elements 233083, 233101 and 233113. `cisa` (2026-12-10, `--lots 004,013`,
  61.5 s, crop 20,858 × 9,288 m from EPSG:3003 1561230.5, 4916103.5): 107 candidates in lot order,
  its 55 tiles need 188.79 km², 1.46 km² of them held by tile files, and the earlier parts' 11
  tiles over the crop write 2.05 km² first; 79 are kept, 76 of lot 004 and 3 of 013 (lot 006's
  MATTM tiles are not requested), one hole of 48.58 km² is
  left, centred at (−14763, 31677), 20,858 × 9,046 m, in Emilia, under the surface model's elements
  216102, 216111–216113, 216122–216124, 216144, 216161, 216162, 217133, 217134, 233041 and 234014;
  the tool run again for Pontremoli over the grown box (`--lots 013,014,004,003`, 59.8 s) kept 11
  tiles and left one hole of 4.34 km², centred at (−25424, 11645), 2,034 × 3,855 m, under the
  element 233101. Its box took Aulla's and Sarzana's
  again for the strip of their column −12 it adds (x −24100…−23100, 1.0 km). Aulla's (`--lots
  003,014,004`, 50 s, 880 MB): its 60 tiles need 242.38 km², 231.53 km² of them held, and lucido's,
  Fivizzano's and Fosdinovo's 47 tiles over the crop write nothing first; 5 are kept, 4 of lot 004
  and 1 of 014, all in its manifest already, so the manifest stays; one hole of 8.76 km² is left in
  Liguria, centred at (−23596, 6906), 1,002 × 9,823 m, under the elements 233113, 233153, 233154 and
  248034, which `fetch-rt` filled from Liguria's DTM (8,757,778 m²). Sarzana's (`--lots 003,004`, 16
  s, 903 MB): its 49 tiles need 177.25 km², 165.92 km² of them held, and the earlier parts' 63 tiles
  over the crop write 0.06 km² first; none is kept and the manifest stays; one hole of 11.26 km² is
  left, centred at (−23594, −2282), 2,192 × 12,578 m, under the element 248034, which `fetch-rt`
  filled from Liguria's DTM (7.17 km²) and the sea (2.29 km²). The `dtm10` list is written by hand,
  from the provinces the holes lie in (the 10 m DTMs have no index layer: Massa-Carrara's for
  Sarzana's, Bagnone's, Comano's, Pontremoli's, the Cisa's and Zeri's parts, which filled 3,831 m²
  of Pontremoli's, 4.04 km² of the Cisa's and 0.18 km² of Zeri's play area).
  Emilia's side of Comano's hole takes Regione Emilia-Romagna's DTM 5x5 in `fetch-rt`'s chain, as
  #10 settled.
  `zeri` (`--lots 004`, 92 s, crop 12,484 × 18,172 m from EPSG:3003 1553814.5, 4902041.5): 83
  candidates in lot order; its 63 tiles need 223,063,340 m², 48,922,372 m² of them held by tile
  files, and the earlier parts' 44 tiles over the crop write 7,039,830 m² first; 43 are kept, and
  one 4-connected hole of 84.74 km² is left, centred at (−33158, 19732), in Liguria and Emilia
  beyond the LiDAR, under the surface model's elements 216143, 216144, 233011, 233013, 233014,
  233051, 233052, 233063, 233101 and 233104; with `--lots 004,014` the 4 tiles of lot 014 (24b05,
  24b13, 25b45 and 25b53) write no needed cell (84 m² in the crop, none first) and the 43 are the
  same. The issue's 62 tiles of lot 004 were counted before the earlier parts' tiles took their
  cells.
- **`pnpm coverage <part> [--refresh]`** (`coverage.ts`, raster in `coverage-grid.ts`) tallies, per
  comune (OSM `admin_level=8` boundaries), the part's play area (its mask, or else its rectangles)
  mapped by the manifest's 2019 sheets, by each LiDAR lot (the index footprints in manifest order,
  first wins) and by no LiDAR, and, once `fetch-rt` has written the part's terrain under every cell
  of its play area, by each source the chain took past the LiDAR (surface model, 10 m DTM, Liguria's
  DTM ed. 2023, DTM 5x5) at each cell's centre: for a Lunigiana part from the files of its tiles
  (`tileSource`: the nearest lattice cell, in the file of the tile whose square holds the centre),
  for a test region with terrain of its own from its `dtm-src.bin`. A source the chain gains fails
  the typecheck until it has a column, and `fillLayer` throws on one it does not know. It tallies
  the UCS 2019 woods (311–313, 324) against OSM's forest too, on 10 m cells counted when their
  centre lies in the play area; it stops when the manifest holds no picks yet. It prints the
  markdown table for the PR and writes `coverage.md` and `coverage.png`. `lucido`: 6 comuni
  (Fivizzano 50.62 km²); CTR 11.1%, lot 004 78.6%, lot 005 20.5%, no LiDAR 0.66 km² (0.7% over the
  mosaic's holes: the footprints' slivers and the 10 m cells); OSM marks 92.7% of the 54.69 km² of
  UCS woods as forest. From its tile files the chain's columns read the surface model on 0.02 km²
  and the 10 m DTM on 0.63 km², each of the 780,000 cells' source the build's sampler's (`loadDtm`)
  too (2026-11-04, the columns alone: the whole run needs its index and the Overpass answers).
  `fivizzano` (2026-11-04, its mask honoured, every part's LiDAR in `PARTS` order, so lucido's lot
  005 counts nowhere in it), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | no LiDAR | surface model | 10 m DTM |
  |---|--:|--:|--:|--:|--:|--:|
  | Fivizzano | 89.92 | 10.79 (12.0%) | 89.71 (99.8%) | 0.21 | 0.04 | 0.17 |
  | Casola in Lunigiana | 25.64 | 4.29 (16.7%) | 25.64 (100%) | 0 | 0 | 0 |
  | Minucciano | 12.49 | 0.91 (7.3%) | 12.49 (100%) | 0 | 0 | 0 |
  | Sillano Giuncugnano | 11.42 | 0 | 11.07 (96.9%) | 0.35 | 0.19 | 0.16 |
  | Licciana Nardi | 4.40 | 0.43 (9.7%) | 4.40 (100%) | 0 | 0 | 0 |
  | Comano | 1.93 | 0 | 1.93 (100%) | 0 | 0 | 0 |
  | Total | 145.82 | 16.42 (11.3%) | 145.25 (99.6%) | 0.56 (0.4%) | 0.23 | 0.33 |

  Liguria's DTM and the DTM 5x5 fill none of it (Ventasso and Piazza al Serchio hold 0.00 km² of the
  play area); OSM marks 91.4% of the 111.03 km² of UCS woods as forest (108.07 km² of OSM forest).
  `fosdinovo` (2026-11-07, its mask honoured, in 252 s with the Overpass answers), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 005) | no LiDAR | 10 m DTM | Liguria's DTM |
  |---|--:|--:|--:|--:|--:|--:|--:|
  | Fosdinovo | 44.68 | 4.99 (11.2%) | 44.67 (100%) | 0 | 0 | 0 | 0 |
  | Fivizzano | 20.02 | 1.45 (7.2%) | 20.02 (100%) | 0 | 0 | 0 | 0 |
  | Aulla | 8.84 | 0.62 (7.0%) | 8.84 (100%) | 0 | 0 | 0 | 0 |
  | Carrara | 6.31 | 0 | 2.61 (41.4%) | 1.77 (28.0%) | 1.93 | 1.93 | 0 |
  | Castelnuovo Magra | 3.48 | 0.02 (0.6%) | 1.65 (47.4%) | 0 | 1.83 | 0.04 | 1.75 |
  | Sarzana | 1.00 | 0.02 (2.2%) | 1.00 (100%) | 0 | 0 | 0 | 0 |
  | Luni | 0.65 | 0 | 0 | 0 | 0.65 | 0.17 | 0.48 |
  | Total | 84.98 | 7.10 (8.4%) | 78.79 (92.7%) | 1.77 (2.1%) | 4.42 (5.2%) | 2.13 | 2.23 |

  Lot 005's 1.77 km² in Carrara are lucido's tiles of 2012, which count first; the surface model and
  the DTM 5x5 fill none of it. OSM marks 93.4% of the 65.41 km² of UCS woods as forest (67.23 km² of
  OSM forest; the UCS stops at Liguria's border, and the tally reads none of Liguria's land use).
  `aulla` (2026-11-17, its mask honoured, every part's LiDAR in `PARTS` order, so the earlier
  parts' tiles of 2010 count first where they overlap), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 003) | LiDAR (lot 014) |
  |---|--:|--:|--:|--:|--:|
  | Tresana | 44.04 | 7.35 (16.7%) | 30.52 (69.3%) | 8.00 (18.2%) | 5.52 (12.5%) |
  | Aulla | 31.37 | 9.09 (29.0%) | 14.42 (46.0%) | 16.95 (54.0%) | 0 |
  | Licciana Nardi | 25.62 | 9.31 (36.3%) | 11.41 (44.6%) | 14.21 (55.4%) | 0 |
  | Podenzana | 15.61 | 3.34 (21.4%) | 8.26 (53.0%) | 7.34 (47.0%) | 0 |
  | Villafranca in Lunigiana | 12.00 | 0.80 (6.7%) | 7.79 (64.9%) | 4.21 (35.1%) | 0 |
  | Fivizzano | 6.72 | 1.44 (21.4%) | 6.20 (92.2%) | 0.52 (7.8%) | 0 |
  | Mulazzo | 5.75 | 0.20 (3.5%) | 2.53 (44.1%) | 3.21 (55.9%) | 0 |
  | Bagnone | 2.69 | 0.00 (0.1%) | 2.69 (100%) | 0 | 0 |
  | Total | 143.79 | 31.53 (21.9%) | 83.84 (58.3%) | 54.44 (37.9%) | 5.52 (3.8%) |

  No cell of it is without LiDAR, so no source of the chain fills any; Bolano and Calice al
  Cornoviglio hold 0.00 km² of it. OSM marks 88.8% of the 105.23 km² of UCS woods as forest
  (99.12 km² of OSM forest).
  `sarzana` (2026-11-21, its mask honoured, every part's LiDAR in `PARTS` order, 77 tiles), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 003) | no LiDAR | Liguria's DTM |
  |---|--:|--:|--:|--:|--:|--:|
  | Sarzana | 25.67 | 0.01 (0.0%) | 9.27 (36.1%) | 0.00 | 16.39 | 16.20 |
  | Aulla | 19.79 | 3.55 (17.9%) | 9.24 (46.7%) | 10.55 (53.3%) | 0 | 0 |
  | Vezzano Ligure | 18.43 | 0 | 0.65 (3.5%) | 0.29 (1.6%) | 17.49 | 17.46 |
  | Arcola | 16.39 | 0 | 0 | 0 | 16.39 | 16.39 |
  | Santo Stefano di Magra | 13.95 | 0 | 1.35 (9.7%) | 2.75 (19.7%) | 9.85 | 9.76 |
  | Bolano | 11.33 | 0.02 (0.2%) | 7.87 (69.5%) | 3.30 (29.1%) | 0.16 | 0.14 |
  | Follo | 6.60 | 0 | 3.91 (59.2%) | 0 | 2.69 | 2.62 |
  | Fosdinovo | 2.86 | 0.50 (17.4%) | 2.86 (100%) | 0 | 0 | 0 |
  | Lerici | 2.37 | 0 | 0 | 0 | 2.37 | 2.37 |
  | Podenzana | 1.60 | 0.69 (43.0%) | 1.35 (84.3%) | 0.25 (15.7%) | 0 | 0 |
  | La Spezia | 0.18 | 0 | 0 | 0 | 0.18 | 0.18 |
  | Calice al Cornoviglio | 0.07 | 0.00 (0.1%) | 0.07 (100%) | 0 | 0 | 0 |
  | Total | 119.22 | 4.76 (4.0%) | 36.56 (30.7%) | 17.14 (14.4%) | 65.52 (55.0%) | 65.11 (54.6%) |

  The surface model, the 10 m DTM, the DTM 5x5 and the sea fill none of it. OSM marks 88.3% of the
  17.35 km² of UCS woods as forest (43.92 km² of OSM forest; the UCS stops at Liguria's border,
  where the woods are Liguria's land use's, which the tally does not read).
  `bagnone` (2026-12-08, its mask honoured, every part's LiDAR in `PARTS` order, 97 tiles; its
  comune boundaries from Overpass), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 013) | no LiDAR | surface model | 10 m DTM |
  |---|--:|--:|--:|--:|--:|--:|--:|
  | Bagnone | 70.98 | 7.71 (10.9%) | 57.32 (80.7%) | 0 | 13.67 (19.3%) | 0.83 | 12.84 |
  | Filattiera | 13.53 | 0.35 (2.6%) | 8.36 (61.7%) | 0 | 5.18 (38.3%) | 0.14 | 5.04 |
  | Licciana Nardi | 12.15 | 1.18 (9.7%) | 12.05 (99.2%) | 0 | 0.10 (0.8%) | 0 | 0.10 |
  | Villafranca in Lunigiana | 8.65 | 3.00 (34.6%) | 8.62 (99.6%) | 0.03 (0.4%) | 0 | 0 | 0 |
  | Corniglio | 0.01 | 0 | 0 | 0 | 0.01 | 0 | 0.01 |
  | Monchio delle Corti | 0.01 | 0 | 0 | 0 | 0.01 | 0 | 0.01 |
  | Total | 105.34 | 12.24 (11.6%) | 86.35 (82.0%) | 0.03 (0.0%) | 18.96 (18.0%) | 0.97 | 17.99 |

  Lot 003 holds none of it, and Liguria's DTM, the DTM 5x5 and the sea fill none. The 19.3% of
  Bagnone's comune without LiDAR is the ridge band the issue counts; Corniglio's and Monchio delle
  Corti's 0.01 km² are the mask's 20 m bends round the ridge landmarks. OSM marks 90.7% of the
  87.34 km² of UCS woods as forest (82.37 km² of OSM forest).
  `comano` (its mask honoured, every part's LiDAR in `PARTS` order, 73 tiles; the CTR, LiDAR and
  woods columns on 2026-12-08 in 80 s with its comune boundaries and woods asked of Overpass and
  the UCS, every column again on 2026-12-09 from their cache, in 3 s, on the mask with the summits'
  disc bends and the Cerreto's closed one), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | no LiDAR | surface model | 10 m DTM | DTM 5x5 |
  |---|--:|--:|--:|--:|--:|--:|--:|
  | Comano | 52.85 | 6.01 (11.4%) | 21.80 (41.2%) | 31.06 (58.8%) | 1.24 | 29.80 | 0.02 |
  | Licciana Nardi | 13.78 | 0.35 (2.6%) | 9.03 (65.5%) | 4.76 (34.5%) | 0.55 | 4.21 | 0 |
  | Fivizzano | 13.77 | 1.01 (7.4%) | 13.77 (100.0%) | 0 | 0 | 0 | 0 |
  | Bagnone | 0.25 | 0.00 (0.0%) | 0.00 (0.0%) | 0.25 (100.0%) | 0.09 | 0.15 | 0 |
  | Ventasso | 0.04 | 0.02 (36.5%) | 0.04 (96.4%) | 0.00 (3.6%) | 0 | 0.00 | 0 |
  | Monchio delle Corti | 0.00 | 0.00 (13.6%) | 0 | 0.00 (100.0%) | 0 | 0.00 | 0 |
  | Total | 80.70 | 7.40 (9.2%) | 44.63 (55.3%) | 36.06 (44.7%) | 1.88 | 34.16 | 0.02 |

  Lot 003 holds none of it, and Liguria's DTM and the sea fill none. Of the 31.06 km² (58.8%) of
  Comano's comune without LiDAR the 10 m DTM fills 29.80, the surface model 1.24 and
  Emilia-Romagna's DTM 5x5 0.02. OSM marks 90.4% of the 62.40 km² of UCS woods as forest (60.31
  km² of OSM forest).
  `pontremoli` (2026-12-09, its rectangle, as it has no mask, every part's LiDAR in `PARTS` order,
  so the earlier parts' tiles of lots 003 and 014 count first where they overlap, 9.46 km² of it
  Aulla's mask; its comune boundaries and woods asked of Overpass and the UCS, in 84 s), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 003) | LiDAR (lot 014) | LiDAR (lot 004) | LiDAR (lot 013) | no LiDAR | 10 m DTM | Liguria's DTM |
  |---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
  | Mulazzo | 59.95 | 5.28 (8.8%) | 3.95 (6.6%) | 14.06 (23.5%) | 36.35 (60.6%) | 5.58 (9.3%) | 0.01 (0.0%) | 0 | 0 |
  | Pontremoli | 45.33 | 2.02 (4.5%) | 0 | 1.87 (4.1%) | 33.03 (72.9%) | 10.43 (23.0%) | 0 | 0 | 0 |
  | Filattiera | 32.72 | 6.03 (18.4%) | 0 | 0 | 21.72 (66.4%) | 11.00 (33.6%) | 0 | 0 | 0 |
  | Villafranca in Lunigiana | 9.75 | 3.83 (39.3%) | 1.64 (16.8%) | 0 | 4.03 (41.3%) | 4.01 (41.2%) | 0.07 (0.7%) | 0.06 (0.6%) | 0 |
  | Zeri | 4.15 | 0 | 0 | 0 | 4.15 (100%) | 0 | 0 | 0 | 0 |
  | Tresana | 4.10 | 0.15 (3.7%) | 0.10 (2.3%) | 0 | 4.00 (97.7%) | 0 | 0 | 0 | 0 |
  | Calice al Cornoviglio | 1.92 | 0 | 0 | 0 | 1.88 (97.9%) | 0 | 0.04 (2.1%) | 0 | 0.02 (0.9%) |
  | Rocchetta di Vara | 0.01 | 0 | 0 | 0 | 0.01 (100%) | 0 | 0 | 0 | 0 |
  | Total | 157.92 | 17.32 (11.0%) | 5.69 (3.6%) | 15.93 (10.1%) | 105.17 (66.6%) | 31.02 (19.6%) | 0.12 (0.1%) | 0.06 | 0.02 |

  The surface model fills 0.01 km² of it, the DTM 5x5 and the sea none; of the 0.12 km² without
  LiDAR (0.1%) Villafranca's comune holds 0.07, Calice al Cornoviglio's 0.04 and Mulazzo's 0.01.
  OSM marks 86.7% of the 117.21 km² of UCS woods as forest (108.40 km² of OSM forest).
  `coast` (2026-12-09, its mask honoured, every part's LiDAR in `PARTS` order, 276 tiles; the CTR,
  LiDAR and woods columns from the Overpass and UCS answers cached by its earlier runs, in 2 s), in
  km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 005) | LiDAR (lot 004) | no LiDAR | surface model | 10 m DTM | Liguria's DTM | sea |
  |---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
  | Ameglia | 14.40 | 0.00 (0.0%) | 0 | 0 | 14.40 (100.0%) | 0 | 0 | 14.31 (99.4%) | 0.09 (0.6%) |
  | Sarzana | 14.06 | 0.01 (0.1%) | 0 | 2.82 (20.0%) | 11.25 (80.0%) | 0 | 0.14 (1.0%) | 10.98 (78.1%) | 0.02 (0.2%) |
  | Luni | 13.15 | 0.00 (0.0%) | 0 | 0 | 13.15 (100.0%) | 0 | 0.75 (5.7%) | 12.40 (94.2%) | 0 |
  | Castelnuovo Magra | 11.45 | 0.00 (0.0%) | 0 | 2.59 (22.6%) | 8.86 (77.4%) | 0 | 0 | 8.77 (76.6%) | 0 |
  | Carrara | 7.53 | 0.00 (0.0%) | 0.06 (0.8%) | 0 | 7.47 (99.2%) | 0.12 (1.5%) | 7.35 (97.7%) | 0 | 0 |
  | Lerici | 3.65 | 0.00 (0.0%) | 0 | 0 | 3.65 (100.0%) | 0 | 0 | 3.65 (100.0%) | 0 |
  | Fosdinovo | 1.16 | 1.16 (99.8%) | 0 | 1.16 (100.0%) | 0 | 0 | 0 | 0 | 0 |
  | Arcola | 0.87 | 0.00 (0.0%) | 0 | 0 | 0.87 (100.0%) | 0 | 0 | 0.87 (100.0%) | 0 |
  | (no comune) | 11.36 | 0.00 (0.0%) | 0 | 0 | 11.36 (100.0%) | 0 | 0.12 (1.0%) | 0.01 (0.1%) | 11.23 (98.9%) |
  | Total | 77.63 | 1.17 (1.5%) | 0.06 (0.1%) | 6.57 (8.5%) | 71.00 (91.5%) | 0.12 (0.2%) | 8.36 (10.8%) | 50.99 (65.7%) | 11.34 (14.6%) |

  Lot 005's 0.06 km² in Carrara are lucido's tiles of 2012, which count first; lot 004's 6.57 km²
  are the 2010 flight's, in Fosdinovo's and Sarzana's tiles (5.40 km² of the part's LiDAR lies past
  the earlier parts' ground). The 2019 CTR maps 1.17 km² of it, all but 0.01 in Fosdinovo's comune,
  and Emilia-Romagna's DTM 5x5 fills none. The sea is 11.36 km² by the comuni's count and 11.34 by
  the terrain's (`terrain.sea`). OSM marks 82.5% of the 3.27 km² of UCS woods as forest (19.69 km²
  of OSM forest; the UCS stops at Liguria's border, where the woods are Liguria's land use's, which
  the tally does not read).
  `cisa` (2026-12-10, its mask honoured, every part's LiDAR in `PARTS` order; its comune boundaries
  and woods asked of Overpass and the UCS), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 013) | no LiDAR | surface model | 10 m DTM | DTM 5x5 |
  |---|--:|--:|--:|--:|--:|--:|--:|--:|
  | Pontremoli | 127.46 | 0.00 (0.0%) | 122.77 (96.3%) | 1.77 (1.4%) | 2.93 (2.3%) | 0.29 | 2.61 | 0 |
  | Filattiera | 2.79 | 0.00 (0.0%) | 1.31 (47.0%) | 0.00 (0.0%) | 1.48 (53.0%) | 0.08 | 1.40 | 0 |
  | Corniglio | 0.07 | 0.00 (0.0%) | 0.03 (46.3%) | 0.00 (0.7%) | 0.04 (53.0%) | 0.00 | 0.04 | 0.00 (0.3%) |
  | Borgo Val di Taro | 0.05 | 0.00 (0.0%) | 0.05 (100.0%) | 0.00 (0.0%) | 0.00 (0.0%) | 0 | 0 | 0 |
  | Berceto | 0.01 | 0.00 (0.0%) | 0.01 (100.0%) | 0.00 (0.0%) | 0.00 (0.0%) | 0 | 0 | 0 |
  | Total | 130.38 | 0.00 (0.0%) | 124.17 (95.2%) | 1.77 (1.4%) | 4.44 (3.4%) | 0.36 | 4.04 | 0.00 |

  Lot 006 (MATTM's, 17 tiles of the index, 4 with no archive) is not requested, and Liguria's DTM
  and the sea fill none. The Cisa's play area without LiDAR is 4.44 km², 3.4% (the issue counted
  6% of its research rectangle): the 10 m DTM fills 4.04 of it and the surface model 0.36. OSM marks
  93.3% of the 115.54 km² of UCS woods as forest (111.71 km² of OSM forest; Filattiera's 62.6% of
  1.43 km² lowest).
  `zeri` (2026-12-10, its mask honoured, every part's LiDAR in `PARTS` order), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | no LiDAR | surface model | 10 m DTM | DTM Liguria | DTM 5x5 | UCS woods | OSM forest | UCS woods marked forest |
  |---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
  | Zeri | 69.66 | 0.00 (0.0%) | 69.54 (99.8%) | 0.12 (0.2%) | 0.01 | 0.11 | 0.00 | 0.00 | 57.12 | 52.58 | 89.2% |
  | Pontremoli | 10.59 | 0.00 (0.0%) | 10.59 (100.0%) | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 10.22 | 10.15 | 98.5% |
  | Sesta Godano | 6.85 | 0.00 (0.0%) | 5.43 (79.3%) | 1.41 (20.7%) | 0.00 | 0.00 | 1.34 | 0.00 | 0.00 | 5.98 | 100.0% |
  | Zignago | 6.03 | 0.00 (0.0%) | 4.19 (69.5%) | 1.84 (30.5%) | 0.00 | 0.00 | 1.74 | 0.00 | 0.00 | 2.64 | 15.2% |
  | Rocchetta di Vara | 2.12 | 0.00 (0.0%) | 1.90 (89.5%) | 0.22 (10.5%) | 0.00 | 0.07 | 0.13 | 0.00 | 0.00 | 0.35 | 92.9% |
  | Mulazzo | 1.43 | 0.00 (0.0%) | 1.43 (100.0%) | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 1.38 | 1.43 | 100.0% |
  | Albareto | 0.04 | 0.00 (0.0%) | 0.04 (96.7%) | 0.00 (3.3%) | 0.00 | 0.00 | 0.00 | 0.00 (3.3%) | 0.00 | 0.02 | 71.4% |
  | Total | 96.72 | 0.00 (0.0%) | 93.12 (96.3%) | 3.60 (3.7%) | 0.01 | 0.18 | 3.22 | 0.00 | 68.73 | 73.16 | 90.8% |

  Lot 014's 4 tiles write no needed cell, so the lot's column is 0.00 and left out. The 2019 CTR
  maps none of it. The UCS stops at Liguria's border, where the woods are Liguria's land use's,
  which the tally does not read, so the Ligurian rows hold none of its woods.
  The 4.15 km² of Zeri's comune beyond the rectangle lie outside the play area.
- **`pnpm ortho <x0>,<y0>,<x1>,<y1> [layer] [out.svg] [--px <m>] [--refresh]`** (`ortho.ts`,
  `ortho-wms.ts`) draws a Regione Toscana orthophoto crop (WMS GetMap in EPSG:4326, which maps
  linearly onto the local frame; 0.5 m a pixel by default, tiled past 4096 px) with the built map's
  building outlines (`monzone.bin` and its tiles joined, `wholeMap`), the `STONE_CORES` discs
  (`stone-cores.ts`) and
  each stream's water width and bed over it, for placing the hand tables. The outlines sit within
  1.8 m of the roofs on the 2010 flight (`rt_ofc.2k10`, the default) and 3.6 m on 2021's, in
  varying directions: roof lean. Its licence
  table follows the layers' metadata: a layer is traceable only when its abstract names Regione
  Toscana (or IGM-RT) as the owner and it links an RT record granting CC BY, as the 1954 flight
  (`10k54`) does. AGEA's flights (`rt_ofc.10k13` and `5k25` among them), Blom's (`10k07`,
  `2k11.aulla`), IGM-RT's 1960s flights (`10k63`, `10k65`, `10k68`) and the layers without an RT
  record (`10k88`, `2k06`, `5k12`) are look only, never traced, and so is any layer the table does
  not list (only band variants such as `.nir` or `.grey.rt` take their flight's row); the tool warns
  and marks the image.
- **`pnpm playtest shots|perf|drive`** (`playtest.ts`, its command line in `playtest-cli.ts`, its
  CDP client in `cdp.ts`, the drive's route, page script and report in `playtest-drive.ts`, the
  start-up budgets in `playtest-perf.ts`; `pnpm perf` runs its `perf`) drives
  a headless Chrome already running ([docs/standards/playtest.md](standards/playtest.md)) in a tab
  of its own: `shots <url> <outdir> <name>:<x>,<y>[,<texels/m>] … [map]` pins the view on each spot
  (dev builds only: it needs `window.gta`) and writes a PNG each, `map` the full map; `perf <url>`
  loads the page on a cold cache as a phone (`--desktop`: as a desktop) and prints the first frame
  (the card's "Press any key"), the MB downloaded and the longest task before it, the frame rate,
  the p95, p99 and slowest frame and the JS heap after a forced GC, failing (exit 1, after the
  report) when one breaks its profile's budget
  ([Start-up budgets](architecture.md#start-up-budgets)), with `--at x,y` (dev builds) standing at
  that point once its tiles are in memory. Every mode fails, exit 1
  with no report, once the game stops: at once when the page logs "game stopped" (`haltOf`: the
  game's loop catches what a frame throws, so no exception reaches the CDP), else at the end when
  the Stopped card is up (`STOPPED_SCRIPT`: a tile that will never come logs nothing), the halt's
  text on stderr; before, a drive whose game had stopped went on counting frames and reported a
  clean run over part of its route. `--date YYYY-MM-DD` (both)
  starts the game on that day, the page's clock moved there before it loads, so its snow line and
  its woods' leaves are that day's ([weather.md](weather.md#the-seasons-snow-line)), and on a dev
  build stops the clock at noon under a clear sky, settled. `shots`
  pins each spot twice: first on the coarse grid's height where its tile is not in memory
  (`gta.heightAt` falls back to it), then, 2 s later, once the view's tiles have streamed in, on the
  exact ground. `lucido`, production build, `?seed=7`, three runs on 2026-10-31 interleaved with
  main's build: first frame 0.32–0.35 s, slowest frame 16.8 ms, heap 88–89 MB (array buffers
  included; on 2026-11-03 with the UCS's woods 0.35–0.37 s and 90 MB, against 0.34–0.38 s and 89 MB
  before them), against main's 0.41–0.44 s and 123–124 MB with the vectors in the global file, where
  the whole map before the tiles took 0.92–0.98 s and 250 MB (dev build then 1.01 s and 274 MB).
  On 2026-11-04 with the season's snow and leaves (the game starting that day: snow on the high
  north faces, the woods bare above about 1200 m), seven runs each interleaved with main's build:
  first frame 0.33–0.36 s against 0.32–0.35 (one cold first load after the build at 0.66 s), heap
  89–90 MB against 88–90, slowest frame 16.8 ms in every run. Standing on Pizzo d'Uccello on 1 March
  (`--at 4210,-2454 --date 2027-03-01`, dev build, the snow down to 1384 m and every wood bare):
  slowest frame 16.8 ms in three runs, heap 100 MB, the same as main's. Lunigiana with Fivizzano
  (2026-11-04, production build of 1,237,029 B of JS, `?seed=7`, three runs): first frame 0.41 s,
  slowest frame 16.8 ms, heap 130–131 MB, against main's lucido at 0.33–0.36 s and 89–90 MB;
  standing at Fivizzano (`--at=-321,8511`, dev build, two runs) 0.45–0.54 s and 160 MB. With
  Fosdinovo (2026-11-07, production build, `?seed=7`, three runs): first frame 0.41–0.47 s, slowest
  frame 16.8 ms, heap 161 MB, against main's 130–131 MB, under the 245 MB issue #18 allows; on
  #18's final code (1,036.60 kB of JS, 322.84 kB gzipped) first frame 0.40–0.41 s, slowest frame
  16.8 ms, heap 164 MB. With Aulla (2026-11-18, production build of 1,055.68 kB of JS, 331.02 kB
  gzipped, `?seed=1`, three runs): first frame 0.47–0.52 s, slowest frame 16.8 ms, heap 216 MB,
  against main's 164 MB; standing at Aulla (`--at=-12975,5867` on a production build with `gta`
  turned on in a copy of `main.ts`, two runs) 225 MB, under the 245 MB issue #19 allows, where a dev
  build reads 252–253 MB (the dev build's own 30 MB). With the start's heap cuts
  ([architecture.md](architecture.md#start-up); 2026-11-21, production build of 1,055.90 kB of JS,
  331.09 kB gzipped, three runs each interleaved with main's build, the machine under load from
  other builds): first frame 0.49–0.54 s at `?seed=1` and 0.50–0.52 s at `?seed=7`, against
  0.51–0.53 and 0.52–0.55 s, slowest frame 16.8 ms in every run, heap 160 and 161 MB against 216–217
  MB; standing at Aulla on dev builds (two runs each) 185–186 MB against 242 MB. The 40 m/s drive
  from Rometta west across the x −6000…−12000 tile seams, over the y 4000 seam into Fosdinovo and
  back, up the Magra from Aulla and east to Licciana (dev build): every seam's slowest frame 16.8
  ms, at most 8 tiles in memory, one frame of 33–50 ms by (−6500…−6760, 4434), away from a seam, in
  each of two runs. With Sarzana (2026-11-21, production build of 1,067.33 kB of JS, 335.82 kB
  gzipped, 1,293.3 kB in all, 419.6 kB gzipped, against main's 1,272.2 and 411.4 kB; `?seed=1`,
  three runs each interleaved with main's build): first frame 0.56–0.58 s against 0.46–0.48 s,
  slowest frame 16.8 ms in every run, heap 209 MB against main's 216 MB (Aulla's part, without the
  start's heap cuts); standing in Sarzana (`--at=-13599,-5397`, its tiles −8_−4, −7_−4, −8_−3 and
  −7_−3, on a production build with `gta` turned on in a copy of `main.ts`, three runs) 222 MB,
  under the 245 MB issue #20 allows. With Bagnone (2026-12-08, production build, `?seed=1`, three
  runs each): first frame 0.60–0.65 s, p99 frame 16.8 ms, heap 230 MB against 209 MB with Sarzana's
  part; standing at Bagnone (`--at=-10826,16999`) 232–233 MB and at Monte Sillara 214 MB, on a
  production build with `gta` turned on in a copy of the bundle, under the 245 MB issue #22 allows.
  With Comano (2026-12-09, production build, `?seed=1`, three runs each): first frame 0.61–0.65 s,
  slowest and p99 frame 16.8 ms, heap 242 MB against 230 MB with Bagnone's part, 3 MB under the
  245 MB issue #23 allows; standing in Comano (`--at=42,14592`) 246 MB in two runs, 1 MB over it,
  at Passo del Lagastrello (`--at=-18,19835`) 236 MB and on Monte Alto (`--at=4497,17704`) 221 MB, on a
  production build with `gta` turned on in a copy of the bundle, whose start reads 242–243 MB and
  245 MB after a teleport back onto the start's own spot: a teleport holds about 3 MB more. With
  the Cisa, before the coast's part (2026-12-10, production build of 1,320.5 kB of JS in all, its largest chunk 1,081.7 kB,
  `?seed=1`, Chrome 158 under a load average of 7–9, three runs each): first frame 0.82–0.90 s
  (0.82–0.88 s in five more runs of the start), slowest and p99 frame 16.8 ms in every run, heap
  205–206 MB, 39 MB under the 245 MB issue #25 allows; standing at Pontremoli 234 MB (246–248 MB
  before the graph's cut, over the check), at Montelungo (`--at=-17750,31703`) 207 MB and at the
  Passo della Cisa (`--at=-16117,34427`) 190 MB, on a production build with `gta` turned on in a
  copy of `main.ts`, the playtest waiting 1 s for the tiles to hold still. The first frame's margin
  to the 0.9 s check is 0 to 0.08 s: a loaded machine (load average 13–16) read 0.98–1.07 s in
  single runs, and the graph's cut moved nothing (six runs each in turn: after a cold 1.7 s,
  0.83–0.87 s without it; 0.83–0.86 s with it, besides one run each of 0.98 and 1.06 s). The cut the
  Cisa's part named next, the road graph in typed arrays, came with the coast's part
  ([architecture.md](architecture.md#start-up)).
- **`pnpm playtest drive <url> [--port N] [--speed m/s] [--seconds s] [--route x1,y1,…]`** (dev
  builds only: it needs `gta.player`, `gta.teleport` and `gta.tiles`) runs the tile streaming at
  speed. It dismisses the title card, teleports the player to the route's start and waits until the
  tiles in memory have held still for 1 s, then each animation frame teleports the player to where
  `--speed` (40 m/s) has reached along the route, held at its end, for `--seconds` (the route's
  length at that speed). The default route is the SP59 from Monzone to Vinca, chained from the
  whole map's roads with ref SP59 (`wholeMap`: their lines are in the tiles, so the tool reads all
  419 at startup) through their shared ends, from the free end nearest the spawn and at a fork
  toward Vinca (it throws when the chain ends more than 500 m from Vinca, so a rebuild that splits
  the road fails loudly): 386 vertices, 7,937 m, 198.4 s at 40 m/s, through tiles 0_0, 0_-1, -1_-1,
  0_-2 and 1_-2. It prints one JSON line: the slowest and p99 frame, the slowest frame within 1 s of
  each tile seam the player crosses and of them all, the frames over 30 ms with where they came, the
  most tiles in memory at once, those in memory at the end and the heap after GC. `lucido`, dev
  build, `?seed=7`: the five seam crossings come at y = 0 at 7.4 s, x = 0 at 20.4 s and 29.3 s, y =
  −2000 at 87.7 s and x = 2000 at 183.7 s. On 2026-10-31, with the vectors in the tiles, the slowest
  frame was 16.8 ms and none passed 30 ms, at most 6 tiles were in memory, 4 at Vinca (0_-2, 1_-2,
  0_-1, 1_-1), and the heap there was 123 MB; main's build then had one frame of 33.3 ms and 156 MB
  (two runs before, each seam at 16.8 ms at worst, one with a 33.3 ms frame off the seams, 157 MB).
  On 2026-11-03, with the UCS's woods and the trees' species, the same but 124 MB. With Fivizzano
  (2026-11-04, dev build, 40 m/s, a `--route` of 19,838 m from Monzone station through Gragnola,
  over the y 3900 seam, through Gassano, Fivizzano, Casola and Pieve San Lorenzo and back over the x
  4900 seam to Ugliancaldo's slope): 13 tile seams crossed, the slowest frame 16.8 ms at each and
  everywhere, none over 30 ms, at most 10 tiles in memory and 187 MB of heap at the end. With
  Fosdinovo (2026-11-07, dev build, `?seed=7`, 40 m/s, a `--route` of 23,797 m from Monzone station
  over the x −2900 seam to Marciaso, Fosdinovo, Tendola, Bardine and Ceserano and back over the y
  3900 seam by Gragnola): 15 tile seams crossed (x −2000, −4000, −6000 and −8000, and y 0, −2000 and
  2000, several twice), the slowest frame 16.8 ms at each and everywhere, none over 30 ms, at most 8
  tiles in memory and 210 MB of heap at the end. With Aulla's part and the start's heap cuts
  (2026-11-21, dev build, `?seed=7`, the default route, two runs each in turn with main's build):
  the five seams at 16.8 ms at worst, none over 30 ms, at most 6 tiles in memory and 186 MB of heap
  at the end, where main's build had the same seams, one frame of 49.9–50 ms about 100 s in by
  (1252…1261, −2422…−2454), off the seams, and 243–244 MB. With Sarzana (2026-11-22, dev build, 40
  m/s, a `--route` of 17,319 m in 433 s from (−9500, −3500) in Fosdinovo's part west over its edge
  into Sarzana's, through Sarzana at (−13405, −5510) and up the Magra by (−17011, 372) to the y 3900
  seam with Aulla's part and on to (−19000, 5500); seven runs one after another, five at `?seed=1`,
  one at `?seed=2` and one at `?seed=7`): 11 tile seams crossed (x −10000, −12000, −14000, −16000
  and −18000, and y −4000 twice, −2000, 0, 2000 and 4000), the slowest frame 16.8 ms at each in
  every run, at most 8 tiles in memory and 238 MB of heap at the end (245 MB at `?seed=2`). Its
  frames over 30 ms, 33–67 ms, all fall off the seams: most every 60 s, at t ≈ 58.5, 118.5, 178.5 …
  358.5 s wherever the player is, one of 49.9–50 ms at t = 118.5 s by (−13384, −5488) in every run,
  and one of 49.9–66.8 ms at t = 100.9 s by (−12898, −4975) in four. Before the braking cone kept to
  its range round its arc ([gameplay.md](gameplay.md#traffic-ai)), 2 of 5 runs on the same route
  (2026-11-21) stopped the game, a traffic car reading the ground in a tile no longer in memory
  (−7_−4 and −9_−1), and main's build is no measure there: its play area ends at x −11500, where the
  drive held its player. With the level read kept within `SIGHT` as well, five more runs
  (2026-11-22, `?seed=1`, three in the dry and two in forced snow, grip down to 0.27 under the
  player) gave the same: no stop, every seam at 16.8 ms, at most 8 tiles, 237–238 MB at the end.
  With Bagnone (2026-12-08, dev build, 40 m/s, a route of 26.3 km up the valley and along the
  ridge): 13 tile seams crossed, each one's slowest frame at most 33.3 ms (12 of them 16.8 ms) and
  no crash, the heap 258 MB at the end (dev build); the bot, stuck on the ridge at (−7206, 23831)
  below Passo di Badignana for about 16 s, drew sustained 33 ms frames with spikes of 50 ms. With
  Comano (2026-12-09, dev build, `?seed=1`, 40 m/s, a route of 29,220 m in 730.5 s from (−2600,
  12000) in Fivizzano's part north over y 13000 to Comano, west over x −4500 by Tavernelle into
  Bagnone's part and back, up to the Lagastrello, over Monte Alto to the Cerreto and Sassalbo and
  south over y 13000 again): every tile seam crossed while the bot moved drew at 16.8 ms at worst,
  at most 8 tiles were in memory and the heap was 260 MB at the end (dev build). Where the route's
  straight legs left the play area, over Monte Alto's west ridge (about (4000, 17900), 17 s) and at
  Passo dell'Ospedalaccio ((5837, 16612), 38 s), the bot was held at the outline and drew 33–50 ms
  frames (1,051 over 30 ms, the slowest 66.7 ms); standing at those spots (`heap --at`, dev build)
  every frame drew at 16.8 ms, so the slow frames are the bot's teleport toward a goal past the
  outline each frame, as on Bagnone's ridge. With the coast (2026-12-09, dev build, `?seed=1`, 40
  m/s, a route of 17,701 m in 442.5 s south over the y −6100 seam and through the coast's part to
  about y −12400, and back): 10 tile seams crossed (y −6000, −8000, −10000 and −12000 twice each, x
  −12000 and x −10000), each one's slowest frame 16.8 ms and the p99 16.8 ms, at most 8 tiles in
  memory and 248 MB of heap at the end (dev build). Seven frames passed 30 ms, none within 1 s of a
  seam: at t = 58.5, 118.5, 178.5 … 418.5 s, every 60 s wherever the player was, of 83.3, 66.8,
  50.0, 50.0, 66.8, 66.6 and 33.4 ms, the slowest at (−12598, −6870): the periodic hitch Sarzana's
  drive drew too (33–67 ms), listed with the coast's limits ([Known data
  limitations](map.md#known-data-limitations)).
- **`pnpm map-diff <a.bin> <b.bin> [--except <category,...>]`** (`map-diff.ts`, `map-diff-args.ts`,
  `map-diff-dense.ts`, `diff-lists.ts`) prints, category by category, what differs between two
  built maps, each a global file with its tiles in the directory of its name beside it (keep a
  build with `cp -R src/sim/map/monzone.bin src/sim/map/monzone /tmp/before/`). It joins each map
  whole (`readWholeMap` in `map-file.ts`) and compares the heightmap's grid (with the anchor its
  lookups count from where either map names one: a map grown round lucido's anchor shows only its
  grid moved) and its nodes (count, largest and RMS difference, their box), the land cover's cells,
  the coarse grid (its lattice, then how many heights and covers differ), walls (and their reach,
  lattices and counts), trees, roads, buildings, water, rail, areas, the tile list, the place, the
  name, the play area's outline (its rings as a multiset; a map built before it, issue #7, has
  none) and the baked tables (lanes, farms, lamps) and the rest, matched by id or as multisets, and
  any key it does not know as its own block; the build hash is left out, as anything else changes
  it, and so are the global file's `vectors` and `derived` (`joinTiles` drops them: the one follows
  from the vectors compared, the other from them and the bakes' code, which `bake.map-test.ts`
  checks). It compares maps of any size: the flat lists (walls, trees, graph nodes, edges, traffic
  and walk sets) and the trees' ids on a spot go through a hash index in typed arrays
  (`tuple-index.ts`), not a JS `Map`, which holds 2²⁴ = 16,777,216 entries at most and made it exit
  2 ("Map maximum size exceeded") on the 18,207,421 trees of Lunigiana with the Cisa's part (issue
  #25; output, categories and exit codes unchanged, 21 s for two Lunigiana maps). Order counts
  only for the walls of each kind and the
  trees: beside their multiset change it prints the fewest of the items both maps hold that must
  move to restore their order, and where (`walk order: 1 of 2 shared segments moved, in x …`; one
  item moved from the front of a list to its back is 1), since the physics resolves contacts in
  wall order and the trunks a query hands come in the trees' order. A tree on a spot both maps
  plant that carries another id there is a difference too (`ids: 1 of 2 trees on a spot both maps
  plant renumbered, in x …`): the id seeds its look. Buildings equal in every field but their id
  pair up first, one to one in order of occurrence (pieces sharing an id and identical copies in
  their own order), and print as one line under buildings, `ids: N of M buildings both maps hold
  renumbered, in x …`, M the buildings both maps hold the same but for the id, then the first
  3 as `renumbered building a -> b`; a farm on a renumbered building is compared under its new id.
  So a new numbering of the surveys' buildings (`survey-ids.ts`) is that block, which `--except
  buildings` accepts, not every building removed and added and 2,402 farms with them: main's lucido
  against #11's first build, whose buildings differ only in their ids, prints `ids: 5765 of 6379
  buildings both maps hold renumbered, in x -2900..4900, y -2790..3900` and nothing else, in 1.55 s.
  A building whose id and another field both changed is still removed and added. Every copy of an
  item with a copy added or removed is left out of the order, as which copy went is unknown
  (Lunigiana's walk and drive walls each hold 4 segments twice, 8 while the buildings two sources
  both map stood twice and 4 before Fosdinovo's part, and Cesena's 28 segments 2 to 4 times, 51
  extra copies; 2026-11-07). It compares two builds of the format version the decoders read, or a
  build of the version before (6: the parked spots, the farms, their centres and the lamps on the
  global file's line and the vectors' coordinates on the tiles') with one of today: the version-6
  builds of Lunigiana, Cesena, the L and the coast against the same inputs' version 7 gave no
  differences (2026-11-21; the version-5 builds against version 6 none on 2026-11-07), and it
  exits 0 for "no
  differences", 1 when they differ and 2 on bad arguments, an unknown category among them, or a file
  it cannot read. `--except trees,walls` accepts those categories (the names its blocks print:
  `unhandled keys`, `top level`, `outline`, `tiles`, `heightmap`, `cover`, `walls`, `coarse`,
  `trees`, `roads`, `buildings`, `water`, `rail`, `railway`, `areas`, `barriers`, `pois`,
  `lifts`, `districts`, `spawns`, `graph`, `lanes`, `farms`, `lamps`): their differences are still
  printed, the last line names them as accepted, and the exit code is 0 unless another category
  differs. The shipped map against itself (two builds are byte-identical): no differences, 1.1 s;
  against main's build from before #63, joined from its global file and tiles: no differences
  either, so the cut moved every vector into the tiles unchanged (on Lunigiana, Cesena and the L
  test region).
- **The largest tile**: the build prints it; a tile is at most 0.7 MB gzipped (issue #3's scale
  checks for the parts, #18 and #21–#23; `src/__tests__/maps.map-test.ts` fails past it), and
  Lunigiana's largest, Sarzana's −7_−3 (x −14000…−12000 by y −6000…−4000: the walled town and the
  Fortezza di Sarzanello), is 0.60 MB (600,658 B) with the coast's, Pontremoli's and the Cisa's
  parts (2026-12-10; 595,433 B
  with the coast's and Pontremoli's and 586,611 B with the Cisa's and Pontremoli's, 2026-12-10;
  570,943 B with the coast's part alone and 584,448 B with Pontremoli's alone, 2026-12-09; 562,801 B
  with Comano's, 562,885 B with Bagnone's, 561,642 B on 2026-11-21). Next come Pontremoli's −10_12
  (x −20000…−18000 by y 24000…26000) 0.56 MB (563,493 B; 542,490 B with the coast's and Pontremoli's
  parts, 553,748 B with the Cisa's and Pontremoli's, 533,881 B before both), Aulla's −8_2 (x
  −16000…−14000 by y 4000…6000) 0.55 MB (551,191 B; 547,730 B with the coast's and Pontremoli's),
  Aulla's −7_2 (x −14000…−12000 by y 4000…6000: Aulla's centre, the Brunella and the A15's junction)
  0.55 MB (546,999 B; 543,833 B), −10_5 and −10_4 0.55 and 0.54 MB (545,769 and 543,449 B; 538,792
  and 539,032 B), −10_−2 0.54 MB (541,101 B; 537,370 B), the start's 0_0 0.50 MB (498,577 B) and 2_1
  (x 4000…6000 by y 2000…4000: Argigliano, Pieve San Lorenzo and its station) 0.50 MB (495,864 B),
  Comano's own largest, −2_7 (x −4000…−2000 by y 14000…16000), 0.44 MB (438,605 B), and the map's
  longest JSON line is −7_−3's, 0.65 MB (647,005 B; 635,451 B with the coast's and Pontremoli's
  parts, 552,388 B with the coast's part alone and 590,347 B with Pontremoli's alone; 521,889 B
  before both), all 2026-12-10. The coast's own largest, −4_−5 (x −8000…−6000 by y −10000…−8000), is
  0.48 MB (484,753 B), then −5_−5 0.46 MB (455,482 B) and −4_−6 0.45 MB (445,477 B), and the Cisa's
  own, −13_14 (x −26000…−24000 by y 28000…30000), 0.46 MB (457,848 B).
With Aulla's part (2026-11-21) −8_2 was the largest,
  0.50 MB (499,103 B), 0_0 0.50 MB (495,756 B), 2_1 0.49 MB (494,343 B) and −7_2 0.49 MB (488,678
  B), the longest line −10_4's, 0.33 MB (332,048 B); with the vectors' coordinates on the lines
  (format version 6, on the same inputs) −7_2 was the largest, 0.65 MB (648,583 B; its line the
  map's longest, 1.13 MB), −8_2 0.64 MB (636,552 B) and 2_1, the largest before Aulla's part, 0.63
  MB (631,901 B; 632,249 B before, 624,987 B before Fosdinovo's part; its line 0.92 MB); Fosdinovo's
  −4_1 (x −8000…−6000 by y 2000…4000: Ceserano, Canova and the Bardine) is 0.44 MB (440,301 B;
  439,342 B with Aulla's part, 537,986 B in version 6, 627,856 B before Aulla's part, its line then
  the map's longest, 0.97 MB); `lucido`'s alone, 0_0, was 0.59 MB in version 6 with its vectors (its
  JSON line 0.79 MB), where −1_−1's 0.31 MB was the largest without them (2026-11-07). Cesena's
  largest is 0.37 MB (366,387 B; 366,386 B earlier, 365,994 B when version 7 came in, 450,541 B in
  version 6), the L's 0.45 MB (453,442 B on 2026-12-10;
  453,460 B with the coast's part alone and 453,204 B with Pontremoli's alone, 2026-12-09; 453,216
  B, 453,292 B, 549,191 B) and the retired coast test region's 0.31 MB (314,261 B; 314,242 B,
  364,683 B; 2026-11-21).
- **The global file's JSON line**: at most 8 MB, 8,000,000 B (issue #5's `map.json` check, which #18
  asks of its part; `src/__tests__/maps.map-test.ts` fails past it on either map): the game parses
  it with `JSON.parse` at load, so a bulk array or table goes in a packed section after it ([The
  global file](map.md#the-global-file)). Lunigiana's is 2,952,268 B with the coast's, Pontremoli's and the
  Cisa's parts, Cesena's 340,524 B and the L's 72,320 B (2,815,338 B and 71,814 B with the coast's and Pontremoli's
  parts and 2,564,764 B and 72,076 B with the Cisa's and Pontremoli's, 2026-12-10; 2,469,725 B and
  71,572 B with the coast's part alone, 2,427,812 B and 71,570 B with Pontremoli's alone,
  2026-12-09; 2,082,088 B, 340,523 B and 71,327 B with Comano's part, with the retired coast test
  region's 111,557 B); with Sarzana's part (2026-11-21) they were 1,850,520, 340,523, 70,223 and
  111,557 B, and Lunigiana's 2,001,735 B with Bagnone's (2026-12-08); when version 7 came in, with
  Aulla's part, they were 892,288, 340,632, 70,002 and 111,558 B, and with the parked spots, the
  farms, their centres and the lamps on it (format version 6, on the same inputs) 4,560,301,
  959,515, 390,601 and 436,086 B (Lunigiana's 2,639,642 B before Aulla's part), and Lunigiana's was
  8,319,700 B with Fosdinovo's part before version 6 (2026-11-07).

Each part's inputs are its own files since #17 (Fivizzano, the first part after lucido), so a part
adds files and cells and moves none (`--region cesena` builds the separate Cesena map instead, and
the part tools refuse it; a [test region](map.md#test-regions) builds from Lunigiana's inputs and fetches
none, as none has terrain or OSM of its own today). `pnpm
fetch-osm <part>` writes the part's own extract, `data/raw/osm/<part>.osm.gz`, over the ground of
its tiles that the earlier parts' leave it and the ground its grown box adds to their tiles
(`partGround`), so their extracts stay as pinned, as their cells do when `fetch-rt` adds to their
tiles; the build merges every part's by id ([section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)), so overlapping parts are
harmless. Fivizzano's, its 6 ground rectangles plus 100 m (177.90 km²; the third, its tiles north of
y 4000, split in four on HTTP 400: 9 `/map` calls), then 52 multipolygon relations whole, is 195,450
nodes, 13,346 ways and 233 relations, 3,335,726 B, in about 22 s (2026-11-04); over its four
rectangles alone it was 170,947 nodes and 2,906,965 B. Fosdinovo's, its 3 ground rectangles plus 100
m (79.45 km²; the first, its tiles south of y 2000, split in four: 6 `/map` calls), then 25
multipolygon relations whole, is 115,713 nodes, 7,745 ways and 124 relations, 2,029,430 B, in 20.5 s
(2026-11-07). Aulla's, its 4 ground rectangles plus 100 m (170.15 km²; the second, its tiles north
of y 4000, split on HTTP 400: 10 `/map` calls), then its multipolygon relations whole, is 257,285
nodes, 24,576 ways and 603 relations, 4,782,564 B (60.1 MB of XML; 2026-11-16). Sarzana's, its 4
ground rectangles plus 100 m (162.75 km²; the second, its own tiles north of y −8000, split in four
on HTTP 400 and each quarter in four again, the third, the strip south of Fosdinovo's and lucido's
tiles, in four: 22 `/map` calls), then its 193 multipolygon relations whole, is 497,392 nodes,
57,317 ways and 945 relations, 9,478,450 B (118,428,904 B of XML; 2026-11-21). The Cisa's, its
rectangle plus 100 m and its multipolygon relations whole, is 219,857 nodes, 13,444 ways and 532
relations, 3,877,781 B (49,506,843 B of XML; 43.1 s, 2026-12-10). `pnpm fetch-rt
<part>` adds the cells the part's tiles need to a file a tile (`rt/dtm/<i>_<j>.bin`), keeping every
cell another part's fetch wrote, and its land cover to `rt/ucs/<part>.json.gz`. A part that grows
the region's box grows the cells the earlier parts' tiles need too: Fivizzano's added 21.8 km² to
lucido's (its tiles cut to the box reach past its rectangle), so lucido's manifest took 19 LiDAR
tiles and a surface-model element more, `pnpm fetch-rt lucido` ran again and wrote those cells alone
(69 s, 1.77 GB), and then `pnpm fetch-rt fivizzano` wrote its 49 tiles of its own and added nothing
to the 7 it shares with lucido (232 s and 3.51 GB with its downloads; [section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). Fosdinovo's added 7.77 km² to
Fivizzano's, the strip x −6000…−5300 of its 6 tiles i −3, and none to lucido's, whose tiles i −2
Fivizzano's box had already made whole: so `rt-index fivizzano` and `pick-lidar fivizzano` ran
again, its manifest took 11 LiDAR tiles more, `pnpm fetch-rt fivizzano` wrote those cells alone (235
s, 2.38 GB, its land cover gaining 300 polygons there), and then `pnpm fetch-rt fosdinovo` wrote its
23 tiles of its own and added nothing to −3_1, Fivizzano's (115 s and 2.02 GB). Aulla's added the
strip x −12000…−11500 to Fosdinovo's 6 tiles i −6, and none to Fivizzano's column i −3, which
Fosdinovo's box had made whole: so `rt-index fosdinovo` and `pick-lidar fosdinovo` ran again, its
manifest took 7 LiDAR tiles and the surface model's element 248081 more, `pnpm fetch-rt fosdinovo`
wrote those cells alone (its land cover gaining 30 polygons there), and then `pnpm fetch-rt aulla`
wrote its 51 tiles of its own (2026-11-16). Sarzana's grew the box 1,000 m west and 2,400 m south
and added the strip y −8000…−6100 to lucido's and Fosdinovo's tiles of row −4 and x −23100…−22100 to
Aulla's of column −12: so `rt-index` and `pick-lidar` ran again for the three, whose manifests took
16, 9 and 2 LiDAR tiles more, `fetch-lig fosdinovo` wrote its 10 crops more, and `pnpm fetch-rt` for
each wrote those cells alone (lucido's 306 s and 2.66 GB, its land cover gaining 359 polygons;
Fosdinovo's 112 s and 3.40 GB; Aulla's 190 s and 4.27 GB), leaving every file it added no cell to as
it was; then `pnpm fetch-rt sarzana` wrote its 37 tiles of its own (118 s, 7.62 GB at its peak;
2026-11-21: Liguria's DTM filled 85.06 km² of their cells, the 10 m DTM 93 m² and the sea step 4.75
km², the gulf's corner beyond the play area). Bagnone's grew the box 13,000 m north and added the
strip y 13000…14000 to Aulla's tiles of row 6 (i −12…−8) and Fivizzano's (i −2…5): so `rt-index` and
`pick-lidar` ran again for the two, whose manifests took 2 and 9 LiDAR tiles and 1 and 3
surface-model elements more, and `pnpm fetch-rt` for each wrote those cells alone (their land cover
gaining 292 and 140 polygons); then `pnpm fetch-osm bagnone` (183,298 nodes, 12,497 ways and 658
relations, 55 s) and `pnpm fetch-rt bagnone` wrote its 35 tiles of its own (1,695 land-cover
polygons, 17.6 minutes; 2026-12-08). Comano's grew no box and added no cell to an earlier part's
tiles, so its own fetches were all: `pnpm fetch-osm comano` (118,104 nodes, 7,353 ways and 462
relations, 26.5 MB of XML, 2,153,329 B gzipped, 33 s) and `pnpm fetch-rt comano`, which wrote its
35 tiles (1,118 land-cover polygons, 4 min 26 s) and wrote them again after the surface model's
rule for the ground past a 10 m DTM (159 s, 8.4 GB resident at its peak; 2026-12-08 and
2026-12-09). Pontremoli's grew the box 1,600 m west and added the strip x −24100…−23100 to Aulla's
and Sarzana's tiles of column −12: so `rt-index` and `pick-lidar` ran again for the two, whose
manifests took no tile more, `pnpm fetch-lig` wrote their Liguria crops again (27.5 and 36.8 s) and
`pnpm fetch-rt` for each wrote those cells alone (6 tiles each, 180.7 s and 4.98 GB, 137.7 s and
4.57 GB; Liguria's DTM filled 8.76 and 7.17 km², the sea step 2.29 km² of Sarzana's); then
`pnpm fetch-osm pontremoli` (253,180 nodes, 22,842 ways and 671 relations, 4,861,385 B gzipped),
`pnpm fetch-lig pontremoli` (16.7 s) and `pnpm fetch-rt pontremoli`, which wrote its 56 tiles, 38
of them gaining cells (3,768 land-cover polygons, 240.5 s, 6.55 GB resident at its peak;
2026-12-09). The build names a tile whose file lacks a cell the box needs,
so a fetch left out fails it. The part tools above work on those cells: `rt-index` asks over the box
round them, `pick-lidar` replays the mosaic on them after the cells held and the earlier parts'
tiles, and `coverage` reads the chain's sources from the part's tiles' files. The build works a tile
at a time since issue #7 ([Pipeline](map.md#pipeline)). Regione Liguria's inputs are a part's already
(`data/raw/lig/<part>/`, `fetch-lig <part>`), its DTM cropped a tile at a time round the cells the
part's tiles need in the region's box (`dtmTiles`, issue #20). Round the crop of the part's
rectangles, as before, the crops held those cells only where the rectangles reach within the crop's
margin of the tiles' outer edges or the region's bounds stop there: for the Sarzana test region's
rectangle as a part beside lucido, 47,467 of those 2 m cells, in the `HALO` bands past its tiles'
north and east edges, lay beyond every crop, and Sarzana's box, grown south of Fosdinovo's
rectangle, left its row −4's squares south of y −6100 to Emilia-Romagna's junk ([section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).

A part's new inputs are pinned like any other: after `pnpm fetch-osm <part>`, `pnpm fetch-rt <part>`
(and that of every part whose tiles the grown box reaches) and `pnpm map`, `pnpm pin-raw` uploads
them and the lock goes into the part's PR ([Pinned inputs and CI](map.md#pinned-inputs-and-ci)).

### What growing a region changes

A part grows the built terrain's box, and a box grown west or south of the region's anchor moves
the grid's first node: what the build and the game measure from the anchor keeps its bits, and
what is fitted over the whole box, or cut at the box's edge, does not. Each part was measured so in
two pairs of builds, what its code alone changed and what its presence changes in the earlier
parts' rectangles, and the 3x test region shows a box grown beside lucido before a part plays.

#### Fivizzano (issue #17)

Fivizzano's code and presence moved lucido's map by these. When Fivizzano joined lucido
(issue #17), `pnpm map-diff` compared three builds of 2026-11-04: main's lucido (at ca52d42), lucido
alone at #17's code (Lunigiana's parts cut to lucido, so it reads lucido's extract alone, where the
`lunigiana-lucido` test region also reads Fivizzano's and names 6 more roads from it: [Test
regions](map.md#test-regions)) and Lunigiana grown. The first pair shows what the code alone changed on
lucido, each a fix the new part needed and made for every part; the second what Fivizzano's
presence changes in lucido's rectangle.

The code alone (main's lucido against lucido alone):

- **Parked spots**: a spot is kept by the hash of its own place (`KERB_SHARE`, [section
  12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)), not cut from a count of the whole
  map's candidates: 702 of the 808 spots moved, once (807 are left), so that a later part moves none
  but along its seams.
- **The Aulella's calibration**: the 161 km² from beyond lucido (`AULELLA_OFF_MAP`) are gone, as
  Lunigiana's box holds the Aulella's catchment but the Rosaro's heads; those come in on Lunigiana's
  grid's edge (`OFF_MAP`), which lucido's grid does not share, so its Aulella carries its own D8
  area alone
  ([section 6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **Culverts and road tunnels**: the culverts under CTR rail bridges stay open streams (the Canale
  della Selva's and stream 810591045's: 2 water pieces more), the bridge over the Canale della Selva
  grows from 22.0 to 25.8 m, and the road tunnels' mouths open at their approaches' level: 91
  heightmap nodes move, up to 6.9 m and 1.77 m RMS over them, with 11 walk, 19 shore and 7 drive
  walls added and 18, 22 and 7 gone, 2 land-cover cells by the Canale della Selva's channel and 4
  buildings' height or floor and 2 roads' z by 0.1 m.
- **Lanes**: 35 of the Carabinieri car's lanes and 3 of the Panda's change (`bakeLanes`).
- **Districts**: Fivizzano's 7 landmark discs are listed, as the landmarks are not cut to the play
  area.
- **Bells**: each tower's hour-strike lag (up to 6 s, `TOWER_LAG`) is hashed from its building's id
  (`Bell.seed` in `src/audio/places.ts`), not from its place in `derived.bells`: all 27 of lucido's
  towers change their lag once, by 0.04–4.69 s (Monzone's, at (−32, −59), from 0.01 to 4.70 s), so
  that a later part, which lists them in another order, changes none.

Fivizzano's presence (lucido alone against Lunigiana), in lucido's rectangle:

- **The place** (`placeFrom`, fitted over every node the listed tiles hold): the floor goes from
  230.3 to 213.6 m and the downslope from 2.127 to 2.982 rad, and the weather with them
  ([weather.md](weather.md)).
- **The terrain**: 9,422 of lucido's 4,879,451 nodes move, up to 12.3 m and 0.85 m RMS over them,
  all in x −2864…4900, y 0…3900: 5,242 within 300 m of the seams; along the rail, whose whole line
  is fitted again (up to 1.9 m); along the roads the seams no longer cut (up to 4.7 m); and a bank
  by the Aulella the SR445 claims (12.3 m at (416, 3072)). 42 land-cover cells by the north seam
  change (y 3078…3898). That bank was the SR445's chain cored at its widest piece's width, which
  #18's review ended ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)):
  measured since against `lunigiana-lucido`, which reads Fivizzano's extract too, so only roughly,
  Fivizzano's presence moves 3,745 of lucido's nodes, up to 6.5 m at (−1524, 3724) and 0.65 m RMS,
  in x −2864…4900, y 0…3900, 1,928 of them within 300 m of the seams and the other 1,817, up to
  1.5 m, along Monzone's rail line and the roads at its crossings, all fitted again (2026-11-07).
- **Walls**: the walk and drive broad phases' corner moves 2,400 m west with the box (x −2900 to
  −5300, `walls.lattice`), so 928 walk and 1,042 drive segments both maps hold come in another
  order, and walls change along the seams, where the outline walls go.
- **Lines and buildings across the old edges**: the roads, water and rail the seams cut are whole (8
  of lucido's road pieces and 3 water pieces, the Torrente Rondonaia's and two of the Aulella's,
  join their parts past them), the Aulella's river polygon by the Tassonaro too, and 108 water
  pieces change, most of them their catchments, as what drains across the old edges counts. 5 of
  lucido's buildings go (OSM's 700764389 and 4 CTR units across its west edge, which the box no
  longer clips: kept whole or dropped by their centre) and 73 change their floor or height
  (700768027's floor 258.2 → 256.2 m).
- **Parked spots and lanes**: 20 of lucido's spots go and 22 come, all within 341 m of the seams,
  and 17 more keep their place with another rest or truck flag; the truck's lanes follow the graph's
  loops through Fivizzano's roads.
- **Trees**: 556 more stand in the 1 m strip along lucido's old box edges, which the scatter kept
  clear, and 16 of lucido's go or move, 13 of them within 10 m of those edges.
- **Tiles**: 12 of lucido's 30 change their `zmin` or `zmax`, those along its sides and north edge
  whose land past its rectangle the box now holds.
- **Owls, ambience and bells**: the owls' 500 m squares and the 32 m ambience blocks count from
  the anchor, so 212 of lucido's 216 owls keep their spot and every block its cells and shares (the
  box grew 2,400 m west, 75 blocks, so counted from its corner they would have lined up too, but
  not for a part that grows it by other than a multiple of 32 m); all 226 of its farm dogs keep
  their spot. Lucido's 27 towers take new places in `derived.bells` (Equi Terme's from 0 to 3), as
  the build lists the bells in the whole map's building order, but each keeps its hour-strike lag,
  hashed from its building's id ([audio.md](audio.md)).
- **The terrain's colours**: the ground's colour patches and stripes count from the anchor (`shade`
  in `src/render/terrain.ts`), so lucido's ground keeps its look: none of the 89,600 terrain faces
  within about 400 m of Monzone station changes colour against main's lucido, whose box corner is
  the anchor too, where counting from Lunigiana's box corner would recolour 30,145 (34%).
- **The railway**: the line runs on to Pieve San Lorenzo and Rometta, with 5 stations, 7 crossing
  boxes and 9 platforms (3, 5 and 5 on lucido alone) ([section
  9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)).

The fixes to Fivizzano's own inputs that followed (its extract over its tiles' ground, the DBT's
larger copies, the Rosaro's measured heads) move nothing in lucido's rectangle (`pnpm map-diff` from
the build before them, 2026-11-04). Past it, 7 OSM buildings by the Carpinelli road go, with the
walls round them, and 2 DBT units there come whole, Minucciano's copies in place of Giuncugnano's
cut ones; 2 farms go; 13,446 trees go and 190 come beyond the play area, where the new extract
brings roads, buildings and water; 24 land-cover areas come and 2 go (residential 2, cemeteries 3,
quarries 3, rock 2, car parks 6, forest 4 and others), all beyond the play area but the paving by
those buildings, drawn larger (929 → 1,137 m²); 19,234 land-cover cells change (and the 75 of the
coarse grid's 75,250 nodes that sample them), 13 of them in the play area by those buildings, in x
7250…7278, y 3966…4094: 10 the larger paving takes and 3 within 3 m of the buildings that go,
which lose their paving; the Rosaro from its entry and the Aulella below its mouth carry 11.5 km²
less; and 8 heightmap nodes beyond the play area move up to 0.9 m, under a pond at (5390, −3000)
carved to its level, where the new extract brings OSM's (way 1179811014, 201 m²) and the land
cover's water body there (211 m²) gives way to it, and the place's downslope, fitted over every
node, with them (by 2.8 × 10⁻¹¹ rad).

#### Fosdinovo (issue #18)

Fosdinovo's code and presence moved the map of lucido and Fivizzano's part by these. `pnpm
map-diff` compared three builds of 2026-11-07: main's Lunigiana (at 8f9baa5), Lunigiana at #18's
code without Fosdinovo's part (`PARTS` less it, on the same `data/raw`) and Lunigiana grown. The
code alone was measured on #18's code before its review, whose fixes moved the map again (each
against the build before it, below); the presence again on its final code, Lunigiana without
Fosdinovo's part built with `region.ts` edited in memory by a module hook. The
part grows the box 6,200 m west, a length no multiple of the walls' 16 m cells nor of the render's
128 m chunks, and makes two of the earlier parts' edges seams: lucido's west side north of
Carrara's cut and Fivizzano's south side west of lucido. Fivizzano's west side, x −5300 north of
y 3900, stays an edge of the play area, now inside the box.

The code alone (main against Lunigiana without Fosdinovo's part):

- **Walls**: the arch corridors are carved 0.25 m wider through a footprint, and a footprint a
  corridor reaches by less than a cell is carved too ([section
  10](map.md#10-collision-walls-wallsts-parapetsts-deck-wallsts)): 1,246 walls of each kind, walk and
  drive, come and 1,341 go, in x −5052…9863. The guard rails' rule moves no wall there: no rail
  but Tendola's, in Fosdinovo's part, meets a drivable road's middle.
- **Lanes and traffic**: 17 of the Panda's lanes, 19 of the Ape's and 22 of the Carabinieri car's
  change, most of them in Gragnola's borgo (x −1810…−1540, y 3310…3580), where those walls moved,
  and one traffic edge comes, at (9400–9410, 5331–5352).
- **Catchments**: the water beyond the play area is burned and the entries keep their ground
  ([section 6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)): 67 of the
  2,079 water pieces change, 589 values in all, most by what comes in at the edges: the Fosso della
  Ruota, coming in at x 6700, carries its 2.72 km² from beyond from its first sample (0 before),
  the Fosso di Mandria 0.19 and the Canale della Scolosa 0.17; the rest move by 0.11 km² at most.
- **Districts**: Fosdinovo's 4 landmark discs are listed, as the landmarks are not cut to the play
  area.
- **Fosdinovo's sheets, read without its part**: they lie in `data/raw/rt/ctr` with the others, and
  the build reads every sheet there whatever the parts (`ctrRecords` in `ctr.ts`), so their road
  surfaces add 115 paved areas beyond the play area west of lucido (x −5300…−3592, y −6100…2794),
  with 796 of the land-cover cells there and 3 of the coarse grid's nodes, and 24 trees come and 66
  go there.

Fosdinovo's presence (Lunigiana without Fosdinovo's part against Lunigiana), in lucido's and
Fivizzano's rectangles:

- **The place** (`placeFrom`, fitted over every node the listed tiles hold): the floor goes from
  213.6 to 162.3 m, the lowest listed node now 18.1 m on the Magra plain by Sarzana, and the
  downslope from 2.982 to 2.918 rad, and the weather with them ([weather.md](weather.md));
  `REFERENCE_PLACE` follows, 162 m and 2.92 rad.
- **The terrain**: 869 of lucido's 4,879,451 nodes move, up to 13.3 m and 1.09 m RMS over them,
  all in x −2900…−2368, y −4868…3652: 471 within 300 m of its west edge, where the roads and
  streams the edge cut run on (145 on the edge itself, the 13.3 m at (−2900, −3212) among them),
  and the other 398, up to 2.5 m (0.68 m RMS), along Via San Rocco (498819412, 700763279,
  542549806, 80377931) and via Botteghino (719407874, 542549804, 498819410) by Viano, whose
  junctions are fitted again now that 719407875 runs whole to x −3277 (Via San Rocco's from 498.1
  to 500.4 m, via Botteghino's from 389.4 to 390.6 m). Nothing moves on the Strada comunale per
  Campo Cecina: on #18's code before its review 6,746 nodes moved, 0.86 m RMS, out to x −588, 3,479
  of them along that road, as Fosdinovo's 8.4 m 519669896 joined onto its chain widened its core
  ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
  67 of Fivizzano's nodes move, up to 2.3 m at (−3288, 3900): 26 on its seam y 3900 west of
  lucido (x −5260…−3288), the other 41 within 32 m north of it (y 3904…3932); and 3 land-cover
  cells change, at lucido's west edge.
- **Walls**: the walk and drive broad phases' corner moves 6,200 m west with the box (x −5300 to
  −11500, the drive walls' from (−5301.4, −6101.2) to (−11503.5, −6102), `walls.lattice`), half a
  16 m cell past whole cells, so 2,065 walk, 2,276 shore and 5,195 drive segments both maps hold
  come in another order (2,529, 2,276 and 5,212 before the review), and walls change along the old
  edges, where the outline walls go.
- **Lines and buildings across the old edges**: 31 of lucido's road pieces become 22, whole across
  its west edge (the SP10 di Tenerano, 260987317, and Via Provinciale by Campiglione, 175092604,
  among them), its 19 water pieces there 13, and Fivizzano's 10 across y 3900 west of lucido 5. 18
  of lucido's buildings by Viano (x −2450…−2369; 21 before the review) change their floor or
  height where the ground moved (the Centro Sportivo Italiano di Viano's height 6 → 5.8 m), and on
  Fivizzano's west edge, which the box no
  longer clips, 3 CTR units come whole and OSM's 700763582 goes, kept or dropped by the centre of
  the whole. 66 areas along that edge give way to 43 the new box clips, the one forest whose box
  spans the bounds (area 879) runs on into Fosdinovo's part (113 rings, 92 before), and the 2 river
  polygons keep their rings but take new `waters` indices. 19 water pieces of the two parts change
  their catchments, most by what now drains in from beyond: the Aulella leaves with 199.4 km²
  (199.0), the Canale di Moncigoli's head west of x −5300 in the box, and the Torrente Arcinasso and
  the Fosso della Cavana move by 0.05 km² at most.
- **Districts**: two of lucido's discs change, as the buildings each place node takes change by
  the old edge: La Traggiara's r from 320 to 250 m, Vezzanello's from 200 to 210 m.
- **Parked spots and lanes**: 15 of lucido's spots go and 15 come, all along Via Provinciale
  (175092604) by Campiglione, x −2387…−2273: its candidates, every 3 m from the way's start, moved
  when the edge stopped cutting it. 7 more keep their place with another rest, where the ground
  moved, all on Via San Rocco by Viano (x −2487…−2388; 15 before the review, by Viano and on the
  Campo Cecina road). The 7 traffic edges at the old cut ends
  go, and the truck's lane changes on 394 of the old traffic edges, all in x −2887…−1164, y
  −60…1307, as the graph's loops run on through Fosdinovo's roads.
- **Trees**: 198 more stand within 1.5 m of x −5300, the box's old west edge, in the 1 m strip
  inside it the scatter kept clear, and none of lucido's or Fivizzano's go or move.
- **Tiles**: 8 of the 79 change their `zmin` (and −3_1 its `zmax`, by 0.1 m): −2_−2 and −2_0, whose
  lowest nodes now lie in their strip x −4000…−2900, which Fosdinovo's water and roads carve, and
  Fivizzano's column i −3 (−3_1 to −3_6), whose lowest nodes now lie past x −5300, the box's old
  edge (−3_2's from 105.3 to 101.0 m).
- **The coarse grid and the chunks**: the coarse grid starts at x −11520, not −5312, with 347
  columns, not 250; the render's terrain chunks count from the box's west edge less the 192 m apron,
  so every chunk's square moves 56 m (6,200 m is 48 chunks of 128 m and 56 m), while the ground's
  colour patches count from the anchor and keep their look (`terrain.test.ts` finds its wooded
  chunk by its cells, not its middle).
- **Bells**: all 84 towers keep their bell, and Fosdinovo's part adds 25.
- **The railway**: no rail runs in Fosdinovo's part, so the line keeps its pieces, stations and
  crossings, but Rometta's terminal, on the box's edge without the part, now has its box's terrain
  past it, and runs on along OSM's track there ([section
  9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)): a run-out writes the ground beyond the
  play area along the track OSM maps on past a terminal, so a part that leaves a terminal on an
  inner edge carves its rail bed there. Rometta's moved 1,055 of Lunigiana's nodes when it came in
  (`pnpm map-diff` against the build before it), all beyond the outline in x −6000…−5304,
  y 4260…4632, each within 12.2 m of the stored run-out, up to 8.5 m (a gully 20–40 m past the
  terminal, now under its bank) and 1.047 m RMS over them, and 6 of the coarse grid's nodes; no
  node in play moved, and Cesena and the L did not change.

On the other maps the code alone moves less. On the L test region (main's against #18's): road
1002673816's cut at its notch's side, which no longer repeats a vertex (its cap 0.77 m on), 6
heightmap nodes by 0.1 m beside it (x −8…8, y 1904…1924), the walls, 13 water pieces' catchments by
0.01 km², the lanes, Fosdinovo's 4 landmark discs and the 2 street names Fosdinovo's extract gave
it, which the review's address rule took away again ([Test regions](map.md#test-regions)). On Cesena:
the walls round its arch corridors (2,085 come and 2,208 go), the lanes, and the Cesuola's
1.74 km² that now drain to the Savio ([section
6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).

The review's fixes are code changes of their own, made for every part, each measured against the
build before it (`pnpm map-diff`, 2026-11-07):

- **Each road piece cored at its own width** ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts))
  moves far more than Fosdinovo's seam: 209,141 of Lunigiana's 26,392,176 heightmap nodes, up to
  34.8 m and 0.868 m RMS over them (147,178 by 0.5 m or less, 36,462 by up to 1 m, 19,886 to 2 m,
  4,952 to 5 m, 575 to 10 m and 88 more), almost all banks beside roads that a wider piece
  elsewhere on the chain had cored or filled. 203,888 of them come nearer the uncarved LiDAR, the
  bank over the SP59 at (52, −292) by 15.2 m among them, but not all: 30 nodes, all between a road
  and a water, end more than 5 m farther from it, as the second carve lowers every node no core
  owns and a narrower core leaves a water's trench room (the SP52's shoulder at (9628, 5660),
  −34.8 m, the worst: [Known data limitations](map.md#known-data-limitations)). Every profiled road
  keeps its line and z; 104 paths and 16 steps change z, by up to 2.8 and 1.7 m, as they follow the
  ground; 2,280 buildings change their floor or height, 1,191 parked spots their rest, 339 lamps
  and 166 water pieces their floor; 18,804 walk and 17,056 drive walls come and 20,325 and 17,870
  go; 820 of the coarse grid's nodes move; Pieve San Lorenzo's platform loses 0.4 m at its west
  end; the ground under the decks loses 67 of its lowered nodes; and the bores' wall triangles
  follow the ground by their mouths. Cesena's terrain moves at 671 nodes, up to 3.8 m, the L's at
  14,293, up to 13.2 m. The build takes 124.8 s, against 124.4 s, and the grid stage ends at
  2,176 MB, against 2,174 MB. The `profiles.test.ts` checks fail with every piece cored at its
  chain's widest.
- **The rail's run-outs** (section 9): Rometta's 1,055 nodes beyond the outline (above) and the
  line's run-outs; on Cesena and the L, whose terminals lie on their boxes' edges, no difference.
- **The graph, the lanes and the residents in packed sections** ([The global
  file](map.md#the-global-file)): no difference on any map, the global files 1.25 MB on Lunigiana, from
  2.21 MB, and 0.40 MB on Cesena, from 0.62 MB.
- **One copy of a building two sources map** ([section 3](map.md#3-features-featurests)): 53 buildings
  go, with 358 walk and 358 drive walls, and 6 trees grow in their place: on lucido 11 of OSM, on
  Fivizzano's part 15 of OSM and 3 of the DBT, on Fosdinovo's 19 of OSM, 2 of the NC5 and 3 ruin
  rings, with 9 farms and 12 parked spots; 3 district discs in Fivizzano's part shrink with them
  (Pò's r from 120 to 110 m, Posara's from 320 to 310, Pratolungo's from 300 to 270). The L and
  lucido alone lose the same 11 OSM buildings, and Cesena, which has no survey, nothing; the
  build's features stage takes as long as before (8.5 s into Lunigiana's build).
- **No `building=no` or `building=roof`**: 4 buildings go (the restaurant compound by Canepari, a
  pool's pergola there and two canopies in Fivizzano's part, 622849759 and 622851417), with 31 walk
  and 31 drive walls, 2 lamps on their walls and 4 land-cover cells; 11 trees grow in the
  restaurant's grounds, and the Carabinieri car's lane past 622851417 moves from 0.25 to 0.5 m off
  the centreline. Cesena loses its 2 roofs and 108 walls of each kind; the L, lucido alone and the
  3x nothing.
- **The Torrente Pesciola a wooded torrent**: its 21 ways go from 4 to 6 m wide, their bed from 3
  to 4 m and their depth from 1 to 1.5 m, and 24 tributaries' floors move at their mouths; 5,138
  terrain nodes are carved anew along it (x −6604…−5408, y −1828…1376), up to 6.7 m and 0.66 m RMS,
  with 613 land-cover cells, 4 roads' z by up to 0.8 m where they cross it, and 191 trees off its
  banks (7 more stand); the 3x, whose terrain holds the Pesciola beyond its play area, loses 183
  trees, and Cesena, the L and lucido alone nothing.
- **An address names only the road it stands by** ([section 3](map.md#3-features-featurests)): only
  roads differ. On Lunigiana 693993316 and 698929404 lose their names; on the L 6 ways (12 pieces)
  and on lucido alone 14 (22 pieces) lose the names voted from beyond their edges; on Cesena 18
  ways change: 5 lose names voted from 61–286 m off (Via Gianni Rodari, Vicolo Cerchia, Via
  Falconara, Via Emilia Ponente, and Via Emilia Levante on 1027495734), 695751893 takes Via San
  Cristoforo, and 12 contested ways go to the street with more votes for them (587877842 to Via del
  Mare's 26, not Via Puglie's 2).

#### Aulla (issue #19)

Aulla's code and presence moved the earlier parts' map by these. `pnpm map-diff` compared main's
builds (at 4803788, the coast's #130 merged in) with #19's final ones (2026-11-18): Lunigiana
a070f6e1eeb1cf08 → 2553b5eb503319bd, Cesena 7949b292ff6b50a6 → 1fae65b26617c8f7, the L
14225b3536fb61db → 3603bf102f978740 and the coast 2a653db1f28d317e → 0411548a5564f136. Unlike
#17's and #18's, the pair was not split into a build of the code alone and one of the part's
presence: the code alone shows on Cesena, the L and the coast, which the part does not reach, and
each fix was measured against the build before it as it came (sections 3–12 give their figures).
The part grows the box 10,600 m west, to x −22100, and makes two of the earlier parts' edges
seams: Fivizzano's west side, x −5300 north of y 3900, and Fosdinovo's north side, y 3900 for
x −11500…−5300. The box's notch north-west of Fosdinovo's part is Aulla's now, and a new one, 30
tiles west of Fosdinovo's and south of Aulla's, joins the 15 east of lucido.

The code alone (Cesena, the L and the coast):

- **Cesena**: 3,497 of 1,002,001 heightmap nodes move, up to 5.5 m and 0.765 m RMS over them (the
  paths' decks and their approaches, the bounds across a carriageway and at a deck's ends, the
  twin rule beside the station), with 6 land-cover cells; 681 walk and 1,979 drive walls come and
  1,008 and 1,823 go; 167 roads, 8 buildings, a water piece and 20 rail pieces change; a platform
  and its 33 lamps move; 2 parked spots move, a traffic edge goes and the lanes follow.
- **The L**: 2,956 of 1,172,176 nodes, up to 9.2 m and 0.531 m RMS; 22 roads, 28 buildings and 86
  water pieces change, 37 rail pieces change and 10 are cut anew (the rail's bridges of two pieces
  as one deck and its corners rounded); 2 platforms, 9 parked spots and 12 lamps move; and Aulla's 5
  landmark discs are listed, as the landmarks are not cut to the play area.
- **The coast**: 2,074 of 1,502,501 nodes, up to 5.8 m and 1.406 m RMS; 34 roads, 2 buildings and
  6 water pieces change, and the walls with them.

On Lunigiana, code and presence together:

- **The place**: the floor goes from 162.3 to 98.4 m and the downslope from 2.918 to −3.130 rad
  ([weather.md](weather.md#the-maps-place)); `REFERENCE_PLACE` follows, 98 m and −3.13 rad.
- **The grid and the tiles**: the heightmap starts at x −22100, not −11500, with 8,176 columns, not
  5,526, and the coarse grid at x −22144 with 513 columns, not 347; 153 tiles are listed, where 102
  were. Inside the old play area 12,670 of its 19.3 million nodes move, up to 10.6 m and 0.61 m RMS
  over them: the paths' approaches, the rail's twin rule and rounded corners, the clearance across a
  deck's width, the A15's twin decks and the water's fixes, each measured where it is described.
- **Walls**: the walk and drive broad phases' corner moves 10,600 m west with the box (the drive
  walls' by 10,596.5 m), so 520 walk, 2,386 shore and 2,305 drive segments both maps hold come in
  another order, and walls change along the old edges, where the outline walls go.
- **The railway**: the line runs on from Rometta's terminal, in play now, to its terminus at Aulla
  Lunigiana (25,880.1 m, from 16,854.7), and the Pontremolese's two lines come in (3 lines, from 1;
  9 stations, 13 level-crossing boxes and 17 platforms, from 5, 7 and 9); Rometta's run-out goes
  ([section 9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)). The rail's own fixes moved, on
  the old map, 1,246 terrain nodes by up to 7 m in x −14212…5024 (Pieve San Lorenzo's yard by
  `OWN`, and the Pontremolese north of Aulla) and the stations' POIs 1541502577 and 13949044084
  about 4.4 m back to OSM, and 63 platform lamps came and 5 went; the next round's rail fixes (the
  bridges of two pieces as one deck, the arcs at OSM's corners) moved 3,439 nodes, up to 3.6 m,
  Monzone's bridges rising 0.9–1.1 m.
- **Districts**: the town rule grows Fivizzano's disc from 400 to 470 m, which takes 39 buildings
  by the nearest rim and 6 inside Certardola-Motta's disc; Aulla's disc, 1030 m, renames 643
  buildings and 126 parked spots from the neighbouring villages' rims, and across both towns 130
  parked spots change name ([section 12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **Water**: the weirs' and the dam's crests left out raise 496 nodes by up to 6.4 m in x
  −12240…60, the stream that stepped back up over a dropped sample lowers 13,403 vertices on 3,276
  pieces (by at most 1.3 m), and the Aulella's last way, cut at x −5300 before, runs on to the Magra
  (172808472's 30 vertices to 372); the Rosaro's, the Aulella's and the Bardine's catchments grow
  with the box ([section 6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **Roads and buildings across the old edges**: 204 roads change, those the old edges cut running
  on whole (the SS63 23487818 from 7 vertices to 12) and others' z where the ground moved, and 132
  buildings change their floor or height; 10 go. A drivable deck clips 11 footprints over its whole
  width ([section 10](map.md#10-collision-walls-wallsts-parapetsts-deck-wallsts)), and the parapets,
  cut to their decks' rise, go from 766 walls to 5,402, most of them on Aulla's decks.
- **The truck network** joins north of the SR445's bridge 552592647, a change of the code alone.

#### Sarzana (issue #20)

Sarzana's code and presence moved the earlier parts' map by these. The part grows the box 1,000 m
west, to x −23100, and 2,400 m south, to y −8500, and makes two of the earlier parts' edges seams:
Fosdinovo's west side, x −11500 for y −6100…3900, and Aulla's south side, y 3900 for
x −21568.6…−11500, where Aulla's mask takes Bolano's land north of y 3900 in. The box's notch west
of Fosdinovo's part is Sarzana's now, and the one east of lucido runs on west along the box's new
south row, 26 tiles in all ([section 2](map.md#2-projection-and-play-area-geometryts-play-areats)).

The rules the part brought apply to every map, each described where it acts:

- **Liguria's DTM crops** are taken round the cells a part's tiles need in the region's box, not
  round its rectangles' crop, and a fetch leaves a terrain tile it adds no cell to as it is
  ([section 1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts), [Pinned inputs and
  CI](map.md#pinned-inputs-and-ci)).
- **The NC5's rings** are read in GeoJSON order, the first the outline, so a hole touching its
  outline at a vertex stays a hole (Trebiano's castle; [section
  1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).
- **A road that only ends on the rail** keeps ending on it through the conflation (the driveway
  1455968336 at Santo Stefano di Magra; [section 4](map.md#4-the-rail-on-the-ctr)).
- **OSM's castles and forts** stay where a survey maps the ground, the user's choice (the Fortezza
  di Sarzanello and Aulla's Fortezza della Brunella come in; [section
  3](map.md#3-features-featurests)).
- **Untagged water its namesake runs through** is that river's polygon (the lower Calcandola;
  [section 3](map.md#3-features-featurests)).
- **Districts**: a town's neighbourhoods, suburbs and quarters take discs as villages, a village's
  disc reaches 600 m, not 400, and sheds count neither way in the settled share, the user's
  choices ([section 12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The wind** counts from the sea, not from the map's floor, which Sarzana's plain took from
  98.4 m to 18.5 m, the user's choice ([weather.md](weather.md#wind)).
- **The rounds of fixes** after the part's first build, each measured where its section describes
  it: the lookups counted from the region's anchor, the place fitted again, and followers walking
  in single file on bridges and in tunnels in the sim; a river polygon's water read on its
  waterways inside it, a deck's clearance over water ending under it, and a culvert's bed falling
  through to the rail's clamp ([section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts), [section
  8](map.md#8-water-under-decks-waterts)); the profiles' held bounds, the exit caps and the houses' walls
  over a bore ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  [section 10](map.md#10-collision-walls-wallsts-parapetsts-deck-wallsts)); the lines run where OSM's
  train routes run, the platforms OSM draws as lines and the twin tracks' formation on one level
  ([section 9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)); and the paths and steps at
  grade fitted from their clearance under a deck or over a bore and laid on the terrain as the
  game draws it (the path pass, [section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).

`pnpm map-diff` compared main's builds (at bc5d4dab, format version 6) with #20's final ones
(2026-11-21, version 7): Lunigiana 2553b5eb503319bd → 25250ec895fe3e1f, Cesena 8261f9e4f88c1939 →
47be6034e12458cf, the L 3603bf102f978740 → e82344efe5af271a and the coast 0411548a5564f136 →
d51d8c72e4e766ec. As with #19's, the pair was not split into a build of the code alone and one of
the part's presence: the code alone shows on Cesena, the L and the coast, which the part does not
reach, and on Lunigiana what changed outside Sarzana's rectangle was split by where it lies:
inside main's play area (its outline, within 4 m), in Bolano's land north of y 3900, which Aulla's
mask takes in, or on the earlier parts' tiles south of y −6100, which the grown box builds beyond
the play area.

The code alone (Cesena, the L and the coast):

- **Cesena**: 2,401 of 1,002,001 heightmap nodes move, up to 6 m and 0.674 m RMS over them, and 14
  of the coarse grid's 4,225 heights; 280 walk and 554 drive walls come and 292 and 515 go; 268
  roads change, their z most (and the lines of the Sottopasso Cervese 22776463 and of 22898696), 2
  buildings their floor and 23 rail pieces; a platform's area is drawn anew, and 2 traffic edges
  come, with their lanes.
- **The L**: 11 of 1,172,176 nodes, up to 5.7 m and 1.741 m RMS; 42 roads, a building, 21 water
  pieces and 2 rail pieces change, 6 drive walls come and 7 go, a lamp changes and the railway's
  line is drawn anew; 7 villages' discs grow from the 400 m cap to 430–550 m, and Sarzana's 4
  landmark discs are listed, as the landmarks are not cut to the play area.
- **The coast**: 1,209 of 1,502,501 nodes, up to 5.6 m and 1.3 m RMS, and 139 land-cover cells; 103
  roads, a building and 10 water pieces change, 15 paved areas come and 19 go, 22 walk and 82 drive
  walls come and 24 and 49 go; its 8 villages' discs grow from the 400 m cap to 470–580 m, and a
  parked spot and 3 farms come.

On Lunigiana, code and presence together:

- **The place**: the floor goes from 98.4 to 18.5 m and the downslope from −3.13 to −2.911 rad
  ([weather.md](weather.md#the-maps-place)); `REFERENCE_PLACE` follows, 18.5 m and −2.91 rad.
- **The grid and the tiles**: the heightmap starts at (−23100, −8500), not (−22100, −6100), with
  8,426 columns and 5,376 rows, not 8,176 and 4,776, and the coarse grid at (−23104, −8512) with
  528 × 338 nodes, not 513 × 301; 190 tiles are listed, where 153 were, and 21 of the old ones
  change their lowest or highest node. Inside main's play area 9,897 of its 28.3 million nodes move,
  up to 9.1 m and 0.84 m RMS over them, the most along Fosdinovo's west edge, now a seam (3,228 in
  tiles −6_−3, −6_−2 and −6_−1), and in Aulla's centre (1,269 in −7_2), and 13 land-cover cells
  change; in Bolano's land 13,891 nodes move, up to 10.5 m, and 566 cells change; and the new row
  south of y −6100 builds 2,693,750 nodes of the earlier parts' tiles.
- **Walls**: the walk and drive broad phases' corner moves 1,000 m west and 2,400 m south with the
  box, so 1,721 walk, 2,860 shore and 10,375 drive segments both maps hold come in another order.
  Inside main's play area 1,683 walk, 301 shore and 2,691 drive segments come and 1,731, 225 and
  2,806 go, and beyond it, in Bolano's land and the new row, 10,930 walk and 10,672 drive come.
- **Trees**: 1,239 come and 3 go inside main's play area; 135,180 come in Bolano's land and 308,484
  on the new row.
- **Roads**: 1,269 pieces change, 60 of them across the seams and none wholly in Sarzana's
  rectangle: the z of 1,190 (of those wholly inside main's play area 725 by 0.1 m or less, 322 by
  up to 0.3 m, 102 by up to 1 m, 30 by up to 3 m and 9 by more, up to 5.8 m: the profiles' and the
  path pass's fixes above), the vertices of 76, 8 lines moved up to 9.9 m, 9 widths, up to 1.1 m,
  and 3 names (498810911 takes Via Giacomo Ricci, 1393551029 and 1421031372 lose theirs); 10 come,
  in Bolano's land and across the seams (the Strada Bolano Podenzana, 868403659, among them), and
  18 go inside main's play area, 10 of them across the seams (Via Carignano's two and Via
  Montedivalli among them).
- **Buildings**: 73 change, all inside main's play area, 5 of them across the seams: their floor
  (58, up to 2.3 m), height (39, up to 2.2 m), style (4, plaster to stone) or outline (8, up to
  4.2 m); 3 go, inside it; 202 come, 171 in Bolano's land, 30 across the seams and one inside, the
  Fortezza della Brunella (relation 9701877), which the castles' rule lets in.
- **Water**: 777 pieces change, 24 of them across the seams: the floor of 485 (up to 23.6 m, the
  water's fixes above), the area upstream of 138 (up to 2.32 km², as the catchments grow with the
  box), the surface of 84 (up to 1.2 m) and the vertices of 99; 6 go inside main's play area (the
  Torrente Servola's 4 pieces, the Canale di Capanno Sasso and 789354569) and 17 come, the
  Servola's and the Canale della Pioggia's pieces among them.
- **The railway**: 7 lines, from 3, 25 stations, from 9 (Santo Stefano di Magra, Sarzana, Vezzano
  Ligure and Arcola come in), the same 13 level-crossing boxes and 30 platforms, from 17, the 13
  new ones in Sarzana's part ([section 9](map.md#9-the-railway-railwayts-platformsts-rail-clearts));
  in the earlier parts 106 rail pieces change (the z of 83, up to 3.6 m, the vertices of 21, 5
  moved up to 8.2 m and one bridge flag) and a piece of 1501392816 goes.
- **Areas**: in the earlier parts' rectangles 1,564 come and 202 go, 8 and 124 of them inside
  main's play area (41 forests, 27 paved areas, 16 quarries and 11 olive groves among those that
  go), the rest beyond it, in Bolano's land and on the new row.
- **Districts**: 99 of the 102 place discs that stood at 400 m grow to 410–600 m, none moves, and 76
  come, 75 in Sarzana's part and Montebello di Cima's in Bolano's land; 1,059 of main's 40,822
  buildings take another name, 223 of them a disc main lacks (Bibola 80, the new Nave 49, Carignano
  33, Vecchietto 29, Paghezzana 16, Casa Borsi 13, Montebello di Cima 2 and Montebello di Mezzo 1,
  all but Montebello di Cima Sarzana's part's) and 836 a disc that grew (Aulla's to Masero 58,
  Malacosta's to Sanacco 40, Aulla's to Bagni 39 and Barbarasco's to Baltrina II 39 the most;
  [section 12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The rest**: in the earlier parts 158 parked spots come, 126 of them inside main's play area,
  and 120 go, 32 lamps come and 20 go, 161 farms come and 10 go, 879 graph nodes come and 105 go,
  775 traffic edges come and 19 go and 1,185 walk edges come and 47 go; 3 POIs come in Bolano's
  land, Montebello di Cima's place node among them.

#### Bagnone (issue #22)

Bagnone's code and presence moved the earlier parts' map by these. The part grows the box 13,000 m
north, to y 26000, for its five columns of tiles (324 tiles over the box, 220 listed), and makes
two of the earlier parts' edges seams: Aulla's north side, y 13000 for x −13500…−5300, and
Fivizzano's, y 13000 for x −5300…−4500. The box's top row is notches either side of Bagnone's part,
78 unlisted tiles ([section 2](map.md#2-projection-and-play-area-geometryts-play-areats)).

The rules the part brought apply to every map, each described where it acts:

- **The build's memory**: the DTM holds each row's span of its tiles' cells, the catchments' flood
  is seeded from the border of the nodes outside the listed tiles alone, the walls' four blocked
  kinds share a byte a cell and the cut's tiles are held deflated, which took the build from
  3.14–3.29 GB resident to 2.61–2.64 GB ([Pipeline](map.md#pipeline)).
- **Lakes** are kept off the notches and never under the terrain, and the heads a notch's edge cuts
  come in over it, measured again at Bagnone's grid ([section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **A dead end on the map's edge** ends at the vertex it stops beside, not a node a cell away
  ([section 11](map.md#11-road-graph-graphts)).
- **The raw inputs' lock** keeps under the 1 MB a tracked file may take ([Pinned inputs and
  CI](map.md#pinned-inputs-and-ci)).
- **The hand tables**: 11 stone-core discs, 9 landmarks, the Bagnone's, the Redivalle's and the
  Acquetta's widths and the 44 villages its tests list ([section
  12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts), [section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The full map** names the places the user asked for before the other hamlets and the rest by
  zoom, and two places of one name far apart are two ([architecture.md](architecture.md#hud)).

`pnpm map-diff` compared main's builds (at 58a5bba2) with #22's final ones (2026-12-08): Lunigiana
25250ec895fe3e1f → 4e96b6967cfb1b01 (two builds identical), Cesena and the coast unchanged
(47be6034e12458cf, d51d8c72e4e766ec) and the L e82344efe5af271a → 40e3e7f2a166dc39, changed only by
the 9 new landmark districts. The pair was not split into a build of the code alone and one of the
part's presence; the differences, by where they lie (the full diff has the lists):

- **Terrain**: the box's top grew to y 26000 (rows 5,376 → 8,626, the coarse grid's 338 → 541), and
  1,670 of the 45,298,176 shared nodes of 4 m differ, by 0.959 m RMS and at most 11.1 m, all in x
  −14332…−4492, y 9792…13000, the earlier parts' ground by the new seams; 5 of the 45,284,375 shared
  land-cover cells differ, at y 12958…12998. The place's floor goes from 18.5 to 23.5 m and its
  downslope from −2.911 to −2.519 rad ([weather.md](weather.md)).
- **Walls**: walk 1,508,582 → 1,786,028 and drive 1,918,420 → 2,191,450 segments, 278,939 and
  275,147 added and 1,493 and 2,117 removed, along the seams and the new edges; the order of 125 of
  1,507,089 shared walk segments, 95 of 349,437 shore and 798 of 1,916,303 drive moves, at
  y 12436…13000.
- **Trees**: 2,210,346 come and 3 go, in the strip y 12998 and north.
- **Roads**: 46 change (their lines or heights, and one width, 92506571's, from 3.8 to 3.4 m), 3
  pieces of 93721129 go and 1,080 come.
- **Buildings**: 28 change (their heights, floors or outlines, in x −17804.9…−4494.1,
  y 9820.3…24788.9) and 6,220 come.
- **Water**: 402 pieces change, the Magra's polygon by up to 422.47 km² of area at its head and the
  Aulella's by up to 3.1 (the catchments grow with the box), the Taverone's line takes 106 more
  vertices; 1 goes and 1,704 come, the Torrente Bagnone among them.
- **Areas, barriers and the rest**: 5,418 areas come and 290 go (forests +2,833 −220, paved +707 −5,
  grassland +292 −11, olive groves +259 −4, scree +234 −1), 287 barriers come (262 cliffs and 25
  walls), 767 POIs, 63 districts (and Corte's disc goes from 520 to 320 m), 1,014 parked spots come
  and 23 go, 27,596 graph nodes and 27,760 edges come and 30 of each go, 6,974 traffic edges come
  and 9 go, 26,807 walk edges and 19 go, 1,160 farms and 461 lamps come and 12 go.

#### Comano (issue #23)

Comano's code and presence moved the earlier parts' map by these. The part grows no box: the
region's bounds stay x −23100…10600 by y −8500…26000 (324 tiles), and 35 tiles come to the list,
i −2…4 in rows j 7…11, 255 in all, which leaves 69 unlisted in three notches ([section
2](map.md#2-projection-and-play-area-geometryts-play-areats)). It makes two of the earlier parts' edges
seams: Bagnone's east side, x −4500 for y 13000…22007.1, and Fivizzano's north side, y 13000 for x
−4500…8939.6.

The rules the part brought apply to every map, each described where it acts:

- **The surface model's open ground** stops where no 10 m DTM measures, as the canopy filter cannot
  tell a wood's edge from ground there: its cells go to the next source. No earlier part's tile
  holds such ground, so their 220 files are byte for byte what they were ([section
  1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).
- **The catchments**: the Taverone's and the Rosaro's `OFF_MAP` entries are gone, as their heads
  are the grid's own ground now, and the grid's new edges, y 24000 and x 10000, bring in no stream
  over 1 km² ([section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The terrain's seams** include a kind no part had, Emilia-Romagna's DTM 5x5 against the 10 m DTM
  and the surface model, held to 0.95 m at most ([Checks and tools](map.md#checks-and-tools)).
- **The hand tables**: 9 stone-core discs (644 buildings turn stone), 10 landmarks, the Taverone's
  and the Rosaro's width reaches, and the 22 villages its tests list ([section
  12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts), [section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The Cerreto's bend**: the mask bends out round the SS63, the SP58 to Crocetta and the pass's
  buildings, the user's choice, so those roads drive whole ([section
  2](map.md#2-projection-and-play-area-geometryts-play-areats)).
- **The bells** are seeded from their building's whole id, so no two towers strike together: 261
  bells, one per district disc (Comano's Castello and Montale silenced two by name before the build
  kept one per disc), every tower's lag moved once, by 0.01–5.61 s ([audio.md](audio.md)).

`pnpm map-diff` compared main's builds (at 135be4ba) with #23's final ones (2026-12-09): Lunigiana
4e96b6967cfb1b01 → de66651bc61d5955 (two builds identical), Cesena and the coast unchanged
(47be6034e12458cf, d51d8c72e4e766ec) and the L 40e3e7f2a166dc39 → 4e3c201c8a7b42e9, changed only by the 10
new landmark districts (as Bagnone's 9). The pair was not split into a build of the code alone and
one of the part's presence; the differences, by where they lie (the full diff has the lists):

- **Terrain**: 35 tiles come and 6 of the earlier ones change their lowest or highest node. Of the
  42,531,546 nodes of the earlier parts' play area, 3,437 move, up to 37.8 m at (−4548, 18464), in
  Bagnone's part, and 8.99 m RMS over them: 2,555 in Bagnone's part, 720 in Fivizzano's and 162 in
  Aulla's; 2,066 within 100 m of the nearer seam (x −4500 or y 13000), 521 at 100–300 m, 90 at 300
  m–1 km, 235 at 1–3.2 km and 525 farther. The farther ones are chains the seam made whole across x
  −4500, refitted along their length: Bagnone town's SP Diramazione di Bagnone, SP di Treschietto
  and SP di Vallescura move up to 2.0 m in z, and the SS665 chain by Licciana, in Aulla's part, up
  to 1.3 m. The largest moves are three forest tracks by Apella (93319989, 93319983 and 93320016),
  cut in two by x −4500 before and whole now, profiled to their class's grade over slopes of
  70–80% in the LiDAR: 93319989's descent cuts 44 m under the LiDAR at (−4544, 18446) (900.4 m
  against 944.1 m) and 93319983 fills 33.7 m over it at (−4502, 17668) ([Known data
  limitations](map.md#known-data-limitations)). 3 land-cover cells of the earlier parts' ground differ
  (Fivizzano's 1, Bagnone's 2), all on the seams. The place's floor goes from 23.5 to 27.8 m and
  its downslope from −2.519 to −2.477 rad, and the map's top from 1894.9 to 2018.3 m
  ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 1,786,028 → 1,968,793 and drive 2,191,450 → 2,372,391 segments, 184,605 and
  183,257 added and 1,840 and 2,316 removed (shore 56,820 added, 217 removed), along the seams and
  in the new tiles; the order of 2,992 of 1,784,188 shared walk segments, 511 of 424,043 shore and
  17,532 of 2,189,134 drive moves.
- **Trees**: 1,890,855 come and 49 go, in x −4596…9999, y 13012…23999.
- **Roads**: 72 change (their lines or heights), 11 go and 723 come.
- **Buildings**: 15 change (their heights or floors) and 2,811 come.
- **Water**: 84 change (the Magra's polygon by up to 0.22 km² of area, the Aulella's by 0.06, the
  Taverone's line takes 358 more vertices), 2 go and 1,447 come.
- **Areas, barriers and the rest**: 1,467 areas come and 15 go, 45 barriers (cliffs) come and 1
  goes, 205 POIs, 36 districts come and 2 change (Apella's disc goes from 150 to 110 m, Ripola's
  from 570 to 170 m), 463 parked spots come and 28 go, 17,942 graph nodes and 18,047 edges come
  and 76 of each go, 6,229 traffic edges come and 10 go, 17,941 walk edges and 47 go, 328 farms and
  254 lamps come and 4 and 8 go.

#### Pontremoli (issue #24)

Pontremoli's code and presence moved the earlier parts' map by these. The part grows the box 1,600 m
west, to x −24700 (342 tiles over the box, from 324), and lists 38 more tiles, i −13 for j 5…12 and
the 30 of the notch west of Bagnone's part, i −12…−8 for j 7…12, 293 in all, which leaves 49
unlisted in three notches ([section 2](map.md#2-projection-and-play-area-geometryts-play-areats)). Its
rectangle overlaps Aulla's mask by 9.46 km², and it adds three seams: with Aulla's part (x −13500
for y 11900…13000, y 11900 for x −22056.2…−13500) and with Bagnone's (x −13500 for y 13000…26000).
The tiles of column −12 that Aulla's and Sarzana's parts hold run on to their own west edge now, 6
of each ([Adding a part](#adding-a-part)).

The rules the part brought apply to every map, each described where it acts:

- **The CTR 1:10 000** of a manifest's sections applies only on the ground its part adds: a section
  covers up to 40 km² of the parts beside it (Pontremoli's four cover 38 km² of Aulla's and 39 of
  Bagnone's) and their OSM buildings stay ([section
  1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).
- **The rail on the CTR and OSM**: a CTR level crossing that a road passes under or over is OSM's
  grade separation, not a lost crossing (Filattiera's, sheet 25C34); a road OSM draws 2.5–5 m beside
  the running track (the SS62 at the station: 11 lanes within 2.8 m) is moved off it before it is
  profiled; OSM's own vertices in bends under 200 m are eased within 0.6 m (the tunnel north of
  Pontremoli bends 173 and 191 m); a vertex a road shares with a rail bridge is the road's own, and
  a crossing no line crosses has no arms ([section 4](map.md#4-the-rail-on-the-ctr), [section
  9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)).
- **The rail's ground**: at-grade track holds the ground across a wide stream's culvert (the Fosso
  della Righetta's), a stream's stub within reach of the track is dropped, and past a terminal in a
  tunnel the track runs on straight in it (the Pontremolese's north terminals at the box's edge); a
  station's side is where its biggest platform's nearest edge lies, and a platform's board and lamps
  stand on its side of the axis ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  [section 9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)).
- **The decks**: a sidewalk bridge within a walker's reach of its road's bridge ends on its deck,
  the walls round a deck's end stand under the lowest top of the decks that end there, a road at
  grade over a tunnel's or a deck's approach with no junction with it is another level, and a road
  bridge's end over the rail rises only where the deck could not clear from it at its class's grade
  ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  [section 10](map.md#10-collision-walls-wallsts-parapetsts-deck-wallsts)).
- **The catchments**: the heads at the new edges are measured again (the Vara's, the Durasca's, the
  Gordana's, the Teglia's, the Magra's, the Verde's and the rest), the culverts the water drops are
  burned like the water beyond the play area, but only under ground 10 m over their upstream end (6
  of Lunigiana's 1,092) ([section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The hand tables**: 41 stone-core discs (1,198 buildings turn stone), 4 landmarks (Costa Ali and
  Monte Burello, and the Pieve di Sorano and the Castello di Rocca Sigillina inside their villages'
  discs), the Gordana's, the Verde's, the Caprio's, the Teglia's and the Monia's widths and the 95
  villages its tests list, 15 left out ([section
  12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts), [section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The build's memory**: seven changes, none moving a byte, took the build from 3.00 and 3.19 GB
  resident on the part's first build to 2.74 GB on the final code ([Pipeline](map.md#pipeline)).
- **Three failures stay listed** after three rounds of fixes, each named in its check by OSM id and
  asserted to still fail ([Known data limitations](map.md#known-data-limitations)).

`pnpm map-diff` compared main's builds (at 02dfccb7) with #24's final ones (2026-12-09): Lunigiana
de66651bc61d5955 → 72f898643b9ef21f (two builds identical, SHA-1
013d80c7ff73533be98f308ec87d31deff6e2167 gunzipped; the final e416603b754494af, two builds identical,
SHA-1 18c81730da1c6613a931b45e25835017f26aff27, differs from it by the Torrente Pilaca's areas
alone, the review's dropped off-map head), Cesena 47be6034e12458cf → cfaa2a93e1a58aec, the
coast d51d8c72e4e766ec → ab91d73a2d24e1b5 and the L 4e3c201c8a7b42e9 → c02f6c36a8ebb2fb. Cesena
moves by 129 of its 1,002,001 nodes (up to 2.4 m, at x 28…164, y −1688…−532), 11 roads' heights (up
to 1.8 m), 215 walk and 63 drive walls added and 213 and 73 removed, a building's height by 0.1 m,
the Torrente Cesuola's line (up to 1.03 m in its floor) and a lamp. The L changes by the 4 new
landmark districts (Costa Ali, Monte Burello, the Pieve di Sorano and the Castello di Rocca
Sigillina) and 70 walk walls added and 70 removed, the coast by 219 walk walls added and 219
removed. The pair was not split into a build of the code alone and one of the part's presence;
Lunigiana's differences, by where they lie (the full diff has the lists):

- **Terrain**: the box's west edge moves 1,600 m (the grid's columns go from 8,426 to 8,826, the
  coarse grid's from 528 to 553), 38 tiles come and 15 of the earlier ones change their lowest or
  highest node, and the 30 tiles of the notch west of Bagnone's part, which held 0 in the joined
  map, hold ground. Of the 47,582,060 nodes of 4 m inside the play area before, 11,180 move, up to
  11.2 m at (−12528, 25128) and 0.790 m RMS, all in x −22100…−12080: 7,998 in Bagnone's part (x
  −13500…−12316), 1,565 in Aulla's (y 4880…12996, up to 4.5 m) and 1,617 in Sarzana's (x
  −21428…−17152, y −2932…3152, up to 7.4 m); 2,642 within 100 m of the nearer new seam, 1,273 at
  100–300 m, 4,081 at 300 m–1 km, 1,014 at 1–3.2 km and 2,170 farther, which were not traced to a
  line. 503 of the 47,581,260 land-cover cells there differ, 494 in Bagnone's part and 9 in Aulla's,
  in x −17598…−12430. The place's floor goes from 27.8 to 30.4 m and its downslope from −2.477 to
  −2.471 rad ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 1,968,848 → 2,365,191 and drive 2,372,507 → 2,828,700 segments, 401,551 and
  459,350 added and 5,208 and 3,157 removed (shore 122,855 added, 1,140 removed), along the seams
  and in the new tiles; the order of 1,505 of 1,963,640 shared walk segments, 1,427 of 479,727 shore
  and 6,446 of 2,369,350 drive moves, and the walls' lattice corners move 1,600 m (1,602.8 m for the
  drive's).
- **Trees**: 1,926,347 come and 914 go, in x −24699…−12434, y −4513…25999.
- **Roads**: 156 change (their lines or heights, the SP33 Gigliana's width among them, 43979562's,
  from 6.5 to 5.8 m), 8 go and 2,403 come.
- **Buildings**: 41 change (their heights or floors, in x −24700…−12698.9), 1 goes and 16,210 come.
- **Water**: 110 change (the Magra's polygon by up to 3.07 km² of area, the Vara's by 3.14, the
  Durasca's by 2.25 and the Fosso di Cambertano's by 1.07; the Torrente Bagnone's line takes 88 more
  vertices and the Magra's 680), 3 go and 2,312 come.
- **Rail and railway**: 16 rails change and 194 come, 6 lines change and 6 go (the Pontremolese's
  four among them, which run on to the box's north edge), 18 stations come and 6 go, 5 level
  crossings and 12 platforms come.
- **Areas, barriers and the rest**: 6,566 areas come and 154 go (forests +2,460 −46, paved +2,165
  −47, vineyards +356, pebble +350, olive groves +331 −11, grassland +242, parking +156 −1), 29
  barriers come (8 cliffs, 16 walls, 5 guard rails) and 1 goes, 774 POIs, 110 districts come and 2
  change (Virgoletta's disc goes from 470 to 460 m, La Montata's from 540 to 450 m), 3,110 parked
  spots come and 127 go, 45,926 graph nodes and 46,539 edges come and 96 of each go, 24,727 traffic
  edges come and 36 go, 43,608 walk edges and 45 go, 24,879 lanes of the ape, the Carabinieri's car
  and the Panda come and 188 go, the truck's 26,458 and 1,767, and 4,477 farms and 1,653 lamps come
  and 4 and 32 go.

#### Coast (issue #21)

The coast's code and presence moved the earlier parts' map by these. The part grows the box 6,500 m
south, to y −15000 (x −23100…10600 by y −15000…26000, 378 tiles over the box, 324 before), and lists
21 more tiles, 276 in all, with 8 of the earlier ones changing their lowest or highest node; 102
tiles stay unlisted in four notches ([section
2](map.md#2-projection-and-play-area-geometryts-play-areats)). It makes three of the earlier parts' edges
seams: Sarzana's south side, y −8500 for x −15000…−11500, Sarzana's east side, x −11500 for y
−8500…−6100, and Fosdinovo's south side, y −6100 for x −11500…−4600.

The rules the part brought apply to every map, each described where it acts:

- **The beach's ground**: the ground under every sand and pebble area is lifted to the beach face,
  and a dune's crest within 200 m of the shore is trimmed to 3 m (`floorBeaches`, [section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). No node of the earlier
  parts' play area lies under such an area that moved.
- **The water line and the flow width**: a river's line keeps every OSM vertex and the samples
  either side of a step in its catchment's area (`waterLine`), a canal on the plain is 4 m wide and
  the Parmignola 5 m, a bed on the plain never rises downstream, and a river polygon gives its
  waterways a flow width per vertex (`Water.span`), which the depth and the current read and the
  carve does not ([section 6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The roads over what they cross**: a pass whose bridge stands short over a road a chain fitted
  after it is fitted again with the bridge rising over that road, and a deck whose carried bound
  leaves the road past its grade humps over it ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
  the rail bed holds a footway's cut under a deck, a deck's walls open where a body at the wall
  meets the road ([Walls under the decks](map.md#walls-under-the-decks)) and the traffic graph drops an
  edge a drive wall stands within a metre of ([section 11](map.md#11-road-graph-graphts)).
- **The rail's conflation** leaves a bridge end the outline cut, and stands a platform's last pole
  at its last place ([section 9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)); the coast's
  rule that pushed a road drawn along the track off it (`rail-roads.ts`) went when the part met
  Pontremoli's `moveOffTrack`, which moves Luni's roads 311357972 and Via Cerchio 503465906 2.17 m.
- **The terrain's seams** include the 10 m DTM against the sea at 0 m (2,437 seams, the worst 0.04 m
  over the steps round it), and the lowest node the heightmap check lets stand is −20 m, for the sea
  floor off Lerici at −16.0 m ([Checks and tools](map.md#checks-and-tools)).
- **The build's memory** is collected at its phase seams (`collect()`, [Pipeline](map.md#pipeline)), and
  the game holds the road graph in typed arrays and shares the edge grids, 270–271 → 206–207 MB at
  the start ([architecture.md](architecture.md#start-up)).
- **The hand tables**: 16 stone-core discs, 4 landmarks and the 33 villages its tests list ([section
  12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The full map** places the places the user asked for with the villages, and names every one at 3
  times the zoom on a 1280 × 720 screen (2 times before the part)
  ([architecture.md](architecture.md#hud)).

`pnpm map-diff` compared main's builds (at 02dfccb7) with #21's final ones (2026-12-09, at 0e59bfe2,
two builds identical): Lunigiana fccd4f2590b7ad6c → 297c0cc43bf6cf66, Cesena 47be6034e12458cf →
35da58a9c1c579d8 and the L 4e3c201c8a7b42e9 → 3eac8fd83b2979f9. The pair was not split into a build
of the code alone and one of the part's presence; the differences, by where they lie (the full diff
has the lists):

- **Terrain**: the grid grows from 8,626 to 10,251 rows (y0 −8500 → −15000, the coarse grid's 541 →
  643), and 330,389 of the 72,682,676 shared nodes differ, most of them the coast's ground in what
  the old box held beyond its play area. Of the 47,576,688 nodes of the earlier parts' play area
  (inside the outline of main's build), 9,958 move,
  up to 7.8 m at (−5612, −5832) and 0.53 m RMS: 6,425 in Sarzana's part and 3,533 in Fosdinovo's,
  2,188 within 100 m of a seam, 994 at 100–300 m, 1,400 at 300 m–1 km, 2,196 at 1–3.2 km and 3,180
  farther. By what lies within 40 m of a node: 3,853 the A12's 41 pieces, up to 3.4 m (0.39 m RMS),
  2,969 of them farther than 3.2 km from a seam, as the A12 is one chain of 22.5 km where it was
  16.0 and the motorway pass refits it along its length, with the A15 under its deck 84164887 at
  Sarzana's junction (before the refit when a bridge stands short, 1,377 nodes of tile −10_−1 moved
  up to 5.1 m, now 931 up to 1.6 m); 4,187 the 196 other roads the seams make whole (Via
  Montecchio's 331, the SP3's 254, a service road at (−8944, −6100) 252, up to 4.7 m, 2,593 of them
  within 300 m of a seam); 1,776 the six waters whose width changes, the Parmignola's two pieces (4
  → 5 m: 1,430 nodes, up to 7.8 m, the largest moves) and four of Sarzana's plain canals (2 → 4 m,
  135653564, 135653605, 135653650 and 135653663: 346 nodes, up to 2.9 m), and 110 by 16 other
  waters, up to 3.4 m; and 32 along y −8500, the old box's edge, up to 3.5 m. 841 of the 47,575,697
  land-cover cells of that area change, 124 within 100 m of a seam and 356 at 300 m–1 km: 821 become
  pebble along the same waters' beds (the four canals' 650 and the Parmignola's 143, among them), 16
  paved by the roads. The place's floor goes from 27.8 to 3.6 m and its downslope from −2.477 to
  −2.464 rad, and the map's lowest node from −11.0 m to the sea floor's −16.0 m at (−15248, −15000)
  ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 1,968,848 → 2,166,667 and drive 2,372,507 → 2,594,020 segments, 198,716 and
  223,097 added and 897 and 1,584 removed (shore 21,476 added, 455 removed), along the seams and in
  the new tiles; the order of 1,773 of 1,967,951 shared walk segments, 586 of 480,412 shore and
  5,240 of 2,370,923 drive moves.
- **Trees**: 456,848 come and 7,175 go, in x −19924…−4001, y −14962…−4575; 127 of the 13,031,903
  trees on a spot both maps plant are renumbered and 24 of 13,031,800 move in order.
- **Roads**: 162 change (their lines or heights, Via Montecchio's width from 5.4 to 5.6 m and Via
  Sarzanello's from 8 to 7.8), 2 go and 3,685 come.
- **Buildings**: 38 change (their heights or floors by 0.1–0.3 m) and 22,796 come.
- **Water**: 481 pieces change (of the 8,675 both maps hold, 437 gain vertices, 548,458 → 550,947 in
  all, the Magra's two lines 193 → 359 and 474 → 572; 129 change a flow width and 6 their width) and
  210 come, the Torrente Parmignola, the Canale Lunense's pieces and the Fosso Acque Medie among
  them. Cesena's four changed waters gain vertices too, the Cesuola's 226 → 233, the Savio's 70 → 96
  and the Rio San Mauro's 45 → 54, with a flow width on the Savio, and 2 land-cover cells and drive
  walls (2 added, 3 removed); the L's 15 waters gain vertices, and its map gains the 4 landmark
  districts (Foce del Magra, Punta Bianca, the Antica Città Romana di Luni and Monte Bandita),
  nothing else.
- **Areas, barriers and the rest**: 8,476 areas come and 289 go (farmland +730 −10, paved +3,322
  −34, parking +824 −5, forest +780 −132, grassland +560 −4, vineyards +372, scrub +282 −3,
  residential +201 −6, industrial +182), 132 barriers come and 6 go (77 walls, 20 breakwaters, 18
  cliffs and 17 guard rails), 1,072 POIs, 37 districts come and 5 change (Senato's disc goes from
  510 to 520 m, Vallecchia's from 440 to 500, Montecchio's from 460 to 520, Caniparola's from 530 to
  430 and Nave's from 560 to 550), 3,855 parked spots come and 112 go, 38,872 graph nodes and 39,841
  edges come and 162 of each go, 23,525 traffic edges come and 97 go, 38,662 walk edges and 93 go,
  17,250 farms and 2,528 lamps come and 41 and 28 go. The rail has 4 pieces change and 56 come, and
  the railway gains Luni's two stations (25 → 27) and 2 platforms (30 → 32), with 4 of its 7 lines
  written again.

#### Coast with Pontremoli's part (the merge)

The coast's part was merged with Pontremoli's (issue #24) on 2026-12-10, the coast last in `PARTS`.
`pnpm map-diff` against main's build with Pontremoli's part (c848af61), and the terrain and land
cover read over every part's play area but the coast's mask: the coast moves 6,843 of the
56,335,263 nodes of the other parts' play area, up to 7.80 m at (−5612, −5832) in Fosdinovo's part
and 0.51 m RMS, 1,228 of them within 100 m of the coast's edge and 2,272 farther than 3.2 km:
3,533 in Fosdinovo's part and 3,310 in Sarzana's, none in Pontremoli's, and 157 land-cover cells
(144 in Fosdinovo's part, 3 in Sarzana's, 4 in lucido's, 3 in Pontremoli's, 2 in Aulla's and 1 in
Fivizzano's). The merge's first build moved 4 nodes more of them (6,847: 2 in Pontremoli's and 2
in Sarzana's) and a cell more (158), the path 215212848's node (−18716, 22508) under the west end
of the rail bridge 171462124 among them: the coast's rule that keeps a path's cut round a deck at
its level against the rail bed (for the footway 677363075 under the Genova–Pisa at Luni) kept it
at 213.5 m where the rail bed raised it to 219.9 m, and the at-grade track's first metre past the
bridge stood 1.5 m over the ground, which `rail.map-test.ts` listed as a known limit. The rule
holds a node only where the mesh under the track does not read it now ([section
7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
and `pnpm map-diff` between the two builds moves 5 nodes and 1 land-cover cell (2026-12-10): the
path's node to 219.9 m and the one at (−15764, 18872) from 161.1 to 162.7 m, both main's again,
the two at (−13564, −5884) and (−13560, −5880) the rule's commit had moved by 0.6 m, and the
platform ring's node at (−9100, −9700) from 13.3 to 14.4 m. Luni's footway stays cut 5.4–5.6 m
under its decks, the build hash went from 580e76cfd06a70d0 to 58fb3da47d0e28ab, and no
measurement below moves with it. The whole maps differ besides in the place (floor 30.4 →
4.3 m, downslope −2.471 → −2.458), 29 tiles added and 8 whose lowest or highest node changed, 157
roads changed, 3,685 added and 2 removed, 38 buildings changed and 22,796 added, and 639 waters
changed and 210 added, most of them the coast's own or crossing its edge. The coast's OSM extract
was fetched again for the merge (371,781 nodes, 55,634 ways and 431 relations, 2026-12-10), as
Pontremoli's part widened Sarzana's tile −12_−5 west to x −24000 and the coast, the last part, owns
the ground its box adds to the earlier parts' tiles (x −24000…−23200, y −10000…−8600, 1.12 km²);
against its first fetch 5 nodes and 2 relations changed, and `fetch-rt sarzana` wrote that tile's
terrain again for both parts' strips. Where both parts met one problem the build keeps one rule:
Pontremoli's `moveOffTrack` for a road along the track, its one lane table and its trees in a part
a tile, and the coast's catchment owner table and its memory flags in place of `unmapped`.

#### The Cisa (issue #25)

The Cisa's code and presence moved the earlier parts' map by these. The part grows the box 4,100 m
west, to x −28800, and 9,000 m north, to y 35000 (483 tiles over the box, from 342), and lists 55
more tiles, i −15…−5 for j 13…17, 348 in all, which leaves 135 unlisted in three notches ([section
2](map.md#2-projection-and-play-area-geometryts-play-areats)). Its mask is the regional border with
bends, 487 vertices, 130.38 km² of play, and it adds two seams: with Pontremoli's part (y 26000 for
x −24700…−13500) and with Bagnone's (y 26000 for x −13500…−10476). It lists column −13's tiles
whole, so Pontremoli's grid reaches x −26000 (it was x −24700) and its tiles of column −13 run on
to their own edge, 8 of them gaining cells ([Adding a part](#adding-a-part)).

The rules the part brought apply to every map, each described where it acts:

- **A corridor that only reaches a footprint** carves it padded (`REACH_PAD`, 0.25 m) in
  `clipBuildings`, as the arches' corridors do, so no drive wall stands inside a road's 1 m
  ([section 10](map.md#10-collision-walls-wallsts-parapetsts-deck-wallsts)).
- **A node tagged `natural=peak`** is a peak whatever else it carries, so the full map names Monte
  Marmagna ([section 3](map.md#3-features-featurests)).
- **The catchments**: the heads at the new grid edges are measured again (the Gordana's, the
  Teglia's, the Orsara's, the Betigna's, the Verde's), the y 26000 and x −24700 entries are gone,
  and an `OFF_MAP` entry no piece starts at is read at the piece whose first sample is nearest it
  ([section 6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The stream widths** of three streams change by mean ground along their course (the Verde's, the
  Magra's, the Magriola's; [section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The hand tables**: 21 stone-core discs, 8 landmarks (3 peaks, 4 passes and the Santuario) and
  the 36 villages its tests list, 6 left out ([section
  12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts), [Known data
  limitations](map.md#known-data-limitations)).
- **The mask's bends** at the border: a 20 m disc round each landmark on it, the Cerreto's bend at
  the Passo della Cisa and one round of bends round 13 farm-track loops ([section
  2](map.md#2-projection-and-play-area-geometryts-play-areats)).
- **`pnpm map-diff`** compares maps of any size: it kept the trees' multiset in a JS `Map`, which
  holds 2²⁴ = 16,777,216 entries at most, and exited 2 ("Map maximum size exceeded") on the
  18,207,421 trees of this map; the flat lists (walls, trees, graph nodes, edges, traffic and walk
  sets) and the trees' ids on a spot now compare through a hash index in typed arrays
  (`src/tools/tuple-index.ts`), with the same output, categories and exit codes
  (`map-diff-dense.long-test.ts`, 2²⁴ + 2,000 trees, about 8 s, and `tuple-index.test.ts`; of
  main's `monzone.bin` and the final build's it took 21 s).
- **The tests the box moved**: the trees' ids and spots are checked unique by sorting typed arrays,
  as the map holds more trees than a `Set` does; the tile counts, the outline's area and the sky's
  place move to the Cisa's box; the lake across chunks is Lago Curadi (169 m tall, over 4 chunks),
  as the chunk lines moved; a point two buildings tie for is left out of the walls' material
  check; and the seams test starts each line where it leaves the play area and drives the A15's
  carriageways by directed reach ([Checks and tools](map.md#checks-and-tools)).
- **The border's farm-track loops** that no bend reaches stay cut, known edge limits
  ([Known data limitations](map.md#known-data-limitations)).

`pnpm map-diff` compared main's build (at c848af61) with the Cisa's final ones (2026-12-10):
Lunigiana e416603b754494af → 974d52c5bef3d08f (two builds identical), Cesena
cfaa2a93e1a58aec → 7a86b0c6595089b5 (10 buildings re-traced by the reach rule, 12.5 m² of their
footprints lost and none gone, 92 walk and 92 drive wall segments more), the L c02f6c36a8ebb2fb →
ffa2c26c87713f06 (the 8 new landmark districts, and 9 buildings re-traced, 4.9 m²) and the coast
ab91d73a2d24e1b5 → aa38379c6fa40111 (2 buildings, 2.6 m²). The pair was not split into a build of
the code alone and one of the part's presence; Lunigiana's differences, by where they lie (22
categories differ; the full diff has the lists):

- **Terrain**: the box's west edge moves 4,100 m and its top 9,000 m (the grid's columns go from
  8,826 to 9,851 and its rows from 8,626 to 10,876, the coarse grid's from 553 to 617 and from 541
  to 681), 55 tiles come and 7 of the earlier ones change their lowest or highest node. Of the
  76,133,076 nodes of 4 m shared, 3,659 move, up to 6.6 m and 0.829 m RMS over them, all in x
  −24648…−10856, y 24772…26000, along the new seams; 19 of the 76,115,625 land-cover cells shared
  differ, in x −24698…−46, y −7150…25998. The place's floor goes from 30.4 to 40.8 m and its
  downslope from −2.471 to −2.329 rad ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 2,365,191 → 2,642,462 and drive 2,828,700 → 3,193,211 segments, 280,880 and
  368,819 added and 3,609 and 4,308 removed (shore 108,601 added, 241 removed), in the new tiles
  and along the seams; the order of 1,011 of 2,361,582 shared walk segments, 361 of 602,341 shore
  and 1,141 of 2,824,392 drive moves, and the walls' lattice corners move 4,100 m (4,097.2 m for
  the drive's and the traffic's).
- **Trees**: 3,243,058 come and 50 go, in x −28799…−4192, y 10000…34999.
- **Roads**: 40 change (their lines or heights; the A15's carriageways, the Passo del Brattello's
  road, 72344861, from 500 to 772 values, the Via Crucis, 54568312, from 3 to 4.4 m wide) and 880
  come, in x −28800…−9941.6, y −3790.1…34517.9.
- **Buildings**: 191 change (re-traced where a corridor only reached them, or their heights, in
  x −28424.8…10327.2), 3 go (a shed of 3.4 m² and a house of 3.5 m², both under the 4 m² a piece
  needs once carved, and −1141950204627784) and 2,709 come.
- **Water**: 526 change (the Magra's polygon by 0.93 km² of area, the Torrente Teglia's one way by
  13.25 km², the Magra way 86161807's line takes 840 more values) and 2,240 come, in x
  −28800…−10018.4, y −8500…34391.
- **Rail and railway**: 8 rails change and 37 come, 4 lines come and 4 go (the Pontremolese's four,
  which now run to the Borgallo tunnel's end at the border), 12 stations come and 12 go (the same
  stations, with other extents along the longer lines) and 1 level crossing comes and 1 goes, at
  (−17422.7, 20400.3).
- **Areas, barriers and the rest**: 4,883 areas come and 256 go (forests +2,770 −176, grassland
  +486 −25, paved +433 −1, scrub +252 −17, mixed +182 −2, conifer +154 −4, scree +139 −5, sparse
  +111 −1, rock +81 −1, pebble +80 −2, residential +46 −1, farmland +38 −1, river +26 −19, parking
  +19, cemetery +17, olive +12 −1, lake +12, pitch +6, vineyard +6, farmyard +5, quarry +7, ruins
  +1), 185 barriers come (162 cliffs, 22 guard rails, 1 wall) and 17 go (cliffs), 430 POIs, 50
  districts come (the 8 landmarks and 42 places) and 3 change (Traverde's disc goes from 550 to 560
  m, Mignegno's from 470 to 490 m, Morana di Sotto's from 240 to 270 m), 488 parked spots come and
  14 go, 28,815 graph nodes and 28,941 edges come and 43 and 42 go, 10,399 traffic edges come and
  13 go, 27,544 walk edges and 30, 10,561 lanes of the ape, 10,574 of the Carabinieri's car and
  10,584 of the Panda come and 175, 188 and 198 go, the truck's 12,066 and 1,680, and 546 farms and
  319 lamps come and 58 and 59 go.

#### Zeri (issue #26)

The Zeri's code and presence moved the earlier parts' map by these. The part grows the box 7,500 m
west, to x −36300 (11,726 × 12,501 nodes of 4 m, 650 tiles over the box, from 546), and lists 50
more tiles, i −19…−13 for j 6…14, 419 in all, which leaves 231 unlisted in four notches ([section
2](map.md#2-projection-and-play-area-geometryts-play-areats)). Its mask is the comuni of Zeri, Pontremoli
and Mulazzo + 1 km and the regional border, with bends, 338 vertices, 96.72 km² of play, and it
turns three edges into seams: Pontremoli's west edge (x −24700 for y 13400…26000) and the Cisa's
south and west edges (y 26000 for x −28800…−24700, x −28800 for y 26000…28133.5), the last edges
a part was to join. The box's chunk lines, which count from its corner, move 76 m west (7,500 m is
58 chunks of 128 m and 76 m).

The rules the part brought apply to every map, each described where it acts:

- **Pistes and lifts**: a `piste` area kind, each `piste:type=downhill` way widened to its measured
  width, and a `lifts` key of the global file, drawn as ropes on masts with a station at each end;
  Lunigiana's hash moved with the pistes alone, de4352c9e5564637 to 4a9ae8e585a64572, since the
  pistes beyond the play area, in Emilia-Romagna, paint terrain ([section
  3](map.md#3-features-featurests)).
- **The DBT of a comune** applies only on the ground of the parts that list it, as the 1:10 000
  sections do, since a zone cut at the fetch's box mapped ground whose units the file does not hold
  (Groppodalosio lost its parked spots), and `fetch-rt` pins it cut to the box round every part
  that lists it ([section 1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts),
  [Adding a part](#adding-a-part)).
- **A path at grade leads from the end of any bridge**, not a path's alone: 26 joints on Lunigiana
  and 3 on Cesena stood apart, up to 2.5 m ([section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
- **A lake's `ele` over every node of it is not believed**: Lago Peloso and Lago Grande moved, from
  1,244 to 1,240.1 m and from 1,550 to 1,521.4 m, and no other map byte with them ([section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The catchments**: the Cisa's five `OFF_MAP` entries are gone and an entry that lies on no edge
  of the grid fails `off-map.test.ts`; the Magra reads 421.39 km² at (−14776, 14000), 936.03 at y
  3900 and 1,696.42 at the sea ([section
  6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The stream widths** of two streams change by mean ground along their course: the Gordana's
  open bed from 498.6 m up and the Verde's narrower boulder bed from 800 m up (section 6).
- **The hand tables**: 28 stone-core discs in 17 nuclei, 6 landmarks (2 passes, 3 peaks and Lago
  degli Aracci) and the 25 villages its tests list, 3 left out ([section
  12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts), [Known data
  limitations](map.md#known-data-limitations)).
- **The mask's bends** at the border: a 20 m disc round each landmark on it, the Cerreto's bend at
  the Passo dei Due Santi's chapel and round the ski area, and one round of bends round 4
  farm-track loops ([section 2](map.md#2-projection-and-play-area-geometryts-play-areats)); the rings
  moved to `src/tools/part-masks.ts`, byte for byte, as `region.ts` reached the lint's 700 lines.
- **The build's memory**: the water stage's four cuts (the uncarved grid in a file, the land mask
  as bits, the finished grid deflated while the catchments run, the tile pass's input let go),
  which took the peak from 2.95 to 2.70–2.74 GB with no byte moved ([Pipeline](map.md#pipeline)).
- **The tests the box moved**: the tile counts (419 of 650), the outline, bounds and OSM extracts,
  the sky's place (floor 10.1 m from 6.7, downslope −2.073 rad from −2.326:
  [weather.md](weather.md#the-maps-place)), a fourth place named Castello on the full map (Zeri's
  hamlet, 19.6 km from Sarzana's, 20.6 from Bagnone's and 31.5 from Comano's, the farthest pair),
  the Magra's checks, the tunnels' counts (578 tunnels and 629 mouths), and the whole-box readers,
  which hold typed arrays ([Checks and tools](map.md#checks-and-tools)).
- **The terrain seams** gained the pair `lig-rer` (Liguria's DTM against Emilia-Romagna's along the
  Gottero's crest).
- **The border's farm-track loops** that no bend reaches stay cut, known edge limits ([Known data
  limitations](map.md#known-data-limitations)).

Lunigiana's terrain by source in play is now 1,008.57 km² of LiDAR, 3.60 of surface model, 67.88 of
10 m DTM, 114.58 of Liguria's DTM, 11.34 of sea and 0.02 of Emilia-Romagna's (1,205.99 in all).
The path rule moved the test regions' bridges' joints: the roads' build, without the hand tables,
read Cesena 6e2ad7ec46c59a88 and the L 5bbf25d221ec99cf, from c9626f064c510d66 and
c9102a5ecf14885d. The final maps' hashes are Lunigiana 831fc6076d92a895, Cesena 39d89f08d8cde91e and
the L 10a9e93e7f840e6f (two builds byte-identical, peak 2.73 and 2.75 GB). `pnpm map-diff` of the
Cisa's final build (de4352c9e5564637, rebuilt from main) against it differs in 21 categories, all
from Zeri's land and the rules it brought: the box's west edge −28800 → −36300, 56 tiles added and
6 removed, 2.78 million trees added and 1,666 removed, 1,004 roads added and 71 changed, 3,395
buildings added and 25 changed, 1,290 waters added and 357 changed (the Magra's area by up to
6.09 km²), 285 POIs, 3 lifts and 35 districts added, 613 parked spots added and 22 removed, and
29,295 graph nodes added.

#### Beside lucido: the 3x test region and a notch

The 3x test region grows the box but not the play area, which stays lucido's: it shows what a part
changes beside lucido before it joins the play. Measured against lucido alone on 2026-11-04, with
the real terrain Lunigiana's grown box gives the 3x past lucido ([Test regions](map.md#test-regions)),
and its place, catchments and areas again on 2026-11-07, with Fosdinovo's tiles west of lucido:
`node src/tools/build-map.ts --region lunigiana-lucido` and `--region lunigiana-3x`, then `pnpm
map-diff test-maps/lunigiana-lucido.bin test-maps/lunigiana-3x.bin`, as the shipped map is no
longer lucido:

- **The same to the bit**: every terrain node in lucido's rectangle, the land cover more than 50 m
  in from its edge, the lamps, water beds and parked spots' levels the bake makes
  (`x3-region.map-test.ts` checks these), and the roads, rail, railway (its platforms all in play,
  `x3-region.map-test.ts`) but its line's run-out, POIs, graph, lanes, lucido's trees (each with
  its id) but 2 and the coarse grid's nodes in lucido's box. Lucido's east terminal (4900, 3609.4),
  on lucido alone's box edge, runs on along OSM's track on the 3x, 7,895.0 m east past Pieve San
  Lorenzo to its box's edge, its bed written beyond the play area alone ([section
  9](map.md#9-the-railway-railwayts-platformsts-rail-clearts)). The 2 trees (ids 155837518 and 155853902, at (4899, 3228) and
  (4898, 3240)) stood within 2 m of the east edge, 1.2 m from the bed of the Torrente Rondonaia
  (way 788514322), which on the 3x runs on past the edge and keeps trees off its bed there as in
  play (`clipBeyond`, [section 12](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)). The
  DTM's projection lattice, the build's grid lookups, the game's (`heightAt`, `terrainZ`,
  `coverAt`) and the land cover's raster count a point's cell from the anchor ([section
  5](map.md#5-heightmap-dtmts-terraints), [The global file](map.md#the-global-file)). Counted from the box's
  corner, as they were before, the heights of 25 buildings, 22,698 water-bed values, 133 lamps and
  the rests of 664 parked spots differed in their last bits, and 3 land-cover cells 0.8–3.6 km in
  from the edge, where an area's edge passes a cell's centre to within a few ulps.
- **The place** (`placeFrom`) is fitted over every node of the built terrain the listed tiles hold
  (all of the 3x's): the 3x's floor is 180.8 m and its downslope 2.066 rad against lucido alone's
  230.3 m and 2.127 rad (210.9 m and 2.004 rad before Fosdinovo's tiles), and the weather moves with
  them ([weather.md](weather.md)).
- **The catchments** route D8 over the listed tiles' nodes, the grid's edge the outlet, so what
  drains across lucido's edge from the land beyond counts, and the water beyond lucido is burned
  with its own ([section 6](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)): 53
  of the 583 water pieces gather other areas, 2,130 values in all, the Torrente Tassonaro's most,
  its heads past lucido's east edge (0 → 19.68 km² at its first sample, (4900, 3524.4); 68 pieces
  and 0.13 → 18.36 km² before the water beyond was burned).
- **Tiles**: the 10 tiles along lucido's west and east edges whose lowest or highest node now lies
  past them, on the real terrain there (-2_-4 to -2_1 and 2_-3 to 2_0), change their `zmin` or
  `zmax`.
- **Buildings across the edge**: on lucido each is clipped to its box and kept by the centre of what
  is left; on the 3x the box reaches past it, so it is kept whole, or dropped, by the centre of the
  whole. 9 change and 9 go, none reaching more than 19.2 m in from the edge, but no parked spot
  goes with them: a spot is kept by its own place's hash (`KERB_SHARE`), and both keep the same 805
  spots in the same order ([Test regions](map.md#test-regions)). 2 farms go too (6 more keep their farm on
  their whole building), the paving in front of them (6 land-cover cells within 6 m of the edge) and
  10 m of a district disc of Argigliano's (r 120 → 110 m).
- **The walkers' residents** count the homes within 60 m of a walk edge's midpoint (`EDGE_REACH`),
  so the buildings across the edge change them near it: 13 of lucido's walk edges along its west
  edge, their midpoints up to 54.5 m in, 7 of them crossing `PEOPLED`.
- **Areas across the edge** are clipped to the box, not the play area, so on the 3x 87 run on
  whole past lucido's edge (64 of them forest) and 4,703 more lie beyond it (84 and 2,140 before
  Fosdinovo's tiles). A cut is rounded to 0.1 m, which moves the cut edge by up to 5 cm; the 6
  land-cover cells that differ are all the paving above.
- **Water areas across the edge**: a lake the box cuts takes its level from the nodes inside it,
  and a river polygon the waterways that run through the part of it inside, so a part that carries
  one on whole may move its level or its river: the river polygon by the Tassonaro's mouth, cut at
  lucido's north edge, follows the Tassonaro's tail, and whole with Fivizzano the Tassonaro and its
  tributaries, the Aulella running 122 m west of it. None lies across an edge the 3x grows.
- **Walls**: a cell's slope reads the nodes up to 8 m round it, and on lucido those past its edge
  are the edge's own (clamped), so the steep cells along the edge differ, and a loop of blocked
  cells that takes one in is traced and simplified anew along all its length: walk walls differ up
  to 396 m in from the edge, drive walls 104 m and shore walls 26 m, and 590 walk and 362 drive
  walls both maps hold come in another order (593 and 355 before #18's review) (a loop that changed
  starts elsewhere). The walk and drive broad phases start at the lowest corner of any of their
  walls (`walls.lattice`), which a
  building kept whole past the edge moves (to x −2917.3 on the 3x), so every wall may fall in
  another 16 m cell and a query may hand them in another order; the trees' corner is the region's,
  fixed for good.
- **The coarse grid** covers the box: its nodes past lucido's edge (x −2944 and 4928) read the
  land there, where lucido's read its edge.
- **A notch**: where a part's rectangles leave tiles of the box off the list (#17's and #18's grew
  Lunigiana's box to x −11500…10600 by y −6100…13000, 30 of its 132 tiles unlisted in two notches,
  and #19's to x −22100, 45 of its 198),
  the build reads
  no terrain ([Pipeline](map.md#pipeline)): the place leaves those tiles out, and the catchments and the
  walls' slopes stop at the notch's sides as at the box's edge. Measured on the L test region on
  2026-11-04 against its build from main at ca52d42, which still worked the notch's 2 tiles (`pnpm
  map-diff`): its listed nodes, land cover, coarse grid, tiles' `zmin` and `zmax`, trees, roads,
  buildings, rail, areas, railway and baked tables, and its water but the catchments, are the same
  to the bit. Its place moves, the floor 179.4 → 173.1 m and the downslope 2.517 → 2.630 rad. Its
  catchments lose what the notch drained into them: 25 of its 136 water pieces, 743 of their 8,079
  values, the Torrente Aulella's most (166.52 → 161.29 km², the 161 from beyond the map included:
  it comes in from Codiponte, in the notch), Il Canalaccio's 0.23 → 0.01 km² and the Canale della
  Selva's up to 0.11 km². Its walls move within 16 m (walk: 12 added, 19 gone) and 34 m (drive: 99
  added, 102 gone) of the notch's west side, where a cell's slope reads the leg's edge extended in
  place of the notch's ground.

