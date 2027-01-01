# Map inputs

How to rebuild the maps from their pinned inputs, how to change an input, and what each input is.
The pipeline that turns them into a map is in [Pipeline](pipeline.md).

## Rebuilding the map

Download the pinned inputs, then build both maps from them:

```sh
pnpm fetch-raw
pnpm maps
```

`pnpm fetch-raw` fetches only the files `data/raw` lacks or holds with other bytes, so a second run
downloads nothing. It checks every file's SHA-256 and size against `data/raw.lock.json` and fails,
changing nothing, if one differs. `pnpm maps` runs it first, then builds, side by side, each of
Lunigiana's map, Cesena's and the L test region (into `test-maps/`, which `pnpm test:map` checks)
that neither this machine nor CI has built from the same inputs ([One build a
map](one-build-a-map.md)); `pnpm check` needs all three. The build reads only `data/raw` and
`data/parts`, and each of its processes stays within the 3 GB resident that the scale check asks
([Pipeline](pipeline.md#the-builds-memory)). Its output is deterministic: with the same inputs,
`monzone.bin` (gzipped) and its tiles gunzip to the same bytes on every machine, arm64 and x64
alike, and carry the same build hash, and the full map's `overview.png` holds the same pixels; all
of them come out byte-identical with the same Node build (another zlib or OS compresses
differently). The build computes its trigonometry with Ritmo's `Ops`, not V8's `Math`, which rounds
differently on arm64 and x64 ([The map](../map.md)). Never edit the map files by hand: when the code
that bakes their tables or paints the overview changes, `pnpm test:map` fails (and `pnpm test`, for
the parked spots, water beds and farms by Monzone) until `pnpm map` and `pnpm map --region cesena`
run again (`pnpm maps` runs both).

## Rebuilding Cesena

Build Cesena without changing Lunigiana with `pnpm map --region cesena`. The pinned inputs are
sufficient; only run `pnpm fetch-osm --region cesena`, `pnpm fetch-rer --region cesena` and
`pnpm fetch-istat --region cesena` when intentionally updating them. `data/raw/cesena/source.json` records the terrain request, verified CC
BY 4.0 licence and raster SHA-256. Preview it with `node src/tools/preview-map.ts 0.3
-2000,-2000,2000,2000 .research/cesena-preview.png --region cesena`, then run `pnpm check`.

## Where the inputs are stored

`data/raw` is not in git. Git cannot delta its deflated files, so every rebuilt input added a whole
copy to the repository: on `main`, the three versions of the 15 MB `rt/dtm.bin` take 34.2 MB and
`data/raw`'s history 45.1 MB (measured 2026-10-30), and the inputs the lock pins today are many
times that. `data/raw.lock.json` is in git instead: it maps each file in
`data/raw` to its SHA-256, its size, the release asset that holds it (`raw-YYYYMMDD/<path with / as
.>`, the path it was pinned at: a file moved since keeps its asset, and `pnpm fetch-raw` puts it at
its new path) and its source, the upstream URL or the OSM boxes with the date it was fetched. The
files are assets of the repository's `raw-…` prereleases, not Git LFS objects: LFS's free tier
stores 10 GiB and serves 10 GiB a month, Actions downloads included, while release assets have no
total or bandwidth limit (up to 2 GiB each, 1000 to a release). A pinned asset is never replaced, so
an old commit's lock still fetches what it pinned. Commits before issue #6 tracked `data/raw` and
the maps, so git overwrites or deletes them whenever it moves a checkout across that change (a pull,
a rebase, a checkout); run `pnpm maps` again afterwards, which takes the inputs and any map already
built from them out of the machine's store.

## Changing the inputs

To change the inputs:

1. Run their fetch tool (`pnpm fetch-osm <part>`, `pnpm fetch-rt <part>`, `pnpm fetch-lig <part>`,
   `pnpm fetch-rer --region cesena`, `pnpm fetch-istat --region <region>`). It records each file it changes in the lock as fetched: the
   SHA-256 and size of the bytes it wrote and their source, with no asset yet.
2. Rebuild with `pnpm map` and check the result.
3. Run `pnpm pin-raw`. It uploads the fetched files, if `data/raw` still holds the bytes their tool
   wrote, to a new prerelease, `raw-YYYYMMDD` (`-2`, `-3`… when that tag is taken), and writes their
   hashes and assets into the lock. An account that cannot publish this repository's releases pins
   to its fork instead (`<account>/gta-lunigiana`; make it with `gh repo fork
   mastro993/gta-lunigiana --clone=false`), and the entries name it (`from`). The repository and the
   fork are public, so this publishes the files. It refuses, uploading nothing, while `data/raw` and
   the lock disagree in another way, and names the fix.
4. Commit `data/raw.lock.json`. CI's `pnpm fetch-raw` fails on a lock that still holds a fetched
   file, since nothing can download it.

A contributor's pin needs no maintainer step: `pnpm fetch-raw`, in the pull request's CI or in a
reviewer's checkout, downloads a fork's asset from the fork until this repository holds it. When the
lock reaches `main`, the Mirror raw inputs workflow (`.github/workflows/mirror-raw.yml`) copies each
asset the lock pins to a fork and this repository lacks into its release of the same tag, each fork
release's files checked against the lock's SHA-256 and size before any of them uploads, so the
inputs outlive the fork. Run it by hand (Actions → Mirror raw inputs → Run workflow) to retry a
failed copy.

## What each input is

The inputs in `data/raw` are:

- `osm/<part>.osm.gz`: a part's OpenStreetMap API 0.6 extract over the ground of its 2 km tiles that
  the earlier parts' tiles leave it, cut to the box round it and them, and the ground that box adds
  to the earlier parts' tiles (so the trees, which cover every listed tile in the box, keep off
  OSM's roads, buildings, water and rail there, and the earlier parts' extracts stay as pinned),
  each rectangle of it plus 100 m, written by `pnpm fetch-osm <part>` (`src/tools/fetch-osm.ts`)
  from `https://api.openstreetmap.org/api/0.6/map?bbox=…`, each rectangle's box asked for whole and
  split in four wherever the API answers HTTP 400 (over 50,000 nodes). It fetches every land-use,
  natural, building, leisure or amenity multipolygon whole with
  `https://api.openstreetmap.org/api/0.6/relation/<id>/full`, because most of a forest's member ways
  lie outside the play area. It merges the elements by id and sorts them, so the same OSM data
  always gives the same file; the build merges a region's parts' files the same way, the earlier
  part's element winning. Today `osm/lucido.osm.gz` (lat 44.1060–44.1977, lon 10.0925–10.1925),
  `osm/fivizzano.osm.gz` (its six ground rectangles' boxes, 177.9 km² before the 100 m, within lat
  44.1060–44.2796, lon 10.0625–10.2638; 3,335,726 B), `osm/fosdinovo.osm.gz` (its three ground
  rectangles' boxes, 79.45 km² before the 100 m, the strip x −6000…−5300 that its box adds to
  Fivizzano's tiles among them, within lat 44.1060–44.2796, lon 9.9850–10.0812; 2,029,430 B),
  `osm/aulla.osm.gz` (its four ground rectangles' boxes, 170.15 km² before the 100 m, the strip x
  −12000…−11500 that its box adds to Fosdinovo's tiles among them; 4,782,564 B),
  `osm/sarzana.osm.gz` (its four ground rectangles' boxes, 162.75 km² before the 100 m, the strip y
  −8000…−6100 that its box adds to the earlier parts' tiles from x −12000 to 6000 and the strip x
  −23100…−22100 it adds to Aulla's among them, within lat 44.0844–44.2796, lon 9.8400–10.2063;
  497,392 nodes, 57,317 ways and 945 relations, 9,478,450 B), `osm/bagnone.osm.gz` (183,298 nodes,
  12,497 ways and 658 relations), `osm/comano.osm.gz` (118,104 nodes, 7,353 ways and 462 relations;
  2,153,329 B), `osm/pontremoli.osm.gz` (253,180 nodes, 22,842 ways and 671 relations; 4,861,385 B),
  `osm/coast.osm.gz` (371,781 nodes, 55,634 ways and 431 relations, fetched again on 2026-12-10 for
  the strip of Sarzana's tile −12_−5 that Pontremoli's part adds to its box; 7,324,909 B),
  `osm/cisa.osm.gz` (219,857 nodes, 13,444 ways and 532 relations; 3,877,781 B), `osm/zeri.osm.gz`
  (174,311 nodes, 10,133 ways and 271 relations; 2,921,115 B) and Cesena's `osm/cesena.osm.gz`.
- `rt/`: Regione Toscana data from the Geoscopio cartoteca, written by `pnpm fetch-rt <part>`
  (`src/tools/fetch-rt.ts`, which needs `unzip`, and `bsdtar` for the DBT's `.7z`: on macOS by
  default, `libarchive-tools` on Debian and Ubuntu; the sheets, sections, comuni and tiles it
  downloads are listed in the part's manifest, `data/parts/<part>.json`):
  - `ctr/<sheet>_<layer>.shp.gz` + `.dbf.gz`: CTR 1:2000 (2019), the sheets that map ground in a
    part's play area (the Cisa's and Zeri's map none), 279 in all: lucido's 25 (23D11–15, 23D18–21,
    23D26–31, 23D34–37, 23D43, 23D46, 23D47, 23D53–55), fivizzano's 52 (23D01–07, 23D11–15, 24D09,
    24D17, 24D19–21, 24D25–28, 24D30, 24D31, 24D33–39, 24D41–46, 24D49–54, 24D56–64 and 24E41),
    fosdinovo's 31 (22C05–07, 22C13, 22C14, 23C13, 23C15, 23C16, 23C22, 23C23, 23C31, 23C32,
    23C37–40, 23C45, 23C53–56, 23C61–63, 23D17, 23D18, 23D25, 23D33, 23D41, 23D42 and 23D49),
    aulla's 75 (23B07, 23B08, 23B15, 23C01–08, 23C11–16, 23D01, 24B14, 24B31, 24B32, 24B39, 24B40,
    24B47, 24B48, 24B55, 24B56, 24B63, 24B64, 24C15, 24C17, 24C19, 24C21–29, 24C31–34, 24C36–48,
    24C50–58, 24C60–64, 24D25, 24D33 and 24D57), sarzana's 21 (22C21, 23B14, 23B15, 23B23, 23B31,
    23B32, 23B40, 23C12, 23C13, 23C18, 23C20, 23C21, 23C25, 23C26, 23C28, 23C33, 23C34, 23C37,
    23C45, 23C53 and 23C61) bagnone's 39 (24C03–07, 24C13–16, 24D01, 24D09, 25C19, 25C20, 25C27–30,
    25C35–39, 25C44–48, 25C51–56, 25C59–62, 25D49 and 25D57) comano's 29 (24D01–05, 24D07, 24D09,
    24D10, 24D13–15, 25D20, 25D28, 25D36, 25D37, 25D43–45, 25D49, 25D52–54, 25D57, 25D59–62, 25D64
    and 25E57), pontremoli's 40 (24B05, 24B06, 24B14–16, 24C01–03, 24C09, 24C11, 24C17, 24C19,
    25B24, 25B39, 25B47, 25B48, 25B55, 25B56, 25C01, 25C02, 25C10, 25C11, 25C17–19, 25C25–27,
    25C33–35, 25C41–43, 25C49–51 and 25C57–59) and the coast's 5 (22C13, 22C14, 22C21, 22C22 and
    22C29), 23D11–15 lucido's and fivizzano's, 23D18 lucido's and fosdinovo's, 23C15 and 23C16
    fosdinovo's and aulla's, 23C13 fosdinovo's, aulla's and sarzana's, 23D01, 24D25, 24D33 and 24D57
    fivizzano's and aulla's, 23B15 and 23C12 aulla's and sarzana's, 23C37, 23C45, 23C53 and 23C61
    fosdinovo's and sarzana's, 22C13 and 22C14 fosdinovo's and the coast's, 22C21 sarzana's and the
    coast's, 24D09 fivizzano's, bagnone's and comano's, 24C15 aulla's and bagnone's, 24B14, 24C17
    and 24C19 aulla's and pontremoli's, 24C03, 25C19, 25C27, 25C35, 25C51 and 25C59 bagnone's and
    pontremoli's, and 24D01, 25D49 and 25D57 bagnone's and comano's; layers `AED` (buildings with
    eave elevations; 24C62, 24E41, 25D37, 25D43, 25D45, 25D52 and 25D54 map none), `AGE` (garages,
    ruins, station platforms, level crossings), `AVI` (road surfaces with street names; 23D47,
    24C62, 25D37, 25D43, 25D45 and 25D54 map none), `AZR` (the area each sheet maps), and in the 35
    sheets a railway crosses `AFE` (the ballast bed, with its bridge and tunnel spans) and, in the
    19 of them that draw track, `VLI` cut down to its railway track centrelines (code 0117), and
    `recinzioni`, the walls, fences and hedges of its general lines, `LGE`
    ([Garden walls, fences and hedges](enclosures.md#sources)).
  - `ctr2009/<sheet>_<layer>.shp.gz` + `.dbf.gz`: CTR 1:2000 (2009), the 30 sheets of the Carrara
    side whose mapped area meets the play area: lucido's 12 (22D02–07, 22D10–15), fosdinovo's 9
    (22C08, 22C16, 22D01, 22D02, 22D09, 22D10, 23C64, 23D57 and 23D58) and the coast's 12 (21C07,
    22C40, 22C47, 22C48, 22C55, 22C56, 22C63, 22D09, 22D17, 22D25, 22D33 and 22D41), 22D02 and 22D10
    both lucido's and fosdinovo's, 22D09 fosdinovo's and the coast's. They are in the old schema:
    `AE_a` (buildings with eave elevations; 22C16, 22D02, 22D06, 22D07, 23C64, 23D57 and 23D58 map
    none), `ML_l` cut down to its ruins (code 0205, whose closed lines are the ruins' outlines;
    22C08, 22C16, 22D06, 22D07, 23C64, 23D57 and 23D58 draw none), `recinzioni`, the same layer's
    walls, fences and hedges in a file of their own, as a ruin's id is its record's place in its
    file, `AV_a` (road surfaces with street
    names; 22D06 and 22D07 map none) and `AC_a` (the area each sheet maps, the surveyors' names
    blanked).
  - `ctr10k/<section>_<layer>.shp.gz` + `.dbf.gz`: CTR 1:10 000 (2010), the same layers for each
    section a manifest lists, read only on the ground its part adds: pontremoli's 9 (233020, 233030,
    233040, 233060, 233070, 233080, 233100, 233110 and 233120) cisa's 10 (216100, 216110, 216120,
    216140, 216150, 216160, 217130, 233020, 233030 and 233040, the last three Pontremoli's too) and
    zeri's 6 (216140, 233010, 233020, 233050, 233060 and 233100, 216140 the Cisa's too, 233020
    Pontremoli's and the Cisa's, 233060 and 233100 Pontremoli's), 18 sections in all; the Cisa's
    part has no CTR 1:2000 sheet of 2019 and no DBT, and Zeri's no sheet of 2019, so their buildings
    come from these sections, Zeri's from the DBT of its comune too, and OpenStreetMap.
  - `dbt2k/<ISTAT>_<layer>.shp.gz` + `.dbf.gz`: the DBT 1:2000 of Giuncugnano (046016) and
    Minucciano (046019), both of 2011, fivizzano's, and of Pontremoli (045014) and Zeri (045017),
    both of 2010, pontremoli's and zeri's: the records whose box meets the box plus 500 m round
    every part that lists the comune, in the six layers `un_vol`, `mn_ind`, `ar_str`, `ac_vei`,
    `ar_vms` and `zona_r`, and in `recinzioni`, the walls, fences and hedges of `020209_el_div`.
  - `sedimi/<part>.shp.gz` + `.dbf.gz`: the dated footprints of every part, which mark the buildings
    that stood in 1954: the records of Regione Toscana's one archive for all of Tuscany whose box
    meets the part's box plus 10 m.
  - `dtm/<i>_<j>.bin`: the terrain, a file a 2 km map tile, each over its tile's square and 32 m
    round it, cut to the region's box, in 2 m cells with each cell's source. The 1 m LiDAR terrain
    model comes first, mosaicked from every part's tiles in turn: lucido's (of the 2010 flight, and
    of the 2012 flight, which flew Monte Sagro and the Carrara side), then fivizzano's (2010) and
    fosdinovo's (2010 and 2012), then aulla's (of the flight of 28 October 2011, after the flood, of
    2012 and of 2010, in that order), then sarzana's (of the flight of 28 October 2011 and of 2010,
    in that order), then bagnone's (of 2010 and of 2012, in that order), then comano's (2010), then
    pontremoli's (of the 2012 flight of lot 013, of that of lot 014 and of 2010, in that order) then
    cisa's (of 2010 and of the 2012 flight of lot 013, in that order) and then zeri's (of the 2010
    flight; the tiles of lot 014 write no cell it needs). The coast's part adds no tile: the flights
    over its play area are Fosdinovo's, Sarzana's and lucido's tiles. The cells no flight covers
    come from the fallback chain, bent onto them. In the play area that is the 2021 surface model on
    open ground (in Bagnone's, Comano's, the coast's, the Cisa's and Zeri's parts), the 10 m DTMs of
    Massa-Carrara and Lucca (in Carrara's corner of Fosdinovo's part, in Bagnone's, Comano's,
    Pontremoli's, the Cisa's and Zeri's, and in the coast's wedge of Marina di Carrara), past the
    Tuscan border Liguria's DTM ed. 2023 (in Sarzana's part, Castelnuovo Magra and Luni,
    Pontremoli's, the coast's part and Zeri's, at Sesta Godano, Zignago and Rocchetta di Vara) and
    the sea at 0 m over the coast's sea. Outside the play area it is Liguria's DTM past the Tuscan
    border, the sea at 0 m over the corner of the Gulf of La Spezia in Sarzana's tiles, and
    Emilia-Romagna's DTM 5x5 past the Emilian border alone (in Fivizzano's, Bagnone's, Comano's, the
    Cisa's and Zeri's tiles, and on a sliver of Comano's play area). A part's fetch adds the cells
    its tiles' files lack and keeps every cell another part's fetch wrote.
  - `canopy/<i>_<j>.bin`: the canopy the trees stand on, a file a 2 km map tile, the deflate of 1000
    × 1000 bytes, each a 2 m pixel holding the height over the terrain in half metres (0 to 254, so
    127 m at most), or 255 where no source measured it. A pixel is the highest of its four points
    0.5 m in from its corners, read from the first source of the canopy's chain that measures it:
    Regione Toscana's 2021 surface model (`DSM_autocorrelazione_2021`, the elements the part's
    manifest lists under `canopy`) less the terrain the tile's `dtm` file holds, then Regione
    Toscana's LiDAR surveys' surface models of 2010–12 the manifest lists under `canopyLidar`, each
    less its own terrain, then Meta and WRI's CHMv2; under 1.5 m (1 m in the files pinned
    before 2027), or a pit, is 0. A part's fetch adds
    the pixels its tiles' files lack and keeps every pixel another part's fetch wrote.
  - `ucs/<part>.json.gz`: the land cover 1:10 000 (2019) polygons the build uses (quarries, bare
    rock, sparse vegetation, pastures, heath, the rivers' gravel, water bodies, and broadleaf,
    conifer and mixed woods), from the Regione Toscana WFS over the part's terrain; a later fetch
    only adds polygons, and the build reads each from the first part's file that holds it.
- `lig/<part>/`: Regione Liguria data from its Geoportale, written by `pnpm fetch-lig <part>`
  (`src/tools/fetch-lig.ts`) over the part's box; today fosdinovo's, for its Ligurian edge in
  Castelnuovo Magra, Sarzana and Luni, aulla's, for the Ligurian corner of its tiles, Bolano's land
  north of y 3900 among it, sarzana's, for the 95.5 km² of its play area in Liguria and the Gulf of
  La Spezia's corner of its tiles, pontremoli's, for the 1.93 km² of its play area in Calice al
  Cornoviglio and Rocchetta di Vara and the Ligurian ground of its tiles, to which the Cisa's box
  added the four crops of the DTM `dtm/-14_4.tif` to `dtm/-14_7.tif` west of them, and the coast's,
  for its Ameglia, Sarzana, Luni, Castelnuovo Magra, Lerici and Arcola and the sea off them:
  - `nc5/<layer>.json.gz`: the DB Geotopografico NC5 1:5000, `L6871` (buildings, their Z the eave),
    `L6870` (minor buildings), `L6872` (greenhouses, silos, cabins and other structures, their Z
    the ground), `L6858` (carriageways) and `L6945` (the area it maps, clipped to the box), each
    feature's attributes as served and its polygons in EPSG:25832.
  - `dtm/<i>_<j>.tif`: the DTM ed. 2023's native 5 m cells (whole metres, EPSG:3003) over each 2 km
    tile that the cells `fetch-rt` fills for the part meet, and 10 m round it, as its WCS gives
    them; `fetch-rt` mosaics them past the LiDAR.
  - `uds.json.gz`: the land use ed. 2025 polygons of the classes the build uses (the woods, olive
    groves and vineyards on the hills, and the quarries and lakes of Sarzana's plain among them), in
    EPSG:25832, as `rt/ucs/<part>.json.gz` holds Tuscany's.
  - `tipi.json.gz` and `tipi-2010.json.gz`: the forest types (Tipi Forestali, ed. 2025 1:10 000 and
    ed. 2010 1:25 000) whose boxes meet the box round the part's tiles, each polygon's id, its
    type's code (a river bed's land use in the 2025 edition, which gives it no type) and its rings,
    in EPSG:25832, in the land use's shape.
  - `spiagge.json.gz`: the beaches (Spiagge, 2022) whose boxes meet the part's, each polygon's id,
    its physical character (sand, pebbles, rocky shore, fill or a river's course) and its rings, in
    EPSG:25832, in the land use's shape; empty where no beach lies.
  - `isobaths.json.gz`: the sea floor's isobaths (P.T.A.M.C. - C01 Batimetrie, a line every metre of
    depth from the multibeam surveys of 2010–2019) whose boxes meet the part's grown by 1,500 m,
    each line's id, depth and points, in EPSG:25832; empty inland.
- `cesena/`: Cesena's terrain, land use and canopy, written by `pnpm fetch-rer --region cesena`
  (`src/tools/fetch-rer.ts`): `dtm.tif`, Emilia-Romagna's DTM 5x5 over the map's box, with its
  requests in `source.json`, `uso-suolo.json.gz`, the region's land use of 2023 1:10 000 over the same
  box, the polygons of the classes the build draws with their codes, in EPSG:25832, as
  `rt/ucs/<part>.json.gz` holds Tuscany's, and `canopy/<i>_<j>.bin`, a file for each of its 255 tiles, in the form
  of `rt/canopy`'s, from CHMv2 alone.
- `istat/<region>.json.gz`: the census sections of 2011 with homes in the boxes of the region's parts
  (729 of Liguria's for Lunigiana, 2,314 of Emilia-Romagna's for Cesena), written by `pnpm
  fetch-istat --region <region>` (`src/tools/fetch-istat.ts`, which needs `unzip`): each section's
  id, its homes, those built before 1946, its homes by floors and its rings in EPSG:32632.

Downloading the OSM data again pulls current edits, so the map changes; `data/raw.lock.json` pins
it. `node src/tools/preview-map.ts` draws a top-down PNG of the built map (see
[Tools for parts and maps](tools.md#preview-a-built-map)).
