# Adding a part

The map grows one part at a time: issue #3 holds the extent and the order of the parts, the
[map-part skill](../../.claude/skills/map-part/SKILL.md) the steps each part follows, and [New map part
or biome](../standards/map.md#new-map-part-or-biome) their rules. This section holds what those steps
rest on and the tools they run. A part is a key in `PARTS` (`src/tools/region.ts`) with its
rectangles in local metres, on 100 m multiples, and, where it plays less than them, a mask, a ring
`<KEY>_MASK` in `src/tools/part-masks.ts` (kept out of `region.ts`, which holds the comment on how
each was drawn, to keep that file under the lint's line cap): one simple counter-clockwise ring on
0.1 m inside the rectangles, its edges and all it encloses, with no strip of play or of the ground
beyond it narrower than 2.6 m between two edges, the bus's 2.55 m, since the outline walls both
its sides (`checkMask` throws on any other when a tool loads the region, naming the fault, and the
region's test checks every region's; the game does not check them: a mask round a gap the rectangles
leave fails too). The region's play area is the union of its parts' masks, or rectangles where a
part has none, and its `bounds`, the built terrain, the box round every part's rectangles ([Projection and play area](parts.md#projection-and-play-area)). Lunigiana's parts are `lucido`, with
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
take their age from the dated footprints ([The dated footprints](sources-surveys.md#the-dated-footprints)), and the older surveys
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

## The order inputs are fetched in

A part's inputs are fetched in the order `fetch-lig`, `fetch-osm`, `fetch-rt`, as `fetch-rt` reads
what the other two write. Liguria's comuni have no CTR or land cover of Regione Toscana's: the build
reads each of a region's parts' NC5 and land use from `data/raw/lig/<part>/`, and `fetch-rt`'s chain
fills the cells its LiDAR leaves from the part's DTM crops there ([Terrain beyond the LiDAR](sources-terrain.md#terrain-beyond-the-lidar)). On the coast (#21) the
chain's sea step reads the coastline in the part's own extract, and without it the sea's cells and
the shore Liguria's DTM leaves empty fall through to Emilia-Romagna's DTM, which fills them with
junk rather than failing ([Emilia-Romagna's DTM answers outside Emilia-Romagna](limits-edges-villages.md#emilia-romagnas-dtm-answers-outside-emilia-romagna)). A coastal part's
sea floor comes from the isobaths `fetch-lig` writes (every Liguria part's fetch writes the file,
empty inland), its beaches' material from Spiagge, and a coastal corner past Liguria's border needs
its province's 10 m DTM in the manifest. The census's sections ([The census of
2011](sources-surveys.md#the-census-of-2011)) are cut to the boxes of all the region's parts, so a
part that adds Liguria's ground needs `pnpm fetch-istat --region lunigiana` again, in any order, and one that grows
Cesena's map `--region cesena`. Without it the build does not fail: the homes past the old boxes fall
back to a guessed age and height. A part that moves the box's edge makes the earlier parts'
tiles there longer, so their ground is fetched again before its own (the map-part skill's
[grown-box.md](../../.claude/skills/map-part/grown-box.md)). Pontremoli's (issue #24), for one, moved
the west edge from x −23100 to −24700, so Aulla's and Sarzana's tiles of column −12, which
`fetch-rt` had cut at x −23100, ran on to their own edge and took a strip of Liguria's ground.

## The part's canopy

A part's canopy is the last thing `fetch-rt` pins: the trees' height over the terrain, read from
the canopy's chain ([The trees' canopy](sources-land-cover.md#the-trees-canopy)):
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

## Overlapping parts and a grown box

Pick and fetch a part at a time, in `PARTS` order, as a part's fetch fills the tiles it shares with
a later part. MATTM's lots (006, 007) are never picked: their CC BY-SA 3.0 IT would bind the map the
trees are built into, which the ODbL binds ([The Ministry of the Environment's LiDAR](sources-land-cover.md#the-ministry-of-the-environments-lidar-not-used)). A source new to the
chain is measured first with `node src/tools/canopy-gate.ts` ([Measure the canopy
gate](tools.md#measure-the-canopy-gate)), quoted with its licence in [Sources: land cover and trees](sources-land-cover.md) and credited in
`CREDITS.md`, the three credit blocks of `index.html` and `pin-raw`'s `NOTES`. A part fetched before the
canopy existed (or whose manifest lacks the elements a grown box adds to its tiles) runs `pnpm
pick-lidar <part> --canopy --write`, then steps 2 to 5 with `pnpm fetch-rt <part> canopy`, which
writes the canopy and nothing else (the grown-box steps:
[grown-box.md](../../.claude/skills/map-part/grown-box.md)). The canopy fills only the pixels a tile's
file lacks, as the terrain fills only its cells, so a part never moves another's trees, and the
build throws, naming the tile, when a Lunigiana part's tile has no file.

A part grows the built terrain's box, and a box grown west or south of the region's anchor moves the
grid's first node. What the build and the game count from the anchor keeps its bits: the grid
lookups, the land cover's raster, the trees' lattice, the owls' squares, the ambience blocks and the
ground's colours. What is fitted over the whole box (the place, the catchments), counted from its
corner (the render's chunks of 128 m) or cut at its edge (the walls' broad phases, the lines,
buildings and areas across an old edge) moves with it.

## Size limits

- **The largest tile**: the build prints it; a tile is at most 0.7 MB gzipped (a [scale
  limit](../standards/map.md#scale-limits), which #18 and #21–#23 ask of their parts;
  `src/__tests__/maps.map-test.ts` fails past it).
- **The global file's JSON line**: at most 8 MB, 8,000,000 B (issue #5's `map.json` check, which #18
  asks of its part; `src/__tests__/maps.map-test.ts` fails past it on either map): the game parses
  it with `JSON.parse` at load, so a bulk array or table goes in a packed section after it ([The
  global file](file-global.md)).

## A part's own input files

Each part's inputs are its own files since #17 (Fivizzano, the first part after lucido), so a part
adds files and cells and moves none (`--region cesena` builds the separate Cesena map instead, and
the part tools refuse it; a [test region](test-regions.md) builds from Lunigiana's inputs and
fetches none, as none has terrain or OSM of its own today). `pnpm fetch-osm <part>` writes the
part's own extract, `data/raw/osm/<part>.osm.gz`, over the ground of its tiles that the earlier
parts' leave it and the ground its grown box adds to their tiles (`partGround`), so their extracts
stay as pinned, as their cells do when `fetch-rt` adds to their tiles; the build merges every part's
by id ([Sources: OSM and the surveys](sources-surveys.md#osm)), so
overlapping parts are harmless. `pnpm fetch-rt <part>` adds the cells the part's tiles need to a
file a tile (`rt/dtm/<i>_<j>.bin`), keeping every cell another part's fetch wrote, its land cover to
`rt/ucs/<part>.json.gz`, and the canopy over those tiles to a file a tile (`rt/canopy/<i>_<j>.bin`),
keeping every pixel another part's fetch wrote. A part that grows the region's box grows the cells
the earlier parts' tiles need too: each earlier part whose tiles it reaches takes the tiles they add
in its manifest, and its fetches write those cells alone (the map-part skill's
[grown-box.md](../../.claude/skills/map-part/grown-box.md)). The build names a tile whose file lacks a
cell the box needs, so a fetch left out fails it. The part tools above work on those cells:
`rt-index` asks over the box round them, `pick-lidar` replays the mosaic on them after the cells
held and the earlier parts' tiles, and `coverage` reads the chain's sources from the part's tiles'
files. The build works a tile at a time since issue #7 ([Pipeline](pipeline.md)). Regione
Liguria's inputs are a part's already (`data/raw/lig/<part>/`, `fetch-lig <part>`), its DTM cropped
a tile at a time round the cells the part's tiles need in the region's box (`dtmTiles`, issue #20),
never round the part's rectangles, whose crop leaves the cells past its tiles' edges to
Emilia-Romagna's junk ([Terrain beyond the LiDAR](sources-terrain.md#terrain-beyond-the-lidar)).

A part's new inputs are pinned like any other, by `pnpm pin-raw` once they are final, and the lock
goes into the part's PR ([Pinned inputs and CI](raw-inputs.md), the [map-change
skill](../../.claude/skills/map-change/SKILL.md)).
