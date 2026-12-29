# Test regions

Test regions build the Lunigiana map in other shapes and sizes, to check the build where the shipped
map cannot: `region.ts` defines them beside the regions, and `node src/tools/build-map.ts --region
<key>` (or `pnpm map --region <key>`) writes them to `test-maps/<key>.bin`, its tiles and its
overview, gitignored; the game never loads them and nothing ships them. Each reads Lunigiana's
inputs on its origin and tree anchor (a tree stands where it does on the shipped map, with the same
id), its OSM every Lunigiana part's extract (`osmFiles`), and `fetch-osm` refuses its part
(`partToFetch`: no build would read the file) but one with OSM of its own
(`ownOsm`), whose own part's extract (`osmFile`) is what it reads; one with OSM and
terrain of its own reads its own inputs alone (`inputParts`, and no Regione Toscana land cover,
`ucsParts`), so it builds where no Lunigiana part reaches yet. `useDiskMap(builtMapUrl(region))`
(`src/sim/map/source.ts`, `src/tools/map-file.ts`) hands one to the sim in a process of its own;
`preview-map.ts` draws one with `--region <key>`.

A test region is retired when a part covers its window, and its checks move to the part's own
files. The Sarzana test region (`sarzana-town`, issue #12) went with Sarzana's part (issue #20), and
`sarzana.map-test.ts` checks Liguria's sources on the part's own files in its window. The Bagnone
ridge test region (`bagnone-ridge`, issue #10, round Monte Sillara) went with part `bagnone` (issue
#22), and `terrain-seams.map-test.ts` checks the terrain chain's seams and Monte Sillara's summit on
the shipped map's terrain ([Checks: trees, regions, seams and bakes](checks-places-bakes.md)). The coast test region
(`magra-coast`, issues #13 and #21) went with part `coast` (issue #21): its checks of issue #13 read
the shipped map's coast now, the nine tiles x −14000…−8000 by y −16000…−10000 (`COAST` in
`coast-map.ts`: `readMapWindow` joins them, the game's lookups read the tiles they ask for) and run
in `pnpm test:map`: `coast-sea.map-test.ts` and `coast-shore.map-test.ts`, and the render checks
`water-coast`, `terrain-coast` and `effects-coast` ([Checks: water and the coast](checks-water.md)). The terrain chain's own-terrain and own-OSM machinery (`ownTerrain`,
`ownOsm`: the mosaic fetch, `readDtm`) stays, with no region using it, for the next far test region.

## `lunigiana-l`

Two rectangles of lucido in an L, x −2400…0 by y 0…3900 (Monzone, its station, the Carabinieri and
the start, Gragnola's rail layout to lucido's north edge) and x 0…2400 by y 0…1400 (Equi Terme and
its station), 6 tiles; the notch, x 0…2400 by y 1400…3900 round Fazzano, Casciana and Codiponte, is
real land, its two tiles unlisted, and the build reads no terrain there: the grid's tile pass works
the 6 listed tiles alone, the catchments end at the notch's sides and the place leaves it out
([Pipeline](pipeline.md), [Adding a part](adding-a-part.md)). `pnpm maps` builds it after
the two maps, and CI caches it with them (it reads their inputs and code, so it shares their key,
and the reproducible job's hash covers it, its overview included). As a test region built from
Lunigiana's inputs it reads every part's extract, Fosdinovo's too, but an address names only the
road it stands by (`nameFromAddresses` in `addresses.ts`, [Features: roads, rail, barriers, POIs](features-roads.md)), so
the addresses past its edges name none of its roads. `src/tools/__tests__/l-region.map-test.ts`
(`pnpm test:map`; without the build every check is skipped, saying how to build it, but in CI, which
builds it, the file fails instead, so a broken `maps` script or cache path cannot pass with nothing
checked) loads it and checks, through the game's own lookups:
- the outline walls, walk and drive, run end to end along every edge of the L, and `wallsNear`
  answers them every 4 m along it, the notch's sides included (the cut keeps their walls in the
  listed tiles beside the notch: [Map files](files.md));
- every drivable road leaving it, the notch's two sides included, is crossed by a drive wall off
  the outline within 8 m of its end (the build's cap, 4 m in);
- a flood on foot from the start, over 2 m cells, stops at the walk walls (`wallsNear`: walls and
  trunks) and never leaves the play area, while it reaches every edge; with the walls on the
  notch's west side left out of its lookups it gets out;
- every graph node, spawn, POI and platform lies in the play area, and every building's centroid;
- no road, water, rail or barrier line repeats a vertex in a row where the notch's sides cut it
  ([Projection and play area](parts.md#projection-and-play-area));
- no tree beyond the outline stands on a road, in a stream or in a building of lucido's map;
- no wall lies wholly more than 5 m outside the play area: the walls stage blocks no cell whose
  centre lies outside it, so the notch's slopes and banks are walled by the outline alone;
- its place is the one fitted over its listed tiles' nodes (`placeFrom` over `listedNodes`):
  over every node of the joined heightmap, whose notch holds 0, its floor would be 0 m.

It reads the L's roads, platform areas and buildings joined from its tiles (`readWholeMap`).
Beside it, `src/sim/map/__tests__/ground-l.map-test.ts` checks that the ground, surface and water
lookups answer on the L as the whole map's broad phases did, over the notch too, where a lookup
reads the vectors of the listed tiles round it, merged ([Map files](files.md)), and
`overview.map-test.ts` checks its overview ([The overview](files.md#the-overview)); both skip without the
build and fail in CI without it, as `l-region.map-test.ts` does.

## `lunigiana-lucido`

Part lucido alone, x −2900…4900 by y −6100…3900, 30 tiles: the shipped map's first part on its own,
which the 3x is checked against, as the shipped map is no longer lucido alone (issue #17;
`x3-region.map-test.ts`, [Adding a part](adding-a-part.md)). Its part is Lunigiana's own
`lucido`, so `regionOfPart` gives Lunigiana for it and the part tools work on lucido as before. As a
test region built from Lunigiana's inputs it reads every Lunigiana part's extract (`inputParts`),
Fivizzano's and Fosdinovo's too, but an address votes only for its own OSM road way, within 100 m of
it (`nameFromAddresses` in `addresses.ts`, [Features: roads, rail, barriers, POIs](features-roads.md)), so the addresses
past its edges name none of its roads. It is built by hand (`node src/tools/build-map.ts --region
lunigiana-lucido`); CI never builds it.

## `lunigiana-3x`

Lucido between two rectangles of terrain only as wide as it, x −10700…12700 by y −6100…3900, three
times its built terrain and 78 tiles; a mask on lucido's rectangle keeps the play area lucido's.
Past lucido its terrain is the DTM's tile files' where Lunigiana's grown box (#17, #18) filled them,
and their edge drawn on elsewhere (`loadDtm`, `drawEdgesOn`): west of lucido all of it, as
Fosdinovo's tiles reach x −11500, and east of it along lucido's side, x 4900…≈ 6050, whose tiles the
grown box fills to their edges, and north of y ≈ 1950 to x 10650, the tile row Fivizzano shares.
Where the tiles end the ground steps, by hundreds of metres east of lucido. Past lucido it has no
roads or buildings, only the land cover that reaches there. It serves the build's memory and time
and the cars round Monzone. It is built by hand after `lunigiana-lucido` (`node
src/tools/build-map.ts --region lunigiana-3x`); CI never builds it.

## `pontremoli-town`

**`pontremoli-town`** (retired): 1.6 × 1.6 km round Pontremoli's town, x −20700…−19100 by y
23100…24700, with buildings of its own and nothing else, so no map was built for it. It checked
the DBT 1:2000's adapter (issue #11) before part `pontremoli` (issue #24) existed: the 2019 CTR
maps 1% of the comune and none of the town, the DBT of 2010 all of it. Part `pontremoli` retired
it, and its checks moved to `src/tools/__tests__/pontremoli.map-test.ts` (`pnpm test:map`), which
reads the part's own inputs through the build's readers: Pontremoli's DBT as `fetch-rt
pontremoli` writes it (the files of ISTAT code 045014 in `data/raw/rt/dbt2k`, read by `readDbt`
clipped to the town's box, which stays the test's notion of "the town") and OSM's buildings from
the part's whole extract (`data/raw/osm/pontremoli.osm.gz`). The test checks issue #11's targets
and the ids:
- at least 90% of OSM's building centroids in the town lie in a DBT building, outside its holes
  (OSM's outlines as `osmBuildings` builds them, `building=no` and `building=roof` none:
  `isBuilding`); OSM's outlines lie about 1 m west of the DBT's;
- at least 90% of the units standing on the ground, by their centroid in the town, are 1.5–45 m
  tall (`un_vol_av`);
- every building's id is its own, a safe integer, in Pontremoli's DBT slot (`SOURCES.dbt2k` ×
  2¹⁶ + `comune("045014")`, [Features: buildings](features-buildings.md#ids));
- the town holds a church, a bell tower, a tower, a school and a station by the DBT's own claims
  ([Building types](building-types.md)).

Without the files it fails at load, saying that `pnpm fetch-raw` restores them, as
`terrain-seams.map-test.ts` does without the terrain: CI restores `data/raw` for the map tests
([Pinned inputs and CI](raw-inputs.md)).

The [scale limits](../standards/map.md#scale-limits), issue #3's engine scale check until
2026-12-11, held on the 3x, keep the build under 3 GB for a 3× region and under 0.3 s a tile more
than lucido alone. The grid (twice, carved and uncarved), the catchments' arrays, the walls'
blocked cells and the cut tiles still grow with the area ([Pipeline](pipeline.md)); the overview's
long side is 4096 px whatever the map's size, so it costs nothing a tile.

- **Live vehicles round Monzone** (`x3-region.map-test.ts`, which runs `stand.ts` on lucido alone,
  `lunigiana-lucido`, and on the 3x, seeds 1–6, each in a process of its own, and is skipped without
  both builds): after the player stands 60 s at the start, the parked cars on either map are exactly
  those the dice (`carOn`, a hash of a spot's place and the seed) park on the spots within 300 m
  of the start, which stand where they do on lucido alone, beside the traffic and the Carabinieri's,
  within the 200 parked and 20 traffic `PARKED` and `TRAFFIC.max` allow: the same cars on the same
  spots in the same paint on both maps. So the count does not grow with the map. A spot is kept by
  the hash of its own place and those near it, a share of the candidates (`KERB_SHARE` in
  `spawns.ts`, [Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts)), never cut
  from a count of the whole map's candidates, so a grown box drops at most a spot by a building it
  drops across the edge, and `x3-region.map-test.ts` checks that every spot the 3x keeps is
  lucido's and every other it leaves lies within 50 m of the edge.
  `src/sim/__tests__/parked-far.long-test.ts` (`pnpm test:long`) gives Lunigiana three times its
  spots, copies 30 and 60 km east after its own: the cars round the start are still the dice's on
  its own spots; `parked-place.test.ts` lists each spot twice, once with a spot dropped before it
  and once with all the others added before it, and both listings of a spot round the start hold the
  same car on seeds 1–6.
- **What else moves**: in lucido's rectangle the 3x's terrain, its land cover more than 50 m in from
  the edge and the lamps, water beds and parked spots' levels it bakes are those of lucido alone
  (`lunigiana-lucido`) to the bit (`x3-region.map-test.ts`), but a node on lucido's edge, which may
  stand lower on the 3x: a carriageway's piece past the edge lies on the 3x's ground, which
  lucido's grid does not reach, and the carriageways' pass ([Terrain under the carriageways](profiles-ground.md#terrain-under-the-carriageways),
  issue #211) lowers the node for it (4 nodes of the west edge, 0.1–0.3 m); the place, the catchments, what
  lucido's edge cuts and the walkers' residents near it differ ([Adding a
  part](adding-a-part.md)).
- **Lookups round the earlier parts** (`src/tools/__tests__/far-part.long-test.ts`, `pnpm
  test:long`): Lunigiana's global file grown by a synthetic part 10.2 km west and 6.3 km south of
  its box, with parked spots and bells of its own listed before the map's and a road after them (its
  farms would lie in its own tiles, which are not listed), against Lunigiana as built, read in a
  process of its own (`far-part-lookups.ts`): at 100 points round Monzone station the traffic and
  walk edges, the parked spots and the farms round each in order, the owls, the ambience and the
  seeds of the bells within 5 km are the same. Counting any of them from the box's corner, its
  items' lowest corner or their place in the list fails it.

The build's Lunigiana-only constants hold in a test region: the station and Carabinieri POIs may be
out of play (`regionPoi` in `spawns.ts`; a shipped map without them throws), and then no spots are
kept for them, no car park by the station gets spots (`parkedSpots`), `spawns.police` is left out
and the player starts as on Cesena, at the traffic node nearest the origin (`startNear`), each
checked in `spawns.test.ts`; Gragnola's layout swaps no node the play area leaves out
(`conflate.ts`, `conflate.test.ts`). The streams from beyond the map (`OFF_MAP` in
`off-map.ts`) come in only where a region's grid has an edge at their point, and the stone
cores are
Lunigiana's places: a test region's river flows are not calibrated (the L's Aulella carries its own
D8 area alone). The build keeps only the level crossings and platforms in play, so a play area that
leaves Gragnola, Monzone, the rail, stations or level crossings out still builds.
