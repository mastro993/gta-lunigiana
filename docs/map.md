# The map

`pnpm map` runs `src/tools/build-map.ts`. Unless the map is already built somewhere from the same
inputs ([One build a map](map/one-build-a-map.md)), it turns the pinned inputs in `data/raw` into the default
Lunigiana map of its eleven parts, lucido, fivizzano, fosdinovo, aulla, sarzana, bagnone, comano,
pontremoli, coast, cisa and zeri ([Projection and play area](map/parts.md#projection-and-play-area)):
the global file `src/sim/map/monzone.bin`, its tiles of 2 km in `src/sim/map/monzone/` (see [Map
files](map/files.md)) and, beside the tiles, the full map's picture `overview.png` ([The
overview](map/files.md#the-overview)). The build is deterministic (gunzipped, its
files are the same bytes on every machine, arm64 and x64 alike, and it prints the same build hash;
gzipped, they are byte-identical with the same Node build, while another zlib or OS writes other
compressed bytes; the overview's pixels are the same everywhere, its compressed bytes likewise with
the same zlib), and its peak resident memory stays within the 3 GB check ([Pipeline](map/pipeline.md)).
V8's `Math.sin`, `cos`, `tan`, their inverses, `atan2`, `sinh`, `cosh`, `tanh`,
`asinh`, `atanh`, `exp`, `expm1`, `log`, `log1p`, `log10` and `**` (but squaring) return other last
bits on arm64 than on x64 (`sqrt`, `hypot`, `cbrt`, `log2` and `x ** 2` agree), and before #68 the
two builds of Lunigiana differed by one parked car's spot. So the build calls Ritmo's `Ops`
(`@typeonce/ritmo-math`, a port of fdlibm built from
`+ − × ÷` and `Math.sqrt`, which every CPU rounds the same) for those, as the sim does, and keeps
V8's `Math.hypot`, which V8 computes from the same operations (`Ops.hypot` would move many of its
results by a last bit). `map-key.test.ts` fails on a `Math` call or `**` of that list in any file
the build's programs import. It prints the end of each stage (seconds from the start and the process's
resident memory then), the rail's fit to the CTR per piece ([The rail on the CTR](map/rail-on-ctr.md)),
each platform ([The railway in the map](map/railway.md)), and a summary: the
build hash, the tile count, the bytes written and the largest tile, the overview's size, the play
area's terrain by source (`terrain`, `sourceAreas` on 10 m cells: the LiDAR, the surface model, the
10 m DTM, Liguria's DTM, the sea and Emilia-Romagna's DTM 5x5, the sums of the parts' own), counts,
the rail on the CTR (OSM's
offset from it, the shipped residual, the level crossings' slides, the bridge ends slid, the
culverts, the at-grade track cut into the CTR's bridges and the rail bed), the railway (its lines,
stations, level-crossing boxes and the verges pulled in off the track), the steepest grade per road
class, the size of each part of the files before gzip, summed over the tiles, then each layer of the
tiles' vectors (its JSON on the lines, a vertex count in place of each xy array, and its
coordinates, 4 bytes each: its share of the tiles' lines and coordinates sections), and the global
line's two biggest fields, the roads and the POIs. The inputs are in [Map
inputs](map/inputs.md) and their attribution in [CREDITS.md](../CREDITS.md).

`src/sim/map/kinds.ts` holds the vocabulary that the build and the game share: road classes and
their default widths, where people walk and cars drive across them (`vergeOf`, `laneOffset`), how
far each class's surface floats over its profile (`ROAD_LIFT`) and reaches past its carriageway
(`ROAD_PAD`), which roads have a bore (`isBored`), how far it reaches past their carriageway
(`BORE_KERB`) and their floor past its walls (`BORE_PAD`), how far off a bridge's or a tunnel's
centreline someone on foot is on it (`footReach`), a bridge's deck as drawn (`DECK_SLAB`,
`DECK_BALLAST`), how near a deck a body's level must be for the deck to take it (`ON_DECK`) and two
grounds to be one level (`ONE_LEVEL`), area kinds, lift kinds (`LIFT_SHAPES`), rail
kinds (`RAIL_KINDS`), the rail head
over the bed (`RAIL_LIFT`) the tree-trunk size, the tile grid (`TILE`, `tileKey`, `tileRange`) and
how far round its square a tile holds the vectors (`HALO`). It imports no data, so the build can use
it before the map exists.

## Topics

Each topic is one file. `node src/tools/docs-find.ts <words or a source path>` finds the section and its
lines.

### Regions and parts

| Read | For |
|---|---|
| [The parts of Lunigiana](map/parts.md) | each part's rectangle, mask and places, and the projection's origin |
| [Adding a part](map/adding-a-part.md) | masks, fetch order, grown boxes, size limits: what the `map-part` skill's steps rest on |
| [Tools for parts and maps](map/tools.md) | flags and output of `footprint-check`, `rt-index`, the `pick-*` tools, `coverage`, `ortho`, `playtest`, `map-diff`, `preview-map`, `canopy-gate` |
| [Play area and built terrain](map/play-area.md) | the outline of the parts' union and how lines, rings and points are clipped to it |
| [Cesena](map/cesena.md) | Cesena's region: its inputs, extent and what differs from Lunigiana |
| [Test regions](map/test-regions.md) | the regions built only for tests: the L, `lunigiana-lucido`, `lunigiana-3x` |

### Inputs

| Read | For |
|---|---|
| [Sources: OSM and the surveys](map/sources-surveys.md) | OSM extracts, the CTR, DBT and NC5 adapters, the dated footprints, the census of 2011 |
| [Sources: terrain, beaches and sea floor](map/sources-terrain.md) | LiDAR, the fallback chain past it, beaches, isobaths |
| [Sources: land cover and trees](map/sources-land-cover.md) | the UCS land cover, the canopy's sources, the forest inventories |
| [Sources: fetching them](map/sources-fetching.md) | what `fetch-rt` and `fetch-lig` download and how, the canopy's chain, hydrology figures, sources used only to verify |
| [Map inputs](map/inputs.md) | how to rebuild the maps from the pinned inputs, where the inputs are stored, how to change one, and what each holds |
| [Pinned inputs and CI](map/raw-inputs.md) | `data/raw.lock.json`, `fetch-raw`, `pin-raw`, `mirror-raw`, and CI's map build |
| [One build a map](map/one-build-a-map.md) | when a map is built and when it is reused: its key, the machine's store, CI's maps, the build's kept pieces |

### The build, in order

| Read | For |
|---|---|
| [Pipeline](map/pipeline.md) | the build's phases in order, what each lets go, and its memory |
| [Features: roads, rail, barriers, POIs](map/features-roads.md) | which OSM ways and nodes become roads, rail, barriers, POIs and bus stops |
| [Features: water widths](map/features-water-widths.md) | which watercourses are kept, and each river's width, bed and depth, by reach or by class |
| [Features: how the water is measured](map/features-water.md) | the widths and beds read on the orthophotos and the NC5, which the rivers' are judged against |
| [Features: buildings](map/features-buildings.md) | which survey wins, building ids, heights, stone cores, looks |
| [Features: areas, the sea and the shore](map/features-areas-coast.md) | landuse and other areas, the coastline, beaches, breakwaters |
| [Features: pistes and lifts](map/features-ski.md) | the Zum Zeri ski area |
| [The rail on the CTR](map/rail-on-ctr.md) | how OSM's running lines move onto the CTR's track, and the CTR's rail layers |
| [Heightmap, river carving and catchments](map/water-carving.md) | the height grid, water levels, carving, catchments, streams from beyond the grid |
| [Lakes, river polygons and the sea floor](map/water-areas.md) | water areas, a river polygon's flow width, the sea past the play area and its floor |
| [Profiles: chains, junctions and decks](map/profiles-chains.md) | how road and rail elevations are fitted: chains, pins, junction levels, bridges that fork |
| [Profiles: grade limits and the grid](map/profiles-grades.md) | the passes' grade limits, the ground's climb, how a profile is written into the grid |
| [Profiles: paths and steps](map/profiles-paths.md) | paths and steps at grade, and their approaches to decks and bores |
| [Profiles: road tunnel mouths](map/profiles-tunnels.md) | a road tunnel's mouth, its approaches and what the build bakes of it |
| [Profiles: rail, overpasses and twins](map/profiles-crossings.md) | level crossings, twin tracks and carriageways, overpass clearance, the rail bed |
| [Profiles: terrain under carriageways and decks](map/profiles-ground.md) | bringing the terrain under at-grade roads and out of bridge decks |
| [Water under decks](map/water-under-decks.md) | streams under bridges and at-grade roads |
| [The railway in the map](map/railway.md) | lines, run-outs, platforms, stations, level crossings, clearance |
| [Garden walls, fences and hedges](map/enclosures.md) | which lines the surveys and OSM map become enclosures, where they open, how far they keep off a street |
| [Collision walls](map/walls.md) | walk, shore and drive walls, levels, parapets, bore walls, exit caps |
| [Bridges' supports](map/supports.md) | the piers, abutments, columns and arches under the bridges: how far apart, where one fits |
| [Walls under the decks](map/walls-under-decks.md) | what stops walkers and cars coming up through a bridge's deck |
| [Road graph, trees and spawns](map/graph-trees-spawns.md) | the graph's nodes and edges, how trees are scattered, the spawn and parked spots |
| [Districts](map/districts.md) | the hand-placed and fitted district discs and their names |
| [Building types](map/building-types.md) | how each building gets its type, sign, age and floors |

### The file format

| Read | For |
|---|---|
| [Map files](map/files.md) | what a built map consists of, its stamp, versions and overview pictures |
| [The global file](map/file-global.md) | `<name>.bin`: its JSON line, sections and baked tables |
| [A tile](map/file-tile.md) | `<i>_<j>.bin`: its line, sections, what goes in which tile, the lookups over it |

### Checks

| Read | For |
|---|---|
| [Checks: the built map and its files](map/checks-built-map.md) | map checks of ground, profiles, seams, file format and vectors |
| [Checks: water and the coast](map/checks-water.md) | map checks of rivers, lakes, the sea, the shore |
| [Checks: decks and tunnels](map/checks-decks-tunnels.md) | map checks of bridges, parapets, bore walls and ways under decks |
| [Checks: trees, regions, seams and bakes](map/checks-places-bakes.md) | map checks of trees, residents, Zeri, Sarzana, terrain seams, overviews, baked tables, overlaps |
| [Checks: rail and profiles](map/checks-rail-profiles.md) | tests of the rail's conflation, levels, platforms and road profiles |
| [Checks: survey adapters and part tools](map/checks-tools.md) | offline tests of the adapters and of the tools that fetch and scope a part |

### Known limits of the data

| Read | For |
|---|---|
| [Known data limitations: failures accepted by the user](map/limits-accepted.md) | Cesena's, Sarzana's, Pontremoli's and the coast's listed failures and why no rule clears them |
| [Known data limitations: terrain, roads and rail](map/limits-terrain-roads-rail.md) | what the terrain, rail, platform and road data cannot show |
| [Known data limitations: buildings, water and trees](map/limits-buildings-water-trees.md) | what the building, water, land cover, tree and name data cannot show |
| [Known data limitations: map edges and villages](map/limits-edges-villages.md) | what the parts' edges cut, villages out of traffic's reach, place names, the coast's data |
