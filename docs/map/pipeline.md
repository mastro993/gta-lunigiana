# Pipeline

A map is built in stages, each a program of its own (`PROGRAMS` in `src/tools/programs.ts`) that
`build-map.ts` runs with the flags [its memory](#the-builds-memory) needs:

| Stage | Program | What it leaves |
|---|---|---|
| the cut | `build-cut.ts` | the map cut into its tiles, its baked tables empty, in a folder (`cut-files.ts`) |
| the bakes | `bake-worker.ts`, several at once (`bake-pool.ts`) | each baked table |
| the overview | `paint-overview.ts`, beside the bakes | the full map's picture, from the cut's vectors ([The overview](files.md#the-overview)) |
| the files | `finish-map.ts` | the tables landed in the cut, every file stamped, gzipped and written |

The cut runs in four phases, each a function whose intermediates go out of scope when it returns,
so its peak is one phase's working set plus what that phase hands on:

| Phase | Module | Sections | Let go when it returns |
|---|---|---|---|
| sources | `build-sources.ts` | 1–4, and the districts (12) | the OSM, the surveys |
| terrain | `build-terrain.ts`, `build-grid.ts` | 5–8, the rail bed and the ground under the decks | the DTM, the profiles |
| world | `build-world.ts` | 9–12 | the clearance indexes the spawns and the graph's dead ends are checked against |
| cut | `assemble-map.ts`, `tile-map.ts`, `tile-vectors.ts` | the map put together, its land cover, the cut | the sources, the terrain and the world, once the map is put together, before the cut |

## Beside the cut

Three steps read what an early phase leaves and nothing reads their answer until much later, so each
runs beside the main process rather than in its turn, on a core of its own:

- **The uncarved grid** (`sample-grid.ts`) is sampled from the DTM by three threads, which read it in
  shared memory, from the moment it is loaded until the profiles are done. Threads, as a copy of the
  DTM each would not fit.
- **The catchments** (`drain-land.ts`) flood the uncarved grid while the walls, trees and spawns are
  made: the water's lines, which carry the areas, are asked for as the map is put together.
- **The trees** (`scatter-trees.ts`), a share of the tiles in each of three processes, while the
  walls are raised: a tile's scatter reads the sources, the platforms and the pinned canopy alone.

A program is started by `aside` or `programPath`, which take only those `PROGRAMS` names, since the
map's key ([One build a map](one-build-a-map.md#the-key)) covers their code and no other's:
`map-key.test.ts` fails on a build file that starts a process or a thread any other way.

## Collecting between phases

A phase that has gone out of scope is still garbage until V8 collects it, and with the heap's slow
growth that came after the next phase had begun to fill the resident set: `collect()` (`collect.ts`)
runs a full collection, V8's last-resort flavour, which also returns the pages it frees to the
system (after an ordinary one, a heap emptied of its objects still held them resident), at each
seam in `build-cut.ts` (after the sources, the profiles, the terrain
and the world), in `build-world.ts` (after the walls, the trees and the verges), before the DTM's
cells are filled, after the tile pass, and after each OSM file (`readOsms`) (build
standards: [docs/standards/map.md](../standards/map.md)).

## What each phase holds

The DTM is the one input two phases read (the sources take the water's widths from it), so
`build-cut.ts` hands it from one to the other in a function of its own (`sourcesAndProfiles`) that
returns with the terrain's profiles: a value a running function holds is never collected, and held
in the build's own function it stayed through the world phase and the cut. The terrain phase has two
steps (issue #19): `profileTerrain` does everything that reads
the DTM (the profiles, the lines and the water beyond the play area), and waits for the uncarved
grid, sampled into a file (`uncarvedGrid`), so the DTM goes before the tile pass;
then `finishTerrain` does the tile pass from the uncarved grid, the paths' heights on the finished
grid and the perched drop, in a function of its own too (`sourcesAndTerrain`), and hands the grid's
file to the catchments' process.
The DTM is the first thing read,
and `readSources` works out the report's terrain-source areas as it is, handing on the heights
alone, so the sources' codes (a byte a cell) go before the OSM extracts and the surveys fill the
heap; and the DTM holds its heights in decimetres in an `Int16Array`, read as `fround(dm / 10)`, bit
for bit the metres it held as a `Float32Array` before. `readTiles` reads the tile files into that
DTM one at a time (`assembleTiles` in `dtm-tiles.ts`), its box from the cells each file spans
(`tileGrid`), and a cell is held where its source is not NONE. Each row of the DTM holds only its
span, the cells from the
westernmost to the easternmost its tiles' files span in it (`spans`), and a cell past it reads the
span's nearest (`dtmHeight` clamps to it), which is the edge `drawEdgesOn` drew along the row when
the DTM was one mosaic over the box; a row holding no height reads the nearest that holds some
(`drawn`), as its copy did. `assembled` in `build-cut.ts` puts the map together in a function of its
own too, so the sources, the finished terrain and the world go before the cut. The finished grid is
held in decimetres (`DmGrid`
in `terrain.ts`): the tile pass works each tile's window in metres, rounds it to 0.1 m and writes it
into an `Int16Array`, which the ground under the decks, the phases after the terrain and the cut
read as `dm / 10`, the metres it was rounded to, bit for bit, and which the global file's heightmap
is, with no copy (a node rounded to −0 reads +0, as the game reads it). The trees are held as
`Int32Array` triples, (x, y) on whole metres and the tree's size, its height and crown in
decimetres packed in one integer (`TreeList` in `trees.ts`, `treeSize` in `src/sim/map/kinds.ts`),
which the cut hands the tile file as they are, in a part for each tile as the
scatter makes them (`scatterTrees`), and are never merged (the cut sends each tile the trees of
every part that fall in it, `mergeTrees`, and the clearance's trunk index is a point index on each
part).

## The output: the cut and the bakes

The output cuts the map into its tiles once ([Map files](files.md)), one at a time, each packed
with an empty hash as soon as it is cut and held gzipped at level 1, the file the cut's folder takes
as it is: its nodes from
the grid (whole decimetres, an `Int16Array`), its land cover rasterised for its cells alone
(`coverBlocks` in `raster.ts`, with the whole raster's arithmetic, so no raster of the whole map is
ever made; the areas are sorted and boxed once, and a tile fills only those whose box comes within a
cell of it), and its walls and trees in the whole map's order (sorted by tile
once). The walls' blocked cells are worked out tile by tile too: the slope test and the 3 × 3
majority filter of a tile's cells read one cell past it, from the grid, into one byte a cell over
the whole map, a bit per kind (walk, shore, drive and the drive's shore), each kind traced as one
(the loops in the order of their lowest crossing, each simplified
and split as it is traced, so only the loop at hand is held); the walls are held in 4 MB chunks of
`Float64Array` (`FloatList`, `src/tools/float-list.ts`: a pushed array keeps up to half its length
in spare room, and copying it into a typed array holds both). The cut also places the vectors: each
road line, river, barrier, building and area goes, whole, into every listed tile one of its
segments' boxes (a building's or an area's outer ring's box) comes within `HALO` (32 m) of, the tile
indices clamped to the list as a lookup's are (`vectorMembers` in `tile-vectors.ts`; [Map
files](files.md)). It throws where a road's carriageway or verge, or a river's bed, reaches past
the halo off its line, since a lookup at a point reads
that point's tile alone, and on a water piece of more than `WATER_VERTICES` (65,536) vertices, since
the rivers' sound keys a reach by its piece and vertex. The global file keeps the roads' attributes
and, for readers far from the player, copies of what the railway points at: each level crossing's
road line, each platform's rings and each station's building (`derived`).

### The bakes' registry

The bakes are one registry, one entry per bake (`lanes`, `parked`, `floors`, `bells`,
`farms`, `lamps`, `mouths`). `BAKES` in `src/tools/bake-landings.ts` names where each lands, a path into the
global map (`["derived", "mouths"]`; the parked bake lands both the spots and the Carabinieri's
cars, `spawns.parked` and `spawns.carabinieri`) or the tiles (the water's floors on the water
pieces, the farms and the lamps each in the tile that holds it, `Tile.farms` and `Tile.lamps`: the
cut places them by their point, a farm by its building's centre (`buildingCentre` in
`src/sim/map/building-centre.ts`: the mean of the outer ring's vertices, MAP-free so the cut can
place a farm before the map is loaded), with `slotAt` in `src/tools/placement.ts`), and what the provisional map holds there: an empty table, and the parked
spots as built with no level bits. `bake.ts` holds each one's run under the same name, and the types
fail a bake that lands or runs without the other. The landings live apart from the runs because the
runs load their owners, which decode `MAP`, and the cut must make the provisional map before
anything decodes it. `cut.global(bakes?)` writes the cut's own parts, then each landing in registry
order, its baked value or, missing, its empty one: first the top-level one (`lanes`), then
`derived`, the railway's copies first and then its landings (`bells`, `mouths`), which is the global
file's key order; a value written over a key keeps its place.

### The bake and the files' writing

The bakes run the game's own code on the cut (`src/tools/bakes/`, a module each, listed in
`src/tools/bake.ts`), in worker processes that each load the provisional map as the game loads its
map (`useDiskMap`) and keep 16 tiles decoded, dropping the first one read past that, as a host
drops tiles. A worker reads the whole map's roads, buildings, areas and water from the cut's folder,
which the game holds only near the player, for the tables that read them all: the farms (`bakeFarms`, given the
buildings as one layer with their indices), the lamps (`bakeLamps`, the roads and the areas), the water's floors
(`bedOf`, each piece) and the bells (`bellsOf` in `src/tools/bells.ts`: the tallest church or tower
of every district disc that has one, two discs of one name each ringing their own). The bakes whose
items each read the tiles round them work through the items in the order of their tiles (`byTile` in
`src/sim/map/kinds.ts`: south to north, then west to east), so a worker holds the tiles a run of
them reads, where the items' own order read each tile many times over: the lanes (`bakeLanes`) by
their traffic edges' midpoints, every model fitted to an edge in turn, the parked spots
(`bakeParked`) by the spots, the farms by their buildings' centres, and the lamps (`placeLamps`) by
the points tried along the lit roads and round the squares, each point's lamp worked out first and
then placed line by line. The lanes take longer than all the others together, and an edge is fitted on its own, so they
go out in runs of the edges (`fitRun`), and the network's parts and loops are worked out once all
are in. The pool (`bake-pool.ts`) hands each worker the next piece as it ends one.

Then `finish-map.ts` completes each tile's file with its water's baked floors, its farms and its
lamps (`completeTile`: its line written again, the sections the cut packed left as they are), takes
the hash over the global file and each tile, all unstamped, stamps each file (a
tile's JSON line rewritten with the hash), and gzips it and writes it, a few at a time on
libuv's threads (`writeGzipped`): the same bytes as one at a time. The global file, most of it text
and downloaded before the first frame, is gzipped at level 9. A tile is a run of short sections
whose values spread each in their own way, so it is gzipped at level 7 in blocks a quarter of zlib's
usual length (`memLevel` 6), each block with codes that fit it: smaller than at level 9 in the usual
blocks, for a fraction of the work.

## The terrain phase

The terrain phase works out the vectors first: the water's surfaces, the road and rail profiles,
whose writes into the grid are recorded in order as claims, and the water capped under the decks.
Then `build-grid.ts` builds the grid one listed 2 km tile at a time (`gridTiles` in `grid-tiles.ts`,
the region's tiles, south to north then west to east): on the window of the tile's 501 × 501 nodes,
cut to the grid, it averages the LiDAR, carves the lakes, the river polygons and the sea, raises
the piers' areas and the breakwaters over them (`firstCarving`), carves the beds under the water as
first settled (none through what it raised), writes the claims in their order (never on the
water), carves the river polygons and the beds again under the capped water outside the road cores
and the raised nodes, reads the terrain under
the water samples whose cells are the tile's own (for the perched check, section 8), rounds to
0.1 m and lays the rail bed. A window keeps the whole grid's lattice (`Grid.span` in `terrain.ts`):
positions, index ranges and clamps are worked out as on the whole grid, so its nodes are the same
doubles. Each of those stages writes a node from that node alone (its own value, position and owner,
and the vectors), so a window needs no halo. The perched check reads the 4 nodes of one cell, all in
the tile that owns the cell, and the walls' slope test, which reads 3 nodes around a cell, reads the
grid the tiles put together. A node two tiles share is worked out in both, and the pass fails the
build if the two differ. Each tile's window is copied from the uncarved grid `uncarvedGrid`
sampled into a file, which the pass reads a window at a time, rather than averaged
from the LiDAR during it, and the catchments' process then takes the grid whole and runs on it,
accumulating its areas in its buffer; the passes over the windows reuse one buffer for each (`windowBuffer`).
Once
every tile is written, the terrain is brought under the at-grade roads' carriageways
(`carriageway-lid.ts`) and the ground under the decks is lowered (`deck-ground.ts`), on the whole
grid ([Profiles: terrain under carriageways and decks](profiles-ground.md)):
a carriageway's triangle reads the nodes round it and where a deck stands clear of the ground is
read along it, both across the tiles' seams, so neither is a window's work. A water sample over a
cell the carriageways lowered reads its ground again after them, for the perched check.

## Tiles the parts leave out

A tile of the box the region's parts leave out (an L's notch, [Map files](files.md)) is never
worked, so the build reads no terrain there and needs none there ([Projection and play area](parts.md#projection-and-play-area)). A node only such tiles hold stays 0 in the
uncarved grid, as `joinTiles` leaves it in a map read whole, and the catchments take it for an
outlet (section 6); the place is fitted without it ([The global file](file-global.md)). In the
finished grid it then takes the listed node the game reads there (`extendEdges`: the nearest one in
the listed tiles round its own, as `nodeAt` in `src/sim/map/tiles.ts` and the coarse grid's `readAt`
read it), so what reads the grid past the play area's inner edge reads the edge extended, as the
grid's clamp gives past the bounds: the walls' slope test and majority filter beside the notch, a
building's floor and a road's height there, and a water sample on the notch's side, whose cell is
the one past it. Left at 0, the cliff down to it blocked the leg's cells along the notch's west
side.

## Indexes for pairings

Pairings that would grow with the square of the region are indexed: the level crossings, the
water's mouths and the catchments' inflows by node id, the chains' growth order (section 7) by the
node ids already set, a chain's bounds by the crossings of its own roads (`byRoad` in
`road-levels.ts`), the road–rail and line–water crossings gated by their boxes, the water lines a
road or a track crosses through a grid of the lines' boxes, the OSM
buildings tested against the surveys' mapped areas through a grid of the areas' boxes, the kerbside
spots' 9 m spacing against the spots taken in the 9 m squares round them, and the parapets'
openings and the walls under the decks read from indexes of the roads' segments that come near a
bridge alone (`nearBoxes` in `geometry.ts`: the 64 m squares the bridges' boxes cover; an index of
every road, built three times, took the build over 4 GB resident). The indexes of segments
(`segIndex`, with `staticSegs` and `staticPoints`: `src/tools/spatial-index.ts`) keep each segment's
ends and radius in a `Float64Array` and each bucket's segments in a chain of `Int32Array` entries,
and the walls under the decks read their fields from typed arrays a row of the lattice at a time
(`Field` in `deck-space.ts`), not from an object a segment, an array a bucket and a `Map` a node.
Each row of a field spans the columns within reach of the deck segments across it (`bandOf`), not
their boxes, which along a long diagonal deck grow with the square of its length.

## The build's memory

Every process of the build stays under 3 GB resident, the [scale
limit](../standards/map.md#scale-limits) every map change keeps: the cut's main process is the
largest, and prints its maximum resident set size as `peak`. The processes beside it hold under 2 GB
each, so the build fits CI's 16 GB runners whole. Every process runs with five settings, V8's four
in `FLAGS` (`programs.ts`): the first three for the resident set, each measured on a build over the
check, and the last two for the CPU of V8's collections, a full one of which marks every live
object, hundreds of times a cut:

- `--heap-growing-percent=30`: V8 lets the JS heap grow up to fourfold past what a full collection
  left before the next, so the stages' short-lived indexes and fields took the resident set far past
  the live heap.
- `MallocLargeCache=0`: on macOS with 32 GB of RAM or more, libmalloc keeps about the last 64 freed
  blocks of 1 MB or more resident (`MALLOC_LARGE (empty)` in `vmmap`), so a stage's resident memory
  at its end, and the peak, move with the GC's timing; with the cache off a freed block goes back at
  once and the resident set shows the live peak.
- `--max-semi-space-size=32`: V8's young generation, which otherwise grows past 100 MB, is held to
  about 66 MB.
- `--external-memory-accounted-in-global-limit`: V8 starts a full collection for every 64 MB of
  buffers made outside the JS heap (typed arrays, files gunzipped), however large the heap it has to
  mark; with it they count in the heap's own growth.
- `--no-parallel-scavenge`: the thread that fills the young generation collects it. Shared out
  between V8's helper threads a collection takes more CPU, and no less time while the build's other
  processes keep the cores busy.

A smaller growth or young generation lowers the peak and takes more CPU. The tests that bake again
give their workers the same flags (`runBakes`).

Garbage stays longer under these flags, so a large value done with must go by itself. Arrays used
one after another give their memory back at once (`release` in `collect.ts`, as `finish-map.ts` does
with the tiles it unpacks), and nothing is listed that can be read where it lies: a plain list of a
grid's heights, made only to check them, was once Cesena's peak.

To find where a peak comes from, sample the resident set every second through a build, read
`vmmap --summary` at a stage's end, and take a sampling heap profile that counts what was collected
(`HeapProfiler.startSampling` with `includeObjectsCollectedByMajorGC`): the gap between the live
heap and typed arrays and the resident set is freed blocks or heap growth, not data. Under memory
pressure from other work the system compresses the build's pages out of its resident set
(`vm_stat`'s compressions rise), so the peak memory footprint, which counts them, is the figure to
compare then. `Uint8Array.from` with a mapping function lists its source first, a JS array as long
as its source.

What still grows with the map's box: the uncarved grid, 8 bytes a node of `Float64Array`, which
waits in a file from the DTM's loading, when it is sampled, and is whole in memory only in the
catchments' process; the catchments' flow bytes, a byte a node (the D8 direction and the inflow count in a nibble each, the flood marking its
nodes in the same bytes before they count, a table of the nodes a water burned for the owner, and
the flood's heap, seeded only from nodes outside the listed tiles that border a listed one); the
tile pass's listed nodes, a byte a node, which the catchments read as bits; the finished grid, 2
bytes a node; the walls' blocked cells, a
byte a cell, and their trace, a bit a crossing; and the buckets of the spawns' clearance indexes
over the walls' and the trees' box. The DTM grows with the tiles' rows' spans. What grows with the
data and peaks at the spawns: the trees, 12 and 4 bytes each with their ids, which woods grow most,
held in a part for each tile, and the clearance indexes over them and the walls. The spawns'
clearance indexes are packed `Int32` buckets (`staticSegs`) and a trunk point index, one of each that the
walk and drive checks share (`wallIndex`; `staticPoints`, which `trunkIndex` in `src/tools/trunk-index.ts` makes, each
part's trees on their own, their TRUNK squares rounded on query as `wallsNear` does in the game),
with no copy of the walls.

Three cuts keep the grid and water stages down, each byte-identical to the build without it:

- `uncarvedGrid` writes each listed tile's window to a temporary file as it samples it
  (`double-file.ts`), so the DTM goes before the uncarved grid is ever in memory; the tile pass
  reads its windows from the file and the catchments take it whole. The file is unlinked as soon as
  it is open: its descriptor keeps it, the sampling threads and the catchments' process are handed
  the descriptor, and the system frees the disk space when the last holder closes it or ends, by a
  throw, Ctrl-C, `SIGTERM` or `SIGKILL`, so no build leaves a `gta-lunigiana-uncarved-<pid>.f64` in
  the OS's temporary directory.
- The catchments read the land the tiles hold as bits (`landBits`) and leave the nodes beside no
  listed node untouched, so those pages of the grid are never touched.
- The tile pass's input (the claims, the slabs, the rail bed) is let go once the pass has read it
  (`takeTile`).

With them the peak stands at the spawns and at the tiles' cut, part of each garbage waiting for a
full collection, so a part
that brings the build back near the check makes less garbage there, or lowers
`--heap-growing-percent` for some CPU. What is handed to
a promise under way is held until it settles, which the main process never lets it do while it
works: `uncarvedGrid` takes the DTM's shared heights alone, not the `Dem` with its sources' codes.

A plain JS array holds about 134 million entries, fewer than Lunigiana's grid has nodes, so
whatever reads the whole box's grid (the build, `terrain-seams.map-test.ts`)
holds it in typed arrays: a plain array throws `RangeError: Invalid array length`.

V8's serializer, which carries a stage's values to the next, gives every list of numbers back with
each number in a box of its own. `readValue` (`read-value.ts`) makes such a list one of plain
doubles, which takes half the memory and gives a full collection no boxes to mark.

## Small helpers

- `rects.ts`: `minus(p, q)`, the up to four rectangles left of a part's rectangle `p` once `q` is
  taken from it; `pick-sheets` cuts a part's own rectangles into disjoint ones with it (so a sheet's
  area is counted once), and `reach.ts` gives each survey archive the ground it applies on: the
  rectangles of the parts that list it less every earlier part's.
- `pick-diff.ts`: `diffList`, what `pick-sheets` and `pick-lidar` print before `--write` replaces a
  manifest's list: the names the picks add, those they drop and those whose place in the order
  moved ([Tools for parts and maps](tools.md)).
