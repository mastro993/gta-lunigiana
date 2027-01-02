# The global file

`MonzoneMapJson` in `src/sim/map/format/global-file.ts` is the schema of the JSON line: `MonzoneMap`
(`src/sim/map/index.ts`, the decoded map the game reads; the railway's types, `Railway` and its
parts, in `src/sim/map/railway.ts`) with its bulk arrays and tables (the coarse grid's heights and
cover, the graph, the lanes and the parked spots) left to the packed sections after the line, which
holds how many values each section has in their place. Polylines and rings are flat `[x0, y0, x1,
y1, ...]` arrays. Rings are open: outer rings counter-clockwise, holes clockwise.

## The line's fields

| Field | Contents |
|---|---|
| `version` | `18` (`MAP_VERSION` in `src/sim/map/format/sections.ts`; the decoders throw on any other, saying to run `pnpm map`, so a stale file says so: 3 cut the dense layers into tiles and baked the tables built from them, 4 moved the vectors into the tiles, 5 gave the walls their levels, 6 moved the graph, the lanes and the residents off the line into sections and gave the lines their run-outs, 7 moved the parked spots, the farms, their centres and the lamps off the line into sections and the tiles' vector coordinates off theirs, 8 dropped the parked rests, the residents and the farms' centres, which the game works out where it reads them, and moved the farms and the lamps into the tiles that hold them, 9 named the lanes' counts and the parked flags' bits by lane class, not by model, 10 stored each tree of a tile as its offset from its guess, [A tile](file-tile.md), 11 gave each tree its height and crown from the canopy where its scale was, [Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts), 12 added the van's lane class, its lanes and its level bit, 13 added the tractor's lane class and its lanes (it parks nowhere, so it has no level bit), 14 added the bus's lane class, its lanes and the bus stops (it parks nowhere either), 15 gave each building its type and what goes with it in place of its kind, style, ruin flag and tint, 16 gave the tiles their woods' forest types, 17 put each tile's walls in one list, 18 stored the walls that are an edge of a building or a barrier as steps along the tile's edges, [A tile](file-tile.md#the-walls-along-the-edges)). `readWholeMap` in `src/tools/map-file.ts` also reads the version before, and no older one (a format change writes the reader of the version it replaces and drops the one before it, [Map standards](../standards/map.md)): a version-17 file, global or tile, is read as today's with every wall's coordinates stored (`decodeUpgraded` in `src/tools/map-upgrade.ts`), so `pnpm map-diff` compares a build from before version 18 with one of today. A global file without the play area's `outline` makes the game throw, saying to run `pnpm maps` (`src/sim/map/global.ts`, `stale-map.test.ts`): it reads the outline everywhere and the Carabinieri's `spawns.police` |
| `name`, `hash` | the map's file name (`monzone`, `cesena`: its tiles are in the directory of that name) and the build hash |
| `origin`, `mPerDeg` | projection origin (lat, lon) and metres per degree |
| `bounds` | the built terrain's box `minX`, `minY`, `maxX`, `maxY` (m): the box round every part's rectangles, which the heightmap spans |
| `outline` | the play area's outline (`src/tools/play-area.ts`): flat rings on 0.1 m, outer counter-clockwise, holes clockwise (the play area left of every edge), each from its lowest (y, x) vertex; `insideRings` and `ringsDistance` (`src/sim/map/outline.ts`) test points against it, `insideRings` on the edges of the horizontal bands near the point (one band a vertex: the point's band for the even-odd test, and the bands within its margin and a metre for the edges it may lie on), which answers as a walk over every edge does: the build tests every cell of the walls and the terrain's sources against it. A ring's bands are made on its first test, so a ring must not change once tested. Lunigiana's is one ring, Cesena's one ring, `bounds` itself. The game tests a point against the play area with it (`inPlay` and `outlineDistance` in `src/sim/map/index.ts`: teleports, bolts, herds, tunnel portals), the minimap clips to it, and the build's overview is transparent outside it; `bounds` is only the heightmap's extent |
| `heightmap` | the terrain lattice: `cell` (4 m), `cols`, `rows`, `x0`, `y0`, and `ax`, `ay`, the region's anchor (`region.ts`), only where it is not (x0, y0); its nodes are the tiles'. The lookups (`heightAt`, `terrainZ`, `coverAt`) and the land cover's raster (`coverBlocks`: its scanline and its cells near a wall or a road) measure a point's cell from the anchor (`anchorOf` in `src/sim/map/kinds.ts`), so a point keeps its height and its cover to the bit, and the bake its tables, when a part grows the box west or south and brings no data near the point ([Adding a part](adding-a-part.md)); Lunigiana's names lucido's corner, `ax` −2900, `ay` −6100, its box's corner lying at x −11500 since Fosdinovo (x −5300 with Fivizzano), and Cesena's anchor is its corner, so its file names none |
| `tiles` | `{ i, j, zmin, zmax }` per tile, south to north then west to east: its lowest and highest node, decimetres |
| `place` | `floor` and `downslope`, the sky's place ([weather.md](../weather.md)), fitted at build time over every node the listed tiles hold (`listedNodes` in `grid-tiles.ts`: an L's notch has none) |
| `coarse` | `cell` (64 m), `cols`, `rows`, `x0`, `y0` on the origin's multiples over the bounds; the nodes' heights and the cover there are its two packed sections, as the tiles' lookups read them (in an unlisted tile, the nearest listed node and cell). For hosts reading far from the player, never the sim |
| `roads` | each road's attributes (`RoadInfo`), indexed by the graph's edges and the level crossings: `id`, `cls`, `name?`, `ref?`, `w`, `surface`, `oneway?`, `ramp?` (a motorway's or trunk road's slip road), `bridge?`, `tunnel?`, `passage?` (a tunnel through a building, OSM's `tunnel=building_passage`), `layer?`, `maxheight?` (an underpass's OSM clear height, m), `supports?` (a bridge's: [Bridges' supports](supports.md)), `verge?` (where people walk, m from the centreline on either side, on the three roads pulled in off the railway; else w/2 + 0.8 m, 0.3 m on paths, steps and tracks). Its line, `pts` and `z`, is in the tiles ([A tile](file-tile.md)) |
| `rail` | `id` (OSM way, negative for a track only the CTR has; not unique: the pieces cut from one way at its switches and the CTR's bridges share it), `supports?` (a bridge's, as a road's), `kind?` (none on a line; off the lines `loop` or `siding`, from the topology), `bridge?`, `tunnel?`, `pts`, `z` (the bed under the sleepers per vertex, the rail head `RAIL_LIFT` 0.12 m higher, where the rails are drawn; at grade, more than 6 m from a level crossing, the terrain is at most 0.05 m higher and 0.5 m lower, but beside a lower road along the line). Tracks meet only at piece ends; no polyline repeats a vertex |
| `railway` | `lines`: `{ pieces: [{ rail, rev }], maxspeed: [[from s, to s, km/h]], runOuts: [before, after] }`, each a path of running pieces (`rail` indexes `MAP.rail`, walked backwards when `rev`) from terminal (a dead end on the play area's outline) to terminal, consecutive pieces sharing an end vertex, s in m from its first vertex, and `runOuts` its track on beyond the play area past its first terminal and past its last (`RailLine` in `railway.ts`, [The railway in the map](railway.md)), each a list of stretches `{ pts, z, bridge?, tunnel? }` (flat x, y and the bed's z, walked away from the terminal, its first vertex the terminal's), empty where no track runs on in the box; `stations`: `{ name, line, s0, s1, side }` (side 1 right of the line's direction, −1 left), by line and s0; `crossings`: `{ road, nodes, x, y, line, s }` (`road` indexes `MAP.roads`, `nodes` the graph's nodes, `line` −1 and `s` −1 where only a loop or siding is crossed); `platforms`: `{ area, walkway?, name?, axis, top }` (`area` indexes the whole map's areas, its rings copied into `derived.platforms`; `axis` the line's centreline along it, `top` per axis vertex in m a.s.l.) |
| `pois` | `id`, `kind` (`key=value` or `area:<kind>`), `name?`, `x`, `y` |
| `busStops` | `x`, `y` of each of OSM's bus stops in the play area, [Features: roads, rail, barriers, POIs](features-roads.md); the game snaps them to their lanes where it reads them |
| `lifts` | optional, present only where the map has any (Lunigiana's, the Zum Zeri ski area's; Cesena none): the aerialways, `id` (OSM way), `kind` (`LiftKind`), `name?`, `pts` (flat x, y from the start through the pylons to the end) and `stations` (`[start, end]`, false where a building stands by that end), [Pistes and lifts](features-ski.md#pistes-and-lifts); a map with none writes the bytes it always did, and a build before it reads as having none |
| `districts` | `name`, `x`, `y`, `r` |
| `graph` | how many values each of `xy`, `edges`, `traffic` and `walk` holds; the node coordinates (flat x, y), the edges (flat `a, b, roadIndex` triples) and the traffic and walk edge indices are sections (below) |
| `walls` | `reach` (how far any wall sticks out of its midpoint along either axis, 33 m on Lunigiana: the 64 m outline walls) and `lattice` (each wall kind's and the trees' broad-phase corner, [A tile](file-tile.md#lookups-over-the-tiles)) |
| `vectors` | how the vectors are cut into the tiles: `halo` (32 m, `HALO`: each feature lies whole in every tile it comes that near), `counts` (how many roads, buildings, water pieces, areas and barriers the whole map has, which a feature's index runs up to) and `lattice`, the corners of the broad phases that answer a box query over the tiles in the whole map's order, where the whole map's broad phase put them: the buildings' (the lowest corner of any building's box) and the rivers' sound's (the lowest water vertex) |
| `spawns` | `player`: `{ x, y, angle }`; `parked`: the parked spots, `{ x, y, angle, level, truck? }` decoded, `level` a bit per parkable lane class (`PARKABLE_CLASSES[k]` is bit k, `standsLevel` in `src/sim/map/parked-spots.ts`) whose class model stands within 15° of level there, `truck` where a truck also clears the walls (baked), which sections hold (below), the line holding `{ spots, classes }`: how many spots there are and the parkable lane classes a spot's flags name bit by bit (`PARKABLE_CLASSES` when it was built, so the file does not depend on that list's order; six at most, under the truck's bit); no rest is stored: the game works a car's rest out where it parks it, `restOn`; `carabinieri`: the two spots nearest the station (below) where a Panda and a Carabinieri car both stand level, each `{ spot, rest }` (`spot` indexes `parked`, `rest` the settled `[z, pitch, roll]`), baked because their cars are placed at setup, 1.8 km from the start on Cesena, with the station's ground not in memory (`bakeCarabinieri` in `src/sim/parking.ts`, the pick `pickCarabinieri` in `src/sim/map/parked-spots.ts`); `police?`: `{ x, y }`, the Carabinieri station the build chose (Lunigiana's POI 14183344901, Cesena's 806564311) |
| `lanes` | baked: per lane class (`LANE_CLASSES` in `src/sim/vehicles.ts`, fitted to its class model, [ADR 0007](../adr/0007-lanes-per-lane-class.md); the model's `inset` is applied in the fit, where its body clears the walls at the inset side, so the side a model drives is one the walls were checked at), each traffic edge's lane offset travelled b → a then a → b (`graph.traffic` order), −1 where the class may not drive it; a model reads its class's (`VEHICLES[model].laneClass`); the line holds `table`, every distinct offset ascending (the lane fit's float noise such as 2.0500000000000003 among them, kept to the bit), and `counts`, each class's lanes in the order the decoded map lists the classes; the lanes themselves are a section of indices into the table, which the game keeps as they are: a `Uint8Array` per class, a `Uint16Array` past 256 offsets (`LaneTable`, `offsetAt` in `src/sim/map/lane-table.ts`) |
| `derived` | what the build works out from the vectors for the readers far from the player, where the tiles holding them need not be in memory (`Derived` in `index.ts`): copies of what the railway points at, `crossings` (per level crossing, its road's line, which the trains and the crossings read anywhere), `platforms` (per platform, its area's rings, for the trains' look-out) and `stations` (per station, the first station building of its name, or null: its canopy's wall); and tables the game's own code bakes, `bells` (`{ id, x, y, z, h }`, the tallest church or tower of every district that has one, heard all over the map), and `mouths` (every road tunnel's mouth, by road and its first end first: `{ road, x, y, z, angle }` where its portal stands, and either `crown`, `throat` and `back` (how far it stands back into the tunnel from the road's end, m) for its portal, `head: true`, `throat` and `back` (0) for an underpass's head wall, or `open: true` at the road's end, [Profiles: chains, junctions and decks](profiles-chains.md)) |

## The sections

The global file's sections follow its line in file order (each coded as a tile's are, [A
tile](file-tile.md)):

| Section | Integers | Bytes | Stride |
|---|---|---|---|
| coarse heights | the coarse grid's nodes, decimetres, each row delta-coded from its first node | 2 | its columns: the node to the south |
| coarse cover | the land cover of the 4 m cell north-east of each node | 1 | its columns |
| graph xy | the graph's node coordinates, decimetres (the build rounds the map to 0.1 m) | 4 | 2: the previous x or y |
| graph edges | (a, b, road) per edge | 4 | 3: the previous edge's |
| graph traffic, walk | edge indices, ascending | 4 | 1 |
| lanes | each lane class's lanes, class by class in the line's order, as indices into `lanes.table` | 2 | none |
| parked xy | each parked spot's (x, y), decimetres (the build rounds them to 0.1 m) | 4 | 2: the previous x or y |
| parked angles | each parked spot's angle, milliradians (the build rounds them so) | 2 | none |
| parked flags | per spot, bit k where the k-th of the line's `spawns.parked.classes` stands level there, bit 6 (64) where a truck fits | 1 | none |

## How the sections are coded

A section with no stride holds each value itself, zigzag-coded. The graph's integers take 4 bytes:
on Lunigiana neighbouring coordinates lie up to 212,969 dm apart, too far for 2. A zigzag-coded byte
holds lane indices below 128 only, so they take 2 bytes (0.8 KB more gzipped than 1 on Lunigiana),
and a stride on a section of values of either sign could overflow. Decoding gives plain arrays and
objects, as `JSON.parse` did, each value the same double (a coordinate's decimetres over 10, a
parked spot's angle its milliradians over 1000, a lane its table's double) and each object's keys in
the bake's order, every array of its own length (a pushed one keeps up to half its length again
spare). So nothing the sim reads moved: every value decoded from the version-7 build is the
version-6 build's to the bit, keys in the same order. The build throws on a coordinate or parked
spot that is not a whole number of decimetres, an angle that is not one of milliradians, a double
that is not finite, a parked spot with a key the file has no place for (`PARKED_FIELDS`), a level
bit no parkable class of the line has, more parkable classes than the six bits under the truck's, a
lamp of another kind and more than 32,768 distinct lane values. They
moved off the line for issue #5's scale check: the game parses the line with `JSON.parse` at load,
and as text the graph, the lanes, the residents, the parked spots (their rests' 17-digit doubles
most of it), the farms and the lamps took Lunigiana's line past its 8 MB.

## Format versions 8 to 15

Version 8 took what the game can work out where it reads it off the file ([ADR
0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md), issue #188): the parked rests, the
walk edges' residents and the farms' centres, more than half of the global file gzipped, and put the
farms and the lamps into the tiles that hold them, where the trees lie (a farm costs 5 B and a lamp
45 B in a tile before gzip), each tile still under the 0.7 MB a tile may weigh. The global file
still grows with each part, by the graph, the roads' attributes, the spots and the POIs. Every value
decoded from the version-8 build equals the version-7 build's, the version-7 build read as one of
version 8 (`decodeUpgraded`), its Carabinieri's cars picked again and each farm and lamp placed
again, and a seeded game's saves hash as before.

Version 9 named the lanes and the parked spots' level bits by lane class ([ADR
0007](../adr/0007-lanes-per-lane-class.md), issue #170), so a later model no larger than its class
reads that class's tables with no rebake. Its four models were four classes, each fitted to its
own model as before, so its sections were version 8's byte for byte: only the line's keys moved
(`lanes.counts`' `carabinieri` is `giulia`, `spawns.parked.models` is `classes`). Version 10 changed
only the tiles' trees section: every tree of the version-10 build is the version-9 build's, in the
same order. Version 11 gave each tree its height and crown from the canopy in the third value
where its scale was (issue #145), and laid the trees out as four runs, each tree's height from the
tree's before and a lattice tree's crown from its guess ([A tile](file-tile.md)): the trees stand where
they stood, with their ids, and only their sizes move. Version 12 added the van's lane class (issue
#172): its lanes and its level bit, which
the line names, so `pnpm map-diff` against the version-11 build (read as one of version 12 without
them) counts only the van's lanes as added, one per traffic edge, and each spot where the van
stands level as moved, its bit the only change, the Carabinieri's two spots with them; every other
value is version 11's.
Version 13 added the tractor's lane class (issue #173): its lanes, which the line names, so `pnpm
map-diff` against the version-12 build (read as one of version 13 without them) counts only the
tractor's lanes as added, one per traffic edge; the tractor never parks, so no spot moves, and
every other value is version 12's. The farm edges it works by are in no file: the game works them out where it reads them
([ADR 0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)).
Version 14 added the bus's lane class (issue #174): its lanes, which the line names, and the bus
stops, a field of the line, so `pnpm map-diff` against the version-13 build (read as one of version
14 without them) counts only the bus's lanes as added, one per traffic edge, and every stop as
added; the bus never parks, so no spot moves, and every other value is version 13's. Which lane a
stop serves and where along it is in no file: the game works it out where it reads it.

Version 15 gave each building its type, sign, disuse, shared walls, front and annex link in place of
its kind, facade style, ruin flag and tint (issue #159, [Building types](building-types.md)); the
farms, read off the types, and the wall lanterns moved with them, and every other value is version
14's.

Version 16 gave the tiles over Liguria's woods their cells' forest types (issue #213, [A
tile](file-tile.md)), so `pnpm map-diff` against the version-15 build (read as one of version 16
with none) counts only those cells, as `forest types`; every other value is version 15's.

Version 17 put each tile's walls in one list, each wall with a byte of what it says ([A
tile](file-tile.md)), in place of a list for walkers, one for vehicles and one for the shore, and
dropped `walls.counts`: `pnpm map-diff` against the version-16 build reads each kind's walls, levels
and order as they were.

Version 18 changed only the tiles' walls sections ([A tile](file-tile.md#the-walls-along-the-edges)):
`pnpm map-diff` against the version-17 build finds every value as it was.

## The baked tables

The baked tables are what the game would otherwise work out at load from the dense layers and the
vectors, which it now holds only near the player. Each is computed by the game's own code at build
time (one entry each in the registry of `src/tools/bake-landings.ts` and `src/tools/bake.ts`,
[Pipeline](pipeline.md)): the lanes by `bakeLanes` (`src/sim/lanes.ts`), the parked spots' level bits
and truck bit by `bakeParked` and the Carabinieri's cars by `bakeCarabinieri`
(`src/sim/parking.ts`), the water's floor by `bedOf` (`src/sim/water/channel.ts`; it is kept on each
water piece in the tiles), the farms by `bakeFarms` (`src/sim/population/farms.ts`; each in the tile
that holds its building's centre), the lamps by `bakeLamps` (`src/render/sky/lamp-places.ts`; each in the
tile that holds it), the road tunnels' mouths by `bakeMouths` (`src/render/mouths/index.ts`) and the
bells by `bellsOf` (`src/tools/bells.ts`). `src/tools/__tests__/bake.map-test.ts` runs them again on
the shipped map, refits the place over the joined heightmap's listed nodes and checks `derived`'s
copies against the whole map's vectors, so a change to that code fails `pnpm test:map` until `pnpm
map` bakes the tables again; `cesena-bake.map-test.ts` does the same for Cesena in a process of its
own (a process loads one map), so a change needs `pnpm map --region cesena` too. `bake.test.ts` and
`cesena-bake.test.ts` bake again only the parked spots, water beds and farms within 1 km of Monzone
station and of Cesena's start, so `pnpm test` already fails on most such changes (the lanes, the
Carabinieri's cars, the lamps, the bells and the mouths are worked out map-wide, and only the map
checks catch them; `tunnels.test.ts` bakes the SR445's, the 196 m track's, the 87 m path's and Pieve
San Lorenzo's underpass's mouths again).

## The vectors in the tiles

A feature lies whole in every tile it comes near, so a tile's vectors repeat their neighbours', the
areas most: the box of one forest can reach half of the tiles, and its rings with it.
