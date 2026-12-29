# The map

`pnpm map` runs `src/tools/build-map.ts`. It turns the pinned inputs in `data/raw` into the default
Lunigiana map of its eleven parts, lucido, fivizzano, fosdinovo, aulla, sarzana, bagnone, comano,
pontremoli, coast, cisa and zeri ([section 2](#2-projection-and-play-area-geometryts-play-areats)):
the global file `src/sim/map/monzone.bin`, its tiles of 2 km in `src/sim/map/monzone/` (see [Map
files](#map-files)) and, beside the tiles, the full map's picture `overview.png` ([The
overview](#the-overview)). The build is deterministic (gunzipped, its
files are the same bytes on every machine, arm64 and x64 alike, and it prints the same build hash;
gzipped, they are byte-identical with the same Node build, while another zlib or OS writes other
compressed bytes; the overview's pixels are the same everywhere, its compressed bytes likewise with
the same zlib), and its peak resident memory stays within the 3 GB check ([Pipeline](#pipeline)).
V8's `Math.sin`, `cos`, `tan`, their inverses, `atan2`, `sinh`, `cosh`, `tanh`,
`asinh`, `atanh`, `exp`, `expm1`, `log`, `log1p`, `log10` and `**` (but squaring) return other last
bits on arm64 than on x64 (`sqrt`, `hypot`, `cbrt`, `log2` and `x ** 2` agree), and before #68 the
two builds of Lunigiana differed by one parked car's spot. So the build calls Ritmo's `Ops`
(`@typeonce/ritmo-math`, a port of fdlibm built from
`+ − × ÷` and `Math.sqrt`, which every CPU rounds the same) for those, as the sim does, and keeps
V8's `Math.hypot`, which V8 computes from the same operations (`Ops.hypot` would move many of its
results by a last bit). `map-key.test.ts` fails on a `Math` call or `**` of that list in any file
the build imports. It prints the end of each stage (seconds from the start and the process's
resident memory then), the rail's fit to the CTR per piece ([section 4](#4-the-rail-on-the-ctr)),
each platform ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)), and a summary: the
build hash, the tile count, the bytes written and the largest tile, the overview's size, the play
area's terrain by source (`terrain`, `sourceAreas` on 10 m cells: the LiDAR, the surface model, the
10 m DTM, Liguria's DTM, the sea and Emilia-Romagna's DTM 5x5, the sums of the parts' own), counts,
the rail on the CTR (OSM's
offset from it, the shipped residual, the level crossings' slides, the bridge ends slid, the
culverts, the at-grade track cut into the CTR's bridges and the rail bed), the railway (its lines,
stations, level-crossing boxes and the verges pulled in off the track), the steepest grade per road
class, the size of each part of the files before gzip, summed over the tiles, then each layer of the
tiles' vectors (its JSON on the lines, a vertex count in place of each xy array, and its
coordinates, 4 bytes each: its share of the tiles' lines and coordinates sections), and the global
line's two biggest fields, the roads and the POIs. Inputs and attribution are in the
[README](../README.md).

`src/sim/map/kinds.ts` holds the vocabulary that the build and the game share: road classes and
their default widths, where people walk and cars drive across them (`vergeOf`, `laneOffset`), how
far each class's surface floats over its profile (`ROAD_LIFT`) and reaches past its carriageway
(`ROAD_PAD`), which roads have a bore (`isBored`), how far it reaches past their carriageway
(`BORE_KERB`) and their floor past its walls (`BORE_PAD`), how far off a bridge's or a tunnel's
centreline someone on foot is on it (`footReach`), a bridge's deck as drawn (`DECK_SLAB`,
`DECK_BALLAST`), how near a deck a body's level must be for the deck to take it (`ON_DECK`) and two
grounds to be one level (`ONE_LEVEL`), area kinds, lift kinds (`LIFT_SHAPES`), rail
kinds (`RAIL_KINDS`), the rail head
over the bed (`RAIL_LIFT`) the tree-trunk size, the tile grid (`TILE`, `tileKey`, `tileRange`) and
how far round its square a tile holds the vectors (`HALO`). It imports no data, so the build can use
it before the map exists.

## Cesena

Cesena is a separate experimental regional map; it loads instead of Lunigiana, not alongside it.
The pipeline below describes Lunigiana unless a Cesena difference is noted here.

- **Selection**: the title card links to `?map=cesena`; an omitted `map` selects Lunigiana.
  `src/maps.ts` validates the name before download, and the boot host updates the title and credits.
  Switching maps reloads the page and starts a fresh world. The links preserve an explicit seed.
- **Extent**: `region.ts` centres Cesena at latitude 44.1391, longitude 12.2429, with one part,
  `cesena`: the local rectangle −10000 to 19000 m east-west and −24000 to 10000 m south-north,
  played whole. Its 29 by 34 km continuous area runs from the Adriatic coast through Cesena and
  Cesenatico to Mercato Saraceno.
- **Accepted sources**: OpenStreetMap (ODbL) supplies roads, buildings, water, land use and names.
  `pnpm fetch-osm --region cesena` pins its one part's extract, `data/raw/osm/cesena.osm.gz`, with
  the same API fetcher, which splits a box the API refuses as too large. Regione Emilia-Romagna's
  [DTM 5x5 - ultima edizione](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/altimetria/layer-2)
  is accepted under the catalogue's CC BY 4.0 licence. `pnpm fetch-rer --region cesena` checks that
  licence and requests WCS coverage `DTM5X5_RDN32_RMD` in bounded EPSG:4326 GeoTIFF tiles, which it
  mosaics into the terrain raster. The pinned `data/raw/cesena/source.json` records each request
  and the raster SHA-256. `loadGeoDtm` rejects
  incorrect CRS, incomplete coverage and invalid or missing heights instead of inventing terrain.
  The region's [DBTR building volumes (UVL_GPG)](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/cartografia-di-base/database-topografico-regionale/immobili-e-antropizzazioni/edificato/layer-6)
  are CC BY 4.0. Their queried heights supplement OSM for the Rocca's curtain walls and one keep,
  the main railway station building, and the two open roofs at the Manuzzi. These are approximate
  volume heights, not façade measurements. The build reads the matched values from the source
  table without a network request.
- **Excluded sources**: the Tuscany CTR, LiDAR and UCS inputs do not cover Cesena and are not
  reused there. The DBTR volumes do not supply architectural details, and a single sample from a
  larger complex is not applied to the whole building.
- **Build**: `pnpm map --region cesena` writes only `src/sim/map/cesena.bin` and its 255 tiles and
  overview in `src/sim/map/cesena/` (tile indices i −5…9, j −12…4), using the same
  profiles, collision, road graph, parking and packed format as Lunigiana. The source terrain has
  5 m cells; resampling onto the game's 4 m grid does not make it a finer survey.
- **Rail**: the shared railway pipeline uses Cesena's OSM tracks and platforms, with no Tuscany
  survey tracks or Gragnola-specific layout corrections. The bundled Cesena map is rebuilt when
  the shared packed format changes, so both regional maps use the same decoder.
- **Features**: the roads take the classes Lunigiana's do ([section 3](#3-features-featurests)): the
  SS726 Secante (Via Ugo La Malfa) is the region's trunk road, its 27 slip roads primary, and the
  secondary roads keep their class. Its 80 roundabout ways, which carry no `oneway` tag, are oneway
  as OSM implies. Cycleways are walkable paths. The stone-paved outline of Piazza del Popolo
  around Fontana Masini paints the square itself, not just its paths. The
  Rocca's mapped courtyard is cut out of its curtain walls, not out of the separate tower roofs.
  OSM building height tags are used where present, then matched DBTR heights, then existing
  defaults. Road widths use class defaults, or on the main roads
  their `lanes` width: the Secante's `lanes=2` makes it 7 m, not trunk's 8.5 m, and 58 of the 148
  secondary pieces take 3.5, 7 or 10.5 m. The Savio's width is the median of perpendicular
  cross-sections through its OSM bank polygons (each piece the play area's outline keeps of a way on
  its own: way 1029104404's two are 13.8 and 14 m), not the mountain-stream fallback. Neighbourhood
  labels come from OSM place nodes, without Monzone's hand-placed districts or stone cores.
- **Landmarks**: the full map labels the Rocca, Piazza del Popolo, Fontana Masini, the Biblioteca
  Malatestiana, the Abbazia di Santa Maria del Monte, Ponte Vecchio, the station, the Manuzzi,
  Teatro Alessandro Bonci, Teatro Verdi and Parcheggio Piazza Aguselli
  when zoomed into the city. Their positions come from the corresponding OSM features, not nearby
  road signs or similarly named sites in other towns. The stadium's two OSM roof outlines draw
  at their surveyed elevations above the pitch and its surroundings. The lower west tribuna is
  separate from the joined two-tier bowl on three sides. Individual seats, yellow aisle edges,
  the Distinti lettering, roof edges and exterior concrete bays follow the
  [club's views](https://www.cesenafc.com/en/society/stadium) and the
  [StadiumDB photo gallery](https://stadiumdb.com/stadiums/ita/stadio_dino_manuzzi).
  The concrete stands, goal nets and team shelters have collision. Exterior flights lead on foot
  from the concourse to the rear aisles of the four stands; the same treads carry the player's feet
  and draw the steps. Wheels cannot take those stairs. The west corner passages still reach the
  pitch without a fence along the home sections. The concourse has
  collidable steel mesh panels and open gates toward Via dello Stadio, Via Maratona, Piazzale
  Olimpia and the north forecourt. The fence style follows visible sections in the photos; the
  full fence alignment, gate and stair positions, and seating details are approximate. Canopy
  supports join the surveyed roofs to the stands, with the inner aprons set back to leave the
  front rows uncovered. The four towers stand outside the terraces and
  light the pitch after dusk.
  The Rocca's brick curtain and keeps replace the generic castle battlements with swallowtails
  and add a patrol walk around the open courtyard, following the
  [municipal exhibit](https://artsandculture.google.com/story/rocca-malatestiana-comune-di-cesena/gwVx3IUCoP0kIQ?hl=it).
  Piazza del Popolo has [Palazzo Albornoz's loggia](https://cultura.gov.it/luogo/palazzo-comunale-2)
  and clock. Piccolo Bar and Tre Papi have simplified glazed fronts and outdoor tables at their
  mapped locations. The walking routes across Piazza del Popolo and Piazza Bufalini render in the
  colour of the surrounding paving. The Biblioteca's Piazza Bufalini frontage follows the
  [published entrance view](https://www.corrierecesenate.it/nuovo-ingresso-per-la-biblioteca-malatestiana/),
  with a rusticated base and shuttered windows. The hilltop abbey has a raised nave and a tiled
  octagonal drum over the presbytery, based on the
  [exterior view from Romagna Tourism](https://romagnatourism.it/monumenti/madonna-del-monte).
  The station keeps its mapped railway, platforms and nearby parking. It adds a paved forecourt
  and a two-storey, hipped-roof frontage with pale arches, a brick upper storey and a clock
  fronton, based on [ATRIUM's street view](https://www.guidaallacittadelnovecento.it/it/stazione-ferroviaria/).
  Teatro Alessandro Bonci uses its mapped footprint and a recessed nine-arch portico, pale
  balustrade, Ionic upper front and pediment based on the
  [municipal exhibit](https://artsandculture.google.com/story/teatro-bonci-comune-di-cesena/cgVR41maWpDbIA?hl=it).
  Teatro Verdi uses its mapped footprint and a simplified garden frontage with a stepped
  parapet and an exterior stair based on the [published view](https://viaggiart.com/cesena/teatro/12248/teatro-verdi.html).
  On foot the stair carries the player up each tread to the landing, with solid railings and
  access from the garden at the lower end; the theater interior is not playable.
  These are original low-poly exterior models: dimensions not in the map data are approximate,
  building collision footprints and access roads are unchanged, and interiors and retail signs
  are not modeled. Piazza Aguselli is the [municipality's public lot](https://www.comune.cesena.fc.it/articoli/mappa-dei-parcheggi/).
  Its two existing OSM surfaces (`270556045`, `270556043`) keep their outlines and access from
  Piazza Aguselli streets; the painted bay layout is approximate. Ponte Vecchio keeps its mapped drivable deck and
  approaches, with three segmental masonry arches based on [published span and deck dimensions](https://ilromagnolo.info/rubriche/luoghi/ponte-clemente-o-vecchio-a-cesena/).
  The arch rise and stonework are approximations. Fontana Masini has a custom low-poly model
  aligned to OSM way `354608075`. Its
  three steps, stone basin, corner tritons and two stacked bowls follow the published descriptions
  from [Romagna Tourism](https://romagnatourism.it/en/monuments/piazza-del-popolo-cesena) and
  [Il Romagnolo](https://ilromagnolo.info/rubriche/arte/fontana-masini-a-cesena/); no source mesh or
  images are used. Walkers and vehicles collide with the clipped outer step, not the surrounding
  paving. Sculptural details and heights are approximated, and the basin water is visual only.
- **Start**: the build puts the player on a clear sidewalk along Via Roversano, on the east
  approach to Ponte Vecchio. The nearest level civilian spot within 25 m always gets a Panda,
  whatever the seed. Police and station parking use Cesena's mapped Carabinieri headquarters (the Compagnia, POI
  806564311, which the map names as `spawns.police`: the game parked them by the first police POI,
  the Commissariato 1.9 km away, until the build named it) and railway station.
- **Checks**: `src/tools/__tests__/cesena.test.ts` checks landmarks, connected networks, the outdoor
  spawn, the guaranteed nearby car and deterministic simulation startup. It reads its buildings and
  road lines from the tile round the start, near Ponte Vecchio, and fails when it reads none, so its
  checks cannot pass on nothing. `cesena.map-test.ts`
  (`pnpm test:map`) reads Cesena whole (`wholeMap("cesena")`, the vectors joined from the tiles) and
  checks that every road has its line (2 vertices or more, a z per vertex), that the traffic graph
  reaches Cesena, Cesenatico and Mercato Saraceno, that every piece of the Savio is over 8 m and at
  most 120 m wide, the clearance under every road bridge, and the Secante and its slip roads: trunk
  and ramps, in the traffic graph but no Ape's lanes, off the walk graph and with no parked car by
  them. Run `pnpm check` after a build. Preview the map with
  `node src/tools/preview-map.ts 0.04 -10000,-24000,19000,10000 .research/cesena-preview.png --region cesena`.
  Repeat builds must have identical decompressed hashes, as for Lunigiana.

## Test regions

Test regions build the Lunigiana map in other shapes and sizes, to check the build where the shipped
map cannot: `region.ts` defines them beside the regions, and `node src/tools/build-map.ts --region
<key>` (or `pnpm map --region <key>`) writes them to `test-maps/<key>.bin`, its tiles and its
overview, gitignored; the game never loads them and nothing ships them. Each reads Lunigiana's
inputs on its origin and tree anchor (a tree stands where it does on the shipped map, with the same
id), its OSM every Lunigiana part's extract (`osmFiles`), and `fetch-osm` refuses its part
(`partToFetch`: no build would read the file) but one with OSM of its own
(`ownOsm`), whose own part's extract (`osmFile`) is what it reads; one with OSM and
terrain of its own reads its own inputs alone (`inputParts`, and no Regione Toscana land cover,
`ucsParts`), so it builds where no Lunigiana part reaches yet. `useDiskMap(builtMapUrl(region))`
(`src/sim/map/source.ts`, `src/tools/map-file.ts`) hands one to the sim in a process of its own;
`preview-map.ts` draws one with `--region <key>`.

A test region is retired when a part covers its window, and its checks move to the part's own
files. The Sarzana test region (`sarzana-town`, issue #12) went with Sarzana's part (issue #20), and
`sarzana.map-test.ts` checks Liguria's sources on the part's own files in its window. The Bagnone
ridge test region (`bagnone-ridge`, issue #10, round Monte Sillara) went with part `bagnone` (issue
#22), and `terrain-seams.map-test.ts` checks the terrain chain's seams and Monte Sillara's summit on
the shipped map's terrain ([Checks and tools](#checks-and-tools)). The coast test region
(`magra-coast`, issues #13 and #21) went with part `coast` (issue #21): its checks of issue #13 read
the shipped map's coast now, the nine tiles x −14000…−8000 by y −16000…−10000 (`COAST` in
`coast-map.ts`: `readMapWindow` joins them, the game's lookups read the tiles they ask for) and run
in `pnpm test:map`: `coast-sea.map-test.ts` and `coast-shore.map-test.ts`, and the render checks
`water-coast`, `terrain-coast` and `effects-coast` ([Checks and
tools](#checks-and-tools)). The terrain chain's own-terrain and own-OSM machinery (`ownTerrain`,
`ownOsm`: the mosaic fetch, `readDtm`) stays, with no region using it, for the next far test region.

- **`lunigiana-l`**: two rectangles of lucido in an L, x −2400…0 by y 0…3900 (Monzone, its station,
  the Carabinieri and the start, Gragnola's rail layout to lucido's north edge) and x 0…2400 by y
  0…1400 (Equi Terme and its station), 6 tiles; the notch, x 0…2400 by y 1400…3900 round Fazzano,
  Casciana and Codiponte, is real land, its two tiles unlisted, and the build reads no terrain
  there: the grid's tile pass works the 6 listed tiles alone, the catchments end at the notch's
  sides and the place leaves it out ([Pipeline](#pipeline), [Adding a part](map-parts.md#adding-a-part)).
  `pnpm maps` builds it after
  the two maps, and CI caches it with them (it reads their inputs and code, so it shares their key,
  and the reproducible job's hash covers it, its overview included). As a test region built from
  Lunigiana's inputs it reads every part's extract, Fosdinovo's too, but an address names only the
  road it stands by (`nameFromAddresses` in `addresses.ts`, [section 3](#3-features-featurests)), so
  the addresses past its edges name none of its roads.
  `src/tools/__tests__/l-region.map-test.ts` (`pnpm test:map`; without the build every check is
  skipped, saying how to build it, but in CI, which builds it, the file fails instead, so a broken
  `maps` script or cache path cannot pass with nothing checked) loads it and checks, through the
  game's own lookups:
  - the outline walls, walk and drive, run end to end along every edge of the L, and `wallsNear`
    answers them every 4 m along it, the notch's sides included (the cut keeps their walls in the
    listed tiles beside the notch: [Map files](#map-files));
  - every drivable road leaving it, the notch's two sides included, is crossed by a drive wall off
    the outline within 8 m of its end (the build's cap, 4 m in);
  - a flood on foot from the start, over 2 m cells, stops at the walk walls (`wallsNear`: walls and
    trunks) and never leaves the play area, while it reaches every edge; with the walls on the
    notch's west side left out of its lookups it gets out;
  - every graph node, spawn, POI and platform lies in the play area, and every building's centroid;
  - no road, water, rail or barrier line repeats a vertex in a row where the notch's sides cut it
    ([section 2](#2-projection-and-play-area-geometryts-play-areats));
  - no tree beyond the outline stands on a road, in a stream or in a building of lucido's map;
  - no wall lies wholly more than 5 m outside the play area: the walls stage blocks no cell whose
    centre lies outside it, so the notch's slopes and banks are walled by the outline alone;
  - its place is the one fitted over its listed tiles' nodes (`placeFrom` over `listedNodes`):
    over every node of the joined heightmap, whose notch holds 0, its floor would be 0 m.

  It reads the L's roads, platform areas and buildings joined from its tiles (`readWholeMap`).
  Beside it, `src/sim/map/__tests__/ground-l.map-test.ts` checks that the ground, surface and water
  lookups answer on the L as the whole map's broad phases did, over the notch too, where a lookup
  reads the vectors of the listed tiles round it, merged ([Map files](#map-files)), and
  `overview.map-test.ts` checks its overview ([The overview](#the-overview)); both skip without the
  build and fail in CI without it, as `l-region.map-test.ts` does.
- **`lunigiana-lucido`**: part lucido alone, x −2900…4900 by y −6100…3900, 30 tiles: the shipped
  map's first part on its own, which the 3x is checked against, as the shipped map is no longer
  lucido alone (issue #17; `x3-region.map-test.ts`, [Adding a part](map-parts.md#adding-a-part)). Its part is
  Lunigiana's own `lucido`, so `regionOfPart` gives Lunigiana for it and the part tools work on
  lucido as before. As a test region built from
  Lunigiana's inputs it reads every Lunigiana part's extract (`inputParts`), Fivizzano's and
  Fosdinovo's too, but an address votes only for its own OSM road way, within 100 m of it
  (`nameFromAddresses` in `addresses.ts`, [section 3](#3-features-featurests)), so the addresses
  past its edges name none of its roads. It is built by hand (`node src/tools/build-map.ts --region
  lunigiana-lucido`); CI never builds it.
- **`lunigiana-3x`**: lucido between two rectangles of terrain only as wide as it, x −10700…12700 by
  y −6100…3900, three times its built terrain and 78 tiles; a mask on lucido's rectangle keeps the
  play area lucido's. Past lucido its terrain is the DTM's tile files' where Lunigiana's grown box
  (#17, #18) filled them, and their edge drawn on elsewhere (`loadDtm`, `drawEdgesOn`): west of
  lucido all of it, as Fosdinovo's tiles reach x −11500, and east of it along lucido's side,
  x 4900…≈ 6050, whose tiles the grown box fills to their edges, and north of y ≈ 1950 to x 10650,
  the tile row Fivizzano shares. Where the tiles end the ground steps, by hundreds of metres east of
  lucido. Past lucido it has no roads or buildings, only the land cover that reaches there. It
  serves the build's memory and time and the cars round
  Monzone. It is built by hand after `lunigiana-lucido` (`node src/tools/build-map.ts --region
  lunigiana-3x`); CI never builds it.
- **`pontremoli-town`** (retired): 1.6 × 1.6 km round Pontremoli's town, x −20700…−19100 by y
  23100…24700, with buildings of its own and nothing else, so no map was built for it. It checked
  the DBT 1:2000's adapter (issue #11) before part `pontremoli` (issue #24) existed: the 2019 CTR
  maps 1% of the comune and none of the town, the DBT of 2010 all of it. Part `pontremoli` retired
  it, and its checks moved to `src/tools/__tests__/pontremoli.map-test.ts` (`pnpm test:map`), which
  reads the part's own inputs through the build's readers: Pontremoli's DBT as `fetch-rt
  pontremoli` writes it (the files of ISTAT code 045014 in `data/raw/rt/dbt2k`, read by `readDbt`
  clipped to the town's box, which stays the test's notion of "the town") and OSM's buildings from
  the part's whole extract (`data/raw/osm/pontremoli.osm.gz`). The test checks issue #11's targets
  and the ids:
  - at least 90% of OSM's building centroids in the town lie in a DBT building, outside its holes
    (OSM's outlines as `osmBuildings` builds them, `building=no` and `building=roof` none:
    `isBuilding`); OSM's outlines lie about 1 m west of the DBT's;
  - at least 90% of the units standing on the ground, by their centroid in the town, are 1.5–45 m
    tall (`un_vol_av`);
  - every building's id is its own, a safe integer, in Pontremoli's DBT slot (`SOURCES.dbt2k` ×
    2¹⁶ + `comune("045014")`, [section 3](#3-features-featurests));
  - the town holds a church, a bell tower, a tower, a school and a station by the DBT's own claims
    ([section 13](#13-building-types-building-evidencets-building-typests)).

  Without the files it fails at load, saying that `pnpm fetch-raw` restores them, as
  `terrain-seams.map-test.ts` does without the terrain: CI restores `data/raw` for the map tests
  ([Pinned inputs and CI](#pinned-inputs-and-ci)).

The [scale limits](standards/map.md#scale-limits), issue #3's engine scale check until
2026-12-11, held on the 3x, keep the build under 3 GB for a 3× region and under 0.3 s a tile more
than lucido alone. The grid (twice, carved and uncarved), the catchments' arrays, the walls'
blocked cells and the cut tiles still grow with the area ([Pipeline](#pipeline)); the overview's
long side is 4096 px whatever the map's size, so it costs nothing a tile.

- **Live vehicles round Monzone** (`x3-region.map-test.ts`, which runs `stand.ts` on lucido alone,
  `lunigiana-lucido`, and on the 3x, seeds 1–6, each in a process of its own, and is skipped without
  both builds): after the player stands 60 s at the start, the parked cars on either map are exactly
  those the dice (`carOn`, a hash of a spot's place and the seed) park on the spots within 300 m
  of the start, which stand where they do on lucido alone, beside the traffic and the Carabinieri's,
  within the 200 parked and 20 traffic `PARKED` and `TRAFFIC.max` allow: the same cars on the same
  spots in the same paint on both maps. So the count does not grow with the map. A spot is kept by
  the hash of its own place and those near it, a share of the candidates (`KERB_SHARE` in
  `spawns.ts`, [section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)), never cut
  from a count of the whole map's candidates, so a grown box drops at most a spot by a building it
  drops across the edge, and `x3-region.map-test.ts` checks that every spot the 3x keeps is
  lucido's and every other it leaves lies within 50 m of the edge.
  `src/sim/__tests__/parked-far.long-test.ts` (`pnpm test:long`) gives Lunigiana three times its
  spots, copies 30 and 60 km east after its own: the cars round the start are still the dice's on
  its own spots; `parked-place.test.ts` lists each spot twice, once with a spot dropped before it
  and once with all the others added before it, and both listings of a spot round the start hold the
  same car on seeds 1–6.
- **What else moves**: in lucido's rectangle the 3x's terrain, its land cover more than 50 m in from
  the edge and the lamps, water beds and parked spots' levels it bakes are those of lucido alone
  (`lunigiana-lucido`) to the bit (`x3-region.map-test.ts`), but a node on lucido's edge, which may
  stand lower on the 3x: a carriageway's piece past the edge lies on the 3x's ground, which
  lucido's grid does not reach, and the carriageways' pass ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  issue #211) lowers the node for it (4 nodes of the west edge, 0.1–0.3 m); the place, the catchments, what
  lucido's edge cuts and the walkers' residents near it differ ([Adding a
  part](map-parts.md#adding-a-part)).
- **Lookups round the earlier parts** (`src/tools/__tests__/far-part.long-test.ts`, `pnpm
  test:long`): Lunigiana's global file grown by a synthetic part 10.2 km west and 6.3 km south of
  its box, with parked spots and bells of its own listed before the map's and a road after them (its
  farms would lie in its own tiles, which are not listed), against Lunigiana as built, read in a
  process of its own (`far-part-lookups.ts`): at 100 points round Monzone station the traffic and
  walk edges, the parked spots and the farms round each in order, the owls, the ambience and the
  seeds of the bells within 5 km are the same. Counting any of them from the box's corner, its
  items' lowest corner or their place in the list fails it.

The build's Lunigiana-only constants hold in a test region: the station and Carabinieri POIs may be
out of play (`regionPoi` in `spawns.ts`; a shipped map without them throws), and then no spots are
kept for them, no car park by the station gets spots (`parkedSpots`), `spawns.police` is left out
and the player starts as on Cesena, at the traffic node nearest the origin (`startNear`), each
checked in `spawns.test.ts`; Gragnola's layout swaps no node the play area leaves out
(`conflate.ts`, `conflate.test.ts`). The streams from beyond the map (`OFF_MAP` in
`off-map.ts`) come in only where a region's grid has an edge at their point, and the stone
cores are
Lunigiana's places: a test region's river flows are not calibrated (the L's Aulella carries its own
D8 area alone). The build keeps only the level crossings and platforms in play, so a play area that
leaves Gragnola, Monzone, the rail, stations or level crossings out still builds.

## Pipeline

The build runs in five phases, each a function whose intermediates go out of scope when it returns,
so its peak is one phase's working set plus what that phase hands on:

| Phase | Module | Sections | Let go when it returns |
|---|---|---|---|
| sources | `build-sources.ts` | 1–4, and the districts (12) | the OSM, the surveys |
| terrain | `build-terrain.ts`, `build-grid.ts` | 5–8, the rail bed and the ground under the decks | the DTM, the profiles, the catchments' grid |
| world | `build-world.ts` | 9–12 | the clearance indexes the spawns and the graph's dead ends are checked against |
| output | `build-output.ts`, `tile-map.ts`, `stamp-map.ts`, `tile-vectors.ts`, `bake-landings.ts`, `bake.ts` | the map put together, its land cover, the cut, the bake, the files | the sources, the terrain and the world, once the map is put together, before the cut |
| overview | `overview.ts`, `paint-raster.ts`, `png.ts` | the full map's picture, from the built map's vectors ([The overview](#the-overview)) | its pixels |

A phase that has gone out of scope is still garbage until V8 collects it, and with the heap's slow
growth that came after the next phase had begun to fill the resident set: `collect()` (`collect.ts`)
runs a full collection, V8's last-resort flavour, which also returns the pages it frees to the
system (after an ordinary one, a heap emptied of its objects still held them resident), at each
seam in `build-map.ts` (after the sources, the profiles, the terrain
and the world), in `build-world.ts` (after the walls, the trees and the verges), before the DTM's
cells are filled, after the tile pass and the catchments' flood, after each OSM file (`readOsms`),
between the catchments and `dropPerched`, and between the trees' scatter and their merge (build
standards: [docs/standards/map.md](standards/map.md)).

The DTM is the one input two phases read (the sources take the water's widths from it), so
`build-map.ts` hands it from one to the other in a function of its own (`sourcesAndProfiles`) that
returns with the terrain's profiles: a value a running function holds is never collected, and held
in the build's own function it stayed through the world phase and the cut. The terrain phase has two
steps (issue #19): `profileTerrain` does everything that reads
the DTM (the profiles, the lines, the water beyond the play area and the whole uncarved grid,
sampled by `uncarvedGrid` into a file), so the DTM goes before the tile pass and the catchments;
then `finishTerrain` does the tile pass from the uncarved grid, the paths' heights on the finished
grid, the catchments and the perched drop, in a function of its own too (`sourcesAndTerrain`), which
holds the profiles and the uncarved grid, in its file, through the catchments, which take it whole.
The DTM is the first thing read,
and `readSources` works out the report's terrain-source areas as it is, handing on the heights
alone, so the sources' codes (a byte a cell) go before the OSM extracts and the surveys fill the
heap; and the DTM holds its heights in decimetres in an `Int16Array`, read as `fround(dm / 10)`, bit
for bit the metres it held as a `Float32Array` before. `readTiles` reads the tile files into that
DTM one at a time (`assembleTiles` in `dtm-tiles.ts`), its box from the cells each file spans
(`tileGrid`), and a cell is held where its source is not NONE. Each row of the DTM holds only its
span, the cells from the
westernmost to the easternmost its tiles' files span in it (`spans`), and a cell past it reads the
span's nearest (`dtmHeight` clamps to it), which is the edge `drawEdgesOn` drew along the row when
the DTM was one mosaic over the box; a row holding no height reads the nearest that holds some
(`drawn`), as its copy did. `assembled` in `build-map.ts` puts the map together in a function of its
own too, so the sources, the finished terrain and the world go before the cut. The finished grid is
held in decimetres (`DmGrid`
in `terrain.ts`): the tile pass works each tile's window in metres, rounds it to 0.1 m and writes it
into an `Int16Array`, which the ground under the decks, the phases after the terrain and the cut
read as `dm / 10`, the metres it was rounded to, bit for bit, and which the global file's heightmap
is, with no copy (a node rounded to −0 reads +0, as the game reads it). The trees are held as
`Int32Array` triples, (x, y) on whole metres and the tree's size, its height and crown in
decimetres packed in one integer (`TreeList` in `trees.ts`, `treeSize` in `src/sim/map/kinds.ts`),
which the cut hands the tile file as they are, in a part for each tile as the
scatter makes them (`scatterTrees`), and are never merged (the cut sends each tile the trees of
every part that fall in it, `mergeTrees`, and the clearance's trunk index is a point index on each
part).

The output cuts the map into its tiles once ([Map files](#map-files)), one at a time, each packed
with an empty hash as soon as it is cut and held deflated at level 1 until the bake or the write
reads it: its nodes from
the grid (whole decimetres, an `Int16Array`), its land cover rasterised for its cells alone
(`coverBlocks` in `raster.ts`, with the whole raster's arithmetic, so no raster of the whole map is
ever made; the areas are sorted and boxed once, and a tile fills only those whose box comes within a
cell of it), and its walls and trees in the whole map's order (sorted by tile
once). The walls' blocked cells are worked out tile by tile too: the slope test and the 3 × 3
majority filter of a tile's cells read one cell past it, from the grid, into one byte a cell over
the whole map, a bit per kind (walk, shore, drive and the drive's shore), each kind traced as one
(the loops in the order of their lowest crossing, each simplified
and split as it is traced, so only the loop at hand is held); the walls are held in 4 MB chunks of
`Float64Array` (`FloatList`). The cut also places the vectors: each
road line, river, barrier, building and area goes, whole, into every listed tile one of its
segments' boxes (a building's or an area's outer ring's box) comes within `HALO` (32 m) of, the tile
indices clamped to the list as a lookup's are (`vectorMembers` in `tile-vectors.ts`; [Map
files](#map-files)). It throws where a road's carriageway or verge, or a river's bed, reaches past
the halo off its line, since a lookup at a point reads
that point's tile alone, and on a water piece of more than `WATER_VERTICES` (65,536) vertices, since
the rivers' sound keys a reach by its piece and vertex. The global file keeps the roads' attributes
and, for readers far from the player, copies of what the railway points at: each level crossing's
road line, each platform's rings and each station's building (`derived`).

The bakes are one registry, one entry per bake (`lanes`, `parked`, `floors`, `bells`,
`farms`, `lamps`, `mouths`). `BAKES` in `src/tools/bake-landings.ts` names where each lands, a path into the
global map (`["derived", "mouths"]`; the parked bake lands both the spots and the Carabinieri's
cars, `spawns.parked` and `spawns.carabinieri`) or the tiles (the water's floors on the water
pieces, the farms and the lamps each in the tile that holds it, `Tile.farms` and `Tile.lamps`: the
cut places them by their point, a farm by its building's centre, with `slotAt` in
`src/tools/placement.ts`), and what the provisional map holds there: an empty table, and the parked
spots as built with no level bits. `bake.ts` holds each one's run under the same name, and the types
fail a bake that lands or runs without the other. The landings live apart from the runs because the
runs load their owners, which decode `MAP`, and the cut must make the provisional map before
anything decodes it. `cut.global(bakes?)` writes the cut's own parts, then each landing in registry
order, its baked value or, missing, its empty one: first the top-level one (`lanes`), then
`derived`, the railway's copies first and then its landings (`bells`, `mouths`), which is the global
file's key order; a value written over a key keeps its place.

The bake (`bake` in `src/tools/bake.ts`) runs the game's own code on the map cut so far, which it
reads through a store that keeps 16 tiles decoded and drops the first one read past that, as a host
drops tiles. It is handed the whole map's roads, buildings and water (`cut.whole`), which the game
holds only near the player, for the tables that read them all: the farms (`bakeFarms`, given the
buildings as one layer with their indices), the lamps (`bakeLamps`, the roads), the water's floors
(`bedOf`, each piece) and the bells (`bellsOf` in `src/tools/bells.ts`: the tallest church or tower
of every district disc that has one, two discs of one name each ringing their own). The bakes whose
items each read the tiles round them work through the items in the order of their tiles (`byTile` in
`src/sim/map/kinds.ts`: south to north, then west to east), so the store holds the tiles a run of
them reads, where the items' own order read each tile many times over: the lanes (`bakeLanes`) by
their traffic edges' midpoints, every model fitted to an edge in turn, the parked spots
(`bakeParked`) by the spots, and the lamps (`placeLamps`) by the points tried along the lit roads,
each point's lamp worked out first and then placed road by road. Then each tile's file is made again
with its water's baked floors, its farms and its lamps (its line and its vectors' coordinates
written again before its dense layers, the farms' and the lamps' sections after them, `relineTile`),
the hash is taken over the global file and each tile, all unstamped, and each file is stamped (a
tile's JSON line rewritten with the hash), gzipped at level 9 and written, 8 at a time on libuv's 4
threads (`writeGzipped`): the same bytes as one at a time. Last, `build-map.ts` paints the overview
from the built map's vectors and writes it beside the tiles, after them, since writing the tiles
empties their directory first ([The overview](#the-overview)).

The terrain phase works out the vectors first: the water's surfaces, the road and rail profiles,
whose writes into the grid are recorded in order as claims, and the water capped under the decks.
Then `build-grid.ts` builds the grid one listed 2 km tile at a time (`gridTiles` in `grid-tiles.ts`,
the region's tiles, south to north then west to east): on the window of the tile's 501 × 501 nodes,
cut to the grid, it averages the LiDAR, carves the lakes, the river polygons and the sea, raises
the piers' areas and the breakwaters over them (`firstCarving`), carves the beds under the water as
first settled (none through what it raised), writes the claims in their order (never on the
water), carves the river polygons and the beds again under the capped water outside the road cores
and the raised nodes, reads the terrain under
the water samples whose cells are the tile's own (for the perched check, section 8), rounds to
0.1 m and lays the rail bed. A window keeps the whole grid's lattice (`Grid.span` in `terrain.ts`):
positions, index ranges and clamps are worked out as on the whole grid, so its nodes are the same
doubles. Each of those stages writes a node from that node alone (its own value, position and owner,
and the vectors), so a window needs no halo. The perched check reads the 4 nodes of one cell, all in
the tile that owns the cell, and the walls' slope test, which reads 3 nodes around a cell, reads the
grid the tiles put together. A node two tiles share is worked out in both, and the pass fails the
build if the two differ. Each tile's window is copied from the uncarved grid `uncarvedGrid`
sampled before the pass into a file, which the pass reads a window at a time, rather than averaged
from the LiDAR during it, and the catchments then take the grid whole and run on it, accumulating
their areas in its buffer; the passes over the windows reuse one buffer for each (`windowBuffer`).
Once
every tile is written, the terrain is brought under the at-grade roads' carriageways
(`carriageway-lid.ts`) and the ground under the decks is lowered (`deck-ground.ts`), on the whole
grid ([section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)):
a carriageway's triangle reads the nodes round it and where a deck stands clear of the ground is
read along it, both across the tiles' seams, so neither is a window's work. A water sample over a
cell the carriageways lowered reads its ground again after them, for the perched check.

A tile of the box the region's parts leave out (an L's notch, [Map files](#map-files)) is never
worked, so the build reads no terrain there and needs none there ([section
2](#2-projection-and-play-area-geometryts-play-areats)). A node only such tiles hold stays 0 in the
uncarved grid, as `joinTiles` leaves it in a map read whole, and the catchments take it for an
outlet (section 6); the place is fitted without it ([The global file](#the-global-file)). In the
finished grid it then takes the listed node the game reads there (`extendEdges`: the nearest one in
the listed tiles round its own, as `nodeAt` in `src/sim/map/tiles.ts` and the coarse grid's `readAt`
read it), so what reads the grid past the play area's inner edge reads the edge extended, as the
grid's clamp gives past the bounds: the walls' slope test and majority filter beside the notch, a
building's floor and a road's height there, and a water sample on the notch's side, whose cell is
the one past it. Left at 0, the cliff down to it blocked the leg's cells along the notch's west
side.

Pairings that would grow with the square of the region are indexed: the level crossings, the
water's mouths and the catchments' inflows by node id, the chains' growth order (section 7) by the
node ids already set, the road–rail and line–water crossings gated by their boxes, the OSM
buildings tested against the surveys' mapped areas through a grid of the areas' boxes, the kerbside
spots' 9 m spacing against the spots taken in the 9 m squares round them, and the parapets'
openings and the walls under the decks read from indexes of the roads' segments that come near a
bridge alone (`nearBoxes` in `geometry.ts`: the 64 m squares the bridges' boxes cover; an index of
every road, built three times, took the build over 4 GB resident). The indexes of segments
(`segIndex`) keep each segment's
ends and radius in a `Float64Array` and each bucket's segments in a chain of `Int32Array` entries,
and the walls under the decks read their fields from typed arrays a row of the lattice at a time
(`Field` in `deck-space.ts`), not from an object a segment, an array a bucket and a `Map` a node.
Each row of a field spans the columns within reach of the deck segments across it (`bandOf`), not
their boxes, which along a long diagonal deck grow with the square of its length.

### The build's memory

The build stays under 3 GB resident (`/usr/bin/time -l pnpm map`'s maximum resident set size), the
[scale limit](standards/map.md#scale-limits) every map change keeps. `pnpm map`
and `pnpm maps` run node with three settings, each for a reason measured on a build over the
check:

- `--heap-growing-percent=20`: V8 lets the JS heap grow up to fourfold past what a full collection
  left before the next, so the stages' short-lived indexes and fields took the resident set far past
  the live heap. `build-map.ts` sets it too (`setFlagsFromString`) for a build run as `node
  src/tools/build-map.ts`, though V8 may ignore a flag set once it has started.
- `MallocLargeCache=0`: on macOS with 32 GB of RAM or more, libmalloc keeps about the last 64 freed
  blocks of 1 MB or more resident (`MALLOC_LARGE (empty)` in `vmmap`), so a stage's resident memory
  at its end, and the peak, move with the GC's timing; with the cache off a freed block goes back at
  once and the resident set shows the live peak.
- `--max-semi-space-size=16`: V8's young generation, which otherwise grows past 100 MB, is held to
  about 34 MB.

To find where a peak comes from, sample the resident set every second through a build, read
`vmmap --summary` at a stage's end, and take a sampling heap profile that counts what was collected
(`HeapProfiler.startSampling` with `includeObjectsCollectedByMajorGC`): the gap between the live
heap and typed arrays and the resident set is freed blocks or heap growth, not data. Under memory
pressure from other work the system compresses the build's pages out of its resident set
(`vm_stat`'s compressions rise), so the peak memory footprint, which counts them, is the figure to
compare then. `Uint8Array.from` with a mapping function lists its source first, a JS array as long
as its source.

What still grows with the map's box: the uncarved grid, 8 bytes a node of `Float64Array`, which
waits in a file from the profiles' end, where it is sampled, and is whole in memory only for the
catchments; the catchments' flow bytes, a byte a node (the D8 direction and the inflow count in a nibble each, the flood marking its
nodes in the same bytes before they count, a table of the nodes a water burned for the owner, and
the flood's heap, seeded only from nodes outside the listed tiles that border a listed one); the
tile pass's listed nodes, a byte a node, which the catchments read as bits; the finished grid, 2
bytes a node, deflated while the catchments run; the walls' blocked cells, a
byte a cell, and their trace, a bit a crossing; and the buckets of the spawns' clearance indexes
over the walls' and the trees' box. The DTM grows with the tiles' rows' spans. What grows with the
data and peaks at the spawns: the trees, 12 and 4 bytes each with their ids, which woods grow most,
held in a part for each tile, and the clearance indexes over them and the walls. The spawns'
clearance indexes are packed `Int32` buckets (`staticSegs`) and one trunk point index the walk and
drive checks share (`staticPoints`), with no copy of the walls.

Four cuts keep the grid and water stages down, each byte-identical to the build without it:

- `uncarvedGrid` writes each listed tile's window to a temporary file as it samples it
  (`double-file.ts`), so the DTM goes before the uncarved grid is ever in memory; the tile pass
  reads its windows from the file and the catchments take it whole. The file is unlinked as soon as
  it is open: its descriptor keeps it, and the system frees the disk space when `close()` runs or
  the process ends, by a throw, Ctrl-C, `SIGTERM` or `SIGKILL`, so no build leaves a
  `gta-lunigiana-uncarved-<pid>.f64` in the OS's temporary directory.
- The catchments read the land the tiles hold as bits (`landBits`) and leave the nodes beside no
  listed node untouched, so those pages of the grid are never touched.
- The finished grid waits deflated (`packed-grid.ts`: delta and deflate level 1) while the
  catchments run.
- The tile pass's input (the claims, the slabs, the rail bed) is let go once the pass has read it
  (`takeTile`).

With them the peak stands at the sources' end (the features stage) and at the trees', so a part
that brings the build back near the check takes its next cut from the sources' end.

A plain JS array holds about 134 million entries, fewer than Lunigiana's grid has nodes, so
whatever reads the whole box's grid (the build, `terrain-seams.map-test.ts`)
holds it in typed arrays: a plain array throws `RangeError: Invalid array length`.

### 1. Sources (`osm.ts`, `ctr.ts`, `dbt.ts`, `nc5.ts`, `ctr-rail.ts`, `shp.ts`, `ucs.ts`, `crs.ts`)

- **OSM**: one extract a part, `data/raw/osm/<part>.osm.gz` (`osmFile`; Lunigiana's `lucido.osm.gz`,
  `fivizzano.osm.gz`, `fosdinovo.osm.gz`, `aulla.osm.gz` and `sarzana.osm.gz`, and Cesena's
  `cesena.osm.gz`), written by `pnpm fetch-osm <part>` (`--region cesena` for Cesena's one part;
  `src/tools/fetch-osm.ts`). It covers the ground of the region's listed tiles in its box that the
  parts before it leave to it (`partGround`): its own tiles, those no earlier part's are, cut to
  the box round it and the earlier parts, and the ground that box adds to the earlier parts' tiles,
  as rectangles of whole tiles (`tileRects`: a row's run of tiles, joined with the same columns'
  runs in the rows after
  it), never an unlisted tile (an L's notch). The trees cover every listed tile's ground in the box,
  beyond the play area too, and keep off OSM's roads, buildings, water and rail there ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts)): with the extracts over the parts'
  rectangles alone, some of that ground lay in none, and trees stood on the roads there (the SP10
  di Tenerano past lucido's west side among them). Lucido's ground is its rectangle, the box its
  pinned extract was fetched over; a later part's is its own tiles cut to the box and the strips
  its grown box adds to the earlier parts' tiles (Sarzana's box, grown west and south, added the
  south of Fosdinovo's and lucido's tiles of row −4 and the west of Aulla's tiles of column −12).
  Each rectangle plus 100 m is asked for in turn, not the box round them (an L's notch would come
  too), whole and split in four wherever the `/map` call answers HTTP 400 (over 50 000 nodes in a
  box), each quarter in turn, then every multipolygon relation with a land-use, natural, building,
  leisure or amenity tag fetched whole (`/relation/<id>/full`), because most of a forest's member
  ways lie outside the play area; each `route=train` relation with a local `railway=rail` member is
  fetched whole too, so its ordered tracks stay connected across the boxes. Elements are merged by id and written sorted: nodes, ways, then
  relations, each by numeric id. The build reads every part's extract of its region (`osmFiles`, in
  `PARTS` order) and merges them by id the same way (`readOsms`, `mergeOsm`): the earlier part's
  element wins where two hold one (neighbouring parts overlap by the margin at least, and one
  fetched on another day may differ), and each kind is ordered by numeric id, so the merge is what
  one fetch over every part would have written, and a region of one part reads exactly as its file
  does. A regex reader parses the XML into nodes, ways and relations, and assembles multipolygon
  rings from member ways (unclosed chains are dropped). It copies each tag's value out of the XML
  text: a match is a slice of the text, and one kept name held it all until the map was written. OSM
  gives the road network and its names, water, rail, land use, barriers, POIs and place names, and
  on the coast the coastline, the beaches, the piers and the breakwaters ([section
  3](#3-features-featurests)). For a test region with OSM of its own `pnpm fetch-osm` would write
  its whole extract (`ownOsm`, none today) ([Test regions](#test-regions)). The coast part's extract
  holds Lunigiana's coastline (`natural=coastline`, the land on each way's left, OSM's rule): one
  chain of ways from west of Punta Bianca past the Magra's mouth, which it closes across between the
  jetties' heads (ways 1379669802 and 1379669801), to the Tuscan beach past the part's east edge,
  and 2 islets, Scoglio Muginara (441983432) and Scoglio Corvaccino (441984060). Regione Liguria's
  own lines of the coast, both CC BY 4.0, are not used: its Linea di costa (Geoportale id 1904,
  `M1904:L6248`) and the P.T.A.M.C.'s line of the shore (below, `L7173`) stop at its sea border by
  the Parmignola, while OSM's runs on along the Tuscan beach, and the P.T.A.M.C.'s leaves out the
  harbour works (its metadata).
- **The surveys of the ground**: Regione Toscana's large-scale surveys, and Regione Liguria's NC5
  past Tuscany's border, give the buildings with their surveyed eave elevations, the road surfaces
  (Tuscany's with their street names), and the area each survey maps. Each source has an adapter
  that reads it into one record (`Survey` in `ctr.ts`, [section 3](#3-features-featurests)), so the
  rest of the build reads every source alike; all five are CC BY 4.0 and credited in the README,
  `index.html` and the release notes. `shp.ts` reads Tuscany's shapefiles (latin-1 tables, or the
  DBT's UTF-8, with the NULs some pad a number with dropped), and a part's manifest lists what
  `fetch-rt` downloads of each ([Adding a part](map-parts.md#adding-a-part)); `fetch-lig` writes the NC5's
  layers as JSON.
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
    buildings there ([Adding a part](map-parts.md#adding-a-part)). Minucciano's and Giuncugnano's map
    Fivizzano's play area mostly where no 2019 sheet does; the map drops a unit that shares half its
    area or more with a 2019 CTR unit, which comes first ([section 3](#3-features-featurests)). The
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
    median (10 of 15 within 1.5–45 m) and the buildings 5.00 m (25 of 26). An id's section is the
    1:5000 element of the feature's own reference (`classref`, `248082_1707522`: element 248082) and
    its local number the reference's serial and the polygon's place in the feature, the minor
    buildings' from 10⁹ ([section 3](#3-features-featurests)); `ogr_fid` and the server's key
    (`id1`, its feature id `L6871.<id1>`) are serials of the database's load. A building or a
    carriageway on two parts' boxes is in both their files and read once, by its reference
    (`subregid` for a carriageway); the mapped area, one feature that `fetch-lig` clips to each
    part's box, is read from every part's. A house at the border that copies a 2019 CTR unit outside
    the CTR's mapped area goes, as one copy of a building two sources map ([section
    3](#3-features-featurests)). The NC5 keeps some monuments in a layer of their own (`L6874`), not
    among its buildings: the Fortezza di Sarzanello is one, which OSM's footprint stands for
    ([section 3](#3-features-featurests)).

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
    replace that no 2009 ring holds lie within 10 m of a stub: [Known data
    limitations](#known-data-limitations)). The rest of `ML_l`, other man-made lines, is not read.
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
    semi-basements (08): open at ground level or under it ([section 3](#3-features-featurests)).
  - **The 2000 edition of the 22D sheets** (flown in May 2000): the 2009 edition of the same sheets
    is newer.
  - **The NC5's other layers**: its road elements (`L6864`, whose `el_str_fon` gives a surface, but
    as lines to be matched to the carriageways), its administrative roads' names (`L6939`, `L6940`:
    round Sarzana the A12, the SS1 and the SS62; no layer names a street, so the NC5's road surfaces
    stay unnamed and the build's name vote reads OSM's), its sidewalks (`L6859`, left out of the
    road surfaces as the CTR's leave them), its spot heights (`L6911`) and its other man-made
    structures (`L6872`: greenhouses, silos and cabins, which the DBT's buildings count and the
    NC5's leave out; not read yet, a follow-up: [Known data limitations](#known-data-limitations)).
- **The dated footprints** (`dated-footprints.ts`): Regione Toscana's "Sedime edificato periodizzato
  alle soglie CGT-GAI-OFC78-1988-1996", which say which buildings stood in 1954 ([section
  13](#13-building-types-building-evidencets-building-typests)). One shapefile holds all of Tuscany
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
- **CTR rail** (`ctr-rail.ts`): the same CTR's railway layers, in the 12 sheets the line crosses
  (23D01–03, 23D11, 23D15, 23D19, 23D27–30, 23D35, 23D36). The rail the map draws stands on these
  track centrelines, and the tracks only the CTR has come from them ([section
  4](#4-the-rail-on-the-ctr)).
  - `VLI` code `0117`: one centreline per track, switches not drawn (a diverging track ends
    beside the through track), none inside tunnels. `ctr-rail.ts` chains them into tracks: two ends
    within 1.0 m whose headings run on within 10° join, nearest first, at their midpoint (the
    Monzone siding's ends at the 23D35/23D36 edge lie 0.465 m apart). Three collinear gaps stay
    open: 3.5 m between the two parts of one 23D27 line at (−1355, 1436), 3.3 m between the two
    parts of 23D02's at (−2701, 4671), and 8.3 m under the road bridge at (2350, 982). The lines are
    cut out of the `AFE` tunnel polygons (the 23D30 line runs 52 m into the Ugliancaldo tunnel) and
    clipped to the play area. No 2019 sheet maps the line from y 3725 north of Gragnola
    to 23D03 by Gassano, nor from Gassano to 23D01 by Rometta ([section 4](#4-the-rail-on-the-ctr)).

    | Where | Tracks, m |
    |---|---|
    | Gragnola, y 2930–3380 (1 035 m) | the east through track (447 of a 2 486 m track from (−1355, 1438) to y 3725, where the sheets stop mapping), the west loop (404), the stub to the south beside the loop (184) |
    | Monzone, x −830 to −380 (887 m) | the line (610 of 1 888 m from the Aiola tunnel to the Terma tunnel), the siding west of the station (278) |
    | Equi Terme, x 1700–2100 (1 001 m) | the line (398 of 1 625 m from the Onda tunnel to the road bridge), the second track in two pieces (142 and 163, apart at x 1868–1901 in front of the building), two yard sidings (124, 174) |
    | Pieve San Lorenzo, x 4664–5391 (1 900 m) | the line (791, from the Ugliancaldo tunnel's east portal to the Galleria del Lupacino's west portal), five station and yard tracks (393, 245, 224, 99, 54) and the siding only the CTR has (94) |
    | Gassano, x −3322 to −2083 (1 172 m) | the line by Fivizzano-Gassano's station (278 and 649, the two parts of 23D02's one record), and 245 east of the 169 m tunnel |
    | Rometta, x −5300 to −5008 (300 m) | the line to the west edge |
    | open line (4 980 m) | the rest of the first three stations' tracks (2 038, 1 279 and 1 228 m), 52 m at y 1383–1434 north of the Terma tunnel, 182 m between the Aiola and Onda tunnels, 201 m from the road bridge to the Ugliancaldo tunnel |

  - `AFE` code `0140`, the ballast bed (codebook: "sede di trasporto su ferro"), by `Sede`: 060
    at grade (52 polygons in the 12 sheets, 50 of them in the play area), 063 on bridges (`Livello`
    102; 31, 30 of them in the play area; the track on them is a bridge, [section
    4](#4-the-rail-on-the-ctr)), 054 in tunnels (9, all in the play area), 061 at the level
    crossings (6, 5 in the play area).
  - `AGE` code `0141`, station platforms (codebook: "marciapiede di stazione ferroviaria"): 9, all
    in the play area, 2 each at Gragnola and Monzone, one at Equi Terme, 3 at Pieve San Lorenzo and
    one at Gassano. The map's platforms and walkways are cut from them ([section
    9](#9-the-railway-railwayts-platformsts-rail-clearts)).
  - `AGE` code `0122`, the level-crossing areas: 6, 5 of them in the play area, one on each road
    crossing (Via Riolo, Viale 20 Settembre, Via Castel dell'Aquila over both tracks, Via Nuova, and
    the old SS445 by Gassano, road 689527853). No platform reaches into one, and the build checks
    that each holds a level-crossing node and that no node near one lies outside it ([section
    4](#4-the-rail-on-the-ctr)).

  The build keeps the platforms and level-crossing areas whose centroid lies in the play area,
  whole, as it keeps buildings (`heldInPlay` in `play-area.ts`, OSM's platforms too): the rail and
  roads are cut at the outline, so a level crossing beyond it would hold no level-crossing node
  (the build threw) and a platform would stand by the stub of rail the outline leaves.

  The codebook ("Tavola dei contenuti … 1:2000, livello 4.2", November 2011) gives `0140` and
  `0141` in its text; its code table for `0117` and `0122` is in fonts that do not extract, so
  those two are read from the geometry (the `0117` lines follow OSM's rail within 0.7 m at the
  median; the `0122` polygons sit on OSM's level-crossing nodes).
- **LiDAR**: Regione Toscana's 1 m digital terrain model, in EPSG:3003 (Monte Mario / Gauss-Boaga
  west), in the order each part's manifest lists it, the parts in `PARTS` order. Lucido's
  (`data/parts/lucido.json`) lists the 2010 flight (lot 004) first, then the 2012 flight (lot 005)
  for the Carrara side of the ridge and Monte Sagro, which 2010 flew only in part, then the tiles
  for the cells of its tiles past its rectangle, which the box Fivizzano grew holds. Fivizzano's and
  Fosdinovo's list 2010's tiles alone, as no other lot (003 of 2011, 005, 010 of 2006) gives any
  of their cells first, each with the last tiles for the strip the next part's box adds to its
  tiles. Aulla's list the flood's flight first (issue #19: the flood of 25 October 2011 moved the
  Magra's and the Aulella's beds): lot 003 (2011, "CGR - AULLA (ALLUVIONE)", flown on 28 October
  2011), then lot 014 (2012, "TEGLIA, OSCA, MANGIOLA") and lot 004 (2010), the order `pick-lidar
  aulla --lots 003,014,004` kept them in; all three are Regione Toscana's, CC BY 4.0. The earlier
  parts' tiles of 2010 count first where they overlap (`pnpm coverage aulla`).
  `crs.ts` converts with the EPSG:1660 datum shift
  plus a residual of (−0.4, +0.5) m, fitted by matching the 2010 surface model to the 2019 CTR
  building outlines. The MATTM 2008 flight (lot 006) adds nothing here and is CC BY-SA, so it is not
  used.
- **Terrain beyond the LiDAR** (issue #10): the cells no flight covers are filled by a fallback
  chain (`fill-chain.ts`; the sources as `terrain-sources.ts` reads them). Each source in turn fills
  the 1 m cells still empty that it has data for and may fill, and is bent onto every source before
  it (below), in this order:
  1. Regione Toscana's 2021 surface model (`DSM_autocorrelazione_2021`, 1 m in EPSG:7791, CC BY
     4.0, image matching of the 2021 flight), the elements the manifest lists (`dsm2021`), on open
     ground alone: the UCS 2019 classes without canopy (211 arable land, 231 meadows, 321 pastures,
     322 heath, 331 sand and gravel, 332 bare rock, 333 sparse vegetation, from the same WFS answer
     as the land cover), less what stands on it or sinks into it (`clearCanopy`). Its height over
     the 10 m DTM is opened and closed by a 9 m square; a cell 0.7 m over its opening or under its
     closing is a tree, a shrub or a failure of the image matching (pits up to 25 m deep), and so is
     every cell within 2 m of one (a crown's edge); the ground left is opened by the same square, so
     no scrap or strip of it narrower than 9 m stays among the fill. The pastures in the Apennine
     woods carry scattered trees, UCS's 1:10 000 polygons take in the woods' edge, and before this
     filter the seams round them stood up to 15 m high. It runs twice (`PASSES`), the second time
     over the ground the first left: a wood the pasture's polygon takes in is wider than the square,
     so the first clears it by its rough crowns alone, and the smooth canopy along its edge, as high
     as the lowest of a square on the wood, stayed as ground, its flank 3–12 m over the clearing.
     Under Fivizzano's ridge, at (10196, 10796), the 10 m DTM bent onto such a flank stepped 1.86 m
     at the seam, 1.70 m more than the terrain round it; measured on the clearing beside it alone, the
     second pass takes it. A third would take ground: where the surface model's ground and the 10 m
     DTM part by more than 0.7 m across a square, the edge of what the pass before cleared stands
     over its opening too, and each pass eats a few metres more, where the second took the wood's
     edge. On bare
     rock the filter clears the rock's own relief too, and is meant to: there the model stands
     metres over the survey. Monte Sillara's
     summit, 1861 m on the maps and 1861.4 m on the 10 m DTM, tops out at 1863.8 m in the surface model; with
     the rock let off the canopy test it stood at 1866.2 m on the game's grid, more than 5 m too
     high, and the ridge's seams passed the terrain's own steps by 3.2 m.
     A cell the filter cannot measure, where no 10 m DTM has data (or the surface model none), is no
     ground either: past a province's 10 m DTM nothing tells the canopy from the ground. On Comano's
     ridge, by (1796, 20708), Massa-Carrara's DTM stops 38 m short of the regional border, and the
     beech wood's edge on the meadow past it, 6–10 m over the grass (`pnpm ortho
     1736,20648,1856,20768 rt_ofc.5k21.32bit --px 0.2` shows the wood and no rock), stood as ground
     until this rule: the 10 m DTM bent onto it stepped 3.33 m at the seam, 2.14 m more than the
     terrain round it. No earlier part's tile held such ground when the rule came in (#23), so
     fetching them again would change none of their cells.
  2. The 10 m DTM of each province the manifest lists (`dtm10`, in its order: Massa-Carrara's,
     `MS_dtm10x10_…_f691fc7f…`, and on Fivizzano then Lucca's, `LU_dtm10x10_…_da6bf64d…`, first used
     there for Minucciano and Sillano Giuncugnano), Regione Toscana's, derived from the CTR 1:10 000
     (CC BY 3.0 IT), whose data stop at about the province's border: on the Bagnone ridge
     Massa-Carrara's run 0.4 km² past the crest into Emilia (Monchio delle Corti, Corniglio), where
     it is taken before the DTM 5x5, and on Fosdinovo's part they run 0.04 km² into Castelnuovo
     Magra and 0.17 km² into Luni, where they are taken before Liguria's DTM. The canopy filter
     reads the 10 m DTMs together, the first with data at a cell.
  3. Regione Liguria's DTM ed. 2023 (Modello Digitale del Terreno, Geoportale id 2056, CC BY 4.0 in
     its ISO metadata), from the crops `fetch-lig` wrote for the part
     (`data/raw/lig/<part>/dtm/<i>_<j>.tif`: each 2 km tile the cells `fetch-rt` fills for the part
     meet and 10 m round it, `dtmTiles`, the WCS's native cells as one deflated GeoTIFF; `fetch-rt`
     reads those tiles' crops alone): 5 m cells of whole metres in EPSG:3003, interpolated in La
     Spezia's province from the NC5's own heights (not a LiDAR), clipped at Liguria's border (under
     1% of the Tuscan comuni beside it have data, the sea none). `ligRaster` pastes the crops onto
     the DTM's lattice and smooths the whole metres (`unround`): the smoothest surface (a membrane,
     each cell its neighbours' mean) within 0.5 m of each cell, by over-relaxed sweeps clamped to
     that band, in 64 bits (in 32 the stored heights' rounding kept cells over 1024 m moving for
     ever: a crop raised 1,500 m ran all 2,000 sweeps of `MAX_SWEEPS`, which `fetch-rt` reports
     reaching), sampled bilinearly in the crop's own EPSG:3003 (Liguria's transformer, on the IGM's
     grids, puts Sarzana 0.33 m from ours, a fifteenth of a cell). Rounded to whole metres, a plain
     that rises less than a metre a cell steps by a metre every few cells, which drew terraces across
     Sarzana's plain on the hillshade of the 2 m mosaic; a 5-cell binomial left them, and a blur wide
     enough to hide them would flatten the relief too. Where the LiDAR (2010, lot 004) meets it at
     Sarzana's town the two stand metres apart RMS, and the residual at the rim reaches about ±9 m.
     Its bend fades over 500 m (`LIG_FADE`, the
     filler's `fade`: the lattice pulls each node toward 0 by MU × (50 / 500)², so its membrane
     decays over that distance), as the NC5's eaves stand in the DTM's own frame: unfaded, the
     lattice carried the rim's residual on as a constant and lifted Liguria's ground a metre 4 km
     from the LiDAR, and the buildings' eaves stood that much lower over it. Faded, the terrain is
     Liguria's DTM kilometres from the LiDAR (`sarzana.map-test.ts` holds the town's terrain south
     of y −6000 to Liguria's DTM within 0.1 m at the median: [Checks and tools](#checks-and-tools)).
     It fills most of the ground in play past Tuscany's border, where no LiDAR or 10 m DTM measures.
  4. The sea (issue #13, `sea-fill.ts`), on a part whose own OSM extract holds a coastline
     (Lunigiana's coast part; Cesena's extract holds none): 0 m on the 1 m cells seaward of OSM's
     coastline (the build's `seaAreas` over the crop's local box, [section
     3](#3-features-featurests)), and on the cells still empty that it reaches from there through
     empty cells (8-connected steps) within `SEA_REACH`, 150 m. Liguria's DTM has no data over the
     sea, and it stops short of OSM's coastline by up to 60 m on the beaches and leaves the Magra's
     last 138 m between its jetties, which the coastline closes at their heads, empty as sea: the
     reach takes the widest of those. An empty pocket inland the sea does not reach stays empty and
     falls through to the next step (`sea-fill.test.ts`). Its bend fades over `SEA_FADE`, 50 m,
     one step of the bend's lattice, so the land's height at the shore falls to the sea's 0 within
     about that rather than lifting the sea round a cliff far out. It is the terrain's source code
     5 (`SOURCES` in `terrain-sources.ts`): appended, though it fills before Emilia-Romagna's DTM,
     so the codes 0–4 in the files written before keep their meaning. The build carves the sea's
     nodes again, to the sea floor ([section
     6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
  5. Past Tuscany, Regione Emilia-Romagna's DTM 5x5 (CC BY 4.0), its WCS's native 5 m grid in
     EPSG:7791 over the box round the cells left. Issue #10 named TINITALY 1.1 (INGV, 10 m, CC BY
     4.0) here; Emilia-Romagna's survey is finer, under the same licence and already fetched for
     Cesena, and PR #2 had found TINITALY's valley floors 16–37 m off, so TINITALY is not used. On
     Lunigiana it fills the cells of the tiles past the regional border with Emilia-Romagna, which
     the parts' masks leave out of play (by Cima Belfiore, on Fivizzano's tiles). Its WCS answers
     outside Emilia-Romagna too, with no no-data: 0 m over the sea, and over Liguria and Tuscany a
     smooth surface of its own, so a cell the sources before leave empty anywhere takes it, and the
     chain's error for a cell no source covers never fires there ([Known data
     limitations](#known-data-limitations)).

  The bend: the residual (better − filler) on the better cells within 2 m of what the filler
  filled is fitted by a membrane on a 50 m lattice (least squares on its bilinear, harmonic where no
  residual is, solved by conjugate gradients) and read bilinearly per cell: the residual's long
  waves, tens of metres across a big hole. What the lattice leaves at the cells beside the fill (the
  better source's relief finer than 50 m, which a 10 m DTM lacks) is carried 50 m in by a membrane
  on the 1 m cells (over-relaxed sweeps, held at that leftover beside the rim and at 0 past 50 m).
  Both cost a bounded amount per cell, so a hole fills in time linear in its cells, where the
  inverse-squared-distance spread before cost the cells times the rim; a 5 km hole leaves no step
  over 0.1 m at its rim (`fill-chain.long-test.ts`). Within 2 m, not only beside
  it: a pocket of surface model a cell or two off the LiDAR is bent onto it too, so the 10 m DTM
  between them finds them agreeing. Wider, the fit reads relief the hole does not share, and moves
  the fill metres off.
- **Land cover**: Regione Toscana's "Uso e copertura del suolo" 1:10 000, 2019 (UCS, CC BY 4.0,
  0.5 ha minimum unit), from its WFS. OSM maps the woods and the quarries well but only about a
  fifth of the Apuans' bare rock and half their pastures, so `ucs.ts` adds the open covers: quarries
  (UCS 131), natural pastures (321), heath and scrub (322), bare rock and cliffs (332) and sparse
  vegetation (333). It also adds the rivers' gravel ("spiagge, dune e sabbie", 331: inland, the bars
  of the beds, 64 polygons and 17.9 ha on the Aulella and the lower Lucido, where OSM draws the
  woods the 2011–2014 floods scoured; the 2023 orthophoto shows open gravel there) and the water
  bodies ("corpi d'acqua", 512), but not one OSM already draws ([section
  3](#3-features-featurests): the one in the bounds is OSM's lake by the Solco di Equi). And it adds
  the woods by type, the trees' species' first clue (`speciesAt` in `src/render/tree-species.ts`): broadleaf woods (311)
  as `forest`, conifer woods (312) as `conifer` and mixed woods (313) as `mixed`. Inside OSM's
  forest the conifer and mixed woods refine it, and elsewhere a UCS wood holds only ground no OSM
  area claims ([section 3](#3-features-featurests)): in lucido's box the UCS's 51.5 km² of broadleaf
  woods lie 48.2 km² in OSM's forest and 2.19 km² on ground OSM leaves bare (the 2023 orthophoto
  shows the woods round the sound tests' meadow on Monte dei Bianchi, (−329, 1078), where OSM maps
  none), its 0.45 km² of
  conifer woods (all at 800–1400 m, the plantations) and 0.74 km² of mixed ones (600–1200 m) 82% and
  94% in OSM's forest. OSM's own `leaf_type` tags one wood in the box, so it is not read. And it
  adds the olive groves (oliveti, 223) as `olive` and the vineyards (vigneti, 221) as `vineyard`,
  which OSM maps little on the hills: where the UCS draws hundreds of olive groves and vineyards,
  the OSM extracts hold a few orchards, none tagged with its trees, and a few vineyards. They draw
  over OSM's woods, its open covers, grassland, farmland and residential land, and under its
  farmyards, parks, squares and the like ([section 3](#3-features-featurests)), as the 2023
  orthophoto bears out where they overlap the woods, grassland and fields (22 olive and 23 vineyard
  patches checked by eye, the overlaps counted in patches of 0.1 ha or more): under OSM's farmland
  (11 ha) the olive groves are kept rows, under its grassland (10 ha) two thirds olives, and under
  its forest (115 ha) 28% kept olives, 26% olives the woods are taking back and 44% closed wood; the
  vineyards under its forest (9 ha) 44% vines and 33% wood, under its farmland (20 ha) 57% vines,
  and of 7 UCS vineyards no OSM area overlaps, about half the area is still worked, the rest gone
  back to grass, scrub or young wood since 2019. Past Tuscany's border, Regione Liguria's land use
  1:10 000, ed. 2025 (Uso del Suolo, Geoportale id 2660, CC BY 4.0; its woods surveyed again to
  2024, the rest of La Spezia's province of 2019) takes the same place: Corine's classes, to the
  fourth level (5121 natural basins, 2211 vineyards mixed with olives, 3111 holm oak and maquis), in
  EPSG:25832, read by their first three digits through the same `UCS_CODES`, so its broadleaf woods
  (3111–3115) are `forest` and its abandoned olive groves (2231) `olive`, but where the fourth names
  another kind (`kindOfCode`): its vines mixed with olives (2211) are olive groves, and its vines
  and other permanent crops left untended (2212) no kept class. `fetch-lig` writes the polygons of
  the kept classes (the query asks by the third digit, and `kindOfCode` drops a 2212) to
  `data/raw/lig/<part>/uds.json.gz` as `ucs.json.gz` holds Tuscany's (each polygon's `ID_RLIG`, its
  whole code, its rings on the decimetre), and `readUcs` reads each file by its `crs`, a polygon two
  parts' files hold once; in Sarzana's town's window (x −14400…−12800, y −8000…−3600)
  `sarzana.map-test.ts` checks the Magra plain's natural basins (5121) and quarries (131), and the
  hills' woods, olive groves (vines mixed with olives among them) and vineyards. In the lower Val di
  Magra its sand (331) is the coast's beaches, whose material Spiagge gives (below): a Liguria 331
  polygon that shares ground with a Spiagge polygon is dropped (`offBeaches` in `shore.ts`: the
  beach strip from Fiumaretta to Marinella, 31907, on Spiagge's sand, is one), and one on no beach
  stays a river's gravel. The Magra's bed is a river bed (5111, with its channel), which no kept
  class takes.
- **The trees' canopy**: Regione Toscana's 2021 surface model (`DSM_autocorrelazione_2021`, 1 m in
  EPSG:7791, CC BY 4.0, the terrain chain's first step above, so credited already) less the terrain
  the tiles' dtm files hold decides where trees stand ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts), [ADR
  0004](adr/0004-trees-from-canopy-height.md)). The 2021 flight covers every Tuscan tile and holds
  the woods grown since the LiDAR flew. `fetch-rt` pins it as the canopy, a file a tile (below); the
  manifest's `canopy` lists its elements. It holds roofs and anything else that stands, so a tree
  may stand on a roof no survey maps ([Known data limitations](#known-data-limitations)). Where it
  does not reach (Liguria's and Emilia-Romagna's ground in Lunigiana's tiles), the canopy's chain
  reads two more sources, each only for the pixels the sources before it leave: Regione Toscana's
  LiDAR surface models of 2010–12, and then CHMv2 (the entries below). Neither passes the canopy
  gate; the user chose both (2026-12-13), since each draws the trees outside the woods the flat
  canopy has none of. Cesena reads no source, and its pixels the flat canopy (the woods at one
  height, the olive groves at another); its maps will gain a canopy of their own later.
- **Tree cover, as a land cover class, not used**: ESA WorldCover 2021 (10 m, CC BY 4.0) draws the
  valley floors' open ground as tree. On a 730 × 420 m crop of Monzone's floor (local x −342…387, y
  60…477; LiDAR sheet 23d36, 2026-12-09) it calls 84.7% of the cells tree, where Regione Toscana's
  2021 surface model less the LiDAR terrain stands 3 m or more on 53.3% (roofs included), and only
  57.8% of its tree cells hold such a canopy: the meadows, the gardens, the road and the gravel the
  2023 orthophoto shows open.
  The LiDAR's own surface model (first return, beside each DTM tile, Regione Toscana's, CC BY 4.0)
  is not used for the trees where the 2021 surface model reaches: on that sheet the 2021 surface
  model's canopy is tree on 15.9% of the cells where 2010's was not, the woods grown since, and the
  2021 one covers the crests the LiDAR misses ([ADR 0004](adr/0004-trees-from-canopy-height.md)).
  Past the 2021 model it is the chain's next step (the entry below).
- **Canopy height where the 2021 model does not reach**: Regione Toscana's LiDAR surveys' surface
  models (first return), each listed beside its survey's terrain in the cartoteca's LiDAR index
  (`rt_cartoteca.lidar2k`'s `dsmname`, downloaded as `lidarDsmUrl` in `cartoteca.ts` says), are the
  chain's second step, each less its own survey's terrain: lots 004 (2010), 003 (2011) and 013
  (2012), at 1 m, whose GetFeatureInfo reads "Licenza Creative Commons Attribuzione 4.0". The
  flights reach past Toscana's border onto Liguria's and Emilia-Romagna's ground. Newer flights go
  first (`pick-canopy`, below). They fail the canopy gate (the entry below says how it is measured;
  `canopy-gate.ts --lot`): on 23d36, 23c04 and 25b07, 2010's lot 004 has a precision of 94.5, 83.3
  and 84.1% and a recall of 89.6, 75.1 and 76.3% on the whole sheet, and 79.3, 75.3 and 82.0% and
  67.1, 66.0 and 71.1% outside the woods; 2011's lot 003 on 23c04 86.1 and 76.0% whole and 79.1 and
  65.2% outside; and 2012's lot 013 on the part of 25b07 it flew 88.8 and 72.4%, 86.4 and 69.3%
  (2026-12-13). Part of what they miss is the woods grown since they flew (the entry above). Outside
  the woods they find 65 to 71% of the trees to CHMv2's 44 to 49%, more precisely, so the user chose
  them before CHMv2 (2026-12-13).
- **The Ministry of the Environment's LiDAR, not used**: its lots 006 (2008, at 1 or 2 m) and 007
  (2010, at 1 m) in the same index, whose GetFeatureInfo reads "Per i dati di proprieta' del MATTM
  la licenza e': … Licenza Creative Commons Attribuzione Condividi allo stesso modo 3.0 Italia", and
  whose archives' `licenza_dati_Lidar.pdf` reads "Il dataset è rilasciato con licenza CC BY-SA 3.0
  Italia" (2026-12-13). On 23c04 lot 006 has a precision of 82.3% and a recall of 70.9% on the whole
  sheet and 71.5 and 61.2% outside the woods, and on the part of 25b07 it flew 85.9 and 75.2%, 81.8
  and 70.3% (2026-12-13). After Regione Toscana's sheets it would fill canopy pixels on the coast's
  tiles and one of the Cisa's, which CHMv2 fills instead. Its share-alike would bind the trees built
  from those pixels, and so the map, which is a derived database of OpenStreetMap under the ODbL, a
  licence CC BY-SA 3.0 cannot join; the user chose to leave it out (2026-12-14), after choosing it
  the day before.
- **Canopy height where Regione Toscana's LiDAR did not fly**: Meta and WRI's CHMv2 (Version 2 High
  Resolution Canopy Height Maps, 2026, from satellite images by machine learning; about 1.2 m in
  EPSG:3857, in zoom-10 tiles on AWS's open data registry, `dataforgood-fb-forestsv2`, whose record
  reads `License: https://creativecommons.org/licenses/by/4.0/` and asks for the citation "Meta and
  World Resources Institude (WRI) - 2026. Version 2 High Resolution Canopy Height Maps (CHMv2).
  Source imagery for CHM © 2016 Vantor. Accessed DAY MONTH YEAR.") is the only canopy model found
  over Liguria and Emilia-Romagna, and the chain's last step: it fills the pixels no LiDAR sheet
  measures, its height itself (`chm.ts`, the tallest of the nearest pixels at each 2 m pixel's four
  points 0.5 m in from its corners). It fails the canopy gate ([Checks and
  tools](#checks-and-tools)), which a source passes when, on three Tuscan LiDAR sheets each with a
  valley floor (23d36 round Monzone, 23c04 round Aulla, 25b07 round Pontremoli), on the whole sheet
  and on its ground outside the woods, at least 85% of its tree pixels (3 m or more) are tree in
  Regione Toscana's 2021 canopy, and at least 85% of that canopy's tree pixels are tree in it;
  outside the woods is where a source adds what the flat canopy lacks. On the whole sheets 93.3,
  86.8 and 80.7% of CHMv2's tree pixels are tree in the 2021 canopy, which it finds 87.4, 70.3 and
  63.0% of; outside the woods 68.2, 74.9 and 73.3%, and it finds 46.4, 44.2 and 48.7% (2026-12-13).
  So outside the woods it draws about half the trees, and about a quarter of those it draws stand
  where the 2021 canopy has none. The flat canopy finds none of them, so the user chose CHMv2 over
  it (2026-12-13).
- **Emilia-Romagna's LiDAR 2023–24 surface model, not published**: Regione Emilia-Romagna's
  geoportal indexes the 2023–24 survey's products (the DTM, the first- and last-pulse surface models
  and the classified point clouds) in its record `Quadro di unione RER2023-24 - Prodotti LiDAR`,
  whose `license_type` reads "CC BY 4.0 (Creative Commons - Attribuzione)" and whose
  `download_type` "No download"; its altimetry catalogue publishes the survey's DTM
  (`DTM 0,5x0,5m - RER 2023-24`, CC BY 4.0) and no surface model (2026-12-13). Lunigiana's
  ground past the Apennine ridge reads CHMv2 (above); Cesena's keeps the flat canopy.
- **Liguria's beaches**: Regione Liguria's Spiagge (Geoportale id 1219, 2022, CC BY 4.0 in its ISO
  metadata; its coast information system's, drawn with the Università di Genova's Dip.Ter.Is.),
  photo-interpreted on AGEA's 2022 orthophoto, on WFS `M1219`, layer `L3118`, in EPSG:25832: each
  polygon's physical character (`cod_caratt_fis`), 102 sand (spiaggia sabbiosa), 103 pebbles
  (spiaggia ciottolosa), 104 rocky shore (battigia rocciosa), 106 fill (terrapieno: promenades,
  boatyards), 301 and 302 a river's course. OSM tags a third of the coast's `natural=beach` with a
  `surface`, and it maps a beach on few of the coves and, of the rocky shore under Montemarcello and
  Punta Bianca, only a small piece by Punta Bianca's tip (way 176721000), so Spiagge gives the
  beaches' material and the shore OSM leaves out ([section 3](#3-features-featurests)).
- **The sea floor**: Regione Liguria's P.T.A.M.C. - C01 Batimetrie (the Piano di Tutela
  dell'Ambiente Marino e Costiero's, Geoportale id 2112, 2023, CC BY 4.0 in its ISO metadata), its
  isobaths ("Isobatimetriche di dettaglio", WFS `M2112`, layer `L7174`, EPSG:25832): a line every
  metre of depth, each its `VALUE` (m, negative under the sea) and a unique `ID1`, from the
  multibeam surveys of 2010–2019 (a 1 m model of the floor from 1.5 to 30 m deep; its ambiti
  16–18 approved by D.C.R. n. 2 of 21/02/2023). It stops at Liguria's sea
  border by the Parmignola, so the Tuscan sea past it takes the shoreface profile ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). The build reads its lines
  of 50 m or more (`SHORT` in `sea-floor.ts`).
- **EMODnet, for constants only**: issue #13's reading of EMODnet's depth samples off Marinella, 13
  m at 2.2 km and 17 m at 7.8 km from the shore line, ends the shoreface profile past the survey's
  deepest lines; no EMODnet data is fetched or shipped, so it is not credited. Its nearer samples
  are not used: 1 m at 450 m and 8 m at 1.1 km, where the survey reads 6.4 and 9.7 m.
- **Forest inventory, for constants only**: Regione Toscana's Inventario Forestale (IFT, WFS
  `ms:rt_ucs.idift.rt.all` on `map=wmsucs`, 400 m cells with each sample point's species
  `SPECFOR_1`, `QUOTA` and `ESPOSIZ`) has no licence record (its capabilities say only
  "AccessConstraints none"), so none of it is shipped. Issue #14 tabled its beech shares by band
  over the 14 Lunigiana comuni, which `BEECH` in `src/render/tree-species.ts` follows and
  `trees.map-test.ts` checks; its forest points round Fivizzano, Casola and
  Comano (lon 10.0–10.3, lat 44.1–44.35) gave the oaks' shares of the broadleaf on south and north
  faces by band (`OAKS`; the Massa-Carrara points alone give the same below 400 m to 0.1 point) and
  the conifers' at 800–1400 m and elsewhere (`CONIFERS`). A logistic fit to its forest points
  (maximum likelihood, flat ones out) puts the beech's belt at 1115 ± 15 m, 96 ± 6 m wide and 58 ±
  21 m lower on north faces over the 2,141 in Massa-Carrara, and 1134, 87 and 52 m over all 2,833.
  Issue #144 took its points' species, heights and aspects to find the woods whose colours it
  measured on the 2023 orthophoto: the chestnut, oak and conifer woods round each point
  (`PALETTE.conifer` in `src/render/palette.ts`, `OAK` in `src/render/trees.ts`). Issue #147 took
  the share of poplars and willows among its points within 18.5 m of a stream 4 m wide or more
  (`RIPARIAN` in `src/render/tree-species.ts`: 269 points on the map's woods, 126 off them, each
  point's species weighted by its cover) and measured the two kinds' colours round its points
  (`PALETTE.poplar` and `willow`).
- **Liguria's forest types, for constants only**: Regione Liguria's Tipi Forestali (ed. 2025,
  1:10000, WFS `M2661` layer `L10450`; ed. 2010, 1:25000, `M1363` layer `L3522`; both CC BY 4.0 in
  their metadata) gave the riparian woods' distances from the banks that `RIPARIAN`'s reach is
  checked against; none of it is fetched by the build or shipped. As a species source in its own
  right it waits on issue #213.
- **Italy's forest inventory, for constants only**: INFC2015 (Arma dei Carabinieri CUFA and CREA
  Foreste e Legno; Tab. 1.1.1, 1.3.1, 2.1.1 and 2.2.1 for Toscana) gives the snags' share of the
  woods' trees, the standing dead's stem volume over the living's in the tall-tree forest (11.7 of
  162.0 m³/ha, 7.2%; by count 13.8%, most of them thin, suppressed stems): a fact only, no table
  reproduced (`SNAGS` in `src/render/tree-species.ts`).
- **The Aulella's catchment**: one published figure, the 208 km² ARPAL's Annali Idrologici 2017
  (part II) give the Soliera gauge, taken as a fact: the rivers' discharge per km² is fitted to the
  gauge's flows over it ([water.md](water.md#sources)); no ARPAL data is shipped. The map's
  catchments are the DTMs' own: the gauge's delineation is 3.6% larger than the basin a D8 on
  Massa-Carrara's 10 m DTM gives above Soliera (200.73 km²), and the map's reads 199.9 there
  ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The Magra's tributaries' basins**: the Autorità di bacino del Fiume Magra's Piano stralcio
  "Assetto idrogeologico", Relazione generale (modified by D.C.I. n. 3 of 29/06/2016, p. 27, on
  appenninosettentrionale.it), gives the Aulella 317.6 km², the Taverone 87.2, the Verde 68, the
  Bagnone 59 and the Gordana 50, and the whole basin 1,698.5: checks of the map's catchments against
  a published figure, never data ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).

- **Verification only, never data**: the AGEA 2022 orthophoto (Regione Toscana's OFC WMS, "©
  AGEA, licenza d'uso concessa a Regione Toscana"; Regione Liguria's copy, Geoportale id 2555, WMS
  `M2555` layer `L10401`, 0.20 m, names AGEA its owner and no licence, only "Nessuna condizione
  applicabile", so it is looked at, never traced), read by eye to settle Gragnola's track layout
  ([section 4](#4-the-rail-on-the-ctr)); Regione Liguria's 2019 one (id 2248) names no licence
  either, and the coast's colours come from neither: the sand's, the sea's and the foam's are
  measured on Regione Toscana's own 2023 and 2024/25 flights (`rt_ofc.5k23`, `rt_ofc.5k24`, CC BY
  4.0), which reach 300 m into Liguria at Marinella, as the woods' are on the 2021 and 2023 ones
  (`PALETTE` in `src/render/palette.ts`, the oak's tint `OAK` in `src/render/trees.ts`); RFI's
  station pages (rfi.it/it/stazioni: Gragnola, Monzone-Monte dei Bianchi-Isolano, Equi Terme), read
  for the tracks in use and that no platform on the line is raised to 55 cm (the platforms' height,
  [section 9](#9-the-railway-railwayts-platformsts-rail-clearts)).

`pnpm fetch-rt <part>` (`src/tools/fetch-rt.ts`) downloads the surveys (the CTR sheets of 2019 and
2009, the CTR 1:10 000 sections, the DBT's comuni), the dated footprints, the LiDAR tiles, the
terrain chain's sources and the land cover. What it downloads is listed in the part's manifest,
`data/parts/<part>.json` (`manifest.ts`: `ctr`, `ctr2009`, `ctr10k`, `dbt2k`, `sedimi`, `lidar`,
`dtm10`, `dsm2021`, `canopy`, `canopyLidar`); a cell of the mosaic keeps the first tile's value,
every Lunigiana part's manifest in `PARTS` order and each in its own, so the order of the `lidar` lists is the priority, and
Emilia-Romagna's DTM is asked for only when cells are left past the Tuscan sources. It copies the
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
no such field). Of a comune's DBT it pins the six layers to `rt/dbt2k/<ISTAT>_<layer>`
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
extracted again. For a part whose manifest says `sedimi`, it cuts the dated footprints to the
records whose box meets the part's EPSG:3003 box + 10 m, on whole metres outwards, in
`rt/sedimi/<part>`; the build reads a record two parts hold once, by its `pk_uid`. CI never runs
`fetch-rt`, so it needs neither `unzip` nor `bsdtar`. It mosaics the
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
CI](#pinned-inputs-and-ci)), so it keeps its pinned bytes when the chain's sources change. The build
reads the region's listed tiles' files (`loadDtm`), and throws, naming the tile, when one is missing
or leaves a cell empty that the region's box needs: a part grew the box, and the fetch of the part
that tile belongs to has not run since. A test region builds on the files there are instead, a cell
none holds drawn on from the edge (`drawEdgesOn`; `dtm.test.ts` checks both). It holds the mosaic in
1 m cells of float decimetres, so a LiDAR cell keeps its whole decimetre and a 2 m mean of four
LiDAR cells is what it was before the chain. A test region with terrain of its own writes one mosaic
over its rectangles plus 32 m instead: `dtm.bin` (the heights, int16 decimetres, each row
delta-coded, deflated), `dtm-src.bin` (each cell's source, deflated) and `dtm.json` (the cells and
the sources' names). With `--region <key>` for a test region with terrain of its own (`ownTerrain`:
none today, [Test regions](#test-regions)) it writes that region's terrain alone from its manifest
into `data/raw/rt/<key>/`; it refuses a test region with nothing of its own (`fetch-rt.test.ts`),
and a stage for one with terrain of its own. Its resident memory grows with the LiDAR's text grids
it mosaics, well past the build's 3 GB, which binds the build alone. It writes the kept land-cover
polygons, in EPSG:3003 to the decimetre, to `data/raw/rt/ucs/<part>.json.gz` (`crs.ts` has the
inverse transform), over the part's terrain, keeping by id the polygons the file already holds, so a
later fetch only adds; the WFS box is padded by 500 m, because the server's box filter sometimes
drops features near its edge. `pnpm fetch-rt ctr` fetches the surveys alone, leaving the LiDAR and
the land cover, which comes from a live service and would move the map, as they are; `pnpm fetch-rt
ucs` fetches the land cover alone, keeping every pinned polygon by id, so a class newly kept only
adds its polygons; `pnpm fetch-rt <part> sedimi` fetches the dated footprints alone. A file whose
unpacked bytes equal the new ones is not rewritten, so another zlib
never churns a pinned file, and a cached `.zip`'s folder that lacks a file the archive lists is
extracted again, the archive downloaded again if it went too (`fetchZip` in `rt-cache.ts`): macOS
purges the temporary directory's files one by one and keeps its folders, and a 10 m DTM's folder
kept its licence and lost its grid, which `fetch-rt` then did not find. Requests name only the
project in their `User-Agent`.

`fetch-rt <part>` also pins the part's canopy (`canopy.ts`, `fetch-canopy.ts`), which the tree
scatter reads: one file a 2 km map tile of Lunigiana's frame, `data/raw/rt/canopy/<i>_<j>.bin`,
the deflate of 1000 × 1000 bytes, row 0 south, each row west to east, each byte a 2 m pixel at
tile-local metres (2c, 2r). A tile's corners lie on even metres, so its pixels are those of any
lattice anchored on even metres, and every region's anchor is one. A byte is the height in half
metres, rounded down so no pixel stands taller than measured, 0 to 254 (127 m); 255 means no source
measured the pixel, and the build fills it from the flat canopy. The canopy's chain
(`canopy-sources.ts`, the sources in [section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)) fills a pixel from the first of
its steps that measures it:

1. Regione Toscana's 2021 surface model, each point the model's nearest 1 m cell less the terrain
   the tile's dtm file holds there (bilinear between its 2 m cells). The manifest's `canopy` lists
   the model's elements whose footprint meets any cell the part's tiles need (`pick-lidar`, [Adding
   a part](map-parts.md#adding-a-part)).
2. Regione Toscana's LiDAR surface models of 2010–12, each point the nearest 1 m cell of the first
   sheet in the manifest's `canopyLidar` that holds both its surface and its own survey's terrain
   there, the one less the other. `pnpm pick-canopy <part> --write` (`pick-canopy.ts`,
   `canopy-picks.ts`) writes `canopyLidar` once the first step has run: of Regione Toscana's sheets
   in the cartoteca's LiDAR index that offer both models (MATTM's lots 006 and 007 never, as
   [section 1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts) says), newer flights
   first, then by lot and sheet, it keeps each whose footprint holds a pixel the files lack that no
   sheet before it holds, its archives named by a GetFeatureInfo inside its footprint, its owner
   there checked to be Regione Toscana. It writes the picks first and keeps after them the sheets
   the manifest listed, so the list only grows; with no pixel lacking it leaves the manifest as it
   is.
3. CHMv2's height itself (`chm.ts`), which holds every pixel of Lunigiana's frame, the sea's at 0.

A pixel's height is the highest of the step's heights at its four points 0.5 m in from its corners;
under 1 m, or a pit (the 2021 model's image matching leaves pits), is 0, since a pit and the grass
are not canopy. A point with no surface or no terrain counts for nothing, and a pixel none of whose
points count is left to the next step, or stays 255 past the last. The places in each source's frame
(the 2021 model's EPSG:7791, the LiDAR's EPSG:3003, CHMv2's Web Mercator) come from exact transforms
of local metres on a lattice every 50 m, bilinear between, as the map's points are placed
(`dtm.ts`). The fetch fills only the pixels of the part's tiles (each square cut to the region's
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
terrain of its own has none). The build throws, naming the file, when a tile of any Lunigiana part
has none, and `canopy.map-test.ts` checks that no tile of Lunigiana's parts lacks a pixel of its
square; a tile no part lists reads none, and so the flat canopy, as Cesena's does (`canopyOf`).

`pnpm fetch-lig <part>` (`src/tools/fetch-lig.ts`, the services in `liguria.ts`) downloads Regione
Liguria's sources over a part's rectangles from the Geoportale's GeoServer into
`data/raw/lig/<part>/` (`ligDir` in `region.ts`): the NC5's four layers, the DTM's crops, the land
use, the beaches (`spiagge.json.gz`: the polygons whose bounding boxes meet the part's box, in the
land use's shape, each its `ogr_fid`, its physical character's code and its rings on decimetres,
no other attribute, as the build reads none) and the sea floor's isobaths (`isobaths.json.gz`:
the lines whose bounding boxes meet the part's box grown by 1,500 m, `REACH` in `sea-floor.ts`,
so a node by the part's edge reads the contours round it as a bigger region's would, each its
`ID1`, its depth in metres under the sea and its points on decimetres; empty inland, as every
part's fetch writes one), above. Its conversions are `liguria.ts`'s (`nc5File`, `clippedRings`,
`udsPolygons`, `spiaggePolygons`, `isobathLines`), and its
files go through `writeRaw` in `raw-lock.ts`, as `fetch-rt`'s do. The WFS's box filter matches a feature's bounding box (a superset of the features that
meet the box), a page holds at most 5,000 features whatever count is asked, and a page asked without
a `startIndex` comes back unsorted, in an order that changes from call to call: so `fetchWfs` asks
the count first (`resultType=hits`), then each page from its `startIndex`, sorted by a unique field
(`ogr_fid`, the land use's `ID_RLIG` or the isobaths' `ID1`), and refuses unless the pages hold
that many features, each
once, in order. The box is the part's EPSG:25832 box, on whole metres outward; the land use's is a
CQL filter with the kept classes (`COD_USO LIKE '131%' OR …`), as the server takes a `bbox` or a
filter, not both, and its sea, one polygon of 1,071 km² and 1.4 MB, would come with every box on the
coast. Each feature's attributes are written as served (codes, their labels, ids and dates: no field
names a person) and its coordinates on whole centimetres, without the answer's `timeStamp` and page
links, which change on every call, so two runs write the same bytes. The DTM's crops are WCS 2.0.1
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
outside Emilia-Romagna (step 5 above). A tile wholly beyond
the coverage (the server's 404 "Empty intersection after subsetting", `beyondCoverage`) or without a
cell of data is left out, any other error stops the run, and a crop an earlier run wrote that this
one does not (the part shrank) is deleted with its lock entry (`staleCrops`, `dropRaw`; a dotfile
such as Finder's `.DS_Store` is no input and stays). `fetch-rt` reads the crops of those tiles as
its chain's third step, so `fetch-lig` runs first. Two runs over the same part write the same
files. Aulla's folder, fetched before the coast's isobaths (#13), holds no `isobaths.json.gz`.

### 2. Projection and play area (`geometry.ts`, `play-area.ts`)

The map is projected onto a plane, and everything in it is clipped either to the play area, the
union of the region's parts, or to the built terrain, the box round them.

Equirectangular around the region's origin (lat 44.16175, lon 10.13; `LUNIGIANA_ORIGIN` in
`src/tools/region.ts`, written into the map file as `MAP.origin`, which the sky reads through
`place()`), with `M_PER_DEG` = 111115.37 m per degree of latitude and 79987.94 m per degree of
longitude. x = east, y = north, in metres, rounded to 0.1 m. Lunigiana's play area is eleven parts
(`PARTS` in `region.ts`, for `fetch-rt` and the part tools: [Adding a part](map-parts.md#adding-a-part)):

- **`lucido`**, the rectangle x −2900…4900 m, y −6100…3900 m (7.8 × 10 km; lat 44.1069–44.1968, lon
  10.0937–10.1913): the whole catchment of the Lucido, ridge to ridge, from its mouth in the Aulella
  below Gragnola up both branches. Up the Vinca branch: the SP59, Vinca and its valley to Foce di
  Vinca, the Garnerone and Foce di Giovo, with Monte Sagro, Monte Borla and their quarries on the
  ridge. Up the Equi branch: Equi Terme, the Solco di Equi and its quarries, Pizzo d'Uccello and
  Ugliancaldo. West of the Lucido: Tenerano and the SP10, Viano, Pieve di Viano, Colognola,
  Campiglione and Vezzanello; Monzone, Aiola, Codiponte and Casciana in the middle. Being a
  rectangle, it also takes in some of the Aulella side (Argigliano), the Bardine side and the
  Carrara side of the ridge (Campocecina).
- **`fivizzano`** ("Fivizzano, Casola and the upper Aulella", issue #17), north and east of it
  (lat 44.1537–44.2787, lon 10.0637–10.2625): issue #17's L, the rectangle x −5300…10100,
  y 3900…13000 (15.4 × 9.1 km: the Aulella from Soliera, where it leaves the play area at x −5300,
  up past Casola in Lunigiana to its heads; the Rosaro with Fivizzano, Gassano, Moncigoli and
  Verrucola, and the SS63 up to Passo del Romito; Mommio, Cima Belfiore and Monte Tondo on the
  Apennine ridge) and its leg x 4900…5700, y −900…3900 along lucido's east side (Pieve San Lorenzo
  in Minucciano, the station and the rail to the Galleria del Lupacino), and two rectangles of
  Lucca's land the footprint critic added ([Footprint](standards/map.md#new-map-part-or-biome)) so
  that no permanent edge cuts a village, the user's choice: x 5700…6700, y 2900…3900, so Pieve San
  Lorenzo, Novella and Renzano stand whole, and x 10100…10600, y 4600…7800, so Magliano, Varliano
  and Montale do. Its mask, a ring on 0.1 m, is the rectangles less Emilia-Romagna, which lies into
  them north-east of Cima Belfiore: the regional border as OSM maps it (ways 783897858, 866778403
  and 443598856, `admin_level` 4) from (10100, 11909.4) on the east side to (8939.6, 13000) on the
  north. Round the summit, whose peak node (577763720, at (9705.5, 12014.0)) OSM puts 3.6 m beyond
  the border, in Ventasso (the landmark point (9706, 12014), the node to the metre, 4.1 m), the mask
  bends out to (9726, 12014), so the summit plays.
- **`fosdinovo`** ("Fosdinovo, the Bardine valley and the Apuan foothills", issue #18), west of
  lucido and south of Fivizzano's part (lat 44.1069–44.1968, lon 9.9862–10.0937): the
  rectangle x −11500…−2900, y −6100…3900 (8.6 × 10 km: Fosdinovo and its Castello Malaspina on
  their crag; the Bardine valley with Tendola, Ponzanello, San Terenzo Monti, Bardine and Ceserano,
  down to where the Bardine leaves at y 3900; Marciaso, Pulica and Gignago; the SP72 from
  Caniparola on the Magra plain over Foce del Cucco toward Aulla; and on the Apuan foothills La
  Pizza, Monte La Pianaccia and Carrara's Castelpoggio) less Carrara's corner. Its mask, a ring on
  0.1 m, runs from the south-west corner along y −6100 to (−4000, −6100), up x −4000 to (−4000,
  −5025.3), then east along the line 1 km beyond the extent's comuni to (−2900, −5324.9): their OSM
  boundaries (`admin_level` 8 relations Carrara 42819, Fosdinovo 42880, Castelnuovo Magra 42852,
  Luni 42833, Sarzana 42821, Fivizzano 42886, Aulla 42922 and Massa 42813), buffered 1 km and
  simplified to 2 m. On that line alone, the issue's mask, the footprint critic
  ([Footprint](standards/map.md#new-map-part-or-biome)) found Castelpoggio 89 m past the edge and
  the SP73 out 1,985 m and back, so the mask bends out east of x −4000, the user's choice:
  Castelpoggio (node 579493397, 1.29 km into Carrara) plays whole and the SP73 leaves the play area
  once, toward Gragnana. Castelnuovo Magra, Sarzana and Luni, in Liguria, play, as #12 has landed
  (the user's choice).
- **`aulla`** ("Aulla and the Magra–Aulella–Taverone confluence", issue #19), west of Fivizzano's
  part and north of Fosdinovo's and Sarzana's (lat 44.1968–44.2787, lon 9.8537–10.0637):
  the rectangle x −22100…−5300, y 3900…13000 (16.8 × 9.1 km: Aulla, rebuilt after the
  flood of 25 October 2011, under the Fortezza della Brunella, where the Aulella and the Taverone
  meet the Magra, and Aulla Lunigiana station, where the Lucca–Aulla line ends and the Pontremolese
  passes; west of the Magra Podenzana, Terrarossa, Barbarasco, Tresana, Villa, Giovagallo and
  Lusuolo; on the Licciana side Licciana Nardi, Monti, Pontebosio, Bastia and Bigliolo; down the
  Aulella Serricciolo and Olivola; the A15 della Cisa's two carriageways over the Magra's viaducts
  and through the Calcinara and Barbarasco tunnels, the SS62, the SS63 and the SS665; and on the
  Ligurian border Passo Alpicella and Monte Borra Grande) less Liguria's west corner. Its mask, a
  ring on 0.1 m, is the rectangle less Calice al Cornoviglio and a sliver of Follo: Regione
  Toscana's border as those comuni's OSM boundaries draw it (`admin_level` 8 relations Calice al
  Cornoviglio 42939 and Follo 42908), simplified to 5 m. Bolano's land north of y 3900 plays too,
  since Sarzana's part plays Bolano whole (the user's choice, issue #20, relation 42917, simplified
  to 5 m), so the two parts meet along y 3900 from x −21568.6 east, Montebello di Cima's hamlet in
  play.
- **`sarzana`** ("Sarzana and the lower Val di Magra", issue #20), west of Fosdinovo's part and
  south of Aulla's (lat 44.0853–44.1968, lon 9.8412–9.9862): the rectangle
  x −23100…−11500, y −8500…3900 (11.6 × 12.4 km: Sarzana, its walled town, the
  Fortezza Firmafede, its cathedral and station, and the Fortezza di Sarzanello on its hill; Santo
  Stefano di Magra, Ponzano Magra, Ponzano Superiore and Falcinello; Vezzano Inferiore and
  Superiore; Arcola, Ponte di Arcola, Romito Magra and Trebiano; Caprigliola's walls, Albiano
  Magra and Bibola, Aulla's; Ceparana and Bolano; Forte Bastia and Monte Grosso; the lower Magra
  between its levees and the Vara joining it at Fornola, the Canale Lunense, the Calcandola, the
  Amola and the Durasca; the A12 and the A15 with their junction, the SS1 Aurelia, the SS62 and
  the SS330; and the Genova–Pisa and Parma–La Spezia lines through Sarzana's, Santo Stefano's,
  Vezzano's and Arcola's stations), less La Spezia's and Lerici's suburbs and the Gulf of La
  Spezia. Its mask, a ring on 0.1 m (mask R′, the user's choice), is the extent's comuni whole
  (Sarzana, Santo Stefano di Magra, Vezzano Ligure, Arcola, Aulla, Fosdinovo and Podenzana), Bolano
  whole, Follo and Calice al Cornoviglio within 1 km of the extent and the SP10 between Piano di
  Follo and Piana Battolla within 80 m, and Lerici east of x −17000, as their OSM `admin_level` 8
  relations draw them, simplified to 5 m; La Spezia and the rest of Lerici stop at the comune border
  on the ridge, and no sea of the gulf lies within 1 km of the extent. Where an edge cut a cluster
  of buildings the footprint critic ([Footprint](standards/map.md#new-map-part-or-biome)) found, the
  edge bends round it, out where most of the cluster lay inside and in where most lay outside, never
  into the extent's comuni: so La Spezia's ground at Carozzo plays. Where La Spezia's border runs
  down Via San Venerio's centreline (x −22062…−22006), the edge runs 12 m west of it, so the road
  plays whole: on the border its traffic edge stood under a metre from the outline's wall. Round the
  link roads of Valeriano, Canarbino and Monti di San Lorenzo, which reached the rest of the network
  only past the ring, it bends out so that traffic reaches the three villages (the user's choice,
  issue #249): Via Montalbano, Via Canarbino along the ridge and Località Monti San Lorenzo, each
  buffered by half its class's width + 12 m, with the pocket between the road and the ring filled,
  as a mask is one simple ring. That takes in 0.56 km² of La Spezia and Lerici, 0.46 of them the
  hillside inside Via Canarbino's loop. Most of the part lies in Liguria. The user chose R′ over the
  rectangle less everything past 1 km of the extent (which played much of La Spezia and left
  Bolano's village in a hole) and over R′ bent round the Termo ribbon too, which stays cut.
- **`bagnone`** ("Bagnone and its valley up to the Sillara–Matto–Marmagna ridge", issue #22), north
  of Aulla's and Fivizzano's parts (lat 44.2787–44.3957, lon 9.9612–10.0737): the
  rectangle x −13500…−4500, y 13000…26000 (9.0 × 13.0 km: the Torrente Bagnone from the
  Magra's side at x −13500 up its valley, with the Redivalle, the Acquetta, the Bagnolecchia and the
  Tanagorda; Bagnone, the arcaded borgo above the torrent's bend; the castles of Castiglione del
  Terziere, Malgrate, Virgoletta and Treschietto; Vico, Corlaga, Gabbiana, Lusana, Apella, Biglio
  and Lusignana; the roads from Villafranca to Bagnone and Treschietto and a stretch of the SS 665;
  the Collesino and Colletta passes; and on the Apennine ridge Monte Sillara, the Nuda di Iera,
  Monte Matto and Monte Brusà over the passi di Compione, delle Guadine and di Badignana) less
  Emilia-Romagna beyond the ridge. Its mask, a ring on 0.1 m, is
  the rectangle less Emilia: the regional border as OSM maps it (the `admin_level` 4 ways 783899191,
  783873496 and 783883005 in the rectangle, of relations 41977 and 42611),
  simplified to 5 m and drawn from (−4500, 22007.1) round the ridge to (−10476, 26000). The ridge's
  peaks and passes stand on the border (Monte Brusà's node 279303239 lies 1.9 m beyond it, Passo
  delle Guadine's 388404497 0.1 m), so round each of the six `LANDMARKS` on it (Monte Sillara, the
  Nuda di Iera, Monte Brusà and the passi di Badignana, delle Guadine and Compione) the edge drops
  its vertices within 30 m and bulges 20 m beyond the node, 20 m either side along the border, so
  each plays with 20 m round it (the user's choice, as Belfiore's bend in Fivizzano's mask). Its
  east edge stays at x −4500, the user's choice over moving it to x −3900 (+7.8 km²): Tavernelle
  (101 m east of it), Taponecco (104 m) and Varano (176 m) stood outside it until Comano's part
  (#23) joined along it, and Filetto lies 41 m west of x −13500 and waits for Pontremoli's (#24).
  Its south edge, y 13000, is a seam, with Aulla's part for x −13500…−5300 and with Fivizzano's for
  x −5300…−4500.
- **`comano`** ("Comano, the Lagastrello and the Cerreto", issue #23), north of Fivizzano's part and
  east of Bagnone's (lat 44.2787–44.3633, lon 10.0737–10.2425): the rectangle
  x −4500…9000, y 13000…22400 (13.5 × 9.4 km: the Torrente Taverone's heads and the
  Rosaro's above Fivizzano; Comano, Crespiano, Camporaghena, Torsana, Bottignana and Sassalbo, and
  Tavernelle, Taponecco and Varano along the seam with Bagnone's part; the SS 665 past Lago Paduli
  to Passo del Lagastrello and the SS63 to Passo del Cerreto; and on the Apennine ridge Monte Alto,
  Monte La Nuda and Punta Buffanaro over the passi dell'Ospedalaccio and del Giogo and the Foce di
  Torsana) less Emilia-Romagna beyond the ridge. Its mask, a ring on
  0.1 m, is the rectangle less Emilia: the regional border as OSM maps it (the `admin_level` 4 ways
  783873499, 847730657, 783879478, 783879481, 783897858 and 866778403, of relations 41977 and
  42611), simplified to 5 m and drawn from Fivizzano's seam vertex (8939.6, 13000)
  round the ridge to Bagnone's (−4500, 22007.1), both of which it meets exactly, bent at three
  summits and the Cerreto. Each bend is the ring's union with its
  shapes, closed (dilated, then eroded, by 3 m, so no gap narrower than 6 m is left between them),
  traced on a 0.25 m raster and simplified to 0.5 m, so it only adds ground. Three of the ridge's
  landmarks stand on the border (Monte La Nuda's summit node lies 0.7 m beyond it, Monte Alto's
  3.6 m and Punta Buffanaro's 2.7 m inside), so each bend's shape is a 20 m disc round the node
  (padded by the simplification and half a cell's diagonal): each plays with 20 m round it, and the
  edge otherwise follows the border. A disc, not two points 20 m out from the nearest stretch of
  border, as Monte Alto and Punta Buffanaro each stand at the apex of a V in the border, where such
  a bend turns with one arm and cuts the border's ring beside it (the review of #23). Passo
  dell'Ospedalaccio lies 59 m inside and needs none. At Passo del Cerreto the edge bends further,
  the user's choice (#23): OSM's border runs along the road there, so the SS63 leaves Toscana at the
  pass node, the SP58 from the pass to Crocetta runs into Emilia, and 3 of the pass's 8 buildings
  (OSM ways 168420999, 168421280 and 168422214, Regione Emilia-Romagna's) stand past it. The bend's
  shapes are the pass's 20 m disc, the SS63 as far as the join of its service ways (445360298 and
  445360299), those ways and the SP58 (49790819, 449604676, 1177233804 and 449605888), each
  centreline buffered by half its class's width plus 12 m, and the 3 buildings buffered 12 m; the
  closing fills the needles of Emilia between them, one of which, between the pass's house and shed,
  the outline once walled in their yard (the review of #23): `checkMask` refuses any strip narrower
  than 2.6 m between two edges. So those roads drive whole and the pass's buildings all play. Passo
  del Lagastrello lies inside Toscana by OSM's border and plays whole. Passo della Scalucchia (4.7
  km into Emilia), Monte Casarola (1.4 km) and the Alpe di Succiso (1.1 km) lie out of play, and the
  user left the first two out of the `LANDMARKS`. Its west edge, x −4500 for y 13000…22007.1, is the
  seam with Bagnone's part, and its south edge, y 13000 for x −4500…8939.6, the seam with
  Fivizzano's.
- **`pontremoli`** ("the middle Magra: Villafranca, Filattiera, Mulazzo and Pontremoli", issue #24),
  west of Bagnone's part and north of Aulla's (lat 44.2688–44.3957, lon 9.8212–9.9612):
  the rectangle x −24700…−13500, y 11900…26000 (11.2 × 14.1 km, no mask, a strip of it inside
  Aulla's mask: the Magra from Villafranca up past Pontremoli, with the Verde and the Gordana
  joining it; Pontremoli's old town under the Castello del Piagnaro, Filattiera, Mulazzo,
  Villafranca, Groppoli, Montereggio and Filetto; the A15 della Cisa and the SS62; the
  Pontremolese's line with Pontremoli's, Filattiera's and Villafranca-Bagnone's stations; and the
  peaks Costa Ali and Monte Burello). Its east edge, x −13500 for y 11900…13000, and its south edge
  east of x −22056.2, y 11900, are seams with Aulla's part, and its east edge for y 13000…26000 the
  seam with Bagnone's, and its north edge, y 26000 for x −24700…−13500, the seam with the Cisa's;
  its west edge, x −24700 for y 13400…26000, is the seam with Zeri's (issue #26), and the same edge
  for y 11900…13400 and its south edge west of x −22056.2, facing Liguria's Calice al Cornoviglio,
  are outline.
- **`coast`** ("The coast: Bocca di Magra, Marinella, Luni and Montemarcello", issue #21), south of
  Fosdinovo's and Sarzana's parts (lat 44.0268–44.1069, lon 9.9425–10.0725), part of it Sarzana's
  overlap: the rectangle x −15000…−4600, y −15000…−6100 (10.4 × 8.9 km: the Magra's mouth between
  its jetties and Bocca di Magra, Fiumaretta and Marinella di Sarzana and Luni Mare on the beaches,
  Luni's Roman city, the Luni plain and its canals, the Torrente Parmignola on the regional border,
  Ameglia and the Montemarcello headland to Punta Bianca, and Castelnuovo Magra, Ortonovo and Fontia
  on the hills behind, with the Genova–Pisa line and the A12 through the plain), less what lies
  outside its mask. Its mask, a ring on 0.1 m (the user's choice, #21), is the rectangle's part
  within 1 km of the extent's comuni in it (Sarzana, Ameglia, Luni, Castelnuovo Magra, Arcola and
  Fosdinovo, as their OSM `admin_level` 8 relations draw them), the sea, and Sarzana's overlap whole
  (x −15000…−11500, y −8500…−6100). The sea is what OSM's `natural=coastline` leaves on its right,
  kept west of the line from the Parmignola's mouth, (−8888.8, −13014.4), where Regione Toscana's
  `admin_level` 4 way 784022736 ends on the coast, perpendicular to the coast to (−10314.5, −15000):
  OSM draws no maritime border, and the perpendicular splits the sea by the nearer coast. The whole
  ring is simplified to 5 m, and bent out once round the drivable loops the footprint critic found
  within 150 m of the edge (the roads that leave the play area and come back): the mask united with
  each road's centreline outside it, buffered by half its class width plus 12 m, as Via San
  Venerio's and the Cerreto's bends, then simplified to 5 m again. Two thin rectangles hold the
  bends over the rectangle's sides, x −15300…−15000 by y −11700…−10800 (the SP28 at Zanego and three
  tracks) and x −4600…−4500 by y −9300…−9100 (Via Nuova di Fontia), so the mask reaches x −15122 and
  x −4530. The user chose it over the comune border (which cuts Carrara along the Parmignola, the
  regional border, dropping Avenza whole) and over the critic's repeated rounds of bends, which ran
  many rounds and took thousands of Marina di Carrara's buildings into its street grid: one round
  only. The 1 km line still cuts Marina di Carrara's grid ([Known data
  limitations](#known-data-limitations)). Most of it is Liguria's DTM and sea. It joins Sarzana's
  part along y −8500 for x −15000…−11500 and x −11500 for y −8500…−6100, and Fosdinovo's along y
  −6100 for x −11500…−4600; its other edges are outline: x −15000 south of y −8500 (Lerici's cut and
  the sea off it), x −4600 and the 1 km line (Carrara's cut), and the sea's y −15000 and the
  Parmignola's line.
- **`cisa`** ("The Cisa, Brattello and Cirone passes: the upper Pontremolese and the source of the
  Magra", issue #25), north of Pontremoli's and Bagnone's parts (lat 44.3957–44.4767,
  lon 9.7699–10.0175): the rectangle x −28800…−9000, y 26000…35000 (19.8 × 9.0 km: the
  Passo della Cisa, 1,041 m, and the Santuario della Madonna della Guardia; the SS62's hairpins down
  by Montelungo Terme and Gravagna San Rocco, the Passo del Righetto, 972 m; the Valdantena, the
  upper Magra, with Cavezzana d'Antena, Groppodalosio, Previdè and the Passo di Cirone, 1,266 m; the
  Verde valley with the Passo del Brattello, 950 m, Guinadi, Grondola, Cervara and Bratto; Monte
  Marmagna, 1,852 m, Monte Orsaro, 1,830 m, and Monte Molinatico, 1,550 m; Lago Verde and Lago di
  Screvarezza; the A15 della Cisa through its Valico della Cisa, Cucchero, Polina, Montelungo and
  Punta Monte tunnels and its viaducts; and the Pontremolese climbing to the Borgallo tunnel by
  Grondola) less Emilia-Romagna beyond the ridge (Borgo Val di Taro, Corniglio and
  Berceto), terrain only. Its mask, a ring on 0.1 m, is the rectangle less Emilia:
  the regional border as OSM maps it (the `admin_level` 4 ways 783873487, 783892645, 783892643,
  783892646 and 783899191), simplified to 5 m and drawn from Bagnone's seam
  vertex (−10476, 26000) round to x −28800, which it meets at y 28133.5, unioned with
  three kinds of bend (the user's choices on issue #25), the union closed (dilated, then eroded, by
  3 m, mitred), clipped to the rectangle and simplified to 0.5 m, so it only adds ground:
  - round each landmark on the border (the Passo della Cisa, the Santuario, Monte Orsaro, the
    Passo di Cirone and Monte Marmagna, each a few metres either side of it) a 20.6 m disc round its
    node, so it plays with 20 m round it, as Bagnone's and Comano's;
  - at the Passo della Cisa, where the pass's houses stand in Emilia (Berceto), the Cerreto's bend
    (Comano's part): the pass's two clusters and the Santuario with its neighbour (11 buildings,
    each buffered 12 m), its steps and their landing (half their class's width + 12 m) and the SS62
    from the pass to its last house (3.5 + 12 m), so the pass plays as a place to stop;
  - one round of bends round the drivable loops the footprint critic
    ([Footprint](standards/map.md#new-map-part-or-biome)) found leaving across the border and coming
    back within 150 m of it, all farm tracks: each loop's stretch beyond the simplified border,
    buffered by half its class's width + 12 m, and the pocket between it and the border filled, so
    the tracks drive whole, as the coast's ([Adding a part](map-parts.md#adding-a-part)). The loops these bends
    cross and the longer ones (the SP39's past Brattello, the SP108's at Cirone and longer tracks)
    stay cut, known limits at the edge.

  Its south edge, y 26000, is a seam with
  Pontremoli's part for x −24700…−13500, with Bagnone's for x −13500…−10476 and with Zeri's for x
  −28800…−24700, and its west edge, x −28800 for y 26000…28133.5, a seam with Zeri's too. No sheet
  of the CTR 1:2000 of 2019 maps it.
- **`zeri`** ("Zeri, the Gordana and Teglia valleys, the Rossano plateau and the Passo dei Due
  Santi", issue #26), west of Pontremoli's part and south-west of the Cisa's: the rectangle x
  −36300…−24700, y 13400…28200 (11.6 × 14.8 km) and a thin one, x −26000…−25800, y 13300…13400,
  which holds one bend below y 13400 (track 77388187), as the coast's thin rectangles do. The comune
  of Zeri, whole, with its valleys, the Gordana and the Teglia, and the Rossano plateau, with
  Coloretta, Adelano, Bergugliara, Noce, Chiesa di Rossano, Paretola, Castoglio and Bosco di
  Rossano; the Passo dei Due Santi, 1,392 m, with the Zum Zeri ski area on Monte Fabei, 1,590 m, and
  Lago degli Aracci; Monte Gottero, 1,639 m, on the ridge; and the SP5 over the Passo del Rastrello.
  Its mask, a ring on 0.1 m, is the rectangles ∩ the comuni of Zeri, Pontremoli and Mulazzo, as
  OSM's `admin_level` 8 relations 43014, 43060 and 43005 draw them, buffered 1 km, on this side of
  the regional border (the `admin_level` 4 ways 27975327, 27975140, 783873488, 783873487 and
  783892645, Liguria–Emilia-Romagna and Toscana–Emilia-Romagna), simplified to 5 m. The rectangle's
  corner x −28800…−24700, y 26000…28200 is the Cisa's mask's, so Zeri's leaves it to the Cisa's. The
  ring is unioned with three kinds of bend (the user's choices on issue #26), the union closed
  (dilated, then eroded, by 3 m, mitred), clipped to the rectangles and simplified to 0.5 m, so it
  only adds ground:
  - round each landmark on or beyond the border (Monte Gottero, Fabei, the Foce dei Tre Confini and
    the Passo dei Due Santi) a 20.6 m disc round its node, so it plays with 20 m round it, as
    Bagnone's, Comano's and the Cisa's; Monte Colombo, well inside, takes none;
  - the Cerreto's bend where buildings stand in Emilia-Romagna beyond the border: at the Passo dei
    Due Santi the chapel 179875038 and the building 1574261767, each + 12 m, and the track from the
    pass to the last of them (half its class's width + 12 m); and round the Zum Zeri ski area, whose
    piste 49049392 runs beyond the border: the OSM ski area (`landuse=winter_sports` 334551085) and
    every piste and lift line + 12 m, so every piste and lift plays whole;
  - one round of bends round the drivable loops that leave across the border and come back within
    150 m, found by the footprint critic, as the coast's ([Adding a
    part](map-parts.md#adding-a-part)): the tracks north of the pass, Il Pirolo's road, tracks
    364110305 and 364114526, and track 77388187 below y 13400.

  Its seams are x −24700 for y 13400…26000 with Pontremoli's part, and y 26000 for x −28800…−24700
  and x −28800 for y 26000…28133.5 with the Cisa's: the border crosses x −28800 at the Cisa's
  vertex, so no gap or slit lies between the masks. The rest of its edge is outline. No sheet of the
  CTR 1:2000 of 2019 maps it. The drivable loops one round of bends leaves are known limits of the
  mask ([Known data limitations](#known-data-limitations)).

- **The play area** is the union of the region's parts, each its mask or else its rectangles.
  `play-area.ts` works out its outline (`OUTLINE`, written into the global file as `outline`): every
  piece edge is cut where another piece's edge crosses or ends on it, a cut piece is outline where
  the union holds the point just left of its middle and not the point just right, and the pieces,
  rounded to 0.1 m, chain into rings (outer counter-clockwise, holes clockwise, collinear runs
  merged, each from its lowest (y, x) vertex). A chain turns as far left as it can, so no ring
  crosses itself, and is cut at every vertex it passes twice, so two outer rings touching at a
  corner, or a hole touching the outer ring or another hole, stay separate rings. Lunigiana's
  outline is one ring from (−15000, −15000), the coast's south-west corner, its
  seams inside it: lucido's with Fivizzano (y 3900 for x −2900…4900, x 4900 for y −900…3900) and
  with Fosdinovo (x −2900 for y −5324.9…3900), Fosdinovo's with Fivizzano (y 3900 for x
  −5300…−2900), with Aulla (y 3900 for x −11500…−5300), with Sarzana (x −11500 for y −6100…3900) and
  with the coast (y −6100 for x −11500…−4600), Aulla's with Fivizzano (x −5300 for y 3900…13000),
  with Sarzana (y 3900 for x −21568.6…−11500), with Bagnone (y 13000 for x −13500…−5300) and with
  Pontremoli (x −13500 for y 11900…13000 and y 11900 for x −22056.2…−13500), the Cisa's with
  Pontremoli (y 26000 for x −24700…−13500) and with Bagnone (y 26000 for x −13500…−10476),
  Zeri's with Pontremoli (x −24700 for y 13400…26000) and with the Cisa (y 26000 for x
  −28800…−24700 and x −28800 for y 26000…28133.5), Fivizzano's with Bagnone (y 13000 for x
  −5300…−4500) and with Comano (y 13000 for x −4500…8939.6), Sarzana's with the coast (y −8500 for x
  −15000…−11500, x −11500 for y −8500…−6100), and Bagnone's with Comano (x −4500 for y
  13000…22007.1) and with Pontremoli (x −13500 for y 13000…26000); south of y −5324.9 lucido's west
  side is outline, along Carrara's cut, and so are Fosdinovo's south side east of x −4600 (to x
  −4000) and Sarzana's south side west of x −15000 (from (−16893.4, −8500), where Sarzana's mask
  meets it east of Lerici), with the coast's own edges (the `coast` entry above). Pontremoli's south
  side west of x −22056.2 (y 11900), facing Liguria, is outline, and so are Zeri's south side (y
  13400 and the bend below it), its west side and its north side, facing Liguria and Emilia-Romagna;
  the regional border's 5 m line from (−10476, 26000) to (−4500, 22007.1), Bagnone's, to (−28800,
  28133.5), the Cisa's, and from there west along Zeri's mask, with its bends, is outline, Emilia
  beyond it terrain only.
  Comano's border, from (−4500, 22007.1) to (8939.6, 13000), is outline, Emilia beyond it
  terrain only. Cesena's is its square, south, east, north, west. Only + − × ÷ and square roots go
  into it, so every architecture builds the same.
- **The built terrain** is the box round every part's rectangles, `BOUNDS` (`REGION.bounds`, written
  as `bounds`): the heightmap's extent. On Cesena it is the play area; on Lunigiana it is x
  −36300…10600 by y −15000…35000 (46.9 × 50.0 km), and the play area leaves out La
  Spezia's, Lerici's and Follo's ground and the Gulf of La Spezia past Sarzana's mask and the
  coast's (Lerici's land west of x −15000 and the sea off it), Liguria's corner west of Aulla's
  mask, Carrara's town and Marina di Carrara's grid past the 1 km line and the sea off Carrara past
  the Parmignola's perpendicular, the land and the sea east of the coast's mask and south of
  Fosdinovo's and lucido's parts, the land east of lucido south of y 3900 (but Fivizzano's leg and
  its rectangle by Pieve San Lorenzo), Carrara's corner south of Fosdinovo's mask, the strips past x
  10100 (but Magliano's rectangle) and Emilia's corner, and Emilia beyond the ridge of Bagnone's,
  Comano's, the Cisa's and Zeri's parts, Liguria's and Emilia's ground west of Zeri's and the
  Cisa's masks; the tiles that hold none of it are unlisted, in four notches: in the west (i −19…−14
  for j 5, i −19…−13 for j −5…4 and i −19…−9 for j −8…−6, west of Pontremoli's rectangle and of the
  coast's, Sarzana's and Aulla's parts), an L south and east of lucido and the coast's part (i −2…5
  for j −8…−5 with i 3…5 for j −4…0), an L east and north of the Cisa's and Comano's, i −4…5 for j
  13…17, i 5 for j 7…11 and row j 12 for i −2…5, and a block north of Zeri's and west of the Cisa's,
  i −19…−16 for j 15…17 ([Map files](#map-files)). A later part fills a notch when its rectangles
  cover it.
- **Lines** (roads, water, rail, barriers and the CTR's tracks) are clipped to the play area
  (`clipToPlay`): each segment is cut where it crosses the outline (tested against the outline's
  edges in the bands its rows reach and a metre round them, `edgesAcross`, which hold every edge it
  crosses; an edge on the segment's own line beyond its rows is left out, where a walk over all of
  them could cut from rounding alone) and each stretch kept by its middle. Original vertices keep
  their OSM ids and cut points have none, which is how the road-exit caps, the graph's exits and the
  rail's terminals find where a line leaves (`clipPieces` also gives each piece's start along the
  whole line, which only a pier's runs read, to keep their wet and dry stretches in order,
  `shore.ts`). On a vertical or horizontal edge the cut is Liang–Barsky's to the bit (t = (X − a.x)
  / dx). A cut on the same 0.1 m point (the grid the map is written on) as the vertex beside it
  takes that vertex's place, the vertex's id dropped from that line (the cut keeps none, which is
  how those stages find where it leaves; no such vertex is a junction today), and a piece left on
  one point is dropped, so no piece ships a segment of no length, which as a road-graph edge of 0 m
  breaks the traffic graph's and the rail's checks (an edge passing a few centimetres from a vertex
  made one). A stretch shorter than 10 µm between two crossings is a corner passed, too short for
  its middle to tell: past a convex corner it is left out, as Liang–Barsky takes the later of two
  entries, and past a reflex one (both stretches beside it in play) it is kept, so a road round an
  L's inner corner is not cut in two. The roads, water and rail are also cut to what lies beyond the
  outline in the box (`clipBeyond`), for the trees there to keep off ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts)), and the water for the catchments to
  burn, so a river the outline cuts drains on down it ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)); the map never carries
  those.
- **Rings** (OSM and UCS areas, the surveys' road surfaces and mapped areas, the CTR's rail
  polygons) are clipped to the built terrain's box with Sutherland–Hodgman, which only a convex
  window clips right. **Buildings** are clipped to it too, then kept only where the centre of the
  clipped outline (its vertices' mean) is in the play area: a house an outline edge inside the box
  cuts (an L's notch, a mask) stands whole or not at all, while one across the box's edge is clipped
  to it and kept by the centre of what is left. So are the level
  crossings and platforms (`heldInPlay`), which belong to the rail and roads the outline cuts.
- **Points**: POIs, bus stops, OSM place nodes, the player's spawn (1.3 m from the outline) and the parked
  spots (5 m) must lie in the play area (`inPlay`, an edge counting as in it). Trees cover the
  region's tiles, beyond the play area too, 1 m inside the built terrain's box ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts)), so the tiles an L leaves unlisted
  have none.

### 3. Features (`features.ts`)

- **Roads**: OSM highway classes `motorway`, `trunk`, `primary`, `secondary`, `tertiary`,
  `unclassified`, `residential`, `service`, `track`, `path` and `steps` (`ROAD_CLASSES` in
  `kinds.ts`, widest first), plus the values folded into them. Each link folds into the class below
  and keeps its `oneway`: `motorway_link` and `trunk_link` are `primary`, `primary_link`
  `secondary`, `secondary_link` and `tertiary_link` `tertiary`. `living_street` is `residential`,
  `footway` and `pedestrian` are `path` (and in Cesena `cycleway`). The Lucido valley holds one main
  road, the SR445 della Garfagnana through Gragnola and Codiponte (OSM `primary`); its SP10 and
  SP59 are OSM `tertiary`. Fivizzano adds the SS63 del Valico del Cerreto from Soliera through
  Fivizzano to Passo del Romito and the y 13000 edge (`primary`), the SR445 on through Casola and
  Pieve San Lorenzo (some of it `secondary`) and the secondary SP52 di Magliano and SP67. Fosdinovo
  adds the SP72 from Caniparola up through Fosdinovo and over Foce del Cucco toward Aulla
  (`primary`), the SP73 from Fosdinovo down to Castelpoggio and out toward Gragnana (`primary`, then
  `secondary`), the SP57 by Ponzanello and the SP9 west from Foce del Cucco (`secondary`). Aulla
  adds the first motorway, the A15 della Cisa, two oneway carriageways down the Magra (`motorway`,
  its tunnels the Galleria Calcinara's and the Galleria Barbarasco's twin bores) with the Aulla
  junction's ramps, the SS62 della Cisa up the Magra through Aulla, Terrarossa and Barbarasco, the
  SS 665 Massese up the Taverone through Licciana Nardi and the SS63 on from Soliera to Aulla. A
  highway way tagged `area=yes` is a square, not a road (a pedestrian square becomes a `paved`
  area). A highway way tagged `railway=platform` is a platform OSM drew as a line (Pieve San
  Lorenzo's two footways along its edge, ways 1442184593 and 1442184594), not a path beside the
  track: it is skipped, and the platforms come from the CTR's outlines or OSM's platform areas
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)). Other highway values are
  skipped. The ways keep `oneway`, `bridge`, `tunnel`, `layer`, `maxheight` and private access, and
  a tunnel through a house (`tunnel=building_passage`) is a `passage` too, which the game draws on
  under the house with no bore or portal. A motorway, a `motorway_link` and a roundabout are oneway
  unless tagged otherwise, as OSM implies (they are drawn in their direction of travel): a one-lane
  roundabout untagged was a two-way road 3.5 m wide. A `motorway_link` or `trunk_link` is a `ramp`:
  primary by class, but a motor road (`isMotorRoad` in `kinds.ts`) with its motorway or trunk road,
  where nobody walks or parks and no Ape drives.
  - A carriageway's width defaults by class (`ROADS` in `kinds.ts`). For the classes the valley
    lacks, the defaults are per carriageway, for the first part that maps each to measure on the
    orthophoto: motorway 11 m, trunk 8.5 m, primary 7 m, secondary 6.5 m. On these four a `lanes`
    tag gives the width instead: 3.5 m a lane, plus a 3 m hard shoulder on a motorway (the SR445's
    `lanes=2`: 7 m).
  - Width, surface and name come from the surveys' road surfaces (`fitRoads` in `ctr.ts`, given
    every source's road surfaces and mapped areas as `readSurveys` merged them: the 2019 CTR's
    `AVI`, the old schema's `AV_a`, the DBT's carriageways, the road areas of its roads with no
    carriageway and its dirt tracks). Every 4 m along a drivable road (skipping 6 m at each end), a
    station on a surface measures the surface across the centreline. Stations with more than 10 m on
    either side (squares, car parks) are skipped. A road with at least half its stations, and three
    or more, on a surface takes the median width (clamped to 3–12 m) and asphalt or dirt by most
    stations. A surface in a tunnel (the 2019 CTR's `Sede` 054) is measured only by a road in a
    tunnel (not a building passage), at the stations where it lies under the road's line; that
    road's other stations measure the surfaces at grade, as the surveys map an underpass at grade
    under its bridge. Measured by any road, the A15's surface in the Galleria Barbarasco gave the
    SP di Tresana over it (OSM 85957072) 11 m, where its own surfaces give 6.8 m (issue #128). It
    takes the street name most stations share (the survey's upper-case toponym when it begins VIA,
    VIALE, PIAZZA, PIAZZALE, PIAZZETTA, VICOLO, LARGO or SALITA, cased like
    "Via Castel dell'Aquila", "Via XX Settembre", "Via Sant'Antonio", "Via del Prà" and
    "Via G.B. Natali": an article lower-case, elided or not, both sides of any other apostrophe
    title-cased, a final vowel and apostrophe the vowel with a grave accent, as the surveys' ASCII
    writes it, and dotted initials upper-case) when the same holds for its stations inside the area
    the surveys map, so a road that runs on into the unmapped mountains keeps the name of its
    village stretch (Via di Ugliancaldo). OSM names stay, and so do specific OSM surfaces
    (cobblestone, gravel). Roads no survey covers keep their class width (tertiary to steps: 6.5, 5,
    4.5, 3.5, 3, 1.5 and 2 m) or their `lanes` width (the SR445 on lucido, 7 m). The 2009 sheets'
    road surfaces give roads their width, and some their surface, but none a name (the "Strada
    comunale per Campo Cecina" 6.5 → 5.6 m),
    and where a road widens its profile's bench moves the terrain ([section
    7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
  - Roads still unnamed take a street name from addresses (`nameFromAddresses` in `addresses.ts`).
    An address stands by its own road: each `addr:street` votes for the OSM road way whose vertex
    is nearest it within 100 m (`REACH`), over every part's extract with the ways whole, and the
    vote counts only where that way has a piece in play and none of its pieces is named, so an
    address by a road beyond the play area names nothing in it. The farthest right vote on
    Lunigiana is 32 m off; given to the nearest play-area road however far, a farm shop with
    `addr:street=SS63` (node 7013677166) in the north-west notch, 48 m from the SS63, named the
    tertiary 693993316 "Via SS63" 604 m off, and a Via Canepari address 14 m from a road beyond
    Fosdinovo's west edge named the service road 698929404, while OSM names the real Via Canepari
    90 m north. Each street goes to the way most of its addresses vote for, whose unnamed pieces
    take it, and the streets with more votes for their way name first, so a way two streets
    contest goes to the one with more: Cesena's 23562742 to Via Fiorenzuola's 19 votes, not to the
    4 of Via Emilia Levante's addresses past the east edge, and its 22950290 to Viale Guglielmo
    Marconi's 25, not Via Galileo Galilei's 4. Addresses named 24 ways on Lunigiana with Fosdinovo's
    part (26 before the rule) and 244 on Cesena (248); the later parts' count is not measured.
- **Water**: every watercourse (`waterway` river, stream, canal, ditch or drain: `WATERCOURSES`)
  except culverts (a stream crossing a road at grade dips under it,
  [section 8](#8-water-under-decks-waterts)), but for a culvert under a CTR rail bridge (`AFE`
  `Sede` 063), which runs in the open under its span (`openCulvert` in `build-sources.ts`): OSM
  maps the Canale di Campiglia's pass under the line by Gassano as a culvert (way 865496237), under
  the CTR's 6.7 m bridge, its channel open under the span on the 2010 and 2023 orthophotos; dropped,
  its two ends dug the bank beside the bridge and left 1.0 m of track over the ground. Two more stay
  on lucido: the Canale della Selva's under the 22 m bridge south of Gragnola and a stream's under
  the 114 m bridge by Equi Terme. A weir's or a dam's way is its crest across the river, which no
  water runs along, so it is left out (since issue #19): carved as a 2 m stream it cut a channel
  along the crest and burned it into the catchments, the weir 1161664525 across the Taverone
  stepping 0.3 m back up at its middle and Fivizzano's dam 172651758 running 24 m along its crest
  6.2 m down into the gorge and 1.8 m back up, and the headrace 1109597179 started 6.4 m under its
  own ground. Each water way has a water width, a gravel-bed half-width and a depth, measured on the
  2010 orthophoto (`waterSize` in `water-sizes.ts`, which holds the thresholds below):

  | Water | Width | Bed half-width | Depth |
  |---|---|---|---|
  | Torrente Aulella, ways averaging under 288 m of ground (`AULELLA_VALLEY_BELOW`), from its mouth in the Magra at Aulla up to Casola (x −13221…3402): a 25–35 m gravel bed at Gragnola, a wooded 10 m channel at Codiponte, and from Fivizzano's west edge to x −8164, where the OSM river polygon draws its bed, 8–21 m of water (median 11) in a 15–45 m bed (median 30); Torrente Bardine, ways averaging under 85 m (`BARDINE_VALLEY_BELOW`), from the Fosso del Lombardello's mouth by Bardine to Fosdinovo's north edge (x −9482…−10572): an 18–47 m gravel bed, median 27 m, its water 4–18 m, median 10 | 12 m | 13 m | 2.5 m |
  | Fiume Magra below 281 m of mean ground (`MAGRA_WOODED_ABOVE`, issues #19 and #25): 18–37 m of water (median 25) on both flights from Barbarasco to below the Aulella's mouth, in a gravel bed of 29–282 m that the OSM river polygon draws and carves, so its line takes the water alone; Fiume Vara, its whole course on the map (issue #20): 12–139 m across its channels (median 34) on the NC5's watercourses at 17 sections from the play area's north edge to Fornola, in a gravel bed of 100–290 m that its OSM river polygon draws and carves all its course | 25 m | 13.5 m | 2.5 m |
  | Torrente Lucido, river part (Monzone to Gragnola) | 14 m | 11 m | 2.5 m |
  | Torrente Bagnone from the Torrente Redivalle's mouth to the Magra (ways averaging under 288 m, `BAGNONE_VALLEY_BELOW`, issue #22): a 13–26 m gravel bed on the 2010 orthophoto (median 17, 9 sections), 19 m on the LiDAR floor 1 m over its thalweg (median, 40 stations), round 2–4 m of water (median 3) | 4 m | 9 m | 2.5 m |
  | Torrente Rosaro, river part (Fivizzano to its mouth in the Aulella at Soliera): a 10–28 m gravel bed, median 13–15 m, its water 2–8 m; Torrente Bardine from the Bardinello's mouth to the Lombardello's (ways averaging 85–145 m, `BARDINE_BED_BELOW`, x −5366…−9482) and Torrente Bardinello below the Pesciola's mouth (under 154 m, `BARDINELLO_BED_BELOW`): a 6–32 m gravel bed, median 15 m, its water 2.5–12 m, median 5, upper quartile 7; Torrente Taverone, from the Magra up to where 32 km of watercourse drain into it (`TAVERONE_BED_NETWORK`, issue #19; up the Comano part's 21–30 km² reach and above it to 15.7 km² below the Torrente Luscignano's mouth at Comano, x 1476, and to 7.0 km² below the Canale Ferneda's on its north branch, issue #23): a 6–55 m gravel bed, median 17 m, its water 4–10 m, median 5, and on the 2023 orthophoto 12–25 m of gravel (median 22, 4 of 6 sections open) below 450 m and 7–25 m (median 14, 5 of 6) above it; its top 1.5 km, a wooded 6–11 m rocky bed above (−12205, 7165), is of its one way 700556145 and takes its class; and in Pontremoli's part (issue #24) the Torrente Gordana from its mouth in the Magra to its loop west of Pontremoli (ways averaging under 276.6 m, `GORDANA_BED_BELOW`): an open gravel bed of 5.5–26 m on the 2010 orthophoto (median 13, 18 of 20 sections), the Torrente Verde below 308 m of mean ground (`VERDE_WIDE_ABOVE`, issue #25): 1.8–47 m beside one of 80 m (median 13, 19 of 21 sections), and the Torrente Caprio at its mouth, in its river polygon (ways under 188.6 m, `CAPRIO_MOUTH_BELOW`, 791685028 and 791685039): 15 and 21 m (2 of 3 sections); and, in the Cisa's part (issue #25), the Torrente Magriola from 274 up to 385 m (`MAGRIOLA_OWN_BED_ABOVE`, `MAGRIOLA_BED_BELOW`), the gravel bed below its tributary at (−19494, 28381): 15–25 m (median 20) at 9 of 17 sections, the others hidden, round 3–6 m of water (median 4), but 5–17 m (median 12) at 8 of 19 more, an independent re-measure's: the bed varies along the reach, so it takes the 7 m half-width between the two medians; and, in the Zeri's part (issue #26), the Torrente Gordana from 498.6 m of mean ground up to its source (`GORDANA_OPEN_ABOVE`, between 788274091, 488.6 m, 33 km², and 788274102, 508.6 m: in the valley below Zeri 13 of 16 sections show 6–20 m of boulders and gravel on the 2023 orthophoto, median 12, round 3–5 m of water, the other 3 hidden) and the Torrente Verde from 800 up to 1,003 m (`VERDE_OPEN_ABOVE`, between 788546026, 792.6 m, and 788546018, 807.4 m: 8 sections at 807–988 m read 8–28 m, median 13, and 6 of them read again by a second reader 8–22 m, median 16, round 3–6 m of water) | 7 m | 7 m | 2.5 m |
  | Torrente Verde from 308 up to 800 m of mean ground (`VERDE_WIDE_ABOVE`, `VERDE_OPEN_ABOVE`, issues #25 and #26), through Guinadi's and Grondola's valley down to the seam: a boulder bed of 8–60 m (median 20, 22 sections read on the 2010 orthophoto at 4 px a metre, 2 more hidden) round 2–8 m of water (median 4.5), wider than its 13 m median at Pontremoli, so a bed half-width of 10 m | 7 m | 10 m | 2.5 m |
  | Torrente Osca below 110 m (`OSCA_FAN_BELOW`) and Torrente Penolo below 93 m (`PENOLO_FAN_BELOW`), on their open fans to the Magra (issue #19): 8–47 m of gravel (median 28–32) round little water, the Osca's 2.5–4.5 m, the Penolo's dry on both flights but at the head of its fan, where the 2010 one shows a 12 m pool and a 7–14 m channel at (−15329, 8657) and (−15226, 8552): a named stream's water in the valley bed's gravel (`fan`); Torrente Amola, ways averaging 22–77 m (`AMOLA_CHANNEL_BELOW`, `AMOLA_FAN_BELOW`), across the plain from the foot of its hills (issue #20): a riverbed of 15–30 m on the NC5 (median 20) round a 5.8–24 m channel (median 8), 18–25 m of bright gravel on the 1978 flight | 4 m | 13 m | 1.5 m |
  | Torrente Lucido (Vinca branch) and Torrente Caldanella (from Equi), ways averaging under 500 m of ground | 8 m | 5 m | 1.5 m |
  | the wooded torrents of 9–49 km²: the Aulella's gorge above the Tassonaro's mouth (ways averaging 288–350 m, `AULELLA_GORGE_BELOW`, x 3402…4099), the Rosaro's streams above Fivizzano and up to 1,026 m of mean ground in Comano's part (`ROSARO_WOODED_BELOW`, issue #23: 6–8 m of bed, median 8, in the canopy's gaps at 3 of 7 sections and a 28 m gravel bar at a fourth, over a LiDAR floor of 15 m, median of 21 stations), the Torrente Mommio below 775 m (`MOMMIO_GORGE_BELOW`, from the Rosaro to x 6786), the Torrente Bardinello from the Canale Caldia's mouth to the Pesciola's (154–267 m, `BARDINELLO_GORGE_BELOW`, x −3655…−5402) and the Torrente Pesciola for its whole course (its 21 ways, 797860953 down to 797861233 at the Bardinello's mouth, x −6598…−5402, draining 8.9–18.0 km²); the Torrente Osca from its fan up to 261 m (`OSCA_GORGE_BELOW`), below the Canale di Borra Grande's mouth, and the Torrente Penolo up to 202 m (`PENOLO_GORGE_BELOW`), where its LiDAR floor narrows to a headwater's; the Durasca for its whole course in play (issue #20: 11.0 km² across the play area's west edge, 13.5 at the Vara), a 4.3–12.8 m channel between its banks on the NC5 (median 8) down to x −21085 and a 10.5–18 m one (median 15) below, over a LiDAR floor of 12–21 m; and, in Bagnone's part (issue #22), the Torrente Bagnone from 288 up to 870 m (`BAGNONE_WOODED_BELOW`, the Canale di Paitino's mouth, 9.6–45 km²) and the Torrente Redivalle from its open bed up to 763 m (`REDIVALLE_WOODED_BELOW`) and the Torrente Acquetta up to 648 m (`ACQUETTA_WOODED_BELOW`), where the 10 m DTM that fills the LiDAR's end shows no channel: 2–10 m of bed in the canopy's gaps over LiDAR floors 1 m over the thalweg of 11, 12 and 13 m (medians of 43, 15 and 25 stations); and, in Pontremoli's part (issue #24), the Torrente Teglia below 341.3 m (`TEGLIA_WOODED_BELOW`, 7–16 km² down to the Bacino della Rocchetta's tail: 6 of 27 sections stand in a canopy gap, showing 1.8–12.5 m of gravel, median 5.7) and the Torrente Caprio above its mouth (10–31 km², 1 of 16 sections showing 3.8 m); and, in the Cisa's part (issue #25), the Fiume Magra from its source (7–21 km²) down to 281 m of mean ground, at Previdè's bridge (22 sections at 392–696 m: 5–10 m of rocky bed, median 6, at 6, the others under canopy) and the Torrente Magriola from 611 m down to its tributary at 385 m (7.9 km² down to it: 13 sections, 6–10 m of bed, median 8, at 5) | 6 m | 4 m | 1.5 m |
  | Torrente Redivalle below the Torrente Fiumenta's mouth (ways averaging under 434 m, `REDIVALLE_OPEN_BELOW`, 7.9–16.5 km²; issue #22): an open gravel bed of 7–15 m on the 2010 orthophoto (median 10, 6 sections), 14 m on the LiDAR floor (median, 19 stations), round 1–3 m of water | 3 m | 5 m | 1.5 m |
  | Canale Lunense (issue #20): a lined channel 3.3–6.3 m between its walls on the NC5 (median 5.3, 80 sections; OSM tags its Sarzana stretches `width=8`), 4–7 m of water on the 2010 orthophoto by Albiano | 5 m | 3.5 m | 1 m |
  | other named streams, the Lucido above Vinca, the Aulella and the Mommio above their gorges, the Bardine above the Bardinello's mouth, the Bardinello above the Canale Caldia's, the Osca and the Penolo above their woods, the Amola in its hills and below 22 m, the Calcandola, and in Bagnone's part (issue #22) the Torrente Bagnone above the Canale di Paitino's mouth, the Redivalle and the Acquetta above the 10 m DTM's reach, and the Bagnone's other tributaries (the Mangiola, the Bagnolecchia and the Tanagorda), and in Comano's part (issue #23) the Torrente Taverone above its threshold: its heads, 0.1–6.3 km² (3–8 m of rocky bed, median 4, at 5 of 12 sections of the 2023 orthophoto, the rest under closed canopy), and its east branch above the Luscignano's mouth, 3.4–6.3 km² (closed canopy at 29 of 30 sections 100 m apart on the 2023 orthophoto; 3–6 m of rocky bed, median 4, at 10 of them on the 2010 one) and the Torrente Rosaro above 1,026 m, 1.4–3.4 km² (5 m at one of 5 sections) and in Pontremoli's part (issue #24) the Torrente Monia (2.6–11.5 km²: 1 of 21 sections shows a bed, on the Magra's gravel at its mouth), the Torrente Magriola's one way of 193 m at the part's north edge (on the Magra's own gravel, 3 sections), the Gordana from 276.6 up to 498.6 m (its gorge under canopy) and the Teglia above 341.3 m, and in the Cisa's part (issue #25) the Torrente Verde's four heads above 1,003 m (0.2–1.5 km² under closed canopy: a 5 m gap at one of 6 sections, 3 more lying past the orthophoto's edge) and the Torrente Magriola's above 611 m (8 sections at 611–880 m: closed at 7, a 4 m gap at one) | 4 m | 3 m | 1 m |
  | Torrente Parmignola, its whole course (the regional border; issue #21): a 5 m channel between its banks on the NC5 (L6896, L6919 and L6920, 146 sections 40 m apart along the 6 ways: medians 5.5 m on its upper stream's, 4.6 on the middle's, 5.2 on the river's last two, 2.75–14.75 m; OSM's `width=15` is nominal); the river's ways keep a river's 2.5 m of depth | 5 m | 3.5 m | 1 m (river ways 2.5 m) |
  | a `waterway=canal` on the plain, ways averaging under 5 m of ground (`PLAIN`, issue #21): the Luni plain's canals and the Fosso Acque Medie, the Fossa Maestra, the Bettigna and the others the OSM extract names or leaves unnamed, 4.0 m between their banks on the NC5 at 360 drawn sections of 37 ways (2.8–7.2 m between the 10th and the 90th percentile); the nearest unnamed canals either side of the threshold are 135653576 (4.57 m of ground, 4 m) and 135653584 (5.13 m, 2 m) | 4 m | 3 m | 1 m |
  | unnamed streams, and the ditches and drains of the plain (the NC5 draws a ditch's channel at 82 of 169 sections; counting the others as under 2 m, their median is 2.0 m), and a canal above 5 m of ground | 2 m | 3 m | 1 m |

  The coast's widths (issue #21) are read on the NC5's watercourses, as Sarzana's: the layers L6896
  (area bagnata), L6919 and L6920 (alveo) over the part's box, fetched for the measure and not
  pinned, cut by a 40 m comb of 80 m sections square to every piece of the part's 265 waters: 2,161
  sections, 984 of them over a drawn channel; the channel between the banks is the run of polygon
  across the line nearest it within 6 m (sections without one are narrower than the NC5 draws, about
  2 m). Canals measured 4.0 m (median of 360 drawn sections); by the D8's catchment the drawn
  channels' medians run 3.0–5.2 m with no order (3–5 km² 3.8 m, 5–8 km² 5.2, 8–12 km² 3.0, 12–25 km² 5.0: one way, 135653587, 3.5–6.25 m for its first 12 km and 8–24 m in the
  last 300 m before the Magra): no trend with the km of watercourse OSM maps upstream (4.4 km 3.75
  m, 13 km 5.0 m), so one class. The estuary (OSM relation 21151807, `water=river`) is 124–340 m
  across its polygon (median 170 m, 24 sections 250 m apart along the Magra's line below y −8183,
  `water.map-test.ts`), but the Magra is one OSM way from Aulla to the sea and `w` one number a way,
  and a reach of 85 m across would pass the tile's halo (`HALO`, 32 m, which a river lies whole in,
  [water.md](water.md#depth-and-current)), so the line keeps the Magra's 25 m for its carve and its
  reach, and the width of its water in the polygon is a table per vertex of its own
  (`Water.span`, [section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).

  A way's class comes from its mean LiDAR ground over its vertices (over each piece's, where the
  play area's outline cuts it), so water is
  extracted once the terrain is loaded. The Taverone's comes from the km of watercourse OSM maps
  draining into the way instead (`upstreamKm`: the way, every way ending on one of its nodes but its
  last, and theirs, each once), a measure of its basin the build has before the catchments, which
  read the carved water. The Vinca branch shows 6–11 m of open marble gravel below
  250 m and 4–6 m up to 400 m; from 500 m its bed is under closed canopy. Its way from the source
  under the Garnerone down to Vinca (mean 826 m) is a beech-wood gully with 3–6 m windows of bed,
  so it gets 4 m. The Caldanella runs 15–16 m between walls at Equi and 5–9 m of boulders down to
  Monzone. The Solco di Equi (dry, 5–7 m of gravel in the gorge) and the other named streams keep
  4 m. The wooded torrents' canopy gaps show 3–10 m of bed over a LiDAR floor of 7–7.5 m (issue
  #17). The Pesciola, the larger branch where it meets the Bardinello (its last way 797861233 ends
  with 17.98 km² against the Bardinello's 14.96, which is drawn 6 m), runs under closed canopy all
  its course, and the 2010 orthophoto's gaps show 7 m of bed at 797860993 (−6064, −1211), 8 m at
  797861030 (−6281, −698) and 797861109 (−6485, −9), 10 m at 797861231 (−5916, 1052) and 7 m at
  797861233 (−5550, 1172), over a LiDAR floor of a median 8–9 m (issue #18): a wooded torrent's,
  which it joins by its name, as the Rosaro's streams do, since a rule by catchment alone would
  widen the Aulella above 350 m and the Mommio above 775 m, measured narrow. The Aulella's 288 m
  lies halfway between way 788514356 (282.2 m), its last under the Tassonaro's mouth, and 788514364
  (294.3 m), the first of the gorge above it; past its first big
  tributary over Casola, at 350 m, its floor narrows to a headwater's (LiDAR 4–6.5 m against 6–8 m),
  and the Mommio's between 766 m (way 788514696) and 782 m (788514702). The Bardine's classes part
  at its tributaries' mouths (issue #18): its 85 m lies halfway between way 790365291 (87.8 m), its
  last above the Fosso del Lombardello's mouth, and 790365292 (81.8 m), the first below it, where
  its gravel bed widens to the Aulella valley's (a median 27 m against 15 m above; its LiDAR floor
  17.5 m, the Aulella valley's 15.5); its 145 m between 797861302 (141.0 m), its first below the
  Bardinello's mouth, and 797861301 (149.5 m), its 3.6 km² head; the Bardinello's 154 m between
  797861257 (150.4 m), its first below the Torrente Pesciola's mouth (33 km² there), and 797861254
  (156.9 m, 15 km²); and its 267 m between 797860930 (265.7 m), where the Canale Caldia brings it
  to 9.3 km² and its LiDAR floor widens from a headwater's 6 m to the wooded torrents' 7–7.5 m, and
  797860907 (268.9 m, 7.0 km²). On the 2010 flight the Bardinello's wooded reach is under closed
  canopy at 9 of 14 sections, its gaps showing 3–9 m of bed over a LiDAR floor of 7 m. The 2023
  orthophoto shows the Bardine narrower than the 2010 one, its bars grown over: 6–10 m of water in
  a 6–25 m bed below Bardine, 3–8 m in a 5–12 m one above. The Osca's and the Penolo's classes part
  at their tributaries' mouths too (issue #19): the Osca's 110 m between 789355086 (110.9 m), its
  last in closed woods, and 789355090 (109.0 m), its first below an unnamed stream's mouth (node
  7380642386), where its bed opens; its 261 m between 789355149 (253.5 m), its first below the
  Canale di Borra Grande's mouth (node 7380643617), which takes it from 4.9 to 7.4 km² and widens
  its LiDAR floor from a headwater's 6.5 m to 16–17 m, and 789355154 (269.3 m); the Penolo's 93 m
  between 789354987 (89.6 m), its first below the Canale della Zoppa's mouth (node 7380640243,
  12.9 km²), where its gravel opens, and 789355011 (95.8 m), its last in a 5–9 m rocky bed; its
  202 m between 789354799 (199.3 m), its first below an unnamed stream's mouth (node 7380637631,
  8.3 km²), where its LiDAR floor widens from a headwater's 4–6 m to 7–10 m, and 789354800 (204.3
  m, 7.7 km²). The lower Aulella keeps the valley class down to Aulla. The Bagnone's classes part
  at its tributaries' mouths and at the LiDAR's end (issue #22): the Bagnone's 288 m lies halfway
  between 791686499 (295.4 m), its last way above the Redivalle's mouth (node 7401262182, which
  takes it from 28 to 45 km²), and 791686470 (281.2 m), its first below it, and its 870 m between
  791686823 (901.8 m, 2.5–3.0 km²), its last above the Canale di Paitino's mouth (node
  7401257538), and 791686819 (838.2 m, 5.5 km²); the Redivalle's 434 m between 791686782 (444.1 m,
  4.4–4.5 km²), its last above the Fiumenta's mouth (node 7401262958), and 791686760 (423.9 m,
  7.9–8.0 km²), where its canopy opens; its 763 m between 791686950 (720.1 m), its last way with
  LiDAR ground, and 791686986 (805.4 m), the first wholly on the 10 m DTM; the Acquetta's 648 m
  between 791686856 (627.4 m) and 791686875 (668.5 m) likewise. The Bagnone's gravel bed shows on
  the 2010 orthophoto in 9 open sections below the Redivalle's mouth (13–26 m, median 17), and its
  canopy hides it above (3–6 m of bed in the gaps of 4 sections); the Redivalle runs 7–15 m of open
  gravel below the Fiumenta's mouth (6 sections) and shows 3–10 m of bed in the gaps of its wooded
  reach, read on the 2023 orthophoto (6 sections). Comano's part (issue #23) adds two thresholds
  (`TAVERONE_BED_NETWORK`, `ROSARO_WOODED_BELOW`), read on the 2023 orthophoto (rt_ofc.5k23.32bit,
  20 cm; the 2010 flight, rt_ofc.2k10, is blank on the lake by Comano, so the 2023 flight is the
  part's, and the 2010 one a second look at the Taverone's reach above 450 m, 5–28 m of gravel,
  median 18, at 5 of 6 sections) at 30 sections of the Taverone and 12 of the Rosaro, 5 m ticks
  across the line, about 2 m a reading. The Taverone's 32 km of watercourse lie halfway between
  790836628 (34.3 km, 7.0 km²) and 790836648 (29.6 km, 6.3 km²), the first above the Canale
  Ferneda's mouth, and its heads' 3–8 m of rocky bed (5 of 12 sections, the rest under closed
  canopy) take a named stream's 4 m; so does its east branch above the Torrente Luscignano's mouth
  at Comano, from 790837435 (26.7 km, 6.3 km²) up, against 790837413 (68.2 km, 15.7–16.4 km²) below
  it: closed canopy at 29 of 30 sections 100 m apart (6.3 down to 3.4 km²) on the 2023 flight, a 3–4
  m glimpse of rock at the 30th (790837447), and 3–6 m of rocky bed (median 4) at 10 of them on the
  2010 flight, the rest hidden. The branch's ways of 3.9–6.3 km² lie at 526–706 m of mean ground, no
  higher than the north branch's 790836628 of 7.0 km² (707 m), so a threshold on mean ground (720 m,
  until issue #23's review) gave all 2.3 km of them the river's class. The Rosaro's 1,026 m lies
  halfway between 790403970 (1,006.2 m, 5.4 km²) and 790403977 (1,046.6 m, 1.7 km²; the D8 brings
  the 3.4 km² of 790403967, the way above it, down another line to 790403970). The Taverone's north
  branch, 790836434…790836518 (389–520 m, 15–17 km², 53.6–62.3 km of watercourse, bed hidden at 3 of
  6 sections, 5–6 m at 2), takes the river's class over a LiDAR floor like the main stem's (11 m,
  median of 12 stations below 460 m; 13 m of 43 between 460 and 700 m), as it drains as much as the
  main stem's open bed at Comano. Pontremoli's sections are the span of the 2010 orthophoto's gravel
  across OSM's line (bright, unsaturated pixels, gaps of 2.5–6 m bridged, and on the Gordana and the
  Magra the dark water between bars counted), read at 20 stations on the Gordana, 21 on the Verde
  and the Monia, 27 on the Teglia, 19 on the Caprio and 17 on the Magra, each under canopy counting
  none; its classes part where the canopy closes, at the Caprio's river polygon and at the
  Rocchetta's tail (issue #24): the Gordana's 276.6 m between 788274457 (275.3 m), the last way of
  its loop with a bed (15.8, 6.8 and 6.5 m), and 788274458 (277.9 m), the first under closed canopy
  (3.5 km²); the Caprio's 188.6 m between 791685039 (173.5 m, 36 km²) and 791685031 (203.7 m, 31.5
  km²), the first of its wooded course; the Teglia's 341.3 m between 793968760 (331.9 m), where its
  7 km² stem turns up to the Bacino della Rocchetta, and 793968752 (350.7 m, 55 m long), its last
  way before the lake's tail (352.9 m); the Verde, the Monia and the Magriola take none. The Fiume
  Magra is one way across the part, so one mean ground and one pair: its 25 m of water stands as
  before and its bed is the OSM river polygon's, which ends at y 24709, 1.3 km short of the part's
  north edge; the 2010 orthophoto's gravel is 10–15 m wide at Pontremoli's old town and over 100 m
  from Groppoli to Villafranca (17 sections), and 6–42 m in the stretch above the polygon, which the
  one pair gives the same 25 m of water. The Cisa's part (issue #25) reads the same orthophoto at 4
  px a metre in sections 80 m across (the gravel's span, the water inside it where it shows, to
  about 2 m), 100 m or more apart along each stream's built line, and cuts the three streams it
  holds by mean ground (`water-sizes.ts`): the Verde at 308 m (`VERDE_WIDE_ABOVE`, between the
  Pontremoli part's 788545716, 303.7 m, and 788545732, 312.1 m) and at 1,003 m (`VERDE_HEAD_ABOVE`,
  between 788545908, 989.6 m, its first way with an open boulder bed, and 788545899, 1,017.1 m,
  1.5 km² there, the last of the four heads above it); the Magra at 281 m (`MAGRA_WOODED_ABOVE`,
  between 86161807, 180.0 m, which runs 28 km from Previdè to Aulla's Magra as one piece and keeps
  the river's 25 m, and 789857904, 381.6 m, the last of the 40 ways of its headwaters); the
  Magriola at 611 m (`MAGRIOLA_WOODED_BELOW`, between 788546523, 636.5 m, 6.4 km², the last way
  under closed canopy, and 788546406, 585.8 m, 7.9 km², the first where it opens), at 385 m
  (`MAGRIOLA_BED_BELOW`, between 788546038, 391.1 m, 14.1 km², and 788546033, 379.4 m, the first
  below the tributary that takes it to 18.5 km²) and at 274 m (`MAGRIOLA_OWN_BED_ABOVE`, between
  788545725, 276.5 m, and 788545700, 271.6 m, which run on the Magra's gravel and keep Pontremoli's
  named stream's 4 m). `water.map-test.ts` asserts each pair. The Zeri's part (issue #26) reads the
  2023 orthophoto (`rt_ofc.5k23.32bit`, 20 cm) at 4 px a metre in sections 80 m across, the gravel's
  span and the water inside it where it shows, to 2–3 m, on stations spread over each way's mean
  ground. The Torrente Gordana's 9 sections at 376–489 m, its gorge under 33–44 km², lie under
  closed canopy at 8 and show a 5 m rocky gap at the ninth: a named stream's 4 m, as in Pontremoli's
  part. From 508.6 m up, in the valley below Zeri, 13 of its 16 sections (at 509, 520, 526, 531,
  546, 556, 559, 563, 566, 583, 599, 620, 632, 641, 642 and 670 m) show a bed of 6–20 m, and 3 are
  closed: the open bed's class, 7/7/2.5, from 498.6 m (`GORDANA_OPEN_ABOVE`, halfway between
  788274091 at 488.6 m and 788274102 at 508.6 m), as the lower Gordana's. The Torrente Teglia's 9
  sections at 445–575 m (4–13 km²) show 4–6 m of rock at 4 (median 5), the rest hidden: a named
  stream's, its class unchanged. The Torrente Verde's 8 sections at 807–1,003 m (807 8 m, 840 12,
  883 8, 899 14 and 10, 918 28, 946 22, 988 15; median 13, water 3–6 m), with the Cisa's three at
  885–990 m (8, 10 and 11 m), have a median of 11 m, against the wide bed's 20 m below (788546026 at
  792.6 m: 15 and 20 m on two readings): its boulder bed narrows at 800 m, halfway between 788546026
  and 788546018 at 807.4 m, to the open bed's class 7/7/2.5, and the wide bed's 7/10/2.5 covers
  308–800 m (`VERDE_OPEN_ABOVE`; a class of its own, 4/5.5/1.5, which the first readings suggested,
  was not taken, as a blind re-measure favoured 7/7). Its heads above 1,003 m (8 sections at
  1,056–1,398 m) show one 8 m gap, a fall's rock, the rest closed: a named stream's. A second
  reader, blind, read 3 of the Gordana's gorge sections at 5–6 m, 1 of the Teglia's 9 at 6 m and
  none of the Verde's heads, so every named class holds on both readings. No photo shows a depth:
  the classes' own stand. The Magra's wooded torrent takes the
  Pesciola's class: 22 sections at 392–696 m show 5–10 m of rocky bed (median 6) at 6, the rest
  under canopy, and its last way, 789857904, opens to 15–25 m of gravel round 4–5 m of water at
  Previdè's bridge (3 sections, one piece of 130 m, so no class of its own). Below that the one
  way 86161807 runs a rocky bed of 8–15 m over its first 5 km in the part (10, 12, 10 and 8 m at 4
  of 5 sections, one under canopy), narrower than the 25 m it keeps: a known limit
  of a one-piece way, which `waterSize` sees as one mean ground
  ([Known data limitations](#known-data-limitations)). Each section is read with a metre ruler across
  the stream, and the LiDAR floor is the uncarved DTM's width 1 m over the thalweg, found within 6
  m of OSM's line, at stations 150 m apart. In Liguria, where Regione Toscana's recent photos
  stop, the widths are read on the NC5's watercourses (Area bagnata di corso d'acqua and Alveo,
  1:5000: WFS `M2052`, layers `L6896`, `L6919` and `L6920`), each a channel between its banks
  (issue #20). The Amola's classes part where its bed opens and closes: its 77 m
  lies halfway between 206634001 (117.7 m), its one way from its source at (−13276, −153) to the
  foot of its hills at (−14524, −3411), and 917637857 (36.9 m), its first on the plain, where the
  NC5's riverbed widens from a 3–10 m channel to 15–30 m; its 22 m between 238383122 (29.3 m), its
  last on the fan, and 238383121 (14.6 m), whose NC5 channel to the Magra is 4.8–7.3 m (OSM's
  `est_width` 3.5). The Durasca, which OSM draws as a line through woods that may hide its banks,
  drains 13.5 km² at the Vara, within the Pesciola's 8.9–18.0 km², and takes the wooded torrents'
  class as the Pesciola does. The Calcandola keeps a named stream's 4 m: its LiDAR floor in
  Fosdinovo's woods is a headwater's (median 6 m), and on its fan the OSM river polygon draws the
  10–40 m of gravel the 2010 flight shows dry but for a 2–4 m channel (below). Liguria's DTM, 5 m
  cells of whole metres interpolated from the NC5's heights, shows none of these channels, so their
  depths are the classes' own. Other rivers would be 2.5 m deep with the stream widths.
- **Rail**: `railway=rail` (the Lucca–Aulla line), with bridges and tunnels, moved onto the
  CTR's tracks next ([section 4](#4-the-rail-on-the-ctr)).
- **A line's vertices** (roads, water, rail, barriers; `lineVertices`): of two nodes in a row that
  round to one 0.1 m point (the grid the map is written on), the one another way shares stays,
  else the first, so no shipped line repeats a vertex and a junction keeps the id the road graph,
  the catchments and the culverts join by. An edit glued four streams' junctions 0.008–0.073 m
  from their next node in fivizzano (the Torrente Mommio's twice).
- **Buildings**: the surveys' wherever they map the ground, OSM's elsewhere (an OSM building is
  dropped when its centroid lies in any survey's mapped area, or where it shares half the smaller
  one's area with a surveyed building, below), each building once. OSM's castles and forts
  (`historic=castle` or `fort`, `building=castle` or `fortress`, `fortified` in `building-features.ts`) stay
  wherever a survey maps the ground, dropped only where a surveyed building takes half of one (the
  user's choice, issue #20): a survey may keep one among its monuments rather than its buildings,
  as the NC5 keeps the Fortezza di Sarzanello (OSM 89665866, `historic=castle`), which its mapped
  area dropped, so the map had no fortress there. On the part's first build the rule brought in
  Sarzanello, Bibola's ruin, three of Sarzana's wall pieces and Aulla's Fortezza della Brunella, of
  whose ring 6% had been built before; the Firmafede, Arcola's castle and the others the surveys
  map stay theirs. An OSM outline tagged `building=no` (it says the outline is none) or
  `building=roof` (a canopy open at ground level,
  which the surveys leave out too) is no building (`isBuilding` in `features.ts`, as `bridge=no`
  is no bridge), and an area tagged with one keeps its kind: Lunigiana's extracts hold 2 of the one
  and 15 of the other, and the map drew 4 as closed 6 m blocks, among them the restaurant
  compound by Canepari (way 1496142522, `amenity=restaurant`), 2,060 m² over its house, garden,
  sheds and drive, whose house's top it buried by 1.3 m. The Manuzzi's two surveyed open roofs
  retain their mapped outlines and draw above the ground instead of standing as solid buildings.
  Open roofs do not replace the land cover used to scatter trees.
  - **One record**: each adapter reads its source into `Survey` (`ctr.ts`): its buildings
    (`SurveyBuilding`: id, what the source says it is
    ([section 13](#13-building-types-building-evidencets-building-typests)), the surveyed eave
    elevation or height where there is one, the outer ring and its holes), its road
    surfaces (`RoadArea`: rings, asphalt or dirt, a street name) and the outer rings of the area
    it maps. The build reads that record alone (`readSurveys` in `surveys.ts`), so a new source is
    an adapter, not a change through the pipeline.
  - **The priority**: `readSurveys` merges the surveys in the order of their precision and age, the
    CTR 1:2000 of 2019, then the DBT 1:2000 (2010), then the CTR 1:2000 of 2009, then Liguria's NC5
    1:5000 (2018), then the CTR 1:10 000 of 2010 (`bySourcePriority`), and OSM stands where none maps
    the ground; Tuscany's surveys stop at its border and the NC5 at Liguria's. A source's
    building or road surface is kept where no source before it maps the ground, by the centroid of
    its outline or outer ring, and a building only where it also shares less than half the
    smaller one's area with every building an earlier source keeps (`apartFrom` in `overlap.ts`,
    for OSM's buildings too); every source's mapped area is kept: the newer, finer survey wins
    wherever two overlap, and a building is kept whole or left out, never cut at another survey's
    edge. The overlap is counted on a 0.25 m raster from (0, 0) (`fillPolygon`), holes excluded:
    the mapped areas alone kept an earlier source's building outside its own area twice, each copy
    at its own height, as along the 2019 CTR's edge, where OSM drew a building over a CTR unit
    beside the `AZR`, or at the Liguria border, where a 2019 house kept its NC5 copy (main's map
    held 46 such pairs, 42 of them an OSM building over a 2019 unit and 4 a 2019 unit and a DBT
    one, and Fosdinovo's part brought 28 more). A centroid test would miss a later building over
    smaller kept ones (OSM's 700763305, 646 m², over 10 CTR units) and drop a ring wrapped round a
    house's
    corner it shares no ground with (the 2009 ruin −846894537277171, which stays). Two buildings of
    one source may still stand on each other, as the 2019 CTR's volumetric units do. The platforms
    alone go by the 2019 sheets' mapped area: theirs is the only rail the build reads
    (`ctr-rail.ts`), so OSM's platforms stand wherever those sheets do not map. The 2009 sheets draw
    lucido's Carrara side, where OSM drew it before (OSM's church 700633221 at (−442, −4844) gives
    way to a 2009 unit beside it). Most of the map's buildings are the 2019 CTR's and the NC5's,
    OSM's standing only where no survey maps.
  - **The ids**: a survey's building has a negative id, so it never meets an OSM id, unique over
    every source and section (`survey-ids.ts`): −(local + 2³² × slot). The slot is the source
    (`SOURCES`: the 2019 CTR 1, the DBT 2, the 2009 CTR 3, the 1:10 000 4, the NC5 5) × 2¹⁶ plus
    its section's code, fixed by the section's name alone, so adding a part never renumbers a
    building another part holds: a 1:2000 sheet's section, 23D, is 23 × 26 + 3 (`sheet2k`), a
    1:10 000 section, 249020, 249 × 16 + 2 − 1 (`section10k`), an NC5 1:5000 element, 248082,
    its section's code × 4 + 2 − 1 (`element5k`), and a DBT comune's ISTAT number, 045014,
    45 × 512 + 14 (`comune`, provinces under 128). Sheets 23D11, 22D11 and 24C11, whose ids would collide without
    the section, differ. The local number, under 2³¹, numbers the record within its sheet or
    section: on a 1:2000 sheet, its number × 10⁵ plus the layer's base (`AED` and `AE_a` 0, `AGE`
    and `ML_l` 5 × 10⁴) plus the record's index; in a 1:10 000 section, the layer's base (`AE_a` 0,
    `ML_l` 5 × 10⁶) plus the record's index; in the DBT, RT's own serial (the last 8 digits of
    `un_vol_id`, or of `suolo_id` for an artefact, from 10⁹), not the record's place in the file,
    which moves with the box a part cuts the comune's layers to; in the NC5, the serial of the
    feature's `classref` (a minor building's from 10⁹). A record's further polygons step by
    10⁷ (10⁸ in the DBT). The largest slot, 2²¹ − 1, keeps every id a safe integer
    (2²¹ × 2³² = 2⁵³). So 23D11's `AED` record 0 is −(11 × 10⁵ + 2³² × 66,137) =
    −284,056,253,155,552.
  - **The looks kept**: the low 32 bits of a survey's id are its local number (`id | 0` is
    −local), which for the 2019 sheets is the whole id their buildings had before the sources and
    sections were added. Every look the renderer draws from the id ([its roof, colours and
    windows](architecture.md#buildings)) reads those bits alone (`hash01` truncates a seed to
    int32), so the 2019 buildings kept theirs, where an offset of 10⁸ would have changed most.
  - The 2019 CTR's buildings are the `AED` volumetric units plus garages and ruins from `AGE`; the
    old schema's, its `AE_a` units plus the ruins `ML_l` draws as closed lines (code 0205; an open
    one, a wall stub, makes no footprint; a ring sharing half its area with a unit of its sheet,
    the unit's outline again, none), with no garages. Each unit is one building: a terrace
    of houses becomes one building per house, each with its own height and roof. Not buildings here:
    overhangs, canopies, tents, porticoes, loggias and semi-basements.
  - The DBT's buildings are its units standing on the ground (`un_vol_por` 01; not those over
    porticoes 03, underpasses 04 or covered passages 09, open at ground level, nor the
    semi-basements 08, under it); loggias and pressurised tents are no buildings. The greenhouses,
    silos and transformer cabins of `020201_mn_ind`, which no unit holds, are buildings too.
  - Height: the surveyed eave elevation (the 2019 CTR's `Qt_grmax`, the old schema's `Quota_gr`, the
    DBT's `un_vol_qe`, an artefact's top `mn_ind_qe`) minus the lowest ground under the footprint
    (see `z0` below), when that comes to 1.5–45 m. Otherwise the DBT's own height of the unit over
    its foot (`un_vol_av`) where that is 1.5–45 m, else its type's typical height (`TYPICAL` in
    `building-types.ts`), as for the 2019 CTR's garages and ruins and the old schema's ruins, which
    carry no elevations. The surveys' ground elevations are not used: the 2019 CTR's
    disagrees with the LiDAR on a quarter of the units, and the LiDAR decides where the walls start.
  - A surveyed building inside an OSM footprint takes that building's name, its storeys where they
    are tagged and what its tags say it is (the bell tower of San Prospero is an OSM tower), but a
    named use a surveyed unit inside the same footprint claims itself: where the CTR maps the church,
    the other units in an OSM church outline are the houses around it (Tenerano, Vinca, Viano).
  - OSM buildings (outside the surveys' areas and off their buildings: 448 of lucido alone's
    6,388, mountain huts and quarry sheds among them; no `building=no` or `building=roof`): height
    is the `height` tag clamped to 2.5–22 m (a tag of 0 is none), else 3 m for each of
    `building:levels`, else the type's typical height.
  - The **stone cores** (`STONE_CORES` in `stone-cores.ts`; discs traced on the 2010 orthophoto: the
    dense blocks around the church or castle) say which homes are old where no dated footprint does
    ([section 13](#13-building-types-building-evidencets-building-typests)). The cores are Monzone
    Alto, Aiola, the Castellaccio, Gragnola's borgo by the Lucido and the Castello dell'Aquila, Equi
    Terme's old village under the church, Viano, Pieve di Viano, Campiglione, Vezzanello, Colognola,
    Terma, Isolano, La Rocca di Monzone, Monte dei Bianchi, Mezzana, Fazzano, La Giunca-Mozzano,
    Folegnano, the borgo west of Pian del Molino, Cortila, La Traggiara, Codiponte's borgo south of
    the Aulella, Casciana, Vinca's borgo around Sant'Andrea and its upper street, Tenerano's ring,
    Ugliancaldo's castle ring and its borgo down the ridge to Sant'Andrea, and Argigliano's borgo
    below Santa Maria. Fivizzano's 18, each traced as an outline on the 2010 orthophoto's crops
    (checked on 2023's) with the built buildings over it and each disc the smallest, to 5 m, that
    holds the outline's buildings: Fivizzano's walled town in four discs (OSM maps no city walls:
    they are traced), Verrucola's fortress with the church below it and its borgo, Casola's borgo
    round Santa Felicita in two, Soliera's castle borgo and its borgo along Via del Convento,
    Gassano's and Moncigoli's borghi round their churches, Mommio's in three, Pugliano's round its
    two churches and Pieve San Lorenzo's by the station and round the pieve. Mommio's third disc,
    its eastern lane's row, is untraced, and Pieve San Lorenzo's two are grown past their outlines
    (55 and 65 m to 70 and 75 m), so that each borgo carries its hamlet's one age (below).
    Fosdinovo's 29, traced as Fivizzano's (Castelpoggio's on the 2023 orthophoto and checked on
    2009's, as the 2010 flight has no image there): Fosdinovo's borgo in five discs, from Piazza
    Cairoli up to the Castello Malaspina on its crag and the houses at its gate (OSM's castle,
    relation 16127043, is 13 CTR house units and 3 towers there),
    Ponzanello's in three (its castle, a ruined ring in the woods with no building, gets none),
    Tendola's in three, Marciaso's ring on its knoll, Pulica's in two, Bardine's old houses north of
    its node (its outline's 45 m grown to 65 m to carry the hamlet, 11 newer houses along the road
    with it), Bardine di San Terenzo's borgo on both sides of Via Verdi, San Terenzo Monti's in
    four, Ceserano's in five (the western borgo round San Bartolommeo, the old houses above the road
    and the eastern borgo's three), Gignago's along Via Gignago and Castelpoggio's in three. Aulla's
    37, traced as Fivizzano's (on the 2010 flight's crops, checked on 2023's): Aulla's borgo inside
    Via Nazionale's bend, the blocks on Via Apua and the houses above the Aulella in three (the
    regular radial blocks of the rebuilt town between Via Don Minzoni and Via Pisacane, the
    courtyard school by San Caprasio and the buildings that replaced older ones by 2023 are new,
    and two houses on Via Mastro Andrea, in a terrace block the school outvotes, get no
    disc), Podenzana's castle, the houses at its gate and its old hamlet in four, Tresana's castle
    ruins and borgo in two, Villa di Tresana's castle and borgo in three, Lusuolo's castle and borgo
    in four, Terrarossa's church, blocks and castle in seven, Licciana Nardi's borgo and castle in
    seven, Monti's castle and borgo in four and Bastia's castle and borgo in three. Sarzana's 39
    (issue #20), each core an outline traced on the built buildings (Regione Liguria's NC5 in
    Liguria) with OSM's city walls, gates and castles over them, each disc the smallest, to 5 m,
    that holds its slice of the outline's buildings (cut along the outline's long axis), but where
    grown: the 2010 flight reaches Santo Stefano, Caprigliola, Albiano and Bibola; Sarzana, Ponzano
    Superiore, Falcinello, Trebiano and Bolano only the 1978 one (`rt_ofc.10k78`, CC BY), which
    shows the old fabric but is misregistered on the hills, so the line is the buildings'; and no
    Regione Toscana photo reaches Vezzano or Arcola, traced on the NC5's footprints and OSM alone
    (Regione Liguria's AGEA photos carry no licence and are not used). Sarzana's walled town in ten
    discs, from Porta Parma to Porta Romana and the Fortezza Firmafede, inside the streets named
    after its bastions and the squares on its walls and moats; Santo Stefano di Magra's borgo in
    three; Ponzano Superiore's ring in two and Falcinello's borgo in three, each grown till it
    carries its hamlet's age (71 of Ponzano's 135 buildings, 73 of Falcinello's 136); Vezzano
    Inferiore's in three and Vezzano Superiore's in two; Arcola's castle, Torre Pentagonale and
    borgo in six; Trebiano's in two; Caprigliola's within its walls in three; Albiano Magra's old
    village round San Martino, 500 m north-east of its OSM node on the plain, in two; Bolano's in
    two; and Bibola's ring borgo round the castle's ruins. Ponte di Arcola and Romito Magra,
    20th-century towns on the plain, take none. And one disc on each fortress OSM maps where a
    survey keeps none among its buildings, built from OSM since issue #20 (above), on its centroid
    as Castello dell'Aquila's: the Fortezza di Sarzanello's (40 m) and the Fortezza della Brunella's
    at Aulla (35 m). Bagnone's 11 (issue #22), traced as Fivizzano's (on the 2010 flight's crops,
    checked on 2023's, each disc the smallest, to 5 m, holding its slice of the outline's
    buildings): Bagnone's arcaded borgo above the Torrente Bagnone's bend in one disc (95 m, 75 of
    its 145 buildings in the outline, the whole cluster stone), Castiglione del Terziere's old
    village round its castle (its outline's 60 m grown to 75 m to carry the hamlet, 37 of its 72
    buildings), Malgrate's borgo and castle, Virgoletta's ridge borgo in three discs (its 210
    buildings, over 200, keep the core split), Treschietto's borgo and its hamlet of Castello in one
    each, Vico's old houses (its outline's 55 m grown to 75 m, 57 of its 110 buildings) and
    Corlaga's lower houses and its row up the lane to the church: 602 buildings turn stone, all
    inside those villages (the commit that traced the discs said 506). The ruin of Treschietto's
    castle, 370 m west of its borgo, has no house near it, and gets no disc. Comano's 9 (issue #23),
    traced as Bagnone's on the 2023 orthophoto alone, the only one of Regione Toscana's 1:2000
    flights that reaches the part, and checked on the 1978 one (`rt_ofc.10k78`, CC BY), which shows
    which fabric is old: Comano's San Giorgio and the row west of it on the road (its outline's 17
    buildings in a 35 m disc, grown to 160 m so that the borgo carries its hamlet: 98 of the
    hamlet's 189 buildings stand in it, and its newer houses along the road turn stone with them),
    Crespiano's borgo round Santa Maria Assunta in the Taverone's bend, Camporaghena's whole village
    on its slope and Torsana's in one disc each, and Sassalbo's dense borgo in
    five discs, a cluster that keeps its core split.
    The coast's 16 (issue #21), each core an outline traced on the NC5's footprints with OSM's
    walls, churches and castles over them, in Castelnuovo Magra on the 2010 flight
    (`rt_ofc.2k10`, CC BY), in Fontia on 2009's (`rt_ofc.2k09`) with 1978's (`rt_ofc.10k78`), in
    Ortonovo and Nicola on 1978's, in Ameglia on 1954's (`rt_ofc.10k54`, IGM-RT, CC BY), whose
    flight shows the ring of the castle hill, and in Montemarcello on the footprints alone,
    since that flight stops 50 m north of its lanes; Regione Liguria's AGEA photos carry no
    licence and were not used. Each disc is the smallest, to 5 m, holding its slice of the
    outline's buildings cut along its long axis (a disc is tested on a building's centroid):
    Montemarcello's grid of lanes in two discs (97 buildings in the outline), Ameglia's ring
    borgo and the terrace row up to the road's bend in three (77), Castelnuovo Magra's long
    borgo between its ring roads in four (82), Ortonovo's ring in two (43), Nicola's ellipse in
    three (29) and Fontia's in two (61), but where an outline's slices would not carry their
    block: the pipeline gives one age to each group of up to 200 buildings within 25 m of each
    other, and each terrace block within 6 m takes its majority, so Ameglia's ring (86 stone
    houses against the 101 newer ones its lanes join it to) and Ortonovo's (44 against 49)
    came out new whole (simulated over the built map's buildings). Ameglia's west disc grew
    from 55 to 75 m and Ortonovo's ring from 45 to 60 m, the least that flips each block. Pontremoli's 41 (issue #24), traced as Fivizzano's (on the 2010
    flight's crops at 4-6 px a metre, checked on 2023's): the old town in six discs between the
    Magra and the Verde, along Via Garibaldi, Via del Piagnaro, the Duomo and Piazza della
    Repubblica down to Via Cavour, the Castello del Piagnaro's courtyard buildings and the
    statue-stele museum in a seventh, and the east bank's terrace chain from the Magra's bridge to
    the station in nine; Villafranca's borgo along Via Borgo and the SS62 in four, each disc grown
    25 m past its outline's so that the 169-building hamlet it stands in is old (the outline
    holds 64 of the cluster's 169 buildings and the discs 95, over half); Filattiera's hill borgo,
    200 m east of its OSM node, in four; Mulazzo's ridge borgo and the lane down Via Costigliolo in
    nine; Montereggio's street in four; and Filetto's round Piazza Immacolata in three, whose east
    side lies past the x -13500 seam, in Bagnone's part. Of the issue's Castevoli and Groppoli,
    Borgo's disc stands for the one and none for the other. Castevoli's OSM node stands in closed
    woods, 300 m from the nearest house, so its old core is the castle borgo at Borgo (the castello
    di Borgo, OSM node 1466763310, 15 m from Borgo's place node 1003621996): one 35 m disc holds 24
    of the outline's 25 buildings and turns the cluster's 33 old. Groppoli's old nucleus, two
    terrace rows and the blocks round their courtyard (8 houses), gets none: the smallest disc that
    holds it alone, 30 m, turns none old, as the 64-building roadside cluster it stands in takes
    its new majority, and it takes 80 m of disc to turn the cluster old, 59 newer houses with
    it. The Cisa's 21 (issue #25), traced as Pontremoli's (an outline on the 2010 orthophoto's crops
    at 2–4 px a metre with the built buildings over it, each disc the smallest, to 5 m, holding its
    slice of the outline's generic buildings, cut along the outline's long axis to at most 80 m a
    disc; the buildings are the CTR 1:10 000's of 2010 and OSM's; none of the seven clusters reaches
    200 buildings, so the hamlet rule below applies to each): Montelungo Terme's old core between
    the SS62's hairpins in one disc (the cluster's 21 buildings, 19 held, turn old);
    Groppodalosio's upper block in two discs (40 buildings, 23 held) and its lower row in two (15
    buildings, 8 held, a one-building margin over the majority); Cavezzana d'Antena's nucleus in one
    (6 of 6); Guinadi San Rocco's in four (a cluster of 83: the three discs on its traced outline
    hold 39, 3 short of the 42 the majority needs, and the disc on the interlocked block west of the
    stream, 5 buildings, makes it 44; a disc on the newer west-end scatter, 12 houses, was dropped,
    as Pontremoli's part refused such growth at Groppoli); Grondola's in four (59 buildings, 47
    held); Cervara's in four (145, 110 held); and Bratto's in three (clusters of 40, 25 held, 3 and
    2). OSM's place nodes name Montelungo Terme and Guinadi San Rocco for the issue's Montelungo and
    Guinadi, and Montelungo inferiore, Gravagna and Vallingasco's scattered hamlets get no disc:
    their houses lie over meadows with no dense block of blank-walled stone. Zeri's 28 (issue #26), in 17 nuclei,
    traced as the Cisa's (an outline on a crop of the 2010 orthophoto at 0.4–0.5 m a pixel, checked
    on the 2023 one, with the built buildings over it, each disc the smallest, to 5 m, holding its
    slice of the outline's generic buildings, cut along the outline's long axis to at most 80 m a
    disc, its centre to 1 m). The hamlet rule below gives each cluster of up to 200 buildings 25 m
    apart its majority's age, so a nucleus is traced over the hamlet's whole old fabric and grown
    where it must hold more than half of its cluster; a cluster over 200 turns old by its 6 m
    terrace blocks. Zeri's village in three discs (241 buildings, over 200: 120 held, 50 %, and the
    terrace blocks turn 129 old); Coloretta's in two (182 buildings, 93 held: 2 over the 91
    needed); Adelano's in two, the west row grown to 25 m (28 buildings, 14 held, a tie, 18 with
    the grown disc); Bergugliara's in two (65, 41); Noce's in two (85, 47, and a cluster of 28 of
    its own, 26); Castello's borgo (78, 52); Chiesa di Rossano's in two, the ribbon grown (40, 31);
    Paretola's (57, 48); Valle's (75, 72) and the hamlet 340 m south-west of its node (52, 48);
    Bosco di Rossano's in four (184, 156); Castoglio's (89, 68); Piagna's (88, 67); Montelama's in
    two (53, 49); Tosi's (25, 23); Orneto's (35, 27); and Case Biagi's, grown to 45 m (29 buildings,
    28 held, from 13 held by the traced nucleus alone: 15 are needed). No disc: San Lorenzo (a
    nucleus of 7 beside the cemetery's cluster of 13), La Dolce (10 in a cluster of 28), Frandalini
    (26), Calzavitello (15 and 13), Case Bornia (18 and 13), Casa da Madalena (20), the scatter
    north of Zeri at (−29866, 21924) (82 buildings, none dense) and Villaggio degli Aracci's and del
    Rastrello's chalets, which are newer; Patigno is the cluster of Zeri's capoluogo. A
    second reader, blind, traced a draw of three discs afresh (Orneto's, Valle's and Case Biagi's)
    and agreed within 5 m of centre and radius, but for Case Biagi's, where the traced nucleus alone
    (13 of the cluster of 29) leaves the hamlet new and the disc turns it old from 40 m.
    `map.map-test.ts` checks that no modern home stands 5 m or more inside a disc's rim but those a
    dated footprint shows came after 1954. The newer houses along the main roads (Molina di Equi,
    Pian del Molino, the SR445 in Gragnola) stand in none.
  - Where no dated footprint says, a home is **old** in a core, and the buildings within 25 m of
    each other form a hamlet (`building-age.ts`; churches, towers, stations, ruins and plants count neither way): one of up
    to 200 buildings mostly in a core is old whole, so it never splits at a core radius. Bigger
    clusters (Gragnola, Codiponte, Mezzana, Equi Terme) keep the core split, but each terrace block
    (buildings within 6 m) mostly in it is old whole.
- **Areas**: landuse, leisure, amenity, railway platform, historic ruins, grassland and wood
  polygons, mapped to `AREA_KINDS`, plus pedestrian squares as `paved`; the sea, the beaches, the
  piers' and the breakwaters' come from the shore's own rules (below). OSM's platforms only stand
  where the 2019 CTR's sheets map no ground; elsewhere the CTR's replace them
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)): all three of OSM's here.
  An orchard of olive trees (`landuse=orchard` with `trees=olive_trees`) is an `olive` grove, and
  on Lunigiana one with no `trees` tag too, where its outer ring's mean ground lies below 600 m
  (`UNTYPED_OLIVES_BELOW`; higher up a chestnut grove is likelier): its such orchards all lie
  below it, and on the 2023 orthophoto most are olive groves. Cesena's 62 untyped orchards are
  Romagna's fruit, so its build passes no ground and they stay no area; an orchard of other trees is
  no area either. Mountain covers: `landuse=quarry` is `quarry`, `natural=bare_rock`/`rock` is
  `rock`, `natural=scree` is `scree` (mostly ravaneti, the quarries' marble waste),
  `natural=scrub`/`heath` is `scrub`, and `natural=fell`, `landuse=meadow`/`grass` are `grassland`.
  Water: `natural=water` with `water=river` (or `waterway=riverbank`) is a `river` polygon, the bed
  its river spreads over; with `water=lake`, `reservoir`, `pond` or `basin`, or no `water` tag, a
  `lake`, its level its `ele` when it has one (the rule is in [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)), but water with no `water` tag that a
  watercourse of its very name runs through (a vertex inside it) is that river's polygon (`riverOf`
  in `features.ts`, issue #20): OSM's lower Calcandola (way 814811500), held as a lake at its lowest
  edge node, 3.1 m by the Magra and up to 17 m under the ground the stream through it crosses, dried
  the stream's last 568 m, 1% of the polygon wet at the mean flow, where 52% is now and 91% in a
  spate. Of the 95 water polygons in Lunigiana's OSM, and those of the coast, Pontremoli and Cesena,
  it changes that one alone: Lago Fario and the Canale di Agnolo's reservoirs, which unnamed or
  other streams run through, stay lakes. Other `water` values are left out, and a `water` tag
  without `natural=water` is not water (the ruins of a reservoir by the south edge stay `ruins`).
  `natural=shingle`, a river's gravel, is `pebble`. Lunigiana's lakes and ponds include the
  Bozzetti pond at Equi, the quarry ponds by Cave Crespina, Lago Fario by Soliera, Lago Restì, the
  Arlia power station's forebay and the UCS's water bodies, some beyond the play area; its river
  polygons include the Tassonaro's mouth (whose waterways are the Tassonaro's and its tributaries':
  the Aulella runs 122 m west of it), the Rosaro's at Fivizzano, the Taverone's by Aulla, the
  Aulella's and the Bardine's above their meeting, the Magra's from the box's north edge down past
  Sarzana (the Vara's 135716629 and the Aulella's 172808472 among its waterways), the Vara's, the
  Calcandola's and OSM's lower Calcandola (above), and the Canale Lunense's two in Sarzana;
  Cesena's, 12 river polygons along the Savio, a basin and a reservoir. The UCS land cover adds its
  quarries, rock (`rock`), sparse vegetation (`sparse`), pastures (`grassland`), heath (`scrub`),
  the rivers' gravel (`pebble`), its water bodies (`lake`), its woods (`forest`, `conifer`,
  `mixed`: `WOODS` in `kinds.ts`), its olive groves (`olive`) and its vineyards (`vineyard`). The
  land cover's raster fills the woods first, broadleaf then conifer and mixed over it, and every
  other area over them by kind (`FILL` in `src/sim/map/raster.ts`;
  the minimap, the full map and `preview-map` paint in that order too, `fillRank`, grassland and
  residential land in the play area's grass, so a park over residential land shows as on the
  ground), so a UCS conifer wood inside OSM's forest makes it conifer, and a UCS wood holds only
  ground no OSM area claims. The vineyards and the olive groves come after the open covers (scrub,
  sparse ground, scree, rock, quarries), grassland, farmland and residential land, and a farmyard
  after them (a farm's yard, smaller than the land cover's half hectare), so both draw over the
  woods and those and under a farmyard, a park, a school, a cemetery, a pitch, a car park,
  industrial land, a square, a platform or a ruin ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts) has what the orthophoto shows
  where they overlap); they turn mostly meadow, and some forest and farmland, into olive groves
  and vineyards. The paving between a house and a road keeps to meadow and residential grass, as on
  the fields. The woods come cut on a 500 m grid
  on the local origin, each piece 4 m past its square so the maps paint no seam (`piecesOf` in
  `ucs.ts`): an area lies whole in every tile its outer ring's box comes within the halo of, so a
  wood across the valley, uncut, would lie whole in many tiles and swell each one. The surveys'
  asphalt road surfaces are added as `paved` areas: squares, lay-bys and station forecourts (most of
  the map's `paved` areas).
- **Pistes and lifts** (issue #26; `pistes.ts`, `lifts.ts`): the Zum Zeri ski area, by the Passo
  dei Due Santi. The user chose each piste as its OSM line widened to the cut the orthophotos show,
  and the lifts static: ropes on pylons with a station at each end, no chairs (issue #26).
  - **A `piste` area** (the 29th of `AREA_KINDS`, the 30th and last of `COVERS`: cover byte 29),
    from each OSM way tagged `piste:type=downhill`, called by `build-sources.ts` after
    `extractAreas`. The way is widened to its measured width (below), not the whole
    `landuse=winter_sports` polygon, so the woods between runs stay: a band of half that width
    either side (`band()` of `platform-lines.ts`, mitred), clipped to the built terrain's box like
    any OSM area. A band that crosses itself (a hairpin) is split at its middle vertex into two,
    recursively, with a 12-gon disc of 1.04 × the half width at the split to close the wedge the cut
    leaves outside the bend, since the cover and the tree masks fill each ring even-odd and OR
    across rings, and a ring that crossed itself would hold a hole. A closed way tagged `area=yes`
    is its polygon. `piste:type=uphill`, `nordic`, `sled`, `skitour` and `connection`, relations and
    the winter-sports polygon are no pistes, so Zum Zeri's one uphill way (155960934) is left out.
  - **The cover** fills after the woods and before every other cover (`FILL` in
    `src/sim/map/raster.ts`): a piste clears the woods under it, OSM's and the UCS's, and nothing
    else, so a piste band over a road's paving, a house, a field, a rock, a scree, a car park or a
    river leaves them theirs. Trees keep off it, as off every area that is no wood
    (`treeScatter`'s open mask). It looks and grips as grassland (`COVER_LOOK`, `COVER_SURFACE`
    "grass", the audio's "open", the minimap's grass), and cows and dogs treat it as pasture and
    open ground (`farms.ts`, [gameplay.md](gameplay.md)). Snow ignores the cover (`snowCoverAt`
    reads the height, the aspect and the slope), so a piste whitens with the snow line as the ground
    round it does ([weather.md](weather.md#the-seasons-snow-line)).
  - **The widths** (`PISTE_WIDTHS` by OSM way id; `PISTE_WIDTH` = 18 m, the table's median, for a
    way not in it) were measured on Regione Toscana's two summer orthophotos, `rt_ofc.5k21.32bit`
    (2021) and `rt_ofc.5k23.32bit` (2023), 20 cm, CC BY 4.0. The 2010 flight (`rt_ofc.2k10`) and the
    2024 one (`rt_ofc.5k24.32bit`) are leaf-off, with no contrast between the beech and the cut,
    and served for looking only. Transects every 10 m along each way (6 at least), ±60 m across it,
    sampled every 0.3 m on the photo's 1.5 m mean luminance (5 × 5 px): ground is open where it is
    over the Otsu threshold of the 1050 × 950 m crop (94 on 2021, 99 on 2023), gaps of 2 m or less
    are bridged, and the width is the run of open ground that holds the way's point or the nearest
    open sample within 4 m of it. Each flight's median per way, the two averaged and rounded to the
    metre, gives the width; the way lies near the cut's middle (median offset 0–5 m), so the band is
    centred on it. A threshold of 75 in place of Otsu's gave 14–53 m against 5–41 m: the cut's edge
    is the beech's soft edge, so a width moves by up to ±8 m with the threshold.

    | OSM way | stations | 2021, m | 2023, m | kept, m |
    |---|--:|--:|--:|--:|
    | 49049390 | 142 | 8.7 | 10.2 | 8 (legs below) |
    | 49049391 | 80 | 12.0 | 17.4 | 15 |
    | 49049392 | 77 | 18.3 | 19.8 | 19 |
    | 49049661 | 45 | 18.0 | 18.6 | 18 |
    | 49049664 | 17 | 18.0 | 20.7 | 19 |
    | 49049667 | 11 | 25.2 | 24.9 | 25 |
    | 49049669 | 44 | 18.0 | 49.5 | 34 |
    | 49049670 | 14 | 3.9 | 7.2 | 6 |
    | 49050073 | 33 | 24.6 | 22.5 | 24 |
    | 49050074 | 81 | 12.3 | 16.2 | 14 |
    | 283650351 | 90 | 16.5 | 15.0 | 16 |
    | 957148713 | 46 | 38.7 | 43.8 | 41 |
    | 49049394 | 6 | 49.2 | 4.8 | 18 (default) |

    A way whose cut changes along it has legs besides (`PISTE_LEGS`: from one of its nodes to a
    later one, a width of its own, and a 12-gon disc at the node where two widths meet closes the
    bend's wedge): 49049390 (1,302 m) is the one, and measured by the same transects, its stations
    split at the nodes 622380870 (69 m along it, the chair lift's second pylon) and 622380888
    (1,222 m):

    | 49049390's leg | stations | 2021, m | 2023, m | kept, m |
    |---|--:|--:|--:|--:|
    | 622380868 to 622380870 (69 m, the ski area) | 8 | 19.1 | 20.3 | 20 |
    | 622380870 to 622380888 (1,152 m, a forest track) | 118 and 122 | 8.0 | 8.7 | 8 (the way's) |
    | 622380888 to 622380890 (80 m, the Passo dei Due Santi's meadow) | 9 | 63.9 | 76.5 | 70 |

    The link 49049394, 46 m long at the base, has 6 stations and the two flights disagree, so it
    takes the default. 49049390's whole-way median, 9 m, is its forest track's, 6–10 m wide (1,152
    of its 1,302 m); one width for the way would clear two fifths of its ski-area leg, 20 m (the
    review of 2026-12-11), so the table takes a stretch of a way by two of its nodes. The meadow
    leg's 70 m is a floor, the transects reaching ±60 m, as 49049669's and 957148713's: they run
    along the open summit meadows, where the cut reaches the ±60 m of the transect (15 to 43 % of
    their stations), so their width is a floor of the open ground. The polygons, drawn over
    the 2023 orthophoto, follow the cuts with no hole and no gap on the bends.
  - **A `Lift`** (`MonzoneMap.lifts`, in the global file, not in the tiles), made by `lifts.ts` from
    each OSM way tagged `aerialway=<kind>` of a drawn kind (`LIFT_SHAPES`): `chair_lift`, `gondola`,
    `cable_car` and `mixed_lift` are ropeways (two ropes on 9 m masts), `drag_lift`, `t-bar`,
    `j-bar`, `platter` and `rope_tow` are tows (one rope on 6.5 m poles), and `magic_carpet` is a
    belt on the ground with no rope or pylon. `zip_line`, `goods`, an untyped `yes`, the `pylon` and
    `station` nodes, a lift with an end outside the play area (the cut would leave a station in the
    open and the ropes running on beyond the tiles) and a lift of one point are not drawn. Its `pts`
    are the way's first vertex, its `aerialway=pylon` nodes where it has any, else its vertices with
    a pylon added in every span longer than `PYLON_SPACING` (70 m a ropeway, 40 m a tow), and the
    last vertex; a carpet has its two ends. Its `stations` are [start, end], each false where a
    building (the build's final outlines) lies within `STATION_ROOM`, 12 m, of that end: OSM maps
    Zum Zeri's stations as buildings 5 to 34 m off the ends (700614275 5 m off the Fabei lift's
    lower end), and a drawn one would stand on it. The line keeps a tree-free corridor (the user's
    decision of 2026-12-11), a `piste` band along its pylon line (`liftCuts`, added after `extractPistes` in
    `build-sources.ts`), so no tree stands under a rope. Its width, `LIFT_CUT_WIDTHS` by shape, is
    the cut measured on RT's 20 cm 2021 and 2023 orthophotos by the pistes' method: 13 m under a
    ropeway (the Fabei chair lift read 12.6 and 12.9 m), 6 m under a tow (the Cippo 15 platter read
    5.4 and 7.2 m). A carpet takes the tow's 6 m by choice: its transects read the meadow round it.
  - **The format** takes no version: `lifts` is a key of the global file's JSON line only where the
    map has lifts (`globalOf` in `tile-map.ts`; `encodeMap` spreads the map and JSON drops an absent
    key), so a map with none writes the bytes it always did, and a build before this one reads as
    having none (`MAP.lifts ?? []`), as `spawns.police?` does. `pnpm map-diff` has a `lifts`
    category (`--except lifts`) and `preview-map` draws them, magenta with a dot a pylon.
  - **Zum Zeri's lifts**, from OSM: the chair lift "Fabei" 49049396, on its `aerialway=pylon`
    nodes, the platter "Cippo 15" 49049395, with no pylon nodes, so on pylons added every
    `PYLON_SPACING`, and the magic carpet 325060822. Only the chair lift's stations are false (OSM's buildings stand at both ends, so a mast carries
    its ropes there: `drawSpan` draws a station where its flag keeps one, else a mast the height
    where the ropes end, 4.4 m a ropeway, 3.2 m a tow); the platter's and the carpet's are
    [true, true]. The Cerreto, Pratospilla and Lagdei lifts lie outside the play area, so
    `extractLifts` keeps none; but `extractPistes` clips to the built terrain's box, as every OSM
    area is, so the pistes beyond the play area (the Cerreto's, in Emilia-Romagna, terrain only)
    paint the ground there.
  - **Drawn** (`src/render/lifts.ts`; how the chunks draw it, its layers and its shadows are in
    [architecture.md](architecture.md#lifts)): a ropeway's masts are 0.6 m square and 9 m over the
    ground at the foot, with a 5 m cross arm (2.2 m either side of the line) and two ropes at the
    arm, sagging 1.2 % of the span at the middle; its station's roof stands 3.2 m over the ground
    with the bull wheel's housing on it (the rope's end at 4.4 m); an end whose `stations` flag is
    false has a mast of an inner one's make rising to that height instead, so the ropes end on it. A
    tow's poles are 0.3 m and 6.5 m, with one rope sagging 0.8 % and a hut of 3.6 × 2.6 × 3 m. A
    carpet is a belt 1.2 m wide and 0.12 m over the ground, in flat stretches of at most 4 m, with a
    housing (1.6 × 1.8 × 1 m) at each end. The colours reuse `PALETTE`: `railSteel` ropes,
    `signalPole` masts, `cabinetGrey` stations, `canopyGrey` roofs, `signalBlack` belts. The rope
    runs straight, with its sag, between mast tops, so a crest between two masts could clip it:
    `ropeClearance` reads the least height of any rope over the ground under it, every metre of each
    span and both ropes of a ropeway, and `lifts.map-test.ts` demands 2 m (a person's 1.8 m and a
    little more); with the masts 4 m high in place of 9 it fails.
- **The sea and the shore** (issue #13; `coast.ts`, `shore.ts`): the sea from OSM's coastline, the
  beaches by their material, the piers and the breakwaters. Lunigiana's coast part's extract holds
  the coastline, the beaches, the piers and the breakwaters; Cesena's holds none, so its map has no
  sea.
  - **The sea** (`sea`, cover byte 27, a water area at level 0: `isWaterArea`): OSM's
    `natural=coastline` ways chained by their shared end nodes into lines (`coastLines`, which
    throws where the coastline branches or a node is missing), clipped to each listed tile's square
    cut to the region's bounds and closed along the box's edge clockwise, the sea on the right of
    OSM's direction, into an area per connected piece of sea in a box (`seaAreas`): its outer ring
    counter-clockwise, an islet a clockwise hole. A box no line crosses is all sea, but for its
    islets, when its corner lies on the sea's side of the nearest coastline segment, and land
    otherwise: the corner, not the centre, as the box's edge lies all on one side while an islet
    may cover its centre. It is cut by tile as the woods are on their grid, since an area lies
    whole in every tile its box comes within the halo of, and the sim joins the pieces into one
    sea ([water.md](water.md#depth-and-current)). Unlike the woods' pieces, which reach 4 m past
    their squares, they meet edge to edge on the tile lines, where the sim finds its cuts
    (`isCut`) and the render fills each piece's cells (`poolWater`), so the maps fill the sea's
    pieces as one path (`paintLayers`): filled one by one, each piece's antialiased edge let the
    grass through on a tile line inside a pixel, a seam across the sea along the tile lines of the
    coast's overview. A tile can hold more than one sea area, as the corner east of Punta Bianca's
    tip shows. A raised
    area wholly in the sea (a breakwater off the beach, which the coastline leaves out) is cut out
    of it as a hole (`holedSea`), dry rock with no sea painted, carved, drawn or swum over it: the
    reef at (−10106, −12503), 1,050 m². A water body of the land cover that overlaps the sea is
    dropped, as one OSM draws is.
  - **The beaches**: OSM's `natural=beach`, `sand` and `dune` closed ways and multipolygons (no
    building, no `area=no`) are `sand` (cover byte 28, and the surface `sand`:
    [gameplay.md](gameplay.md#the-body)), `pebble` or `rock` (`beachKind`): Spiagge's material where
    its polygons of one material hold half the beach's points or more on a 2 m lattice (its centre
    where none falls in it; [section
    1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)),
    else OSM's `surface` (`gravel`, `fine_gravel`, `pebblestone`, `pebbles` and `shingle` pebble,
    `rock` and `rocky` rock), else sand: OSM's `surface` tags few beaches. Read at its centre alone,
    OSM's untagged cove under Montemarcello (way 68823662, 3,431 m², 79 % of it Spiagge's
    pebbles), its centre outside the cove, came out sand up a 3–5 m slope. Spiagge's own sand (102),
    pebble (103) and rocky shore (104) polygons are areas too, an OSM beach over one or not: the
    rocky shore and the coves under Montemarcello and Punta Bianca, most of which OSM maps no beach
    on; its fill (106) and river courses (301, 302) are none.
  - **The piers**: a `man_made=pier` open way with no `highway` tag (with one it is that road) is a
    `path` on a deck (a bridge), as wide as its `width` tag says or a path, so the deck drawing and
    the walk graph come free; one with no `surface` tag is `wood`, which grips as asphalt does and
    draws in the dirt track's colour. It is cut where it crosses a water area's edge
    (`splitPiers`): over the water a deck, its z (`pierDeck`) `PIER_DECK`, 1 m, over the water's
    level under it (the sea's 0 m, a lake's level, a river polygon's surface), whatever the DTM
    reads there (Liguria's reads the Magra's estuary 1.4–1.8 m up, as high as its quays), or the
    ground where that stands higher, and an end on dry ground (none of the water 0.5 m on past it,
    `PAST_END`) at that ground, so a walker steps on from the beach or the quay (`ON_DECK`); on dry
    ground a path at grade, the deck's approach (`path-approaches.ts`), which meets its end at its
    level (it took the finished grid, under it, at 1382979298, 1382979299 and 1382979302). The two
    pieces share the cut, a vertex `pier:<way>:<x>,<y>`, so the road
    graph joins them there and keeps the deck's end where it is ([section
    11](#11-road-graph-graphts)): left with no id, the cut read as one of the outline's, and the
    deck's end came off the path it leaves, 8 m back. Kept whole, the lowering of the ground under
    the decks dug metres deep under piers OSM draws over dry ground (the boardwalk 1382979300, and
    1382979301 and 1382979302 round a basin the map holds no water in) and sank a building's base
    under the sea. A closed pier (`area=yes`) is a `paved` area raised to 1 m, as 685310267 by
    Punta Bianca.
  - **The breakwaters**: `man_made=breakwater` and `groyne` closed ways and multipolygons as OSM
    draws them, and an open way as a ring 3.5 m wide along it (mitred at its bends, at most 2 half
    widths out), are `rock` areas raised to `BREAKWATER_TOP`, 1.5 m a.s.l., once the sea is carved
    under them ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)),
    walkable but walled for vehicles along each ring (a `breakwater` barrier, [section
    10](#10-collision-walls-wallsts-parapetsts-bore-wallsts-deck-wallsts)): rocks too steep to drive
    up. Most lie on the land side of OSM's coastline, which runs round them (the Molo di Fiumaretta,
    681229214, among them), and the reef is a hole in the sea.
  - **The fill** (`FILL`): `sand` comes after the open ground (grassland, scrub, sparse ground,
    scree) but before `rock` and every cover after it, so a beach's outline drawn over a groyne, a
    breakwater, a rocky shore, a promenade or a car park leaves them theirs: drawn over them, OSM's
    and Spiagge's beaches took groyne, breakwater, paved, car park and residential cells. The
    rivers, the lakes and a river's gravel bars come after it, and the sea last, over every beach
    that reaches into it, so the shore drawn is OSM's coastline; a river line's gravel bank paints
    over no water area, the sea's included.
- **Barriers**: `barrier=wall`, `barrier=guard_rail` and `natural=cliff` lines, and the
  breakwaters' and groynes' outlines (`breakwater`, above), which open as a guard rail does.
  Walls and cliffs
  are opened wherever a road at grade or on a bridge comes within w/2 of them (`openBarriers` in
  `walls.ts`): OSM draws cliffs across the paths that climb through them and garden walls up to
  the centreline. A road tunnel's bore opens them in the same way only where it passes at the level
  of the ground they stand on, and over it deep they take that ground's level over its carriageway
  (`barrierWalls`, [section 10](#10-collision-walls-wallsts-parapetsts-bore-wallsts-deck-wallsts)).
  A guard rail runs along its road, often inside its w/2 as OSM draws it, so it opens only where a
  drivable road's middle min(w/2, 1.2) m reaches it: by Tendola OSM's rail along the SP72 (way
  697624968) stops 0.7 m from the centreline of the track leaving the road there (833551261),
  through the 8.7 m OSM leaves between it and the next rail (697624966), and stood in its
  carriageway; it now ends 1.2 m from it, and no other rail changed.
- **POIs**: tagged nodes (minus guideposts, level crossings, benches and most highway nodes),
  plus named polygons as centroid POIs with kind `area:<kind>`. A node tagged `natural=peak` is a
  peak whatever else it carries, even `tourism=information`, `railway=level_crossing` or
  `amenity=bench` (issue #25): `extractPois` took the first of its keys, so Monte Marmagna's node,
  which also carries `man_made=cross`, was a cross and the full map did not name it. Only
  Marmagna and Il Poggio (2458245990, `tourism=viewpoint`) change in any extract, and no peak
  node in one carries a guidepost, a level crossing or a bench today.
- **Bus stops** (`extractBusStops`, issue #174): each node tagged `highway=bus_stop`, or
  `public_transport=platform` with `bus=yes`, and each way so tagged (a platform drawn as a line or
  an area) at the mean of its nodes, kept where it lies in the play area, on 0.1 m. Only the point
  is stored: a stop drawn as a node and again as its platform is two points, and the game snaps
  each to the lane it serves and merges the twins where it reads them (`src/sim/bus-stops.ts`,
  [ADR 0009](adr/0009-per-place-tables-worked-out-or-in-the-tiles.md), [gameplay.md](gameplay.md)).

### 4. The rail on the CTR

Right after the rail is extracted, before anything reads the roads, `conflate.ts` moves OSM's
running line onto the CTR's surveyed track centrelines (`rail-match.ts`, `rail-smooth.ts`,
`rail-crossings.ts`, `rail-spans.ts`), adds the tracks only the CTR has (`rail-extra.ts`) and cuts
the pieces where tracks meet (`rail-graph.ts`).

- **Gragnola from the CTR.** OSM draws the station's loop on the east track and the line crossing
  over to the west one, its south switch 233 m north of the CTR's. The CTR (two tracks 4.3–5.0 m
  apart through the station, joined at y 2957 and 3353), the AGEA 2022 orthophoto (two tracks side
  by side down to y ≈ 2965, a maintenance vehicle on the stub) and RFI's working (every train that
  crosses no other uses track 2) agree instead: the straight east track is the through track 2,
  the west track by the building is loop track 1, leaving the line at both ends, and the stub
  joins the loop. `LAYOUT` in `conflate.ts` takes the CTR's layout: it drops OSM's loop ways
  1156620650 and 1156620651, keeps the west track (`23D19 VLI#0.0`) out of the line's matching,
  and swaps node ids between the tracks: the stop with `railway:track_ref=1` (13949046317) and the
  Via Castel dell'Aquila crossing node of track 1 (1541571998) go to the loop, their track-2
  partners on OSM's loop (10756127162, 10756127166) to the line.
- **Matching.** Each OSM chain is sampled every 2 m. A CTR track is a candidate for a sample
  within 8 m whose heading agrees within 20°, beside it (at most 0.5 m past one of its ends:
  where the survey stops, OSM's track runs on alone); samples inside tunnels match nothing. A
  Viterbi pass picks the cheapest sequence: a match costs its distance, a sample with no match 6,
  a change of CTR track 30 (across a gap too), ties going to the earlier track in sheet, record
  and part order. A CTR track belongs to the OSM track nearest
  it (`OWN` in `conflate.ts`): a sample may match it only where no other chain's track lies more
  than 1 m nearer its foot (at a switch the two meet, so both match there). Aulla's track 5, which
  no 2019 sheet maps, matched the CTR's yard track 419182734 beside it, OSM's own 0.3 m off it, for
  58 m up to 5.9 m away, which dragged the whole track 5.9 m east, 8 m off its island platform.
- **Matched runs** take the CTR's own vertices, simplified to 0.05 m. Every OSM vertex with an id
  gets one position, which the roads, the water and the stops sharing that id take too: its foot
  on the CTR track, or for a level-crossing node the point where the rail crosses its road,
  slid along the road by less than half the road segment (the build throws otherwise). A road that
  only ends on the rail (the node every road holding it has first or last) keeps ending on it, at
  the moved rail's point nearest its end, within the same half-segment bound (`slideCrossing` in
  `rail-crossings.ts`, issue #20): the driveway 1455968336 at Santo Stefano di Magra ends on the
  Pontremolese, which the CTR moves short of its last segment, and the build stopped there, where
  the rail no longer crossed it; a road through the rail that no longer crosses it still throws.

  The build prints each level crossing's slide along its road.

- **Unmatched runs** between two matched ones (five of the six tunnels, the 190 m north of the Terma
  tunnel the CTR leaves out, the 912 m from where the sheets stop north of Gragnola, at y 3727, to
  23D03's track by Gassano, s 12513–13425, and the 1,780 m from Gassano's 23D02 track to 23D01's by
  Rometta, s 14774–16554, which no 2019 sheet maps): OSM's vertices move by the displacement
  interpolated between the matched ends, then a smoothing spline replaces them. Resampled every 5 m,
  it keeps the run's ends and, through anchor points 5 and 10 m into the CTR tracks, their headings;
  where it bends tighter than 320 m it is solved again with those bends weighted up (30 rounds at
  most). OSM draws the curved tunnels with few vertices: a 16° bend at the Terma tunnel's north
  portal, and the Aiola tunnel straight though the CTR enters it at 26° and leaves it at 51°.
  Smoothed, both tunnels lie mostly inside the CTR's tunnel bed (`AFE` `Sede` 054), where OSM's
  lines lie mostly outside it. Towards a chain end (the Galleria del Lupacino's 1,325 m
  from its west portal by Pieve San Lorenzo to the outline at x 6700, inside the bore) no survey
  says where the track bends, so OSM's line keeps its shape, moved as its last matched sample
  (1.6–1.7 m), its end on the outline: a spline there bent a 20° kink 6 m off OSM in a test with no
  CTR at all. But a corner of it that turns more than 6° (`ROUND_TURN` in `rail-smooth.ts`: over the
  CTR's own vertices' 2–5.5°, under OSM's coarse corners, 11.4° in the Lucca–Aulla line's tunnel
  140772193 and 8–10.2° on the Pontremolese's 842172341) is rounded through OSM's vertices where
  the curve bows at most 1.5 m (`ROUND_OFF`, within OSM's own accuracy) off its segments
  (`roundCorners`). A free vertex within 10 m (`ROUND_NEAR`) of a sharper corner beside it sets no
  heading: it slides onto the curve through the others, by at most 1.5 m, and its roads, water and
  stops follow it (the Pontremolese's bridge 842172344, 4.3 m on from an 11.4° corner at 687047721,
  took the whole turn in its 4.3 m, a bend of 107.4/108.1 m over 20 m). Where the curve through a
  corner's neighbours would bow more than 1.5 m off a segment, the corner takes an arc inside it
  instead, the widest whose middle passes the corner within 1.5 m and that uses at most half of
  either straight, and the corner node slides onto it (`roundThrough`): the twin tunnels north of
  Aulla turned 9° at 946219202 and 3810624666 between straights of 143–257 m, bends of under 130 m
  over 20 m left at a point. Plain OSM vertices on an arc may then fall to the
  short-segment pruning below, as they carried only the drawing.
- **Bends of OSM's own vertices under 200 m are eased** (`easeBends` in `rail-smooth.ts`, after the gaps are smoothed and
  before the corners are rounded): OSM draws the Pontremolese's tunnel north of Pontremoli (ways 54568012 and 417863136, which
  no survey maps) in bends of 172.6 m at (−22093, 24411) and 190.8 m at (−22111, 24626) over 40 m chords, the lines' check
  being 200 m. Where such a bend lies among vertices no survey guides (the CTR's and those holding an id another line placed
  stay), the stretch round it, 250 m either side or up to the nearest vertex the survey holds, is replaced by `smoothGap`'s
  spline at 215 m with a fit 100 times as stiff (`fit` 10⁻²: the plain fit spread the bend to 230 m but lay 2.9 m off OSM, this
  one 0.6 m), and left as OSM drew it where the spline would stray more than 1.5 m (`ROUND_OFF`): a 20° kink between 500 m
  straights stays for `roundCorners`' arc.
- **Bridges keep what they span** (`rail-spans.ts`): moving a bridge sideways by d slides each
  crossing along it by d·cot θ. A river or road that was under a bridge stays under it, and the
  bridge reaches past it as far as the cells the at-grade track beyond cannot take: a wide stream's
  protected bed (w ≥ 4 m: w/2 + 1 m), a main road's core (motorway to tertiary, whose rank beats
  the rail's, [section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts): w/2 + 2.3 m), and the
  core of any other road at grade a pass cores (unclassified to track; not a path or steps, which no
  pass cores, nor a bridge or a tunnel, which write no cell): under the deck the rail's approach core
  yields to it, so it holds its level lowered under the deck there, each plus a cell's diagonal (5.7
  m, the farthest a corner of a cell the track runs through lies off it); past the end of a deck
  that spans a wide stream the stream's bed yields to the approach on a one-cell apron (the
  grid-claims bullet on `wetOf`, below). A bridge end that falls
  short slides along the track: OSM ended the Aulella bridge 261445433's north end 3.1 m inside the
  river, and the track beyond hung 8.2 m over the river's carve. Other roads than the main ones
  count, as OSM ends the Genova–Pisa's two bridges over the Magra (111752512, 237352920) 3.7 m past
  the farm track 205932342 under their west ends, whose core held the first cell of the track beyond
  at its level under the deck, and the track stood metres over the ground there
  (`rail.map-test.ts`).
  A bridge end the play area's outline cuts stays where it is, as a cut has no id and nothing of the
  track lies past it in play (`keepSpans`): the coast part's mask cuts the Genova–Pisa's bridge
  86258969 5.9 m from its end, where the SP2's road passes under it at (−6689, −11443), and the
  bridge spans the road up to the outline (issue #21).
- **The CTR's bridges**: where the CTR maps the ballast on a bridge (`AFE` `Sede`
  063) and OSM draws the track at grade, the piece is cut at the polygon's edges (vertices
  `afe:<way>:<n>`; a stretch under 2 m joins its neighbour) and the stretch inside is a bridge: over
  the Fosso di Rubiana the track had hung 12 m over the stream at grade. A stream under one runs
  under the bridge: only 797861191 and 797865913 still cross at-grade track, each sharing a culvert
  vertex with it (797865758 keeps OSM's own, now on a CTR bridge). A level crossing inside such a
  polygon stops the build (none is). A bridge reaches past what it spans as OSM's do (`spanned` in
  `rail-spans.ts`): where the track crosses a wide stream or a main road under a CTR bridge, a
  square about the crossing joins the polygons, reaching the line's half width and its margin
  across it either way: the CTR's 6.7 m bridge over the Canale di Campiglia by Gassano, its stream
  crossing 1.3 m from the east end, left the track past that end 1.2 m over the stream's protected
  bed.
- **Over an underpass's mouth** (`underpasses` in `rail-spans.ts`): where the track crosses a
  drivable road's tunnel within reach of one of its mouths, a square about the crossing joins the
  CTR's bridge polygons, reaching the road's core half width plus a cell's diagonal (w/2 + 2.3 m +
  5.7 m) across its centreline either way, so the track is a bridge there: at grade, the track's own
  cells (rank 2 beats a residential road's 3) and its bed held the mouth's grid nodes at the rail's
  level. Over the residential underpass 698940836 at s 6324.6 the CTR's track runs 1.8 m south of
  OSM's: OSM's had buried both its mouths 5.1–5.5 m under the bank, the CTR's only the south one,
  5.4 m, so a car drove in at the open north mouth, met the bank and was thrown about 80 m up. Both
  that tunnel and the track underpass 696231810 now open at both mouths at their floors' level
  (`map/__tests__/rail.map-test.ts`). A path's or steps' tunnel too, since the path pass
  profiles it (issue #19): its bore holds its mouths' first 5.7 m at its floor ahead of every claim
  (`mouths` in `path-pass.ts`), but its approaches yield to the rail's core, so only that hold is in
  the way: the track crossing it within a cell's diagonal of one of its mouths (an end no other piece
  of the bore goes on from) gets the square. The 9.8 m path tunnel 375205228 dips under the
  Genova–Pisa's bank east of the Magra 2.7 and 3.2 m from its two tracks, which stood 1.8 and 1.1 m
  over that hold and its drain's water (377807385) on their bed (`channel.map-test.ts`); they now
  pass over it on bridges. Cesena's Sottopasso Cervese (22868207) and Equi
  Terme's footway underpass (1133296350) pass under the track 7.2 and 8.0 m from their mouths, and
  Aulla Lunigiana's subway (1387000572) 6.4 m from an inner joint, where its ramps go on: none. Taken
  within the road's core and a cell's diagonal of either end, as a drivable road's are, those three
  got bridges too, and the decks' ground, lowered under their slabs, left one of Aulla Lunigiana's
  platforms without its name board and lamps.
- **A vertex a road shares with a rail bridge is the road's own** (`underRail` in `rail-crossings.ts`): OSM's bridge 695968769
  (three nodes, layer 1) at Villafranca-Bagnone shares its middle vertex with the service road 1164836137, which runs on the
  ground under it (the 2023 orthophoto shows the track on its embankment over the road, beside the Torrente Bagnone). The road
  took the rail's level there, a bump of 8 m in its profile (120.2, 128.5 and 122.7 m: 0.0 m under the deck), and the build
  made a level crossing of it, a box on a bridge (crossing 13, its panel and stop lines over a carriageway at the rail's own
  level). The roads at grade holding such a vertex now keep it between them under another id (`under:<id>`), and the rail
  shares none: the road passes under the deck, 9.7 m under it (118.8 m at the vertex under the rail's 128.5 m), and keeps the clearance an underpass has. A road bridge or tunnel holding it joins
  the deck, and it stays shared.
- **A road OSM lays under the track** (`underRail` in `rail-crossings.ts`, before the conflation):
  a road on a lower `layer` than at-grade track it crosses with no node in common runs under it in a
  tunnel, though OSM tags none, and is then an underpass like any other. One does: the farm track
  205932314, 17.7 m at layer −1 under the Genova–Pisa's bank east of the Magra, which the build drew
  across both tracks at grade between their vertices, with no level crossing.
- **A road OSM draws too near the track** (`moveOffTrack` in `road-off-track.ts`, in `readSources`
  once the roads' widths, the platforms and the conflated rail are final, before the buildings are
  cut by the roads and before any profile: the ground then follows the moved line). Each traffic
  road's lanes (`laneOffset` either side, sampled every 0.5 m along each segment) that come within
  2.8 m (`RAIL_CLEAR`) of at-grade running track (the pieces on a line, not a loop or siding;
  `onLine` in `railway.ts` gives `layRailway`'s answer from the vertices) move away from the nearest
  track point, square to the track, by the shortfall to 3.0 m (`MARGIN` 0.2 m: the shipped
  coordinates are rounded to 0.1 m), both ends of the segment by its greatest shortfall; a vertex
  two roads share moves with both, whatever the other's class (a path, track or private road
  holding the vertex follows it: the graph and the profile chains join by the vertex, so a road left
  at the old spot would split its node; up to 8 rounds; the clearance rule's throw guards what is
  left). What the clearance rule and the graph leave alone
  stays: paths, tracks and private roads (never moved on their own); a lane on a platform; a lane over 2 m (`LEVELS`) above or
  under the track's ground on the DTM (a bridge over a cutting); a level crossing's box (15 m
  from its nodes, on its road or within its verges) and a road meeting the rail, at a node or
  across it over a tunnel or under a bridge, within 15 m of the meeting (its vertices there stay);
  and the tip of a dead end within 2.8 m of the track, which the graph drops. A bridge or tunnel
  is checked only within 2 m of its ends (`RAMP`), where the deck has not climbed a level; there its
  end vertex alone moves. Plan data cannot tell which of those the profile leaves low: three
  bridge ends whose lanes the clearance rule passes (it sees the deck 2 m or more above the track)
  move too, 81523377, 85857553 and 169450417 ([section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)). The build prints the roads it moves as
  `offTrack`: the OSM id, how far the farthest vertex went and where it stood.
- **No short segments**: a vertex no other line or piece shares (OSM's other
  vertices only carried its drawing) is dropped where it lies under 2 m from a kept neighbour,
  unless that moves the line more than 0.25 m. On the 0.1 m grid a short segment's heading is
  noise: a 9.4° turn on a 0.54 m segment at (−1055.4, 917.8), ±6–7° zig-zags on 1.1 m segments at
  the Ugliancaldo tunnel's west portal. A rail segment under 2 m is left only between two shared
  vertices.
- **A way's end at another's switch**: a way that leaves another at a switch node, which the other
  way's chain placed on its own CTR track first, ends at that node, not at the foot of its end on
  its own CTR track, where the two lie under 1 m apart (the residual the build allows): the CTR
  draws Pieve San Lorenzo's yard siding 621942965 from 0.9 m beside the loop's switch, and the foot
  hung a 0.9 m stub past it. Farther apart (2.0 m at the yard's east end, where the CTR draws the
  tracks parallel to the switch) the line keeps to its CTR track and joins the node.
- **The build checks** that every shared id survives and that the shipped (rounded) line keeps to
  the surveyed track on the matched at-grade and bridge samples: it throws at a median of 0.2 m, a
  p90 of 0.5 m or a maximum of 1 m (`RESIDUAL` in `conflate.ts`; the largest is on Pieve San
  Lorenzo's yard siding 621942965, whose end the build takes to the loop's switch 0.9 m off its CTR
  track, below), and prints both figures per piece. It also checks the CTR's level-crossing polygons
  (`AGE` `0122`): each holds a crossing node, and no node within 10 m of one lies outside it (the
  six road nodes lie inside it) ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)).
- **The tracks only the CTR has** are drawn and driven by no train: an end within 1 m of another
  track, heading along it within 20°, joins it at a switch vertex both share (`ctr:<line>:<end>`;
  where the track already has a vertex there, that one: Gragnola's stub ends on one of the loop's
  own, and a second vertex beside it drew the loop at double width). Bridges come from the `AFE`
  bridge polygons (`Sede` 063); the tunnel polygons already cut the CTR's lines. A road a track
  crosses at grade shares a vertex with it: the road's own (not its end, on no other rail) within
  3 m, as Gragnola's track-1 node 0.44 m off, or a new one. Their ids are the surveys' (`surveyId`
  in `survey-ids.ts`, negative and unique across the sheets' sections, as the CTR buildings' are),
  of the local number sheet × 10⁵ + 9 × 10⁴ + 10 × record + part of their first line: numbered
  from the sheet alone, 24C11's tracks by Aulla would share 23D11's. A
  track lying along a way OSM maps with its rails gone (`railway=abandoned` or `razed`) is left out:
  80% or more of its length within 2 m of one (`GONE`, `alongGone` in `rail-extra.ts`, the ways
  from `extractGoneRail`), as OSM's newer survey says the rails were taken up after the 2019 CTR.
  Rometta's 23D01 VLI#0.0, a 70 m stub ending 6.5 m from the SP72's level crossing, lies 90% within
  2 m of way 1252090894, the only CTR-only track along such a way in every extract; the build log
  prints `ctr 23D01 VLI#0.0 left out: OSM maps its rails gone`. Which are loops and which sidings
  follows from the topology
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)):

  | Track | Kind | Length | From the CTR |
  |---|---|---|---|
  | Gragnola, track 1 by the building, crossing Via Castel dell'Aquila | loop | 404.4 m | 23D19 VLI#0, 23D11 VLI#1 |
  | Gragnola, the stub south of it, its north end on the loop | siding | 183.6 m | 23D11 VLI#2, 23D19 VLI#1 |
  | Monzone, the old yard siding west of the station, its east end 3.9 m short of the line | siding | 277.7 m (49.3 m on the Lucido bridge) | 23D36 VLI#0, 23D35 VLI#0 |
  | Equi Terme, the disused second track, west of the walkway to the island platform | siding | 142.3 m | 23D29 VLI#3 |
  | Equi Terme, the second track east of the walkway | siding | 162.6 m | 23D29 VLI#2 |
  | Equi Terme, the yard sidings, one joined to the other | siding | 173.7 m, 124.5 m | 23D29 VLI#0, #1 |
  | Pieve San Lorenzo, the yard's southernmost track, both ends free | siding | 93.8 m | 23D15 VLI#6 |
  | a stub on Rometta's sheet, both ends free | siding | 14.6 m | 23C08 VLI#0 |

- **Tracks meet only at piece ends** (`splitAtJunctions` in `rail-graph.ts`):
  last, every piece is cut at each inner vertex another track shares by id (a switch, two tracks
  crossing), keeping its way's id, so `Rail.id` is not unique. The running track, already cut at the
  CTR's bridges and over the underpasses, is cut at the switches of Gragnola's and Pieve San
  Lorenzo's loops, and at Aulla's switches, Gragnola's loop cut in two at the stub's switch.

### 5. Heightmap (`dtm.ts`, `terrain.ts`)

The LiDAR terrain is sampled through the projection (computed exactly on a 50 m lattice, bilinear in
between). Each node of the 4 m grid over the bounds is the mean of a 5 × 5 m square of samples,
worked out tile by tile over the listed tiles ([Pipeline](#pipeline): an L's notch reads none). A
tile's nodes (`grid` of `dtmDem` in `dtm.ts`) read each sample's projection from the two terms of
the lattice's bilinear that one lattice row shares, worked out once per row and sample column, so
the 25 samples of a node cost about one DTM read each: the same operations on the same doubles as
the sampler (`makeGrid` on it, which Cesena's GeoTIFF still uses, gives the same bits:
`dtm.test.ts`), several times faster than a bilinear a sample. The DTM read has a function of its
own (`dtmHeight`), apart from the lattice's bilinear with its anchor's offsets: through that one V8
did not inline it into the 25 samples. The lattice's nodes lie every 50 m from 100 m south-west of
the region's anchor (`anchor` in `region.ts`), and a sample's fraction of a lattice cell is measured
from there, not from the box's corner; the build's grid lookups (`sampleGrid`, `cellTile`, the
catchments' and the rail bed's) measure a point's 4 m cell from the anchor the same way. A part that
grows the box west or south so changes no bit of the terrain under the others (`dtm.test.ts` and
`terrain.test.ts`; counted from the box's corner, nearly every node differed in its last bits).
Lunigiana's anchor is lucido's south-west corner (−2900, −6100), and Cesena's is its box's corner.
This grid is carved and flattened by the next steps; profiles and water sample the untouched terrain
(the "ground"). Over the sea the grid reads the sea step's 0 m ([section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)), which the carving takes down
to the sea floor ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).

### 6. River carving and catchments (`water.ts`, `water-areas.ts`, `catchment.ts`)

- The water surface is sampled every 2 m at ground − depth/2. It is made monotone downstream and
  continuous at confluences: a tributary's tail is lowered (by at most 0.25 extra slope) or ponded
  up to the level of the water it joins. The Lucido meets the Aulella below Gragnola, the Rosaro at
  Soliera. A way continuing another starts no higher than it ends and no lower than the level the
  water it joins holds its mouth at (a receiver's, the sea's, or a held way's it continues into), so
  a way held up by the water it joins backs up the way it continues too (issue #20); a way's own
  ground holds nothing up. Lowered at its start to the end of the way it continues, then ponded
  again at its mouth, round after round, such a way never came to rest, and the settling ran out of
  rounds. The water capped under a deck after the settling is settled on downstream again, so a
  held way capped there falls on from the cap rather than rising back to its level. No surface
  stands under the sea's 0 m (raised to it, and again after the decks' cap and the perched check),
  and a piece that reaches the sea (the point 1 m on past its last vertex lies in it) meets it at
  0 m as a tributary meets the water it joins, its tail lowered with the same fade (`waterProfiles`
  in `water.ts`): a river stands at the sea's level where it meets it, not under it.
- Before the carving, the catchment upstream of every water sample is measured (`catchment.ts`):
  the samples are burned 100 m under their own surface into a copy of the grid, which is filled so
  every node drains (priority-flood with an epsilon, Barnes et al. 2014; the grid's edge is the
  outlet), each node routed to its steepest lower neighbour (D8), and the 4 m cells accumulated
  downstream. A node no listed tile holds (an L's notch, never built: [Pipeline](#pipeline)) is
  an outlet too, below any ground and never read: the flood starts from it, so the listed nodes
  beside it are an edge, D8 drains them out of the grid into it, and it brings no area of its own,
  as no ground beyond the edge does (`catchment.test.ts` checks that a notch's ground, however high,
  changes nothing, and that it gives the fill and areas of a pit there the box's edge drains). So
  is every node of the sea, carved to its floor (`sea` of the tile pass, issue #13), so the rivers
  and the canals that reach the sea drain into it. Each piece starts with what the pieces ending
  where it begins bring (shared among the arms of a fork), and a sample keeps the most its own
  burned nodes gather within a node of it (D8 cuts a bend's corner past a node), never less than
  upstream; nodes within two of another water's are left out, and a piece's last sample keeps what
  came down to it (D8 may route the water a tail joins through it). The grid holds the Aulella's
  whole catchment down to the Soliera gauge, 4 km below Gragnola and below the Torrente Rosaro's
  mouth, the Rosaro's heads included (issue #23).
- **Streams from beyond the grid** come in as `OFF_MAP` (`off-map.ts`) lists them: each at
  OSM's crossing of the grid's edge, the box's or a notch's, with what a D8 on the ground beyond
  brings down it, the streams that join it before the play area and the grid's own ground that
  leaves across an edge and comes back included, as the map's catchments drain that ground out and
  add none of it back. The catchments add an entry at the sample of its stream's water, in play or
  beyond it, nearest its point and at least 12 m inside the grid along each axis from every node
  water leaves it at, as D8 drains no edge node; an entry whose point lies on no edge of the grid (a
  test region's, or one the grid has grown past) adds nothing (`catchment.test.ts`), and
  `off-map.test.ts` fails an entry that lies on no edge of the grid (a side of a listed tile cut to
  the box, with ground on one side and none on the other, 1 m either way). A stream under
  1 km², or one with no piece in the play area to carry it, is left out. `OFF_MAP`'s comment
  records how each entry was measured: by `catchment.ts`'s own steps (priority flood, D8,
  accumulation) on a 10 m DEM beyond the grid (the Regione Toscana's Massa-Carrara DTM, Liguria's
  DTM ed. 2023 where it has none, Emilia-Romagna's DTM 5x5 past the ridge), and the streams it
  leaves out. A part that grows the grid past an entry's point leaves the entry on no edge, so its
  stream's heads come in nowhere: when Bagnone's part (issue #22) did, the Magra came into the play
  area with 4.27 km², not 422. Such a part measures the D8 at its new edges again and moves or
  drops the entries: on a 10 m DEM of the build's terrain tiles where a listed tile lies, the
  Massa-Carrara 10 m DTM beyond them and Liguria's DTM crops where the box's edge cuts a tile
  column, nodata an outlet. Past Liguria's crops the D8 has no ground, so a basin that reaches past
  them is cut there and reads a lower bound. Zeri's part (issue #26) grew the grid over the Cisa's
  entries for the Gordana, the Teglia, the Orsara, the Betigna and the Verde, which then added
  nothing and went, and its new edges bring in no stream over 1 km² (the Gottera winds out across x
  −36300 and back in and out within 90 m, far from play), so `OFF_MAP` keeps the Fosso Carpineto,
  the Vara and the Durasca. A D8 burned with the extracts' water reads too little along the trenches where
  OSM's lines lie tens of metres off the 10 m valleys, so the entries of issue #25 come from the
  unburned DEM.
- **The checks on the catchments** (`water.map-test.ts`, [Checks and tools](#checks-and-tools))
  hold the map's areas to a D8 on the 10 m DTM, each within a tolerance: the Magra crosses y 26000
  with 54.1 ± 0.5 km² and y 3900 with 937.5 ± 5; the Taverone crosses x −4500 with 67.9 ± 0.5 and
  drains 86.7 ± 2 1.3 km above its mouth; the Torrente Bagnone meets the Magra with 59.9 ± 2; the
  Rosaro crosses y 13000 with 14.5 ± 0.5 and meets the Aulella with 83 ± 3; the Aulella reads
  200.7 ± 3 at the Soliera gauge's sample (−5119, 4715), 202.5 ± 3 where it crosses x −5300 and
  318.5 ± 3 at its mouth; the Bardine meets it with 65.3 ± 2 and the Lucido with 47 ± 2. The
  Autorità di bacino del Magra's Piano stralcio "Assetto idrogeologico" (Relazione generale,
  D.C.I. n. 3 of 29/06/2016, p. 27) gives the Taverone 87.2 km², the Bagnone 59 and the Aulella
  317.6. ARPAL gives the Soliera gauge 208 km²: the gauge's own delineation is larger than the
  DTMs', so the map reads under it, and the flows per km² still come from the gauge's flows over its
  208 ([water.md](water.md)). Sized as the gauge's 208 less the map's own D8, the Rosaro's heads
  were near twice their ground. Each `OFF_MAP` entry is read at the piece that starts within 10 m
  of its point, or, for an entry no piece starts at, at the piece whose first sample is nearest it,
  and its stream must read at least what the entry brings: a check that read the name's maximum let
  a lost head pass. The flood's heap keeps each open node's height beside it in typed arrays, and
  holds no node outside the listed tiles but those beside a listed one, the D8 stores a direction
  (1 byte) and an inflow count (1 byte, the flood's mark before) a node, and the accumulation walks
  down from each node with nothing above it, last first, with no stack (the order a stack of them
  gave, so the same sums).
- **The Vara and the streams over the west edge** (issue #20) come in as the Magra's heads did
  (`OFF_MAP`): the Fiume Vara and the Durasca, measured on Liguria's DTM ed. 2023 and
  Massa-Carrara's 10 m DTM. A stream that crosses the edge but never reaches the play area has no
  entry: the Torrente Dorgia runs down La Spezia's side to the gulf, outside the mask, and the
  entry `OFF_MAP` held for it until issue #20's review added its area nowhere. `water.map-test.ts`
  checks that every stream `OFF_MAP` brings in is in play and reads its area. It holds the Vara's
  first piece, where the play area's outline cuts it, at 556.6 ± 2 km² (the entry and the grid's
  own ground in between), and the Vara at Fornola at the D8's 605.6 ± 5 (the Autorità di bacino
  del Magra's PGRA, 2016, gives about 600). The Magra crosses y −8500 with 1,644.9 ± 5 and reaches
  the sea at (−11280, −12780) within 5 km² under the Autorità's 1,698.5 (Piano stralcio,
  Relazione generale). The coast's edges (issue #21) bring in no stream over 1 km² that reaches
  play, so `OFF_MAP` has no entry for it ([water.md](water.md#depth-and-current)).
- **A deck's clearance over water** (`map.map-test.ts`, "profiles"): 2.4 m over the water under it,
  which the build keeps by lowering the water (`capUnderDecks`, BRIDGE_CLEAR 2.5 m) but never under
  the sea's level, so where the sea holds the water at 0 m (`SEA_LEVEL`) the check asks only that
  the deck stand over it: the coast's plain has decks under 2.4 m over the sea's level (issue #21),
  such as the Ponte della Colombiera 162856704 over the Magra's estuary, standing where the ground
  does.
- **The shipped water line** (`waterLine` in `water.ts`, issue #21): every OSM vertex, the samples
  that keep the dips under decks and culverts within `LINE_TOL`, the two samples either side of a
  step of the catchment area of 0.1 km² or more (`AREA_STEP`), and every 2 m sample within
  `TRACK` + the water's reach of the track (`trackNear`). Lines between vertices spread an area
  step over the segment: the Fosso degli Stagni (311359627) starts 7 m from the canal it takes its
  water from (OSM leaves them unjoined), and the D8 brings the canal's 1.89 km² in 20 m from its
  head, so it read 0 km² at its third vertex and 1.89 at its mouth 540 m on, which the check of a
  tributary's mouth reads as the fault of a mouth taking the water it joins; and a 5 m ditch by
  Luni station (503040141) had one vertex 5.0 m from the rail and the next 5.6 m, which left 0.17 m
  of flood on the rail bed between them.
- **The water beyond the play area** (issue #18), in the box (`beyond` in `build-sources.ts`, which
  the trees keep off too), is burned with the play area's, owning no node and never read: each 2 m
  sample at its ground less depth/2, the lowest so far along each stretch on listed nodes. It is not
  `settle`d, as the running minimum would carry a notch's drawn-on edge into listed ground: at the
  Fosso della Lama Vecchia's (7152, 2028) that put the trench 360 m under the LiDAR's 830 m ground.
  So a river the outline cuts short of the box's edge or a notch drains on down its own water, to
  its outlet or back into the play area: the Fossi del Caresciale and della Tignosa leave
  Fivizzano's part at y 3900 and come back down the Fosso della Maulina at x 6700, and the Canal
  Grosso leaves at x 10100 and comes back at y 7800. And where water comes in from beyond the grid,
  on its edge or beside a notch, its first nodes keep their ground: a trench 100 m under it there
  would be an outlet for every water it joins. Burned alone, the play area's water held while every
  edge a river left by was the box's own, its trench ending on an outlet. Where the outline cut a
  trench short of one, it ended 100 m under the ground past the cut, and the fill made it a lake as
  high as its lowest way out, which D8 crossed by the shortest trench: where the box's west edge cut
  the Aulella 700 m short of the notch, a 2 m side stream by Soliera (way 140780331) read 108.5 km².
  Cesena's Cesuola (69271394) had the same false exit at its south edge, and drains to the Savio
  now. Each half of the rule alone fails one of these: with the entries kept but no water beyond,
  the side stream still read 108.5 km², and with the water beyond but no entries kept, an entry from
  a notch was a false exit. `catchment.test.ts` checks both: a river cut short of the grid's edge
  drains on down the water beyond the cut, not down a side stream across the lake, and water coming
  in at the grid's edge is no outlet for the water it joins. The fill lakes more than 1 m deep that
  are left lie behind places where the mapped water stops (culverts the build drops, [section
  3](#3-features-featurests)). The culverts under ground more than 10 m over their upstream end
  (`CULVERT_SILL`) are burned too (issue #24, `extractCulverts` in `culverts.ts`), owning no node
  like the water beyond the play area, so the water goes on through them; the others sit under
  embankments, where the pit fills a few metres and spills over, as the water does, and burning them
  all moved the catchments that lie by their ditches. The Torrente Teglia runs 80 m under
  Pontremoli's ridge in one (OSM's tunnel=culvert, between (−22546, 18225) and (−22484, 18277)), and
  unburned, its trench, a pit at its upstream end, filled the whole valley to the ridge's 380.3 m
  sill, so that D8 ran its 26.5 km² across the lake into the trench of its tributary the Canale
  della Madonna (793968736).
- The bed is carved into the grid: depth/2 below the surface inside w/2, a gravel slope out to the
  bed width, then a one-cell bank back to the terrain.
- **Water areas** (`water-areas.ts`): a lake, and a river polygon its river does not run through,
  holds still water at its level: the median of the uncarved grid's nodes inside it (the LiDAR flies
  over a lake and reads its surface flat; the vertices' DTM when no node falls inside), but no
  higher than its spill, the lowest uncarved node of its edge, in whole decimetres; or OSM's `ele`
  where it stands over that, never under it: Lago Frasconi's `ele`, 1,602 m, lies 4.1 m under the
  flat surface the LiDAR reads over it, so it stands at its spill (issue #22). Nor is an `ele`
  believed that stands over every node inside the lake: the level is then the terrain's (median,
  capped at the spill), and the `ele` raises it only as high as the highest uncarved node inside the
  lake (`levelOf` in `water-areas.ts`). With `max(ele, terrain)` Lago Peloso stood 3.8 m over the
  flat water the LiDAR reads, and Lago Grande (a pond straddling the box's west edge) 27.7 m over
  its median, each with its edge nodes raised to a rim round a pond below it (issue #26). Ruled out:
  capping every level at the spill (Lago Martini's rim lies 4.5 m under the 1,714 m it really
  stands at, its outlet's channel: the cap would sink it), ignoring `ele` (Lago Pradaccio and Lago
  Martini lie among their nodes and keep theirs) and trusting it only where the nodes are flat (Lago
  Grande's nodes span metres on its slope). `water.map-test.ts` holds Zeri's ponds, Lago degli
  Aracci, the Villaggio's pond, Lago Peloso and Lago Grande, at the water the LiDAR reads over them,
  each holding water. On the bare median
  the 4 m grid read an edge node up to 3.1 m under the level, where an outline runs up a slope or a
  cascade, and the water drew over the ground beside it. A lake holds no water at all where the
  LiDAR reads no hollow under it: Zeri's pond UCS 9937 (Regione Toscana's land cover of 2019, no
  OSM way; x −31701…−31657, y 20135…20165), on a 12 % slope, its every inner node over its spill;
  lucido's intermittent pond at Prati di Campocecina, on a 24 %
  slope; Fivizzano's Arlia power station forebay, 300 m along a hillside, whose outline's foot
  reaches 3–5 m under the basin, and a 24 × 29 m pond on a slope 320 m past the play area's east
  edge (x 10420…10444, y 8145…8174), its foot 1.6 m under it; and the Lago del Bicchiere, a 42 × 75
  m cirque lake of the Sillara 180 m past Bagnone's part in Emilia (x −6975…−6934, y 23744…23818),
  where Emilia-Romagna's 5 m DTM reads a terrace and a 7.6 m hump, its spill 1,731.8 m; and the 130
  × 160 m embanked lake by Comano (OSM 93725288, issue #23; (−769, 15826), 733 m), whose flat
  surface the 10 m DTM, the terrain there with no LiDAR, reads at 733.3 m (903 nodes inside, the
  median) and the embankment's outer slope, under 4 m wide, 1–5 m lower: its edge's lowest node, its
  spill, 728.4 m, is its level and the water stands under the ground (a rule that took the flat
  surface for the level where the inside is flat would draw it, and move Equi's lake and Bozzetti's
  by 0.2 and 0.5 m: not taken). Nor does one every node of whose cells is its edge (no node all four
  of whose cells are water), since the carve lowers only the nodes inside a lake's edge, and its
  level is its spill: lucido's 18 m² pool on the Canale Doglio's cascade, whose water is the
  stream's (1 cell); a 7 × 9 m pond 200 m east of Pieve San Lorenzo's rectangle (x 6898…6905, y
  3593…3602, 2 cells); and two pools on the Torrente Arcinasso: OSM ways 1473224065 (17.5 m², 1
  cell), where the Fosso di Paretola joins it, and 1473224067 (28.7 m², 3 cells), 52 m upstream.
  Such a pool's spill is read on the ground as the lines through it carve it. The lines are carved
  there twice, as the tile pass carves them before the claims and again after them, each carving
  lowering a node of a line's bank toward the gravel of every 2 m segment in reach: carved once, the
  Cascata del Corso's pool (−14157, 1256, issue #20), on the bank of the stream falling past it,
  stood at 244.5 m over its edge's 243.9, and the pool at (−15331, 1527) at 71.5 m over its edge's
  71.4. A water area holding no cell of the grid (no cell's centre inside it, `holdsCell`) is left
  out of the map, before any other water is read against it (an OSM pool left in could veto a UCS
  water polygon it overlaps): nothing drew or carved its water, and the game read still water over
  the ground under it, 0.8 m deep in the 6.0 m² pool under a path's bridge at the Mulini Bozzo Luero
  (OSM 1032984030); with it a 7.2 m² pond by Castelnuovo Magra (1222775477) and the 4.1 m² Cascata
  d'Arlecchino (1329416342). A cell counts only in a listed tile, as a notch's has no ground: a lake
  in a notch is left out (issue #22), as one that reached 1.2 m over a notch's edge took a 174 m
  level from the DTM's edge drawn on over it and stood over the listed nodes it reached. A river
  polygon follows its waterways: every water piece with a 2 m sample inside it, a tributary running
  in too (the Tassonaro's polygon takes the Fosso di Tufo, which joins it; the lower Calcandola's
  its namesake since issue #20, [section 3](#3-features-featurests); the Savio's in Cesena), which
  the game's water takes its level and current from where they run in it
  ([water.md](water.md#depth-and-current)): each 2 m sample segment of a waterway (each reach in the
  game) is cut where it crosses the polygon's edges (`insideSpans` in `sim/collide.ts` for the
  build; `bandedSpans` in `sim/water/spans.ts` for the game, to the bit the same) and its parts
  inside it, 1 m long at least (`IN_POLYGON`), are read alone (`nearestOn`, issue #20). Read on the
  waterways' whole courses, a ditch on the terrace beside the Magra's polygon on the plain
  (1070845492), 259 m off outside it, held the polygon's water at (−15744, −4608) at 8.6 m, 7.3 m
  over the Magra's and 2.6 m deep; two streams mapped to end on its outline (373093507, 377807332),
  which rounding left 0.1 m inside it, held the floodplain round them at 3.2 m, 1.9 m over the
  river; and edge nodes were raised to a tributary's floor up the hillside outside the polygon, a
  38.7 m spike among 31–34 m ground by Isola (−16304, 2216). On a seam between two polygons of one
  river each reads the river where it runs in it and the lower floor wins. The map file keeps a
  lake's `level` and a river polygon's `waters`.
- **The flow width of a river polygon's waterways** (`water-span.ts`, issue #21): the depth and the
  current of the game's water read, at each vertex of a waterway inside a river polygon, the
  polygon's width there where it exceeds `w` (`Water.span`, to 0.1 m, none for a piece with no
  vertex widened), so the Magra, one OSM way of 25 m from Aulla to the sea, carries its estuary's
  water at the polygon's width and not the line's: at the line's, a spate (0.6 m³/s per km²) stood
  5.46 m deep over a bed of −1.3 m at the Ponte della Colombiera and flooded its deck
  (`water.map-test.ts` holds the estuary's spate 1.5–2.8 m deep, under 1.5 m a.s.l.). The carve and
  the reach keep `w`, since a reach across a polygon would pass the tile's halo (32 m) and `w`
  carves the channel the polygon's own bed already holds. The width at a point of the polygon is the
  diameter of the widest circle inside its outer ring that holds it, less the share of that circle
  that is island (a hole, counted on a 32 × 32 lattice), the circle found by moving its centre
  uphill on its distance to the ring in steps of 1 to 32 m and back, in 16 directions built from
  square roots, so every machine gives the same bits. A chord square to the line, the estuary's own
  170 m, measured a stream that runs into a polygon from the side as the river's length (450–1,100 m
  on the Magra's polygon at Aulla), and a circle kept out of the islands took the estuary at 171 m,
  a spate 1.09 m a.s.l., 0.09–0.11 m over four boardwalks' 1.0 m decks: the water across an island's
  two channels is the section. A polygon narrower than the line never deepens it (OSM drawing short
  of the water). The line's output keeps the two samples either side of every crossing of a
  polygon's outline (`waterLine`), so the width steps at the edge and not over the next segment. The
  vertices' widths use every river polygon whose waterways include the piece, the widest where two
  overlap. The flow width moves no terrain, wall or road. It clears the 21 bridges of the coast's
  list but the canal's and two of the estuary's boardwalks (`water.map-test.ts`, [Known data
  limitations](#known-data-limitations)), and Sarzana's footbridge.
- **The sea beyond the play area** (issues #20 and #21): Sarzana's part grows Lunigiana's box over
  the Gulf of La Spezia, which its mask leaves out of the play area, and the coast's part (#21)
  brings the sea off Marinella and the Magra's mouth, kept in play west of the perpendicular to the
  coast at the Parmignola's mouth, so the shipped map holds the sea the coast test region built
  first. The Gulf's corner, in x −23100…−19995, y −8500…−5734, is cut along the tiles'
  sides and the box's edges, drawn beyond the play area as its terrain and trees are; no isobath of
  Liguria's survey lies in it (data/raw/lig/sarzana's nearest vertex lies 455 m south of the box),
  so its floor is the shoreface profile's, blended to the survey's within 1 km of it ([the sea
  floor](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts), below). The coast's
  isobaths (`data/raw/lig/coast`) lie in the rest, which `coast-sea.map-test.ts` holds to the
  survey. The lakes' checks of `water-areas.map-test.ts` leave the sea out: it is carved to its
  floor, not to a lake's shelf, and a piece cut with no shore of its own (the 1,100 × 500 m one at
  the box's south-west corner) stands over every node of it. The sea's own checks run on all of it
  (`sea-checks.ts`, shared with `coast-sea.map-test.ts`): every node under 0 m but where the shore
  holds it: at the coastline, where the beach face rounds to 0 m, and where a breakwater's or a
  pier's area raises it (the harbour of La Spezia holds several). The check measures the distance
  from the coastline on OSM's whole coastline (`shoreEdges`), not on the sea rings, which the tiles
  cut: the node (−24000, −6840) on the last tile's side stands 0.8 m from the crossing along the side
  and 0.6 m from the line that goes on beyond it, and rounds to 0 m. The coast of the strip is OSM's
  whole: `fetch-rt sarzana` read it from Sarzana's own extract, which holds the same
  line as every part's extracts merged, so the strip's sea cells (source `sea`, 0 m) are right.
- They are carved node by node, each node from its own position and the vectors alone, so a tile's
  window needs no halo. A node is the area's when one of its four cells is (the cell's centre inside,
  filled from the anchor as the land cover is), and on the water's edge when one of its cells is in
  no water area (the seam between two polygons of one river is no edge). A lake's nodes are carved
  to its level less 0.1 m for each metre from its shore, 3 m deep at most, and its edge raised to
  the level (by a rounding at most, the level being no higher than the spill), so the shore holds
  the water drawn up to it. A river polygon's inner nodes are carved to the floor of its waterways
  at their nearest point (their surface less depth/2, as the line itself is carved within w/2, and
  0.05 m more, so no node rounds above the floor the game's water stands on), and its outer edge is
  left, so the bank starts on its outline (riverside paths keep their ground) and the terrain hides
  the water's edge; where it lies under that floor it is raised to it (and 0.05 m over, so it does
  not round below), before the claims, so a road on it keeps its own level: OSM maps the Tassonaro
  6 m off the LiDAR's channel above its mouth, and the water drawn to the outline stood 0.7 m over
  the channel's gravel there. Its gravel bars (`pebble` cells inside it) are raised to 0.3 m over the
  surface, dry until a spate tops them: in the pass under the water kept below the decks, so a bar
  never stands over a capped surface. Ground more than 1 m over the water's top (a lake's level,
  the ground a river was sampled on) is left: an island, a quarry face a pond's outline climbs. The
  lakes and river polygons are carved before the lines, whose own beds then cut their channels
  through a lake's edge and a river's bars, both before the claims, which may not write on them but
  for a river polygon's outer edge, and the river polygons again after them, under the water kept
  below the decks.
- **The sea floor** (`sea-floor.ts`, issue #13): the tile pass's first carving sets every node
  inside a sea area (filled from the anchor, so a node comes out the same in every window that holds
  it) to the floor at its point (`seaFloor`), node by node with no halo, before the lines, whose
  channels then cut through it; the shore's nodes are left as the terrain has them. A point reads
  two kinds of contour. One is the shore line: OSM's coastline, islets included, less each segment
  whose land side (0.5 m off its middle) lies in a river or a lake, at the shoreface profile's depth
  for the point's own distance from it (`shoreLines` in `coast.ts`). That drops the closure across
  the Magra's mouth (way 1379669802, in the estuary's relation 21151807), which as shore line left a
  0 m sill, and foam, across the mouth; and taken at 0 m rather than the profile's depth, the shore
  line held the floor off the Tuscan beach at 0.00 m from 29 to 273 m out. The others are each
  depth's nearest isobath within `REACH`, 1,500 m, of the lines 50 m long or more (`SHORT`): the
  shorter lines are the survey's broken bits, stacked a metre of depth apart within a few metres
  where its rasters meet or end (82 line ends along N 4877234.7, and at Liguria's sea border by the
  Parmignola, E 581513.3: a wall of water no sea floor holds, so the "10–21 m scour hole" by the
  Parmignola's jetties is the survey's), and rings under 16 m across, which the 4 m grid draws as a
  node's spike. The two nearest contours, at d1 and d2, weigh 1/d − 1/d3 each, d3 the third's
  distance (or `REACH`): the two-contour rule (a·d2 + b·d1)/(d1 + d2), which steps where a third
  contour comes nearer than the second, made continuous, as the third takes the second's place at no
  weight. In random runs of four points the plain rule and an angle-weighted one stepped (by up to
  0.33 m and 2.66 m), and this one never did. Within `TRUST`, 1 km, of an isobath the floor is the
  survey's, from `REACH` on the profile's, and between them the one fades into the other: a short
  band raised the floor where the survey's deep edge stops, from 15 to 6.5 m south of Punta Bianca
  and from 13 to 8.1 m south of the mouth, while within 1 km lies all of the retired coast test
  region's sea but its south-east: the Tuscan sea south of y −13700, up to 1.76 km from the survey
  at the region's south-east corner, and a strip of Liguria's along the region's south edge south of
  Marinella (x −9800…−9050, y −15000…−14850), up to 1.17 km, where the floor starts fading to the
  profile. The shoreface profile (`PROFILE`) is the issue's beach face, 8 % down to 0.6 m; then the
  median distance from the shore line of the survey's lines off Marinella (x −9700…−8800, the beach
  the Tuscan sea continues): 2 m at 81 m, 3 at 113, 4 at 169, 5 at 255, 6 at 393, 7 at 540, 8 at 692
  and 9 at 881, and 10 m at 1,212 m off Fiumaretta, where Marinella's survey stops short of that
  line; then the issue's shelf, 13 m at 2.2 km and 17 m at 7.8 km, level past it. The shelf alone
  gave 0.54 m at 243 m off Marinella, where the survey reads 5 m, and 1 and 8 m at 450 m and 1.1 km,
  where it reads 6.4 and 9.7. The floor is a function of the point alone, in + − × ÷ and sqrt
  (`sea-floor.test.ts` checks it against a read of every segment, which found an off-by-one in the
  bucket search, and that two tiles read the same bits at their seam); at the isobath vertices away
  from the river lines and the raised rock it reads its line's depth to within a few decimetres
  (`coast-sea.map-test.ts`). Once the sea is carved, the ground under the piers' areas and the
  breakwaters is raised to max(z, their top) at every node a cell of theirs touches (`raiseAreas`,
  `firstCarving` in `build-grid.ts`), and no river line carves a raised node after: the Parmignola's
  line cut a jetty at its mouth 1.8 m, to −0.3 m at (−8767, −13111).

### 7. Road and rail profiles (`profiles.ts`, `profile-fit.ts`, `deck-humps.ts`, `chain-order.ts`, `chains.ts`, `lifted-runs.ts`, `grid-claims.ts`, `terrain.ts`, `rail-levels.ts`, `road-levels.ts`, `junction-reach.ts`, `path-pass.ts`)

- Pieces are chained through nodes where exactly two ends meet, and the rail's on through its
  switches too (below; `chainsOf` in `chains.ts`). Each chain is resampled every 4 m from the ground
  and smoothed with a moving average. Bridges and tunnels are straight between their ends
  (`levelLifted` in `lifted-runs.ts`), and each end takes the ground 4 m out of it when that is
  nearer the line's level (a tunnel's the lower, a bridge's the higher): at the Ugliancaldo tunnel's
  west portal the terrain model climbs 3.6 m up the hill's face, and the rail's 2.5% grade limit
  carried 1.2–1.6 m of it 600 m along the line past Equi Terme; a bridge end on the slope of the
  Lucido's bank pulled Monzone's line 0.7 m under the ground.
- A rail tunnel's mouth takes the ground at the foot of that face (`Spec.faces`, the rail's pass):
  out along the line at grade, past the 4 m, while the ground falls away more steeply than any
  pass's grade limit (`FACE`, the service and track roads' and the paths' 20%), the samples between
  on the line from the mouth to the foot, the cutting's floor. Liguria's DTM, interpolated from the
  NC5's heights, sees no cutting, and climbs 14–19 m over the 32 m before Vezzano Ligure's two
  Pontremolese mouths (206182859 at (−18336, −3160), 54567426 at (−18332, −3174)): read 4 m out,
  they took 35.4 and 41.5 m, the line climbed into them at 2.5% from 24.4–25.3 m to 28.6 and 29.4 m,
  and its grade changed 4.0 and 4.2% over 20 m there (lines 4 and 2, `railway.map-test.ts`); they
  now take the foot's 25.6 and 25.5 m, and stand at 24.6–25.1 m. A foot the ground past it climbs
  back over by half the face's height, within the smoothing window, is a gully's floor, which the
  line crosses on a bank, not a cutting's: the mouth keeps the ground 4 m out (`profiles.test.ts`).
  A cutting's approach runs on at its foot's level: over the 100 m past Vezzano Ligure's feet the
  ground's highest stands 0.6 and 0.2 m under them; no rail mouth of the four regions has a gully
  before it, so that guard moves nothing today. The rule is the rail pass's: ground falling 20% a
  metre along a line whose grade limit is 2.5% can only be the face over its cutting, but along a
  road's (6–20%) it may be the valley's side under a bench its OSM line misses. At the SR445's east
  mouth by Groppoli (552592651) the ground under its line falls 17.6 m over the 25 m to the foot and
  7.2 m more within the 60 m past it, where the road's fit runs at 155.5–162.8 m: taken to the foot,
  the mouth sank from 159.9 to 152.2 m into a V, the approach falling 14.8% into it where it climbed
  14.8% up the face, and the gully's guard does not hold it, as the ground past that foot never
  climbs back over it. On Lunigiana the face reaches past the 4 m at 11 road mouths, their feet
  1.0–13.8 m under the 4 m reading.
- A tunnel that OSM splits into pieces in a row (where its tags change) is one bore, straight from
  portal to portal, and so is a road's bridge: taken piece by piece, the joint of the SS63's
  two-piece bridge over the Rosaro at Soliera fell toward the ground 12 m under it, and the deck
  sagged 4.9 m there (12% and 6%), so a walker crossing it stayed 0.5 m under the deck; and the
  joint inside the Galleria del Lupacino, at its 140 km/h limit, took the hill's 391 m. So is the
  rail's bridge of two pieces in a row, one deck, as a road's (since issue #19): kept a deck a
  piece, the Pontremolese's second track's joint between 1045531416 (175 m) and 92904328 (391 m)
  stood at 79.8 m, 5.6 m under the line between the deck's ends, a 4.49% grade change over 20 m; it
  now stands at 87.7 m, and no line's grade changes more than 3.48% over 20 m (the Genova–Pisa's
  lines 3 and 5 at (−17447, −4290)). With it Monzone's bridges over the Lucido (140780341/47,
  140780342/32) rose 0.9–1.1 m, the line through the station now keeps within about 0.4 m of the
  LiDAR ground, where it sagged up to 1.1 m under it, and the Lucido bridge
  83729863/140780336/140780348 at (−1600, 2700) rose up to 2.3 m.
- A bridge and a tunnel joined end to end are straight too, before the fit, from the outer end of
  the one to the outer end of the other (each deck still ships between its own ends, at the fit's
  levels, straight but where it keeps to a twin track: Twin tracks below): the ground at their joint
  is the hill's face over the mouth or the valley's side under the abutment, and 4 m out of either
  is the other's, the hill over the bore or the valley under the deck. At Santo Stefano di Magra the
  Pontremolese's two tracks run off their decks straight into their tunnels (206182854 into
  206182859 at (−18112, −2984), 86258947 into 54567426 at (−18101, −2997), 15 m apart): read so,
  their joints stood 4.7 m apart in level.
- A chain of the rail that ends at a node only bridge or tunnel pieces touch (a switch in a tunnel,
  a crossover's switch on a deck, a dead end in a tunnel; `insideNodes`, `Spec.inside`) ends at no
  portal or abutment: it takes the level an earlier chain set at either end of its deck, else its
  other end's. North of Aulla a Pontremolese switch in a tunnel took the hill's 114.9 m and humped
  the line 5.5 m over about 700 m, the line being at 99 m there, and a crossover's switch on the
  second track's deck over the SS665 took the valley's 71.8 m and sagged that track 4.4 m. An end
  the play area's outline cuts (a chain's end with no id) takes its other end's level: the ground
  there is the hill over the bore or the valley under the deck: the Lupacino, cut at x 6700, took
  the hill's level at the cut and fell 3.7% to its portal.
- Within each pass, the next chain profiled is the longest one that touches a node an earlier
  chain already set, else the longest left. Elevations spread along the network from where it is
  pinned, so a short link is not pinned at both ends by chains fitted apart (a lane in Codiponte
  between two levels got a 93% straight line that way). Where a pass leaves a bridge short of its
  clearance over a road a chain fitted after it holds (`unmet` in `road-levels.ts`, 0.1 m under it),
  the pass is fitted again from where it began (`save` and `restore` in `profiles.ts`), the bridges
  now rising over that road from its natural level, as over a road of a later pass: up to 3 times.
  The coast's A12 carriageways, longer than the A15's, are fitted first, and the A15, pinned by its
  junctions, dipped short of its 5.5 m under the deck 84164887; refit, it clears, and the A15's
  viaducts at Aulla, 10 km on, keep their levels: a rule that raises every bridge over a road fitted
  after it moved the SS63's bridge at Comano 1.4 m, over the lane check's bound, and one that put
  the road under every bridge first moved the A15's twin viaducts at Aulla up to 8 m.
- Once every pass is fitted, a deck or a bore whose end an earlier chain pinned asks its two ends'
  junctions to make room, and the roads are fitted again from the start, up to 3 times
  (`road-passes.ts`, `deck-limits.ts`, issue #244). A road fitted first sets the junction a deck
  ends at, or one a few metres from its end, at the ground, and the deck's own fit cannot move it:
  the deck stands short, or its end rises and the road from there to the junction is drawn straight,
  however steep. Two kinds of end ask: both ends of a bridge short of its clearance over a road, or
  of a tunnel short under one, by more than 0.1 m (`short` in `road-levels.ts`), and an end a road
  at grade leaves past the steepest grade its fit draws and past the ground's own climb. Each asks
  the level its clearance gives it (`Ask` in `deck-humps.ts`): the whole of it where the road from
  it is too steep, else its share, less the further it lies from the crossing than the deck's other
  end; and the junctions round it are fitted within reach of that level (`limits`, below). By Santo
  Stefano di Magra the track bridge 99473194 stood 1.94 m over the A12, pinned at both ends; at
  Sarzana the SS62's deck 301036802 ended 3.8 m from a junction the primary 871112399 had set at the
  ground. A deck that clears as first fitted asks nothing: asked of every deck, the roads round the
  coast's bridge 160009179 over the A12, which it clears on its hump, rose by up to 7.9 m; and asked
  whole of both ends, the far end of Cesena's service bridge 1202071335 rose 8.0 m, where its share
  is 2.45 m. Where the ends' shares together still leave the deck short, as they do off its middle,
  the end nearer the crossing asks what is missing there too (`madeUp`, issue #297): moved by their
  shares alone, that bridge, crossed about 10 m from one end of its 62 m, went from 4.42 m over the
  road under it to 4.83 m, of 5.5 m. An end that is no junction, where the deck's own road runs on,
  keeps what it asks as a bound of that road's fit (`bounds` in `deck-limits.ts`), as that bridge's
  near end does.
- The rail's chains run on through its switches (`chainsOf` with `through`): at a node where three
  or more tracks end, the two leaving it most nearly opposite, turning 60° or less as a line's walk
  does (`MAX_TURN`, headings over `HEADING_SPAN`'s 5 m, `rail-graph.ts`), are one track, so a switch
  is a sample inside the fit of the track running through it, and only the track that diverges ends
  there, pinned to it when fitted after it. Ended at every switch, each switch took its level from
  the first chain fitted to it, its smoothing window cut there: on a climb a free end stands half
  the window's climb under the ground (1.0 m on a 2% climb, `profiles.test.ts`). At Vezzano Ligure's
  west junction (−18900, −3500) the four tracks coming up from the east, fitted first, ended 1.7–3.8
  m under the ground (111646538 at 22.6 m on 25.0 m), the crossover 423877054 from that switch
  climbed 5.5% to the next track's, and the tracks fitted on west from them, pinned there, bent back
  up to the formation's level: the lines' grade changed past `railway.map-test.ts`'s 4% over 20 m,
  and the ATR 220's cars stood off the rail head on Vezzano Ligure's west-throat crossovers
  (`consist.test.ts`). A track that diverges and is fitted before the track it leaves still ends
  free at its switch (most in Santo Stefano di Magra's yard); a smoothing that read on past a
  chain's end over the natural profiles of the tracks running on, its weight shared among them,
  moved no level by 0.05 m once the tracks ran through (measured on the rail pass alone), so the
  pass has none. Nor does it hold such a chain back until the track through its switch is fitted:
  held so, about half the ends still ended free, each waiting on another, and no check moved.
- A junction a road's fit sets stays within reach of each junction already set that a road not
  yet fitted leads it to (`junction-reach.ts`): that road's steepest grade (1.5× its class limit)
  over the way there, along it and on through joints no other road meets, and within 30 m (`KNOT`)
  through junctions not yet set, along every road of them, or the ground's own climb between the two
  where that is steeper. (Stopped at the first junction, the reach missed a knot's far side: by
  (−22214, −911) two junctions 18.5 m of links apart were set 5.8 m apart in level, and the 16 m
  secondary 1571048638 between them climbed 21.1%; it now climbs 15.0%.) A link fitted after both
  its ends were set is the
  straight line between them, however steep: east of Collegnago the fit of a road round a hill,
  one end pinned, left its free junction 3.3 m over the ground, and the 12 m unclassified link
  from there to the junction an earlier fit set climbed 53% where the ground climbs 18%; it now
  climbs 22%. So too of each level such
  a road keeps on the way there, at its grade: the rail's clearance over it (`limits`, `railLimits`
  in `road-passes.ts`, issue #20). The junction 295750004 of the primaries 188216040 and
  1295717961, 3.4 m from the Pontremolese's bridge 617064928 over the primary 1295717964 by
  Vezzano Ligure, stood at 22.0 m, set by the primary fitted before it, and the road, dipping to its
  5.5 m from it, ran 2.27 m under the deck within the levels check's reach. A road bridge over the
  rail keeps its clearance there too: each of its ends at least UNDER_ROAD (5.5 m) over the rail
  less what the deck may fall from the crossing to that end at its class's grade (`ROAD_PASSES`), so
  an end rises only where the deck could not clear the rail from it (`roadLimits` in
  `rail-levels.ts`, issue #24). By Pontremoli's station a oneway fitted before Via Ai Cappuccini's
  16.9 m bridge 285979342 set the bridge's west end, the junction of the two oneways 215519481 and
  542097006 4.9 m from the rail, at 236.9 m on the bank of the tracks' cutting, a pin the bridge's
  own fit could not raise, and the deck stood 3.42 m over the rail 54568025. The junction now rises
  until the deck clears the levels check's 2.5 m, though not the profiles check's 5.4 m, as the
  straight deck rises only 10% from there to its east end. Held at the full clearance at both ends,
  every bridge's end rose: Cesena's Viadotto John Fitzgerald Kennedy and Via Cavalcavia, which
  cleared the rail, by up to 4.4 m. The rail keeps its own grade: the roads meet it at level
  crossings.
- A road at grade keeps the level of each road at grade fitted before it that it meets at a
  junction across that road's surface (within w/2 + `ROAD_PAD` of its centreline, as the game reads
  a road): its junction overlap (`overlapsOf`, `overlapPins` and `stuckOverlaps` in
  `junction-overlaps.ts`, `Spec.meets`). From the junction, each of its samples there is pinned at
  the level of the other road's line nearest it, as written, out to a sample of its own at the
  first point off that surface (found to 0.1 m, and kept in the line as written), so the road
  climbs or falls only from the other road's edge. Pinned at the shared node alone, with its next
  sample 4 m on, a road climbing or falling from a junction did so from the other road's
  centreline: inside that road's carriageway it stood over or under the other with its slope, its
  ribbon laid over the main road, and the game's blend of the two surfaces (`groundZ`) put a step
  in the road fitted first. The terrain under the carriageways (below), coming down to the lowest
  road where carriageways overlap, took away the terrain that had held a falling road up to the
  main road's level there, and made such steps more common. Four rules keep the road on its own
  line past the overlap:
  - An overlap's pins hold their own samples alone (`Pin.pulls`): the fit pulls the profile toward
    a pin's level over 30 m round it, and a few pins side by side pulled with their full weight,
    dragging the road past them toward the junction's level.
  - A road still on the other's surface at twice that surface's reach from their junction (`CROSS`)
    runs along it, forking off at less than 30°, and has no overlap: their carriageways overlap
    there only because their widths are rounded up, and held at the other's level along them, a
    ramp off a motorway was pushed off its own ground.
  - A road meets no road that ends at their junction where it carries that road on (the same
    street split into two ways there, turning by less than 60°), nor a side road ending on it where
    it passes through the junction (`metOn`): the surface round such an end is that road's end, not
    a carriageway the road crosses, and held to it, the far half of a split street and a through
    road past each side road ending on it were held flat at the junction's level.
  - An overlap the fit leaves steeper than the pass's relaxed grade on leaving it lets go, and the
    chain is fitted again without it: there the road meets another level close by, another road's
    junction or a tunnel's portal pinned, or a deck humped over a clearance, and the overlap left it
    too little room to reach it.

  Limits stay. A road's ribbon is level across its line, so where it meets a road on a grade its
  edges stand off that road's surface by about the grade times its own half width (0.25 m for a
  5 m road on a 10% road), more where it is the wider road. A road forking off at a shallow angle,
  or one let go, still meets the other with its own slope. On ground steeper than the road's
  relaxed grade, a road leaving an overlap reaches its own line only past it, so near the junction
  it runs up to about the overlap's length times its grade off that line (some 1 m on 30% ground).
  Which road is fitted first, and so keeps its own line, is the order of the fit (`grownChains`):
  by pass, then within a pass the longest chain touching a level already set, not the roads'
  classes. The paths and steps at grade, which follow the
  terrain, are not held so.
- A road's bridge that forks off a bridge fitted before it, at a vertex they share at one of its
  ends, keeps that bridge's level until its line leaves its surface (w/2 + `ROAD_PAD`), and runs
  straight from there to its other end (`forksOf` and `forkBends` in `deck-forks.ts`, issue #245),
  unless the rest of it would then climb past the pass's relaxed grade, or the deck, so bent, would
  break a clearance of its own over or under a road it crosses. One that forks off others at both its
  ends keeps first to the one it would miss most if it ran straight, and to the other only where the
  line so bent leaves it the grade and the clearances. The game blends or picks one of the two decks
  where they overlap (`groundZ`), so a ramp falling from the shared vertex itself
  stood far enough under the other deck, where its line left it, for a car on it to be on the other
  deck: the ramps 182148403 off the A12 and 225715149 off the SS1, falling 11–13%, left it
  2.2 and 1.8 m under it. Unlike a road at grade forking off at a shallow angle (above), which
  would leave its own ground, a deck is held along the whole overlap.
- The profile is then fitted to a grade limit through hard pins: elevations already set at shared
  nodes by earlier chains, and the rail's, the overpasses' and the junctions' bounds. The fit is the
  midpoint of the two grade envelopes, so cut and fill split evenly. A bound the fit breaks (a road
  under its minimum, or over its maximum) is pinned and the fit redone, the pin held within the
  grade of the broken bounds beside it with no other pin between (`heldPins` in `profile-fit.ts`): a
  minimum raised to the reach down from them, a maximum lowered to the reach up, so two bounds
  broken side by side are met within the grade, not in a step. None is moved past what every other
  pin and bound, each at its own level, allows within the grade (`reachOf`): a minimum is raised no
  higher than the reach of the maximums and of the pins that are no bound (a junction's, a chain's
  end's), the maximum at its own sample among them, which the fit checks no more once the sample is
  pinned; a maximum is lowered no lower than the minimums' and the pins'. And none is raised from a
  junction's pin, whose level is set. Raised past a junction's reach, a bound of the SS330's ramp
  1388645825 at Albiano, its twin's 34.25 m 5.7 m from a junction pinned at 33.52 m, took the reach
  down from its twin's 40.16 m 11.9 m on, 38.37 m, and left the junction's 5.6 m link 1250443404
  climbing 87%; raised past the maximum at its own sample, a track's minimum beside its twin left
  the rail 206182844 falling 3.9 m in 5.6 m (36.6%) at (−19005, −3660), 111752500 beside it 48.3%,
  and the twins 206182846 and 111752500 3.63 m apart at (−19011, −3655): 60 pairs of tracks side by
  side stood more than 0.3 m apart, 56 with every bound held, as before the rule (review of issue
  #20; they fall 5.8% and 14.8% again). Pinned each at its own level (issue #20), the A12's Livorno
  carriageway left its Vara bridge (60208802) at its end's 29.56 m, 5.5 m over the road under it,
  and fell to 28.06 m 4.2 m on, its twin's level less 1.5 m (`TWINS`): 36%, and 24% over 8 m; the
  A15's 86257880 fell 2.9 m in 4 m off its deck onto 130432284, and the A12 at (−14607, −6387) 7.25%
  over 100 m off its deck 23339993. They now leave their decks at 6%.
- Where the fit strays more than 4 m from the smoothed ground, the grade limit within 60 m is raised
  in 10% steps, up to 1.5× the class limit (`RELAX`), but for motorways and trunk roads, whose pass
  never loosens it (`relax` 1 in `ROAD_PASSES`, issue #19), as on an embankment: the A15's Parma
  carriageway at Calcinara, at grade over a dip the survey reads 13 m under its twin 12 m beside it,
  relaxed, climbed 8.5% over 8 m and 6.7% over 100 m into it and out. Junction-reach links take
  their pass's `relax` too.
- Every road but the motorways and trunk roads follows the ground's climb (`climbs` in
  `ROAD_PASSES`, `climbOf` in `profile-fit.ts`, [ADR
  0014](adr/0014-roads-follow-the-grounds-climb.md)): each segment's grade limit rises to 1.5 times
  the grade of the smoothed ground between the points 40 m either side of it, where that is steeper
  than the class's grade, up to the same 1.5× the class limit the fit relaxes to. A hillside climbs
  over the whole 80 m, so the road lies on it; a step in the survey shorter than that (the gap an
  unmapped bridge's deck leaves in the LiDAR, a wall its line crosses) climbs only its height over
  the 80 m, and the road bridges a low one at its class's grade (up to about 5 m on a main road, 8 m
  on a lane, 10 m on a track; a taller one up to the relaxed grade). Within 40 m of a chain's end
  the window is cut there, so the road follows the climb of the ground beside its end, and a low
  step there reads steeper and may be climbed up to the relaxed grade: shifted inward to keep its
  80 m, the window read a lane's climb up a bank from its junction over the flatter ground past the
  bank's top, and held the lane under the bank. Held to its class's grade until it strayed 4 m, a road climbing a steeper hillside ran in
  a cutting up it and on a bank down it. The steepest each class may climb is what it was, though
  more of its length climbs near that. Without the ceiling the road followed the survey's ground
  wherever it climbed, and where an OSM line leaves its road's bench (the inside of a hairpin) or
  crosses a cliff, it climbed past what the traffic climbs (ADR 0014 holds the measures).

| Pass (in order, `RAIL_PASS` and `ROAD_PASSES` in `profiles.ts`) | Grade limit | Smoothing half-window | Rank |
|---|---|---|---|
| rail | 2.5% | 100 m | 2 |
| motorway, trunk | 6% | 100 m | 0 |
| primary, secondary, tertiary (the SR445 is primary) | 10%, up to 15% on a steeper hillside | 20 m | 1 |
| unclassified, residential | 15%, up to 22.5% on a steeper hillside | 20 m | 3 |
| service, track | 20%, up to 30% on a steeper hillside | 20 m | 4 |
| tracks only the CTR has (written after every road) | the nearest running track's level | – | 5 |
| paths and steps: their bridges and tunnels, and the paths and steps at grade that lead onto them (`PATH_PASS`, after every road) | 20% (30% relaxed) | none | 6 |

- Motorways and trunk roads take the rail's long smoothing and a gentle grade, and their rank keeps
  their cells against every road and the rail. The A15's two carriageways keep within the
  motorway's 6% over any 100 m, plus the 0.1 m rounding (`carriageways.map-test.ts`, on every
  region). Primary and secondary roads share tertiary's pass
  and rank, so the SR445 keeps the profile it had as a tertiary road.

- Each profile is written into the grid (recorded as a claim, then written in each tile's window in
  the order of the passes, as [Pipeline](#pipeline) says): the core (max(w/2 + 0.3 + 2, 3) m, half a
  4 m cell past the carriageway's edge, `coreHalf` in `grid-claims.ts`) takes the road elevation,
  and the next 8 m blend back to the terrain. Each piece is cored at its own width: a claim holds a
  core half-width per segment, and `flatten` (`terrain.ts`) writes each node by the core of its
  nearest segment. `Spec.w` in `profiles.ts` is one width for every piece (the rail's and the CTR
  tracks' 4 m) or each piece's own (a road's `w`). Cored at its widest piece's width, as before
  #18's review, a chain widened its core all along wherever a wider piece joined it: Fosdinovo's
  8.4 m 519669896, joined at (−4469, −4510) onto the chain of the Strada comunale per Campo Cecina,
  grew its core as far east as x −592, moving lucido's nodes 4–16 m off a road whose line and z
  were unchanged, and the 5.6 m SP59 di Vinca (303224617), cored as its chain's 12 m road, cut the
  bank above it at (52, −292) far under the LiDAR, under five houses. Where every piece of a chain
  has one width, its claim's box and writes are as before. A core that stopped at w/2 + 0.5 left
  the outer node of most cells the carriageway's edge crossed on the hillside, so the drawn road
  leaned across with it, enough to roll an Ape over. The wider core still leaves it wherever the
  edge crosses a cell past the core, at junctions, bends and road ends as on banks, so once the grid
  is built the terrain is brought under the carriageways (**Terrain under the carriageways**, below,
  issue #211). At junctions the lower rank keeps the cell, so the main roads (motorway to
  tertiary) beat the rail and the rail beats the rest. But an approach's core past its deck's end,
  in its own chain or where a deck of another chain ends, yields to any other core whatever the
  ranks; behind the end the approach keeps its core (issue #19): the A15's approaches, rank 0,
  held the track 137475085 under the Parma carriageway 491154909 up at the deck's level.
  And a way that sinks beside another takes the nodes its core reaches from the other's shoulder,
  the part of its core past its carriageway's edge, whatever the ranks, where the other stands more
  than `ONE_LEVEL` over it there (`Claim.sinks`, `Claim.half` and `flatten`'s `shoulder`, issue
  #245): a road at grade out from a tunnel's mouth, as far as it climbs a bore's cover (5.5 m) at
  its pass's steepest (`sinking` in `grid-claims.ts`; behind the mouth only the corners of the cells
  its carriageway runs in ahead of it, as its mouth's claim does), and a path or steps at grade
  under a deck (`path-approaches.ts`). The nodes in the other's own carriageway stay its, as do
  those in the carriageway of a third way on the other's level. The yard's tracks by Vezzano held
  the road 1352409569's approach to its mouth at the rail's level by their cores, so a driver read
  a car past the mouth off its level, and the A15 held the steps 374756566's cell under its deck
  (below).
- The tracks only the CTR has take, point by point, the elevation of the nearest running track
  (the old yards lie level with the line; Equi's sidings are 17 m from it), set right after the
  rail pass so a road crossing one is pinned to it there. They are written last (rank 5), into
  cells no road took.
- Grid nodes inside the wider streams (w ≥ 4 m) are protected (`wetOf` in `build-grid.ts`) but where at-grade track shares a
  `culvert:` vertex with the stream (the culvert a crossing at grade gets, `keepSpans`): within the rail bed's half width and a
  cell's diagonal (7.66 m) of it the bed is the track's, which holds the ground across (the Pontremolese's two tracks, 3 m
  apart, cross the Fosso della Righetta, a named stream sized 4 m, on a 4 m embankment with the stream's bed 7 m under the rail
  head: the track hung over a notch 7.4 m deep at (−20164, 24432), and water stood on the bed at 0.6
  m³/s per km²): no road writes them; so are a
  narrower stream's (within w/2 + 1 m of its line) under a road bridge's deck (its carriageway and
  1 m either side, between the deck's ends), where no road stands on the ground: an approach road's
  core reaches its full width past its end, and under the SP41's 12 m bridge at Pognana it filled a
  2 m stream's bed to the deck, where its spate then stood. At grade the stream runs in the road's
  culvert, and under the rail its channel dips under the bed ([section
  8](#8-water-under-decks-waterts)), so neither is protected. Bridges and tunnels write nothing;
  the ground under the decks is lowered once the grid is built (below).
  A wide stream's protected band yields on the apron past each end of a deck that spans it (`bankOf`
  and `spans` in `build-grid.ts`, for every bridge alike). A deck spans a stream when its line
  crosses the line of a band (sampled every 2 m). The apron runs from the deck's end out one cell
  (4 m), and abeam of the deck's line it reaches half the deck's width + 1 m + half a cell.
  Its nodes are not wet, so the approach's holds and cores write the deck's level there. A deck
  shorter than its stream's band stands on land at its ends: the Torrente Gordana's 7 m, 4.5 m either
  side of its line, passes under the track bridge 291684961 by Zeri, 8.5 m, one end 2 m off the
  line. Without the apron the nodes past that end kept the channel's 592.5 m, 4.6 m under the deck's
  end at 597.1 m, and a car's left wheels rolled down the bank. The channel beside the apron and
  everything under the deck keep their bed. A disc round the end dammed Fosso del Bastardo's channel
  3.3 m high at (1644, 3168), which walled off bridge 689547596's end, so the apron is a cell
  deep and no more.
- **Paths and steps** at grade follow the terrain as the game draws it (each vertex on the mesh
  under its point as shipped, a cell split along its south-west to north-east diagonal), but where
  they lead onto a bridge or into a path's or steps' tunnel (issue #19: a path's or steps' bridge;
  issue #26: the end of any road's or rail's bridge, which can stand over the ground where the
  bridge clears a stream: the track bridge 291684961 by Zeri, 8.5 m long, ended 2.5 m over the bank
  where the hiking path 291684761 at grade met it). Their bridges and
  tunnels are profiled last (`PATH_PASS`
  in `profiles.ts`, run by `path-pass.ts`), each chain from the levels set at its ends: the way it meets at grade (a
  fitted road's level), the deck of its OSM `layer` it joins, else the ground. Each is fitted
  sample by sample (`ramps`), as a road at grade is, at the service and track roads' 20% (30%
  where the fit strays from the ground), over or under the ways it crosses (`road-levels.ts`:
  `maxheight`, else 2.5 m for a way only people use and 4 m for one vehicles do, plus the 1.5 m
  deck) and under the rail where the track crosses (`roadBounds` in `rail-levels.ts`: `maxheight`,
  else 4 m, plus the deck, on the sample nearest the crossing, which an end's pin outranks when
  that sample is the end), and straight between two pins it cannot meet within that grade (a
  stair). So a tunnel whose ramps OSM maps inside it dips in its bore from the roads at grade at
  its ends: held at the rail's clearance at an end where a road had set its level, Cesena's
  Sottopasso del Mare (23605012), the Sottopasso Ravennate's south end (69738415) and the
  underpass 64924424 by Via Sant'Andrea stood 5.4–5.8 m under the road they share a node with, and
  their mouths were buried (issue #127). Unsmoothed, a deck is the line between its ends before the
  fit.
  A bridge's deck then spans between its humps, each sample raised to the lower of the highest
  before it and the highest after it (a bore keeps its dip, and so does a deck held under a way over
  it): fitted sample by sample, the coast's 153 m cycle footbridge 522153380 fell from 7.7 m over a
  driveway to 1.8 m and climbed back to 6.1 m over a footway, at 25–30%.
  Their decks write no cell, and no road takes a bound from a path's deck. A deck's end where a
  path or steps at grade leads on is left to the fit (`endLevel` undefined, `Spec.ends`), and that
  path is its approach (`path-approaches.ts`; the two ends of every road's and rail's bridge that
  hold a level in `nodeZ` seed it as a path deck's nodes do): it meets the deck there at its level
  and closes its offset from the terrain at its class's grade (`APPROACH_GRADE`: a path's 30%,
  `RELAX` × the pass's 20%; steps' 70%, the tangent of `WALK_SLOPE`'s 35°, a stair's 16–20 cm risers
  on 25–30 cm treads, where a path's 30% would stretch the station's 19.6 m steps at Aulla to the
  ground only at their top), straight between pins it cannot both meet; that stretch is written into
  the grid at the pass's rank, under every other claim, and the vertices it lifts pass the approach
  on to the paths at grade beyond them; a path fitted before one of its vertices was lifted is
  fitted again from it (fitted once, Aulla's path 717897182 stood 1.3 m over the steps 717897183
  where they meet, and Fosdinovo's 1326730177 0.9 m over 1335936638). A road's level bounds an
  approach but never starts one: approaches are seeded from path decks alone, and from a pier deck's
  end where its way runs on at grade. A path deck's end stands on the deck of a road's bridge of its
  OSM level that it is drawn along, within a walker's reach of it (`footReach`: 3.9 m from a 5.2 m
  road's line) and the path's half-width, the deck's end included, as a sidewalk drawn as its own
  bridge starts flush with its road's (`deckUnder`): Pontremoli's footbridge 697178905, 3.2 m off
  the 5.2 m bridge 81988655 over the Magra, started 0.17 m before its deck and ended 3.52 m off it,
  a few centimetres past the 3.35 m the two half-widths made the reach, and both its ends took the
  bank's ground, 234.8 and 232.5 m, 4 and 6.5 m under the deck's 238.8 and 239.0, the footway
  leading on from its east end climbing 74% over 8.7 m, so that a walker along it never got onto the
  deck. A dead end stands on one of any OSM level, whatever their `layer`s
  (`deckUnder`'s `anyLevel`), else takes the uncarved ground: the sidewalk 1474250671 (`layer` 1),
  drawn as its own bridge along the SS62's 26498548 (`layer` 2) at Sarzana, fell 5.5 m in its last
  4.3 m to the ground at its dead end, 1.4 m from the sidewalk 1473703399 passing under it, which
  stood 1.48 m under it on its profile and −1.53 m on the ground. An end indoors takes no level of
  its own (`indoorEnds` in `indoor-ends.ts`, issue #247): its deck or bore runs level to it from its
  other end (`Spec.inside`), but where something it crosses bends it: a bridge's or a bore's end at
  a lift (OSM's `highway=elevator`), unless every way through the lift is on that end's OSM level,
  and a bore's or a bridge's dead end at a door (`entrance`, `door`). A lift is one node that the
  ways of two levels share, so the build gives such an end a node of its own, one a level, and a
  bridge or bore that passes the lift on its way takes it too: joined at
  the lift, Vezzano Ligure's footway 1419380935 set out from the floor of the subway's stub
  1419380934, 4 m under the street, and passed 1.02 m over the subway 1419380923. Pinned at the
  ground over its basement door, the 1.4 m bore 717088463 by Aulla stayed at 350.8 m, and the
  landing 717088457 rose 2.6 m over the ground to clear it and still fell short. Left to the fit
  alone, an end indoors climbed or fell toward the ground at the grade limit: that stub 0.6 m in 2.4
  m, and the goods lifts' bridges 838329916 and 838329918 by Pontremoli 3.8 m in 12.7 m and 5.0 m in
  16.8 m. The steps 984450799 beside one such lift in Cesena's hills are mapped 2.7 m long from the
  subway's floor to the street: with the street back on its own ground there they climb 4.6 m
  in that length, too steep to pass for a stair (1.3 m before, when the lift's end sank the street
  3.7 m). The first `MOUTH` m (5.66) out of each joint keep the grid at the joint's level, and at a
  bore's mouth the
  hold is written ahead of every claim (the profiler's `mouth()` hook): the stream banks carved
  under the footbridges' ends had sunk them 2.5–3.6 m. Crossing over a fitted tunnel or under a
  fitted bridge, an approach is held at the breaking point and fitted again for its clearance
  (Cesena's 22776463 over the Sottopasso Cervese's bore), and the sample where it crosses ships the
  fit's level and is written into the grid; past a footbridge's end, under its deck, an approach's
  core yields to any other (`deckEnd` in `flatten`), as a road's does: the ramps' cores of Cesena's
  footbridge 683510421 held the ground under it at the deck's level, and the path 22776463 passing
  under it ran 3.5 m under its deck. A building's floor (`z0`) reads the ground as it
  stood before the approaches' claims (`floors` of `tileByTile`, `floorsOf` in `floors.ts`), so
  the stairs to an underpass go down under it: on the grid they carved, Cesena's station (185180766)
  sank 4.8 m into its plaza, 1.0 m of its 6 m showing, and 68910735 and 1270896860 by it 2.9 and
  4.2 m, the footways to the underpass 43076054 running on its wall. Fitted at the terrain's
  level, the station's steps at Aulla Lunigiana (1388757323, 1388757324, 1388757327) stood 5.8,
  5.4 and 4.1 m over the underpass they lead into (1387000572), and now meet it. A road tunnel under
  a path or steps at grade dips under it: Aulla's car park aisles drop 2.8–3.0 m, and Cesena's
  Secante (23130071, 23130300) 0.4–0.5 m.
- A path or steps at grade that crosses a fitted deck or bore on another level is fitted as an
  approach is, from its clearance there, whether or not a deck of the path pass leads onto it
  (issue #20; `clearances` and `clearanceAcross` in `road-levels.ts`, `clearancesAtGrade` in
  `path-pass.ts`, `crossing` in `path-approaches.ts`): under a road's or a path's bridge, the
  clearance under its deck (a person's 2.5 m and the 1.5 m deck, or `maxheight`) every 2 m along
  it as far off the deck's line as the deck's walk walls read a way under it (`walkSide`, the
  way's walkers' reach and the corridor's 0.25 m, [Walls under the decks](#walls-under-the-decks))
  and a step past, so it keeps a corridor through the low space; under the rail's, the rail's
  5.5 m as far as its ballast's slab and the way's walkers' reach (`RAIL_SIDE`: bound where the
  lines cross alone, the sidewalk 1473703387 by the SS62 at Sarzana kept 5.50 m under the rail
  bridge 86258970 there and 4.33 m within the levels check's reach, 5.50 m now); over a tunnel, the
  bore's clearance over it, across its carriageway. Each holds only abeam of the deck or the bore,
  strictly between its ends: past an end the nearest point of it is that end, at the ground's
  level where a deck meets it, and the sidewalk 1473703399 by the SS62, 5.8 m past the end of the
  sidewalk bridge 1474250671 then pinned at the ground, dipped to 6.50 m, 4.4 m under the terrain
  beside the road's core. Where the ground breaks a clearance, the fit holds the one it breaks most
  first, so that of two on one sample the tighter holds (taken in turn, Via Torrione San Francesco,
  48560613, shipped the 24.06 m the footbridge 1392737826 asked where 1392737825 beside it asked
  23.2 m), dips to it and closes back to the ground at its class's grade (`APPROACH_GRADE`). Where
  the ground keeps a deck's clearance, it claims its natural level there but ships the grid as
  finished (`held`): another road's core may hold the grid under it, and the deck's clearance
  bounds it from above (shipped at its uncarved 11.0 m, the sidewalk 1473703387 stood 1.6 m over
  the mesh of the SS62's cut it runs in); over a bore it ships its level, which the bore's mouth's
  hold may have lowered the grid under (on the grid, the footway 1462688623 ran 0.01 m over the
  service tunnel 376037643's mouth, and Vezzano Ligure station's subway stairs 0.40 and 0.20 m over
  its stubs), but where the finished grid keeps the clearance it ships that (`shippedLevel`): at its
  uncarved 30.9 m on ground cut to 30.45 m, 4.4 m over the subway's stub, the footway 1419380935
  stood 0.41 m over the platform it runs on. These fits come first, and their claims before every
  other approach's, as the holds
  and the cores round a deck's ends held the ground under it at the deck's level: Via Mazzini
  (814776126) at Sarzana ran level with the Via Cittadella arch over it (814776124, 7.2 m), at
  24.6 m on its natural 20.3, and the path 205452561 under the A12's decks (205451511, 205451513)
  at 37.4–39.1 m on its natural 33.8–34.6, 2.25 m under them (0.67–0.74 m on the ground the game
  stands on); the A15's 10.2 m deck (374756512) at Santo Stefano di Magra stood 1.23 m over the
  steps 374756566 running 45 m under it at 6° by its north end (0.70 m on the ground), on ground
  the DTM reads 0.6 m under it, where a walk wall closed them (`map.map-test.ts`'s "walls: none on
  a road"). Via Mazzini now runs 3.50 m under the arch (2.58 m on the ground, where the arch's end
  node 2.4 m off it holds the mesh at the arch's 24.6 m), the path 5.27 and 5.97 m under the A12's
  decks, on the ground too, and the steps 4.00 m under the A15's, on their profile and on the ground:
  the A15's northbound carriageway 1514016673, at grade (OSM's `layer` 2, no `bridge` tag) for
  126.5 m between its Prati and Vezzano viaducts, held the grid node 2.3 m off the steps' line at
  its 48.98 m by its core (rank 0, 7.3 m), 1.5 m past its carriageway's edge, which the steps take
  since issue #245. The step in the ground at that carriageway's edge is walled from the cut under
  the deck ([Walls under the decks](#walls-under-the-decks)): with the walls opened there for the
  carriageway's own walkers, a level over them, a walker in the cut came up onto the deck at
  (−18771.4, −3701.9) (`under-decks.map-test.ts`). Fitted before the approaches out of a bore's
  mouth, the paths over the bore rise over it: Vezzano Ligure station's subway stairs 1419380930 and
  1419380931 stood 0.4 and 0.2 m over its stubs (1419380925, 1419380924) and clear them by 4.5 and
  4.2 m, and Aulla's footway 1311831119 clears the tunnel 1311831121 by 4.0 m (0.4 m). A road's
  bridge takes no bound from a path or steps at grade under it, its approaches keeping their level.
  A path or steps at grade inside the carriageway of a road at grade that a
  path's bridge leaves from is that road's sidewalk there, and no crossing (`sidewalk` in
  `road-levels.ts`, issue #247): the footbridge 93746169 rose 4.7 m in its first 5 m off Via Aurelia
  to clear the footway 1423036800, 3.4 m off the road's centreline, which dipped 1.3 m under the
  road. None dips under the water within its core's reach (`coreHalf`, which its claim writes;
  `waterTopOf`: the surface, as settled, of a water whose bed reaches that far, or a lake's or a
  river polygon's): a crossing under a deck whose clearance would take it there, read under the
  deck alone (`under`), not at the steps past it, keeps none, and the path keeps the ground under
  that deck as before; one deck's bound 0.6 m under the water dropped all six of the path
  1134003774's when the guard read the whole path. Where the uncarved ground under that deck is on
  the deck's own level, within `ONE_LEVEL` all across it, the path runs over the deck instead
  (`Clearance.deck`, issue #247): it ships the deck's level across the carriageway and writes
  nothing there, as the deck carries it over the water. The bank path 159053025 along the Canale
  Lunense meets Via Fonda's bridge (647881621) so (deck 19.2–19.7 m, bank 19.5 m, its clearance 15.3
  m under the canal's 16.9 m): on the ground the canal carves, it ran 1.35 m under the deck, where
  nobody passes. Over the bridge, not under it, is the user's choice (issue #247). Cesena's path
  1543258759 meets Via del Laghetto's bridge (1543258762) over its stream the same way. The coast's
  bank path 326011444 along the Fossa Maestra, 4 m under Via Bassagrande's bridge (463589363), at
  −1.53 m beside the canal near the sea's level, keeps the ground.
- A road tunnel's mouth opens at its approaches' level: each approach's first 5.7 m out of the mouth
  (a cell's diagonal, the farthest a corner of the cell holding the mouth lies), within its approach
  piece's own core, and behind the mouth, within that core along the bore, the corners of the cells
  its carriageway runs in ahead of the mouth's face (across the bore's line at the mouth: less than
  a cell's side from a point of it along both axes of the grid, `carriagewayCells`) at the bore's
  floor, never over the mouth's level, is written before every other claim and kept against all of
  them (`mouthsAlong` in `grid-claims.ts`, from `profiles.ts`). An approach of another chain (its
  class another pass's, or a junction at the mouth) holds it too, from its own end at grade, the
  cells behind it at its level (`tunnelEnds` in `makeProfiler`). Every other node behind the mouth
  keeps what stands there, and so does the cell under each vertex of a path or steps at grade over
  the bore (within its kerbs, 1 m past the carriageway, of the bore's line: `footways`), as it
  follows the terrain. Held ahead of the mouth alone (issue #17's rule), the corners behind it kept
  the level of what stands over the bore, and the terrain mesh lifted the approach's last metres
  toward it: at Sarzana the A12, 5.7 m over the underpass 89579488 at its north mouth, lifted the
  road out of it 2.4 m within 2 m of the mouth, and the hill over the service tunnel 438625870,
  which no chain of its approach's pass held, the residential 438625873 4.6 m, and a driver at such
  a joint read a car past it off its level (`joints.map-test.ts`). Each other bound has its reason:
  held as deep as such a corner may lie (4 × (|ux| + |uy|) m behind the mouth heading out (ux, uy))
  across the whole core, the cells behind Fivizzano's 16 m underpass 145347886 dropped the nodes
  under the SS63's edges over it, 4.3 m behind each mouth, 6–7 m, and the node between them, which
  the junction there holds 0.4 m over the SS63's profile, stood through its ribbon, which read the
  ground at its corners alone then; read ahead along the approach's heading, the road out of its
  east mouth, turning 34° there, reached 1.2 m behind the face; held at the bore's floor where the
  bore climbs in from the mouth, the corner 2.3 m behind the underpass 378473973 stood 0.4 m over
  the service 378473978 climbing out of it, and the mesh 0.12 m through its ribbon; held at the
  floor, the cell under the footway 1484690678, 5.5 m behind the east mouth of the service tunnel
  376037643, dropped it 2.6 m, 1.7 m over the road in the bore; kept beside the bore too, the
  footway 1462688623, 3.7 m off the axis of its west mouth, lifted the road out of it 1.4 m. Where a
  road at grade crosses over the bore within a cell of the mouth, a corner its carriageway's cells
  and the approach's share is held, and the nodes under such roads stand metres under their profiles
  (the A12 and its slip roads at Sarzana's mouths, Via della Stazione over Pieve San Lorenzo's
  underpass, the A15 over Aulla's 311223875 and 85958292 mouths, and the SS63 junction over
  Fivizzano's west mouth): a car and a walker read such a road at its profile or the terrain, the
  higher, and its ribbon covers the hole. A grid of 4 m holds no face: such a corner is the
  approach's last metres' or the road's over it, and the joints' check reads the approach's. Read at
  its corners alone, a ribbon showed the nodes left beside the held ones at two mouths, so the
  renderer lays each ribbon on that surface between its corners too and the painted lines on the
  ribbon as drawn ([Roads at grade](architecture.md#roads-at-grade)): the SS63's centre line at its
  junction over Fivizzano's underpass sank 0.13 m under its own ribbon, which the held corners 3.7 m
  behind the west mouth tilt across the carriageway, and the footway 1462688623, following the held
  corner beside 376037643's west mouth down 1.3 m, had the mesh 0.56 m through its ribbon (0.15 m
  before the hold); round the 427 mouths the mesh now stands no more than 2 cm through a ribbon,
  which shows at no zoom, and no line lies under its own ribbon (`checkLaid` in
  `src/render/__tests__/tunnel-checks.ts`). The footways beside 376037643 sank into the hold too, as
  a path at grade read its vertices' level off the finished grid bilinearly, which gives a cell's
  sunk corner a share where the drawn mesh, split along its south-west to north-east diagonal, gives
  it none: 1462688623's vertex 4.2 m from the west mouth lay 0.92 m under the mesh and 1484690678's
  6.8 m from the east one 0.96 m, and each climbed 1.16–1.18 m in a metre out of the dip (0.25–0.26
  m before the hold). Read off the drawn mesh at the point as shipped (`finishTerrain`), they lie on
  it and climb 0.33 m at most in a metre there. Kept out of the hold instead (its vertices' cells
  never held, beside the bore too), each footway kept its level, but onto 376037643 from the service
  1579722847 at its west mouth the joints' check read a car 2 m past the joint 1.36 m off its way's
  level (14.53 m, its way 2 m before at 15.89 m), a misread the hold had fixed. A road over the
  tunnel or beside the mouth took that cell at its own level otherwise: at Pieve San Lorenzo's
  underpass under the station (756577583) Via della Stazione, a tertiary road over it 4.5 m from its
  south mouth, held that mouth 5.8 m over the floor, and Via Bugliatico, at a junction 4.2 m beyond
  the north one, 1.6 m over (its level there smoothed 1.6 m over the LiDAR's dip). With issue #17's
  rule both opened 0.7 and 0.9 m over the floor; Gragnola's 52 m tunnel under Via Nuova, 1.2 m
  before, at its floor, two nodes beside its west mouth 5.1–5.3 m lower (163.4–163.6 to 158.3 m, the
  LiDAR 159.1–160.8 m), and the other road tunnels' approaches own their cells, 0.1–0.6 m from what
  a road beside them wrote.
- What a road tunnel's mouth holds for the game is baked (`bakeMouths` in
  `src/render/mouths/index.ts`, the global file's `derived.mouths`), since its tunnel, and the roads
  and the houses round it, reach past the tiles round it: a mouth is an end of a road in a tunnel,
  not a building passage, that no other road in a tunnel goes on from or runs through (a way ending
  where another runs on through the bore is a junction inside it, no mouth: Aulla station's ramps
  1408285960 and 1408285964 meet the underpass 1387000572 at its inner vertices), more than 0.5 m
  inside the play area. It holds its road, where its portal or head wall stands (the road's end, or
  `back` m into the tunnel along its line where a portal at the end would stand on another road),
  the road's surface there (the profile and `ROAD_LIFT`) and the heading out of the hill over 5 m,
  and either a portal (its arch's crown and how far its throat runs in:
  [architecture.md](architecture.md#road-tunnels)), an underpass's head wall (`head`, how far its
  box runs in, `back` 0) or `open`. Its end of the tunnel is its road's line from the mouth, run on
  along the roads of its tunnel that go on from it (each way a fork takes, so a way split inside a
  tunnel reads as one), 40 m in, short of the tunnel's middle (`src/render/mouths/tunnel-lines.ts`,
  every 0.5 m). The mouth is open, buried, where the ground at the mouth already stands the bore's
  clear height over the road's surface (its ramp not in the map's ground, so a face would stand
  inside it); else where a building stands over the way there at its level, the ground under its
  lowest corner (`z0`) less than the bore's clear height over the road (a covered way, which its
  house hides; a house on the hill over a bore hides nothing); else a portal stands where the ground
  over the tunnel (the roads in a tunnel joined end to end with it, every 2 m) rises as high over
  the road as a portal's springing and face wall (`leastCover`: 6.2 m where the way has no
  `maxheight`) and a spot within 40 m of the end, short of the tunnel's middle, leaves it clear of
  the other roads and the track; else a head wall stands at the end where the ground over its end of
  the tunnel rises as high over the road's surface as its coping and 0.25 m (`leastWall`: 5.05 m
  untagged) and its box, clear of them, reaches that bank (in whole metres behind the wall, short of
  the tunnel's middle: `whyOpen` reads the bank as far as that too, so Via Termo's 29.3 m underpass
  under Vezzano Ligure's four tracks, rising to 5.02 m over its floor only 14.5 m in from its east
  mouth, past the 14 m its box reaches, is open on too low a bank); else the mouth is open. A way
  leading out of a mouth crowds it where it passes between the wall's foot (`wallFoot`: 0.5 m under
  the lower of the road's surface and the ground at the face's ends) and its top. A part's road
  tunnels need nothing more: the build finds and bakes their mouths in any region, and
  `src/render/__tests__/tunnels.map-test.ts` (with its Cesena and L twins) checks every one
  drawn, finds again by geometry why each open one is open, checks the roads at grade round each
  mouth lie over the terrain and their painted lines over them, and pins each region's counts of
  roads in tunnels, passages, metres, wall triangles, mouths, portals, head walls and open mouths by
  reason, so it fails until a new part's are looked at and pinned. A bore's wall triangles are cut
  where the ground over its sides crosses its springing or foot, so they follow the ground beside
  its mouths. One open mouth with no room is underpass 205932312's south mouth, under the A12 by the
  coast's east edge, which the bake leaves open because the road out of it turns 43° and climbs
  across where the head wall's side would stand: `whyOpen` (`mouth-checks.ts`) counts a road leading
  out of a mouth as crowding its head wall where the road's carriageway reaches past the arch's
  side, where it skipped every road leading out before and failed the mouth (a unit test in
  `mouths.test.ts`); Lunigiana, Cesena and the L give the same counts as before.
- Rail (`rail-levels.ts`): at a level crossing the rail keeps its own grade and the road meets it
  (the road's profile, after the rail's, is pinned to it at the shared node): a rail pinned to the
  road's natural level made a V of 3.8–5.1% in its grade within ±5 m (an 82 m vertical curve at
  Via Nuova). A road under a rail bridge (or in a tunnel under the rail) keeps at least
  `maxheight` (4 m when untagged) plus a 1.5 m deck below it, and a tagged underpass at grade under
  a rail bridge keeps the rail at least that far over the road's natural level: a sign gives the
  least clearance, and an exact pin at Via delle Cave (`maxheight` 3.20, the deck 1.1–3.3 m higher
  on the LiDAR) held the line 2.5–3.0 m under its bed for 1.9 km, from Equi Terme to the Aiola
  tunnel. A road's tunnel under the rail gives the rail no such bound: the ground over its bore is
  the rail's own bank, not the road, so the road dips under the rail instead. Read off the bank, the
  seven tagged tunnels under Sarzana's part's tracks asked the rail 2.6–6.6 m over its bank, humps
  (Via Termo's, under Vezzano Ligure's four tracks, read 30.5 m off their 29.4–31.4 m bank and held
  them at 35.9 m, with the platforms along them; Via Emiliana's, under the Genova–Pisa's 4 m bank
  across the plain, at 19.8 m over its 14.5 m); the three tagged underpasses in Tuscany are roads at
  grade under bridges. A road bridge over
  the rail keeps its surface at least 5.5 m over the rail's bed (the rail head 0.12 m, the ATR
  220's 4.185 m, 0.3 m clear and the render's 0.9 m deck), the rail held under the line between
  the uncarved ground at the bridge's ends less 5.5 m: at the Equi Terme overpass the roof
  stood 0.46 m in the deck, and now clears it by 1.14 m. That deck stands at least 5.5 m over the
  uncarved ground at the crossing, where the track runs (the bare-earth model has no deck), so the
  rail is never held under its ground there and the road, profiled after it, rises instead: the
  line between the ends' ground of the SR445's 396 m viaduct north of Gragnola (152.6 and 144.9 m,
  its ends down in the valley; the track's ground 157.3 m) held the line 12 m under the ground, and
  a 22 m residential bridge by Gassano, 4.7 m over the track's ground, dipped it 0.8 m in a V whose
  grade changed 4.2% over 20 m. Both now run at grade, the viaduct level at 162.8 m over them: its
  ends' ground is the valley's as the LiDAR flew it before the road's 2017 variant was built (the
  2010 orthophoto shows no road there, the 2023 one the deck's shadow cast far off it over the
  Aulella and the line), so the line between them is no guess of its deck. In Cesena the line ran
  2.9 m under its ground below the Viadotto Pontescolle and 4.1 m below the Viadotto John
  Fitzgerald Kennedy, and now runs at grade under both. The rail stays at least 3 m above a river
  it bridges (wider than 4 m); over the rest, under the CTR's short bridges, it keeps its level and
  the water dips under the deck ([section 8](#8-water-under-decks-waterts)). The named streams' 4 m
  is the build's guess where it measured none ([section 3](#3-features-featurests)): under the
  CTR's 6.7 m bridge by Gassano the Canale di Campiglia runs 1.5 m under the line, and held 3 m
  under it the line rose 1.9 m, its grade changing 4.1% over 20 m. A rail tunnel
  passes under everything: the 3.2 km of the line's tunnel from Equi Terme to Argigliano run under
  the streams on the hillside. The rail's output keeps the profile samples where its elevation
  bends by more than 0.03 m (roads: 0.25 m), so the line drawn and driven follows the grid it was
  written into.
- **Twin tracks** (`rail-twins.ts`, issue #19): two tracks side by side stand on one formation. The
  rail is profiled a chain at a time, each track of a double line its own chain, so each was fitted
  apart from the other: north of Aulla the Pontremolese's two, 3.9–5.6 m apart, stood 1.5 m apart in
  level at their twin tunnels' south portals and 2.8 m at the north ones. A track fitted after a
  twin of its kind (both bridges, both tunnels or both at grade) keeps within 0.1 m of the twin's
  level where they stand on one formation: no gap over 6 m (`SIDE`, `TWIN`) between the tracks of
  their kind lying from one to the other (a deck or a bore between two tracks at grade is no track
  of their formation; on Lunigiana's rail the kind filter changes no profile), whatever their
  headings (a switch's diverging track, a crossing at grade); past that the allowance grows by 2/3 m
  a metre of the widest gap (`PART`, a 2:3 bank between their formations) between tracks within 15°
  of parallel, up to 40 m apart (`REACH`, a yard's width), past which they bind each other no more.
  Its points 2 m apart along it take the bounds, each holding at its own sample (`Bound.here`), on a
  deck or not. Bound only by a twin within 6 m and 15° of parallel, the outer two of Vezzano
  Ligure's four tracks, 15–17 m apart with 3.4–6 m between neighbours, were fitted each from its own
  ground, 2.6 m apart, and the two between could keep to neither; the tracks of Santo Stefano di
  Magra's yard throat, leaving their switches at over 15°, stood 0.4–0.7 m apart within 6 m. A deck
  ships straight between its ends, but where that line breaks a twin's bound inside it by more than
  the bend tolerance (`RAIL_TOL`, 0.03 m) it bends, at the bound the line breaks most, at the
  bound's level, and so on either side until no line breaks one: the fewest straight spans that keep
  to the twin, between knots (`deckKnots` in `lifted-runs.ts`). At the triangle's north apex the
  Pontremolese's up track and the link's leave one switch (687047798, (−17850, −2583)) side by side
  on decks, 1045531422 and 1045531424, and the Pontremolese climbs from there to fly over toward
  Vezzano Ligure (its next deck, 86258947, is OSM's layer 2) as the link falls to the Genova–Pisa,
  each on one deck from the switch's approach: shipped straight, the bounds the track fitted first
  put on the other's samples held in the fit but not in the deck shipped, and the two stood 1 m
  apart where they part, (−17909, −2698). The link's deck now climbs with the Pontremolese's, within
  0.1 m of it, and falls from there; its other track's deck (237201708) bends likewise. Shipped as
  fitted instead, the link held to the climbing track and then fell at the grade limit, its grade
  changing past `railway.map-test.ts`'s 4% over 20 m. Of the decks and bores that bend, some move by
  less than the 0.05 m the map's 0.1 m rounding drops. The earlier fits round the
  switches each mended some places and broke others: smoothing a cut window's end along its
  least-squares line, the smoothing reading the raw ground on past a switch, and binding tracks up
  to 8 m apart as one formation.
- Overpasses (`road-levels.ts`): the rail bridge's rule holds under every road bridge too, so local
  roads pass under a motorway's overpasses. A drivable road under a profiled road's bridge, or in a
  tunnel under a road, keeps its `maxheight` (4 m when untagged) plus a 1.5 m deck under it. Of the
  two roads, the one profiled second takes the bound: it dips under the road above, or, a bridge,
  rises over the road below. A bridge or a tunnel in an earlier pass than the other road takes it
  too, from that road's natural level (its mean uncarved ground within 35 m) and 0.3 m more, as the
  rail does over a tagged underpass: a junction pinned under a Cesena slip road's bridge held a
  service road 1.6 m under its deck (0.18 m over its natural level, which without the 0.3 m left it
  5.32 m), and the Secante's tunnels ran 2.8 m under Cesena's streets. A road at grade never rises
  over a tunnel: a car park's ramp under a Cesena square lifted the square 5.6 m. So a tunnel
  fitted before a road at grade of its own pass over it takes the bound from that road's natural
  level too (issue #20): bound by nothing, the A15's slip road 1364364906 at (−18155, −1218),
  fitted before the A12's slip road 23487716 over it, stood 0.36 m over it, and Cesena's car park
  ramp 68296970 at its square's level, 0.24 m over Via Piazzale Sanguinetti at (586, 579); the ramp
  now runs 29.3–29.4 m, 5.9 m under the street, its north mouth at (594.1, 599.6) under a head
  wall, and the roads at grade at its two mouths fall 6 m into it ([Known data
  limitations](#known-data-limitations)). One chain that
  crosses itself (the SR445's loop at Gassano, built in 2017, runs under its own bridge 13.6 m from
  where it leaves it) takes both bounds from one natural level, as one fit sets both roads: the road
  below stays at most 0.3 m over its own, and a bridge keeps the clearance over that (over its own
  tunnel, a road at grade stays at least 0.3 m under its natural level, and the tunnel the clearance
  under that). Before the rule the bridge stood 0.85 m over the loop; now the loop leaves it and
  falls round to pass under it at the ground. A bound from a road fitted before reads its level on
  its profile as written, the bends between its vertices kept (`zAt` in `profiles.ts`, issue #20):
  read on the chord between its OSM vertices, the A12's 420870862, three of them over 1.4 km, stood
  17.6 m over the track's tunnel 205932308 at (−16017, −3846), where its fit dips to 11.3 m, and the
  tunnel, bound 5.5 m under the chord, ran 0.90 m under it. A road at grade that runs along under a
  bridge's edge, its centreline never crossing the bridge's, is under it as well where the deck
  covers the middle of its nearer lane (within half the deck's width and a quarter of the road's of
  its line: `laneReach` and `lanesUnderDecks` in `deck-lanes.ts`, issue #245), all along that stretch
  and abeam of the deck: it dips under a deck fitted before it, and a deck fitted after it rises over
  it. Bound by its crossings alone, Sarzana's 9.8 m road 491595994, 6.35 m off the line of the A15's
  11.4 m viaduct 156568131, ran at the deck's level under its edge, and a walker or a car on it came
  up onto the deck. A deck fitted before the road is not raised over it as over a road it crosses:
  the ground beside a deck may be the bank its road came on. A road that meets the deck at a node,
  the other carriageway of the deck's road, one within 4 m (`END_RUN`) of an end where the bridge
  meets the ground, and a path take no such bound. One that crosses the deck's line has its
  crossing's, and this one too where it then runs on along the edge past them, more than 4 m past
  the deck's half-width (`CROSSED`). Nor does one that leads there onto another bridge the deck
  does not pass over: bound, Cesena's track 1501218485 ended 5.4 m under the footbridge 1446448275
  it leads onto, beside the bridge 191640668. The bounds under an edge hold their own samples
  alone (`Bound.pulls`): each pulling the road round it toward its level, as a crossing's few do,
  they took 491595994 1.7 m lower past the deck than under it, and back up at
  20%. Each bound holds on its own road's
  samples (`on` in `profiles.ts`): where a chain crosses itself, the chain's nearest sample may lie
  on the other level, and the bridge's bound lifted the loop to it. And it holds at the profile
  samples on both sides of the crossing (2 m either way), as one at the nearest sample left 0.1–0.2
  m short between samples. Inside a bridge or tunnel it holds at both ends along the deck's slope
  (`tilt` in `profiles.ts`), so a climbing tunnel's far portal keeps its level, and bounds on one
  sample keep the strictest (several crossings under one deck). A bridge's `min` bound that the deck
  so carries to its ends holds at its own sample instead, the deck humping over it (`deckKnots`),
  where the fit leaves a road within 60 m of the ends past 1.5 times its pass's grade plus 0.0125
  and past the ground's own climb over 8 m (the map check's bound): only the decks that leave it so
  hump (`fitHumped` in `deck-humps.ts`), and only the stretch within 150 m of them is fitted again,
  between the first fit's levels (a chain is one fit, and refitting the A15 whole for one deck at
  Sarzana moved its viaducts at Aulla, 10 km on; a window from the first such deck to the last would
  hump decks that need none). Shipped straight, the A12's overpass 160009179 at Carrara stood its
  north-east end 9 m over the ground, and the tertiary 1022894442 on to the roundabout climbed past
  its relaxed 15%; humped, the deck rises over the A12 and the link falls 6% from it. Both maps'
  checks (`profiles.map-test.ts`, `cesena.map-test.ts`) read every road bridge. One
  Cesena tunnel keeps less: Via Giovanni Spadolini's 166880964 runs 5.1 m under two service roads,
  its ends pinned by junctions. A bound holds across the other
  road's carriageway, not only on its centreline: every 2 m while within the other road's w/2 of
  its centreline and 2 m past, from its level beside each point; a bound at a deck's end holds
  there alone.
- **Twin carriageways** (`TWINS` in `road-levels.ts`, issue #19): two carriageways of one road (a
  motorway's or a dual carriageway's two oneway ways, each its own chain) that overlap in plan at
  grade keep within 1.5 m (`ONE_LEVEL` less 0.5 m) of the twin's fitted level where they overlap,
  and a deck or a bore of one that overlaps its twin is held at both its ends within that of the
  twin's level beside them. Fitted each on its own, the A15's carriageways at Calcinara, 31135803
  and 136414830, stood up to 5.6 m apart.
- **Rail bed** (`rail-bed.ts`): once the grid is rounded to 0.1 m, each stretch of at-grade rail
  centreline inside a cell caps that cell's four corners at the stretch's lower rail elevation
  plus 0.05 m, floored to 0.1 m, so no interpolation of the cell (bilinear, or the drawn mesh's
  triangles) stands more than 0.05 m over the rail, and raises them to its higher rail elevation
  less 0.5 m, unless a road's core (`ROAD_RANKS`), a wide stream's protected bed, or the core of a
  path's or steps' approach round a deck's slab holds them, the last only where the drawn mesh
  under the track does not read them: `bedLimits` flags each corner of a triangle a stretch lies in
  (each cell split along its south-west to north-east diagonal, as `terrainZ` splits it; the
  diagonal's two corners belong to both triangles), and the bed raises a flagged corner whoever
  holds it. The cell the track's at-grade stretch clips at the end of a rail bridge reaches under
  it, and raised the footway 677363075's cut 1.6 m under the Genova–Pisa's bridges 126256406 and
  236531210 at Luni to the rail's 6.7 m on its flank (nodes (−7032, −11232) at 6.7 m and (−7036,
  −11232) at 7.2 m beside cut nodes at 1.6 m), 2.02 m under the decks; the stretch stands on the
  triangle that leaves the cut node (−7032, −11232) out, so the terrain the game stands the path on
  is its 1.6 m cut, 5.4–5.6 m under the decks. A hold of the whole cell's corners left the track
  standing over the ground where its first metre off a rail bridge stands on the triangle that
  reads the held corner (the path 215212848's node (−18716, 22508), under the rail bridge
  171462124). Within 6 m of a level crossing the road decides. The terrain stood up to 0.84 m over
  the rail by Via Riolo, where two tertiary roads (rank 1) keep the cells beside the line; a corner
  of a cell the line clips lies up to 5.7 m off it, outside the profile's 4.3 m core, and one stood
  7 m under the track in the Aulella's carve north of its bridge. A run-out's at-grade track
  (section
  9) gets the same caps and floors beyond the play area alone (`BedLine.writes`), so no node in
  play moves for it. Where the bed lowers a corner under a carriageway, the road's ribbon stands
  over lower terrain at its edge.
- **Terrain under the carriageways** (`carriageway-lid.ts`, issue #211): an at-grade road never
  dips under the terrain (`roadZ` in `ground-model.ts`), and the mesh spans each 4 m cell from its
  four nodes (`terrainZ`), so one corner standing over the road lifts the road's edge with it. The
  claims' cores (above) left the corner of a cell the carriageway's edge crossed out in the blend
  wherever the road cut across a slope, and at junctions, bends and road ends: three in four of
  Lunigiana's at-grade roads had terrain more than 0.1 m over their carriageway, Via
  Canossa 1.07 m at (−15615, 14412) and the SR445's bend 1.86 m at (−414, 3862), and a tractor with
  its outer wheels there overturned at 4 m/s as at 8. Once every tile is written, before the decks'
  pass, each at-grade road but the paths and steps is laid on the mesh as it ships (its line and
  levels, `lineOut`) and as the game reads a road (`groundZ`): w/2 either side of each segment at
  the segment's level, and a disc w/2 round each vertex at the vertex's level, its outer wedge at a
  bend and its half past an end (a polygon round the arc; `carriagewayPieces`). The game's road
  surface reaches a pad 0.3 m past w/2 (`ROAD_PAD`), which the pass leaves to the terrain as it
  leaves the shoulder past it. Each is clipped against each triangle of the
  mesh, and the mesh and the road's level are both linear over a piece, so its corners bound it: the
  triangle's corners that stand over the road come down by the least common share of their excess
  that brings the whole piece under it, rounded to the decimetre the nodes ship in. So the terrain
  stands at most 0.05 m over any carriageway but where the ground is held (below), and
  only the corners the mesh needs move, only down
  and no further than it needs: beside a steep road a corner comes down to the road's level beside
  it, never to the level a cell further down. A node of the rail bed's track cells stays at its
  floor (`bedLimits`, a run-out's beyond the play area too), the triangle's other corners coming
  down further; a lake's edge stays at the lake's level, so the shore still holds the water drawn
  over its cells (`lakeEdges`); the nodes within 6 m of a level crossing stay as the crossing's
  road leaves them (`BED_CLEAR`), where a road beside it on a lower level would have brought them
  under the panel; the nodes within 12 m of a joint, where an at-grade road goes on as a bridge or
  a tunnel (`JOINT_REACH`), stay as the deck's end run, the cells held behind a mouth and the
  approaches' claims shape them, which a walker's way onto a deck, a truck's lane past a deck's end
  walls and the roads laid round a mouth read; and the notch's nodes stay. The
  roads are taken one after another on the grid as lowered, so where carriageways overlap (a
  hairpin's arms, a junction, a road passing under a bridge's end) the lowest wins: the terrain
  comes down to the lower road, by up to some 14 m where it stood over it as a spike. The game
  blends overlapping at-grade surfaces by how deep inside each a point is (`groundZ`), and the
  terrain held the lower one up to the upper one's level there before, so the upper road's edge now
  dips toward the lower one: about twice as many points on such edges stand more than 1 m under
  their road, and about a third fewer on the lower roads stand more than 1 m over theirs. A road
  now keeps the level of a road it crosses from a junction across that road's carriageway (its
  junction overlap, above), so the two profiles agree there; where one forks off the other at a
  shallow angle, or its overlap let go, they still do not (a known limit). The pass
  lowers whatever stands there, a narrow stream's rock or a river's gravel bar, and what stands on
  the ground follows it: a building's floor (capped at a node the paths' approaches moved,
  `floors`), the walls' slopes, the lanes and the water samples (the perched check,
  [section 8](#8-water-under-decks-waterts)). The decks' pass then reads where a deck stands clear
  of the ground as lowered, so beside a few decks it lowers the ground less than before, by up to
  some 0.3 m. Its costs on Lunigiana, against
  the cores alone: three and a half times as many nodes within 1.5 m past a carriageway's edge stand
  more than 0.25 m under the road beside them (one in 28 of them), where a wheel off the edge drops;
  the rock triangles within 16 m of a road grow by a twentieth; a little less of the narrow streams
  lies buried, the pass clearing more of them than it buries; one building floor in 18 comes down,
  one in some 2000 by more than 1 m (at most some 5 m, a tall block in a town), and none goes up. A
  core a whole cell wider still left most roads of the L test region over 0.1 m at their junctions
  and bends, and cut banks on both sides of every road steep enough to paint as rock, and a bank
  steeper than bare rock (50°) echoes; it buried more of the narrow streams (under 4 m wide, which
  roads may write over), and houses on a bank above a road lost base. A lid in the claims
  themselves, each node of a cell the carriageway runs in held under the segment's level carried
  along its line, lowered every such node whole where one triangle needed only part of it: it sank
  nearly twice as many nodes past the edge under the road as this pass, and the tractor overturned
  more often ([ADR 0012](adr/0012-terrain-under-the-carriageways.md)).
  `carriageway-terrain.map-test.ts` checks every
  at-grade road of every region ([Checks and tools](#checks-and-tools)).
- **Ground under the decks** (`deck-ground.ts`, issue #92): the bare-earth model has no decks, and
  nothing else writes the ground under one, so it reached into most of them more than 4 m from an
  end. On the SP59's bridge by Vinca (310573976, at (1003, −1884))
  the hillside stood 0.93 m over the road 9 m from its end, covering it and its parapet, and on Via
  delle Cave's (140780480, at (−368, 391)) 0.21 m over it. Once every tile is written, each road and
  rail deck's slab as drawn (`DECK_SLAB` in `kinds.ts`: 0.9 m deep under the deck's top, 0.4 m past
  the carriageway or the rail deck's 3.2 m of ballast either side, `src/render/lines.ts`) is read
  every 0.5 m along it, each cross-section across the slab every 0.5 m on the mesh the game draws
  (the ground model's `terrainZ` over the grid as it is lowered, `src/tools/build-ground.ts`).
  Walking in from each outer end, the deck's end run lasts until its slab first stands clear of the
  ground all across, and `END_RUN` (4 m, the issue's "more than a few metres") at most: there it
  meets the ground, which only stays at most 0.05 m (the rail bed's `BED`) over its profile, under
  every road's surface (`ROAD_LIFT`, 0.06 m or more). Between its end runs, the ground stays under
  the slab. A deck's pieces join where they share a vertex with tops within `ON_DECK` (`jointsOf`)
  and the other runs on past it, through it or leaving it the other way: OSM splits a viaduct into
  ways mid-span, and a joint is no end.
  Two decks leaving one vertex the same way stand side by side, a switch or a fork at their end with
  the line at grade behind it, an outer end of each: Santo Stefano di Magra's yard tracks over the
  road tunnel 99395994 leave their switches each on its own deck, and read as joined there they kept
  no end run, so the ground at the switch at (−17647.4, −2269.4) fell 1.4 m under the loop 377677815
  leaving it at grade, 1.07 m under its track (`rail.map-test.ts`). It holds the ground on Cesena
  too, where the footways' decks leave the Ponte del Risorgimento's end beside it (−570, 48) and
  where Via Ugo La Malfa's and Via Corradino Fabbri's decks part (1860, 148). Past 4 m the pass
  lowers the ground under every deck, an OSM bridge drawn over a bank too (Cesena's primary
  70194399). The pass is exact: the mesh and the deck's planes are linear on each triangle, so on
  each one the slab reaches over it holds the corners of the slab's part of the triangle under the
  plane, lowering the triangle's corner that weighs most there first, just enough and at most 0.9 m
  under the plane, floored to a whole decimetre, as the file ships the nodes, so the walls and
  parapets are traced on the shipped terrain. A deck with a cross-section between its end runs left
  in its slab (the lowered ground cleared some in an end run) is laid again over the new stretch,
  until it lies still. A road's or the rail's core holds its nodes only behind a deck's ends (its
  approach): abeam of a deck, between the lines across its ends, a core is an approach's reaching
  past its end, beside or under it. Abeam of a deck is between the lines across one of its segments'
  ends, or outside a bend, past one segment's end and before the next one's start (`abeamOf`, issue
  #20): abeam of neither of the two segments about the 14° bend of the tertiary bridge 23277539 at
  (−15613.6, −6220.8), a node 6.5 m off it counted as behind the deck's end, where the SP331's core
  beside the deck held it 1.7 m over the deck, and the ground stood 0.87 m under its top, in its
  slab. What stands on the lowered ground follows it: a road's vertex at grade where it meets a
  deck's end, a building's floor, a stream's floor under a deck, a wall lamp, a platform's end and a
  parked spot. A first cut, capping every corner of each cell the slab reaches over as the rail bed
  does, cut hillsides metres deep off decks whose slab only grazed their cell; digging as deep as it
  took made pits in streams' beds by abutments. `deck-ground.map-test.ts` checks every deck of
  Lunigiana, Cesena and the L ([Checks and tools](#checks-and-tools)).
- Every bridge and tunnel is profiled, the paths' and steps' last (above), but a pier, which the
  path pass leaves out: its deck is set vertex by vertex, at its water's level and 1 m
  (`pierDeck`, [section 3](#3-features-featurests)); the ground under it is lowered as under any
  deck.

### 8. Water under decks (`water.ts`)

Bridges keep 2.5 m of clearance over the water (`BRIDGE_CLEAR`) and piers 1 m (`PIER_DECK`), as a
pier's deck stands that high over the water's level (`pierDeck`; capped 2.5 m under it, a river
under a pontoon fell 1.5 m under its own level there and on downstream): the surface is capped
there, settled again downstream, and re-carved outside road cores. A water ending under a deck keeps
the clearance there too, as one crossing it does (`endsUnder` in `geometry.ts`): its first or last
vertex within the deck's half-width and its own bed's reach of the deck's centreline, between the
deck's ends (issue #20). Where the build drops the culvert OSM maps on under a bridge ([section
3](#3-features-featurests)), the ditch either side ends there without crossing the deck: the ditch
864556128 by Piano di Vezzano started 2.7 m off the centreline of Via Pratolino's bridge (878660856,
a service road), 0.65 m under its deck, and a spate stood on the deck's verge. Capped, such ends and
the water after them lower the terrain along their channels outside the river polygons. The deck's
clearance wins over a junction: a way ponded up to the water it joins and capped under a footbridge
near its mouth ends under that water's level, as the water after a cap falls on from it
(`capUnderDecks`): the stream 791364133 at Aulla ends under the Magra's level. A bridge stands its
2.5 m over the water a walker on it could reach in a spate, which a deck over backwater that ponding
held up would not. At-grade road crossings imply a culvert, where the water dips 0.3 m below the
road (the two fords over the Aulella, at and below Codiponte, are such crossings). Water left
perched more than 1 m above the terrain (streams that end at a road cut) drops to the terrain,
except inside a wider channel it flows into or in a lake's water, whose carved beds lie under it,
and there only while it still runs downhill (a stream dropped into a river's carved bed never steps
back up): the Canale Doglio through the 18 m² lake at (2934, −2611). Within the reach (`reachOf`:
its gravel bed's half-width, or its own where wider) of a water no narrower than it that it flows
into, a river it joins or the way it continues into, any sample the drop takes drops no lower than
the level it meets that water at, as in a lake's (issue #20). Dropped to its own top there, a stream
stood under that water where they meet. Once the Vara took the Magra's 25 m class, its carve reached
the ditch 819040162 at Fornola on its bank, 14 m off the Vara's line; dropped there, the ditch's
samples in the Vara's channel no longer ran downhill and fell on to their own top on its floor, 12.5
m, half their depths' difference (0.75 m) under the Vara's 13.3 m. A way dropped into a hollow
before the way it continues into had its last samples, within 1 m of their own top, pulled down to
the dropped surface: 789354818, by (−18769, 7946), met the way after it (789354814, of its size) 0.7
m under its start (288.14 m, 288.88 there). The level is read where they meet: read at the nearest
point of any wider water, it held a stream up beside the steeper sibling it runs down with
(788514911 by 788514912), 1.6 m over the way both continue into. It holds in the reach, not in the
channel (w/2 + 1 m) alone: held there alone, the stream 797866067, dropped to its own top on the
Aulella's bank between its channel, 7 m off its line, and its reach, 13 m off, under the Aulella's
level, still ended 0.5 m under it. Every water drops before the pieces flowing into it read its
level (`downstreamFirst`): dropped after them (the widest first, ties by index, which takes a ditch
before the way of its size it continues into), a way held the ways before it at its level before its
own drop, more than 1 m over their top. A narrower water's level is no such floor: where a 4 m
stream flows into a 2 m way, the way keeps its level in the stream's wider channel, over the bed the
stream's carve lowers there, and the 4 m streams 501653280 and 797865829, held at it, stood 1.0 and
1.4 m over their own top. Only the water's lines move. So an end still meets the water it joins
under its level where a deck caps it, where it drops under that level before the water's reach
because the ground there lies under it, or where it is a wider stream that flows into a narrower
way. Nor does the narrower way drop there, as in a channel it does not flow into: dropped, 501653277
left 501653280's 2 m sibling 501653278, which ends with it, 1.0 m over it instead. A lake's water
stands within 1 m of its level; higher, a surface inside its outline is the stream's on the bank,
and drops no lower than the level, where it meets the lake's. The Canale della Fola runs into a pond
570 m from Arlia at its ground, 1.7 m over the level the pond's outlet caps it at (its lowest edge
node, down the outlet's cascade), and its last sample there, over the cascade carved 4 m under it,
stood 3.4 m over the ground; it now meets the pond at its level. Two streams into ponds by Agnolo
drop to their levels: 791367422 up to 1.4 m on the bank its pond's outline reaches up, and the Rio
di Antigo to a level 0.4 m under its own surface leaving the pond, where it steps back up. A sample
after a dropped one stands no higher than the dropped surface while its own carved ground lies under
it, except in a lake's water; where the ground rises past the dropped surface the stream keeps its
own (way 791364133, past a path at grade). The Arcinasso stepped back up 1.0 m at (−8592, 4954) and
way 1430400928 0.1 m into the Magra's gravel before the rule (issue #19, for every part). A perched
sample after a dropped one dropped to its own top, wherever that stood: a stream falling into the
Magra's polygon by Caprigliola (way 789354420) dropped its samples each to their own over the bed
the polygon's carve left rising under them, and stepped 0.1 m back up (32.5 m after 32.4 at
(−16584.6, 2908.5)); held at the dropped surface too (issue #20). A stream's dead end where its
dropped culvert begins under at-grade track is cut back along its line (`clearOfTrack`), to stop
w/2 + a margin off the track: 1 m plus a cell's 5.66 m diagonal for a stream 4 m wide or more, else
2 m. A stub within reach all along is dropped, and the line it joined is cut back in its turn
(`clearOfTrack` runs again until none is dropped): OSM ends the Canale del Pratello at Filattiera
with a 0.6 m way (1263508741) 4.5 m off the Pontremolese's switch at (−16202, 19231), joined to the
stream (1263508739), which was kept, its joint no dead end: the carved bed stood 1.2 m under the
rail head. The stream now stops 4.0 m back (`streamEnds`). The build lists the cuts as `streamEnds`
and throws on one past twice that reach. Uncut, the line hung 4.54 m over the Canale Manarola's bed
at (−14178, 11509), and the Canale del Piccardo stood on the rail bed at (−13423, 9190) in a spate.
A stream under a bridge's end is no culvert under its approach (`bedOf`). The grid is then rounded
to 0.1 m and stored as integer decimetres. The capping and settling read no terrain and run before
the grid is built (`capUnderDecks`); the re-carve runs in each tile's window, which then reads the
terrain under the water samples of its own cells before rounding; the culverts and the perched drop
run on those readings once every tile is built (`dropPerched`).

### 9. The railway (`railway.ts`, `platforms.ts`, `rail-clear.ts`)

Once the rail is profiled and its bed laid, the build reads the railway off the shipped (rounded)
rail, so the game finds the same arc lengths in `MAP.rail` (`MAP.railway`).

- **Lines** (`findLines` in `rail-graph.ts`): the rail is a graph whose junctions are piece ends
  ([section 4](#4-the-rail-on-the-ctr)). A terminal is a dead end on the play area's outline, where
  the track runs on beyond it: within 0.08 m of it (`onOutline`), as rounding to 0.1 m moves an end
  cut on a slanted edge up to 0.05·√2 ≈ 0.071 m off it, while a lattice point off a vertical or
  horizontal edge lies 0.1 m or more away. From each terminal a walk goes on along each of OSM's
  train routes (`route=train` relations: `trainRoutes` in `rail-routes.ts`, each route's ways in its
  running order) that runs the terminal's piece, at every junction onto the piece of the way the
  route runs on (`stepAlong`, past the ways no piece in the map carries), under 60° (headings taken
  over 5 m: a single 0.3 m end segment turns up to 12° on the 0.1 m grid, more than a turnout
  diverges), and never takes a piece twice. From a terminal no route's walk leads from to another
  terminal (OSM maps no route there, or one that leaves its track) the walk takes the way that turns
  least instead. A walk that ends at another terminal is a line, and of two between one pair of
  terminals a route's over the straightest, then the one turning less in all. A dead end inside the
  map (a siding's buffer) is no terminal, but a terminus is (issue #19): a stop position where an OSM
  `route=train` relation starts or ends and that no route stops at on its way (`routeEnds` in
  `rail-routes.ts`), at the end of the piece of the way the trains reach it along (`terminiOf` in
  `railway.ts`). A walk ends at a terminus too, and its line runs toward it, so its trains turn round
  there ([gameplay.md](gameplay.md#the-service)); the termini of one station (the stops' name) end
  one line from a terminal, the one turning less: Aulla Lunigiana's are track 4's, where the Aulla
  => Pisa route (21785496) starts along way 1571417875, and track 5's, where the Pisa => Aulla
  Lunigiana route (21785495) ends along 1571417857, and each made a line of its own the whole way
  from Pieve San Lorenzo. A walk never enters a stub, track that leads only to dead ends in the map
  (`deadEnds` in `rail-graph.ts`: the safety stub past P.P. Chiesaccia's switch among them). A ring
  with no way off the map gives no line. Each line runs the way most of its length was drawn, the
  lines in the order of their first piece in `MAP.rail` (a branch's after the line it leaves), the
  longer first of two from one piece. Taking the straightest way, the build kept one line between
  each pair of terminals and none on the track it did not take: where Sarzana's part brought the
  Pontremolese's two tracks on to the Genova–Pisa's, the Pontremolese's up track through Aulla
  Lunigiana's platforms and the link the Milano–Livorno trains take at Santo Stefano di Magra were
  loops, and Aulla's station stood 37.7 m off any line. OSM's routes in play are the REG
  Parma–La Spezia pair (21846725, 21846726), the REG Milano–Livorno pair (21780039, 21780040), the
  REG Pietrasanta–La Spezia pair (21718837, 21718838), the Lucca–Aulla line's three (6333346,
  21785495, 21785496), the Frecciabianca pair (2215519, 2216863), which give OSM's older `forward`
  and `backward` roles to all but 18 and 28 of their ways (`trainRoutes` reads a route's ways as
  its members with no role, as the current scheme lists them, so their walks reach no other
  terminal), and "da Aulla a La Spezia" (19196992), whose walk joins the north edge to the west
  edge as the Parma–La Spezia's does: one line between them. Seven lines here:
  - **0, Lucca–Aulla**: from the outline at Pieve San Lorenzo (6700,
    3423.2), in the Galleria del Lupacino, to Aulla Lunigiana's track 4, its stop 13949044083 at
    (−12215.7, 6354.9) on OSM way 426008617, a terminus. Its speed limits are OSM's `maxspeed`,
    pieces with one limit merged: 140 km/h through the Lupacino to s 873.7, 85 to Equi Terme's stop
    (s 5979.9), 80 to Gragnola's track-2 stop (s 12016.8), 85 to s 22904.5 and 75 to s 25861.4;
    the last 18.7 m (1571417875) carries no limit.
  - **1, Milano–Livorno**: from the Borgallo tunnel's end at the Emilia border (−25612.5,
    32107.8), down the Pontremolese's down track through Aulla Lunigiana and Santo Stefano di Magra,
    over the link to the Genova–Pisa's eastbound track and on through Sarzana and past Luni to the
    south-east terminal at the coast's outline (−6684.3, −11445.8), at 100–180 km/h.
  - **2, Parma–La Spezia**: from the same point (−25612.5, 32107.8) on the down track
    through Pontremoli, Filattiera, Villafranca-Bagnone, Aulla
    Lunigiana, Santo Stefano di Magra and Vezzano Ligure, over the crossovers at Vezzano's west
    throat (106.6 m OSM tags no limit on, s 21085.6–21192.2) to the west edge's westbound track
    (−19751.5, −4562.6).
  - **3, La Spezia–Pietrasanta**: the Genova–Pisa's eastbound track from the
    west edge (−19743.3, −4490.3) through Vezzano Ligure and Sarzana to the south-east terminal
    (−6684.3, −11445.8), at 105–180 km/h.
  - **4, Livorno–Milano**: from the south-east terminal's westbound track (−6687.1, −11448.5)
    through Luni and Sarzana, over the link's other track and up the Pontremolese's up track through
    Santo Stefano di Magra, Aulla Lunigiana, Villafranca-Bagnone, Filattiera and Pontremoli to the
    Borgallo tunnel's end at the Emilia border (−25617.6, 32106.9).
  - **5, Pietrasanta–La Spezia**: the Genova–Pisa's westbound track from the
    south-east terminal (−6687.1, −11448.5) through Luni, Sarzana and Vezzano Ligure to the west edge
    (−19751.5, −4562.6), at 180, 150, 105, 115 and 105 km/h.
  - **6, La Spezia–Parma**: from the Pontremolese's own track on the west edge (−19734.8,
    −4405.1) up its up track to the same end (−25617.6, 32106.9).

  Lines 1, 2, 4 and 6 share the single track north of P.P. Chiesaccia; 1 and 2 the down track and
  4 and 6 the up track as far as Santo Stefano di Magra; 2 and 5 the westbound track west of
  Vezzano Ligure's throat; 1 and 3 the eastbound track and 4 and 5 the westbound one east of the
  link ([gameplay.md](gameplay.md#the-service)). The lines are numbered by their first piece in
  `MAP.rail`, so a part that adds track can renumber them (the coast's part, issue #21, did).
- **Run-outs** (`continuations` in `rail-runouts.ts`, profiled in `build-terrain.ts`): past each
  terminal the build walks the track on along OSM's rail beyond the play area, cut to the built
  terrain's box (`clipBeyond`), so a train past a terminal runs on along the real line, over the
  real ground. The walk takes the terminal's own way from its cut, which lies within 10 m of the
  terminal (`JOIN`), from the terminal's point on to that way's first vertex 10 m or more from it
  (the CTR moved the line in play 0.7 m off OSM's at Rometta, and OSM's node 2.4 m past the cut
  zig-zagged the track 17°, a curve of 86 m), then at each end node the way turning least, under 60°
  (`MAX_TURN`, as the lines' walk), until none runs on. Each chain is profiled with the rail pass
  from the terminal's shipped level (`start` in `profiles.ts`: pinned, and its first vertex no cut,
  so a bore from it keeps that level to the box's edge), its claims and rail bed writing only nodes
  beyond the play area (`writes`), so every node in play keeps what the lines in play wrote: the 3x
  still holds lucido's terrain node for node. In a notch the profile reads `loadDtm`'s edge drawn on
  and writes nothing, as no listed tile holds those nodes. Each stretch keeps its bridge and tunnel
  tags, and each line end's run-out ships in `MAP.railway.lines[].runOuts` ([The global
  file](#the-global-file)); the game runs a train out along it to `runOut` m past the terminal, and
  straight on and level past where it ends ([gameplay.md](gameplay.md)). Before them every line ran
  on straight and level past both terminals, and where a part grew the box past a terminal the
  straight run lay under the hill, with no track drawn, and trains came out of the hill. Lunigiana's
  run-outs run past Pieve San Lorenzo (6700, 3423.2) through the Galleria del Lupacino, all in the
  bore, to the box's edge; past the Genova–Pisa's two terminals on the coast's outline in the
  south-east, (−6684.3, −11445.8) and (−6687.1, −11448.5); past the west edge's three, to (−24388.6,
  −5614.4) and (−24389.9, −5610.7); and past the Pontremolese's north ends, where the track leaves
  the play area in the Borgallo tunnel at the Emilia border, (−25612.5, 32107.8) for lines 1 and 2
  and (−25617.6, 32106.9) for lines 4 and 6, in one stretch in the tunnel to the box's edge at
  y 35000. Where a terminal's piece, or the last stretch of its stored run-out, lies in a tunnel,
  the track straight on past it runs on in the bore (`runOn`'s `level0`), as does a stored run-out
  ending short in one, and the drawn run of rails is none (`drawn-runs.ts`). A terminus has no
  run-out.

  Cesena's four terminals and the L's two lie on their boxes' own edges and have none: past them a
  train runs straight on across the apron, as before. On the 3x lucido's east terminal (4900,
  3609.4) runs on 7,895.0 m east past Pieve San Lorenzo to its box's edge (12700, 2457.5), in 8
  stretches, the last two in tunnels.
- **Kinds** (`kindsOf`): a piece on no line is a `siding` when it leads only to dead ends (pieces
  with an end no other track shares, other than on a line, are taken away until none is left, the
  same `deadEnds` the lines' walk keeps out of), else a `loop`: Gragnola's track 1 (two pieces),
  Pieve San Lorenzo's loop (13), Aulla's track 5 and the Lucca branch north of the terminus to the
  north throat are loops; Gragnola's stub, Monzone's siding (two), Equi Terme's five pieces and
  Pieve San Lorenzo's yard (11, its track only the CTR has among them) are sidings. Lunigiana holds
  497 running, 169 loop and 79 siding pieces (432, 167 and 77 before the coast's part; with
  Sarzana's part's lines along OSM's train routes; 34 loop and 28 siding pieces before that part). OSM's `service` tags play no part, so an
  OSM passing loop or siding gets its kind the same way.
- **Platforms** (`platforms.ts`): each CTR `0141` polygon (OSM's platform areas where the 2019
  sheets map no ground: `railway=platform`, or `public_transport=platform` with no `bus` or
  `highway` tag, as OSM tags Aulla Lunigiana's three; each cut where a 2019 sheet maps the ground,
  `leftTo`, rather than dropped whole by its first vertex; and a band 3 m either side of each
  platform OSM draws as a line, `platformLines` in `platform-lines.ts`, its `width` tag where it
  has one, but a line whose middle lies in a platform OSM maps as an area too, as along Aulla
  Lunigiana's: OSM draws all of Sarzana's platforms as lines but its island's 60 m shelter roof,
  and Arcola's two, and the build called Sarzana's trains along that roof alone, a station 59.5 m
  long) is rasterised at 0.05 m and keeps the
  cells 1.60 m or more from every track centreline out of the tunnels (the ATR 220 is 2.883 m wide),
  0.5 m or more past the edge of every at-grade carriageway, outside the CTR's level-crossing areas,
  and no more than 1 m under the platform's top (Gragnola's polygon wraps the station building,
  whose forecourt side lies 2 m under the track). Each piece left is traced, simplified to 0.06 m
  and rounded to the 0.1 m grid point that keeps those clearances; the platforms' shipped rings
  stand 1.63–1.81 m from the nearest track. A piece narrower than 1.2 m, or with tracks under 6 m
  apart on both sides of most of it, is a rail-level walkway, not a platform: Gragnola's strip
  between tracks 1 and 2 (4.3–5.0 m apart; 1.74 m wide once clipped). Equi Terme's island platform
  lies between tracks 7.1–7.6 m apart and stays one. So is a piece with under 10 m of its edge
  (`SERVED`) within `PLATFORM_EDGE` (2.2 m, `src/sim/map/kinds.ts`, the reach of the render's yellow
  line) of a line's track or a loop: no train's step reaches it, and nobody waits there (OSM's line
  for Sarzana's platform 4 runs along a siding no line takes, its band reaching a loop 3 m off at a
  corner). A piece under 100 m² (`MIN_AREA`) is dropped: room for neither a name board nor two lamps
  18 m apart (the tip of Vezzano Ligure's island, 33 m², cut off past the neck its converging tracks
  leave it, and the pieces of the band about OSM's 44 m line 377807381 for Arcola's platform 2 that
  the 1 m drop leaves where the ramp 377807539 down to the footway subway 373345638's east mouth runs
  inside the band, its ground 4.9–10.4 m and the ground round it 6.6–9.5 m against the platform's
  11.05 m top, so Arcola's eastbound lines, 1 and 3 (1 and 6 before the coast's part), call at no platform there:
  a limit of the build, as a platform has no stairwell or ramp opening of its own; so too at Luni,
  where the steps 381510718 down to its footway subway 316839392 lower the ground across the first
  platform's south-east half, 10.3 m against its 15.2 m top at (−9095, −9703), and the 88 m OSM draws
  keep 45.7 m); the smallest kept
  is Luni's platform, 164 m² (Gragnola's walkway, 183 m², before the coast's part). The CTR maps a strip north of Pieve San
  Lorenzo's line as a platform (`23D15 AGE#252`, 381 m²), 2.45 m off it, between the track and Via
  Bugliatico's bank (the ground stands up to 5 m over its top on 42% of it): bare ground on the 2010
  orthophoto, a 1 m path along the track and three low dark structures and a cabinet on the 2023
  one, while the platform by the building and the island between the loop and the line stand 1.63 m
  off their tracks. A platform's top follows the rail head of the line beside it plus 0.25 m (a
  walkway's plus 0.02 m): the 2015 line study calls the platforms low, "secondo vecchi standard",
  and RFI lists none raised to 55 cm; the exact height is not known. It is emitted per vertex of an
  axis along the line, from 1 m before the platform to 1 m past it, because the line climbs along
  them (Equi Terme's top falls 1.96 m over its 136 m). Platforms are `platform` areas, walkways
  `paved` ones; each has a station name, from the nearest station or stop node within 300 m.

  | Platform | Area | Width | Track side |
  |---|---|---|---|
  | Gragnola, between tracks 1 and 2 (`23D11 AGE#101`) | 184 m² | 1.74 m | walkway, between track 2 and the loop |
  | Gragnola, by the building (`23D11 AGE#102`) | 596 m² (627 before the forecourt cut) | 6.80 m | beside the loop, track 1 |
  | Equi Terme, the island (`23D29 AGE#166`) | 929 m² | 12.10 m (across the walkway to the building) | south of the line |
  | Monzone, by the building (`23D36 AGE#248`) | 615 m² | 8.66 m | north |
  | Monzone, across the line (`23D36 AGE#249`) | 201 m² | 4.91 m | south |
  | Minucciano-Pieve-Casola, by the building (`23D15 AGE#237`) | 461 m² | 7.60 m | south of the loop |
  | Minucciano-Pieve-Casola, the island (`23D15 AGE#238`) | 355 m² | 3.50 m | between the loop and the line |
  | Minucciano-Pieve-Casola, north of the line (`23D15 AGE#252`) | 381 m² | 6.50 m | walkway, 2.45 m off the line |
  | Fivizzano-Gassano (`23D02 AGE#111`) | 601 m² | 9.68 m | north |
  | Fivizzano-Rometta-Soliera (`23C08 AGE#27`), under a canopy | 817 m² | 9.32 m | 1.63 m off the line |
  | at Serricciolo, no station or stop node within 300 m, so no name (`23C07 AGE#98`) | 233 m² | 5.20 m | 1.69 m off the line |
  | Aulla Lunigiana (`24C60 AGE#173`, `#174`, `#175`) | 558, 434 and 240 m² | 6.10, 6.54 and 6.88 m | 1.68, 1.63 and 1.81 m off their tracks |
  | Aulla Lunigiana, OSM's platforms 5, 6 and 7, which no 2019 sheet maps | 1,740, 2,006 and 2,373 m² | 6.74, 8.34 and 8.98 m | 1.63, 1.64 and 1.63 m off their tracks |
  | Sarzana, the island's shelter roof (OSM's area 309025357) | 269 m² | 4.80 m | 1.63 m off its track |
  | Sarzana, the island on either side of it (OSM's lines 146980826 and 309041251) | 512 and 338 m² | 4.60 and 5.00 m | 1.64 and 1.65 m off their tracks |
  | Sarzana, platform 4 (OSM's line 146980824) | 974 m², and a 467 m² walkway | 6.10 m | 1.79 m off a loop; the walkway by a siding |
  | Arcola, platform 1 (OSM's line 377807380; platform 2's 44 m line is cut apart by its subway's ramp, dropped) | 402 m² | 5.76 m | 1.65 m off the westbound track |
  | Vezzano Ligure, OSM's three areas (a 33 m² tip of one dropped; the one over the subway was cut in two, 377 and 303 m², where its stairs' approaches lowered the ground across it, until the paths over the subway's stubs took their clearance, issue #20) | 718, 1,308 and 1,293 m² | 4.63–6.08 m | 1.65–1.67 m off their tracks |
  | Santo Stefano di Magra, OSM's four areas | 1,771, 2,638, 2,546 and 1,251 m² | 5.44–8.80 m | 1.63–1.68 m off their tracks |
  | Luni, OSM's platform 25.1 (way 1426257733; 88 m long in OSM, the steps of its footway subway lower the ground across its south-east half) | 164 m² | 5.90 m | 1.66 m off the westbound track |
  | Luni, OSM's platform 26.1 (way 1426257737), a walkway: no train's step reaches it | 244 m² | 3.39 m | 3.17 m off the nearest track |
  | Villafranca-Bagnone, the west strip and the building's side | 329 and 872 m² | 1.15 m on average (a 1.4 m strip, 3 m at its north end), and more | beside the line |
  | Filattiera, three platforms and two walkways | 125, 421 and 282 m², and 298 and 175 m² | — | by the line and its loop |
  | Pontremoli, three platforms (the longest 307 m, 5.9 m wide, on the outside of a bend that bows 20 m; the middle one was cut in two, 698 and 503 m², where the footway at its lift's door lowered the ground across it, until it kept off the subway's floor, issue #247) | 1,149, 1,226 and 1,869 m² | — | beside the yard's tracks |
  | at Scorcetoli, a disused halt (`disused:railway=halt`), so no station node and no name | 687 m² | — | beside the line |

- **Stations** (`stationsOf`): per line and station name, the extent along the line of that
  station's platforms within 2.5 m of it and of its station and stop nodes within 5 m, on the side
  of the biggest of those platforms. Luni's extent is 45.7 m, the one station under the 60 m the
  check asks (the platforms above). A station's side is where its biggest platform's edge nearest
  the line lies: the middle of its ring lay across the line for
  Pontremoli's 307 m platform on the outside of a bend, and its station read the far side. A station's
  extent may reach 450 m.
- **Level crossings** (`crossingBoxes`): every vertex a rail piece shares with a road, grouped
  into one box with the others on that road within 10 m, with its graph node (the graph keeps each
  vertex id's node, `buildGraph`'s `ids`) and the line's s at the node on the line: Equi Terme's
  foot crossing (s 5915.4), Via Riolo (8397.5), Viale 20 Settembre (11636.0), Via Castel dell'Aquila
  over both Gragnola tracks (12089.6, two nodes 2.1 m apart), Via Nuova (12335.8), the old SS445
  by Gassano (13636.9), and in Aulla's part the SP72 by Rometta (17024), the SP18 (19874.1), Via
  Filippo Turati (21039.2), Via Guido Rossa (22327.2), the SP57 Ponzanello (22852.6) and the track
  140771695 (23367.7); Pieve San Lorenzo's foot crossing lies on the loop alone, so it names no
  line (`line` and `s` −1). A vertex where one road alone ends on the track makes none: nothing
  crosses there (the graph drops such a road's tip off the running track), and the box the driveway
  1455968336 made, ending on the Pontremolese at Santo Stefano di Magra, laid its far stop line on
  past the road's end 0.65 m from the second track. Sarzana's part brings no level crossing; Pontremoli's brings
  the SP35 Caprio's at Filattiera (−17422.7, 20400.3; s 9700.2 on line 1) and four private yard crossings of
  Pontremoli's siding fan, two of paths (−19372.4, 23288.9 and −19360.2, 23281.9) and two of the service roads
  1442181047 and 1442181058 (−19372.8, 23200.7 and −19362.3, 23214.0), over sidings no line runs: a box whose record
  names no line (`line` −1) is armless like a foot crossing (`walk` in `rail/crossings.ts`), as nothing closes it: the
  first road's stop line stood 0.59 m from the next siding, and the second's 1.59 m, the sidings 8 m apart.
- **Clearance** (`rail-clear.ts`): outside the crossing boxes (within 15 m of a box's nodes, on its
  road or within its verges: the crossing road's lanes and verges come within 2.8 m of the track up
  to 12.4 m away, Viale 20 Settembre crossing at a slant) and the platforms, no walk verge or
  traffic lane comes within 2.8 m of an at-grade running-track centreline at its level (within 2 m
  of the rail's bed): the ATR 220's half-width, a person's radius (0.35 m) and 1 m between them. A
  road whose verge would is given a narrower one (`verge`, both sides, 0.05 m clear); a lane that
  would stops the build, so a road drawn along the track is first moved off it (`moveOffTrack`,
  below). Luni's road 311357972, which OSM draws 640 m along the Genova–Pisa with its lane 0.84 m
  from the rails, is one it moves. A narrowed verge may lie inside its carriageway along the whole
  road: Via Riolo's walkers go 0.12 m inside its edge. The build prints the narrowed verges as
  `verges`. A mapped path inside a platform footprint may use the platform's 1.6 m track clearance
  where the generated platform surface is clipped off an overlapping road; this exception applies
  only to paths, never traffic lanes. At Savignano sul Rubicone, OSM's footway 1238264580 meets the
  permit service road 1238264570 inside the platform polygon, so the road clips the platform
  surface at the footway while the footway remains on the mapped platform.

  A lane the rule would stop the build for is first moved off the track, before the roads are
  profiled and cored into the terrain (`moveOffTrack` in `road-off-track.ts`, run by `readSources`
  once the platforms are read; [section 4](#4-the-rail-on-the-ctr) has its steps). It exists for
  Pontremoli's part, where OSM draws the SS62 (way 61544012, primary, 2 lanes) 2.5–5 m beside the
  Parma–La Spezia line for 100 m at the station, behind a wall: Regione Toscana's 2023 orthophoto
  puts its middle 8–10 m from the first track, so OSM's line sits 3–4 m too far east, and no CTR
  2019 sheet maps the town to move the rail instead. Unmoved, the SS62's lanes came within 2.8 m of
  the track and the build threw. A moved road takes the roads sharing its vertices with it, and its
  verges follow its lanes; the build prints the moved roads as `offTrack`.

### 10. Collision walls (`walls.ts`, `parapets.ts`, `bore-walls.ts`, `deck-walls.ts`)

Walls are segments of at most 16 m. Blocked 4 m cells are traced with marching squares and
simplified (Douglas–Peucker, 1.5 m tolerance); a cell whose centre lies outside the play area is
never blocked, as the outline's walls stop everyone there.
Slopes use a 12 m baseline, so shorter steps (terrace walls, road cuts) stop no one. Steep cells are
majority-filtered (3 × 3) so the walls follow slopes, not single-cell bumps.

| Wall source | `walk` | `shore` | `drive` |
|---|---|---|---|
| Water cells (within max(w/2, 2) m of the centreline, and the cells of the lakes, the river polygons and the sea, but a sea cell whose ground at its centre stands over 0 m) | no | yes, except on any road or a steep cell | no |
| Slope | > 35°, except on any road | no | > 25°, except within w/2 + 1.5 m of a drivable road |
| Building outlines | yes | no | yes |
| `wall`, `cliff` barriers | yes | no | yes |
| `guard_rail` barriers, and `breakwater` ones (a breakwater's or a groyne's outline) | no | no | yes |
| The play area's outline (each ring's edges in ring order, 64 m pieces) | yes | no | yes |
| Road-exit caps (4 m in along the road, where drivable roads leave the area: across its carriageway and 1 m past, but on no other drivable road's carriageway, `exit-caps.ts`) | no | no | yes |
| Bridge parapets (w/2 + 0.25 m each side of a drivable bridge's deck, where `lines.ts` draws them, each at its deck's level; open where a road on the deck's own level reaches them: a junction on the deck, the next piece of the same bridge, a road or tunnel carrying on from it, and the inside of the deck's own bends, where one segment's piece runs on across the next one's carriageway) | no | no | yes, on the deck's level |
| Bore walls (w/2 + 1 m each side of a road tunnel's carriageway, `BORE_KERB`, where `bores.ts` draws its walls, each at its floor's level; round the outside of each bend and round each joint or fork of bores, out to the narrowest one's walls, and across each end of a bore at a joint or on a bore running on through; open where a road on the floor's level reaches them, a bore's room out to its walls, a joint's disc or another road's carriageway: the inside of a bend, a junction in the tunnel, the next bore at a joint, a ramp beside it; and where the hill over them stands 0.25 m or less over the floor, where none is drawn; ending at each mouth) | yes, up to 1.75 m under the highest floor by each (`WALK_SINK`), on its level over a road 2 to 3.85 m under it | no | yes, on the floor's level |
| A path's or steps' bridge's indoor end 2 m or more over the ground (`lift-ends.ts`, issue #247), unless another such bridge goes on from it: at a lift whose shaft the map does not draw, across it 0.35 m past its last point and 2 m back along both sides, at the deck's level (the goods lifts' bridges 838329916 and 838329918 by Pontremoli end about 23 and 17 m up, and a walker went on off them) | yes, on the deck's level | no | yes, on the deck's level |
| The low space under a road bridge's deck ([below](#walls-under-the-decks)), on the ground's level | where the deck's underside stands under 1.8 m over the ground | no | under 2.65 m |

Water stops neither feet nor wheels: the player wades and swims, and vehicles float
([water.md](water.md)). The shore walls are the water's edge: the game joins them to the walk walls
for where people and animals spawn, and to the drive walls for the AI drivers' lanes and the
vehicle spawns (`wallsNear`'s `land` and `traffic`). The build still keeps the spawns
and traffic's dead ends clear of the water: it checks them against the walk walls with the shore
and against the drive walls with the water's cells open where a drivable road crosses, as the drive
walls held them before, and stores neither of those.

- Road buffers are padded by half a cell plus the simplification tolerance, so no traced wall
  comes within w/2 of a centreline. The carved banks of the wider streams skip the slope test, and
  so does the edge of a river polygon its river runs through (2 cells either side of its rings),
  carved to its river's floor: they are the way out of the water. A lake's bed only shelves, and so
  does a river polygon's whose river the map does not hold, so their banks are walled as steep as
  they are.
- **The sea's cells** (issue #13) are the shore's as a lake's are, but where the ground at a cell's
  centre (on the SW–NE diagonal the terrain splits it along) stands over the sea's 0 m: a
  breakwater or a pier's area raised in the sea, or a shore cell's dry half, is dry land, so a
  breakwater the coastline runs across holds no shore wall on its rock. A breakwater's or a groyne's
  outline (`breakwater`, [section 3](#3-features-featurests)) stops vehicles alone, as a guard rail
  does: its rocks are too steep to drive up and walkable. It opens only where a drivable road's
  middle reaches it, as a guard rail does, so a path onto it leaves it walled for vehicles; a crash
  into it sounds like rock ([audio.md](audio.md)).
- Where a drivable road (not a tunnel) runs through or along a footprint, the house gives way:
  OSM centrelines and the surveys' footprints disagree by a metre or two, and none of these roads is
  tagged as a passage. `clipBuildings` cuts a corridor of min(w/2, 1.2) m half-width out of the
  footprint (rasterised at 0.2 m and traced like the walls), so the house drawn and its walls are
  one outline. A footprint cut in two becomes two buildings with the same id; slivers under
  4 m² are dropped. A clipped house takes a pitched roof only where what is left still nearly fills
  its rectangle or splits into wings. A drivable bridge's deck clips over its
  whole w/2, as a motor road does, since no house stands on a bridge (issue #19): the SR445
  substation −284056252255931 stood under 552592647 at (−3256, 4472).
- Tunnels, paths and steps under arches only open such a corridor in the walls: the house is
  drawn whole, the passage stays open and the interior stays closed. Within a footprint a corridor
  reaches, the walls are carved 0.25 m wider, half a raster cell and the trace's 0.15 m tolerance,
  as the slope walls' road buffers are padded, so no traced wall comes back inside the corridor:
  unpadded, a footway in Giucano (1326730180) cut four cells into a house, and the trace left the
  wall 0.54 m from its centreline, inside its 0.75 m. A footprint whose outline a corridor reaches
  by less than a cell, with no cell centre inside it, is carved too: left whole, a house's corner in
  Fivizzano stood 0.56 m from a footway's centreline (1065669242). On Lunigiana with Fosdinovo, 404
  footprints traced became 428; the houses drawn are unchanged there, as the walls alone are
  carved. `clipBuildings` cuts the houses drawn too, and a corridor that only reaches a footprint
  carves it padded as well (the Cisa's part, issue #25): a house in the Valdantena had a corner
  0.98 m from Toplecca's centreline (72223040, 5.6 m wide, so a 1.2 m corridor) at about
  (−16499.4, 27539.7), yet no 0.2 m cell centre lay inside the corridor, so the unpadded carve
  cut nothing and the wall stood 0.9965 m from the centreline, under the 1 m the map checks keep
  every drive wall off a road's centreline. A footprint a corridor reaches by less than a cell,
  with no cell centre inside it, is carved padded by `REACH_PAD`, a half cell and the trace's
  tolerance (0.25 m), as `houseWalls` does for the arches' corridors; a footprint the corridor
  does cut keeps its unpadded carve, bit for bit ([Known data
  limitations](#known-data-limitations)). A motor road's corridor is
  its whole w/2: no arch spans a motorway's or trunk road's tunnel, and the 1.2 m left the Secante's
  7 m tunnel under a house in Cesena a 2.4 m gap, too narrow for traffic, which cut 1.45 km of it
  off. A tunnel opens a house's walls only where its bore passes the house at its level, the house's
  floor (`z0`) less than the bore's clear height (its `maxheight`, else 4 m, `UNDERPASS` in
  `kinds.ts`) over the road abeam the footprint's middle (its level read off the ground model,
  `levelOn`), as the mouths' bake reads a house over a way (`houseWalls` in `house-walls.ts`). Over
  a bore deep under it the house keeps its walls (issue #20), and those within the bore's corridor
  and a 1 m kerb, where its traffic goes, take a level (a wall with a level, below): the terrain's
  midway along each, split where that ground spans 3 m or more (`SPAN`, as under the decks), so each
  stops anyone on the hill round the house within 1.5 m of its level and nothing in the bore; the
  rest stand at every level. The A15's 10 m Galleria Fresonara opened the house −1475651980358925 on
  the hill 80 m over it at (−19236.6, −4601.2), and anyone walked in; each of a house's walls
  levelled whole at the ground at its middle, the wall from (−13542.7, −5846.7) to (−13555.5,
  −5846.3) stood 2.59 m off its level at its east end, and a walker passed it there.
- **A barrier over a road tunnel's bore** (no building passage) meets it as it meets a road at
  grade, by the ground it stands on (`barrierWalls` in `walls.ts`, issue #20), read every 0.25 m
  along it: where the bore passes at that ground's level (the terrain there less than the bore's
  clear height over its road), the bore opens it as `openBarriers` opens it at grade, a wall or a
  cliff over its w/2 and a guard rail or a breakwater over its middle min(w/2, 1.2 m) on a drivable
  way only; where the bore passes its clear height or more under that ground, the barrier keeps its
  walls, and those over its carriageway and a 1 m kerb (where its traffic goes) take the terrain's
  level along them, split as a house's are, so they stop anyone on the ground there and nothing in
  the bore; the rest stands at every level. Walled at every level, the jersey barrier 887066016
  ended on the centreline of the unclassified road 1352409570's bore (layer −2) at (−17096.7,
  −1238.4), on the ground 5.3 m over it, and the concrete wall 887046364, which OSM draws from 2.4 m
  inside that bore's north mouth on its floor up the cutting, stood 0.91 m off it: no Panda's lane
  ran through the bore (traffic edge 205834). Opened over the bore's middle 1.2 m alone, the wall
  stood 1.37 m off it, in a northbound car's way, and the lanes baked through the bore kept 0.45 m
  (a Panda's) and 0.20 m (the carabinieri's) off the centreline going north; levelled along its
  whole 16 m pieces over the bore, the jersey barrier took the railway embankment's 18.1 m 10.6 m
  off the bore, over the underpass roads at 16.0 and 16.3 m beside it. Now the wall starts 2.60 m
  off the bore's centreline, and every lane through it keeps its 1.45 m; the jersey barrier, which
  OSM draws 2.9–3.5 m off Via Alcide De Gasperi's centreline, opens where it comes inside that
  road's 3.25 m half-width along its underpass 139859535, at its level, as it opens along its
  stretch at grade east of it, and a truck's lane through the underpass east keeps its 1.825 m
  (1.575 m before). A guard rail (1514011457) and a 410 m noise barrier (1514011458) along the
  secondary road at the Ponte Magra cross the track's underpass 1512164508 at (−18856, −358), where
  the grid stands 1.6 m and 0 m over its floor: they open over its 1.2 m and its w/2, 1.5 m, either
  side, their pieces split anew along them.
- **Road-exit caps** (`exit-caps.ts`) shut their own road alone: a cap across a road leaving the
  play area stands 4 m in from its cut end along the road, on through the pieces joined end to end
  with it at a node no third way meets (one road OSM split; where a junction comes sooner, on along
  the last segment's line), and reaches 1 m past its carriageway's edges, but on no other drivable
  road's carriageway (a tunnel's lies under the ground; its own run's pieces are its road), with no
  piece narrower than a car (1.65 m), as the outline's walls close the edge behind it (issue #20).
  Whole, the cap of the A12's Genova carriageway leaving at y 3900 reached 4.3 m into its twin's
  5 m, 11 m inside the outline, and a residential stub leaving the play area 4.3 m from its junction
  with the Via Aurelia at Ponte di Arcola (1175456486) capped the Via Aurelia's lanes, 1 m off its
  traffic edge 63390 at (−19730.6, −4399.5). Trimmed against its own continuation too, the cap of
  the L's primary bridge 1551433107, cut 2.3 m from its joint with 552595853, was gone, and
  Cesena's 26491046, 4.1 m from its joint with 26491045, whose carriageway reached back over it;
  split where another road's carriageway grazed it, the L's 719407874 kept two 3 m pieces, the gap
  between them closed to cars. Stood 4 m in along each cut end's last segment, whole, a cap could
  stand on a road leaving the play area a few metres past a junction whose carriageways cover its
  site, so such a cap goes. Where a cap is gone, the
  outline's walls stop a car at the edge.
- Tree trunks are not stored as walls. `wallsNear` indexes the trees as points and adds a 0.5 m
  square (`pushTrunk`, `TRUNK` in `kinds.ts`) around each tree a query reaches.
- **Walls with a level** (issue #91): a wall may carry a level, m a.s.l., and then stops only a body
  whose ground stands within 2 m of it (`ONE_LEVEL` in `kinds.ts`, `onOneLevel`): a car whose
  wheels, or a person whose footing, stand there. Every other wall stands at every level. The
  bridges' parapets, the road tunnels' bore walls, the walls under their decks
  ([below](#walls-under-the-decks)) and a house's or a barrier's over a bore deep under it (above)
  are the walls with a level. A parapet (`parapets.ts`) needs one: walls are flat lines, so a
  parapet that stopped everyone would close the road under its
  deck too, and so it used to open wherever any
  road's carriageway reached it, the road under the deck included, and a car on the SR445's viaduct
  west of Gragnola (552592654, at (−2674, 4584)) drove off it there and dropped from 148.5 m onto
  the residential road 140780578 under it. Each parapet wall takes its deck's top at its middle (its
  profile plus `ROAD_LIFT`, to 0.1 m), and a parapet opens only where a road's surface as the game
  reads it (`roadLevel` in `ground-model.ts`: at grade, over the terrain where that stands higher),
  where its carriageway reaches the parapet, stands within 2 m of the deck's top there: a road carrying on
  from the deck, at any angle, opens it however the two are tagged, and one passing under it does
  not, even the SR445 itself, which runs on from its bridge 552592647 west of Gragnola and turns
  back under it 5.8 m lower. A deck is cut into parapet pieces whose top rises at most 0.1 m
  (`LEVEL_STEP`) along each, and a parapet opens within `ONE_LEVEL` + 0.1 = 2.1 m of it (issue #19:
  each piece took its deck's top at its middle, and along a climbing deck its ends stood off it).
  The parapets of a bridge over a road on another level close over it (the viaduct 552592647 over
  its loop, the SR445's 552592643 over a track 15.8 m under it, the Ponte di Codiponte, 328463361,
  over a residential road). Read on the
  profile alone (before issue #113), the parapet of Cesena's trunk bridge 24557433 (Via Ugo La
  Malfa) stood 4.7 m farther along the primary road 23136540 at its start, whose carriageway rises
  with the terrain there 2.25 m over its profile, and stopped a car on it 1.1 m under its level;
  it now ends where that road leaves the deck's level, and Via Umberto Saba's 23775227 by it ends
  0.4 m sooner. Lunigiana's and the L's parapets did not move. The build's
  clearance meets a wall with a level as the game does, at the query's level: the ground at a spawn
  or a parked spot, a road's surface at a traffic dead end. So the service road 1501392819, which
  ends 2.2 m off 552592647's north parapet and 6 m under it, at (−3267, 4478), keeps its last 6 m
  edge in traffic, where that parapet took its turning room before; and on Cesena the closed
  parapets along 137735208's 200 m deck split into 15.4 m walls where gaps cut them into 9.5–14.8 m
  ones, so their ends lie up to 0.05 m nearer or farther from the centreline, and the truck's lane
  there is 1.45 m off it both ways, not 1.2 m one way.
- **Bore walls** (`bore-walls.ts`, issue #265): before, nothing stood where `bores.ts` draws a road
  tunnel's walls, and its floor reached only `ROAD_PAD` past the carriageway, so a car with its side
  in the kerbs stood on the hill over the tunnel with its body's corners: in the SR445's tunnel
  south-east of Gragnola (552592651) a car 3.1 m off the centreline stopped dead at the mouth, or
  was thrown back out on its tail. The floor now reaches `BORE_PAD` (0.8 m) past the walls
  (`groundZ`: a body meets a wall with the circles along its axis, and its box's corners reach up to
  0.53 m past them, the bus's, its roof's 0.76 m rolled 6°), but none past a mouth, where the
  approach keeps its own level: held flat at the mouth's level out to its half past it, the SR445
  tunnel's floor stood 0.5 m over its approach climbing 13% to its east mouth. The floor stops past
  both lines across the mouth, square to its end segment, where the drawn bore ends, and to the way
  in to its vertex 5 m or more off in a straight line, which a portal at the mouth faces
  (`chordIn`), out to the floor's reach either side, on each segment near it (`pastMouth`): past a
  first segment shorter than the floor's reach the next one's round end still reached past the mouth
  (Cesena's 161037266, 1.4 m), and dropping the round ends near a mouth instead left the outside of
  a bend no floor (Lunigiana's 4 m path tunnel 1326730181, bent near both its mouths), past the end
  segment's line alone, a car 0.24 m inside the portal past a 0.9 m end segment turning 37° stood 2
  m under the floor (Cesena's path tunnel 305071288), and past the chord's alone, where no portal
  stands, the hill stood up to 4.2 m over the floor inside the drawn bore (Lunigiana's path tunnel
  1311831121). A bore ending where another one ends or runs on through has no mouth there; where
  only a building passage goes on, the floor stops there as at a mouth, the passage's own way going
  on: its round end reached 2.5 m on into the hill beside the passage (Cesena's 1564622924). Someone
  on foot in a bore stands on its floor out to the same reach, round its ends too: cut to the
  carriageway's half past each segment's end, the outside of a bend held no one on foot, who stood
  9.4 m up on the hill round Cesena's path tunnel 615269461. The approach stops at the mouth in turn
  (`underCut`): its round end reached half its width into the bore at the hill's level. Inside the
  walls, less than `ONE_LEVEL` over the floor, the hill is no ground for a car in the bore
  (`groundZ`), where at a shallow end it lies lower than that: in the 5 m in from that mouth it lay
  0.2–1 m over the floor, and a wheel thrown up off the approach (0.9 m at most in a lane, 1.8 m in
  the kerbs) climbed it. A car or someone on foot on the floor stands on it, never on the bare hill,
  anywhere inside the walls and round each bend and joint, short of the lines across a mouth, on
  every built map (`floorFaults`). A known limit: where a road at grade reaches inside a bore's
  walls by its mouth, the nearest surface wins, so a wheel thrown up off the floor there lands on
  that road: in the kerb of Cesena's trunk tunnel 58683568, 0.13 m in, a wheel thrown 1 m up lands
  on the road beside it, raised to the hill (a road at grade never dips under the terrain) 1.75 m
  over the floor, and on Cesena such points lie in 34 tunnels, within 2.8 m of a mouth. The build
  stands the walls on the floor's level as the parapets stand on the deck's (`pushLevelled`'s
  pieces), so they stop a car in the bore and none on the hill over it, and in the walk walls too:
  among the drive walls alone, they let someone walking at the side of the SR445's tunnel through
  and, past its floor, 16.7 m up onto the hill (issue #268). There they stand up to 1.75 m lower
  (`WALK_SINK`, `ONE_LEVEL` less `COVER`): a body meets a wall within 2 m of its level, and on the
  floor's own they stopped someone on the ground 0.7 m over an underpass. Each reaches just over the
  highest floor along it and a person's radius past it, as a path tunnel climbs up to 86%, and,
  where the two leave room, no higher than the ground over it. Over a road 2 to 3.85 m under the
  floor, which the lowered wall would cross (Cesena's stacked garages below), they keep the floor's
  level. The walls are the edge of the room the bores leave on the floor's level: each segment's
  sides, an arc round the outside of each bend, a ring round each joint or fork of bores out to the
  narrowest one's walls, and a wall across each end of a bore at a joint or on a bore running on
  through, opened wherever a bore's room (out to its walls, 0.15 m short so its own walls stand), a
  joint's disc (out to the narrowest one's walls) or another road's carriageway on that level
  reaches them. A road's room ends square where it ends on a road running on through, and a bore's
  at a joint of bores: a wide bore's round end, ending on a narrower bore, reached past the narrower
  one's far wall and opened it onto the hill, and at a joint opened the narrower one's walls for 4.5
  m past it (an 11 m primary's bore on into a 6 m one's), now walled across the wider one's end, 2.5
  m either side, 0.25 m for a 2 m stair's bore on into a 1.5 m path's; ending 15° off a narrower
  one, a 7 m bore's walls end 1.6 m past the narrower one's either side, where the wall across its
  end stands. On that level is within `ONE_LEVEL` + 0.1 m of the floor at the wall or `REACH` (5.4
  m, half the bus's length) either way along the road: a car touching a wall stands up to that far
  from it, its level read at its middle, so on a ramp beside a bore it meets the bore's wall metres
  short of where the ramp itself comes onto the wall's level; and a person's radius either way, for
  someone on foot (`STANDS`): the steps 717088460, which climb 1.5 m in 1.6 m by the 1.4 m path
  tunnel 717088463, lie on its walls' level only between the wall and half a bus off, and its wall
  caught whoever climbed them. Cesena's three service tunnels 775633109, 775633114 and 775633116,
  drawn side by side 1.5–3 m apart in height with their carriageways overlapping, cost 775633109
  every lane class while the build read the level at the wall alone. Where the hill over a wall
  stands 0.25 m or less over the floor (`COVER`: the drawn walls stop 0.25 m under the hill), no
  wall is drawn there and none stands: a way OSM draws on out of its hill keeps no wall in the open.
  Where only a building passage goes on from a bore's end, the renderer draws no portal (`mouthsOf`
  in `src/render/mouths/index.ts`), and the floor and the walls stop there as at a mouth, under the
  passage's house.
- **Levelled pieces** (`pushLevelled` in `wall-pieces.ts`, the parapets' and the bore walls'): a
  segment is cut into even pieces by all its surface rises and falls, read every metre, so that
  surface changes `LEVEL_STEP` (0.1 m) at most along a piece where it changes evenly, each piece 0.5
  m long at least, but a segment shorter than that, which stands whole. Cut by its ends' levels
  alone, Cesena's 111 m path tunnel 23605012, whose floor sags 5.4 m and back, stood in 16 m pieces
  up to 2.2 m off its floor; and every 0.1 m of a 1.4 m path tunnel climbing 3.9 m (Lunigiana's
  717088463) made pieces 4 cm long, nothing once on 0.1 m.

#### Walls under the decks

A deck within `ON_DECK` (0.5 m) of the level a body was on takes its footing (`groundZ` in
`src/sim/map/ground.ts`), so the ground rising toward a deck's underside led onto its top, the head
through the 0.9 m slab first (issue #87): under Via Nuova's bridge in Gragnola (313852513) a walker
went up the bank from (−1600.7, 3675.3) and stepped from 164.26 m onto the deck's 164.76 m. The
build walls off the low space under every road deck, as an abutment would (`deck-walls.ts`, from
the ground as lowered under the decks: [Ground under the
decks](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)):
walk walls where the deck's underside (`DECK_SLAB.depth`, 0.9 m, under its top) stands less than a
person (`PERSON_HEIGHT`, 1.8 m) over the ground, drive walls where it stands less than the truck
(2.65 m: `TALLEST`, the tallest vehicle's but the bus's 3.46 m, which would wall for every car the
roads under decks only the bus does not clear). Someone under a bridge goes only where there is headroom, and onto its
deck only from its level, along the road at its ends.

- **The low space** (`deck-space.ts`) runs round each deck's line out to where its walls stand:
  past where its walkers go (`footReach`, w/2 + 1.3 m on a road, and the slab's 0.4 m past the
  carriageway at least) for the walk walls, half a metre past its parapets for the drive walls; and
  round its ends too, the top there the end's. There the ground at the terrain's level, as the game
  reads it (`atGrade`: the terrain, a station platform's top, or a road at grade over it, or a deck
  within `ON_DECK` of the terrain, at its ends), stands within that headroom of the deck's top.
  Where a road at grade meets a deck's end, its surface stops there under the deck, inside the
  width of any deck segment (`underCut` in `ground-buckets.ts`, issue #19); beside the deck it keeps
  its rounded end, as the track 173044034 does at its 78° joint with the bridge 697036175. Before,
  an approach's carriageway floated at the deck's level past its end, over far lower ground. The
  build reads it through the game's ground model (`src/tools/build-ground.ts`, issue #113): its own
  copy before left the platforms and the decks out and summed the junction blend in another order.
  Decks whose walls would touch are one space.
- **The walls** trace its outline on a lattice 0.25 m apart (marching squares with the crossings
  between the nodes, `traceContours` in `loops.ts`; simplified within 0.1 m, in pieces of at most
  4 m), and, inside it, the outline of the ground on the deck's level (within `ON_DECK` of its top)
  where the low space lies beyond: so nobody under the deck's level reaches that ground from below,
  even along a road passing through.
- **Their level**: each wall takes the ground just outside it (0.25 and 0.5 m out, every 0.5 m along
  it; a wall is split where that ground spans 3 m or more, along a step), midway through it, but
  stands at least `ONE_LEVEL` + `ON_DECK` (2.5 m) under every deck over it, to 0.1 m: anyone a deck
  holds, on it or on the road at its ends, passes every wall, and anyone on the ground below,
  within 2 m of that level, meets them. So a deck's ends stay open to its road's level by the walls'
  level alone. A wall within the walkers' reach of a road meeting a deck's end (`footReach` +
  `PERSON_RADIUS`, round the road's line to the end: what `open` reads below) stands that
  far under the end's top too, and where several decks end at one node (a road bridge and the
  sidewalks' bridges drawn beside it, 0.7 m higher) the end's top is the lowest of theirs: the
  ends are keyed by their node, and the last deck's top was kept. By Filattiera the secondary bridge
  85960339 ends (−15050, 14586) beside two footway bridges at 123.0 m over its 122.3 m; a wall
  of theirs 5.8 m from the road's line stood at 120.5 m, 1.85 m under the verge walker at 122.35 m
  within `ONE_LEVEL`, and shut the end; it stands at 119.9 m now.
- **Roads**: a road passing under a deck, its surface as the game reads it 2 m or more under the
  deck's top wherever it comes within the walls, keeps a corridor through the low space, 0.25 m past
  where its bodies go, where its ground stands 2 m or more under the top, walled along its sides;
  its carriageway and 0.25 m more (`hold`, w/2 + `CORRIDOR`) stay in the corridor whatever the
  ground, and past that a bank stays in the low space (issue #19: the walls stood up to 0.9 m inside
  the tracks 137475085 and 754019191 and the SP20 275161288 beside the A15's approaches at Aulla).
  Any other road opens a wall across its carriageway where its surface, as far along it either way
  as half the truck's length (3.8 m, `LONGEST`), comes within 2 m of the wall's level, read on its line,
  where a car's middle stands, and where a body at the wall stands, over the ground there (a bank
  beside it rising over its profile; read on its line alone, the residential road 45482721 by
  Ortonovo at the start of the bridge 928481024 stood 108.36 m at the wall by its deck's end and
  left 1.1 m of its carriageway walled, 1.96 m over the wall's 106.4 m; read at the wall alone a
  lane of Sarzana's at (−18903, −3424) was walled, which a car's middle meets): a road carrying on from
  a deck's end, leaving it at an angle (the path 1240691428 off the end of 140780504 by Equi Terme),
  or passing through. No wall stands on a road on its level.
- **The verges at a deck's end**: pedestrians walk a road's verges (`walkSide`), off its
  carriageway, and onto a deck's at its end, where their ground comes within `ON_DECK` of it. A
  verge a few tenths of a metre to a metre under the end's top lies in the low space, so the walk
  walls round the end stopped them there (18 of Lunigiana's deck ends, 7 of Cesena's, 2 of the L's).
  A road meeting a deck's end (a vertex of its at the end) opens the walk walls round it as far as
  its walkers go (`footReach` + `PERSON_RADIUS`), behind the end and up to `ONTO` (2 m) past it,
  where the ground stands within 2 m (`ONE_LEVEL`) of the end's top. It follows the road's line out
  to the walls, whatever its segments' lengths: followed over one, 0.5 m long on the service road
  1149354825, the walls of the deck 1149354823 beside 1149354824 shut its verge 5 m before the end
  (issue #246). Beside the decks the walls open `PERSON_RADIUS` (0.35 m) farther past the end, clear
  of a walker's body: cut at `ONTO`, a wall's end stood in the way of the walker 1.9 m past the end
  of 262912001, whose road 814776139 turns 78° onto it. Under a deck they open to `ONTO` alone:
  opened as far there, they let a walker with headroom under 849844664 up onto its end, where the
  under-decks check, which leaves out a deck's last 4 m, does not look. So they do where the ground
  drops 2 m or more within a body's radius of the wall: opened there, they let a walker from beside
  427139263 up the 3.7 m side of the service road's carriageway at its end. Farther under the deck
  the walls stay: opening as far as the walkers' reach round the end let a walker up onto bridge
  798008343 5.1 m from its end. A wall at the edge of a cut in the verge, where the ground drops 2 m
  or more within a body's radius, stays wherever it stands (`atCut`, issue #245), if none of the
  verge's ground that near lies within 2 m of its level: nobody on the verge meets it, and it stops
  whoever stands in the cut. A verge that dips 2 m or more under the end on its way (a ditch: 6.7
  m under 102308011's), or runs beside the deck more than 2 m past its end (a road turning back
  along it, as 145347889 by 1362959048), still meets the walls, as anyone under or beside a deck
  does: 5 of Lunigiana's deck ends and 1 of Cesena's.
- **The steps round a deck's end** (`end-steps.ts`, issue #300): a road at grade never dips under
  the terrain but may float metres over it, as the build lays no embankment under it, so the road
  carrying on from a deck's end can stand that far over the ground beside it and under the deck.
  Past its edge its surface is the only ground, so someone walking out from under the deck, with
  headroom and so with no low space to stop them, was lifted onto the road, or onto the deck, in one
  step: 5 m under the end of the residential bridge 843689153. A walk wall stands along each edge a
  surface has there, up to 6 m (`ROUND`) past the deck's walk walls (`walkSide`) from the end's
  point on the deck's line, and nowhere farther off (a road's sides and round its vertices, and
  where it stops under the deck, `underCut`), wherever the ground at the terrain's level steps 0.8 m
  or more across it (`STEP`: under the metre the check measures, as a walker crosses an edge at a
  slant). Its level is the ground's at its foot, or 2.5 m under the ground over the step where that
  is lower, so whoever stands at its foot meets it and nobody on the road does. The build first
  walks each road meeting the end onto the deck, on its centreline and both verges, from 6 m back to
  6 m on (`waysOnto`): where that walk reaches the deck's top with no step of 2 m or more, no wall
  stands within a body of it, as a verge leads onto its deck from as far under it (above). Nor does
  one stand on a road at the step's foot, on its level, but in the outer metre of its carriageway,
  0.7 m or more off its middle (`OVERHUNG`), which lies under the edge of the road over it, whose
  surface lifted whoever stepped there (`map.map-test.ts` lets a wall there only with the ground
  stepping up behind it), and never in a tunnel, whose hill covers all of it, out to its bore's
  walls. Opened wherever a verge stood within 2 m of the end instead, the walls let walkers from
  under the decks up onto them.

The walls under the decks are worked out on the game's ground, as a deck's ends meet it: on the
build's own ground copy they stood a few centimetres off, the most 2.41 m at the north end of
140780504 by Equi Terme, where its deck within `ON_DECK` of the terrain is the ground at grade.

### 11. Road graph (`graph.ts`)

Nodes come from shared vertex ids (OSM's nodes, the conflation's `ctr:` and `culvert:` ones, and a
pier's cuts at the water's edge, `pier:`); points the outline cuts get their own, and edges are
split to at most 25 m. Where a road leaves the play area, its end is pulled back 8 m, past the exit
cap, or to the vertex it would stop within 0.15 m of (a cell's diagonal: a node there would round to
the vertex's own, and an edge of no length would join them; Bagnone's path 542096989 stopped within
0.15 m of its last vertex). `traffic` is the largest connected component of the `motorway` to
`service` edges (`isTraffic`: living streets and links included), minus private roads, edges a
drive wall stands within 1 m of along their chord (the check's bound: the junction of the tertiary
roads 159555354 and 596454748 at (−6728.8, −11508.5) lies 0.17 m inside the outline, whose 0.2 m
stub of the road leaving it has no exit cap, and a car on either touched the wall), dead-end
tunnel spurs, and dead-end tips with no room for a car to turn (a 2.3 m circle clear of trunks and
of the drive walls on the road's level, at its surface there: lanes that end between houses); tracks
are drivable by the player but get no AI traffic. `walk` is the largest connected component of every
edge except tunnels and motor roads (`isMotorRoad`: motorways, trunk roads and their slip roads,
where the Codice della Strada, art. 175, bans people on foot), so nobody walks the Secante. The
build keeps each vertex id's node (`ids`), so the level-crossing boxes name their nodes without
matching coordinates.

### 12. Trees, spawns, districts (`trees.ts`, `spawns.ts`, `districts.ts`)

- **Trees**: a tree stands where the canopy, the height of what grows over the terrain, is 3 m or
  more, and nowhere else but an olive grove ([ADR 0004](adr/0004-trees-from-canopy-height.md)):
  under 3 m it is scrub, vines or crops. The canopy is the pinned one ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)) where a source measured the
  pixel, else the flat one: 12 m where the land cover draws a wood (`forest`, `conifer` or `mixed`:
  `WOODS`), 4 m where it draws an olive grove, 0 elsewhere. "Draws" is the area filled last over the
  pixel (`fillRank`, `FILL` in `raster.ts`), so an area drawn over a wood takes its trees and a wood
  drawn over a field gives them. The flat canopy is the design value of a region no source covers
  (Cesena, whose canopy is to come: section 1): it keeps the woods' and the groves' trees and none
  elsewhere, and holds no treetops. Where the canopy is
  pinned, trees stand where the real ones do, in a field, a garden, a street and a hedgerow, and
  none stands in a wood's clearing. Three kinds stand:
  - the **lattice**: a jittered point in each 50 m² cell, a tree where the canopy at the point is 3
    m or more. In a drawn olive grove it takes only a canopy of 8 m or more, where the woods have taken
    the grove back, and the olives keep the rest;
  - the **treetops**, for the crowns the lattice misses (a lone tree, a hedgerow's): a treetop is a
    pixel of the pinned canopy of 3 m or more (in a grove 8 m or more), where a tree may stand, that
    none of its eight neighbours tops (a tie goes to the pixel first in id order, south to north,
    then west to east, so an even canopy has none inside it). A treetop with no lattice tree within
    4 m is a candidate, since a lattice tree there already stands for the crown, and a candidate
    gets a tree at its pixel's centre where no higher candidate lies within 6 m (as high: the one
    first in id order). 6 m spans a 4 m cell's diagonal, so a cell holds one such tree at most;
  - the **olives**: a tree every 7 m (204 a hectare: the groves round Gragnola hold 150–280 on the
    2023 orthophoto, the tended ones about 6 m apart, the old ones 7–8 m), each 2, 3 or 4 m into its
    cell (a quarter, a half and a quarter of them: up to 1 m off the whole metre by its middle), so
    the rows read as a grove's and not as a grid, only where the land cover draws the grove and the
    canopy is 1.5 m to under 8 m, an olive's crown ("8 m or more" is the woods': the canopy's
    half-metre steps hold 8.0–8.49 m alike).

  Each tree is tested at its point rounded to the metre, the one the map stores, and may stand 1 m
  inside the built terrain's box on the region's tiles (`tiles` in `region.ts`, those its parts'
  rectangles meet), outside the play area too; off every building's pixels; clear (strictly nearer
  than the radius is inside) of the roads (w/2 + 2 m), the buildings (2 m), the stream beds and the
  rail, its loops and sidings included (6 m, its tunnels not); and not in a water area (river, lake
  or sea), sand or a piste, whatever the land cover draws over it (a river polygon's gravel is still
  its water), whose masks reach past their outlines on the 2 m pixels, so no tree stands at their
  edges either (`trees.test.ts`). The pistes hold the
  corridor cut under every lift (`lifts.ts`, the user's decision of 11 December 2026), whose pylons
  the surface model reads as crowns. Fields, residential land, gravel and rock no longer keep trees
  out: where the canopy stands there, so do they. Beyond the play area
  the map holds no roads, water, rail or buildings, so the trees keep off the inputs' own, cut to
  the box beyond the outline (`clipBeyond` in `play-area.ts`; the roads as wide as the surveys map
  them, the buildings whose centre lies beyond it), and some part's OSM extract holds every listed
  tile's ground in the box ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts); `fetch-osm.test.ts` checks
  the boxes the lock records), so the trees keep off OSM's roads there too. Before, trees grew on
  the L test region's notch on roads, in streams and in houses of lucido's map, which holds those
  whole (`l-region.map-test.ts` checks it). The hashed bank trees, a candidate every 9 m along the
  streams the map holds at least 4 m wide, are gone on every map: the canopy shows a riverside row
  where one stands, and the hash moved with the width of a piece the outline cut. No cap on the
  trees' count, positions rounded to 1 m (at most one tree per spot). Placement uses a fixed hash,
  not a random generator.
- **Height and crown** (issue #145): each tree is as tall as the canopy's highest within 2 m of its
  point (the pixels whose centres lie within it, pinned or flat: 12 m in a wood where nothing is pinned, 4 m
  in a grove), but never taller than 50 m (`TALLEST_TREE` in `src/sim/map/kinds.ts`): the pinned
  canopy reads higher only on steep wooded slopes, where its surface model errs, and 50 m is as far
  over the ground as the renderer's chunk boxes and sightline look. Its crown's radius is how far out the canopy round it stays at half that height
  or over: along each of eight rays (the axes and the diagonals), sampled every metre, half a
  metre short of the first sample under it (8 m where none is), the rays' mean, at most half the
  way to its nearest tree, clamped to 1.5–8 m (`CROWN_RADII` in `src/sim/map/kinds.ts`). On the flat
  canopy no ray falls, so a crown is half the way to the next tree, about 3.5 m on the lattice.
  Both are kept to the decimetre, packed in the tree's third value as height × 128 + crown (its
  size: `treeSize`, `heightOf` and `crownOf` in `kinds.ts`), where the random scale of 0.8–1.3 was.
  The renderer draws each kind's shape stretched to them ([architecture](architecture.md)), and
  `tree-checks.ts` checks every tree of every map against the canopy and its neighbours.
- **A fixed lattice**: it starts at the region's anchor (`anchor` in `region.ts`: Lunigiana's
  (−2900, −6100), the corner of its first part, lucido; Cesena's (−2000, −2000)), set once and never
  taken from the bounds, and its cells run on past it either way, so adding a part moves no lattice
  tree. The anchor also starts the 2 m pixels the scatter reads (the canopy, the land cover as it is
  drawn, the buildings), on even metres, which are the pinned canopy's own, so any region's anchor
  reads the same pixels. A tree's id is its cell's number, (gj + 8192) × 16384 + (gi + 8192) for the
  lattice cell gi east and gj north of the anchor (below 2²⁸), and a treetop's is its 4 m cell's
  number past them, 2²⁸ + (cj + 16384) × 32768 + (ci + 16384) (at most 2²⁸ + 2³⁰ − 1), in the range
  the bank trees held, and an olive's is its 7 m cell's number past those, `OLIVE_TREES` (2²⁸ + 2³⁰)
  + (gj + 8192) × 16384 + (gi + 8192) (below 2³¹: the tiles keep ids as int32), so a tree is an
  olive by its id alone (`siteAt`). The cells run 57.9 km (lattice), 65.5 km (treetops) and 57.3 km
  (olives) from the anchor either way, and the scatter throws past them. The ids order the whole
  map's trees (south to north, west to east, then the treetops', then the olives), seed each tree's
  look (3 × id, a mirror's one more: `src/render/trees.ts`), and never change as parts are added. A
  treetop's tree's seeds pass int32, most olives' 2³², and `hash01` wraps them (ToInt32): no two
  seeds below 2³² meet, an olive's past it wraps onto one 2 more than a multiple of 3, which no
  other tree's is, and only an olive's mirror's past it wraps onto a wood's tree's, one 1 431 655
  765 ids lower, over 38 km away.
- **A tile at a time**: the scatter (`trees.ts`) works each of the region's tiles alone. A tile
  places the trees 16 m round itself as well, twice the widest crown, so a tree by its edge has its
  crown capped by a neighbour past it, and reads the canopy, and rasterises the land cover and the
  buildings, over those and 13 m round them (a rival candidate 6 m off, on to its lattice trees
  4 m, a pixel for the 3 × 3, and the metre a lattice point moves when rounded), on the anchor's pixels, the pixels one raster of the whole map
  has there, so any cut of the ground into windows gives the same trees with the same ids
  (`trees.test.ts` cuts a box into nine and into one). A tree belongs to the tile of its rounded
  point, so two lattice points that round onto one spot, even from either side of a seam, meet in
  one tile, where a bit a metre keeps the first (the lattice's, then the treetops', then the
  olives'). The scatter gives a part of trees for each tile, in id order, as 32-bit integers with
  their sizes ([Pipeline](#pipeline)); the cut merges by id the trees of every part
  that fall in a tile (`mergeTrees` in `trees.ts`, one part in the build), and a reader joining the
  tiles back merges them all. The scatter holds one tile's rasters at a time.
- **Player spawn**: the Via Cesare Battisti sidewalk nearest the Carabinieri station, with 1.3 m
  clear of walk and drive walls. Cesena uses the connected road nearest its Via Roversano target
  on the east approach to Ponte Vecchio; a test region without the Carabinieri uses the node nearest
  the origin (`startNear`). The final rounded position must lie outside every building footprint and
  the water areas, and have a walk-clear route to its street centreline, sampled at intervals no
  greater than 0.5 m. Wall distance alone can accept a point deep inside a building, leaving the
  player trapped.
- **Parked spots**: on the right kerb of primary, secondary, tertiary, unclassified and residential
  roads (not bridges or tunnels; never by a motor road, where art. 176, comma 5 bans stopping on the
  carriageways and ramps), at least 12 m from junctions and 9 m from each other, with two or more
  buildings within 40 m, off every carriageway (tunnels included), clear of walls, its box's centre
  and corners out of the lakes, the river polygons and the sea (whose shore walls open on the roads
  beside them) and off a beach's sand, with the car's box at least 2.8 m from at-grade running track
  (the clearance rule, which `moveOffTrack` meets first for the lanes) and 1.94 m from a loop or
  siding (a train's half-width, 1.44 m, plus 0.5 m: a spot by OSM's Gragnola loop stood 1.4 m from
  it; measured from the car's centre, the rule kept a spot at (−1645.2, 3301.1) whose side stood
  2.02 m from Gragnola's through track), and none within 20 m (in a straight line, so along any road
  too) of a level-crossing node: the Codice della Strada (art. 158) bans stopping "in corrispondenza
  o in prossimità dei passaggi a livello". The two nearest the Carabinieri station come first (the
  sim parks their cars there: the station goes into the map as `spawns.police`, so the game never
  guesses it among the police POIs); the rest are the candidates (every 3 m along a road) whose
  place's hash falls under the map's share (`KERB_SHARE` in `spawns.ts`: 0.135 on Lunigiana, about
  one spot per 8 buildings; Cesena's 0.0613, a town's streets offering more candidates a building),
  taken in hash order 9 m apart, so a spot is kept or not by its own place and the candidates near
  it: each village gets its share, and a part that grows the region keeps every other part's spots
  (before, a count of one per 8 buildings cut the whole map's candidates in hash order, and
  Fivizzano's buildings and roads reshuffled it). Car parks within 150 m of Monzone station add up
  to 6 nose-in spots each. The sim decides how many cars to park on them.
- **Districts** (`districts.ts`): 14 hand-placed discs (name, centre, radius) for Monzone's station,
  streets and hill clusters, then a disc per OSM `town`, `village`, `hamlet`, `suburb`, `quarter`
  and `neighbourhood` node in play outside them (`PLACES`; Fivizzano, Aulla, Sarzana, Arcola and
  Santo Stefano di Magra the towns). A town's neighbourhoods, suburbs and
  quarters are villages here since issue #20 (the user's choice): OSM tags Albiano Magra (1,907
  people) and Sarzana's quarters so, and without them the HUD named Albiano after Santo Stefano di
  Magra across the Magra, and Sarzana's east after Caniparola, a village of Fosdinovo's. Then 96
  hand-placed landmark discs for the unpopulated mountains and the coast (lucido's 35: Monte Sagro, Pizzo
  d'Uccello, Foce di Vinca, Cava Cattani, Capanna Garnerone..., and the quarries of the Carrara
  side; Fivizzano's 7: Passo dei Carpinelli, Passo di Tea, Passo del Romito, Cima Belfiore, Monte
  Tondo, Monte Cucu and Monte Chiaro; Fosdinovo's 4: Foce del Cucco, La Pizza, Monte La Pianaccia
  and Monte Grugola; Aulla's 5: the Fortezza della Brunella (−12550, 5236, 150 m), the Castello di
  Giovagallo (−19888, 7334, 120 m), the Castello di Bigliolo (−6329, 9169, 130 m), Passo Alpicella
  (−21897, 8680, 150 m) and Monte Borra Grande (−21833, 11192, 200 m); Sarzana's 4 (issue #20): the
  Fortezza di Sarzanello (−12694, −5172, 150 m), Forte Bastia (−20850, −2468, 200 m), Monte Grosso
  (−13587, 1920, 200 m) and Monte Boscoleto (−12720, 675, 150 m), the last the user's addition;
  Bagnone's 9 (issue #22): Monte Sillara (−5335.7, 22825, 140 m), Nuda di Iera (−4838.7, 22288.9,
  150 m), Monte Matto (−6981.7, 23532, 100 m), Monte Brusà (−8741.2, 24684.6, 160 m), Passo di
  Badignana (−7403.8, 24024.2, 210 m), Passo delle Guadine (−9058.4, 24974.5, 330 m), Passo Compione
  (−4559.2, 22071.8, 190 m), the Valico di Collesino (−6144.5, 17093.3, 180 m) and Passo della
  Colletta (−11392.9, 22973.1, 320 m), each on its OSM node and its radius the median over 16 rays
  of the distance to where the built terrain stands 60 m above or below it, none within 26 m of a
  village's disc; Comano's 10 (issue #23): Passo del Lagastrello (−18.4, 19835.5, 45 m), Passo del
  Cerreto (6969.3, 15815.5, 530 m), Passo dell'Ospedalaccio (5803, 16555.5, 480 m), Passo del Giogo
  (330, 18414.6, 470 m), Foce di Torsana (1604.6, 19066.1, 360 m), Monte Alto (4496.7, 17703.6, 110
  m), Monte La Nuda (8587.3, 13289.6, 130 m), Punta Buffanaro (3465, 18358.7, 90 m), Lago Paduli
  (634.5, 20364, 620 m) and the Castello di Comano (731.9, 15019.5, 130 m), the peaks' and passes'
  radii by that rule but the Lagastrello's (the rule gives 810 m, which would name 46 buildings and
  17 parked spots of Lagastrello, 8 and 4 of them inside its disc: 45 m is the largest 5 m that
  names none), the lake the smallest disc holding the 371 vertices of its relation 1363347's ring,
  the castle on OSM's `historic=ruins` node, since OSM maps no `historic=castle` (the issue's point
  is the hamlet Castello's node, 171 m north), its radius sized by `districtAt`'s score (below) so
  that its whole wall ring on the 2023 orthophoto, out to 51 m, names it; the issue's Passo della
  Scalucchia and Monte Casarola, 4.7 and 1.4 km inside Emilia-Romagna and out of play, get none (the
  user's choice); Pontremoli's 4 (issue #24): Costa Ali (−24195.9, 12497.2, 150 m, OSM's peak
  9516586063, 1163 m) and Monte Burello (−24142.3, 20876.6, 170 m, peak 2570238458, 1102 m), by the
  same rule, 786 and 809 m from the nearest village's disc, and the Pieve di Sorano (−16014.8,
  18959.2, 50 m) and the Castello di Rocca Sigillina (−13904.5, 22791.8, 30 m), inside the discs of
  Filattiera and of the hamlet Rocca Sigillina (the user's choice); the coast's 4 (issue #21): the
  Foce del Magra on node 1038351330, the Magra's last on the coastline (−11279.5, −12779.5, 160 m),
  Punta Bianca on its locality node (−12162.7, −13987.1, 150 m), the Roman city of Luni on the
  centre of its site relation 1174832 (−8968, −10864, 250 m), named "Antica Città Romana di Luni"
  after the relation, since "Luni" is the comune's town 3.1 km north-east and Luni Mare is next
  door, and Monte Bandita on its peak node 3203018097 (−4698.7, −7601.9, 160 m), the radius by
  Bagnone's rule; the Roman villa, the Torre di Montemarcello and the Castello dei Vescovi di Luni
  stand in the discs of Bocca di Magra, Montemarcello and Castelnuovo Magra and get none; the Cisa's
  8 (issue #25): the Passo della Cisa (−16117.4, 34426.7, 340 m, its saddle node 767152113, 1,041
  m), the Santuario della Madonna della Guardia (−16204.5, 34435.9, 85 m, OSM's church, way
  180288931, and its second unit), the Passo del Righetto (−16889.3, 32298.4, 420 m, saddle
  281422923, 972 m), the Passo di Cirone (−10142.2, 30785.4, 480 m, saddle 587068753, 1,266 m), the
  Passo del Brattello (−24415.8, 32947.2, 500 m, saddle 577509293, 950 m), Monte Marmagna (−10684.3,
  26133.9, 160 m, peak 279303167, 1,852 m), Monte Orsaro (−11042.1, 27588.5, 140 m, peak 4254283121,
  1,830 m) and Monte Molinatico (−21256.8, 34355.8, 240 m, peak 577510663, 1,550 m), each radius the
  median, to 10 m, of the distance over 16 rays (every 22.5°) out to where the built terrain stands
  60 m above or below the node, as Bagnone's, except the Santuario's, which is the smallest 5 m at
  which the Cisa's disc, 88 m away, takes none of the church's 11 corners (the church scores 0.198
  at its farthest corner, 16.8 m out, against the pass's 0.210; each corner wins by 0.01 at 85 m),
  so it names the church and the ground within about 25 m of it and leaves the pass's houses, the
  nearest 70 m east, to the pass; none overlaps a village's disc (Montelungo Terme's ends 107 m
  short of the Righetto's, Vallingasco's is 920 m from the Cisa's node to its rim); Zeri's 7
  (issue #26): the Passo dei Due Santi (−30176.3, 25208.3, saddle 563870587, 1,392 m, OSM's
  `loc_name` Zum Zeri), the Foce dei Tre Confini (−35451.3, 22681, 310 m, saddle 563722945, 1,408
  m), Fabei (−30918.3, 24856.3, peak 622125792, 1,590 m), Monte Colombo (−29351.3, 25388.6, 270 m,
  peak 563887961, 1,562 m), Monte Gottero (−36120.6, 22395.3, 150 m, peak 26863874, 1,639 m), Lago
  degli Aracci (−28818.5, 24068.2, 75 m, the centre of the box of OSM's pond 136034709, 74 × 58 m)
  and Zum Zeri (below), each radius the median, to 10 m, of the distance over 16 rays out to where
  the built terrain stands 60 m above or below the node (Due Santi 205–2,380 m, Tre Confini
  145–920, Fabei 160–725, Colombo 140–745, Gottero 85–4,000, one ray over 4 km along the ridge;
  the pass's 370 m and Fabei's 210 m are cut, below), the lake's the smallest 5 m at which every vertex and every 3 m point of the pond scores under Villaggio
  degli Aracci's disc (197 m off, 340 m) by 0.02 or more (70 m fails by 0.015; 80 m gives 0.054; the
  margin 0.022 at 75 m), so it names the lake and its shore and no building or spot. The ski area,
  OSM's "Area Scistica Zum Zeri" (landuse=winter_sports, way 334551085, 18 vertices), is the
  landmark Zum Zeri (the user's choice, 2026-12-11: the HUD names the pistes Zum Zeri), a disc on
  its polygon: the smallest circle holding its vertices, (−30504, 24890) and 464.9 m, taken to 470
  m, which holds the pass's node 457 m from its centre (13 m inside its rim) and Fabei's 416 m, so
  their discs, 370 and 210 m before, are cut to the largest 5 m at which no point of the ski area
  names them: the pass to 60 m (65 m takes 9 of the 2,658 points), Fabei to 15 m (20 m takes a vertex of
  the band of 49049390's 20 m upper leg),
  the points being every 5 m of each piste's and lift's OSM line and of the polygon's edge, and
  every vertex of the pistes' bands and the lifts' lines (`map.map-test.ts` checks those vertices
  all name Zum Zeri; the peak and the pass still name themselves at their nodes). It overlaps no
  village's disc. The mountain landmarks on the border stand in play, which the mask's 20 m discs
  keep round them. The issue's Zum Zeri (−28790, 24263) is the node of OSM's hamlet Villaggio degli Aracci, the ski
  village, 0.2 m off: left to that village's disc, as the locality of the same name (node
  402497309, 49 m from the pass) is to the pass's; the earlier
  parts' radii fitted
  on the 2023 orthophoto with the built terrain's contours over it, and in Liguria, where of Regione
  Toscana's traceable flights only 1954's and
  1978's reach, and those at Sarzanello alone, on the contours over OSM's and the NC5's footprints):
  peaks, saddles, huts and castles on their OSM elements (Monte Chiaro on its castle's node, on the
  hilltop, 72 m west of OSM's peak; the Brunella on the centre of the box of relation 9701877's
  outer way 698125674, Giovagallo on the ruin 700011600, Bigliolo on the castle node 6703673726,
  Sarzanello on the centre of the box of its castle 89665866, OSM's Fortezza Castracani, as its
  Wikipedia article and its own site name it, where OSM's Sarzanello is the neighbourhood 1.8 km
  south-east; Forte Bastia on its castle 980696353), quarries on their pits, localities and ridges
  centred by hand on the slope they name. The castles of Trebiano and
  Bibola, 105 and 18 m from their villages' nodes, and Canarbino's fort are left to their villages'
  discs, and the Castello della Brina and Monte Zecchino get none: at 150 m their rims would name
  432 buildings of the Magra plain below the one and 57 on Bolano's ridge road by the other. The
  coast's landmarks (issues #13 and #21) are the Foce del Magra, whose disc (160 m) stood at the
  middle of the coastline's 322 m closure across the mouth (ways 1379669802 and 1379669801) between
  the jetties' heads, (−11297.7, −12785.1), and since issue #21 stands on the Magra's last node on the
  coastline, 339 m from Bocca di Magra's node, inside its 520 m disc, naming no building or spot
  (the nearest building is 245 m off); Punta Bianca, on its locality node 3200895827, with its
  rocky beach (way 176721000) out to 134 m west of it and the sea 35 m east and south; the Roman
  city of Luni, whose 250 m names the Capitolium, the forum, the museum and the theatre, which the
  rims of Provasco, Portonetti, Luni Mare and Tenuta di Marinella named before, the Anfiteatro 389 m
  out staying Portonetti's, whose rim is 334 m off; and Monte Bandita, 98.7 m inside the mask's edge
  (x −4600), with no building or spot within 200 m. Bocca di Magra, Fiumaretta, Marinella di
  Sarzana, Montemarcello and Luni Mare are OSM villages. Monzone's discs and the landmarks are kept
  only where the region's inputs reach, in the box round its input parts' rectangles, so a test
  region holds only those in its own box. Foce del Magra's overlaps Bocca di Magra's and names the
  mouth all the same, as `districtAt` picks the disc a point is relatively closest to (below). On
  Lunigiana twelve landmark discs overlap a village's, fourteen overlaps in all, which
  `map.map-test.ts` lists: Passo dei
  Carpinelli's, 70 m, inside Casone Carpinelli's and small enough to take none of its buildings or
  spots, so the pass names its own district (issue #17); the Fortezza della Brunella's, inside
  Aulla's town disc, 761 m from its node (issue #19): it names its hill alone, 21 buildings standing
  at 77–138 m over the valley floor's 55–65 m, out to 97–130 m, the town round it keeping Aulla's
  name; and the Fortezza di Sarzanello's, 37 m inside Sarzana's town disc, so its own rim names
  nothing, and Bradia's disc reaching 68 m over it (issue #20); and since the villages' cap went
  from 400 to 600 m, Foce del Cucco's 200 m, which holds the SP72's and the SP9's junction on the
  pass and its 17 houses, under Monte Carboli's by 63 m (47 m short of it at the 400 m cap, issue
  #18), and the Castello di Bigliolo's under Fertigliana's by 89 m (11 m short at 400 m), the
  overlap named by the nearest rim. And Comano's part's three (issue #23): Passo del Lagastrello's
  45 m, 325 m from Lagastrello's node inside its 420 m disc, which names the saddle and its road and
  no house; Lago Paduli's, whose south shore lies 545 m from Lagastrello's node and which names the
  11 buildings and 4 parked spots at the dam and along the shore that no village's disc held
  (Lagastrello's rim named them before); and the Castello di Comano's 130 m, 171 m from the hamlet
  Castello's node (300 m disc) and 340 m from Croce's (560 m), on the castle's knoll. As
  `districtAt` names a point by its distance over each disc's radius, a radius of the ring's own 51
  m (60 m at first) named only the inner 29–43 m of the ruins, the ring itself reading Castello or
  Croce; 130 m is the smallest 10 m at which every point 51 m out scores under both hamlets' discs
  (toward Castello's node 51/130 = 0.39 against 120/300 = 0.40; 128 m the least). It names its hill,
  its round tower, the ruin and the ring's three wall towers (5 buildings, two of them Castello's
  before and one Croce's), the hamlet keeping its houses, the nearest 66 m off: up to 180 m no house
  moves. The Cerreto's 530 m names the 28 buildings and 5 parked spots of the pass's hotels and
  houses that no disc holds (Crocetta's rim, 900 m off, and Sassalbo's named them), the Giogo's 470
  m 18 buildings and 6 spots, most of them the NATO base's on Monte del Giogo, 1 km off
  (Lagastrello's rim named them), and Monte La Nuda's 130 m the summit's building and one more (Cima
  Belfiore's rim named them). And, in Pontremoli's part (issue #24, the user's choice), the Pieve di
  Sorano's, which holds OSM's Pieve di Santo Stefano and its walled churchyard (the cemetery's
  centre, 50 m: the church's west end 30 m out, the walls 38–44 m), 100 m inside Filattiera's rim,
  and the Castello di Rocca Sigillina's, on the centre of the box of the castle's unroofed walls and
  the ruin on its knoll (30 m, the corners 25.1 m out), 200 m inside the hamlet Rocca Sigillina's
  rim: each names the buildings of its monument by `districtAt`'s relative distance and leaves the
  village the rest, the museum 58 m off the pieve and the nearest house 42 m off the castle among
  them. And Zeri's one (issue #26): Lago degli Aracci's 75 m, 197 m from the ski village's node
  inside its 340 m disc, which names the lake and no building or spot. And the coast's one (issue #21): the Foce del Magra's 160 m, inside Bocca di Magra's 520 m disc, which names no building or spot. Forte Bastia's rim names the houses on its hill's roads, 196
  buildings and 21 parked spots out to 731 m along Via Bastia, the road OSM names Forte Bastia and
  the SP16, which the user kept (issue #20). The Fortezza della Verrucola is left to Verrucola's
  disc, the Castello Malaspina to Fosdinovo's, the Pieve di Santa Maria di Venelia, 194 m inside
  Monti di Licciana's disc among its houses, to that village, and the Castello di Ponzanello, 67 m
  past Ponzanello's disc, takes the hamlet's name by the nearest rim. Passo Alpicella lies 365 m
  past the play area, in Liguria, where the RT photo all but stops: its disc is fitted on the
  contours alone and names the play area's Tuscan flank below it by the nearest rim. A `locality` (a
  named hillside or field, like I Pianelli above Equi Terme) gets none: it would claim the village's
  station and spa. Each building outside Monzone's discs goes to the nearest place node within 600 m
  (`REACH`), or a town's within 1200 m (`TOWN_REACH`: a town's streets run on past a village's,
  Aulla's 1.5 km up the Aulella from its node); the place's disc is centred on its node and covers
  90% of those buildings plus 10 m, clamped to 80–600 m, but a town's has no cap, reaching as far as
  its buildings (issue #19). The cap was 400 m until issue #20, where it held most of Sarzana's
  part's discs and the plain's sprawl between them fell to the nearest rim: the user chose 600 m. At
  a town reach of 1000 m Aulla's disc left part of the town to the Brunella's by the nearest rim.
  `districtAt` picks
  the disc the point is relatively closest to, or the nearest rim outside every disc. A settlement's
  buildings are found by geometry: 10 or more others within 150 m, sheds counted neither way since
  issue #20 (the user's choice), as they stand in the fields round a village as among its houses,
  and the NC5's minor buildings, every one a shed, are a third of Sarzana's part's. With the sheds
  left out and the cap at 600 m, `map.map-test.ts` holds the share of a settlement's buildings that
  stand in a disc to 80% at least; with the sheds counted, Lunigiana falls under it.

### 13. Building types (`building-evidence.ts`, `building-types.ts`)

Every building gets one type from a closed list (`BUILDING_TYPES` in `src/sim/map/building-types.ts`,
by family: historic and modern homes, public buildings, worship and monuments, commerce, rural,
industry, minor buildings, ruins and building sites), from what its sources say of it where they name
one, and from its form and place where they do not ([ADR 0005](adr/0005-buildings-carry-a-type.md)
and [the spec](specs/building-types.md) say why). `assembleMap` runs the classifier (`classify`)
once the walls' heights over the finished ground are known, over whole buildings: the pieces a road
cuts a footprint into share an id and are read as one.

- **Evidence** (`building-evidence.ts`): each source's codes or tags are read once into a claim, a
  type outright or less than one: `worship` (a church, or a chapel under 60 m²), `shops` (a
  commercial building where the house's units that claim them cover 600 m² or more, else homes over
  a shop front), `mixed` (homes over shops), and the
  generic `home`, `house`, `terrace` and `minor`.
  - The CTR's code (`Cod_CTR`, `Codice`) and use (`Dest_uso`), through `ctrClaim`: a civil building
    (0201) of social or administrative use (102, 103) is `civic`, of industrial use (104)
    `industrial`, of commerce (105) `shops`, of mixed use (106) `mixed`; use 107 marks any building
    `disused`.
  - The DBT's and the NC5's building state, type and use or minor building's type, through
    `dbtClaim`, the first rule that holds: under construction, ruined, a bell tower (though its use
    is worship), a tower or gate, a castle, a place of worship, a station, a hospital, a school, the
    police, a transformer station, an industrial building, a barn, commerce, any other public use,
    a villa, a row house, a garage, then the generic minor buildings and homes. A hotel (use 1201)
    shows a `hotel` sign.
  - OSM's tags, through `osmClaim`, of the footprint itself or of the one a surveyed building stands
    in, and the use a point of interest gives the building that holds it, or the nearest within
    10 m (`extractBuildings` in `building-features.ts`). An outline tagged `historic=castle` or `fort`
    that is no building is the castle's grounds: every building in it is the castle's (Sarzana's
    Fortezza Firmafede), but one with a named use of its own. Points of interest and tags give the
    `sign` too: `post`, `pharmacy`, `bank`, `bar`, `shop`, `hotel`, `tobacco`, the first of that
    order on one building.
  - A named use, a monument or a state beats a class (`civic`, `industrial`, `commercial`, `barn`…),
    which beats a generic claim, whatever the source; within a level the survey beats OSM
    (`settled`).
- **Inference**, where the claim is generic: `HOMES` in `building-types.ts` is the table of rules, a
  line each, the first that holds, over the house's storeys (its walls' height less 1 m, for a
  raised ground floor and the slope, / 3 m), the ground it
  covers with its annexes, whether it is old (below), and its place
  (`building-place.ts`): on open land, 150 m out of every settlement OSM names and with no more than
  10 other homes within 100 m (`SCATTERED`: Cesena's suburbs lie past the city's disc), a `farmhouse`; one storey by a
  beach a `beach-club`; old, a `tower-house`, a `villa` in its own grounds, a `palazzo` or a `borgo`
  house; else new, a `villa`, `condominio`, `palazzina`, `row-house` or `villetta`. A minor building
  of 10–60 m² in a broadleaf wood, 30 m or more from a drivable road, is a `metato`, any other a
  `shed`.
- **Old or new**: a building is old when it stood in 1954 by the dated footprints ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)) over it, where they cover half
  its ground or more: it takes the age of those over the greater part of it (`stoodIn1954`, read off
  its whole outline before a road cuts it, `build-sources.ts`). Where they cover less, as all over
  Liguria and Cesena, on the small buildings the layer leaves out and on what was built since, it is
  old in a stone core or in a hamlet or a terrace block mostly in one ([section
  3](#3-features-featurests)), a vote the dated ages take no part in (`oldBuildings` in
  `building-age.ts`). `building-types.map-test.ts` holds each of the two to 85% of its old homes in
  old types at least (an old home out on open land is a farmhouse), and to 5% of the others at most.
- **Shop fronts** where no point of interest names a trade (sign `shopfront`): on `shops` and `mixed`
  claims, and in a town's disc (OSM `place=town` or `city`) on 30% (`SHOPFRONTS`, by the id's hash)
  of the old and block homes whose front is on a tertiary or bigger road or a named street.
- **Annexes** (`annexOf`): a unit joined by 1 m or more of wall to a larger one of its family, 0.5 m
  or more lower and at most 0.6 of its size, as the surveys cut one house into units at each change
  of height. An annex takes its house's type and looks. Where a survey gives units a building
  record, none reaches past its own; the record itself is no house, as the DBT's holds a whole block
  of Pontremoli's old town (33 houses, 6 to 24 m tall).
- **Shared walls and the front** (`building-walls.ts`): an edge of the outline another building runs
  along within 0.3 m for half its length or more is `shared`, and the renderer gives it no window and
  no door. The front is the unshared edge facing the nearest road within 30 m (steps and lanes too;
  no bore, motorway or trunk road), the longest of those a metre apart; a building with none has its
  door on its longest unshared wall.

## Pinned inputs and CI

`data/raw` is gitignored. `data/raw.lock.json` pins it (`src/tools/raw-lock.ts`), and CI builds the
maps from it. The README's [Rebuilding the map](../README.md#rebuilding-the-map) gives the reasons
(git cannot delta the deflated inputs; Git LFS's free tier has a bandwidth cap) and the steps to
change an input.

- **The lock** holds one entry per file in `data/raw`, by its `/`-separated path, sorted. A pinned
  entry holds `sha256`, `bytes`, `asset` (`raw-YYYYMMDD/<path with / as .>`, or `raw-YYYYMMDD-2/…`
  past the first release of a day), `from` when it was pinned to a contributor's fork (`owner/repo`,
  by GitHub's rules for their names, so neither part can read as a flag or a path; see `pin-raw` and
  `mirror-raw` below) and `source`. `mirror-raw` never writes the lock, so `from` stays once the
  asset is mirrored, and `fetch-raw` reads that tag's release to choose `REPO` over the fork. The
  asset is named after the path the file was pinned at: a file moved since keeps its entry's fields
  under its new path, and `fetch-raw` downloads it by the asset's name to that path, so a move
  uploads nothing. The OSM extracts moved into `osm/`, one a part, that way: `osm/lucido.osm.gz` is
  still `raw-20261030/lunigiana.osm.gz` and `osm/cesena.osm.gz` `raw-20261030/cesena.osm.gz`. A
  fetched one, written by a fetch tool and not uploaded yet, holds the same without `asset` or `from`: its digest is of the
  bytes the tool wrote, so `pin-raw` uploads those bytes and no others. `readLock` (Valibot) rejects
  any other shape, a path with a part that starts with a dot (`..`, `.DS_Store`), an asset outside a
  `raw-` release, a fork that is not `owner/repo` and an index its file does not hold. On disk the
  lock is not one object of entries: the file holds four blocks, each item on a line, so that it
  stays under the 1 MB a tracked file may take as the parts keep coming (one object of entries
  passed it). `segments` holds
  the steps of the sources, each cut before its `; then` (a DTM tile's source is the chain of every
  fetch that gave it cells, and the tiles share most of their steps), `sources` each
  distinct source as the indices of its steps, `tags` the releases, each a tag in `REPO` or
  `owner/repo/` and the tag in a contributor's fork (two forks can pin on the same fresh tag, so the
  fork goes with the release rather than with the tag alone), and `files`, sorted by path, each file
  as `[sha256, bytes, source]`, with the release's index for a pinned one and, for an asset not
  named after its path (the OSM extract of lucido), the asset's name after it. `writeLock` fills the
  tables in the order of the files, so a re-pin's diff shows the files that changed and the indices
  that follow a new source or release; a part adds its files and the steps of its tiles' new chains.
  A release no entry names any more (a part's grown box fetched its files again, or a test region
  went) stays published, and only an older lock fetches it.
- **Sources**: each fetch tool calls `recordSource` for every file it writes (`fetch-rt` also for
  each file it finds unchanged). `fetch-rt` gives the archive URL of the CTR sheet or section a file
  came from, and of a DBT layer's comune and of the dated footprints with the EPSG:3003 box their
  records were cut to
  (`…/DBT2K_045014_PONTREMOLI_…7z, the records whose box meets EPSG:3003 1568924,…`), the terrain's
  sources (each `dtm/<i>_<j>.bin`, or a test region's `dtm.bin`, `dtm.json` and `dtm-src.bin`: the
  manifests' archives, the land-cover request with the date when the surface model fills, the
  part's OSM extract when the sea fills, and Emilia-Romagna's WCS when it does), and the WFS
  request with the date for the land cover.
  `fetch-osm` gives every `/map` box, one a rectangle of its ground, and the date (and, for a test
  region's buildings, "buildings only"), `fetch-rer` the WCS request and the metadata URL, and
  `fetch-lig` each layer's first page and each crop's request, each with the date; `fetch-rt` names
  Liguria's crops among a terrain's sources when its chain takes them. A tile's file that held cells
  keeps the source its entry recorded for them, and a fetch that adds cells to it writes its own
  after it (`…; then, for the 15675 cells it lacked: …`, `writeTiles`), so a file never drops the
  source of a cell it still holds; a fetch that adds it no cell leaves the file as it is, rather
  than rewrite it with its sources' names in today's order, which would re-pin every file a grown
  box reaches whenever the chain gains a source. An entry
  that already holds the file's bytes, pinned or fetched, stays as it is; any other file becomes
  fetched. The entries pinned on 2026-10-30 say when the file entered git (`in git since 2026-10-20
  (66ae295)`) instead of a fetch date.
- **`pnpm fetch-raw`** (`fetch-raw.ts`) hashes `data/raw`, then downloads every pinned file that is
  missing or has other bytes with `gh release download`, one call per release, into a folder inside
  `data/raw`. Every call names `REPO` (`mastro993/gta-lunigiana`, in `raw-lock.ts`), so a fork's
  clone fetches the same files. A pin with `from` comes from `REPO` once `REPO`'s release of its tag
  holds the asset finished, published and with the pinned bytes (`holds`), else from the fork, so
  a contributor's pull request builds in CI and in a reviewer's checkout before it merges, and an
  upload `mirror-raw` cut short never breaks `main`.
  A release's download that fails (as on `read: connection reset by peer`) goes again after 10 s,
  then 60 s (`FETCH_WAITS`), with `--skip-existing`, once each file half written is deleted, so it
  fetches only what it lacks. It checks each download against its SHA-256 and size and moves them
  into place only when all match, so a mismatch fails the run with `data/raw` unchanged. It reports
  the fetched files and the files the lock does not list, and leaves them, or with `--prune` (CI's
  way) deletes the unlisted ones before it downloads, so `data/raw` ends as the lock lists it; a
  fetched file whose bytes `data/raw` no longer holds fails the run. A second run downloads nothing.
  A `data/raw` from before a move still holds the file at its old path, which `fetch-raw` reports as
  unlisted after downloading it to the new one, and which `pin-raw` refuses: move it there first
  (`mkdir -p data/raw/osm; mv data/raw/lunigiana.osm.gz data/raw/osm/lucido.osm.gz` and
  `cesena.osm.gz` under its own name), or delete it.
- **`pnpm pin-raw`** (`pin-raw.ts`) pins to `REPO` when the signed-in account can push to it
  (`.permissions.push` of `gh api repos/<REPO>`), else to that account's fork,
  `<login>/gta-lunigiana`, which must exist and name `REPO` as its parent (`pinRepo`); each entry it
  pins there carries `from`. Its tag is free in `REPO` and in the fork, so `mirror-raw` can make it
  in `REPO`. It refuses while a file has no entry, a file's bytes differ from
  its entry's (pinned, or fetched and since replaced), or an entry's file is gone (`planPin`, each
  with its fix). Otherwise it copies the fetched files under their asset names, checks each copy
  against its digest, and makes one prerelease per 1,000 of them, not marked latest: a draft with no
  files (`gh release create --draft`), the files 20 at a time with 20 s between batches
  (`UPLOAD_BATCH`, `UPLOAD_PAUSE`; `gh release upload`), and the draft published last
  (`gh release edit --draft=false`). A batch GitHub refuses goes again after 1, 3 and 10 minutes
  (`RETRY_WAITS`); when it never goes, the draft is deleted and nothing pinned. GitHub's secondary
  rate limit (HTTP
  403) refuses one call for hundreds of files, which is why the files go in paced batches. It writes
       the lock after each release. The release notes carry each source's credit and licence
  link and say the files are changed from their sources (`NOTES`).
- **`pnpm mirror-raw`** (`mirror-raw.ts`, run by `.github/workflows/mirror-raw.yml` on every
  push to `main` that changes the lock, or by hand from `main` to retry) copies the assets the lock
  pins to a fork (`from`) and `REPO` lacks into `REPO`'s release of the same tag, made a prerelease
  with `NOTES` when there is none, so the inputs outlive the fork. It runs `main`'s code on
  `main`'s lock, so the merge is the review, and the pull request's code never runs with its write
  token. It copies a fork release at a time, once every file it downloaded from it matches its
  SHA-256 and size; a release that does not is skipped and named when the run fails at the end, so
  one fork never holds back another's. It never replaces an asset, so a second run copies nothing.
  `releaseAssets` reads each release's `isDraft` and its assets' `digest` and `state`: an asset whose
  upload was cut short (its `state` not `uploaded`, or in a draft, which only the repository's
  writers can download) is deleted and copied again, and a draft it uploads into is published.
  `planMirror` refuses an asset `REPO` holds finished with other bytes under the lock's tag and
  name (its fix: take `asset` and `from` out of the entry and run `pnpm pin-raw` again, which picks
  a tag `REPO` lacks), and a copy that would take a release past 1,000 assets. Today a pin can
  share a tag with another fork's, or with one `REPO` makes later the same day, since `pin-raw` sees
  only `REPO`'s tags and the contributor's fork's: the copies then share the release, which is
  harmless while their names differ (one name is one path, which the lock merge settles).
- **CI** (`.github/workflows/ci.yml`, its jobs in [architecture.md](architecture.md#ci)): the
  `plan` job looks the maps up in the cache under `maps-<os>-<node version>-<key>`, so a new Node
  is built and checked again. Every job reads the version from `.node-version`: the runner images
  update their Node 24 on their own schedules, and x64 and arm64 must agree on the key. The `raw`
  job fetches the raw inputs once a run, for the map builds and the map tests that read
  `data/raw`: `terrain-seams.map-test.ts` (the terrain fetch-rt wrote), `trees.map-test.ts` (the
  pinned canopy fetch-rt wrote), `pontremoli.map-test.ts`
  (Pontremoli's DBT and the part's OSM extract), `sarzana.map-test.ts` (Sarzana's NC5, land use
  and DTM crops fetch-lig wrote, and the terrain tiles fetch-rt wrote from them) and
  `coast-sea.map-test.ts` (the coast's isobaths). It restores the cache under the lock's hash, or
  else the newest raw cache the run can read (its pull request's, then main's), runs
  `pnpm fetch-raw --prune`, which deletes what the lock no longer lists and downloads only what
  it adds, saves the cache under the lock's hash on a miss, and hands `data/raw` to the other jobs
  as an artifact, so one run makes one fetch: each job fetching on its own once met GitHub's API
  rate limit (`HTTP 403: API rate limit exceeded for installation`). The `maps` job restores the
  maps on a hit, or on a miss builds them on x64 (`.github/actions/maps/action.yml`, `pnpm maps`,
  which builds the L test region too: `test-maps/`, cached and hashed with the maps,
  [Test regions](#test-regions)) while the `reproducible` job builds them on an arm64 runner
  (`ubuntu-24.04-arm`) beside it. The cache's paths are the global files, the tiles, the
  overviews (`src/sim/map/*/overview.png`, `test-maps/*/overview.png`) and the map stamps
  (`stamp.json` beside them, which `tiles.map-test.ts` reads), one list (`MAP_FILES`) in
  every cache step, so a hit brings back every file `vite build` and the map tests read but the
  raw inputs. `map-key.ts` hashes the map inputs (`mapInputs`): the raw lock, the parts' manifests
  (`data/parts`, which the build reads for the 1:10 000 sections' reach), `package.json`,
  `pnpm-lock.yaml` and every file `build-map.ts` imports, followed from import to import (in
  `src/tools`, `src/sim`, `src/render` and `src/maps.ts`, through the bakes and the overview's look,
  `src/render/map-style.ts`), so a change anywhere else reuses the cached maps, and a change to the
  full map's look builds a new overview. It fails rather than miss a file: on a specifier that
  names no file, an `import(` without a string literal and any `require(`. The build imports
  `map-key.ts` itself, for its map stamp, so the file names those forms in its comments only in
  words. The `check` job compares the SHA-256s of the two
  builds, and only when they match does it save the maps to the cache, so a re-run checks a new
  key again. The hash is taken over the map files gunzipped, then the
  overviews' image data inflated (`node src/tools/png.ts <file>…` writes each PNG's IDAT chunks
  inflated to stdout), each in path order: another zlib compresses the same bytes differently, so
  the compressed files would not match. A pull request's caches are its own (GitHub scopes them to
  `refs/pull/<n>/merge`), so `main` cannot read them: when `main` deploys a pull request's tested
  maps, its `check` job copies that run's maps and raw inputs into `main`'s caches, which every
  later pull request reads.
- **Tests**: `raw-lock.test.ts` checks the lock's form (that the lock in git is written back byte
  for byte, which each step, source and tag appears once in, and each way it fails to read),
  `recordSource`, `writeRaw` leaving a
  file that unpacks to the same bytes as it is and `dropRaw`, that git ignores
  `data/raw` and the built maps, and that no tracked file is over 1 MB. `fetch-raw.test.ts` and
  `pin-raw.test.ts` run against a fake `gh`: a second fetch downloads nothing, a file moved since it
  was pinned comes by its old asset's name to its new path (the one at the old path reported and
  left), a download with other
  bytes fails with `data/raw` unchanged, a fetched file replaced since is refused, an upload of
  1,001 files takes two releases (`pin-raw.long-test.ts`), and the release notes carry the README's
  credits and licence
  links. Against the fake `gh` too: `pin-raw.test.ts` checks that `pinRepo` takes the fork only
  without push access and that a fork's pin takes a tag neither repository has and carries `from`;
  `fetch-raw.test.ts` that such a pin comes from the fork until `REPO` holds it with the pinned
  bytes; and
  `mirror-raw.test.ts` that a mirror copies only what `REPO` lacks (nothing the second time),
  refuses an asset there with other bytes and a release past 1,000 assets, remakes an upload cut
  short and publishes its draft, and copies every fork release whose files match before failing
  on the others.
  `map-key.test.ts` checks every import form it follows, that it throws on the ones it
  cannot, that the key moves with the lock, the parts' manifests and the imported code and with
  nothing else (a file in `data/parts` that is no `.json` manifest included), and that
  no imported file calls a `Math` function or `**` that rounds differently on arm64 and x64.

## Map files

A map is a global file, one file per 2 km tile beside it and, beside the tiles, the full map's
overview ([The overview](#the-overview)). The global file holds everything sparse and topological:
the roads' attributes, the rail, the graph, the railway, the tile list, the tables baked from the
dense layers and the vectors, and what the vectors give readers far from the player (`derived`).
The tiles hold the dense layers (terrain, walls, trees and land cover) and the vectors round them:
every road line, river, barrier, building and area, each whole in every tile it comes near. So the
game downloads and decodes the vectors only near the player, as it does the dense layers: the start
downloads the global file and the 4 tiles within 1 km of it (−1_−1, 0_−1, −1_0 and 0_0), and the
first frame and the JS heap answer to the game's limits
([architecture.md](architecture.md#start-up)).

A tile is the square x 2000i … 2000(i + 1), y 2000j … 2000(j + 1) on the local origin, keyed `i_j`
(`TILE` and `tileKey` in `src/sim/map/kinds.ts`). The listed tiles are the region's, each tile one
of its parts' rectangles meets (`tiles` in `region.ts`): Lunigiana's in its box (i −19…5, j −8…17:
25 columns by 26 rows) are the coast's i −8…−3 in rows j −8…−6, then Sarzana's i −12…−6 and the
coast's i −5…−3 in row j −5, then Sarzana's i −12…−6, Fosdinovo's i −6…−3 and lucido's i −2…2 in
rows j −4…0, then rows j 1…4 from i −12, then the whole rows j 5 and 6 (Pontremoli's rectangle from
y 11900 adds i −13 there), Aulla's rectangle's i −12…−3 and Fivizzano's i −3…5 from y 3900, where
they meet Sarzana's, Fosdinovo's and lucido's, then Pontremoli's i −13…−7 and Bagnone's i −7…−3 in
rows j 7…12, then Comano's i −2…4 in rows j 7…11, then the Cisa's i −15…−5 in rows j 13…17, then
Zeri's i −19…−13 in rows j 6…14 (row j 6 from i −19, where its rectangle, x −36300…−24700 from y
13400, begins); its four notches are the tiles no rectangle meets: on the west, i −19…−14 for j 5
(west of Pontremoli's rectangle), i −19…−13 for j −5…4 (west of Sarzana's and Aulla's) and i
−19…−9 for j −8…−6 (west of the coast's), in an L south and east of lucido and the coast's part (i
−2…5 for j −8…−5 and i 3…5 for j −4…0, east of lucido), east and north of the Cisa's and Comano's
parts, i −4…5 for j 13…17, i 5 for j 7…11 and row j 12 for i −2…5, and north of Zeri's and west of
the Cisa's, i −19…−16 for j 15…17; Cesena's 255 cover i −5…9 and j −12…4, the whole box round its one rectangle (`tileRange`). The render's 192 m apron past the bounds
has no tiles of its own: it extends the edge nodes, as before. The game takes the box of tile
indices from the listed tiles, not from the bounds, and a region whose parts make an L lists no tile
in the notch the parts leave in the box round them: there a terrain or land-cover lookup reads the
nearest node or cell of the listed tiles in the nearest ring of tiles round the unlisted one (a tie
goes to the first in key order), so the ground past an inner edge of the play area extends that
edge, as the apron does past the bounds (`src/sim/map/tiles.ts`; `notchMap` in
`src/sim/map/__tests__/edit-map.ts` cuts Lunigiana to lucido's rectangle, anchor kept, and drops its
four tiles north-east of (2000, 0), a notch that stays put however the region grows, and the
`notch.test.ts` beside each runtime reader of the tiles and the play area checks it there; the
tunnel mouths' `edge.test.ts` moves the outline onto a tunnel mouth instead, where neither the
railway's nor a road's tunnel has a mouth). The build works the terrain of the listed tiles alone,
reading none in the notch ([Pipeline](#pipeline)), writes the listed tiles alone and keeps a wall or
tree whose midpoint falls in the notch (an outline wall on its side, a house wall over it) in the
listed tile round it nearest it (`tilesRound` in `src/sim/map/kinds.ts`, the cut in
`src/tools/tile-map.ts`): such an item lies within a wall's reach of the play area, so its
coordinates pack as the tile's own do. A vector near the notch goes to every listed tile round it. A
wall or tree lookup over the notch reads the listed tiles round it, and a lookup of the vectors at a
point in it reads their vectors, merged (`placeAt`). The tiles round it are what `tilesOver` names
for a box over the notch, so the host keeps them in memory wherever a lookup there may read. The
coarse grid's nodes in the notch read the same nearest listed node and cell (`readAt` in the cut),
so a host that falls back to it where those tiles are not in memory finds the ground and cover the
tiles give (`l-region.map-test.ts` checks every node against the tiles).

From every road the camera's view stays inside the render's 192 m apron, at the widest zoom and
any heading (`APRON` in `src/render/chunks.ts`). On foot the clear colour
shows past the apron where the ground falls away from a ridge by the edge (the far plane's check,
[Relief](standards/map.md#new-map-part-or-biome)). Read on the camera's geometry (30°, 500 m back, 8
texels a metre, the four seats), view rays from the play area near an edge pass over the apron's
last ground, and past its mirrored tree crowns, where no part joins that edge yet.

Each `.bin` file is gzip (level 9)
of one JSON line, a newline, then packed sections. A run gets its map files from the map source
(`src/sim/map/source.ts`), which decodes nothing: the global file once, before the map is decoded
(handing one over after that throws: one map per process, [ADR
0002](adr/0002-one-map-per-process.md)), and any listed tile a lookup needs that is not in memory
(`setTileSource`). The game never fetches: the browser host downloads the global file, gunzips it,
decodes it in slices (`decodeMapSteps`) and hands the map to `provideDecodedMap` (or the bytes to `provideMap`) before anything
imports the map module, then hands each tile to
`provideTile` (`src/sim/map/tiles.ts`) as the player moves ([architecture.md](architecture.md),
"Tile streaming"); the full map downloads its overviews itself the first time it opens. Node (the
tests, the tools, `ritmo-devtools lint`) reads Lunigiana's global file from disk, or another built
map's (`useDiskMap`; a test picks Cesena by importing `src/sim/map/__tests__/use-cesena.ts` on its
first line), and a lookup in a tile not in memory reads that tile from disk beside it
(`tileFromDisk`). A tile the page's tile worker has decoded goes to `provideDecoded` instead, the rest
of `provideTile`.

The build hash (`hash`, 16 hex digits of SHA-256 over every `.bin` file unstamped) is in the
global file and in every tile: `provideTile` refuses a tile from another build ("map tile i_j is
from another build"). The overview carries no hash: `overview.map-test.ts` checks it is the
picture its map paints ([Checks and tools](#checks-and-tools)). Last, the build writes the map
stamp, `stamp.json` beside the tiles (`map-stamp.ts`): the commit it started on, whether it is
dirty, and the build hash. It is dirty when any map input (`mapInputs` in `map-key.ts`: the raw
lock, the parts' manifests, the package manifest and lock, and every file the build imports)
differed from HEAD at the build's start or at its end, untracked files included whatever the
user's git config hides, or when a commit made between the two moved a map input (`inputsMoved`):
the build imports the bake's code only when the bake starts, a quarter of an hour in, so an input
edited while it runs, committed or not, can be in the map. A commit that moves no map input, such
as a docs or test commit, leaves it clean. It is dirty too when `data/raw` does not hold every file
the lock pins, byte for byte (a checkout or rebase with no `pnpm fetch-raw` after it), as git
ignores `data/raw`: the stamp checks each file's size and SHA-256 against the lock. A copy of the
tiles' directory carries it, and a build that stops leaves none, as writing the tiles empties their
directory first. The game never reads it; CI's map cache carries it, so `tiles.map-test.ts` checks
that the build wrote it, with a commit and the map's own build hash. The files are not in git:
`pnpm maps` builds both maps and the L test region from the pinned inputs, and CI caches them
([Pinned inputs and CI](#pinned-inputs-and-ci)).

### The global file

`MonzoneMapJson` in `src/sim/map/format/global-file.ts` is the schema of the JSON line: `MonzoneMap`
(`src/sim/map/index.ts`, the decoded map the game reads; the railway's types, `Railway` and its
parts, in `src/sim/map/railway.ts`) with its bulk arrays and tables (the coarse grid's heights and
cover, the graph, the lanes and the parked spots) left to the packed sections after the line, which
holds how many values each section has in their place. Polylines and rings are flat `[x0, y0, x1,
y1, ...]` arrays. Rings are open: outer rings counter-clockwise, holes clockwise.

| Field | Contents |
|---|---|
| `version` | `15` (`MAP_VERSION` in `src/sim/map/format/sections.ts`; the decoders throw on any other, saying to run `pnpm map`, so a stale file says so: 3 cut the dense layers into tiles and baked the tables built from them, 4 moved the vectors into the tiles, 5 gave the walls their levels, 6 moved the graph, the lanes and the residents off the line into sections and gave the lines their run-outs, 7 moved the parked spots, the farms, their centres and the lamps off the line into sections and the tiles' vector coordinates off theirs, 8 dropped the parked rests, the residents and the farms' centres, which the game works out where it reads them, and moved the farms and the lamps into the tiles that hold them, 9 named the lanes' counts and the parked flags' bits by lane class, not by model, 10 stored each tree of a tile as its offset from its guess, [A tile](#a-tile), 11 gave each tree its height and crown from the canopy where its scale was, [section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts), 12 added the van's lane class, its lanes and its level bit, 13 added the tractor's lane class and its lanes (it parks nowhere, so it has no level bit), 14 added the bus's lane class, its lanes and the bus stops (it parks nowhere either), 15 gave each building its type and what goes with it in place of its kind, style, ruin flag and tint). `readWholeMap` in `src/tools/map-file.ts` also reads the version before, and no older one (a format change writes the reader of the version it replaces and drops the one before it, [Map standards](standards/map.md)): a version-14 file, global or tile, is read as today's with each building's type from its old style and kind and no sign, shared walls, front or annex link (`decodeUpgraded` in `src/tools/map-upgrade.ts`), so `pnpm map-diff` compares a build from before version 15 with one of today. A global file without the play area's `outline` makes the game throw, saying to run `pnpm maps` (`src/sim/map/global.ts`, `stale-map.test.ts`): it reads the outline everywhere and the Carabinieri's `spawns.police` |
| `name`, `hash` | the map's file name (`monzone`, `cesena`: its tiles are in the directory of that name) and the build hash |
| `origin`, `mPerDeg` | projection origin (lat, lon) and metres per degree |
| `bounds` | the built terrain's box `minX`, `minY`, `maxX`, `maxY` (m): the box round every part's rectangles, which the heightmap spans |
| `outline` | the play area's outline (`src/tools/play-area.ts`): flat rings on 0.1 m, outer counter-clockwise, holes clockwise (the play area left of every edge), each from its lowest (y, x) vertex; `insideRings` and `ringsDistance` (`src/sim/map/outline.ts`) test points against it, `insideRings` on the edges of the horizontal bands near the point (one band a vertex: the point's band for the even-odd test, and the bands within its margin and a metre for the edges it may lie on), which answers as a walk over every edge does: the build tests every cell of the walls and the terrain's sources against it. A ring's bands are made on its first test, so a ring must not change once tested. Lunigiana's is one ring, Cesena's one ring, `bounds` itself. The game tests a point against the play area with it (`inPlay` and `outlineDistance` in `src/sim/map/index.ts`: teleports, bolts, herds, tunnel portals), the minimap clips to it, and the build's overview is transparent outside it; `bounds` is only the heightmap's extent |
| `heightmap` | the terrain lattice: `cell` (4 m), `cols`, `rows`, `x0`, `y0`, and `ax`, `ay`, the region's anchor (`region.ts`), only where it is not (x0, y0); its nodes are the tiles'. The lookups (`heightAt`, `terrainZ`, `coverAt`) and the land cover's raster (`coverBlocks`: its scanline and its cells near a wall or a road) measure a point's cell from the anchor (`anchorOf` in `src/sim/map/kinds.ts`), so a point keeps its height and its cover to the bit, and the bake its tables, when a part grows the box west or south and brings no data near the point ([Adding a part](map-parts.md#adding-a-part)); Lunigiana's names lucido's corner, `ax` −2900, `ay` −6100, its box's corner lying at x −11500 since Fosdinovo (x −5300 with Fivizzano), and Cesena's anchor is its corner, so its file names none |
| `tiles` | `{ i, j, zmin, zmax }` per tile, south to north then west to east: its lowest and highest node, decimetres |
| `place` | `floor` and `downslope`, the sky's place ([weather.md](weather.md)), fitted at build time over every node the listed tiles hold (`listedNodes` in `grid-tiles.ts`: an L's notch has none) |
| `coarse` | `cell` (64 m), `cols`, `rows`, `x0`, `y0` on the origin's multiples over the bounds; the nodes' heights and the cover there are its two packed sections, as the tiles' lookups read them (in an unlisted tile, the nearest listed node and cell). For hosts reading far from the player, never the sim |
| `roads` | each road's attributes (`RoadInfo`), indexed by the graph's edges and the level crossings: `id`, `cls`, `name?`, `ref?`, `w`, `surface`, `oneway?`, `ramp?` (a motorway's or trunk road's slip road), `bridge?`, `tunnel?`, `passage?` (a tunnel through a building, OSM's `tunnel=building_passage`), `layer?`, `maxheight?` (an underpass's OSM clear height, m), `verge?` (where people walk, m from the centreline on either side, on the three roads pulled in off the railway; else w/2 + 0.8 m, 0.3 m on paths, steps and tracks). Its line, `pts` and `z`, is in the tiles ([A tile](#a-tile)) |
| `rail` | `id` (OSM way, negative for a track only the CTR has; not unique: the pieces cut from one way at its switches and the CTR's bridges share it), `kind?` (none on a line; off the lines `loop` or `siding`, from the topology), `bridge?`, `tunnel?`, `pts`, `z` (the bed under the sleepers per vertex, the rail head `RAIL_LIFT` 0.12 m higher, where the rails are drawn; at grade, more than 6 m from a level crossing, the terrain is at most 0.05 m higher and 0.5 m lower, but beside a lower road along the line). Tracks meet only at piece ends; no polyline repeats a vertex |
| `railway` | `lines`: `{ pieces: [{ rail, rev }], maxspeed: [[from s, to s, km/h]], runOuts: [before, after] }`, each a path of running pieces (`rail` indexes `MAP.rail`, walked backwards when `rev`) from terminal (a dead end on the play area's outline) to terminal, consecutive pieces sharing an end vertex, s in m from its first vertex, and `runOuts` its track on beyond the play area past its first terminal and past its last (`RailLine` in `railway.ts`, [section 9](#9-the-railway-railwayts-platformsts-rail-clearts)), each a list of stretches `{ pts, z, bridge?, tunnel? }` (flat x, y and the bed's z, walked away from the terminal, its first vertex the terminal's), empty where no track runs on in the box; `stations`: `{ name, line, s0, s1, side }` (side 1 right of the line's direction, −1 left), by line and s0; `crossings`: `{ road, nodes, x, y, line, s }` (`road` indexes `MAP.roads`, `nodes` the graph's nodes, `line` −1 and `s` −1 where only a loop or siding is crossed); `platforms`: `{ area, walkway?, name?, axis, top }` (`area` indexes the whole map's areas, its rings copied into `derived.platforms`; `axis` the line's centreline along it, `top` per axis vertex in m a.s.l.) |
| `pois` | `id`, `kind` (`key=value` or `area:<kind>`), `name?`, `x`, `y` |
| `busStops` | `x`, `y` of each of OSM's bus stops in the play area, [section 3](#3-features-featurests); the game snaps them to their lanes where it reads them |
| `lifts` | optional, present only where the map has any (Lunigiana's, the Zum Zeri ski area's; Cesena none): the aerialways, `id` (OSM way), `kind` (`LiftKind`), `name?`, `pts` (flat x, y from the start through the pylons to the end) and `stations` (`[start, end]`, false where a building stands by that end), [section 3](#3-features-featurests); a map with none writes the bytes it always did, and a build before it reads as having none |
| `districts` | `name`, `x`, `y`, `r` |
| `graph` | how many values each of `xy`, `edges`, `traffic` and `walk` holds; the node coordinates (flat x, y), the edges (flat `a, b, roadIndex` triples) and the traffic and walk edge indices are sections (below) |
| `walls` | `reach` (how far any wall sticks out of its midpoint along either axis, 33 m: the 64 m outline walls), `lattice` (each wall kind's and the trees' broad-phase corner, below) and `counts` (`walk`, `drive`) |
| `vectors` | how the vectors are cut into the tiles: `halo` (32 m, `HALO`: each feature lies whole in every tile it comes that near), `counts` (how many roads, buildings, water pieces, areas and barriers the whole map has, which a feature's index runs up to) and `lattice`, the corners of the broad phases that answer a box query over the tiles in the whole map's order, where the whole map's broad phase put them: the buildings' (the lowest corner of any building's box) and the rivers' sound's (the lowest water vertex) |
| `spawns` | `player`: `{ x, y, angle }`; `parked`: the parked spots, `{ x, y, angle, level, truck? }` decoded, `level` a bit per parkable lane class (`PARKABLE_CLASSES[k]` is bit k, `standsLevel` in `src/sim/map/parked-spots.ts`) whose class model stands within 15° of level there, `truck` where a truck also clears the walls (baked), which sections hold (below), the line holding `{ spots, classes }`: how many spots there are and the parkable lane classes a spot's flags name bit by bit (`PARKABLE_CLASSES` when it was built, so the file does not depend on that list's order; six at most, under the truck's bit); no rest is stored: the game works a car's rest out where it parks it, `restOn`; `carabinieri`: the two spots nearest the station (below) where a Panda and a Carabinieri car both stand level, each `{ spot, rest }` (`spot` indexes `parked`, `rest` the settled `[z, pitch, roll]`), baked because their cars are placed at setup, 1.8 km from the start on Cesena, with the station's ground not in memory (`bakeCarabinieri` in `src/sim/parking.ts`, the pick `pickCarabinieri` in `src/sim/map/parked-spots.ts`); `police?`: `{ x, y }`, the Carabinieri station the build chose (Lunigiana's POI 14183344901, Cesena's 806564311) |
| `lanes` | baked: per lane class (`LANE_CLASSES` in `src/sim/vehicles.ts`, fitted to its class model, [ADR 0007](adr/0007-lanes-per-lane-class.md); the model's `inset` is applied in the fit, where its body clears the walls at the inset side, so the side a model drives is one the walls were checked at), each traffic edge's lane offset travelled b → a then a → b (`graph.traffic` order), −1 where the class may not drive it; a model reads its class's (`VEHICLES[model].laneClass`); the line holds `table`, every distinct offset ascending (the lane fit's float noise such as 2.0500000000000003 among them, kept to the bit), and `counts`, each class's lanes in the order the decoded map lists the classes; the lanes themselves are a section of indices into the table, which the game keeps as they are: a `Uint8Array` per class, a `Uint16Array` past 256 offsets (`LaneTable`, `offsetAt` in `src/sim/map/lane-table.ts`) |
| `derived` | what the build works out from the vectors for the readers far from the player, where the tiles holding them need not be in memory (`Derived` in `index.ts`): copies of what the railway points at, `crossings` (per level crossing, its road's line, which the trains and the crossings read anywhere), `platforms` (per platform, its area's rings, for the trains' look-out) and `stations` (per station, the first station building of its name, or null: its canopy's wall); and tables the game's own code bakes, `bells` (`{ id, x, y, z, h }`, the tallest church or tower of every district that has one, heard all over the map), and `mouths` (every road tunnel's mouth, by road and its first end first: `{ road, x, y, z, angle }` where its portal stands, and either `crown`, `throat` and `back` (how far it stands back into the tunnel from the road's end, m) for its portal, `head: true`, `throat` and `back` (0) for an underpass's head wall, or `open: true` at the road's end, [section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)) |

The global file's sections follow its line in file order (each coded as a tile's are, [A
tile](#a-tile)):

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

Version 8 took what the game can work out where it reads it off the file ([ADR
0009](adr/0009-per-place-tables-worked-out-or-in-the-tiles.md), issue #188): the parked rests, the
walk edges' residents and the farms' centres, more than half of the global file gzipped, and put the
farms and the lamps into the tiles that hold them, where the trees lie (a farm costs 5 B and a lamp
45 B in a tile before gzip), each tile still under the 0.7 MB a tile may weigh. The global file
still grows with each part, by the graph, the roads' attributes, the spots and the POIs. Every value
decoded from the version-8 build equals the version-7 build's, the version-7 build read as one of
version 8 (`decodeUpgraded`), its Carabinieri's cars picked again and each farm and lamp placed
again, and a seeded game's saves hash as before.

Version 9 named the lanes and the parked spots' level bits by lane class ([ADR
0007](adr/0007-lanes-per-lane-class.md), issue #170), so a later model no larger than its class
reads that class's tables with no rebake. Its four models were four classes, each fitted to its
own model as before, so its sections were version 8's byte for byte: only the line's keys moved
(`lanes.counts`' `carabinieri` is `giulia`, `spawns.parked.models` is `classes`). Version 10 changed
only the tiles' trees section: every tree of the version-10 build is the version-9 build's, in the
same order. Version 11 gave each tree its height and crown from the canopy in the third value
where its scale was (issue #145), and laid the trees out as four runs, each tree's height from the
tree's before and a lattice tree's crown from its guess ([A tile](#a-tile)): the trees stand where
they stood, with their ids, and only their sizes move. Version 12 added the van's lane class (issue #172): its lanes and its level bit, which
the line names, so `pnpm map-diff` against the version-11 build (read as one of version 12 without
them) counts only the van's lanes as added, one per traffic edge, and each spot where the van
stands level as moved, its bit the only change, the Carabinieri's two spots with them; every other
value is version 11's.
Version 13 added the tractor's lane class (issue #173): its lanes, which the line names, so `pnpm
map-diff` against the version-12 build (read as one of version 13 without them) counts only the
tractor's lanes as added, one per traffic edge; the tractor never parks, so no spot moves, and
every other value is version 12's. The farm edges it works by are in no file: the game works them out where it reads them
([ADR 0009](adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)).
Version 14 added the bus's lane class (issue #174): its lanes, which the line names, and the bus
stops, a field of the line, so `pnpm map-diff` against the version-13 build (read as one of version
14 without them) counts only the bus's lanes as added, one per traffic edge, and every stop as
added; the bus never parks, so no spot moves, and every other value is version 13's. Which lane a
stop serves and where along it is in no file: the game works it out where it reads it.

Version 15 gave each building its type, sign, disuse, shared walls, front and annex link in place of
its kind, facade style, ruin flag and tint (issue #159, [section
13](#13-building-types-building-evidencets-building-typests)), so `pnpm map-diff` against the
version-14 build reads the type off the old style and kind (stone a `borgo` house, plaster a
`villetta`) and counts nearly every building as changed; the farms, read off the types, and the wall
lanterns move with them, and every other value is version 14's.

The baked tables are what the game would otherwise work out at load from the dense layers and the
vectors, which it now holds only near the player. Each is computed by the game's own code at build
time (one entry each in the registry of `src/tools/bake-landings.ts` and `src/tools/bake.ts`,
[Pipeline](#pipeline)): the lanes by `bakeLanes` (`src/sim/lanes.ts`), the parked spots' level bits
and truck bit by `bakeParked` and the Carabinieri's cars by `bakeCarabinieri`
(`src/sim/parking.ts`), the water's floor by `bedOf` (`src/sim/water/channel.ts`; it is kept on each
water piece in the tiles), the farms by `bakeFarms` (`src/sim/population/farms.ts`; each in the tile
that holds its building's centre), the lamps by `bakeLamps` (`src/render/sky/lamps.ts`; each in the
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

A feature lies whole in every tile it comes near, so a tile's vectors repeat their neighbours', the
areas most: the box of one forest can reach half of the tiles, and its rings with it.

### A tile

A tile's JSON line (`TileJson` in `src/sim/map/format/tile-file.ts`) is `{ version, hash, i, j,
walls, trees, farms, lamps, coordinates, vectors }`: the counts of its walk, shore and drive walls,
of its trees, farms and lamps and of the integers its coordinates section holds, and the vectors
round it (`TileVectors`, below), each xy array (a road's, a river's or a barrier's `pts`, a
building's `outer` and each of its `holes`, each of an area's `rings`) replaced by its vertex count,
its coordinates in the first section. Each layer of the vectors is `{ ids, items }`: each feature's
index in the whole map's list, ascending, and the feature, whole:

| Layer | Each feature |
|---|---|
| `roads` | the road's line (`RoadLine`): `pts` and `z` (surface elevation per vertex); its attributes are `MAP.roads[id]` |
| `buildings` | `id` (OSM id, or negative for a survey's: `survey-ids.ts`, [section 3](#3-features-featurests)), `type` (one of `BUILDING_TYPES`, `src/sim/map/building-types.ts`), `name?`, `sign?` (one of `SIGNS`), `disused?`, `shared?` (the edges of `outer` another building stands against, edge k from vertex k to the next), `front?` (the edge its door is on), `annexOf?` (the id of the house it is part of), `h` (wall height above `z0`), `z0` (lowest ground under the footprint: the grid at its rings' vertices, as it stood before the paths' approaches, [section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)), `outer`, `holes?` |
| `water` | `id`, `kind` (`river` or `stream`), `name?`, `w` (the water's width), `bed` (the gravel bed's half-width), `depth` (the bed is carved `depth`/2 under `z`), `pts`, `z` (the built water surface per vertex), `area` (the catchment upstream of each vertex, km²), `span?` (the flow width per vertex, m, where a river polygon draws the water wider than `w`: [section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts); none when no vertex is wider), `floor` (baked: the bed under the centreline per vertex, m a.s.l.) |
| `areas` | `kind` (one of `AREA_KINDS`), `name?`, `rings` (outer first, then holes), a water area's still `level?` (m) or its river's `waters?` (indices into the whole map's water; [section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)), whose pieces lie in every tile the area does; the platforms (`platform`) and walkways (`paved`) are the whole map's last |
| `barriers` | `kind` (`wall`, `guard_rail`, `cliff`), `pts` |

Its sections follow the newline in file order:

| Section | Integers | Bytes | Stride |
|---|---|---|---|
| coordinates | every xy array of the vectors, layer by layer (roads, buildings, water, areas, barriers), feature by feature, a building's outer ring before its holes: each vertex (x, y) in decimetres from a point 100 m south-west of the tile's corner | 4 | 2: the previous x or y |
| heightmap | 501 × 501 nodes, decimetres (int16), each row delta-coded from its first node | 2 | 501: the node to the south |
| walk, shore, drive walls | (ax, ay, bx, by) decimetres from the same point (the outline walls stick out of their tile) | 2 | 2: the previous x or y |
| walk, shore, drive wall ids | each wall's index in the whole map's list of its kind | 4 | 1 |
| trees | four runs of a value per tree (below): its x and its y offsets from its guess, whole metres (trees stand on whole metres); its height less the tree's before; its crown's offset from its guess (dm each). `placeTrees` decodes them to each tree's x, y and size (height × 128 + crown, dm: `treeSize`) | 4 | none |
| tree ids | each tree's id (its cell's number, [Trees](#12-trees-spawns-districts-treests-spawnsts-districtsts); its look's seed), ascending | 4 | 1 |
| cover | 500 × 500 cells, the land-cover index | 1 | 500: the cell to the south |
| walk, drive wall levels | each wall's level (a bridge's parapet's, its deck's top; a bore wall's, its tunnel's floor; a wall under a deck's, the ground's there: [section 10](#10-collision-walls-wallsts-parapetsts-bore-wallsts-deck-wallsts)), decimetres a.s.l., or −32768 (`NO_LEVEL`) for a wall that stands at every level | 4 | 1 |
| farm buildings | each farm's building, its index in the whole map's list of buildings (ascending, and with it the farm's index in the whole map's list) | 4 | 1 |
| farm flags | per farm, 1 where it is rural, 2 where pigs are kept by it | 1 | none |
| lamp ids | each lamp's index in the whole map's list of lamps, ascending | 4 | 1 |
| lamp kinds | per lamp, 0 for `wall`, 1 for `pole` | 1 | none |
| lamps | every lamp's x, then every one's y, z, nx and ny (m, m a.s.l.), as int32 words | 4 | none |

The coordinates come first (format version 7 moved them off the line), so a reader of the vectors
alone decodes the line and that one section (`decodeTileVectors`, through `decodeHead` in
`sections.ts`; the full map's detail reads a tile so, [architecture.md](architecture.md)), and
`relineTile`, with which the build gives each tile its vectors once the cut has packed its dense
layers, writes the line and the coordinates again and keeps the sections after them; stamping the
build hash rewrites the line alone. Every vector coordinate the build writes is a whole number of
decimetres (`pts`, rings and the water's alike), so each decodes as the double JSON gave, and the
build throws on one that is not. They take 4 bytes, from the same point as the walls: a feature lies
whole in every tile it comes near, so a forest's rings reach kilometres past it. The lamps' numbers
are doubles that are no whole number of a unit (a farm is its building's index, an int32, and a
flags byte), so they travel as their two int32 words (`toWords`, `fromWords` in `baked-tables.ts`),
big-endian, every value's high word and then every value's low word, so like bytes sit together,
with no stride, which would overflow across a change of sign; −0 is written as 0, as JSON wrote it.
As text the coordinates were most of each line, and Sarzana's densest tile, −7_−3 in the old town,
would have broken the 0.7 MB scale check (issue #20).

The trees travel as their offsets from their guesses (format version 10, issue #198;
`src/sim/map/format/tree-guess.ts`): a tree's guess is the place its id alone gives, as the
scatter numbers and places trees ([section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)):
a lattice cell's or an olive cell's jittered point, or a 4 m cell's south-west pixel's centre.
Guesses count from 0, not from the region's anchor, which no tile holds, so every lattice tree and
olive stores the anchor's x and y, the same two numbers through the region, which gzip to almost
nothing; a tree in a 4 m cell stores its pixel. A lattice tree's crown has a guess too (format
version 11, issue #145): half the way to the nearest of the eight lattice points round its own,
`CROWN_RADII` least to most, which is its crown in a closed wood, since the scatter caps a crown at
half the way to the nearest tree. A tree's height has no guess, the canopy gives it, so each tree
stores its height less the tree's before, which a wood's even canopy keeps small. The x's, the y's,
the heights and the crowns are each a run of their own, so gzip meets each run's repeats in a row.
Any tree decodes exactly wherever it stands: the guess only makes its numbers small. Stored as
themselves, each from the tree before, the trees gzipped to as much as a tile's
heightmap, and the canopy's trees (issue #143) took the bytes before the first frame past the
5.0 MB they were then held to ([Start-up budgets](architecture.md#start-up-budgets)). The guess is the format's own copy of
the scatter's rule: a change to it changes what every tile decodes to, so it is a format change,
while a change to the scatter only makes its trees' offsets larger, which `tree-guess.test.ts`
fails on the start tiles.

The farms and the lamps come last (format version 8), the only sections the bakes complete: the cut
packs the dense layers first, with none, and `relineTile` appends them once the bakes have run,
beside the vectors it sets. The levels come before them (format version 5 added them). Most walls
have none, so each tile's level sections are runs of one value and gzip to little ([section
10](#walls-under-the-decks)).

Each section holds n integers as the zigzag-coded difference (0, −1, 1, −2... stored as 0, 1, 2,
3...) from the value `stride` places back, split into byte planes: the low byte of every value, then
the next byte of every value. Neighbours differ little and like bytes sit together, which is what
gzip compresses best. One layout per kind of file lists its sections in file order, each with its
width, stride, count (read from the line) and transform both ways, and both directions walk it
(`src/sim/map/format/`: `sections.ts`, `global-file.ts`, `tile-file.ts`, and `baked-tables.ts`,
which gives the parked spots', the farms' and the lamps' fields their places in the files'
sections), so the encoder and the decoder cannot disagree on where a section lies. `encodeMap` and
`encodeTile` encode (the build throws if a value does not fit, or if two sections that share a
count, a wall's segment and its id, disagree on it), `decodeMap` and `decodeTile` decode (they throw
on a file that goes on past its sections, and every decoder, `decodeTileVectors` too, on one cut
short of the sections it reads, rather than read the bytes past its end as 0). The tables here and
the layouts are the two places a section's facts are written: a change to one is a change to the
other. Decoding is exact: the same numbers a one-decimal JSON array would give.

What goes in which tile:

- **Terrain**: node (c, r) of tile (i, j) is the lattice's node (500i + c − x0/4, 500j + r − y0/4),
  clamped to the lattice, so a tile's border rows and columns are its neighbours' too, and past the
  bounds a tile repeats the edge. The lookups keep the lattice's arithmetic and only read the node from
  its tile, so `heightAt`, `terrainZ` and `groundZ` give the same doubles as the whole heightmap did.
- **Walls**: each segment lives in the tile of its midpoint, clamped to the box of the listed tiles
  (Cesena's outline walls lie on a seam), or, where that tile is not listed, in the listed tile round
  it nearest the midpoint. A tile's walls keep the whole map's order and carry their index in it,
  and its walk and drive walls their level.
- **Trees**: each in the tile of its point, the same way (the scatter already made it there), with
  its id.
- **Cover**: the 500 × 500 cells of the whole map's raster that fall in the tile (`coverBlocks` in
  `src/sim/map/raster.ts`, rasterised at build time for the tile's cells alone, the same cells a
  raster of the whole map gives there); cells past the bounds are 0 and never read.
- **Farms** (`TileData.farms`): each in the tile that holds its building's centre (`buildingCentre`:
  the mean of its outer ring's vertices), which also holds the building (a tile holds every building
  whose box comes within `HALO` of its square), the same way as the trees: in an unlisted tile, in
  the listed tile round it nearest the centre. A farm's order key is its building's index, which
  ascends with the farm's index in the whole map's list, so the tiles carry no farm id of their own,
  and the centre is not stored: `farmsNear` works it out from the building when the tile's farms are
  first read.
- **Lamps** (`TileData.lamps`): each in the tile that holds its point, as the trees lie, with its
  index in the whole map's list of lamps, which the pieces' draw order and the night lights' pool
  keep.
- **Vectors**: every road's line, river, barrier, building and area with a segment's box (a
  building's or an area's outer ring's box) within `HALO` (32 m, `src/sim/map/kinds.ts`) of the
  tile's square, whole, with its index in the whole map's list, in that order (`TileVectors` in
  `src/sim/map/format/tile-file.ts`, cut by `tile-vectors.ts`). All features extend by `HALO`,
  except water segments, which extend by the greatest of `HALO`, their bed reach and half their
  water width, so tile lookups can find the full reach. The tile indices are clamped to the box of
  the listed tiles, so an edge tile holds what lies past the bounds by it too, and a feature
  near an unlisted tile goes to all the listed tiles round it (`tilesRound`). A feature thus lies in
  every tile it comes near: most roads and buildings lie in one tile, a building by a tile corner in
  4, a big forest area in dozens, and a water piece of a river polygon's in every tile the polygon
  lies in. The halo is more
  than any carriageway, walkers' verge or river bed reaches off its line (13 m, the Aulella's bed;
  the build throws past it), so a lookup at a point reads the point's tile alone (`placeAt` in
  `src/sim/map/tiles.ts`), and more than the minimap's margin round a tile (23.3 m), so a tile's
  canvas paints from that tile alone.

`wallsNear` and `treesIn` answer exactly as the one broad phase over the whole map did, the same
items in the same order: each kind keeps its 16 m lattice (`walls.lattice`: the lowest corner of any
of its walls; the trees', 1 m north-east of the region's tree anchor, fixed so that a query's trunks
keep their order as parts are added, `treeCorner` in `src/tools/trees.ts`), each tile grids its
items on that lattice, and a query walks the cells the box touches south to north, west to east,
taking each cell's items in the whole map's order (by id) across the tiles that hold some
(`src/sim/map/lattice.ts`). It reads every tile those cells reach, `walls.reach` further for
walls. The order matters: the physics pushes out of walls one by one and keeps the first of
equal-time hits, so another order would move collisions at corners (map.map-test.ts drives a car
from the road into building −284056254855693, 23D28's `AED` record 141, at (28.7, 1145.7), 29 m east
of the x = 0 seam: with 3 of 5 wall orders tried it got inside). The buildings' broad phase answers
the same way, on 64 m cells of the buildings' lattice (`vectors.lattice.buildings`, the lowest
corner of any building's box): each tile grids its buildings on it when first queried, and a query
hands each building once, though the tiles round a seam all hold it, in the whole map's order (by
index).

Profiled roads and rail carry extra points where the elevation bends between OSM vertices (dips
under the rail, crests). Graph edges run a → b in the OSM way direction, so a `oneway` road may
only be driven from a to b. Game code reads the map through `src/sim/map/index.ts`: `MAP`,
`graph`, `heightAt`, `wallsNear`, `treesIn` (which hands each tree's position, size and id),
`districtAt` and `roadClassOf`. It reads the vectors through
`src/sim/map/vectors.ts` and `tiles.ts`, every answer the whole map's whatever is in memory:

- `buildingsIn(minX, minY, maxX, maxY, visit)`, the broad phase the sim and the hosts share, calls
  `visit(index, building, box)` with every building whose outer ring's box may overlap the query
  box, in the whole map's order, reading every tile its cells reach;
- `placeAt(x, y)` gives the vectors a lookup at a point reads: its tile's (in an unlisted tile, the
  listed tiles round it, merged), which hold every feature within `HALO` of the point;
- `roadLineAt(road, x, y)` and `buildingAt(i, x, y)` read one road's line or one building, by its
  index, where a lookup at the point reads: undefined, or a throw for a building, where it lies
  farther than `HALO` from the point's tile, so a point within `HALO` of it always finds it (a
  farm's building is read at its baked centre).

Three are for the hosts alone, since what they give depends on the tiles in memory:
`buildingsInMemory` visits the buildings of the tiles in memory, in no set order, and passes over
the rest without reading them (a far sound path's occlusion, the dogs' barking); `tileVectors(key)`
hands a tile's vectors to the renderer as the tile comes in; and `residentTile(key)` gives a tile
only while it is in memory, never reading it (the minimap paints a tile's canvas from it). The
ground lookups in `src/sim/map/ground.ts`
(`groundZ`, `footZ`, `deckNear`, `drawnZ`, `atGrade`, `roadLevel`) read the road lines in 16 m
buckets on the origin (`src/sim/map/buckets.ts`), each bucket from the place holding its centre;
`surfaceAt` (`surface.ts`) and the rivers' reaches (`src/sim/water/rivers.ts`) read theirs in 32 m
buckets at the point's place. A place's buckets are built on its first use and dropped with its
tile, and list the same items in the same order as one set over the whole map, so the answers are
the whole map's to the bit. `roadLevel(road, x, y)` takes the road's index and answers within
`HALO` of it, undefined farther off, where nothing stands on it. `platformTop` in
`src/sim/map/ground.ts` gives a platform's top at a point (its axis's nearest point) from the global
file (`railway.platforms` and `derived.platforms`), so it reads no tile, and `groundZ` stands
people on it (or on the terrain, where that is higher).
`inPlay(x, y, margin)` and `outlineDistance` test a point against the play area (`MAP.outline`,
through `src/sim/map/outline.ts`, which the build shares): the teleport (`SetPlayer`), the bolts,
the herds and the tunnels' mouths (one 0.5 m off the outline is an open end, not a portal) read it.
`coverAt` (`src/sim/map/cover.ts`) reads the land cover from the tiles, and `coarseHeightAt` and
`coarseCoverAt` (`src/sim/map/coarse.ts`) read the coarse grid. A lookup in a listed tile that is not
in memory throws "map tile i_j not loaded" in the browser; the host makes sure that never happens
(architecture.md). The game never reads the files itself.

### The overview

The overview is the full map's picture of the whole play area, painted once by the build, so the
full map (M, `src/hud/worldmap.ts`) needs no tile's vectors until it is zoomed in: it downloads
`<name>/overview.png` the first time it opens and draws it scaled over the map's bounds, smoothed,
with its frame, labels, north arrow, scale bar and the player's marker still painted live
([architecture.md](architecture.md)). `src/tools/overview.ts` paints it after the files
([Pipeline](#pipeline)) from the built map's areas, water, rail, roads and buildings, in the full
map's look (`paintLayers` in `src/render/map-style.ts`, which the minimap's canvases paint through
too: grass over the play area, clipped to it, then the areas, the water in one opaque colour, the
rail, the roads by class, narrowest first and at least `OVERVIEW_MIN` px wide, and the buildings).

- **Size**: 4096 px on its long side (`OVERVIEW_SIDE`), or fewer where that would pass 16 MP,
  under Safari's 16.7 MP canvas limit; whole pixels across and down, so the bounds span it exactly.
  The px/m falls as a part grows the box.
- **Look**: `OVERVIEW_RATIO` is 5, so its lines are as wide as on a map 4096 / 5 ≈ 820 px on its
  long side, between a 1280 × 720 window's map (600 px on its long side, north to south again with
  the Cisa's part; 694 px east to west from Fosdinovo's part to Pontremoli's) and a 1920 × 1080
  window's (960 px; 1,111 px). Shown on those, they come out 0.73 and 1.17 times as wide as the full
  map painted them live before #63: one picture cannot
  keep a line's width in screen pixels on
  every window, and 820 px keeps it nearest the old on the common ones. Zoomed in, its lines would
  grow with the map (a road about 40 m wide), so the full map paints the tiles' own vectors over it
  there
  ([architecture.md](architecture.md)).
- **Determinism**: `src/tools/paint-raster.ts` paints with + − × ÷, sqrt, floor, ceil, round, min
  and max alone, antialiased (a fill over 4 sub-scanlines a row, each covered exactly across; a
  stroke by how far inside its edge a pixel's centre lies), so every machine paints the same
  pixels, and two builds here wrote the same bytes. `src/tools/png.ts` writes them as RGBA, each
  row under whichever of PNG's five filters leaves the least sum of its bytes taken as signed
  (libpng's heuristic), deflated at level 9: another zlib may compress the same image data to other
  bytes, so CI hashes the image data inflated ([Pinned inputs and CI](#pinned-inputs-and-ci)).
- **Transparency**: outside the play area the picture is transparent, so an L's notch shows the
  full map's own background, as the minimap's clip does: on the L test region the notch's 2048 ×
  2133 px are, and the row of 2048 px its south edge crosses is partly, and on Lunigiana all the
  box's land the play area leaves out ([section
  2](#2-projection-and-play-area-geometryts-play-areats)). Cesena's play area is its bounds, so
  every pixel of its overview is opaque.

#### The small overview

The small overview is the overview at half its size each way in 64 colours, a tenth of its bytes,
which the full map shows first ([architecture.md](architecture.md)). It is no file of a built map:
a Vite plugin (`src/tools/vite-overview.ts`) makes it from `overview.png` with
`src/tools/overview-small.ts`, 4 to 6 s of a page build for the two maps, and the dev server when it
is asked for. So neither file is a map input, and a change to them rebuilds no map. In a checkout
with no maps the page still builds, with a warning that names the missing overview. Each pixel is
the mean of the 2 × 2 it stands for, clear where they are mostly clear, in a palette cut from the
picture's own colours (median cut).

Its size was chosen by how far a map drawn from it lies from one drawn from the overview, as PSNR
over the opaque pixels, both drawn on a canvas as the full map draws them (headless Chrome 159,
2026-12-25; Lunigiana's; a map 600 px tall is a 1280 × 720 window's, 960 px a 1920 × 1080 one's,
810 px an 844 × 390 phone's at 3 device pixels a px):

| Size, px | Colours | Bytes | 600 px | 810 px | 960 px | 1320 px | 2040 px |
|---|---|---|---|---|---|---|---|
| 961 × 1024 | 64 | 277 kB | 34.5 dB | 32.5 dB | 31.5 dB | 28.0 dB | 25.1 dB |
| 961 × 1024 | 255 | 366 kB | 35.0 dB | 32.9 dB | 31.9 dB | 28.2 dB | 25.3 dB |
| 1281 × 1366 | 64 | 439 kB | 33.6 dB | 33.0 dB | 32.2 dB | 30.3 dB | 27.6 dB |
| 1921 × 2048 | 32 | 677 kB | 44.0 dB | 42.7 dB | 41.8 dB | 39.5 dB | 33.8 dB |
| **1921 × 2048** | **64** | **777 kB** | **48.4 dB** | **47.0 dB** | **45.9 dB** | **43.4 dB** | **34.8 dB** |
| 1921 × 2048 | 128 | 875 kB | 50.8 dB | 49.6 dB | 48.7 dB | 46.3 dB | 35.2 dB |
| 1921 × 2048 | all, RGBA | 3,327 kB | 55.6 dB | 55.6 dB | 55.6 dB | 55.6 dB | 35.6 dB |

In all its colours the halved picture draws nearly as the overview does up to 1320 px (55.6 dB at
each size), so up to there only the palette tells them apart; the smaller ones are softer at every
size but a few hundred px. With 64 colours at
most 0.1% of the pixels are more than 16 of 255 off up to 1320 px, against 2.5% to 18.7% for the
277 kB one. Cesena's is 885 kB and 45 to 50 dB over the same sizes.

## Checks and tools

The checks over the whole built map are map checks: `*.map-test.ts` files, which `pnpm test:map`
runs and `pnpm check` and CI run after `pnpm test`. `pnpm test` keeps only checks that read the
tiles and features round named spots, mostly Monzone station, so what it checks does not grow with
the map ([architecture.md](architecture.md#checks)). Run `pnpm test:map` after every `pnpm map`.

`src/sim/map/__tests__/seams.map-test.ts` checks that the A15's two carriageways, the SS62 and the
Pontremolese's running track each run unbroken from where they leave the Cisa's play area, the
A15's two Valico bores at (−15786.5, 34330.5) and (−15755.2, 34316.5), the SS62 at (−15981.9,
34510.6) (way 71594182) and the rail's two Borgallo tracks at (−25617.6, 32106.9) and (−25612.5,
32107.8), each on the outline, to south of the overlap with Aulla's part (y 11900), across it (y
13000), Bagnone's seam (x −13500) and the part's own seam (y 26000) (issues #24's and #25's
acceptance): the pieces joined where they share a vertex (the SS62's by its roundabouts, primary
pieces with no ref) make one chain that holds the ends, reaches south of y 11900 and crosses y
26000, 13000, 11900 and x −13500, and no other chain of the line's own has a vertex north of y
11900; each crosses the seams, found by geometry. At the Cisa the A15 has the works' contraflow:
two `motorway_link` ways (1306211675 and 1306211673), the carriageway between them mapped as a
closed `service` way (91436225, `access=no`) and 7 two-way motorway pieces (91436259, 91436943,
122617264 and the Diramazione's 72603680, 157169363, 237655814 and 608037494), and the Parma
carriageway's 3 pieces north of the crossover share their vertices with the link, so the A15's
pool adds the slip roads that start and end on A15 pieces (the two crossovers) as links, and the
two carriageways join into one chain at them; a directed-reach check drives each carriageway
from its Valico bore to south of y 11900 and east of x −13500 over the oneway pieces, and the set
of two-way A15 pieces is pinned. Without the crossovers the test fails, as the pool before them
did (it took only A15-ref motorway pieces, which y 26000, an interior seam now, no longer
bounds).

`src/sim/map/__tests__/map.map-test.ts` (its profiles checks in `profiles.map-test.ts`) checks the
built map, read whole (`wholeMap` in `src/tools/map-file.ts` joins its tiles back into one
heightmap, wall list, tree list, land cover and list of each layer of vectors, every feature once,
in the whole map's order, each road its attributes and its line), as `rail.map-test.ts`,
`railway.map-test.ts` and `clearance.map-test.ts` read it: heightmap coverage (every listed node
above −70 m, the floor set by the −71.8 m junk Emilia-Romagna's DTM gives outside its region, and at
most 2165 m, Monte Cimone, the northern Apennines' top, in whole decimetres; bounds no part's ground
reaches, so a new part moves neither: the lowest nodes are the sea floor off Lerici in the coast's
tiles, −16.0 m at (−15248, −15000), and the Gulf of La Spezia's in Sarzana's box, beyond its play
area, −11.0 m at (−22856, −8500)), spawns clear of walls and off traffic lanes (a spot's walls read
on its ground's level, as the build's clearance and the game's bodies meet them: Aulla's spot by Via
Chiosi (−13593.1, 4595.9) lies under the A15's twin viaducts 136414829 and 311245878, between their
parapets at 98.2 and 99.6 m, over its ground at 86.8 m; and a car's corners at least the lane's half
width less 0.15 m off a lane, as the spot and the graph's nodes are each written to 0.1 m: Aulla's
spots by Via Osca 243561892 and road 697041771 read 0.06 m in), with parking in the district each
village the map was widened for stands in, the disc at its point compared by object, as Aulla's
Bardine and Fivizzano's share the name: with Aulla's 20 spots dropped, the old check by name still
passed on Fivizzano's 5; the villages: Equi Terme, Gragnola, Colognola, Campiglione, Viano, Vinca,
Ugliancaldo and Tenerano, and the 15 of Fivizzano's part: Fivizzano, Casola in Lunigiana, Gassano,
Soliera, Moncigoli, Mommio, Pugliano, Pieve San Lorenzo, Vigneta, Castiglioncello, Signano, Turano,
Antognano, Pieve San Paolo and Verrucola, Fosdinovo's 35: the issue's ten, Fosdinovo, Caniparola,
Tendola, Ponzanello, San Terenzo Monti, Ceserano, Bardine, Marciaso, Pulica and Gignago, with Colla,
Castelpoggio and 23 more hamlets the traffic graph reaches, each on its OSM place node, Ponzanello's
on its own and not its castle's, where the issue put it, 237 m off and 124 m from any traffic;
Canepari and Lorano, 197 and 86 m from traffic, are left out, and so is Fivizzano's Bardine, which
shares Aulla's name; and Aulla's 93: the issue's eleven first, Aulla, Podenzana, Terrarossa,
Barbarasco, Tresana, Lusuolo, Licciana Nardi, Monti, Pontebosio, Bastia and Serricciolo, then every
other village and hamlet in its play area the traffic graph reaches, each on its OSM place node:
Monti's 393.7 m south of the issue's point, its castle, Pontebosio's 56.8 m and Bastia's 21.7 m off
theirs; and Sarzana's 63: the issue's ten first, Sarzana, Santo Stefano di Magra, Ponzano Magra,
Falcinello, Vezzano Inferiore, Vezzano Superiore, Arcola, Romito Magra, Caprigliola and Ceparana,
then every other village and hamlet in its play area the traffic graph reaches, Montebello di Cima,
Bolano's north of y 3900 in Aulla's part, among them, each on its OSM place node: Caprigliola's
166.1 m east-south-east of the issue's point, its walls' node, and Sarzana's and Arcola's in their
pedestrian centres, which the map walks as paths, 106.1 and 87.5 m from traffic (Via
Circonvallazione north of the one, a residential street, 1116520102, west-south-west of the other),
where the check lets them reach 110 and 90 m, 80 m for the rest but Vecchietto and Casa Borsi,
103.0 and 91.2 m from traffic, which reach 105 and 95 m: [Known data
limitations](#known-data-limitations)); and Bagnone's 44: the issue's nine first, Bagnone,
Castiglione del Terziere, Malgrate, Virgoletta, Treschietto, Vico, Corlaga, Gabbiana and Lusana,
then every other village and hamlet in its play area the traffic graph reaches, each on its OSM
place node: Castiglione del Terziere's 46.1 m from the issue's point, its castle, Malgrate's 5.8 m,
Virgoletta's 176.8 m from its castle and Treschietto's 371.3 m from its castle's ruin, and
Castiglione's lanes mapped as paths, its road ending 133.5 m from the node, so the check lets it
reach 140 m; Castello, Groppo, Montale and Valle share a name with another part's hamlet, so each is
keyed with its district's name apart; Salano and Fenale, reached by traffic, are left out: Salano's
lanes are tracks, which hold no kerbside spot, and Fenale's 90 m disc stands between Treschietto's
and Querceta's, whose rims take its spots; Baccana, Bosco, Ripola, Gavazzana, S. Bernardino, Irola
di Sopra, Biglio, Posponte di Lusignana and Vignolo di Lusignana lie 159 m to 3.0 km from any
traffic; and Comano's 22: the issue's nine first, Comano, Crespiano, Camporaghena, Torsana,
Bottignana, Sassalbo, Tavernelle, Taponecco and Varano, each on its OSM place node, 0.2 to 0.5 m
from the issue's point, then every other village and hamlet in its play area the traffic graph
reaches with a kerbside spot, Lagastrello among them; Castello and Montale are keyed with their
district's name apart, as Bagnone's; Crocetta, Capugnano, Cassettana and Cattognana are left out:
[Known data limitations](#known-data-limitations); and Pontremoli's 95: the issue's ten but
Castevoli first, Pontremoli, Villafranca in Lunigiana, Filattiera, Mulazzo, Groppoli, Montereggio,
Arzelato, Caprio and Filetto, then every other village and hamlet in its play area the traffic graph
reaches, each on its OSM place node (Filetto's from Bagnone's extract, 41 m west of the x −13500
seam): Canale, Il Piano, Monti, Pieve and Valle share a name with another part's hamlet, so each is
keyed with "(Pontremoli)" and its district's name apart; Castevoli, which traffic reaches (24 m), is
left out with Il Posticcio, Terceretoli, La Costa, Montale and Percangiola, none of whose discs
holds a spot, and with nine whose nearest traffic lies 104 m to 1.5 km off, among them Rottigliana
di Sotto and Serla: [Known data limitations](#known-data-limitations)), and the coast's 33: the
issue's eleven first, Bocca di Magra, Fiumaretta, Montemarcello, Ameglia, Marinella di Sarzana, Luni
Mare, Castelnuovo Magra, Molicciara, Ortonovo, Nicola and Isola, each on its OSM place node, 0.0 to
0.6 m from the issue's point, then every other village, hamlet, suburb and neighbourhood in its play
area the traffic graph reaches with a kerbside spot, Luni, the comune's town, among them; Isola is
keyed `Isola (Luni)` and Cafaggio's hamlet `Cafaggio (hamlet)`, their district's name apart; Tenuta
di Marinella, 233 m from traffic, is left out ([Known data limitations](#known-data-limitations));
and the Cisa's 36: the issue's nine first (Montelungo, which is OSM's Montelungo Terme, Gravagna San
Rocco, Cavezzana d'Antena, Groppodalosio, Previdè, Guinadi, which is Guinadi San Rocco, Grondola,
Cervara and Bratto), then every other village and hamlet of the 42 OSM place nodes in its play area
that the traffic graph reaches with a kerbside spot, each on its OSM place node; Monti and Groppoli
are keyed "Monti (Cisa)" and "Groppoli (Cisa)", each with its district's name apart; Arbioli,
Lagoscuro, Ceresola, Ravunello, Succisa and La Piagna are left out: [Known data
limitations](#known-data-limitations)), no walls on roads (read on the road's level, `roadLevel`: a
bridge's parapets over one stand on the deck's; a barrier's walls within 0.075 m of its line,
`BARRIER_TOL`, as its walls are its edges cut into pieces of 16 m at most, each end rounded to 0.1
m, up to 0.071 m off it: at 0.05 m a guard rail along the deck of the Ponte "Magra" (1512164527),
opened 1.2 m each side of the track 121716422 under it, read as a terrain wall on the track at
(−19137.7, −213.4)), no drivable road inside a footprint, closed building interiors (a body starts
on the nearest road where it stands clear of the walls: one already in two is pushed out in the
order the broad phase hands them, which a grown region moves), one traffic component reaching the
station, Monzone Alto and each of those villages; `profiles.map-test.ts` holds the checks from here
to no perched water: grades within 1.5× the class limits, plus the 0.1 m elevations' rounding over
the 8 m measured (every class but paths and steps has one; a track shortcut pinned at both ends by
the bends of one quarry road may only be the straight line between them, and so may any road's
stretch between two junctions where the uncarved DTM between them climbs steeper than that itself:
Sercognano's Via Vittorio Emanuele at 29%, the lane down from Posara at 43%, a track at Pieve San
Lorenzo at 37%; any other that climbs past it fails), bridge and underpass clearances (a road bridge
5.4 m or more
over the rail's bed; the rail over a road the road's `maxheight` plus 0.6 m, 4.6 m untagged
(`UNDERPASS`, 4 m), as a sign gives a lower clearance under Sarzana's tracks: Via Ghiarettolo's and
Via Madonna dei Mari's underpasses are signed 2 m, Via Caduti del Lavoro's and Via Penten's 2.9 m,
where a blanket 4.6 m failed them; a drivable road under a road bridge its `maxheight`, 4 m
untagged, plus the 1.5 m deck, less that rounding), no perched water (but a
lake's own, within 1 m of its level, over its carved bed: the stream through the pond 560 m east of
Soliera stands 2.6 m over its bed), and valid names, classes, building types, area kinds and districts (each
of those villages is its own HUD name, Equi Terme's station and spa included, the Fortezza della
Verrucola Verrucola's; Monte Sagro, Pizzo d'Uccello, Cima Belfiore, Monte Tondo and La Pizza, and
Passo dei Carpinelli, Passo di Tea, Passo del Romito and Foce del Cucco name themselves, and so do
Forte Bastia, Monte Grosso and Monte Boscoleto, found by their OSM nodes (five peaks are named Monte
Grosso), as do Bagnone's nine, Monte Sillara and Passo di Badignana among them; the Fortezza di
Sarzanello, inside Sarzana's town disc, names its hill alone, OSM's Fortezza Castracani among it,
and every building it names stands inside its disc, as the Brunella's do; a landmark disc overlaps a
village's at exactly the eight places [section
12](#12-trees-spawns-districts-treests-spawnsts-districtsts) lists; at least 80% of the buildings in
a settlement, those with 10 or more others within 150 m, sheds counted neither way, stand in a
district disc (the share of every building falls under it with the farmhouses and huts); CTR street
names cased like "Via XX Settembre" and "Via Castel dell'Aquila"). It also checks, on Lunigiana,
Cesena and, when built, the L (in CI always), that no two buildings share an id but the pieces of
one footprint: pieces alike in type, name, sign, disuse and annex link, a survey's each parted from the
nearest other piece of its id only across the corridors `clipBuildings` cut out of the footprint
(every point of the gap between them, every 0.25 m, within `corridorHalf` and 0.5 m, `CUT_SLACK`, a
raster cell and the trace's tolerance either side, of a road that clips), an OSM multipolygon's
outer rings any distance apart (Cesena's relations 1083815 and 2026837). A corridor parts the pieces
across its width or, along a footprint's edge, along its length: a fixed 6 m, set when the widest
gap on Lunigiana was 4.11 m (Via San Rocco's 2.4 m corridor along a house by Viano), failed the
A15's toll canopy by Pontremoli (−661966131222167), which its 7 m ramp 1416343424, a motor road's
corridor its whole width, parts 6.98 m wide (issue #24). A far house given another's id, in a
scratch copy, fails it. On the same four maps it checks that no two buildings share one outline (two
comuni's DBT archives of one survey hold the same units, and the map once drew them twice, under
each comune's ids, which the id check could not see) and that no OSM building's centre stands in a
DBT unit (red on the build that kept a zone's cut copy: 849867953 by the Carpinelli road among them;
[section 1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). And it checks that
the Carrara side's buildings come from the CTR 1:2000 of 2009: some building carries the 2009
sheets' id slot (`SOURCES.ctr2009` × 2¹⁶ + section 22D, 197,183), and so does the church whose
outline holds (−441, −4844), the Chiesetta alpina, which OSM's chapel 700633221 drew before.
`readSurveys` skips a source whose folder is missing, so a build on a `data/raw` without the 2009
sheets would keep OSM's buildings there and fail no other check; on #11's first build, whose
buildings are OSM's there, it fails on both counts. And that Fivizzano's walled centre is stone:
every building whose centre lies 5 m and more inside one of its four cores (`STONE_CORES`, traced on
the walls' outline to 5 m) is stone, but its churches (#17's acceptance).

`src/sim/map/__tests__/water.map-test.ts` holds the water's checks over the whole map that
`map.map-test.ts` held before issue #19: the rivers' widths by reach (the Lucido's, and the ways
either side of each threshold of the Aulella's, the Rosaro's, the Mommio's, the Bardine's, the
Bardinello's, whose gorge's pair lies within 2 m of its 267 m, the Osca's and the Penolo's, the
Taverone's and the Magra's, the Parmignola's and the plain's canals' (issue #21: the unnamed canals
135653576 at 4.57 m of ground and 135653584 at 5.13 m, either side of the 5 m that parts a canal's 4
m from a ditch's 2), the Magra's estuary 124–340 m across its polygon, the Taverone's (32 km of
watercourse) and the Rosaro's (1,026 m) above Comano's part's seam, and the Pesciola's head and last
way at 6 m: with the gorge's threshold at 270 m the rebuilt map gave 797860907 6 m, and the check
fails; the sizes come from `water-sizes.ts`), catchments growing downstream with no tributary's
mouth taking the area of the water it joins (a jump that water could not have given, reading less
there, may be a D8 path crossing the last segment: the ditch 812989995 on the plain by Santo Stefano
di Magra gathers 1.47 km² 86 m before its end, where the ditch 896202894 it joins reads 0); the
catchments' areas within the tolerances [section
6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts) lists, each a D8 on the 10 m
DTM or the Autorità di bacino's basin; every stream `OFF_MAP` lists in play and reading its area, at
least what it brings, on the piece that starts within 10 m of its point, or, where no piece starts
there, on the piece whose first sample is nearest it (an entry beyond the outline has none, and
stands alone under its name; the name's largest area let a lost entry pass, and an entry whose water
runs outside the mask, the Torrente Dorgia's, failed it, as does every entry a part grows the grid
past); and none of the three a fill lake's D8 ran a river down before the water beyond the play area
was burned, the side stream 140780331 by Soliera under 1 km², Il Canalaccio under 6 and the Canale
del Torchio under 5); the Vara–Magra confluence monotone, every piece within 3 km of Fornola and
every piece of the Vara falling down its course and meeting the water it joins at its level, none
perched more than 1 m over its bed on the plain (issue #20's acceptance), and on the plain under 15
m the Magra's and the Vara's polygons holding, at every wet point of a 16 m lattice, a waterway's
water from inside the polygon and, more than 1 m over the rivers', only a tributary's that meets
them; and no walk or drive wall a body in a wide river meets (a parapet on its deck's level meets
none: the A15's over the Magra by Caprigliola, at 69.8 m, passes 0.005 m from a vertex of the river
at 41.5 m) and shore walls by it, read by the outline of the lake or river polygon the river runs
in, points within 30 m of the play area's outline left out; and Comano's lakes (issue #23): Lago
Paduli (OSM relation 1363347, 1,150 m long, no `ele`) at one level, 1,149.7 m, its spill, under the
1,150.2 m the surface model and the 10 m DTM read at its median (the issue says about 1,150 m;
Wikipedia gives about 1,157 m and 38.6 ha, where OSM's ring holds 28.3, a 7 m difference no height
of the surface model supports, left open), 74 % of its ring's nodes carved under it and 25 % a bank
over it, only its edge's nodes (0.4 %) between; Lago Padule (93986030, 1,166.7 m) and Lago Lungo
(145113816, 1,182.7 m), flat on the LiDAR; and Lago Squincio (46848921), whose ring the build keeps
whole, 11 of its 24 vertices in play and the rest beyond the outline, at 1,241.5 m, the 10 m DTM's
1,242.1 at the median less its spill; and the Cisa's part's two (issue #25): Lago Verde at (−26662,
27492), 1,044.7 m, and Lago di Screvarezza at (−17984, 33846), 1,221.1 m, both drawn as lake areas.
`src/sim/map/__tests__/canals.map-test.ts` (issue #21's "the plain canals fall monotonically to the
sea"; `canals.test.ts` over the tile by Fiumaretta, where `bedOf` is the code under test) reads
every water of the map with a vertex under 5 m (`PLAIN`: the coast's canals, drainage ditches, the
Parmignola and the Magra, and 4 ways of the earlier parts) and fails where a surface or a bed rises
downstream of the vertex before it, or a surface of the vertex it flows into, unless a road or the
rail passes within 25 m, which explains a culvert's dip under an at-grade road or a bridge's cap and
the way back up (beds meet at a confluence where the terrain puts them, a tributary's mouth in a
culvert up to 0.3 m under the water's it joins). Before `bedOf` held them, beds rose up to 0.5 m.
Some of the plain's canals and ditches end in a field where OSM stops drawing them, short of the
sea, so the check says they never rise, not that every one reaches it.
`src/sim/map/__tests__/carriageways.map-test.ts` joins every motorway's pieces end to start into
carriageways, on Lunigiana, Cesena and each built test region (`regions.ts` beside it, which the
levels and approaches checks read too), and checks that each climbs or falls at most the motorway
pass's 6% over any 100 m, plus the 0.1 m rounding (issue #19's acceptance): before the motorway pass
stopped relaxing its grade the A15's Parma carriageway at Calcinara sagged under its twin and
climbed past 6% out of the sag. Since the Cisa's part (issue #25) it covers the A15's lines up to
the Valico bores, the Parma bore line among them, and `map.map-test.ts`'s deck check reads every
road bridge, the A15's decks over the roads they cross at grade among them, against the clearance
those roads need, less 0.1 m of rounding.
`src/sim/map/__tests__/approaches.map-test.ts` checks, on Lunigiana, Cesena and each built test
region (`regions.ts`), that every joint of a path or steps at grade with a path's or steps' bridge
or tunnel or the end of a road's or rail's bridge, and with another path or steps at grade, ships both ways at one level, within half the
0.1 m rounding: a path fitted once, before a later approach lifted a vertex it shares,
stood 1.3 and 0.9 m off the steps and the path it meets at Aulla and Fosdinovo, and the coast's
piers' dry pieces 0.2–0.4 m under their decks' ends. It also checks that a building an approach (or
the way on from it) runs on, its far corners (15 m beyond those ways) on flat ground, stands no more
than 1.5 m under them, where a gentle slope keeps Cesena's apartments 153198967 1.0 m under its far
corners: on the grid the approaches carved, Cesena's station (185180766) stood 4.8 m under them. A
house whose ground falls on past those ways' reach out from its lowest corner stands on a hillside
no approach carved, and is left out: the Fortezza di Sarzanello's survey footprint
(−1475604735736255) reaches from its flat hilltop at 279.5 m 1.6 m down the hill's south face, to a
corner the footway 139720096 passes 2.3 m off, and 20 m on out from that corner, past the footway's
reach, the hill stands at 275.1 m. The rule still finds Cesena's station lowered the 4.8 m it once
stood under its plaza, which its own test checks. And it checks that no path's or steps' bridge dips
more than 1 m between two higher points of it: the coast's cycle footbridge 522153380 sagged 4.3 m.
Fitted at the terrain's level, Aulla Lunigiana station's steps stood 4.1–5.8 m over its underpass at
their joints, the sidewalk and the footway off two footbridges stood on the SS62's deck 7.7 and 9.9
m under them, and paths off footbridges over streams 2.5–3.6 m under them, in the bank's carve;
`deckEndsShut` in the deck checks holds a path approach's deck end shut to the ground beside it, but
for the steps' bridge 717897184/1065384887 at (−16438, 5072).

`global-file.test.ts` in `src/sim/map/format/__tests__/` round-trips a small global file through
`encodeMap` and `decodeMap` (a newline inside a name, the coarse grid, and the graph, the lanes,
their float noise and their models' order kept and a model with no lanes, to the bit, the line
holding their counts and the lanes' table; the parked spots, a truck's among them, to the bit, keys
in the bake's order, the Carabinieri's cars staying on the line, and a spot's flags read against the
models the line lists, in whatever order), and `tile-file.test.ts` a tile through `encodeTile` and
`decodeTile` (negative values, the widest deltas, an empty section, walls with and without a level,
the vectors' keys in their order, a building's holes and an area's rings kilometres past the tile,
the line holding each xy array's vertex count, the farms and the lamps with their ids to the bit,
keys in the bake's order), `decodeTileVectors` over the line and the coordinates alone, and
`relineTile` setting the vectors (its line and coordinates written again) or the hash alone as
`encodeTile` packs them; they check that a file of another version, a value too far for its section,
a level for every wall but one, a wall or tree id short of its count, a tile whose sections do not
end with the file, a graph, parked spot or vector coordinate off the decimetre, an xy array of an
odd length, a parked spot's angle off the milliradian, a level bit no parkable class has, a seventh
parkable class, a lamp value that
is not finite, a lamp of another kind or more than 32,768 lane values throws; `stale-map.test.ts`
that the game refuses a global file without the play area's outline. `anchor.test.ts` rewrites
Lunigiana's global file to start its heightmap a tile east and north of its anchor, which the file
then names, and checks that `heightAt`, `terrainZ` and `coverAt` answer to the bit as on Lunigiana
itself (read by `lookups.ts` in a process of its own) at 440 points round Monzone station; measuring
from the first node instead, as before the anchor, it fails on all three.
`src/sim/map/__tests__/tiles.map-test.ts` checks the cut: the listed tiles are the region's (south
to north then west to east), each with a file and the notches' none, the map stamp beside them (its
commit and the map's build hash), with their lowest and highest nodes (the nodes two tiles share are
`seams.map-test.ts`'s, below), each wall lives in the tile of its midpoint and each tree in the tile
of its point and no wall reaches farther than `walls.reach`, `heightAt`, `terrainZ` and `coverAt`
read the tiles bit for bit as the whole heightmap and land cover give them, a point's cell counted
from the anchor and the notches' nodes and cells the nearest listed ones (at points on and beside
every seam, inside every tile, far past each corner of the bounds, and so in every tile of the
bounds, each notch's too; a notch lies at a corner of the bounds, found from the list), and
`wallsNear` and `treesIn` answer exactly as one broad phase over the whole map does (1,500 boxes
1–60 m across, half of them within 40 m of a seam; the trees' on the region's fixed corner, which
need not be their lowest). `tiles.long-test.ts` (`pnpm test:long`) checks, round three boxes by
Monzone station and a fourth on a bounds wall where the outline crosses a tile seam nearest the
corner (0, 0), found by geometry ((4900, −2000) today), each box holding a wall of every kind itself
(the 16 m cells' corner, each kind's lowest wall, moves as a part grows the box), that `wallsNear`
answers the same in the same order whatever is in memory and in whichever order it came. It reads
the tiles round its boxes twice over, and once a part moved the outline's tiles off the (0, 0)
cluster it took more than `pnpm test`'s budget, so it runs in `pnpm test:long` (the Long checks rule
of [CODING_STANDARDS.md](../CODING_STANDARDS.md)). `tiles.test.ts` checks that every wall whose box
overlaps a query is found (among the walls of the tiles within `walls.reach` of it: a wall lives in
the tile of its midpoint), that a lookup in a tile not in memory throws, naming it, and that
`cellCorners` reads a cell's four nodes as four `nodeAt` calls do; both read their fixtures from
`tile-kit.ts` beside them. `src/sim/__tests__/seams.long-test.ts` (`pnpm test:long`) drives two cars
across the x = 0 and y = 0 seams on Via Borgo Monzone by the station: every frame's world and the
final save are the same with the tiles read in lazily and dropped every 20 steps as with the nine
tiles round (0, 0) in memory.

The vectors read from the tiles answer as the whole map's did, and the checks compare them with one
broad phase over the whole map joined from the tiles (`wholeMap`), as the game had before #63:

- `src/sim/map/__tests__/vectors.map-test.ts`: each tile holds, whole and in the whole map's order,
  exactly the features with a segment's or outer ring's box within the halo of it, or of an
  unlisted tile it is round, and the waterways of each river polygon it holds, and `buildingsIn`
  hands the same buildings in the same order as one `staticGrid` of 64 m cells over the whole map's
  (1,500 boxes 1–600 m across, half of them within 80 m of a seam and the rest within 300 m of a
  building), its lattice
  on the lowest corner of any building's box.
  `vectors.test.ts` checks round Monzone station that `buildingsIn` answers the same whatever is in
  memory and in whichever order it came, each
  building once though the tiles round a seam all hold it; that a lookup reads its point's tile
  alone (`placeAt`, `roadLineAt`, none for a road 6.6 km off, a throw for a tile not in memory); and
  that `buildingAt` finds a building by its index near it while `buildingsInMemory` reads no tile.
- `src/sim/map/__tests__/ground-slice-1.map-test.ts` to `ground-slice-16.map-test.ts`: the ground,
  surface and water lookups read from the tiles answer to the bit as the whole map's
  (`ground-oracle.ts`: the ground model over the whole map's data, `wholeGround`, and the old
  surface and water broad phases, a river polygon's water read on its waterways where they run in
  it since issue #20), at seeded points, half by the seams, every road and river vertex, every 4 m
  over each lake's and river polygon's box and every 16 m bucket of road. One file takes far longer
  than a CI shard can spare, so the check runs in 16 slices (`ground-slices.ts`): each file walks
  every point and draws its random values in the order the whole check does, so each point's inputs
  are the whole check's, and compares 256 consecutive points in turn (`inSlice`), so each point is
  one slice's; `ground-slices.test.ts` checks that the files are exactly 1 to 16.
  `ground-cesena.map-test.ts` does the same on Cesena and `ground-l.map-test.ts` on the L; the
  slices add 4,000 seeded points over the coast's nine tiles, its sea included, whose pieces the
  tiles cut ([Test regions](#test-regions)). `ground.test.ts` checks round Monzone station's tile
  corner (0, 0) that they answer the same whatever tiles are in memory and in whichever order they
  came, and that a road's level is its surface's within the halo and none farther off, and, from
  the Cisa's part (issue #25's acceptance), that `groundY` on every SS62 segment midpoint within
  100 m of the Passo della Cisa (−16117, 34427) is within 0.5 m of the road's surface and over the
  terrain, as the per-tile buckets (issue #5) keep y past 32.8 km, where the old keys aliased.
- `src/tools/__tests__/deck-ground.map-test.ts`: on Lunigiana, Cesena and the L, the ground keeps
  out of every road and rail deck's slab (its 0.9 m under the deck's top) more than 4 m in from its
  outer ends (the issue's measure, its own constant, not the pass's end runs; a joint with the next
  piece of the bridge is no end, `jointsOf`), and nearer them stays at most 0.05 m over its profile,
  read every 0.5 m along and across the slab on the drawn mesh; where a node behind the ends of the
  deck and of the pieces joined to it is a corner of the triangle drawn there (its abutment) the
  approach's ground decides (section 7). Built without the pass, or with the pass's first end runs,
  it fails on most decks of every region.
- `src/sim/map/__tests__/carriageway-terrain.map-test.ts`: on every region, no at-grade road's
  carriageway (the pieces the pass lids, `carriagewayPieces`: w/2 either side of each segment, an
  end's half disc and a bend's outer wedge) has the drawn mesh more than 0.051 m over the road's
  level (the decimetre rounding of a lowered node and a millimetre), each piece of it in each mesh
  triangle judged at its corners, where a linear mesh over a linear level is worst
  (`terrainOverCarriageways` in `carriageway-terrain.ts`); a corner may stand where the pass holds
  it: at an at-grade rail's level (a run-out's too) where its line runs in one of the node's cells,
  the rail bed's track cells, at a lake's level on its edge, and at any level within 6 m of a level
  crossing or 12 m of a joint. It
  judges only the points on the grid, where the mesh is drawn: a road may run on a metre or two
  past the map's bounds, beyond the play area, where it reads the edge's nodes. On Lunigiana it
  checks that an at-grade road of its class still holds each of the issue's places: Via Canossa
  (−15615, 14412) and the SR445 at (−311, 3772) and on its bend at (−414, 3862). Built without the
  pass, it names nine in ten of Lunigiana's at-grade roads.
- `src/tools/__tests__/parapets.map-test.ts`: on Lunigiana, Cesena and the L, every
  drivable bridge's parapets read every 0.25 m along both sides of each deck segment
  (`parapetFaults` in `parapets.ts` beside it): a car on the deck meets a wall wherever no road on
  the deck's level (its surface as the game reads it, `roadLevel`, within 2 m of the deck's top,
  0.15 m to spare) reaches the parapet (its carriageway, 0.5 m to spare: the build reads it every
  0.25 m, on 0.1 m); a car on a road well inside its carriageway there meets no parapet, its surface
  read where the parapet stands, which a junction on the deck closed or a parapet with the wrong
  level would (read on the profile alone, it missed the 4.7 m Cesena's trunk bridge 24557433 closed
  over the primary road 23136540, and read beside the parapet's end it failed the parapet that now
  ends there, where that road's surface climbs 0.4 m a metre with the terrain); and no wall with no
  level stands there over a road passing under or over the deck. A car keeps to the drivable roads:
  a levelled wall across a footpath (the walls under a deck across the path off the end of
  140780504) stops none. It fails on bridges of Lunigiana and Cesena built with the walls' levels
  dropped.
- `src/tools/__tests__/bore-walls.map-test.ts` (issue #265): on Lunigiana, Cesena and the L, every
  road tunnel's bore walls (`boreFaults` in `bore-walls.ts` beside it), read every 0.25 m along both
  sides of each bore, round each bend and joint of bores and across each end at a joint or on a bore
  running on through: a car among the drive walls and someone on foot among the walk walls on the
  floor meets a wall wherever no road on the floor's level reaches the edge of its room (a bore's
  out to its walls, 0.05 m to spare, another road's carriageway, 0.1 m to spare for the lines the
  map ships on 0.1 m; each ending square where it ends on a road running on through) and the hill
  stands more than 0.4 m over the floor, over 0.5 m of the edge or more in a row (the build walls a
  stretch only where two of its 0.25 m samples in a row close it, so it leaves one closed sample
  open: at the mouth of Lunigiana's 717088463, a path tunnel 1.4 m long climbing 3.9 m); and no bore
  wall (for the car, a wall within 0.25 m of the level of a bore's floor by it; for someone on foot,
  that or one within 0.6 m of 1.75 m under it, as over a lower road their walls stand on the floor's
  level), read every 0.5 m along it, stands 0.5 m inside the carriageway of a road the body uses (a
  drivable one's for the car, any for someone on foot) with that road's surface, read every 0.5 m to
  `REACH` either way along it for a car and a person's radius either way on foot, within 1.85 m of
  the wall's level. And a car or someone on foot on each bore's floor, read every metre along it and
  every 0.5 m across it out to 0.05 m inside its walls, and every 0.5 m round each bend and joint
  out to there, short of the lines across a mouth, stands within `ON_DECK` of the floor
  (`floorFaults`; a joint's floors blend within that) and never on the bare hill 0.05 m or more off
  it, and where the hill alone is the ground there, 0.5 m or more off the floor, a wheel thrown 0.6
  m or 1.9 m up off the floor lands on no hill (where a road at grade lies there, on the surface
  nearest it). It failed on the maps built before the walls, on a joint of bores before its rooms
  ended square, on Cesena's side-by-side service tunnels while the build read a road's level at the
  wall alone, and on a path tunnel whose floor sags, cut by its ends' levels alone; the floor check
  fails on the SR445's tunnel with the floor reaching `ROAD_PAD` past the carriageway alone, or with
  no hold, on four path tunnels of Lunigiana and Cesena with the floor stopping at its segments'
  ends near a mouth (Lunigiana's 1326730181 among them), and on 13 of Lunigiana's tunnels and 12 of
  Cesena's with the floor cut to the carriageway's half past each segment's end for someone on foot,
  and on 9 and 10 with the floor stopping past a mouth's chord line alone. `bore-walls.test.ts`
  holds its rules on made-up hills: the walls' place and level, openings at a branch, a bend and a
  joint, an opening shorter than two samples, a ramp beside a bore, a joint of bores, wide into
  narrow and a stair's into a path's, a wide bore ending on a narrow one running through, square and
  15° off, a building passage ending on a bore running through, a sagging floor, and the floor's
  reach, a car or someone on foot on the bare hill under it and a wheel thrown up off it.
- `src/sim/__tests__/tunnels.test.ts` (issue #265): in the SR445's straight tunnel south-east of
  Gragnola, found by geometry, a Panda and a bus with their sides in the kerbs, from just inside its
  east mouth, drive on along its floor, a Panda coming in off the approach in either lane or on the
  centreline meets nothing in it, and a Panda steered into either wall meets the wall on the floor's
  level, never the hill; `BORE_PAD` reaches past every model's corners. `ground-model.test.ts` holds
  the floor's reach on made-up scenes: past the walls, past a mouth and both lines across it, square
  to the way in over 5 m and to its end segment, an approach climbing to it and one at grade
  stopping there, a bend near both mouths for a car and on foot, a tunnel turning back past its own
  mouth's line beside it, behind it and under it, a building passage going on from its end, at a
  joint, a bore running through and a loop's own ends, and an actor inside the walls under
  `ONE_LEVEL` over the floor, under a hill lower than that, standing on it.
- `src/tools/__tests__/trees.map-test.ts` (Lunigiana, Cesena and the L, through `tree-checks.ts`):
  the trees against the canopy the map's frame reads (the pinned
  canopy, from `data/raw`, on Lunigiana's frame, the flat one on the land cover the map draws
  elsewhere), reading the built map and the rules' numbers and never the scatter. Every tree stands
  on a canopy its kind may stand on (a wood's tree on 3 m or more, in a drawn grove 8 m or more;
  an olive in a drawn grove on 1.5 m to under 8 m) and clear of what the map holds (the box's metre, the roads,
  buildings, stream beds, rail, water areas, sand and pistes), and every treetop of the pinned
  canopy at least 32 m inside the play area (the trees keep off the roads, water and rail beyond it
  too, which the map leaves out) has a tree within 4 m or a higher treetop within 6 m (as high: one
  first in id order). The map writes its lines on a 0.1 m lattice, a few centimetres off those the
  build kept the trees off, so a tree is inside a clearance only 0.1 m past its edge, a treetop
  checked lies 0.1 m clear of every one, and a rival counts short of that.
- `src/sim/__tests__/under-decks.map-test.ts`, `under-decks-cesena.map-test.ts` and
  `under-decks-l.map-test.ts` (the L's skipped without its build, failing in CI; the coast's piers
  and bridges are Lunigiana's now): on every road bridge, the game's own walking and driving
  (`under-decks.ts`). From every point under its slab, every metre along and across it, where
  someone stands clear on the ground (not on another deck) with room to stand (2.7 m under the
  deck's top) next to one with less, a walker heads straight for the nearest ground under the slab
  within 0.45 m of the top and 4 m or more from its ends (the issue's measure), 5 cm a step, keeping
  to its level (`footZ`) and stopped by the first walk wall it meets (`walkBy`), or by stepping onto
  another deck: it never comes up onto the deck at a point abeam of it. Under a drivable deck a
  Panda does the same from where there is room for the truck (3.55 m under the top), 0.1 m
  a step, its wheels on `groundZ` and stopped by the drive walls on their level (`moveCar`). And
  along each road meeting each end, from 6 m back along it to 6 m onto the deck, a walker on its
  centreline and on either verge (`walkSide`, the road's then the deck's) and a Panda on its
  centreline that with nothing in their way are on the deck as they cross its end meet no wall with
  a level. Since issue #19 each sets out on that road's level, and the car leaves out a road turning
  30° or more onto the deck, as no car turns in place onto one. A verge dipping 2 m (`ONE_LEVEL`)
  under the deck's end on its way, or running beside the deck more than 2 m past its end, is left
  out, as are the walls under the decks that stop some of those verges ([Walls under the
  decks](#walls-under-the-decks)). Built without the walls under the decks, or without the verges'
  openings round the ends, it fails on every region (the ground the pass lowers keeps most decks
  out of reach). On Lunigiana it lists what no rule clears, each item of which must still
  fail, so a fix drops it, while any other failure fails it ([Known data
  limitations](#known-data-limitations)): the steps' bridge 717897184's last end, in a
  micro-mapped knot by Aulla.
- `src/sim/__tests__/deck-end-lifts.map-test.ts`, `deck-end-lifts-cesena.map-test.ts` and
  `deck-end-lifts-l.map-test.ts` (issue #300; the L's skipped without its build, failing in CI):
  from 1.5 to 14 m in from each end of every road bridge, every 0.5 m, at five places across it,
  where the open ground stands 2.75 to 8 m under its top, a walker heads for three points 1 m past
  the end, 0.1 m a step, sliding along the walls as in the game (`deckEndLifts` in
  `under-decks.ts`): no step lifts them 1 m or more onto the deck, nor onto a road meeting the end,
  but at the ends the files list, each of which must still lift someone.
- `src/sim/population/__tests__/density.map-test.ts` sums the residents at 6,000 points, half of
  them within 40 m of a seam, by 4 reaches (45, 60, 140 and 250 m), and `farms.map-test.ts` reads
  the buildings near 20,000 points and every farm by 3 reaches (10, 25 and 40 m), whether each
  point is indoors, and every farm's building at its baked centre: the same buildings in the same
  order as one `staticGrid` of 64 m cells over the whole map's. `density.test.ts` and
  `farms.test.ts` read round Monzone station out to 600 m, over the x = 0 and y = 0 seams (625
  points 50 m apart and 2,401 points 25 m apart): with every tile dropped and read lazily, then with
  just the tiles that run read handed over, in key order and reversed, and no tile source, the
  residents, the ground checks, the buildings near a point, the farms' buildings and the spots off
  their walls come out the same.
- `src/hud/__tests__/location.test.ts`: the road the HUD names, read from the roads of the
  player's place, is the old answer round Monzone, away from bridges and tunnels, in two residency
  orders, and it names nothing where the place is not in memory.
- `src/hud/__tests__/location.map-test.ts`: every 2 m up to 60 m in from each end of every named
  road tunnel and bridge of Lunigiana, Cesena and the L, on the centreline and both edges of the
  carriageway, the HUD names that road (`roadOn`), but where another deck's or bore's carriageway
  lies there too, and a deck never changes the name shown to someone with room to stand under it.
- `src/audio/places/__tests__/water.map-test.ts`: the rivers' sound's reaches, built per tile and
  gridded at 32 m on `vectors.lattice.water`, are those of one grid over every reach of the whole
  map's water, the same in the same order, each once, with their geometry (1,500 boxes 1–800 m
  across, half of them within 80 m of a seam).
- `src/tools/__tests__/playtest-drive.map-test.ts`: the playtest bot's default drive
  (`defaultRoute`, below), chained from the whole map's roads, runs from within 600 m of the start
  to within 500 m of Vinca, across the x = 0, y = 0, y = −2000 and x = 2000 seams.
- `src/sim/map/__tests__/zum-zeri.map-test.ts` (issue #26; a map without the Zeri's part fails
  it): the Zum Zeri ski area's pistes, lifts, corridors and snow. Every downhill way near the ski
  area is a `piste` area; every id of `PISTE_WIDTHS` is a downhill way of
  `data/raw/osm/zeri.osm.gz`, and each node `PISTE_LEGS` names is on its way, the first before the
  second (the test reads the part's extract and fails when it is missing); the cells 4 m apart and 3
  m inside a polygon are nearly all `piste` cover, with no wood cell and no tree, and the tiles round
  the spot hold the same polygons at a wider reach; each lift's points and stations are as OSM maps
  them (the chair lift's stations both false, the platter's and the carpet's [true, true]); every
  cell centre within the corridor under each lift (`LIFT_CUT_WIDTHS`, less 0.1 m) is no wood, and no
  tree stands within 1.5 m inside its edge (the trees' masks are 2 m pixels); and the snow: a new
  game on 15 January 2027 (`initialWeather`, `snowCoverAt`) has the pistes nearly all white, 15 July
  2027 none, and the default start (`DEFAULT_START`, 22 October) none either
  ([weather.md](weather.md#the-seasons-snow-line)). `src/render/__tests__/lifts.map-test.ts` reads
  the least height of any rope over the ground under it (`ropeClearance`, above) on the shipped map
  and demands 2 m, and that the shipped map has one lift piece for each of its lifts, no more;
  `lifts.test.ts` reads a synthetic span over a rise in the Monzone valley under the ground.
- `src/sim/map/__tests__/zeri-seams.map-test.ts` (issue #26): the part's three seams, x −24700, y
  26000 and x −28800. A car drives the SP37 from Zeri's junction to Pontremoli's side, one chain
  crossing x −24700 once, both ways; the SP36 (Rossano's road) is one chain from Zeri's junction
  across x −24700; the SP5 is driven from the Ligurian border over the Passo del Rastrello to Zeri
  and on to Pontremoli, and the SP25 from Airola's border to Zeri. Every road across a seam has a
  piece that spans it, no end on it and its crossing in play, and every drivable one at grade stands
  on the ground there within 0.5 m (the paths are not checked); no wall ends alone on a seam, and
  walls of every kind cross each; and the share of the seam's 4 m steps over 1 m and their 99th
  percentile do not exceed the largest of the lines 250–1500 m either side. With the SP37's
  crossing piece (1152680286) left out the chain check fails, and with the seam moved onto the end
  of 136023645 the roads and ground checks fail. The Cisa's seams checks share its chain helpers
  (`seam-chains.ts`). `src/tools/__tests__/off-map.test.ts`: every `OFF_MAP` entry lies on an edge
  of the grid.
- `src/tools/__tests__/terrain-seams.map-test.ts`: the seams between the terrain's sources (issue
  #10), read from the DTM fetch-rt wrote (the tiles' files with each cell's source, or a test
  region's `dtm-src.bin`) on the build's own 4 m grid (`dtmDem`'s nodes, each the mean of a 5 m
  square), over Lunigiana's listed tiles (each pair of sources the parts so far brought still meets
  there, and a pair a new part brings is held to the same rule: Liguria's DTM's with the LiDAR and
  the 10 m DTM since Fosdinovo's part, with Emilia-Romagna's DTM 5x5 since Zeri's (`lig-rer`,
  along the Gottero's crest), and with the sea since Sarzana's, at the Gulf of La Spezia's
  corner of its tiles, beyond its play area; and the 10 m DTM's with the sea since the coast's
  part, where Massa-Carrara's 10 m DTM meets it at 0 m east of the Parmignola). Of
  the pairs, only the 10 m DTM's with the LiDAR steps over 1 m more than the terrain round it, at
  the two scarps below, Monte Sillara's summit there (the
  highest node within 100 m of (−5336, 22825) within 5 m of its 1861 m, on the bent 10 m DTM). A
  step is how far the height difference across a seam lies outside the differences beside it, 3
  nodes either side on its own line and the two beside it, each within one source (`seamSteps` in
  `__tests__/seam-steps.ts`): a slope, a kink or a cliff on one side gives none, a ledge its height.
  Rough ground has steps of its own, the LiDAR's most, so the test holds every seam to at most 1 m
  more than the largest step within one source within 20 m of it: under the Rocca di Tenerano a
  gully the LiDAR shows ends against the 10 m DTM in a step as steep as the gully's walls round it.
  Two places are excused (`SCARPS`), where the real ground steps at a seam and the test cannot see
  it: a step of the LiDAR's at its last node has no LiDAR node past it to bound it, so it never
  counts among the terrain's own. At each the 2010 flight's strip ends on a rock band the 2021
  orthophoto (`rt_ofc.5k21.32bit`) shows, whose face its last metres climb and the 10 m DTM past the
  strip lacks. Under Fivizzano's ridge, at (9808, 10444), grey rock and boulders, the west face in
  shadow (the 2021 surface model climbs 7–8 m over 3 m along it). Below the ridge in
  Bagnone, at (−6624, 21444), a band of grey rock across the woods, east–west from x −6650 to −6590
  at y 21437–21447, which the LiDAR climbs 20 m over its last 8 m (6–6.5 m between its 2 m cells):
  the bent 10 m DTM carries on up from the LiDAR's last cells, but the 4 m nodes either side of the
  seam take the face. A seam
  within 8 m of either place may step as far as the band's own face there (4.1 and 10.0 m between
  two LiDAR nodes), no further, and the test fails when no seam is left there to excuse.
- `src/tools/__tests__/sarzana.map-test.ts`: issue #12's checks of Regione Liguria's sources, on
  Sarzana's town in Sarzana's part's inputs (issue #20), its window x −14400…−12800 by
  y −8000…−3600 (the rectangle of the Sarzana test region, which went with the part: from the Magra
  plain's quarries through the old town, its cathedral and the Cittadella to the hills below
  Sarzanello), over the raw files and the terrain tiles alone, not the built map. It reads them
  through the build's own readers (`readNc5`, `readUcs`, `loadDtm`, `ligRaster`) and fails at load
  without them, saying that `pnpm fetch-raw` restores them, as CI does for it ([Pinned inputs and
  CI](#pinned-inputs-and-ci)). It checks:
  - every NC5 building and minor building whose outline's centroid lies in the window is one
    building, by its id, and no id is two, of `L6871` and of `L6870` (a polygon under 0.5 m² is a
    sliver, which every survey's reader drops, `flatRing`), and each layer's file holds the
    server's count (`numberMatched`);
  - at least 90% of the buildings (`L6871`) whose outline meets the window, clipped to it, stand
    1.5–45 m over the lowest ground at their outline on the terrain the chain wrote, as the build
    measures a building's height (`build-output.ts`). It prints the minor buildings' share: their
    eaves stand about a metre over Liguria's DTM, and the build gives those under 1.5 m their
    default 2.5 m ([Known data limitations](#known-data-limitations));
  - the building under the cathedral's point (OSM's relation 14443127, the Basilica Cattedrale di
    Santa Maria Assunta, at 44.1121353, 9.9623806) is a church, the station's passenger building,
    at (−13564, −5850), a station, and every id is in the NC5's slot (the cathedral's bell tower is
    coded a church);
  - the land use's kept polygons in the window are the Magra plain's natural basins (5121) and
    quarries (131), all south of y −6800, and the hills' broadleaf and mixed woods, olive groves and
    vineyards, pinned by count;
  - south of y −6000, away from the LiDAR on the hills at the window's north-east corner, the
    terrain is Liguria's own DTM (`ligRaster` over the window's crops) within 0.1 m at the median
    of its nodes on Liguria's DTM, as the bend fades (`LIG_FADE`);
  - `unround` settles on a crop of the DTM (−7_−3), and on the same raised 1,500 m, under
    `MAX_SWEEPS` (relaxed in 32 bits, the raised one ran out of sweeps).

The overview's checks: `src/tools/__tests__/overview.map-test.ts` fails when a built overview (both
maps' and, built or in CI, the L's) is not the image its whole map paints now,
so a change to the look, the palette or the vectors needs `pnpm maps` again, as a stale bake does;
`overview.test.ts` checks its size (3195 × 4096 px for lucido's bounds, 4000 × 4000 for Cesena's),
the look on an L-shaped map (grass on the play area alone, the areas, the water, the roads by class
narrowest first, a tunnel dashed, no paths, the buildings on top, transparent in the notch), that
three sea pieces meeting on tile lines inside a pixel paint the sea's
colour along them with no seam, and that two paints give the same bytes, which `pngData` gives back
as the pixels; `paint-raster.test.ts`
checks that a fill covers the pixels inside and a pixel half inside by half by either rule, that a
stroke covers its width with round ends, each pixel once however many segments reach it, and that a
clip lets paint through by its coverage.

`src/tools/__tests__/bake.map-test.ts` runs the bakes again on the shipped map, given the whole
map's vectors joined from its tiles, and compares them, and the place refitted over the nodes of
the joined heightmap its listed tiles hold and `derived`'s copies of the railway's roads, platforms
and stations, with what it holds (the check is `assertBakesCurrent` in
`src/tools/__tests__/bakes.ts`, one loop over the registry's landings reading each bake's value at
its path, and its message names both: `MAP.derived.mouths (bake "mouths", src/tools/bake.ts): run
pnpm map`), so code that changes a baked table fails `pnpm test:map` until
`pnpm map` runs; `cesena-bake.map-test.ts` checks Cesena's (`pnpm map --region cesena`).
`bake.test.ts` and `cesena-bake.test.ts` bake again the parked spots, water beds and farms within
1 km of Monzone station and of Cesena's start (`assertBakesCurrentNear`, through `bakeParked`,
`bedOf` and `bakeFarms` given just those: the water pieces and buildings of the tiles over the box
round the spot with a vertex, a building's first, within 1 km), so `pnpm test` fails too: proven red
by changing the parked cars' `TILT_LIMIT` (0.26 to 0.2) and the farms' `RURAL` (60 to 50, again with
#63). The lanes, the lamps, the bells and the residents are worked out map-wide, so only the map
check catches a change to them.
`src/tools/__tests__/tile-map.test.ts` cuts a 24 m map into its four
tiles and joins them back as they were (walls in order, trees with sparse ids merged back in id
order, which is not their tiles' order) and the walls' levels, with the region's tree corner; gives a
tile the trees of every part of trees that fall in it, merged by id;
puts each vector whole, with its index and the water's baked floor, in every tile it comes within
the halo of, joins them back and writes the vectors' counts and lattice corners; gives a vector by
an unlisted tile to the listed tiles round it; refuses a road whose verge reaches past the halo and
a tile from another build; and stamps each tile as `encodeTile` packs it with the build hash.
`map-upgrade.test.ts` reads a version-14 build, written by the test with a class, a facade style, a
ruin flag and a tint on each building, as the same build of today's with the type those stand for
(`decodeUpgraded`), and checks that a version-13 build is refused.
`terrain.test.ts` checks that `decimetre`, which rounds each node of a tile's window into the
`Int16Array` the later phases and the cut read, throws for a height that does not fit int16
decimetres (4000 m, −4000 m, 3276.75 m, NaN, infinity) instead of wrapping it, and that `sampleGrid`
reads a grid in decimetres as it reads the metres they were rounded from, bit for bit.
`src/__tests__/maps.map-test.ts` checks that every listed tile of both maps and, built or in CI,
both test regions has its file, of at most 0.7 MB, and that each map's global JSON line is at most
8,000,000 B, and `maps.test.ts` one tile of each.

`src/tools/__tests__/overlap.map-test.ts` reads every building of the shipped map: no two of
different sources (OSM's and each survey's, by the id's slot) share half the smaller one's area,
nor an old-schema ruin ring and a unit of its own sheet (`overlapShare` in `overlap.ts`, the build's
own measure); it found such pairs on the build before `apartFrom`. Two buildings of one source may
stand on each other, so it reads none of those. In the unit tests, `overlap.test.ts` checks the
share (0.5 and 0.4 for half and two fifths of the smaller covered, 0 for a courtyard's hole and for
an L round a house's corner) and that `apartFrom` drops a copy and a larger building over small kept
ones, never one that overlaps none; `surveys.test.ts` that `bySourcePriority` drops a later source's
copy outside the earlier one's mapped area but keeps units of one source stacked; `ctr.test.ts` that
a synthetic 2009 sheet's ruin ring over its house goes and an L round the house's corner stays; and
`features.test.ts` that an OSM building over a surveyed one goes and that `building=no` and
`building=roof` ways and a `building=no` multipolygon are no buildings and keep their areas' kinds
(each red before its fix), and that an OSM castle or fort stays in a survey's mapped area but where
a surveyed building takes half of it, while any other OSM building there goes (issue #20), and that
`extractBusStops` keeps a bus stop node, a bus platform node and a bus platform area at its middle,
and no train platform, no stop position and no stop out of play (issue #174).
`addresses.test.ts` checks the address vote: an address names its own road; one by a road beyond
the play area, and one 150 m from any road, names none; one by a cut way's piece beyond the play
area names its piece in play; and a way two streets vote for goes to the one with more votes
(the old vote fails three of the four).

`src/tools/__tests__/seams.map-test.ts` is a map test: it reads every tile of both maps, so it grows
with the map and runs in `pnpm test:map`, not `pnpm test`. Wherever two listed tiles meet it checks
each tile's own copy: every node they share has one height, and the walls carry on across the seam
as the tiles store them: each wall of each kind in exactly one tile, and at both ends of every wall
that crosses a seam the tiles within `walls.reach` hold the same walls touching that point as the
whole map does (the shore walls, closed outlines, an even number); the test gathers only the walls
touching those ends, as every wall's ends at once, by point, outgrew the heap. On a tile with one
border node raised by a decimetre the height check fails, and with a wall crossing x = 0 moved into
a tile 2 km away (or dropped) the wall check fails. The roads need no check of their own: every tile
a road comes within the halo of holds it whole, the same line with the same z per vertex
(`vectors.map-test.ts` checks each copy against the whole map's), so a road's z has no seam, and
the ground under a road where it crosses a seam is read from the shared nodes alone (bilinear on
the seam's column or row), which the height check covers.

`src/tools/__tests__/water-areas.test.ts` checks every node of a synthetic scene against its
expected height: a lake on a flat basin (its median, capped at a low outlet's spill, OSM's `ele`
over both; its bed shelving from the shore to 3 m, an island over it left, its edge raised to hold
it), two river polygons meeting across a river and a tributary (carved to the floor at the nearest
point, the seam between them carved as their inside, a bank over the river and the outer edge
left, but raised to the floor where a ditch along it lies under it in the pass before the claims, a
gravel bar raised only in the pass that raises bars), a river polygon no river reaches
(still water) and one whose waterway reaches it only by its corner, 0.5 m inside (a waterway still); that windows meeting at a column through the lake and its outlet, or at a row across
the river polygons and the bar, carve every node as the whole grid does (red with the ring of cells
round a window left out); and which nodes the roads may not claim. `water.test.ts` checks that
`dropPerched` keeps a lake's samples, and drops a surface more than `PERCH` (1 m) over a lake's
level, which is no water of the lake's, to that level; that no sample after a dropped one, perched
too or not, steps back up over it; that a ditch dropped down the bank of the wider water it flows
into, the Vara's class and the Aulella's valley bed, drops no lower than the level it meets that
water at in its channel and, past it, within its reach (red with the drop to its own top there, and
the second with the channel alone), and a ditch dropped into a hollow just before the way of its
size it continues into no lower than that way's start (red with only wider waters' levels held),
that way dropped first where it stands perched itself (red with the ditch dropped first, in index
order or the widest first: issue #20); that a way held up by the water it joins backs up the way it
continues while a way's own ground holds nothing up; and that a held way capped under a deck falls
on from the cap (each red before its fix, issue #20). `water-areas.test.ts` also checks that a
pool all of whose nodes are its edge stands at its spill as the tile pass leaves it, the lines
carved twice (red with them carved once), that a ring holds a cell only where a cell's centre
lies in it, in a listed tile (`holdsCell`), and that a river polygon is carved to its waterways
where they run in it,
not to a ditch's course on the terrace beside it, and where two meet at a seam to the lower of their
floors (red with the whole courses read; `rivers.test.ts` checks the game reads it so, a ditch
ending on the outline 0.05 m inside it reading none). `water-areas.map-test.ts` checks both maps, on
the nodes their listed tiles hold (the joined heightmap holds 0 in a notch, where Fivizzano's 1 km
lake at x 9150…10110 by y −150…910 lies): lucido's 7 lakes (the one by the Solco di Equi OSM's, at
272.0 m) and the Aulella's river polygon on every stream with a sample in it, the Fosso di Tufo too;
the UCS gravel at Pian del Molino; each water area's level in whole decimetres or its waterways, and
at least one cell; a lake's nodes carved under its level or a bank over it, its edge holding it but
where a stream's channel (its bed's half-width and a cell, as `carve` reaches) runs in, out or
along; its level never over every node of its cells, and water in each lake but the ones the check
lists as dry, where the LiDAR reads no hollow under the lake or every node of its cells is its edge
(eight on Lunigiana, Zeri's UCS pond 9937 among them); a river
polygon's built surface falling downstream through it and its outer edge left over its waterways'
bed where they run in it (to the 0.1 m both are read in, and the bed a metre along the water at
most, where the build cuts it at the polygon's unrounded edge), but where a road or the rail
reaching it lies under that bed (issue #20); no tree, parked car or player spawn in the water; and
Lunigiana's whole sea under 0 m but where the shore holds it (`sea-checks.ts`, which
`coast-sea.map-test.ts` also runs on the coast's nine tiles). `spawns.test.ts` keeps a parked car's
box and the player's spawn out of a lake, `walls.long-test.ts` (`pnpm test:long`) rings a lake with
shore walls, leaves a river polygon's carved banks open and keeps a house's walls out of the middle
w/2 of a path that reaches into it (Giucano's footway four cells into a house, and Fivizzano's 0.56
m from a house's corner, which no cell centre's carve reached: each red before its fix),
`cover.test.ts` pins the cover bytes (the sea's 27 and the sand's 28 last), draws the woods first,
the UCS's conifer and mixed over a forest and every other area over each wood, an olive grove over a
wood, grassland, farmland and residential land and a farmyard, a park and a square over it, draws
the bars over the river and the line's bed only outside the water, and a beach's sand over the open
land, the rock and the built covers over the sand and the sea over them all, and `features.test.ts`
maps the water tags, `ele`, the POIs and the orchards (an olive orchard a grove, an untyped one
below 600 m of the ground given, none without it), and untagged water its namesake watercourse runs
through a river polygon, while a lake, a pond, water another stream or an unnamed one runs through
and a namesake that only passes by stay still water (the lower Calcandola, issue #20).

The coast's checks (issue #13, part 5 #21) read the shipped map's coast, the nine tiles x
−14000…−8000 by y −16000…−10000 (`COAST` in `coast-map.ts`): `readMapWindow` (`map-file.ts`) joins
their heightmap and land cover (the grid they span, clipped to the map's), the features in any of
them by their index in the whole map's lists (`roadIds` for the roads, which `roadLevel` takes),
and the walls and trees each tile holds, once; the game's lookups read the tiles they ask for from
disk, as `residentAround` does for the host. They are the coast test region's checks, which read
its whole build until it retired:
- `src/tools/__tests__/coast-sea.map-test.ts` (7 tests; it reads
  `data/raw/lig/coast/isobaths.json.gz`, which CI's raw input supplies):
  - every node of the sea's areas stands under 0 m, but at the coastline, where the beach face's
    8 % gives 0.05 m at 0.625 m and the rings' rounding 0.1 m more (0 m is allowed within 0.725
    m, on 300 nodes at most), and on the raised tops (a breakwater's, a groyne's, a pier's area, 1.5
    m or 1 m, within a cell's diagonal of it);
  - the floor against the survey: at the vertices of the kept isobaths (lines 50 m long or more)
    inside the sea the ground stands at their depth within 0.02 m at the median and within 0.25 m
    at 95 % of them;
  - every sand cell stands 0–3 m over the sea at its centre on the drawn mesh (`terrainZ`), but
    where a sea node lies among its corners, a stream's bed crosses it or its banks shape it (within
    a cell of the bed's reach), or a road's claim reaches a corner (the core and its 8 m blend,
    `grid-claims.ts`: the profile reads the DTM before the beach is held). Before the beach face
    rule (below), Marina di Carrara's beach, east of the Parmignola, where the ground is the 10 m
    DTM bent onto the 2021 surface model, stood both under 0 m and over 3 m;
  - the pebble areas meeting the sea (a vertex within two cells of the coastline): every cell
    stands 0 m or more over the sea, those within 2 m of the coastline 3 m or less, with the same
    exceptions; further in the ground is Liguria's DTM, ramping up to the cliffs ([Known data
    limitations](#known-data-limitations)), so the check holds its share over 3 m to 7 % at most,
    and its highest to 9 m;
  - the Magra's line ends at 0 m at its mouth, where `waterAt` holds its water at 0 m at the mean
    flow and the sea 20 m past it stands at 0 m; no water vertex of the coast, nor `waterAt`'s
    level at q 0, the mean or a spate, lies under 0 m, and each piece ending in the sea
    (found as 1 m past their last vertex lying in it, `intoSea` in `coast-map.ts`) ends at 0 m;
  - the catchments: the Magra reaches the sea with its basin (the Autorità di bacino's 1,698.5 km²,
    ± 5) and the Parmignola with 24.9 (± 0.5),
    every water's area growing downstream. A second test holds that no water's area jumps at its
    mouth (`coast-sea.map-test.ts`: the last of its vertices is at most 1.5 times the one before
    plus 1 km², read on the last two of every water of the whole map): the Fosso Acque Medie
    (311358858) and the Fosso degli Stagni (311359627) jumped at their last vertex until `waterLine`
    kept the samples either side of a step in the catchment area ([section
    6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts));
- `coast-shore.map-test.ts` (5 tests): no walk wall stands on the sand but a house's or a
  wall's or the play area's own outline's; every pier, found by
  geometry (a path on a bridge with a segment's middle in a water area), is walked from the dry
  ground 2 m past its landward end (the 0.5 m past it and the 2 m both out of the water areas, or,
  for a pier no walker reached so, dry by the game's own water where a polygon overruns the bank)
  onto its deck and to its far end with no wall between, and on along every pier that meets it.
  Ameglia's 1.5 m pontoon 1382979303 (x −12679…−12644, y −11038…
  −10934) is a known limit, asserted to still fail: OSM draws its landward end 2 m short of the
  bank, in 0.35 m of water, under a river polygon that runs 5 m over the bank, so `pierDeck`
  stands the end 1 m over the water, and the wading walker is stopped by the walls under the
  deck's end (level −1.5 m, inside the level rule's 2 m of its footing); the third round, a dry
  test in `pierDeck` that reads the ground against the polygon's level, made it worse (the DTM reads
  the estuary at the quay's height) and was reverted. A drive
  wall runs all along every breakwater's and groyne's outline and a walker crosses it but where a
  tree or a house stands on it; no parked spot stands on the sand or in the water, and no tree lies
  farther inside a sand or sea area than 2.12 m; the coast's eight villages (the issue's six and
  Cafaggio and Portonetti, found by their POIs' kind) and Punta Bianca name their own districts,
  and the Magra's mouth is the Foce del Magra. The test region's outline check (its walls end to
  end along a rectangle's edges, a walker's flood) has no twin: the shipped outline is the
  part's mask, and `outline-checks.ts` reads edges along the axes alone (the L's);
- in `src/render/__tests__`, `water-coast.map-test.ts` checks the sea's quads off Marinella, 0.05
  m over 0 m, as deep as it stands over each node; the sea carried on over the apron south of the
  map; the Magra's polygon (its mouth's nodes in the coast's tiles; upstream, at Sarzana, its
  drawn level is 0.8 mm off `waterAt`'s at the mean flow, a fault outside the coast) drawn where
  `waterAt` has its level at the mean flow and in a spate, meeting the sea flush at the nodes
  they share and wholly in the sea's look there, and the ribbons of the rivers whose bed dips
  under 0 m never drawn under it ([water.md](water.md#how-it-looks)), and a cat swimming under the
  pier off Bocca di Magra drawn in the water, not on the deck over it; `effects-coast.map-test.ts`
  a tyre spinning on the sand under the sea off Marinella throwing up no dust; and
  `terrain-coast.map-test.ts` the faces round the beach by the Parmignola's mouth (the 200 m
  holding most of the wet cells) in their cells' look, its sand wet only under 0.2 m, and the
  coast's beaches wet under a tenth of their cells;
- the shore's ground: `floorBeaches` (`water-areas.ts`, in the tile pass's first carving, after
  the sea is carved and before the beds) lifts every node a sand or pebble area's cells touch,
  but the sea's, to the beach face's height at its distance from the shore, 0 m at the waterline to
  0.6 m 7.5 m in (the mirror of the sea's shoreface), and trims the ground of a sand area within
  200 m of the shore to 3 m where it stands at most 1 m over that (a dune's crest; steeper ground
  under a sand polygon, such as the coves round Lerici, which the first build without the 1 m
  moved metres, is a slope the polygon overruns and keeps its height); `water-areas.test.ts` checks
  it on a synthetic beach and a dune, red with the lift removed. Beyond 200 m of the shore the lift
  is 0 m, which no inland sand or gravel lies under, and the cap does not reach it.

The sea and the shore (issue #13) are checked on synthetic inputs in `pnpm test`. `coast.test.ts`
chains the coastline's ways in OSM's direction and throws where they branch or a node is missing,
closes a coastline across a box into one counter-clockwise sea ring on its right, walks the box's
corners on the sea's side alone, makes an islet a clockwise hole though it covers the box's
centre, a box no line crosses sea or land whole by the nearest segment's side, two seas apart in
one box two areas, leaves no spike where the coastline runs along the box's edge, throws on lines
that disagree on the sea's side or end in the box, measures the distance from the coastline
exactly against every segment, and drops from the shore line the segments that close a water
across its mouth. `sea-fill.test.ts` fills the sea's cells and the empty shore it reaches, never
a pocket inland, bends it onto the land, and gives a crop wholly on the land's side no sea step.
`sea-floor.test.ts` reads a line's depth on it and two lines' between them by distance, the
shoreface profile by the shore where no line lies across, the fade into the profile from 1 to
1.5 km with no step, an islet's shore as shore, no line under 50 m, the same bits whichever read
of the same inputs asks in whatever order, and each depth's nearest isobath exactly.
`shore.test.ts` gives a beach Spiagge's material where it holds half the beach, else OSM's
`surface`, else sand, a multipolygon beach its holes, Spiagge's own sand, pebbles and rocky shore
as areas and no fill or river course, drops the land cover's gravel on a Spiagge polygon alone,
makes an open pier a path on a bridge and a closed one a paved area raised to the deck, a
breakwater or a groyne rock at 1.5 m (3.5 m wide along a line) with a drive wall round it, a
pier's deck 1 m over the water whatever the DTM reads and its dry ends at the ground, cuts a pier
at the water's edge, and cuts a breakwater wholly in the sea out of it. `water-areas.test.ts`
carves the sea node by node to its floor in the pass before the claims and leaves it in the pass
after them, the same in windows meeting through it as on the whole grid, raises a breakwater over
it, keeps the sea's level and refuses a sea with no floor, reads the water's level for the piers,
and marks the sea's nodes, no lake's, for the catchments; `build-grid.test.ts` carves no river
line through a raised breakwater; `water.test.ts` keeps every water surface at the sea's level or
over it, through the decks' cap and the perched check too, a river reaching the sea meeting it at
0 m; `catchment.test.ts` drains the plain and a river into the sea's nodes, its ground never read;
`walls.test.ts` opens a breakwater's outline only where a drivable road crosses it, and
`walls.long-test.ts` rings the sea with shore walls but none on a raised breakwater, walled for
vehicles alone; `spawns.test.ts` parks no car on sand or in the sea; `trees.test.ts` keeps the
trees off the sand and the sea; and `districts.test.ts` gives Lunigiana the mountains' landmarks and
none of the coast's, and fits a village's disc to 90% of its buildings within 600 m, clamped to
600 m (460 m for one whose fourth of five houses stands 450 m out), a town's to its buildings within
1200 m uncapped, and a neighbourhood's as a village's (issue #20).

The survey adapters are checked on fixtures of a few records cut from real sheets
(`src/tools/__tests__/fixtures/`, 36,163 B in all: cut by record with `subsetShp`, in file order,
and gzipped, the fields that name people blanked; each test's header says which records came from
where): `ctr2019` (18 files from 23D11, 23D20 and 23D14, whose one unit lies outside lucido's box),
`ctr2009` (14, from 22D04, 22D05, 22D13 and 22D18), `ctr10k` (8, from section 249020, a unit and a
road surface of them inside a 2019 sheet's `AZR`) and `dbt2k` (12, from Pontremoli). `ctr.test.ts`
reads the 2019 sheets (claim, eave and courtyards by code, the box clip, the ids
against the old encoding and 23D11's `AED` record 0 worked out by hand, the road surfaces, their
names and the `AZR` rings) and the old schema (codes kept and dropped, `Quota_gr` the eave and none
without it, a ruin from a closed `ML_l` line of code 0205 alone, 23 m² as surveyed, with no eave and
numbered from 5 × 10⁴ in a sheet and 5 × 10⁶ in a section, an open wall stub and a closed line of
another code left out, only 0101 and 0102 surfaces and none in a tunnel (22D13's asphalt of `Sede`
054), `AC_a` the mapped area, ids by sheet and by section, 22D18 outside the default box), and cases
street names (proven red on "PIAZZA UNITA' D'ITALIA" and "VIA SANT'ANTONIO" before the elisions were
cased, and on "VIA DEL PRA'", "VIA G.B. NATALI", "VIA VETERANI DELLO SPORT", "VIALE DEI MILLE",
"PIAZZALE DELL'UCCELLIERA" and "PIAZZETTA DI SOMMOBORGO" before the accents, the initials, `DELLO`
and those kinds); `building-evidence.test.ts` `dbtClaim`'s every rule in its order (0603, the NC5's rail service,
a station, and 09, its farm buildings' agricultural use, a barn), the CTR's codes and uses and OSM's
tags; `dated-footprints.test.ts`, on made-up footprints, each value of `ofc1954`, a record two
parts hold, and a building's age by half its ground and by the greater part of it, and
`building-age.test.ts` that age over the core's and the hamlet's; `dbt.test.ts` the units standing
on the ground
(eave and height, none where `un_vol_av` is 1.06 m, the artefacts, a tank left out,
ids by comune), the road surfaces from the carriageways (a road's dirt 407.8 m² and paved 22.6 m²
each its own surface; Via Belmesseri's 265.4 m² carriageway, not its 406.9 m² road area with the
sidewalks; the A15's in a tunnel left out), the road areas of roads with none, paved and named
(Vicolo Santa Cristina), the dirt tracks, the zones, a street name `readDbt` reads as UTF-8 (proven
red with the tables read as latin-1, which garbles its "À"), a vertex placed with
`DBT_RESIDUAL`, a record two comuni's archives both hold read once, under the first comune's ids
(the fixture copied under two ISTAT codes gives the same buildings and road surfaces as one, and
its zones twice), and of the copies two archives cut at their own edges the larger (a unit's 80 m²
copy, not its 20 m² one: proven red on the first copy), every zone, and a road's two areas but the
identical copy of one; `nc5.test.ts` on layer files written as `fetch-lig` writes them, Sarzana's
cathedral's attributes among them: a footprint per polygon at its own eave (a multipolygon's two
parts, a ring's highest Z), the claims of the DBT's codes, the minor buildings' ids from
10⁹, the carriageways paved but the one in a tunnel, a building in two parts' files read once but
each part's own clipped piece of the mapped area kept (proven red with it read once by its
`classid`), a feature without its `classref` refused, and a polygon's first ring its outline and
the rest its holes, one touching the outline at a vertex too, as Trebiano's castle's courtyard,
whose ring starts on the outline's corner (a building and a carriageway of one outline and one
hole); `survey-ids.test.ts` the section codes and their refusals (`element5k` too), 23D11, 22D11 and
24C11 and the five sources apart, `id | 0` the
old id and its seeds, and safe integers up to the last slot; `surveys.test.ts` `bySourcePriority`
on squares and `readSurveys` on a copy of the fixtures and an NC5 folder, in their order, which
drops those two 1:10 000 records; `features.test.ts` a surveyed building's tint the one its
2019 id gave, in any section (the old seed, `-id % 1e9`, breaks 10 of its 12 cases); and, from the
Cisa's part (issue #25), `features.test.ts` a node tagged `natural=peak` kept as a peak whether it
also carries `man_made=cross`, `tourism=viewpoint` or `tourism=information`, while a cross alone
stays a cross and a board alone is dropped, and `walls.test.ts` the real house at (−16499.4,
27539.7) carved by `clipBuildings` so its wall stands at least 1.2 m from Toplecca's unrounded road
(0.9965 m before).
`src/tools/__tests__/shp.test.ts` subsets a synthetic shapefile with `subsetShp` and reads it back,
keeps records by their box and blanks the fields it is told to, and reads a table's NUL padding and
UTF-8.

`src/tools/__tests__/ctr-rail.test.ts` checks the track chaining, the tunnel cut and the clip on
synthetic lines and reads synthetic CTR rail layers (`shapefile.ts` beside them writes those).
`src/sim/map/__tests__/rail.map-test.ts` checks the rail in the built map, line by line: the running
track runs unbroken from the play area's edge to its edge or a terminus, past every station, its
loops (Gragnola's and Pieve San Lorenzo's) ending on it and Gragnola's loop the track by the station
building, every kind one of `RAIL_KINDS`; at grade, the rail meets roads and water only at vertices
they share, level with the road (Via Riolo, Viale 20 Settembre, Via Castel dell'Aquila twice, Via
Nuova, and Equi Terme's foot crossing); no rail, road or water polyline repeats a vertex, and a rail
segment under 1.85 m joins two shared vertices; no terrain stands more than 0.05 m over at-grade
track more than 6 m from a level crossing, nor more than 1 m under it but beside a lower road
running along it (within 30°, its core within one cell), or a road tunnel's bore within `MOUTH`
(5.66 m) of its mouth, whose grid its approach holds (by Aulla station the Lucca–Aulla line runs 5.8
m past the north mouth of Via Roberto Accorsi's underpass 92904277, the mouth's cells at 70.9–71.5
m, the line at 77.9 m); no 40 m chord of any line curves tighter than 200 m (RFI gives 300 m for
the Lucca–Aulla line, but the CTR surveys 212.2 m on the line's approach to
Aulla, way 183923138 at (−11631, 4330), and the rounded tunnel 140772193 curves at 216.8 m; chords
under 40 m see the CTR's own drawing, 191 m at 20 m); two tracks side by side within 6 m stand
within 0.3 m of each other in level (the twin rule's 0.1 m, the 0.1 m rounding and `keepSamples`'
0.03 m on each track); and a parked car's box keeps 2.8 m from at-grade running track and 1.94 m
from a loop or siding; and, since the Cisa's part (issue #25's acceptance), every line climbs or
falls at most the rail pass's 2.5% over any 100 m, plus the 0.1 m rounding, up to the Borgallo
tunnel at the Emilia border, which the general check (4.25% over 8 m) did not cover. On the map
before the rail moved onto the CTR the chain, crossing,
terrain-over-track and parked-car checks fail; the curve check fails without the spline's
reweighting (249 m at the Terma tunnel's south portal); on the map before the switches, the bridges
and the parked cars were mended the repeated vertex (Gragnola's loop at the stub's switch), the
ground (8.2 m under the track north of the Aulella bridge) and the parked car (2.02 m) fail.
`src/sim/rail/__tests__/lines.map-test.ts` holds each line's run-out ([section
9](#9-the-railway-railwayts-platformsts-rail-clearts)) on the stored track vertex by vertex,
straight and level past its end, and over the drawn run (within the bounds, off bridges, out of
tunnels) the terrain at most 0.05 m over its bed and 0.5 m under it (the rail bed's `BED` and
`BANK`, `checkTerminals`): the map before the run-outs had it 16.75 m over the bed 192 m past
Rometta, and 174 m past Pieve San Lorenzo, whose straight run had been at grade inside the hill.
`src/render/__tests__/rail.map-test.ts`, `rail-cesena.map-test.ts` and `rail-l.map-test.ts`, each in
a process of its own, find both rails drawn every metre of every drawn run out of a tunnel, at the
rail head within the bounds (`checkDrawnRuns`; Lunigiana's east one lies in the Lupacino), the last
two with `checkTerminals` on Cesena and the L; each failed on its map before (no rails drawn where
the trains ride; on Cesena and the L the old apron track ran square to the edge, not along the
run-out). In `src/tools/__tests__`, `rail-runouts.test.ts` checks the walk (OSM's way from its cut,
then on at shared nodes the straightest way; none for a cut off the outline or where no piece of the
terminal's way has its cut beside it; through a way the track passes a switch of);
`rail-match.test.ts` checks the matching (a run keeps to its track past a nearer parallel one,
tunnels and track ends stay unmatched), the simplification, the smoothing spline, `insertOn` giving
its id to a vertex already there and `pruneShort`; `conflate.test.ts` conflates a synthetic line
with a tunnel, a level crossing, a culvert, a loop and a siding crossed by roads, the half-segment
guard, Gragnola-style swaps, a line no CTR maps (kept as OSM has it), the CTR's crossing polygons, a
siding the CTR draws from beside its switch (it starts at the switch) and a road that only ends on
the line, moved with it onto the CTR's track where it is nearest, as the driveway 1455968336 at
Santo Stefano di Magra; `rail-spans.test.ts` slides a bridge end to keep its river (and its margin),
adds a culvert, leaves a stream under a CTR bridge alone, cuts at-grade track into the CTR's bridges
and takes one out past a stream crossing under it (`spanned`); `rail-graph.test.ts` cuts a piece at
a switch, finds a line straight through turnouts past a passing loop, a yard and a spur, takes
junction headings over 5 m, and finds no line on a ring, with each piece's kind;
`rail-levels.test.ts` bounds the rail over a tagged and an untagged underpass, under a road bridge,
at a level crossing (no pin) and over a river, a 2 m stream and a 4 m one, and never holds the rail
under the ground where a road bridge crosses it (the road rises over it instead);
`road-levels.test.ts` bounds a road under a bridge by its `maxheight` (4 m untagged) plus the 1.5 m
deck, 2 m either side of the crossing, a bridge or tunnel in an earlier pass by the other road's
natural level, and never a road at grade over a tunnel, binds a road running along under a bridge's
edge, and binds a chain that crosses itself from one natural level, its bridge clear over the road
below; `carriageway-footprints.test.ts` walks and drives such a road, built with its deck, its ground
and its walls, and finds no way up onto the deck, and has a road into a tunnel's mouth take the nodes
a higher road's core holds past its carriageway; `build-terrain.test.ts`, on the built map
within 12 m of the mouths of Sarzana's service tunnel 376037643, found by geometry, has no vertex of
the paths and steps at grade there under the terrain as drawn (within 0.05 m; a path over the bore
keeps its own level, over the mouth's held cut, as the path pass fits it) and none climbing more
than 0.5 m in a metre (read bilinearly, the footways 1462688623 and 1484690678 lay 0.92 and 0.96 m
under it and climbed 1.2 m in a metre); `features.test.ts` folds each link into the class below,
gives a main road its `lanes` width, and makes a motorway, its links and a roundabout oneway and a
motorway's or trunk road's link a ramp, makes no road of a highway line tagged `railway=platform`
(Pieve San Lorenzo's footways; proven red without the rule), keeps one vertex of two in a row on one
0.1 m point (the one another way shares) and drops a culvert but under a bridge; `profiles.test.ts`
levels a tunnel's portals and a bridge's ends with the ground outside them, runs a tunnel the
outline cuts, in two pieces, level from its one portal, carries a tilted bound inside a climbing
tunnel to its portals along its slope, writes two roads' claims into two windows that share a seam
just as into the whole grid, lays a road's bridge of two pieces as one deck (the rail a deck a
piece), opens a road tunnel's mouths at its approaches' level against a road over it and one beside
it, keeps a junction it sets within reach of the short link to a junction set before, and holds each
bound on its own piece where a chain crosses itself (a loop clears its own bridge), cores each piece
at its own width (a wider piece joined on along its chain leaves the grid beside it as it was: with
every piece cored at its chain's widest, as before, it fails at node (0, −12)) and holds a tunnel's
mouths at their approach's width (4 m and 5 m beside a 10 m bore), and runs a chain on from a
start's level (`start`: the first vertex at it, a bore from it level to where the box cuts it, its
claims only where `writes` lets them); `junction-reach.test.ts` keeps a junction within its links'
steepest grade of the junctions they lead to; `rail-bed.test.ts` lowers a grid under a line, raises
the corners far under it but a kept one, moves a window's nodes as it moves the whole grid's, levels
a siding on the line beside it, and moves a run-out's nodes beyond the play area alone (`writes`);
`deck-ground.test.ts` lowers a hump under a deck's slab and no node off it, each node it lowers onto
a whole decimetre, leaves a bank the slab's edge grazes (the ground under the slab goes instead),
brings a hillside down under the road along a deck's end run (the SP59's by Vinca) and clears the
slab past `END_RUN` (4 m) though it first stands clear 19 m in, lowers the ground under a deck lying
on it all along past its end runs, keeps a rail deck's ground off its ballast, lowers the ground at
a joint between two pieces of a deck as under the deck whole (a deck 0.5 m off the joint's level is
no piece of it), and flags the nodes round a slab abeam of its deck or behind its ends;
`carriageway-lid.test.ts` brings a bank's triangles under a road off the grid's lines and leaves
the bank past them and the downhill side, lowers a lump beside a steep road to the road's level
beside it and nothing else, clears a hairpin's lower arm of the slope its upper arm climbs, keeps a
node at its floor (the rail bed's) and brings the triangle's other corners down instead, and lowers
nothing where the terrain stands under every road;
`grid-tiles.test.ts` checks that the tiles' windows cover the grid, neighbours sharing their border
nodes, and that the tile `cellTile` names for a point (on and off the seams and the grid's edge)
holds the four nodes of the cell read there, a point at a corner of Lunigiana's box in a notch
(found from the list: its south-east today) in a tile off the list, and on the L test region's
lattice that its notch's tiles get no window, `listedNodes` holding every node but the notch's
285,000, and that `extendEdges` gives each of those the listed node the game reads there (by its
sides, its corner and its far corner) and leaves the rest; `catchment.test.ts` that a notch's nodes
are outlets, that an inflow from beyond the grid comes in down its stream where it crosses a notch's
edge, 12 m inside the grid, and nowhere at a point the grid holds ground round (red while the build
placed it at its point), that a river cut short of the grid's edge
drains on down the water beyond the cut, not down a side stream beside it, and that water coming in
at the grid's edge is no outlet for the water it joins (each of the two red before the change it
guards) ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts));
`spawns.test.ts` parks cars off running track, off a siding and away from a level crossing;
`platforms.test.ts` clips a platform off a track, a road and a crossing area, makes a strip between
close tracks, a narrow one and one no edge of which comes within 2.2 m of a track walkways, and
leaves out the ground far under a platform's top; `railway.test.ts` checks the speed limits,
crossing boxes and stations; `rail-clear.test.ts` narrows a verge beside a track, leaves one at
another level, in a box or on a platform alone, lets a path use its mapped platform at the platform's track clearance, and throws for a lane; `road-off-track.test.ts` moves a road out to the clearance, takes every road sharing its vertices along (a footway and a private road too), and leaves one clear, on a platform, over a tunnel, at another level, at a level crossing, a path or a dead end's tip on the track alone, and moves a bridge's end at grade but not its deck.
`src/sim/map/__tests__/railway.map-test.ts` checks `MAP.railway`, per line: each line runs terminal
to terminal or to its terminus, its pieces sharing their end vertices bit-identically, every running
piece on one (today the seven: Lucca–Aulla from the outline at Pieve San Lorenzo to its terminus at
Aulla Lunigiana, and the six OSM's train routes run from edge to edge, [section
9](#9-the-railway-railwayts-platformsts-rail-clearts)); the lines that share track share it one way
round (`checkSharedTrack`, in place of the one line's `checkNoSharedTrack`); a terminal's sample at
s 0 lies within 1 m of the outline (the SS62's case, 0.94 m); the speed limits cover each line but
over track OSM tags none in a station or on a crossover of 150 m or less with another track within 6
m of it all along (the Parma–La Spezia's 106.6 m at Vezzano Ligure's west throat), 80 or 85 km/h but
in the Galleria del Lupacino (OSM's 140), 80 km/h from Equi Terme's stop to Gragnola's; the
stations lie along their platforms, a station extending up to 450 m and its node by its line or by
one of its platforms, a platform's axis on the line at each one's middle, or an island's far edge
within a train's step of it, its axis on the track across it; the platforms are pinned, raised and
walkways, Aulla's six the CTR's AGE#173–175 and OSM's 5–7; each crossing
box's nodes are vertices of its road and of the rail, the line's s on one of them (a box on a loop
alone, Pieve's foot crossing, names no line), and every vertex an at-grade road shares with at-grade
rail is in a box; the platforms stand 1.55 m or more from every track and 0.44 m or more past every
carriageway's edge (0.5 m less the rings' 0.06 m simplification), their top the rail head plus 0.25
m (Gragnola's walkway 0.02 m) and `groundZ` on them their top or the terrain where that is higher,
or a footway OSM draws along one up to 0.06 m plus 0.75 m × 8%, 0.12 m, over it (Fivizzano-Gassano's
0.09 m; Rometta's 0.106 m at a 6.1% cross-fall, footway 1352994572 at (−5638, 4445)); the line's
grade changes by under 4% over 20 m, and under 2% through a level crossing; through its tunnels each
stretch of 100 m or more (the whole of a shorter tunnel) climbs or falls 2.5% at most, 0.1 m more
for the bed's rounding (issue #17: the Lucca–Aulla line passes 2.5% over 50 m at the Aulla tunnel
140772193, within that rounding); and it runs on
over lucido's seam with fivizzano at Gragnola, between stations, within 2.5% over 100 m either way.
Monzone's platform tops fall 0.23 m along them, the LiDAR ground 0.35 m (`station-checks.ts` fails
past 0.15 m against it: they rose 0.51 m while the rail kept a deck a piece).
`src/sim/map/__tests__/levels.map-test.ts` checks what the level rule (`onOneLevel`, 2 m, in
`src/sim/one-level.ts`) rests on, on Lunigiana, Cesena and, when built, the L (in CI
always): wherever two ways cross on two levels with no node in common, but a crossing on a path's or
steps' bridge or tunnel no fit of the path pass could clear from its ends at grade ([Known data
limitations](#known-data-limitations)) (a road, path or rail bridge over a road, a path, steps or
the rail, or a road, a path or the rail over a tunnel: `passesOver` in `road-levels.ts`), unless
both are the rail, the way above stands more than 2.5 m over the one below between any two of their
points within 5.53 m of each other and of the crossing, so a deck's slope toward its end counts
too. Two ways it reads as on one level, not two (issue #247): a path or steps at grade inside the
carriageway of a road at grade that a path's bridge leaves from (`besideRoad`), and one that runs on
the top of a bridge over water, within 0.2 m of it all across (`runsOver`); one anywhere between
that top and the clearance fails.
A way at grade is read where the game stands on it, its profile but never under the terrain's mesh
(`roadZ` in `ground-model.ts`; the mesh as `latticeGround` draws it from the file's nodes): read on
its profiles alone, the check passed the A15's steps 374756566 at 4.00 m under its deck and Via
Mazzini at 4.30 m under the Via Cittadella arch, where someone on them stood 2.35 and 2.58 m under
them, and it reads the track 140773011 2.65 m over the Lucca–Aulla line's tunnel 140772193 (2.49 m
on its profile), whose ground stands over its profile there (issue #20).
That reach is the farthest of how far from a car's axis the person who gets into it stands
(`ENTER_GAP` and the bus's half-width, 3.275 m), how far from its middle a vehicle reaches into a
driver's path, where the driver reads its level (the bus's half-diagonal, 5.53 m; the truck's 3.99 m
before it), and how far apart two bodies touching are read, each on its own axis where they touch
(two buses' half-widths, 2.55 m); a vehicle a person or an animal may run from is read on its axis abeam them, and past its
bumpers on its axis's line too; a train's car is read at the rail head under its middle, which the
line's 2.83% at most keeps within 0.28 m of the rail head where it reaches the path. Paths over
paths count since people step apart only on one level. The 0.5 m over `ONE_LEVEL` covers the
surfaces' lifts over their profiles (0.06–0.24 m), the 0.1 m rounding and a truck's wheels rolled
25° (0.16 m). A rail tunnel is not bound under the natural level of a road at grade over it, as a
road's tunnel is: the bound bent the line 4.1% over 20 m, past `railway.map-test.ts`'s 4%. Crossings
that keep less are listed by OSM id ([Known data limitations](#known-data-limitations)), and each
must still fall short, so a fix drops it from the list: Cesena's one, Via Piazzale Sanguinetti
(55016697) and its car park ramp 68296970, went when the ramp's bore came to dip under the street
(issue #20), and Cesena lists none now. Via Bassagrande's bridge (463589363) over the path along
the Fossa Maestra's bank (326011444) clears, as the canal beside it keeps the path from dipping
under the deck (issue #20, [section
7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
and `levels.map-test.ts` lists no crossing of the coast.
The knot by Aulla it listed, the footway 1311831119 over the tunnel 1311831121, clears ([Known data
limitations](#known-data-limitations)). Issue #20's build left more short on Lunigiana, listed by
the user's choice after three rounds of fixes; each clears since (issues #244 and #247), so
`KNOWN.lunigiana` lists none of them. The bus's reach (issue #174)
adds one, still over the 2 m rule but within the 0.5 m margin where the bus's end reaches: the
SS63's bridge 48966619 2.26 m over the SP25dir (883152665); and since the terrain was brought under
the carriageways
(issue #211) one more stands inside the margin, the track 140773011 at grade 2.35 m over the
railway's shallow bore 140772193 at
(−11811, 5263) ([Known data limitations](#known-data-limitations)). The A12's foot and cycle bridge
at Luni (ways 522153379, 522153380 and 522153381) and the footway tunnel 757275375 under Via Palmiro
Togliatti (381510717), straight between their ends at the terrain's level until the path pass fitted
them, now clear what they cross. A part's crossings are listed only where the user chooses it once
the rounds of fixes have left them, as for Sarzana's ([standards/map.md](standards/map.md)). With
the SR445's viaduct west of Gragnola lowered 4 m in memory, it falls short at 1.94 m over the
residential road under it. Only crossings are visited: where a deck lifted 2.5 m or more over the
terrain overlaps another way's carriageway in plan without crossing it and the two stand 2.5 m apart
or less, that way meets the deck there, within 25 m of a node they share, or else joins its approach
within three joints and comes within 4.8 m of its end: on its level there.
`src/sim/map/__tests__/joints.map-test.ts`, `joints-cesena.map-test.ts`, and `joints-l.map-test.ts`
(each region in its own process, the test region skipped without its build but required in CI) check
what a driver's level rests on where its way meets a bridge's deck or a tunnel's floor: at every
joint where a Panda may drive from a road onto or off a bridge or a tunnel, or from one bridge way
onto the next, with no junction and no turn of 30° or more, a driver standing on its lane up to 40 m
before the joint reads a Panda standing in its lane past it, together up to 40 m apart and every 2 m
along both, on its level, rolled along the arc it steers to it (`onPathLevel`, where that arc keeps
to the carriageways; `joint-checks.ts`). 40 m covers a Panda at the primary roads' 16 m/s, which
starts braking for a car standing 27.1 m ahead. Read nearest the driver's ground carried along its
lane's slope, the check failed on every region (the SR445 coming down 15% onto its viaduct from the
east among them); rolled, it fails on none. Pieve San Lorenzo's underpass (756577583), listed till issue #20's
round of fixes, reads on its level since, and Via Alta's bore 106907873 into 107843275,
under the service road 378584357 at grade 2.5 m behind its south mouth, since a road at grade over a
tunnel's approach with no junction with it is another level (issue #24,
[Footing](gameplay.md#footing)): the rule that cleared the SS62's approach 607889306 into its bore
697287834 by Pontremoli, under the unclassified 81987566.
`src/sim/map/__tests__/clearance.map-test.ts` checks the clearance rule on the verges people walk
(`walkSide`) and the lanes cars drive (`laneSide`), and that no parked car stands within 20 m of a
crossing node; on a map built without the narrowed verges and the parking rule, both fail (Piazza
Paolo Sist at 2.75 m and Via Riolo at 1.92 m, a car 19.4 m from Viale 20 Settembre).

The part tools ([Adding a part](map-parts.md#adding-a-part)) are checked offline in `src/tools/__tests__`:
`cartoteca.test.ts` parses GML and GetFeatureInfo answers trimmed from real ones (a hole, a
multipolygon written as one `ms:GEOMETRY` per polygon, a tile in lots 004 and 006; section 249030's
editions of 1995, 2010 and 2021, its DXF and EPSG:3003 links passed over; Minucciano's two DBT
surveys; an answer with no href, no licence or no block), builds the archive URLs (and throws on a
malformed name) and `gfiUrl`, blanks the surveyors' names of a mapped area leaving its main file
byte for byte (`withoutSurveyors`, on a dummy name), keeps the records whose box meets a box, edges
included (`meetingBox`), and keeps `insidePoints` inside a wedge, a footprint with a hole and one
under 100 m tall; `dtm-mosaic.test.ts` pins `lucido`'s crop to the formula `fetch-rt` used before
parts and reads a synthetic grid; `net.test.ts` serves a local HTTP server to check the
`User-Agent` and the immediate 4xx, and `net.long-test.ts` (`pnpm test:long`) the retry of a 5xx
after 2 s; `manifest.test.ts` pins `lucido`'s sheets, LiDAR tiles
(2010's before 2012's), 10 m DTM, surface-model elements and sheets of 2009, with no CTR 1:10 000
or DBT, and reads a manifest
written before the newer lists as listing none of them, and refuses one listing Minucciano's two
DBT surveys but reads one of them alone; `fetch-rt.test.ts` runs `fetch-rt` and checks that it
refuses a test region with no terrain of its own, the L, before any request; `pick-sheets.test.ts`,
`pick-lidar.test.ts` and `pick-diff.test.ts` check the area rule, first wins, the holes and the
surface model's elements over them (`inHole`) and over any cell the tiles need (`inTiles`, for the
canopy) on synthetic grids, and `pick-lidar`'s mask against `tileCrop`'s
seeded crop on an L's tiles (a cell is left to the replay exactly where the crop leaves it to the
LiDAR, the notch out though its tile's file holds it), the earlier parts' tiles before the
candidates and a cell out of the replay never counted, each proven red; `rt-index-file.test.ts` the
index's box (lucido's its rectangles' to the metre, Fivizzano's rectangles' reaching their tiles'
cells, a test region's with terrain of its own its rectangles', the coast's until it retired) and an
index a metre short of it on any side refused; `dtm-tiles.test.ts` a part's tiles and their cells
(`partTiles`, an L's notch tile none) and the
tile files a folder holds (`tileKeys`); `fetch-dtm.test.ts` the seeded crop (`tileCrop`: a held
cell's height and source, a needed one empty, the rest out), the chain filling it without taking or
meeting an out cell, `writeTiles` keeping a file's cells and adding the means of those it lacks,
and the source it records: a file it adds cells to keeps the earlier source with its own after it
for the cells it lacked, a new file its own alone (proven red), and one it adds no cell to left as
it is, its sources' names not written again in today's order (issue #20); `dtm.test.ts` `readTiles`
on two tile files side by side, the box over the first and half the second: the shipped map throws
naming a listed tile with no file, and a tile and the EPSG:3003 cell its file lacks inside the box
(not one past it, which a scan of the whole file would meet first), and a test region builds on the
files there are, a cell none holds drawn on from the edge, each proven red with its guard taken out;
`rt-cache.test.ts` that `fetchZip` extracts an archive again when the OS purged some of its folder's
files; `fill-chain.test.ts` bends a filler into a 100 m hole of a tilted LiDAR (no step over 0.1 m
at its rim), carries a 20 m ripple the lattice cannot fit through the band, keeps a filler to its
`where` and its data, bends a second filler onto the LiDAR and a first filler a cell off it, and
keeps a filler with a `fade` to its own heights 1.3 km from a strip of LiDAR, where unfaded it is
lifted onto the LiDAR all over (proven red with the fade ignored; `fill-chain.long-test.ts`: a 5 km
hole, no step over 0.1 m at its rim); `terrain-sources.test.ts` reads ASCII grid windows (corner and centre
registered), a GeoTIFF in EPSG:7791 and Liguria's in EPSG:3003 (GeoServer's own keys and model
transformation, `fixtures/lig`: the 200 m square of the DTM by Piazza Matteotti and two crops of it
that overlap, each as the WCS gave it; its rows rising north as the town does), a 7791 file and
another transverse Mercator under GeoServer's keys (its false easting moved) refused as 3003, the
two crops pasted into the square (`ligRaster`), `unround` (a rounded slope straight again within
0.12 m, every cell within 0.5 m of its whole metre, a plain flat, a cell without data left out), the
WCS request, the projection lattice (within 1 mm; the box round its corners within 0.01 mm), the
open ground and the canopy filter (a tree with its fringe, a pit, scraps and strips narrower than
the square, a slope left alone, the smooth edge of a wood wider than the square, which one pass
left standing over the clearing, and the open ground past the 10 m DTM's edge, all proven red);
`liguria.test.ts` the WFS's count and pages, sorted,
from each `startIndex`, the land use's CQL filter, `fetchWfs` reading three pages and refusing a
short answer, a repeated or
unsorted row, a count that moves while paging and an answer with no count, the polygons on whole
centimetres, `nc5File` clipping the mapped area alone and keeping a building past the box whole,
`udsPolygons` (a fourth-level code kept whole, Z dropped, decimetres; a code outside the classes
refused), `staleCrops` (a `.DS_Store` left alone, proven red), `beyondCoverage` (only the
empty-subset 404), the crops of `dtmTiles` covering
`fetch-rt`'s crop of a tile-aligned part 6 km tall, of an L with its notch and of Sarzana's town's
rectangle with terrain of its own (proven red with the tiles of the rectangles alone), and of a
Lunigiana part's tiles' cells in a box grown past its rectangles, Fosdinovo's in Sarzana's grown
box, its row −4 whole and `HALO` into row −5 (issue #20), and the DTM's crop on the lattice's
edges, each edge 3 m inside its line, refused past 512 cells; `ucs.test.ts` the land cover in
EPSG:3003 and 25832 by each file's `crs`, the classes by three digits (5121 a lake, 5111 left out)
but Liguria's fourth-level overrides (`kindOfCode`: 2211 an olive grove, 2212 left out, 2231 an
olive grove by its 223), a polygon two files hold read once, a multipolygon's every polygon, a file
in another CRS refused, a wood cut on the 500 m squares, each piece 4 m past its square, filling the
whole wood's pixels but within 6 cm of its edges, an open cover kept whole, and a clearing wider
than a piece kept clear whichever vertex its ring starts at; `fetch-lig.test.ts` the tool's refusals of two parts and an unknown one
before any request; `crs.test.ts` inverts `utm32ToLatLon` within 1 mm, on Liguria's side too; `footprint.test.ts` the
edges of an L and of a mask (a slanted edge's bearing, a seam along a neighbour's rectangle or
mask, an edge cut where a neighbour's mask stops), clusters, a road that leaves and comes back,
across a mask's slanted edge too, one out through a seam that never leaves, one that runs off the
query box (unresolved) and a mistyped flag; `footprint-report.test.ts` lucido's report and two
unmasked parts' as they were before masks were judged, a road out and back through a neighbour,
a masked part's findings on its slanted edge, and the elements it reads from OSM
(`footprintElements`: the places, building centres, and driven and walked highways the Overpass
query selected, not a square, an area or a proposed road); `osm-box.test.ts` the scoping tools'
OSM reader on fixtures, with a fake `/map`: the `/map` boxes of an extract's lock source, nothing
asked inside a pinned extract's boxes (nor for an edge within 0.1 m of one), only the rest asked
and merged, the whole box with no extract, the relations meeting the box by a member way or node
with their held member ways when asked, and `wholeRelations` asking only for an incomplete one;
`fetch-osm.test.ts` the split on HTTP 400 with a fake server, the part its arguments name
(`partToFetch`: a Lunigiana part, Cesena's one part, a missing or unknown key), the refusal of a
test region's part (before any request) but the coast's, the boxes it asks for (`partBoxes`: each
rectangle of a part's tiles cut to its box plus 100 m, lucido's the box its pinned extract's source
names, the L's six tiles two boxes, not its notch's two), the ground it asks for (`partGround`: a
part's own tiles cut to the grown box, then the strip the box adds to an earlier part's tiles, a
tile no rectangle meets in neither), that the extracts the lock records hold the ground of every
listed tile in Lunigiana's box (red on Fivizzano's extract over its rectangles alone);
`osm.test.ts` the merge of a region's parts' extracts (`mergeOsm`,
`readOsms`: the first part's element of a duplicate id kept, each kind ordered by numeric id, not as
strings, and one extract read back in its own order); `coverage-grid.test.ts` and `coverage.test.ts`
first wins, the tally, ring assembly, no picks, a WFS error answer never cached, a mask's play area,
each fill source read from the nearest cell of a tile file (none where no file holds one) and no
fill columns while a play-area cell has no terrain, each proven red; `ortho.test.ts` and
`ortho-wms.test.ts` the pixel mapping, tiles, licences (an unlisted sibling flight is look only)
and an error answer for capabilities; `playtest-cli.test.ts` the spots and the command line (shots,
frames, perf and drive with their defaults and flags); `playtest-frames.test.ts` the frames' page
script compiling, its report and its PNGs; `playtest.test.ts` the spot script;
`playtest-drive.test.ts` the frame stats, the road chained through shared ends from the free end
nearest the start and at a fork toward the goal, the page's drive script (run in a `vm` against a
fake `gta`) and its report (the SP59 itself is `playtest-drive.map-test.ts`'s, above, as it reads
the whole map's roads); `cdp.test.ts`, on a fake Chrome, a command's own timeout and the socket
closed when a tab cannot open; `map-diff.test.ts` each category's change on small maps, a key it
does not compare, walls and trees in another order (the fewest moved counted, copies of a removed
segment left out), a tree on a spot both maps plant with another id there, buildings equal but for
their id as one `ids:` line (a farm on one no difference; one
that also changed removed and added; pieces sharing an id and identical copies paired one to one in
order), a wall that only took a level as another wall, a map from before the outline and
`--except`, and its run on a stamp it cannot read; `map-diff-args.test.ts` its command line;
`map-stamp.test.ts` the stamp's commit, its dirty flag (an uncommitted change to a map input and to
no other file, an untracked one included under a config that hides them, a `data/raw` file missing
or off its lock, and an input edited while the build ran, committed or not, but no other commit),
its line and the map inputs two commits differ in (a part's manifest deleted included);
`tuple-index.test.ts` the hash
index (`pnpm test`) and `map-diff-dense.long-test.ts` a map of 2²⁴ + 2,000 trees against itself and
one tree more (`pnpm test:long`; `node --test` on a bare directory of tests does not work on Node
24, "Cannot find module": give it the glob `"src/tools/__tests__/*.test.ts"`); `geometry.test.ts`
`clipRing` to a box and `endsUnder`, the ends of a line under a deck between its ends (red as the
ditch under Via Pratolino's bridge, issue #20); `trees.test.ts` the tiles' scatters merged by id
against the scatter of their whole box (with two lattice points rounding onto one spot from either
side of a seam, and treetops' trees on the seams), a tile's trees and ids when the region's box
grows, the lattice standing where the pinned canopy is 3 m or more whatever the land cover and
nowhere under, a lone crown getting its tree at its treetop (of two within 6 m the higher, of two as
high the first in id order, of two 8 m apart both) and a hedgerow's crowns theirs, no stream growing
bank trees and its bed keeping the canopy's trees off, the water areas, the sand and the pistes
keeping the trees out while fields, gravel and rock no longer do, the flat canopy growing a forest's trees in
the conifer and mixed woods and none under an area drawn over one, a pinned canopy standing instead
of the flat one, the trees keeping off the roads, water, rail and buildings beyond the play area,
the last treetop cell's tree getting the largest id (its look's seeds below 2³², a cell further
throwing), and the olive groves' own 7 m lattice (ids from `OLIVE_TREES`, each olive 2, 3 or 4 m
into its cell, an olive over a wood or a field and none under a park, olives where the canopy is
1.5 m to under 8 m and the wood's trees from 8 m, the same olives as the box grows and across the tiles, the
last olive cell's id an int32 and a cell further throwing); `canopy.test.ts` the steps (half metres
rounded down, 127 m at most), the reader joining a block from the tiles' files (none where a tile
has no file and no part fetches it, an error naming the file where a part does), a pixel's height as
the highest of its four 1 m cells over the terrain (a pit and anything under 1 m 0, no data 255),
and a fetch that keeps the pixels a file holds and a second that adds none; `region.test.ts` the
regions' parts, bounds, tiles and tree anchors, `ligDir` a part's folder under `data/raw/lig`
(Sarzana's, the part with most of its ground in Liguria), each tile of Lunigiana's box listed where
a part's rectangle meets it, the OSM extracts each region's build merges (`osmFile`, `osmFiles`:
every part's in `PARTS`' order, a test region Lunigiana's parts'), `checkMask` on a diagonal mask in
an L and on each fault (too few vertices, off 0.1 m, clockwise, a repeated vertex, a fold, a
crossing, a strip under 2.6 m wide (a slit of outside, a spur of play), a vertex or an edge outside
the rectangles, a mask round a gap in a donut of rectangles), and Comano's mask playing 20 m round
Monte La Nuda, Monte Alto and Punta Buffanaro with the Tuscan crest beside them and the yard between
the Passo del Cerreto's house and shed (each red on the bends before the review of #23), and the
Cisa's mask playing 20 m round its five border landmarks, the Passo della Cisa's 11 houses and the
SS62 to the last of them, and the far point of each of the 13 farm-track loops it bends round (each
red on the mask without its bends), and Zeri's mask playing 20 m round each of its four border
landmarks and Monte Colombo; `play-area.test.ts` the outline of one rectangle (south, east, north,
west), an L of two, overlapping rectangles, rectangles sharing a side, a diagonal mask, a mask and a
rectangle crossing off the 0.1 m lattice, a hole, two rings touching at a corner and a hole touching
the outer ring or another hole at one, `onOutline` finding rail ends rounded off a slanted edge, the
notch cutting a line in two with ids kept and cuts id-less, each piece's start along the whole line
(`clipPieces`), a line past the L's inner corner (or a mask's slanted one) within a micrometre
staying whole, a cut on the 0.1 m point of the vertex beside it taking that vertex's place (leaving,
entering, a dip into the play area on one point, the pieces beyond it), so that no piece, rounded as
the map ships it, repeats a vertex, Lunigiana's outline one counter-clockwise ring from its lowest
(y, x) vertex, lucido's seams inside it, the boundary of the parts' union exact at the seams (every
10 m along it ground in play half a metre to its left and none to its right, and every 10 m along
each part's side either the outline or ground in play 0.1 m to both sides, so no slit or sliver
along a seam passes), and every 300 m across the box in play where some part's own mask (or
rectangles) holds the point, within a metre of the outline aside, and clipping to one rectangle
against Liang–Barsky on 4000 random lines and lines through its corners, and `crossingsOf`'s cuts
equal to a walk over every edge's, to the bit, on a jagged ring off the lattice and a segment a hair
under a notch's floor across a band's edge;
`src/sim/map/__tests__/outline.test.ts` `insideRings`'s margins round the L's inner corner, a
clockwise hole, its answers on a winding ring of 449 vertices and a hole of 100, on and round each
vertex and at random, equal to a walk over every edge (it tests only the edges in the point's
bands), `edgesAcross` giving every edge whose y range meets the rows asked (the edges a segment's
cuts are looked for on), and `edgeDistance` beside and past an edge; `walls.test.ts` the outline walls
closing the L and a rectangle's running south, east, north, west, and a guard rail kept whole along
its road inside its w/2 but opened where a drivable road's middle 1.2 m reaches it, to the last free
0.25 m sample, as OSM's by Tendola needs, while a wall drawn the same, standing in the road, goes;
`parapets.test.ts` a deck's parapets closed over a road 7 m under it at the deck's top, 150.2 m, and
open where a road on its level joins it from one side alone, on 0.1 m and in pieces of 16 m at most,
closed by that road where it runs at grade over a bank 3 m and more over the deck's level, and
`parapetFaults` finding the opening the old rule left over the road under it, a parapet across
the joining road and the parapets with no level over the road under it, and passing a parapet that
ends where a road at grade climbing with the terrain leaves the deck's level while failing one
closed along all of it; `deck-walls.test.ts`
`traceContours` ringing a disc anticlockwise on its circle, and over a valley under a deck the walk
walls crossing its line where the ground stands 2.7 and 0.5 m under its top and running along it at
its walkers' reach, every wall 2.5 m or more under its top and within 2 m of the ground under it,
none on the road carrying on from its ends, a footpath 2.5 m under it keeping a walled corridor and
one 1.2 m under it opening the walls across it, and the walk walls ringing a platform under the deck
1.16 m under its top.

`node src/tools/preview-map.ts [pxPerM=1] [minX,minY,maxX,maxY] [out.png]` draws a top-down PNG of
the built map, its trees, walls, roads, buildings, water, areas and barriers read whole from the
tiles, joined in the whole map's order, which its alpha blending follows (the running line dark,
loops and sidings purple, rail bridges with a pale deck, platforms pale, walkways sandy,
level-crossing nodes white): the same PNGs, byte for byte, as when it read the vectors from the
global file. It writes `.research/map-preview.png` by default.

`node src/tools/canopy-gate.ts [--lot <lot>] [sheet…]` measures the canopy gate (the canopy's
source entries in [section 1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)) for
a step of the canopy's chain: CHMv2's, or with `--lot` the LiDAR step on that lot's sheet, on 23d36,
23c04 and 25b07 by default. It reads each sheet's frame from the cartoteca's LiDAR index
(`rt_cartoteca.lidar2k`, filtered on the sheet), the 2021 surface model's step over every Lunigiana
manifest's `canopy` elements as the reference, less the terrain of `data/raw/rt/dtm`, and the built
Lunigiana map's land cover for the woods, so it runs after `pnpm fetch-raw` and `pnpm map`; it
downloads the elements, the lot's archives and CHMv2's windows as the fetch does. Both sides are
pinned as `fetch-canopy` pins a tile's pixels, and a pixel counts where its centre lies in the frame
and both measured it; it prints how many pixels the candidate left unmeasured, each sheet's two
shares on the whole sheet and outside the woods, then the verdict (`passes` in
`canopy-gate-report.ts`, whose test fails a WorldCover-like source).

## Adding a part

The map grows one part at a time. The [map-part skill](../.claude/skills/map-part/SKILL.md) holds
the steps each part follows, [New map part or biome](standards/map.md#new-map-part-or-biome) their
rules, and [map-parts.md](map-parts.md#adding-a-part) what those steps rest on and the tools they
run.

## Known data limitations

- **Cesena's footbridges and two of its tunnels stood too near the ways they cross for the level
  check.** Measured before the paths' and steps' bridges and tunnels were fitted (issue #19), when a
  footbridge ran straight between its ends at the terrain's level
  ([section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)):
  within 4 m of where they cross, 57046028 stands 2.17–2.34 m over Viale Europa and Via Arturo
  Carlo Jemolo at (−296, 563) and 2.18 m over the path beside them, 137735218 and 137735231 1.90
  and 1.68 m over Via Riccione at (−684, 470) and (−687, 485) and 1.09–1.64 m over the Ciclovia del
  Savio and Via Riccione's footway at (−680, 471), (−663, 477) and (−665, 492), and the Passerella
  dell'Ippodromo 23775268 2.27 m over the path under it at (−683, 1001); the path bridge 683510421
  even lies 0.72 m under the Sottopasso Cervese, the path it crosses at (763, 629). The pedestrian
  underpass 69488617 runs 0.68 m under Via Giuseppe Di Vittorio at (−1243, 440), and the car park
  ramp 68296970 stayed at its square's level, 0.24 m over Via Piazzale Sanguinetti at (586, 579),
  until a tunnel took its bound from a road at grade of its own pass over it (issue #20). Within
  2 m the level rule takes the two ways for one level: from the footbridges over Via Riccione, or
  the underpass under Via Giuseppe Di Vittorio, a person can get into a car on the road
  under or over them, and a car on the road brakes for someone on the footbridge over it or in the
  underpass under it, can hit them, and they run from it; on the footbridges and the paths under
  them people step apart as if they met (`levels.map-test.ts` lists each crossing by its two ways'
  OSM ids). The path pass now fits them over and under what they cross, and Cesena's 683510421
  stands 4.5 m over the Sottopasso Cervese (22776463), which lay 0.72 m under it;
  `levels.map-test.ts` leaves out a crossing on a path's or steps' bridge or tunnel that no fit of
  the pass could clear: from each of its ends that meets a way at grade, at 30% (`RELAX` ×
  `PATH_PASS.grade`), measured from the crossing and from 3.49 m (`REACH` − `STEP`) back toward
  that end; the way at grade it crosses, a path or steps the pass fits from its clearance there
  (issue #20), from each vertex it shares with another way at its class's `APPROACH_GRADE`, as far
  as a vertex pins it, and any other way at its level. Read rigid, the paths at grade let the check
  leave out crossings the pass fits, and two of its bugs behind them (the looser of two clearances
  on one sample held, and a bound past a deck's end). On Lunigiana two are left out so: the
  footbridges 1392737825 and 1392737826 over Via Torrione San Francesco (48560613, −0.10 and 0.42 m
  apart), whose low ends, pinned at the ground, and the street's node 2.6 m off, shared with the
  path tunnel 850576029, hold within 2 m of one another; none on Cesena, the L or the coast. The
  knot 1311831120/1311862950 by Via Cospedo, which it left out at 2.40 m on its profile, stands
  2.79 m apart on the ground; the steps 717897184 and 717897185 clear the path 717897178 by 4.0
  and 3.9 m.
  `KNOWN` listed the coast's 463589363/326011444 (1.93 m on the test region), whose bank path the
  canal beside it kept from dipping under the deck, which clears on the shipped map (4.09 m), and
  listed Lunigiana's micro-mapped knot 1311831119/1311831121
  (0.40 m), whose approach leads from the bore's end 0.7 m away: since a path or steps at grade
  crossing a deck or a bore is fitted from its clearance there before the approaches (issue #20),
  it clears 4.0 m.
- **Cesena's car park ramp drops into a garage mapped at grade.** The ramp 68296970, a straight
  36 m bore (`tunnel`, `layer` −1), runs from the access road 68296965 down under Via Piazzale
  Sanguinetti (55016697) into the car park's aisle 68301723, which OSM tags `layer` −1 but no tunnel
  or covered way, so the build lays it at grade. Since a tunnel takes its bound from a road at grade
  of its own pass over it (issue #20, [section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
  the bore keeps the clearance under the street, 22 m from its north mouth and 14 m from its south
  one, and so lies at 29.3–29.4 m, both mouths 6 m under the ground: the access road falls from
  35.4 m to 29.3 m in its 12.7 m (48%, a service road's limit 20%, 30% relaxed), and the aisle
  climbs back 5.3 m over its first 30.5 m (17%). No straight bore under the street meets both roads
  within their grade; before, the ramp ran at the square's level, 0.24 m over the street. Cesena has
  no class-grade check. A garage's aisles tagged as a tunnel, or a bore fitted sample by sample as
  the paths' are (`ramps`), would let the ramp descend inside its bore.
- **Via Gioco di Sopra at Gragnola runs through a garage.** OSM maps the road as a 52 m tunnel
  (261445424, `layer` −1) under Via Nuova and the railway, its west end 4.5 m north of the road,
  through the garage beside it (2019 CTR −284056253205744, which stands where the 2010 and 2024
  orthophotos show it), so the build opens that mouth as a covered way under a house. The line
  also gives the road its 10.4 m: of its 9 width stations, 7 cross Via Gioco di Sopra's own surface
  at grade on a slant and 2 stand on Via Nuova's. The 2019 CTR and LiDAR show two bridges, not a
  tunnel: Via Nuova's deck (`AVI` `Livello` 102, `Sede` 063, about 10 m) and the railway's (about
  9 m, which the build already makes a bridge), with about 20 m open between them at the road's
  level, and OSM's east end lies about 12 m past the rail bridge. Fixing it is an OSM edit (issue
  #128): Via Nuova and the railway tagged bridges over the road, the road no tunnel, its west node
  moved onto the road.
- **Sarzana's part keeps the failures three rounds of fixes left, listed** (issue #20). After three
  rounds of general fixes, the user chose to list what no rule of the build clears on Sarzana's
  part as known limits: each check names them by OSM
  id, each of which must still fail, so a fix drops it, while any other failure still fails the
  check ([Checks and tools](#checks-and-tools)).
  - Two crossings stand within the level rule's reach (`levels.map-test.ts`'s `KNOWN`), the four
    where the level rule took the two ways for one level cleared since (issue #247). The bus's 5.53 m
    half-diagonal (issue #174), past the truck's 3.99 m, reaches one, still over the 2 m rule
    but inside the check's 0.5 m margin: the SS63's bridge 48966619, which the bus drives, 2.26 m
    over the SP25dir (883152665). The other is the track 140773011 at grade 2.35 m over the railway's shallow
    bore 140772193 at (−11811, 5263), its profile fitted under the terrain that stood over it there
    and held it 2.5 m up.

  Pieve San Lorenzo's underpass (756577583), whose joint with the road out of one mouth
  (1191727402), 0.9 m over its floor, `joints.map-test.ts` listed before, reads on its level since
  that round.
- **Pontremoli's part keeps the failures three rounds of fixes left, listed** (issue #24). As for
  Sarzana's part (above), the user chose to list what no rule clears after three rounds of general
  fixes: each check names them by OSM id, each must still fail, so a fix drops it.
  - Via Ai Cappuccini's bridge 285979342 by Pontremoli's station stands 5.25 m over the rail
    54568025 at (−19569, 23882), where `profiles.map-test.ts` asks 5.4 m: a straight 16.9 m deck from
    the junction the oneways 215519481 and 542097006 pin on the bank of the tracks' cutting, 4.9 m
    from the rail, to its east end at 241.2 m, which the junction-reach limit (the rail and 5.5 m,
    less the class's grade back to the end, [section
    7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts))
    leaves 0.15 m short; over its twin 417607892 it clears (5.58 m). Held at the full clearance at
    both ends of every bridge over the rail, it cleared, but Cesena's viaducts over its tracks rose
    up to 4.4 m.
  - The rail 417863522 stands 1.0 m over the ground at (−21000.4, 23949.6), 0.5 m past the east
    end of its bridge over the track 210633854's bore (`rail.map-test.ts`): the Fosso dell'Ardoglia
    (788274659, sized 4 m) runs under the bridge at 58°, and its bed node (−21004, 23948), 2.2 m
    off its line, which no claim writes, is a corner of the 4 m cell the at-grade track enters.
    The 2023 orthophoto shows an embankment unbroken past the bridge.
- **The coast's part keeps eight limits that no rule for every feature alike clears** (issue #21).
  The checks list the first five (by OSM id where they read features, each of which must still fail,
  so a fix drops it, while any other failure still fails the check: [Checks and
  tools](#checks-and-tools)), the footprint critic the next two and the playtest the last. The
  part's first build listed four more, which rules for every feature alike cleared: the footway
  677363075 under the Genova–Pisa's two bridges 126256406 and 236531210 (the rail bed's hold of a
  path's cut under a deck), the residential road 45482721's wall (the opening of a deck's walls),
  the outline junction of 159555354 and 596454748 (the traffic graph's clearance) and the tertiary
  1022894442 (a deck's hump over what it crosses), each described where its rule is, [section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  [Walls under the decks](#walls-under-the-decks) and [section 11](#11-road-graph-graphts).
  - **Cà della Vacca's parking spot is Castelnuovo Magra's** (`map.map-test.ts`'s `NO_PARKING`). Cà
    della Vacca (616625011, Fosdinovo's part's) has one kerbside spot, (−9181.1, −5934.1), 401 m
    from its node inside its 440 m disc, which the district of Castelnuovo Magra now names: the
    town's node came into play 1.3 km south and its 1,170 m disc, fitted to its buildings out to
    `TOWN_REACH`, holds the spot at 0.85 of its radius against the hamlet's 0.91. Three rounds on
    the fit (`districts.ts`) did not clear it without pulling every town's disc in: `TOWN_REACH`
    1000 m names the spot the hamlet's but takes Sarzana's disc from 1,090 to 830 m and Aulla's from
    1,030 to 840 m, which the user's 1200 m gave back (issue #19), a village cap of 500 m changes
    neither disc, and a town cap of 1100 m leaves the spot the town's (0.909 against 0.911) while
    1000 m cuts Sarzana's and Aulla's to 1,000 m. The check asserts it still has no parking.
  - **Tenuta di Marinella is out of the traffic's reach** (`map.map-test.ts`'s `VILLAGES`). The
    hamlet (OSM 1200249176) stands 233 m from the nearest traffic, so it is left out of the list;
    the part's 33 others meet its 80 m.
  - **Ameglia's pontoon 1382979303 cannot be walked onto** (`coast-shore.map-test.ts`'s
    `KNOWN_PIERS`), after three rounds. OSM draws the landward end of the 1.5 m pontoon (x
    −12679…−12644, y −11038…−10934) 2 m short of the bank, in 0.35 m of water, under a river polygon that
    runs 5 m over the bank, so `pierDeck` stands the end 1 m over the water, and the walker, set
    down on the dry ground 2 m past it, wades to the deck's end, where the walls under it (level
    −1.5 m, 1.4 m under its footing, inside the level rule's 2 m) stop it. Round 1 had the check
    read the game's water where a polygon overruns the ground, so the walker starts on the dry bank;
    round 2, a longer `PAST_END`, does nothing (the polygon holds the first 5 m past the end); round
    3, a dry test in `pierDeck` that reads the ground against the polygon's level, made it worse:
    Liguria's DTM reads the estuary at the quay's height, 2.0 m at this end where the carved ground
    stands at 0.43 m, so the end rose to 2.0 m, 1.6 m over the ground the walker reads, and the
    walls under it stayed (it was reverted). A rule would have to read the ground the tile pass
    carves, which comes after the pier's level is set.
  - **The verge of the service bridge 205066208 floods in a spate**
    (`src/sim/__tests__/water.map-test.ts`), after three rounds: its deck (0.6–0.7 m)
    stands over the 18 km² canal 135653587, 120 m above its mouth in the Magra's estuary polygon,
    whose spate stands 1.05 m over a bed of −0.5 m in the canal's 4 m line, 0.42 m over the deck,
    where the NC5 draws its last 300 m 8–24 m across (7.1 m would clear it). Round 1, the canals'
    measured widths (4 m), cleared the bridge 108369902 over the same canal 160 m up; round 2, the
    estuary polygon's width (median 170 m) for the Magra's line, brought the spate to 1.07 m a.s.l.
    and cleared the Colombiera 162856704, but a reach of 85 m is past the tile's halo (32 m) and
    `w` is one number a way; round 3, the flow width of every river polygon's waterways
    (`Water.span`, [section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)),
    cleared the Colombiera, the 19 boardwalks and paths over the estuary marsh (decks 1.0–2.2 m, x
    −13407…−12130; with a width that kept the circle out of the polygon's islands, the spate stood
    1.09 m a.s.l., 0.09–0.11 m over four decks of 1.0 m; with the islands' share taken off the
    circle, none) and Sarzana's closed footbridge 93746068 (0.11 m under the spate
    at (−17922.5, −2696.9) before), and gives the canal's two vertices in the polygon 247 and 280 m,
    120 m below the bridge, which it does not reach. No rule of the OSM data or the polygons does,
    and the NC5's channels are not among the raw inputs.
  - **Luni's station is 45.7 m long**, shorter than a train, the ATR 220's 55.6 m
    (`railway.map-test.ts`'s `SHORT`), and its
    eastbound platform is a walkway ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)), so only the westbound lines call there. OSM draws the
    platform 88 m long (way 1426257733, and 1426257737 on the other side, 109 m), but the steps
    of the footway subway (381510718, 381510721) are drawn across the bands, and their approaches
    lower the ground across the first's south-east half (10.3 m against its 15.2 m top at
    (−9095, −9703)), which `PLATFORM_DROP` cuts off, as Arcola's platform 2 is. The second stands
    3.17 m off the nearest track, past `PLATFORM_EDGE`, so no train's step reaches it.
  - **The 1 km line through Marina di Carrara cuts roads that leave the play area and come back**
    (`pnpm footprint-check coast` on the shipped mask). The critic finds 37
    drivable loops, 19 within 150 m of the edge, which the bends cross (Viale Galileo Galilei and
    Via Battilana among them), and 18 longer (Via Moneta 805 m out, Via Monteverde 790 m, Lerici's
    tracks up to 629 m): 30 along the 1 km line (24 on Marina di Carrara's side, 6 on Fontia's) and
    7 at Lerici's cut at x −15000, each road capped where it leaves. The user chose the mask's one
    round of bends, which cleared 29 loops for 0.11 km², over the chain of 24 rounds that clears
    every loop within 150 m (+1.93 km² and about 4,000 of Marina di Carrara's buildings, 1.9 km into
    its street grid: nothing short of Avenza whole clears a cut through a continuous town). Four
    roads leave the OSM box and do not come back: Via della Bandita at (−4600, −7581), the SP28 at
    Zanego at (−15116, −11612) and the A12's two carriageways at (−7388, −12328), toward Carrara.
  - **Zanego's cluster of 168 houses is cut by the mask's bend at x −15000.** The critic
    (`pnpm footprint-check coast`) finds 152 inside and 16 outside, the nearest 2 m from the edge
    (−15057.6, −11607.4)…(−15000, −11564.9); the hamlet's node (1073104419) is 235 m inside. The bend
    there holds the SP28 and three tracks, which a thin rectangle (x −15300…−15000) lets out past x
    −15000: the user's rule bends the mask round road loops within 150 m, never round a cluster of
    buildings. Zanego is one of the coast's 33 villages.
- **The olive groves and vineyards are the land cover's of 2019, abandoned ones included.** On the
  2023 orthophoto many of the UCS's olive groves round Gragnola are groves going back
  to wood or to oak-dotted pasture, and of 115 ha it draws under OSM's forest 44% is closed wood:
  where the pinned canopy reads 8 m or more the woods' trees stand instead, but where no source
  measured it (the flat canopy) the map grows olives all the same, in rows, never a grove half
  taken by the wood. Of its vineyards checked, about half the area is still worked; the rest is
  grass, scrub or young wood, and where vines and olives share a polygon (0.6 ha of olives in a
  vineyard at (299, 7058)) one kind takes it all. One of OSM's orchards with no `trees` tag,
  699008679 at (−1009, 7805), is a young fruit or nut orchard, which the height rule makes an olive
  grove. The olives stand on one 7 m lattice, where the tended groves stand about 6 m apart and the
  old ones 7–8, and their rows follow no terrace (the ground's bare strips do).
- **The terrain is 4 m.** The LiDAR resolves 1 m (stored at 2 m), but the game grid averages it over
  4 m cells: terrace walls, steps and narrow road benches are smoothed into slopes. Slopes come from
  a 12 m baseline. The LiDAR is from 2010 (2012 on the Carrara side), so earthworks since then are
  missing: the quarry floors of the Sagro and Solco basins have moved since, and the OSM and UCS
  quarry outlines (2019–2026) do not match the terrain cut there. The datum residual is fitted on
  the 2010 flight; the 2012 tiles agree with it within about 0.2 m of elevation, but their
  horizontal fit is not checked (the 2009 sheets' buildings stand there, but nothing has matched
  them against the 2012 flight's surface model). The cells no flight covers ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)) are smoother: the 10 m DTM's
  (0.63 km² of lucido, south of Tenerano and round the Cava Bardiglio, and 0.33 km² of Fivizzano's
  0.56 km² without LiDAR, along the border with Emilia in Fivizzano's and Sillano Giuncugnano's
  comuni, where the surface model holds the other 0.23 km², and 2.13 km² of Fosdinovo's 4.42 km²
  without LiDAR, in Carrara, Castelnuovo Magra and Luni, where Liguria's DTM holds the other 2.23
  km²) misses the small relief and shows its own 10 m creases, and the bend carries the LiDAR's
  relief only 50 m in, so a gully or a rock face the LiDAR shows ends against the fill: where a face
  under the Rocca di Tenerano meets it, at (−1272, −2660), the 2 m cells step up to 5.3 m (5.2 m
  with the fill before the chain); under Fivizzano's ridge, at (9808, 10444), and below the ridge in
  Bagnone, at (−6624, 21444), the LiDAR's strip ends on a rock band the 10 m DTM past it lacks, and
  the game's 4 m grid steps 2.03 and 6.46 m at the seam (`terrain-seams.map-test.ts` excuses both).
  The surface model's cells are the ground of 2021, a decade after the LiDAR, and its canopy filter
  takes any bump or pit narrower than 9 m and 0.7 m high or deep for a tree or a failed match, the
  relief of bare rock included, and, in its second pass, a few metres of ground round what the first
  cleared: on Bagnone's part it cleared 3.50 of the 4.58 km² of open ground without LiDAR and keeps
  1.07 km² (23%), and the bent 10 m DTM fills the rest, Monte Sillara's summit included; on
  Comano's tiles it keeps 1.65 of the 8.29 km² (20%), and 36.06 of the part's 80.70 km² (44.7%)
  have no LiDAR, 34.16 of them the 10 m DTM's. A wood
  wider than the square whose canopy is smooth all over would still stand as ground: the filter
  clears a wood by its rough crowns, and the second pass its edge.
- **Liguria's sources are coarser than Tuscany's** (issue #12; Fosdinovo's part's in Castelnuovo
  Magra, Sarzana and Luni, 561 of its buildings and 2.23 km² of its terrain, and most of Sarzana's
  part, 95.53 of its 119.78 km² and 54.6% of its terrain). Its DTM ed. 2023 is a 5 m grid of whole
  metres interpolated from the NC5's 1:5000 restitution, metres RMS from the 2010 LiDAR where both
  cover Sarzana's town (issue #12), smoothed between its metres, so a terrace
  wall or an embankment a few metres wide is a slope there. Within about 1 km of the LiDAR the chain
  bends it onto the LiDAR, while the NC5's eaves stay in its own frame, so the buildings there stand
  that much shorter. It lies about a metre over the minor buildings' foot, so most sheds take their
  default 2.5 m (`sarzana.map-test.ts` prints their share). The
  NC5's carriageways are all paved, as no field of theirs gives the surface, and unnamed, and a road
  with no carriageway has no surface (its road areas, `L6861`, are not read, where the DBT's fill
  in); its bell towers may be coded churches (Sarzana's cathedral's is); and its other man-made
  structures (`L6872`: greenhouses, silos and cabins), which the DBT's buildings take in, are not
  read yet, a follow-up. The land use keeps the open classes alone, and the Magra's gravel, inside
  its river bed (5111), is not drawn as pebble.
  The coast's pebble beaches stand on that DTM (the coast has no LiDAR), which, interpolated from
  the NC5's contours, ramps from the shore up to the cliffs behind them, metres high within 40 m
  of the sea, most in the coves under Montemarcello and Punta Bianca. Reshaping them by hand would
  be no survey's ground, so `coast-sea.map-test.ts` holds the cells within 2 m of the coastline at
  0–3 m, as the sand, and pins the rest: at most 7 % of them over 3 m and none over 9 m.
- **Marina di Carrara's beach stands on the 10 m DTM, and its ground is held to the beach face.**
  East of the Parmignola the coast is Tuscany's, in Carrara, where no LiDAR flew: the terrain is
  Massa-Carrara's 10 m DTM, bent onto the 2021 surface model, which reads the waterline's cells
  down to −1.05 m and the dunes and the bathing establishments' terraces 40–150 m back up to 3.6 m
  ([Checks and tools](#checks-and-tools)). The build lifts the ground under every sand and pebble
  area to the beach face (0 m at the waterline to 0.6 m 7.5 m in) and trims sand within 200 m of
  the shore to 3 m where it stands under 4 m: the wet band at the 4 m grid is one cell wide, and
  the road claims over the beach keep a few cells just over 3 m, which the check excuses. Ameglia's
  pontoon 1382979303 cannot be walked onto (its end stands 2 m short of the bank, [Checks and
  tools](#checks-and-tools)).
- **The rail is the CTR's where the CTR maps it, and OSM disagrees at Gragnola.** OSM draws
  Gragnola's loop on the east track, its "main" way crossing over to the west track inside the
  station and a south switch at (−1674.0, 3189.9); the map follows the CTR, the orthophoto and
  RFI's track use instead ([section 4](#4-the-rail-on-the-ctr)), so OSM's loop ways and that switch
  are not used. Where the CTR has no line (the tunnels, the 190 m north of the Terma tunnel, the 912
  m north of Gragnola and the 1,780 m west of Gassano, which no 2019 sheet maps), the track is
  OSM's, moved and smoothed: the tunnels' axes are estimates, the open line there lies 3.4 and 3.6 m
  from OSM's vertices at most, and the Galleria del Lupacino, at the line's end, is OSM's drawing
  moved 1.6–1.7 m. Pieve San Lorenzo's yard siding 621942965 ends at the loop's switch, 0.9 m off
  its CTR track, and the CTR draws two of the yard's tracks 2 m apart up to its east switch
  (5875295216), so the line jogs 2 m sideways there. The CTR draws curves with a vertex every 12–21
  m turning 2–5.5°, so the running line has kinks a train's cars feel (193 m over 20 m chords at
  (−1253, 2271)). The CTR is from 2019: Monzone's and Equi Terme's old sidings may since have been
  lifted. The Via Castel dell'Aquila track-2 crossing slides 1.60 m of a 3.26 m road segment, 0.03 m
  inside the half-segment guard, so an OSM edit there can stop the build. Where a road runs beside
  the line above it (Via Riolo), the rail bed leaves the road's ribbon up to 0.8 m over the terrain
  at its edge.
- **The 4 m grid holds one level where a road runs beside the line below it.** By the Aiola
  tunnel's west portal the tertiary 542115787 runs 5.4 m beside the line and 6 m below it, south of
  Gragnola the Via Provinciale 9.6 m off and 6.7 m below: the road's core keeps the cells, so 26 m
  of track stands up to 5.7 m over the drawn ground there and 1 m at (−1248.6, 2001.7). The
  retaining walls between them are for the render to draw.
- **The rail's level is the LiDAR's, smoothed under a 2.5% grade limit.** The CTR's track lines
  carry no heights. On the line's at-grade track, sampled every 2 m against the LiDAR's ground
  (`loadDtm`), the bed lies within 0.09 m of it at the median and 0.56 m at p90 (0.10 and 0.90 m on
  lucido alone, whose figures by an earlier measure were 0.10 and 0.86 m: [section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts));
  where the ground is steeper than the limit allows or bends within the 100 m smoothing it stays
  off: up to 1.3 m under the ground and 3.2 m over it along Monzone's station (s 8568–8818), 2.2 m
  under it south of Gragnola (s 11318–11568), 4.5 m over it past the Aulella bridge north of
  Gragnola (s 12525–12550), where the bridge holds it 3 m over the river, and 6.0 m over it on the
  1.8 km west of Gassano that OSM alone draws (s 15000–15300). The short bridges the CTR maps over
  ditches keep the line's level, under 3 m over their streams.
- **Platforms are the CTR's outlines at an assumed height.** Their top is the rail head plus 0.25 m:
  the sources say only that the platforms are low. The CTR's outlines reach past the platform
  proper: Monzone's north one runs up to the street, where the terrain stands up to 0.30 m over its
  top on 8% of it (people stand on the terrain there); Gragnola's wraps the station building and is
  cut where the ground lies 1 m under its top, on the forecourt side. Along Monzone's platforms the
  rail's bed, and the platforms with it, lie a median 0.29 m (up to 0.72 m) under the LiDAR ground
  (0.62 m, up to 1.34 m, while the Lucido's banks held the bridge ends low), the cost of the
  profile's 2.5% grade limit and 100 m smoothing; Equi Terme's island lies within 0.24 m of it at
  p90. The 4 m terrain under a platform is not shaped to it: what is drawn there has to be the
  platform itself. Gragnola's trains call along the walkway between its tracks (RFI's step-free
  access reaches only track 1). A station has one side, its biggest platform's: Monzone's smaller
  one across the line counts towards its extent, not its side. The strip the CTR maps as a platform
  north of Pieve San Lorenzo's line (`23D15 AGE#252`, 381 m²) is a walkway on the map, as no edge of
  it comes within 2.2 m of a track (2.45 m off): bare ground on the 2010 orthophoto, a path, three
  low structures and a cabinet on 2023's, so nobody waits there and no yellow line is drawn, though
  the CTR codes it a platform.
- **A narrowed verge holds along its whole road.** `verge` is one value per road, both sides:
  Via Riolo's 2.28 m keeps its walkers 0.12 m inside the carriageway's edge for all its 182 m,
  Piazza della Liberazione's 3.37 m 0.13 m inside for all its 44 m and a service road's by Gassano
  (140780574) 2.55 m 0.15 m inside for all its 153 m, not only along the line.
- **Roads are profiled, not copied.** Road surfaces follow the LiDAR smoothed along their line (20 m
  either side, a motorway's or trunk road's 100 m), and a road climbs its hillside only up to 1.5
  times its class's grade ([ADR 0014](adr/0014-roads-follow-the-grounds-climb.md)), so the hill
  villages' lanes steeper than that are fitted off the terrain there. Bridges come from the OSM
  tags: the LiDAR terrain has no decks, so the build lowers the ground under them ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
  Where a deck lies on the ground near its ends (an OSM bridge drawn over the bank, the SP59's by
  Vinca for its first 13 m) the ground stays in its slab, the slab's sides buried, and in the
  triangles of the drawn mesh at a deck's very ends its approach's ground holds: there a
  footbridge's end, which takes the elevation model's point, can sit under the ground beside it
  (0.9 m at 307484962's north end, (5336, 3542)).
- **A stream's flat surface leaves a trench beside a road.** The unnamed stream 788260386 beside
  the SP52 holds a surface of 765.7 m while the ground under it climbs to 800 m, so its bed is a
  trench along it, and the carve after the claims lowers every node no road's core owns: with each
  road piece cored at its own width, the SP52's shoulder on the gorge's lip at (9628, 5660) falls
  34.8 m into it, to 765.3 m, where the core of a wider piece on its chain had reached it, 6.8 m
  off the centreline, and held it at the road's level. Nodes between a road and a water can lie more
  than 5 m farther from the LiDAR since the cores narrowed; the stream's
  surface is a follow-up.
- **A run-out with no track past it goes straight on.** Past a terminal the run-out follows OSM's
  track beyond the play area as far as it runs in the built terrain's box, then straight and level
  along its heading ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)). A terminal on
  the box's own edge (Cesena's four, the L's two) has none: its run-out crosses the apron (the
  edge's heights drawn on outward, which only a track square to the edge would lie on) straight on
  at its level, and the render draws the rails where the trains ride: Cesena's at most 0.7 m over
  that ground, the L's 8.1 m under it 180 m past Equi Terme's end of the foot, (2400, 988.1), 10.3°
  off square along its hillside, and 8.8 m over it past the leg's north end, (−1859.5, 3900). A
  run-out is profiled on its own, so the line in play keeps its profile: on Rometta's terminal,
  before Aulla's part carried the line on in play, the grade turned from −6.1‰ to −24.8‰ at the
  terminal (the ground beyond fell 2.4 m in its first 100 m), OSM's line beyond met the CTR's 0.7 m
  off, a 4.1° turn there, and over the drawn run OSM's polyline kinked 4–7° every 30–60 m, its
  tightest 20 m chord a curve of 152 m. Nothing lowers the ground under a run-out's bridge
  or draws a portal at a run-out's bore within the drawn run (`DRAWN_RUN`, 192 m): Lunigiana's
  run-outs cross their bridges 831 m or more past their terminals, but the westbound track's past
  the west edge (−19751.5, −4562.6), lines 2's and 5's, comes out of its bore 161 m on, inside the
  drawn run, with no portal there. Every
  cut end in play that OSM's rail carries on is profiled and carved, not a line's terminals alone.
- **A terminus is a buffer on through track.** A line ends at a terminus where OSM's train routes
  start or end, at a piece end; the map holds the one at Aulla Lunigiana's track 4, where the track
  runs on past the buffer stop as the Lucca branch to the north throat, a loop no train drives. A
  stop where a route ends mid-piece is no terminus (the Pisa => Aulla Lunigiana route ends at track
  5's stop, which sits at no piece end), and a buffer stands where the track runs on
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)).
- **Junction profiles disagree.** Each road's profile is a line, flat across its ribbon, so where
  two roads overlap their surfaces differ, by metres at worst. The ground the wheels and feet stand
  on (`groundZ`) blends the overlapping surfaces, so it stays continuous, while each ribbon is drawn
  at its own profile: under the highest drawn ribbon a wheel can sit metres low (a residential lane
  over the Via di Ugliancaldo near (4188, 1477)). Tyre marks lie on the highest ribbon within 3 m
  over the wheel (`drawnZ`), so one in a tunnel stays on its floor, not on the hill above. A road's
  centre and edge lines read its own ribbon alone, so at a junction another road's ribbon standing
  higher covers them, at a small share of the lines' points
  ([architecture.md](architecture.md#roads-at-grade)). A bridge that runs into a tunnel
  through a stub of at-grade road over a river bank (the 3.4 m bridge at
  Gragnola, OSM 140780476) has no wall on the stub's sides, so a car can drive off it into the
  river.
- **Paths and steps follow the terrain**, but their approaches to a path's or steps' bridge or
  tunnel ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
  and approaches are seeded from the paths' decks alone: a path leading onto a road's bridge keeps
  the terrain's level up to it. They can be very steep (the summary prints the worst grade per
  class). Footways and pedestrian lanes are paths, so the HUD does not name them (Via Buca in Equi
  Terme). The steps an approach fits at a steps' 70% stay steep: the station's steps at Aulla climb
  69–73%.
- **The A15's Parma approach at Calcinara runs under its twin.** Its carriageway 696529104, at grade
  over a dip the LiDAR reads under it, runs 6.4 m below the La Spezia carriageway 12 m away,
  climbing 5.89% over 100 m out of the dip, the steepest of the map's motorway: the motorway pass
  never relaxes its 6%, and the twin rule binds the two only where they overlap in plan. Cesena's
  Secante, trunk, climbs 8.94% over 100 m at Via Ugo La Malfa (23136193, at (1119.4, 487.7)), which
  `carriageways.map-test.ts`, reading motorways alone, does not check.
- **Roofs are procedural** ([architecture.md](architecture.md#buildings): by the building's type and
  its footprint): the CTR gives eave heights, not roof shapes. Small units (stairwells, extensions)
  are separate buildings, so roofs step where the real ones do, but every unit gets its own roof. A
  footprint that is neither a rectangle nor right-angled wings is flat behind a parapet, 18% of the
  borgo houses among them, where the real ones are pitched: the Zerasco's curved rows show it most.
- **The surveys are of 2019 and 2009** on lucido (the DBT of 2010 joined with Pontremoli's part,
  #24) and map the villages, the settled valleys and the Carrara side; OSM fills the rest (huts,
  quarry sheds). On Fivizzano the 2019 sheets map a small share of the play area and none of
  Sillano Giuncugnano's, and the DBTs of 2011 of Minucciano and Giuncugnano map more beyond the
  sheets; OSM fills the rest, at its `height` tag or the default 6 m. On Fosdinovo the 2019 sheets
  map a smaller share still, the 2009 sheets its south-east round Castelpoggio and the NC5
  Liguria's comuni; OSM fills the rest. On the Cisa's part no sheet of the 2019 CTR maps the ground
  (`pnpm coverage cisa`), so its buildings are the CTR 1:10 000 of 2010's,
  from 10 sections, and OSM's where those map none. Two sources' buildings meet where one's mapped
  area ends, and one sharing
  less than half the smaller one's area with the other's stands beside it: OSM's shed 700765347
  stays, 41% of it over the CTR unit −284056252255569 ([section 3](#3-features-featurests)). Road
  widths fall back to the class width where no survey has a road surface (the SR445's pieces on
  lucido without one keep its `lanes` width, 7 m), and a surface that spans several streets lends
  its name to all of them.
- **The older surveys draw less.** The 2009 sheets draw no garages, and their ruins as lines: the
  map reads the closed ones as ruins (all at the 2.5 m default, as they carry no elevation) and
  leaves out the open wall stubs. A sheet's mapped area replaces OSM's buildings in it with those
  surveyed in 2009: about half the OSM ruins it replaces stand inside a 2009 ruin, and most others
  lie within 10 m of a wall stub; some OSM buildings it drops overlap no 2009 building (built since,
  ruins, or OSM's errors). Most units of the 2009 sheets take their height from the eave; the rest
  stand at their type's typical height. The DBT counts a bell tower as one however
  its use is coded (Pontremoli's 2019 sheets call the 3 they share with it churches), and its
  residual is fitted at Pontremoli alone. The CTR 1:10 000, which maps all of Tuscany, merges
  terraces into one unit and lies about 1.9 m off the 1:2000, so a part lists it only where nothing
  finer maps its buildings (Pontremoli's 9 sections, on the ground the part adds).
- **A home's type is mostly inferred.** No survey tells a villetta from a palazzina: height,
  footprint and place do ([section 13](#13-building-types-building-evidencets-building-typests)), so
  a tall house may read as a small block of flats. Where no dated footprint reaches (Liguria,
  Emilia-Romagna, and Tuscany's small or recent buildings), age is a judgement too: the stone cores
  are discs traced by eye on the orthophoto, and a whole hamlet of up to 200 buildings takes one
  age. Where one does, 1954 is the only line it draws: a town house of the 1930s is as old as a
  medieval one, and is drawn as a `borgo` house or a `palazzo`.
- **City walls are never built.** The build reads `barrier=wall`, `guard_rail` and `natural=cliff`
  as barriers (`extractBarriers` in `features.ts`), not OSM's `barrier=city_wall`: the 28 city-wall
  ways in play (Sarzana's, Caprigliola's, Fosdinovo's, Sarzanello's ring, Santo Stefano di
  Magra's, Monti's, Forte Bastia's and Bolano's), are no walls on the map. The renderer draws no
  barrier of the map's, which feed the walls, the sound and `preview-map` alone, so read as
  barriers they would be walls no one sees, and Sarzanello's ring would fence its hill off but
  where a road opens it: a follow-up.
- **River widths are one value per river.** The Aulella's 12 m water and 26 m bed fit Gragnola
  better than the wooded channel at Codiponte; the gravel bars of the Lucido at Pian del Molino
  are wider than its 22 m bed. The Vinca branch below Vinca is one OSM way, so its 8 m fits the
  valley floor below the SP59 bridge but not the 3–6 m gorge just below Vinca. The LiDAR still
  shapes the banks. The UCS gravel draws the Lucido's and the Aulella's bars where they lie, but the
  water itself spreads only as wide as each river's bed: a river runs wider only where OSM draws its
  polygon. The Rosaro's river part is 7 m of water in a 14 m bed from Fivizzano to Soliera, where
  its gravel runs 10–28 m wide, and the wooded torrents' 6 m (the Aulella's gorge, the Rosaro's
  streams, the Mommio, the Bardinello, the Pesciola) take one value from 9 to 49 km² of
  catchment. The Bardine's
  12 m of water in a 26 m bed below Bardine are the 2010 orthophoto's; the 2023 one shows 6–10 m of
  water in a 6–25 m bed there, its bars grown over.
- **Water areas are where OSM and the UCS draw them.** A lake's level is the LiDAR's of 2010 and
  its outline OSM's, so a pond whose outline reaches up a slope shows a muddy margin (the lake's
  own cover where the ground stands over the level), and a lake the LiDAR reads no hollow under
  holds no water (the intermittent pond at Prati di Campocecina; Zeri's UCS
  pond 9937), nor does a pool with no node all
  four of whose cells are water (the pool on the Canale Doglio). The intermittent Bozzetti pond is
  always full; under Fivizzano's Arlia power station forebay and a pond on a slope the LiDAR reads
  no hollow either, and its 7 × 9 m pond by Pieve San Lorenzo and, on Aulla's part, two pools on
  the Torrente Arcinasso have no such node, so they hold none ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). The river polygon OSM
  draws by the Tassonaro's mouth, the edge of the Aulella's bed, follows the Tassonaro and its
  tributaries, as no piece of the Aulella, 122 m west of it, runs through it. A river polygon's
  water is its river's depth, so on Cesena's Savio, whose catchment the map holds only 4.7 km² of,
  it is a few centimetres deep, and dry over much of its polygons even in a spate (`waterUnder`).
- **Land cover is 1:10 000.** The UCS polygons (0.5 ha minimum) generalise the edge between rock,
  pasture and wood, and their woods take in the gardens and sheds on a hamlet's edge.
- **A roof no survey maps reads as canopy, and past the 2021 model the canopy is older or coarser.**
  The trees' canopy is Regione Toscana's 2021 surface model less the terrain, which holds whatever
  stands over the ground: a roof is as high as a crown. The trees keep off the buildings the map
  holds, so a building no survey and no OSM way maps (one built since their flights) may carry trees
  on its roof, and a pylon or a mast reads as a lone crown and may get a tree, but for the lifts'
  pylons: the trees keep off the pistes, the corridors under the lifts among them. Where the model
  does not reach (Liguria's and Emilia-Romagna's ground in Lunigiana's tiles), Regione Toscana's
  LiDAR sheets of 2010–12 draw the trees as they stood then, without the woods grown since, and past
  them CHMv2 draws about half the trees outside the woods, a quarter of those where no tree stands
  (its gate figures in [section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). Cesena's canopy is the flat
  one: the woods and the olive groves the land cover draws have their trees, and no hedgerow, lone
  tree or garden tree stands there, nor does a wood's clearing show.
- **Tree species are drawn, not mapped.** No open source maps them tree by tree: each tree's comes
  from its land cover, height and aspect by the forest inventory's shares (`speciesAt` in
  `src/render/tree-species.ts`), so a beech wood or a chestnut grove has its mix, not its edge. On the
  built map the beech's share of the woods' trees is 0% below 400 m, 1.3% at 400–800 m, 17.6% at
  800–1000 m, 57.8% at 1000–1200 m, 89.5% at 1200–1400 m and 98.7% at 1400–1600 m, against the
  inventory's 0, 0–1, 16, 55, 89 and 100% (`trees.map-test.ts`); the oaks' 31.6% below 200 m, 34.1%
  at 200–400 m, 18.4% at 400–800 m, 18.0% at 800–1000 m and 11.1% at 1000–1200 m against its 39, 26,
  18, 23 and 10%. The hop-hornbeam and the alder (as common by the banks as the poplar) draw as
  chestnut, and the black pine and Douglas fir of the plantations as the conifers' cone. The
  riparian kinds, poplar and willow, stand only within 18.5 m of the bank of a stream 4 m wide or
  more or of a river polygon (`RIPARIAN`, `siteAt`), the most the tiles' 32 m halo allows past the
  widest bed: half the inventory's poplar and willow points stand further out (24 m their median,
  130 m their 90th percentile), as do Regione Liguria's mapped riparian woods (34 m in its 2025
  forest types), and Liguria's poplar floodplain on the lower Magra, which its forest types map at
  30% poplar within the band, draws the inventory's Tuscan shares (5% in a wood, 18% out of one).
  Those shares are the inventory's over all the trees by a bank, so they replace the species of a
  broadleaf or mixed wood's tree, or of one out of the woods, but not of a conifer wood's.
  A wood's snags, 7.2% of its trees, are drawn where the seed falls, not where the dead stand. Liguria's woods come through `UCS_CODES` too (3111–3115 as `forest`): Sarzana's part's
  file holds them, 29 broadleaf and 3 mixed woods in its town's window alone, where the Sarzana
  test region's file predated them.
- **Some names only exist on addresses.** A street names one OSM way, the one most of its
  addresses stand by within 100 m (by the nearest vertex, not segment), so a street drawn as
  several ways names one of them, and a way two streets vote for goes to the one with more votes;
  an address over 100 m from its road names nothing ([section 3](#3-features-featurests)).
  Culverted waterways are dropped, but under a CTR rail bridge; at-grade crossings imply a culvert
  instead.
- **The named streams' width is a guess.** A stream OSM names is 4 m wide wherever the build
  measured none ([section 3](#3-features-featurests)), the Torrente Tassonaro among them, though it
  drains 19.4 km² at its mouth, as much as the wooded torrents of 6 m (the Pesciola, 4 m until #18's
  review, was measured on the orthophoto and drawn 6 m wide since): the
  Canale di Campiglia runs in a channel about 2.5–3 m wide by Gassano on the 2023 orthophoto, and
  its protected bed, 3 m either side, takes its CTR bridge out to 17.5 m (the bridge is 6.7 m).
  On Bagnone's part the Bagnone's, the Redivalle's and the Acquetta's widths were measured, and the
  Mangiola's and the Caprio's were not.
- **Comano's widths are the 2023 flight's, and its lake by the embankment is dry.**
  The Taverone's and the Rosaro's classes above Bagnone's seam and y 13000 (issue #23) are read on
  the 2023 orthophoto at 42 sections, most of the heads under closed canopy (5 of 12 sections of
  the Taverone's show a bed, 1 of 5 of the Rosaro's), so the heads' 4 m is the named streams' rule,
  not a measure; the Taverone's east branch above the Luscignano's mouth shows its bed on the 2010
  flight alone (3–6 m at 10 of 30 sections). The Taverone's class goes by the km of watercourse OSM
  maps draining into a way, which follows how densely OSM maps each valley's rivulets: its north
  branch, 15–17 km² at 389–520 m with 5–6 m of bed at 2 of 6 sections, drains as much as the main
  stem's open bed at Comano and takes the river's 7 m and 7 m of bed half-width. Lago Paduli
  stands at 1,149.7 m, its spill and the surface model's flat 1,150.2 m, where Wikipedia gives its
  altitude as about 1,157 m and its area as 38.6 ha (OSM's ring holds 28.3, a quarter of its nodes
  banks over the level); and the embanked lake by Comano (OSM 93725288) is dry for the 10 m DTM's
  coarse embankment ([Water areas](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The Aulella is calibrated at Soliera alone.** The Soliera gauge's flows over its 208 km² set
  the discharge per km² everywhere, but the map's catchments are its own D8's and the streams
  `OFF_MAP` brings in, which read under the gauge's 208 at its sample, as the gauge's delineation
  is larger than the DTMs' (`water.map-test.ts` holds the Aulella at the 10 m DTM's basin, [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). Above the Rosaro's mouth
  the Aulella carries what the map's own D8 gathers and the Fosso Carpineto's 1.7 km² from beyond
  the notch at x 6000, so it runs shallower there than a basin reaching Soliera would make it.
- **The streams from beyond the grid come in at one point each** (`OFF_MAP` in `off-map.ts`,
  issues #19, #22, #23, #24, #25 and #26): what a D8 on a 10 m DEM brings across the grid's edge down
  each, and down the streams that join it before the play area, enters at one water sample of it
  12 m inside the edge, so those tributaries carry only their own area in the map until they join
  it. `OFF_MAP` leaves out the streams under 1 km² and those with no piece in the play area to carry
  them, and its comment lists them ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). The gauge at Calamazza,
  on the Magra a little below y 3900, is quoted at 932 km², not verified.
- **Fivizzano's permanent edges cut the Serchio side.** Its edges in Minucciano and Sillano
  Giuncugnano face the Garfagnana, which no part of Lunigiana takes, and the roads there belong to
  its network, not to a line a rectangle can follow: 14 roads leave the play area there and come
  back (towards Minucciano town, Sermezzana, Varliano, Piazza al Serchio and Ponteccio), each capped
  where it leaves, and Sermezzana (148 buildings, 90 m outside) and Capoli (47, 140 m) lie whole
  outside (`pnpm footprint-check fivizzano`, [Adding a part](map-parts.md#adding-a-part)). The two Lucca
  rectangles keep Pieve San Lorenzo, Novella, Renzano, Magliano, Varliano and Montale whole.
- **Fosdinovo's permanent edges cut Carrara.** Its edges in Carrara (y −6100 for x −4600…−4000,
  x −4000 up to the line 1 km beyond the comuni, and that line) face Carrara's side of the Apuans,
  which no part of Lunigiana takes: Castelpoggio's houses run on in a chain to Noceto, whose 163
  buildings cluster 147 m past the south edge, Via Giacomo Ricci (61316266) loops out 583 m across
  y −6100 to Noceto and back, capped where it leaves, the Ruschetti locality and 5 houses stand
  104–111 m past x −4000, and the SP73 leaves once, at (−4000, −5563), toward Gragnana (`pnpm
  footprint-check fosdinovo`, [Adding a part](map-parts.md#adding-a-part)).
- **Sarzana's permanent edges cut La Spezia's and Lerici's suburbs.** Its edges along La Spezia's
  border and Lerici's at x −17000 face the Gulf of La Spezia's towns, and the 1 km line round Follo
  and Calice al Cornoviglio the rest of the Val di Vara, which no part of Lunigiana takes (mask R′,
  the user's choice, issue #20, bent since round three villages' link roads, issue #249; [section
  2](#2-projection-and-play-area-geometryts-play-areats)). The footprint critic (`pnpm
  footprint-check sarzana`) finds 9 places within 300 m of an edge that is no seam, 88 clusters, 41
  drivable roads that leave and come back, 11 path notes and 4 unresolved roads (the A12's two
  carriageways north toward Brugnato, which leave across y 3900 west of Aulla's mask, an
  unclassified road north of y 3900 and the SP15 west of x −23100); the one large cut is Termo's
  ribbon of houses at La Spezia's border, 735 of its 1,549 buildings inside, which the user chose
  not to bend the mask round. La Spezia's 0.18 km² by Carozzo play, where the mask bends out for its
  hamlet.
- **Bagnone's ridge edge leaves Emilia out.** Along the ridge the mask follows OSM's regional
  border, so Emilia's part of the rectangle is terrain only, its cirque lakes (Sillara, I Lagoni,
  Lago Scuro, Lago del Bicchiere, Lago Guadine) among them.
- **Comano's permanent edges cut Emilia-Romagna, and three roads leave through its network.** The
  mask follows OSM's regional border on the ridge, so Emilia's 46.2 km² of the rectangle are terrain
  only, and the roads of the border's far side belong to Emilia-Romagna's own network, which no part
  takes. Three drivable loops leave the play area through it and come back, and no bend of the mask
  can clear them: 21.1 km by the SP22, the SP15, the Via Succiso–Scalucchia and tracks (out at
  (1104, 21297), back at (5807, 16664)); 12.3 km out by the SP58 to Cerreto Laghi at (7628, 15387)
  and back by the SS63 at (6962, 15879); and 7.9 km of tracks from Ospedalaccio (5807, 16664) to the
  SS63, each road capped where it leaves. The SP665R leaves the play area 1.5 km north of Passo del
  Lagastrello, at (856, 21336), and does not come back within the footprint check's 1 km pad. The 56
  buildings round (7866, 15362), on Emilia's side of the Cerreto, lie wholly outside. Passo della
  Scalucchia, Monte Casarola and the Alpe di Succiso lie 4.7, 1.4 and 1.1 km into Emilia, out of
  play, so the map's top, 2018.3 m on the Alpe di Succiso, is terrain only (`pnpm footprint-check
  comano`, [Adding a part](map-parts.md#adding-a-part)).
- **Pontremoli's south edge's loop into Calice al Cornoviglio is permanent.** The part has no
  mask, so its edges are straight: x −24700 became a seam with Zeri's part (#26) and the north
  edge, y 26000, one with the Cisa's part (#25) and Bagnone's, and the
  south edge west of x −22056.2 faces Liguria's Calice al Cornoviglio, which no part of Lunigiana
  takes (`pnpm footprint-check pontremoli`, [Adding a part](map-parts.md#adding-a-part)). The critic found 16
  places within 300 m of an edge, 8 clusters (Mignegno's 158 buildings 218 m inside the north
  edge, all inside; Ara del Cerro's 8, 191 m inside the west edge), 19 drivable roads that leave
  and come back (8 across the north edge, 9 across the west, 2 across the south), 10 unresolved
  roads and 2 unresolved paths, among them the A15's two carriageways in the Galleria Punta
  Monte, the SS62, the SP38, the SP39 and a track across y 26000, which the Cisa's part took in
  (the A15 runs unbroken across the seam, `seams.map-test.ts`), the SP6 and 3 tracks across the
  south and west edges, and the SP6 loops 3,794 m out across the west edge between y 11942 and
  12473, up to 988 m past it. Two tracks (77389325 and 128931058) loop 2,802 m out into Calice al
  Cornoviglio from the south edge, up to 582 m past it, leaving at (−23448, 11900); the user
  accepted them, each road capped where it leaves.
- **The Cisa's edges cut Emilia's farm tracks.**
  The mask follows the regional border with three kinds of bend (the part above), so what the
  runbook's footprint critic found there stays where no bend reaches it (`pnpm footprint-check
  cisa`, [Adding a part](map-parts.md#adding-a-part)): places within 300 m of an edge, drivable roads, paths,
  footways and steps that leave and come back, and roads that leave and reach the extract's edge
  without coming back. The bends joined the re-entries within 150 m of the border, all tracks (the
  Passo della Cisa's two clusters lie wholly inside since), and these drivable ones stay: the
  track 87420297 at the pass, 6 m out and crossed by the Cisa's own bend; six long loops into
  Emilia, 85486814 (1,580 m out, up to 537 m past the border), 1567885209 (1,688 and 626), 87443717
  (4,130 and 774), 70598529 (3,693 and 809), the SP108 at the Passo di Cirone (2,815 and 517) and
  the SP39 with 85486814 by Brattello (1,402 and 292), the user's choice to leave cut, each capped
  where it leaves. The 4 loops on the south edge west of x −24700 stay in play since Zeri's part
  (#26) made that edge and the west edge, x −28800 for y 26000…28133.5, seams.
- **Zeri's edges cut loops of tracks and roads past the mask.** The mask follows the border of
  Liguria and Emilia-Romagna and the comuni + 1 km with three kinds of bend (the part above), so
  what the runbook's footprint critic found stays where no bend reaches it (`pnpm footprint-check
  zeri`, [Adding a part](map-parts.md#adding-a-part)). The bends joined the drivable re-entries
  within 150 m of the edge, and these stay cut, each road capped where it leaves: the SP32's dips
  below y 13400, the extent's south edge (267–779 m out); the road past Il Pirolo's bend (86499796,
  364125271, 295027009 and 295027010, 328 m); Case Castellaro's (364125270 177 m; 229339733 with
  364125271 and 86499796, 422 m); Torpiana's tracks and streets (87536899 196 m, three more of
  485–991 m, and the SP5's 364102352 with the track 1209190954, 191 m); the SP25 by Airola
  (49788673 and others, 589 m); the SP5's tracks by Valgiuncata (364110305 and others, 1,409 m);
  and Albareto's tracks from the Passo dei Due Santi (44367253 and the "Albareto-Passo dei Due
  Santi" way 82675117 among them, 1,527 m). Of the roads the issue names, the SP5
  Zeri–Rastrello–Torpiana leaves the outline once, into Liguria; Rossano's road to Zeri (Via
  Rossano and the SP36's Via Pradalinara) and the tertiary road to the Passo dei Due Santi
  (909578039) lie wholly inside; and the SP37 crosses only at the Pontremoli seam. Rossano has no
  paved road south or east: over OSM's drivable graph with tracks weighted ×50, the way south runs
  through Zeri and the Rastrello, and east only by tracks, so the loops by Case Castellaro are on no
  road to Rossano.
- **Three of Zeri's places are out of the traffic's reach or have no spot.** Fontana Fredda
  (OSM 1434344845) and Case Castellaro (10974521029) stand over 2 km from the traffic graph: their
  roads (way 86499895 from the south edge at (−26595, 13400), which joins Il Pirolo's 295027010 and
  tracks, and 295024940, which joins 364125270) join the rest of the graph only past y 13400, the
  mask's known limits above. Casa del Tagi (1929067304) stands far from traffic, with a path near
  it and no kerbside spot. All three are left out of `map.map-test.ts`'s `VILLAGES`, which holds
  Zeri's other places: the issue's nine (Zeri, Coloretta, Adelano, Bergugliara, Noce, Chiesa di
  Rossano, Paretola, Castoglio and Bosco di Rossano, each with a kerbside spot in its district) and
  Villaggio degli Aracci, Villaggio del Rastrello, Case Biagi, Montelama, Valle, Piagna, La Dolce,
  San Lorenzo, Castello, Casa da Madalena, Tosi, Orneto, Patigno, Calzavitello, Frandalini and Case
  Bornia. Valle, Paretola, San Lorenzo and Castello share a name with a village of Aulla's,
  Fivizzano's, the Cisa's and Sarzana's, so their keys read "Valle (Zeri)" and so on, with
  `district` naming the disc. Arbioli (9215890796) is the Cisa's, left out there; the Liguria and
  Emilia hamlets (Sesta Godano, Godano, Antessio and the rest) lie outside the play area.
- **Two boardwalks of the Magra's estuary flood in a spate.** Since Zeri's part the grid holds the
  Gordana's, the Teglia's, the Orsara's and the Betigna's basins, and the Magra brings more area
  down to its estuary, so a spate (0.6 m³/s per km²; depth goes with area^0.547, `STAGE`) stands a
  few millimetres higher over the marsh's bed and floods the 1.5 m wide boardwalks 203887802 (at
  (−13398, −8745)) and 203887804 (at (−13406, −8710)), whose decks Liguria's DTM sets at 1.0 m, by
  millimetres over a walker's footing; they were dry by as little before. The new area is the
  truer, and no rule of the data lifts a deck whose vertices Liguria's DTM sets at 1.0 m or lowers
  the Magra's flow under its basin's, so the user accepted both as known limits (2026-12-11). They
  are listed with the service bridge 205066208 in `src/sim/__tests__/water.map-test.ts`, where they
  must still flood ([water.md](water.md#known-limits)).
- **The steep tracks' profile fit departs from the LiDAR, by up to 44 m on Apella's.** A road or
  track is profiled to at most 1.5 times its class's grade ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
  so where the LiDAR's slope is 70–80% the profile leaves the LiDAR's ground: Apella's three forest
  tracks (93319989, 93319983 and 93320016), which x −4500 cut in two until Comano's part made them
  whole, fit 93319989's descent 44 m under it at (−4544, 18446) (900.4 m against 944.1 m) and
  93319983 33.7 m over it at (−4502, 17668). The same fit departs 20–99 m from the DTM elsewhere on
  the shipped map already (lucido's quarries −98.8 m at (−572, −3700), Aulla's −69.1 m at (−16268,
  12972), Bagnone's +29.2 m at (−11068, 20892)), so it is a follow-up for every track alike, not a
  limit of this part.
- **Lago Squincio is cut by the border.** The lake (OSM way 46848921) stands on it: 11 of its 24
  vertices lie in play and the rest in Emilia-Romagna, outside the outline. The build keeps its
  ring whole at one level, 1,241.5 m, and the part beyond the outline is not played
  ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **Four of Comano's villages are out of the traffic's reach, or have no spot.** Crocetta (OSM
  4868480428, by the Passo del Cerreto) stands 144 m from the nearest traffic, Via Provinciale (a
  track passes at 18 m), and holds no kerbside spot; Capugnano (6564800485) 112 m, paths passing at
  8 m, from Via Prota; Cattognana (10710061333) 122 m, with no spot; and Cassettana (10710043253)
  is reached, 17 m from Via Montale, a service road, which holds no kerbside spot (parked spots
  stand on primary to residential roads). All four are left out of `map.map-test.ts`'s `VILLAGES`,
  as Bagnone's Salano and Fenale were. The other 22 of the part's villages and hamlets meet the
  check at its 80 m, Camporaghena at 60 m.
- **Some of Bagnone's villages are out of the traffic's reach, or have no spot.** Salano and Fenale,
  which traffic reaches, are left out of `map.map-test.ts`'s `VILLAGES`: Salano's lanes are tracks,
  which hold no kerbside spot, and Fenale's 90 m disc stands between Treschietto's and Querceta's,
  whose rims take its spots. Baccana, Bosco, Ripola, Gavazzana, S. Bernardino, Irola di Sopra,
  Biglio, Posponte di Lusignana and Vignolo di Lusignana lie 159 m to 3.0 km from any traffic, and
  Biglio's roads have no traffic within 1.4 km. Castiglione del Terziere's lanes are mapped as
  paths, its road ending 133.5 m from its node, so the check lets it reach 140 m.
- **Castevoli is no village of the map.** The issue's tenth, OSM's node 6534473242 names the
  frazione and stands in woods about 300 m from any house, between its hamlets Borgo and Pieve,
  whose discs take its houses; the one spot within 400 m of it falls to Foce's rim, so no spot
  stands in a disc of its own name, and `map.map-test.ts`'s `VILLAGES` leaves it out. Its old core,
  the castle borgo, is Borgo's (a stone core there).
- **Some of the Cisa's villages are out of the traffic's reach, or have no spot.** Of the 42 place
  nodes in the part's play area (OSM's towns, villages, hamlets, suburbs, quarters and
  neighbourhoods inside x −28800…−9000, y 26100…35000), 36 are in `map.map-test.ts`'s `VILLAGES`
  and 6 are left out: Arbioli (1,749 m from the traffic graph, the nearest track 35 m), Lagoscuro
  (420 m; a track 36 m off), Ceresola (446 m; 10 m), Ravunello (1,117 m; 15 m) and Succisa (295 m;
  10 m) are reached by tracks only, and La Piagna (21 m from traffic) has no spot in its district:
  the nearest is 386 m off and is Toplecca di Sopra's. The issue's Montelungo and Guinadi are OSM's
  Montelungo Terme (village 992037984, 0.4 m from (−17750, 31703)) and Guinadi San Rocco (hamlet
  577508497, 0.4 m from (−23519, 29739)); OSM has no Guinadi node. Monti and Groppoli, whose names
  Aulla's and Pontremoli's villages hold, are "Monti (Cisa)" and "Groppoli (Cisa)", each with its
  `district` name. Montelungo inferiore (node 9215953699) and the scattered hamlets of Gravagna and
  Vallingasco show no dense block on the 2010 orthophoto and have no stone core.
- **Some of Pontremoli's villages are out of the traffic's reach, or have no spot.** Il Posticcio and Terceretoli
  (11 buildings each) have none within 350 m, La Costa's and Montale's fall to Canossa's rim and
  Percangiola's to Sogaglia's and Pieve's. Ca' del Prato (149 m), Campodone (509 m), Canciola
  (270 m), Cologna (277 m), Gigliola (198 m) and Il Cargedo (404 m) are reached by tracks and paths
  only and have no spot either; Ara del Cerro (1.5 km), Rottigliana di Sotto (180 m) and Serla
  (104 m) have spots and no traffic within the check's 80 m. All 14 are left out of
  `map.map-test.ts`'s `VILLAGES`, as are Castevoli (the bullet above, the 15th of Pontremoli's
  left out) and Campoli and Popetto, Aulla's, in the overlap at y 11900...13000. The Castello del
  Piagnaro gets no landmark, inside Pontremoli's disc.
- **The Magra below Previdè is one 25 m stream.** The Fiume Magra is one way, 86161807, from
  Previdè to Aulla's Magra, 28 km in all, so one mean ground and one pair of widths: its 25 m of
  water stands as below the Cisa's part, and its bed is the OSM river polygon's, which ends at y
  24709, 1.3 km short of Pontremoli's north edge. The 2010 orthophoto's gravel is 8–15 m wide over
  its first 5 km in the Cisa's part (10, 12, 10 and 8 m at 4 of 5 sections), 6–42 m wide above the
  polygon in Pontremoli's, 10–15 m at Pontremoli's old town and over 100 m from Groppoli to
  Villafranca (17 sections), so the one pair gives the same 25 m of water to reaches whose gravel
  spans 6 m to over 100 m. Above Previdè the Magra's 40 ways take the wooded torrent's class ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **Traffic keeps off two of Sarzana's villages by more than the check's 80 m.** Vecchietto (OSM
  1267021713) stands among paths alone, 103.0 m from the nearest road traffic takes, and Casa Borsi
  (1445480557) 91.2 m from its nearest (way 131315525), so `map.map-test.ts` gives each its own
  reach, 105 and 95 m, as it does Sarzana's and Arcola's pedestrian centres.
- **Cima Belfiore's summit plays past OSM's border.** OSM puts the summit node (577763720, at
  (9705.5, 12014.0)) 3.6 m inside Emilia-Romagna (Ventasso), and the landmark point (9706, 12014)
  4.1 m; the mask bends out to (9726, 12014) round both, so the summit and a sliver of Emilia round
  it are in play, and the rest of Emilia's 0.76 km² in the rectangles is not.
- **Two districts are named Magliano, and two Bardine.** OSM's hamlet by Fivizzano's west edge
  (−5078, 9369) and the one by the SR445 in Minucciano (9883, 6122) each name a disc, and so do
  Aulla's Bardine in the Bardine valley (−9182, 2896) and Fivizzano's hamlet of the name (node
  1411140437, at (−3920, −1160)), so the HUD's name alone does not tell them apart;
  `map.map-test.ts` checks Aulla's, and its parking by the disc at its point, not by the name.
- **Ceserano's disc leaves half its western borgo out.** OSM's Ceserano node (251993868) stands in
  the eastern borgo, 598 m east of the Chiesa di San Bartolommeo (OSM's 700763868), round which the
  western one stands, so the village's disc, 560 m since issue #20 raised the cap to 600 m, takes 42
  of the 78 buildings within 150 m of the church, and took none of them at the 400 m cap; the HUD
  names the rest Ceserano by the nearest rim. With Fosdinovo's 24 discs at the 400 m cap, its part's
  settled buildings stood 80.8% in a disc; with the cap at 600 m and the sheds left out of the
  count, most of them ([section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The SP57's hairpin below Ponzanello is the steepest secondary road.** Way 706390974 climbs 16.7%
  over 4 m and 15.5% over 8 m at (−10479, 214), within the 1.5 × 10% the fit
  may relax a secondary road to plus the 0.1 m rounding (16.25% over 8 m, `profiles.map-test.ts`), while
  the LiDAR's ground between its vertices 8 m apart there climbs 62%. The SP72's hairpins, issue
  #18's measure, stay within 11.7% (way 706146404 at (−8400, −1596)), under the 15% a primary road
  may reach.
- **The catchments still fill lakes behind the water's dead ends.** Where a stream's mapped water
  stops (a culvert the build drops, [section 3](#3-features-featurests)), its trench ends 100 m
  under the ground and the fill makes it a lake: 65 km of the play area's water, in 2 m samples,
  lies in fill lakes more than 1 m deep, all but 0.75 km of it behind such dead ends, where D8 may
  route the water a short way across the lake ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **A road through a house may pass a wall 0.88 m off its centreline.** `clipBuildings` cuts a
  drivable road's corridor of min(w/2, 1.2) m through a footprint unpadded where the corridor
  holds a raster cell centre, so the traced walls may stand inside it by up to half a raster cell
  and the trace's tolerance: about 0.88 m from the centreline at worst (an estimate; no road meets
  it today), under the 1 m `map.map-test.ts` keeps every drive wall off a drivable road's
  centreline (every 2 m along it). A footprint the corridor only reaches, with no cell centre
  inside it, is carved padded (issue #25), which closed the one case the check met, 0.9965 m at
  Toplecca. Padding the cut
  ones as the arch corridors are would reshape the houses drawn ([section
  10](#10-collision-walls-wallsts-parapetsts-bore-wallsts-deck-wallsts)).
- **Emilia-Romagna's DTM answers outside Emilia-Romagna.** Its WCS gives 0 m over the sea and a
  smooth surface of its own over Liguria and Tuscany, not no-data, so the terrain chain's last
  step fills any cell a part's sources leave empty, anywhere, and its error for a cell no source
  covers never fires there: on the coast's first fetch, before its sea step, it filled the sea and
  the shore with junk down to −71.8 m, a pit 38 m deep ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). A part's manifest must list
  its province's 10 m DTM where Liguria's stops, and a coastal part fetch its OSM extract before
  its terrain; only a look at the mosaic (`pnpm coverage`, `preview-map`) catches one that does
  not.
- **The sea floor is a survey of 2010–2019, read between its lines.** The P.T.A.M.C.'s isobaths
  stop at Liguria's sea border by the Parmignola, so the Tuscan sea past it is the shoreface
  profile, the medians of Marinella's lines and the issue's two EMODnet constants, not a survey;
  its model of the floor starts 1.5 m deep and its shallowest lines are 2 m, so within about 80 m
  of the shore the floor is the profile's (the issue's 8 % beach face to 0.6 m, then Marinella's
  medians), not a survey. Between the lines the rule leaves small artefacts: past the deepest line
  the floor eases back toward the line before it, by 0.1 m off Punta Bianca; just short of a line
  whose next line lies nearer than the shore line it dips up to 0.11 m (a synthetic case); and faint
  creases show in the south-east at 9–13 m deep. The sea stands still at 0 m, with no tide or
  waves ([water.md](water.md#known-limits)).
- **The Magra reaches the sea a little under its basin, and the coast's edges bring in no
  stream.** The Magra meets the sea a few km² under the 1,698.5 km² the Autorità di bacino gives its
  basin at the mouth ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)),
  as the shipped map's catchments carry the whole basin down from Aulla's heads but not the
  rivulets beyond the grid's edges: `water.map-test.ts` holds the mouth within 5 km² under the
  basin's 1,698.5. The grid's open edges by the coast, x −4000 for y
  −16000…−8000 and x −16000 for y −14000…−10000, are crossed by 10 streams OSM maps; only the
  Torrente Carrione comes in, at (−4000, −10596), and it meets the sea at (−5128, −12379), 2.2 km
  outside the play area, and the other 9 flow out, so `OFF_MAP` has no entry for the coast.
- **Micro-mapped knots break the level rule.** Where OSM maps a path's bridge or tunnel too short to
  clear what it crosses from its ends at grade, the two ways stay within 2 m (`levels.map-test.ts`
  leaves out those no fit of the path pass could clear); the steps' bridge 717897184/1065384887 at
  (−16438, 5072) is `deckEndsShut`'s known one ([Checks and tools](#checks-and-tools)).
  Lunigiana's [1311831119, 1311831121], which `KNOWN` listed, clears 4.0 m since the path over the
  bore is fitted from its clearance before the approach out of it (issue #20).
- **No licensed photo shows most of the coast.** Regione Liguria's AGEA orthophotos name no
  licence and Regione Toscana's flights reach only 300 m into Liguria at Marinella, so the sand's,
  the sea's and the foam's colours are measured at Marinella's east end and the Tuscan beach beside
  it, and the beaches of Fiumaretta, Bocca di Magra and the coves under Montemarcello are drawn
  from Spiagge's and OSM's outlines alone, unchecked by eye.
- **Re-downloading changes the map.** `pnpm fetch-osm <part>` pulls current OSM edits;
  `data/raw.lock.json` pins the inputs the map is built from.
