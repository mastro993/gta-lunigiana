# Static map data and host state

## `MAP`

Static data is module content, not state. `MAP` (`src/sim/map/global.ts`, which
`src/sim/map/index.ts` re-exports with `graph`) is the map's global file, decoded once at load: the
roads' attributes, the rail, the graph, the railway, the aerialways (`MAP.lifts`, a key of the line
only where the map has any: on Lunigiana, Zum Zeri's), the tile list, the coarse grid and the
tables baked from the tiles' layers ([map.md](../map/files.md)), and no vector geometry. Its JSON
line holds all but the bulk arrays and tables, which follow it as packed sections of whole numbers:
the coarse grid's heights and cover, the graph's coordinates (in decimetres), edges and traffic and
walk sets, the lanes (indices into the line's table of their distinct values) and the parked
spots (decimetres, milliradians and flags: the parkable lane classes each spot stands level for, and
a truck's).
The farms and the lamps are in the tiles that hold them ([A tile](../map/file-tile.md)); the walk
edges' residents, the parked cars' rests and the farms' centres are in no file, as the game works
them out where it reads them. `decodeMap`
(`src/sim/map/format/global-file.ts`) hands them back as plain arrays and objects, every value the
double `JSON.parse` gave when they were on the line (up to format versions 5 and 6), the lanes
apart: they stay the indices the file holds, a `Uint8Array` per lane class (a `Uint16Array` past 256
distinct offsets) beside the table of offsets (`MAP.lanes`, `LaneTable` in
`src/sim/map/lane-table.ts`), since a double per lane takes eight bytes where an index takes one or
two. The line the game parses at load stays within the 8 MB issue #5 set
([map.md](../map/file-global.md)). The
dense layers (terrain, walls, trees, land cover) and the vectors (the roads' lines, the buildings,
the water, the areas and the barriers) live in 2 km tiles, and only the tiles round the player are
in memory (`src/sim/map/tiles.ts`, the vectors' lookups in `src/sim/map/vectors.ts`): the host
hands them over and lets them go ([Tile streaming](tile-streaming.md)); in Node a lookup reads a
missing tile from disk, and in the browser it throws "map tile i_j not loaded". Which tiles are in
memory is never observable: every lookup gives the same answer, in the same order, whichever tiles
are there and in whatever order they came (`tiles.test.ts`, `tiles.long-test.ts`, `vectors.test.ts`,
`ground.test.ts`, `tiles.map-test.ts`, `vectors.map-test.ts`, `seams.long-test.ts`), so a save
holds nothing of them and the tiles in memory are shared by every runtime. The edge lookups, the
per-model lane tables in `src/sim/route.ts` (read from the baked `MAP.lanes`, as indices into its
table of offsets, `offsetAt`) and the per-model rigs in `src/sim/chassis.ts` (`RIGS`: static wheel
loads, springs, inertias, steering lock, tipping threshold) are built once at load, and what a
lookup builds from a tile (its walls', trees' and buildings' broad phases, its road and river
buckets) the first time a query reaches it, dropped with the tile; none of it changes, so it is safe
to share between runtimes.
A rig under a handling off its real values (`rigFor`) is a pure function of the model and the
`Handling`, derived on first use and cached (the whole cache empties once it holds 16 rigs for
each model, 128 over the eight), so it is safe to share too. Its key, the knobs in menu order, is
kept per handling value read (a `WeakMap`): every car reads the one `Handling` each step, and
building the key for each was 5 % of a 3-minute joyride's CPU.
The railway's tables are too, built at load from `MAP.railway`: `LINES` (`src/sim/rail/lines.ts`:
each line as one polyline in arc length, run on past its terminals by its run-outs along the
map's track beyond them (`runOuts`, `src/sim/rail/run-on.ts`), straight past where that ends (a
line to a terminus, `terminus`, has none past that end), its speed limits, stations, tunnels and the track it runs on piece by piece, with a 32 m
`staticGrid` of its segments behind `linesNear`), `SHARED` (the same file: where each line runs on
another's pieces or run-out, mapping one line's s onto the other's, one stretch for as many pieces
in a row as they share), and `CROSSINGS`, `CROSSINGS_ON` and `APPROACHES`
(`src/sim/rail/crossings.ts`: each level crossing's box, built once, the lines crossing it at grade
with their s and strike-in, its stop lines and arms; per line the boxes it crosses, by s, which the
AI drivers, the crossings' demand and the traffic's busy boxes walk instead of every box; and the
traffic steps leading in, keyed by `stepKey`, each into the box it reaches first). Each box's road
line is the copy the build keeps beside the railway (`MAP.derived.crossings`), its width and class
the road's attributes in `MAP.roads`, so building them reads no tile: most boxes lie kilometres
from the start, where no tile need be in memory. The traffic edges
within 12 m of a line's track at grade, where no car turns round (`nearTrack` in
`src/sim/rail/roads.ts`), are a set built at load too. The
crossings' cycle and demand are pure functions in `src/sim/rail/barriers.ts`; boarding a train and
getting out (`src/sim/rail/boarding.ts`), the player's train's SCMT, buffer stops and trains
meeting (`src/sim/rail/collisions.ts`), what traffic does at them
(`src/sim/rail/roads.ts`), the trains as bodies and the level the world meets them on
(`src/sim/rail/bodies.ts`), the AI driver's look-out (`src/sim/rail/lookout.ts`) and what people
make of the railway (`src/sim/rail/senses.ts`) are pure functions of the trains, the crossings'
states and the map. The train models (`TRAINS` in
`src/sim/rail/models.ts`) decode no map, so the schema can import them.
The sky's tables (the national temperature normals, the odds' rows, the regimes' `REGIME_SPECS`)
are module content as well. The map's place (`place()`, `src/sim/sky/place.ts`: its origin, its
5th-percentile height and the way its ground falls) is per-load map content: the build fits it over
the heightmap of the map's listed tiles and writes it into the global file (`MAP.place`), and
`src/sim/map/global.ts` hands it over with `providePlace` once it decodes the map, as the host hands
the map file to `provideMap`; with no map loaded it is the reference site, the shipped map's place.
So the sky
modules the schema and the HUD import (`regimes`, `clock`, `calendar`, `astro`, `place`, `day`,
`climate`, `odds`, `plan`, `local`, `readout`) decode no map, and every Italian map gets its own sun
and climate (`sky/__tests__/mapfree.test.ts` asserts both); `sky/weather.ts` decodes it, for the
heights (the tiles' lowest and highest nodes, `MAP.tiles`) and the bounds.

## Baked and per-tile lookups

The tables a load would otherwise work out from the tiles' layers, which the game holds only near
the player, are baked into the map files by the game's own code at build time
([map.md](../map/file-global.md)): the lanes (`MAP.lanes`), the parked spots' level bits and the
Carabinieri's two cars' spots with their rests (`MAP.spawns.parked`, `MAP.spawns.carabinieri`; every
other rest is worked out where a car is parked, see below), the water's beds (`Water.floor`, in the
tiles with their water), the farms (`TileData.farms`) and the street lamps (`TileData.lamps`), each
in the tile that holds it with its index in the whole map's list, each by its owner module's code
(`src/tools/bake.ts` calls it, handing over the whole map's vectors joined from the tiles), and the
place. So are what readers far from the player need of the vectors (`MAP.derived`): each level
crossing's road line, each platform's rings and each station's building, which the railway and the
trains' look-out read anywhere; the bells the audio hears all over the map (`bellsOf` in
`src/tools/bells.ts`); and each road tunnel's mouth, where a portal or head wall stands or the mouth
is open (`mouths`, `bakeMouths` in `src/render/mouths/index.ts`). The table's types are in
`src/sim/map/derived.ts`. What the game can work out where it reads it, inside `STEP_REACH`, the map
keeps no table of: a parked car's rest, a walk edge's residents and a farm's centre ([ADR
0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)). Each bake is one entry of a
registry: its landing in the map and its empty value in `BAKES` (`src/tools/bake-landings.ts`), its
run under the same name in `bake.ts` ([map.md](../map/pipeline.md)).
`src/tools/__tests__/bake.map-test.ts` (and `cesena-bake.map-test.ts` for Cesena, in a process of
its own) runs every bake and the place fit again, checks the railway's copies against the whole
map's vectors, and fails while one is stale; `bake.test.ts` and `cesena-bake.test.ts` do the parked
spots, water beds and farms round Monzone and Cesena's start. The land cover is read from the tiles
(`coverAt` and `coverIndexAt` in `src/sim/map/cover.ts`: each tile holds its 500 × 500 cells,
rasterised for that tile at build time; `forestTypeAt` beside them reads the same cells' forest
types, which only the tiles over Liguria's woods hold), and `surfaceAt` (`src/sim/map/surface.ts`)
buckets each tile's roads in 32 m cells the first time a query reaches it.

### Static grids and the order they answer in

The lookups are compact static grids
(`staticGrid` in `src/sim/collide.ts`, item indices packed into one `Int32Array`, a bit per cell
for whether it holds any and the lists of those that do, the fill's scratch let go once filled),
the walls, trees
and buildings one per tile on the whole map's lattice (`src/sim/map/lattice.ts`). A grid counts its
cells from its items' lowest corner, but a lookup whose order the game draws on counts them from the
region's anchor (`ANCHOR` in `src/sim/map/index.ts`): the traffic and walk edges round a point
(`edgeIndex` in `src/sim/edges.ts`, which `Populate` picks from), the parked spots and the farms near
one. From the lowest corner, Sarzana's part, 10 km south-west, reordered the 64 traffic edges round
Monzone from the third on, so with the same draw `Populate` took another, every draw on the shared
`Rng` after it fell otherwise, and the seeded scenes round Monzone played out anew
(`route.test.ts`, `collide.test.ts`). Two lattices the game draws on still count from the lowest
corner of their items, which the build bakes in the map file, so a part that reaches farther south
or west moves them: the buildings' (`MAP.vectors.lattice.buildings`), in whose order a cat picks the
house it sits by (`buildingsNear` in `src/sim/population/farms.ts`: on a 150 m grid round Monzone,
43 of the 88 points with houses within 45 m have them in another order than on the map before
Sarzana's part), and the walls' (`MAP.walls.lattice`), so a body meets the walls round it in another
order and a collision at a corner may resolve otherwise. Counting either from the anchor moves every
seeded game once, on every map (the houses by their index alone turned the stuck car round in three
traffic scenes and let a cat into a road passage under a house in Gragnola), so the two are left to
be counted from it together. Every other lookup the sim reads in its grid's order only adds (the
residents round a point, whose sums come out the same in any order on 8,450 walk edges round
Monzone), ORs or keeps the least of what it finds, or, as `ownSide` does with the lines round a
walk, sorts it first:

### The lookups

- `wallsNear` (`src/sim/map/walls.ts`) indexes each tile's walls straight from its decoded flat
  arrays and its trees as points, building a tile's grids the first time a query reaches it, and
  makes each trunk's square (`pushTrunk` in `src/sim/map/kinds.ts`) only when a query reaches it. It
  walks the lattice's cells the box touches and takes each cell's items in the whole map's order
  across the tiles that hold some, so it answers exactly as one grid over the whole map did, the
  same walls in the same order ([map.md](../map/file-tile.md)): the physics pushes out of walls one by one
  and keeps the first of equal-time hits, so another order would move collisions at corners. It
  reuses its answer array and the segment objects in it until the next call of the same kind: copy
  the coordinates to keep them. Each wall it hands carries its level when it has one (a bridge's
  parapet stands at its deck's top, a bore wall at its tunnel's floor, a wall under a deck at the
  ground's level there,
  [map.md](../map/walls.md)), and the query
  answers every level: `wallsAlong` (`src/sim/body.ts`) keeps the walls a body meets standing at the
  level it is
  given (`meets`: a wall with no level, or one on one level with it, `onOneLevel`), every wall when
  it is given none, and takes the breached stretches out of the fences and hedges when it is given the
  `Breaches`, as every system that moves or looks for a body does; the lanes, the parked spots and the
  spawns read the map alone. Each wall also carries what it says (`flags`, `WALL`): `inSight` looks past
  a garden wall and a fence. The physics, the contacts and the trains' strikes give a car's wheels
  (`wheelsAt`), `carClear` the level it is asked at (a traffic spawn's road surface, a parked spot's
  settled wheels, a teleport's ground), and the baked lanes their road's surface where the edge
  passes nearest a parapet. Everyone on foot gives their `Footing`: the player's step
  (`PlayerFoot`), the pedestrians' and the animals' (`walkBy`, `walkDry`, a follower's way round a
  wall), the contacts' shoves, the trains' strikes, a witness's line of sight (`inSight`) and the
  vehicle in reach (`vehicleInReach`); the doors give the player's footing in the vehicle
  (`freeDoor`), a fleeing driver's and a wreck's the vehicle's wheels, and a train's exit the ground
  beside its cab. Only the people's and animals' spawn checks still meet every wall, which only
  keeps them a little further off one.
- `buildingsIn` (`src/sim/map/vectors.ts`: each tile's buildings in 64 m cells on the buildings'
  lattice, `MAP.vectors.lattice.buildings`, handing each building's index in the whole map's list,
  the building and its box) and `treesIn` (the trees as points, `src/sim/map/walls.ts`, handing each
  tree's position, size and id: its height and crown, `treeSize` in `src/sim/map/kinds.ts`) are broad phases that call back with candidates; callers run the
  exact test. A building lies whole in every tile round it, so `buildingsIn` reads every tile its
  cells reach and marks each building by its index: it answers in the whole map's order, each
  building once, as one broad phase over the whole map did. The sim (the residents, the farms, the
  spawns' indoor checks), the renderer (the sight lines) and the audio host (streets, wall
  materials, birds) share them. `buildingsInMemory` is the host's alone: it reads the buildings of
  the tiles in memory and passes over the rest, in no set order, for the sound paths' occlusion and
  the dogs ([audio.md](../audio.md)), whose answers do not depend on the order.
- `coarseHeightAt` and `coarseCoverAt` (`src/sim/map/coarse.ts`) read the global file's coarse grid
  (64 m) anywhere, for the hosts' reads far from the player (sound paths and their ground, the shadow
  fit, lightning); the sim never reads them.
- `edgeIndex` (`src/sim/edges.ts`, re-exported by `src/sim/route.ts`) answers nearest-edge and
  spawn-band lookups without scanning the whole graph. One grid stands over every edge
  (`everyEdge`), and each network is a view of it: `trafficIndex` and `walkIndex` (`view`, with
  `isTrafficEdge` and `isWalkEdge`, a byte per edge, as the test), pasture's roads out of a tunnel,
  and through `where` the `peopledIndex` and each lane class's `usableByClass`. A view gives the
  answers, in the order, of an index of its edges alone, which `route.test.ts` and
  `route.map-test.ts` check against `edgeIndex(edges)`. It reads each edge's chord and midpoint from
  the edge's two nodes (`graph.nodeX`, `graph.nodeY`) when asked, building nothing per edge
  (`distanceToEdge` goes through `distanceToSegment`). A view's `member` test is asked of every edge
  the grid visits, so it is cheap; a `where`'s `keep` may work something out, so it is asked last,
  of the edges in range only. A view asks the grid more edges than a grid of its own would
  ([Start-up](start-up.md) has what they save and cost).
- `waterAt` (`src/sim/water/rivers.ts`) finds the lake, sea piece or river polygon a point lies in
  (still water first), else the nearest reach of a river or stream within its bed in 32 m buckets,
  all from the tile holding the point (`placeAt`), each reach with its two vertices' bed, depth and
  speed per unit discharge (`channelOf` in `src/sim/water/channel.ts`, from each water's baked bed,
  `Water.floor`), built from the whole pieces and areas the tile holds the first time a query
  reaches it; in a river polygon, the nearest reach of its own waterways where they run in it, each
  cut at its edge (the cut puts them in every tile the polygon lies in). It reads only the polygon's
  edges in the point's band of y and the reaches near its 32 m square, gathered on first use
  ([water.md](../water/depth-current.md)). Of equally near reaches it
  keeps the first in (water piece, vertex) order, as one grid over the whole map did. `waterUnder`
  and `walkDry` read them the same way, and `waterIndex` builds these lookups over any water and
  areas: a test's, or the whole map's as the map checks' oracle. `initialRivers` keeps the rivers it
  has worked out for a start and seed (a pure function of them), and `petAt` the
  evapotranspiration's heat index per latitude.

## `groundZ` and the level rules

- `groundZ` (`src/sim/map/ground.ts`) is where every wheel, foot, sound source and drawn actor
  stands, in m a.s.l. Its rules are the ground model's (`src/sim/map/ground-model.ts`), which reads
  no map: `ground.ts` binds it once at load to the game's ground data (a cell's nodes in whole
  decimetres, the road buckets holding a point, a road's line near it, the platforms), and the
  tests bind it to whole data (`wholeGround`), so the game and the tests read one set of rules and
  the same data gives the same answer to the bit ([ADR 0003](../adr/0003-ground-model.md)). The map
  build binds it too (`src/tools/build-ground.ts`: the grid's nodes rounded to the decimetre the
  file ships, the shipped road lines, the laid platforms), for the ground under the decks, the walls
  there and the parapets, so a change to a rule reaches them at the next rebake. The ground is the
  terrain as its mesh is drawn (each 4 m cell split along its SW–NE
  diagonal), or a station platform's top where that is higher (`platformTop`, from
  `MAP.railway.platforms` and the rings `MAP.derived.platforms` keeps, so it reads no tile),
  at-grade roads `ROAD_LIFT` above their profile (blended where several overlap, so a junction's
  ground stays continuous where their profiles disagree; a road at grade meeting a deck's end or a
  road tunnel's end stops there, each segment of it that reaches past the end, under the deck inside
  the width of any deck segment and in the bore inside its walls, and keeps its rounded end beside
  them, as the track 173044034 does at its 78° joint with the bridge 697036175: `underCut`, so an
  approach's round end lifts no wheel in a bore to the hill's level, issue #265; where a road
  at grade goes on in line (a turn under 30°) from a narrower one, no third road at the joint, it
  reaches behind the joint no farther than the narrower one, `behind`, so a widening starts at its
  joint; in front of a tunnel's mouth or a deck's end a road at grade over the approach's last
  straight with no junction with it is another level, and a caller keeps the surface nearer its
  level, `approachUnder`; a road at grade leading off a deck or out of a tunnel holds a caller going
  up it, over their level and under a hill the grid did not cut it into, `leadsOff`, [Up off a deck
  or out of a tunnel](../gameplay/footing.md#on-decks-and-in-tunnels); all in `src/sim/map/ground-buckets.ts`, which builds the road segments the
  model reads),
  and bridge decks (a rail bridge's too, a gravel track's bridge over its ballast, from `MAP.rail`:
  `src/sim/map/rail-decks.ts`; any less than `ONE_LEVEL` under a platform's top stops at the
  platform's edge)
  and tunnels kept to the level nearest the caller's previous height (a wheel on a deck or in a
  building passage `ROAD_PAD` past its carriageway, in a road tunnel's bore out to `BORE_PAD`, 0.8
  m, past its bore walls, which stand `BORE_KERB`, 1 m, past its carriageway, so a car's side in
  the kerbs, or its body's corner past the circles that meet a bore wall, its roof's as it rolls,
  stands on the floor, not on the hill over it, issue #265 (`wheelReach`); past a mouth, where its
  walls end and no other road tunnel ends or runs on through (a building passage going on or not),
  none, so the approach keeps its own level up to the mouth (past both lines across the mouth,
  square to its end segment, where its drawn bore ends, and to the way in to its vertex 5 m or more
  off in a straight line, which a portal at the mouth faces, `chordIn`, out to that reach either
  side, `pastMouth`, on each of its segments within twice the floor's reach and `ONE_LEVEL` of the
  mouth, so no segment's round end reaches past it: past a 1.4 m first segment the next one's did, a
  step over Cesena's 161037266's approach; dropped instead, the round ends at the bend of
  Lunigiana's 4 m path tunnel 1326730181, near both its mouths, left the outside of the bend no
  floor; past the end segment's line alone, a car 0.24 m inside the portal past a 0.9 m end segment
  turning 37° stood 2 m under the floor, Cesena's path tunnel 305071288, and past the chord's alone,
  where no portal stands, the hill stood up to 4.2 m over the floor inside the drawn bore,
  Lunigiana's path tunnel 1311831121; where only a building passage goes on, the floor's round end
  reached 2.5 m on into the hill beside the passage, Cesena's 1564622924); with `verges`, a deck or
  a tunnel reaching out to its walkers' verges alongside it (a road tunnel out to its floor's reach
  at least, round its ends too, so a walker inside its walls stands on its floor: cut to the
  carriageway's half past each segment's end, the outside of a bend held no one on foot, who stood
  9.4 m up on the hill round Cesena's path tunnel 615269461), and else past its ends no farther
  along it
  than a wheel's reach, so the verges at a span's end hold no walker on its level over the next
  span rising from there; where several are within `ON_DECK` of that height, a fork or the joint of
  two spans, they blend, each weighted by the square of how far inside its reach the point lies, as
  a share of that reach, and by how much nearer than `ON_DECK` it stands; with none, a caller inside
  a road tunnel's walls (`wallsOf`) less than `ONE_LEVEL` over its floor, where no road at grade is,
  stands on the floor: the hill the bore is dug through is no ground in it, where at a shallow end
  it lies lower than that, the portal's throat, as a car's wheel thrown up 0.9 m off the SR445's
  approach found it, issue #265 (a way over a tunnel stands more than `ONE_LEVEL` over its floor,
  `levels.map-test.ts`);
  `atGrade` keeps the hill there). `footZ` is where someone
  on foot stands: given their previous height, the ground nearest it with the decks out to their
  verges (what `FindFooting` keeps in `Footing`, through `settleFooting`, and where getting out of a
  train steps down, nearest the rail head); with none to go by, on a road bridge's deck or in a road
  tunnel within its reach to its verges, else the highest ground. The platforms are bucketed in 16 m
  cells at load; the road
  segments go into 16 m buckets on the origin's lattice, built from a tile's roads the first time a
  query reaches it and dropped with it, and each bucket is read from the tile holding its middle, so
  a pad across a seam reads each bucket from its own tile and the answers are the whole map's to the
  bit, junction blends included (`ground-slice-N.map-test.ts`); the model builds the buckets, by
  road then vertex, the order the blend sums in. `groundZ`, `footZ`, `drawnZ`, `atGrade`,
  `deckNear` and `surfaceAt` read the tile under the point (a box, each bucket's), which the host
  keeps in memory round the player. `roadLevel(road, x, y)`, a road's level where a vehicle or
  walker on it stands, reads the road's line from the tile under the point, so it
  answers within `HALO` (32 m) of the road and is undefined farther off, where nothing stands on it:
  a spawn or a first footing there settles at grade. The renderer converts it to render y
  (`src/render/ground.ts`).

## The population's tables

The population's tables are static data too, pure functions of the map shared by every runtime: the
residents within 60 m of each walk edge and the walk edges people live along (`residentsAlong`,
`peopledIndex` in `src/sim/population/density.ts`), each edge's sum **worked out when read** on its
first use from the buildings of the tiles round it and kept in a memo per edge (no map file holds
them: `worked-out.test.ts` checks the sum, and `bake.map-test.ts` the farms' `rural` bit, which
reads the same sums); a parked car's rest is worked out the same way where the car is parked
(`restOn` in `src/sim/parking.ts`, called by `asParked`); the farms, each in the tile that holds its
building's centre, in a 64 m grid of the region's anchor per tile (`farmsNear` in
`src/sim/population/farms.ts`), made on first use from the tile's farms (`TileData.farms`: each
one's building and flags) and their buildings' centres (`buildingCentre`), read cell by cell over
the tiles its box reaches and answered in the whole map's order, as one grid over the whole list did
(`farm-order.ts`: a map check for every farm, a test round Monzone station); and the residents ahead
of each way out of a junction (`nextWalkEdge` in `src/sim/route.ts`), cached as walkers first reach
it. What reads the buildings round a point reads them from the tiles through `buildingsIn`, in the
whole map's order: `residentsNear` works each home's residents out from its record (`residentsOf`,
in float32, and its centre, `buildingCentre`), and the farms' ground checks (`indoors`,
`buildingsNear`, which returns the buildings themselves, ruins left out, and `pasture`'s wall check)
do the same; a farm's own building is read at its centre (`farmBuilding`, through `buildingAt`). A
sum of residents depends only on which homes it counts, so its bits never depend on which tiles are
in memory (`density.test.ts`, `density.map-test.ts`).

## Host state

Host state stays in the host: which map tiles are in memory and the tile stream's downloads
(`src/stream.ts`), the camera, the render clock, the three.js scene and nodes, the streamed world's
chunks and the pieces and trees of its tiles, the minimap's tile canvases, the full map's overviews
while it is open, the tyre marks and smoke, the wrecks' smoke and flames, the level crossings' arms and lights (set every frame from the saved `LevelCrossings`), the
sky host (its lights, the eased exposure and lamps, the clouds' drift and the shared sky uniforms,
worked out again from the saved clock and weather every frame, and the shadow box's held size and
its wait to shrink, `holdBox`, which a fresh host starts on the view's own step, so a loaded save
needs nothing), the
tile worker and the tiles it is decoding (`src/tile-decoder.ts`; the worker itself keeps nothing
between two tiles), the
HUD's DOM, the player's handling (a preset's name or the knobs set by hand, kept in `localStorage`
by `src/hud/handling.ts`), the player's graphics choice (a preset's name or the switches, kept in
`localStorage` by `src/hud/graphics.ts`) and the blob shadows it shows, the combat subtitle choice
(kept in `localStorage` by `src/hud/combat-captions.ts`), the mark a failed start leaves
in `localStorage` until one succeeds (`src/cache/drop.ts`, [Repeat visits](repeat-visits.md)), the dev
sky store (nothing stored), and the audio context, live voices
and the director's memory of each sound source, thunders on their way included (pruned as sources
go; see [audio.md](../audio/data-flow.md#where-state-lives)).
