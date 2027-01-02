# Checks: map tests

Every `*.map-test.ts` in `src` (`pnpm test:map`): the map checks, each over
every tile, chunk or feature of a layer of the shipped maps, so their cost grows with the map;
where one guards code rather than data, `pnpm test` keeps it over the tiles or features round
Monzone station. `pnpm test:map` runs half as many files at once as the machine has cores
(`--test-concurrency`, `os.availableParallelism()` halved, 7 on a 14-core Mac), not `node
--test`'s one fewer than the cores: its files are long and each loads the whole map, so all the
cores but one held the machine for its whole run, from every worktree running it. Over its 313
tests on the 14-core Apple-silicon Mac (10 performance and 4 efficiency cores, 2026-12-18), 13 at
once (within a `pnpm check`) took about 550 s of wall clock and 5,400 s of CPU on 12–13 cores; 7
at once 628 s and 4,711 s on 7.5; 4 at once 939 s and 4,452 s on 4.7. Fewer at once spend less CPU
on the same tests, and half the cores keeps the wall clock within 15% of all but one. The largest
files peak at 7.6 GB (`tiles.map-test.ts`) and 5.9 (`rail.map-test.ts`, `map.map-test.ts`), and four
at once at 16 GB summed (2027-01-01). CI runs these files
and the long ones in five shards of its own, two at once, as three files of 5.5 GB each took down
its 16 GB runners. A file's worker processes count too: the bake's check runs two (`bakes.ts`), 2.5
GB with its own.

The runner starts each file's process with `--external-memory-accounted-in-global-limit`, as the
build does its own ([The build's memory](../map/pipeline.md#the-builds-memory)), since these files
unpack tiles by the hundred: with it `tiles.map-test.ts` takes 38 CPU-s, not 73, `map.map-test.ts`
94, not 120, and a slice of the chunks' tiles 43, not 52, at a peak up to 0.6 GB higher (2027-01-01,
a Ryzen 7 9800X3D).

The suffix is not `*.map.test.ts` because `node --test` cannot leave files out of
a glob, and that name matches `*.test.ts`. They sit in `__tests__` beside the tests (the lint rule in [Checks and CI](checks.md)), and their shared checks in helper modules there (`route-checks.ts`, `trunk-corners.ts`,
`verges.ts`, `chunk-tile-checks.ts`, `chunk-tile-spots.ts`, `chunk-trees.ts`, `chunk-cut.ts`,
`slices.ts`, `rail-checks.ts`, `railing-checks.ts`, `station-checks.ts`, `railway-checks.ts`, `rail-bed.ts`,
`bridges.ts`, `lamp-checks.ts`, `tile-paint.ts`, `track-checks.ts`, `bakes.ts`, `decks.ts`,
`parapets.ts`, `bore-walls.ts`, `under-decks.ts`, `overpass-checks.ts`, `ground-checks.ts`,
`ground-slices.ts`, `ground-oracle.ts`, `ground-scenes.ts`, `vectors-near.ts`,
`road-oracle.ts`, `shadow-turns.ts`, `joint-checks.ts`, `carriageway-depth.ts`). A few name the
failures Sarzana's part left after three rounds of fixes, which the user chose to list as known
limits (issue #20, [Sarzana's part keeps the failures three rounds of fixes left,
listed](../map/limits-accepted.md#sarzanas-part-keeps-the-failures-three-rounds-of-fixes-left-listed)),
each by its OSM ids: the check fails on any other failure and on a listed one that passes, so a fix
drops it from the list. They are, in `src/sim/map/__tests__`, `levels.map-test.ts`'s six crossings;
and in `src/sim/__tests__`, `water.map-test.ts`'s flooded verge of the service bridge 205066208 over
the canal by the Magra's mouth (issue #21) and of the estuary's boardwalks 203887802 and 203887804
(issue #26, accepted by the user on 2026-12-11):

## The built map's invariants and lookups

- `src/sim/map/__tests__/map.map-test.ts`, `profiles.map-test.ts` (class grades, deck and
  underpass clearances, no perched water; its helpers with `map.map-test.ts`'s are in
  `map-checks.ts`), `water.map-test.ts`, `rail.map-test.ts`,
  `railway.map-test.ts`, `clearance.map-test.ts`, `levels.map-test.ts`, `carriageways.map-test.ts`
  (every region's motorways within their grade) and `approaches.map-test.ts` (every path at
  grade meeting its path deck at its level, but at an end OSM's tags put indoors, at a lift or a
  door, which it reads off `data/raw`) and `approach-walks.map-test.ts` (whoever walks a road at
  grade off a deck or out of a tunnel, or back, stays on it, and whoever goes down the middle of a
  tunnel, on foot or on wheels, on its floor): the generated map's invariants, read
  whole, its tiles joined, every vector layer included (see [map.md](../map/checks-built-map.md));
  `rail.map-test.ts` also keeps every line within the rail pass's 2.5 % over any 100 m, and the
  lines reaching y 32,100, the Borgallo tunnel's end at the Emilia border;
  `vectors.map-test.ts`: each tile
  holding, whole and in the whole map's order, exactly the vectors with a segment's or a ring's
  box within the halo of it, or of an unlisted tile it is round, and the waterways of each river
  polygon it holds, and `buildingsIn` answering as one 64 m broad phase over the whole map's
  buildings (the same buildings, in the same order, over 1,500 boxes 1–600 m across, half of them
  within 80 m of a seam, the rest within 300 m of a building) with its lattice on their lowest
  corner; `joints.map-test.ts`, `joints-cesena.map-test.ts` and `joints-l.map-test.ts` (the test region
  skipped without its build): a driver coming onto
  or off a bridge or a tunnel reads a car standing
  in its lane past the joint on its level (`joint-checks.ts`, see
  [The joints' checks](../map/checks-rail-profiles.md#the-joints-checks));
  `ground-slice-1.map-test.ts` and `ground-slice-2.map-test.ts`, `ground-cesena.map-test.ts` and
  `ground-l.map-test.ts` (the test
  region skipped without its build): the ground, the surface and the water read from the
  tiles answering to the bit as the
  whole map's do (`ground-oracle.ts`: the ground model over the whole map's roads, rail decks and platforms,
  `wholeGround`, and the old broad phases of the surface and the water), so the tiling stays
  unobservable, at 6,000 seeded points (half of them within
  40 m of a seam) and 4,000 more over the coast's nine tiles, every road and river vertex and every 16 m bucket of road;
  `src/sim/population/__tests__/density.map-test.ts` and `farms.map-test.ts`: the residents round
  6,000 points at four reaches, and the farms' ground checks and buildings near 20,000 points and
  every farm (half of the random points within 40 m of a seam), as one 64 m broad phase over the
  whole map's buildings gives them, and each farm's building read at its baked centre the one its
  index names; `tiles.map-test.ts`: the tile list (the region's, south to north then west to east,
  each with a file and the notches' tiles with none)
  and its lowest and highest nodes, each wall and tree in its tile and no wall reaching past
  `walls.reach`, `heightAt`, `terrainZ` and `coverAt` bit for bit as the whole heightmap and land
  cover give them (in a notch the nearest listed node and cell; at points read in every tile of
  the box and far past each of its corners, with a notch at a corner of the box, found from the
  list: Lunigiana's south-east one today), and `wallsNear` and `treesIn`
  answering exactly as one broad phase over the whole map (the same items in the same order, over
  1,500 boxes 1–60 m across, half of them within 40 m of a seam; the trees' on the region's fixed
  corner, which need not be their lowest); `olives.map-test.ts`: Lunigiana's olive groves growing
  olives, and every olive of Lunigiana, Cesena and the L within 2.1 m
  of an olive grove (the scatter's 2 m mask pixel and the metre's rounding).
## Routes, tunnels, water and rail

- `src/sim/__tests__/bus-stops.map-test.ts`: nearly every OSM stop within 25 m of a bus's edge serves
  the lane that has it on the right, two stops on one lane stand at least 12 m apart, none within 15 m
  of a level crossing's middle, and a bus braking for a stop near its lane's end stands there;
  `parked.map-test.ts`: over the map's spots for seed 1, each car's share of the parked cars within
  3 points of its share among the cars that stand level on each spot, vans within 3 points of 10 %
  on the town and village spots and none on a countryside spot;
  `src/sim/population/__tests__/traffic-demand.map-test.ts`: no traffic edge longer than twice
  `HALF_EDGE`, so the road floor reads every main road within its reach;
  `src/sim/__tests__/route.map-test.ts`: every dead end flagged one way, every lane AI traffic may
  drive clear of the walls, and `edgeIndex.nearest` the nearest edge by brute force over the map
  and 300 m outside it; `lane-climbs.map-test.ts` and `lane-climbs-cesena.map-test.ts` (issue
  #270): no lane steeper than its class starts on from rest, each class's network one piece, the
  trucks' and the buses' all loops, and on Lunigiana a truck, a bus, a tractor and an Ape stopped
  on the steepest lanes left to them moving off; `walls.map-test.ts`: a box touching only a corner
  of a trunk's square returning its four edges, for every tenth tree and every one within a metre
  of a seam; `under-decks.map-test.ts`, `under-decks-cesena.map-test.ts` and
  `under-decks-l.map-test.ts` (the test region's skipped without its build): on every road bridge
  of each, a walker from where there is room to stand under the deck, and a Panda from where there
  is room for the truck, never come up onto it, and the roads meeting its ends still lead onto it
  on foot, on their centreline and their verges, and by car ([Under the decks and at their ends](../map/checks-decks-tunnels.md#under-the-decks-and-at-their-ends));
  `water.map-test.ts`: every bridge's verges over the water on the deck in a spate;
  `bridge-walks.map-test.ts` and `bridge-walks-cesena.map-test.ts`: every walk over every road bridge, by
  any way on and off and on either side, on the deck and through no railing but at the bridges they list ([On a
  bridge](../gameplay/people.md#on-a-bridge));
  `trains-world.map-test.ts`: animals brought out along the whole of Monzone's line, 250 m apart
  (92 games, 337 animals), none on its track at grade;
  `src/sim/water/__tests__/channel.map-test.ts`: the whole rail bed dry where a stream crosses it;
  `spans.map-test.ts` beside it: where every waterway runs in its river polygons, to the bit as
  `insideSpans` finds it; `rivers-shared.map-test.ts`: the river polygons a tile takes from the
  others in memory, to the bit those it works out alone; `rivers-walked.map-test.ts` and
  `rivers-walked-cesena.map-test.ts` beside it: the water in and by every river polygon as a walk
  over all its edges and reaches answers; `season-snow.map-test.ts`: Monte Alto's north face white
  on a new game started on 15 January or 1 March and bare on 15 July (issue #23);
  `src/sim/rail/__tests__/lines.map-test.ts` and `crossings.map-test.ts`: `lines.test.ts`'s and
  `crossings.test.ts`'s checks over every line, its run-outs included, station and level crossing;
  `roads.map-test.ts`: the middle of every traffic step into a box inside its clearance, or the
  step long; `platforms.map-test.ts`: everyone off a train at any station with a way off reaching
  the street or going down the stairs, clear of every track (`carless`: no vehicle is about).

## Chunks, tunnels, the HUD and the audio

- `src/render/__tests__/chunk-tiles.map-test.ts`: a chunk's base holding its terrain's tiles and
  one tile owning each chunk, a view finding the chunks that measuring every chunk finds and a
  frame measuring at most 1,000 wherever on the map it looks (`chunk-tiles-cesena.map-test.ts`:
  on Cesena), every chunk's build reading its
  base and some chunk reading past its square (a crossing's chunk the ground under its road
  ribbons); `chunk-tiles-slice-1.map-test.ts` to `chunk-tiles-slice-4.map-test.ts`: with only some
  tiles in every chunk that builds reading only those and building as with every tile in, at every
  level crossing, platform, tunnel mouth, road tunnel portal and head wall, and corner of the map
  (the 244 spots of `chunk-tile-spots.ts`, spot k in slice file (k mod 4) + 1; the one test took 184 s in one
  file); `trees.map-test.ts`, `chunks.map-test.ts` and `rail.map-test.ts`:
  their checks over every chunk (`trees.map-test.ts` also each kind's share of the trees of each
  mapped forest type of 5,000 trees or more within 2 points of the type's, and, where no type is
  mapped, the beech's share of the woods' trees in each band of height within 10 points of the
  forest inventory's and the hop-hornbeam's, the robinia's and the alder's from 200 m up within 5,
  [Tree species are drawn at shares](../map/limits-buildings-water-trees.md#tree-species-are-drawn-at-shares-not-mapped-tree-by-tree)), `rail.map-test.ts`'s every chunk over the box and its
  apron built from the pieces of all the listed tiles, handed in reverse key order, against its
  cut of the whole build of every tile's vectors joined (`chunk-cut.ts`), `rail.test.ts`'s checks over every crossing and
  tunnel mouth, and both rails drawn every metre of every drawn run out of a tunnel, where the
  trains ride (`checkDrawnRuns` in `rail-checks.ts`: it failed on all three maps
  before the run-outs); `rail-cesena.map-test.ts` and `rail-l.map-test.ts`, each in a process of
  its own: on Cesena and the L, `checkTerminals` (`lines.test.ts`'s run-out checks) and
  `checkDrawnRuns` (1,536 and 768 points); `stations.map-test.ts`: `stations.test.ts`'s over every
  platform and station; `tunnels.map-test.ts`, `tunnels-cesena.map-test.ts` and
  `tunnels-l.map-test.ts`, each in a
  process of its own (`tunnel-checks.ts`): over every road in a tunnel of Lunigiana, Cesena and
  the L, its
  ribbon at its floor every 0.5 m (a bend's mitre skews a ribbon within about a metre of its
  vertex, which 2 m samples passed over), its bore's walls as `tunnels.test.ts` checks the SR445's
  (none through a building passage), the baked mouths exactly the tunnels' mouths found again from
  the roads, a stood-back portal on its road's line facing out along it, a portal with its mouth
  open to its throat's end in its road bridges' colour, or a head wall at its road's end as
  `mouths.test.ts` checks Pieve San Lorenzo's, either clear of every other road and the track, at
  each with one, none at an open one and a reason for it from a closed set, by geometry
  (`whyOpen`: the ground at the mouth the clear height over the road, buried; a house over the way
  at its level within the
  mouth's end of the tunnel, the ground over that end lower than `leastWall`, or another road or
  the track in the room a head wall and its box would take, a road leading out of the mouth among
  them where its carriageway reaches past the arch's side, else it fails), round each mouth, 12 m,
  the roads at grade with the terrain 2 cm at most over them and their painted lines 1 cm or more
  over their ribbons at every point of a 0.25 m lattice on the mesh's grid, and no step where a
  ribbon's triangles meet (`checkLaid`: [Roads at grade](render-roads.md#roads-at-grade)), and, on
  Cesena and the L, the chunks within
  60 m of every road in a tunnel built from the tiles' pieces as a whole-map build cuts them
  (`checkTunnelChunks`: `rail.map-test.ts` checks every chunk of Lunigiana); each
  pins its counts (roads in tunnels, passages, metres, wall triangles, mouths, portals, head walls
  and the open mouths buried, under a house, under too low a bank and with no room), so a new
  part's tunnels show, and so does a change to the ground by their mouths
  (the wall triangles were 3,459 and 633 while each road was cored at its chain's widest piece).
  Among Lunigiana's buried mouths are Vezzano Ligure station's stair stubs 1419380924 and
  1419380925: the path pass (issue #20) fits the subway's stairs over them at grade from their
  clearance over the bores ([Approaches to decks and bores](../map/profiles-paths.md#approaches-to-decks-and-bores)),
  so the stubs sink under the stairs and the ground at their mouths stands the bores' clear height
  over them; the same pass moves the ground round three mouths, one of which gets a portal and two
  of which are no longer crowded (29,764 wall triangles, 41 portals, none buried, 215 low and 22
  crowded before it); `ground.map-test.ts`: every drivable bridge; `road-colours.map-test.ts`: no
  road the sim reads as stone or asphalt drawn as dirt;
  `railings.map-test.ts` and `railings-cesena.map-test.ts` (`railing-checks.ts`): over every bridge
  cars can drive on, no railing on the carriageway of a road on its level but one alongside; none
  missing where no such road reaches it or where the map has a wall for the cars; and each one over 5 m
  long left beside a road that is no bridge, named by its OSM ids
  ([Bridges' railings](render-roads.md#bridges-railings));
  `terrain-ceiling.map-test.ts` and `terrain-ceiling-cesena.map-test.ts`: no terrain node standing
  over its block's ceiling, nor the coarse grid along a tile's last row and column;
  `shadow-box.map-test.ts` and
  `shadow-box-cesena.map-test.ts`: the shadow box through whole turns at the map's steepest fall,
  deepest gully and flattest ground, found over its whole coarse lattice (Lunigiana's and
  Cesena's); `sightline.map-test.ts` and `sightline-cesena.map-test.ts`: on every tile, by its
  seam and its first bridge and tunnel too, a sight line meeting what a look round each of its
  steps meets; `src/render/sky/__tests__/lamps.map-test.ts`: every lamp placed again as baked, on a
  wall between its windows, by a lit street or a named square and whole by day, and the whole edge of
  Sarzana's Piazza Matteotti in their light;
  `src/hud/__tests__/minimap.map-test.ts`: a tile's canvas, painted from only that tile's vectors,
  getting every fill and stroke the whole map would draw on it, in order and alike;
  `worldmap.map-test.ts`: the names the full map draws over the whole
  map's places with the player at the start: the whole map fitted naming the towns and no other
  place on 1920 × 1080, 1280 × 720, 1280 × 800 and 844 × 390 screens; zoomed on each village and
  asked-for place (3 times at 1920 × 1080, 4 at 1280 × 720 and 1280 × 800, 9 on the phone), the
  frame naming it; two places of
  one name far apart being two (Sarzana's village Castello and Bagnone's hamlet, Zeri's hamlet,
  Aulla's Groppo and Bagnone's, while OSM's two Argigliano nodes stay one); and a player in each
  village's or asked-for place's district finding it named at all three sizes, but Monzone, whose
  point lies in Monzone Alto, one of the start's districts that name no place (the zoomed check
  finds it named there); `worldmap-cesena.map-test.ts`: the Cesena city appears at 1920 × 1080, 1280
  × 720 and 844 × 390; `src/audio/__tests__/places.map-test.ts`: the ambience over the whole map and
  its dogs and owls; `src/audio/places/__tests__/track.map-test.ts`: the rails' joints and switches
  along every line, end to end; `water.map-test.ts`: the rivers' sound's reaches, over 1,500 boxes
  (half of them within 80 m of a seam), as one 32 m broad phase over every reach of the whole map's
  water gives them, in the same order, each once.
## Bakes, overviews and the files

- `src/tools/__tests__/bake.map-test.ts` and `cesena-bake.map-test.ts`: each map's baked tables
  and its place are what the game's code makes of it now ([Overviews, bakes and overlaps](../map/checks-places-bakes.md#overviews-bakes-and-overlaps));
  `cesena.map-test.ts`, on Cesena read whole: every road with its line, every piece of the Savio
  over 8 m and at most 120 m wide, every stream `OFF_MAP` brings in and what the Savio, the
  Borello and the Marecchia drain, no fork's arms carrying more than its river, the clearance under
  every road bridge, and its trunk road and slip roads driven by traffic but no Ape, and nobody
  walking or parked by them; `overview.map-test.ts`: each built overview the image its whole map
  paints now (a stale one, after a change to the look, its colours or the vectors, wants `pnpm
  maps`); `playtest-drive.map-test.ts`: the playtest bot's default drive, the SP59 from Monzone to
  Vinca across the x = 0, y = 0, y = −2000 and x = 2000 seams, chained from the whole map's road
  lines; `src/__tests__/maps.map-test.ts`: every tile of both maps and, built or in CI, of the test
  region (the L) at its URL, at most 0.7 MB, and each map's global JSON line at most 8,000,000 B
  (format versions 6 and 7 moved the graph, the lanes, the residents, the parked spots, the farms,
  their centres and the lamps off it into packed sections to stay under it);
  `src/tools/__tests__/seams.map-test.ts`: on both maps, one height for every node two tiles share,
  and every wall stored once, those across a seam carrying on and found from either side within
  `walls.reach`.
## Test regions and the coast

- `src/tools/__tests__/l-region.map-test.ts`: the L test region `lunigiana-l` as built in
  `test-maps/` (`pnpm maps` builds it; skipped, saying how, without the build, but failed in CI,
  which builds it): its outline walls close it, its road exits are capped, a flood on foot from
  the start stays in it, every graph node, spawn, POI, platform and building lies in it, no wall
  lies far outside it, no tree beyond it stands on a road, stream or building of lucido's, and no
  road, river, rail or barrier of it repeats a vertex in a row where the outline cuts it (road
  1002673816 repeated (0, 1912.5) at its notch's side until a cut on a vertex's 0.1 m point took
  its place; [map.md](../map/test-regions.md));
  `coast-sea.map-test.ts` and `coast-shore.map-test.ts`: the shipped map's coast, its nine tiles
  x −14000…−8000 by y −16000…−10000 (`readMapWindow`, `coast-map.ts`): the sea's nodes under 0 m but at the
  coastline, its floor on the survey's isobaths, the sand beaches at 0–3 m, the pebble beaches at
  0–3 m by the sea and to their recorded limit further in, the Magra and every piece ending in
  the sea at 0 m, the catchments' outlets, no walk wall on the sand from a slope or the sea, every
  pier walked from its landward end, the breakwaters walled for vehicles and crossed on foot, no
  parked car or tree on the sand or in the sea, the coast's districts
  ([map.md](../map/test-regions.md));
  `x3-region.map-test.ts`: on the 3x test region against lucido alone (`lunigiana-lucido`, as
  the shipped map is no longer lucido), every terrain node in lucido's rectangle is lucido's, its
  land cover more than 50 m inside lucido's edge, and the lamps, water beds and parked spots'
  levels it bakes, every platform lies in its play area, and after a 60 s stand at the start, on
  seeds 1–6, the parked cars within 300 m of it are the dice's and the same on both maps, spot,
  model and paint (`stand.ts`, a process each; skipped without both builds, which only a hand
  builds; [map.md](../map/test-regions.md));
  `src/sim/__tests__/parked-far.long-test.ts` the dice's with three times the spots, the new ones
  far away, and `parked-place.test.ts` the same car on a spot listed at two indices.

## What the checks cost

Measured on 2026-10-30 on a 14-core Apple-silicon Mac under a load average of 50–95 from other
work, each file run alone: the split took `pnpm test` from 1,177 tests in 181 files and 228 s of
CPU (user and system, summed over the files) to 1,141 in 177 files and 207 s, and `pnpm test:map`
then held 58 in 20 files and 28 s (chunk-tiles 6.2 s, the map invariants 4.8 s) and took 5.2–11 s.
The wall clock of `pnpm test` stayed about 28 s (28.6, 28.1 and 48.2 s before; 26.4, 40.7 and
28.3 s after): it is the longest file's, `population.test.ts`, 17.6 s of CPU alone. On 2026-10-31
the rail checks moved the same way: `rail.test.ts`, which drew every road and river to find the
dashes by the crossings, went from 30 tiles read and 2.1 s of CPU to 8 tiles and 1.3 s. With the
seams, the two test regions, the water areas, and the lines, crossings, traffic steps, stations,
rail bed and rail joints moved or added since, `pnpm test:map` holds 100 tests in 29 files (2026-10-31, under a
load average of 4–26): 36 s of CPU with each file alone (chunk-tiles 6.2 s, the map invariants
4.7 s) and 5.9–6.3 s of wall clock, with the 3x test region's 5 checks skipped; with the 3x built
they add 46 s of CPU (`stand.ts` on 12 games, a process each) and the wall clock is 8.8–9.5 s.
With the vectors in the tiles (#63), the checks that read them whole (the ground and surface
oracles, the vectors' cut, the residents and the farms, the overview, the location, the rivers'
sound, the default drive) joined `pnpm test:map` and `pnpm test` keeps their sampled versions
round Monzone: with the water areas (#73) too, `pnpm test` holds 1,299 tests in 213 files and
`pnpm test:map` 133 in 41 files, 128 passing and the 3x test region's 5 skipped, and `rail.test.ts` reads 7 tiles. What still
grows with the map in `pnpm test` is setup, not checks: every process that loads the sim decodes
the whole global file, though it now holds no vector geometry, and each
`World` plans every chunk
([Rendering](render-schedule.md)).

On 2026-11-01 (#70) the long checks left `pnpm test` for `pnpm test:long`, the chats' watch
stopped once every talker had left (seeds 12 and 20, which start four chats, two running their
course, instead of 9–16, whose four ran 7,500 steps each: 9.2 s to 1.6 s), the compile cache came
in, and two lookups every wheel and foot makes each step got cheaper with the same answers to the
bit (`terrainZ` reads a cell's four nodes in one tile lookup off its tile's last row and column,
over 2.6 million points; `rigFor`'s key, [Static map data](static-data.md#map)): a 3-minute joyride in Gragnola went from 3.77 to
3.21 s. Each file alone, `pnpm test` went from 1,246 tests in 203 files, 169 s of wall clock and
226 s of CPU summed, to 1,180 in 200 files, 62 s and 92 s; `pnpm test:long` holds 68 in 29 files,
73 s and 99 s, its longest `crash.long-test.ts` at 11.8 s. Run whole, `pnpm test` took 26.7–28.3 s
on main (246 s of CPU) and 10.8–10.9 s now (102–103 s), `pnpm test:long` 16 s; with #73's water
areas in, `pnpm test`'s 1,208 tests in 204 files take 10.9–11.6 s (105 s) and `pnpm test:long`'s
71 in 30 files 15 s, on the 14-core Apple-silicon Mac (10 performance and 4 efficiency cores)
under a load average of 11–48, two performance cores held by other work throughout. It is
throughput, not a long file, that sets the wall clock now: the 13 workers stay busy to the end,
and the slowest file takes 1.9 s alone.

## The passes kept

`test`, `test:long` and `test:map` go through `src/tools/test-memo.ts`, which runs the files with node's
runner but those that passed before on the same code and files
([ADR 0015](../adr/0015-keep-the-passes-of-slow-tests.md)): a pass is kept in the machine's store
([One build a map](../map/one-build-a-map.md#where-a-map-comes-from)) under the test file's bundle,
with the paths it read as it ran (`src/tools/test-reads.ts`, preloaded into its process and every node
process and thread it starts), the code those threads and processes load among them, and a hash of
what was there, each file read for it once
([`pnpm fetch-raw`](../map/raw-inputs.md#pnpm-fetch-raw)). So a second `pnpm check` runs the tests
that the edit between the two reached. The run
ends with the files whose passes it could not keep and why (one that starts `git`, or a thread the
recorder does not see, say). Among them is a test that read a file changed as it ran: written since
the run began, or no longer the inode the recorder saw; or whose own code was replaced before it
ran, as an install replaces a package's. A changed ctime alone is no change, as pnpm hard-links one
copy of a package's file into every checkout, and each link made or dropped moves it: on 2027-01-01
installs in other worktrees voided 137 of the 144 passes of a 30 min `pnpm test:map`. `--fresh` runs
every file.

The files' bundles are made in processes that end before the tests start, 48 files each
(`src/tools/code-keys.ts`): the bundler keeps the memory it took, 1 GB for those and up to 6 GB for
all the slow tests at once, which beside two of the largest map tests took down
a 16 GB runner. A bundle takes 0.14 s of CPU, over 90 s for all the test files, so the store
remembers each file's key under the state of what its bundle was made from: the modules the bundler
names, the `package.json` of every folder over one (a package's entry points lead an import to its
module), pnpm's list of the packages installed, `code-key.ts` and `code-keys.ts`. It holds the last
8 states of each, beside the passes, which CI hands on from run to run. So a run bundles again only
the files that an edit reached, and a new checkout only those that no other has bundled from the
same code.

`test-memo.test.ts` checks what moves a pass,
what bars one, the split between shards and the recorder, `code-key.test.ts` what moves a program's
key, `code-keys.test.ts` what has a file bundled again, and `test-memo.long-test.ts` the runner
whole, on small repositories: what it runs, keeps, skips and never keeps.
