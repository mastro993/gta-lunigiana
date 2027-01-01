# Lakes, river polygons and the sea floor

## Water areas

- **Water areas** (`water-areas.ts`): a lake, and a river polygon its river does not run through,
  holds still water at its level: the median of the uncarved grid's nodes inside it (the LiDAR flies
  over a lake and reads its surface flat; the vertices' DTM when no node falls inside), but no
  higher than its spill, the lowest uncarved node of its edge, in whole decimetres; or OSM's `ele`
  where it stands over that, never under it: Lago Frasconi's `ele`, 1,602 m, lies 4.1 m under the
  flat surface the LiDAR reads over it, so it stands at its spill (issue #22). Nor is an `ele`
  believed that stands over every node inside the lake: the level is then the terrain's (median,
  capped at the spill), and the `ele` raises it only as high as the highest uncarved node inside the
  lake (`levelOf` in `water-areas.ts`). With `max(ele, terrain)` Lago Peloso stood 3.8 m over the
  flat water the LiDAR reads, and Lago Grande (a pond straddling the box's west edge) 27.7 m over
  its median, each with its edge nodes raised to a rim round a pond below it (issue #26). Ruled out:
  capping every level at the spill (Lago Martini's rim lies 4.5 m under the 1,714 m it really
  stands at, its outlet's channel: the cap would sink it), ignoring `ele` (Lago Pradaccio and Lago
  Martini lie among their nodes and keep theirs) and trusting it only where the nodes are flat (Lago
  Grande's nodes span metres on its slope). `water.map-test.ts` holds Zeri's ponds, Lago degli
  Aracci, the Villaggio's pond, Lago Peloso and Lago Grande, at the water the LiDAR reads over them,
  each holding water. On the bare median
  the 4 m grid read an edge node up to 3.1 m under the level, where an outline runs up a slope or a
  cascade, and the water drew over the ground beside it. A lake holds no water at all where the
  LiDAR reads no hollow under it: Zeri's pond UCS 9937 (Regione Toscana's land cover of 2019, no
  OSM way; x −31701…−31657, y 20135…20165), on a 12 % slope, its every inner node over its spill;
  lucido's intermittent pond at Prati di Campocecina, on a 24 %
  slope; Fivizzano's Arlia power station forebay, 300 m along a hillside, whose outline's foot
  reaches 3–5 m under the basin, and a 24 × 29 m pond on a slope 320 m past the play area's east
  edge (x 10420…10444, y 8145…8174), its foot 1.6 m under it; and the Lago del Bicchiere, a 42 × 75
  m cirque lake of the Sillara 180 m past Bagnone's part in Emilia (x −6975…−6934, y 23744…23818),
  where Emilia-Romagna's 5 m DTM reads a terrace and a 7.6 m hump, its spill 1,731.8 m; and the 130
  × 160 m embanked lake by Comano (OSM 93725288, issue #23; (−769, 15826), 733 m), whose flat
  surface the 10 m DTM, the terrain there with no LiDAR, reads at 733.3 m (903 nodes inside, the
  median) and the embankment's outer slope, under 4 m wide, 1–5 m lower: its edge's lowest node, its
  spill, 728.4 m, is its level and the water stands under the ground (a rule that took the flat
  surface for the level where the inside is flat would draw it, and move Equi's lake and Bozzetti's
  by 0.2 and 0.5 m: not taken). Nor does one every node of whose cells is its edge (no node all four
  of whose cells are water), since the carve lowers only the nodes inside a lake's edge, and its
  level is its spill: lucido's 18 m² pool on the Canale Doglio's cascade, whose water is the
  stream's (1 cell); a 7 × 9 m pond 200 m east of Pieve San Lorenzo's rectangle (x 6898…6905, y
  3593…3602, 2 cells); and two pools on the Torrente Arcinasso: OSM ways 1473224065 (17.5 m², 1
  cell), where the Fosso di Paretola joins it, and 1473224067 (28.7 m², 3 cells), 52 m upstream.
  Such a pool's spill is read on the ground as the lines through it carve it. The lines are carved
  there twice, as the tile pass carves them before the claims and again after them, each carving
  lowering a node of a line's bank toward the gravel of every 2 m segment in reach: carved once, the
  Cascata del Corso's pool (−14157, 1256, issue #20), on the bank of the stream falling past it,
  stood at 244.5 m over its edge's 243.9, and the pool at (−15331, 1527) at 71.5 m over its edge's
  71.4. A water area holding no cell of the grid (no cell's centre inside it, `holdsCell`) is left
  out of the map, before any other water is read against it (an OSM pool left in could veto a UCS
  water polygon it overlaps): nothing drew or carved its water, and the game read still water over
  the ground under it, 0.8 m deep in the 6.0 m² pool under a path's bridge at the Mulini Bozzo Luero
  (OSM 1032984030); with it a 7.2 m² pond by Castelnuovo Magra (1222775477) and the 4.1 m² Cascata
  d'Arlecchino (1329416342). A cell counts only in a listed tile, as a notch's has no ground: a lake
  in a notch is left out (issue #22), as one that reached 1.2 m over a notch's edge took a 174 m
  level from the DTM's edge drawn on over it and stood over the listed nodes it reached. A river
  polygon follows its waterways: every water piece with a 2 m sample inside it, a tributary running
  in too (the Tassonaro's polygon takes the Fosso di Tufo, which joins it; the lower Calcandola's
  its namesake since issue #20, [Features: areas, the sea and the shore](features-areas-coast.md#areas); the Savio's in Cesena), which
  the game's water takes its level and current from where they run in it
  ([water.md](../water/depth-current.md)): each 2 m sample segment of a waterway (each reach in the
  game) is cut where it crosses the polygon's edges (`insideSpans` in `sim/collide.ts` for the
  build; `bandedSpans` in `sim/water/spans.ts` for the game, to the bit the same) and its parts
  inside it, 1 m long at least (`IN_POLYGON`), are read alone (`nearestOn`, issue #20). Read on the
  waterways' whole courses, a ditch on the terrace beside the Magra's polygon on the plain
  (1070845492), 259 m off outside it, held the polygon's water at (−15744, −4608) at 8.6 m, 7.3 m
  over the Magra's and 2.6 m deep; two streams mapped to end on its outline (373093507, 377807332),
  which rounding left 0.1 m inside it, held the floodplain round them at 3.2 m, 1.9 m over the
  river; and edge nodes were raised to a tributary's floor up the hillside outside the polygon, a
  38.7 m spike among 31–34 m ground by Isola (−16304, 2216). On a seam between two polygons of one
  river each reads the river where it runs in it and the lower floor wins. The map file keeps a
  lake's `level` and a river polygon's `waters`.
## The flow width of a river polygon's waterways

- **The flow width of a river polygon's waterways** (`water-span.ts`, issue #21): the depth and the
  current of the game's water read, at each vertex of a waterway inside a river polygon, the
  polygon's width there where it exceeds `w` (`Water.span`, to 0.1 m, none for a piece with no
  vertex widened), so the Magra, a line of 25 m at most, carries its estuary's
  water at the polygon's width and not the line's: at the line's, a spate (0.6 m³/s per km²) stood
  5.46 m deep over a bed of −1.3 m at the Ponte della Colombiera and flooded its deck
  (`water.map-test.ts` holds the estuary's spate 1.5–2.8 m deep, under 1.5 m a.s.l.). The carve and
  the reach keep `w`, since a reach across a polygon would pass the tile's halo (32 m) and `w`
  carves the channel the polygon's own bed already holds. The width at a point of the polygon is the
  diameter of the widest circle inside its outer ring that holds it, less the share of that circle
  that is island (a hole, counted on a 32 × 32 lattice), the circle found by moving its centre
  uphill on its distance to the ring in steps of 1 to 32 m and back, in 16 directions built from
  square roots, so every machine gives the same bits. A chord square to the line, the estuary's own
  170 m, measured a stream that runs into a polygon from the side as the river's length (450–1,100 m
  on the Magra's polygon at Aulla), and a circle kept out of the islands took the estuary at 171 m,
  a spate 1.09 m a.s.l., 0.09–0.11 m over four boardwalks' 1.0 m decks: the water across an island's
  two channels is the section. A polygon narrower than the line never deepens it (OSM drawing short
  of the water). The line's output keeps the two samples either side of every crossing of a
  polygon's outline (`waterLine`), so the width steps at the edge and not over the next segment. The
  vertices' widths use every river polygon whose waterways include the piece, the widest where two
  overlap. The flow width moves no terrain, wall or road. It clears the 21 bridges of the coast's
  list but the canal's and two of the estuary's boardwalks (`water.map-test.ts`, [The coast's part keeps eight limits that no rule for every feature alike clears](limits-accepted.md#the-coasts-part-keeps-eight-limits-that-no-rule-for-every-feature-alike-clears)), and Sarzana's footbridge.
## The sea beyond the play area

- **The sea beyond the play area** (issues #20 and #21): Sarzana's part grows Lunigiana's box over
  the Gulf of La Spezia, which its mask leaves out of the play area, and the coast's part (#21)
  brings the sea off Marinella and the Magra's mouth, kept in play west of the perpendicular to the
  coast at the Parmignola's mouth, so the shipped map holds the sea the coast test region built
  first. The Gulf's corner, in x −23100…−19995, y −8500…−5734, is cut along the tiles'
  sides and the box's edges, drawn beyond the play area as its terrain and trees are; no isobath of
  Liguria's survey lies in it (data/raw/lig/sarzana's nearest vertex lies 455 m south of the box),
  so its floor is the shoreface profile's, blended to the survey's within 1 km of it ([The sea floor](#the-sea-floor)). The coast's
  isobaths (`data/raw/lig/coast`) lie in the rest, which `coast-sea.map-test.ts` holds to the
  survey. The lakes' checks of `water-areas.map-test.ts` leave the sea out: it is carved to its
  floor, not to a lake's shelf, and a piece cut with no shore of its own (the 1,100 × 500 m one at
  the box's south-west corner) stands over every node of it. The sea's own checks run on all of it
  (`sea-checks.ts`, shared with `coast-sea.map-test.ts`): every node under 0 m but where the shore
  holds it: at the coastline, where the beach face rounds to 0 m, and where a breakwater's or a
  pier's area raises it (the harbour of La Spezia holds several). The check measures the distance
  from the coastline on the whole coastline the build reads (`shoreEdges`), not on the sea rings, which the tiles
  cut: the node (−24000, −6840) on the last tile's side stands 0.8 m from the crossing along the side
  and 0.6 m from the line that goes on beyond it, and rounds to 0 m. The coast of the strip is OSM's
  whole: `fetch-rt sarzana` read it from Sarzana's own extract, which holds the same
  line as every part's extracts merged, so the strip's sea cells (source `sea`, 0 m) are right.
## Carving the areas

- They are carved node by node, each node from its own position and the vectors alone, so a tile's
  window needs no halo. A node is the area's when one of its four cells is (the cell's centre inside,
  filled from the anchor as the land cover is), and on the water's edge when one of its cells is in
  no water area (the seam between two polygons of one river is no edge). A lake's nodes are carved
  to its level less 0.1 m for each metre from its shore, 3 m deep at most, and its edge raised to
  the level (by a rounding at most, the level being no higher than the spill), so the shore holds
  the water drawn up to it. A river polygon's inner nodes are carved to the floor of its waterways
  at their nearest point (their surface less depth/2, as the line itself is carved within w/2, and
  0.05 m more, so no node rounds above the floor the game's water stands on), and its outer edge is
  left, so the bank starts on its outline (riverside paths keep their ground) and the terrain hides
  the water's edge; where it lies under that floor it is raised to it (and 0.05 m over, so it does
  not round below), before the claims, so a road on it keeps its own level: OSM maps the Tassonaro
  6 m off the LiDAR's channel above its mouth, and the water drawn to the outline stood 0.7 m over
  the channel's gravel there. Its gravel bars (`pebble` cells inside it) are raised to 0.3 m over the
  surface, dry until a spate tops them: in the pass under the water kept below the decks, so a bar
  never stands over a capped surface. Ground more than 1 m over the water's top (a lake's level,
  the ground a river was sampled on) is left: an island, a quarry face a pond's outline climbs. The
  lakes and river polygons are carved before the lines, whose own beds then cut their channels
  through a lake's edge and a river's bars, both before the claims, which may not write on them but
  for a river polygon's outer edge, and the river polygons again after them, under the water kept
  below the decks.
## The sea floor

- **The sea floor** (`sea-floor.ts`, issue #13): the tile pass's first carving sets every node
  inside a sea area (filled from the anchor, so a node comes out the same in every window that holds
  it) to the floor at its point (`seaFloor`), node by node with no halo, before the lines, whose
  channels then cut through it; the shore's nodes are left as the terrain has them. A point reads
  two kinds of contour. One is the shore line: OSM's coastline, led round the beaches it cuts
  ([The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)), islets included, less each segment
  whose land side (0.5 m off its middle) lies in a river or a lake, at the shoreface profile's depth
  for the point's own distance from it (`shoreLines` in `coast.ts`). That drops the closure across
  the Magra's mouth (way 1379669802, in the estuary's relation 21151807), which as shore line left a
  0 m sill, and foam, across the mouth; and taken at 0 m rather than the profile's depth, the shore
  line held the floor off the Tuscan beach at 0.00 m from 29 to 273 m out. The others are each
  depth's nearest isobath within `REACH`, 1,500 m, of the lines 50 m long or more (`SHORT`): the
  shorter lines are the survey's broken bits, stacked a metre of depth apart within a few metres
  where its rasters meet or end (82 line ends along N 4877234.7, and at Liguria's sea border by the
  Parmignola, E 581513.3: a wall of water no sea floor holds, so the "10–21 m scour hole" by the
  Parmignola's jetties is the survey's), and rings under 16 m across, which the 4 m grid draws as a
  node's spike. The two nearest contours, at d1 and d2, weigh 1/d − 1/d3 each, d3 the third's
  distance (or `REACH`): the two-contour rule (a·d2 + b·d1)/(d1 + d2), which steps where a third
  contour comes nearer than the second, made continuous, as the third takes the second's place at no
  weight. In random runs of four points the plain rule and an angle-weighted one stepped (by up to
  0.33 m and 2.66 m), and this one never did. Within `TRUST`, 1 km, of an isobath the floor is the
  survey's, from `REACH` on the profile's, and between them the one fades into the other: a short
  band raised the floor where the survey's deep edge stops, from 15 to 6.5 m south of Punta Bianca
  and from 13 to 8.1 m south of the mouth, while within 1 km lies all of the retired coast test
  region's sea but its south-east: the Tuscan sea south of y −13700, up to 1.76 km from the survey
  at the region's south-east corner, and a strip of Liguria's along the region's south edge south of
  Marinella (x −9800…−9050, y −15000…−14850), up to 1.17 km, where the floor starts fading to the
  profile. The shoreface profile (`PROFILE`) is the issue's beach face, 8 % down to 0.6 m; then the
  median distance from the shore line of the survey's lines off Marinella (x −9700…−8800, the beach
  the Tuscan sea continues): 2 m at 81 m, 3 at 113, 4 at 169, 5 at 255, 6 at 393, 7 at 540, 8 at 692
  and 9 at 881, and 10 m at 1,212 m off Fiumaretta, where Marinella's survey stops short of that
  line; then the issue's shelf, 13 m at 2.2 km and 17 m at 7.8 km, level past it. The shelf alone
  gave 0.54 m at 243 m off Marinella, where the survey reads 5 m, and 1 and 8 m at 450 m and 1.1 km,
  where it reads 6.4 and 9.7. The floor is a function of the point alone, in + − × ÷ and sqrt
  (`sea-floor.test.ts` checks it against a read of every segment, which found an off-by-one in the
  bucket search, and that two tiles read the same bits at their seam); at the isobath vertices away
  from the river lines and the raised rock it reads its line's depth to within a few decimetres
  (`coast-sea.map-test.ts`). Once the sea is carved, the ground under the piers' areas and the
  breakwaters is raised to max(z, their top) at every node a cell of theirs touches (`raiseAreas`,
  `firstCarving` in `build-grid.ts`), and no river line carves a raised node after: the Parmignola's
  line cut a jetty at its mouth 1.8 m, to −0.3 m at (−8767, −13111).
