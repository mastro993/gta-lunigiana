# Map standards

Checks for a change to the map pipeline (`src/tools`), the map code (`src/sim/map`) or its inputs
(`data/raw`), on top of the steps in [CODING_STANDARDS.md](../../CODING_STANDARDS.md). CI builds the
maps from the pinned inputs, checks that two builds match and runs `pnpm check` on them, but it
never compares a change's map with the map before it, so these runs are yours.

## Every map change

- Run `pnpm map` twice: the two print the same build hash, and the gunzipped files are
  byte-identical (`for f in src/sim/map/monzone.bin src/sim/map/monzone/*.bin; do gunzip -c $f;
  done | shasum`). Keep the build before (`cp -R src/sim/map/monzone.bin src/sim/map/monzone
  /tmp/before/`): `pnpm map-diff /tmp/before/monzone.bin src/sim/map/monzone.bin` says what a change
  moved. When a change may move only some categories, name them: `pnpm map-diff … --except trees`
  still prints the trees' differences but exits 0 only when nothing else differs (a reorder of the
  walls or the trees counts as a difference: the physics resolves contacts in wall order). It
  compares maps of any size: the flat lists (walls, trees, graph nodes and edges, traffic and walk
  sets) and the trees' ids on a spot go through a hash index in typed arrays
  (`src/tools/tuple-index.ts`), where a JS `Map` held at most 2^24 = 16,777,216 entries and `pnpm
  map-diff` exited 2 ("Map maximum size exceeded") on the Cisa's part's 18,207,421 trees; it now
  takes 21 s for a map against the build before it (`map-diff-dense.long-test.ts` holds 2^24 + 2000
  trees).
  Buildings that differ only in their id print as one `ids:` line under buildings, and a farm on
  one is no difference: a survey's ids encode its source and section (`survey-ids.ts`), so a change
  to that encoding shows as that line alone, which `--except buildings` accepts. A change to the
  file format (`MAP_VERSION` in `src/sim/map/format/sections.ts`) rewrites the reader of the version
  before (`src/tools/map-upgrade.ts`, which `readWholeMap` calls) for the version it replaces, so
  `pnpm map-diff` still compares the build before with the new one, and drops the reader of the
  version before that: no build of it is left to compare. Today it reads version 7 as one of 8, and
  version 8's drop of the parked rests, the residents and the farms' centres, and move of the farms
  and the lamps into the tiles, diffed as no difference on Lunigiana, Cesena and the L. A change to the shape of a baked table's
  entry (a mouth's new kind, or a field added, renamed or removed) is such a change, since a build
  before it would be read wrong; a change to which entries the bake gives, in the same shape, is a
  rebuild (`pnpm maps`) alone (the user's answer to issue #111's seventh question). The parked
  spots travel field by field in the global file's sections, the farms and the lamps in the tiles',
  so a field added to one is such a change too: it fails to compile until `PARKED_FIELDS`, `FARM_FLAGS` or
  `LAMP_WORDS` in `src/sim/map/format/baked-tables.ts` gives it its place, and the build throws on
  a parked spot with a key `PARKED_FIELDS` lacks, which the file would drop.
- Run `pnpm test:map` (or `pnpm check`) on the rebuilt map: the checks over every tile and feature
  of the map live there, not in `pnpm test`, and so does the test region's (the L:
  `pnpm maps` builds it into `test-maps/`; without it its checks are skipped, but fail in CI,
  which builds it).
- Draw the changed area with `node src/tools/preview-map.ts` (a top-down PNG in `.research/`) and
  look at it.
- A rebuilt map shifts pinned positions: test coordinates, bot waypoints and screenshot spots.
  Find them again by geometry.
- Place hand-made tables (`STONE_CORES`, `LANDMARKS`, stream widths, district discs) on orthophotos
  and OSM nodes, with a comment saying how. A width by reach, a threshold on a way's mean ground
  (the Bardine's, the Bardinello's, the Osca's, the Penolo's, the Amola's and, above y 26000, the
  Verde's, the Magra's and the Magriola's in `water-sizes.ts`) or on the km of watercourse draining
  into it (the Taverone's, where a mean ground parts no branch from the other), takes the ways
  either side of its threshold, the nearest on each branch it cuts, into a widths test of
  `src/sim/map/__tests__/water.map-test.ts`: nothing else shows a typo in it, or a rebuild or a new
  extract that moves a way across it (the Bardinello's gorge pair sits 1.3 and 1.7 m from its 267
  m).
- `data/raw` is pinned by `data/raw.lock.json`; `pnpm fetch-raw` restores it. Fetch again
  (`pnpm fetch-osm <part>`, `pnpm fetch-rt <part>`, `pnpm fetch-lig <part>`) only to change the
  inputs on purpose: OSM returns current edits, so the map moves. Then run `pnpm pin-raw` and
  commit the lock, or CI's `pnpm fetch-raw` fails. Ask the user before each `pnpm pin-raw`: it
  publishes the files as release assets of the public repository. A contributor without write
  access runs the same `pnpm pin-raw`, which pins to their fork; the Mirror raw inputs workflow
  copies those files into this repository's releases on merge (`pnpm mirror-raw`).

## Data sources and requests

- **Licences**: accept CC BY and the ODbL (OpenStreetMap's). Ask the user before any other
  share-alike source (CC BY-SA and the like), and leave out non-commercial or unlicensed data.
- **Records and credits**: record each accepted and rejected source, with the reason, in
  [docs/map.md](../map.md). Credit each accepted one in the README, in the three credit blocks of
  `index.html` (the HUD's, the settings dialog's and the title card's) and in the release notes
  `pin-raw` writes (`NOTES` in `src/tools/pin-raw.ts`), keeping Regione Toscana's wording verbatim.
  Where two of a source's own statements name different licences (the CTR 1:2000's archive says CC
  BY 4.0, the cartoteca's GetFeatureInfo CC BY 3.0 IT), record both and credit the one its archive
  ships: the dataset's own licence file is what it is released under.
- **Overpass** is often overloaded: the pipeline uses the OSM API's `/map` tiles, and the
  kumi.systems mirror serves one-off queries.

## New map part or biome

Follow issue #3 (the extent, the order of parts and the runbook), plus the checklist and
acceptance criteria in the part's issue (#17–#26) or the biome's (#13–#16).

- The runbook's tools are in `src/tools` and `package.json` ([Adding a
  part](../map-parts.md#adding-a-part)): `footprint-check`, `rt-index`, `pick-sheets`, `pick-lidar`,
  `coverage`, `ortho`, `playtest.ts` and `map-diff`. `region.ts` holds the regions (Lunigiana,
  Cesena), their parts' rectangles and the comment on how each mask was drawn (`checkMask` throws on
  a bad one when a tool loads the region, and the game, which loads this file too, does not check), `part-masks.ts` the mask rings themselves (`<KEY>_MASK`, one export a masked part:
  with the Zeri's, `region.ts` passed the lint's `max-lines` of 700), and `play-area.ts` the outline
  of their union, which the map is clipped to and walled along (issue #7). A part's mask
  comes with the part's own issue (#17 on), and may grow an earlier part's where it plays a comune
  whole across their seam (Sarzana's part, #20, plays Bolano whole, so Aulla's mask took Bolano's
  3.36 km² north of y 3900: the user's choice), and bends round the drivable loops that leave across
  a border and come back within 150 m (the Cisa's part, #25, bends round 13 farm tracks, as the
  coast's mask did, and round the Passo della Cisa's houses; the Zeri's part, #26, bends round 4
  loops and, by the same rule as the Cisa's pass, round the chapel and house the Passo dei Due Santi
  has beyond the border and round the Zum Zeri's pistes and lifts, the one piste that runs 88 m
  beyond it among them; loops those bends cross and longer ones stay cut, known limits of an edge:
  `footprint-check` lists them). A part with Liguria's ground in
  its tiles, in play or beyond it (Fosdinovo's in Castelnuovo Magra, Sarzana and Luni, Aulla's west
  corner, Sarzana's 94.97 of its 119.22 km²), runs `fetch-lig` (#12) before `fetch-rt`, whose
  fallback chain reads Liguria's DTM crops where no LiDAR flew, and a part whose tiles reach the sea
  (the coast's, #21, and Sarzana's, with 4.75 km² of the gulf's corner beyond its play area)
  `fetch-osm` between them, as the chain's sea step reads the coastline in the part's own extract
  (#13: without it Emilia-Romagna's DTM fills the sea with junk and nothing fails). When one is
  missing, name the issue that adds it and ask the user before building it.
- The pick tools only print by default: run `--write` to change a manifest on purpose, then
  `pnpm fetch-rt <part>`, `pnpm map`, and `pnpm map-diff` against the map before; `pnpm pin-raw`
  then pins the part's new inputs. A part's older surveys (`ctr2009`, `ctr10k`, `dbt2k`) go into
  its manifest by hand from `rt-index`'s lists ([Adding a part](../map-parts.md#adding-a-part)); list a
  CTR 1:10 000 section only where no finer survey maps the part's buildings, since its mapped area
  drops every OSM building in it.
- A part's OSM extract (`pnpm fetch-osm <part>`) holds the ground of its tiles and the ground its
  box adds to the earlier parts' tiles (`partGround`), as `fetch-rt` completes their terrain tiles:
  the trees cover every listed tile in the box, and keep off OSM's roads, buildings, water and rail
  only where some extract holds them. The earlier parts' extracts stay as pinned, since fetching
  one again brings OSM's current edits into its play area; `fetch-osm.test.ts` checks that the
  lock's extracts hold every listed tile's ground in the box.
- A failed scale check (tile size, build memory, first frame, heap) is engine work first.
- A new part's failures of the map checks are fixed by a rule for every feature alike, as each check
  below says; the failures three rounds of such fixes leave are its known limits, the one exception
  to each check's "never" below (the user's choice, issue #20, after the third round on Sarzana's
  part). The check lists each by OSM id, with a comment giving the reason no rule clears it, and
  asserts that it still fails, so a fix fails the check until the item is dropped; every other
  failure still fails the check. Each is listed in the part's PR and in [Known data
  limitations](../map.md#known-data-limitations). Sarzana's part lists 8 crossings
  (`levels.map-test.ts`), 2 joints (`joints.map-test.ts`; a third reads on its level since issue
  #24), 3 links past their class grade and the shortfall of the `track`-class bridge 99473194 over
  the A12 (`src/sim/map/__tests__/profiles.map-test.ts`), the climb beside the A15's viaduct 156568131
  and the walled ends of the bridges 262912001 and 1149354824 (`under-decks.map-test.ts`) and 8
  bridge passes (`src/render/__tests__/ground.map-test.ts`); the flooded verge of the footbridge
  93746068 it listed is cleared by the coast's flow widths. The coast's part (#21) lists nine, each
  with its reason in [Known data limitations](../map.md#known-data-limitations): in the checks, Cà
  della Vacca's parking spot (`map.map-test.ts`'s `NO_PARKING`), Tenuta di Marinella's absence from
  `VILLAGES`, Ameglia's pontoon 1382979303 (`coast-shore.map-test.ts`), the flooded verge of the
  service bridge 205066208 over the canal by the Magra's mouth
  (`src/sim/__tests__/water.map-test.ts`), the 2 bridge passes of the stub decks 519322932 and
  928481023 (`ground.map-test.ts`), and Luni's short station (`railway.map-test.ts`); and, in the
  footprint critic and the playtest, the road loops the mask's 1 km line cuts through Marina di
  Carrara (37 loops: 19 within 150 m that the bends cross, 18 longer), Zanego's cluster of houses at
  x −15000 and the 60 s frame hitch. The road bridges' order, humps, the rail bed's hold of a
  footway's cut, the walls' opening and the traffic graph's clearance cleared the crossing, the
  road's wall, the outline junction and the steep link it first listed. Pontremoli's part (issue
  #24) lists 3: the shortfall of Via Ai Cappuccini's bridge 285979342 over the rail 54568025
  (`src/sim/map/__tests__/profiles.map-test.ts`), the bridge pass of the stub deck 1244970950
  (`src/render/__tests__/ground.map-test.ts`) and the rail 417863522 over the ground past its
  bridge's end (`src/sim/map/__tests__/rail.map-test.ts`). The rail bed's hold of a footway's cut
  keeps only the nodes the mesh under a track does not read, since its first form, which kept one
  the rail 171462124's first metre past its bridge stood on, left the track 1.5 m over the ground.
  The Cisa's part (issue #25) lists none.
- Every bridge's deck keeps the ground out of it: `deck-ground.map-test.ts` reads every road and
  rail deck of Lunigiana, Cesena and the L, and fails where the terrain stands within the
  0.9 m slab under a deck's top more than 4 m in from its outer ends (a joint with the next piece of
  the bridge is none), or more than 0.05 m over its profile nearer them, but at its abutments
  ([Ground under the
  decks](../map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
  The build lowers the ground (`deck-ground.ts`) for every deck from the shipped lines alone, so a
  failure on a new part is the data's (a bridge's ends or profile, two decks at odds) or the pass's:
  fix that for every deck alike, never with an exception for one bridge or one part but a known
  limit (above).
- Every bridge's parapets hold on its deck's level and only there: `parapets.map-test.ts` reads
  every drivable bridge of Lunigiana, Cesena and the L, and fails where a car on the deck
  meets no wall and no road on the deck's level (within 2 m of its top) reaches the parapet, where a
  car on a drivable road reaching it meets a parapet (a junction on the deck closed, a road under it
  walled off by a parapet's wrong level), or where a wall with no level stands on the parapet over a
  road under or over the deck ([Collision
  walls](../map.md#10-collision-walls-wallsts-parapetsts-deck-wallsts)). The build (`parapets.ts`)
  opens and levels every parapet from the shipped roads and the terrain alone (`roadLevel`), so a
  failure on a new part is the data's (a bridge's or a road's profile, a junction's roads at odds by
  2 m or more, a barrier drawn along a deck's edge) or the build's: fix that for every bridge alike,
  never with an exception for one bridge or one part but a known limit (above).
- Nobody comes up onto a bridge's deck from under it: `under-decks.map-test.ts` and its Cesena and L
  twins walk the game's own walker (`footZ`, `walkBy`) under every road deck, from where
  there is room to stand (2.7 m under its top) toward the ground near its top, drive a Panda
  (`groundZ`, `moveCar`) the same way under every drivable one, from where there is room for the
  tallest vehicle, and walk every road meeting its ends onto it, on its centreline and its verges,
  and drive it, each setting out on that road's level and a car leaving out a road that turns 30° or
  more onto the deck (no car turns in place onto a deck), and fail where the walker or the car comes
  up onto the deck or where a wall with a level shuts an end that led onto it, but at the climb and
  the ends the Lunigiana test lists, each of which must still fail: Sarzana's known limits (above)
  and the steps bridge 717897184's last end, in a micro-mapped knot of Aulla's part at (−16438,
  5072) ([Walls under the decks](../map.md#walls-under-the-decks)). The build (`deck-walls.ts`)
  walls every road deck from the shipped roads, the platforms and the ground as lowered under the
  decks alone, read through the game's ground model (`build-ground.ts`), so a failure on a new part
  is the data's (a road at grade meeting a deck's level with no junction between them, a deck's or
  an approach's profile at odds with the ground at its end, ground left near a deck's top) or the
  pass's: fix that for every deck alike, never with an exception for one bridge or one part but a
  known limit (above).
- What stands on a bridge stays apart from what runs under it:
  `src/sim/map/__tests__/levels.map-test.ts` reads every crossing of two ways on two levels with no
  node in common on Lunigiana, Cesena and the L (a road, path or rail bridge over a road,
  a path, steps or the rail; a road, a path or the rail over a tunnel; rail over rail left out), and
  fails where the way above stands 2.5 m or less (the level rule's 2 m, `ONE_LEVEL`, and a 0.5 m
  margin) over the one below between points of the two within 3.99 m of each other and of the
  crossing, a way at grade read where the game stands on it (never under the terrain's mesh), but
  at the crossings it lists by OSM id, Sarzana's known limits (above) on Lunigiana,
  each of which must still fall short, and at a crossing on a path's or steps'
  bridge or tunnel no fit of the path pass could clear from its ends at grade, a path or steps at
  grade it crosses free between the vertices it shares with another way (micro-mapped crossings too
  short from their ends, left out by rule: [Known data
  limitations](../map.md#known-data-limitations)). The level rule (`onOneLevel`) is code, so a
  failure on a new part is the data's (a deck too low over what it crosses, a crossing a fit could
  clear) or the profiles' pass's: fix that for every crossing alike, never by listing a new part's
  crossing but a known limit (above; the coast's crossing on the test region, 463589363 over
  326011444, cleared when part 5, #21, brought the coast into the shipped map, and `KNOWN` lists
  none of the coast's: [Checks and
  tools](../map.md#checks-and-tools)).
- A motorway keeps its grade, its carriageways and tracks their twins' level, every way its
  class's grade and every deck its clearance:
  `src/sim/map/__tests__/carriageways.map-test.ts` joins every motorway's pieces into carriageways
  on every built region and fails where one climbs or falls more than the motorway pass's 6% over
  any 100 m, plus the 0.1 m rounding; `rail.map-test.ts` fails where two tracks side by side within
  6 m stand more than 0.3 m apart in level; `approaches.map-test.ts` where a path or steps at
  grade meets its path's deck off its level; and `src/sim/map/__tests__/profiles.map-test.ts` where a
  road climbs more than 1.5 times its pass's grade over 8 m, plus the 0.1 m rounding (the rail
  4.25%), but on a stretch drawn straight between two junctions over ground the survey reads
  steeper, and where a deck stands short of its clearance: 2.4 m over water, a road bridge 5.4 m
  over the rail, a road bridge over a drivable road that road's `maxheight` (4 m untagged,
  `UNDERPASS`) plus the 1.5 m deck, and the rail over a road that road's `maxheight` plus 0.6 m
  (4.6 m untagged); but at Sarzana's known limits it lists (above), each of which must still fail
  ([Checks and tools](../map.md#checks-and-tools)). The rail's clearance follows the road's sign
  as the build fits it (`rail-levels.ts`: the sign plus the 1.5 m deck): the check asked 4.6 m
  over every road until issue #20, and Sarzana's tracks pass lower over the underpasses whose sign
  gives less, 2 m at Via Ghiarettolo's and Via Madonna dei Mari's and 2.9 m at Via Caduti del
  Lavoro's and Via Penten's. The passes' grades, the twin rules (`TWINS` in `road-levels.ts`,
  `rail-twins.ts`) and the paths' approaches (`path-approaches.ts`) are code, so a failure on a
  new part is the data's (a survey's dip under one carriageway, a micro-mapped joint) or the
  pass's: fix that for every road alike, never by loosening the bound for one way or one part but
  a known limit (above).
- A driver reads its way on its level onto and off every bridge and tunnel:
  `src/sim/map/__tests__/joints.map-test.ts`, `joints-cesena.map-test.ts`, `joints-l.map-test.ts`
  stand a driver on its lane up to 40 m before every joint where a
  Panda drives from a road onto or off a bridge or a tunnel, or from one bridge way onto the next,
  with no junction and no turn of 30° or more, and fail where it reads a Panda standing in its lane
  past the joint off its level (`onPathLevel`, `joint-checks.ts`), but at the joints the Lunigiana
  test lists, Sarzana's known limits (above), each of which must still fail ([Checks and
  tools](../map.md#checks-and-tools)).
  The reading follows the map's surfaces, so a failure on a new part is the data's or the profiles'
  (a joint whose two profiles meet a step apart, a deck whose start stands off its approach): fix
  that for every joint alike, never by listing a new part's joint but a known limit (above).
- Every road tunnel is drawn at its floor under the hill, and no road runs into a bank:
  `src/render/__tests__/tunnels.map-test.ts` and its Cesena and L twins, and `tunnels-coast.map-test.ts` on the coast's nine tiles, check every road in a
  tunnel drawn at its floor along its whole line (every 0.5 m, 2 cm or less off it: a sharp bend's
  mitre tilted a covered alley of Fosdinovo's 10.3 cm off its floor between 2 m samples), its
  bore's dark walls under the hill along both its sides (none in a building passage), its mouths
  baked as `mouthsOf` finds them, each portal facing out of the hill and each underpass's head wall
  facing out of its bank at the bore's width and clear height with its top under that bank, either
  clear of every other road and the track, an open mouth with none and a reason for it found again
  by geometry (`whyOpen`: the ground at the mouth the clear height over the road, buried; a house at
  the way's level over it by the mouth, the ground over it, as far in as a head wall's box may
  run, lower than a head wall, or another road or the track in the wall's room; any other open
  mouth fails),
  round each mouth the roads at grade over the terrain (2 cm at most under it, `DRAPE_POKE`) and
  their painted lines 1 cm or more over their ribbons, with no step where a ribbon's triangles
  meet (`checkLaid`: the hold behind a mouth drops the ground as much as 7 m under a road over a
  shallow bore), and the chunks round it as a whole-map build cuts them, and pin each region's
  counts (roads in tunnels, passages, metres, wall triangles, mouths, portals, head walls and open
  mouths by reason)
  ([Road and rail
  profiles](../map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
  A new part changes the counts: look at its tunnels drawn (its new head walls and open mouths
  in the browser too), then pin the new counts. A failure of the checks themselves is the data's (a
  tunnel's profile over the hill, a mouth's road, a ramp the ground does not hold) or the build's
  (the mouths' bake, `src/render/mouths/`, `bores.ts`, the ribbons' `ribbons.ts` and `drape.ts`): fix
  that for every tunnel alike, never with an exception for one tunnel or one part.
- The shadow box holds its size through a turn over the region's ground:
  `src/render/__tests__/shadow-box.map-test.ts` and `shadow-box-cesena.map-test.ts` turn the view
  a whole turn each way at 8 and 6 texels a metre at Lunigiana's and Cesena's steepest fall,
  deepest gully and flattest ground (found by the terrain's shape on the coarse lattice, so a new
  part may move them), and fail where the box changes size more than 20 times a turn, on two frames
  in a row more than once or where the view did not force it, back to the size it held two frames
  before (a strobe), or below what the fit asks or more than a step over it
  ([Rendering](../architecture.md#rendering)). The box's steps are render code
  (`src/render/shadow-box.ts`), so a failure on a new part's ground is fixed there for every spot
  alike, never by loosening the bounds for one region or one part.
- A car's wheels and a walker crossing a bridge stay on its deck:
  `src/render/__tests__/ground.map-test.ts` crosses every drivable bridge of Lunigiana both ways
  from 12 m before it along the road leading onto it (no turn of 30° or more; straight on where none
  leads on in line), setting out on that road's level, each wheel keeping to the level of its last
  contact as the drive physics does and the walker to its footing as `FindFooting` does, drawn where
  the renderer draws it, and fails where the wheels or the walker stand 0.5 m or more off the deck's
  top, but on a bridge starting at a tunnel's mouth or the play area's edge, and on the passes it
  lists, Sarzana's known limits (above), each of which must still leave its deck
  ([Footing](../gameplay.md#footing)). A failure on a new part is the data's (a bridge's ends or
  profile off its approach, two spans at odds where they join) or the ground's (`groundZ`, `footZ`,
  the decks' verges): fix that for every bridge alike, never by skipping one but a known limit
  (above).
- Adding a part, or growing the built terrain's box (`BOUNDS`) with it, moves no lattice tree and
  changes no tree's id (its look's seed): the lattice starts at the region's fixed `anchor`
  (`region.ts`), never at the box, and a tree's id is its lattice cell's number. Never move an
  anchor: every tree would move and look different. A bank tree keeps its 9 m step along its OSM
  way, but stands off its piece's bed, so it moves where the outline newly cuts a way sized by its
  piece (the Lucido, the Caldanella, Cesena's measured rivers: [Trees in
  map.md](../map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)). Trees cover the
  region's tiles, beyond the play area too, 1 m inside the box; `pnpm map-diff` names a tree that
  keeps its spot but not its id (`ids:` under trees). Each tile stores its trees in whole metres
  from a point 100 m south-west of its corner. A survey's building keeps its id too: the id is its
  source, its section's name and its record's own number (`survey-ids.ts`), never an index over the
  map or a cut of the box, so `ids:` under buildings stays empty.
- Growing the box alone, with no new part beside the earlier ones, moves no bit of their terrain,
  nor of their land cover more than 50 m in from their old edge, nor of a baked table farther in
  than a count over the buildings across that edge reaches: the box no longer clips them, so it
  keeps each whole or drops it (they reach up to 19.2 m in on the 3x), and the walkers' residents
  count the homes within 60 m of a walk edge's midpoint (`EDGE_REACH`), a farm's rural flag those
  within 140 m (`RURAL_REACH`). The DTM's projection lattice, every terrain and cover lookup, the
  terrain's colour patches, the owls' squares and the ambience blocks count from the anchor too, and
  so do the game's lookups whose order it draws on (`ANCHOR`: the traffic and walk edges round a
  point, the parked spots and the farms near one). The buildings' and the walls' lattices do not
  yet: they count from the lowest corner of their items (`MAP.vectors.lattice.buildings`,
  `MAP.walls.lattice`), so a part reaching farther south or west reorders the houses a cat picks
  from and the walls a body meets, and a seeded game round the earlier parts plays out anew
  ([Where state lives](../architecture.md#where-state-lives)).
  `x3-region.map-test.ts` checks the terrain, the land cover, and the lamps, water beds and parked
  spots' levels on the 3x test region against lucido alone (`lunigiana-lucido`, as the shipped map
  is no longer lucido). What the grown box alone does change (the place, the catchments, the
  tiles' `zmin` and `zmax`, the walls near the old edge, the buildings, areas and farms across it,
  and the residents of the walk edges near it: on the 3x, 13 of lucido's, their midpoints up to
  54.5 m in, 7 of them crossing `PEOPLED`) is in [What growing a region
  changes](../map-parts.md#what-growing-a-region-changes).
- A part's own data moves more, near it, since roads, rail and rivers are carved and fitted whole:
  the place and the catchments; terrain nodes within a few hundred metres of the seams, and along a
  line the seams no longer cut only where its refitted z moves (the line made whole is profiled
  again, and the ground its core holds follows its new z), with the lamps and parked spots' levels
  there; land-cover cells, parked spots, their flags and the lanes by the seams; the district discs
  of the villages by the seams, as each building goes to the nearest place node in play within 600 m
  (`REACH` in `districts.ts`), a town's within 1200 m (`TOWN_REACH`: Aulla's disc renamed 643
  buildings and 126 parked spots from its neighbours' rims); walls and buildings along the old edge;
  all that stands on the ground an earlier part's mask gains (Aulla's took Bolano's 3.36 km² north
  of y 3900 with Sarzana's part); the tiles' `zmin` and `zmax`; the railway, and the ground beyond
  the play area under a terminal's run-out where the grown box gives it real ground
  (`rail-runouts.ts`, which writes no node in play: Fosdinovo's box gave Rometta's terminal, on
  Fivizzano's west edge, ground past it, and its run-out moved 1,055 nodes there, up to 8.5 m); and
  trees in the strip along the old box edges. [What growing a region
  changes](../map-parts.md#what-growing-a-region-changes) counts each for each part (Fivizzano moved 9,422
  of lucido's 4,879,451 terrain nodes, up to 12.3 m, all north of y 0, on #17's build, which cored
  each road chain at its widest piece; Fosdinovo 869 of them, up to 13.3 m, all in x −2900…−2368:
  471 within 300 m of its west edge and 398, up to 2.5 m, along Via San Rocco and via Botteghino by
  Viano, whose junctions refit with the roads it makes whole (Via San Rocco's 498.1 → 500.4 m); and
  67 of Fivizzano's, all within 32 m of its south edge; Aulla's part, built with its code's fixes in
  one pair, 12,670 of the 19.3 million nodes of the play area before it, up to 10.6 m and 0.61 m
  RMS, most of them by those fixes, each measured where its rule is described; Sarzana's, built with
  its code's fixes in one pair as well (2026-11-21), 9,897 of the 28.3 million nodes of the play
  area before it that lie off its rectangle, up to 9.1 m and 0.84 m RMS (3,228 on −6_−3, −6_−2 and
  −6_−1, along its seam with Fosdinovo, and 1,269 on Aulla's −7_2), with 13 land-cover cells, and
  579 of the 3,871 on the seams, up to 5.6 m, with 8; and beyond that play area, in Aulla's
  rectangle at x −22100…−15728, 13,891 more, up to 10.5 m, with 566 cells; Bagnone's part, 1,670 of
  the 45,298,176 shared nodes, up to 11.1 m and 0.959 m RMS, with 5 land-cover cells; and Comano's,
  3,437 of the 42,531,546 nodes of the play area before it, up to 37.8 m and 8.99 m RMS, 2,555 of
  them in Bagnone's part, 720 in Fivizzano's and 162 in Aulla's, 2,066 within 100 m of a seam and
  the rest on the chains its seams made whole, with 3 land-cover cells; Pontremoli's, 11,180 of the
  47,582,060 nodes of the play area before it, up to 11.2 m and 0.790 m RMS, 7,998 in Bagnone's part
  (x −13500…−12316), 1,565 in Aulla's and 1,617 in Sarzana's, 2,642 within 100 m of a new seam, with
  503 land-cover cells, 494 of them in Bagnone's part; and the coast's, 9,958 of the 47,576,688
  nodes of the play area before it, up to 7.8 m and 0.53 m RMS (2,188 within 100 m of a seam, 3,180
  farther than 3.2 km), with 841 land-cover cells: the A12 it makes whole and the roads it makes
  whole across y −6100 and x −11500, the Parmignola's width and the plain canals', and the A15 under
  the A12's deck 84164887 refitted at Sarzana's junction ([What growing a region
  changes](../map-parts.md#coast-issue-21) counts each); with Pontremoli's part in, the coast moves 6,847
  of the 56,335,263 nodes of the other parts' play area, up to 7.8 m and 0.51 m RMS, 3,533 in
  Fosdinovo's part, 3,312 in Sarzana's and 2 in Pontremoli's, with 158 land-cover cells; and the
  Cisa's, against Pontremoli's build, 3,659 of the 76,133,076 nodes the two grids share, up to 6.6 m
  and 0.829 m RMS, all in x −24648…−10856, y 24772…26000 along its seam, with 19 land-cover cells).
  Keep that list true when a part shows more, and treat any other move as a bug, since a
  part's data reaches the earlier parts only across the seams and through the z of the lines it
  makes whole, and through the order the profiles fit their chains in: `grownChains` in
  `chain-order.ts` fits the longest chain touching a node an earlier one set, so a line made whole
  (Pontremoli's A15, SS62, SP di Tresana and Pontremolese) fits earlier and moves the junction z of
  chains it never touches, Sarzana's at Santo Stefano di Magra and Vezzano 9–15 km south (1,531 of
  Sarzana's and 1,728 of Aulla's nodes moved by the part's presence, up to 2.7 m but 13 single nodes
  at a core's edge at 7.4 m; the rest by rules every map shares: `easeBends` 86 nodes by 0.2 m, the
  walker's reach of `deckUnder` 13; traced on 2026-12-09 by comparing the two builds' fit order). A
  line's core width never moves the ground: each piece is cored at its own width (`Spec.w` in
  `profiles.ts`), not its chain's widest, so a part that joins a wider piece onto a chain leaves the
  ground along the rest of it as it was. Cored at the widest, Fosdinovo's 8.4 m
  519669896 widened the Strada comunale per Campo Cecina's core from 5.55 to 6.5 m a side as far
  east as x −592, and moved 4,878 of lucido's nodes 4–16 m off a road whose line and z held.
- Every river leaves the play area down its own course, wherever the outline cuts it: the catchments
  (`catchment.ts`) burn the water beyond the play area too, owning no node, and keep the water that
  comes in from beyond the grid at its ground, so that an entry is no outlet for the water it joins
  ([section 6](../map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). An edge
  with ground past it, short of the box's edge or a notch, is no outlet: with the play area's water
  alone burned, the fill made a lake of a river cut there, and D8 drained it out along another
  water's trench. Fosdinovo's north edge cut the Bardine, whose basin drained out up the Canale del
  Torchio to the box's west edge, so that the Bardine read 117.3 km², twice its 58.1; Fivizzano's
  west edge cut the Aulella, and a 2 m side stream by Soliera read 108.5. A new part's edges cut new
  rivers: read the area each one leaves with against its basin, and the most any unnamed stream
  reads (788514626's 11.41 km² today, 11.33 before Bagnone's part; Sarzana's own largest, 135653663,
  reads 9.43 at the box's south edge, and Bagnone's, 1485034916, 3.77). A part lists in `OFF_MAP`
  (`off-map.ts`) every stream OSM maps that brings more than 1 km² in over the grid's edge,
  the box's or a notch's (tiles no part lists), and reaches the play area: at OSM's crossing, with
  what a D8 on the ground beyond brings down it, the streams that join it before the play area and
  the grid's own ground that leaves across an edge and comes back included, as the catchments add
  none of that back (over the west edge Sarzana's part gave the box, x −23100: the Vara's 552.4 km²,
  the Durasca's 11.0, the Fosso di Cambertano's 2.3 and the Gorda's 1.1; over the notch north of y
  14000 beyond Bagnone's tiles: the Magra's 418.2, its tributary the Torrente Bagnone's 58.7 among
  them, which leave the play area at x −13500 and the grid at x −14000 and come back with it, the
  Taverone's 55.2 and the Rosaro's 9.5; over the notch at x 6000 by Pieve San Lorenzo the Fosso
  Carpineto's 1.7; the rivulets under 1 km² each are left out). `catchment.ts` adds an entry only
  where its point lies on the grid's edge, so a part that grows the grid past one measures it again
  at the new edge, on a D8 over the ground beyond it (the build's own steps on a 10 m DEM of the
  Regione Toscana's Massa-Carrara DTM and Liguria's DTM ed. 2023, with the extracts' water burned
  in; the part's issue and `OFF_MAP`'s comment say which numbers it matched): Bagnone's grew it past
  y 13000, where the Magra's, the Taverone's and the Rosaro's heads came in, those came in nowhere,
  and the Magra left the play area with 1,148 km² of its 1,633 (issue #22); Comano's part (issue
  #23) grew it past the Taverone's and the Rosaro's points, so their two entries went (the part's
  new edges, y 24000 and x 10000, bring in no stream over 1 km²: the 10 streams OSM maps across them
  flow out, and a D8 brings at most 0.40 km² across them); Pontremoli's (issue #24) grew it west to
  x −24700 and filled the notch west of x −13500, so the Vara's, the Durasca's, the Magra's and the
  Bagnone's entries lay inside it (the Vara read 44.7 km² in play, the Magra 4.3), and the heads
  came in again at the new edges: over the west edge the Vara's 552.6, the Gordana's 37.6, the
  Teglia's 13.3, the Orsara's 9.5, the Betigna's 7.5 and the Durasca's 7.2, over the north edge the
  Magra's 54.1, the Verde's 47.5, the Magriola's 22.8 and the Pilaca's two arms' 3.0 and 2.0 (the
  Cappelletto's 1.30 and a stream OSM leaves unnamed, 5.2, have no piece in play); the coast's
  (issue #21) runs the Magra on to the sea with 1,689.4 of the basin's 1,698.5 before the Cisa's
  part, its edges, the grid's x −4000 and x −16000, bringing in no stream over 1 km² that reaches
  play: `OFF_MAP` has no entry for it; and the Cisa's (issue #25) grew it to x −28800 and y 35000
  and listed column −13's tiles whole, so that the grid's west side is x −26000 for y 10000…26000
  and its ground reaches y 35000: the Gordana's, the Teglia's, the Orsara's and the Betigna's
  entries (x −24700) and the north edge's four (y 26000) lay inside it, and the Magra left the play
  area with 1,580.7 km² of its 1,633. It measured them again on a D8 over x −58000…−4000, y
  8000…48000, with no water burned in (OSM's lines lie tens of metres off the 10 m valleys, and a
  burned D8 read 0.1 km² along them), which reproduces the part before's heads; and the heads came
  in at the new edges: over x −26000 the Gordana's 31.3, the Teglia's 10.3, the Betigna's 4.6 and
  the Orsara's 3.3, over x −28800 the Verde's 1.9; the Magra rises in the grid and the Vara's, the
  Durasca's and the Carpineto's edges stand; and the Zeri's (issue #26) grew it to x −36300 and
  listed the tiles over y 12000…30000 west of the Cisa's, so all five of the Cisa's entries lay
  inside the grid and brought nothing, and are gone (a stale entry changes no byte of the map: only
  `off-map.test.ts` finds one, by checking that every entry lies on an edge of the grid, and it
  failed on the Gordana's at (−26000, 21126) before they went). The new edges bring in no stream
  over 1 km² on a D8 over a 10 m DEM that burns no water: the Gottera, which winds across x −36300
  6 km from where it leaves the play area, re-enters with 33.6 km² and leaves again 90 m on, and
  the largest stream flowing in over the edge reads 0.39 km². The grid holding the Gordana's, the
  Teglia's, the Orsara's and the Betigna's basins brought the Magra to 421.39 km² at (−14776,
  14000) against the D8's 421.82 (414.4 before), 936.03 at y 3900 (930.06 before) and 1,696.42 at
  the sea (1,690.3 before). A check that read the most any piece of an entry's name
  brought passed a lost entry (the Gordana read 3.96 at x −24700, and 48 further down the stream):
  an entry no piece starts at is read at the piece whose first sample is nearest it, and the check
  wants at least what the entry brings. `src/sim/map/__tests__/water.map-test.ts` checks the
  Aulella's 202.5 at Fivizzano's west edge, 199.9 at the Soliera gauge's sample (the D8's 200.7,
  ARPAL's 208) and 318.5 at its mouth, the Bardine's 65.3, the Rosaro's 14.5 at y 13000 and 83 at
  its mouth, the Magra's 54 where it crosses y 26000 (53.96) and the Taverone's 67.9 where it
  crosses x −4500, the Taverone's 86.7 by its mouth (87.2 by the Autorità di bacino del Magra), the
  Torrente Bagnone's 59.9 where it meets the Magra (59 by the Autorità), the Magra's 937.5 at y
  3900 (936.03 on the map), the Vara's 556.6 in and 605.6 at the Magra, the Magra's 1,644.9 at y
  −8500 (1,642.24) and 1,698.5 at the sea (1,696.42, under it), and the streams by them, and that
  every stream `OFF_MAP` lists is in play and reads its area (at the piece whose first sample is
  nearest its entry where none starts there; the Torrente Dorgia's 1.8 km² were listed, but no piece
  of the Dorgia is in play: it runs down La Spezia's side to the gulf, so the build added its area
  nowhere and nothing failed), and `catchment.test.ts` the rules; a failure is the catchments' code,
  so fix it for every river alike, never with an exception for one river or one part.
- No building stands twice: `src/tools/__tests__/overlap.map-test.ts` reads every building of
  Lunigiana and fails where two of different sources (by the id's slot, `survey-ids.ts`), or an
  old-schema ruin ring and an `AE_a` unit of its own sheet, share half the smaller one's area or
  more (331 such pairs stood side by side with Fosdinovo's part, #18, and 442 with Aulla's, #19; 553
  stand with Sarzana's, #20, 588 with Bagnone's, #22, of 83,647 buildings, 600 with Comano's,
  #23, of 86,458, 748 with Pontremoli's, #24, of 102,667, and 870 with the Cisa's, #25, of
  105,373). The build drops a
  later source's copy by that share (`apartFrom` in `overlap.ts`): a centroid test had kept the
  later copy of any building lying outside its own source's mapped area, and 70 pairs failed before
  it, among them two 2019 CTR houses at the Liguria border with the NC5's copies. A failure on a new
  part or source is the merge's: fix it for every source alike, never by dropping one building by
  hand.
- A tile is at most 0.7 MB gzipped (issue #3's scale checks; today's largest is 0.62 MB, Lunigiana's
  −7_−3 by Sarzana, 620,696 B in format version 8, which put the farms and the lamps in the tiles
  (2026-12-11, with the Zeri's part; 620,516 B without it; 600,925 B with the Zeri's part in version 7;
  600,658 B with the coast's, Pontremoli's and the Cisa's parts, 2026-12-10;
  595,433 B with the coast's and Pontremoli's and 586,611 B with the Cisa's and Pontremoli's,
  2026-12-10; 584,448 B with Pontremoli's part alone and 570,943 B with the coast's alone,
  2026-12-09; 562,801 B before both, 562,885 B before Comano's, 561,642 B before Bagnone's), where
  before Sarzana's
  part it was −8_2 by Aulla, 499,103 B; the build prints it, and `src/__tests__/maps.map-test.ts`
  fails past it). A tile's vector coordinates go in its first packed section (`TILE_LAYOUT` in
  `src/sim/map/format/tile-file.ts`), never on its line: with them on it (format version 6) the
  largest was −7_2's 648,583 B, with Aulla's part.
- The global file's JSON line is at most 8 MB, 8,000,000 B (issue #5's map.json scale check, which
  #18 asks; `src/__tests__/maps.map-test.ts` fails past it on either map): the game parses the line
  with `JSON.parse` at load, its slowest step, so a bulk array or table goes in a packed section
  after it (`GLOBAL_LAYOUT` in `src/sim/map/format/global-file.ts`), never on the line. Lunigiana's
  line is 3,053,846 B with the Zeri's part (2026-12-10/11; 2,952,268 B with the coast's,
  Pontremoli's and the Cisa's parts, 2026-12-10; 2,815,338 B with the coast's and Pontremoli's and
  2,564,764 B with the Cisa's and Pontremoli's, 2026-12-10; 2,469,725 B with the coast's alone and
  2,427,812 B with Pontremoli's alone, 2026-12-09; 2,082,088 B with Comano's, 2,001,735 B with
  Bagnone's, 2026-12-08, 1,850,520 B with Sarzana's, 2026-11-21, and 892,288 B with Aulla's) and
  Cesena's 340,524 B; with the parked spots, the farms, their centres and the lamps still on it
  (format version 6) Lunigiana's was 4,560,301 B with Aulla's part, and with Fosdinovo's part and
  the graph, the lanes and the residents too (format version 5) 8,319,700 B.
- The build peaks under 3 GB resident (issue #3's scale check, CI's runners; `/usr/bin/time -l pnpm
  map`, its maximum resident set size, and its peak memory footprint beside it, which memory
  compression under other work does not lower, when node runs the build itself: under `pnpm map` the
  footprint is pnpm's own): Lunigiana's peaked at 2,703,310,848 and 2,737,143,808 B (2.70–2.74 GB,
  2.48 and 2.52 GB of footprint) with the Zeri's part and the cuts of its water stage (below; two
  builds of ac0181ac3349ed51, 2026-12-10/11, 1,345 and 1,348 s at load averages of 6.5–14.9; the
  gunzipped files are byte for byte those of the build without them), from 2.95 GB on the part's
  first complete build, in its water stage, where the uncarved grid stood beside the finished one
  (the first build, before its pistes, peaked at 2.85 GB). Its box is the largest yet, the union
  of the parts' (x −36300…10600 by y −15000…35000, 146,586,726 nodes of 4 m, 11,726 × 12,501,
  against 123,147,351 with the Cisa's part, 90,475,326 with the coast's and Pontremoli's,
  107,139,476 with the Cisa's and Pontremoli's, 86,374,926 with the coast's part alone and
  76,133,076 with Pontremoli's alone). Before the Zeri's, with the coast's, Pontremoli's and the
  Cisa's parts, it peaked at 2,608,988,160–2,669,772,800 B (2.61–2.67 GB; three builds of
  de4352c9e5564637, byte-identical, 2026-12-10, at load averages of 2.4–11.8), from 3.06 GB before
  `collect()` was V8's last-resort collection (below), 2.93–3.02 GB with a `collect()` between the
  catchments and `dropPerched` and 3.14–3.18 GB without it. With the coast's and Pontremoli's parts
  it peaked at 2,852,585,472, 2,897,870,848 and 2,879,684,608 B (2.85–2.90 GB; 2026-12-10, three
  builds of 580e76cfd06a70d0 in 732.8–733.5 s at a load average of 2.4–4.1, two of them at the end
  of the walls, which holds the pushed walls beside their exact copies until the stage's
  collection), and two builds of that merge, before the three above, peaked at 2,804,219,904 B, at
  the end of the walls (the stage printing 2,804 MB), and 2,887,188,480 B, between two of the
  second's samples at the profiles' end, where the uncarved grid is sampled beside the DTM (sampled
  each second: 2.70 GB there, 2.63 GB at the catchments, 2.62 GB at the trees and the spawns). With
  the Cisa's and Pontremoli's parts, before the coast's, it peaked at 2.97 and 2.96 GB resident
  (2,972,925,952 and 2,958,032,896 B; 2.61 GB of footprint; 2026-12-10, two builds of 88226156 with
  the two flags below, in 950 and 941 s with five builds running at once, the prints peaking at
  2,696 MB at the end of the spawns), from 3.30 GB on that part's first build, without them (873 s),
  and at 2.75 GB (2.51 GB of footprint, 915 s, one build of 6ab6e11e01e567f9 at a load average of
  5–8) with two collections of its own inside the water stage, which the merge leaves to `collect()`
  at each seam (below). With the coast's part alone it peaked at 2,546,417,664, 2,537,439,232 and
  2,523,594,752 B (2.52–2.55 GB; 2026-12-10, three builds of 297c0cc43bf6cf66 in 585–588 s, one
  after another at a load average of 2.2–3.7 from other work, byte-identical: the gunzipped files'
  `shasum` 90d4de8c…), from 3,021,291,520 and 3,092,758,528 B in two builds on the same maps before
  (0e59bfe2, node run directly, 2026-12-09) and 3,153,674,240 B in a third at a load average of
  2.4–4.3 (the 2.70–2.78 GB the coast's part measured under a load average of 30–80 had memory
  compression in it, which takes a build's pages out of its resident set); with Pontremoli's part
  alone at 2.81 and 2.73 GB resident (2.57 and 2.58 GB of footprint; 2026-12-09, two builds of
  e416603b754494af in 639.8 and 693.9 s, `/usr/bin/time -l node --heap-growing-percent=20
  src/tools/build-map.ts`, the prints peaking at 2,441 MB at the end of the rail stage and at 2,563
  MB at the end of the spawns), from 3.00 and 3.19 GB on that part's first build. With the coast's
  part alone the peak landed in the spawns' stage (the clearance indexes, the graph and the kerbside
  spots over the walls, the trees and the roads): sampled each second it was 2.96 GB, then 2.42–2.48
  GB, with the catchments' stage at 2.28 GB (2.8 before) and the sources' at 2.16 GB (2.72 before):
  three stages stood over 2.7 GB, and none of them held that much: at the graph's end (3.0–3.1 GB
  resident) `vmmap` found V8 1.3 GB, the allocator's live large blocks 0.62 GB and its freed ones
  0.62 GB (`MALLOC_LARGE (empty)` 0.24, `MALLOC_SMALL (empty)` 0.37, resident, kept for reuse), and
  a heap snapshot after the verges' collection counted 0.64 GB of array buffers (the finished grid
  173 MB, the trees 162 and their ids 54, the clearance indexes 0.22 GB) and 0.5 GB of JS arrays,
  0.3 GB of them the walls (JS arrays of doubles, 97 MB of room for the walk walls' 69). The earlier
  lead that the catchments' flood heap holds 100 MB or more was wrong: it peaks at 410,270 nodes (12
  bytes each). What cut the peak, each cut byte-identical (same hash and `shasum`):
  - the walls held as `Float64Array`s of exactly their length and their levels as one each
    (`buildWalls`: 0.29 GB less of JS heap at the trees' stage, 0.22 GB more of array buffers);
  - `staticSegs` keeps no fill cursors (a closure's scope keeps every variable any closure of it
    reads: 21.6 MB each, two indexes), and `pruneSpurs` counts degrees in one array, not a `Map` a
    pass (the heap 70 MB lower at the graph's end);
  - the OSM files collected one by one (`readOsms`): 1,340 MB resident after the read rather than
    1,748 MB, and 2.62 GB at the sources' peak rather than 2.78 GB;
  - the catchments' owner in a table of the nodes a water burned (691,375 of 86,374,926, 12.6 MB for
    173 MB), and the D8 direction and the inflow count in one byte, a nibble each (86 MB less):
    their stage's peak fell from 2.76 to 2.52–2.54 GB (one build each, the allocator's cache off);
  - on Pontremoli's part: the trees kept in a part for each tile (merged they were held twice over),
    the walls, the trees and the graph built in a function of their own (`solid`), so the ground
    over the finished terrain (108 MB of heap) goes before the verges and the spawns, the DTM read
    first, so its source codes (260 MB) go before the OSM extracts and the surveys fill the heap,
    and a pass over the tiles' windows reusing one buffer for them (`windowBuffer`) rather than 8 MB
    a tile.
  None of them lowered the peak while macOS's allocator kept what they freed: with every cut and no
  flag a build peaked at 3.06 GB (one build, against 3.02–3.15 GB). The allocator keeps the last 64
  or so freed blocks of a megabyte or more resident whatever their size (up to 0.7 GB), so a block a
  stage frees is only another that the next stage's larger arrays cannot take, and V8's young
  generation stood at 134 MB resident. So `pnpm map` and `pnpm maps` run node with
  `MallocLargeCache=0` (the allocator hands those blocks back; the prefix is the one `pnpm test`
  already uses, `NODE_COMPILE_CACHE=…`, and is ignored off macOS) and `--max-semi-space-size=16`
  (the young generation 34 MB), beside `--heap-growing-percent=20`: 3.06 GB with the cuts and no
  flag, 2.69 GB with the cache off (one build each; `MallocSpaceEfficient=1`, 2.73 GB, was no
  better), 2.54 GB with the semi-space too. Pontremoli's part met the same cache with `unmapped`
  (its big arrays over WebAssembly memories, which V8 unmaps when it collects them); the merge keeps
  the flag, which hands back every freed block, not only the arrays one wraps, and drops
  `unmapped`. Judge a cut with the cache off: with it on a build moves 0.1–0.3 GB from run to run
  with the allocator's luck (a semi-space of 4, 8, 16 and 32 MB, in six builds to the sources' end,
  put their peak between 2.47 and 2.68 GB with no trend, 2.56–2.62 GB at the default). Before the
  coast and Pontremoli, Lunigiana's peaked at 2.91 GB resident with Comano's part (2026-12-09,
  `/usr/bin/time -l pnpm maps`, the four builds in 540.7 s, the prints peaking at 2,800 MB at the
  end of the railway), at 2.64 and 2.61 GB with Bagnone's part, at the end of the spawns
  (2026-12-08, two builds of 4e96b6967cfb1b01, the `water` stage printing 2,416 and 2,361 MB), from
  3.14 and 3.29 GB at the end of the water stage on the part's first build, whose box grew by three
  fifths for a sixth more data ([Pipeline](../map.md#pipeline)); with Sarzana's part it peaked at
  2.32–2.36 GB (2026-11-21, three builds at eacc0a79), from 4.20–4.27 GB before the memory work. The
  rules the cuts followed: `collect()` (`src/tools/collect.ts`, `gc` exposed at run time, so `node
  src/tools/build-map.ts` needs no flag, in V8's last-resort flavour, which also returns the pages it
  frees to the system: after an ordinary full collection a heap emptied of its objects stayed
  resident, and the three-part build's peak fell from 3.06 to 2.61–2.67 GB with that call alone,
  stage ends at 1.4–2.7 GB rather than 2.0–3.0) runs at each stage's end (`lap` in `build-map.ts`) and at
  each seam where a phase's values have gone out of scope (after the sources, the profiles, the
  terrain and the world, after the catchments' flood, after the verges, and after each OSM file),
  since V8 collects them only as the heap grows; a seam helps only where the values are
  unreachable, so a phase's function returns them before it is called, and a running function holds
  everything it declares until it returns (`solid`). The profiles' end is the next cut: sample the
  uncarved grid tile by tile from the DTM's tile files, so the whole DTM is never held beside it.
  Written to a file as it is sampled (`double-file.ts`; the tile pass reads its windows from the
  file and the catchments take it whole) it took the grid and water stages from 2.5 and 2.4 GB to
  1.7 and 1.5 GB, byte-identical, and left the peak where it was, at the sources' end, on the
  Cisa's part, so it was not kept there. The Zeri's box put the peak in the water stage (2.95 GB),
  and the cut went in with three more of that stage, each byte-identical: the land mask the
  catchments read as bits (`landBits`, 15 MB for 123 MB), the finished grid held deflated while
  the catchments run (`packed-grid.ts`, delta and deflate level 1: 246 MB) and the tile pass's
  claims, slabs and rail bed let go once it has read them (`takeTile`). The peak is at the sources'
  end now (the features stage 2.58–2.70 GB, the trees' 2.6 GB), 0.16–0.20 GB under the 2.9 GB the
  Zeri's part aimed at and 0.26–0.30 GB under the 3 GB check; the water stage ends at 1.67 GB, from
  2.95 GB, and the grid stage at 1.81 GB, from 2.87. A
  pass over the grid's nodes works on the listed tiles' and leaves the box's others alone (the
  catchments' flood holds no node outside the listed tiles but those beside one: pushing every one
  took 0.7 GB with Bagnone's box), and the DTM holds each row's span of the tiles' cells, not the
  box's. What grows with the box is held in typed arrays at the fewest bytes that keep its values
  bit for bit (the finished grid in decimetres, the trees in 32-bit integers, a node's or a cell's
  flags a bit each in one byte, the walls in exact `Float64Array`s, what few nodes of a grid a stage
  marks in a table), by the phase that reads it and no longer. What a phase hands on to one that
  reads it later is held deflated (the cut's tiles, through the bake and the write); a stage's
  indexes hold what its queries reach (`nearBoxes`), and a deck's fields the nodes within reach of
  its segments (`bandOf`); a bake whose items read the tiles round them takes them tile by tile
  (`byTile`), as the build keeps 16 tiles decoded; and no `TypedArray.from` maps a grid, which lists
  every node first. `--heap-growing-percent=20` took 0.2 GB off the peak (2.57 GB without it at
  eacc0a79; 3.04 GB at e5f7a67e, over the check).
- The JS heap after GC at the start is at most 245 MB (issue #5's scale check; `pnpm perf
  --desktop`, until 2026-12-11 the bot's heap mode with the cache on, on a production build, three
  runs): Lunigiana's was 186–187 MB at `?seed=1` with the Zeri's part (2026-12-10/11, 17 runs
  with that old heap mode, first frame 0.87–0.89 s, the first, cold, run 0.92 s; 183 MB standing in
  Zeri, 180 MB at the Passo dei Due Santi, 188 MB at Rossano and 212 MB at Pontremoli, the JS
  1,336,863 B), 179–181 MB with the coast's, Pontremoli's and the Cisa's parts (2026-12-10, first
  frame 0.80–0.84 s; 211 MB standing at
  Pontremoli, 181 MB at Montelungo, 165–166 MB at the Passo della Cisa and 159–162 MB at Marinella,
  the JS 1,324,426 B), 172–173 MB with the coast's and Pontremoli's parts, before the Cisa's
  (2026-12-10, first frame 0.72–0.74 s); 205–206
  MB with the Cisa's and Pontremoli's (2026-12-10; 234 MB standing at Pontremoli, 207 MB at
  Montelungo and 190 MB at the Passo della Cisa; 217, 246–248, 219 and 201–202 MB before its cuts);
  206–207 MB with the coast's part alone (2026-12-09, first frame 0.66–0.79 s; 187 MB standing at
  Marinella and 194 MB at Luni; 270–271 MB on the same map before the graph's and the grids' cuts
  below) and 206–207 MB with Pontremoli's alone (2026-12-09; 232–233 MB standing at Pontremoli,
  after a teleport that alone holds about 3 MB, and 210–211 MB at Villafranca; 274 MB before its
  cuts), from 242 MB with Comano's part (2026-12-09; 246 MB standing in Comano, 236 MB at Passo del
  Lagastrello and 221 MB on Monte Alto), 230 MB with Bagnone's part (2026-12-08; 232–233 MB standing
  at Bagnone and 214 MB at Monte Sillara), 209 MB with Sarzana's and 160–161 MB with Aulla's (both
  2026-11-21). Measure standing in the part's towns too, as a tile's lookups grow with what it
  holds. What the game builds at load from the whole map grows with every part: the road graph, the
  lookups over it and the static grids over the whole map's box. So a new table per node or per edge
  goes in a typed array, and a set of edges is a byte per edge (`isTrafficEdge`), never a `Set`; a
  table over every edge holds what every edge has (a traffic edge's lanes stand in `MAP.lanes`,
  found through one edge table, `trafficSlot`); a lookup works out from `graph.nodeX`, `nodeY` and
  `edgeA`, `edgeB` what it can, with nothing built per edge, rather than store it; a subset of an
  edge index's edges asks the index's grid (`where`), never a grid of its own (a grid is a 4–5 MB
  cell index over the whole map's box however few edges it holds); a grid over the whole box keeps
  its empty cells as bits (`staticGrid`); what a lookup builds from a tile holds only what a point
  or box that reads the tile can ask for (`placeRegion`, `tileRegion`), as a tile holds whole every
  river whose polygon comes near it; a build lets go of its scratch before a closure keeps it; and
  an array a decoder grows by pushes is `slice()`d to its length, as it keeps up to half its length
  again spare (30 MB over `listOf`, `offGrid` and the global file's float decoders with the Cisa's
  part). `graph` is typed arrays, no object per node or per edge and no array of edges per node. The
  heap this check reads counts typed arrays, so one saves the objects' and the arrays' overhead and
  no more: a plain array of small integers is four bytes an entry as it is, and a typed copy of one
  measured 1.5 MB more. What is left per node and per edge is the decoded `MAP.graph` (`xy` 8 B a
  coordinate, `edges` 4 B an entry, `traffic` and `walk`), the four models' baked `MAP.lanes` (8 B a
  value) and the table of each edge's place among the traffic edges (`trafficSlot`, 4 B an edge).
  The cuts that took the start from 216 to 160–161 MB, with Aulla's part, from 270–271 to 206–207
  MB, with the coast's, from 274 to 206 MB, with Pontremoli's, and from 217 to 205–206 MB, with the
  Cisa's, are in [architecture.md](../architecture.md#start-up).
- A part breaks no start-up budget main holds on the phone profile (`pnpm perf` on a production
  build, three runs, [Start-up budgets](../architecture.md#start-up-budgets)): every map part grows
  the global file each start downloads and decodes whole. The PR gives each number against main's.
- A change to the code that bakes the map files' tables (lanes, parking, the Carabinieri's cars, water beds, farms,
  lamps, and in `derived` the bells and the road tunnels' mouths) needs both `pnpm map` and `pnpm map --region cesena`: `bake.map-test.ts` and
  `cesena-bake.map-test.ts` (`pnpm test:map`) fail until each is baked again, and `bake.test.ts`
  and `cesena-bake.test.ts` (`pnpm test`) already for the parked spots, water beds and farms within
  1 km of Monzone station and of Cesena's start. Some of that code is render code: the mouths'
  portals and head walls take their shape from `src/render/mouths/shapes.ts`, their room from
  `src/render/mouths/clear.ts`, the tunnels' lines and the houses over them from
  `src/render/mouths/tunnel-lines.ts` and the bore's size from `src/render/bores.ts`
  (`src/render/mouths/__tests__/mouths.test.ts` bakes four tunnels' mouths again in
  `pnpm test`). A change to the full map's look
  (`src/render/map-style.ts`, the palette, `src/tools/overview.ts`) likewise needs the maps built
  again: `overview.map-test.ts` fails on a stale overview.
