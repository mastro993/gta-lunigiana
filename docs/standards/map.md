# Map standards

Checks for a change to the map pipeline (`src/tools`), the map code (`src/sim/map`) or its inputs
(`data/raw`), on top of the steps in [CODING_STANDARDS.md](../../CODING_STANDARDS.md). CI builds the
maps from the pinned inputs, checks that two builds match and runs `pnpm check` on them, but it
never compares a change's map with the map before it, so these runs are yours.

## Every map change

The rules a change to a map input meets. The map inputs follow the build's imports (`mapInputs` in
`src/tools/map-key.ts`), so the bakes' code in `src/sim` and `src/render` and the full map's look
(`src/render/map-style.ts`) are map inputs too. The [map-change
skill](../../.claude/skills/map-change/SKILL.md) holds the steps: the build before, one build of
each map, `pnpm map-diff`, the checks and the PR's headroom line.

- **Determinism**: one local build of each map is enough, as CI's `reproducible` job builds each
  new map again on arm64 and its `keep` job compares the two builds' hashes. A change to ordering (a
  `Map` or `Set` walk, a sort's ties, parallel work) also shows two local builds byte-identical.
- **Format version**: a change to the file format (`MAP_VERSION` in
  `src/sim/map/format/sections.ts`) rewrites the reader of the version before
  (`src/tools/map-upgrade.ts`, which `readWholeMap` calls) for the version it replaces, so `pnpm
  map-diff` still compares the build before with the new one, and drops the reader of the version
  before that: no build of it is left to compare. Today it reads version 17 as one of 18. A change
  to the shape of a baked table's entry (a mouth's new kind, or a field added, renamed or removed)
  is such a change, since a build before it would be read wrong; a change to which entries the bake
  gives, in the same shape, is a rebuild (`pnpm maps`) alone (the user's answer to issue
  #111's seventh question). The parked spots travel field by field in the global file's sections,
  the farms and the lamps in the tiles', so a field added to one is such a change too: it fails to
  compile until `PARKED_FIELDS`, `FARM_FLAGS` or `LAMP_WORDS` in
  `src/sim/map/format/baked-tables.ts` gives it its place, and the build throws on a parked spot
  with a key `PARKED_FIELDS` lacks, which the file would drop.
- **What a bake reads**: nothing a bake imports, however far, holds the game's state or draws
  (Ritmo, three.js, `src/render/palette.ts`), or a change to either rebuilds every map for the same
  bytes. What says where a thing stands is a module of its own, apart from what draws it
  (`src/render/sky/lamp-places.ts` and `lamps.ts`, `station-places.ts` and `stations.ts`,
  `map-palette.ts` and `palette.ts`). `map-key.test.ts` names a module that breaks this.
- **Pinned positions**: a rebuilt map shifts pinned positions: test coordinates, bot waypoints and
  screenshot spots. Find them again by geometry. A test reads what a new part changes (the tiles,
  the box, the outline, the extracts, the kinds of terrain seam, the names a fitted map leaves out)
  from `PARTS` and the region's geometry, or asserts the rule it guards, never a literal a part must
  re-pin; a literal stays only where a part's change is to be looked at first (the tunnels' counts).
- **Hand tables**: place hand-made tables (`STONE_CORES`, `LANDMARKS`, `VILLAGES`, the measured
  watercourses, district discs, piste widths) on orthophotos and OSM nodes, with a comment saying
  how. A stream's width needs no entry: the build measures it by reach
  ([Width, bed half-width and depth](../map/features-water-widths.md#width-bed-half-width-and-depth)).
  One whose channel the terrain does not show goes in `MEASURED` (`water-sizes.ts`).
- **Raw inputs**: `data/raw` is pinned by `data/raw.lock.json`; `pnpm fetch-raw` restores it.
  Fetch again (`pnpm fetch-osm <part>`, `pnpm fetch-rt <part>`, `pnpm fetch-lig <part>`) only to
  change the inputs on purpose: OSM returns current edits, so the map moves. `pnpm pin-raw`
  publishes the files as release assets of the public repository, so ask the user once per part, in
  the opening round, whether to pin its inputs when they are final. Ask once at the start of any
  other change of the inputs. That answer covers each `pnpm pin-raw` the part or change runs.
  [Changing the inputs](../map/inputs.md#changing-the-inputs) gives the steps to change an input, a
  contributor's pin to their fork among them.
- **Figures**: docs state rules, limits and their reasons. A figure measured on one build (a size,
  count, peak, time or hash) goes in the PR body; a limit's own check holds its number.

## Data sources and requests

- **Licences**: accept CC BY and the ODbL (OpenStreetMap's). Ask the user before any other
  share-alike source (CC BY-SA and the like), and leave out non-commercial or unlicensed data.
- **Records and credits**: record each accepted and rejected source, with the reason, in
  the source topics of [docs/map.md](../map.md#inputs). Credit each accepted one in `CREDITS.md`, in the three credit blocks of
  `index.html` (the HUD's, the settings dialog's and the title card's) and in the release notes
  `pin-raw` writes (`NOTES` in `src/tools/pin-raw.ts`), keeping Regione Toscana's wording verbatim.
  Where two of a source's own statements name different licences (the CTR 1:2000's archive says CC
  BY 4.0, the cartoteca's GetFeatureInfo CC BY 3.0 IT), record both and credit the one its archive
  ships: the dataset's own licence file is what it is released under.
- **Overpass** is often overloaded: the pipeline and the scoping tools (`footprint-check`,
  `coverage`, through `osm-box.ts`) read the pinned extracts and the OSM API's `/map` boxes, one
  request at a time, and the kumi.systems mirror serves only a one-off query by hand.

## New map part or biome

The rules a new part of a region, a test region or a biome meets, on top of [Every map
change](#every-map-change) and [Map checks for a part](map-part-checks.md). The [map-part
skill](../../.claude/skills/map-part/SKILL.md) holds the steps, from the headroom to the PR.
Issue #3 holds the extent and the order of the parts; the part's issue (#17–#26) or the biome's
(#13–#16) holds its checklist and acceptance criteria.

- **Headroom**: a part starts with 10% headroom on three figures of the last map PR's headroom line:
  a build peak under 2.7 GB, a start heap under 135 MB and a largest tile under 0.63 MB, against
  their [scale limits](#scale-limits). The first frame and the p95 frame need only their budget. Short of it, the part waits for an engine issue's PR to land.
- **Footprint**: a critic, an agent other than the one that drew the part, reads `pnpm
  footprint-check`'s report and agrees with the edges. An edge moves in 100 m steps, or the mask
  bends round each drivable loop that leaves across a border and comes back within 150 m. A part
  runs one round of bends only, the user's choice on #21 and #25: the loops those bends cross, and
  longer ones, stay cut. The mask bends, too, round each landmark on or beyond a border, 20 m round
  its node, and round what a place on a border holds beyond it, its buildings, the way to them and a
  ski area's pistes and lifts, each + 12 m, so the place plays whole (the user's choices on #17,
  #22, #23, #25 and #26). Each finding left on a permanent edge is in [Known data limitations: map edges and villages](../map/limits-edges-villages.md). A mask may grow an earlier part's where it plays
  a comune whole across their seam: Sarzana's part (#20) plays Bolano whole, so Aulla's mask took
  Bolano's land north of y 3900, the user's choice.
- **Villages**: `VILLAGES` (`src/sim/map/__tests__/map.map-test.ts`) lists each village and hamlet
  the part's traffic reaches, at its OSM place node to 0.1 m. The checks of traffic, parking and
  district names cover only the villages it lists.
- **Relief**: a part that adds relief checks the far plane (`FAR` in `src/render/pipeline.ts`) and
  the shadow casters (`CASTERS` in `src/render/shadow-box.ts`) against it, as no test checks them:
  the deepest ground in view lies inside the far plane, and no clear colour shows past the play
  area. The check is a script that casts the view's rays over the part's coarse nodes in play, as a
  look in the browser reaches only the spots it is taken at;
  [Rendering](../architecture/render-schedule.md) shows how for the Cisa's and Zeri's parts (#25,
  #26).
- **PR**: a part's PR carries `Closes #<issue>`, `pnpm coverage`'s table, the known limits, the
  headroom line, and the before and after shots at each seam the issue draws and at its spots.

## Map checks for a part

What each map check asks of a new part, and what a part may move, is in
[map-part-checks.md](map-part-checks.md).

## Scale limits

The limits every map stays under, each with the check that holds its number. A failed scale check
(tile size, build memory, first frame, heap) is engine work first. The engine work goes in its own
PR, which lands before the part's, as for headroom under 10% ([New map part or
biome](#new-map-part-or-biome)).

### Tile size

A tile is at most 0.7 MB gzipped (issue #3's engine scale check until 2026-12-11; the build
prints the largest, and
`src/__tests__/maps.map-test.ts` fails past it). A tile's vector coordinates go in its first
packed section (`TILE_LAYOUT` in `src/sim/map/format/tile-file.ts`), never on its line: as text
they took Sarzana's densest tile past the limit.

### The global file's line

The global file's JSON line is at most 8 MB, 8,000,000 B (issue #5's map.json scale check, which
#18 asks; `src/__tests__/maps.map-test.ts` fails past it on either map): the game parses the line
with `JSON.parse` at load, its slowest step, so a bulk array or table goes in a packed section
after it (`GLOBAL_LAYOUT` in `src/sim/map/format/global-file.ts`), never on the line.

### Build memory

Every process of the build peaks under 3 GB resident (issue #3's engine scale check until
2026-12-11, for CI's runners): the cut's main one is the largest, and prints its maximum resident set
size as `peak`; on macOS it counts the blocks under about 2 MB the build has freed, which its
allocator keeps marked reusable and no setting hands back: 0.5–0.9 GB from the grid stage on, on top
of the memory each stage prints (Node's `rss`, the footprint there). A cut to what lives late in the
build shows in the peak memory footprint alone, which memory compression under other work does not
lower either
(`MallocLargeCache=0 /usr/bin/time -l node <flags> src/tools/build-cut.ts --region lunigiana --out <folder>`,
its flags `FLAGS` in `programs.ts`). `build-map.ts` runs each stage with `MallocLargeCache=0` and
those flags, each for its reason in [The build's
memory](../map/pipeline.md#the-builds-memory): macOS's allocator keeps the last 64 or so freed blocks of a
megabyte or more resident (up to 0.7 GB), so no cut lowers the peak while it does. Judge a cut
with the cache off: with it on a build moves 0.1–0.3 GB from run to run with the allocator's
luck. The rules the cuts followed: `collect()` (`src/tools/collect.ts`, `gc` exposed at run time,
so a program needs no flag for it, in V8's last-resort flavour, which also returns the
pages it frees to the system) runs at each stage's end (`lap` in `build-cut.ts`) and at each seam
where a phase's values have gone out of scope (after the sources, the profiles, the terrain and
the world, before and after the buildings and the barriers among the sources, after the catchments'
flood, the clearance indexes and the verges, after the buildings' classing, and after each OSM file), since V8
collects them only as the heap grows; a seam helps only where the values are unreachable, so a
phase's function returns them before it is called, and a running function holds everything it
declares until it returns (`solid`), as does any function made in it while that one lives (`saying`). A pass over the grid's nodes works on the listed tiles' and
leaves the box's others alone (the catchments' flood holds no node outside the listed tiles but
those beside one), and the DTM holds each row's span of the tiles' cells, not the box's. What grows
with the box is held in typed arrays at the fewest bytes that keep its values bit for bit (the
finished grid in decimetres, the trees in 32-bit integers, a node's or a cell's flags a bit each
in one byte, a mask a stage only tests as bits (`landBits`), the walls in exact `Float64Array`s,
what few nodes of a grid a stage marks in a table), by the phase that reads it and no longer. What
a phase hands on to one that reads it later is held in a file (the
uncarved grid, `double-file.ts`; the cut's tiles, deflated, for the bakes and the write), and a pass lets go of its input once it has read it
(`takeTile`); a stage's indexes hold what its queries reach (`nearBoxes`), and a deck's fields
the nodes within reach of its segments (`bandOf`); a bake whose items read the tiles round them takes them tile by tile (`byTile`), as
the build keeps 16 tiles decoded; an index fills through its own table of starts, with no copy of
it for cursors (`staticSegs`), which its closures' scope would keep; and no `TypedArray.from` maps a grid,
which lists every node first. The next cut is the spawns' garbage and the tiles' ([The build's
memory](../map/pipeline.md#the-builds-memory)).

### Start heap

The JS heap after GC at the start is at most 150 MB (issue #180's, issue #5's 245 MB before it;
`pnpm perf` on a production build, three runs). Measure standing in the part's towns
too, as a tile's lookups grow with what it holds. What the game builds at load from the whole map
grows with every part: the road graph, the lookups over it and the static grids over the whole
map's box. So a new table per node or per edge goes in a typed array, and a set of edges is a byte
per edge (`isTrafficEdge`), never a `Set`; a table over every edge holds what every edge has (a
traffic edge's lanes stand in `MAP.lanes`, found through one edge table, `trafficSlot`); a lookup
works out from `graph.nodeX`, `nodeY` and `edgeA`, `edgeB` what it can, with nothing built per
edge, rather than store it; a subset of the edges is a view of the one grid of every edge
(`everyEdge.view`, `where`), never a grid of its own (a grid is a 4–5 MB cell index over the whole
map's box however few edges it holds); a grid over the whole box keeps its empty cells as bits
(`staticGrid`); what a lookup builds from a tile holds only what a point or box that reads the
tile can ask for (`placeRegion`, `tileRegion`), as a tile holds whole every river whose polygon
comes near it; a build lets go of its scratch before a closure keeps it; and an array a decoder
grows by pushes is `slice()`d to its length, as it keeps up to half its length again spare.
`graph` is typed arrays, no object per node or per edge and no array of edges per node. The heap
this check reads counts typed arrays, so one saves the objects' and the arrays' overhead and no
more: a plain array of small integers is four bytes an entry as it is. What is left per node and
per edge is the decoded `MAP.graph` (`xy` 8 B a coordinate, `edges` 4 B an entry, `traffic` and
`walk`), each lane class's baked `MAP.lanes` (a byte an index, two past 256 offsets), the farm
edges' memo (`isFarmEdge`, a byte an edge) and the table of each edge's place among the traffic edges (`trafficSlot`, 4 B an edge). The cuts that took the
start under the limit are in [architecture.md](../architecture/start-up.md).

### Start-up budgets

A part breaks no start-up budget main holds (`pnpm perf` on a production
build, three runs, [Start-up budgets](../architecture/start-up-budgets.md)): every map part grows
the global file each start downloads and decodes whole. The PR gives each number against main's.
