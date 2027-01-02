# Checks: trees, regions, seams and bakes

## Trees, residents, regions

### Trees

- `src/tools/__tests__/trees.map-test.ts` (Lunigiana, Cesena and the L, through `tree-checks.ts`):
  the trees against the pinned canopy of the map's frame, from `data/raw`, reading the built map and
  the rules' numbers and never the scatter. Every tree stands on a canopy its kind may stand on (a
  wood's tree on 3 m or more, in a drawn grove 8 m or more; an olive in a drawn grove on 1.5 m to
  under 8 m) and clear of what the map holds (the box's metre, the roads, buildings, stream beds,
  rail, water areas, sand and pistes), and every treetop of the pinned canopy at least 32 m inside
  the play area (the trees keep off the roads, water and rail beyond it too, which the map leaves
  out) has a tree within 4 m or a higher treetop within 6 m (as high: one first in id order). The
  map writes its lines on a 0.1 m lattice, a few centimetres off those the build kept the trees off,
  so a tree is inside a clearance only 0.1 m past its edge, a treetop checked lies 0.1 m clear of
  every one, and a rival counts short of that.

### Residents, farms and names

- `src/sim/population/__tests__/density.map-test.ts` sums the residents at 6,000 points, half of
  them within 40 m of a seam, by 4 reaches (45, 60, 140 and 250 m), and `farms.map-test.ts` reads
  the buildings near 20,000 points and every farm by 3 reaches (10, 25 and 40 m), whether each
  point is indoors, and every farm's building at its baked centre: the same buildings in the same
  order as one `staticGrid` of 64 m cells over the whole map's. `density.test.ts` and
  `farms.test.ts` read round Monzone station out to 600 m, over the x = 0 and y = 0 seams (625
  points 50 m apart and 2,401 points 25 m apart): with every tile dropped and read lazily, then with
  just the tiles that run read handed over, in key order and reversed, and no tile source, the
  residents, the ground checks, the buildings near a point, the farms' buildings and the spots off
  their walls come out the same.
- `src/hud/__tests__/location.test.ts`: the road the HUD names, read from the roads of the
  player's place, is the old answer round Monzone, away from bridges and tunnels, in two residency
  orders, and it names nothing where the place is not in memory.
- `src/hud/__tests__/location.map-test.ts`: every 2 m up to 60 m in from each end of every road
  tunnel and bridge the HUD names (`nameable`: a path's by its name alone) of Lunigiana, Cesena and
  the L, on the centreline and both edges of the carriageway, the HUD names that road (`roadOn`),
  but where another deck's or bore's carriageway lies there too, and a deck never changes the name
  shown to someone with room to stand under it.
- `src/audio/places/__tests__/water.map-test.ts`: the rivers' sound's reaches, built per tile and
  gridded at 32 m on `vectors.lattice.water`, are those of one grid over every reach of the whole
  map's water, the same in the same order, each once, with their geometry (1,500 boxes 1–800 m
  across, half of them within 80 m of a seam).
### The playtest's drive and the Zum Zeri ski area

- `src/tools/__tests__/playtest-drive.map-test.ts`: the playtest bot's default drive
  (`defaultRoute`, [Checks: survey adapters and part tools](checks-tools.md#playtest-map-diff-and-map-stamp)), chained from the whole map's roads, runs from within 600 m of the start
  to within 500 m of Vinca, across the x = 0, y = 0, y = −2000 and x = 2000 seams.
- `src/sim/map/__tests__/zum-zeri.map-test.ts` (issue #26; a map without the Zeri's part fails
  it): the Zum Zeri ski area's pistes, lifts, corridors and snow. Every downhill way near the ski
  area is a `piste` area; every id of `PISTE_WIDTHS` is a downhill way of
  `data/raw/osm/zeri.osm.gz`, and each node `PISTE_LEGS` names is on its way, the first before the
  second (the test reads the part's extract and fails when it is missing); the cells 4 m apart and 3
  m inside a polygon are nearly all `piste` cover, with no wood cell and no tree, and the tiles round
  the spot hold the same polygons at a wider reach; each lift's points and stations are as OSM maps
  them (the chair lift's stations both false, the platter's and the carpet's [true, true]); every
  cell centre within the corridor under each lift (`LIFT_CUT_WIDTHS`, less 0.1 m) is no wood, and no
  tree stands within 1.5 m inside its edge (the trees' masks are 2 m pixels); and the snow: a new
  game on 15 January 2027 (`initialWeather`, `snowCoverAt`) has the pistes nearly all white, 15 July
  2027 none, and the default start (`DEFAULT_START`, 22 October) none either
  ([weather.md](../weather/ground.md#the-seasons-snow-line)). `src/render/__tests__/lifts.map-test.ts` reads
  the least height of any rope over the ground under it (`ropeClearance`, [Features: pistes and lifts](features-ski.md)) on the shipped map
  and demands 2 m, and that the shipped map has one lift piece for each of its lifts, no more;
  `lifts.test.ts` reads a synthetic span over a rise in the Monzone valley under the ground.
### Zeri's seams

- `src/sim/map/__tests__/zeri-seams.map-test.ts` (issue #26): the part's three seams, x −24700, y
  26000 and x −28800. A car drives the SP37 from Zeri's junction to Pontremoli's side, one chain
  crossing x −24700 once, both ways; the SP36 (Rossano's road) is one chain from Zeri's junction
  across x −24700; the SP5 is driven from the Ligurian border over the Passo del Rastrello to Zeri
  and on to Pontremoli, and the SP25 from Airola's border to Zeri. Every road across a seam has a
  piece that spans it, no end on it and its crossing in play, and every drivable one at grade stands
  on the ground there within 0.5 m (the paths are not checked); no wall ends alone on a seam, and
  walls of every kind cross each; and the share of the seam's 4 m steps over 1 m and their 99th
  percentile do not exceed the largest of the lines 250–1500 m either side. With the SP37's
  crossing piece (1152680286) left out the chain check fails, and with the seam moved onto the end
  of 136023645 the roads and ground checks fail. The Cisa's seams checks share its chain helpers
  (`seam-chains.ts`). `src/tools/__tests__/off-map.test.ts`: every `OFF_MAP` entry lies on an edge
  of the grid.
### The terrain's seams

- `src/tools/__tests__/terrain-seams.map-test.ts`: the seams between the terrain's sources (issue
  #10), read from the DTM fetch-rt wrote (the tiles' files with each cell's source, or a test
  region's `dtm-src.bin`) on the build's own 4 m grid (`dtmDem`'s nodes, each the mean of a 5 m
  square), over Lunigiana's listed tiles (each pair of sources the parts so far brought still meets
  there, and a pair a new part brings is held to the same rule: Liguria's DTM's with the LiDAR and
  the 10 m DTM since Fosdinovo's part, with Emilia-Romagna's DTM 5x5 since Zeri's (`lig-rer`,
  along the Gottero's crest), and with the sea since Sarzana's, at the Gulf of La Spezia's
  corner of its tiles, beyond its play area; and the 10 m DTM's with the sea since the coast's
  part, where Massa-Carrara's 10 m DTM meets it at 0 m east of the Parmignola). Of
  the pairs, only the 10 m DTM's with the LiDAR steps over 1 m more than the terrain round it, at
  the two scarps below, Monte Sillara's summit there (the
  highest node within 100 m of (−5336, 22825) within 5 m of its 1861 m, on the bent 10 m DTM). A
  step is how far the height difference across a seam lies outside the differences beside it, 3
  nodes either side on its own line and the two beside it, each within one source (`seamSteps` in
  `__tests__/seam-steps.ts`): a slope, a kink or a cliff on one side gives none, a ledge its height.
  Rough ground has steps of its own, the LiDAR's most, so the test holds every seam to at most 1 m
  more than the largest step within one source within 20 m of it: under the Rocca di Tenerano a
  gully the LiDAR shows ends against the 10 m DTM in a step as steep as the gully's walls round it.
  Two places are excused (`SCARPS`), where the real ground steps at a seam and the test cannot see
  it: a step of the LiDAR's at its last node has no LiDAR node past it to bound it, so it never
  counts among the terrain's own. At each the 2010 flight's strip ends on a rock band the 2021
  orthophoto (`rt_ofc.5k21.32bit`) shows, whose face its last metres climb and the 10 m DTM past the
  strip lacks. Under Fivizzano's ridge, at (9808, 10444), grey rock and boulders, the west face in
  shadow (the 2021 surface model climbs 7–8 m over 3 m along it). Below the ridge in
  Bagnone, at (−6624, 21444), a band of grey rock across the woods, east–west from x −6650 to −6590
  at y 21437–21447, which the LiDAR climbs 20 m over its last 8 m (6–6.5 m between its 2 m cells):
  the bent 10 m DTM carries on up from the LiDAR's last cells, but the 4 m nodes either side of the
  seam take the face. A seam
  within 8 m of either place may step as far as the band's own face there (4.1 and 10.0 m between
  two LiDAR nodes), no further, and the test fails when no seam is left there to excuse.
### Sarzana's sources

- `src/tools/__tests__/sarzana.map-test.ts`: issue #12's checks of Regione Liguria's sources, on
  Sarzana's town in Sarzana's part's inputs (issue #20), its window x −14400…−12800 by
  y −8000…−3600 (the rectangle of the Sarzana test region, which went with the part: from the Magra
  plain's quarries through the old town, its cathedral and the Cittadella to the hills below
  Sarzanello), over the raw files and the terrain tiles alone, not the built map. It reads them
  through the build's own readers (`readNc5`, `readUcs`, `loadDtm`, `ligRaster`) and fails at load
  without them, saying that `pnpm fetch-raw` restores them, as CI does for it ([Pinned inputs and
  CI](raw-inputs.md)). It checks:
  - every NC5 building, minor building and greenhouse, silo or transformer cabin whose outline's
    centroid lies in the window is one building, by its id, and no id is two, of `L6871`, of
    `L6870` and of `L6872` (a polygon under 0.5 m² is a
    sliver, which every survey's reader drops, `flatRing`), and each layer's file holds the
    server's count (`numberMatched`);
  - at least 90% of the buildings (`L6871`) whose outline meets the window, clipped to it, stand
    1.5–45 m over the lowest ground at their outline on the terrain the chain wrote, as the build
    measures a building's height (`assemble-map.ts`). It prints the minor buildings' share: their
    eaves stand about a metre over Liguria's DTM, and the build gives those under 1.5 m their
    default 2.5 m ([Liguria's sources are coarser than Tuscany's](limits-terrain-roads-rail.md#ligurias-sources-are-coarser-than-tuscanys));
  - the building under the cathedral's point (OSM's relation 14443127, the Basilica Cattedrale di
    Santa Maria Assunta, at 44.1121353, 9.9623806) is a church, the station's passenger building,
    at (−13564, −5850), a station, and every id is in the NC5's slot (the cathedral's bell tower is
    coded a church);
  - the land use's kept polygons in the window are the Magra plain's natural basins (5121) and
    quarries (131), all south of y −6800, and the hills' broadleaf and mixed woods, olive groves and
    vineyards, pinned by count;
  - south of y −6000, away from the LiDAR on the hills at the window's north-east corner, the
    terrain is Liguria's own DTM (`ligRaster` over the window's crops) within 0.1 m at the median
    of its nodes on Liguria's DTM, as the bend fades (`LIG_FADE`);
  - `unround` settles on a crop of the DTM (−7_−3), and on the same raised 1,500 m, under
    `MAX_SWEEPS` (relaxed in 32 bits, the raised one ran out of sweeps).
- `src/tools/__tests__/forest-types.map-test.ts`: issue #213's check of Regione Liguria's forest
  types, on the built map against the raw files: over every tile, at every 11th cell of every 11th
  row, the tiles hold the type of the 2025 edition's polygon the cell's centre lies in, a river
  bed's the 2010 edition's, one type a code, and none anywhere else, and a tile that meets no such
  polygon holds no cells of them.

## Overviews, bakes and overlaps

The overview's checks: `src/tools/__tests__/overview.map-test.ts` fails when a built overview (both
maps' and, built or in CI, the L's) is not the image its whole map paints now,
so a change to the look, to the colours it paints in (`MAP_PALETTE`) or to the vectors needs
`pnpm maps` again, as a stale bake does;
`overview.test.ts` checks its size (3195 × 4096 px for lucido's bounds, 4000 × 4000 for Cesena's),
the look on an L-shaped map (grass on the play area alone, the areas, the water, the roads by class
narrowest first, a tunnel dashed, no paths, the buildings on top, transparent in the notch), that
three sea pieces meeting on tile lines inside a pixel paint the sea's
colour along them with no seam, and that two paints give the same bytes, which `pngData` gives back
as the pixels; `paint-raster.test.ts`
checks that a fill covers the pixels inside and a pixel half inside by half by either rule, that a
stroke covers its width with round ends, each pixel once however many segments reach it, and that a
clip lets paint through by its coverage.

`src/tools/__tests__/bake.map-test.ts` runs the bakes again on the shipped map, given the whole
map's vectors joined from its tiles, and compares them, and the place refitted over the nodes of
the joined heightmap its listed tiles hold and `derived`'s copies of the railway's roads, platforms
and stations, with what it holds (the check is `assertBakesCurrent` in
`src/tools/__tests__/bakes.ts`, one loop over the registry's landings reading each bake's value at
its path, and its message names both: `MAP.derived.mouths (bake "mouths", src/tools/bake.ts): run
pnpm map`), so code that changes a baked table fails `pnpm test:map` until
`pnpm map` runs; `cesena-bake.map-test.ts` checks Cesena's (`pnpm map --region cesena`).
`bake.test.ts` and `cesena-bake.test.ts` bake again the parked spots, water beds and farms within
1 km of Monzone station and of Cesena's start (`assertBakesCurrentNear`, through `bakeParked`,
`bedOf` and `bakeFarms` given just those: the water pieces and buildings of the tiles over the box
round the spot with a vertex, a building's first, within 1 km), so `pnpm test` fails too: proven red
by changing the parked cars' `TILT_LIMIT` (0.26 to 0.2) and the farms' `RURAL` (60 to 50, again with
#63). The lanes, the lamps, the bells and the residents are worked out map-wide, so only the map
check catches a change to them.
`src/tools/__tests__/tile-map.test.ts` cuts a 24 m map into its four
tiles and joins them back as they were (walls in order, trees with sparse ids merged back in id
order, which is not their tiles' order) and the walls' levels, with the region's tree corner; gives
the forest types' cells to the tiles that hold any alone; gives a
tile the trees of every part of trees that fall in it, merged by id;
puts each vector whole, with its index and the water's baked floor, in every tile it comes within
the halo of, joins them back and writes the vectors' counts and lattice corners; gives a vector by
an unlisted tile to the listed tiles round it; refuses a road whose verge reaches past the halo and
a tile from another build; and stamps each tile as `encodeTile` packs it with the build hash.
`cut-files.test.ts` checks that a cut's hash stays when V8 writes the same vectors as other bytes,
and moves with one vertex of them, and `read-value.test.ts` that what one process wrote is read back
as it was, its lists of numbers at 8 bytes a number. `map-upgrade.test.ts` reads a version-17 build,
written by the test with every wall's coordinates in
its tiles, as the same build of today's (`decodeUpgraded`), and checks that a version-16 build is
refused.
`terrain.test.ts` checks that `decimetre`, which rounds each node of a tile's window into the
`Int16Array` the later phases and the cut read, throws for a height that does not fit int16
decimetres (4000 m, −4000 m, 3276.75 m, NaN, infinity) instead of wrapping it, and that `sampleGrid`
reads a grid in decimetres as it reads the metres they were rounded from, bit for bit.
`src/__tests__/maps.map-test.ts` checks that every listed tile of both maps and, built or in CI,
both test regions has its file, of at most 0.7 MB, and that each map's global JSON line is at most
8,000,000 B, and `maps.test.ts` one tile of each.

`src/tools/__tests__/overlap.map-test.ts` reads every building of the shipped map: no two of
different sources (OSM's and each survey's, by the id's slot) share half the smaller one's area,
nor an old-schema ruin ring and a unit of its own sheet (`overlapShare` in `overlap.ts`, the build's
own measure); it found such pairs on the build before `apartFrom`. Two buildings of one source may
stand on each other, so it reads none of those. In the unit tests, `overlap.test.ts` checks the
share (0.5 and 0.4 for half and two fifths of the smaller covered, 0 for a courtyard's hole and for
an L round a house's corner) and that `apartFrom` drops a copy and a larger building over small kept
ones, never one that overlaps none; `surveys.test.ts` that `bySourcePriority` drops a later source's
copy outside the earlier one's mapped area but keeps units of one source stacked; `ctr.test.ts` that
a synthetic 2009 sheet's ruin ring over its house goes and an L round the house's corner stays; and
`features.test.ts` that an OSM building over a surveyed one goes and that `building=no` and
`building=roof` ways and a `building=no` multipolygon are no buildings and keep their areas' kinds
(each red before its fix), and that an OSM castle or fort stays in a survey's mapped area but where
a surveyed building takes half of it, while any other OSM building there goes (issue #20), and that
`extractBusStops` keeps a bus stop node, a bus platform node and a bus platform area at its middle,
and no train platform, no stop position and no stop out of play (issue #174).
`addresses.test.ts` checks the address vote: an address names its own road; one by a road beyond
the play area, and one 150 m from any road, names none; one by a cut way's piece beyond the play
area names its piece in play; a way two streets vote for goes to the one with more votes (the old
vote fails three of the four); a footway takes no street, and the road by its street's other
addresses takes it only with 2 votes, as any second way; a street drawn as several ways names each
way more than half of whose votes, 2 or more, are its, but a path; steps take no street either; a
street's spellings, whatever their capitals, vote as one, which reads as most of its addresses
spell it; and a street that opens with its kind ("Piazza Aguselli") keeps it, a capital first,
while another is a via ("Cesare Battisti" reads Via Cesare Battisti).

`src/tools/__tests__/seams.map-test.ts` is a map test: it reads every tile of both maps, so it grows
with the map and runs in `pnpm test:map`, not `pnpm test`. Wherever two listed tiles meet it checks
each tile's own copy: every node they share has one height, and the walls carry on across the seam
as the tiles store them: each wall of each kind in exactly one tile, and at both ends of every wall
that crosses a seam the tiles within `walls.reach` hold the same walls touching that point as the
whole map does (the shore walls, closed outlines, an even number); the test gathers only the walls
touching those ends, as every wall's ends at once, by point, outgrew the heap. On a tile with one
border node raised by a decimetre the height check fails, and with a wall crossing x = 0 moved into
a tile 2 km away (or dropped) the wall check fails. The roads need no check of their own: every tile
a road comes within the halo of holds it whole, the same line with the same z per vertex
(`vectors.map-test.ts` checks each copy against the whole map's), so a road's z has no seam, and
the ground under a road where it crosses a seam is read from the shared nodes alone (bilinear on
the seam's column or row), which the height check covers.
