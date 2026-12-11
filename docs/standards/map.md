# Map standards

Checks for a change to the map pipeline (`src/tools`), the map code (`src/sim/map`) or its inputs
(`data/raw`), on top of the steps in [CODING_STANDARDS.md](../../CODING_STANDARDS.md). CI builds the
maps from the pinned inputs, checks that two builds match and runs `pnpm check` on them, but it
never compares a change's map with the map before it, so these runs are yours.

## Every map change

- Run `pnpm map` once. CI builds the maps on x64 and again on arm64 (the `reproducible` job),
  and its `check` job compares the two builds' hashes. Build twice locally only for a change to
  ordering: a `Map` or `Set` walk, a sort's ties, parallel work. Then the two builds print the same
  build hash, and the gunzipped files are byte-identical (`for f in src/sim/map/monzone.bin
  src/sim/map/monzone/*.bin; do gunzip -c $f; done | shasum`). Keep the build before in your own
  worktree, not a folder other streams share (`mkdir -p .research/before && cp -R
  src/sim/map/monzone.bin src/sim/map/monzone .research/before/`, its map stamp
  `monzone/stamp.json` with it), before you change any map input: a build after that is stamped
  dirty, or on a commit of yours. `pnpm map-diff .research/before/monzone.bin
  src/sim/map/monzone.bin` says what a change moved. Its first two lines are the two maps' stamps:
  the before's names your base commit with inputs that match it, or the diff also counts what
  other commits moved (parts #19–#21 lost hours to such a before). When a change may move only
  some categories, name them: `pnpm map-diff … --except trees` still prints the trees'
  differences but exits 0 only when nothing else differs (a reorder of the walls or the trees
  counts as a difference: the physics resolves contacts in wall order). It
  compares maps of any size: the flat lists (walls, trees, graph nodes and edges, traffic and walk
  sets) and the trees' ids on a spot go through a hash index in typed arrays
  (`src/tools/tuple-index.ts`), as a JS `Map` holds at most 2^24 = 16,777,216 entries, fewer than
  Lunigiana's trees (`map-diff-dense.long-test.ts` holds 2^24 + 2000 trees).
  Buildings that differ only in their id print as one `ids:` line under buildings, and a farm on
  one is no difference: a survey's ids encode its source and section (`survey-ids.ts`), so a change
  to that encoding shows as that line alone, which `--except buildings` accepts. A change to the
  file format (`MAP_VERSION` in `src/sim/map/format/sections.ts`) rewrites the reader of the version
  before (`src/tools/map-upgrade.ts`, which `readWholeMap` calls) for the version it replaces, so
  `pnpm map-diff` still compares the build before with the new one, and drops the reader of the
  version before that: no build of it is left to compare. Today it reads version 6 as one of 7. A
  change to the shape of a baked table's
  entry (a mouth's new kind, or a field added, renamed or removed) is such a change, since a build
  before it would be read wrong; a change to which entries the bake gives, in the same shape, is a
  rebuild (`pnpm maps`) alone (the user's answer to issue #111's seventh question). The parked
  spots, the farms and the lamps travel field by field in the global file's sections, so a field
  added to one is such a change too: it fails to compile until `PARKED_FIELDS`, `FARM_FLAGS` or
  `LAMP_WORDS` in `src/sim/map/format/baked-tables.ts` gives it its place, and the build throws on
  a parked spot with a key `PARKED_FIELDS` lacks, which the file would drop.
- Run `pnpm test:map` (or `pnpm check`) on the rebuilt map: the checks over every tile and feature
  of the map live there, not in `pnpm test`, and so does the test region's (the L:
  `pnpm maps` builds it into `test-maps/`; without it its checks are skipped, but fail in CI,
  which builds it).
- Draw the changed area with `node src/tools/preview-map.ts` (a top-down PNG in `.research/`) and
  look at it.
- A rebuilt map shifts pinned positions: test coordinates, bot waypoints and screenshot spots.
  Find them again by geometry. A test reads what a new part changes (the tiles, the box, the
  outline, the extracts, the kinds of terrain seam, the names a fitted map leaves out) from `PARTS`
  and the region's geometry, or asserts the rule it guards, never a literal a part must re-pin; a
  literal stays only where a part's change is to be looked at first (the tunnels' counts).
- Place hand-made tables (`STONE_CORES`, `LANDMARKS`, `VILLAGES`, stream widths, district discs) on
  orthophotos and OSM nodes, with a comment saying how. A width by reach, a threshold on a way's
  mean ground (the Bardine's, the Bardinello's, the Osca's, the Penolo's, the Amola's and, above y
  26000, the Verde's, the Magra's and the Magriola's in `water-sizes.ts`) or on the km of
  watercourse draining into it (the Taverone's, where a mean ground parts no branch from the other),
  takes the ways either side of its threshold, the nearest on each branch it cuts, into a widths
  test of `src/sim/map/__tests__/water.map-test.ts`: nothing else shows a typo in it, or a rebuild
  or a new extract that moves a way across it (the Bardinello's gorge pair sits 1.3 and 1.7 m from
  its 267 m).
- `data/raw` is pinned by `data/raw.lock.json`; `pnpm fetch-raw` restores it. Fetch again
  (`pnpm fetch-osm <part>`, `pnpm fetch-rt <part>`, `pnpm fetch-lig <part>`) only to change the
  inputs on purpose: OSM returns current edits, so the map moves. Then run `pnpm pin-raw` and
  commit the lock, or CI's `pnpm fetch-raw` fails. `pnpm pin-raw` publishes the files as release
  assets of the public repository. So ask the user once per part, in the opening round, whether to
  pin its inputs when they are final. Ask once at the start of any other change of the inputs. That
  answer covers each `pnpm pin-raw` the part or change runs. A contributor without write
  access runs the same `pnpm pin-raw`, which pins to their fork; the Mirror raw inputs workflow
  copies those files into this repository's releases on merge (`pnpm mirror-raw`).
- A change to the code that bakes the global file's tables (lanes, parking, water beds, farms,
  lamps, and in `derived` the bells, the walkers' residents, the farms' centres and the road
  tunnels' mouths) needs both `pnpm map` and `pnpm map --region cesena`: `bake.map-test.ts` and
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
- Docs state rules, limits and their reasons. A figure measured on one build (a size, count, peak,
  time or hash) goes in the PR body; a limit's own check holds its number.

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
- **Overpass** is often overloaded: the pipeline and the scoping tools (`footprint-check`,
  `coverage`, through `osm-box.ts`) read the pinned extracts and the OSM API's `/map` boxes, one
  request at a time, and the kumi.systems mirror serves only a one-off query by hand.

## New map part or biome

The runbook for a new part of a region, a test region or a biome: run its steps in order, each to
its done-check. Issue #3 holds the extent and the order of the parts. The part's issue (#17–#26) or
the biome's (#13–#16) holds its checklist and acceptance criteria. `<part>` is the part's key in
`PARTS` (`src/tools/region.ts`), and its scratch goes in `.research/<part>/` (gitignored). Every
request names only the project in its `User-Agent`, as `src/tools/net.ts` sends it.

### 0. Headroom

1. Read the headroom line in the last map PR's body: `gh pr view <PR> --json body --jq .body`. It
   gives the build's peak, the start heap and the largest tile, each against its [scale
   limit](#scale-limits), and the phone profile's start-up numbers, each against its budget and
   main's ([Start-up budgets](../architecture.md#start-up-budgets)).
2. If a figure has under 10% headroom, file an engine issue. Under 10% is a peak over 2.7 GB, a
   heap over 220 MB, a tile over 0.63 MB, or a phone number within 10% of a budget main holds. A
   budget main already breaks has its own engine issue (#176). Done when each figure has 10%
   headroom, or that issue's PR has landed.

### 1. Opening round

1. Read the part's issue with its comments: `gh issue view <N> --comments`.
2. Read each item against the decisions settled since the issue was written: this file,
   [docs/adr/](../adr/) and [docs/map.md](../map.md). A part issue can predate a decision that
   overrides it.
3. Ask the user every open product question in one round, before the first fetch. The round names
   each conflict step 2 found, and asks whether to run `pnpm pin-raw` once the part's inputs are
   final ([Every map change](#every-map-change)). If a tool the part needs is missing, name the
   issue that adds it and ask before you build it. Done when the user has answered every question.
   The pin answer covers each `pnpm pin-raw` of the part.
4. Keep the maps before the change, before step 2 changes any map input: `mkdir -p .research/before
   && cp -R src/sim/map/monzone.bin src/sim/map/monzone src/sim/map/cesena.bin src/sim/map/cesena
   test-maps .research/before/`. Every build after step 2.1 is stamped dirty or on the part's own
   commits. Done when `.research/before/monzone/stamp.json` names the base commit and is not dirty.
5. Shoot the before at each seam the issue draws, on the full map and at the issue's spots (step
   7.3 says how).

### 2. Scope

1. Add the part to `PARTS` in `src/tools/region.ts`: its rectangles on 100 m multiples, and the
   mask its issue asks for. `checkMask` throws on a bad mask when the region loads. A mask may grow
   an earlier part's where it plays a comune whole across their seam. Sarzana's part (#20) plays
   Bolano whole, so Aulla's mask took Bolano's land north of y 3900, the user's choice.
2. Run `pnpm footprint-check <part>`. It reports the places and building clusters within 300 m of
   an edge that is no seam, and the roads that leave the play area and come back.
3. Have a critic, an agent other than the one that drew the part, read the report. Move an edge in
   100 m steps, or bend the mask round each drivable loop that leaves across a border and comes back
   within 150 m. Run one round of bends only, the user's choice on #21 and #25. The loops those
   bends cross, and longer ones, stay cut. Done when the critic agrees, and each finding left on a
   permanent edge is in [Known data limitations](../map.md#known-data-limitations).

### 3. Data coverage

1. Run `pnpm rt-index <part>`. Done when it writes `.research/<part>/index.json`.
2. Run `pnpm pick-sheets <part> --write`. It stores in the manifest, `data/parts/<part>.json`, the
   2019 CTR sheets whose mapped area meets the part.
3. Before the part's first `fetch-rt`, run `pnpm pick-lidar <part> --lots <lots> --write`, with
   the lots in the order the part's issue gives (`004,005` by default). Done when it reports the
   holes left for the terrain chain.
4. Write the rest of the manifest by hand, each list by its rule in [Adding a
   part](../map.md#adding-a-part): `dtm10` from the provinces the holes lie in, and `ctr2009`,
   `ctr10k` and `dbt2k` from `rt-index`'s lists. List a CTR 1:10 000 section only where no finer
   survey maps the part's buildings: its mapped area drops every OSM building in it.
5. Check each source's licence against [Data sources and requests](#data-sources-and-requests).
6. If the part grows the region's box, redo steps 3.1 and 3.3 for each earlier part whose tiles the
   grown box reaches. Step 3.3's `--write` keeps that part's manifest and appends only the tiles
   the grown box needs, so leave the manifest as it is. Then run its `pnpm fetch-lig` and
   `pnpm fetch-rt`, before the part's own fetches. Never run `pnpm fetch-osm` for an earlier part.
   Its extract stays as pinned, and the new part's extract holds the ground the box adds to its
   tiles (`partGround`).
7. Fetch the part's inputs in this order: `pnpm fetch-lig <part>` when its tiles hold Liguria's
   ground, then `pnpm fetch-osm <part>`, then `pnpm fetch-rt <part>`. Without the first two,
   `fetch-rt` fills Liguria's cells and the sea from Emilia-Romagna's DTM, and nothing fails.
8. Run `pnpm coverage <part>`. Done when it writes `.research/<part>/coverage.md`, the PR's table.

### 4. Streams

1. Write the plan of the part's streams in `.research/<part>/streams.md`: each stream's files (its
   fence), its setup and the shape of its report.
2. For each stream, run `pnpm stream-setup <worktree> --from <checkout>`. Done when it prints no
   `rebuild needed`, or `pnpm maps` has rebuilt each map it names.
3. Keep each stream's scratch in its own worktree's `.research/`, never in `/tmp`.
4. Start each `pnpm map`, `pnpm maps`, `pnpm test:map` and `pnpm check` with `run_in_background`.
   Never wait on one in a polling loop ([AGENTS.md](../../AGENTS.md)).
5. Merge the streams into the part's branch one at a time.

### 5. Implement

1. Run `/usr/bin/time -l pnpm map` once per change: step 7.4 reads the peak of the last one. Build
   twice only for a change to ordering ([Every map change](#every-map-change)).
2. Run `pnpm test:map`. Fix each failure at its root cause by a rule for every feature alike, never
   by an exception for one feature or one part ([Map checks for a part](#map-checks-for-a-part)).
3. Stop after three rounds of such fixes. Make each failure left a known limit: its check lists it
   by OSM id with its reason and asserts that it still fails.
4. Run `pnpm map-diff .research/before/monzone.bin src/sim/map/monzone.bin`. Done when each move it
   prints is one that [a part's own data makes](#map-checks-for-a-part), or a bug you have fixed.

### 6. Hand tables

1. Place the part's entries in each hand table on orthophotos and OSM nodes, with a comment saying
   how: `STONE_CORES` (`stone-cores.ts`), `LANDMARKS` (`districts.ts`), the stream widths
   (`water-sizes.ts`), the district discs, and in `VILLAGES`
   (`src/sim/map/__tests__/map.map-test.ts`) each village and hamlet the part's traffic reaches, at
   its OSM place node to 0.1 m. The checks of traffic, parking and district names cover only the
   villages it lists. `pnpm ortho <x0>,<y0>,<x1>,<y1>` draws a crop with the built map's buildings,
   discs and stream widths over it.
2. Have an independent verifier re-measure three random entries of each table. Done when its
   measures match, or each entry it disputes is fixed.

### 7. Verify

1. Commit, then rebuild each map older than HEAD: `pnpm map --region cesena`, `pnpm map --region
   lunigiana-l`, and `/usr/bin/time -l pnpm map` unless `src/sim/map/monzone/stamp.json` already
   names HEAD and is not dirty (step 6's tables are map inputs). Compare each region the part
   leaves alone with its build before: `pnpm map-diff .research/before/cesena.bin
   src/sim/map/cesena.bin`. Done when it exits 0, or each move it prints comes from a rule fixed in
   step 5.2.
2. Run `pnpm check > .research/<part>/check.log 2>&1; echo $?`. Done when it prints 0.
3. Shoot the after at the spots of step 1.5 with `pnpm playtest shots <url> .research/<part>/shots
   <name>:<x>,<y> … map` on the dev server, as [playtest.md](playtest.md) says.
4. Read the build's peak from the last Lunigiana build, steps 5.1 and 7.1 having run it under
   `/usr/bin/time -l`: its maximum resident set size. Build again for it only if neither did.
5. Measure the start on a production build (`pnpm build`, then `pnpm preview`), three runs of each:
   `pnpm perf <url> --desktop`, and `pnpm perf <url>` on the phone profile. Measure the heap
   standing in the part's towns too, with `pnpm perf <url> --desktop --at x,y` on the dev server.
   Done when the desktop's first frame is within 0.9 s, every figure is within its [scale
   limit](#scale-limits), and the phone breaks no budget main holds.
6. If the part adds relief, check the far plane (`FAR` in `src/render/pipeline.ts`) and the shadow
   casters (`CASTERS` in `src/render/shadow-box.ts`) against it; no test checks them. Done when the
   deepest ground in view lies inside the far plane and step 7.3's shots show no clear colour past
   the play area. [Rendering](../architecture.md#rendering) shows how for the Cisa's part (#25).

### 8. Review

1. Before the PR, review the branch through four lenses, each by its own agent: pipeline
   correctness, data fidelity against the real place, tests and docs, and runtime and render
   ([commits-and-prs.md](commits-and-prs.md)).
2. Have a skeptic agent try to refute each finding. Fix the findings it confirms, each bug fix
   with its test proved red first ([CODING_STANDARDS.md](../../CODING_STANDARDS.md)).
3. Once the PR is open, read the Pullfrog bot's review on it, and fix each finding that holds.

### 9. Docs

1. Write the docs once, against the part's last build: its region, sources and rules in
   [docs/map.md](../map.md), the README's coverage and credits, and each new source's credits
   ([Data sources and requests](#data-sources-and-requests)).
2. Write rules, limits and their reasons. Put each figure measured on one build in the PR body.
3. Add each known limit to [Known data limitations](../map.md#known-data-limitations), with the
   check that lists it. Done when `pnpm test` passes its link check, and `git grep` finds each
   name you changed only in its new sense.

### 10. PR

1. Bring the branch up to `origin/main`: rebase it before its first push, and merge `origin/main`
   into it after.
2. Run `pnpm pin-raw` once the inputs are final, as the user approved in step 1.3, and commit
   `data/raw.lock.json`. Done when `git status --short data/raw.lock.json` prints nothing.
3. When the user asks for the PR, open it from `.github/pull_request_template.md`, with `Closes
   #<issue>`, the coverage table, the known limits, the headroom line and the before and after
   shots.
4. Keep CI green, and work through the Pullfrog bot's review (step 8.3).

## Map checks for a part

The map checks a new part's build must pass, and what a part may move ([step 5 of the
runbook](#5-implement) runs them).

- A new part's failures of the map checks are fixed by a rule for every feature alike, as each check
  below says; the failures three rounds of such fixes leave are its known limits, the one exception
  to each check's "never" below (the user's choice, issue #20, after the third round on Sarzana's
  part). The check lists each by OSM id, with a comment giving the reason no rule clears it, and
  asserts that it still fails, so a fix fails the check until the item is dropped; every other
  failure still fails the check. Each is listed in the part's PR and in [Known data
  limitations](../map.md#known-data-limitations), with the check that lists it: Sarzana's crossings
  in `levels.map-test.ts`, for one.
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
  crossing but a known limit (above; [Checks and tools](../map.md#checks-and-tools)).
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
  keeps each whole or drops it, and the walkers' residents count the homes within 60 m of a walk
  edge's midpoint (`EDGE_REACH`), a farm's rural flag those within 140 m (`RURAL_REACH`). The DTM's
  projection lattice, every terrain and cover lookup, the terrain's colour patches, the owls'
  squares and the ambience blocks count from the anchor too, and so do the game's lookups whose
  order it draws on (`ANCHOR`: the traffic and walk edges round a point, the parked spots and the
  farms near one), and a bell's seed comes from its tower's id: `far-part.long-test.ts` grows
  Lunigiana by a synthetic part beyond its south-west corner and finds them all as they were round
  Monzone. The buildings' and the walls' lattices do not yet: they count from the lowest
  corner of their items (`MAP.vectors.lattice.buildings`, `MAP.walls.lattice`), so a part reaching
  farther south or west reorders the houses a cat picks from and the walls a body meets, and a
  seeded game round the earlier parts plays out anew ([Where state
  lives](../architecture.md#where-state-lives)). `x3-region.map-test.ts` checks the terrain, the
  land cover, and the lamps, water beds and parked spots' rests on the 3x test region against
  lucido alone (`lunigiana-lucido`, as the shipped map is no longer lucido). The grown box alone
  does change the place, the catchments, the tiles' `zmin` and `zmax`, the walls near the old edge,
  the buildings, areas and farms across it, and the residents of the walk edges near it ([Adding a
  part](../map.md#adding-a-part)).
- A part's own data moves more, near it, since roads, rail and rivers are carved and fitted whole:
  the place and the catchments; terrain nodes within a few hundred metres of the seams, and along a
  line the seams no longer cut only where its refitted z moves (the line made whole is profiled
  again, and the ground its core holds follows its new z), with the lamps and parked spots' rests
  there; land-cover cells, parked spots, their flags and the lanes by the seams; the district discs
  of the villages by the seams, as each building goes to the nearest place node in play within 600 m
  (`REACH` in `districts.ts`), a town's within 1200 m (`TOWN_REACH`); walls and buildings along the
  old edge; all that stands on the ground an earlier part's mask gains; the tiles' `zmin` and
  `zmax`; the railway, and the ground beyond the play area under a terminal's run-out where the
  grown box gives it real ground (`rail-runouts.ts`, which writes no node in play); and trees in
  the strip along the old box edges. Keep that list true when a part shows more, and treat any
  other move as a bug, since a part's data reaches the earlier parts only across the seams and
  through the z of the lines it makes whole, and through the order the profiles fit their chains in:
  `grownChains` in `chain-order.ts` fits the longest chain touching a node an earlier one set, so a
  line made whole fits earlier and moves the junction z of chains it never touches (Pontremoli's
  A15, SS62 and Pontremolese moved Sarzana's junctions at Santo Stefano di Magra and Vezzano
  9–15 km south). A line's core width never moves the ground: each piece is cored at its own width
  (`Spec.w` in `profiles.ts`), not its chain's widest, so a part that joins a wider piece onto a
  chain leaves the ground along the rest of it as it was.
- Every river leaves the play area down its own course, wherever the outline cuts it: the catchments
  (`catchment.ts`) burn the water beyond the play area too, owning no node, and keep the water that
  comes in from beyond the grid at its ground, so that an entry is no outlet for the water it joins
  ([section 6](../map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). An edge
  with ground past it, short of the box's edge or a notch, is no outlet: with the play area's water
  alone burned, the fill made a lake of a river cut there, and D8 drained it out along another
  water's trench (Fosdinovo's north edge cut the Bardine, whose basin drained out up the Canale del
  Torchio, so that the Bardine read twice its basin). A new part's edges cut new rivers: read the
  area each one leaves with against its basin, and the most any unnamed stream reads. A part lists
  in `OFF_MAP` (`off-map.ts`) every stream OSM maps that brings more than 1 km² in over the grid's
  edge, the box's or a notch's (tiles no part lists), and reaches the play area: at OSM's crossing,
  with what a D8 on the ground beyond brings down it, the streams that join it before the play area
  and the grid's own ground that leaves across an edge and comes back included, as the catchments
  add none of that back; the rivulets under 1 km² each are left out. `catchment.ts` adds an entry
  only where its point lies on the grid's edge, so a part that grows the grid past one measures it
  again at the new edge, on a D8 over the ground beyond it (the build's own steps on a 10 m DEM of
  the Regione Toscana's Massa-Carrara DTM and Liguria's DTM ed. 2023, with no water burned in, as
  OSM's lines lie tens of metres off the 10 m valleys; the part's issue and `OFF_MAP`'s comment say
  which numbers it matched), and an entry that now lies inside the grid goes. A check that read the
  most any piece of an entry's name brought passed a lost entry: an entry no piece starts at is read
  at the piece whose first sample is nearest it, and the check wants at least what the entry
  brings. `src/sim/map/__tests__/water.map-test.ts` checks the main rivers' areas at the edges they
  cross and at their mouths against their basins (the Autorità di bacino del Magra's, ARPAL's
  gauge), and that every stream `OFF_MAP` lists is in play and reads its area (the Torrente
  Dorgia's entry, whose stream runs down La Spezia's side to the gulf with no piece in play, added
  its area nowhere and nothing failed), and `catchment.test.ts` the rules; a failure is the
  catchments' code, so fix it for every river alike, never with an exception for one river or one
  part.
- No building stands twice: `src/tools/__tests__/overlap.map-test.ts` reads every building of
  Lunigiana and fails where two of different sources (by the id's slot, `survey-ids.ts`), or an
  old-schema ruin ring and an `AE_a` unit of its own sheet, share half the smaller one's area or
  more. The build drops a later source's copy by that share (`apartFrom` in `overlap.ts`): a
  centroid test had kept the later copy of any building lying outside its own source's mapped area,
  two 2019 CTR houses at the Liguria border with the NC5's copies among them. A failure on a new
  part or source is the merge's: fix it for every source alike, never by dropping one building by
  hand.

## Scale limits

The limits every map stays under, each with the check that holds its number. A failed scale check
(tile size, build memory, first frame, heap) is engine work first. The engine work goes in its own
PR, which lands before the part's, as for headroom under 10% ([step 0 of the
runbook](#0-headroom)).

- A tile is at most 0.7 MB gzipped (issue #3's engine scale check until 2026-12-11; the build
  prints the largest, and
  `src/__tests__/maps.map-test.ts` fails past it). A tile's vector coordinates go in its first
  packed section (`TILE_LAYOUT` in `src/sim/map/format/tile-file.ts`), never on its line: as text
  they took Sarzana's densest tile past the limit.
- The global file's JSON line is at most 8 MB, 8,000,000 B (issue #5's map.json scale check, which
  #18 asks; `src/__tests__/maps.map-test.ts` fails past it on either map): the game parses the line
  with `JSON.parse` at load, its slowest step, so a bulk array or table goes in a packed section
  after it (`GLOBAL_LAYOUT` in `src/sim/map/format/global-file.ts`), never on the line.
- The build peaks under 3 GB resident (issue #3's engine scale check until 2026-12-11, for CI's
  runners; `/usr/bin/time -l pnpm map`, its maximum resident set size, and its peak memory footprint beside it, which memory
  compression under other work does not lower, when node runs the build itself: under `pnpm map` the
  footprint is pnpm's own). `pnpm map` and `pnpm maps` run node with `MallocLargeCache=0`,
  `--max-semi-space-size=16` and `--heap-growing-percent=20`, each for its reason in [The build's
  memory](../map.md#the-builds-memory): macOS's allocator keeps the last 64 or so freed blocks of a
  megabyte or more resident (up to 0.7 GB), so no cut lowers the peak while it does; the prefix is
  the one `pnpm test` already uses (`NODE_COMPILE_CACHE=…`) and is ignored off macOS. Judge a cut
  with the cache off: with it on a build moves 0.1–0.3 GB from run to run with the allocator's
  luck. The rules the cuts followed: `collect()` (`src/tools/collect.ts`, `gc` exposed at run time,
  so `node src/tools/build-map.ts` needs no flag, in V8's last-resort flavour, which also returns the
  pages it frees to the system) runs at each stage's end (`lap` in `build-map.ts`) and at each seam
  where a phase's values have gone out of scope (after the sources, the profiles, the terrain and
  the world, after the catchments' flood, after the verges, and after each OSM file), since V8
  collects them only as the heap grows; a seam helps only where the values are unreachable, so a
  phase's function returns them before it is called, and a running function holds everything it
  declares until it returns (`solid`). A pass over the grid's nodes works on the listed tiles' and
  leaves the box's others alone (the catchments' flood holds no node outside the listed tiles but
  those beside one), and the DTM holds each row's span of the tiles' cells, not the box's. What grows
  with the box is held in typed arrays at the fewest bytes that keep its values bit for bit (the
  finished grid in decimetres, the trees in 32-bit integers, a node's or a cell's flags a bit each
  in one byte, the walls in exact `Float64Array`s, what few nodes of a grid a stage marks in a
  table), by the phase that reads it and no longer. What a phase hands on to one that reads it later
  is held deflated (the cut's tiles, through the bake and the write); a stage's indexes hold what
  its queries reach (`nearBoxes`), and a deck's fields the nodes within reach of its segments
  (`bandOf`); a bake whose items read the tiles round them takes them tile by tile (`byTile`), as
  the build keeps 16 tiles decoded; a closure's scope keeps every variable any closure of it reads,
  so an index keeps no fill cursors once built (`staticSegs`); and no `TypedArray.from` maps a grid,
  which lists every node first. The next cut is the profiles' end ([The build's
  memory](../map.md#the-builds-memory)).
- The JS heap after GC at the start is at most 245 MB (issue #5's scale check; `pnpm perf
  --desktop` on a production build, three runs). Measure standing in the part's towns too, as a tile's lookups
  grow with what it holds. What the game builds at load from the whole map grows with every part:
  the road graph, the lookups over it and the static grids over the whole map's box. So a new table
  per node or per edge goes in a typed array, and a set of edges is a byte per edge
  (`isTrafficEdge`), never a `Set`; a table over every edge holds what every edge has (a traffic
  edge's lanes stand in `MAP.lanes`, found through one edge table, `trafficSlot`); a lookup works
  out from `graph.nodeX`, `nodeY` and `edgeA`, `edgeB` what it can, with nothing built per edge,
  rather than store it; a subset of an edge index's edges asks the index's grid (`where`), never a
  grid of its own (a grid is a 4–5 MB cell index over the whole map's box however few edges it
  holds); a grid over the whole box keeps its empty cells as bits (`staticGrid`); what a lookup
  builds from a tile holds only what a point or box that reads the tile can ask for
  (`placeRegion`, `tileRegion`), as a tile holds whole every river whose polygon comes near it; a
  build lets go of its scratch before a closure keeps it; and an array a decoder grows by pushes is
  `slice()`d to its length, as it keeps up to half its length again spare. `graph` is typed arrays,
  no object per node or per edge and no array of edges per node. The heap this check reads counts
  typed arrays, so one saves the objects' and the arrays' overhead and no more: a plain array of
  small integers is four bytes an entry as it is. What is left per node and per edge is the decoded
  `MAP.graph` (`xy` 8 B a coordinate, `edges` 4 B an entry, `traffic` and `walk`), the four models'
  baked `MAP.lanes` (a byte an index, two past 256 offsets) and the table of each edge's place among the traffic edges
  (`trafficSlot`, 4 B an edge). The cuts that took the start under the limit are in
  [architecture.md](../architecture.md#start-up).
- A part breaks no start-up budget main holds on the phone profile (`pnpm perf` on a production
  build, three runs, [Start-up budgets](../architecture.md#start-up-budgets)): every map part grows
  the global file each start downloads and decodes whole. The PR gives each number against main's.
