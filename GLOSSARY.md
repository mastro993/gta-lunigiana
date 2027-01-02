# Grand Theft Auto: Lunigiana

An open-world crime action game in the style of Grand Theft Auto, set on a real map of Lunigiana built from open survey data. These are the project's own words; `docs/` says how each thing behaves.

## Map build

**Bake**:
A table the map build works out by running the game's own code on the provisional map, because it reads what the game holds only near the player; the provisional map leaves it empty. A bake reads the provisional map and the whole map's vectors, never another bake. A table the game can work out where it reads it (a parked car's rest, a walk edge's residents, a farm's centre) is no bake: the map keeps none.
_Avoid_: derived (the global file's table for readers far from the player, which also holds copies that are not bakes), precompute, cache

**Worked out when read**:
A per-place answer the game computes where it reads it, near the player, with the code the build would bake it with (a parked car's rest by `restOn`, a walk edge's residents by `residentsAlong`, kept in a memo per edge, a farm's centre by `buildingCentre`), instead of reading a table of a map file: the map keeps none. It reads only resident tiles.
_Avoid_: lazy, on-demand, computed live

**Landing**:
Where a bake's value goes in the map: a key of the global map or of one of its records (`derived.mouths`, `spawns.carabinieri`), or in the tiles: the water's floors on the water pieces, and the farms and the lamps, each in the tile that holds its point with its index in the whole map's list, as the trees lie. The provisional map holds each landing's empty value.
_Avoid_: target, destination, slot

**Map inputs**:
The files whose change can move a built map: the raw lock, the parts' manifests, every file whose code the build's programs import (`mapInputs` in `src/tools/map-key.ts`; a type alone is not one) and the npm code they run.
_Avoid_: map sources (the surveys and OSM in `data/raw`), dependencies

**Map key**:
What a map is built from, as one hash: the code its programs run, tree-shaken and minified, the raw lock's hashes and the parts' manifests (`mapKeys` in `src/tools/map-key.ts`). Two checkouts with one key build the same map, so the store and CI keep each map under its key. A comment or a type in a map input moves no key.
_Avoid_: cache key, map version (the format version), build hash (what the built map holds)

**Cut**:
A map cut into its tiles, its baked tables still empty: what the build's long stage leaves for the bakes, kept under a key of its own.
_Avoid_: draft map, intermediate map

**Store**:
The machine's folder of what any checkout downloaded or built (`src/tools/store.ts`, `~/.cache/gta-lunigiana`): raw inputs by their hash, maps, cuts and baked tables by their keys, and the tests' passes and code keys. Deleting it costs time and nothing else.
_Avoid_: cache (the service worker's, CI's), registry

**Map change**:
A change to a map input, which can move what a built map holds. Its rules are in [Every map change](docs/standards/map.md#every-map-change), its steps in the `map-change` skill ([.claude/skills/map-change/SKILL.md](.claude/skills/map-change/SKILL.md)).
_Avoid_: map update, map edit (the built files are never edited by hand)

**Map stamp**:
The note a build leaves beside a map's tiles (`stamp.json`): the map key it was built from, the commit it started on, whether it is dirty (a map input had uncommitted changes then, untracked files included), and the build hash. A map is the one a checkout builds when its key is the checkout's.
_Avoid_: BUILT_FROM, build info, map version (the format version); not the build hash stamped into each `.bin` file (`stampMap` in `stamp-map.ts`)

**Provisional map**:
The map as cut, with every bake still empty, handed to the game's code during the build so the bakes can run on it.
_Avoid_: draft map, unbaked map, partial map

## Parts

**Seam**:
An edge of one part's rectangle or mask that another part's play area joins, so it is no edge of the outline: roads, water and houses run across it. Until the later part joins, the edge is outline, and each road that crosses it is capped there.
_Avoid_: Border (a comune's or a region's), join, edge (any side of a rectangle or a mask)

**Bend**:
A stretch of a part's mask pushed out round a drivable road loop or a cluster of houses that the footprint critic found cut: the road's centreline buffered by half its class width and 12 m, united with the mask and simplified to 5 m again. It only adds ground.
_Avoid_: Detour, bulge, notch (a run of unlisted tiles)

**Runbook**:
The numbered steps a new map part, region or biome follows, from its headroom to its PR, each a command or action with its done-check: the `map-part` skill ([.claude/skills/map-part/SKILL.md](.claude/skills/map-part/SKILL.md)), which hands each build to the `map-change` skill. Its rules are in [New map part or biome](docs/standards/map.md#new-map-part-or-biome). Issue #3 keeps the extent and the order of the parts.
_Avoid_: playbook, checklist (a part issue's acceptance list)

**Opening round**:
The one round of questions to the user that starts a map part or biome, before its first fetch: every open product question its issue leaves after a read against the settled decisions, and whether to pin its inputs when they are final. That answer covers each `pnpm pin-raw` of the part.
_Avoid_: kickoff questions, check-in (a question asked mid-run)

**Headroom**:
How far a map stands under its scale limits after a change, as a share of each: the build's peak against 3 GB and the largest tile against 0.7 MB. Each map PR states it; under 10% on either, the next part waits for an engine issue to land.
_Avoid_: margin, slack, budget. Not the clearance under a bridge's deck or a tunnel's arch (`deck-walls.ts`, `bores.ts`).

**Stream**:
One agent's line of work on its own worktree and branch, beside others on the same repository: a part, a fix. `pnpm install --frozen-lockfile` and `pnpm maps` set up its worktree.
_Avoid_: lane, track, job (CI's). Not a watercourse's stream, nor the tiles' streaming (`src/stream.ts`).

**Survey reach**:
The ground a survey applies on: for each CTR 1:10 000 section and each DBT comune the parts' manifests list, the listing part's rectangles less every earlier part's, joined over the parts that list it (`sectionReach`, `comuneReach` in `reach.ts`). A survey's mapped zones drop the later sources' buildings only there.
_Avoid_: Coverage (what `pnpm coverage` tallies), extent

## Map access

**Listed tile**:
A tile the map has a tile file for. A region whose parts make an L lists none in the notch.
_Avoid_: tile on the map, existing tile

**Map source**:
Where one run of the game, a test or a tool gets its map files: the global file, once, before the map is read, and any listed tile a lookup needs that is not resident. A run has one map, chosen before anything reads it. It may come from the disk, the download, the provisional map or an edited map.
_Avoid_: loader, provider, store, map backend

**Resident tile**:
A listed tile that the host has handed over and not yet let go. Which tiles are resident is the host's business alone: no answer the game gives depends on it.
_Avoid_: loaded tile, cached tile, streamed tile

**Tile worker**:
The browser worker that decodes the tile files which come while the player moves, off the main thread, and posts each back in parts the page puts together; without one, or when it fails, the page decodes them.
_Code_: `src/tile-worker.ts`, `src/tile-decoder.ts` · _Avoid_: worker (alone: the service worker keeps the files), decoder thread

**Step reach**:
The square round the player, 600 m either way, whose listed tiles are resident before each step; nothing the sim steps reads the map beyond it.
_Code_: `STEP_REACH` · _Avoid_: load radius, view distance (what is drawn), stream range (what the host fetches, farther out)

**Frozen**:
Said of a vehicle more than 500 m from the player along either axis: nothing steps it and its state stays exactly as it was, until the player comes back within reach. Back in reach, it first floats on any water that rose round it meanwhile.
_Code_: `FROZEN_BEYOND`, `inReach`, the `Frozen` tag · _Avoid_: asleep (a vehicle in reach at rest, which costs nothing until touched), despawned

**Read reach**:
How far from the player the map an answer reads can lie: how far its reader stands from the player, plus how far round its point it reads (a walk edge's residents for a walker 250 m out: 549 m). An answer whose read reach is inside the step reach is worked out when it is read; one beyond it is a bake ([ADR 0009](docs/adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)).
_Avoid_: range, radius, reach (alone: a wall's, an animal's and a query's are other distances)

## Map files

**Map file**:
One of the files a built map ships as: the global file or a tile file.
_Avoid_: bin, map blob

**Global file**:
The map file holding everything sparse and topological (roads' attributes, the graph and its lanes, the parked spots, the railway, the tile list, the baked tables that readers far from the player need) and the coarse grid, read once at load. It grows by the graph, the roads' attributes, the spots and the POIs: no per-place table that the game works out where it reads it, or that lies in the tiles, is in it.
_Avoid_: main file, index file

**Tile file**:
The map file of one tile: its square's dense layers, the vectors round it and the farms and lamps that stand in it, read as the player nears it.
_Avoid_: tile (alone, when the file and not the square is meant), chunk

**Line**:
The JSON line that opens a map file: what is sparse in it, and how many values each of its sections holds.
_Avoid_: header, JSON header

**Section**:
One packed run of integers after a map file's line, holding one array of the map, one field of a baked table's entries (the parked spots' flags), or every xy array of a tile's vectors. A layer may span several sections (a tile's walls: their steps, coordinates, ids and levels).
_Avoid_: part (a part is a piece of a region), chunk, layer, block

**Layout**:
The ordered list of sections one kind of map file holds after its line, each with how many bytes a value takes.
_Avoid_: schema, file order, spec

**Format version**:
The number a map file carries saying how its line and sections are laid out; the game refuses a file of any other.
_Avoid_: map version, schema version

**Guess**:
A tree's place as its id alone gives it, as the scatter numbers and places trees: a lattice cell's or an olive cell's jittered point, the centre of a 4 m cell's south-west pixel; and a lattice tree's crown as a closed wood gives it, half the way to the nearest lattice point round its own. A tile file stores each tree's place and crown as their offsets from its guess (`tree-guess.ts`), so a tree on its guess costs almost nothing; its height has none.
_Avoid_: prediction, expected position

**Free wall**:
A wall that is no whole edge of a building or a barrier its tile holds (a cliff's, the water's, a piece of an edge a road opens), so the tile file stores its coordinates; any other wall is stored as its step along those edges (`wall-edges.ts`).
_Avoid_: loose wall, other wall

**Upgrader**:
What reads a map file one format version back as one of today's, so two builds either side of a format change can be compared.
_Avoid_: migration, converter

**Overview**:
The full map's picture of the whole play area, painted once by the map build beside the tiles (`overview.png`, `src/tools/overview.ts`).
_Avoid_: world map image, thumbnail

**Small overview**:
The overview at half its size each way in 64 colours, which the full map shows first and keeps where it is as sharp. The page's build makes it from the overview (`src/tools/vite-overview.ts`), so it is no map file.
_Avoid_: preview (the build's `preview-map.ts`), thumbnail, low-res map

## Map checks

**Known limit**:
A new part's failure of a map check left after three rounds of fixes, each a rule for every feature alike, which the user accepted (issue #20): the check lists it by OSM id with the reason no rule clears it and asserts that it still fails, so a fix fails the check until the item is dropped; every other failure still fails.
_Avoid_: exception, exemption, allowlist, known misread; left out (a kind of feature a check's rule passes over, never one feature named by id)

**Slice**:
One of the files a map check too slow for one file is cut into (`ground-slice-1.map-test.ts` and `ground-slice-2.map-test.ts`): each takes its own share of the check's items (the ground slices walk all the points and compare their own blocks of them, to the inputs the whole check had; the chunk tiles' slice file K takes the spots k with k mod 4 = K − 1), so together the slices cover every item exactly once, and a test in `pnpm test` fails when a slice file is missing.
_Avoid_: part (a part is a piece of the map), chunk, shard (CI's own split of the map checks across runners)

## Ground

**Ground**:
Where things stand at a point on one of its levels, in metres above sea level: the terrain, a road, a deck, a tunnel floor or a platform. A person's or an animal's is its footing, a vehicle's its wheels' ground.
_Avoid_: Surface (that is the material underfoot), floor, height

**Terrain**:
The land as its mesh is drawn, each 4 m cell split along its south-west to north-east diagonal.
_Avoid_: DEM, heightmap (those are its sources), ground

**Terrain ceiling**:
A height the terrain stays under all over one 80 m block of a resident tile, so a march over it reads the terrain only where the line is lower (`terrainAgainst` in `src/render/terrain-ceiling.ts`).
_Avoid_: max height alone, bound, roof

**Canopy**:
The height of what grows over the terrain, in 2 m cells, from a region's best canopy source (a surface model less the terrain, or the woods' polygons as a flat canopy where none covers it): it decides where trees stand and how tall they are ([ADR 0004](docs/adr/0004-trees-from-canopy-height.md)).
_Avoid_: Tree cover (a land cover class, such as WorldCover's), CHM, woods (the land cover's polygons)

**Pinned canopy**:
The canopy the `fetch-*` tools build from a region's canopy sources, best first (a surface model less the terrain), cut per terrain tile and pinned in `data/raw` beside the DTM crops.
_Avoid_: Canopy raster, CHM

**Flat canopy**:
The canopy the map build fills where no source covers a cell: the woods at one height and the olive groves at another, from the build's own areas. It holds no treetops.
_Avoid_: Fallback canopy, default woods

**Canopy chain**:
The canopy sources the pinned canopy reads, in order, each only for the pixels the ones before it leave (`canopy-sources.ts`): in Lunigiana, Regione Toscana's 2021 surface model, then the LiDAR sheets a part's manifest lists under `canopyLidar`, then CHMv2; on Cesena, CHMv2 alone.
_Avoid_: Canopy fallback

**Canopy gate**:
The test that measures a candidate canopy source: on three Tuscan LiDAR sheets with a valley floor, on the whole sheet and outside the woods, at least 85% of its tree pixels are tree in Regione Toscana's 2021 canopy (its precision), and it finds at least 85% of that canopy's tree pixels (its recall) (`node src/tools/canopy-gate.ts`). A source that fails it joins the canopy chain only by the user's choice, as Lunigiana's LiDAR sheets and CHMv2 did.
_Avoid_: Liguria gate (it measures any candidate)

**Treetop**:
A cell of the pinned canopy, 3 m or more, where a tree may stand, that none of its eight neighbours tops: where the scatter gives a lone tree or a hedgerow's crown its own tree when the lattice puts none near it.
_Avoid_: Peak, local maximum (its definition, not its name)

**Tree size**:
A tree's height over the ground and its crown's radius, which the canopy gives, each to the decimetre, packed in the tree's third value as height × 128 + crown (`treeSize` in `src/sim/map/kinds.ts`).
_Avoid_: Scale (the random 0.8–1.3 it replaced)

**Tree site**:
What a tree's place makes it, worked out at the chunk's build (`siteAt` in `src/render/tree-species.ts`): its kind, whether it stands in a wood, whether it is a snag, its phase height, its ground face and its site shapes.
_Avoid_: Tree kind (one part of it)

**Tree kind**:
What a tree is drawn as, one of `KINDS` (`src/render/tree-species.ts`): chestnut, broadleaf, oak, hop-hornbeam (`hornbeam`), alder, robinia, holm oak (`holm`), beech, conifer, pine, olive, poplar or willow. A kind may stand for several species (the oak for the downy, sessile and Turkey oak), and the broadleaf is the rest no other kind names (ash, cherry, maple, hazel). The broadleaf, oak, hop-hornbeam, alder and robinia stand on the chestnut's models, each with its own colours and days; the holm oak has the chestnut's crowns in models of its own, with no bare tree inside.
_Avoid_: Species (the inventory's and the survey's, which a kind groups), broadleaf for every broad-leaved tree (the land cover's broadleaf wood holds every kind but the conifers)

**Site shape**:
How a tree's ground and the trees round it shape its crown (`src/render/tree-shape.ts`, held in its tree site as a lean and a flatness): a lean downhill on a slope steeper than 30%; near the treeline or on a crest a crown flatter and wider, its tree's height kept, leaning downwind; at a wood edge a lean out to the open. Its leans add to the seed's, within 4°; a mirror's are its tree's, mirrored. An olive takes none.
_Avoid_: Site (the whole tree site), wind lean (the shader's bend, `LEAN` in `surface.ts`), tilt

**Wood edge**:
Where a wood's living tree stands open: its neighbours within `EDGE` (14 m) leave a gap of half its round or more, and it leans out toward that gap's middle, up to 4° with its seed's lean (`edgeOf` in `src/render/tree-shape.ts`). A snag, a tree out of the woods and one with no neighbour at all have none.
_Avoid_: Forest edge, treeline (the height where the woods give out), clearing

**Forest type**:
What Regione Liguria's Tipi Forestali map a wood as, one of `FOREST_TYPES` (`src/sim/map/forest-types.ts`), named after its main tree and, after a dash, its second (`chestnut-pine`): the tiles hold it by land-cover cell (`forestTypeAt`), and a tree standing in one is drawn at its shares of the tree kinds (`FOREST_MIXES` in `src/render/forest-kinds.ts`). Off Liguria's woods there is none.
_Avoid_: Wood type (the land cover's broadleaf, conifer or mixed wood), species (a tree's), stand (the trees round a tree, `standOver`)

**Riparian kind**:
A poplar or a willow: on Lunigiana's map, the kinds a tree with no forest type mapped, in a broadleaf or mixed wood or out of the woods, is at `RIPARIAN`'s share whatever its species, within its reach of the bank of a stream 4 m wide or more or of a river polygon; a conifer wood's trees stay.
_Avoid_: Bank tree (the scatter's old trees along the banks, deleted with the canopy's first slice)

**Variant**:
One of a tree kind's 3–4 low-poly models, built in unit crown space and picked by the tree's seed through its age class (`src/render/tree-models.ts`).
_Avoid_: Model (the whole tree as drawn), shape (the crowns before variants)

**Leaf clump**:
One of the bunches a round crown's leaves gather in, swelling out of the crown's core inside its hull (`src/render/leaf-clumps.ts`). Surface detail draws a finer pattern on their faces.
_Avoid_: Blob, tuft (the grass's, and a bare tree's twigs)

**Age class**:
A variant's age, young, grown or old (20, 60 and 20% of the trees): its form and its trunk's girth show it, never its height, which is the canopy's.
_Avoid_: Size class, scale

**Bare tree**:
The trunk, forked branches and twigs a deciduous variant holds inside its leafy crown all year: what shows when the tree shader shrinks the leaves away out of leaf.
_Avoid_: Bare twin (the separate out-of-leaf model it replaced), bare crown (the twigs' colour, `bareCrown`), winter model

**Snag**:
A dead standing tree in the woods, 7.2% of their trees: a trunk and broken branch stubs, no crown, no season, still in the wind, hiding nothing from the sight lines.
_Avoid_: Dead tree (an oak holding its dead leaves is alive)

**Season front**:
A season's front on a day (`Front`): the height (m a.s.l.) a deciduous kind's leaf-out, the leaves' colouring, their fall or a flowering kind's flowering (the chestnut's or the robinia's) has reached, and how far it moves a day, up the slopes in spring and down them in autumn (`seasonOn` in `src/sim/sky/leaves.ts`). A tree meets it when it passes the tree's phase height, up to `DRAW` days early or late by its seed.
_Avoid_: Front alone (a building's), season line, phenology date (a station's, which the fronts are fitted to)

**Tassel**:
One flower of a flowering crown, a chestnut's catkin or a robinia's white cluster, as the tree shader draws it: a mark hung down a face in flower, at a place of its own in each 0.25 × 0.31 m cell, over the face's own leaves (`TASSEL` in `src/render/sky/season.ts`).
_Avoid_: Blossom (all of a crown's flowers and their colour, `vBlossom`), flower (the ground cover's)

**Phase height**:
The height at which a tree or a terrain cell meets the season fronts: its ground's height, `ASPECT` higher on a face turned full north, so a north face turns later in spring and earlier in autumn. A tree carries it in whole metres in its instance colour's first value (`treeValues`), a cell in its `litter` (`litterOf`).
_Avoid_: Aspect height, effective elevation

**Snow aspect**:
How much lower the snow line stands on a face than on level ground, m for each unit of the face's normal's north part, higher on a south face (`snowAspect` in `src/sim/sky/climate.ts`, `uSnowAspect` in the shaders): MODIS's over Lunigiana by month, from 197 in mid-March to 901 in mid-December.
_Avoid_: Aspect alone (a face's compass direction)

**Ground face**:
The north part of a tree's ground's unit normal, −1 to 1 (`TreeSite.north`, from the 20 m square under it; an olive's 0): its crown holds snow the snow aspect lower for each unit of it, as the ground does, and a wood's tree on a south face stands exposed to a drought. A tree carries it as the share in its instance colour's first value.
_Avoid_: Face alone (a crown's mesh faces, which colour face by face), aspect (the ground's, by triangle), northness (the slope's share falling north, which sets the kind and the phase height)

**Exposure**:
How much of a summer drought a tree shows, 0 to 1 (`exposureOf` in `src/render/tree-species.ts`, held in its season code): all of it at 200 m and under, none at 1000 m; in a wood all of it on a south face and a third elsewhere; none for a poplar or a willow, which drink from their streams or the ground water; an olive a third wherever it stands. Its crown browns by it times the woods' dryness.
_Avoid_: Drought stress, sun exposure, `uExposure` (the light's)

**Dryness**:
How dry the woods are, 0 to 1 (`drynessOf` in `src/sim/water/flow.ts`): how far the catchments' soil store has run under `DROUGHT.from` toward `DROUGHT.full` at its lowest this season (`Rivers.low`: scorched leaves do not green again), eased in over the three weeks from 1 May, held to 10 November and eased out over the three weeks after; none in a usual summer.
_Avoid_: Drought (the season it shows), wetness (the ground's, from the rain)

**Gust front**:
The crowns' gust as it rolls downwind across the woods at the wind's speed (`GUST_FRONT` and `rollGusts` in `src/render/sky/surface.ts`): a tree meets it later the further downwind it stands, 40 m a wavelength, up to about 4 m early or late by its place; as the wind turns, the front swings round the player (`rollGusts`), not round the map's origin.
_Avoid_: Wind wave, gust alone (a tree's two sines)

**At grade**:
On the level of the terrain: a road that is neither a bridge nor a tunnel, or the ground with no deck or tunnel taken into account.
_Avoid_: Ground level, flat

**Deck**:
The level a bridge carries, its road's or its track's top.
_Avoid_: Bridge (the whole structure), span

**Support**:
What holds a bridge's deck up, laid out by the map build (`src/tools/supports.ts`): an abutment at each end, piers between them, a pair of columns where no pier fits, and a masonry bridge's arches.
_Avoid_: Pylon, pillar, leg

**Run** (of a bridge):
The pieces OSM cuts one bridge into, joined end to end again (`runsOf`), along which its supports are laid out.
_Avoid_: Viaduct (any long bridge), chain (a road's pieces at grade and lifted, fitted together)

**Hump**:
A bridge deck's profile rising over the sample where a clearance bound that the deck carries to its ends is held, instead of the whole deck lying on a straight line between its ends (`deckKnots`): the fit humps a deck where the road beside it would climb past its class's grade.
_Avoid_: Bump, hill, arch (a tunnel's or a bridge's shape in the render)

**Stub deck**:
A bridge deck with an end that no drivable road reaches, at the road's own end or partway along it, so nothing drives on from there: `ground.map-test.ts` makes no pass from that end.
_Avoid_: Dead-end bridge, spur

**Mouth link**:
A drivable road's piece at grade no longer than the shortest vehicle (2.9 m) that joins a drivable bridge's end to a drivable tunnel's mouth and meets no other drivable road: the joint of the two, along which the deck's parapets run on to the mouth (`mouth-links.ts`).
_Avoid_: Stub (a stub deck is a deck no road reaches), approach (a way at grade that meets the ground)

**Tunnel floor**:
The level a tunnel carries, under the terrain.

**Platform**:
A station platform or rail-level walkway whose top is ground.

**Profile**:
A road's or a track's elevation along its line, one value per vertex.
_Avoid_: Z, elevation line

**Road lift**:
How far a road's surface stands over its profile, by road class (`ROAD_LIFT`).
_Avoid_: Lift (a ski area's aerialway)

**Drape**:
How a road's ribbon at grade is drawn on its road's surface where the terrain would stand through it between its corners: cut along the terrain's folds, each piece on the surface (`drape`); a painted line lies on its ribbon as drawn the same way (`layOver`).
_Avoid_: Conform, project, snap

**Walkers' verge**:
How far either side of a deck or a tunnel's line someone on foot is still on its level.
_Avoid_: Sidewalk, kerb

**Walk line**:
The line people walk along each way, so far off its middle on either side: a road's verge, near the middle of a path, inside the railings on a bridge, drawn in toward one on the ways that lead on to it (`walkPoint`).
_Avoid_: Sidewalk, walk lane

**Railing**:
The low wall drawn along either edge of a road's or a track's bridge's deck (`src/render/railings.ts`), open where a way on the deck's level joins it. Nothing stops at the drawing itself: cars stop at the parapet, the map's wall on the same line, and people walk inside of the parapet and round its end, though one knocked against it goes through.
_Avoid_: Parapet (the map's wall, open in more places), guardrail, fence

**Ground's climb**:
The grade of the survey's ground along a road between the points 40 m either side of it, on its smoothed profile, the window cut at a chain's end (`climbOf`): a road's grade limit rises to 1.5 times it where it is steeper than its class's grade, up to the class's relaxed grade, so the road lies on its hillside as the survey reads it and bridges a low, short step (an unmapped bridge's gap, a wall its line crosses) at its class's grade. Motorways, trunk roads and the rail keep their own grade.
_Avoid_: Slope (the terrain's across a cell), gradient

**Approach**:
The way at grade that leads onto a deck or into a tunnel and meets it at its level: a road's, and since issue #19 a path's or steps', which closes its offset from the terrain at its class's grade from the deck's level until it meets the ground. A path or steps at grade passing under a deck or over a bore is fitted the same way from its clearance there (issue #20), approach or not.
_Avoid_: Ramp (a motorway or trunk link), access, lead-in

**Core shoulder**:
The part of a road's or a track's core past its carriageway's edge, 2.3 m on either side: a way sinking beside it into a tunnel's mouth or under a deck takes the grid nodes there (`flatten`, src/tools/terrain.ts).

**Deck fork**:
A road's bridge leaving another from a vertex they share, at the other's level until its line leaves the other's surface (src/tools/deck-forks.ts).

**Indoor end**:
The end of a path's or steps' bridge or bore at a lift that joins it to ways on another level, or at a door no way goes on from: the build gives it a node of its own and lets the fit set its level, as neither the ground nor the street over it does (`indoorEnds`).
_Avoid_: Shaft, mouth (a bore's end in the open)

**Junction overlap**:
The stretch of a road at grade, from its junction with a road at grade fitted before it, across that road's surface (within w/2 + `ROAD_PAD` of its centreline): it keeps that road's level there and climbs or falls only from its edge (`overlapsOf`, `overlapPins`), so the two meet on one surface. A road still on the surface at twice that reach runs along it and has none, a road carrying on a road that ends at the junction, or passing a side road that ends there, meets no surface at that end (`metOn`), and one the fit cannot leave within the relaxed grade limit lets go (`stuckOverlaps`).
_Avoid_: Junction apron, mouth (a tunnel's)

**Twin carriageways**:
Two carriageways of one road, each its own oneway way, that overlap in plan: they keep within 1.5 m of each other's level where they overlap (`TWINS`).
_Avoid_: Dual road, double road, parallel roads

**Twin track**:
A track running beside another of its kind (both on bridges, both in tunnels or both at grade) on one formation, no gap over 6 m between the tracks lying from one to the other, whatever their headings (farther apart, within 15° of parallel and parting by a 2:3 bank): the one fitted later keeps to the other's level.
_Avoid_: Double track, parallel line

**Knot**:
A sample of a deck's profile where its shipped line bends to keep to its twin track, or one of the deck's ends: the deck runs straight from knot to knot.
_Avoid_: Vertex (OSM's), bend (any change of grade)

**Ground model**:
The one set of rules that turns ground data into the ground at a point, for the game, the map build and the tests alike.

**Ground data**:
What the ground model reads: the terrain's nodes, the roads' segments with their profile, lift and walkers' verge, and the platforms.
_Avoid_: Surface source

## Standing and rolling

**Footing**:
The ground under a person or an animal, on the level it is on: a bridge's deck, a tunnel's floor, a platform or the ground at grade. On foot it is what they stand on; swimming, where its feet hang in the water, 0.7 of its height under the surface and never under the bed; for the player driving, the ground under the vehicle or train they drive. Every person and animal always has one.
_Avoid_: level (reserved for whether two things meet), standing height, ground (for a body on foot)

**Wheels' ground**:
The ground a vehicle's wheels stand on, on the level it rolls on; the vehicle's counterpart of a footing.
_Avoid_: vehicle level, chassis height

## Meeting

**Level**:
The height a body or a wall is judged at when it meets another, m a.s.l.: a person's or an animal's footing, a vehicle's wheels' ground (pitched), a train car's rail head, a wall's own. Bridges, underpasses and tunnels put several levels over one point of the map.
_Avoid_: height, z, elevation, floor

**On one level**:
Two levels standing within 2 m of each other. Bodies meet, and a wall stops a body, only on one level.
_Avoid_: same height, same floor, level with

**Meet**:
What two bodies on one level can do at a point: touch, see or scare each other, get in. Bodies not on one level pass as if the other were not there.
_Avoid_: collide (only one kind of meeting), interact

**Breach**:
The gap a vehicle or a blast leaves in a fence or a hedge it breaks, with the trees the blast felled (`Breaches`): people, animals and vehicles pass and see through it, until it mends once the player is far off.
_Avoid_: Hole, opening (a gate's, or a way's through a barrier)

**Felled tree**:
A tree a blast brought down (`src/sim/felling.ts`): it lies where it fell and stops no one, a stump where it stood, until its breach mends.
_Avoid_: fallen tree (a snag is dead, not felled), destroyed tree

**Wildfire**:
Fire on the land, lit by a blast and spreading over dry vegetation in cells of 4 m (`src/sim/wildfire.ts`). The ground it leaves is burnt until it mends.
_Avoid_: flames (what is drawn on a burning cell), a wreck's fire, the small fires a blast leaves

**Scorch**:
What a wildfire's burning cells do to who and what stands in them: they take health from people and damage vehicles.
_Code_: `Scorch` in `src/sim/systems/scorch.ts` · _Avoid_: burn (what the ground does)

**Point level**:
A level taken as one height over the whole body: a person's, an animal's, a train car's, a wall's.

**Pitched level**:
A road vehicle's level: its wheels' ground under its middle, rising or falling along its axis with its pitch, so its two ends can stand metres apart on a steep lane.

**Level toward a point**:
A road vehicle's level as read toward a point: along its pitch out to its bumpers, and past a bumper rolled on over the ground along its heading, as its wheels would find their way onto a deck or into a tunnel. Never read sideways: the ground beside a vehicle is not what it stands on.

## Tunnels

**Mouth**:
An end of a tunnel's line that no other line in a tunnel (a building passage among them) goes on from or runs through: where a road or the railway enters the hill. Where only a building passage goes on from a road tunnel's end, no portal stands, but its floor and its bore walls stop there as at a mouth (`mouthAt` in `ground-buckets.ts`, `bore-walls.ts`).
_Avoid_: Portal (that is what stands there), entrance, tunnel end

**Hill's face**:
The slope the terrain model reads over a cutting before a tunnel's mouth, where the ground falls away along the line more steeply than any pass's grade limit (20%): a rail tunnel's mouth takes the ground at its foot, unless the ground past the foot climbs back by half the face's height (a gully's floor, crossed on a bank).
_Avoid_: Head wall (that is what stands there), cutting

**Portal**:
The arched face wall and its throat that stand round an open mouth the hill rises high enough over: the road or the track is seen running in under the throat, as far as the dark at its far end.
_Avoid_: Mouth, arch

**Head wall**:
An underpass's plain face wall over a flat-lintelled opening, with its throat behind it, at a mouth under a bank too low for a portal.
_Avoid_: Portal, low portal

**Open mouth**:
A mouth where neither a portal nor a head wall stands.
_Avoid_: Bare mouth, missing portal

**Throat**:
The lined box a portal or a head wall runs back into the hill round its mouth, until the hill stands over it; the terrain inside it is not drawn (`render/throats`).
_Avoid_: Box (alone), gallery, lining

**Bore**:
A road tunnel's cross-section and the dark walls along it through the hill.
_Avoid_: Tube, tunnel walls

**Bore wall**:
A walk and drive wall along a bore's side where its dark wall is drawn, 1 m past the carriageway (`BORE_KERB`) on the floor's level (for people up to 1.75 m under it, `WALK_SINK`): it stops the cars and the people in the bore and no one on the hill over it (`bore-walls.ts`).
_Avoid_: Tunnel wall, kerb wall

**Room**:
Where a car has the way round a road on its level, which a bore wall never closes: a bore's out to its walls (`SLACK`, 0.15 m, short of them, so its own walls stand), another road's its carriageway, each ending square where its road ends on a road running on through, and a bore's at a joint of bores, where the joint's disc, out to the narrowest one's walls (SLACK short of them), joins them (`bore-walls.ts`).
_Avoid_: Space, clearance (that is a portal's, `clearance` in src/render/mouths/clear.ts)

**Shelter**:
What keeps the weather off. The ground on a road tunnel's floor, a building passage's road and under a bridge's deck lies dry and bare (`sheltered` in src/sim/sky/underfoot.ts). For the listener, as the audio hears it: how open they are to the sky, which a road tunnel's bore takes to nothing over its first 50 m from a mouth (the wind, rain, cricket and cicada beds and a car roof's drumming falling silent), and how covered they are by a bridge deck over them wider than 6 m, which takes 6 dB off the rain (`Shelter` and `SHELTER` in src/audio/director).
_Avoid_: Cover alone (that is the deck's share of it), roof (that is the car's drumming), indoors

**Stand back**:
A portal set into its tunnel along the line, away from its mouth, to keep clear of the roads round it.
_Avoid_: recess

**Buried mouth**:
A mouth where the map's ground already stands the bore's clear height over the road, its ramp not in the ground, which leaves that mouth open.
_Avoid_: Sunken mouth, underground portal

**Covered way**:
A stretch of a tunnel by its mouth under a house standing at the road's level, which leaves that mouth open.
_Avoid_: Arcade, building passage (that is a tunnel through a house)

## Ski area

**Piste**:
A downhill ski run: an OSM `piste:type=downhill` way widened to its piste width and drawn as a `piste` area, grass with no trees, over the woods and under every other cover; snow lies on it as on all ground. Uphill, nordic and sled tracks are no pistes. The `piste` area also carries the lift corridors.
_Avoid_: Slope (the ground's), run, trail, winter-sports area (`landuse=winter_sports`, the whole polygon, which the map leaves out)

**Piste width**:
How wide a piste is drawn, m: the width of the tree-free cut the way runs along, measured on the summer orthophotos and kept per OSM way (`PISTE_WIDTHS`), or the table's median (`PISTE_WIDTH`) for a way not in it; a stretch of a way between two of its nodes may have its own (`PISTE_LEGS`).
_Avoid_: Piste size

**Lift corridor**:
The tree-free cut under a lift's line: a `piste` area as wide as the lift's shape measures on the orthophotos (`LIFT_CUT_WIDTHS`: ropeway 13 m, tow 6 m, carpet 6 m), made by `liftCuts` for every drawn lift, so no tree stands under a rope. It clears the woods and nothing else.
_Avoid_: Lift cut (`liftCuts` is the function), ski run, piste (a downhill way)

**Lift**:
An aerialway of a drawn kind (`LIFT_SHAPES`), static: a chair lift, gondola or cable car (ropeway) is two ropes on masts, a drag lift, T-bar or platter (tow) one rope on low poles, a magic carpet (carpet) a belt on the ground, each with a lift station at its ends. A lift is a `Lift` of the global map, in no tile.
_Avoid_: Cableway, ski lift, aerialway (OSM's key), barrier (the map's walls)

**Pylon**:
A mast or pole a lift's ropes run over: OSM's `aerialway=pylon` nodes on the way where it has them, else spaced along it (`PYLON_SPACING`).
_Avoid_: Tower

**Lift station**:
The low-poly building at an end of a ropeway or tow, which the lift's `stations` flag draws unless a building stands within `STATION_ROOM` of that end (OSM maps Zum Zeri's stations as buildings); an end without one has a mast, where the ropes end.
_Avoid_: Terminal, railway station (a stop on the line)

## Water

**Sea**:
The still water at 0 m seaward of the coastline, an area kind of its own (`sea`): a water, as a lake is, cut into sea pieces, with no tide, waves or current (its **Swell** is drawn only).
_Avoid_: Ocean, sea area (that is one of its pieces)

**Sea piece**:
A connected piece of the sea within one tile's square cut to the map's bounds (a tile may hold more than one), a water area at 0 m: the sea is its pieces, one water, so a swimmer in one heads for the coast in any of them.
_Avoid_: Sea tile, sea polygon

**Coastline**:
OpenStreetMap's `natural=coastline` ways chained into lines, the land on their left: what the terrain's sea step fills from and, led round the beaches it cuts (`aroundBeaches`), what the build closes the sea pieces from.
_Avoid_: Coast (a sea piece's shore edges), shoreline

**Coast**:
A sea piece's edges that are its shore, an islet's included: every edge but the cuts along a tile's side or the map's bounds, where the sea goes on, and the closures across a river's or a lake's mouth, where the water goes on into the river (`coastOf`).
_Avoid_: Coastline (that is OSM's line the build closes the pieces from), shore edge

**Bank**:
A still water's edges that a body in it heads for to get out (`Pool.banks`, from `edgesOf` and `coastOf` in `banks.ts`): a lake's edges less the cuts along a tile's side or the map's bounds, the sea's coast, or all its edges where it has none. `shoreward` gives the way to the nearest one; in a river the way out (`bankX`, `bankY`) runs square across the reach instead. Not a road's or a track's bank of earth, which Twin track, Hill's face and Head wall mean.
_Avoid_: Shore (the water's edge walls), coast (the sea's alone)

**Shore line**:
The coastline less each segment that closes a river or a lake across its mouth (`shoreLines`): what the sea floor rises to, so a river's mouth holds no sill.
_Avoid_: Shore (the water's edge walls), coast

**Sea step**:
The terrain chain's step that fills, at 0 m, the cells seaward of a part's coastline and the empty shore within 150 m of them, after Liguria's DTM and before Emilia-Romagna's (`sea-fill.ts`).
_Avoid_: Sea fill, sea mask

**Sea floor**:
The ground under the sea, which the map build carves every sea node down to (`seaFloor`), from the isobaths and the shoreface profile.
_Avoid_: Seabed, bed (a river's), bathymetry (the survey it is read from)

**Isobath**:
A survey's contour line of the sea floor at one depth: Regione Liguria's are a metre of depth apart.
_Avoid_: Depth line, contour

**Shoreface profile**:
The sea floor's depth by the distance from the shore line, read where no isobath is near (`PROFILE` in `sea-floor.ts`), and as the shore line's own depth.
_Avoid_: Shelf (the issue's EMODnet constants, the profile's far end), beach profile

**Beach face**:
The height of the ground under a beach by its distance from the waterline: 0 m at the waterline to 0.6 m 7.5 m in, the mirror of the sea's shoreface profile (`floorBeaches`). The build lifts the ground under every sand and pebble area to it.
_Avoid_: Beach profile (the sea floor's), beach slope

**Beach material**:
What a beach is drawn and driven as: `sand`, `pebble` or `rock`, by Liguria's Spiagge where it covers half the beach, else by OSM's `surface`, else sand (`beachKind`).
_Avoid_: Beach type, surface (that is OSM's tag, or what a foot or a tyre is on)

**Pier deck**:
A pier's stretch over the water: a path on a deck 1 m over the water's level, its ends on dry ground at the ground there (`pierDeck`). Its stretch on dry ground is a path at grade.
_Avoid_: Jetty, boardwalk

**City wall**:
A town's or a fortress's wall as OSM maps it (`city_wall`): a barrier with a height, drawn in stone, that stops walkers and vehicles and opens at its gates and the ways through it.
_Avoid_: Town wall, rampart, citywalls (OSM's `historic` value)

**Enclosure**:
A garden wall, a fence or a hedge, whatever it closes (a garden, a yard, a field): a barrier of one of those kinds (`isEnclosure`), drawn where a survey or OSM maps it.
_Avoid_: Plot, boundary, railing (a balcony's)

**Street strip**:
The ground beside a street's carriageway that enclosures keep off, for the people who walk and the cars that park there (`STRIP` in `src/tools/enclosures.ts`).
_Avoid_: Verge (the line people walk), kerb (a tunnel's, `BORE_KERB`)

**Breakwater barrier**:
A breakwater's or a groyne's outline (`breakwater`): a wall that stops vehicles alone, as a guard rail does, round rock raised 1.5 m over the sea.
_Avoid_: Mole, groyne wall

**Held by the sea**:
A river whose bed lies under the sea's level standing at it (0 m) rather than at its bed plus its flow's depth, as at its mouth at low flow.
_Avoid_: Backwater, tide

**Sea share**:
How much of the sea's look a water vertex takes (`sea`, `seaShare`): the sea's whole; a river held by the sea by how far the sea holds its own waterway's bed, none to 0.5 m and whole from 1.2 m; a lake or an inland river none.
_Avoid_: Salinity, estuary blend, sea flag

**Fork** (of a river):
Where a river splits round an island: two or more pieces start where one ends, or a piece leaves a river whose line runs on. Its arms share the river's catchment by their widths and bring it back whole where they meet again (`shareWater` in `src/tools/share-water.ts`).
_Avoid_: Deck fork (a road bridge's)

**Arm**:
One of the pieces a river runs on in past a fork: each that starts where another ends, or one that leaves a river running on and meets it again, where it has the river's name or D8 sends the river down it. A mill's or a ditch's piece off a river running on is no arm, and takes none of its water.

**Flow width**:
The width a waterway's water spreads over at a vertex (`Water.span`, `flowWidths`): the line's `w`, or where the vertex lies in a river polygon the polygon's width there (the widest circle inside its outer ring that holds the vertex, less its islands' share, `polygonWidth`) when that is wider. The depth and the current read it; the carve and the reach read `w`.
_Avoid_: Channel width (the line's `w`), span (the field's name), polygon width alone (a number for a point of the polygon, not for a vertex of a line)

**Usual flow**:
The discharge per km² of catchment the flow model's rivers run above half the time under 30 years of its own weather (`DISCHARGE.usual` in `src/sim/water/flow.ts`, 4.55 m³/s at Soliera): the flow the water's loudness is calibrated at.
_Avoid_: Mean flow (the model's 7.86 m³/s at Soliera, which its floods pull up), base flow

**Yearly flood**:
The median year's highest flow of the model's 30 years (`DISCHARGE.yearly`, 232 m³/s at Soliera), past which a spate grows no louder.
_Avoid_: Bankfull (no channel in the game overflows), the design flood (`FLOOD` in `src/sim/water/channel.ts`, 357 m³/s)

## Railway

**Terminal**:
An end of a railway line (`LINES`) on the play area's outline, where the track runs on beyond it: trains enter and leave the map there, along its run-out.
_Avoid_: Terminus (a terminal inside the map), end station

**Terminus**:
An end of a railway line inside the map, at a stop where OSM's train routes start or end and none stops on its way: the line's trains dwell there and turn round, their driver changing ends. One station's termini end one line from a terminal.
_Avoid_: Terminal (on the outline), dead end, head station

**Buffer stop**:
The beam and red board across the track at a terminus, where a driven train stops dead; the drawn run's end past a terminal holds an unseen one.
_Avoid_: Bumper, end block

## Buildings

**Building type**:
What a building is, from a closed list (`BUILDING_TYPES`: `borgo`, `villetta`, `condominio`, `school`, `church`, `barn`, `industrial`…), which the map build gives it from its evidence first and infers from its place and form where the evidence is silent ([spec](docs/specs/building-types.md)). It decides how the building is drawn and who lives in it.
_Avoid_: Style, kind (the fields it replaced), category, archetype

**Evidence**:
What a source says a building is: a survey's use, type or state (the CTR's `Dest_uso`, the DBT's and NC5's `edifc_*`), OSM's building tags, an OSM point of interest inside its footprint or within 10 m. A named use beats a class whatever the source, and within one level a survey's beats OSM's; generic evidence (residential, `yes`, `house`, a hut) sets no type, and the type is inferred.
_Avoid_: Tags (OSM's alone), metadata

**Recipe**:
How the renderer draws a building type: its roof forms and materials, wall colours, storey height, window rhythm and details, each building varied inside it by its id.
_Avoid_: Style, template, preset

**Dated footprint**:
A building footprint of Regione Toscana's "Sedime edificato periodizzato", marked with whether it stood on the flight of 1954–56 (`dated-footprints.ts`). A building takes the age of those over it.

**Stone core**:
A hand-traced disc round a village's historic centre (`STONE_CORES`): where no dated footprint reaches, a home in one, or in a hamlet or terrace block mostly in one, is old.
_Avoid_: Old town, centro storico (a place's name for it), borgo (a building type)

**Census section**:
The smallest ground ISTAT's census counts homes over, a block or a few in a town, a hamlet or a stretch of country outside (`census.ts`). In Liguria and Cesena it says how many floors the homes no source measures have, and whether they are old.
_Avoid_: Block, census tract

**Old**:
A building standing by 1954: where Regione Toscana's dated footprints reach, by them, elsewhere by standing in a stone core or a census section with six homes in ten built before 1946, or in a hamlet or terrace block mostly in one. Old homes are `borgo`, `tower-house` or `palazzo`.
_Avoid_: Historic, pre-war

**Annex**:
A unit touching a bigger one of the same family along a shared wall and lower than it, which takes that unit's look (`annexOf`): the surveys cut one house into units at each change of height. Where a survey gives units a building record, an annex stays within its own.
_Avoid_: Extension, outbuilding (a `shed` or `barn` of its own)

**Shared wall**:
An edge of a building's outline that another building's touches: no window, door or overhang on it, and a gable's ends stand on it unless the roof is hipped all round.
_Avoid_: Party wall (the legal term), blind wall

**Straight skeleton**:
The lines inside a footprint where slopes rising at one pitch from all its walls meet (`skeleton.ts`): the ridges and hips of a roof hipped all round, over an outline that neither a rectangle nor right-angled wings fit.
_Avoid_: Medial axis (the lines equally far from the walls, curved at a reflex corner), roof graph

**Front**:
The edge of a building's outline facing the nearest road within 30 m, which holds its door and any shop front. It stands on that road, or where the road is a path with no name along a street (a sidewalk, a cycleway), on that street.
_Avoid_: Facade (any wall), entrance

**Sign**:
A tenant's mark on a building, drawn as blocks of colour with no text and lit at night: `post`, `pharmacy`, `bank`, `bar`, `shop`, `hotel`, `tobacco`, or a `shopfront` with no sign.
_Avoid_: Label, logo, POI (where it comes from)

**Frontage**:
What stands on a front: on its ground storey shop windows and awnings, a portico's arches, a house's garage door, and the board of a tenant's sign or of a public building's own use, and on a farmhouse's top one a loggia's arches.
_Avoid_: Shopfront (a sign's value), facade (any wall)

**Fittings**:
A building's details that take windows' places: its outside stairs, its frontage, a barn's open front, its balconies and a beach club's cabins, worked out before its openings are drawn.
_Avoid_: Fixtures, furniture

**Seaside**:
The land within 500 m of the sea, where villas and villette take a recipe of their own.
_Avoid_: Coast (the map part and the shore), seafront

**Open front**:
A hay barn's front (a fienile's): brick piers with a dark bay and hay behind them, inside the footprint, in place of a door and windows; a low barn (a stalla) is shut.
_Code_: `openFrontOf` · _Avoid_: Frontage (what stands on a front's wall), portico

**Piagne**:
Lunigiana's roofs of grey sandstone slabs, on a share of the old houses and metati that rises up the valley.
_Avoid_: Slate, stone tiles

## Traffic

**Lane class**:
A footprint, its road policy (the road classes it may use, whether it keeps to loops) and the steepest lane it starts on from rest, which the map build fits traffic lanes for and, for a class that parks, marks the parked spots it stands level on; every vehicle model reads its class's, and a new model joins the smallest class whose footprint holds its own and whose policy it shares ([ADR 0007](docs/adr/0007-lanes-per-lane-class.md), amended by [ADR 0009](docs/adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)).
_Code_: `VEHICLES[model].laneClass`, `LANE_CLASS_SPECS` · _Avoid_: model (the vehicle as built, looked and heard), size

**Class model**:
The vehicle model whose footprint and rig the map build fits a lane class's lanes to and stands on the parked spots for its level bit; no model of the class is longer or wider.
_Code_: `LANE_CLASS_SPECS[cls].model` · _Avoid_: reference model, base model

**Kind**:
What a traffic vehicle is for the mix: car, van, ape, truck, bus or tractor; the mix draws a kind, then a model of it.
_Code_: `Kind`, `VEHICLES[model].kind` in `src/sim/vehicles.ts` · _Avoid_: type, category

**Car share**:
How often a car drawn for traffic or a parked spot is each civilian car model: the Panda 35, the Grande Punto 20, the 500, the Duster and the Tipo SW 15 each, drawn among the cars whose lane class fits the edge or stands level on the spot.
_Code_: `CAR_SHARES`, `drawCar` in `src/sim/population/traffic-demand.ts` · _Avoid_: car mix (the mix draws kinds), weight

**Setting**:
Town, village or countryside, by the residents round a point: round the player for the count (read smoothly between them), along a traffic edge for the mix and for whether a parked spot may hold a van.
_Avoid_: area (an OSM area kind), zone, location

**Kind of day**:
Working day, Saturday or holiday (Sunday and Italy's national holidays, 4 October included from 2026), which picks the day's traffic profile, the people's outing row and the truck ban.
_Code_: `kindOfDay` in `src/sim/sky/holidays.ts` · _Avoid_: day type, weekday (the calendar's day of the week)

**Traffic demand**:
How many traffic vehicles the player should have round them and the kind weights on an edge, from the setting, the hour and the kind of day ([ADR 0008](docs/adr/0008-traffic-demand.md)).
_Code_: `src/sim/population/traffic-demand.ts` · _Avoid_: density, budget

**Road floor**:
The traffic a motorway, trunk or primary road carries through, whose edges have no residents: 14 vehicles within 150 m of a motorway or trunk edge, 10 of a primary one, fading to none at 300 m; the target is the larger of it (× the day's share) and the setting's.
_Code_: `roadFloor` · _Avoid_: through traffic

**Farm edge**:
A paved traffic edge, no motor road, within 100 m of a field, a vineyard or an olive grove (the land cover's 4 m cells; the map's orchards are olive groves); the only edges a tractor spawns on, worked out where it is read, stored in no map file.
_Code_: `worksFarm` in `src/sim/farm-edges.ts`, `isFarmEdge` in `src/sim/route.ts` · _Avoid_: field road, farm road (OSM's `track`, which is not paved)

**Bus stop**:
An OSM bus stop, stored as its point and snapped where it is read to the bus's lane that has it on the right (both ways from the carriageway's middle) and an offset along it, where a bus stands 15–20 s.
_Code_: `MAP.busStops`, `stopAhead` in `src/sim/bus-stops.ts` · _Avoid_: Stop (a level crossing's stop line, a train's station stop)

**Wreck**:
A vehicle whose engine is dead for good: destroyed by its crashes (its `Damage` at 1, and then it burns), or drowned, water having stood over its air intake (hydrolock). Nobody gets in, it does not right itself, its AI driver abandons it, and it goes once out of view.
_Code_: `wrecked` and `Damage.drowned` in `src/sim/damage.ts` and `src/sim/schema.ts` · _Avoid_: dead car, write-off, stalled (an engine that would run again)

## People

**Body drag**:
One saved player-to-pedestrian relation while the player physically pulls a knocked-down living or dead body on the ground. The body's swept circle keeps to walk walls; a stretched tether or an incompatible action releases it.
_Code_: `BodyDrag` and `systems/dragging.ts` · _Avoid_: follow (the follower's party relation), throw (an impact impulse)

**Insult exchange**:
One player insult and, when the NPC answers, one contextual Italian reply. Its saved history avoids an immediate repeat and carries the NPC's offence count and gesture.
_Code_: `Insulted` and `npc-dialogue.ts` · _Avoid_: melee caption (the setting for fight lines)

**Speaking turn**:
The one shared slot that the audio director gives to a captioned line at a time: insults, replies and combat lines all use it. While a line plays, until its audible end plus a gap, a later line is dropped, not queued. Its subtitle follows the line that plays.
_Code_: `makeCaptionedSpeech` in `src/audio/director/captioned-speech.ts` · _Avoid_: speech queue, dialogue lock, voice channel

**Melee knockout**:
A blow that takes the player's last health makes them fall, and they return at the map start; a pedestrian dies instead.
_Code_: `Melee` and `Respawn` · _Avoid_: traffic knockdown (a vehicle's hit).

**Jump**:
The player put somewhere else in one step rather than moved there: back at the start after a death (`Respawn`), or by a dev teleport (`SetPlayer`).
_Code_: `Jump` in `src/sim/schema.ts` · _Avoid_: teleport (the dev request alone), a vehicle's jump (leaving the ground)

**Grudge**:
A pedestrian's memory of the player who attacked, with the reaction delay and expiry. A pedestrian may retaliate or flee.
_Code_: `Grudge` in `src/sim/schema.ts`

**People out**:
How many living people `Populate` keeps round the player: 0.09 of the residents within 140 m × the outing share, at most 22.
_Code_: `peopleOut` in `src/sim/systems/populate.ts` · _Avoid_: crowd, density (the residents' sum)

**Activity**:
What a party comes out for, drawn by the Rome hour and the kind of day: a walk, an errand at a shop's door in the shops' hours, or an evening out with friends at a bar or in a square from 18:00 to 24:00.
_Code_: `Activity`, `drawActivity` in `src/sim/population/activities.ts` · _Avoid_: task, job, schedule (a Ritmo system's order)

**Venue**:
Where a party out on an errand or for an evening stands: a spot in front of a shop's or a bar's door (the middle of its front), or the verge of a square, a walk edge of a road named Piazza, Piazzale, Piazzetta or Largo.
_Code_: `Venue`, `shopsAround`, `barsAround`, `squareIndex` in `src/sim/population/venues.ts` · _Avoid_: POI (where a sign comes from), destination (nobody walks to one)

**Outing share**:
The share of the most people out at a Rome hour on a kind of day, less those the rain and a thunderstorm keep in, never above 1 (a Saturday's 11:00 in fine weather); with it, the farm hours the cows and pigs are out (07:00–19:00).
_Code_: `outShare`, `farmAnimalsOut` in `src/sim/population/outings.ts` · _Avoid_: schedule (a Ritmo system's order), activity

**Stairhead**:
The roofed shelter over the top of the stairs from a platform into its station's subway: passengers walk into it and are gone.
_Code_: `stairheads` in `src/sim/rail/stairheads.ts`, `src/render/stairheads.ts` · _Avoid_: subway entrance, stairwell (the map has none)

**Passenger**:
A pedestrian on a station's platform: waiting for its line's train or walking to its door, where it gets in and goes, or leaving, off a train, by the station's way off. At the street it is a walker, no passenger.
_Code_: `Passenger` in `src/sim/schema.ts`, `rail/passengers.ts` · _Avoid_: commuter, traveller

**Way off**:
A station's walking way off its platform: from a train's doors along the platform to a way point, then straight on to the verge of a walk edge, clear of walls, tracks and drops, or into a stairhead. A station without one gets no passengers.
_Code_: `exitsOf` and `Exit` in `src/sim/rail/platforms.ts` · _Avoid_: entrance, access

## Guns and the Carabinieri

**Gun**:
Anything the player or an officer fires, one row of `GUNS` with its own damage, rate, magazine and spread. Its name is invented; the real one is only its reference.
_Code_: `GUNS` in `src/sim/guns.ts` · _Avoid_: weapon, firearm

**Gun class**:
Pistol, revolver, SMG, shotgun, assault rifle, tactical rifle, sniper rifle, LMG or launcher: what guns that handle alike share, with their stock of ammunition and a range they keep near.
_Code_: `GUN_CLASSES` · _Avoid_: type, category, lane class (a vehicle's)

**Small gun**, **Long gun**:
A pistol, a revolver or an SMG, which fires from a car; every other class, which shows on the back. The player carries two of each.
_Code_: `GUN_CLASSES[…].size` · _Avoid_: sidearm, primary, secondary

**Wheel of guns**:
The four slots and hands free round a circle on screen, which a gamepad holds open with LB and a tap on the gun's icon opens on a touch screen.
_Code_: `WHEEL` in `src/sim/carried.ts` · _Avoid_: weapon wheel, radial menu, the wheel (the mouse's, or a car's)

**Take**:
One recording of a gun's shot; a gun has four, and each shot plays one other than the last.
_Code_: `GUN_TAKES` in `src/audio/samples/takes.ts` · _Avoid_: sample (a point of a waveform), variant (an engine's or a footstep's)

**Rocket**:
A launcher's round in flight: it leaves the muzzle, flies on and bursts on the first thing it meets or where the crosshair was.
_Code_: `Rocket` in `src/sim/gun-state.ts` · _Avoid_: projectile, missile, grenade, bullet (which lands the step it is fired)

**Spread**:
How far to either side a gun's bullet can go now, as an angle; it opens with firing, moving, being hit, a fast swing and low health. The **ring** round the crosshair draws it.
_Avoid_: accuracy, precision, recoil, bloom (the render's glow)

**Range**:
How far a gun's bullet goes and its crosshair reaches: each gun's own, near its class's.
_Avoid_: reach (a strike's; the map's read reach and step reach)

## Performance

**Start-up budget**:
The ceiling a cold start's number must stay within (the first frame, the 95th-percentile frame after it); `pnpm perf` fails when one is broken. The JS heap after GC, and the longest task and the MB downloaded before the first frame, are reported, the MB held only on a warm start.
_Avoid_: target (where a fix aims, below the budget), limit, threshold

**Warm start**:
A second visit to a production build, after the service worker kept the first visit's files (`pnpm perf --warm`); its budget is under 0.5 MB before the first frame.
_Avoid_: cached start (the browser's HTTP cache stays off), repeat visit (the player's word for it)

**Slice**:
A piece of start-up work short enough to be a task of its own: a step of a generator that `drive` (`src/slices.ts`) runs, pausing between steps once 50 ms have passed (`decodeMapSteps`, `chunkTilesSteps`, `readyDeadEnds`), or a call that stands alone between two `yielded` pauses. A start's task should stay under 200 ms. In play, a frame's share (2 to 8 ms) of putting a streamed tile together (`SLICE` in `src/stream.ts`), or of building the chunks in reach: as many of a build's generator steps as fit in 4 ms (`World.update` in `src/render/world.ts`).
_Avoid_: chunk (a square of the streamed world), step (a start-up step named on the title card, or a 1/60 s step of the sim)

**Resting loop**:
The host loop while the map or the settings pause the game and a frame would find nothing to do: it asks the browser for no animation frame until something wakes it (`restingSource` in `src/hud/hud.ts`).
_Avoid_: stopped (a game that failed, for good), parked (a car), idle loop, suspended (the AudioContext)

**Hand-over** (the start's):
The point where `boot.ts` has put the start tiles and the chunk plan in the map's stores and lets `main.ts`, imported while they downloaded, go on (`handedOver` in `src/handover.ts`).
_Avoid_: the map's hand-over (`provideMap`, `provideDecodedMap`: the global file)

**Sound worker**:
The browser worker that renders the one-shots that are new every time and can start a little late (talk, animal calls, explosions), and thunder seconds before it is due, off the main thread; without one, or when it fails, the page renders them.
_Code_: `src/audio/sound-worker.ts`, `src/audio/sound-renderer.ts` · _Avoid_: worker (alone: the service worker keeps the files), audio thread (the browser's own, which plays the sound)

## Graphics

**Blip**:
A round icon on the minimap and the full map marking a point of interest of one kind (a station, fuel, a pharmacy, a bank, a post office, a landmark, a viewpoint, food and drink, a shop), drawn only where it crowds no name or other blip.
_Code_: `src/hud/blips.ts` · _Avoid_: marker (the player's), pin, POI icon

**Texel**:
One pixel of the low-resolution target the scene renders into (about 540 texels tall), which the present pass upscales by a whole number of device pixels, at least 2; every effect is computed per texel.
_Avoid_: pixel (a device's), game pixel

**Tuned picture**:
The picture 270 texels tall that the effects sized in texels were tuned on (`TUNED_HEIGHT`): the bloom's spread and the water mirror's reach take `PixelView.tuned` (the picture's height over 270, 2 at 540 texels tall) times their tuned texels, so they keep their size in metres.
_Code_: `src/render/pipeline.ts` · _Avoid_: base resolution, reference height

**See-through cut**:
What keeps the player in sight behind houses, trees and hills: whatever hides them from the camera turns to a **Ghost** until they are in sight again.
_Code_: `src/render/see-through.ts` · _Avoid_: cutout, occlusion, circle, x-ray (the player's silhouette)

**Ghost**:
What the see-through cut has taken, drawn apart and laid faintly over the world behind it, its outline kept: a house or a tree whole over its **Base**, a hill round the player.
_Code_: `src/render/ghosts.ts` · _Avoid_: stub, transparent house

**Base** (of a ghost):
The lowest 0.5 m of a house or a tree the see-through cut takes, which stays solid; a house's turns to dark concrete, closed over its whole footprint.
_Code_: `BASE` in `src/render/see-through.ts`, `src/render/buildings/base.ts` · _Avoid_: plinth, foot, stub

**Earth section**:
The level cut through the hill over the tunnel the player is in, which shows the inside of the earth: soil, subsoil and beds of rock.
_Code_: `src/render/underground/` · _Avoid_: cutaway, rock, mine view

**Trench**:
The tunnel as the earth section shows it: open from above between its walls.
_Avoid_: bore (the tunnel's walls and floor themselves), cutting (the ground before a mouth)

**Graphics preset**:
One of Low, Medium, High and Ultra in Settings' Graphics section: a value for every graphics switch (`src/render/graphics.ts`).
_Avoid_: quality level, profile (a `pnpm perf` device), preset alone (the vehicle physics' too)

**Graphics switch**:
The player's setting for one effect, on or off, or a level for Shadows and Weather detail; it drives a uniform, or for Ground cover whether the world lays its meshes, so changing it never compiles a shader.
_Avoid_: toggle, option, flag

**Blob shadow**:
The dark disc, fading at its rim, laid under each standing person, animal and vehicle while the Shadows switch is Off and the sun casts none (`src/render/blobs.ts`).
_Avoid_: fake shadow, contact shadow (ambient occlusion's)

**Hill shade**:
The ground and what stands on it where a hill hides the sun: the sky still lights it, the sun does not.
_Code_: `src/render/sky/hill-shade.ts` · _Avoid_: terrain shadow, cast shadow (the shadow map's), hillshade (a relief map's shading)

**Ambient occlusion**:
The post pass's darkening of a texel, in hard steps, by the share of points within 1 m over its face that something drawn hides: where a wall meets the ground, under eaves, round a parked car (`src/render/depth-effects.ts`).
_Avoid_: AO in prose, SSAO, contact shadow

**Edge highlight**:
The one-texel light line the post pass draws on the lit side of a convex crease (a roof's hip or ridge, an eave, a wall's corner), the counterpart of the dark outlines (`src/render/depth-effects.ts`).
_Avoid_: rim light, bevel, outline (the dark line's)

**Distance haze**:
The post pass's fade of ground lying deeper than the focus plane toward the sky's colour, more the deeper it lies, so far ridges stand in paler layers (`src/render/sky/post.ts`).
_Avoid_: haze alone (the falling rain and snow's), fog (the sim's layers), aerial perspective

**Golden hour**:
The graphics switch's tint of the whole frame while the sun is low: warmer from 15° up to just under the horizon, bluer from the horizon to 10° below it (lamps and lit windows keep their colour), scaled by how much direct sun the clouds let through; none at noon or at night (`goldenTint` in `src/render/sky/post.ts`). It comes on top of the low sun's own redder light (the sky light's stops in `src/render/palette.ts`), which every preset draws.
_Avoid_: sunset grade, colour grading in general; golden hour for the low sun's own light (say the low sun)

**Bloom**:
The graphics switch's spill of light round the texels past full brightness (lamps, lit windows, headlights, signal lamps, fire, blasts and bolts): their light past full brightness, gathered on a grid of 2 × 2 texels, blurred on one of 4 × 4, both keyed to the world's texels, and added to the texels round them before the limit (`src/render/bloom.ts`).
_Avoid_: glow alone (the glow layer's lit windows and lanterns), halo, light bleed

**Surface detail**:
The graphics switch's pattern on a lit face by what it is made of: tile rows on a clay roof, courses of blocks on bare stone, worn patches on plaster, grain on asphalt and earth, leaf clumps in a crown. The surface shader works it out at each texel from the face's material code and its place in the world, with no texture, and it only lightens or darkens the face's own colour (`src/render/sky/detail.ts`).
_Avoid_: texture, normal map, noise, grain alone (a wet road's, in Shine)

**Material code**:
The number each vertex of a lit static mesh carries for what its face is made of (clay tile, rubble stone, plaster, asphalt, paving, grass, leaves, a window's pane or shutter), which surface detail and the windows by day read (`src/render/material-code.ts`). The colour says how a face looks, the code what it is.
_Avoid_: material alone (three's, one per weather variant), texture id, surface (the sim's: what a foot or a tyre is on)

**Reveal**:
The sides of the hole a window is set in. By day its shadow darkens the first texel under the window's head and the one beside the jamb the sun stands behind (`src/render/sky/windows.ts`).
_Avoid_: frame, recess, window shadow

**Ragged border**:
The line the terrain draws where two land covers meet: up to 1 m either side of their cells' straight edge, by noise locked to the world. The colour, the surface detail, the puddles and the ground cover all follow it; the land cover and the grip stay by cell (`src/render/sky/border.ts`).
_Avoid_: blend, transition, edge alone (the cells', straight)

**Paint**:
One way the terrain draws a cell: a colour, its material code and its floor (stays, paved, leaf litter, undergrowth), as its place in one table (`PAINTS` in `src/render/cover-look.ts`).
_Avoid_: cover (the map's, which may have several paints), texture

**Billow**:
One puff of a blast, its look set by its heat: white-hot flash, lumpy fire, red cracks in soot, then smoke; the cold ones are its dust and earth (`src/render/blasts/billows.ts`).
_Avoid_: puff alone (the tyres', engines' and chimneys' smoke), particle, sprite

**Temper**:
What sets one blast apart from the next, drawn at random as it goes off: its size, how tall it is, its bursts, how fast its fire cools, its smoke, streams, burning bits and fires (`src/render/blasts/temper.ts`).
_Avoid_: variant, style, seed

**Crater**:
The star of burnt earth a blast leaves on the drawn ground, a flat mesh that changes no height (`src/render/blasts/scorch.ts`).
_Avoid_: scorch mark, decal, hole

**Shove**:
A blast's push on what bends, the crowns and the grass, as it is drawn (`src/render/sky/shoves.ts`); they swing back and rest.
_Avoid_: sway, gust (the wind's), shake (the camera's)

**Shine**:
The graphics switch's glint of a light off a shining surface, in two hard steps (a half glint and a full one): the sun and moon sparkling on the water, street lamps and headlights streaking on wet roads and squares, the sun glinting on a vehicle's body and, by day, in the windows' glass (`src/render/sky/shine.ts`). Every light the lit materials take glints, but the sun and moon on roads and squares, and none is added. Dry paving, people, animals, trains and burnt-out wrecks stay matte.
_Avoid_: specular in prose, gloss (a material's own amount, `uGloss`), reflection (the water's mirror)

**Sparkle**:
The water's part of Shine: each 0.25 m square of water tilts its face by a hash fixed in the world, re-rolled at most 3 times a second, so the sun or moon lights scattered texels rather than one disc. It holds still under reduced motion.
_Avoid_: twinkle, glitter

**Sun shafts**:
The graphics switch's shadowed beams in the valley fog and the hill cloud: the post pass marches each fogged texel's view ray through the key light's shadow map, and fog the key light cannot reach darkens, so trunks, houses and ridges leave dark streaks in it (`src/render/sky/post.ts`). It needs Shadows on, and the march runs only while the sky host draws the shadow pass.
_Avoid_: god rays, light shafts, volumetric light, crepuscular rays

**Lamp field**:
The street lamps round the view as every lit material reads them: a window of 8 m cells round the focus, each listing the lamps whose light reaches it, so each lamp lights its own street with no light added to the scene (`src/render/sky/lamp-field.ts`, `lamp-light.ts`).
_Avoid_: light pool (the headlights'), light map, lamp pools

**Lamp beams**:
The graphics switch's cones of light in the air at night in rain, snow or fog: one cone ahead of each of the headlight pool's lights and one under each street lamp round the view, drawn additively (`src/render/sky/beams.ts`).
_Avoid_: light cones, volumetric lights, headlight beams (the pool's `SpotLight`s, which light the ground)

**Lamp walls**:
The table a street lamp has of the houses round it: for each of 256 directions the walls that end its light, so the houses shade the lamplight with a hard edge and the light never reaches through a block (`src/render/sky/lamp-walls.ts`).
_Avoid_: shadow map (the sun's), occlusion alone, house shadows of the sun's

**Actor shadows**:
The hard shadows people, animals, vehicles and trains cast in the street lamps' and the headlights' light: each lit fragment follows the ray to the light past four boxes a body, cut from what it is drawn with (`src/render/actor-shadows.ts`, `sky/actor-shade.ts`). The sun's and the moon's come from the shadow map.
_Avoid_: blob shadows (the discs with Shadows Off), lamp shadows

**Reflections**:
The graphics switch's mirror of the frame in the sea, lakes and rivers (the water reflections) and in wet roads and paved squares: the post pass follows each such texel's reflected ray up the screen through the depth texture and mixes in the first drawn surface it meets, by the texel's mirror share (`src/render/reflections.ts`). It mirrors only what the frame shows.
_Avoid_: SSR in prose, planar reflections, shine (the glint's)

**Depth block**:
The nearest and the farthest depth of 2 × 4 (a low block) or 2 × 32 (a tall one) texels of the scene's target, which a pass writes while the water reflections are on, so a reflected ray steps over the whole block where nothing in it can be what it meets (`src/render/reflections.ts`).
_Avoid_: tile, cell, mip, pyramid

**Weather detail**:
The graphics switch's level (Off, Low, High) for what the weather leaves in the frame: from Low the rain splashes, the snow tracks and the footprints in snow, at High also the trails' spray and dust, and exhaust and breath in cold air (`src/render/splashes.ts`, `src/render/trails.ts`, `src/render/cold.ts`).
_Avoid_: weather effects (the rain, snow, fog and lightning every preset draws), particles

**Rain splash**:
A pale texel the post pass lights on a face of the still world turned up (not on an actor, nor on the blood pools, crossing arms and blast debris that share an actor's material) where a drop bursts this tick: a share of 0.25 m world cells by the rain at the focus, re-rolled on the sparkle's ticks, so at most 3 times a second, and held still under reduced motion (`src/render/splashes.ts`).
_Avoid_: rain rings (the water's own), droplets, ripples

**Trail**:
What a vehicle's wheels leave in the weather as it rolls: a track in the snow, and spray off a wet road or dust off a dry unpaved one (`src/render/trails.ts`). A skid's tyre marks and smoke are not trails.
_Avoid_: wake, tracks alone for spray and dust, skid marks

**Wake**:
The pale V and churned water behind a vehicle or a swimmer moving through water, and the splash where one enters it (`src/render/wakes.ts`). Not a trail, which wheels leave on the ground.
_Avoid_: trail, spray (off a wet road), foam (the sea's shore band)

**Crash debris**:
The sparks, glass and dust a hard impact throws, by what was struck and how hard (the sim's `Impact` events).
_Avoid_: blast debris (an explosion's pieces), particles, tyre smoke

**Mirror share**:
How much a water texel mirrors, which the water variant writes into the scene target's alpha as 1 less it: 0.4, none on foam, the current's streaks and rain rings. Anything blended over the water raises the alpha, so less mirrors under it.
_Avoid_: reflectivity, Fresnel, alpha alone

**Swell**:
The bands of lighter crests and darker troughs the water shader rolls over the sea's own water along the wind, stronger as it blows harder. Not the current's streaks (a river's) nor the foam (the sea's band under 0.3 m).
_Avoid_: waves alone, breakers, ripples (the rain rings)

**Ground cover**:
The graphics switch's grass tufts, flowers and stones standing on the terrain, each 4 m cell growing what its land cover says, laid by each chunk while the switch is on ([ADR 0013](docs/adr/0013-ground-cover-is-laid-per-chunk-while-on.md)). Not the land cover itself, which colours the terrain on every preset.
_Avoid_: grass alone (a surface's, `Surface`), vegetation, foliage, land cover (the map's cells)

**Flowers' front**:
The height whose ground cover flowers open on a given day, climbing from sea level on 10 April by 100 m every 5 days; each flower is open for 42 days from the day the front passes its root, ±7 by its seed (`flowerFront` in `src/render/ground-cover/material.ts`, `uFlowers` in the shader).
_Avoid_: bloom (the graphics switch's spill of light), flowering season alone

**Ambient life**:
The graphics switch's small life round the player: leaves falling from the deciduous trees as they drop them, fireflies over the meadows and wood edges on early-summer nights, smoke from the chimneys of lived-in houses in the cold, and swifts over the towns and gulls along the coast. The people and the animals are the sim's, on every preset.
_Avoid_: particles, wildlife (the sim's animals), critters

**Old centre**:
Where the swifts fly: at least 20 old homes stand within 90 m of the player (`CENTRE` in `src/render/ambient-life/birds.ts`). The homes standing there decide it, not a stone core's disc.
_Avoid_: stone core (the hand-traced disc), downtown

**Firefly cell**:
One 8 m square of the lattice keyed to the map's anchor that the fireflies fly over: it holds one when its hash falls under 0.4, the spot hashed in it draws them (open ground, or a wood within 8 m of it), the day is in their season at its height and no street lamp stands within 25 m (`fireflyCells` in `src/render/ambient-life/fireflies.ts`). Whether they fly tonight is the night's (`fireflyNight`), not the cell's.
_Avoid_: firefly spot (the place hashed in the cell), swarm
