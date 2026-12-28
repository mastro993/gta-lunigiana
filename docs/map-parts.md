# Adding a part to the map

What adding a part to the map rests on and the tools its steps run. This page continues
[docs/map.md](map.md), which describes the build itself.

## Adding a part

The map grows one part at a time: issue #3 holds the extent and the order of the parts, the
[map-part skill](../.claude/skills/map-part/SKILL.md) the steps each part follows, and [New map part
or biome](standards/map.md#new-map-part-or-biome) their rules. This section holds what those steps
rest on and the tools they run. A part is a key in `PARTS` (`src/tools/region.ts`) with its
rectangles in local metres, on 100 m multiples, and, where it plays less than them, a mask, a ring
`<KEY>_MASK` in `src/tools/part-masks.ts` (kept out of `region.ts`, which holds the comment on how
each was drawn, to keep that file under the lint's line cap): one simple counter-clockwise ring on
0.1 m inside the rectangles, its edges and all it encloses, with no strip of play or of the ground
beyond it narrower than 2.6 m between two edges, the bus's 2.55 m, since the outline walls both
its sides (`checkMask` throws on any other when a tool loads the region, naming the fault, and the
region's test checks every region's; the game does not check them: a mask round a gap the rectangles
leave fails too). The region's play area is the union of its parts' masks, or rectangles where a
part has none, and its `bounds`, the built terrain, the box round every part's rectangles ([section
2](map.md#2-projection-and-play-area-geometryts-play-areats)). Lunigiana's parts are `lucido`, with
no mask, `fivizzano`, masked off Emilia-Romagna, `fosdinovo`, masked off Carrara's corner, `aulla`,
masked off Liguria's Calice al Cornoviglio and Follo, `sarzana`, masked off La Spezia's and Lerici's
suburbs and the Gulf of La Spezia, `bagnone`, masked off Emilia-Romagna beyond the ridge, `comano`,
masked off Emilia-Romagna beyond the ridge too, with its bend at the Cerreto, `pontremoli`, with no
mask, `coast`, masked to 1 km round its comuni with its sea, bent out once round the road loops
within 150 m of its edge, `cisa`, masked off Emilia-Romagna beyond the ridge with its bends round
the landmarks on the border, the Passo della Cisa's houses and its farm-track loops, and `zeri`,
last in `PARTS`, masked to the comuni of Zeri, Pontremoli and Mulazzo + 1 km and, in Emilia-Romagna,
to the regional border, with its bends round the landmarks on the border, the Passo dei Due Santi's
chapel, the Zum Zeri ski area's pistes and lifts and its farm-track loops. Its sources are its
manifest, `data/parts/<part>.json`: `pick-sheets` writes `ctr`, `pick-lidar` `lidar`, `dsm2021` and
`canopy`, `pick-canopy` `canopyLidar`, and the rest are written by hand, `dtm10` from the provinces
the LiDAR's holes lie in, `sedimi: true` for a part with ground in Tuscany, whose buildings then
take their age from the dated footprints ([section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)), and the older surveys
from `rt-index`'s lists: `ctr2009` the 2009 sheets whose own mapped area (`AC_a`) meets the part,
among the frames `pick-sheets` lists with no 2019 sheet, and `ctr10k` and `dbt2k` each section or
comune by its archive's name with the MD5 and no extension, as `rt-index` found it
(`S_249020_2010_6707_a797…`,
`DBT2K_045014_PONTREMOLI_2010_2010_3003_21f4…`). List a 1:10 000 section only where nothing finer
maps the part's buildings: its mapped area drops every OSM building in it, but only on the ground
the listing part adds (its rectangles less every earlier part's, in `PARTS` order; `sectionReach` in
`reach.ts`), never on an earlier part's: a section covers up to 40 km² of the parts beside it, and
their OSM buildings stay (the user's choice on issue #24). A comune's DBT applies by the same rule
(`comuneReach`), on the ground of the parts that list it alone: its zones map the survey's area,
which drops every later source's buildings, and the archive is pinned cut to the box round every
part that lists it (the union of their rectangles + 500 m, `dbtRects` in `manifest.ts`), so a zone
cut at that box's edge maps ground whose units the file does not hold. Applied there, it dropped the
other sources' buildings with no unit in their place: Pontremoli's zone mapped Groppodalosio,
Casalina and Previdè, in the Cisa's part, and Groppodalosio's district lost its parked spots. The
pinned units still reach past the listing parts' play areas, as the 500 m pad reaches into their
neighbours. A comune with two DBT surveys, one of 2010–2013 and one of 1988–2006, lists the one that
maps the part: `fetch-rt` pins a comune's layers by its ISTAT code alone, and `readManifest` refuses
two of one comune.

A part's inputs are fetched in the order `fetch-lig`, `fetch-osm`, `fetch-rt`, as `fetch-rt` reads
what the other two write. Liguria's comuni have no CTR or land cover of Regione Toscana's: the build
reads each of a region's parts' NC5 and land use from `data/raw/lig/<part>/`, and `fetch-rt`'s chain
fills the cells its LiDAR leaves from the part's DTM crops there ([section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). On the coast (#21) the
chain's sea step reads the coastline in the part's own extract, and without it the sea's cells and
the shore Liguria's DTM leaves empty fall through to Emilia-Romagna's DTM, which fills them with
junk rather than failing ([Known data limitations](map.md#known-data-limitations)). A coastal part's
sea floor comes from the isobaths `fetch-lig` writes (every Liguria part's fetch writes the file,
empty inland), its beaches' material from Spiagge, and a coastal corner past Liguria's border needs
its province's 10 m DTM in the manifest. A part that moves the box's edge makes the earlier parts'
tiles there longer, so their ground is fetched again before its own (the map-part skill's
[grown-box.md](../.claude/skills/map-part/grown-box.md)). Pontremoli's (issue #24), for one, moved
the west edge from x −23100 to −24700, so Aulla's and Sarzana's tiles of column −12, which
`fetch-rt` had cut at x −23100, ran on to their own edge and took a strip of Liguria's ground.

A part's canopy is the last thing `fetch-rt` pins: the trees' height over the terrain, read from
the canopy's chain ([section 1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)):
the 2021 surface model's elements the manifest's `canopy` lists less the terrain the part's tiles'
files hold, then the LiDAR sheets its `canopyLidar` lists, each less its own survey's terrain, then
CHMv2. A new part runs, in order:

1. `pick-lidar <part> --write` before its first `fetch-rt`, which writes `canopy` with the LiDAR
   picks and the surface model's elements.
2. `fetch-rt <part>`, which writes the 2021 model's canopy after the terrain, also when the terrain
   had nothing to fetch, and stops there: when a tile still lacks pixels (the part's ground past
   Toscana's border, or past the 2021 flight) it says so.
3. `pnpm pick-canopy <part> --write`, which writes `canopyLidar`: the sheets of the cartoteca's
   LiDAR index that hold those pixels, Regione Toscana's alone, newer flights first, each only when
   it holds a pixel no sheet before it does. It prints each sheet with its owner, licence and the
   area it fills first, and the area left for CHMv2, and keeps the sheets listed before after its
   picks. A part with no pixel lacking keeps its manifest as it is.
4. `pnpm fetch-rt <part> canopy`, which fills the pixels from those sheets, then the rest from CHMv2.
5. `node --test src/tools/__tests__/canopy.map-test.ts`, which fails while any tile of Lunigiana's
   parts lacks a pixel.

Pick and fetch a part at a time, in `PARTS` order, as a part's fetch fills the tiles it shares with
a later part. MATTM's lots (006, 007) are never picked: their CC BY-SA 3.0 IT would bind the map the
trees are built into, which the ODbL binds ([section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). A source new to the
chain is measured first with `node src/tools/canopy-gate.ts` ([Checks and
tools](map.md#checks-and-tools)), quoted with its licence in [section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts) and credited in the
README, the three credit blocks of `index.html` and `pin-raw`'s `NOTES`. A part fetched before the
canopy existed (or whose manifest lacks the elements a grown box adds to its tiles) runs `pnpm
pick-lidar <part> --canopy --write`, then steps 2 to 5 with `pnpm fetch-rt <part> canopy`, which
writes the canopy and nothing else (the grown-box steps:
[grown-box.md](../.claude/skills/map-part/grown-box.md)). The canopy fills only the pixels a tile's
file lacks, as the terrain fills only its cells, so a part never moves another's trees, and the
build throws, naming the tile, when a Lunigiana part's tile has no file.

A part grows the built terrain's box, and a box grown west or south of the region's anchor moves the
grid's first node. What the build and the game count from the anchor keeps its bits: the grid
lookups, the land cover's raster, the trees' lattice, the owls' squares, the ambience blocks and the
ground's colours. What is fitted over the whole box (the place, the catchments), counted from its
corner (the render's chunks of 128 m) or cut at its edge (the walls' broad phases, the lines,
buildings and areas across an old edge) moves with it.

The tools below scope a part and check it. `rt-index`, `coverage` and `footprint-check`
write their scratch in `.research/<part>/` (gitignored), `ortho` in `.research/ortho/` unless given
a file, `playtest` in the folder it is given; every request names only the project in its
`User-Agent` (`net.ts`), and the tools print paths relative to the repository.

`footprint-check` and `coverage` read OSM without Overpass, which was down at the start of six of
the eight parts #19–#26 (up to 45 min each): `osmOver` (`osm-box.ts`) reads the pinned extracts in
`data/raw/osm` whose `/map` boxes, as the lock's sources record them, meet the box, and asks the OSM
API's `/map` (`fetch-osm`'s `askMap`, split on a 400 by `fetchSplit`) only for the pieces of the box
they leave, one after another, so a part beside built ones asks little and a built part nothing. It
keeps what an Overpass bbox query selects: the nodes in the box, the ways with a node in it, whole,
and the relations with a member node or way there; `wholeRelations` asks `/relation/<id>/full` for a
relation that lacks a member way or one of its nodes.

- **`pnpm footprint-check <part> [--refresh]`** (`footprint-check.ts`, the report in
  `footprint-report.ts`, geometry in `footprint.ts`) checks what the part's edges cut through: OSM
  over the box round the part's rectangles + 1 km (`osmOver`; place nodes, building centres, highway
  ways, `footprintElements`; cached in `footprint-osm.json`, read again with `--refresh` or once its
  box no longer holds the part's box + 500 m). It judges the part's play area, its mask where it has
  one, else its rectangles' union, cut into straight edges named by the way they face out:
  `E x=4900 y -6100..3900` along a vertical or horizontal line, and on a mask's slanted edge the
  nearest compass point, the bearing and the ends, `NE 53° 800,2000..2000,400`. An edge is cut
  wherever another part's play area starts or stops beside it, and a piece whose outer side lies in
  another part's play area (its mask, or its rectangles without one) is a seam with that part:
  listed, never a finding. It reports the places within 300 m of an edge that is not a seam,
  clusters of 5 or more buildings linked at 50 m with a member within 300 m of one, and the roads
  that leave the play area across such an edge and come back (ways join at shared nodes, so a road
  split into several ways counts); paths and steps are notes, not findings. The play area a road
  leaves, and a place or building lies inside, is every built part's, so a road out through a seam
  runs on a built part and never leaves, and one out and back across another part's edges alone is
  that part's to judge. A road whose way out runs to within 50 m of the query box's edge without
  coming back is listed as unresolved: the 1 km pad is how deep the check sees. It writes
  `footprint.json`, with the mask when the part has one. The findings each part left on its
  permanent edges, which no bend of its mask can clear, are listed in [Known data
  limitations](map.md#known-data-limitations), and the bends its findings led to in [section
  2](map.md#2-projection-and-play-area-geometryts-play-areats).
- **`pnpm rt-index <part>`** (`rt-index.ts`, readers in `cartoteca.ts`, the box in
  `rt-index-file.ts`) lists the cartoteca over the box round every cell `fetch-rt` may read for the
  part, + 500 m (`indexBox`): for a Lunigiana part, the EPSG:3003 box round its tiles' squares cut
  to the region's bounds, whose cells its fetch writes (`tileNeed`); for a test region with terrain
  of its own, its rectangles' box, round the mosaic it writes. The tiles' box holds the rectangles'
  and is wider where a rectangle stops short of its tiles' edges or the region's bounds grow past a
  part's rectangles, so a part that grows the bounds takes the earlier parts' indexes again.
  `pick-lidar` refuses an index whose box is short of today's (`checkIndexBox`), as when a later
  part grows the region's bounds and so the part's tiles' cells. It asks WFS GetFeature on
  `rt_cartoteca.ctr2k` (sheet frames by year), `ctr10k` (section frames by edition), `lidar2k` (the
  tiles' data footprints by lot), `dbt.2k` (a block per comune and survey, its polygon the comune's,
  not the area it maps) and `lidar2k_DSM_autocorrelazione_2021`. The index has no archive names, so
  it asks a text/html GetFeatureInfo (`gfiUrl`) inside each tile's own footprint (`insidePoints`:
  the widest inside spans first, clear of the 50–70 m band below the north edge where the server
  answers nothing, up to 16 points, because the server's footprints do not match the WFS's to the
  metre) for the MD5-suffixed DTM archive and the owner, whose licence the answer states (RT: CC BY
  4.0; MATTM: CC BY-SA 3.0 IT); inside each 2010 CTR 1:10 000 frame for its EPSG:6707 archive and
  licence (`ctr10k`: section, title, flight, archive, licence); and inside each DBT comune for the
  archive of that block's ISTAT code and flight years, among the comune's every survey, and its
  licence. It HEADs every 2009 and 2019 sheet (printing any whose `ctrUrl` is not the index's
  `fileshp`), 1:10 000 section, DTM tile, DBT archive and DSM element and writes `index.json`. The
  run takes as long as the server's GetFeatureInfo answers, which slow down on a busy day.
- **`pnpm pick-sheets <part> [--write]`** keeps the 2019 sheets whose mapped area (`AZR`), clipped
  to the part's rectangles, covers a positive area, and lists the frames that meet the part with
  only older sheets. Without `--write` it prints the difference from the manifest's `ctr`; with it,
  it stores them sorted by name.
- **`pnpm pick-lidar <part> [--lots 004,005] [--canopy] [--write]`** replays `fetch-rt`'s first-wins
  mosaic (`dtm-mosaic.ts`'s reader) on a one-byte mask of the 1 m cells `fetch-rt` fills for the
  part. For a Lunigiana part those are the cells its tiles need (`partTiles`: each tile's square cut
  to the region's bounds, HALO round it, two 1 m cells a lattice cell each way as `tileCrop` takes
  them; `needMask`), and every other cell of the box round them is out of the replay, so an L's
  notch tile is never a hole; for a test region with terrain of its own, its rectangles' crop
  (`cropOf`), all of it to fill. A cell a tile file in `data/raw/rt/dtm` holds counts as written
  first, as `fetch-rt` keeps it; then every earlier part's manifest tiles write, in `PARTS` order,
  as `fetch-rt` mosaics them before the part's (those the index lists: any other lies past its box);
  then RT's tiles of the named lots, in lot order then by sheet, each kept when it writes a needed
  cell nothing wrote before. MATTM's lots are skipped, with their licence, and so is a tile whose
  GetFeatureInfo names no archive or owner, as no owner or licence is known. It refuses an index
  whose box is short of `indexBox`'s, which may lack tiles over the rest. It reports the cells
  needed and held, each tile's area, the holes left for the terrain chain, the surface model's
  elements whose index footprint meets a hole (`elementsOver` with `inHole`), which the chain fills
  the terrain from, and those whose footprint meets any cell the part's tiles need, held or a hole
  (`inTiles`), which the pinned canopy is made from. Without `--write` it prints the difference from
  the manifest's `lidar`, `dsm2021` and `canopy`; `--write` stores all three. Run it before the
  part's first `fetch-rt`: after that its own cells are held too, so a run picks only the tiles a
  fetch would still take (where a grown box adds cells), and `--write` keeps every tile and element
  the manifest lists and adds after them only the picks it lacks (`keptAndPicked`, `mergedElements`:
  the lists only grow, as a fetch's pixels and cells do). To pick a fetched part again from the
  start, empty its `lidar` and `dsm2021` and delete its tiles' files first, as to fetch it again.
  **`--canopy`** lists the canopy's elements alone, before the replay reads a tile, and with
  `--write` stores `canopy` alone: how a part fetched before the canopy gains it, without the
  LiDAR's replay and so without touching its `lidar` or `dsm2021`. A test region with terrain of its
  own has none to add. The `dtm10` list is written by hand, from the provinces the holes lie in (the
  10 m DTMs have no index layer); Emilia's side of a hole takes Regione Emilia-Romagna's DTM 5x5 in
  `fetch-rt`'s chain, as #10 settled.
- **`pnpm pick-canopy <part> [--write]`** (`pick-canopy.ts`, the choice in `canopy-picks.ts`) reads
  the pixels the part's tiles' canopy files lack (`lackingPixels`), lists the sheets of the
  cartoteca's LiDAR index (`rt_cartoteca.lidar2k`, WFS round those tiles) that offer both a surface
  model and a terrain, Regione Toscana's alone (MATTM's lots 006 and 007 never are), and keeps, in
  the chain's order (newer flights first, then by lot and sheet), each whose footprint holds a
  lacking pixel no sheet before it holds. A GetFeatureInfo inside each kept sheet's footprint names
  its two archives with their MD5, and its owner there must be Regione Toscana, or it throws.
  Without `--write` it prints the picks; with it, it stores them as the manifest's `canopyLidar`,
  then the sheets it listed before, which `fetch-rt <part> canopy` reads. Run it after `fetch-rt
  <part>`, which pins the 2021 model's pixels alone, and before `fetch-rt <part> canopy` fills the
  rest: once every pixel is held it picks nothing and leaves the manifest as it is.
- **`pnpm coverage <part> [--refresh]`** (`coverage.ts`, raster in `coverage-grid.ts`) tallies, per
  comune (OSM `admin_level=8` boundaries meeting the part's box, `osmOver`, each whole), the part's
  play area (its mask, or else its rectangles) mapped by the manifest's 2019 sheets, by each LiDAR
  lot (the index footprints in manifest order, first wins) and by no LiDAR, and, once `fetch-rt` has
  written the part's terrain under every cell of its play area, by each source the chain took past
  the LiDAR (surface model, 10 m DTM, Liguria's DTM ed. 2023, DTM 5x5) at each cell's centre: for a
  Lunigiana part from the files of its tiles (`tileSource`: the nearest lattice cell, in the file of
  the tile whose square holds the centre), for a test region with terrain of its own from its
  `dtm-src.bin`. Every part's LiDAR counts in `PARTS` order, so an earlier part's tiles count first
  where they overlap. A source the chain gains fails the typecheck until it has a column, and
  `fillLayer` throws on one it does not know. It tallies the UCS 2019 woods (311–313, 324) against
  OSM's forest too (`landuse=forest` and `natural=wood` over the same box, each multipolygon whole),
  on 10 m cells counted when their centre lies in the play area; the UCS stops at Liguria's border,
  and the tally reads none of Liguria's land use. It caches the comuni and the forest, in local
  metres, in `coverage-osm.json` and the UCS answer in `ucs.gml`, and asks again with `--refresh`.
  It stops when the manifest holds no picks yet. It prints the markdown table for the PR and writes
  `coverage.md` and `coverage.png`.
- **`pnpm ortho <x0>,<y0>,<x1>,<y1> [layer] [out.svg] [--px <m>] [--refresh]`** (`ortho.ts`,
  `ortho-wms.ts`) draws a Regione Toscana orthophoto crop (WMS GetMap in EPSG:4326, which maps
  linearly onto the local frame; 0.5 m a pixel by default, tiled past 4096 px) with the built map's
  building outlines (`monzone.bin` and its tiles joined, `wholeMap`), the `STONE_CORES` discs
  (`stone-cores.ts`) and
  each stream's water width and bed over it, for placing the hand tables. The outlines sit within
  1.8 m of the roofs on the 2010 flight (`rt_ofc.2k10`, the default) and 3.6 m on 2021's, in
  varying directions: roof lean. Its licence
  table follows the layers' metadata: a layer is traceable only when its abstract names Regione
  Toscana (or IGM-RT) as the owner and it links an RT record granting CC BY, as the 1954 flight
  (`10k54`) does. AGEA's flights (`rt_ofc.10k13` and `5k25` among them), Blom's (`10k07`,
  `2k11.aulla`), IGM-RT's 1960s flights (`10k63`, `10k65`, `10k68`) and the layers without an RT
  record (`10k88`, `2k06`, `5k12`) are look only, never traced, and so is any layer the table does
  not list (only band variants such as `.nir` or `.grey.rt` take their flight's row); the tool warns
  and marks the image.
- **`pnpm playtest shots|frames|perf|drive`** (`playtest.ts`, its command line in `playtest-cli.ts`,
  its CDP client in `cdp.ts`, the drive's route, page script and report in `playtest-drive.ts`, the
  frames' page script, report and base tree in `playtest-frames.ts`, the start-up budgets in
  `playtest-perf.ts`; `pnpm perf` runs its `perf`) drives a headless Chrome
  already running ([docs/standards/playtest.md](standards/playtest.md)) in a tab of its own: `shots
  <url> <outdir> <name>:<x>,<y>[,<texels/m>] … [map]` pins the view on each spot (dev builds only:
  it needs `window.gta`) and writes a PNG each, `map` the full map; `perf <url>` loads the page on a
  cold cache as a phone (`--desktop`: as a desktop) and prints the first frame (the card's "Press
  any key"), the MB downloaded and the longest task before it, the frame rate, the p95, p99 and
  slowest frame and the JS heap after a forced GC, failing (exit 1, after the report) when one
  breaks its profile's budget ([Start-up budgets](architecture.md#start-up-budgets)), with `--at
  x,y` (dev builds) standing at that point once its tiles are in memory, reporting the traffic
  standing at the end (`gta.traffic`), and with `--traffic N` first waiting until N traffic vehicles
  stand there (60 s at most). Every mode fails, exit 1 with no report, once the game stops: at once
  when the page logs "game stopped" (`haltOf`: the game's loop catches what a frame throws, so no
  exception reaches the CDP), else at the end when the Stopped card is up (`STOPPED_SCRIPT`: a tile
  that will never come logs nothing), the halt's text on stderr; before, a drive whose game had
  stopped went on counting frames and reported a clean run over part of its route. `--date
  YYYY-MM-DD` (both) starts the game on that day, the page's clock moved there before it loads, so
  its snow line and its woods' leaves are that day's
  ([weather.md](weather.md#the-seasons-snow-line)), and on a dev build stops the clock at noon under
  a clear sky, settled; `--time HH:MM` (both) stops it at that Rome time instead, with or without
  `--date` (a working day's 08:00, for the traffic), and `shots --weather <regime>` holds that
  weather, settled, instead of the clear sky. `frames <url> <outdir> <base src path> <spots>`
  ([docs/standards/playtest.md](standards/playtest.md)) holds the clock (noon unless `--time`) and
  the weather (`--weather`), puts the player at each spot and pauses the game there (dev builds
  only: it needs `gta.teleport` and `gta.tiles`), and compares the frame a base commit's
  pixel view draws with the page's, byte for byte, timing each (`--size WxH` for the page). Both
  take `--graphics <preset>` (High unset). `shots` pins each spot twice: first on the
  coarse grid's height where its tile is not in memory (`gta.heightAt` falls back to it), then, 2 s
  later, once the view's tiles have streamed in, on the exact ground. A dev build's heap reads about
  30 MB over a production build's, so a heap check standing in a town runs on a production build
  with `gta` turned on in a copy of `main.ts`.
- **`pnpm playtest drive <url> [--port N] [--speed m/s] [--seconds s] [--route x1,y1,…]`** (dev
  builds only: it needs `gta.player`, `gta.teleport` and `gta.tiles`) runs the tile streaming at
  speed. It dismisses the title card, teleports the player to the route's start and waits until the
  tiles in memory have held still for 1 s, then each animation frame teleports the player to where
  `--speed` (40 m/s) has reached along the route, held at its end, for `--seconds` (the route's
  length at that speed). The default route is the SP59 from Monzone to Vinca, chained from the
  whole map's roads with ref SP59 (`wholeMap`: their lines are in the tiles, so the tool reads them
  all at startup) through their shared ends, from the free end nearest the spawn and at a fork
  toward Vinca (it throws when the chain ends more than 500 m from Vinca, so a rebuild that splits
  the road fails loudly). It prints one JSON line: the slowest and p99 frame, the slowest frame
  within 1 s of each tile seam the player crosses and of them all, the frames over 30 ms with where
  they came, the most tiles in memory at once, those in memory at the end and the heap after GC. A
  route whose straight legs leave the play area holds the bot at the outline, which teleports
  toward a goal past it each frame and draws slow frames there that a player standing still does
  not.
- **`pnpm stream-setup <worktree> [--from <checkout>]`** (`stream-setup.ts`) sets up a stream's
  worktree. In it, it runs `pnpm install --frozen-lockfile`; clones `data/raw` from the checkout
  `--from` names, or else from the first other worktree of the repository that holds one, when the
  worktree has none, copy-on-write where the disk can (`cp -c` on macOS), never as a symlink, which
  the raw-lock test refuses; and runs `pnpm fetch-raw`, which brings it to the worktree's lock and
  downloads nothing when it matches. Then, for each map its `pnpm maps` builds (each run of the
  build in that script, by its `--region`) and each the `--from` checkout has built
  (`src/sim/map/*.bin`, `test-maps/*.bin`), it keeps the worktree's own where its stamp is clean and
  its map inputs equal the HEAD's (`git diff <stamp's commit> HEAD -- <map inputs>`), or else copies
  one, global file and tiles' directory as files of their own, from the `--from` checkout or else
  the first other worktree (`git worktree list`, the main checkout included) whose map's stamp
  passes the same test: the build is deterministic, so any such map is the one `pnpm maps` would
  build. A copy that fails, or after which the source's stamp is no longer the one it judged (a
  build there removes the tiles, stamp and all, before it writes, and stamps last), is dropped for
  the next checkout. A `maps` script that runs no `src/tools/build-map.ts` stops it; a run whose
  `--region` the running checkout's region list lacks (the worktree's may be newer) gets a
  `rebuild needed` line naming that region, and the other maps go on. With none, it
  prints `rebuild needed` and the first checkout's reason: no stamp, a stamp it cannot read (with
  the reason; a worktree map whose own stamp it cannot read it leaves as it is), inputs that differ
  from its commit's, a commit the worktree does not have, or the inputs that changed since, and
  goes on to the next map. It leaves every map alone in a worktree whose own map inputs
  differ from its HEAD's, and never
  replaces a map the worktree built from such inputs: either may hold the stream's own work, which
  only `pnpm maps` there rebuilds. A second run changes nothing. `stream-setup.test.ts` checks each
  case on a small repository.
- **`pnpm map-diff <a.bin> <b.bin> [--except <category,...>]`** (`map-diff.ts`, `map-diff-args.ts`,
  `map-diff-dense.ts`, `diff-lists.ts`) prints, category by category, what differs between two
  built maps, each a global file with its tiles in the directory of its name beside it (the
  [map-change skill](../.claude/skills/map-change/SKILL.md) keeps the build before). Its first two
  lines are each map's stamp (`stampLine` in `map-stamp.ts`): the commit it was built from, whether
  its map inputs differed from the commit's, and its build hash, or that it has none, or that it
  cannot read it and why, so a before built from another commit shows; it compares them all the
  same, as a stamp only informs. It joins each map
  whole (`readWholeMap` in `map-file.ts`) and compares the heightmap's grid (with the anchor its
  lookups count from where either map names one: a map grown round lucido's anchor shows only its
  grid moved) and its nodes (count, largest and RMS difference, their box), the land cover's cells,
  the coarse grid (its lattice, then how many heights and covers differ), walls (and their reach,
  lattices and counts), trees, roads, buildings, water, rail, areas, the tile list, the place, the
  name, the play area's outline (its rings as a multiset; a map built before it, issue #7, has
  none) and the baked tables (lanes, farms, lamps) and the rest, matched by id or as
  multisets, and any key it does not know as its own block; the build hash is left out, as anything else changes
  it, and so are the global file's `vectors` and `derived` (`joinTiles` drops them: the one follows
  from the vectors compared, the other from them and the bakes' code, which `bake.map-test.ts`
  checks). It compares maps of any size: the flat lists (walls, trees, graph nodes, edges, traffic
  and walk sets) and the trees' ids on a spot go through a hash index in typed arrays
  (`tuple-index.ts`), not a JS `Map`, which holds 2²⁴ = 16,777,216 entries at most, fewer than
  Lunigiana's trees. Order counts
  only for the walls of each kind and the
  trees: beside their multiset change it prints the fewest of the items both maps hold that must
  move to restore their order, and where (`walk order: 1 of 2 shared segments moved, in x …`; one
  item moved from the front of a list to its back is 1), since the physics resolves contacts in
  wall order and the trunks a query hands come in the trees' order. A tree on a spot both maps
  plant that carries another id there is a difference too (`ids: 1 of 2 trees on a spot both maps
  plant renumbered, in x …`): the id seeds its look. Buildings equal in every field but their id
  pair up first, one to one in order of occurrence (pieces sharing an id and identical copies in
  their own order), and print as one line under buildings, `ids: N of M buildings both maps hold
  renumbered, in x …`, M the buildings both maps hold the same but for the id, then the first
  3 as `renumbered building a -> b`; a farm on a renumbered building is compared under its new id.
  So a new numbering of the surveys' buildings (`survey-ids.ts`) is that block, which `--except
  buildings` accepts, not every building removed and added and their farms with them.
  A building whose id and another field both changed is still removed and added. Every copy of an
  item with a copy added or removed is left out of the order, as which copy went is unknown. It
  compares two builds of the format version the decoders read, or a build of the version before
  ([the format's `version`](map.md#the-global-file)) with one of today, and it exits 0 for "no
  differences", 1 when they differ and 2 on bad arguments, an unknown category among them, or a file
  it cannot read. `--except trees,walls` accepts those categories (the names its blocks print:
  `unhandled keys`, `top level`, `outline`, `tiles`, `heightmap`, `cover`, `walls`, `coarse`,
  `trees`, `roads`, `buildings`, `water`, `rail`, `railway`, `areas`, `barriers`, `pois`, `lifts`,
  `districts`, `spawns`, `graph`, `lanes`, `farms`, `lamps`; quote a name with a
  space, `--except 'top level'`): their differences are still printed,
  the last line names them as accepted, and the exit code is 0 unless another category differs.
- **The largest tile**: the build prints it; a tile is at most 0.7 MB gzipped (a [scale
  limit](standards/map.md#scale-limits), which #18 and #21–#23 ask of their parts;
  `src/__tests__/maps.map-test.ts` fails past it).
- **The global file's JSON line**: at most 8 MB, 8,000,000 B (issue #5's `map.json` check, which #18
  asks of its part; `src/__tests__/maps.map-test.ts` fails past it on either map): the game parses
  it with `JSON.parse` at load, so a bulk array or table goes in a packed section after it ([The
  global file](map.md#the-global-file)).

Each part's inputs are its own files since #17 (Fivizzano, the first part after lucido), so a part
adds files and cells and moves none (`--region cesena` builds the separate Cesena map instead, and
the part tools refuse it; a [test region](map.md#test-regions) builds from Lunigiana's inputs and
fetches none, as none has terrain or OSM of its own today). `pnpm fetch-osm <part>` writes the
part's own extract, `data/raw/osm/<part>.osm.gz`, over the ground of its tiles that the earlier
parts' leave it and the ground its grown box adds to their tiles (`partGround`), so their extracts
stay as pinned, as their cells do when `fetch-rt` adds to their tiles; the build merges every part's
by id ([section 1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)), so
overlapping parts are harmless. `pnpm fetch-rt <part>` adds the cells the part's tiles need to a
file a tile (`rt/dtm/<i>_<j>.bin`), keeping every cell another part's fetch wrote, its land cover to
`rt/ucs/<part>.json.gz`, and the canopy over those tiles to a file a tile (`rt/canopy/<i>_<j>.bin`),
keeping every pixel another part's fetch wrote. A part that grows the region's box grows the cells
the earlier parts' tiles need too: each earlier part whose tiles it reaches takes the tiles they add
in its manifest, and its fetches write those cells alone (the map-part skill's
[grown-box.md](../.claude/skills/map-part/grown-box.md)). The build names a tile whose file lacks a
cell the box needs, so a fetch left out fails it. The part tools above work on those cells:
`rt-index` asks over the box round them, `pick-lidar` replays the mosaic on them after the cells
held and the earlier parts' tiles, and `coverage` reads the chain's sources from the part's tiles'
files. The build works a tile at a time since issue #7 ([Pipeline](map.md#pipeline)). Regione
Liguria's inputs are a part's already (`data/raw/lig/<part>/`, `fetch-lig <part>`), its DTM cropped
a tile at a time round the cells the part's tiles need in the region's box (`dtmTiles`, issue #20),
never round the part's rectangles, whose crop leaves the cells past its tiles' edges to
Emilia-Romagna's junk ([section
1](map.md#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).

A part's new inputs are pinned like any other, by `pnpm pin-raw` once they are final, and the lock
goes into the part's PR ([Pinned inputs and CI](map.md#pinned-inputs-and-ci), the [map-change
skill](../.claude/skills/map-change/SKILL.md)).
