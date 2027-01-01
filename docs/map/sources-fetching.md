# Sources: fetching them

## Published figures and sources used only to verify

- **The Aulella's catchment**: one published figure, the 208 km² ARPAL's Annali Idrologici 2017
  (part II) give the Soliera gauge, taken as a fact: the rivers' discharge per km² is fitted to the
  gauge's flows over it ([water.md](../water/flow.md#sources)); no ARPAL data is shipped. The map's
  catchments are the DTMs' own: the gauge's delineation is 3.6% larger than the basin a D8 on
  Massa-Carrara's 10 m DTM gives above Soliera (200.73 km²), and the map's reads 199.9 there
  ([The checks on the catchments](water-carving.md#the-checks-on-the-catchments)).
- **The Magra's tributaries' basins**: the Autorità di bacino del Fiume Magra's Piano stralcio
  "Assetto idrogeologico", Relazione generale (modified by D.C.I. n. 3 of 29/06/2016, p. 27, on
  appenninosettentrionale.it), gives the Aulella 317.6 km², the Taverone 87.2, the Verde 68, the
  Bagnone 59 and the Gordana 50, and the whole basin 1,698.5: checks of the map's catchments against
  a published figure, never data ([The checks on the catchments](water-carving.md#the-checks-on-the-catchments)).

- **AGEA's 2022 orthophoto**, 0.20 m, was read by eye to settle Gragnola's track layout
  ([The rail on the CTR](rail-on-ctr.md)) and to check the coast
  ([the shore's limits](limits-edges-villages.md#the-shore-keeps-osms-coastline-to-within-12-m-of-a-beachs-edge)),
  and no map data comes from it. It may be used, in
  AGEA's own copy: the legal notes of its geoportal (geoportale.agea.gov.it/legal-notes, which holds
  the flights of 2022–24) read "Le ortofoto RGB, in formato GeoTiff, scaricabili dal GeoPortale AgEA
  sono messe a disposizione per il riutilizzo alle condizioni della licenza Creative Commons BY
  4.0", and its RNDT record (`agea:OI:ORTOIMMAGINI:m004`, 2026-09-25) names CC BY 4.0 for the 2022
  flight over Liguria and Tuscany (2027-01-01). The regions' copies say otherwise: Regione Toscana's
  OFC WMS "© AGEA, licenza d'uso concessa a Regione Toscana", Regione Liguria's (Geoportale id 2555,
  WMS `M2555` layer `L10401`) only "Nessuna condizione applicabile", and Regione Liguria's 2019
  one (id 2248) names no licence, so these are looked at, never traced. The coast's colours come from
  none of them: the sand's, the sea's and the foam's are
  measured on Regione Toscana's own 2023 and 2024/25 flights (`rt_ofc.5k23`, `rt_ofc.5k24`, CC BY
  4.0), which reach 300 m into Liguria at Marinella, as the woods' are on the 2021 and 2023 ones
  (`PALETTE` in `src/render/palette.ts`, the kinds' summer tints `SUMMER_COLOUR` in
  `src/render/sky/season.ts`); RFI's
  station pages (rfi.it/it/stazioni: Gragnola, Monzone-Monte dei Bianchi-Isolano, Equi Terme), read
  for the tracks in use and that no platform on the line is raised to 55 cm (the platforms' height,
  [The railway in the map](railway.md)).

## `pnpm fetch-rt <part>`

`pnpm fetch-rt <part>` (`src/tools/fetch-rt.ts`) downloads the surveys (the CTR sheets of 2019 and
2009, the CTR 1:10 000 sections, the DBT's comuni), the dated footprints, the LiDAR tiles, the
terrain chain's sources and the land cover. What it downloads is listed in the part's manifest,
`data/parts/<part>.json` (`manifest.ts`: `ctr`, `ctr2009`, `ctr10k`, `dbt2k`, `sedimi`, `lidar`,
`dtm10`, `dsm2021`, `canopy`, `canopyLidar`); a cell of the mosaic keeps the first tile's value,
every Lunigiana part's manifest in `PARTS` order and each in its own, so the order of the `lidar` lists is the priority, and
Emilia-Romagna's DTM is asked for only when cells are left past the Tuscan sources.

### The surveys

It copies the
2019 sheets' layers the build reads (`AED`, `AGE`, `AVI`, `AZR`, `AFE`) to `data/raw/rt/ctr`, and of
`VLI` (mostly contour lines) only the `0117` track centrelines, through `subsetShp` in `shp.ts`,
which renumbers the records and rewrites the file length, bounding box, z range and record count. Of
each 2009 sheet it copies `AE_a`, `AV_a`, `AC_a` and, cut by `subsetShp` to the ruins (code 0205),
`ML_l` to `data/raw/rt/ctr2009/<sheet>_<layer>` (the archive names them `<sheet><layer>`, with no
underscore; a sheet that maps no building or road lacks the first two: lucido's 22D02, 22D06 and
22D07 have no `AE_a`, the last two no `AV_a`, and a sheet that draws no ruin gets no `ML_l`: 22D06
and 22D07 again), and of each 1:10 000 section the same to `rt/ctr10k/<section>_<layer>`, with the
four fields of `AC_a` that name the people who led the work and did its survey, photography and
drawing blanked (`SURVEYORS` in `cartoteca.ts`: `Dir_lav`, `Coll_top`, `Coll_fot`, `Coll_inf`; the
firm, `Ditta_es`, stays), since a pinned file is published: the pinned copies hold none (`ML_l` has
no such field).

### The DBT

Of a comune's DBT it pins the six layers to `rt/dbt2k/<ISTAT>_<layer>`
(`045014_un_vol`), only the records whose box meets the EPSG:3003 box + 500 m round every part whose
manifest lists that comune, on whole metres outwards (`dbtRects`, `meetingBox`), since the archive
holds the whole comune and the files go by its ISTAT code alone (cut to the fetching part's box,
`fetch-rt zeri` would have cut Pontremoli's town out of what `fetch-rt pontremoli` wrote), and
throws when no mapped zone meets it; no field of the six names a person (`zona_r_dt` names the
survey firms). As the files go by the comune's ISTAT code alone, a manifest lists one survey a
comune: `readManifest` refuses two ("dbt2k lists one comune twice"), whose files would overwrite
each other. The DBT comes as `.7z`, which `rt-cache.ts` extracts with `bsdtar` (libarchive's: on
macOS by default, `libarchive-tools` on Debian and Ubuntu), every layer named in one call, since a
call decodes the archive's whole solid stream, whatever it extracts; a cached folder missing one is
extracted again.

### The dated footprints

For a part whose manifest says `sedimi`, it cuts the dated footprints to the
records whose box meets the part's EPSG:3003 box + 10 m, on whole metres outwards, in
`rt/sedimi/<part>`; the build reads a record two parts hold once, by its `pk_uid`. CI never runs
`fetch-rt`, so it needs neither `unzip` nor `bsdtar`.

### The terrain

It mosaics the
LiDAR and the chain past it into one file a 2 km map tile, `data/raw/rt/dtm/<i>_<j>.bin`
(`dtm-tiles.ts`, `fetch-dtm.ts`): the tiles the part's rectangles meet, each over its square cut to
the region's box and `HALO` (32 m) round it, on one lattice of 2 m cells in EPSG:3003 (`LATTICE`,
the first cell of lucido's mosaic of `raw-20261101`, so its cells are that mosaic's to the bit). A
file is the deflate of a JSON line (its first cell, its size, its sources' names), then the heights,
int16 decimetres, each row delta-coded, and a byte a cell for its source (the most of its four 1 m
cells', ties to the earlier), or none where no fetch computed one. A cell a tile's file holds stays
as it is: the crop is seeded with them (`tileCrop`), the LiDAR and the chain fill only the cells
none holds, and the chain's bend meets the held ones, so a part's fetch never moves another's cell
and joins it without a step; to fetch a part's terrain again, delete its tiles' files first. A file
the fetch adds no cell to is left as it is (`writeTiles`, [Pinned inputs and
CI](raw-inputs.md)), so it keeps its pinned bytes when the chain's sources change. The build
reads the region's listed tiles' files (`loadDtm`), and throws, naming the tile, when one is missing
or leaves a cell empty that the region's box needs: a part grew the box, and the fetch of the part
that tile belongs to has not run since. A test region builds on the files there are instead, a cell
none holds drawn on from the edge (`drawEdgesOn`; `dtm.test.ts` checks both). It holds the mosaic in
1 m cells of float decimetres, so a LiDAR cell keeps its whole decimetre and a 2 m mean of four
LiDAR cells is what it was before the chain. A test region with terrain of its own writes one mosaic
over its rectangles plus 32 m instead: `dtm.bin` (the heights, int16 decimetres, each row
delta-coded, deflated), `dtm-src.bin` (each cell's source, deflated) and `dtm.json` (the cells and
the sources' names). With `--region <key>` for a test region with terrain of its own (`ownTerrain`:
none today, [Test regions](test-regions.md)) it writes that region's terrain alone from its manifest
into `data/raw/rt/<key>/`; it refuses a test region with nothing of its own (`fetch-rt.test.ts`),
and a stage for one with terrain of its own. Its resident memory grows with the LiDAR's text grids
it mosaics, well past the build's 3 GB, which binds the build alone.

### The land cover

It writes the kept land-cover
polygons, in EPSG:3003 to the decimetre, to `data/raw/rt/ucs/<part>.json.gz` (`crs.ts` has the
inverse transform), over the part's terrain, keeping by id the polygons the file already holds, so a
later fetch only adds; the WFS box is padded by 500 m, because the server's box filter sometimes
drops features near its edge.

### Partial fetches and reruns

`pnpm fetch-rt ctr` fetches the surveys alone, leaving the LiDAR and
the land cover, which comes from a live service and would move the map, as they are; `pnpm fetch-rt
ucs` fetches the land cover alone, keeping every pinned polygon by id, so a class newly kept only
adds its polygons; `pnpm fetch-rt <part> sedimi` fetches the dated footprints alone. A file whose
unpacked bytes equal the new ones is not rewritten, so another zlib
never churns a pinned file, and a cached `.zip`'s folder that lacks a file the archive lists is
extracted again, the archive downloaded again if it went too (`fetchZip` in `rt-cache.ts`): macOS
purges the temporary directory's files one by one and keeps its folders, and a 10 m DTM's folder
kept its licence and lost its grid, which `fetch-rt` then did not find. Requests name only the
project in their `User-Agent`.

### The canopy

`fetch-rt <part>` also pins the part's canopy (`canopy.ts`, `fetch-canopy.ts`), which the tree
scatter reads: one file a 2 km map tile of Lunigiana's frame, `data/raw/rt/canopy/<i>_<j>.bin`
(Cesena's files, [`fetch-rer`'s](cesena.md#accepted-sources), have the same form),
the deflate of 1000 × 1000 bytes, row 0 south, each row west to east, each byte a 2 m pixel at
tile-local metres (2c, 2r). A tile's corners lie on even metres, so its pixels are those of any
lattice anchored on even metres, and every region's anchor is one. A byte is the height in half
metres, rounded down so no pixel stands taller than measured, 0 to 254 (127 m); 255 means no source
measured the pixel, and the build fills it from the flat canopy. The canopy's chain
(`canopy-sources.ts`, the sources in [The trees' canopy](sources-land-cover.md#the-trees-canopy)) fills a pixel from the first of
its steps that measures it:

1. Regione Toscana's 2021 surface model, each point the model's nearest 1 m cell less the terrain
   the tile's dtm file holds there (bilinear between its 2 m cells). The manifest's `canopy` lists
   the model's elements whose footprint meets any cell the part's tiles need (`pick-lidar`, [Adding
   a part](adding-a-part.md)).
2. Regione Toscana's LiDAR surface models of 2010–12, each point the nearest 1 m cell of the first
   sheet in the manifest's `canopyLidar` that holds both its surface and its own survey's terrain
   there, the one less the other. `pnpm pick-canopy <part> --write` (`pick-canopy.ts`,
   `canopy-picks.ts`) writes `canopyLidar` once the first step has run: of Regione Toscana's sheets
   in the cartoteca's LiDAR index that offer both models (MATTM's lots 006 and 007 never, as
   [The Ministry of the Environment's LiDAR](sources-land-cover.md#the-ministry-of-the-environments-lidar-not-used) says), newer flights
   first, then by lot and sheet, it keeps each whose footprint holds a pixel the files lack that no
   sheet before it holds, its archives named by a GetFeatureInfo inside its footprint, its owner
   there checked to be Regione Toscana. It writes the picks first and keeps after them the sheets
   the manifest listed, so the list only grows; with no pixel lacking it leaves the manifest as it
   is.
3. CHMv2's height itself (`chm.ts`), which holds every pixel of both maps' frames, the sea's at 0.

### What a pixel holds

A pixel's height is the highest of the step's heights at its four points 0.5 m in from its corners;
under 1.5 m, the lowest olive's crown, or a pit (the 2021 model's image matching leaves pits), is 0,
since no tree stands on less and the zeros pack smaller (Lunigiana's pinned files, older than that
bound, hold heights from 1 m). A point with no surface or no terrain counts for nothing, and a pixel none of whose
points count is left to the next step, or stays 255 past the last. The places in each source's frame
(the 2021 model's EPSG:7791, the LiDAR's EPSG:3003, CHMv2's Web Mercator) come from exact transforms
of local metres on a lattice every 50 m, bilinear between, as the map's points are placed
(`dtm.ts`).

### Which pixels a run fills

The fetch fills only the pixels of the part's tiles (each square cut to the region's
bounds) that the file lacks, so a part never moves another part's trees, a part that grows the box
adds its pixels, and a rerun writes nothing and keeps each file's pin. It runs each step only while
the tile lacks pixels and downloads a step's archives only then, so a part whose files hold all
their pixels downloads none. `fetch-rt <part>` runs the 2021 model alone, and says to run
`pick-canopy`, then `pnpm fetch-rt <part> canopy`, when a tile still lacks pixels; only `fetch-rt
<part> canopy`, once the manifest has `canopyLidar`, goes on to the LiDAR sheets and CHMv2. So a
part's pick sees every pixel the 2021 model leaves, a grown box's new ones among them, before CHMv2
can take one a sheet holds. Pick and fetch a part at a time, in `PARTS`' order, since a part's fetch
fills the tiles it shares with a later part. A tile none of whose pixels any step reached gets a
file of 255s, so a file's presence says the fetch ran. The lock's source for a file names what each
step read and, for each later fill, those pixels' sources too. The canopy runs after the terrain,
which its first step subtracts, also when the terrain had nothing to fetch, and alone as `pnpm
fetch-rt <part> canopy`, which a part fetched before the canopy runs to gain it (a test region with
terrain of its own has none). The build throws, naming the file, when a tile of any part
has none, and `canopy.map-test.ts` checks that no tile of Lunigiana's or Cesena's lacks a pixel of
its square; a tile no part lists reads none, and so the flat canopy (`canopyOf`).

## `pnpm fetch-lig <part>`

`pnpm fetch-lig <part>` (`src/tools/fetch-lig.ts`, the services in `liguria.ts`) downloads Regione
Liguria's sources over a part's rectangles from the Geoportale's GeoServer into
`data/raw/lig/<part>/` (`ligDir` in `region.ts`): the forest types (`tipi.json.gz` and
`tipi-2010.json.gz`, `FOREST_EDITIONS`: the woods' polygons and, of the 2025 edition, the rivers'
beds, whose bounding boxes meet the box round the part's 2 km tiles, since its trees stand on the
whole of them; `pnpm fetch-lig <part> tipi` fetches them alone, for a part fetched before them), the
NC5's five layers of areas and its two of lines, the walls and the fences (`nc5LineFile` in
`nc5-lines.ts`; `pnpm fetch-lig <part> recinzioni` fetches those two alone), the DTM's crops, the land use, the beaches (`spiagge.json.gz`: the polygons whose
bounding boxes meet the part's box, in the land use's shape, each its `ogr_fid`, its physical
character's code and its rings on decimetres, no other attribute, as the build reads none) and the
sea floor's isobaths (`isobaths.json.gz`: the lines whose bounding boxes meet the part's box grown
by 1,500 m, `REACH` in `sea-floor.ts`, so a node by the part's edge reads the contours round it as a
bigger region's would, each its `ID1`, its depth in metres under the sea and its points on
decimetres; empty inland, as every part's fetch writes one). Its conversions are `liguria.ts`'s
(`nc5File`, `clippedRings`, `udsPolygons`, `spiaggePolygons`, `forestPolygons`, `isobathLines`), and
its files go through `writeRaw` in `raw-lock.ts`, as `fetch-rt`'s do.

### Paging the WFS

The WFS's box filter matches a feature's bounding box (a superset of the features that meet the
box), a page holds at most 5,000 features whatever count is asked, and a page asked without a
`startIndex` comes back unsorted, in an order that changes from call to call: so `fetchWfs` asks the
count first (`resultType=hits`), then each page from its `startIndex`, sorted by a unique field
(`ogr_fid`, the land use's `ID_RLIG` or the isobaths' `ID1`), and refuses unless the pages hold that
many features, each once, in order. The box is the part's EPSG:25832 box, on whole metres outward;
the land use's is a CQL filter with the kept classes (`COD_USO LIKE '131%' OR …`), as the server
takes a `bbox` or a filter, not both, and its sea, one polygon of 1,071 km² and 1.4 MB, would come
with every box on the coast. The forest types' is a CQL filter too, its box naming EPSG:25832: a
bare one is read in the CRS the layer is stored in, and the 2010 edition's answered no feature and
no error. Each feature's attributes are written as served (codes, their labels, ids and dates: no
field names a person) and its coordinates on whole centimetres, without the answer's `timeStamp` and
page links, which change on every call, so two runs write the same bytes.

### The DTM's crops

The DTM's crops are WCS 2.0.1
`GetCoverage`s with their edges on the lattice's own (`X` and `Y` subsets at 1379054.19189 + 5i and
4947084.40548 − 5j, `dtmCropUrl`): 1.0.0 resamples onto the box asked, moving the cells up to half a
cell, and the server deflates a crop only when it fits one TIFF tile, so a crop is asked as one of
512 cells a side. The tiles are those the cells `fetch-rt` fills for the part meet (`dtmTiles`):
for a Lunigiana part, its tiles' cells in the region's box (`partTiles`: each tile's square cut to
the region's bounds, `HALO` round it), which reach past its rectangles where the box grows past
them, into the next row; for a test region with terrain of its own, the local box round its
rectangles' crop (their EPSG:3003 corners, a notch between rectangles and the crop's margin
included), as the chain fills the whole crop and nothing past Liguria's DTM has data there. Each
crop is its tile's EPSG:3003 box plus 10 m. Crops taken round a part's rectangles alone miss the
cells a grown box adds to its tiles, which fall through to Emilia-Romagna's DTM 5x5 and its junk
outside Emilia-Romagna (step 5 of [Terrain beyond the LiDAR](sources-terrain.md#terrain-beyond-the-lidar)). A tile wholly beyond
the coverage (the server's 404 "Empty intersection after subsetting", `beyondCoverage`) or without a
cell of data is left out, any other error stops the run, and a crop an earlier run wrote that this
one does not (the part shrank) is deleted with its lock entry (`staleCrops`, `dropRaw`; a dotfile
such as Finder's `.DS_Store` is no input and stays). `fetch-rt` reads the crops of those tiles as
its chain's third step, so `fetch-lig` runs first. Two runs over the same part write the same
files. Aulla's folder, fetched before the coast's isobaths (#13), holds no `isobaths.json.gz`.
