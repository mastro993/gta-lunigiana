# Development

How to run the game from a checkout, what each `pnpm` script does, and where the code lives. The
workflow every change follows is in [CODING_STANDARDS.md](../CODING_STANDARDS.md).

## Running the game

The [README](../README.md#run-it-on-your-machine) has the requirements and the commands. This
section holds the details.

### Maps in a fresh checkout

The maps are not in git. `pnpm maps` downloads the inputs `data/raw.lock.json` lists, then puts both
maps and the L test region in place: from this machine's store when any checkout or worktree has
built them from the same inputs, else from CI when a run has and the GitHub CLI is signed in, else
by building them ([One build a map](map/one-build-a-map.md)). So a new worktree needs only `pnpm
install --frozen-lockfile` and `pnpm maps`. The tests and `pnpm lint` read the maps too. [Map
inputs](map/inputs.md) explains the inputs and how to change them.

### The dev server

`pnpm dev` serves the game at `http://localhost:5173` and on the local network, so a phone on the
same network can play: open the `Network` address that Vite prints. Anyone on that network can reach
the server, so stop it on a shared network you don't trust.

It watches the checkout as long as it runs, and reads a watched folder again each time a file in it
changes. `vite.config.ts` leaves out what the page is not made of: `data/raw/`, `test-maps/` and
`.research/`, where browser checks keep their profiles (watched, one kept the server on a whole core
with nobody editing). Of `.research/` it watches `base/` alone, the tree
[`pnpm playtest frames`](standards/playtest.md) serves.

### Seeds and maps

Every load is a new world, starting on today's date at 08:00 Rome time once you dismiss the title
card. Add `?seed=N` (for example `http://localhost:5173/?seed=42`) to replay the same world: the
seed drives every random choice, so the same seed and the same keys give the same game.

`?map=cesena` loads the separate Cesena map, as **Cesena** on the title card does. It covers a
continuous 29 × 34 km area from the Adriatic coast through Cesena and Cesenatico to Mercato
Saraceno, and does not extend Lunigiana. It uses OpenStreetMap streets and building footprints and
Regione Emilia-Romagna's 5 m terrain model. Building heights without OSM height tags and road widths
are defaults, not surveyed measurements ([map.md](map/cesena.md)).

### Dev tools

In dev mode, the backslash key toggles the Ritmo monitor, P toggles the debug menu, and
`http://localhost:5173/lab.html` opens the audio audition page: every sound on a button, its params
on sliders, heard from a distance you pick (see [audio.md](audio/host.md#the-audition-page)).

The debug menu sets the time (stop the clock or run it 10 or 60 times faster, pick the time of day
and the date, jump to sunrise or sunset), the weather (leave it to the day's plan or force a regime,
settled at once if you like, with today's odds and the weather seed read out) and the vehicle
handling, and shows the trains: each line's next train, each train and who drives it, and each level
crossing's arms, light and bell, with a button that calls a train onto every line no AI train runs
on. The handling knobs it changes stay for the next load; the time and the weather do not (see
[weather.md](weather/look.md#the-hud-and-the-dev-menu)).

## Package scripts

Every script runs with `pnpm`:

| Script | What it does |
|---|---|
| `pnpm dev` | Vite dev server on port 5173, open to the local network (`--host`) |
| `pnpm build` | production build into `dist/` (CI's `pages` job adds `--base=./`) |
| `pnpm preview` | serves `dist/` on port 4173 |
| `pnpm check` | `format:check`, then `typecheck`, then `lint`, then `test`, then `test:long`, then `test:map` |
| `pnpm format` | `oxfmt`: formats the code, JSON, YAML, HTML and CSS in place |
| `pnpm format:check` | `oxfmt --check`: fails on any unformatted file |
| `pnpm typecheck` | `tsc` (no emit), over what the edits since its last run reached (`incremental`): 2 s of CPU where a whole check takes 10; CI's runners start with nothing kept and check everything |
| `pnpm lint` | type-aware `oxlint` with the Ritmo plugin and the project's own (`lint/`), warnings failing, then `ritmo-devtools lint src/lint.ts`, then `knip --exports` for exports nothing imports |
| `pnpm test` | `src/**/*.test.ts`, `lint/**/*.test.ts` and `.claude/hooks/**/*.test.ts` under node's test runner, each in a `__tests__` folder beside the module it tests, but the files that passed before on the same code and files; `--fresh` runs them all ([ADR 0015](adr/0015-keep-the-passes-of-slow-tests.md)); none of them checks every tile or feature of the map or takes 0.4 s or more alone, so all of them ran in about 18 s on a 14-core Mac (2026-11-22) |
| `pnpm test:long` | the long checks, `src/**/*.long-test.ts` (joyrides and replays, statistics over many seeds or renders, the weather calibration), each about 0.4 s or more alone, skipping those that passed before as `pnpm test` does |
| `pnpm test:map` | the map checks, `src/**/*.map-test.ts`, over every tile, chunk and feature of the built maps (run it after `pnpm maps`), half as many files at once as the machine has cores, skipping those that passed before as `pnpm test` does |
| `pnpm maps` | puts both maps and the L test region in place: brings `data/raw` to its lock, then takes each map from the machine's store or from CI when it is built already from the same inputs, else builds it, the regions side by side |
| `pnpm map [--force]` | the same for Lunigiana's alone: `src/sim/map/monzone.bin` and its tiles (`src/sim/map/monzone/`), with the tables the game reads from them, the full map's picture beside the tiles (`overview.png`) and the map stamp (`stamp.json`); `--force` builds it whatever the store holds |
| `pnpm map --region cesena` | the same for the separate Cesena map, `src/sim/map/cesena.bin` |
| `pnpm map --region lunigiana-l` | builds a test region into `test-maps/` (gitignored, never shipped): from Lunigiana's inputs `lunigiana-l`, an L that CI builds and `pnpm test:map` checks, `lunigiana-lucido`, lucido's part alone, or `lunigiana-3x`, three times lucido's built terrain, for the build's memory and time, which `x3-region.map-test.ts` checks against `lunigiana-lucido` (both built by hand) ([test regions](map/test-regions.md)) |
| `pnpm fetch-raw [--prune]` | brings `data/raw` to what `data/raw.lock.json` pins (`pnpm maps` runs it first): each file missing or different comes from the machine's store or else its release, its SHA-256 checked; with `--prune` it first deletes the files the lock does not list, as CI does |
| `pnpm pin-raw` | uploads the inputs a fetch tool changed to a new `raw-YYYYMMDD` release (of the contributor's fork, without push access) and pins them in `data/raw.lock.json` |
| `pnpm mirror-raw` | copies the inputs the lock pins to a contributor's fork into this repository's releases (the Mirror raw inputs workflow runs it on every merge that changes the lock) |
| `pnpm ci-times [--since YYYY-MM-DD] [--runs N]` | the median wall time of the newest N (20) successful pull request CI runs, those that took every map from other runs and those that built one, against their targets (12 and 40 min), and every github-pages deployment that went out before a passing `check` on its commit; exits 1 when either target is missed or such a deployment exists ([docs/specs/faster-merges.md](specs/faster-merges.md)) |
| `pnpm fetch-osm <part>` | downloads a Lunigiana part's OpenStreetMap extract again into `data/raw/osm/<part>.osm.gz` (`lucido`, `fivizzano`, `fosdinovo`, `aulla`, `sarzana`, `bagnone`, `comano`, `pontremoli`, `coast`, `cisa` or `zeri`), which the build merges with the other parts' |
| `pnpm fetch-osm --region cesena` | downloads the Cesena extract into `data/raw/osm/cesena.osm.gz` |
| `pnpm fetch-rt <part>` | downloads a Lunigiana part's Regione Toscana sources again into `data/raw/rt`: its surveys, its dated footprints into `sedimi/<part>`, its land cover into `ucs/<part>.json.gz`, and the terrain of the 2 km tiles it meets, mosaicked from every part's LiDAR and the fallback chain past it, into `dtm/<i>_<j>.bin`, adding the cells a tile's file lacks and keeping every cell another part's fetch wrote, then the canopy over those tiles into `canopy/<i>_<j>.bin` the same way, from the canopy's chain (the 2021 surface model alone; `pnpm fetch-rt <part> canopy` goes on, once `pnpm pick-canopy` has written the manifest's `canopyLidar`, to those LiDAR sheets and then CHMv2) (after `fetch-lig` for a part whose tiles reach Liguria, whose DTM crops it reads, and after `fetch-osm` for one whose extract holds a coastline, seaward of which it fills the sea); `pnpm fetch-rt <part> ctr` only the surveys (the CTR 1:2000 sheets of 2019 and 2009, the CTR 1:10 000 sections and the DBT 1:2000 the part's manifest lists), leaving the terrain and the land cover as they are, `pnpm fetch-rt <part> ucs` only the land cover, `pnpm fetch-rt <part> sedimi` only the dated footprints, and `pnpm fetch-rt <part> canopy` only the canopy |
| `pnpm fetch-lig <part>` | downloads Regione Liguria's sources over a part into `data/raw/lig/<part>` (today `fosdinovo`, `aulla`, `sarzana`, `pontremoli`, `coast` and `zeri`, the Lunigiana parts whose tiles reach Liguria): the NC5's buildings, minor buildings, industrial structures, carriageways and mapped area, the DTM ed. 2023's native cells cropped per 2 km tile, the land use ed. 2025's kept classes, the forest types (Tipi Forestali ed. 2025 and 2010), the beaches (Spiagge) and the sea floor's isobaths (P.T.A.M.C. - C01 Batimetrie); `pnpm fetch-lig <part> tipi` only the forest types, `pnpm fetch-lig <part> recinzioni` only the NC5's walls and fences |
| `pnpm fetch-rer --region cesena` | verifies the terrain licence and downloads Emilia-Romagna's DTM into `data/raw/cesena`, verifies the land use's and downloads its 2023 edition into `data/raw/cesena/uso-suolo.json.gz`, and the canopy pixels its tiles lack, from CHMv2, into `data/raw/cesena/canopy`; `pnpm fetch-rer --region cesena landuse` only the land use, `… canopy` only the canopy |
| `pnpm fetch-istat --region <region>` | downloads the census of 2011's homes by section, Liguria's for `lunigiana` and Emilia-Romagna's for `cesena`, into `data/raw/istat/<region>.json.gz` |
| `pnpm rt-index <part>` | lists the Regione Toscana CTR 1:2000 sheets, the CTR 1:10 000 sections, LiDAR tiles and DBT 1:2000 blocks (each of these three with its archive's name and licence) and the DSM 2021 elements over a part into `.research/<part>/index.json`, for its manifest |
| `pnpm pick-sheets <part>` | the 2019 CTR sheets whose mapped area meets the part, against its manifest; `--write` updates `data/parts/<part>.json` |
| `pnpm pick-lidar <part> [--lots 004,005] [--canopy]` | replays `fetch-rt`'s first-wins LiDAR mosaic to keep the tiles that write a cell, report the holes and the DSM 2021 elements over them and over every cell the part's tiles need (the canopy's), against the manifest; `--write` updates it, and `--canopy` lists and writes the canopy's elements alone, without the replay |
| `pnpm pick-canopy <part>` | the LiDAR sheets that fill the pixels of the part's canopy the 2021 surface model leaves, after `fetch-rt <part>` has pinned it: Regione Toscana's alone, newer flights first, each kept only for the pixels it holds first, with the area left for CHMv2; `--write` sets the manifest's `canopyLidar`, then `pnpm fetch-rt <part> canopy` fills them |
| `pnpm coverage <part>` | per comune, the share of the part mapped by the 2019 CTR, each LiDAR lot and, once fetched, each source of the terrain past the LiDAR, and OSM forest against the land cover's woods, as a table and a PNG |
| `pnpm footprint-check <part>` | villages and building clusters within 300 m of the edges of the part's play area (its mask, else its rectangles), and roads that leave it across them and come back |
| `pnpm ortho <x0>,<y0>,<x1>,<y1> [layer] [out.svg] [--px <m>]` | a Regione Toscana orthophoto crop with the built map's buildings, stone cores and water widths drawn over it, for tracing the hand tables |
| `pnpm playtest shots\|frames\|perf\|drive <url> …` | drives a running headless Chrome over CDP: screenshots of map spots and the full map; the paused frame at each spot drawn by a base commit's pixel view and by the page's, compared byte for byte and timed on the GPU; a cold start (or with `--warm` a second visit) against its budgets: first frame, MB and longest task before it, frame rate and slowest frames, heap after GC (at a point with `--at`); either on another day with `--date` and its clock held at `--time` (shots and frames under `--weather`, and at a graphics preset with `--graphics`), and perf after `--traffic N` traffic vehicles stand; or a 40 m/s run along the SP59 to Vinca (or `--route`'s points) with the slowest frame at each tile seam, the tiles in memory and the heap at the end; every mode fails, with no report, once the game stops |
| `pnpm perf <url> [--warm]` | `pnpm playtest perf`: a cold start of the game against its budgets; exits 1 when a number breaks one. `--warm` measures a second visit, after the service worker kept the first one's files, against 0.5 MB before the first frame (a production build) |
| `pnpm map-diff <a.bin> <b.bin> [--except <category,...>]` | each map's map stamp (the commit it was built from), then the differences between two built maps (each global file with its tiles beside it), by category, a reorder of the walls or the trees included, and buildings that differ only in their id as one `ids:` line; exits 1 when they differ in a category `--except` does not accept |

## Repository layout

The simulation, the browser hosts and the map tools live in separate folders:

| Path | Contents |
|---|---|
| `src/sim/` | the simulation: Ritmo schema, systems, collision, routes, drive physics (chassis, tyres, drivetrain, the arcade assists), crash damage, the handling knobs and presets, the animal species, tuning. Headless and deterministic |
| `src/sim/sky/` | the game clock and Rome's calendar, the map's place, the sun and the moon, the national climate model and its daily odds, the day plan, the weather regimes and what the weather is at a point (temperature, rain and snow, wet and snowy ground, fog, wind) |
| `src/sim/rail/` | the railway: its lines from the map, the ATR 220 and its dynamics, the cars on their bogies, level crossings, the AI train drivers and the dispatcher, boarding and driving a train (its SCMT and buffer stops, trains meeting), and the world around the trains: traffic at the crossings, what people and animals make of them, what a train strikes |
| `src/sim/water/` | the rivers: their flow from the weather's rain, their depth and current along each reach, and people and animals wading and swimming in them |
| `src/sim/systems/` | one file per system group (spawn, enter/exit, foot, footing, drive, melee, guns, dragging, insults, traffic, pedestrians, perception and reactions, animals, their frights, physics, contacts, damage, explosions, the player's reach, populate, populate animals, populate parked, sky, water) |
| `src/sim/population/` | who lives where and who goes out: residents from the buildings, people's looks, parties, farms, and which parked spots hold which car |
| `src/sim/map/` | the generated maps (the global files `monzone.bin` and `cesena.bin`, their 2 km tiles in `monzone/` and `cesena/`, each with the full map's `overview.png` beside its tiles; built by `pnpm maps`, not in git), their file format (`format/`: one layout of sections per kind of file, which the build encodes and the game decodes with), the tiles in memory, the vectors in them (`vectors.ts`: every road line, building, river, area and barrier lies whole in each tile round it), the broad phases cut by tile that answer as one over the whole map (`lattice.ts`, `walls.ts`, `buckets.ts`), types and lookups (heights, walls, road graph, ground elevation, surfaces, land cover, the coarse grid, the play area's outline), and the table of copies the build bakes for readers far from the player (`derived.ts`) |
| `src/render/` | Three.js host code: pixel pipeline, static world meshes (each tile's buildings, roads and rivers made as the tile comes in, `pieces.ts`, the buildings by their type's recipe, `buildings/`, roads in tunnels too, between their bores' dark walls, `bores.ts`; the railway's track, crossings, tunnel portals, the road tunnels' portals and underpasses' head walls and stations among them), the look of the HUD's maps, which the build shares (`map-style.ts`), the woods' trees, which wear the game's day in the tree shader (`sky/season.ts`, the season fronts from `src/sim/sky/leaves.ts`), people, animal and vehicle models, the trains (the ATR 220 in DPR livery) and the level crossings' arms and lights, blood pools, tyre marks and smoke, the blob shadows under the actors with Shadows Off, damaged engines' smoke and fire, explosions and charred wrecks, the render schedule; `sky/` lights the day and the night and draws the weather (fog, snow, wet ground, cloud shadows, rain and snow, lightning, street and platform lamps, lit windows, headlights) |
| `src/audio/` | Web Audio host code: the audio schedule, the acoustics director (vehicles, trains and level crossings, people, conversations, animals, the valley, the time of day, the weather, the thunder and the guns), the speaker and mixer, the synths, the gunshots' recorded takes (`samples/`), the audition page |
| `src/audio/speech/` | the Italian-sounding speech: what people say, and a formant synthesiser that voices it |
| `src/hud/` | DOM HUD: the title card as loading screen, location names, the clock and weather readout, prompt, the “Sei morto” card when the player is killed, speedometer, the gun's corner and crosshair, minimap, full map (M), touch controls (mobile mode), the gamepad's menus, settings (Esc) with the vehicle physics and the graphics, and the dev-only debug menu (P) for the time, the weather, the vehicle handling and the trains; the settings and the menu set the handling through one store, the menu the sky through another and calls trains through a third |
| `src/tools/` | the region-aware map pipeline (`build-map.ts`, which takes a map built already from the machine's store (`store.ts`) or from CI (`ci-map.ts`) or runs the build's programs (`programs.ts`): `build-cut.ts`, with its phases `build-sources.ts`, `build-terrain.ts` (`off-map.ts` lists the streams from beyond its grid), `build-world.ts` and `assemble-map.ts` and, beside them, `sample-grid.ts`, `drain-land.ts` and `scatter-trees.ts`, `bake-pool.ts` with its `bake-worker.ts`, `paint-overview.ts` and `finish-map.ts`, the cut handed on in files (`cut-files.ts`, what a process wrote read back by `read-value.ts`); `region.ts` holds the regions and their parts (`part-masks.ts` their masks' rings), `play-area.ts` the outline of the parts' union the map is clipped to and walled along; `tile-map.ts` cuts the map into tiles, `stamp-map.ts` stamps them with the build hash, `tile-vectors.ts` puts each vector in the tiles round it, `bake.ts` bakes the tables the game reads from them (each bake's landing and empty value in `bake-landings.ts`), `bells.ts` finds the church bells over the whole map, and `overview.ts` paints the full map's picture with `paint-raster.ts` into a PNG (`png.ts`, whose command line prints the image data CI hashes), which `vite-overview.ts` halves for the page (`overview-small.ts`); `map-file.ts` reads a map back whole (a build of the format version before too, `map-upgrade.ts`)), the road and rail profiles (`profiles.ts` fits the chains `chains.ts` joins in the order `chain-order.ts` gives, `road-passes.ts` the roads pass by pass, and again where `deck-limits.ts` finds a pinned junction leaving a deck short, `deck-humps.ts` humping the decks that need it, `deck-forks.ts` keeping a deck that forks off another at its level while they overlap, the paths' and steps' decks and their approaches last in `path-pass.ts`), the surveys of the ground read into one record (`ctr.ts`, `dbt.ts`, `nc5.ts`, merged by priority in `surveys.ts`, a building two sources map kept once by `overlap.ts`, their building ids in `survey-ids.ts`), the downloaders (`fetch-osm.ts`, `fetch-rt.ts` with its terrain, a file a tile, in `fetch-dtm.ts` and `dtm-tiles.ts` and its canopy, a file a tile, in `fetch-canopy.ts` and `canopy.ts`, `fetch-lig.ts` with Regione Liguria's services in `liguria.ts`, `fetch-rer.ts` with Cesena's terrain, land use (`rer-land-use.ts`) and canopy, `fetch-istat.ts`), the coast (`coast.ts`, the sea closed from OpenStreetMap's coastline; `beach-coast.ts`, that line led round the beaches it cuts; `sea-fill.ts`, the terrain's sea step; `shore.ts`, the beaches, piers and breakwaters; `sea-floor.ts`, the sea floor from Regione Liguria's isobaths), the pin of their output (`raw-lock.ts`, `fetch-raw.ts`, `pin-raw.ts`, and `mirror-raw.ts` for a contributor's pin) the map inputs and each map's key over them (`map-key.ts`, on the hash of a program's code, `code-key.ts`), the map stamp (`map-stamp.ts`), the tests' runner, which keeps their passes (`test-memo.ts`, `test-reads.ts`, `code-keys.ts`), what a CI run checks and whether main deploys a pull request's tested maps (`ci-plan.ts`), and CI's wall time and deploy check (`ci-times.ts`), the tools that scope and check a new part (`rt-index.ts`, `pick-sheets.ts`, `pick-lidar.ts`, `coverage.ts`, `footprint-check.ts`, `ortho.ts`, `playtest.ts`, `map-diff.ts`), the canopy's chain (`canopy-sources.ts`, CHMv2's tiles in `chm.ts`), the LiDAR sheets it reads (`pick-canopy.ts`, choosing them in `canopy-picks.ts`) and the canopy gate a candidate canopy source is measured by (`node src/tools/canopy-gate.ts`, its count in `canopy-gate-report.ts`), the sim's step time and traffic standing at a spot with the clock held (`node src/tools/sim-steps.ts --at=x,y --date YYYY-MM-DD --time HH:MM`), and a top-down preview renderer |
| `src/maps.ts` | browser map catalogue and validation of the `?map=` choice |
| `src/boot.ts`, `src/handover.ts`, `src/slices.ts` | browser entry: downloads the global map and the tiles round the start with progress, then imports the game; the hand-over `main.ts` waits at for the start's tiles; the slices of work that yield between 50 ms tasks |
| `src/cache/` | the service worker that keeps the hashed files for the next visit (`sw.ts`, built into `dist/sw.js` by `vite.config.ts`' plugin `src/tools/vite-sw.ts`; `assets.ts` holds its keep, byte-check and evict rules, `register.ts` the page's side, `keep.ts` their message, `drop.ts` the page's last-resort drop of the cache after a failed start, unless it is the first in a row and lost its connection); `src/tools/cache-deploy.ts` checks it across a deploy |
| `src/stream.ts` | browser host: brings the map's tiles in as the player moves and lets them go behind |
| `src/tile-worker.ts`, `src/tile-decoder.ts`, `src/tile-parts.ts` | the worker that decodes the tiles as they stream in, the page's side of it, and the parts a decoded tile crosses in |
| `src/main.ts` | browser host: builds the scene, makes the runtime, runs the fixed loop |
| `src/lint.ts` | the target `ritmo-devtools lint` checks: the `setup` and `update` schedules, with the render and audio schedules described |
| `vite.config.ts` | Vite's config: the plugins that make the full maps' small overviews and the service worker, and what the dev server does not watch |
| `index.html` | canvas, HUD and touch-control markup, title card (the loading screen), and the switch to mobile mode |
| `lab.html` | the audio audition page (dev server only) |
| `data/raw/` | the map inputs, not in git: OpenStreetMap extracts by part, Regione Toscana surveys (CTR, DBT), terrain and canopy by 2 km tile and land cover and dated footprints by part, Regione Liguria NC5, DTM crops, land use, beaches and sea-floor isobaths by part, Emilia-Romagna DTM |
| `test-maps/` | the test regions' builds (`pnpm map --region lunigiana-l`), not in git and never shipped |
| `data/raw.lock.json` | the pin of `data/raw`: each file's SHA-256, size, release asset (and `from`, the fork it was first pinned to, kept once mirrored) and source, the sources' shared steps held once so it stays under the 1 MB a tracked file may take |
| `data/parts/` | each Lunigiana part's source manifest: the CTR sheets of 2019 and 2009, the CTR 1:10 000 sections, the DBT 1:2000 comuni, whether it takes the dated footprints (`sedimi`), LiDAR tiles, 10 m DTMs, DSM 2021 elements (for the terrain and for the canopy) and the LiDAR sheets the canopy reads past the DSM 2021 (`canopyLidar`) `fetch-rt` downloads for it |
| `CREDITS.md` | the data sources, their attribution and licences; `pin-raw.test.ts` checks that the release notes carry the same credits |
| `docs/` | how the game works: a hub for each area (`architecture.md`, `gameplay.md`, `map.md`, `weather.md`, `water.md`, `audio.md`) lists the topic files in the folder of its name; `places.md`, `controls.md` and `development.md` hold the map's places, the controls and this page; `docs/standards/` holds the checks for each part of the game, `docs/adr/` the decisions and `docs/specs/` the designs features were built from |
| `.github/` | the workflows (CI, which deploys to GitHub Pages, Mirror raw inputs for a contributor's pinned inputs, and Pullfrog, a hand-run agent), the pull request template and the actions CI's jobs share: `actions/setup/` (pnpm, Node and the dependencies), `actions/map/` (build and hash one region's map) and `actions/built-maps/` (download the built maps) |
| `.node-version` | the exact Node version CI and Pages install, so every job works out the same map keys |
| `.gitattributes` | LF line ends in every checkout, whatever git is set to on Windows, so two checkouts on a machine hold the same bytes and share the tests' passes |
| `.oxlintrc.json`, `knip.jsonc`, `.oxfmtrc.json`, `lefthook.yml` | lint rules, the entry points the unused-export check starts from, formatter settings, and the git hooks that format and lint each commit and check each push |
| `.claude/settings.json`, `.claude/hooks/` | the Claude Code project settings and their Bash hook, which refuses an agent's foreground polling loop ([Checks](architecture/checks.md)) |
| `lint/` | the project's own oxlint plugins, one file each named after the plugin (`test-files.ts`: each test and map check in a `__tests__` folder) |

## Deployment

Every push to `main` publishes the game to GitHub Pages at <https://gta-lunigiana.fedemas.dev/> once
CI's `check` passes on it: the `pages` and `deploy` jobs of `.github/workflows/ci.yml`, with the
maps the merged pull request's run tested ([Checks](architecture/checks.md)).
