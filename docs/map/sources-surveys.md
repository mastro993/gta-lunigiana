# Sources: OSM and the surveys

Modules: `osm.ts`, `ctr.ts`, `dbt.ts`, `nc5.ts`, `ctr-rail.ts`, `shp.ts`, `ucs.ts`, `crs.ts`.

## OSM

One extract a part, `data/raw/osm/<part>.osm.gz` (`osmFile`; Lunigiana's `lucido.osm.gz`,
`fivizzano.osm.gz`, `fosdinovo.osm.gz`, `aulla.osm.gz` and `sarzana.osm.gz`, and Cesena's
`cesena.osm.gz`), written by `pnpm fetch-osm <part>` (`--region cesena` for Cesena's one part;
`src/tools/fetch-osm.ts`). It covers the ground of the region's listed tiles in its box that the
parts before it leave to it (`partGround`): its own tiles, those no earlier part's are, cut to the
box round it and the earlier parts, and the ground that box adds to the earlier parts' tiles, as
rectangles of whole tiles (`tileRects`: a row's run of tiles, joined with the same columns' runs in
the rows after it), never an unlisted tile (an L's notch). The trees cover every listed tile's
ground in the box, beyond the play area too, and keep off OSM's roads, buildings, water and rail
there ([Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts)): with the extracts
over the parts' rectangles alone, some of that ground lay in none, and trees stood on the roads
there (the SP10 di Tenerano past lucido's west side among them). Lucido's ground is its rectangle,
the box its pinned extract was fetched over; a later part's is its own tiles cut to the box and the
strips its grown box adds to the earlier parts' tiles (Sarzana's box, grown west and south, added
the south of Fosdinovo's and lucido's tiles of row −4 and the west of Aulla's tiles of column −12).
Each rectangle plus 100 m is asked for in turn, not the box round them (an L's notch would come
too), whole and split in four wherever the `/map` call answers HTTP 400 (over 50 000 nodes in a
box), each quarter in turn, then every multipolygon relation with a land-use, natural, building,
leisure or amenity tag fetched whole (`/relation/<id>/full`), because most of a forest's member ways
lie outside the play area; each `route=train` relation with a local `railway=rail` member is fetched
whole too, so its ordered tracks stay connected across the boxes. Elements are merged by id and
written sorted: nodes, ways, then relations, each by numeric id. The build reads every part's
extract of its region (`osmFiles`, in `PARTS` order) and merges them by id the same way (`readOsms`,
`mergeOsm`): the earlier part's element wins where two hold one (neighbouring parts overlap by the
margin at least, and one fetched on another day may differ), and each kind is ordered by numeric id,
so the merge is what one fetch over every part would have written, and a region of one part reads
exactly as its file does. A regex reader parses the XML into nodes, ways and relations, and
assembles multipolygon rings from member ways (unclosed chains are dropped). It copies each tag's
value and each member's role out of the XML text, one copy for all that read the same: a match of 13
characters or more is a slice that holds the whole text, and one kept (a road's name, the role
`platform_entry_only`) held its file's through the stage where the build peaks. The nodes with no
tags, nearly all of them, share one empty object, and a way names its nodes by the nodes' own id
strings, so every full collection of the sources' stage has less to mark. OSM gives the road network
and its names, water, rail, land use, barriers, POIs and
place names, and on the coast the coastline, the beaches, the piers and the breakwaters ([The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)). For a test region with OSM of its own `pnpm fetch-osm` would write its
whole extract (`ownOsm`, none today) ([Test regions](test-regions.md)). The coast part's extract holds
Lunigiana's coastline (`natural=coastline`, the land on each way's left, OSM's rule): one chain of
ways from west of Punta Bianca past the Magra's mouth, which it closes across between the jetties'
heads (ways 1379669802 and 1379669801), to the Tuscan beach past the part's east edge, and 2 islets,
Scoglio Muginara (441983432) and Scoglio Corvaccino (441984060). Regione Liguria's own lines of the
coast, both CC BY 4.0, are not used: its Linea di costa (Geoportale id 1904, `M1904:L6248`) and the
P.T.A.M.C.'s line of the shore ([The sea floor](sources-terrain.md#beaches-and-the-sea-floor), `L7173`) stop at its sea border by the Parmignola, while
OSM's runs on along the Tuscan beach, and the P.T.A.M.C.'s leaves out the harbour works (its
metadata).

## The surveys of the ground

Regione Toscana's large-scale surveys, and Regione Liguria's NC5 past Tuscany's border, give the
buildings with their surveyed eave elevations, the road surfaces (Tuscany's with their street
names), and the area each survey maps. Each source has an adapter that reads it into one record
(`Survey` in `ctr.ts`, [One record and the sources' priority](features-buildings.md#one-record-and-the-sources-priority)), so the rest of the build reads every
source alike; all five are CC BY 4.0 and credited in `CREDITS.md`, `index.html` and the release
notes.
`shp.ts` reads Tuscany's shapefiles (latin-1 tables, or the DBT's UTF-8, with the NULs some pad a
number with dropped), and a part's manifest lists what `fetch-rt` downloads of each ([Adding a
part](adding-a-part.md)); `fetch-lig` writes the NC5's layers as JSON.

### The CTR 1:2000 of 2019

- **The CTR 1:2000 of 2019** (Carta Tecnica Regionale, adapter (a), `readCtr`): the sheets that
  map ground in a part's play area, listed in its manifest (`ctr`): lucido's 25 in
  `data/parts/lucido.json` (23D11–15, 23D18–21, 23D26–31, 23D34–37, 23D43, 23D46, 23D47, 23D53–55)
  and Fivizzano's 52 in `data/parts/fivizzano.json` (23D01–07, 23D11–15, 24D09, 24D17, 24D19–21,
  24D25–28, 24D30, 24D31, 24D33–39, 24D41–46, 24D49–54, 24D56–64 and 24E41; the two parts'
  23D11–15 are the same files, read once), and Fosdinovo's 31 in `data/parts/fosdinovo.json`
  (22C05–07, 22C13, 22C14, 23C13, 23C15, 23C16, 23C22, 23C23, 23C31, 23C32, 23C37–40, 23C45,
  23C53–56, 23C61–63, 23D17, 23D18, 23D25, 23D33, 23D41, 23D42 and 23D49, the issue's candidates,
  every one with mapped area in play; 23D18 is lucido's too), and Aulla's 75 in
  `data/parts/aulla.json` (23B07, 23B08, 23B15, 23C01–08, 23C11–16, 23D01, 24B14, 24B31, 24B32,
  24B39, 24B40, 24B47, 24B48, 24B55, 24B56, 24B63, 24B64, 24C15, 24C17, 24C19, 24C21–29, 24C31–34,
  24C36–48, 24C50–58, 24C60–64, 24D25, 24D33 and 24D57: of the issue's 78 candidates, 24D09, 24D41
  and 24D49 map no ground in its play area; 23C13, 23C15 and 23C16 are Fosdinovo's too, and 23D01,
  24D25, 24D33 and 24D57 Fivizzano's). `crs.ts` converts their EPSG:6707
  (RDN2008 / UTM 32N) coordinates. Its layers: `AED` (the volumetric units, `Qt_grmax` the highest
  eave), `AGE` (garages and ruins, beside the rail's areas), `AVI` (road surfaces, 0101 asphalt
  and 0102 dirt, named by `Toponimo`; the 13 in a tunnel, `Sede` 054, among them the A15's
  Galleria Calcinara and Barbarasco, are marked, pave no ground and fit only roads in a tunnel)
  and `AZR` (the area each sheet maps). The 2019 sheets map
  the villages and the settled valley floors (Vinca, Tenerano, Ugliancaldo and the Solco quarries
  included, none of Sillano Giuncugnano, Carrara or Luni); the mountains between them are
  unmapped. A sheet with no garages or road
  surfaces has no `AGE` or `AVI` layer, and one that maps no building has no `AED`: 24E41, whose
  mapped area is a 0.16 km² square of Fivizzano's mountains (x 7751…8158, y 8612…9018), where the
  map holds no building of any source. The build reads every sheet in `data/raw/rt/ctr`, whatever
  parts the region lists (`ctrRecords`), each cut to the terrain's box (`TERRAIN_BOX`). So the
  sheets another part fetched there add their asphalt road surfaces as `paved` areas beyond the
  play area: a region built without a part whose sheets lie in the folder still holds that part's
  road surfaces inside its box.

### The CTR 1:2000 of 2009

- **The CTR 1:2000 of 2009** (adapter (b), `readOldCtr`), flown in August 2009 for the Carrara and
  Massa side: the old schema, `AE_a` (buildings, `Codice` the same codes as 2019's, `Quota_gr` the
  eave), `ML_l` (man-made lines, among them the ruins, code 0205), `AV_a` (road surfaces: 0101
  asphalt and 0102 dirt; not 0114, a track in a tunnel, nor any surface in a tunnel, `Sede` 054:
  22D13's one, 444 m long and 1,724 m², would pave the hillside over the bore) and `AC_a` (code
  0906, the area the sheet maps), in EPSG:6707, read through the same `utm32ToLatLon` as 2019's
  (that way their corners land within 0.21 m east and 0.11 m north of round 100 m Gauss-Boaga
  corners). Lucido's manifest lists the 12 sheets whose `AC_a` meets it (`ctr2009`: 22D02–07 and
  22D10–15); no 2019 sheet's mapped area meets a 2009 sheet's. Fosdinovo's manifest lists the
  issue's 9 (22C08, 22C16, 22D01, 22D02, 22D09, 22D10, 23C64, 23D57 and 23D58; 22D02 and 22D10 are
  lucido's too), which map its south-east, round Castelpoggio. The old schema has no garage code
  (no 0244 in any layer of the sheets read) and draws a ruin as a line: the lines of code 0205
  that close on themselves outline a ruin's walls and are read as ruins (2.5 m, no eave), and the
  open ones are wall stubs, which make no footprint (below). A ring
  that shares half its area with an `AE_a` unit of its own sheet is that unit's outline drawn
  again, and is left out (`readOldCtr`, `apartFrom` in `overlap.ts`): three of Castelpoggio's
  houses stood each in a ruin ring of its own, two buildings, roofs at two heights, in one
  footprint. Its
  licence: the archive's own `licenza_ccby_ver_4_2.pdf` says "Il dataset è rilasciato con licenza
  CC BY 4.0", while the cartoteca's GetFeatureInfo labels every CTR 1:2000 year, 2019's included,
  "Creative Commons Attribuzione 3.0 Italia". Both are CC BY; the credits follow the licence the
  dataset ships with, 4.0, as for 2019.

### The CTR 1:10 000 of 2010

- **The CTR 1:10 000 of 2010** (adapter (b) too): the same old schema and layers, one archive per
  section (`249020`), whose `AC_a` is the whole section; CC BY 4.0, as the 2010 edition's
  GetFeatureInfo and its `licenza_ccby_40.pdf` state. It maps all of Tuscany, so it is read only
  where a manifest lists a section (`ctr10k`), and only on the ground the listing part adds (the
  part's rectangles less every earlier part's; the section's buildings stand where their
  outline's centroid does, its road surfaces and mapped area are clipped to it: `readOldCtr`'s
  `reach`), so it never replaces an earlier part's OSM buildings. Lucido lists none: its outlines are coarser
  (inside the 2019 sheets' area 63.1% of the 2019 buildings' centroids fall in one, as it merges a
  terrace into one unit, and the matched centroids lie 1.88 m apart at the median), and its
  mapped area would drop every OSM building of a section, the huts the map keeps. Its road
  surfaces carry road numbers ("S.P. DI VINCA (N.59)"), never a street name, on lucido's four
  sections.

### The DBT 1:2000

- **The DBT 1:2000** (Database Topografico scala 1:2000, adapter (c), `readDbt` in `dbt.ts`): one
  `.7z` per comune and survey, in the national schema of DM 10/11/2011, EPSG:3003, CC BY 4.0 (its
  GetFeatureInfo and the archive's `licenza_ccby_PORCREO.pdf`). Pontremoli's of 2010 maps the town
  the 2019 CTR leaves out (#24), Zeri's of 2010 9.1 km² of its comune (#26); a part's manifest
  lists them (`dbt2k`): Fivizzano's Minucciano (046019) and Giuncugnano (046016, since 2015 in the
  comune of Sillano Giuncugnano), both surveyed in 2011 and listed at the user's choice
  (Minucciano's rather than its survey of 1988–2000), and Pontremoli's and Zeri's, both of 2010
  (issue #24). A comune's DBT applies only on the ground of the parts that list it, each part's
  rectangles less every earlier part's, in `PARTS` order (`comuneReach` in `reach.ts`, as the
  1:10 000 sections' `sectionReach`, which `readReach` returns beside it): a unit is kept whole
  where its outline's centroid lies in a rectangle, and a road surface and a zone are clipped to
  them (`readDbt`'s `reach`). Without it a zone of the archive, cut at the box round the parts that
  list it, mapped ground whose units the file does not hold, and dropped every other source's
  buildings there ([Adding a part](adding-a-part.md)). Minucciano's and Giuncugnano's map
  Fivizzano's play area mostly where no 2019 sheet does; the map drops a unit that shares half its
  area or more with a 2019 CTR unit, which comes first ([One record and the sources' priority](features-buildings.md#one-record-and-the-sources-priority)). The
  two archives are one survey's and both hold the units of the land between the two comuni under
  the same RT
  numbers, each copy cut at its own archive's edge, so `readDbt` reads a record two archives hold
  once (`layer` in `dbt.ts`): of the units, the artefacts, the carriageways and the dirt tracks,
  the copy by its RT number (`RECORD_ID`) that covers the most ground, the first comune's by ISTAT
  code on a tie (Giuncugnano's, 046016, so most shared units carry its ids); of the road areas,
  whose `ar_str_id` names a road several of an archive's records share, every record but an
  identical copy (the same road, the same rings); and every zone, as the mapped area is their
  union, which a cut copy only shrinks. A road area's carriageway check reads every archive's
  carriageways, its own copy read or not. Read from both archives, the shared buildings stood
  twice; read from the first copy alone, Giuncugnano's cut copy of the zone RT0002010200010033
  left ground by the Carpinelli road unmapped, where OSM buildings stood on the DBT's own units.
  Its layers: `020101_un_vol` (the volumetric units), `020201_mn_ind` (industrial artefacts),
  `010101_ac_vei` (the carriageways, its road surfaces: paved unless `ac_vei_fon` is 02, named
  from their own copy of `ar_str_uff`, none in a tunnel, `ac_vei_sed` 06), `010104_ar_str` (road
  areas, read only for a road, by `ar_str_id`, with no carriageway, Pontremoli's old town's vicoli
  among them; paved and named), `010105_ar_vms` (dirt tracks) and
  `000201_zona_r` (the zones it maps). `crs.ts` gives it a residual of its own, `DBT_RESIDUAL`
  (−0.82, +0.70) m, fitted at Pontremoli on the 560 units the DBT and the 2019 sheets 25B24, 25B39
  and 25C33 both map (those sheets carry the same 2010 survey, its elevations equal to the
  centimetre): with it the two outlines lie within 0.01 m of each other, with the LiDAR's
  `GB_RESIDUAL` 0.47 m apart and with none 1.08 m. The LiDAR's own residual at Pontremoli is not
  known.

### Liguria's NC5

- **Liguria's NC5** (DB Geotopografico National Core 1:5000, III edizione 3D, Regione Liguria's
  Geoportale id 2052; adapter (c) too, `readNc5` in `nc5.ts`): its La Spezia lot, valid from
  2018-11-19 (`inizio_val`), in the DBT's national schema, from the Geoportale's WFS in EPSG:25832
  (ETRS89 / UTM 32N, through `utm32ToLatLon` with no residual: Liguria's own transformer gives the
  same UTM point within 1 mm at Sarzana and at Bolano), 3D, CC BY 4.0 in its ISO metadata.
  `fetch-lig` writes a part's layers to `data/raw/lig/<part>/nc5/`. Its layers: `L6871`
  (buildings, "Edificio (ingombro al suolo)"), each its claim from `edifc_ty`, `edifc_uso` and
  `edifc_stat` through the DBT's `dbtClaim` (`edifc_ty` 11 a church, 07 a bell tower, `edifc_uso`
  08… industrial, 0603 and 060301 a station, `edifc_stat` 01 and 02 under construction and
  ruined, `edifc_uso` 09, the NC5's farm buildings, a barn, as 0902 and 0903 already were: most of
  the province's agricultural buildings); `L6870` (minor buildings,
  `edi_min_ty` and `edi_min_st` through the same rules: sheds);
  `L6872` (industrial structures, the DBT's `mn_ind`), its greenhouses (`mn_ind_ty` 13), silos
  (0703) and transformer cabins (01) above ground (`mn_ind_so` 01), through the DBT's `ARTEFACTS`:
  its basins, tanks, solar panels, chimneys and water and gas cabins are no buildings, as in the
  DBT;
  `L6858` (carriageways, "Area di circolazione veicolare"), its road surfaces: paved, as no field
  of it gives the surface, unnamed, and none in a tunnel (`ac_vei_sed` 03; 02, on a bridge, is
  kept, as the CTR's road surfaces keep their bridges); and `L6945`, the area the lot restitutes
  ("Porzione di territorio restituito"), one polygon of 942.57 km² over La Spezia's province, which
  `fetch-lig` clips to the part's box. A footprint's Z is its eave, and no field gives a height:
  2,092 of the 2,098 footprints round Sarzana's old town are flat, the five multipolygons step from
  part to part (`L6871.55788`'s three at 32.05, 34.47 and 25.98 m), so each polygon is a building
  with the highest Z of its rings. A polygon's rings come as GeoJSON orders them, its first the
  outline and the rest its holes, and `readNc5` takes them so, for the buildings, the carriageways
  and the mapped area alike (`polygonOf`, issue #20): the shapefiles' `polygonsOf`, which sorts
  rings by testing each one's first vertex against the outlines found so far, took a hole touching
  its outline at a vertex for a second outline, as the courtyard of Trebiano's ruined castle
  (248083_1704235), whose ring starts on the outline's corner, and stopped Sarzana's build. The
  minor buildings' Z is their eave too: over the LiDAR at the north edge of Sarzana's town (the
  Sarzana test region of issue #12) the sheds stand 2.23 m over the ground at the
  median (10 of 15 within 1.5–45 m) and the buildings 5.00 m (25 of 26). A structure's Z is the
  ground's, not a top (over Sarzana's part a greenhouse's, a silo's and a transformer cabin's lie
  0–0.12 m over the nearest carriageway vertex within 30 m at the median, a building's 5.97 m), and
  the layer has no height field (the DBT's `mn_ind_qe`), so a structure has no eave and takes its
  type's typical height. An id's section is the 1:5000 element of the feature's own reference
  (`classref`, `248082_1707522`: element 248082) and its local number the reference's serial and the
  polygon's place in the feature, the minor buildings' from 10⁹ and the structures' from 2 × 10⁹
  ([Features: buildings](features-buildings.md#ids)); `ogr_fid` and the server's key (`id1`, its
  feature id `L6871.<id1>`) are serials of the database's load. A building or a carriageway on two
  parts' boxes is in both their files and read once, by its reference (`subregid` for a
  carriageway); the mapped area, one feature that `fetch-lig` clips to each part's box, is read from
  every part's. A house at the border that copies a 2019 CTR unit outside the CTR's mapped area
  goes, as one copy of a building two sources map ([One record and the sources'
  priority](features-buildings.md#one-record-and-the-sources-priority)). The NC5 keeps some
  monuments in a layer of their own (`L6874`), not among its buildings: the Fortezza di Sarzanello
  is one, which OSM's footprint stands for ([Features: buildings](features-buildings.md#buildings)).

### Left out, with the reason

Left out, with the reason:
- **The WFS sheet frame as the old schema's mapped area** (the issue's design): on 22D05 and 22D13
  the frame is a plain rectangle of 53.75 and 191.94 ha where the sheet's `AC_a` maps 5.62 and
  134.19 ha, so it would drop 14 OSM buildings in lucido with no CTR building to stand for them,
  and the server's EPSG:3003 frames moved 0.58–0.85 m between 2026-10-20 and 2026-11-03. On the
  1:10 000 the `AC_a` is the frame itself, densified (within 0.55–0.82 m of it), and the build
  could not read `rt-index`'s index anyway (`.research/` is gitignored).
- **The CTR 1:10 000 of 2021**: the 2019 schema (`AED`, `AZR`) in EPSG:7791, but `Qt_grmax` is 0
  on all 1,155 units of section 249030 (only `Qt_grmin` is filled), so adapter (a) would read no
  eave; the 2010 edition is read.
- **The old schema's open ruin lines**: many `ML_l` lines of code 0205 in the sheets of 2009 are
  wall stubs, not rings, and a wall stub makes no footprint (most OSM ruins the 2009 sheets
  replace that no 2009 ring holds lie within 10 m of a stub: [The older surveys draw less](limits-buildings-water-trees.md#the-older-surveys-draw-less)). The rest of `ML_l`, other man-made lines, is not read.
- **The DBT's road areas as its road surfaces** (the issue's `010104_ar_str`): RT's catalogue
  (v21) defines a road area as "il piano formato dalla carreggiata e dalle fasce di pertinenza,
  cioè banchine, marciapiedi e piste", and leaves the sidewalks out of a carriageway at 1:2000
  ("Nel caso del 2K vanno anche esclusi i marciapiedi"), as the CTR's road surfaces leave them out
  ("I marciapiedi non fanno parte della sede stradale", the CTR's codebook). Over Pontremoli's
  town rectangle the 116 road areas of roads with carriageways cover 242,669 m², their 440
  carriageways 209,972 m² (the SS62's 1,675 m² in a tunnel among them), and of the 146 OSM streets
  `fitRoads` fits on both, 47 came out 1 m or more wider on the road areas, 35 of them 2 m or
  more, at most 7.4 m (a 49 m piece of the SS62, 12 m against its carriageways' 4.6 m; Via
  Monsignior G. Sismondo, 471 m long, 12 m against 7.4 m).
- **Porticoes, canopies and semi-basements**: the CTR codes 0240 and 0241, 0208 and 0235, and the
  DBT's units over porticoes (`un_vol_por` 03), underpasses (04), covered passages (09) and its
  semi-basements (08): open at ground level or under it ([What each source holds, and heights](features-buildings.md#what-each-source-holds-and-heights)).
- **The 2000 edition of the 22D sheets** (flown in May 2000): the 2009 edition of the same sheets
  is newer.
- **The NC5's other layers**: its road elements (`L6864`, whose `el_str_fon` gives a surface, but
  as lines to be matched to the carriageways), its administrative roads' names (`L6939`, `L6940`:
  round Sarzana the A12, the SS1 and the SS62; no layer names a street, so the NC5's road surfaces
  stay unnamed and the build's name vote reads OSM's), its sidewalks (`L6859`, left out of the
  road surfaces as the CTR's leave them) and its spot heights (`L6911`).
- **The cadastre's parcels** (Agenzia delle Entrate's WFS, `CP:CadastralParcel`, CC BY 4.0, probed on
  2026-12-30 as a source of the gardens' walls): a parcel says who owns the ground, not what
  encloses it, and its edges run more than 0.5 m inside 63 of the 208 buildings at Sarzana's and
  Aulla's villette.
- **The surveys' drystone and retaining walls, and every line of the CTR 1:10 000**: not read. Their
  garden walls, fences and hedges are ([Garden walls, fences and hedges](enclosures.md#sources)).

## The dated footprints

**The dated footprints** (`dated-footprints.ts`): Regione Toscana's "Sedime edificato periodizzato
alle soglie CGT-GAI-OFC78-1988-1996", which say which buildings stood in 1954 ([Building types](building-types.md)). One shapefile holds all of Tuscany
(`sedimi_6_soglie`, EPSG:3003, read with the LiDAR's `GB_RESIDUAL`): the footprints of the CTR's
buildings, drawn in 1987–2000 on Lunigiana's ground, at 1:2000 or 1:10 000 (`scala`), each marked
with its match on the old cadastre (`cgt`) and on the flights of 1954–56 (the GAI's, `ofc1954`),
1978, 1988 and 1996. Only `ofc1954` is read: 1, the building stands there; 0, it matches nothing,
2, it is new on the ground of one since gone, and 3, new on open ground, all came later; 8, of no
known period, and 9, the flight missing or unreadable, say nothing. The layer leaves out what the
CTR codes as a minor building, a canopy, a greenhouse or a barn of 200 m² or less, or a portico, a
station, a power station or a tower of 60 m² or less, and all that was built since its CTR, so
ground with no footprint says nothing of a building's age. Its footprints share no id with the map's, and
its 1:10 000 ones lie up to a couple of metres off them, so the two are matched by the ground they
share. Its licence: the archive's own `licenza_ccby.pdf` says "Il dataset è rilasciato con licenza
CC BY 4.0"; its metadata record says "CC BY" with no version. No field names a person.

## The census of 2011

**The census sections** (`census.ts`, `data/raw/istat/<region>.json.gz`): ISTAT's 15th general census
counted the residential buildings of each census section, a block or a few in a town and a hamlet or
a stretch of open country outside, by when they were built and by their floors. The map reads, for
Liguria's sections and Emilia-Romagna's in its parts' boxes, each section's boundary, its homes
(`E8` to `E16` together), those built before 1946 (`E8`, before 1919, and `E9`, 1919–45) and those of
one, two, three, and four or more floors (`E17` to `E20`): what [the homes no survey dates or
measures](building-types.md#the-census) take. A section with no home is left out.

It says what share of a section's homes is old, not which ones. Liguria's hand-traced cores agree
with it: each of the 13 sections with 70% or more of its homes in a core has a majority built before
1946. Tuscany's sections are not read, as the dated footprints and the surveyed eaves say more of
its homes, one by one.

Its licence: ISTAT's [legal notes](https://www.istat.it/note-legali/) put the site's content under CC
BY 4.0 unless stated otherwise, and neither archive states another. The data are counts a section
and name no person.
