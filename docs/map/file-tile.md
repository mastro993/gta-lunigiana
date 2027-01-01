# A tile

A tile's JSON line (`TileJson` in `src/sim/map/format/tile-file.ts`) is `{ version, hash, i, j,
walls, freeWalls, trees, forest, farms, lamps, coordinates, vectors }`: the counts of its
walls, of its free walls ([The walls along the edges](#the-walls-along-the-edges)), of its trees,
forest-type cells, farms and lamps and of the integers its coordinates section holds, and the vectors round it (`TileVectors`, [What goes in which
tile](#what-goes-in-which-tile)), each xy array (a road's, a river's or a barrier's `pts`, a
building's `outer` and each of its `holes`, each of an area's `rings`) replaced by its vertex count,
its coordinates in the first section. Each layer of the vectors is `{ ids, items }`: each feature's
index in the whole map's list, ascending, and the feature, whole:

| Layer | Each feature |
|---|---|
| `roads` | the road's line (`RoadLine`): `pts` and `z` (surface elevation per vertex); its attributes are `MAP.roads[id]` |
| `buildings` | `id` (OSM id, or negative for a survey's: `survey-ids.ts`, [Features: buildings](features-buildings.md#ids)), `type` (one of `BUILDING_TYPES`, `src/sim/map/building-types.ts`), `name?`, `sign?` (one of `SIGNS`), `disused?`, `shared?` (the edges of `outer` another building stands against, edge k from vertex k to the next), `front?` (the edge its door is on), `annexOf?` (the id of the house it is part of), `h` (wall height above `z0`), `z0` (lowest ground under the footprint: the grid at its rings' vertices, as it stood before the paths' approaches, [Approaches to decks and bores](profiles-paths.md#approaches-to-decks-and-bores)), `outer`, `holes?` |
| `water` | `id`, `kind` (`river` or `stream`), `name?`, `w` (the water's width), `bed` (the gravel bed's half-width), `depth` (the bed is carved `depth`/2 under `z`), `pts`, `z` (the built water surface per vertex), `area` (the catchment upstream of each vertex, km²), `span?` (the flow width per vertex, m, where a river polygon draws the water wider than `w`: [The flow width of a river polygon's waterways](water-areas.md#the-flow-width-of-a-river-polygons-waterways); none when no vertex is wider), `floor` (baked: the bed under the centreline per vertex, m a.s.l.) |
| `areas` | `kind` (one of `AREA_KINDS`), `name?`, `rings` (outer first, then holes), a water area's still `level?` (m) or its river's `waters?` (indices into the whole map's water; [Water areas](water-areas.md#water-areas)), whose pieces lie in every tile the area does; the platforms (`platform`) and walkways (`paved`) are the whole map's last |
| `barriers` | `kind` (`wall`, `fence`, `hedge`, `guard_rail`, `cliff`, `breakwater`, `city_wall`), `height?` (m: a city wall's, and an enclosure's where OSM tags it), `pts` |

## The sections

Its sections follow the newline in file order:

| Section | Integers | Bytes | Stride |
|---|---|---|---|
| coordinates | every xy array of the vectors, layer by layer (roads, buildings, water, areas, barriers), feature by feature, a building's outer ring before its holes: each vertex (x, y) in decimetres from a point 100 m south-west of the tile's corner | 4 | 2: the previous x or y |
| heightmap | 501 × 501 nodes, decimetres (int16), each row delta-coded from its first node | 2 | 501: the node to the south |
| wall steps | each wall's step along the tile's edges from the wall before, or −1 for a free wall ([The walls along the edges](#the-walls-along-the-edges)); `placeWalls` gives the walls | 4 | none |
| walls | each free wall's (ax, ay, bx, by), decimetres from the same point (the outline walls stick out of their tile) | 2 | 2: the previous x or y |
| wall ids | each wall's index in the whole map's list | 4 | 1 |
| wall flags | each wall's byte (`WALL` in `src/sim/map/wall-list.ts`), a bit for each thing it says: 1 it stops people, 2 it stops vehicles, 4 it is the water's edge, 8 people see over it, 16 it is a fence, 32 a hedge | 1 | 1 |
| wall levels | each wall's level (a bridge's parapet's, its deck's top; a bore wall's, its tunnel's floor; a wall under a deck's, the ground's there: [Collision walls](walls.md)), decimetres a.s.l., or −32768 (`NO_LEVEL`) for a wall that stands at every level | 4 | 1 |
| trees | four runs of a value per tree ([The trees' guesses](#the-trees-guesses)): its x and its y offsets from its guess, whole metres (trees stand on whole metres); its height less the tree's before; its crown's offset from its guess (dm each). `placeTrees` decodes them to each tree's x, y and size (height × 128 + crown, dm: `treeSize`) | 4 | none |
| tree ids | each tree's id (its cell's number, [Trees](graph-trees-spawns.md#trees-spawns-districts); its look's seed), ascending | 4 | 1 |
| cover | 500 × 500 cells, the land-cover index | 1 | 500: the cell to the south |
| forest types | the same cells' forest type (`FOREST_TYPES` in `src/sim/map/forest-types.ts`: 0 for none, else its place in the list + 1); no cells in a tile where none is mapped, most of them | 1 | 500: the cell to the south |
| farm buildings | each farm's building, its index in the whole map's list of buildings (ascending, and with it the farm's index in the whole map's list) | 4 | 1 |
| farm flags | per farm, 1 where it is rural, 2 where pigs are kept by it | 1 | none |
| lamp ids | each lamp's index in the whole map's list of lamps, ascending | 4 | 1 |
| lamp kinds | per lamp, 0 for `wall`, 1 for `pole` | 1 | none |
| lamps | every lamp's x, then every one's y, z, nx and ny (m, m a.s.l.), as int32 words | 4 | none |

## Coordinates and numbers that are no whole unit

The coordinates come first (format version 7 moved them off the line), so a reader of the vectors
alone decodes the line and that one section (`decodeTileVectors`, through `decodeHead` in
`sections.ts`; the full map's detail reads a tile so, [The detail over the overview](../architecture/hud-map.md#the-detail-over-the-overview)).
The build packs a tile twice: the cut packs its dense layers with no vectors, and `tilesOf`
(`src/tools/tile-vectors.ts`) packs it again whole with them, as its walls are steps along their
edges; stamping the build hash rewrites the line alone (`relined`). Every vector coordinate the build writes is a whole number of
decimetres (`pts`, rings and the water's alike), so each decodes as the double JSON gave, and the
build throws on one that is not. They take 4 bytes, from the same point as the walls: a feature lies
whole in every tile it comes near, so a forest's rings reach kilometres past it. The lamps' numbers
are doubles that are no whole number of a unit (a farm is its building's index, an int32, and a
flags byte), so they travel as their two int32 words (`toWords`, `fromWords` in `baked-tables.ts`),
big-endian, every value's high word and then every value's low word, so like bytes sit together,
with no stride, which would overflow across a change of sign; −0 is written as 0, as JSON wrote it.
As text the coordinates were most of each line, and Sarzana's densest tile, −7_−3 in the old town,
would have broken the 0.7 MB scale check (issue #20).

## The walls along the edges

A wall that is a whole edge of a building or a barrier the tile holds is stored as its place among
those edges, not as coordinates (format version 18; `src/sim/map/format/wall-edges.ts`). The tile's
edges are numbered in the order of its vectors: each building's outer ring and then its holes, edge
k from vertex k to the next and the last back to the first, then each barrier's segments. A wall's
step is its edge's number less the one after the edge of the last wall that lay on one, and the
build lists the walls in the same order, so nearly every step is 0 and gzips to nothing. A wall on
no edge is free: its step is −1, which would be the edge of the wall before again, and its
coordinates are stored, in the walls' section. So are a cliff's, the water's and the outline's walls,
a bridge's parapets, and the pieces of an edge that a road opens or that is longer than 16 m.

Any wall decodes exactly: one that is an edge to the decimetre takes the edge's coordinates, and any
other is free. In a town most walls are edges, and stored as coordinates they took as much of its
tile as the heights and the trees together. The order of the edges is the format's: a change to it
changes what every tile decodes to, so it is a format change, while a change to the walls' own order
only makes the steps larger, which `wall-edges.test.ts` fails on the start tiles.

## The trees' guesses

The trees travel as their offsets from their guesses (format version 10, issue #198;
`src/sim/map/format/tree-guess.ts`): a tree's guess is the place its id alone gives, as the
scatter numbers and places trees ([Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts)):
a lattice cell's or an olive cell's jittered point, or a 4 m cell's south-west pixel's centre.
Guesses count from 0, not from the region's anchor, which no tile holds, so every lattice tree and
olive stores the anchor's x and y, the same two numbers through the region, which gzip to almost
nothing; a tree in a 4 m cell stores its pixel. A lattice tree's crown has a guess too (format
version 11, issue #145): half the way to the nearest of the eight lattice points round its own,
`CROWN_RADII` least to most, which is its crown in a closed wood, since the scatter caps a crown at
half the way to the nearest tree. A tree's height has no guess, the canopy gives it, so each tree
stores its height less the tree's before, which a wood's even canopy keeps small. The x's, the y's,
the heights and the crowns are each a run of their own, so gzip meets each run's repeats in a row.
Any tree decodes exactly wherever it stands: the guess only makes its numbers small. Stored as
themselves, each from the tree before, the trees gzipped to as much as a tile's
heightmap, and the canopy's trees (issue #143) took the bytes before the first frame past the
5.0 MB they were then held to ([Start-up budgets](../architecture/start-up-budgets.md)). The guess is the format's own copy of
the scatter's rule: a change to it changes what every tile decodes to, so it is a format change,
while a change to the scatter only makes its trees' offsets larger, which `tree-guess.test.ts`
fails on the start tiles.

## The farms and the lamps

The farms and the lamps come last (format version 8), the only sections the bakes complete: the cut
packs the dense layers first, with none, and the tile is packed again with them, and with its
vectors, once the bakes have run.

## How a section is packed

Each section holds n integers as the zigzag-coded difference (0, −1, 1, −2... stored as 0, 1, 2,
3...) from the value `stride` places back, split into byte planes: the low byte of every value, then
the next byte of every value. Neighbours differ little and like bytes sit together, which is what
gzip compresses best. One layout per kind of file lists its sections in file order, each with its
width, stride, count (read from the line) and transform both ways, and both directions walk it
(`src/sim/map/format/`: `sections.ts`, `global-file.ts`, `tile-file.ts`, and `baked-tables.ts`,
which gives the parked spots', the farms' and the lamps' fields their places in the files'
sections), so the encoder and the decoder cannot disagree on where a section lies. `encodeMap` and
`encodeTile` encode (the build throws if a value does not fit, or if two sections that share a
count, a wall's step and its id, disagree on it), `decodeMap` and `decodeTile` decode (they throw
on a file that goes on past its sections, and every decoder, `decodeTileVectors` too, on one cut
short of the sections it reads, rather than read the bytes past its end as 0). The tables here and
the layouts are the two places a section's facts are written: a change to one is a change to the
other. Decoding is exact: the same numbers a one-decimal JSON array would give.

## What goes in which tile

- **Terrain**: node (c, r) of tile (i, j) is the lattice's node (500i + c − x0/4, 500j + r − y0/4),
  clamped to the lattice, so a tile's border rows and columns are its neighbours' too, and past the
  bounds a tile repeats the edge. The lookups keep the lattice's arithmetic and only read the node from
  its tile, so `heightAt`, `terrainZ` and `groundZ` give the same doubles as the whole heightmap did.
- **Walls**: each segment lives in the tile of its midpoint, clamped to the box of the listed tiles
  (Cesena's outline walls lie on a seam), or, where that tile is not listed, in the listed tile round
  it nearest the midpoint. A tile's walls keep the whole map's order and carry their index in it,
  their flags and their level. There is one list, whatever a wall stops: a house's wall, which stops
  people and vehicles, lies in it once and says both (format version 17; a list for each kind held
  it twice, and took the densest tile past what it could hold with the garden walls). Most walls
  have no level and stop the same, so the flags and the levels gzip to little.
- **Trees**: each in the tile of its point, the same way (the scatter already made it there), with
  its id.
- **Cover**: the 500 × 500 cells of the whole map's raster that fall in the tile (`coverBlocks` in
  `src/sim/map/raster.ts`, rasterised at build time for the tile's cells alone, the same cells a
  raster of the whole map gives there); cells past the bounds are 0 and never read. The **forest
  types** are the same cells' (`forestBlocks` in `src/tools/forest-types.ts`): the type Liguria maps
  at the cell's centre ([The woods' types in
  Liguria](sources-land-cover.md#the-woods-types-in-liguria)), 0 where it maps none.
- **Farms** (`TileData.farms`): each in the tile that holds its building's centre (`buildingCentre`:
  the mean of its outer ring's vertices), which also holds the building (a tile holds every building
  whose box comes within `HALO` of its square), the same way as the trees: in an unlisted tile, in
  the listed tile round it nearest the centre. A farm's order key is its building's index, which
  ascends with the farm's index in the whole map's list, so the tiles carry no farm id of their own,
  and the centre is not stored: `farmsNear` works it out from the building when the tile's farms are
  first read.
- **Lamps** (`TileData.lamps`): each in the tile that holds its point, as the trees lie, with its
  index in the whole map's list of lamps, which the pieces' draw order and the night lights' pool
  keep.
- **Vectors**: every road's line, river, barrier, building and area with a segment's box (a
  building's or an area's outer ring's box) within `HALO` (32 m, `src/sim/map/kinds.ts`) of the
  tile's square, whole, with its index in the whole map's list, in that order (`TileVectors` in
  `src/sim/map/format/tile-file.ts`, cut by `tile-vectors.ts`). All features extend by `HALO`,
  except water segments, which extend by the greatest of `HALO`, their bed reach and half their
  water width, so tile lookups can find the full reach. The tile indices are clamped to the box of
  the listed tiles, so an edge tile holds what lies past the bounds by it too, and a feature
  near an unlisted tile goes to all the listed tiles round it (`tilesRound`). A feature thus lies in
  every tile it comes near: most roads and buildings lie in one tile, a building by a tile corner in
  4, a big forest area in dozens, and a water piece of a river polygon's in every tile the polygon
  lies in. The halo is more
  than any carriageway, walkers' verge or river bed reaches off its line (13 m, the Aulella's bed;
  the build throws past it), so a lookup at a point reads the point's tile alone (`placeAt` in
  `src/sim/map/tiles.ts`), and more than the minimap's margin round a tile (23.3 m), so a tile's
  canvas paints from that tile alone.

## Lookups over the tiles

`wallsNear` and `treesIn` answer exactly as the one broad phase over the whole map did, the same
items in the same order: each kind keeps its 16 m lattice (`walls.lattice`: the lowest corner of any
of its walls; the trees', 1 m north-east of the region's tree anchor, fixed so that a query's trunks
keep their order as parts are added, `treeCorner` in `src/tools/trees.ts`), each tile grids its
items on that lattice, and a query walks the cells the box touches south to north, west to east,
taking each cell's items in the whole map's order (by id) across the tiles that hold some
(`src/sim/map/lattice.ts`). It reads every tile those cells reach, `walls.reach` further for
walls. The order matters: the physics pushes out of walls one by one and keeps the first of
equal-time hits, so another order would move collisions at corners (map.map-test.ts drives a car
from the road into building −284056254855693, 23D28's `AED` record 141, at (28.7, 1145.7), 29 m east
of the x = 0 seam: with 3 of 5 wall orders tried it got inside). The buildings' broad phase answers
the same way, on 64 m cells of the buildings' lattice (`vectors.lattice.buildings`, the lowest
corner of any building's box): each tile grids its buildings on it when first queried, and a query
hands each building once, though the tiles round a seam all hold it, in the whole map's order (by
index).

## What the game reads

Profiled roads and rail carry extra points where the elevation bends between OSM vertices (dips
under the rail, crests). Graph edges run a → b in the OSM way direction, so a `oneway` road may
only be driven from a to b. Game code reads the map through `src/sim/map/index.ts`: `MAP`,
`graph`, `heightAt`, `wallsNear`, `treesIn` (which hands each tree's position, size and id),
`districtAt` and `roadClassOf`. It reads the vectors through
`src/sim/map/vectors.ts` and `tiles.ts`, every answer the whole map's whatever is in memory:

- `buildingsIn(minX, minY, maxX, maxY, visit)`, the broad phase the sim and the hosts share, calls
  `visit(index, building, box)` with every building whose outer ring's box may overlap the query
  box, in the whole map's order, reading every tile its cells reach;
- `placeAt(x, y)` gives the vectors a lookup at a point reads: its tile's (in an unlisted tile, the
  listed tiles round it, merged), which hold every feature within `HALO` of the point;
- `roadLineAt(road, x, y)` and `buildingAt(i, x, y)` read one road's line or one building, by its
  index, where a lookup at the point reads: undefined, or a throw for a building, where it lies
  farther than `HALO` from the point's tile, so a point within `HALO` of it always finds it (a
  farm's building is read at its baked centre).

Three are for the hosts alone, since what they give depends on the tiles in memory:
`buildingsInMemory` visits the buildings of the tiles in memory, in no set order, and passes over
the rest without reading them (a far sound path's occlusion, the dogs' barking); `tileVectors(key)`
hands a tile's vectors to the renderer as the tile comes in; and `residentTile(key)` gives a tile
only while it is in memory, never reading it (the minimap paints a tile's canvas from it). The
ground lookups in `src/sim/map/ground.ts` (`groundZ`, `footZ`, `deckNear`, `drawnZ`, `atGrade`,
`roadLevel`) read the road lines in 16 m buckets on the origin (`src/sim/map/buckets.ts`), each
bucket from the place holding its centre; `surfaceAt` (`surface.ts`) and the rivers' reaches
(`src/sim/water/rivers.ts`) read theirs in 32 m buckets at the point's place. A place's buckets are
built on its first use and dropped with its tile, and list the same items in the same order as one
set over the whole map, so the answers are the whole map's to the bit. `roadLevel(road, x, y)` takes
the road's index and answers within `HALO` of it, undefined farther off, where nothing stands on it.
`platformTop` in `src/sim/map/ground.ts` gives a platform's top at a point (its axis's nearest
point) from the global file (`railway.platforms` and `derived.platforms`), so it reads no tile, and
`groundZ` stands people on it (or on the terrain, where that is higher). `inPlay(x, y, margin)` and
`outlineDistance` test a point against the play area (`MAP.outline`, through
`src/sim/map/outline.ts`, which the build shares): the teleport (`SetPlayer`), the bolts, the herds
and the tunnels' mouths (one 0.5 m off the outline is an open end, not a portal) read it. `coverAt`
(`src/sim/map/cover.ts`) reads the land cover from the tiles, `forestTypeAt` the forest type (none
in a tile that holds no cells of them), and `coarseHeightAt` and `coarseCoverAt`
(`src/sim/map/coarse.ts`) read the coarse grid. A lookup in a listed tile that is not in memory
throws "map tile i_j not loaded" in the browser; the host makes sure that never happens ([Tile
streaming](../architecture/tile-streaming.md)). The game never reads the files itself.
