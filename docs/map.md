# The map

`pnpm map` runs `src/tools/build-map.ts`. It turns the pinned inputs in `data/raw` into the default
Lunigiana map of its ten parts, lucido, fivizzano, fosdinovo, aulla, sarzana, bagnone, comano,
pontremoli, coast and cisa ([section 2](#2-projection-and-play-area-geometryts-play-areats)): the
global file `src/sim/map/monzone.bin` (5.85 MB), 369 tiles of 2 km in `src/sim/map/monzone/` (135.4
MB in all, the largest 0.60 MB; see [Map files](#map-files)) and,
beside the tiles, the full map's picture `overview.png` (7.42 MB; [The overview](#the-overview)).
The build is deterministic (gunzipped, its
files are the same bytes on every machine, arm64 and x64 alike, and it prints the same build hash;
gzipped, they are byte-identical with the same Node build, while another zlib or OS writes other
compressed bytes; the overview's pixels are the same everywhere, its compressed bytes likewise with
the same zlib), takes about 1,090 s (1,090 and 1,134 s, 2026-12-10) and peaks at 2.61–2.67 GB
resident, within the 3 GB check (2,608,988,160, 2,651,324,416 and 2,669,772,800 B in three builds,
at load averages of 2.4–11.8; 3.06 GB before `collect()` returned the pages it frees to the system,
2.93–3.02 GB with the catchments' leftovers collected ahead of `dropPerched` and 3.14–3.18 GB
without), with the coast's, Pontremoli's and the Cisa's
parts ([Pipeline](#pipeline); 733 s and 2.85–2.90 GB with the coast's and Pontremoli's; 940–950 s
and 2.96–2.97 GB with the Cisa's and Pontremoli's, five builds running at once on the machine, 14
cores and 48 GB; with the coast's part alone 824–886 s at a load average of 30–80 from other work,
585–588 s at 2–4, and 2.52–2.55 GB resident and 2.13 GB of footprint; with Pontremoli's alone
640–790 s and 2.73–2.81 GB; 490 s and 2.91 GB with Comano's, 385 s and 2.61–2.64 GB with Bagnone's,
260 s and stages ending at up to 2.23 GB with Sarzana's, 325 s and 2.59 GB with Aulla's, 125 s and
2.68 GB before it). V8's `Math.sin`, `cos`, `tan`, their inverses, `atan2`, `sinh`, `cosh`, `tanh`,
`asinh`, `atanh`, `exp`, `expm1`, `log`, `log1p`, `log10` and `**` (but squaring) return other last
bits on arm64 than on x64 (Node 24.14.1, 200,000 arguments each; `sqrt`, `hypot`, `cbrt`, `log2` and
`x ** 2` agree), and before #68 the two builds of Lunigiana differed by one parked car's spot at
(−1306, 2480). So the build calls Ritmo's `Ops` (`@typeonce/ritmo-math`, a port of fdlibm built from
`+ − × ÷` and `Math.sqrt`, which every CPU rounds the same) for those, as the sim does, and keeps
V8's `Math.hypot`, which V8 computes from the same operations (`Ops.hypot` would move 38 % of its
results by a last bit). `map-key.test.ts` fails on a `Math` call or `**` of that list in any file
the build imports. It prints the end of each stage (seconds from the start and the process's
resident memory then), the rail's fit to the CTR per piece ([section 4](#4-the-rail-on-the-ctr)),
each platform ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)), and a summary: the
build hash, the tile count, the bytes written and the largest tile, the overview's size, the play
area's terrain by source (`terrain`, `sourceAreas` on 10 m cells: Lunigiana's 915.26 km² of LiDAR,
3.59 of surface model, 67.70 of 10 m DTM, 111.37 of Liguria's DTM, 11.34 of sea and 0.02 of
Emilia-Romagna's DTM 5x5, the sums of the parts' own, where the Cisa's part holds 125.98 of the
LiDAR, 0.37 of the surface model and 4.04 of the 10 m DTM (all of its 130.38 km², 2026-12-10),
Pontremoli's part holds 148.37 of the LiDAR, 0.06 of the 10 m DTM and 0.02 of Liguria's (all of its
148.45 km²) and the coast's part 6.63 of the LiDAR, 0.12 of the surface model, 8.36 of the 10 m DTM,
50.99 of Liguria's DTM and all the sea (77.63 km², 69.23 of them past the earlier parts', 5.40 of
those LiDAR, 0.12 surface model, 8.36 10 m DTM, 44.01 Liguria's DTM and 11.34 sea); 789.28, 3.22,
63.66, 111.37, 11.34 and 0.02 with the coast's and Pontremoli's parts and 909.86, 3.47, 59.34, 67.36
and 0.02 with the Cisa's and Pontremoli's, 2026-12-10; 640.91, 3.22, 63.60, 111.35, 11.34 and 0.02
with the coast's part alone and 783.88, 3.10, 55.30, 67.36 and 0.02 with Pontremoli's alone,
2026-12-09; 635.51, 3.10, 55.24, 67.34 and 0.02 without both, where Comano's part holds 44.63 of the
LiDAR, 1.88 of the surface model, 34.16 of the 10 m DTM and 0.02 of the DTM 5x5 (all of its 80.70
km²); 590.87, 1.22, 21.08 and 67.34 without it, 2026-12-08, where Bagnone's part holds 86.38 of the
LiDAR, 0.97 of the surface model and 17.99 of the 10 m DTM (all of its 105.34 km²); 504.49, 0.25,
3.09 and 67.34 without it, 2026-11-21, where Sarzana's part holds 65.11 of Liguria's and Aulla's
part, Bolano's land north of y 3900 among it, is all LiDAR; 447.02, 0.25, 3.09 and 2.23 with Aulla's
part; lucido's alone 77.35, 0.02 and 0.63, and no Liguria), counts, the rail on the CTR (OSM's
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
(`ROAD_PAD`), how far off a bridge's or a tunnel's centreline someone on foot is on it
(`footReach`), a bridge's deck as drawn (`DECK_SLAB`, `DECK_BALLAST`), how near a deck a body's
level must be for the deck to take it (`ON_DECK`) and two grounds to be one level (`ONE_LEVEL`),
building styles, area kinds, rail kinds (`RAIL_KINDS`), the rail head
over the bed (`RAIL_LIFT`) the tree-trunk size, the tile grid (`TILE`, `tileKey`, `tileRange`) and
how far round its square a tile holds the vectors (`HALO`). It imports no data, so the build can use
it before the map exists.

## Cesena

Cesena is a separate experimental city-centre map; it loads instead of Lunigiana, not alongside it.
The pipeline below describes Lunigiana unless a Cesena difference is noted here.

- **Selection**: the title card links to `?map=cesena`; an omitted `map` selects Lunigiana.
  `src/maps.ts` validates the name before download, and the boot host updates the title and credits.
  Switching maps reloads the page and starts a fresh world. The links preserve an explicit seed.
- **Extent**: `region.ts` centres Cesena at latitude 44.1391, longitude 12.2429, with one part,
  `cesena`: the local square −2000 to 2000 m on both axes, played whole. This covers a 4 by 4 km
  city-centre area, not the whole comune.
- **Accepted sources**: OpenStreetMap (ODbL) supplies roads, buildings, water, land use and names.
  `pnpm fetch-osm --region cesena` pins its one part's extract, `data/raw/osm/cesena.osm.gz`, with
  the same API fetcher, which splits a box the API refuses as too large. Regione Emilia-Romagna's
  [DTM 5x5 - ultima edizione](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/altimetria/layer-2)
  is accepted under the catalogue's CC BY 4.0 licence. `pnpm fetch-rer --region cesena` checks that
  licence and requests WCS coverage `DTM5X5_RDN32_RMD` as an EPSG:4326 GeoTIFF. The pinned
  `data/raw/cesena/source.json` records the request and raster SHA-256. `loadGeoDtm` rejects
  incorrect CRS, incomplete coverage and invalid or missing heights instead of inventing terrain.
- **Excluded sources**: the Tuscany CTR, LiDAR and UCS inputs do not cover Cesena and are not
  reused there. No other terrain, building or imagery source is included for Cesena.
- **Build**: `pnpm map --region cesena` writes only `src/sim/map/cesena.bin` and its 4 tiles and
  overview in `src/sim/map/cesena/` (bounds on the seams: tiles −1…0 both ways), using the same
  profiles, collision, road graph, parking and packed format as Lunigiana. The source terrain has
  5 m cells; resampling onto the game's 4 m grid does not make it a finer survey.
- **Rail**: the shared railway pipeline uses Cesena's OSM tracks and platforms, with no Tuscany
  survey tracks or Gragnola-specific layout corrections. The bundled Cesena map is rebuilt when
  the shared packed format changes, so both regional maps use the same decoder.
- **Features**: the roads take the classes Lunigiana's do ([section 3](#3-features-featurests)): the
  SS726 Secante (Via Ugo La Malfa) is the region's trunk road, its 27 slip roads primary, and the
  secondary roads keep their class. Its 80 roundabout ways, which carry no `oneway` tag, are oneway
  as OSM implies. Cycleways are walkable paths. OSM building height tags are used where present,
  otherwise existing default heights apply. Road widths use class defaults, or on the main roads
  their `lanes` width: the Secante's `lanes=2` makes it 7 m, not trunk's 8.5 m, and 58 of the 148
  secondary pieces take 3.5, 7 or 10.5 m. The Savio's width is the median of perpendicular
  cross-sections through its OSM bank polygons (each piece the play area's outline keeps of a way on
  its own: way 1029104404's two are 13.8 and 14 m), not the mountain-stream fallback. Neighbourhood
  labels come from OSM place nodes, without Monzone's hand-placed districts or stone cores.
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
  checks that every road has its line (2 vertices or more, a z per vertex), that every piece of the
  Savio is over 8 m and at most 120 m wide (its two are 13.8 and 14 m), the clearance under every
  road bridge (of its 50; it fails with none to check), and the Secante and its slip roads: trunk
  and ramps, in the traffic graph but no Ape's lanes, off the walk graph and with no parked car by
  them. Run `pnpm check` after a build. Preview the map with
  `node src/tools/preview-map.ts 0.3 -2000,-2000,2000,2000 .research/cesena-preview.png --region cesena`.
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
`preview-map.ts` draws one with `--region <key>`. The Sarzana test region (`sarzana-town`, issue
#12: 1.6 × 4.4 km of Sarzana's town, with terrain and Regione Liguria's sources of its own) was
retired with Sarzana's part (issue #20), whose inputs cover its window: its manifest, its folders
and its 16 pinned files are gone, and `sarzana.map-test.ts` checks Liguria's sources on the part's
own files in that window ([Checks and tools](#checks-and-tools)). The Bagnone ridge test region
(`bagnone-ridge`, issue #10: 4 × 4 km round Monte Sillara, x −8000…−4000 by y 20000…24000, part
`sillara`, with terrain of its own and nothing else) was retired with part `bagnone` (issue #22),
whose rectangle covers it: its manifest and its 3 pinned files are gone, and
`terrain-seams.map-test.ts` checks the terrain chain's seams and Monte Sillara's summit on the
shipped map's terrain ([Checks and tools](#checks-and-tools)). It had checked the chain where the
LiDAR stops 1–2 km below the crest and the surface model, Massa-Carrara's 10 m DTM and, past the
regional border on the crest, Emilia-Romagna's DTM 5x5 fill the rest. Of its 2.62 km² of open
ground without LiDAR the canopy filter cleared 1.80 km², so the surface model filled 0.81 km²: on
the mosaic's 2 m cells it kept 45% of the pastures (0.52 of 1.17 km²) and 22% of the bare rock
(0.32 of 1.44 km²), whose relief of 1–3 m it takes as it takes a tree (one pass cleared 1.64 km² and
kept 52% and 28%).

The coast test region (`magra-coast`, issues #13 and #21: 6 × 4 km from Punta Bianca to Luni Mare,
x −14000…−8000 by y −15000…−11000, 9 tiles, with terrain, OSM and Regione Liguria's sources of its
own; it built in 8.5–9.4 s and 729–733 MB on 2026-11-17) was retired with part `coast` (issue #21),
whose rectangle covers it: its manifest, its 21 pinned files (the NC5, the DTM crops, the land use,
the beaches and the isobaths from `fetch-lig`, its OSM extract and its terrain mosaic) and `pnpm
maps`' fourth build are gone. Its checks of issue #13 read the shipped map's coast now, the nine
tiles x −14000…−8000 by y −16000…−10000 (`COAST` in `coast-map.ts`: `readMapWindow` joins them,
the game's lookups read the tiles they ask for) and run in `pnpm test:map`: `coast-sea.map-test.ts`
and `coast-shore.map-test.ts`, and the render checks `water-coast`, `terrain-coast`, `effects-coast`
and `tunnels-coast` ([Checks and tools](#checks-and-tools)). Its twins of the ground, joints and
decks' checks went, as Lunigiana's own read the coast now, its sea included. The terrain chain's
own-terrain and own-OSM machinery (`ownTerrain`, `ownOsm`: the mosaic fetch, `readDtm`) stays,
with no region using it, for the next far test region.

- **`lunigiana-l`**: two rectangles of lucido in an L, x −2400…0 by y 0…3900 (Monzone, its station,
  the Carabinieri and the start, Gragnola's rail layout to lucido's north edge) and x 0…2400 by y
  0…1400 (Equi Terme and its station), 6 tiles; the notch, x 0…2400 by y 1400…3900 round Fazzano,
  Casciana and Codiponte, is real land, its two tiles unlisted, and the build reads no terrain
  there: the grid's tile pass works the 6 listed tiles alone, the catchments end at the notch's
  sides and the place leaves it out ([Pipeline](#pipeline), [What growing a region
  changes](#what-growing-a-region-changes)). It builds in 5.5–6.0 s and peaks at 0.79–0.80 GB,
  2.2 s of it the overview and 0.25–0.26 s the grid's tile pass (arm64, three runs on 2026-11-04 at
  a load average of 5–6 from other work, beside 5.6–6.2 s, 0.79–0.81 GB and 0.31–0.32 s when the
  pass worked the notch's 2 tiles too; 5.3–5.5 s and 0.77–0.78 GB on 2026-10-31, and 3.1–3.2 s and
  0.64–0.68 GB before the overview and the vectors in the tiles, #63). `pnpm maps` builds it after
  the two maps, and CI caches it with them (it reads their inputs and code, so it shares their key,
  and the reproducible job's hash covers it, its overview included). As a test region built from
  Lunigiana's inputs it reads every part's extract, Fosdinovo's too, but an address names only the
  road it stands by (`nameFromAddresses` in `addresses.ts`, [section 3](#3-features-featurests)), so
  the addresses past its edges name none of its roads: before that rule (#18's review), 6 of its
  ways (12 pieces) took names voted from 3.3–8 km away, 80377895 "Via Strada Statale 63 del Valico
  del Cerreto" from the 2 of that street by Soliera and 80377931 "Via Vallecchia" from one in
  Castelnuovo Magra among them, and 11 ways took a name from addresses, where 5 do now.
  `src/tools/__tests__/l-region.map-test.ts` (`pnpm test:map`; without the build every check is
  skipped, saying how to build it, but in CI, which builds it, the file fails instead, so a broken
  `maps` script or cache path cannot pass with nothing checked) loads it and checks, through the
  game's own lookups:
  - the outline walls, walk and drive, run end to end along every edge of the L, and `wallsNear`
    answers them every 4 m along it, the notch's sides included (the cut keeps their walls in the
    listed tiles beside the notch: [Map files](#map-files));
  - every drivable road leaving it (52 cut ends, 15 on the notch's two sides) is crossed by a drive
    wall off the outline within 8 m of its end (the build's cap, 4 m in);
  - a flood on foot from the start, over 2 m cells, stops at the walk walls (`wallsNear`: walls and
    trunks) and never leaves the play area, while it reaches every edge and 10.2 km² of the 12.72;
    with the walls on the notch's west side left out of its lookups it gets out at (1, 3009);
  - every graph node, spawn, POI and platform lies in the play area, and every building's centroid;
  - no road, water, rail or barrier line repeats a vertex in a row where the notch's sides cut it:
    before a cut on a vertex's 0.1 m point took its place, road 1002673816 repeated (0, 1912.5), a
    segment of no length ([section 2](#2-projection-and-play-area-geometryts-play-areats));
  - no tree beyond the outline stands on a road, in a stream or in a building of lucido's map;
  - no wall lies wholly more than 5 m outside the play area: the walls stage blocks no cell whose
    centre lies outside it, so the notch's slopes and banks are walled by the outline alone;
  - its place is the one fitted over its listed tiles' nodes (`placeFrom` over `listedNodes`):
    over every node of the joined heightmap, whose notch holds 0, its floor would be 0 m, and an L
    built when the place was fitted over the notch's terrain fails it (floor 179.4 m against 173.1).

  It reads the L's roads, platform areas and buildings joined from its tiles (`readWholeMap`).
  Beside it, `src/sim/map/__tests__/ground-l.map-test.ts` checks that the ground, surface and water
  lookups answer on the L as the whole map's broad phases did, over the notch too, where a lookup
  reads the vectors of the listed tiles round it, merged ([Map files](#map-files)), and
  `overview.map-test.ts` checks its overview ([The overview](#the-overview)); both skip without the
  build and fail in CI without it, as `l-region.map-test.ts` does.
- **`lunigiana-lucido`**: part lucido alone, x −2900…4900 by y −6100…3900, 30 tiles: the shipped
  map's first part on its own, which the 3x is checked against, as the shipped map is no longer
  lucido alone (issue #17; `x3-region.map-test.ts`, [What growing a region
  changes](#what-growing-a-region-changes)). Its part is Lunigiana's own `lucido`, so `regionOfPart`
  gives Lunigiana for it and the part tools work on lucido as before. It holds 6,388 buildings,
  2,545 areas, 1,079,138 trees and 805 parked spots (2026-11-07). As a test region built from
  Lunigiana's inputs it reads every Lunigiana part's extract (`inputParts`), Fivizzano's and
  Fosdinovo's too, but an address votes only for its own OSM road way, within 100 m of it
  (`nameFromAddresses` in `addresses.ts`, [section 3](#3-features-featurests)), so the addresses
  past its edges name none of its roads. Before that rule (#18's review), the unnamed road nearest
  an address took its street however far it was: 6 of its roads by its north edge (10 pieces in
  x −2699…4900, y 3248…3900: "Via Montenero", "Via Roma" and four more) by addresses in
  Fivizzano's extract up to 5.1 km past that edge, and 8 by its west edge (12 pieces in
  x −2900…−2073, y −5611…3688: "Via Canepari", "Via Martiri della Libertà" and six more) by
  addresses in Fosdinovo's extract up to 8.6 km past it (Via Canepari's, at x −11498); with the rule
  those 14 ways lose them, as lucido built from its own extract alone left them unnamed. On #18's
  code before the review's fixes it built in 23.5 s and peaked at 1.27 GB resident
  (`/usr/bin/time`, 2026-11-07; 15.0 s and up to 1.37 GB at a stage's end on #17's, 2026-11-04);
  on #18's final code it reaches the end of its overview at 14.7 s, 971 MB resident then (the
  build's own print). It is built by hand (`node src/tools/build-map.ts --region
  lunigiana-lucido`); CI never builds it.
- **`lunigiana-3x`**: lucido between two rectangles of terrain only as wide as it, x −10700…12700 by
  y −6100…3900, three times its built terrain and 78 tiles; a mask on lucido's rectangle keeps the
  play area lucido's. Past lucido its terrain is the DTM's tile files' where Lunigiana's grown box
  (#17, #18) filled them, and their edge drawn on elsewhere (`loadDtm`, `drawEdgesOn`): west of
  lucido all of it, as Fosdinovo's tiles reach x −11500, and east of it along lucido's side,
  x 4900…≈ 6050, whose tiles the grown box fills to their edges, and north of y ≈ 1950 to x 10650,
  the tile row Fivizzano shares. On 10 m cells (`sourceAreas`, 2026-11-07) the west block's 78 km²
  are the LiDAR's on 73.64, Liguria's DTM's on 2.23 and the 10 m DTM's on 2.13 (before Fosdinovo's
  tiles the LiDAR's on 13.98 and the edge drawn on the rest), and of the east block's the LiDAR
  covers 20.42 km² and the edge drawn on the other 57.58. Where the tiles end the ground steps, by
  up to 242.6 m east of lucido: 604.7 m at (7228, 1948), 847.3 m at (7228, 1952). Past lucido it
  has no roads or buildings, only the land cover that reaches there: 87 areas run on whole past
  lucido's edge (64 of them forest) and 4,703 more lie beyond it, 800 of them paved, and 2,076,214
  trees more stand while 2 of lucido's go (7,248 areas and 3,155,350 trees against lucido alone's
  2,545 and 1,079,138 on 2026-11-07; 180 fewer than before #18's review, as the Torrente Pesciola
  beyond lucido, drawn 6 m wide since, keeps 183 off its banks). It serves the build's memory and
  time and the cars round
  Monzone. It is built by hand after `lunigiana-lucido` (`node src/tools/build-map.ts --region
  lunigiana-3x`); CI never builds it. On #18's code before the review's fixes (2026-11-07) it built
  in 23.7 s and peaked at 1.84 GB resident (`/usr/bin/time`); on its final code it reaches the end
  of its overview at 22.6 s, 1,440 MB resident then. Alone it built in 21.3 and 21.8 s and peaked at
  1.86 and 1.85 GB on #17's code at bd9c29c, before the fixes to Fivizzano's inputs that followed
  (2026-11-04); on #17's final code, built beside `pnpm test`, it reached its overview at 27.1 s,
  its resident memory up to 1.76 GB at a stage's end. `x3-region.map-test.ts`'s 5 checks pass on
  the 2026-11-07 builds of both.
- **`pontremoli-town`** (retired): 1.6 × 1.6 km round Pontremoli's town, x −20700…−19100 by y
  23100…24700 (lat 44.370–44.384, lon 9.872–9.890 rounded out to 100 m), with buildings of its
  own and nothing else, so no map was built for it. It checked the DBT 1:2000's adapter (issue #11)
  before part `pontremoli` (issue #24) existed: the 2019 CTR maps 1% of the comune and none of the
  town, the DBT of 2010 all of it. Part `pontremoli` retired it, as its rectangle covers the town:
  its manifest, its 12 DBT files, its OSM buildings extract and their lock entries are gone, and
  the checks moved to `src/tools/__tests__/pontremoli.map-test.ts` (`pnpm test:map`, 1.2 s), which
  reads the part's own inputs through the build's readers: Pontremoli's DBT as `fetch-rt
  pontremoli` writes it (the files of ISTAT code 045014 in `data/raw/rt/dbt2k`, read by `readDbt`
  clipped to the town's box, which stays the test's notion of "the town") and OSM's buildings from
  the part's whole extract (`data/raw/osm/pontremoli.osm.gz`). Over the town `readDbt` reads 2,020
  buildings, all with a surveyed eave (house 1,357, shed 312, garage 229, church 39, industrial 37,
  tower 14, barn 9, substation 9, station 6, ruins 5, silo 3), the same as from the retired
  region's cut of the comune. The test checks issue #11's targets and the ids:
  - at least 90% of OSM's building centroids in the town lie in a DBT building, outside its holes
    (OSM's outlines as `osmBuildings` builds them, `building=no` and `building=roof` none:
    `isBuilding`): 1,883 of 2,044, 92.1% (1,884 of 2,049 with those). OSM's outlines lie about 1 m
    west of the DBT's: moved 1 m east 93.2% of the 2,049 centroids fall in, 2 m 88.9%;
  - at least 90% of the units standing on the ground, by their centroid in the town, are 1.5–45 m
    tall (`un_vol_av`): 2,002 of 2,002;
  - every building's id is its own, a safe integer, in Pontremoli's DBT slot (`SOURCES.dbt2k` ×
    2¹⁶ + `comune("045014")`, [section 3](#3-features-featurests));
  - every building's kind and style is one a CTR building code gives, and the town holds a church,
    a tower and a station.

  Without the files it fails at load, saying that `pnpm fetch-raw` restores them, as
  `terrain-seams.map-test.ts` does without the terrain: CI restores `data/raw` for the map tests
  ([Pinned inputs and CI](#pinned-inputs-and-ci)).

Issue #3's scale checks on the 3x, measured on 2026-10-31 (arm64, Node 24.14.1, `/usr/bin/time -l`,
three runs each, a load average of 5–6 from other work), before and after the build's per-tile
stages were sped up (lucido's files the same, byte for byte), and that evening, at a load average of
6–7.5, with the vectors in the tiles and the overview (#63; main's 3x build then took 16.08 s and
1,462 MB in one run, much as in the sped-up row, so the load moves these little):

| Build | Tiles | Wall clock | Peak resident |
|---|---|---|---|
| lucido (`pnpm map`), before | 30 | 12.41, 12.81, 12.71 s | 1,117, 1,096, 1,109 MB |
| `lunigiana-3x`, before | 78 | 28.52, 28.27, 28.17 s | 1,594, 1,592, 1,598 MB |
| lucido (`pnpm map`), sped up | 30 | 8.29, 8.27, 8.30 s | 1,057, 1,040, 1,051 MB |
| `lunigiana-3x`, sped up | 78 | 15.43, 15.71, 15.29 s | 1,476, 1,459, 1,473 MB |
| lucido (`pnpm map`), #63 | 30 | 11.78, 11.57, 11.86 s | 1,218, 1,203, 1,206 MB |
| `lunigiana-3x`, #63 | 78 | 17.93, 17.06, 17.12 s | 1,671, 1,650, 1,549 MB |

- **Memory**: 1.55–1.67 GB (1.46–1.48 GB before #63; 1.85–1.86 GB on #17's code at bd9c29c and
  1.84 GB on #18's, with the real terrain past lucido), under the 3 GB issue #3 asks of a 3× region,
  and 9 MB more a tile: the grid (twice, carved and uncarved, 8 bytes a node; the carved one 2 since
  2026-11-21), the catchments' arrays (15 bytes a node), the walls' blocked cells and the cut tiles
  still grow with the area ([Pipeline](#pipeline)). It was 1.6 GB and 10 MB a tile before the
  catchments' D8 went to a byte a node.
- **Time**: sped up, (15.48 − 8.29) s over 48 more tiles is 0.150 s a tile, against the 0.3 s
  issue #3 asks (0.33 s before), plus a fixed 3.8 s (lucido's 8.29 s less its 30 tiles at that
  rate). The 7.2 s more, stage by stage: the catchments 1.5 s, the grid 1.3 s (2.1 s rather than
  0.85 s), the walls 1.1 s, the write 1.1 s, the cut 1.0 s and the trees 0.85 s; the rest holds
  lucido's features whatever the size. Before, the 15.7 s more were the grid 5.7 s (each of a
  node's 25 DTM samples ran the projection lattice's bilinear twice), the write 4.3 s (gzip on the
  main thread), the catchments 2.1 s, the cut 1.4 s, the walls 1.1 s and the trees 0.9 s
  ([Pipeline](#pipeline) says what changed). Gzip at level 9 takes 78 ms on a synthetic tile
  against 43 ms on a lucido one (the edge drawn on repeats, which lengthens its match chains), so a
  real part's tiles write faster but bring roads, walls and trees the synthetic ones lack. With #63,
  (15.83 − 8.91) s up to the end of the write over 48 more tiles is 0.144 s a tile (the median
  runs). The overview's long side is 4096 px whatever the map's size, so it costs nothing a tile:
  1.2 s on the 3x, whose overview is 4096 × 1750 px, against 2.7 s on lucido's 3195 × 4096.
- **Live vehicles round Monzone** (`x3-region.map-test.ts`, which runs `stand.ts` on lucido alone,
  `lunigiana-lucido`, and on the 3x, seeds 1–6, each in a process of its own, and is skipped without
  both builds): after the player stands 60 s at the start, the parked cars on either map are exactly
  those the dice (`carOn`, a hash of a spot's place and the seed) park on the 42 spots within 300 m
  of the start, which stand where they do on lucido alone, beside 10 traffic and the Carabinieri's
  2, within the 200 parked and 10 traffic `PARKED` and `TRAFFIC.max` allow: 9, 13, 11, 10, 11 and
  11 parked on seeds 1–6 (2026-11-04), the same cars on the same spots in the same paint on both
  maps. So the count does not grow with the map. 9 buildings across lucido's edge, clipped to its
  box on lucido (their centroid inside), are kept whole and dropped by their centroid on the 3x (OSM
  building 700764389 among them, at (−2892.7, 3095.5)), yet both maps keep the same 805 parked
  spots in the same order (807 on 2026-11-04, 808 before #18's review dropped the buildings two
  sources both map). Before #17 the kerbside spots were one per 8
  buildings, cut where the whole map's candidates in hash order reached that count: lucido's 6,399
  buildings took 800 of them, and the 3x's 6,390 took 799, lucido's 800 without spot 367 by that
  building, so every later spot moved one index down, which dice keyed on the place did not see.
  Since #17 a spot is kept by the hash of its own place and those near it, a share of the candidates
  (`KERB_SHARE` in `spawns.ts`, [section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts)), so a grown box drops at most a spot
  by a building it drops across the edge, and `x3-region.map-test.ts` checks that every spot the 3x
  keeps is lucido's and every other it leaves lies within 50 m of the edge.
  `src/sim/__tests__/parked-far.long-test.ts` (`pnpm test:long`) gives Lunigiana three times its
  spots, copies 30 and 60 km east after its own: the cars round the start are still the dice's on
  its own spots; `parked-place.test.ts` lists each spot twice, once with a spot dropped before it
  and once with all the others added before it, and both listings of a spot round the start hold the
  same car on seeds 1–6.
- **What else moves**: in lucido's rectangle the 3x's terrain, its land cover more than 50 m in
  from the edge and the lamps, water beds and parked spots' rests it bakes are those of lucido alone
  (`lunigiana-lucido`) to the bit (`x3-region.map-test.ts`); the place, the catchments, what
  lucido's edge cuts and the walkers' residents near it differ ([What growing a region
  changes](#what-growing-a-region-changes)).

The build's Lunigiana-only constants hold in a test region: the station and Carabinieri POIs may be
out of play (`regionPoi` in `spawns.ts`; a shipped map without them throws), and then no spots are
kept for them, no car park by the station gets spots (`parkedSpots`), `spawns.police` is left out
and the player starts as on Cesena, at the traffic node nearest the origin (`startNear`), each
checked in `spawns.test.ts`; Gragnola's layout swaps no node the play area leaves out
(`conflate.ts`, `conflate.test.ts`). The streams from beyond the map (`OFF_MAP` in
`off-map.ts`) come in only where a region's grid has an edge at their point, and the stone
cores are
Lunigiana's places: a test region's river flows are not calibrated (the L's Aulella carries its own
D8 area alone). Scratch regions without Gragnola, without Monzone and without the rail (x −1000…4900
by y 0…2600, x −2900…0 by y 2000…3900, x 500…4900 by y −6100…−1000) built on 2026-10-31, and so did
three on lucido's box whose play area leaves level crossings and stations out: a mask on its south
half (y −6100…−1100), a slanted mask with a reflex corner, and four rectangles round a hole at
Monzone (x −1000…1500 by y −1000…2000). Before the build kept only the level crossings and platforms
in play, each threw on a level crossing beyond the outline (CTR 23D11 AGE#166, 23D36 AGE#76).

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
system (after an ordinary one a heap emptied of 680 MB of objects still held 719 MB resident, after
this one 71 MB), at each seam in `build-map.ts` (after the sources, the profiles, the terrain
and the world), in `build-world.ts` (after the walls, the trees and the verges), before the DTM's
cells are filled, after the tile pass and the catchments' flood, after each OSM file (`readOsms`)
and between the trees' scatter and their merge; the build's maximum resident set size fell from
2.74–3.14 GB to 2.70–2.78 GB and its peak footprint from 2.95–3.02 to 2.75 GB, with the same bytes
(build standards: [docs/standards/map.md](standards/map.md)), and the cuts of the coast's part
below with the allocator's flags took it to 2.52–2.55 GB and 2.13 GB.

The DTM is the one input two phases read (the sources take the water's widths from it), so
`build-map.ts` hands it from one to the other in a function of its own (`sourcesAndProfiles`) that
returns with the terrain's profiles: a value a running function holds is never collected, and held
in the build's own function it stayed through the world phase and the cut (lucido alone, after the
terrain phase and two full collections: 121 MB of array buffers, 39 MB, the grid alone, once it
goes). Since issue #19 the terrain phase has two steps: `profileTerrain` does everything that reads
the DTM (the profiles, the lines, the water beyond the play area and the whole uncarved grid,
sampled by `uncarvedGrid`), so the DTM goes before the tile pass and the catchments; then
`finishTerrain` does the tile pass from the uncarved grid, the paths' heights on the finished grid,
the catchments and the perched drop, in a function of its own too (`sourcesAndTerrain`), which holds
the profiles and the uncarved grid through the catchments alone. `readSources` works out the
report's terrain-source areas itself and hands on the heights alone, so the sources' codes (a byte a
cell, 222 MB on Lunigiana with Bagnone's part) go when it returns; and the DTM holds its heights in
decimetres in an `Int16Array` (443 MB), read as `fround(dm / 10)`, bit for bit the metres it held as
a `Float32Array` before. `readTiles` reads the tile files into that DTM one at a time
(`assembleTiles` in `dtm-tiles.ts`), its box from the cells each file spans (`tileGrid`), and a cell
is held where its source is not NONE: with Sarzana's part, all 190 tiles decoded at once took 640 MB
beside the mosaic and a mask of the held cells 222 MB more, and the build peaked at 2.93 GB resident
while it read them (2026-11-21). Each row of the DTM holds only its span, the cells from the
westernmost to the easternmost its tiles' files span in it (`spans`), and a cell past it reads the
span's nearest (`dtmHeight` clamps to it), which is the edge `drawEdgesOn` drew along the row when
the DTM was one mosaic over the box; a row holding no height reads the nearest that holds some
(`drawn`), as its copy did. Bagnone's part grew the box by its whole width for its five columns of
tiles, to 18,081 × 18,141 cells (328 million, 984 MB of heights and sources), of which its rows'
spans hold 221,722,646 (2026-12-08): the sources' stage ended at 2,102–2,143 MB rather than 2,652
MB, and the profiles' end, where the uncarved grid is sampled beside the DTM, at 2,088–2,120 MB
rather than 2,670 MB (single builds, the build's prints). `assembled` in `build-map.ts` puts the map
together in a function of its own too, so the sources, the finished terrain and the world go before
the cut (at 33789c02 the cut stage ended at 2,533 MB resident rather than 2,973 MB, one build each,
the finished grid then 362 MB of `Float64Array`). The finished grid is held in decimetres (`DmGrid`
in `terrain.ts`): the tile pass works each tile's window in metres, rounds it to 0.1 m and writes it
into an `Int16Array`, which the ground under the decks, the phases after the terrain and the cut
read as `dm / 10`, the metres it was rounded to, bit for bit, and which the global file's heightmap
is, with no copy: 91 MB for Lunigiana's 8426 × 5376 nodes, against 362 MB from the tile pass to the
map put together and 91 MB more for its copy in decimetres before (a node rounded to −0, 10,031 of
Lunigiana's and 336 of the coast's, reads +0, as the game reads it, and moves no byte of any
region's build). The trees are held as `Int32Array` triples, (x, y) on whole metres and the scale in
decimetres (`TreeList` in `trees.ts`), which the cut turns back into metres for the tile file, in a
part for each tile as the scatter makes them (`scatterTrees`): Lunigiana's 8,937,478 took 214 MB as
`Float64Array`, twice over while the tiles' scatters were merged, and take 107 MB; the 18,657,089
with the coast's and the Cisa's parts, 224 MB and their ids 75 MB (18,207,421, 218 MB and their ids
73 MB, with the Cisa's and Pontremoli's; 14,964,413, 180
and 60 MB, with Pontremoli's part alone) are never merged (the cut sends each tile the trees of every part that fall in
it, `mergeTrees`, and the clearance's trunk index is a point index on each part).

The output cuts the map into its tiles once ([Map files](#map-files)), one at a time, each packed
with an empty hash as soon as it is cut and held deflated at level 1 until the bake or the write
reads it (Lunigiana's 220 held 0.35 GB packed through the cut, the bake and the write; deflated at
level 1 their whole files, 440 MB gunzipped, take 91 MB, and one inflates in 1.8 ms): its nodes from
the grid (whole decimetres, an `Int16Array`), its land cover rasterised for its cells alone
(`coverBlocks` in `raster.ts`, with the whole raster's arithmetic, so no raster of the whole map is
ever made; the areas are sorted and boxed once, and a tile fills only those whose box comes within a
cell of it: the cut took 1.9 s rather than 2.4 s on the 3x test region, whose tiles in a row each
scanned every area of the row), and its walls and trees in the whole map's order (sorted by tile
once). The walls' blocked cells are worked out tile by tile too: the slope test and the 3 × 3
majority filter of a tile's cells read one cell past it, from the grid, into one byte a cell over
the whole map, a bit per kind (walk, shore, drive and the drive's shore: an array of 73 MB each with
Bagnone's part, which macOS's allocator kept resident once freed, through the trees, the spawns and
the cut), each kind traced as one (the loops in the order of their lowest crossing, each simplified
and split as it is traced, so only the loop at hand is held). The cut also places the vectors: each
road line, river, barrier, building and area goes, whole, into every listed tile one of its
segments' boxes (a building's or an area's outer ring's box) comes within `HALO` (32 m) of, the tile
indices clamped to the list as a lookup's are (`vectorMembers` in `tile-vectors.ts`; [Map
files](#map-files)). It throws where a road's carriageway or verge, or a river's bed, reaches past
the halo off its line (the most today is 13 m, the Aulella's bed), since a lookup at a point reads
that point's tile alone, and on a water piece of more than `WATER_VERTICES` (65,536) vertices, since
the rivers' sound keys a reach by its piece and vertex. The global file keeps the roads' attributes
and, for readers far from the player, copies of what the railway points at: each level crossing's
road line, each platform's rings and each station's building (`derived`).

The bakes are one registry, one entry per bake (`lanes`, `parked`, `floors`, `bells`,
`farms`, `lamps`, `mouths`). `BAKES` in `src/tools/bake-landings.ts` names where each lands, a path
into the global map (`["derived", "mouths"]`; the parked bake lands both the spots and the Carabinieri's cars, `spawns.parked` and `spawns.carabinieri`) or the tiles (the water's floors on the water pieces, the farms and the lamps each in the tile that holds it, `Tile.farms` and `Tile.lamps`: the cut places them by their point, a farm by its building's centre, with `slotAt` in `src/tools/placement.ts`), and what
the provisional map holds there: an empty table, and the parked spots as built with no level bits.
`bake.ts` holds each one's run under the same name, and the types fail a bake that lands or runs
without the other. The landings live apart from the runs because the runs load their owners, which
decode `MAP`, and the cut must make the provisional map before anything decodes it.
`cut.global(bakes?)` writes the cut's own parts, then each landing in registry order, its baked
value or, missing, its empty one: first the top-level ones (`lanes`), then
`derived`, the railway's copies first and then its landings (`bells`,
`mouths`), which is the global file's key order; a value written over a key keeps its place.

The bake (`bake` in `src/tools/bake.ts`) runs the game's own code on the map cut so far, which it
reads through a store that keeps 16 tiles decoded and drops the first one read past that, as a host
drops tiles: on lucido alone the cut and the bake took 10.5 s with 4 kept, 4.9 s with 9, 2.0 s with
16 and 1.4 s with all 30 (one build each on 2026-10-31; 7.6, 3.7, 1.5 and 1.2 s before the vectors
moved into the tiles). It is handed the whole map's roads, buildings and water (`cut.whole`), which
the game holds only near the player, for the tables that read them all: the farms (`bakeFarms`,
given the buildings as one layer with their indices), the lamps
(`bakeLamps`, the roads), the water's floors (`bedOf`, each piece) and the bells (`bellsOf` in
`src/tools/bells.ts`: the tallest church or tower of every district disc that has one, two discs of
one name each ringing their own). The bakes whose
items each read the tiles round them work through the items in the order of their tiles (`byTile`
in `src/sim/map/kinds.ts`: south to north, then west to east), so the store holds the tiles a run
of them reads: the lanes (`bakeLanes`) by
their traffic edges' midpoints, every model fitted to an edge in turn, the parked spots
(`bakeParked`) by the spots, and the lamps (`placeLamps`) by the points tried along the lit roads,
each point's lamp worked out first and then placed road by road as before. In their own order, on
Lunigiana's 190 tiles with Sarzana's part, the lanes read 8,857 tiles, the parked spots 11,444 and
the lamps 3,350, in 101 s, 136 s and 27 s, and the build's bake took 405–457 s; so, 376, 263 and
390 tiles in 6.7 s, 2.7 s and 3.2 s (the shipped map's tiles served from memory through the same
store, 2026-11-21), and the bake 35.9–38.2 s (three builds each). Then each tile's file is made
again with its water's baked floors (its line and its vectors' coordinates written again
before its dense layers, `relineTile`), the hash is taken over the global file and each tile,
all unstamped, and each file is stamped (a tile's JSON line rewritten with the hash), gzipped at
level 9 and written, 8 at a time on libuv's 4 threads (`writeGzipped`): the same bytes as one at a
time, in 0.5 s rather than 1.6 s on lucido and 1.6 s rather than 6 s on the 3x test region, whose 78
tiles gzip at 74 ms each (before the vectors moved into the tiles; lucido's write takes 0.6 s with
them, Lunigiana's 102 tiles 2.9 s, 2.0 s for its 79 before Fosdinovo's part). Last, `build-map.ts`
paints the overview from the built map's vectors and writes it beside the tiles, after them, since
writing the tiles empties their directory first: 2.7 s on lucido, 4.2 s on Lunigiana (3.7 s before
Fosdinovo's part) and 2.1 s on the L test region ([The overview](#the-overview)).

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
sampled before the pass, rather than averaged from the LiDAR during it, and the catchments then run
on that grid, accumulating their areas in its buffer. Once
every tile is written, the ground under the decks is lowered on the whole grid (`deck-ground.ts`,
[section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)):
where a deck stands clear of the ground is read along it, across the tiles' seams, so it is no
window's work. It took about 30 ms on Lunigiana's 219 decks and Cesena's 56 (2026-11-06, before
Fosdinovo's part); Lunigiana has 814 since Sarzana's part, 625 road bridges and 189 rail bridges
(438 with Aulla's part), and Cesena 56 still (2026-11-21).

A tile of the box the region's parts leave out (an L's notch, [Map files](#map-files)) is never
worked, so the build reads no terrain there and needs none there (Lunigiana's box holds 26 such
tiles, in the one notch its parts leave, south of Fosdinovo's and lucido's and east of lucido's;
45 in two before Sarzana's part filled the one west of Fosdinovo's: [section
2](#2-projection-and-play-area-geometryts-play-areats)). A node only such tiles hold stays 0 in the
uncarved grid, as `joinTiles` leaves it in a map read whole, and the catchments take it for an
outlet (section 6); the place is fitted without it ([The global file](#the-global-file)). In the
finished grid it then takes the listed node the game reads there (`extendEdges`: the nearest one in
the listed tiles round its own, as `nodeAt` in `src/sim/map/tiles.ts` and the coarse grid's `readAt`
read it), so what reads the grid past the play area's inner edge reads the edge extended, as the
grid's clamp gives past the bounds: the walls' slope test and majority filter beside the notch, a
building's floor and a road's height there, and a water sample on the notch's side, whose cell is
the one past it (4 on the L test region, at x 0, which read the finished grid after the pass). Left
at 0, the cliff down to it blocked the leg's cells along the notch's west side: on the L test region
296 walk and 259 drive walls more, and 68 and 164 others gone (2026-11-04).

Pairings that would grow with the square of the region are indexed: the level crossings, the
water's mouths and the catchments' inflows by node id, the chains' growth order (section 7) by the
node ids already set, the road–rail and line–water crossings gated by their boxes, the OSM
buildings tested against the surveys' mapped areas through a grid of the areas' boxes, the kerbside
spots' 9 m spacing against the spots taken in the 9 m squares round them, and the parapets'
openings and the walls under the decks read from indexes of the roads' segments that come near a
bridge alone (`nearBoxes` in `geometry.ts`: the 64 m squares the bridges' boxes cover; an index of
every road, built three times, took about 1.6 GB of the JS heap at the walls stage's start, and the
build peaked there at 4.27 GB resident). The indexes of segments (`segIndex`) keep each segment's
ends and radius in a `Float64Array` and each bucket's segments in a chain of `Int32Array` entries,
and the walls under the decks read their fields from typed arrays a row of the lattice at a time
(`Field` in `deck-space.ts`), not from an object a segment, an array a bucket and a `Map` a node.
Each row of a field spans the columns within reach of the deck segments across it (`bandOf`), not
their boxes, which along a long diagonal deck grow with the square of its length: sized to the
boxes, Lunigiana's 1,101 fields held 50.5 million slots for 12.2 million nodes within reach (4.18
million for 573,000 in the largest).

On 2026-10-31 (arm64, Node 24.14.1, `/usr/bin/time -l node src/tools/build-map.ts`, three runs at
a load average of 6–7.5 from other work, each beside a build of main) the build of lucido alone
peaked at 1.20–1.22 GB resident and took 11.6–11.9 s, against main's 1.04–1.06 GB and 8.4–8.7 s: the
overview adds 2.7 s and its pixels, and the bake 0.5 s (1.2 s against 0.8 s), now that the residents
read the buildings through the tiles. Before the vectors moved into the tiles (#63) the build took
8.3 s and 1.04–1.06 GB that afternoon, 1.10–1.12 GB and 12.4–12.8 s that morning, before the grid's
nodes, the catchments, the land cover's fills and the write were sped up (the same files), and
1.30–1.46 GB and 13.6–13.9 s on 2026-10-30 with every stage at the top level of `build-map.ts` and
the map cut twice. The grid's tile pass takes 0.88 s (0.029 s a tile) and the cut 0.82 s (main's
0.81 s: placing the vectors costs little). The stages ended at (s from the start, and the resident
MB the build prints then, the median of the three runs):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 0.65 | 1.26 | 1.34 | 1.36 | 2.24 | 3.07 | 3.66 | 5.22 | 5.95 | 6.22 | 6.24 | 7.06 | 8.31 | 8.91 | 11.65 |
| MB | 522 | 553 | 566 | 570 | 656 | 665 | 698 | 831 | 778 | 886 | 886 | 871 | 1,059 | 1,097 | 1,205 |

With Fivizzano, 79 tiles over a box of 99, the build reached the end of its overview at 74.6 s and
peaked at 2.04 GB resident (2026-11-04, `/usr/bin/time` over `pnpm maps`, whose largest process is
Lunigiana's build; a second build of the same hash reached the end of its overview at 74.3 s). Its
stages ended at (s from the start, and the resident MB the build prints then):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 3.48 | 6.35 | 7.71 | 7.82 | 11.90 | 15.04 | 15.93 | 23.09 | 25.84 | 26.85 | 26.92 | 29.83 | 68.89 | 70.92 | 74.59 |
| MB | 1,553 | 1,302 | 1,353 | 1,367 | 1,669 | 2,012 | 894 | 1,241 | 1,199 | 1,771 | 1,705 | 1,752 | 1,779 | 1,875 | 1,747 |

The bake takes 39.1 s of it, against 1.2 s on lucido alone (its store keeps 16 of the 79 tiles
decoded; how much of that is tiles read again is not measured), and the build peaks at the end of
the water stage, at 2,012 MB, with the grid alone 152 MB (3976 × 4776 nodes at 8 bytes).

With Fosdinovo, 102 tiles over a box of 132, the build reached the end of its overview at 123.9 s
and peaked at 2.68 GB resident (2026-11-07, `/usr/bin/time` over `pnpm maps`, as above; a second
build of the same hash, `pnpm map` alone, at 124.3 s and 2.68 GB, and the same code without
Fosdinovo's part at 76.7 s). Its stages ended at (s from the start, and the resident MB the build
prints then):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 3.86 | 7.90 | 10.33 | 10.49 | 16.40 | 20.20 | 21.02 | 31.84 | 35.99 | 37.31 | 37.40 | 41.27 | 116.87 | 119.75 | 123.91 |
| MB | 1,518 | 1,677 | 1,748 | 1,769 | 2,168 | 2,680 | 1,162 | 1,496 | 1,665 | 2,488 | 2,348 | 2,372 | 1,619 | 1,843 | 1,941 |

The bake takes 75.6 s of it, near twice Fivizzano's 39.1 s for 23 tiles more (its store still keeps
16 tiles decoded), and the build peaks at the end of the water stage, at 2,680 MB, with the grid
alone 211 MB (5526 × 4776 nodes at 8 bytes). The review's fixes that followed (each road piece
cored at its own width, the rail's run-outs, the graph, the lanes and the residents in packed
sections) leave that much as it was: on #18's final code `pnpm map` alone reached the end of its
overview at 124.8 s, the grid stage's end at 2,176 MB, the water stage's at 2,689 MB, and the bake
took 75.7 s (the build's own prints, 2026-11-07).

With Aulla, 153 tiles over a box of 198, the build reached the end of its overview at 324.9 s and
peaked at 2,587 MB resident at the end of the cut (2026-11-18, `pnpm maps` on the final code, the
build's own prints). Its stages ended at (s from the start, and the resident MB the build prints
then):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 8.13 | 19.23 | 31.28 | 31.79 | 63.12 | 75.75 | 81.03 | 115.89 | 122.99 | 124.91 | 125.06 | 132.54 | 316.26 | 320.91 | 324.86 |
| MB | 1,710 | 1,978 | 1,571 | 1,566 | 2,260 | 2,673 | 1,880 | 2,311 | 2,530 | 2,564 | 2,504 | 2,587 | 1,668 | 1,968 | 1,936 |

The bake takes 183.7 s of it (its store still keeps 16 tiles decoded). Before the memory work
above, on Aulla's first build (c4a5aa9), the build peaked at 3.29–3.74 GB resident (3.50 GB of
peak memory footprint) at the end of the water stage and the spawns; across runs of the final code
it peaked at 2.56–2.86 GB resident (2.24–2.63 GB of footprint) in 299–346 s on this machine. On
macOS with 32 GB of RAM or more, libmalloc's large-allocation cache keeps about the last 64 freed
blocks of about 1 MB or more resident, so a stage's resident memory at its end, and the peak, move
about ±0.3 GB from run to run with the GC's timing; `MallocLargeCache=0` shows the live peak
(2.31 GB at the spawns, before the last two memory changes), and the peak memory footprint is
steadier than the resident set.

With Sarzana, 190 tiles over a box of 216, the build on the part's code (4d92a13) reached the end
of its overview in 662.8–735.2 s and peaked at 4.20–4.27 GB resident (3.78–3.84 GB of peak
memory footprint) 10–12 s into the walls stage, where the parapets and the walls under the decks
built three indexes of every road's segments, and the bake took 405–457 s (2026-11-21,
`/usr/bin/time -l node src/tools/build-map.ts`, three builds at a load average of 6–40 from other
work). Its stages ended at (s from the start, and the resident MB the build prints then, the first
build):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 14.16 | 41.16 | 64.98 | 65.71 | 122.25 | 135.15 | 146.73 | 220.10 | 229.60 | 234.23 | 234.41 | 245.65 | 650.58 | 657.60 | 662.84 |
| MB | 2,167 | 2,354 | 2,346 | 2,351 | 2,501 | 2,863 | 2,677 | 3,300 | 3,425 | 3,570 | 3,390 | 3,471 | 2,538 | 2,805 | 2,762 |

The first round of work that followed (to e5f7a67e), every change byte-identical on the four
regions (the indexes near the bridges, the bakes tile by tile, the catchments' mask in a loop, the
DTM's tiles read one at a time, the cut without the sources, the terrain and the world, the
segments' indexes and the deck fields in typed arrays, the kerbside spots spaced by squares, and
the heap's growth, below), took it to 2.69–2.74 GB resident (2.58 GB in a third build, part of
whose pages memory pressure from other work compressed) and 2.32–2.35 GB of footprint, in
273.5–326.4 s, the bake 35.9–38.2 s (three builds at a load average of 6–37). Its stages ended at
(the first build, at a load average of 6–16):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 14.80 | 36.11 | 60.38 | 61.11 | 115.79 | 126.72 | 137.99 | 201.16 | 210.46 | 214.11 | 214.30 | 225.56 | 261.41 | 268.24 | 273.45 |
| MB | 1,947 | 1,777 | 1,745 | 1,750 | 1,960 | 2,317 | 2,080 | 2,068 | 2,465 | 2,541 | 2,533 | 2,616 | 1,606 | 1,902 | 1,903 |

It then peaked at the end of the cut, which held the map put together (its walls, trees and
heights, about 0.5 GB) beside the tiles it packs (0.29 GB unstamped, without their vectors), with
the trees' merge and the spawns within 0.1–0.2 GB of that, and the finished grid's 362 MB through
the whole world phase. A sampling heap profile that counts what was collected
(`HeapProfiler.startSampling` with `includeObjectsCollectedByMajorGC`) and `vmmap --summary` at
each stage's end found where the resident set went beyond what was live. V8 let the JS heap grow
up to fourfold past what a full collection left before the next, so the stages' short-lived
indexes and fields took the resident set 0.6–0.9 GB past the live heap at the walls stage's start,
again and again; growing it by a fifth (`--heap-growing-percent=20`) took the peak from 3.40 to
2.78 GB resident at no cost in time (one build each, to the end of the cut), and without it
e5f7a67e peaked at 3.04 GB (one build). `pnpm map` and `pnpm maps` give the flag on node's
command line, V8's supported way; `build-map.ts` sets it too (`setFlagsFromString`) for a build
run as `node src/tools/build-map.ts`, though V8 may ignore a flag set once it has started.
`Uint8Array.from` with a mapping function lists its source first: over the grid's 45 million
nodes, 1.1 GB of the JS heap for a second at the catchments' start.

The second round (to eacc0a79) held the finished grid in decimetres and the trees in 32-bit
integers, and cut each deck field's rows to the bands within reach of its segments (above), every
change byte-identical on the four regions again. It took the build to 2.32–2.36 GB resident and
2.16–2.19 GB of footprint, in 274.5–279.3 s, the bake 35.5–37.0 s (three builds, `/usr/bin/time -l
node --heap-growing-percent=20 src/tools/build-map.ts` as `pnpm map` runs it, at a load average of
5–8 from other work). Its stages ended at (the first build):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 14.25 | 35.44 | 60.17 | 60.91 | 119.02 | 129.28 | 140.37 | 204.14 | 213.06 | 216.61 | 216.67 | 227.59 | 263.06 | 269.66 | 274.85 |
| MB | 1,950 | 1,766 | 1,777 | 1,762 | 1,749 | 2,106 | 1,866 | 1,795 | 2,037 | 2,142 | 2,144 | 2,285 | 1,652 | 1,946 | 1,942 |

It now peaks at the end of the profiles, 75–84 s in, where the uncarved grid (362 MB of
`Float64Array`) is sampled beside the whole DTM (443 MB of heights) and the profiles: 2.26–2.29 GB
resident, sampled every 0.5 s. The end of the cut comes within 0.1 GB of that (2.18–2.29 GB, the
build's prints), and the catchments and the spawns within 0.15–0.3 GB. Without the heap's growth
flag it peaked at 2.57 GB resident and 2.44 GB of footprint, at the end of the profiles too (one
build): the flag no longer stands between the build and 3 GB, but takes 0.2 GB off its peak. macOS's
allocator keeps freed blocks resident: the large blocks' cache (`MALLOC_LARGE (empty)` in `vmmap`,
0.27 GB from the sources' stage through the profiles' end, 0.2–0.6 GB through the walls and the
spawns before), empty small regions (about 0.3 GB, mostly clean), and its libraries take about 0.3
GB. With the cache off (`MallocLargeCache=0`, one build of the second round's code) the build's peak
footprint was 1.65 GB, against 2.16–2.19 GB with it: about 0.5 GB of the peak is freed blocks macOS
keeps for reuse, not memory the build holds (that build's resident set, 1.73 GB at most, was lowered
by memory compression under other work). Under memory pressure from other work, the system
compresses the build's pages out of its resident set (`vm_stat`'s compressions rise), so the peak
memory footprint, which counts them, is the figure to compare then.

On the part's final code (2026-11-21, `pnpm maps` twice, both builds of hash 25250ec895fe3e1f, the
build's own prints) the build reached the end of its overview at 261.7 and 259.2 s, the bake took
33.2 and 33.4 s, and the prints peaked at the end of the cut, at 2,232 and 2,204 MB resident.
Its stages ended at (the first build):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 14.43 | 34.78 | 59.79 | 61.22 | 114.02 | 122.36 | 132.59 | 195.57 | 203.97 | 207.31 | 207.35 | 217.60 | 250.75 | 257.07 | 261.67 |
| MB | 1,956 | 1,809 | 1,812 | 1,820 | 1,672 | 2,034 | 1,802 | 1,780 | 2,015 | 2,106 | 2,107 | 2,232 | 1,588 | 1,941 | 1,938 |

With Bagnone's part (issue #22), 220 tiles over a box of 324, the box reaching y 26000 across its
whole width for Bagnone's five columns of tiles, the branch's first build (0500de51) peaked at 3.14
and 3.29 GB resident (`/usr/bin/time -l`, two builds), over the 3 GB check, at the end of the water
stage (3,107 and 3,252 MB printed), against Sarzana's 2.32–2.36 GB, while its data grew by about a
sixth: what the box sizes (the DTM, the grids, the catchments' arrays) grew by three fifths.
`process.memoryUsage()` through the catchments' steps found it: the priority-flood pushed every
node outside the listed tiles onto its heap (21,583,091 of the grid's 72,682,676, the notches and
the sea), which grew to 33,554,432 slots of 12 bytes, and the resident set rose from 2,336 to
3,062 MB while it was seeded. A node outside with only outside nodes round it reaches none the
flood has not seen, so it is marked and never pushed (38,083 seeded, 524,288 slots at most), and
the water stage ended at 2,662 MB. The build then peaked at the profiles' end, 2.85 GB, where the
uncarved grid (581 MB) is sampled beside the DTM, and at the spawns and the cut, 2.6–2.8 GB, and
`vmmap --summary` at each stage's end showed why the resident set ran 1.3–1.7 GB past the live
array buffers and heap: 0.4–0.6 GB of large blocks macOS's allocator keeps for reuse once freed
(`MALLOC_LARGE (empty)`), among them the walls' four blocked-cell arrays of 73 MB, and 0.4 GB of
its libraries. Four more cuts, every one byte-identical on the four regions, took it under: the
DTM's rows hold their spans alone (above); the walls' blocked kinds share a byte a cell; the tile
pass marks the sea's nodes in its listed array, which the catchments read as their land, and the
flood marks the nodes it reaches in the bytes the routing then counts its inflows in (three arrays
of 73 MB fewer at the water stage); and the cut holds its tiles deflated (above). On the final code
(2026-12-08, `/usr/bin/time -l pnpm map` twice, both builds of hash 4e96b6967cfb1b01) the build
peaked at 2.64 and 2.61 GB resident, at the end of the spawns, reached the end of its overview in
381.6 and 386.1 s (381.9 and 386.4 s real), and the bake took 43.2 and 43.9 s. Its stages ended at
(the first build):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 18.59 | 41.80 | 86.89 | 88.75 | 177.54 | 188.44 | 198.93 | 295.87 | 306.57 | 310.67 | 310.73 | 324.98 | 368.15 | 376.09 | 381.57 |
| MB | 2,120 | 1,983 | 1,956 | 1,957 | 1,993 | 2,416 | 2,051 | 2,111 | 2,482 | 2,638 | 2,640 | 2,322 | 1,488 | 1,898 | 1,922 |

With Comano's part (issue #23) the box stays as Bagnone's grew it (x −23100…10600 by y −8500…26000,
324 tiles) and 35 more tiles are listed, i −2…4 in rows j 7…11, 255 in all (8,750,000 more listed
nodes, 60,138,926 of the 72,682,676). On the final code (2026-12-09, `/usr/bin/time -l pnpm maps`,
the four builds in 540.7 s) the Lunigiana build peaked at 2.91 GB resident, reached the end of its
overview at 493.9 s and baked in 51.5 s; the prints peaked at the end of the railway, at 2,800 MB,
no longer at the spawns' end. Two builds of the code before its review, one in another checkout,
gave the hash 28508ed48aeeb242 and the same gunzipped bytes (SHA-1 b9136f0a59f6f1e046142b8880c882b89359857f).
Its review's fixes (2026-12-09) took it to de66651bc61d5955, two builds identical (SHA-1 fa2d9afa06f005f63367269c99ffc9590bb95f63): the
bells one per district disc and the Castello di Comano's disc 130 m (068c8305f7639053 alone), the
summits' disc bends and the Cerreto's closed bend (a7f005f5b56199b3 alone: against 28508ed48aeeb242
`pnpm map-diff` moves only the outline, the walls, 11 roads changed, 1 added and 2 removed (paths
across the bent edges, and two of the SS63's pieces by the Cerreto's, by up to 2.4 m where the edge
cuts them), the graph and one lane of each kind along the bent edges (x 3406…8719, y 13104…18484),
and one heightmap node, by 0.1 m, at (6960, 15892) by the Cerreto's), and the Taverone sized by the
watercourse draining into it (5e686ec612bd8f42 alone).
The part's first build, before its water and tables were merged (hash ee4b5b4bd5c9a80a), took 467.9 s
and peaked at 2.86 GB. Its stages ended at:

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 21.27 | 46.53 | 103.19 | 105.35 | 206.43 | 218.43 | 228.95 | 363.95 | 376.10 | 380.73 | 380.79 | 396.97 | 444.52 | 453.46 | 459.52 |
| MB | 2,205 | 2,110 | 2,072 | 2,072 | 2,039 | 2,418 | 2,703 | 1,920 | 2,365 | 2,555 | 2,558 | 2,540 | 1,521 | 1,986 | 1,969 |

With the coast's part (issue #21) the grid is 86,374,926 nodes of 4 m, and Lunigiana's build on the
code before this round (0e59bfe2, node run directly, 2026-12-09) peaked at 3,021,291,520,
3,092,758,528 and 3,153,674,240 B resident (hash 297c0cc43bf6cf66, the gunzipped files' `shasum`
90d4de8c7e01a43d37bb9c3926f1d4792f68ebaa), in the spawns' stage, 3.0–3.1 GB, with the catchments' at
2.8 and the sources' at 2.7 (each second's sample of the build's resident set). On the final code
(2026-12-10, `/usr/bin/time -l pnpm map`, three builds one after another at a load average of
2.2–3.7 from other work, the same hash and `shasum` each) it peaked at 2,546,417,664, 2,537,439,232
and 2,523,594,752 B reaching the end of the overview in 585.5, 587.4 and 583.7 s (the bake 54.7,
56.2 and 54.7 s), the peak again in the spawns' stage, 2.42–2.48 GB sampled each second, with the
catchments' at 2.28 GB and the sources' at 2.16 GB; run directly (`/usr/bin/time -l env
MallocLargeCache=0 node --heap-growing-percent=20 --max-semi-space-size=16 src/tools/build-map.ts`,
a fourth build) it peaked at 2,526,183,424 B resident and 2,133,685,416 B of footprint. Its stages
ended at (the first build):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 29.24 | 64.47 | 146.06 | 148.73 | 271.48 | 285.03 | 302.18 | 473.67 | 488.12 | 495.38 | 495.45 | 515.24 | 569.93 | 580.16 | 585.53 |
| MB | 2,130 | 2,209 | 1,749 | 1,750 | 2,195 | 2,311 | 1,541 | 2,270 | 2,082 | 2,504 | 2,506 | 2,141 | 1,533 | 2,003 | 1,798 |

What limited the peak was not what the stages hold. At the graph's end, 3.0–3.1 GB resident, a heap
snapshot counted 1.4 GB (array buffers 637 MB, JS arrays' elements 495 MB, 1.18 million objects 86
MB, 4.3 million boxed doubles 68 MB) and `vmmap` found the rest in V8's heap and young generation
(1.3 GB; the young generation alone 134 MB, measured at the roads' stage) and in blocks macOS's
allocator had freed and kept resident (0.62 GB). The cuts, each byte-identical on the map: the walls
held as `Float64Array`s of exactly their length (the JS arrays kept 97 MB for 69 MB of walk walls),
the clearance index's fill cursors dropped when it is built (21.6 MB an index), the road graph's
spurs pruned with one array of degrees (the heap 70 MB lower), each OSM file collected as it is read
(1,340 MB resident after the OSM, 1,748 MB before), and the catchments' owner in a table of the
691,375 nodes a water burned (12.6 MB, against 173 MB for an `Int16` a node) with the D8 direction
and the inflow count in the two nibbles of one byte (86 MB). With macOS's allocator keeping what
they freed they did not lower the peak (3.06 GB, one build); with its cache of large blocks off
(`MallocLargeCache=0`, which `pnpm map` and `pnpm maps` set) 2.69 GB, and with V8's young generation
cut to 34 MB (`--max-semi-space-size=16`) 2.54 GB (one build each; build standards:
[docs/standards/map.md](standards/map.md)).

With Pontremoli's part (issue #24), before Comano's was merged in, 258 tiles over a box of 76
million nodes (the DTM 519 MB of heights and 260 MB of sources, the uncarved grid 609 MB, the trees
13,073,798), the build peaked at 3.00 and 3.19 GB resident at the end of the spawns on the part's
first build (`/usr/bin/time -l node --heap-growing-percent=20 src/tools/build-map.ts`, 2026-12-09,
hash 4205c86d25ad352c, the `spawns` stage printing 2,864 MB), from 2.61–2.66 GB with Bagnone's.
Sampling the resident set every second, `vmmap --summary` through a stage and a sampling heap
profile after a full collection found that what the stages held was not what they needed: at the
spawns 1.0 GB of the heap, 0.7 GB of typed arrays and 0.3 GB of the binary were live, against
2.5–2.9 GB resident. The rest was blocks the allocator kept once freed (`MALLOC_LARGE (empty)`:
macOS caches the last 64 or so freed blocks of 1 MB or more, up to 0.7 GB on a machine with 32 GB of
RAM or more, and `MallocLargeCache=0` frees them at once, which was how a stage's live peak was
read): the DTM's 519 MB through the profiles and the tile pass, the uncarved grid's through the
world phase, 43 platform depth arrays of up to 132 MB at the railway, the walls' 76 MB of blocked
cells, the indexes' grown copies and 8 MB a tile for the tile windows; and the trees, 209 MB twice
over while the tiles' scatters were merged, then 209 MB of parts the allocator kept. Seven changes,
none moving a byte of the build's output (the build before and after printed the same hash on the
same inputs every time, and their gunzipped files have one `shasum`,
6aac80dbdc8b443d28346c4166bedf166018affc):

- the trees stay in a part for each tile: the cut sends each tile the trees of every part that fall
  in it, and the clearance's trunk index is one point index per part;
- `unmapped` made the arrays of 1 MB or more that a stage lets go over a WebAssembly memory, which
  V8 unmaps when it collects the array: the DTM and its codes, the uncarved grid, the catchments'
  arrays, the walls' blocked cells, the platforms' masks and depths, the segment and point indexes'
  buckets and their grown copies (merged with the coast's part, `MallocLargeCache=0` does that for
  every freed block, so `unmapped` went);
- the tile passes over the windows reuse one buffer for each (`windowBuffer`) rather than 8 MB a
  tile;
- the walls, the trees and the graph are built in a function of their own, so the ground over the
  finished terrain (108 MB of heap) goes before the verges and the spawns;
- the catchments' routing is a function of its own and each node's owner (152 MB) is made after it,
  from the nodes each water burned as (node, water) pairs (merged with the coast's part, its table
  of the burned nodes and its one byte for the direction and the inflow hold less, and replace it);
- the DTM is the first thing read, and the terrain sources' areas worked out as it is, so its
  source codes (260 MB) go before the OSM extracts and the surveys fill the heap (the stage's
  first line moves from 26 to 64 s, the areas being its 38 s);
- `lap` collects the heap (through `collect.ts` since the merge with the coast's part), as does the
  build after the profiles and after the world: a wasm memory is freed only when V8 collects its
  array.

On the final code before Comano's part was merged in (`/usr/bin/time -l`, 2026-12-09) the builds
peaked at 2.61 GB (2.38 GB of footprint) at the end of the profiles, where the uncarved grid is
sampled beside the DTM, and at 2.63 GB (2.44 GB) at the end of the spawns (the `spawns` stage
printing 2,520 MB), both at bea8c9d6, and at 2.51 GB at 55b78698 (a load average of 35–60, whose
compression the peak does not count), against 2.59, 2.59, 2.72 and 3.05 GB (2.67–2.76 GB of
footprint) for the code before, on the same inputs. Beside each other, at the same load, the builds
before and after peaked at 2.72 and 2.61 GB, and, with the changes but the collections (37ded841),
at 3.05 and 2.90 GB, the `spawns` stage printing 2,514 and 2,255 MB, then 2,903 and 2,546 MB. The
peak moved from the spawns and the water stage to the profiles' end, where the DTM (519 MB) beside
the uncarved grid (0.4 GB resident) keeps it near 2.4 GB. The shared `data/raw` the builds read was
changed that afternoon (Comano's inputs were fetched into it): the code before printed
4205c86d25ad352c and a largest tile of 584,536 B until then, and cd52012e2a0225fe and 584,542 B
after, so the builds of the first hash are the first ones: 2.83 GB before (the `spawns` stage
printing 2,705 MB) and 2.68 GB with the changes but the collections. The build takes about 600 s as
before (599 s before, 590 and 600 s after, at a load average of 10–20; the terrain sources' areas
moved to the sources' start).

With Comano's part merged in (2026-12-09), the final code, `/usr/bin/time -l node
--heap-growing-percent=20 src/tools/build-map.ts` twice, both builds of 72f898643b9ef21f, peaked at
2.74 and 2.76 GB resident (2.67 and 2.58 GB of footprint), reached the end of their overviews at
703.0 and 787.1 s (703.9 and 787.8 s real) and baked in 67.4 and 129.4 s; the prints peaked at 2,441
MB at the end of the rail stage in the first and at 2,563 MB at the end of the spawns in the second;
after the review's fixes, which dropped one stream's off-map head (the Torrente Pilaca's second arm),
two builds of the final e416603b754494af peaked at 2.81 and 2.73 GB (2.57 and 2.58 GB of footprint)
and reached the end of their overviews at 639.3 and 693.1 s (the first build of 72f898643b9ef21f
ended its stages at, in s from the start and the resident MB the build prints then):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 76.13 | 112.60 | 128.29 | 132.10 | 358.66 | 379.90 | 395.56 | 568.92 | 585.49 | 593.12 | 593.23 | 615.79 | 683.23 | 695.20 | 703.02 |
| MB | 2,441 | 2,180 | 2,137 | 2,107 | 1,665 | 1,986 | 1,370 | 1,906 | 1,903 | 2,115 | 1,915 | 1,974 | 1,541 | 2,004 | 1,918 |

With both parts, the coast's and Pontremoli's (merged on 2026-12-10), the grid is 90,475,326 nodes
of 4 m, 75,419,076 of them listed, and the build keeps each side's cuts but where both met one
problem: `MallocLargeCache=0` and `--max-semi-space-size=16` in place of `unmapped`, the coast's
catchment owner table in place of the (node, water) pairs, Pontremoli's trees in a part a tile in
place of the coast's collection before their merge, and `lap` collecting at every stage's end
through `collect.ts`. Its builds peaked at 2,852,585,472, 2,897,870,848 and 2,879,684,608 B
(2.85–2.90 GB) (`/usr/bin/time -l pnpm map`, three runs of 580e76cfd06a70d0 on 2026-12-10, 733.5,
733.1 and 732.8 s, one after another at a load average of 2.4–4.1, the same hash each), at the end
of the walls in the first two (the stage printing 2,853 and 2,898 MB) and, in the third, in under a
quarter second no sample caught (every 0.25 s it read 2.69 GB at most, at the catchments). The
walls' end holds the walls twice, the pushed arrays and their `Float64Array` copies of exactly their
length, until the stage's collection, so it prints 2.47–2.90 GB by where V8's last collection fell.
Two builds before those three peaked at 2,804,219,904 B, at the end of the walls (the stage printing
2,804 MB), and 2,887,188,480 B, between two of the second's samples at the profiles' end, where the
uncarved grid is sampled beside the DTM (sampled each second 2.70 GB there, 2.63 GB at the
catchments and 2.62 GB at the trees and the spawns). The profiles' end is a peak a cut can take
down: sample the uncarved grid tile by tile from the DTM's tile files, so the whole DTM is never
held beside it (written to a file as it is sampled it took the stages after it down 0.8–1.1 GB, and
not the peak: below).

With the Cisa's part on Pontremoli's (issue #25, 2026-12-10, before the coast's part was merged in)
the grid had 107,139,476 nodes of 4 m (9851 × 10876), 82,608,226 of them listed, and the map's trees
numbered 18,207,421. The part's first build (6ab6e11e01e567f9, before its water, walls and tables
were final) peaked at 3.30 GB resident. The final code's two builds of 974d52c5bef3d08f
(`/usr/bin/time -l node --heap-growing-percent=20 --max-semi-space-size=16 src/tools/build-map.ts`
with `MallocLargeCache=0`, which shows the live peak, five builds running at once on 14 cores and 48
GB) took 950 and 941 s and peaked at 2.97 and 2.96 GB resident (2,972,925,952 and 2,958,032,896 B;
2.61 GB of footprint in the first), against 2.73–2.81 GB with Pontremoli's part, and the first one
ended its stages at, in s from the start and the resident MB the build prints then (the walls stage
alone takes 319 s, from 481 to 800 s, and the prints peak at the spawns, 2,696 MB):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 152.39 | 214.01 | 235.02 | 239.68 | 439.09 | 465.19 | 481.03 | 799.82 | 819.96 | 829.33 | 829.44 | 856.88 | 930.11 | 942.84 | 949.72 |
| MB | 1,960 | 1,989 | 1,943 | 1,924 | 2,515 | 2,635 | 1,728 | 2,213 | 2,432 | 2,696 | 2,471 | 2,484 | 1,889 | 2,363 | 2,036 |

The gunzipped files of the two builds are the same bytes. Cesena (7a86b0c6595089b5), the L
(ffa2c26c87713f06) and the coast test region, since retired (aa38379c6fa40111), built in 25, 22 and
12 s, peaking at 0.71, 1.31 and 0.43 GB.

Two changes that followed (branch `cisa/scale`, from the part's first build's code, d81474cc) moved
no byte of the map: every build below prints 6ab6e11e01e567f9 and 348 tiles, and its `monzone.bin`
is the first build's to the byte (4,958,779 B gzipped, md5 `1422174ff1db8ad5de1ae019ce2ec61c`;
20,104,171 B gunzipped, 764 B under the final code's 20,104,935 B).

- `pnpm map` and `pnpm maps` give node `MallocLargeCache=0` and `--max-semi-space-size=16` on its
  command line, as the coast part's build (issue #21, PR #149) did.
- The heap cut of the start ([architecture.md](architecture.md#start-up)): the graph's edges at a
  node in two typed arrays, where the merged map holds the coast's typed-array graph, and the
  global file's four float decoders slicing to length. It touches no build stage.

Builds d to h below also ran two collections of the branch's own inside the water stage; the merged
build collects at each phase seam instead (`collect.ts`, above). The peak is the maximum resident
set size of `/usr/bin/time -l pnpm map` on a 14-core, 48 GB Mac with four other builds running
(build h: `MallocLargeCache=0 /usr/bin/time -l node --heap-growing-percent=20
--max-semi-space-size=16 src/tools/build-map.ts`, whose footprint line is node's, where under `pnpm
map` it is pnpm's); the load average is `uptime`'s 1-minute figure at the build's start and end:

| build | code | peak resident, B | real s | load average |
|---|---|---|---|---|
| first | d81474cc, no flags | 3,296,608,256 | 872.7 | not recorded |
| a | with the flags | 2,978,267,136 | 1072.6 | 6.26 → 11.59 |
| b | with the flags | 2,970,959,872 | 961.8 | 9.71 → not recorded |
| c | and the heap cut | 2,883,338,240 | 1437.8 | 9.78 → 53.88 |
| d | and a collection in the water stage | 2,744,991,744 | 1086.9 | 20.84 → 7.64 |
| e | as d | 2,886,123,520 | 940.8 | 7.41 → 7.80 |
| f | and a second collection there | 2,424,913,920 | 1014.2 | 5.33 → 7.82 |
| g | as f | 2,722,332,672 | 1132.3 | 7.03 → 5.46 |
| h | as f, `node` run directly | 2,747,891,712 (footprint 2,512,125,280) | 915.2 | 4.96 → 8.09 |

The flags alone left the build 22–29 MB under 3 GB (a and b, 2.98 and 2.97 GB: 0.32 GB off the first
build, where the coast's build lost 0.5 GB). Build c, the flags and the heap cut (which touches no
stage), read 2.88 GB under a load average of 50, so some of its drop from a and b is memory
compression. Builds f and g ran while the machine compressed memory (their `lap` prints read 1,006
and 658 MB at the `decks` and `grid` stages, against 1,870–1,890 and 2,360–2,520 MB in every other
build), so their peaks are lower than the build's own. Build h, whose stage prints are normal and
whose footprint counts compressed pages, is the Cisa branch's figure: 2.75 GB resident, 2.51 GB of
footprint. Its stages ended at (s from the start, the resident MB the build prints then):

| | rail | features | roads | decks | grid | water | railway | walls | trees | spawns | map | cut | bake | write | overview |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| s | 148.36 | 196.40 | 217.32 | 222.34 | 416.54 | 439.11 | 454.72 | 763.03 | 784.05 | 793.81 | 793.95 | 821.14 | 894.63 | 907.31 | 914.20 |
| MB | 1,921 | 2,058 | 1,909 | 1,872 | 2,500 | 2,613 | 1,711 | 2,195 | 2,422 | 2,684 | 2,460 | 2,469 | 1,865 | 2,336 | 2,015 |

With the three parts, the coast's, Pontremoli's and the Cisa's, the grid is 123,147,351 nodes of 4 m
(9851 × 12501), 88,422,351 of them listed, and the map's trees number 18,657,089; two builds of
de4352c9e5564637 (2026-12-10, byte-identical, 1,063 and 1,046 s to the overview, the second under
`pnpm maps`) peaked at 3,179,577,344 B and 3,140,763,648 B (3.18 and 3.14 GB), and a third, side by side with
another, at 3,150,397,440 B: over the 3 GB check. A sampler of the resident set put the peak in the
water stage, after the catchments, where what they leave (the owner's table, the routing's bytes)
stood beside `dropPerched`'s garbage: a `collect()` between the two (build-terrain.ts) took the
peak to 3,023,929,344 B side by side with the build without it and 2,931,310,592 B under the load
of `pnpm check` (3.02 and 2.93 GB), the files byte-identical. It was still over 3 GB in one of the
two. The walls went into 4 MB chunks of `Float64Array` (`FloatList`: 3,023 MB at the end of the walls
before, 2,322–2,423 MB after, the maximum unmoved at 3.04–3.06 GB, in the water stage), and then
`collect()` became V8's last-resort collection, which returns the pages a stage frees: the stages
ended at 1.38–2.67 GB (the grid's at 2,495–2,670 MB and the water's at 2,437–2,634 MB, against
2,847 and 3,026 MB; the walls' at 1,798–1,976 MB, against 3,023 MB), and three builds of the same
hash peaked at 2,608,988,160, 2,651,324,416 and 2,669,772,800 B (2.61–2.67 GB; 2026-12-10, `pnpm
map`, `pnpm maps` and `node` directly, load averages 2.4–11.8), the Cesena and L test regions'
hashes (c9626f064c510d66, c9102a5ecf14885d) unchanged. Three cuts more, each byte-identical, left the
peak inside the spread of the same code (2.55–2.59 GB in four builds at once, the grid and water
stages at 1.3–1.7 GB, the peak at the sources' end, 2.4–2.5 GB), so they are not in the tree: the
uncarved grid written to a file as it is sampled, so the DTM goes before it is ever in memory, the
catchments' mask of the sea's and the notch's nodes as bits, and the finished grid held deflated
while the catchments run. The first is the one to take when a part brings the grid stage back over
the sources' end.

What still grows with the map's box (123,147,351 nodes of 4 m with the three parts, 88,422,351 of
them listed; 90,475,326 and 75,419,076 with the coast's and
Pontremoli's; 107,139,476 and 82,608,226 with the Cisa's and Pontremoli's; 86,374,926 with the
coast's alone; 76,133,076 and 69,604,951 with Pontremoli's alone): the uncarved grid, 8 bytes a node
of `Float64Array` from the profiles' end, where it is sampled beside the DTM, through the catchments
(609 MB with Pontremoli's box); the catchments' flow bytes, a byte a node, and the tile pass's
listed nodes, a byte; the finished grid, 2 bytes a node (152 MB with Pontremoli's box); the walls'
blocked cells, a byte a cell; and the buckets of the spawns' clearance indexes over the walls' and
the trees' box. The DTM grows with the tiles' rows' spans (519 MB of heights, and 260 MB of sources
while the sources are read, with Pontremoli's part). What grows with the data and peaks at the
spawns: the trees, 12 and 4 bytes each with their ids (18,657,089 with the three parts, 224 and 75
MB; 18,207,421 with the Cisa's and Pontremoli's, 218 MB and their ids 73 MB; 14,964,413
with Pontremoli's part alone), which woods grow most, held in a part for each tile, and the
clearance indexes over them and the walls.

On lucido alone, resident memory climbs most in the spawns, by 108 MB (the clearance indexes of
every wall and trunk), in the bake, by 188 MB (the game decoding the global file and the tiles it
reads, while the build still holds the cut tiles without their vectors, 38.5 MB unstamped, the files
the bake reads, 46.5 MB with their vectors, and the whole map's vectors), and in the overview, by
108 MB (its pixels, 3195 × 4096 × 4 bytes, 52 MB a copy, painted, made straight and filtered for the
PNG); it peaks in the overview. The grid stays whole (2 bytes a node in decimetres since 2026-11-21,
8 before, 39 MB there) for the walls' slope test, the railway's platforms, the paths' and buildings'
heights and the cut, and so do the catchments (a byte a node beside the uncarved grid they fill: the D8
direction and the inflow count in a nibble each, the flood marking its nodes in the same bytes
before they count, a table of the nodes a water burned for the owner (0.8 % of them on Lunigiana),
and the flood's heap; 4 bytes a node, with an `Int16` owner, until the coast's part, and 15 bytes
before issue #19), the walls' blocked cells (a byte a cell, a bit per kind) and their trace (a bit a crossing,
not a map of every crossing), which are the parts that still grow with the area: 9 MB a tile on the
3x test region ([Test regions](#test-regions)). The spawns' clearance indexes are packed `Int32`
buckets (`staticSegs`) and one trunk point index the walk and drive checks share (`staticPoints`),
with no copy of the walls.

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
  rectangles alone, 27.9 km² of that ground lay in none, and trees stood on the roads there: within
  3.5 m of their lines, 89 on the SP10 di Tenerano (way 260987308, 900 m past lucido's west side),
  100 on Via Bardine (190044753) and 215 on the track 128491205 by (8886, 3277), and 0, 0 and 9
  since. Lucido's ground is its rectangle, the box its pinned extract was fetched over; Fivizzano's
  is 6 rectangles, 177.90 km²: its own tiles cut to the box (3) and the strips the grown box adds to
  lucido's tiles, x −4000…−2900 and 4900…6000 by y −6100…4000 and x −2900…4900 by y 3900…4000; and
  Fosdinovo's is 3, 79.45 km²: its own tiles cut to the box (x −11500…−4000 by y −6100…2000 and x
  −11500…−6000 by y 2000…4000, as tile −3_1 is Fivizzano's) and the strip its box adds to
  Fivizzano's tiles, x −6000…−5300 by y 2000…13000; and Aulla's is 4, 170.15 km²: its own tiles cut
  to the box (x −22100…−12000 by y 2000…4000 and x −22100…−6000 by y 4000…13000, as column i −3 is
  Fivizzano's) and the strip its box adds to Fosdinovo's tiles, x −12000…−11500 by y −6100…2000 and
  2000…4000; and Sarzana's is 4, 162.75 km²: its own tiles cut to the box (x −23100…−10000 by
  y −8500…−8000 and x −23100…−12000 by y −8000…2000) and the strips its box, grown 1,000 m west and
  2,400 m south, adds to the earlier parts' tiles: x −12000…6000 by y −8000…−6100, the south of
  Fosdinovo's and lucido's tiles of row −4, and x −23100…−22100 by y 2000…13000, the west of
  Aulla's tiles of column −12. Each rectangle plus 100 m is asked for in turn, not the box round
  them (an L's notch would come too), whole and split in four wherever the `/map` call answers HTTP
  400 (over 50 000 nodes in a box), each quarter in turn, then every multipolygon relation with a
  land-use, natural, building, leisure or amenity tag fetched whole (`/relation/<id>/full`), because
  most of a forest's member ways lie outside the play area. Elements are merged by id and written
  sorted: nodes, ways, then relations, each by numeric id. The build reads every part's extract of
  its region (`osmFiles`, in `PARTS` order) and merges them by id the same way (`readOsms`,
  `mergeOsm`): the earlier part's element wins where two hold one (neighbouring parts overlap by the
  margin at least, and one fetched on another day may differ), and each kind is ordered by numeric
  id, so the merge is what one fetch over every part would have written, and a region of one part
  reads exactly as its file does (the maps built from the moved `osm/lucido.osm.gz` and
  `osm/cesena.osm.gz` gunzip to the same bytes as from the single files before, and `pnpm map-diff`
  finds no differences, 2026-11-04). A regex reader parses the XML into nodes, ways and relations,
  and assembles multipolygon rings from member ways (unclosed chains are dropped). It copies each
  tag's value out of the XML text: a match is a slice of the text, and one kept name held it all
  (lucido's 37 MB, Cesena's 60 MB) until the map was written. OSM gives the road network and its
  names, water, rail, land use, barriers, POIs and place names, and on the coast the coastline, the
  beaches, the piers and the breakwaters ([section 3](#3-features-featurests)). For a test
  region with OSM of its own `pnpm fetch-osm` would write its whole extract (`ownOsm`, none today;
  the retired coast test region's was one `/map` box over its rectangle plus 100 m) ([Test
  regions](#test-regions)). That region's coastline (`natural=coastline`, the land on each way's left,
  OSM's rule) is one chain of 9 ways, 1,240 points from west of Punta Bianca past the Magra's mouth,
  which it closes across between the jetties' heads (ways 1379669802 and 1379669801), to the Tuscan
  beach past the region's east edge, and 2 islets, Scoglio Muginara (441983432) and Scoglio
  Corvaccino (441984060). Regione Liguria's own lines of the coast, both CC BY 4.0, are not used:
  its Linea di costa (Geoportale id 1904, `M1904:L6248`) and the P.T.A.M.C.'s line of the shore
  (below, `L7173`) stop at its sea border by the Parmignola, while OSM's runs on along the Tuscan
  beach, and the P.T.A.M.C.'s leaves out the harbour works (its metadata).
- **The surveys of the ground**: Regione Toscana's large-scale surveys, and Regione Liguria's NC5
  past Tuscany's border, give the buildings with their surveyed eave elevations, the road surfaces
  (Tuscany's with their street names), and the area each survey maps. Each source has an adapter
  that reads it into one record (`Survey` in `ctr.ts`, [section 3](#3-features-featurests)), so the
  rest of the build reads every source alike; all five are CC BY 4.0 and credited in the README,
  `index.html` and the release notes. `shp.ts` reads Tuscany's shapefiles (latin-1 tables, or the
  DBT's UTF-8, with the NULs some pad a number with dropped), and a part's manifest lists what
  `fetch-rt` downloads of each ([Adding a part](#adding-a-part)); `fetch-lig` writes the NC5's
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
    and 0102 dirt, named by `Toponimo`) and `AZR` (the area each sheet maps). The 2019 sheets map
    the villages and the settled valley floors (Vinca, Tenerano, Ugliancaldo and the Solco quarries
    included): 11.1% of lucido's play area, 11.3% of Fivizzano's (16.42 of its 145.82 km², none of
    Sillano Giuncugnano's), 8.4% of Fosdinovo's (7.10 of its 84.98 km²: 11.2% of the comune of
    Fosdinovo's, where the issue counted 14%, and none of Carrara's or Luni's) and 21.9% of Aulla's
    (31.53 of its 143.79 km²: 29.0% of the comune of Aulla's share of it, 36.3% of Licciana Nardi's
    and 16.7% of Tresana's, where the issue counted 22% of Aulla and 38% of Tresana); the mountains
    between them are unmapped. A sheet with no garages or road
    surfaces has no `AGE` or `AVI` layer, and one that maps no building has no `AED`: 24E41, whose
    mapped area is a 0.16 km² square of Fivizzano's mountains (x 7751…8158, y 8612…9018), where the
    map holds no building of any source.
  - **The CTR 1:2000 of 2009** (adapter (b), `readOldCtr`), flown in August 2009 for the Carrara and
    Massa side: the old schema, `AE_a` (buildings, `Codice` the same codes as 2019's, `Quota_gr` the
    eave), `ML_l` (man-made lines, among them the ruins, code 0205), `AV_a` (road surfaces: 0101
    asphalt and 0102 dirt; not 0114, a track in a tunnel, nor any surface in a tunnel, `Sede` 054:
    22D13's one, 444 m long and 1,724 m², would pave the hillside over the bore) and `AC_a` (code
    0906, the area the sheet maps), in EPSG:6707, read through the same `utm32ToLatLon` as 2019's
    (that way their corners land within 0.21 m east and 0.11 m north of round 100 m Gauss-Boaga
    corners). Lucido's manifest lists the 12 sheets whose `AC_a` meets it (`ctr2009`: 22D02–07 and
    22D10–15, 993.39 ha of it); no 2019 sheet's mapped area meets a 2009 sheet's. Over lucido they
    give 175 buildings: 140 units, all with an eave (house 65, shed 58, substation 10, industrial 5,
    silo 1, church 1), and 35 ruins of 4–263 m²; 88 road surfaces (12 named) and 14 mapped rings.
    Fosdinovo's manifest lists the issue's 9 (22C08, 22C16, 22D01, 22D02, 22D09, 22D10, 23C64, 23D57
    and 23D58; 22D02 and 22D10 are lucido's too), which give its part 661 buildings in its
    south-east, round Castelpoggio (x −6432…−3097, y −6067…−4185; house 436, shed 207, ruins 9,
    church 4, industrial 3, greenhouse 1, substation 1). The old schema has no garage code (no 0244
    in any layer of the 8 sheets read) and draws a ruin as a line: of the 115 lines of code 0205
    over the 12 sheets, the 61 that close on themselves outline a ruin's walls and are read as ruins
    (2.5 m, no eave), and the 54 open ones are wall stubs, which make no footprint (below). A ring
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
    (issue #24; Zeri's comune holds 4.15 km² of the part's play area). Minucciano's and
    Giuncugnano's map 4.21 km² of Fivizzano's play area, 3.29 of it where no 2019 sheet does
    (counted on 20 m cells), and give 1,467 buildings (house 948, shed 349, barn 74,
    garage 33, ruins 19, church 17, greenhouse 10, industrial 5, substation 4, tower 3, construction
    3, silo 2), 991 of them by Giuncugnano's archive and 476 by Minucciano's; the map keeps 1,464 of
    them, as 3 share half their area or more with a 2019 CTR unit, which comes first ([section
    3](#3-features-featurests)). The two archives are
    one survey's and both hold the 982 units of the land between the two comuni under the same RT
    numbers, each copy cut at its own archive's edge, so `readDbt` reads a record two archives hold
    once (`layer` in `dbt.ts`): of the units, the artefacts, the carriageways and the dirt tracks,
    the copy by its RT number (`RECORD_ID`) that covers the most ground, the first comune's by ISTAT
    code on a tie (Giuncugnano's, 046016, so most shared units carry its ids); of the road areas,
    whose `ar_str_id` names a road several of an archive's records share, every record but an
    identical copy (the same road, the same rings); and every zone, as the mapped area is their
    union, which a cut copy only shrinks. A road area's carriageway check reads every archive's
    carriageways, its own copy read or not. Read from both archives, 528 buildings stood twice; read
    from the first copy alone, Giuncugnano's cut copy of the zone RT0002010200010033 (30,445 m²,
    against Minucciano's 60,031) left 3 ha by the Carpinelli road unmapped, where 7 OSM buildings
    stood on the DBT's own units, and the unit RT0201010201051763 kept 17.4 of its 79.9 m². Its
    layers: `020101_un_vol` (the volumetric units), `020201_mn_ind` (industrial artefacts),
    `010101_ac_vei` (the carriageways, its road surfaces: paved unless `ac_vei_fon` is 02, named
    from their own copy of `ar_str_uff`, none in a tunnel, `ac_vei_sed` 06), `010104_ar_str` (road
    areas, read only for a road, by `ar_str_id`, with no carriageway: 161 of Pontremoli's 703, its
    old town's vicoli among them; paved and named), `010105_ar_vms` (dirt tracks) and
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
    (buildings, "Edificio (ingombro al suolo)"), each its kind from `edifc_ty`, `edifc_uso` and
    `edifc_stat` through the DBT's `kindOf` (`edifc_ty` 11 a church, 07 a bell tower, `edifc_uso`
    08… industrial, 0603 and 060301 a station, `edifc_stat` 01 and 02 under construction and
    ruined, `edifc_uso` 09, the NC5's farm buildings, a barn, as 0902 and 0903 already were: 1,331
    of the 1,467 agricultural buildings over La Spezia's province); `L6870` (minor buildings,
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
    Sarzana test region of issue #12, 2026-11-03) the sheds stand 2.23 m over the ground at the
    median (10 of 15 within 1.5–45 m) and the buildings 5.00 m (25 of 26). An id's section is the
    1:5000 element of the feature's own reference (`classref`, `248082_1707522`: element 248082) and
    its local number the reference's serial and the polygon's place in the feature, the minor
    buildings' from 10⁹ ([section 3](#3-features-featurests)); `ogr_fid` and the server's key
    (`id1`, its feature id `L6871.<id1>`) are serials of the database's load. A building or a
    carriageway on two parts' boxes is in both their files and read once, by its reference
    (`subregid` for a carriageway); the mapped area, one feature that `fetch-lig` clips to each
    part's box, is read from every part's. Fosdinovo's files (`fetch-lig fosdinovo`, 2026-11-07)
    hold 372 buildings, 287 minor buildings and 150 carriageways, which give the map 561 buildings
    in Castelnuovo Magra, Sarzana and Luni (house 298, one of them ruined, shed 251, barn 7, ruins
    4, church 1); 2 more of its houses at the border copy 2019 CTR units outside the CTR's mapped
    area (the NC5's −1475896793484707 all of the CTR's −283940288538918), and go ([section
    3](#3-features-featurests)). Sarzana's (`fetch-lig sarzana`, 2026-11-21) hold 27,486 buildings,
    15,361 minor buildings, 8,064 carriageways and the one mapped area, over the part's rectangle.
    The NC5 keeps some monuments in a layer of their own (`L6874`), not among its buildings: the
    Fortezza di Sarzanello is one, which OSM's footprint stands for ([section
    3](#3-features-featurests)).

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
  - **The old schema's open ruin lines**: 54 of the 115 `ML_l` lines of code 0205 over the 12
    sheets of 2009 are wall stubs, not rings, and a wall stub makes no footprint (of the 17 OSM
    ruins the 2009 sheets replace that no 2009 ring holds, 13 lie within 10 m of a stub: [Known data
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
- **CTR rail** (`ctr-rail.ts`): the same CTR's railway layers, in the 12 sheets the line crosses
  (23D01–03, 23D11, 23D15, 23D19, 23D27–30, 23D35, 23D36). The rail the map draws stands on these
  track centrelines, and the tracks only the CTR has come from them ([section
  4](#4-the-rail-on-the-ctr)).
  - `VLI` code `0117`: one centreline per track, switches not drawn (a diverging track ends
    beside the through track), none inside tunnels; 35 records, 39 lines. `ctr-rail.ts` chains them
    into tracks: two ends within 1.0 m whose headings run on within 10° join, nearest first, at
    their midpoint. Of the 14 joints, 13 match exactly (sheet edges, and splits within a sheet); the
    Monzone siding's ends at the 23D35/23D36 edge lie 0.465 m apart. Three collinear gaps stay open:
    3.5 m between the two parts of one 23D27 line at (−1355, 1436), 3.3 m between the two parts of
    23D02's at (−2701, 4671), and 8.3 m under the road bridge at (2350, 982). The lines are cut out
    of the `AFE` tunnel polygons (the 23D30 line runs 52 m into the Ugliancaldo tunnel) and clipped
    to the play area: 24 tracks, 11 276 m. No 2019 sheet maps the line from y 3725 north of Gragnola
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
  (`data/parts/lucido.json`) lists the 2010 flight (lot 004, 47 tiles) first, then the 2012 flight
  (lot 005, 19 tiles) for the Carrara side of the ridge and Monte Sagro, which 2010 flew only in
  part, then 19 more (17 of 2010, then 2 of 2012) for the cells of its tiles past its rectangle,
  which the box Fivizzano grew holds: 85 in all. Fivizzano's lists 102 of 2010 (the last 11 for the
  strip x −6000…−5300 that Fosdinovo's box adds to its tiles), as lots 003 (2011), 005 and 010
  (2006) give none of its cells first, and Fosdinovo's 39 of 2010 (the last 7 for the strip
  x −12000…−11500 that Aulla's box adds to its tiles), as lots 003 and 005 give none of its cells
  first either (lucido's 2012 tiles already hold 1.77 km² of Carrara in its play area). Aulla's 145
  list the flood's flight first (issue #19: the flood of 25 October 2011 moved the Magra's and the
  Aulella's beds): 51 of lot 003 (2011, "CGR - AULLA (ALLUVIONE)", flown on 28 October 2011), then
  9 of lot 014 (2012, "TEGLIA, OSCA, MANGIOLA") and 85 of lot 004 (2010), the order `pick-lidar
  aulla --lots 003,014,004` kept them in; all three are Regione Toscana's, CC BY 4.0. Of the play
  area lot 004 maps 58.3%, lot 003 37.9% and lot 014 3.8%, the earlier parts' tiles of 2010
  counting first where they overlap (`pnpm coverage aulla`), and no cell of it is left without
  LiDAR.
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
     over its opening too, and each pass eats a few metres more (in the 300 m square round that
     pasture, 29,513 m² of open ground, the first pass clears 8,683 m², the second 1,820 with the
     wood's edge, the next four 627, 362, 377 and 273, at 1.4–2.7 m over the 10 m DTM like the
     clearing beside them). On Fivizzano the second pass clears 29,596 m² more of the 557,884 m² of
     open ground without LiDAR (236,469 m² in all), and the surface model fills 321,415 m² rather
     than 351,011; on the Bagnone ridge 0.16 km² more (the retired test region's). On bare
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
     terrain round it. No earlier part's tile holds such ground, as UCS maps Tuscany alone: of the
     130.3 km² of their tile files' cells outside the LiDAR that no 10 m DTM measures, none is open
     ground under the surface model (each 1 m cell of them read against the 10 m DTMs, every part's
     surface model elements and the UCS's open ground, 2026-12-08), so fetching them again would
     change none of their cells.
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
     reaching), 120 sweeps and 2.0 s for the 1.29 million cells of the eight crops round Sarzana's
     town (the Sarzana test region of issue #12, 2026-11-03), 223 sweeps for Sarzana's part's,
     sampled bilinearly in the crop's own EPSG:3003 (Liguria's transformer, on the IGM's
     grids, puts Sarzana 0.33 m from ours, a fifteenth of a cell). Rounded to whole metres, a plain
     that rises less than a metre a cell steps by a metre every few cells, which drew terraces across
     Sarzana's plain on the hillshade of the 2 m mosaic; a 5-cell binomial left them, and a blur wide
     enough to hide them would flatten the relief too. Over the 0.34 km² of LiDAR (2010, lot 004) in
     that test region's mosaic the LiDAR stands 0.54 m over it on average and 3.00 m RMS apart
     at 342,976 points (0.51 m and 1.33 m at the 11,750 where the ground is under 3% steep), and the
     residual at the rim runs from −9.2 to +9.7 m. Its bend fades over 500 m (`LIG_FADE`, the
     filler's `fade`: the lattice pulls each node toward 0 by MU × (50 / 500)², so its membrane
     decays over that distance), as the NC5's eaves stand in the DTM's own frame: unfaded, the
     lattice carried the rim's residual on as a constant and lifted all of the test region's Liguria
     1.10 m, 4 km from its LiDAR, and the buildings' eaves stood that much lower over it (93.5% of
     them 1.5–45 m tall, against 97.1% faded). Faded, the terrain is Liguria's DTM within 0.04 m at
     the median 1–2 km from the LiDAR and 0.00 m past 2 km, 0.87–0.94 m within 250 m of it
     (`sarzana.map-test.ts` holds the town's terrain south of y −6000 to Liguria's DTM within 0.1 m
     at the median: [Checks and tools](#checks-and-tools)). On Lunigiana it fills 2.38 km² of
     Fosdinovo's tiles' cells in Castelnuovo Magra and Luni, past the LiDAR and the 10 m DTM,
     2.23 km² of them in play, 1.51 km² of Aulla's in Liguria past its mask as issue #19 drew it,
     and 85.06 km² of Sarzana's tiles' cells (`fetch-rt sarzana`, 2026-11-21), 54.6% of its play
     area (65.11 of its 119.22 km², `pnpm coverage sarzana`: all of Arcola's, Lerici's and La
     Spezia's ground in play, 94.7% of Vezzano Ligure's, 70.0% of Santo Stefano di Magra's, 63.1% of
     Sarzana's and 39.7% of Follo's).
  4. The sea (issue #13, `sea-fill.ts`), on a part whose own OSM extract holds a coastline, so no
     cell of Lunigiana or Cesena: 0 m on the 1 m cells seaward of OSM's coastline (the build's
     `seaAreas` over the crop's local box, [section 3](#3-features-featurests)), and on the cells
     still empty that it reaches from there through empty cells (8-connected steps) within
     `SEA_REACH`, 150 m. Liguria's DTM has no data over the sea, and on the retired coast test region
     it stops short of OSM's coastline by up to 60 m on the beaches and leaves the Magra's last
     138 m between its jetties, which the coastline closes at their heads, empty as sea: the reach
     takes the widest of those. An empty pocket inland the sea does not reach stays empty and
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
     Lunigiana it fills only the cells of Fivizzano's tiles past the regional border by Cima
     Belfiore (754,707 m²), which the part's mask leaves out of play. It filled two slivers by the
     Ligurian border too, out of play, that #19's fetches reached before `dtmTiles` took Liguria's
     crops round the parts' tiles' cells (above): 10,126 m² of Aulla's tiles' cells (in −12_1's and
     −11_1's halo by Follo, y ≈ 1968), and 348 m² at (−12053, −3987), in the strip Aulla's box adds
     to Fosdinovo's tiles. Issue #20 cleared them (2,529 and 86 of their 2 m cells) and filled them
     again from Liguria's DTM, bent onto the cells round them by up to 1.7 and 1.8 m, and fetched
     Sarzana's 4 tiles that share them again. Its WCS answers outside Emilia-Romagna too, with no
     no-data: 0 m over the sea, and over Liguria and Tuscany a smooth
     surface of its own, so a cell the sources before leave empty anywhere takes it, and the
     chain's error for a cell no source covers never fires there ([Known data
     limitations](#known-data-limitations)).

  The bend: the residual (better − filler) on the better cells within 2 m of what the filler
  filled is fitted by a membrane on a 50 m lattice (least squares on its bilinear, harmonic where no
  residual is, solved by conjugate gradients) and read bilinearly per cell: the residual's long
  waves, tens of metres across a big hole. What the lattice leaves at the cells beside the fill (the
  better source's relief finer than 50 m, which a 10 m DTM lacks) is carried 50 m in by a membrane
  on the 1 m cells (over-relaxed sweeps, held at that leftover beside the rim and at 0 past 50 m).
  Both cost a bounded amount per cell: a 5 km square hole in a tilted LiDAR fills in 1.7 s, 62 ns a
  cell (71 ns for a 1 km one), with no step over 0.1 m at its rim (`fill-chain.long-test.ts`); the
  inverse-squared-distance spread before cost the cells times the rim. Within 2 m, not only beside
  it: a pocket of surface model a cell or two off the LiDAR is bent onto it too, so the 10 m DTM
  between them finds them agreeing. Wider, the fit reads relief the hole does not share: with the
  better cells of the lattice cells round the hole it moved lucido's patches 1.6–3.7 m RMS from the
  fill before; with those beside it alone, 0.5–0.7 m.

  On lucido the chain fills the 0.65 km² of three patches: two on the slopes south of Tenerano,
  under the Rocca di Tenerano (0.360 km² round (−2000, −2942) and 0.269 km² round (−1058, −2725)),
  and one at the Cava Bardiglio by the Catino del Sagro (0.023 km² round (1666, −4468)). The surface
  model fills 0.018 km², all but 112 m² of it at the Cava Bardiglio (its elements 249062 and
  249064; the filter clears 0.014 km² of the 0.032 km² of open ground without LiDAR), within 1.1 m
  of the LiDAR at its rim, and Massa-Carrara's 10 m DTM the rest, its residual on the rim from −46.7 to +19.9 m. Against
  the inverse-squared-distance fill before, the 10 m DTM's cells moved 0.89 m RMS at the Cava
  Bardiglio and 0.72 and 0.93 m under the Rocca di Tenerano, the surface model's 1.03 m: the ground
  of 2021 in place of the 10 m map's. The cells of lucido's tiles past its rectangle, which
  Fivizzano's box adds (21.8 km²), take the 19 tiles its manifest gained but for a 7,893 m² hole the
  10 m DTM fills, and the manifest gained the surface model's element 249063 with them.

  On Fivizzano's tiles' cells (`fetch-rt fivizzano`, 2026-11-04, with the canopy filter's second
  pass) the surface model fills 321,415 m² (elements 234123, 234124 and 234164), the 10 m DTMs
  1,475,901 m² and Emilia-Romagna's DTM 5x5 754,707 m², round the one hole `pick-lidar` leaves: 2.55
  km² along the border with Emilia, centred at (10242, 11415), 872 × 3,307 m. Of the play area, 0.56
  km² has no LiDAR (0.21 in the comune of Fivizzano, 0.35 in Sillano Giuncugnano's), the surface
  model's on 0.23 km² of it and the 10 m DTM's on 0.33 km² (`pnpm coverage fivizzano`, [Adding a
  part](#adding-a-part)).

  On Fosdinovo's tiles' cells (`fetch-rt fosdinovo`, 2026-11-07) the chain fills the one hole
  `pick-lidar` leaves, 4.548 km² centred at (−6629, −5574), 4,201 × 1,674 m, in Carrara, Castelnuovo
  Magra and Luni: the surface model none of it, as the canopy filter clears all 8,017 m² of its open
  ground without LiDAR (elements 249052 and 249053), Massa-Carrara's 10 m DTM 2,170,939 m², its
  residual on the rim from −23.7 to +7.1 m and the bend's lattice within 9.2 m, and Liguria's DTM
  2,377,032 m², its residual from −14.3 to +18.4 m and the lattice within 9.5 m. Of the play area,
  4.42 km² has no LiDAR (1.93 in Carrara, 1.83 in Castelnuovo Magra, 0.65 in Luni; the comune of
  Fosdinovo is flown whole), the 10 m DTM's on 2.13 km² of it and Liguria's DTM's on 2.23 km²
  (`pnpm coverage fosdinovo`). Each of the 70,855,349 cells the tile files held before keeps its
  height to the bit, and where Fosdinovo's cells meet them the terrain steps only as the
  ground does (the most, 1.97 m at (−4040, 1552), is a bank).

  On Aulla's tiles' cells (`fetch-rt aulla`, 2026-11-16) the LiDAR leaves two holes, 1.52 km² in
  all, the larger 1.41 km² centred at (−21845, 5799), 608 × 2,360 m: the two sheet frames of its
  Ligurian west corner no flight covers, past its mask, where Massa-Carrara's 10 m DTM stops at the
  border too. The surface model fills none of them (its elements 233153, 233154 and 248034 hold no
  open ground there), Liguria's DTM 1,511,788 m², its whole metres smoothed in 95 sweeps, its
  residual on the rim from −8.6 to +12.8 m and the bend's lattice within 9.6 m, and Emilia-Romagna's
  DTM the 10,126 m² of slivers left, its residual from −1.4 to +14.1 m and the lattice within 1.8 m.
  The play area is flown whole (`pnpm coverage aulla`). The strip x −12000…−11500 its box adds to
  Fosdinovo's tiles (column i −6) takes the 7 lot-004 tiles Fosdinovo's manifest gained, but for a
  348 m² hole under the surface model's element 248081 (added to the manifest), which
  Emilia-Romagna's DTM fills, its residual from −3.0 to +0.6 m.

  On Bagnone's tiles' cells (`fetch-rt bagnone`, 2026-12-08) the LiDAR stops 1–2 km below the
  crest. Of the 4,576,378 m² of open ground without LiDAR the canopy filter clears 3,501,445 m², so
  the surface model (elements 233041, 233042, 233124, 234011–234014 and 234051) fills 1,074,931 m²,
  its residual on the rim from −1.6 to −0.8 m; Massa-Carrara's 10 m DTM 19,433,131 m², its residual
  on the rim from −31.6 to +19.5 m and the bend's lattice within 16.6 m; and Emilia-Romagna's DTM
  5x5 13,455,693 m² past the regional border, out of play, its residual from −7.6 to +10.2 m and the
  lattice within 3.2 m. Over the tiles' nodes north of y 13000 its seams step at most 0.86 m more
  than the terrain round them, by pair: the LiDAR's with the 10 m DTM 0.86 m at (−9328, 21864), the
  surface model's with the 10 m DTM 0.50 m at (−8816, 24648), the 10 m DTM's with Emilia-Romagna's
  DTM 0.27 m at (−5536, 23140), and the surface model's with the LiDAR none; but for a rock band at
  (−6624, 21444) where the LiDAR ends on its face, 3.83 m, which `terrain-seams.map-test.ts`
  excuses ([Checks and tools](#checks-and-tools)). Monte Sillara's summit stands at 1858.8 m on
  the bent 10 m DTM, the highest of the 1,960 nodes within 100 m of it.

  On Comano's tiles' cells (`fetch-rt comano`, 2026-12-08, with the rule above for the ground past
  the 10 m DTM) the LiDAR (lot 004: its manifest's 18 tiles, and Bagnone's and Fivizzano's) covers
  41.2% of the comune of Comano's 52.85 km² in play and none of Emilia beyond the ridge. Of the
  8,286,067 m² of open ground without LiDAR the canopy filter clears 6,634,797 m² (1,996 m² of it
  unmeasured, all but 3 m² past Massa-Carrara's 10 m DTM), so the surface model (16 elements,
  234011 to 234124) fills 1,651,270 m², its residual on the rim from −3.4 to +3.6 m;
  Massa-Carrara's 10 m DTM 33,459,962 m², its residual on the rim from −27.9 to +29.9 m and the
  bend's lattice within 23.1 m; and Emilia-Romagna's DTM 5x5 70,130,808 m² past the 10 m DTM, most
  of it in Emilia, its residual from −44.0 to +17.6 m and the lattice within 6.5 m. Over the tiles'
  nodes (x −4000…10000, y 14000…24000) its seams step at most 0.95 m more than the terrain round
  them, by pair: the LiDAR's with the 10 m DTM 0.95 m at (−3672, 20156), over 4,765 node pairs, the
  surface model's with the 10 m DTM 0.70 m at (−3896, 21508), over 47,764, the 10 m DTM's with
  Emilia-Romagna's DTM 0.69 m at (4968, 18016), over 4,014, the LiDAR's with Emilia-Romagna's DTM
  0.22 m at (8208, 16232), over 2,159, the surface model's with the LiDAR 0.12 m at (3804, 16428),
  over 198, and its 5 node pairs with Emilia-Romagna's DTM none. Fetched before the rule, the
  surface model filled 1,653,263 m², the wood's edges on the meadow by (1796, 20708) among them,
  and the surface model's seam with the 10 m DTM stepped 3.33 m there, 2.14 m more than the terrain
  round it (2.88 m, 1.69 m more, at (1792, 20708)); with it, 506 of the tile 0_10's 2 m cells took
  another source (490 Emilia-Romagna's DTM, 16 the 10 m DTM), the most moved 14.2 m (a crown band
  15 m over the meadow, 50 m north of the seam), and 22 of the part's 35 tile files changed, but
  for 0_10 and 1_10 (0.5 m) by 0.1 m at most: Emilia-Romagna's DTM fills one hole across the
  part's tiles, so its bend's lattice moves wherever its rim does.

  On the retired coast test region's mosaic (its `fetch-rt` run, 2026-11-16; [Test
  regions](#test-regions)) Massa-Carrara's 10 m DTM fills 1,653,175 m², Carrara's wedge east of
  the Parmignola; Liguria's DTM 11,988,641 m², its whole metres smoothed in 146 sweeps, bent onto
  the 10 m DTM at a rim of 2,856 cells, its residual from −3.9 to +2.3 m; the sea 11,682,912 m²,
  bent onto both at a rim of 13,413 cells, its residual from 0.0 to 12.2 m (the cliffs under
  Montemarcello and Punta Bianca), the bend's lattice within 7.4 m after 40 iterations; and
  Emilia-Romagna's DTM none. On its first run, with no 10 m DTM in the manifest and the sea's
  reach 10 m, Emilia-Romagna's DTM filled 1,374,110 m²: 0 m over the sea, and over the shore
  Liguria's DTM leaves empty and Carrara's wedge a smooth surface down to −71.8 m, which left a pit
  38 m deep.
- **Land cover**: Regione Toscana's "Uso e copertura del suolo" 1:10 000, 2019 (UCS, CC BY 4.0,
  0.5 ha minimum unit), from its WFS. OSM maps the woods and the quarries well but only about a
  fifth of the Apuans' bare rock and half their pastures, so `ucs.ts` adds the open covers: quarries
  (UCS 131), natural pastures (321), heath and scrub (322), bare rock and cliffs (332) and sparse
  vegetation (333). It also adds the rivers' gravel ("spiagge, dune e sabbie", 331: inland, the bars
  of the beds, 64 polygons and 17.9 ha on the Aulella and the lower Lucido, where OSM draws the
  woods the 2011–2014 floods scoured; the 2023 orthophoto shows open gravel there) and the water
  bodies ("corpi d'acqua", 512), but not one OSM already draws ([section
  3](#3-features-featurests): the one in the bounds is OSM's lake by the Solco di Equi). And it adds
  the woods by type, the trees' species' first clue (`src/render/trees.ts`): broadleaf woods (311)
  as `forest`, conifer woods (312) as `conifer` and mixed woods (313) as `mixed`. Inside OSM's
  forest the conifer and mixed woods refine it, and elsewhere a UCS wood holds only ground no OSM
  area claims ([section 3](#3-features-featurests)): in lucido's box the UCS's 51.5 km² of broadleaf
  woods lie 48.2 km² in OSM's forest and 2.19 km² on ground OSM leaves bare (the 2023 orthophoto
  shows the woods round the sound tests' meadow on Monte dei Bianchi, (−329, 1078), where OSM maps
  none), its 0.45 km² of
  conifer woods (all at 800–1400 m, the plantations) and 0.74 km² of mixed ones (600–1200 m) 82% and
  94% in OSM's forest. OSM's own `leaf_type` tags one wood in the box, so it is not read. And it
  adds the olive groves (oliveti, 223) as `olive` and the vineyards (vigneti, 221) as `vineyard`,
  which OSM maps little on the hills: in Lunigiana's box before Fosdinovo's part the UCS draws 452
  olive groves, 719 ha at 143–693 m (half below 376 m), and 393 vineyards, 155 ha, where the OSM
  extracts hold 9 orchards, none tagged with its trees, and 6 vineyards (2026-11-07); Fosdinovo's
  land cover adds 453 olive groves and 483 vineyards of the UCS's over its terrain, and 21 olive
  groves and 7 vineyards of Liguria's (below). They draw over OSM's woods, its open
  covers, grassland, farmland and residential land, and under its farmyards, parks, squares and the
  like ([section 3](#3-features-featurests)), as the 2023 orthophoto bears out where they overlap
  the woods, grassland and fields (2026-11-07, 22 olive and 23 vineyard patches checked by eye, the
  overlaps counted in patches of 0.1 ha or more): under OSM's farmland (11 ha) the olive groves are
  kept rows, under its grassland (10 ha) two thirds olives, and under its forest (115 ha) 28% kept
  olives, 26% olives the woods are taking back and 44% closed wood; the vineyards under its forest
  (9 ha) 44% vines and 33% wood, under its farmland (20 ha) 57% vines, and of 7 UCS vineyards no
  OSM area overlaps, about half the area is still worked, the rest gone back to grass, scrub or
  young wood since 2019. Past Tuscany's border, Regione Liguria's land use 1:10 000, ed. 2025 (Uso
  del Suolo, Geoportale id 2660, CC BY 4.0; its woods surveyed again to 2024, the rest of La
  Spezia's province of 2019) takes the same place: Corine's classes, to the fourth level (5121
  natural basins, 2211 vineyards mixed with olives, 3111 holm oak and maquis), in EPSG:25832, read
  by their first three digits through the same `UCS_CODES`, so its broadleaf woods (3111–3115) are
  `forest` and its abandoned olive groves (2231) `olive`, but where the fourth names another kind
  (`kindOfCode`): its vines mixed with olives (2211) are olive groves, and its vines and other
  permanent crops left untended (2212) no kept class. `fetch-lig` writes the polygons of the kept
  classes (the query asks by the third digit, and `kindOfCode` drops a 2212) to
  `data/raw/lig/<part>/uds.json.gz` as `ucs.json.gz` holds Tuscany's (each polygon's `ID_RLIG`, its
  whole code, its rings on the decimetre), and `readUcs` reads each file by its `crs`, a polygon two
  parts' files hold once. Sarzana's part's file (`fetch-lig sarzana`, 2026-11-21) holds 996
  polygons; in the town's window (x −14400…−12800, y −8000…−3600) they are the Magra plain's 8
  natural basins (5121) and 2 quarries (131), and the hills' 29 broadleaf and 3 mixed woods, 16
  olive groves (vines mixed with olives among them) and 9 vineyards (`sarzana.map-test.ts`), where
  the Sarzana test region's file of 2026-11-03, fetched before the woods, the olive groves and the
  vineyards were kept, held the basins and the quarries alone. In the lower Val di Magra its
  sand (331) is the coast's beaches, whose material Spiagge gives (below): a Liguria 331 polygon
  that shares ground with a Spiagge polygon is dropped (`offBeaches` in `shore.ts`; the retired coast
  test region's 3: the beach strip from Fiumaretta to Marinella, 31907, 0.17 km² on Spiagge's
  sand; Bocca di Magra's beach on the Magra's west bank, 31904, on Spiagge's pebbles and fill; and
  a cove under Montemarcello by Punta Corvo, 22828, on Spiagge's pebbles), and one on no beach
  stays a river's gravel. The Magra's bed is a river bed (5111, with its channel), which no kept
  class takes.
- **Tree cover, not used**: ESA WorldCover 2021 (10 m, CC BY 4.0) draws the valley floors' open
  ground as tree. On a 730 × 420 m crop of Monzone's floor (local x −342…387, y 60…477; LiDAR
  sheet 23d36, 2026-12-09) it calls 84.7% of the cells tree, where Regione Toscana's 2021 surface
  model less the LiDAR terrain stands 3 m or more on 53.3% (roofs included), and only 57.8% of its
  tree cells hold such a canopy: the meadows, the gardens, the road and the gravel the 2023
  orthophoto shows open.
  The LiDAR's own surface model (first return, beside each DTM tile, Regione Toscana's, CC BY 4.0)
  is not used for the trees either: on that sheet the 2021 surface model's canopy is tree on 15.9%
  of the cells where 2010's was not, the woods grown since, and the 2021 one covers the crests the
  LiDAR misses ([ADR 0004](adr/0004-trees-from-canopy-height.md)).
- **Liguria's beaches**: Regione Liguria's Spiagge (Geoportale id 1219, 2022, CC BY 4.0 in its ISO
  metadata; its coast information system's, drawn with the Università di Genova's Dip.Ter.Is.),
  photo-interpreted on AGEA's 2022 orthophoto, on WFS `M1219`, layer `L3118`, in EPSG:25832: each
  polygon's physical character (`cod_caratt_fis`), 102 sand (spiaggia sabbiosa), 103 pebbles
  (spiaggia ciottolosa), 104 rocky shore (battigia rocciosa), 106 fill (terrapieno: promenades,
  boatyards), 301 and 302 a river's course. Of the 75 `natural=beach` in the retired coast test
  region's extract (72 polygons: 70 closed ways and 2 multipolygons; 3 more are nodes) OSM tags 25
  with a `surface` (23 sand, 1 rocky, 1 unpaved), and it maps a beach on few of the coves and, of
  the rocky shore under Montemarcello and Punta Bianca, only a 2,000 m² piece by Punta Bianca's tip
  (way 176721000), so Spiagge gives the beaches' material and the shore OSM leaves out ([section
  3](#3-features-featurests)).
  There it holds 39 polygons: 26 rocky shore, 4 pebbles, 3 sand, 3 fill and 3 river courses.
- **The sea floor**: Regione Liguria's P.T.A.M.C. - C01 Batimetrie (the Piano di Tutela
  dell'Ambiente Marino e Costiero's, Geoportale id 2112, 2023, CC BY 4.0 in its ISO metadata), its
  isobaths ("Isobatimetriche di dettaglio", WFS `M2112`, layer `L7174`, EPSG:25832): a line every
  metre of depth, each its `VALUE` (m, negative under the sea) and a unique `ID1`, from the
  multibeam surveys of 2010–2019 (a 1 m model of the floor from 1.5 to 30 m deep; its ambiti
  16–18 approved by D.C.R. n. 2 of 21/02/2023). It stops at Liguria's sea
  border by the Parmignola, so the Tuscan sea past it takes the shoreface profile ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). On the retired coast test
  region it holds 2,004 lines (1,636 open, 368 rings), 28,658 points, 2–25 m deep; the build reads
  the 192 of 50 m or more, 2–16 m deep.
- **EMODnet, for constants only**: issue #13's reading of EMODnet's depth samples off Marinella, 13
  m at 2.2 km and 17 m at 7.8 km from the shore line, ends the shoreface profile past the survey's
  deepest lines; no EMODnet data is fetched or shipped, so it is not credited. Its nearer samples
  are not used: 1 m at 450 m and 8 m at 1.1 km, where the survey reads 6.4 and 9.7 m.
- **Forest inventory, for constants only**: Regione Toscana's Inventario Forestale (IFT, WFS
  `ms:rt_ucs.idift.rt.all` on `map=wmsucs`, 400 m cells with each sample point's species
  `SPECFOR_1`, `QUOTA` and `ESPOSIZ`) has no licence record (its capabilities say only
  "AccessConstraints none"), so none of it is shipped. Issue #14 tabled its beech shares by band
  over the 14 Lunigiana comuni, which `BEECH` in `src/render/trees.ts` follows and
  `trees.map-test.ts` checks; on 2026-11-03 its 2,876 forest points round Fivizzano, Casola and
  Comano (lon 10.0–10.3, lat 44.1–44.35) gave the oaks' shares of the broadleaf on south and north
  faces by band (`OAKS`; the Massa-Carrara points alone give the same below 400 m to 0.1 point) and
  the conifers' at 800–1400 m and elsewhere (`CONIFERS`). A logistic fit to its forest points
  (maximum likelihood, flat ones out) puts the beech's belt at 1115 ± 15 m, 96 ± 6 m wide and 58 ±
  21 m lower on north faces over the 2,141 in Massa-Carrara, and 1134, 87 and 52 m over all 2,833.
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
  4.0), which reach 300 m into Liguria at Marinella, as the woods' are on the 2023 one (`PALETTE`
  in `src/render/palette.ts`); RFI's station pages (rfi.it/it/stazioni: Gragnola,
  Monzone-Monte dei Bianchi-Isolano, Equi Terme), read for the tracks in use and that no platform
  on the line is raised to 55 cm (the platforms' height,
  [section 9](#9-the-railway-railwayts-platformsts-rail-clearts)).

`pnpm fetch-rt <part>` (`src/tools/fetch-rt.ts`) downloads the surveys (the CTR sheets of 2019 and
2009, the CTR 1:10 000 sections, the DBT's comuni), the LiDAR tiles, the terrain chain's sources and
the land cover. What it downloads is listed in the part's manifest, `data/parts/<part>.json`
(`manifest.ts`: `ctr`, `ctr2009`, `ctr10k`, `dbt2k`, `lidar`, `dtm10`, `dsm2021`); a cell of the
mosaic keeps the first tile's value, every Lunigiana part's manifest in `PARTS` order and each in
its own, so the order of the `lidar` lists is the priority, and Emilia-Romagna's DTM is asked for
only when cells are left past the Tuscan sources. It copies the 2019 sheets' layers the build reads
(`AED`, `AGE`, `AVI`, `AZR`, `AFE`) to `data/raw/rt/ctr`, and of `VLI` (42 MB over lucido's 25
sheets, mostly contour lines) only the `0117` track centrelines (29 KB, 9 KB gzipped), through
`subsetShp` in `shp.ts`, which renumbers the records and rewrites the file length, bounding box, z
range and record count. Of each 2009 sheet it copies `AE_a`, `AV_a`, `AC_a` and, cut by `subsetShp`
to the ruins (code 0205), `ML_l` to `data/raw/rt/ctr2009/<sheet>_<layer>` (the archive names them
`<sheet><layer>`, with no underscore; a sheet that maps no building or road lacks the first two:
lucido's 22D02, 22D06 and 22D07 have no `AE_a`, the last two no `AV_a`, and a sheet that draws no
ruin gets no `ML_l`: 22D06 and 22D07 again), and of each 1:10 000 section the same to
`rt/ctr10k/<section>_<layer>`, with the four fields of `AC_a` that name the people who led the work
and did its survey, photography and drawing blanked (`SURVEYORS` in `cartoteca.ts`: `Dir_lav`,
`Coll_top`, `Coll_fot`, `Coll_inf`; the firm, `Ditta_es`, stays), since a pinned file is published:
the archives fill 56 such fields, the pinned copies none (`ML_l` has no such field). Of a comune's
DBT it pins the six layers to `rt/dbt2k/<ISTAT>_<layer>` (`045014_un_vol`), only the records whose
box meets the part's EPSG:3003 box + 500 m on whole metres outwards (`meetingBox`), since the
archive holds the whole comune, and throws when no mapped zone meets it; no field of the six names a
person (`zona_r_dt` names the survey firms). As the files go by the comune's ISTAT code alone, a
manifest lists one survey a comune: `readManifest` refuses two ("dbt2k lists one comune twice"),
whose files would overwrite each other. The DBT comes as `.7z`, which `rt-cache.ts` extracts with
`bsdtar` (libarchive's: on macOS by default, `libarchive-tools` on Debian and Ubuntu), every layer
named in one call, since a call decodes the archive's whole solid stream (1.7 s for a comune's,
whatever it extracts); a cached folder missing one is extracted again. CI never runs `fetch-rt`, so
it needs neither `unzip` nor `bsdtar`. On 2026-11-03 the 12 sheets of 2009 (57,039,469 B) downloaded
in 66.5 s one at a time and `pnpm fetch-rt ctr` wrote their 82 files (328,329 B; 20 of them the
`ML_l` of the 10 sheets that draw a ruin, 12,580 B), the 2019 sheets' 234 unchanged. It mosaics the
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
CI](#pinned-inputs-and-ci)): rewritten with its sources' names in today's order, as before, 113 of
the earlier parts' files that Sarzana's grown box reached changed, 18 that grew cells and 95 for the
chain's new `sea` alone, which keep their pinned bytes now. The build reads the region's listed
tiles' files (`loadDtm`), and throws, naming the tile, when one is missing or leaves a cell empty
that the region's box needs: a part grew the box, and the fetch of the part that tile belongs to has
not run since. A test region builds on the files there are instead, a cell none holds drawn on from
the edge (`drawEdgesOn`; `dtm.test.ts` checks both). Lunigiana's 369 files hold 217.7 MB (the sizes
`data/raw.lock.json` pins, summed; its 314 held 184.7 MB with the coast's and Pontremoli's parts and
its 348 213.7 MB with the Cisa's and Pontremoli's, 2026-12-10, summed from the files; its 276 held
159.7 MB with the coast's part alone and its 293 180.8 MB with Pontremoli's alone, 2026-12-09; its
255 held 155.7 MB before both, and its 220 138.2 MB before Comano's part, 2026-12-08, as the
lock records them, its 190 held 112.5 MB before Bagnone's part, 2026-11-21, as the lock pinned them,
its 153 held 93.7 MB before Sarzana's part, its 102 63.6 MB before Aulla's, its 79 48.9 MB before
Fosdinovo's). It holds the mosaic in 1 m cells of float decimetres, so a LiDAR cell keeps its whole
decimetre and a 2 m mean of four LiDAR cells is what it was before the chain. A test region with
terrain of its own writes one mosaic over its rectangles plus 32 m instead: `dtm.bin` (the heights,
int16 decimetres, each row delta-coded, deflated), `dtm-src.bin` (each cell's source, deflated) and
`dtm.json` (the cells and the sources' names). With `--region <key>` for a test region with terrain
of its own (`ownTerrain`: none today, the retired coast test region was one, [Test
regions](#test-regions)) it writes that region's terrain alone from its manifest into
`data/raw/rt/<key>/`; it refuses a test region with nothing of its own (`fetch-rt.test.ts`), and
a stage for one with terrain of its own. From the archive cache lucido took 22.7 s and peaked at
1.80 GB resident (the LiDAR's text grids) on its own mosaic, and the Bagnone ridge test region's
13.5 s and 1.31 GB (2026-11-01); on 2026-11-04 lucido's completion (its tiles' cells the grown box
added) took 69 s and 1.77 GB and added 5,683,663 cells to 15 of lucido's 30 files (15,675 in −1_1
to 574,694 in −2_1), and Fivizzano's first fetch, with its downloads, 232 s and 3.51 GB, again from
the cache 85 s. On 2026-11-07, with their downloads, Fivizzano's again, for the strip x −6000…−5300
that
Fosdinovo's box adds to its tiles i −3, took 235 s and 2.38 GB and added 2,035,920 cells to those 6
files (192,953 in −3_6 to 369,220 in −3_2 and −3_4), and Fosdinovo's first 115 s and 2.02 GB,
writing its 23 tiles' files (71,253 cells in −6_−4 to 1,093,070 in −3_−3; −3_1 is Fivizzano's,
already whole). On 2026-11-16 Fosdinovo's again, for the strip x −12000…−11500 that Aulla's box adds
to its tiles i −6, added 1,343,641 cells to those 6 files (25,943 in −6_−4 to 264,426 in −6_−3) in 6
min 35 s with its downloads, and Aulla's first wrote its 51 tiles' files (46,371 cells in −12_6 to
1,089,936 in −4_2) and added nothing to Fivizzano's column i −3, in 1 min 45 s. On 2026-11-21, for
the strips Sarzana's box adds to their tiles, lucido's took 306 s and 2.66 GB, Fosdinovo's 112 s and
3.40 GB and Aulla's 190 s and 4.27 GB, and Sarzana's first 118 s, peaking at 7.62 GB. It writes the
kept land-cover polygons, in EPSG:3003 to the decimetre, to `data/raw/rt/ucs/<part>.json.gz`
(`crs.ts` has the inverse transform; lucido's 1,671 polygons, and the 359 its fetch for Sarzana's
grown box added, Fivizzano's 3,709, Fosdinovo's 2,411 (2,381 before its fetch for Aulla's grown box
added 30, in the strip), Aulla's 4,912 and Sarzana's 1,514), over the part's terrain, keeping by id
the polygons the file already holds, so a later fetch only adds; the WFS box is padded by 500 m,
because the server's box filter sometimes drops features near its edge. `pnpm fetch-rt ctr` fetches
the surveys alone (the 2019 sheets took 28 s with their downloads; 2.23 s and 128 MB from the cache
with the 2009 sheets and their ruins, 2026-11-03), leaving the LiDAR and the land cover, which comes
from a live service and would move the map, as they are; `pnpm fetch-rt ucs` fetches the land cover
alone (on 2026-10-31 the service gave the 425 pinned polygons of the five open covers back byte for
byte, and 83 of codes 331 and 512 besides; on 2026-11-03 the 508 pinned then, and 540 woods besides:
478 broadleaf, 24 conifer and 38 mixed, which took the file from 208 KB to 649 KB; on 2026-11-07,
with the olive groves and vineyards kept, `pnpm fetch-rt lucido ucs` added lucido's 192 olive groves
and 183 vineyards in 4.3 s, taking its file from 773 KB to 840 KB, and `pnpm fetch-rt fivizzano ucs`
Fivizzano's 490 and 441 in 8.0 s, 1.74 MB to 1.90 MB, every polygon of the other classes as pinned;
and Fivizzano's fetch for Fosdinovo's grown box added 300 polygons, all of them in the strip, taking
its file to 2.04 MB). A file whose unpacked bytes equal the new ones is not rewritten, so another
zlib never churns a pinned file, and a cached `.zip`'s folder that lacks a file the archive lists is
extracted again, the archive downloaded again if it went too (`fetchZip` in `rt-cache.ts`): macOS
purges the temporary directory's files one by one and keeps its folders, and a 10 m DTM's folder
kept its licence and lost its grid, which `fetch-rt` then did not find. Requests name only the
project in their `User-Agent`.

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
once, in order. The issue's pages repeating without `sortBy` did not reproduce: round Sarzana on
2026-11-03, 25,513 buildings came back 25,513 unique either way while every page named its
`startIndex`. The box is the part's EPSG:25832 box, on whole metres outward; the land use's is a CQL
filter with the kept classes (`COD_USO LIKE '131%' OR …`), as the server takes a `bbox` or a filter,
not both, and its sea, one polygon of 1,071 km² and 1.4 MB, would come with every box on the coast.
Each feature's attributes are written as served (codes, their labels, ids and dates: no field names
a person) and its coordinates on whole centimetres, without the answer's `timeStamp` and page links,
which change on every call, so two runs write the same bytes. The DTM's crops are WCS 2.0.1
`GetCoverage`s with their edges on the lattice's own (`X` and `Y` subsets at 1379054.19189 + 5i and
4947084.40548 − 5j, `dtmCropUrl`): 1.0.0 resamples onto the box asked, moving the cells up to half a
cell, and the server deflates a crop only when it fits one TIFF tile, so a crop is asked as one of
512 cells a side. The tiles are those the cells `fetch-rt` fills for the part meet (`dtmTiles`):
for a Lunigiana part, its tiles' cells in the region's box (`partTiles`: each tile's square cut to
the region's bounds, `HALO` round it), which reach past its rectangles where the box grows past
them, into the next row; for a test region with terrain of its own, the local box round its
rectangles' crop (their EPSG:3003 corners, a notch between rectangles and the crop's margin
included), as the chain fills the whole crop and nothing past Liguria's DTM has data there. Each
crop is its tile's EPSG:3003 box plus 10 m. Taken round a Lunigiana part's rectangles alone, as
before issue #20, the crops missed the cells Sarzana's part's box (to y −8500) adds to
Fosdinovo's row −4, its whole squares south of y −6100 and `HALO` into row −5, which fell through
to Emilia-Romagna's DTM 5x5 and its junk outside Emilia-Romagna (step 5 above). A tile wholly beyond
the coverage (the server's 404 "Empty intersection after subsetting", `beyondCoverage`) or without a
cell of data is left out, any other error stops the run, and a crop an earlier run wrote that this
one does not (the part shrank) is deleted with its lock entry (`staleCrops`, `dropRaw`; a dotfile
such as Finder's `.DS_Store` is no input and stays). `fetch-rt` reads the crops of those tiles as
its chain's third step, so `fetch-lig` runs first. On 2026-11-03 two runs for the Sarzana test
region (issue #12, retired with issue #20), its folder moved away between them, wrote the same 13
files in 3.5 s (890,274 B: the NC5's four 539,768 B, the eight crops 348,116 B, the land use 2,390
B). For `fosdinovo` on 2026-11-07 it wrote 15 files in 18.5 s (553,704 B): the NC5's four (109,225
B), 10 DTM crops (406,823 B: the tiles i −6…−3 of j −4 and −3, and −6_−2 and −6_−1; the other tiles
round its crop lie past the coverage or hold no data) and the land use's 61 polygons (37,656 B); on
2026-11-21, its crops taken round its tiles' cells in the box Sarzana's part grew, it wrote 10 crops
more (the row j −5 and the column i −7) and Spiagge's and the isobaths' files, both empty, its NC5
and land use byte-identical. For `aulla` on 2026-11-16, for its Ligurian west corner past its mask,
it wrote 22 files (1,252,290 B): the NC5's four (160,861 B), 17 DTM crops (1,017,759 B: the tiles
−12_1…−8_1, −12_2…−8_2, −12_3…−11_3, −12_4…−11_4, −12_5…−11_5 and −12_6) and the land use's 81
polygons (73,670 B); that run came before the coast's isobaths (#13), so its folder holds no
`isobaths.json.gz`. For the retired coast test region (2026-11-16, the isobaths 2026-11-17, every other file
byte-identical on the second run) it wrote 17 files, 889,920 B: the NC5's four (381,807 B), 10 DTM
crops (285,357 B), the land use's 66 polygons (53,885 B), Spiagge's 39 (10,771 B) and 2,004 isobaths
(158,100 B, asked over E 574983…584042, N 4873787…4880859). For `sarzana` (2026-11-21) it wrote the
NC5's four layers (27,486 buildings, 15,361 minor buildings, 8,064 carriageways and the mapped
area), 54 DTM crops, the land use's 996 polygons, Spiagge's none and the Gulf of La Spezia's 244
isobaths whose boxes meet its box grown by 1,500 m.

### 2. Projection and play area (`geometry.ts`, `play-area.ts`)

The map is projected onto a plane, and everything in it is clipped either to the play area, the
union of the region's parts, or to the built terrain, the box round them.

Equirectangular around `ORIGIN` (lat 44.16175, lon 10.13; defined in `src/sim/map/kinds.ts` and
written into the map file as `MAP.origin`, which the sky reads through `place()`), with
`M_PER_DEG` = 111115.37 m per degree of latitude and 79987.94 m per degree of longitude. x = east,
y = north, in metres, rounded to 0.1 m. Lunigiana's play area is ten parts (`PARTS` in `region.ts`,
for `fetch-rt` and the part tools: [Adding a part](#adding-a-part)), 1,109.3 km² (978.9 with the
coast's and Pontremoli's parts and 1,040.1 with the Cisa's and Pontremoli's; 830.4 with the coast's
part alone and 909.7 with Pontremoli's alone; 761.2 before both, 680.5 before Comano's, 575.2 before
Bagnone's, 452.6 before Sarzana's):

- **`lucido`**, the rectangle x −2900…4900 m, y −6100…3900 m (7.8 × 10 km; lat 44.1069–44.1968, lon
  10.0937–10.1913): the whole catchment of the Lucido, ridge to ridge, from its mouth in the Aulella
  below Gragnola up both branches. Up the Vinca branch: the SP59, Vinca and its valley to Foce di
  Vinca, the Garnerone and Foce di Giovo, with Monte Sagro, Monte Borla and their quarries on the
  ridge. Up the Equi branch: Equi Terme, the Solco di Equi and its quarries, Pizzo d'Uccello and
  Ugliancaldo. West of the Lucido: Tenerano and the SP10, Viano, Pieve di Viano, Colognola,
  Campiglione and Vezzanello; Monzone, Aiola, Codiponte and Casciana in the middle. Being a
  rectangle, it also takes in some of the Aulella side (Argigliano), the Bardine side and the
  Carrara side of the ridge (Campocecina).
- **`fivizzano`** ("Fivizzano, Casola and the upper Aulella", issue #17), north and east of it,
  145.82 km² (lat 44.1537–44.2787, lon 10.0637–10.2625): issue #17's L, the rectangle x −5300…10100,
  y 3900…13000 (15.4 × 9.1 km: the Aulella from Soliera, where it leaves the play area at x −5300,
  up past Casola in Lunigiana to its heads; the Rosaro with Fivizzano, Gassano, Moncigoli and
  Verrucola, and the SS63 up to Passo del Romito; Mommio, Cima Belfiore and Monte Tondo on the
  Apennine ridge) and its leg x 4900…5700, y −900…3900 along lucido's east side (Pieve San Lorenzo
  in Minucciano, the station and the rail to the Galleria del Lupacino), and two rectangles of
  Lucca's land the runbook's footprint critic added (issue #3, step 1) so that no permanent edge
  cuts a village, the user's choice: x 5700…6700, y 2900…3900, so Pieve San Lorenzo, Novella and
  Renzano stand whole, and x 10100…10600, y 4600…7800, so Magliano, Varliano and Montale do. Its
  mask, a ring of 42 vertices on 0.1 m, is the rectangles less Emilia-Romagna, which lies 0.76 km²
  into them north-east of Cima Belfiore: the regional border as OSM maps it (ways 783897858,
  866778403 and 443598856, `admin_level` 4, fetched 2026-11-04) from (10100, 11909.4) on the east
  side to (8939.6, 13000) on the north. Round the summit, whose peak node (577763720, at (9705.5,
  12014.0)) OSM puts 3.6 m beyond the border, in Ventasso (the landmark point (9706, 12014), the
  node to the metre, 4.1 m), the mask bends out to (9726, 12014), so the summit plays. The
  rectangles hold 146.6 km², the play area 145.82.
- **`fosdinovo`** ("Fosdinovo, the Bardine valley and the Apuan foothills", issue #18), west of
  lucido and south of Fivizzano's part, 84.98 km² (lat 44.1069–44.1968, lon 9.9862–10.0937): the
  rectangle x −11500…−2900, y −6100…3900 (8.6 × 10 km: Fosdinovo and its Castello Malaspina on
  their crag; the Bardine valley with Tendola, Ponzanello, San Terenzo Monti, Bardine and Ceserano,
  down to where the Bardine leaves at y 3900; Marciaso, Pulica and Gignago; the SP72 from
  Caniparola on the Magra plain over Foce del Cucco toward Aulla; and on the Apuan foothills La
  Pizza, Monte La Pianaccia and Carrara's Castelpoggio) less Carrara's corner. Its mask, a ring of
  17 vertices on 0.1 m, runs from the south-west corner along y −6100 to (−4000, −6100), up x −4000
  to (−4000, −5025.3), then east along the line 1 km beyond the extent's comuni to (−2900,
  −5324.9): their OSM boundaries (`admin_level` 8 relations Carrara 42819, Fosdinovo 42880,
  Castelnuovo Magra 42852, Luni 42833, Sarzana 42821, Fivizzano 42886, Aulla 42922 and Massa 42813,
  fetched from the OSM API on 2026-11-07), buffered 1 km and simplified to 2 m. On that line alone,
  the issue's mask, the runbook's footprint critic (issue #3, step 1) found Castelpoggio 89 m past
  the edge and the SP73 out 1,985 m and back, so the mask bends out east of x −4000, the user's
  choice: Castelpoggio (node 579493397, 1.29 km into Carrara) plays whole and the SP73 leaves the
  play area once, toward Gragnana. Castelnuovo Magra, Sarzana and Luni, in Liguria, play, as #12 has
  landed (the user's choice). Of its 84.98 km² Fosdinovo holds 44.68, Fivizzano 20.02, Aulla 8.84,
  Carrara 6.31, Castelnuovo Magra 3.48, Sarzana 1.00 and Luni 0.65; the rectangle holds 86.0, and
  the issue's mask would have played 83.98.
- **`aulla`** ("Aulla and the Magra–Aulella–Taverone confluence", issue #19), west of Fivizzano's
  part and north of Fosdinovo's and Sarzana's, 147.15 km² (lat 44.1968–44.2787, lon 9.8537–10.0637):
  the rectangle x −22100…−5300, y 3900…13000 (16.8 × 9.1 km, 152.88 km²: Aulla, rebuilt after the
  flood of 25 October 2011, under the Fortezza della Brunella, where the Aulella and the Taverone
  meet the Magra, and Aulla Lunigiana station, where the Lucca–Aulla line ends and the Pontremolese
  passes; west of the Magra Podenzana, Terrarossa, Barbarasco, Tresana, Villa, Giovagallo and
  Lusuolo; on the Licciana side Licciana Nardi, Monti, Pontebosio, Bastia and Bigliolo; down the
  Aulella Serricciolo and Olivola; the A15 della Cisa's two carriageways over the Magra's viaducts
  and through the Calcinara and Barbarasco tunnels, the SS62, the SS63 and the SS665; and on the
  Ligurian border Passo Alpicella and Monte Borra Grande) less Liguria's 5.73 km² in its west
  corner. Its mask, a ring of 89 vertices on 0.1 m, is the rectangle less Calice al Cornoviglio
  and a sliver of Follo: Regione Toscana's border as those comuni's OSM boundaries draw it
  (`admin_level` 8 relations Calice al Cornoviglio 42939 and Follo 42908, fetched from the OSM API
  on 2026-11-16), simplified to 5 m. Issue #19's mask left Bolano's 3.36 km² north of y 3900 out
  too, for #20 to bring the Liguria data (relation 42917; 178 vertices, 143.80 km² and 9.08 km² of
  Liguria left out); they play since Sarzana's part plays Bolano whole (the user's choice, issue
  #20), drawn from the relation fetched again on 2026-11-21 and simplified to 5 m, so the two parts
  meet along y 3900 from x −21568.6 east, Montebello di Cima's hamlet in play. Of its
  147.15 km² Tresana holds 44.04, Aulla 31.37, Licciana Nardi 25.62, Podenzana 15.61, Villafranca
  in Lunigiana 12.00, Fivizzano 6.72, Mulazzo 5.75, Bolano 3.36 and Bagnone 2.69 (`pnpm coverage
  aulla` on 10 m cells, run before Bolano's land came in; Bolano's 3.36 the area the mask gained).
- **`sarzana`** ("Sarzana and the lower Val di Magra", issue #20), west of Fosdinovo's part and
  south of Aulla's, 119.22 km² (lat 44.0853–44.1968, lon 9.8412–9.9862): the rectangle
  x −23100…−11500, y −8500…3900 (11.6 × 12.4 km, 143.84 km²: Sarzana, its walled town, the
  Fortezza Firmafede, its cathedral and station, and the Fortezza di Sarzanello on its hill; Santo
  Stefano di Magra, Ponzano Magra, Ponzano Superiore and Falcinello; Vezzano Inferiore and
  Superiore; Arcola, Ponte di Arcola, Romito Magra and Trebiano; Caprigliola's walls, Albiano
  Magra and Bibola, Aulla's; Ceparana and Bolano; Forte Bastia and Monte Grosso; the lower Magra
  between its levees and the Vara joining it at Fornola, the Canale Lunense, the Calcandola, the
  Amola and the Durasca; the A12 and the A15 with their junction, the SS1 Aurelia, the SS62 and
  the SS330; and the Genova–Pisa and Parma–La Spezia lines through Sarzana's, Santo Stefano's,
  Vezzano's and Arcola's stations), less La Spezia's and Lerici's suburbs and the Gulf of La
  Spezia. Its mask, a ring of 303 vertices on 0.1 m (mask R′, the user's choice), is the extent's
  comuni whole (Sarzana, Santo Stefano di Magra, Vezzano Ligure, Arcola, Aulla, Fosdinovo and
  Podenzana), Bolano whole, Follo and Calice al Cornoviglio within 1 km of the extent and the SP10
  between Piano di Follo and Piana Battolla within 80 m, and Lerici east of x −17000, as their OSM
  `admin_level` 8 relations draw them (fetched from the OSM API on 2026-11-21), simplified to
  5 m; La Spezia and the rest of Lerici stop at the comune border on the ridge, and no sea of the
  gulf's 4.41 km² lies within 1 km of the extent (Muggiano 1,495 m from it). Where an edge cut a
  cluster of buildings the runbook's footprint critic (issue #3, step 1) found, the edge bends
  round it, out where most of the cluster lay inside and in where most lay outside, never into the
  extent's comuni: so La Spezia's 0.18 km² at Carozzo play. Where La Spezia's border runs down
  Via San Venerio's centreline (x −22062…−22006), the edge runs 12 m west of it, so the road plays
  whole: on the border its traffic edge 87314 stood 0.93 m from the outline's wall. Of its
  119.22 km², 94.97 lie in Liguria and 24.25 in Tuscany: Sarzana holds 25.67, Aulla 19.79,
  Vezzano Ligure 18.43, Arcola 16.39, Santo Stefano di Magra 13.95, Bolano 11.33, Follo 6.60,
  Fosdinovo 2.86, Lerici 2.37, Podenzana 1.60, La Spezia 0.18 and Calice al Cornoviglio 0.07
  (`pnpm coverage sarzana`, on 10 m cells). The user chose it over the rectangle less everything
  past 1 km of the extent (126.8 km², which played 7.75 km² of La Spezia and left Bolano's village
  in a hole of 5.5 km²) and over R′ bent round the Termo ribbon too.
- **`bagnone`** ("Bagnone and its valley up to the Sillara–Matto–Marmagna ridge", issue #22), north
  of Aulla's and Fivizzano's parts, 105.34 km² (lat 44.2787–44.3957, lon 9.9612–10.0737): the
  rectangle x −13500…−4500, y 13000…26000 (9.0 × 13.0 km, 117.0 km²: the Torrente Bagnone from the
  Magra's side at x −13500 up its valley, with the Redivalle, the Acquetta, the Bagnolecchia and the
  Tanagorda; Bagnone, the arcaded borgo above the torrent's bend; the castles of Castiglione del
  Terziere, Malgrate, Virgoletta and Treschietto; Vico, Corlaga, Gabbiana, Lusana, Apella, Biglio
  and Lusignana; the roads from Villafranca to Bagnone and Treschietto and a stretch of the SS 665;
  the Collesino and Colletta passes; and on the Apennine ridge Monte Sillara, the Nuda di Iera,
  Monte Matto and Monte Brusà over the passi di Compione, delle Guadine and di Badignana) less
  Emilia-Romagna beyond the ridge, 11.66 km² of it. Its mask, a ring of 122 vertices on 0.1 m, is
  the rectangle less Emilia: the regional border as OSM maps it (the `admin_level` 4 ways 783899191,
  783873496 and 783883005 in the rectangle, of relations 41977 and 42611, fetched 2026-12-08),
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
  x −5300…−4500. Of its 105.34 km², Bagnone holds 70.98, Filattiera 13.53, Licciana Nardi 12.15 and
  Villafranca in Lunigiana 8.65, and Corniglio and Monchio delle Corti 0.01 each, the mask's 20 m
  bends round the ridge landmarks (`pnpm coverage bagnone`, on 10 m cells); 86.38 have LiDAR, 0.97
  the 2021 surface model and 17.99 the 10 m DTM (the terrain's sources by 10 m cell, 2026-12-08).
- **`comano`** ("Comano, the Lagastrello and the Cerreto", issue #23), north of Fivizzano's part and
  east of Bagnone's, 80.70 km² (lat 44.2787–44.3633, lon 10.0737–10.2425): the rectangle
  x −4500…9000, y 13000…22400 (13.5 × 9.4 km, 126.9 km²: the Torrente Taverone's heads and the
  Rosaro's above Fivizzano; Comano, Crespiano, Camporaghena, Torsana, Bottignana and Sassalbo, and
  Tavernelle, Taponecco and Varano along the seam with Bagnone's part; the SS 665 past Lago Paduli
  to Passo del Lagastrello and the SS63 to Passo del Cerreto; and on the Apennine ridge Monte Alto,
  Monte La Nuda and Punta Buffanaro over the passi dell'Ospedalaccio and del Giogo and the Foce di
  Torsana) less Emilia-Romagna beyond the ridge, 46.2 km² of it. Its mask, a ring of 201 vertices on
  0.1 m, is the rectangle less Emilia: the regional border as OSM maps it (the `admin_level` 4 ways
  783873499, 847730657, 783879478, 783879481, 783897858 and 866778403, of relations 41977 and 42611,
  fetched 2026-12-08), simplified to 5 m and drawn from Fivizzano's seam vertex (8939.6, 13000)
  round the ridge to Bagnone's (−4500, 22007.1), both of which it meets exactly, a ring of 135
  vertices that bends at three summits and the Cerreto. Each bend is the ring's union with its
  shapes, closed (dilated, then eroded, by 3 m, so no gap narrower than 6 m is left between them),
  traced on a 0.25 m raster and simplified to 0.5 m, so it only adds ground. Three of the ridge's
  landmarks stand on the border (Monte La Nuda's summit node lies 0.7 m beyond it, Monte Alto's
  3.6 m and Punta Buffanaro's 2.7 m inside), so each bend's shape is a 20 m disc round the node
  (padded by the simplification and half a cell's diagonal): each plays with 20 m round it, its node
  20.3–20.4 m inside the edge, and the edge otherwise follows the border, taking in 880, 339 and
  212 m² round La Nuda, Monte Alto and Punta Buffanaro. Monte Alto and Punta Buffanaro each stand at
  the apex of a V in the border, so the first bends, two points 20 m out from the nearest stretch of
  border, turned with one arm and cut 654 and 602 m² of the border's ring beside them (the review of
  #23). Passo dell'Ospedalaccio lies 59 m inside and needs none. At Passo del Cerreto the edge bends
  further, the user's choice (2026-12-08): OSM's border runs along the road there, so the SS63
  leaves Toscana at the pass node, the SP58 from the pass to Crocetta runs up to 65 m into Emilia
  over 669 m, and 3 of the pass's 8 buildings (OSM ways 168420999, 168421280 and 168422214, Regione
  Emilia-Romagna's) stand past it. The bend's shapes are the pass's 20 m disc, the SS63 as far as
  the join of its service ways (445360298 and 445360299), those ways and the SP58 (49790819,
  449604676, 1177233804 and 449605888), each centreline buffered by half its class's width plus
  12 m, and the 3 buildings buffered 12 m; the closing fills 341 m² between them, among it a needle
  of Emilia 1.7 m wide and 26 m long between the pass's house and shed that the outline walled in
  their yard (the review of #23), and `checkMask` now refuses any strip narrower than 2.5 m between
  two edges. It takes in 0.0384 km² of Emilia and the pass node lies 43.9 m inside the edge, so
  those roads drive whole (the footprint critic found 5 drivable re-entries and 5 of the pass's 8
  buildings inside before the bend, 3 and 8 of 8 after it: [Adding a part](#adding-a-part)). Passo
  del Lagastrello lies 1,466 m inside Toscana by OSM's border and plays whole. Passo della
  Scalucchia (4.7 km into Emilia), Monte Casarola (1.4 km) and the Alpe di Succiso (1.1 km) lie out
  of play, and the user left the first two out of the `LANDMARKS`. Its west edge, x −4500 for y
  13000…22007.1, is the seam with Bagnone's part, and its south edge, y 13000 for x −4500…8939.6,
  the seam with Fivizzano's. Of its 80.70 km², Comano holds 52.85, Licciana Nardi 13.78, Fivizzano
  13.77, Bagnone 0.25, Ventasso 0.04 (the Cerreto's bend among it) and Monchio delle Corti under
  0.01 (`pnpm coverage comano`, on 10 m cells); 44.63 have LiDAR, 1.88 the 2021 surface model, 34.16
  the 10 m DTM and 0.02 Emilia-Romagna's DTM 5x5 (the terrain's sources by 10 m cell, 2026-12-09).
- **`pontremoli`** ("the middle Magra: Villafranca, Filattiera, Mulazzo and Pontremoli", issue #24),
  west of Bagnone's part and north of Aulla's, 148.45 km² (lat 44.2688–44.3957, lon 9.8212–9.9612):
  the rectangle x −24700…−13500, y 11900…26000 (11.2 × 14.1 km, 157.92 km², no mask, 9.46 km² of it
  Aulla's mask: the Magra from Villafranca up past Pontremoli, with the Verde and the Gordana
  joining it; Pontremoli's old town under the Castello del Piagnaro, Filattiera, Mulazzo,
  Villafranca, Groppoli, Montereggio and Filetto; the A15 della Cisa and the SS62; the
  Pontremolese's line with Pontremoli's, Filattiera's and Villafranca-Bagnone's stations; and the
  peaks Costa Ali and Monte Burello). Its east edge, x −13500 for y 11900…13000, and its south edge
  east of x −22056.2, y 11900, are seams with Aulla's part, and its east edge for y 13000…26000 the
  seam with Bagnone's, and its north edge, y 26000 for x −24700…−13500, the seam with the Cisa's;
  its west edge (x −24700) and its south edge west of x −22056.2, facing Liguria's Calice al
  Cornoviglio, are outline, the west edge where #26 is to join. Of its rectangle's 157.92 km²,
  Mulazzo holds 59.95, Pontremoli 45.33, Filattiera 32.72, Villafranca in Lunigiana 9.75, Zeri 4.15, Tresana 4.10, Calice al Cornoviglio 1.92 and
  Rocchetta di Vara 0.01 (`pnpm coverage pontremoli`, on 10 m cells); of its own 148.45 km², 148.37
  have LiDAR, 0.06 the 10 m DTM and 0.02 Liguria's DTM (the terrain's sources by 10 m cell,
  2026-12-09).
- **`coast`** ("The coast: Bocca di Magra, Marinella, Luni and Montemarcello", issue #21), south of
  Fosdinovo's and Sarzana's parts, 77.63 km² (lat 44.0268–44.1069, lon 9.9425–10.0725), 69.23 of
  them past the earlier parts' ground and 8.40 Sarzana's overlap: the rectangle x −15000…−4600, y
  −15000…−6100 (10.4 × 8.9 km, 92.56 km²: the Magra's mouth between its jetties and Bocca di Magra,
  Fiumaretta and Marinella di Sarzana and Luni Mare on the beaches, Luni's Roman city, the Luni
  plain and its canals, the Torrente Parmignola on the regional border, Ameglia and the
  Montemarcello headland to Punta Bianca, and Castelnuovo Magra, Ortonovo and Fontia on the hills
  behind, with the Genova–Pisa line and the A12 through the plain), less what lies outside its mask.
  Its mask, a ring of 133 vertices on 0.1 m (the user's choice, 2026-12-09), is the rectangle's part
  within 1 km of the extent's comuni in it (Sarzana, Ameglia, Luni, Castelnuovo Magra, Arcola and
  Fosdinovo, as their OSM `admin_level` 8 relations draw them, fetched from the OSM API on
  2026-12-09), the sea, and Sarzana's overlap whole (x −15000…−11500, y −8500…−6100). The sea is
  what OSM's `natural=coastline` (Overpass, 2026-12-09) leaves on its right, kept west of the line
  from the Parmignola's mouth, (−8888.8, −13014.4), where Regione Toscana's `admin_level` 4 way
  784022736 ends on the coast, perpendicular to the coast (heading −35.6° to −36.4° over 0.5–3 km
  either side) to (−10314.5, −15000): OSM draws no maritime border, and the perpendicular splits the
  sea by the nearer coast. The whole ring is simplified to 5 m, and bent out once round the 29
  drivable loops the footprint critic found within 150 m of the edge (the roads that leave the play
  area and come back; +0.11 km²): the mask united with each road's centreline outside it, buffered
  by half its class width plus 12 m, as Via San Venerio's and the Cerreto's bends, then simplified
  to 5 m again. Two thin rectangles hold the bends over the rectangle's sides, x −15300…−15000 by y
  −11700…−10800 (the SP28 at Zanego and three tracks) and x −4600…−4500 by y −9300…−9100 (Via Nuova
  di Fontia), so the mask reaches x −15122 and x −4530. The user chose it over the comune border
  (66.37 km², which plays 1 building of Carrara's dense fabric of 17,903 and cuts Carrara along the
  Parmignola, the regional border, dropping Avenza whole) and, after the critic's chain of 24 rounds
  of bends, over the chain (+1.93 km² and about 4,000 of Marina di Carrara's buildings, 1.9 km² into
  its street grid). The 1 km line still cuts Marina di Carrara's grid (37 drivable loops, 19 of them
  within 150 m, which the bends cross, and 18 longer: [Known data
  limitations](#known-data-limitations)). Of its 77.63
  km², Ameglia holds 14.40, Sarzana 14.06, Luni 13.15, Castelnuovo Magra 11.45, Carrara 7.53, Lerici
  3.65, Fosdinovo 1.16 and Arcola 0.87, and 11.36 is sea (`pnpm coverage coast`, on 10 m cells,
  2026-12-09); 6.63 have LiDAR (Fosdinovo's, Sarzana's and lucido's tiles, 5.40 of them past the
  earlier parts' ground), 0.12 the 2021 surface model, 8.36 the 10 m DTM, 50.99 Liguria's DTM and
  11.34 the sea step's 0 m (the terrain's sources by 10 m cell). It joins Sarzana's part along y
  −8500 for x −15000…−11500 and x −11500 for y −8500…−6100, and Fosdinovo's along y −6100 for x
  −11500…−4600; its other edges are outline: x −15000 south of y −8500 (Lerici's cut and the sea off
  it), x −4600 and the 1 km line (Carrara's cut), and the sea's y −15000 and the Parmignola's line.
- **`cisa`** ("The Cisa, Brattello and Cirone passes: the upper Pontremolese and the source of the
  Magra", issue #25), north of Pontremoli's and Bagnone's parts, 130.38 km² (lat 44.3957–44.4767,
  lon 9.7699–10.0175): the rectangle x −28800…−9000, y 26000…35000 (19.8 × 9.0 km, 178.2 km²: the
  Passo della Cisa, 1,041 m, and the Santuario della Madonna della Guardia; the SS62's hairpins down
  by Montelungo Terme and Gravagna San Rocco, the Passo del Righetto, 972 m; the Valdantena, the
  upper Magra, with Cavezzana d'Antena, Groppodalosio, Previdè and the Passo di Cirone, 1,266 m; the
  Verde valley with the Passo del Brattello, 950 m, Guinadi, Grondola, Cervara and Bratto; Monte
  Marmagna, 1,852 m, Monte Orsaro, 1,830 m, and Monte Molinatico, 1,550 m; Lago Verde and Lago di
  Screvarezza; the A15 della Cisa through its Valico della Cisa, Cucchero, Polina, Montelungo and
  Punta Monte tunnels and its viaducts; and the Pontremolese climbing to the Borgallo tunnel by
  Grondola) less Emilia-Romagna beyond the ridge, 47.82 km² of it (Borgo Val di Taro, Corniglio and
  Berceto), terrain only. Its mask, a ring of 487 vertices on 0.1 m, is the rectangle less Emilia:
  the regional border as OSM maps it (the `admin_level` 4 ways 783873487, 783892645, 783892643,
  783892646 and 783899191, fetched 2026-12-10), simplified to 5 m and drawn from Bagnone's seam
  vertex (−10476, 26000) round to x −28800, which it meets at y 28133.5 (130.26 km²), unioned with
  three kinds of bend (the user's choices on issue #25), the union closed (dilated, then eroded, by
  3 m, mitred), clipped to the rectangle and simplified to 0.5 m, so it only adds ground:
  - round each landmark on the border (the Passo della Cisa 2.2 m beyond it, the Santuario 10.5 m
    and Monte Orsaro 3.5 m beyond, the Passo di Cirone 8.4 m and Monte Marmagna 4.7 m inside) a 20.6
    m disc round its node, so it plays with 20 m round it, as Bagnone's and Comano's;
  - at the Passo della Cisa, where the pass's houses stand in Emilia (Berceto), the Cerreto's bend
    (Comano's part): the pass's two clusters and the Santuario with its neighbour (11 buildings,
    each buffered 12 m), its steps and their landing (half their class's width + 12 m) and the SS62
    from the pass to its last house, 144 m (3.5 + 12 m), so the pass plays as a place to stop; it
    takes in 0.011 km² of Emilia;
  - one round of bends round the 13 drivable loops the runbook's footprint critic (issue #3, step 1)
    found leaving across the border and coming back within 150 m of it, all farm tracks: each loop's
    stretch beyond the simplified border, buffered by half its class's width + 12 m, and the pocket
    between it and the border filled, so the tracks drive whole, as the coast's ([Adding a
    part](#adding-a-part)). The loops these bends cross and the longer ones (the SP39's past
    Brattello, the SP108's at Cirone, tracks up to 809 m out) stay cut, known limits at the edge.

  The mask plays 130.38 km², 0.13 km² of them Emilia's. Its south edge, y 26000, is a seam with
  Pontremoli's part for x −24700…−13500 and with Bagnone's for x −13500…−10476; x −28800…−24700
  along y 26000 and the west edge, x −28800 for y 26000…28133.5, are outline, where #26 is to
  join. Of its 130.38 km², Pontremoli holds 127.46, Filattiera 2.79, Corniglio 0.07, Borgo Val di
  Taro 0.05 and Berceto 0.01 (`pnpm coverage cisa`, on 10 m cells); 124.17 have the LiDAR of lot
  004, 1.77 that of lot 013, 0.36 the 2021 surface model and 4.04 the 10 m DTM, and no sheet of
  the CTR 1:2000 of 2019 maps it (the terrain's sources by 10 m cell, 2026-12-10).

- **The play area** is the union of the region's parts, each its mask or else its rectangles.
  `play-area.ts` works out its outline (`OUTLINE`, written into the global file as `outline`): every
  piece edge is cut where another piece's edge crosses or ends on it, a cut piece is outline where
  the union holds the point just left of its middle and not the point just right, and the pieces,
  rounded to 0.1 m, chain into rings (outer counter-clockwise, holes clockwise, collinear runs
  merged, each from its lowest (y, x) vertex). A chain turns as far left as it can, so no ring
  crosses itself, and is cut at every vertex it passes twice, so two outer rings touching at a
  corner, or a hole touching the outer ring or another hole, stay separate rings. Lunigiana's
  outline is one ring of 1,377 vertices (891 with the
  coast's and Pontremoli's parts, 1,246 with the Cisa's and Pontremoli's, 893 with the coast's part
  alone, 760 with Pontremoli's alone, 746 before both, 565 before Comano's, 443 before Bagnone's,
  233 before Sarzana's, 59 before Aulla's) from (−15000, −15000), the coast's south-west corner, its
  seams inside it: lucido's with Fivizzano (y 3900 for x −2900…4900, x 4900 for y −900…3900) and
  with Fosdinovo (x −2900 for y −5324.9…3900), Fosdinovo's with Fivizzano (y 3900 for x
  −5300…−2900), with Aulla (y 3900 for x −11500…−5300), with Sarzana (x −11500 for y −6100…3900) and
  with the coast (y −6100 for x −11500…−4600), Aulla's with Fivizzano (x −5300 for y 3900…13000),
  with Sarzana (y 3900 for x −21568.6…−11500), with Bagnone (y 13000 for x −13500…−5300) and with
  Pontremoli (x −13500 for y 11900…13000 and y 11900 for x −22056.2…−13500), the Cisa's with
  Pontremoli (y 26000 for x −24700…−13500) and with Bagnone (y 26000 for x −13500…−10476),
  Fivizzano's with Bagnone (y 13000 for x −5300…−4500) and with Comano (y 13000 for x −4500…8939.6),
  Sarzana's with the coast (y −8500 for x −15000…−11500, x −11500 for y −8500…−6100), and Bagnone's
  with Comano (x −4500 for y 13000…22007.1) and with Pontremoli (x −13500 for y 13000…26000); south
  of y −5324.9 lucido's west side is outline, along Carrara's cut, and so are Fosdinovo's south side
  east of x −4600 (to x −4000) and Sarzana's south side west of x −15000 (from (−16893.4, −8500),
  where Sarzana's mask meets it east of Lerici), with the coast's own edges (the `coast` entry
  above). Pontremoli's west side (x −24700) is outline too, where #26 is to join, and so are the
  Cisa's south side west of x −24700 (y 26000 for x −28800…−24700) and west side (x −28800 for y
  26000…28133.5), also where #26 is to join, and Pontremoli's south side west of x −22056.2 (y
  11900), facing Liguria; the regional border's 5 m line from (−10476, 26000) to (−4500, 22007.1),
  Bagnone's, and to (−28800, 28133.5), the Cisa's, is outline, Emilia beyond it terrain only.
  Comano's border, from (−4500, 22007.1) to (8939.6, 13000), is outline, Emilia beyond it
  terrain only. Cesena's is its square, south, east, north, west. Only + − × ÷ and square roots go
  into it, so every architecture builds the same.
- **The built terrain** is the box round every part's rectangles, `BOUNDS` (`REGION.bounds`, written
  as `bounds`): the heightmap's extent. On Cesena it is the play area; on Lunigiana it is x
  −28800…10600 by y −15000…35000 (39.4 × 50.0 km, 546 tiles), and the play area leaves out La
  Spezia's, Lerici's and Follo's ground and the Gulf of La Spezia past Sarzana's mask and the
  coast's (Lerici's land west of x −15000 and the sea off it), Liguria's corner west of Aulla's
  mask, Carrara's town and Marina di Carrara's grid past the 1 km line and the sea off Carrara past
  the Parmignola's perpendicular, the land and the sea east of the coast's mask and south of
  Fosdinovo's and lucido's parts, the land east of lucido south of y 3900 (but Fivizzano's leg and
  its rectangle by Pieve San Lorenzo), Carrara's corner south of Fosdinovo's mask, the strips past x
  10100 (but Magliano's rectangle) and Emilia's corner, and Emilia beyond the ridge of Bagnone's,
  Comano's and the Cisa's parts; 177 of the tiles hold none of it and are unlisted, in three
  notches: 67 in the west (i −15…−14 for j −8…12, i −13…−9 for j −8…−6 and i −13 for j −5…4, west of
  the coast's, Sarzana's, Aulla's and Pontremoli's parts), an L south and east of lucido and the
  coast's part (i −2…5 for j −8…−5 with i 3…5 for j −4…0), and an L east and north of the Cisa's and
  Comano's, i −4…5 for j 13…17, i 5 for j 7…11 and row j 12 for i −2…5 ([Map files](#map-files)).
  With the coast's and Pontremoli's parts the box was x −24700…10600 by y −15000…26000 (35.3 × 41.0
  km, 399 tiles, 314 listed, 85 unlisted), and with the Cisa's and Pontremoli's x −28800…10600 by y
  −8500…35000 (39.4 × 43.5 km, 483 tiles, 348 listed, 135 unlisted); before the Cisa's part the land
  north of y 26000 (Pontremoli's and Bagnone's north sides) was outside the play area. With the
  coast's part alone the box was x −23100…10600 by y −15000…26000 (33.7 × 41.0 km, 378 tiles, 276
  listed, 102 unlisted in four notches), and with Pontremoli's alone x −24700…10600 by y −8500…26000
  (35.3 × 34.5 km, 342 tiles, 293 listed, 49 unlisted); before both it was x −23100…10600 by y
  −8500…26000 (33.7 × 34.5 km, 324 tiles, 255 listed, 69 unlisted in three notches: i −5…5 for j −5
  with i 3…5 for j −4…0, a notch of 30 tiles west of Bagnone's part, i −12…−8 for j 7…12, which
  Pontremoli's rectangle fills, and the L by Comano's), and the land north of y 13000 west of x
  −13500 was outside the play area; before Comano's part the third notch was i −2…5 for j 7…12 (104
  unlisted, 220 listed); before Bagnone's part it was x −23100…10600 by y −8500…13000 (21.5 km, 216
  tiles, 26 unlisted), its box's top at y 13000 and its two notches the first two; before Sarzana's
  part it was x −22100…10600 by y −6100…13000 (198 tiles, 45 unlisted), and its notch west of
  Fosdinovo's part, i −12…−7 for j −4…0, is Sarzana's now; before Aulla's part it was x −11500…10600
  (132 tiles, 30 unlisted), and its north-west notch, x −11500…−5300 north of y 3900, is Aulla's
  now.
- **Lines** (roads, water, rail, barriers and the CTR's tracks) are clipped to the play area
  (`clipToPlay`): each segment is cut where it crosses the outline and each stretch kept by its
  middle. Original vertices keep their OSM ids and cut points have none, which is how the
  road-exit caps, the graph's exits and the rail's terminals find where a line leaves; a water
  piece also keeps how far along its way it starts (`clipPieces`, `WaterF.from`), which its bank
  trees count from. On a
  vertical or horizontal edge the cut is Liang–Barsky's to the bit (t = (X − a.x) / dx). A cut on
  the same 0.1 m point (the grid the map is written on) as the vertex beside it takes that vertex's
  place, the vertex's id dropped from that line (the cut keeps none, which is how those stages find
  where it leaves; no such vertex is a junction today), and a piece left on one point is
  dropped, so no piece ships a segment of no length: Fosdinovo's west edge, an outline edge until
  Sarzana's part made it a seam, passed 4.6 cm from node 14103781003 of driveway 1550647991, which
  repeated (−11500, −3933.8), a road-graph edge of 0 m that broke the traffic graph's and the
  rail's checks, and the L test region's road 1002673816
  repeated (0, 1912.5) at its notch's side; their road-exit caps moved 0.90 and 0.77 m, and Cesena's
  map is unchanged. A stretch
  shorter than 10 µm between two crossings is a corner passed, too short for its middle to tell:
  past a convex corner it is left out, as Liang–Barsky takes the later of two entries, and past a
  reflex one (both stretches beside it in play) it is kept, so a road round an L's inner corner is
  not cut in two. The roads, water and rail are also cut to what lies beyond the outline in the
  box (`clipBeyond`), for the trees there to keep off ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts)), and the water for the catchments
  to burn, so a river the outline cuts drains on down it ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)); the map never carries
  those.
- **Rings** (OSM and UCS areas, the surveys' road surfaces and mapped areas, the CTR's rail
  polygons) are clipped to the built terrain's box with Sutherland–Hodgman, which only a convex
  window clips right. **Buildings** are clipped to it too, then kept only where the centre of the
  clipped outline (its vertices' mean) is in the play area: a house an outline edge inside the box
  cuts (an L's notch, a mask) stands whole or not at all, while one across the box's edge is clipped
  to it and kept by the centre of what is left (25 of Lunigiana's 77,427 and 66 of Cesena's 9,688
  end on its edge, 2026-11-21; 33 of Lunigiana's 24,331 with Fosdinovo's part). So are the level
  crossings and platforms (`heldInPlay`), which belong to the rail and roads the outline cuts.
- **Points**: POIs, OSM place nodes, the player's spawn (1.3 m from the outline) and the parked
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
  road, the SR445 della Garfagnana through Gragnola and Codiponte (OSM `primary`, 12 pieces on
  lucido); its SP10 and SP59 are OSM `tertiary`. Fivizzano adds the SS63 del Valico del Cerreto from
  Soliera through Fivizzano to Passo del Romito and the y 13000 edge (`primary`, 70 pieces), the
  SR445 on through Casola and Pieve San Lorenzo (72 pieces in all, 6 of them `secondary`) and the
  secondary SP52 di Magliano and SP67. Fosdinovo adds the SP72 from Caniparola up through Fosdinovo
  and over Foce del Cucco toward Aulla (`primary`, 43 pieces, 17.7 km), the SP73 from Fosdinovo
  down to Castelpoggio and out toward Gragnana (14 `primary` pieces, then 7 `secondary`), the SP57
  by Ponzanello (14, `secondary`) and the SP9 west from Foce del Cucco (11, `secondary`). Aulla adds
  the first motorway, the A15 della Cisa, two oneway carriageways down the Magra (`motorway`, 64
  pieces and 21.0 km in all, 28 of the pieces bridges and 4 tunnels, the Galleria Calcinara's and
  the Galleria Barbarasco's twin bores) with the Aulla junction's ramps, the SS62 della Cisa up the
  Magra through Aulla, Terrarossa and Barbarasco (59 pieces), the SS 665 Massese up the Taverone
  through Licciana Nardi (51) and the SS63 on from Soliera to Aulla (137 pieces in all):
  Lunigiana holds 221 motorway, 741 primary and 349 secondary pieces (2026-11-21; 64, 401 and 86
  with Aulla's part, 193 primary and 55 secondary before it). A highway way tagged `area=yes` is a
  square, not a road (a pedestrian square becomes a `paved` area). A highway way tagged
  `railway=platform` is a platform OSM drew as a line (Pieve San Lorenzo's two footways along its
  edge, ways 1442184593 and 1442184594), not a path beside the track: it is skipped, and the
  platforms come from the CTR's outlines or OSM's platform areas ([section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)). Other highway values are skipped. The ways
  keep `oneway`, `bridge`, `tunnel`, `layer`, `maxheight` and private access, and a tunnel through a
  house (`tunnel=building_passage`) is a `passage` too, which the game draws on under the house with
  no bore or portal (140 on Lunigiana, 2026-11-21, 67 with Aulla's part and 30 with Fosdinovo's; 22
  on Cesena). A motorway, a `motorway_link` and a roundabout are oneway unless tagged otherwise, as
  OSM implies (they are drawn in their direction of travel): a one-lane roundabout untagged was a
  two-way road 3.5 m wide. A `motorway_link` or `trunk_link` is a `ramp`: primary by class, but a
  motor road (`isMotorRoad` in `kinds.ts`) with its motorway or trunk road, where nobody walks or
  parks and no Ape drives.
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
    stations. It takes the street name most stations share (the survey's upper-case toponym when it
    begins VIA, VIALE, PIAZZA, PIAZZALE, PIAZZETTA, VICOLO, LARGO or SALITA, cased like
    "Via Castel dell'Aquila", "Via XX Settembre", "Via Sant'Antonio", "Via del Prà" and
    "Via G.B. Natali": an article lower-case, elided or not, both sides of any other apostrophe
    title-cased, a final vowel and apostrophe the vowel with a grave accent, as the surveys' ASCII
    writes it, and dotted initials upper-case) when the same holds for its stations inside the area
    the surveys map, so a road that runs on into the unmapped mountains keeps the name of its
    village stretch (Via di Ugliancaldo). OSM names stay, and so do specific OSM surfaces
    (cobblestone, gravel). Roads no survey covers keep their class width (tertiary to steps: 6.5, 5,
    4.5, 3.5, 3, 1.5 and 2 m) or their `lanes` width: 6 of the SR445's 12 pieces on lucido, 7 m. On
    lucido the 2009 sheets' 88 road surfaces give 30 roads their width, 4 of them their surface too,
    and none a name (the "Strada comunale per Campo Cecina" 6.5 → 5.6 m, tracks 3 m → 3.2–9.4 m),
    and where a road widens its profile's bench moves the terrain: 11,683 of 4,879,451 nodes, up to
    16.1 m and 1.33 m RMS, on the Carrara side (x −2268…1316, y −6100…−4252; measured when the
    2009 sheets came in, while each road chain was cored at its widest piece's width: [section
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
  6.2 m down into the gorge and 1.8 m back up; leaving them and 1109597178 out raises 496 nodes, by
  up to 6.4 m, in x −12240…60, and the headrace 1109597179 now starts at its own ground, not 6.4 m
  under it. Each water way has a water width, a gravel-bed half-width and a depth, measured on the
  2010 orthophoto (`waterSize` in `water-sizes.ts`, which holds the thresholds below):

  | Water | Width | Bed half-width | Depth |
  |---|---|---|---|
  | Torrente Aulella, ways averaging under 288 m of ground (`AULELLA_VALLEY_BELOW`), from its mouth in the Magra at Aulla up to Casola (x −13221…3402): a 25–35 m gravel bed at Gragnola, a wooded 10 m channel at Codiponte, and from Fivizzano's west edge to x −8164, where the OSM river polygon draws its bed, 8–21 m of water (median 11) in a 15–45 m bed (median 30); Torrente Bardine, ways averaging under 85 m (`BARDINE_VALLEY_BELOW`), from the Fosso del Lombardello's mouth by Bardine to Fosdinovo's north edge (x −9482…−10572): an 18–47 m gravel bed, median 27 m, its water 4–18 m, median 10 | 12 m | 13 m | 2.5 m |
  | Fiume Magra below 281 m of mean ground (`MAGRA_WOODED_ABOVE`, issue #25; its whole course on the map before the Cisa's part, issue #19): 18–37 m of water (median 25) on both flights from Barbarasco to below the Aulella's mouth, in a gravel bed of 29–282 m that the OSM river polygon draws and carves, so its line takes the water alone; Fiume Vara, its whole course on the map (issue #20): 12–139 m across its channels (median 34) on the NC5's watercourses at 17 sections from the play area's north edge to Fornola, in a gravel bed of 100–290 m that its OSM river polygon draws and carves all its course | 25 m | 13.5 m | 2.5 m |
  | Torrente Lucido, river part (Monzone to Gragnola) | 14 m | 11 m | 2.5 m |
  | Torrente Bagnone from the Torrente Redivalle's mouth to the Magra (ways averaging under 288 m, `BAGNONE_VALLEY_BELOW`, issue #22): a 13–26 m gravel bed on the 2010 orthophoto (median 17, 9 sections), 19 m on the LiDAR floor 1 m over its thalweg (median, 40 stations), round 2–4 m of water (median 3) | 4 m | 9 m | 2.5 m |
  | Torrente Rosaro, river part (Fivizzano to its mouth in the Aulella at Soliera): a 10–28 m gravel bed, median 13–15 m, its water 2–8 m; Torrente Bardine from the Bardinello's mouth to the Lombardello's (ways averaging 85–145 m, `BARDINE_BED_BELOW`, x −5366…−9482) and Torrente Bardinello below the Pesciola's mouth (under 154 m, `BARDINELLO_BED_BELOW`): a 6–32 m gravel bed, median 15 m, its water 2.5–12 m, median 5, upper quartile 7; Torrente Taverone, from the Magra up to where 32 km of watercourse drain into it (`TAVERONE_BED_NETWORK`, issue #19; up the Comano part's 21–30 km² reach and above it to 15.7 km² below the Torrente Luscignano's mouth at Comano, x 1476, and to 7.0 km² below the Canale Ferneda's on its north branch, issue #23): a 6–55 m gravel bed, median 17 m, its water 4–10 m, median 5, and on the 2023 orthophoto 12–25 m of gravel (median 22, 4 of 6 sections open) below 450 m and 7–25 m (median 14, 5 of 6) above it; its top 1.5 km, a wooded 6–11 m rocky bed above (−12205, 7165), is of its one way 700556145 and takes its class; and in Pontremoli's part (issue #24) the Torrente Gordana from its mouth in the Magra to its loop west of Pontremoli (ways averaging under 276.6 m, `GORDANA_BED_BELOW`): an open gravel bed of 5.5–26 m on the 2010 orthophoto (median 13, 18 of 20 sections), the Torrente Verde below 308 m of mean ground (`VERDE_WIDE_ABOVE`, issue #25; its whole course on the map before the Cisa's part: 13 ways, 788545653 to 788545685 at the part's north edge): 1.8–47 m beside one of 80 m (median 13, 19 of 21 sections), and the Torrente Caprio at its mouth, in its river polygon (ways under 188.6 m, `CAPRIO_MOUTH_BELOW`, 791685028 and 791685039): 15 and 21 m (2 of 3 sections); and, in the Cisa's part (issue #25), the Torrente Magriola from 274 up to 385 m (`MAGRIOLA_OWN_BED_ABOVE`, `MAGRIOLA_BED_BELOW`), the gravel bed below its tributary at (−19494, 28381): 15–25 m (median 20) at 9 of 17 sections, the others hidden, round 3–6 m of water (median 4), but 5–17 m (median 12) at 8 of 19 more, an independent re-measure's: the bed varies along the reach, so it takes the 7 m half-width between the two medians | 7 m | 7 m | 2.5 m |
  | Torrente Verde from 308 up to 1,003 m of mean ground (`VERDE_WIDE_ABOVE`, `VERDE_HEAD_ABOVE`, issue #25), through Guinadi's and Grondola's valley down to the seam: a boulder bed of 8–60 m (median 20, 22 sections read on the 2010 orthophoto at 4 px a metre, 2 more hidden) round 2–8 m of water (median 4.5), wider than its 13 m median at Pontremoli, so a bed half-width of 10 m | 7 m | 10 m | 2.5 m |
  | Torrente Osca below 110 m (`OSCA_FAN_BELOW`) and Torrente Penolo below 93 m (`PENOLO_FAN_BELOW`), on their open fans to the Magra (issue #19): 8–47 m of gravel (median 28–32) round little water, the Osca's 2.5–4.5 m, the Penolo's dry on both flights but at the head of its fan, where the 2010 one shows a 12 m pool and a 7–14 m channel at (−15329, 8657) and (−15226, 8552): a named stream's water in the valley bed's gravel (`fan`); Torrente Amola, ways averaging 22–77 m (`AMOLA_CHANNEL_BELOW`, `AMOLA_FAN_BELOW`), across the plain from the foot of its hills (issue #20): a riverbed of 15–30 m on the NC5 (median 20) round a 5.8–24 m channel (median 8), 18–25 m of bright gravel on the 1978 flight | 4 m | 13 m | 1.5 m |
  | Torrente Lucido (Vinca branch) and Torrente Caldanella (from Equi), ways averaging under 500 m of ground | 8 m | 5 m | 1.5 m |
  | the wooded torrents of 9–49 km²: the Aulella's gorge above the Tassonaro's mouth (ways averaging 288–350 m, `AULELLA_GORGE_BELOW`, x 3402…4099), the Rosaro's streams above Fivizzano and up to 1,026 m of mean ground in Comano's part (`ROSARO_WOODED_BELOW`, issue #23: 6–8 m of bed, median 8, in the canopy's gaps at 3 of 7 sections and a 28 m gravel bar at a fourth, over a LiDAR floor of 15 m, median of 21 stations), the Torrente Mommio below 775 m (`MOMMIO_GORGE_BELOW`, from the Rosaro to x 6786), the Torrente Bardinello from the Canale Caldia's mouth to the Pesciola's (154–267 m, `BARDINELLO_GORGE_BELOW`, x −3655…−5402) and the Torrente Pesciola for its whole course (its 21 ways, 797860953 down to 797861233 at the Bardinello's mouth, x −6598…−5402, draining 8.9–18.0 km²); the Torrente Osca from its fan up to 261 m (`OSCA_GORGE_BELOW`), below the Canale di Borra Grande's mouth, and the Torrente Penolo up to 202 m (`PENOLO_GORGE_BELOW`), where its LiDAR floor narrows to a headwater's; the Durasca for its whole course in play (issue #20: 11.0 km² across the play area's west edge, 13.5 at the Vara), a 4.3–12.8 m channel between its banks on the NC5 (median 8) down to x −21085 and a 10.5–18 m one (median 15) below, over a LiDAR floor of 12–21 m; and, in Bagnone's part (issue #22), the Torrente Bagnone from 288 up to 870 m (`BAGNONE_WOODED_BELOW`, the Canale di Paitino's mouth, 9.6–45 km²) and the Torrente Redivalle from its open bed up to 763 m (`REDIVALLE_WOODED_BELOW`) and the Torrente Acquetta up to 648 m (`ACQUETTA_WOODED_BELOW`), where the 10 m DTM that fills the LiDAR's end shows no channel: 2–10 m of bed in the canopy's gaps over LiDAR floors 1 m over the thalweg of 11, 12 and 13 m (medians of 43, 15 and 25 stations); and, in Pontremoli's part (issue #24), the Torrente Teglia below 341.3 m (`TEGLIA_WOODED_BELOW`, 7–16 km² down to the Bacino della Rocchetta's tail: 6 of 27 sections stand in a canopy gap, showing 1.8–12.5 m of gravel, median 5.7) and the Torrente Caprio above its mouth (10–31 km², 1 of 16 sections showing 3.8 m); and, in the Cisa's part (issue #25), the Fiume Magra from its source (7–21 km²) down to 281 m of mean ground, at Previdè's bridge (22 sections at 392–696 m: 5–10 m of rocky bed, median 6, at 6, the others under canopy) and the Torrente Magriola from 611 m down to its tributary at 385 m (7.9 km² down to it: 13 sections, 6–10 m of bed, median 8, at 5) | 6 m | 4 m | 1.5 m |
  | Torrente Redivalle below the Torrente Fiumenta's mouth (ways averaging under 434 m, `REDIVALLE_OPEN_BELOW`, 7.9–16.5 km²; issue #22): an open gravel bed of 7–15 m on the 2010 orthophoto (median 10, 6 sections), 14 m on the LiDAR floor (median, 19 stations), round 1–3 m of water | 3 m | 5 m | 1.5 m |
  | Canale Lunense (issue #20): a lined channel 3.3–6.3 m between its walls on the NC5 (median 5.3, 80 sections; OSM tags its Sarzana stretches `width=8`), 4–7 m of water on the 2010 orthophoto by Albiano | 5 m | 3.5 m | 1 m |
  | other named streams, the Lucido above Vinca, the Aulella and the Mommio above their gorges, the Bardine above the Bardinello's mouth, the Bardinello above the Canale Caldia's, the Osca and the Penolo above their woods, the Amola in its hills and below 22 m, the Calcandola, and in Bagnone's part (issue #22) the Torrente Bagnone above the Canale di Paitino's mouth, the Redivalle and the Acquetta above the 10 m DTM's reach, and the Bagnone's other tributaries (the Mangiola, the Bagnolecchia and the Tanagorda), and in Comano's part (issue #23) the Torrente Taverone above its threshold: its heads, 0.1–6.3 km² (3–8 m of rocky bed, median 4, at 5 of 12 sections of the 2023 orthophoto, the rest under closed canopy), and its east branch above the Luscignano's mouth, 3.4–6.3 km² (closed canopy at 29 of 30 sections 100 m apart on the 2023 orthophoto; 3–6 m of rocky bed, median 4, at 10 of them on the 2010 one) and the Torrente Rosaro above 1,026 m, 1.4–3.4 km² (5 m at one of 5 sections) and in Pontremoli's part (issue #24) the Torrente Monia (2.6–11.5 km²: 1 of 21 sections shows a bed, on the Magra's gravel at its mouth), the Torrente Magriola's one way of 193 m at the part's north edge (on the Magra's own gravel, 3 sections), the Gordana above 276.6 m and the Teglia above 341.3 m, and in the Cisa's part (issue #25) the Torrente Verde's four heads above 1,003 m (0.2–1.5 km² under closed canopy: a 5 m gap at one of 6 sections, 3 more lying past the orthophoto's edge) and the Torrente Magriola's above 611 m (8 sections at 611–880 m: closed at 7, a 4 m gap at one) | 4 m | 3 m | 1 m |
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
  play area's outline cuts it: before Aulla's part, of the ways sized by their ground, only the
  Aulella's 172808472, cut at Fivizzano's west edge, and the Bardine's 790365369, cut at
  Fosdinovo's north edge, both in the 12 m class either way; both edges are seams now), so water is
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
  named stream's 4 m). `water.map-test.ts` asserts each pair. The Magra's wooded torrent takes the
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
  depths are the classes' own. The
  widths moved 42,306 of Lunigiana's terrain nodes lower (RMS 2.0 m, at most 26.3 m at a cliff on
  the Taverone), took 1,185
  trees off the banks and changed 2,599 land-cover cells, 4 path vertices (2.2–5.1 m lower) and 5
  buildings' bases (0.1–1.5 m lower). Other rivers would be 2.5 m deep with the stream widths.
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
  (`historic=castle` or `fort`, `building=castle` or `fortress`, `fortified` in `features.ts`) stay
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
  sheds and drive, whose house's top it buried by 1.3 m; Cesena loses its 2 roofs (124108196,
  185186329).
  - **One record**: each adapter reads its source into `Survey` (`ctr.ts`): its buildings
    (`SurveyBuilding`: id, kind, a fixed style where the code gives one, the surveyed eave
    elevation where there is one, a default height, the outer ring and its holes), its road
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
    (`ctr-rail.ts`), so OSM's platforms stand wherever those sheets do not map. On lucido alone the
    2019 and 2009 areas do not meet, and the map holds 6,388 buildings: 5,765 of the 2019 CTR, 175
    of the 2009 sheets (140 units and 35 ruins), where OSM drew the Carrara side before (they
    replace 155 of OSM's 614, OSM's church 700633221 at (−442, −4844) among them, a 2009 unit at
    (−441, −4844) in its place), and 448 of OSM. Lunigiana holds 77,427 (2026-11-21): 36,842 of
    the 2019 CTR, 1,464 of the DBT, 835 of the 2009 sheets, 33,227 of the NC5 and 5,059 of OSM; by
    their centres, 6,374 stand in lucido's part (5,754 of the CTR, 174 of the 2009 sheets and 446 of
    OSM), 10,693 in Fivizzano's (8,435 of the CTR, the DBT's 1,464 and 794 of OSM), 7,251 in
    Fosdinovo's (4,509 of the CTR, 661 of the 2009 sheets, 556 of the NC5 and 1,525 of OSM), 16,674
    in Aulla's (14,600 of the CTR, 182 of the NC5, in Liguria, and 1,892 of OSM) and 36,435 in
    Sarzana's (32,489 of the NC5, 3,544 of the CTR and 402 of OSM). With Aulla's part it held 40,822
    (33,298 of the 2019 CTR, the DBT's 1,464, 836 of the 2009 sheets, 568 of the NC5 and 4,656 of
    OSM); with Fosdinovo's 24,331 (18,702 of the 2019 CTR, the DBT's 1,464, 836 of the 2009 sheets,
    561 of the NC5 and 2,768 of OSM; 7,263 in Fosdinovo's part, 4,513 of the CTR, the NC5's 561 and
    1,528 of OSM), and 17,101 before it, when two sources' copies still stood.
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
    sections were added. Every look seeded from the id reads those bits alone: the tint
    (`hash01(-(id | 0), 7)`) and the renderer's roof shade, shutters and windows (`hash01` truncates
    a seed to int32), so the 2019 buildings look as they did, where an offset of 10⁸ would have
    flipped the tint of 4,275 of the 5,765.
  - The 2019 CTR's buildings are the `AED` volumetric units plus garages and ruins from `AGE`; the
    old schema's, its `AE_a` units plus the ruins `ML_l` draws as closed lines (code 0205; an open
    one, a wall stub, makes no footprint; a ring sharing half its area with a unit of its sheet,
    the unit's outline again, none), with no garages. Each unit is one building: a terrace
    of houses becomes one building per house, each with its own height and roof. Not buildings here:
    overhangs, canopies, tents, porticoes, loggias and semi-basements. The CTR code gives a kind
    and, for churches, towers, the station and industrial buildings, a fixed style.
  - The DBT's buildings are its units standing on the ground (`un_vol_por` 01; not those over
    porticoes 03, underpasses 04 or covered passages 09, open at ground level, nor the
    semi-basements 08, under it), with the CTR code their building's state, type and use or their
    minor building's type gives (`kindOf` in `dbt.ts`, the first rule that holds): under
    construction 0204, disused or ruined 0205, a bell tower, tower or gate 0217 (a bell tower is a
    tower though its use is worship), a baptistery, church, chapel or other place of worship 0203, a
    passenger station or halt 0211, a transformer station 0212, a shed, an industrial building or a
    rail depot 0202, a rural building 0216, a garage 0244, the other minor buildings sheds 0207 and
    the rest houses 0201; loggias and pressurised tents are no buildings. The greenhouses, silos and
    transformer cabins of `020201_mn_ind`, which no unit holds, are buildings too.
  - Height: the surveyed eave elevation (the 2019 CTR's `Qt_grmax`, the old schema's `Quota_gr`, the
    DBT's `un_vol_qe`, an artefact's top `mn_ind_qe`) minus the lowest ground under the footprint
    (see `z0` below), when that comes to 1.5–45 m. Otherwise the DBT's own height of the unit over
    its foot (`un_vol_av`) where that is 1.5–45 m, else a default by kind (house 6 m, shed 2.5 m,
    garage 2.6 m, ruin 2.5 m...), as for the 2019 CTR's garages and ruins and the old schema's
    ruins, which carry no elevations. The surveys' ground elevations are not used: the 2019 CTR's
    disagrees with the LiDAR on a quarter of the units, and the LiDAR decides where the walls start.
  - A surveyed building inside an OSM footprint takes that building's name, and its style when the
    survey only says "building" (the bell tower of San Prospero is an OSM tower) and surveyed no
    fixed-style unit inside the same footprint: where the CTR maps the church itself, the other
    units in an OSM church outline are the houses around it (Tenerano, Vinca, Viano).
  - OSM buildings (outside the surveys' areas and off their buildings: 448 of lucido alone's
    6,388, mountain huts and quarry sheds among them; no `building=no` or `building=roof`): height
    is the `height` tag clamped to 2.5–22 m, otherwise 6 m (ruins 2.5 m). Style comes from the tags:
    `ruin`, `church`, `tower`, `station`, `industrial`.
  - Generic buildings are `stone` inside the historic cores (`STONE_CORES` in `stone-cores.ts`,
    moved out of `features.ts` as it passed 700 lines; discs traced on the 2010 orthophoto: the
    dense blocks around the church or castle) and `plaster` elsewhere. The cores are Monzone Alto,
    Aiola, the Castellaccio, Gragnola's borgo by the Lucido and the Castello dell'Aquila, Equi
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
    (55 and 65 m to 70 and 75 m), so that each borgo carries its hamlet's one style (below).
    Fosdinovo's 29, traced as Fivizzano's (Castelpoggio's on the 2023 orthophoto and checked on
    2009's, as the 2010 flight has no image there): Fosdinovo's borgo in five discs, from Piazza
    Cairoli up to the Castello Malaspina on its crag and the houses at its gate (OSM's castle,
    relation 16127043, is 13 CTR house units and 3 towers there, which the disc makes stone),
    Ponzanello's in three (its castle, a ruined ring in the woods with no building, gets none),
    Tendola's in three, Marciaso's ring on its knoll, Pulica's in two, Bardine's old houses north of
    its node (its outline's 45 m grown to 65 m to carry the hamlet, 11 newer houses along the road
    with it), Bardine di San Terenzo's borgo on both sides of Via Verdi, San Terenzo Monti's in
    four, Ceserano's in five (the western borgo round San Bartolommeo, the old houses above the road
    and the eastern borgo's three), Gignago's along Via Gignago and Castelpoggio's in three. Aulla's
    37, traced as Fivizzano's (on the 2010 flight's crops, checked on 2023's): Aulla's borgo inside
    Via Nazionale's bend, the blocks on Via Apua and the houses above the Aulella in three (the
    regular radial blocks of the rebuilt town between Via Don Minzoni and Via Pisacane, the
    courtyard school by San Caprasio and the buildings that replaced older ones by 2023 are plaster,
    and two houses on Via Mastro Andrea, in a terrace block the school's plaster outvotes, get no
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
    carries its hamlet's style (71 of Ponzano's 135 buildings, 73 of Falcinello's 136); Vezzano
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
    on its slope (129 buildings) and Torsana's (45) in one disc each, and Sassalbo's dense borgo in
    five discs, a cluster of 407 buildings that keeps its core split. 644 buildings turn stone
    (`pnpm map-diff`, 2026-12-08).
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
    block: the pipeline gives a style to each group of up to 200 buildings within 25 m of each
    other, and each terrace block within 6 m takes its majority, so Ameglia's ring (86 stone
    houses against the 101 plaster ones its lanes join it to) and Ortonovo's (44 against 49)
    came out plaster whole (simulated over the built map's buildings). Ameglia's west disc grew
    from 55 to 75 m and Ortonovo's ring from 45 to 60 m, the least that flips each block, and
    189 and 93 buildings turn stone with them. 644 buildings turn stone in all, 127 in
    Montemarcello, 189 in Ameglia, 117 in Castelnuovo Magra, 93 in Ortonovo, 37 in Nicola and 81
    in Fontia, and no plaster stands in a disc (`pnpm map-diff`, 2026-12-09). Pontremoli's 41 (issue #24), traced as Fivizzano's (on the 2010
    flight's crops at 4-6 px a metre, checked on 2023's): the old town in six discs between the
    Magra and the Verde, along Via Garibaldi, Via del Piagnaro, the Duomo and Piazza della
    Repubblica down to Via Cavour, the Castello del Piagnaro's courtyard buildings and the
    statue-stele museum in a seventh, and the east bank's terrace chain from the Magra's bridge to
    the station in nine; Villafranca's borgo along Via Borgo and the SS62 in four, each disc grown
    25 m past its outline's so that the 169-building hamlet it stands in carries stone (the outline
    holds 64 of the cluster's 169 buildings and the discs 95, over half); Filattiera's hill borgo,
    200 m east of its OSM node, in four; Mulazzo's ridge borgo and the lane down Via Costigliolo in
    nine; Montereggio's street in four; and Filetto's round Piazza Immacolata in three, whose east
    side lies past the x -13500 seam, in Bagnone's part. 1,198 buildings turn stone, in Pontremoli
    (505), Mulazzo (187), Filattiera (157), Villafranca and its hamlets Ca' Rapetti and La Vigna
    (169), Montereggio (82), Filetto (65) and Borgo (33), counted on the build against the one
    before the discs. Of the issue's Castevoli and Groppoli, Borgo's disc stands for the one and
    none for the other. Castevoli's OSM node stands in closed woods, 300 m from the nearest house,
    so its old core is the castle borgo at Borgo (the castello di Borgo, OSM node 1466763310, 15 m
    from Borgo's place node 1003621996): one 35 m disc holds 24 of the outline's 25 buildings and
    turns the cluster's 33 stone. Groppoli's old nucleus, two terrace rows and the blocks round
    their courtyard (8 houses), gets none: the smallest disc that holds it alone, 30 m, turns none
    stone, as the 64-building roadside cluster it stands in takes its plaster majority, and it takes
    80 m of disc to turn the cluster stone, 59 newer houses with it. The Cisa's 21 (issue #25),
    traced as Pontremoli's (an outline on the 2010 orthophoto's crops at 2–4 px a metre with the
    built buildings over it, each disc the smallest, to 5 m, holding its slice of the outline's
    generic buildings, cut along the outline's long axis to at most 80 m a disc; the buildings are
    the CTR 1:10 000's of 2010 and OSM's; none of the seven clusters reaches 200 buildings, so the
    hamlet rule below applies to each): Montelungo Terme's old core between the SS62's hairpins in
    one disc (the cluster's 21 buildings, 19 held, turn stone); Groppodalosio's upper block in two
    discs (40 buildings, 23 held) and its lower row in two (15 buildings, 8 held, a one-building
    margin over the majority); Cavezzana d'Antena's nucleus in one (6 of 6); Guinadi San Rocco's
    in four (a cluster of 83: the three discs on its traced outline hold 39, 3 short of the 42 the
    majority needs, and the disc on the interlocked block west of the stream, 5 buildings, makes
    it 44; a disc on the newer west-end scatter, 12 houses, was dropped, as Pontremoli's part
    refused such growth at Groppoli); Grondola's in four (59 buildings, 47 held); Cervara's in four
    (145, 110 held); and Bratto's in three (clusters of 40, 25 held, 3 and 2). OSM's place nodes
    name Montelungo Terme and Guinadi San Rocco for the issue's Montelungo and Guinadi, and
    Montelungo inferiore, Gravagna and Vallingasco's scattered hamlets get no disc: their houses lie
    over meadows with no dense block of blank-walled stone. The newer houses along the main
    roads (Molina di Equi, Pian del Molino, the SR445 in Gragnola) are plaster.
  - Plaster and stone buildings within 25 m of each other form a hamlet; a hamlet of up to 200
    buildings takes its majority style, so it never splits at a core radius. Bigger clusters
    (Gragnola, Codiponte, Mezzana, Equi Terme) keep the core split, but each terrace block
    (buildings within 6 m) takes its own majority style. `tint` 0–3 comes from a hash of the id: of
    a survey's, its low 32 bits (above); of an OSM id, its last 9 digits.
- **Areas**: landuse, leisure, amenity, railway platform, historic ruins, grassland and wood
  polygons, mapped to `AREA_KINDS`, plus pedestrian squares as `paved`; the sea, the beaches, the
  piers' and the breakwaters' come from the shore's own rules (below). OSM's platforms only stand
  where the 2019 CTR's sheets map no ground; elsewhere the CTR's replace them
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)): all three of OSM's here.
  An orchard of olive trees (`landuse=orchard` with `trees=olive_trees`) is an `olive` grove, and
  on Lunigiana one with no `trees` tag too, where its outer ring's mean ground lies below 600 m
  (`UNTYPED_OLIVES_BELOW`; higher up a chestnut grove is likelier): its 9 such orchards lie at
  225–546 m, and on the 2023 orthophoto 6 are olive groves, 2 olives with vines and 1 a young fruit
  or nut orchard (2026-11-07). Cesena's 62 untyped orchards are Romagna's fruit, so its build passes
  no ground and they stay no area; an orchard of other trees is no area either.
  Mountain covers: `landuse=quarry` is `quarry`, `natural=bare_rock`/`rock` is `rock`,
  `natural=scree` is `scree` (mostly ravaneti, the quarries' marble waste), `natural=scrub`/`heath`
  is `scrub`, and `natural=fell`, `landuse=meadow`/`grass` are `grassland`. Water: `natural=water`
  with `water=river` (or `waterway=riverbank`) is a `river` polygon, the bed its river spreads over;
  with `water=lake`, `reservoir`, `pond` or `basin`, or no `water` tag, a `lake`, its level its
  `ele` when it has one (none does here), but water with no `water` tag that a watercourse of its
  very name runs through (a vertex inside it) is that river's polygon (`riverOf` in `features.ts`,
  issue #20): OSM's lower Calcandola (way 814811500), held as a lake at its lowest edge node, 3.1 m
  by the Magra and up to 17 m under the ground the stream through it crosses, dried the stream's
  last 568 m, 1% of the polygon wet at the mean flow, where 52% is now and 91% in a spate. Of the 95
  water polygons in Lunigiana's OSM, and those of the coast, Pontremoli and Cesena, it changes that
  one alone: Lago Fario and the Canale di Agnolo's reservoirs, which unnamed or other streams run
  through, stay lakes. Other `water` values are left out, and a `water` tag
  without `natural=water` is not water (the ruins of a reservoir by the south edge stay `ruins`).
  `natural=shingle`, a river's gravel, is `pebble` (none here). On lucido OSM draws 8 such polygons:
  7 lakes and ponds of 18 to 2,026 m² (the Bozzetti pond at Equi, the quarry ponds by Cave Crespina)
  and a river polygon by the Tassonaro's mouth, 21,386 m², which lucido's north edge cut; Lunigiana
  holds 101 lakes and ponds (2026-11-21; 63 with Aulla's part and 39 with Fosdinovo's; Lago Fario
  by Soliera, Lago Restì, the Arlia power station's forebay and the UCS's water bodies among them,
  33 in Sarzana's part and 12 beyond the play area) and 11 river polygons (7 with Aulla's part, 3
  with Fosdinovo's): that one whole, whose waterways are the Tassonaro's and its tributaries' (the
  Aulella runs 122 m west of it), the Rosaro's at Fivizzano (17,702 m²), the Taverone's by Aulla
  (0.17 km²), the Aulella's and the Bardine's above their meeting (0.46 km², x −13115…−8164, y
  3934…5155; with Fosdinovo's part, 0.32 km² of it lay in the notch north-west of its part, and no
  water of the map ran through it, so the file held it as still water at 64.4 m over ground no
  tile held), the Magra's from the box's north edge down past Sarzana (4.59 km², 72 waterways, the
  Vara's 135716629 and the Aulella's 172808472 among them), the Vara's (0.89 km²) and a stretch of
  the Magra's bed on the box's south edge (54,271 m²), the Calcandola's (0.13 km²) and OSM's lower
  Calcandola (21,903 m², above), and the Canale Lunense's two in Sarzana (3,016 and 522 m²);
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
  where they overlap). They turn 5.58 km² of meadow, 1.27 km² of forest, 0.11 km² of farmland and
  0.10 km² of grassland into olive groves (7.09 km² in all, 0.005 km² of OSM's scrub among it), and
  1.12 km² of meadow, 0.20 km² of farmland and 0.13 km² of forest into vineyards (1.50 km²,
  0.012 km² before), on Lunigiana before Fosdinovo's part. The
  paving between a house and a road keeps to meadow and residential grass, as on the fields: 0.003
  km² of it is olive grove now. The woods come cut on a 500 m grid
  on the local origin, each piece 4 m past its square so the maps paint no seam (`piecesOf` in
  `ucs.ts`): an area lies whole in every tile its outer ring's box comes within the halo of, and one
  wood across the valley, 10,254 vertices, lay in 19; whole, they took the tiles' areas from 0.69 to
  8.0 MB before gzip and the largest tile to 0.64 MB, cut 5.2 MB and 0.56 MB, with the same land
  cover to 5 cells and the same trees. With the woods the raster turns 2.26 km² of meadow into woods
  and 1.06 km² of OSM's forest into conifer and mixed; 94 buildings now stand in a UCS wood (90 on
  ground that was meadow, most of them sheds and huts on a hamlet's edge or in the chestnut woods),
  and 44 of them, 30 sheds and 14 houses, are no longer farms. The surveys' asphalt road surfaces
  are added as `paved` areas: squares, lay-bys and station forecourts (578 of lucido's 581 `paved`
  areas, 30 of them the 2009 sheets').
- **The sea and the shore** (issue #13; `coast.ts`, `shore.ts`): the sea from OSM's coastline, the
  beaches by their material, the piers and the breakwaters. No extract of Lunigiana or Cesena holds
  a coastline or a beach way (Fosdinovo's one `natural=beach` is a node), so their maps are as
  before to the byte; the retired coast test region holds them all ([Test regions](#test-regions)).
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
    grass through on a tile line inside a pixel, a seam across the sea (6,573 px of the coast's
    overview, along its row 2048 and columns 1365 and 2730). On the retired coast test region 7 sea areas, 1,146
    vertices, cover 11.1165 km² of its 9 tiles (the 3 northern ones all land), closed in 9.2 ms;
    tile −7_−7 holds 2, the corner east of Punta Bianca's tip (0.015 km²) one of them. A raised
    area wholly in the sea (a breakwater off the beach, which the coastline leaves out) is cut out
    of it as a hole (`holedSea`), dry rock with no sea painted, carved, drawn or swum over it: the
    reef at (−10106, −12503), 1,050 m². A water body of the land cover that overlaps the sea is
    dropped, as one OSM draws is (none on the retired coast test region).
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
    on; its fill (106) and river courses (301, 302) are none. On
    the retired coast test region OSM's 72 beaches are 69 sand, 2 pebble and 1 rock, Spiagge adds 33 of its 39
    polygons (26 rocky shore, 16,076 m²; 4 pebble, 7,030 m²; 3 sand, 201,389 m²), and the map
    holds 72 sand, 6 pebble and 51 rock areas (20 of them the breakwaters).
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
    level (it took the finished grid, 0.2–0.4 m under it, at 1382979298, 1382979299 and
    1382979302). The two pieces share the cut, a vertex `pier:<way>:<x>,<y>`, so the road
    graph joins them there and keeps the deck's end where it is ([section
    11](#11-road-graph-graphts)): left with no id, the cut read as one of the outline's, and the
    deck's end came off the path it leaves, 8 m back. Kept whole, the lowering of the ground under
    the decks dug 388 nodes up to 2.1 m deep under three piers OSM draws over dry ground (the 347 m
    boardwalk 1382979300, and 1382979301 and 1382979302 round a basin the map holds no water in) and
    sank a building's base to −0.3 m. A closed pier (`area=yes`) is a `paved` area raised to 1 m. On
    the retired coast test region 16 open piers, 17 pieces where the region's edge cuts them, make 21 roads, 14 decks
    and 7 paths at grade: the estuary marinas' decks stand 1.0–1.3 m over water at 0–0.3 m, the sea
    marina's at 1.0 m, and the 4 jetties off the beach at Bocca di Magra rise from their beach end
    to 1 m; the closed one is 685310267 by Punta Bianca, 96 m².
  - **The breakwaters**: `man_made=breakwater` and `groyne` closed ways and multipolygons as OSM
    draws them, and an open way as a ring 3.5 m wide along it (mitred at its bends, at most 2 half
    widths out), are `rock` areas raised to `BREAKWATER_TOP`, 1.5 m a.s.l., once the sea is carved
    under them ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)),
    walkable but walled for vehicles along each ring (a `breakwater` barrier, [section
    10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)): rocks too steep to drive up. On
    the retired coast test region 10 closed breakwaters, 1 multipolygon and 9 groynes (the Molo di Fiumaretta,
    681229214, among them) make 20 rock areas of 15,556 m², 19 on the land side of OSM's
    coastline, which runs round them, and the reef a hole in the sea.
  - **The fill** (`FILL`): `sand` comes after the open ground (grassland, scrub, sparse ground,
    scree) but before `rock` and every cover after it, so a beach's outline drawn over a groyne, a
    breakwater, a rocky shore, a promenade or a car park leaves them theirs: drawn over them, OSM's
    and Spiagge's beaches took 125 of the retired coast test region's groyne and breakwater cells, and 277 paved, 145
    car park and 65 residential ones. The rivers, the lakes and a river's gravel bars come after
    it, and the sea last, over every beach that reaches into it, so the shore drawn is OSM's
    coastline; a river line's gravel bank paints over no water area, the sea's included. On
    the retired coast test region 694,775 cells are sea and 16,581 sand, 25 of them under 0 m at their centre, by
    0.10 m at most (23 by the waterline, a sea node under 0 m among their four, and 2 in a
    stream's bed), and none over 3 m.
- **Barriers**: `barrier=wall`, `barrier=guard_rail` and `natural=cliff` lines, and the
  breakwaters' and groynes' outlines (`breakwater`, above), which open as a guard rail does.
  Walls and cliffs
  are opened wherever a road at grade or on a bridge comes within w/2 of them (`openBarriers` in
  `walls.ts`): OSM draws cliffs across the paths that climb through them and garden walls up to
  the centreline. A road tunnel's bore opens them in the same way only where it passes at the level
  of the ground they stand on, and over it deep they take that ground's level over its carriageway
  (`barrierWalls`, [section 10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)). A guard
  rail runs along its road, often inside its w/2 as OSM draws it (1,679 of the 2,980 points 0.25 m
  apart along Lunigiana's 11 rails, on 9 of them), so it opens only where
  a drivable road's middle min(w/2, 1.2) m reaches it: by Tendola OSM's rail along the SP72 (way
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
  and part order. OSM lies 0.68 m from the CTR at the median, 3.11 m at p90 and 5.27 m at most (way
  140780332, between Monzone and the Terma tunnel). A CTR track belongs to the OSM track nearest
  it (`OWN` in `conflate.ts`): a sample may match it only where no other chain's track lies more
  than 1 m nearer its foot (at a switch the two meet, so both match there). Aulla's track 5, which
  no 2019 sheet maps, matched the CTR's yard track 419182734 beside it, OSM's own 0.3 m off it, for
  58 m up to 5.9 m away, which dragged the whole track 5.9 m east, 8 m off its island platform; it
  now matches 12 m, its offset 1.08 m at most, and at Pieve San Lorenzo 849844680 matches 40 m of
  its 42 and 621942962 356 m of its 367 (42 and 360 before).
- **Matched runs** take the CTR's own vertices, simplified to 0.05 m. Every OSM vertex with an id
  gets one position, which the roads, the water and the stops sharing that id take too: its foot
  on the CTR track, or for a level-crossing node the point where the rail crosses its road,
  slid along the road by less than half the road segment (the build throws otherwise). A road that
  only ends on the rail (the node every road holding it has first or last) keeps ending on it, at
  the moved rail's point nearest its end, within the same half-segment bound (`slideCrossing` in
  `rail-crossings.ts`, issue #20): the driveway 1455968336 at Santo Stefano di Magra ends on the
  Pontremolese, which the CTR moves short of its last segment, and the build stopped there, where
  the rail no longer crossed it; a road through the rail that no longer crosses it still throws.

  | Level crossing | Slide along the road |
  |---|---|
  | Via Riolo (1541570328) | 0.51 m |
  | Viale 20 Settembre (1541571929) | 2.86 m |
  | Via Castel dell'Aquila, track 2 (10756127166) | 1.60 m, of a 3.26 m segment |
  | Via Castel dell'Aquila, track 1 (1541571998, on the loop) | 0.44 m |
  | Via Nuova (1541572026) | 2.63 m |
  | Equi Terme's foot crossing (10566120588) | 0.45 m |
  | the old SS445 by Gassano (2670631443, road 689527853) | 2.45 m |
  | Pieve San Lorenzo's foot crossing, on the loop (13233189406) | 0.47 m |
  | the SP72 by Rometta (1836598934, road 172808470) | 0.12 m |
  | the SP18 (771831887, road 43978589) | 3.03 m |
  | Via Filippo Turati, the SS63 into Aulla (975222706) | 1.08 m |
  | Via Guido Rossa (1541494560) | 0.69 m |
  | the SP57 Ponzanello (1541494530) | 0.03 m |
  | the track 140771695 (6558728973) | 1.10 m |

- **Unmatched runs** between two matched ones (five of the six tunnels, the 190 m north of the Terma
  tunnel the CTR leaves out, the 912 m from where the sheets stop north of Gragnola, at y 3727, to
  23D03's track by Gassano, s 12513–13425, and the 1,780 m from Gassano's 23D02 track to 23D01's by
  Rometta, s 14774–16554, which no 2019 sheet maps): OSM's vertices move by the displacement
  interpolated between the matched ends, then a smoothing spline replaces them. Resampled every 5 m,
  it keeps the run's ends and, through anchor points 5 and 10 m into the CTR tracks, their headings;
  where it bends tighter than 320 m it is solved again with those bends weighted up (30 rounds at
  most). OSM draws the curved tunnels with few vertices: a 16° bend at the Terma tunnel's north
  portal, and the Aiola tunnel straight though the CTR enters it at 26° and leaves it at 51°.
  Smoothed, the Terma tunnel is 225.0 m long (OSM 219.2 m, FLA 227.1 m) and lies inside the CTR's
  tunnel bed (`AFE` `Sede` 054) for 71% of the length the bed maps (OSM's 0%), the Aiola tunnel for
  45% (OSM's 16%); they stray up to 18 and 17 m from OSM's lines, the open track north of the Terma
  tunnel 4.2 m, and the open line north of Gragnola and west of Gassano 3.4 and 3.6 m from OSM's
  vertices (ways 261445428 and 83729761). Towards a chain end (the Galleria del Lupacino's 1,325 m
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
  Aulla turned 9° at 946219202 and 3810624666 between straights of 143–257 m, bends of 127.6 and
  128.9 m over 20 m left at a point, and the lines' sharpest 20 m bends there are now 204.0 m (line
  1) and 199.8 m (line 2). The rounding moved 6 rail pieces (140772193, 377677769, 62120871 and
  842172341/43/44), no node by more than 1.57 m; plain OSM vertices on an arc may then fall to the
  short-segment pruning below, as they carried only the drawing.
- **Bends of OSM's own vertices under 200 m are eased** (`easeBends` in `rail-smooth.ts`, after the gaps are smoothed and
  before the corners are rounded): OSM draws the Pontremolese's tunnel north of Pontremoli (ways 54568012 and 417863136, which
  no survey maps) in bends of 172.6 m at (−22093, 24411) and 190.8 m at (−22111, 24626) over 40 m chords, the lines' check
  being 200 m. Where such a bend lies among vertices no survey guides (the CTR's and those holding an id another line placed
  stay), the stretch round it, 250 m either side or up to the nearest vertex the survey holds, is replaced by `smoothGap`'s
  spline at 215 m with a fit 100 times as stiff (`fit` 10⁻²: the plain fit spread the bend to 230 m but lay 2.9 m off OSM, this
  one 0.6 m), and left as OSM drew it where the spline would stray more than 1.5 m (`ROUND_OFF`): a 20° kink between 500 m
  straights stays for `roundCorners`' arc. The Pontremolese's tightest bend there is now 209.6 m (lines 1 and 2), 211.9 m
  (line 3) and 211.5 m (line 4), the Lucca–Aulla line's 212.2 m, the CTR's own, unchanged.
- **Bridges keep what they span** (`rail-spans.ts`): moving a bridge sideways by d slides each
  crossing along it by d·cot θ. A river or road that was under a bridge stays under it, and the
  bridge reaches past it as far as the cells the at-grade track beyond cannot take: a wide stream's
  protected bed (w ≥ 4 m: w/2 + 1 m), a main road's core (motorway to tertiary, whose rank beats
  the rail's, [section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts): w/2 + 2.3 m), and the
  core of any other road at grade a pass cores (unclassified to track; not a path or steps, which no
  pass cores, nor a bridge or a tunnel, which write no cell): under the deck the rail's approach core
  yields to it, so it holds its level lowered under the deck there, each plus a cell's diagonal (5.7
  m, the farthest a corner of a cell the track runs through lies off it). A bridge end that falls
  short slides along the track: on the L 9 ends, among them the Aulella bridge 261445433's north end
  by 13.9 m (OSM ended it 3.1 m inside the river, and the track beyond hung 8.2 m over the river's
  carve) and both ends of the Via Provinciale bridge 83729869 by 5.7 and 11.0 m (the tertiary under
  it left 4.5 m of track 5.1 m over its carved core); on Lunigiana 41. Main roads alone reached past,
  29 ends on Lunigiana: OSM ends the Genova–Pisa's two bridges over the Magra (111752512,
  237352920) 3.7 m past the farm track 205932342 under their west ends, whose core, 3.8 m either
  side, held the first cell of the track beyond at its level under the deck, and the track stood 3.6
  and 2.5 m over the ground there (`rail.map-test.ts`); those ends now slide 5.4 and 5.2 m west.
  The rule slid 12 ends more: lucido's 140780342's east end by 2.2 m off the track 140780582 under
  it at (−643, 498) (5 nodes there move, by up to 5.7 m, on Lunigiana and the L), the Lucca–Aulla
  line's 1501392820's ends by 4.8 and 3.2 m off the service road 1501392819 at (−3269, 4488) (35
  nodes, up to 4.8 m), and in Sarzana's part the bridges over Via Ghiarettolo (186705708, 551694340)
  and Viale Amendola (377807396, 372738047). No bridge end of Cesena's or the coast's slides.
  A bridge end the play area's outline cuts stays where it is, as a cut has no id and nothing of the
  track lies past it in play (`keepSpans`): the coast part's mask cuts the Genova–Pisa's bridge
  86258969 5.9 m from its end, where the SP2's road passes under it at (−6689, −11443), and the
  bridge spans the road up to the outline (issue #21).
- **The CTR's bridges**: where the CTR maps the ballast on a bridge (`AFE` `Sede`
  063) and OSM draws the track at grade, the piece is cut at the polygon's edges (vertices
  `afe:<way>:<n>`; a stretch under 2 m joins its neighbour) and the stretch inside is a bridge: 31
  stretches, 410.5 m with the underpasses' below, among them 41.8 m over the Fosso di Rubiana,
  which hung 12 m over the stream at grade, the whole 38.4 m of way 700698462 by Equi Terme and
  25.8 m south of Gragnola at (−1223, 2130). A stream under one runs under the bridge: only
  797861191 and 797865913 still cross at-grade track, each sharing a culvert vertex with it
  (797865758 keeps OSM's own, now on a CTR bridge). A level crossing inside such a polygon stops
  the build (none is). A bridge reaches past what it spans as OSM's do (`spanned` in
  `rail-spans.ts`): where the track crosses a wide stream or a main road under a CTR bridge, a
  square about the crossing joins the polygons, reaching the line's half width and its margin
  across it either way. The CTR's 6.7 m bridge over the Canale di Campiglia by Gassano, its stream
  crossing 1.3 m from the east end, left the track past that end 1.2 m over the stream's protected
  bed; it grows to 17.5 m. South of Gragnola the 22.0 m bridge over the Canale della Selva grows to
  25.8 m, its south end 3.7 m on.
- **Over an underpass's mouth** (`underpasses` in `rail-spans.ts`): where the track crosses a
  drivable road's tunnel within reach of one of its mouths, a square about the crossing joins the
  CTR's bridge polygons, reaching the road's core half width plus a cell's diagonal (w/2 + 2.3 m +
  5.7 m) across its centreline either way, so the track is a bridge there: at grade, the track's own
  cells (rank 2 beats a residential road's 3) and its bed held the mouth's grid nodes at the rail's
  level. Over the residential underpass 698940836 at s 6324.6 the CTR's track runs 1.8 m south of
  OSM's: OSM's had buried both its mouths 5.1–5.5 m under the bank, the CTR's only the south one,
  5.4 m, so a car drove in at the open north mouth, met the bank and was thrown about 80 m up. Its
  3.5 m CTR bridge piece, east of the road, grows to 20.7 m, and the track underpass 696231810 at s
  4777.6 (one mouth 5.0 m under) gets 19.4 m; both tunnels now open at both mouths at their floors'
  level (`map/__tests__/rail.map-test.ts`). A path's or steps' tunnel too, since the path pass
  profiles it (issue #19): its bore holds its mouths' first 5.7 m at its floor ahead of every claim
  (`mouths` in `path-pass.ts`), but its approaches yield to the rail's core, so only that hold is in
  the way: the track crossing it within a cell's diagonal of one of its mouths (an end no other piece
  of the bore goes on from) gets the square. The 9.8 m path tunnel 375205228 dips under the
  Genova–Pisa's bank east of the Magra 2.7 and 3.2 m from its two tracks, which stood 1.8 and 1.1 m
  over that hold and its drain's water (377807385) on their bed (`channel.map-test.ts`); they now
  pass over it on 17.4 m bridges. In the rest of Sarzana's part five more stretches become bridges:
  the siding 237355325, the loop 237354303 (17.4 m each) and the station track 280926461 (12.0 m)
  over Sarzana's station subway (309041252, its mouth 4.9 m from the siding), and 372738044 and
  377807403 (17.4 m) over 378221868 by Arcola (3.0 m from 372738044); and bridges grow, the CTR's
  on Vezzano Ligure's four tracks by 376349735 (5.1 m from 111646538) from 22.6 to 32.3 m, and
  the underpass bridges of the tracks by 1375600992 at Santo Stefano di Magra's yard (5.0 m from
  314462171) by 0.3–1.1 m. Cesena's Sottopasso Cervese (22868207) and Equi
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
  move 0.5–2.1 m too, 81523377, 85857553 and 169450417. On Lunigiana it moves 14 roads: the 5 with
  an offending lane, 3 that share a vertex with them and the 3 bridge ends with the road each
  shares a vertex with (table in [section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)); Cesena's build was unchanged by it
  (`47be6034e12458cf`; the part's other rules move it, [Pontremoli (issue
  #24)](#pontremoli-issue-24)). The build prints them as `offTrack`: the OSM id, how far the
  farthest vertex went and where it stood.
- **No short segments**: a vertex no other line or piece shares (OSM's other
  vertices only carried its drawing) is dropped where it lies under 2 m from a kept neighbour,
  unless that moves the line more than 0.25 m. On the 0.1 m grid a short segment's heading is
  noise: a 9.4° turn on a 0.54 m segment at (−1055.4, 917.8), ±6–7° zig-zags on 1.1 m segments at
  the Ugliancaldo tunnel's west portal. The line's sharpest vertex turn is now 5.5°, the CTR's own
  at (−1253.1, 2271.8); 3 rail segments under 2 m are left, each between two shared vertices.
- **A way's end at another's switch**: a way that leaves another at a switch node, which the other
  way's chain placed on its own CTR track first, ends at that node, not at the foot of its end on
  its own CTR track, where the two lie under 1 m apart (the residual the build allows): the CTR
  draws Pieve San Lorenzo's yard siding 621942965 from 0.9 m beside the loop's switch, and the foot
  hung a 0.9 m stub past it. Farther apart (2.0 m at the yard's east end, where the CTR draws the
  tracks parallel to the switch) the line keeps to its CTR track and joins the node.
- **The build checks** that every shared id survives and that the shipped (rounded) line keeps to
  the surveyed track on the matched at-grade and bridge samples: median 0.02 m, p90 0.04 m, at
  most 0.85 m, on Pieve San Lorenzo's yard siding 621942965, whose end the build takes to the loop's
  switch 0.9 m off its CTR track (below); on the running line at most 0.15 m, where it cuts the
  corner of the CTR's 7° kink at the Via Castel dell'Aquila crossing (its two vertices stood within
  2 m of the crossing node), and on Pieve's loop 0.27 m. It throws over 0.2, 0.5 and 1 m. It prints
  both figures per piece. It also checks the CTR's level-crossing polygons (`AGE` `0122`): each
  holds a crossing node, and no node within 10 m of one lies outside it (the six road nodes lie
  1.4–3.0 m inside). The seven lines run 10,946.0–27,795.3 m ([section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)).
- **The tracks only the CTR has** are drawn and driven by no train: an end within 1 m of another
  track, heading along it within 20°, joins it at a switch vertex both share (`ctr:<line>:<end>`;
  where the track already has a vertex there, that one: Gragnola's stub ends on one of the loop's
  own, and a second vertex beside it drew the loop at double width). Bridges come from the `AFE`
  bridge polygons (`Sede` 063); the tunnel polygons already cut the CTR's lines. A road a track
  crosses at grade shares a vertex with it: the road's own (not its end, on no other rail) within
  3 m, as Gragnola's track-1 node 0.44 m off, or a new one. Their ids are the surveys' (`surveyId`
  in `survey-ids.ts`, negative and unique across the sheets' sections, as the CTR buildings' are),
  of the local number sheet × 10⁵ + 9 × 10⁴ + 10 × record + part of their first line: numbered
  from the sheet alone, as before Aulla's part, 24C11's tracks by Aulla would share 23D11's. A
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
  Lorenzo's loops, and at Aulla's switches, into 209 running pieces; the loops hold 34 and the
  sidings 28 (before Aulla's part the line's 102 pieces, 15 and 19), Gragnola's loop cut in two at
  the stub's switch.

### 5. Heightmap (`dtm.ts`, `terrain.ts`)

The LiDAR terrain is sampled through the projection (computed exactly on a 50 m lattice, bilinear in
between). Each node of the 4 m grid over the bounds (8426 × 10251 nodes) is the mean of a 5 × 5 m
square of samples, worked out tile by tile over the listed tiles ([Pipeline](#pipeline): an L's
notch reads none). A tile's nodes (`grid` of `dtmDem` in `dtm.ts`) read each sample's projection
from the two terms of the lattice's bilinear that one lattice row shares, worked out once per row
and sample column, so the 25 samples of a node cost about one DTM read each: the same operations on
the same doubles as the sampler (`makeGrid` on it, which Cesena's GeoTIFF still uses, gives the same
bits: `dtm.test.ts`), and the grid's tile pass took 0.85 s rather than 3.6 s on lucido and 2.1 s
rather than 9.2 s on the 3x test region. The DTM read has a function of its own (`dtmHeight`), apart
from the lattice's bilinear with its anchor's offsets: through that one V8 did not inline it into
the 25 samples, and the pass took 2.0 s on lucido and 5.6 s on the 3x. The lattice's nodes lie every
50 m from 100 m south-west of the region's anchor (`anchor` in `region.ts`), and a sample's fraction
of a lattice cell is measured from there, not from the box's corner; the build's grid lookups
(`sampleGrid`, `cellTile`, the catchments' and the rail bed's) measure a point's 4 m cell from the
anchor the same way. A part that grows the box west or south so changes no bit of the terrain under
the others (`dtm.test.ts` and `terrain.test.ts`; before, 19,023 of 19,026 nodes of a synthetic DTM
differed in their last bits). Lunigiana's anchor is lucido's south-west corner (−2900, −6100), which
was its box's corner until Fivizzano grew the box 2,400 m west (Fosdinovo 6,200 m more), and
Cesena's is its box's corner, so neither map moved when the anchor came in. This grid is carved and
flattened by the next steps; profiles and water sample the untouched terrain (the "ground"). In the
play area the map's nodes run from −2.5 m (the bed of a flooded quarry's lake by the Magra, its
water at 0.5 m, at (−13928, −7904), tile −7_−4, in Sarzana's part) to 1900.1 m (Monte Alto, at
(4496, 17720), tile 2_8, in Comano's part; Monte Sillara's 1858.8 m, at (−5340, 22840), tile
−3_11, in Bagnone's part, was the top before it, and Cima Belfiore's 1856.4 m, at (9224, 12616),
tile 4_6, before that), and over the listed tiles from −16.0 m, the sea floor off Lerici at (−15248, −15000)
in the coast's tiles (2026-12-09; 293,204 listed nodes stand under −15 m, all in x −16000…−12160 by
y −15000…−12372, whole decimetres, the survey's own 15–18 m isobaths; −11.0 m, the Gulf of La
Spezia's floor at (−22856, −8500) beyond the play area, before) (2026-11-21; from 18.1 m on the Magra plain at (−11500, −5920),
tile −6_−3, in play with Aulla's part) to 2018.3 m, the Alpe di Succiso at (5244, 19000) in tile
2_9, in Emilia-Romagna beyond the play area (2026-12-10, unchanged with the Cisa's part, whose
highest ground is 1851.4 m at (−10684, 26136); 1894.9 m, the summit of Monte La Nuda at
(8588, 13284) in tile 4_6, before Comano's part, and 1856.4 m before Bagnone's, whose box took the
terrain north of y 13000 from the last row copied over to the sources'); lucido's from 147 m (the
Aulella below Gragnola) to 1799 m (the north-west ridge of Monte Grondilice). On the retired coast
test region the grid reads the sea step's 0 m over the sea ([section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)), which the carving takes down
to the sea floor ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)):
its finished nodes run from −16.0 m, the floor at its south-west corner, to 359.5 m.

### 6. River carving and catchments (`water.ts`, `water-areas.ts`, `catchment.ts`)

- The water surface is sampled every 2 m at ground − depth/2. It is made monotone downstream and
  continuous at confluences: a tributary's tail is lowered (by at most 0.25 extra slope) or ponded
  up to the level of the water it joins. The Lucido meets the Aulella below Gragnola, the Rosaro at
  Soliera. A way continuing another starts no higher than it ends and no lower than the level the
  water it joins holds its mouth at (a receiver's, the sea's, or a held way's it continues into), so
  a way held up by the water it joins backs up the way it continues too (issue #20); a way's own
  ground holds nothing up. Lowered at its start to the end of the way it continues, then ponded
  again at its mouth, round after round, such a way never came to rest: on Lunigiana the settling
  ran all its 20 rounds from Aulla's part on, and left the stream onto the Magra's gravel 791364133
  at Aulla 0.05 m and a braid of the Vara at (−21347, 1960), rejoining the Vara 0.55 m over the end
  of the way it continues, 0.55 m over their first samples (24.9 m after 24.4). The water's profiles
  now rest, in 0.2 s, not 1.4: 342 of Lunigiana's terrain nodes move, by up to 2.1 m and 0.73 m RMS
  over them, 222 in the Vara's braid (x −21396…−21324, y 1948…2032, up by 0.5 m at most) and 119 at
  791364133 (x −14036…−13780, y 9316…9460), and on the coast 173 nodes of the plain's ditch chain (x
  −11360…−11084, y −11192…−11064) go up by up to 1 m, the ditches held up by the water they join
  carved under higher water, and the walls on that ground with them (1 walk and 5 drive segments
  come and 4 and 6 go, at (−11363, −11194)). The water capped under a deck after the settling is
  settled on downstream again, so a held way capped there falls on from the cap rather than rising
  back to its level. No surface stands under the sea's 0 m (raised to it, and again after the decks'
  cap and the perched check), and a piece that reaches the sea (the point 1 m on past its last
  vertex lies in it) meets it at 0 m as a tributary meets the water it joins, its tail lowered with
  the same fade (`waterProfiles` in `water.ts`): a river stands at the sea's level where it meets
  it, not under it. On the retired coast test region six pieces end in the sea: the Magra, the
  Parmignola, the Fossa Maestra (674036058), the stream 311359630 across the beach at (−10100,
  −12370) and two streams down Montemarcello's cliffs, from 122.9 and 74.7 m to 0. The Magra reads
  0.3 m at its north end and 0 m from its third vertex to the mouth, where it read −0.75 to −1.15 m
  before; every surface under 0 m stands at 0, the coastal plain's canals too.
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
  and the canals that reach the sea drain into it: on the shipped map the Magra reads 1,691.2 km² at
  its mouth and the Parmignola 24.9 (below), where the retired coast test region's own ground alone
  gave 6.06 and 1.0 km². Each
  piece starts with what the pieces ending where it begins bring (shared among the arms of a
  fork), and a sample
  keeps the most its own burned nodes gather within a node of it (D8 cuts a bend's corner past a
  node), never less than upstream; nodes within two of another water's are left out, and a piece's
  last sample keeps what came down to it (D8 may route the water a tail joins through it). The
  box holds the Aulella's catchment down to the Soliera gauge, 4 km below Gragnola and below the
  Torrente Rosaro's mouth, and the grid all of it, the Rosaro's heads beyond y 14000 included since
  Comano's part (issue #23; they came in as an `OFF_MAP` entry across the notch Bagnone's tiles left,
  issue #22); D8 gave 181.8 km² just below the Rosaro's mouth on the box's ground alone while its
  north edge was y 13000.
- **Streams from beyond the grid** come in as `OFF_MAP` (`off-map.ts`) lists them: each at
  OSM's crossing of the grid's edge, the box's or a notch's, with what a D8 on the ground beyond
  brings down it, the streams that join it before the play area and the grid's own ground that
  leaves across an edge and comes back included, as the map's catchments drain that ground out and
  add none of it back. The catchments add an entry at the sample of its stream's water, in play or
  beyond it, nearest its point and at least 12 m inside the grid along each axis from every node
  water leaves it at, as D8 drains no edge node; an entry whose point lies on no edge of the grid (a
  test region's, or one the grid has grown past) adds nothing (`catchment.test.ts`). Bagnone's part
  grew the grid past y 13000, where the Magra's, the Taverone's and the Rosaro's heads came in
  (issue #19), and they came in nowhere: the Magra came into the play area with 4.27 km², not 422,
  and left it at y −8500 with 1,148.2. Measured again on Massa-Carrara's 10 m DTM at the new edges
  (the notch north of y 14000 but x −14000…−4000, and its sides): the Fiume Magra brings 418.2 at
  (−14776, 14000), 120 m from its D8 crossing, with the Torrente Bagnone's basin: the Bagnone leaves
  the play area at x −13500 and the grid at x −14000 with 58.7 km² by the D8 and meets the Magra in
  the notch at (−14849, 14198), so its water drains out of the grid and comes back with the Magra.
  Pontremoli's part (issue #24) filled that notch west of x −13500 and grew the grid west to x
  −24700 (y 10000…26000; x −24000 below), so the Magra's, the Bagnone's, the Vara's, the Durasca's,
  the Fosso di Cambertano's and the Gorda's entries lay on no edge and came in nowhere (the Vara
  read 44.7 km² in play, not 552, the Magra 4.3 at y 26000). Measured again at the new edges by the
  steps of `catchment.ts` (priority flood, D8, accumulation) on a 10 m DEM: the Regione Toscana's
  Massa-Carrara DTM, and Liguria's DTM ed. 2023 (5 m cells, fetched from its WCS beyond the grid)
  where the province has none, 6,500 × 4,900 cells over x −66000…−1000 by y −9000…40000, OSM's water
  burned 10 m in. It reads the Taverone's 33.76 at its crossing, the Rosaro's 7.13 and the Lamaro's
  1.25 as the part before did, 33.7, 7.1 and 1.2, and the Vara's 553.6 at x −23100 for the 552.4 of
  its D8 on Liguria's DTM): over the west edge the Fiume Vara brings 552.6 at (−24000, 3995) (the
  basin's 553 km², reaching x −53130 in Liguria and Zeri, 4.0 km² short of where the play area's
  outline cuts it, 556.56 there), the Durasca 7.2 at (−24000, −1331), the Torrente Gordana 37.6 at
  (−24700, 22314), the last of three crossings (two lose it again), the Teglia 13.3 at (−24700,
  17534), the Orsara 9.5 at (−24700, 17090) and the Betigna 7.5 at (−24700, 24115); over the north
  edge at y 26000 the Fiume Magra 54.1 at (−19538), whose source stands at (−16580, 29042) and whose
  ridge's water east of it comes down the valley, the Torrente Verde 47.5 at (−22000), the Magriola
  22.8 at (−19920) and the Pilaca 3.0 at (−23296). Under 1 km² and
  left out: the Fosso di Cambertano's 0.91 and the Torrente Dorgia's 0.93 at x −24000, the Canale
  dei Boschi's 0.75 and the Mangiola's 0.72, and the Caprio's 0.8 at y 26000. The Torrente
  Cappelletto's 1.30 at (−24000, −4770), an unnamed stream's 5.2 that comes back in at (−24000,
  9530) and the Pilaca's second arm's 2.0 at (−24014, 26000) have no piece in the play area to
  carry them, as the Dorgia's before them (the arm's only piece, OSM way 788274864, runs 82 m along
  y 26000 and reads 0.04 km²). The Torrente Taverone brought
  55.2 at (−2435, 14000), the last of five crossings by which it winds along y 14000 from x −2033:
  33.7 its own, and what meets it east of x −4500: its upper branch (OSM's "Torrente Taverone" too,
  13.1 across x −4000 at y 15884), the Torrente Taponecco (4.8 at y 18439), the Rio di Monselvano
  (1.2 at y 14861) and 2.3 of rivulets; the Torrente Rosaro 9.5 at (4879, 14000), 7.1 its own (its
  D8 crossing 46 m from OSM's), and 1.2 each the Canale del Lamaro's and rivulets', which join it in
  the strip y 13000…14000. Comano's part (issue #23) lists the tiles over that notch from x −4000 to
  10000 up to y 24000, so both points lie inside the grid and both entries are gone: a D8 on the
  grid's own ground (10 m cells, the streams burned 10 m) gathers the Taverone's 33.8 and the
  Rosaro's 7.1 at their own crossings of y 14000, as the entries did, and the rest by the streams
  that join them. The grid's new edges, y 24000 for x −4000…10000 and x 10000 for y 14000…24000,
  bring in no stream over 1 km²: the 10 streams OSM maps across them all flow out (the Torrente
  Liocca, the Rio dei Frasconi, the Torrente Enza, the Torrente Cedra, the Andrella, the Secchia,
  the Torrente Biola, the Rio Torbido, the Rio de Vinduri and an unnamed one: down the Po's side of
  the ridge, which is Toscana's border), and the D8 on the tiles' ground and Emilia-Romagna's DTM
  5x5 beyond them (3 km north, 2.8 km east) brings at most 0.40 km² across them, at (10005, 17565).
  And the Fosso Carpineto, across the notch east of x 6000 by Pieve San Lorenzo (there since
  Fivizzano's part), 1.7 at (6000, 1062), 1.0 its own, the Fosso dei Panni's 0.4 and rivulets' 0.3.
  Everything else that comes in leaves the grid again (the Fosso di Cuccarello winds across x −14000
  at y
  22940…24068; the Fosso dei Bovi's 1.4 across y 14000 at x −19299 join the Torrente Geriola, which
  goes back across it) or reaches the play area down rivulets under 1 km² each (the Torrente
  Caprio's 0.8 across the box's north edge at y 26000, the most), and is left out. The Cisa's part
  (issue #25) grew the box to x −28800 and y 35000 and listed column −13's tiles whole, so the
  grid reaches x −26000 for y 10000…26000 (it was x −24700) and y 35000: the y 26000 heads (the
  Magra, the Verde, the Magriola, the Pilaca; their sources lie in the grid now, which gathers them)
  and the x −24700 ones lay inside it and came in nowhere, and the Magra left the play area with
  1,580.69 km² of its 1,633 on the first build (the Gordana read 3.96 at x −24700, not 37.6, and
  the footbridge 93746068's spate check, which must still flood, read dry). Measured again on
  2026-12-10 by a D8 (`catchment.ts`'s own steps) on a 10 m DEM over x −58000…−4000, y 8000…48000
  (5,401 × 4,001 cells): the build's own terrain tiles where a listed tile lies in the box,
  Massa-Carrara's 10 m DTM beyond it, nodata (past the regional border: Emilia north, Liguria
  south-west) an outlet, and the streams not burned, since a D8 burned with the extracts' water
  100 m under the profiles read 0.1 km² along the trenches, OSM's lines lying tens of metres off
  the 10 m valleys. Unburned it gives the heads of the part before as they were measured: the
  Magra 54.11 at y 26000 (54.1), the Verde 47.66 (47.5), the Magriola 22.84 (22.8), the Pilaca 3.10
  (3.0), the Gordana 37.2 at (−24700, 22314) (37.6), the Teglia 13.31 (13.3), the Orsara 9.57 (9.5),
  the Betigna 8.65 (7.5) and the Magra at (−14776, 14000) 421.5 (418.2). The new edges (x −26000
  for y 10000…26000, y 10000 for x −26000…−24000, y 26000 for x −28800…−26000, x −28800, y 35000
  and x −8000 for y 26000…35000) take what the ground beyond them drains across them, each node
  beyond an edge whose D8 target is a node of the grid traced down to the play area: over x −26000
  the Torrente Gordana 31.3 at OSM's crossing (−26000, 21126) (31.34 by the D8), the Teglia 10.3
  (9.04 at (−26000, 17590) and the Fosso dell'Ardotta's 1.21 at y 18235, which joins it before the
  play area), the Betigna 4.6 at (−26000, 23975) and the Orsara 3.3 (the Canale del Bosco's, at
  (−26000, 16575), which joins it before the play area); over x −28800 the Torrente Verde 1.9 at
  (−28800, 27009). Under 1 km² and left out: the Torrente Serra's 0.65 and the Torrente Darnia's
  0.53 at y 26000, the Fosso del Baione's 0.94 and rivulets of 0.25–0.65 along x −26000. Every OSM
  stream over the y 35000 and x −8000 edges leaves the grid (the Baganza's 417 km², the Parma's
  streams' 435 and the Tarodine's 122), and the D8 drains no ground in across them. None of the six
  basins touches nodata. The Vara's, the Durasca's and the Carpineto's entries stand, their edges
  as they were; the Magra's, the Verde's, the Magriola's and the Pilaca's y 26000 entries and the
  Gordana's, the Teglia's, the Orsara's and the Betigna's x −24700 ones are gone or moved to the
  points above. `water.map-test.ts` reads each `OFF_MAP` entry at the piece that starts at it,
  or, for an entry no piece starts at, at the piece whose first sample is nearest it (and it must
  read at least what the entry brings): a check that read the name's maximum let the lost
  Gordana pass, which read 3.96 km² at x −24700 and 48 further down. On the map the
  Magra rises in the grid, its top piece, 789858145, starting at (−12757, 30369) with 7.26 km²,
  where the Canale di Ronco and the Fosso del Morasco meet, crosses y 26000 with 53.96 km² (the
  D8's 54.13; 54.1 as an entry before the Cisa's part), reads 354.4 above the Torrente Bagnone's
  mouth and 414.4 below it with Pontremoli's part (the D8's 361.8 and 421.7: the map's 4 m grid
  reads 2 % under it; not read again) and crosses y 3900 with 930.06 (the D8's 930.5; 929.14 with
  Pontremoli's part, 931.98 with the entry at y 13000 before Comano's and Pontremoli's parts,
  928.92 with Pontremoli's alone, 932.20 with Comano's
  alone, 918.0 before Bagnone's part, when the heads came in with what a D8 gave
  them over y 13000 alone, and the map's 4 m D8 drained 6.8 km² of the land by that edge out across
  it, which on the 10 m DTM came back in with the rivers: 3.4 by the Taverone, 1.5 by the Magra and
  1.35 by the Rosaro; 412.55 while the heads came in with nothing, issue #19). The Taverone rises in
  play since Comano's part and crosses x −4500 with 68.17 (68.0 as an entry, the D8's 67.9), reads
  86.78 at the end of 700556145 (86.62), 1.3 km above its mouth
  (the D8's 86.7; the Autorità di bacino del Magra's Piano stralcio "Assetto idrogeologico",
  Relazione generale, D.C.I. n. 3 of 29/06/2016, p. 27, gives the Taverone 87.2 km², the Bagnone 59
  and the Aulella 317.6), and 122.25 (122.09) at its mouth, the Civiglia joining it 84 m above its mouth with
  34.7 (the Canale Torchio di Bacco, 5.21, and the Canale della Ghiaia, 4.94, join the Civiglia; the
  Canale Cravareccia, 1.15, the Taverone), their heads the grid's ground since Bagnone's part. The
  Torrente Bagnone meets the Magra with 59.9 km² (the D8's 59.9, the Autorità's 59). The Rosaro
  crosses y 13000, no longer a point it comes into the play area at, with 14.49 (14.58 as an entry,
  the D8's 14.5), reads 15.74 (15.69) at (3434, 12596) and 83.09 (83.03) at its mouth, and the
  Aulella 199.91 (199.86) at the gauge's sample (−5119, 4715), not ARPAL's 208: the
  gauge's own delineation is larger than the DTMs' (the 10 m DTM's D8 gives 200.73 km² there), and
  the flows per km² still come from the gauge's flows over its 208 ([water.md](water.md)). Taken as
  the gauge's 208 less the map's 181.8, the Rosaro's heads were 26.2 km², near twice their ground,
  and the Rosaro reached its mouth with 93.1. The Aulella crosses Fivizzano's west edge (x −5300)
  with 202.56 and meets the Magra at Aulla with 318.57, within 0.3% of the D8's 319.3 (199.42 and
  313.11 before Bagnone's part, 1.9% under it, without the Carpineto's 1.7 km² and the 1.35 by the
  Rosaro's entry); the Bardine joins it with 65.31 at its mouth (59.0 where it crossed Fosdinovo's
  north edge, before Aulla's part; 63.00 before Sarzana's part, issue #20, made ground of the notch
  west of x −11500 and south of y 3900, whose outlet drained the Bardine's heads beside it, and the
  Canale del Torchio's, 4.39). From Codiponte down to the Lucido's mouth below Gragnola the Aulella
  drains 43–61 km², and 108 below the mouth. The largest unnamed stream is 788514626's 11.41 km²
  (11.33 before Bagnone's part), and the Lucido reads 46.41 at its mouth ([Known data
  limitations](#known-data-limitations)). It takes about 0.8 s on lucido alone: the flood's heap
  keeps each open node's height beside it in typed arrays, and holds no node outside the listed
  tiles but those beside a listed one, the D8 stores a direction (1 byte) and an inflow count
  (1 byte, the flood's mark before) a node, and the accumulation walks down from each node with
  nothing above it, last first, with no stack (the order a stack of them gave, so the same sums).
- **The Vara and the streams over the west edge** (issue #20) come in as the Magra's heads do
  (`OFF_MAP`). Pontremoli's part (issue #24) grew the box to x −24000 (x −24700 north of y 10000),
  so these entries moved to the new edge with the numbers above (the Vara's 552.6 at (−23995,
  3995), the Durasca's 7.2); what follows is Sarzana's measurement at x −23100, west of which,
  measured on Liguria's DTM ed. 2023 averaged from 5 to 10 m
  (Massa-Carrara's 10 m DTM over the Vara's 9.6–11.2 km² in Zeri), OSM's rivers and streams burned
  10 m into it, by two D8s on grids 5 m apart that agree to 0.1 km². Of the 566.4 km² that come
  in, the Fiume Vara brings 547.6 at its crossing (−23100, 4103), 2–3 m from OSM's, and 552.4 with
  the 4.7 km² of the box's own ground west of the divide above Calice al Cornoviglio, which leave
  the box across the edge at y 6100–10700 and come back down the Vara (the Autorità di bacino del
  Magra's PGRA, 2016, gives the Vara about 600 km² at the Magra; the D8 605.6). The Durasca brings
  9.3, and a stream OSM does not map, crossing at y −29 and joining it 1.5 km inside, 1.7, so the
  Durasca brings both, 11.0 at (−23100, −1360), its D8 crossing 204 m north of OSM's, where OSM's
  line leaves the valley floor (69 m on the edge) for its south side (110 m); the Fosso di
  Cambertano 2.3 at y 3261 (its D8 crossing 45 m north of OSM's, which climbs a 13 m hump) and the
  Gorda 1.1 at y 1430 (within 5 m). The Torrente Dorgia's 1.8, across the edge at y −3396, never
  reach the play area: every piece of it runs down La Spezia's side to the gulf, outside the mask,
  so the entry `OFF_MAP` held for it until issue #20's review was added nowhere, and
  `water.map-test.ts` now checks that every stream it brings in over the box's edge is in play and
  reads its area ([Checks and tools](#checks-and-tools)). The other 2.5 km² come down rivulets under
  1 km² each (the Fosso dei Gatti's 0.8, which leaves again across the north edge, the most) and
  are left out, and so are the 3.7 km² across the south edge (y −8500), none down a stream over
  1 km² that OSM maps (1.4 at x −17201 meets no OSM water in its first 1.7 km, 1.0 at x −13647
  meets the Magra 208 m inside, the Canale dei Sardi brings 0.3), and the 0.6 km² across the
  tiles' south edge at y −8000 east of x −10000, 0.4 at most at a point, every stream OSM maps
  there flowing out. On the map the Vara reaches Fornola within 5 km² of the D8's 605.6, and the
  Magra, which meets it there with 957.9 (956.9 with the coast's part and with the Cisa's, neither
  read again with the other; 960.0
  before Pontremoli's part, 956.7 with it alone, 959.8 before Comano's, 945.8 before Bagnone's),
  crosses y −8500 with 1,636.2 and reaches the sea at (−11280, −12780) with 1,690.3 (1,635.2 and
  1,689.4 with the coast's part, issue #21, before the Cisa's; it left the play area at
  y −8500, 4.8 km above its mouth, with 1,632.09 with the Cisa's part, issue #25, before the
  coast's, the Magra's source then in the grid, 1,631.17 with Pontremoli's part, 1,632.99 with
  Comano's, 1,632.8 before it and 1,618.8 before Bagnone's), 0.5 % under the Autorità di bacino's
  basin at its mouth (1,698.5 in the Piano
  stralcio's Relazione generale). The coast's edges (issue #21) bring in no stream over 1 km² that
  reaches play, so `OFF_MAP` has no entry for it ([water.md](water.md#depth-and-current)).
- **A deck's clearance over water** (`map.map-test.ts`, "profiles"): 2.4 m over the water under it,
  which the build keeps by lowering the water (`capUnderDecks`, BRIDGE_CLEAR 2.5 m) but never under
  the sea's level, so where the sea holds the water at 0 m (`SEA_LEVEL`) the check asks only that
  the deck stand over it. The coast's plain has 24 such decks (issue #21): the Ponte della
  Colombiera 162856704 at 2.0 m over the Magra's estuary, and 23 over canals and ditches at 0.5–2.2
  m (0.65 m the least, the service bridge 205066208), standing where the ground does.
- **The shipped water line** (`waterLine` in `water.ts`, issue #21): every OSM vertex, the samples
  that keep the dips under decks and culverts within `LINE_TOL`, the two samples either side of a
  step of the catchment area of 0.1 km² or more (`AREA_STEP`), and every 2 m sample within
  `TRACK` + the water's reach of the track (`trackNear`). Lines between vertices spread an area
  step over the segment: the Fosso degli Stagni (311359627) starts 7 m from the canal it takes its
  water from (OSM leaves them unjoined), and the D8 brings the canal's 1.89 km² in 20 m from its
  head, so it read 0 km² at its third vertex and 1.89 at its mouth 540 m on, which the check of a
  tributary's mouth reads as the fault of a mouth taking the water it joins; and a 5 m ditch by
  Luni station (503040141) had one vertex 5.0 m from the rail and the next 5.6 m, which left 0.17 m
  of flood on the rail bed between them. On the earlier parts (y over −6100) 361 of the 8,634 pieces
  gain 1,486 vertices and 24 of their vertices' beds or areas move (the plain's 7 and the rail's
  deeper culverts); the coast's Magra goes from 213 vertices to 355 (the Vara's step at Fornola
  comes 6 m after its vertex now, not at the next one).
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
  edge a river left by was the box's own, its trench ending on an outlet; where the outline cut a
  trench short of one, it ended 100 m under the ground past the cut, and the fill made it a lake as
  high as its lowest way out. In 2 m samples, 67.4 km of the play area's water lay in such lakes
  behind outline cuts, and 0.75 km does with the water beyond:
  - Fosdinovo's north edge cut the Torrente Bardine at (−10572, 3900), 100 m short of the notch
    (before Aulla's part; both cuts below are seams now, and the rivers run on in play). Its 58.1
    km² drained out up the Canale del Torchio and the Fosso Acqua Chiara, whose trenches
    came in at the box's west edge at about 21 m, against the 69 m of ground past the cut: the
    Torchio read 59.2 km² and the Bardine below its mouth 117.3, its basin twice.
  - Fivizzano's west edge cut the Aulella at x −5300, 700 m short of the notch. Its lake stood at
    107.8 m for 10 km, up the Lucido's and the Rosaro's tails, and D8 crossed it by the shortest
    trench: a 2 m side stream by Soliera (way 140780331) read 108.5 km² and, by Gragnola, the
    unnamed tail 797871813 and Il Canalaccio below it 50.4 and 55.4; they read 0.18, 0.01 and 5.06.
  - Cesena's Cesuola (69271394) had the same false exit at its south edge: 1.74 km² of the town now
    drains to the Savio, whose area goes from 2.95 to 4.69 km² (way 1029104404).

  Each change alone fails one of these: with the entries kept but no water beyond, the side stream
  still read 108.5 km² and Il Canalaccio 55.4; with the water beyond but no entries kept, the
  Carpineto lost 0.45 km² and the Fosso dei Panni's entry from the notch at x 6004 was a false exit.
  `catchment.test.ts` checks both: a river cut short of the grid's edge drains on down the water
  beyond the cut, not down a side stream across the lake, and water coming in at the grid's edge is
  no outlet for the water it joins. With both, 65 km of the play area's water (in 2 m samples,
  155 km without them) still lay in fill lakes more than 1 m deep, all but those 0.75 km behind
  places where its mapped water stops (culverts the build drops, [section
  3](#3-features-featurests)). The culverts under ground more than 10 m over their upstream end
  (`CULVERT_SILL`: six of Lunigiana's 1,092 by the finished terrain, the Teglia's 31 m the highest) are burned too since
  Pontremoli's part (issue #24, `extractCulverts` in `culverts.ts`), owning no node like the water beyond the play
  area, so the water goes on through them; the others sit under embankments, where the pit fills a
  few metres and spills over, as the water does. Burned too, all 1,092 moved the catchments that
  lie by their ditches: the Magra left the play area with 1,617.1 km², 13.8 under what it reads,
  and the coast test region's Parmignola 0.4, not 1.0. The Torrente Teglia runs 80 m under Pontremoli's ridge in one (OSM's
  tunnel=culvert, between (−22546, 18225) and (−22484, 18277)), and its trench, a pit at its
  upstream end, had filled the whole valley to the ridge's 380.3 m sill, 1.5 km of it, so that D8
  ran its 26.5 km² across the lake into the trench of its tributary the Canale della Madonna
  (793968736), which read them as its own at its mouth (0.76 km² jumping to 26.53, where the
  Teglia read 26.4 above it and 52.94 below).
- The bed is carved into the grid: depth/2 below the surface inside w/2, a gravel slope out to the
  bed width, then a one-cell bank back to the terrain.
- **Water areas** (`water-areas.ts`): a lake, and a river polygon its river does not run through,
  holds still water at its level: the median of the uncarved grid's nodes inside it (the LiDAR flies
  over a lake and reads its surface flat; the vertices' DTM when no node falls inside), but no
  higher than its spill, the lowest uncarved node of its edge, in whole decimetres; or OSM's `ele`
  where it stands over that, never under it: Bagnone's part (issue #22) brings the first lakes with
  an `ele`, and Lago Frasconi's 1,602 m lay 4.1 m under the flat 1,606 the LiDAR reads over it and
  Lago Guadine's 1,632 m 2.2 m under Emilia-Romagna's 5 m DTM, so neither showed any water; they
  stand at their spills, 1,604.2 and 1,633.9 m. On the bare median the 4 m grid read an edge node up
  to 3.1 m under the level, where an outline runs up a slope or a cascade, and the water drew over
  the ground beside it. Capped, the lake by the Solco di Equi stands at 272.0 m (median 272.2) and
  Bozzetti at 261.5 m (262.0). A lake holds no water at all where the LiDAR reads no hollow under
  it: lucido's intermittent pond at Prati di Campocecina, on a 24 % slope; Fivizzano's Arlia power
  station forebay, 300 m along a hillside, whose outline's foot reaches 3–5 m under the basin, and a
  24 × 29 m pond on a slope 320 m past the play area's east edge (x 10420…10444, y 8145…8174), its
  foot 1.6 m under it; and the Lago del Bicchiere, a 42 × 75 m cirque lake of the Sillara 180 m past
  Bagnone's part in Emilia (x −6975…−6934, y 23744…23818), where Emilia-Romagna's 5 m DTM reads a
  terrace and a 7.6 m hump, its spill 1,731.8 m; and the 130 × 160 m embanked lake by Comano
  (OSM 93725288, issue #23; (−769, 15826), 733 m), whose flat surface the 10 m DTM, the terrain
  there with no LiDAR, reads at 733.3 m (903 nodes inside, the median) and the embankment's outer
  slope, under 4 m wide, 1–5 m lower: its edge's lowest node, its spill, 728.4 m, is its level and
  the water stands under the ground (a rule that took the flat surface for the level where the
  inside is flat would draw it, and move Equi's lake and Bozzetti's by 0.2 and 0.5 m: not taken).
  Nor does one every node of whose cells is its edge
  (no node all four of whose cells are water), since the carve lowers only the nodes inside a lake's
  edge, and its level is its spill: lucido's 18 m² pool on the Canale Doglio's cascade, whose water
  is the stream's (1 cell); a 7 × 9 m pond 200 m east of Pieve San Lorenzo's rectangle (x 6898…6905,
  y 3593…3602, 2 cells); and two pools on the Torrente Arcinasso, in Aulla's part since issue #19
  (in Fivizzano's strip beyond the play area before): OSM ways 1473224065 (17.5 m², 1 cell), where
  the Fosso di Paretola joins it, and 1473224067 (28.7 m², 3 cells), 52 m upstream. Such a pool's
  spill is read on the ground as the lines through it carve it: the two Arcinasso pools' levels went
  from 258.0 to 256.9 m and from 265.2 to 264.5 m, the Doglio's pool and Pieve's pond keeping
  theirs. The lines are carved there twice, as the tile pass carves them before the claims and again
  after them, each carving lowering a node of a line's bank toward the gravel of every 2 m segment
  in reach: carved once, the Cascata del Corso's pool (−14157, 1256, issue #20), on the bank of the
  stream falling past it, stood at 244.5 m over its edge's 243.9, and the pool at (−15331, 1527) at
  71.5 m over its edge's 71.4. A water area holding no cell of the grid (no cell's centre inside it,
  `holdsCell`) is left out of the map, before any other water is read against it (an OSM pool left
  in could veto a UCS water polygon it overlaps): nothing drew or carved its water, and the game
  read still water over the ground under it, 0.8 m deep in the 6.0 m² pool under a path's bridge at
  the Mulini Bozzo Luero (OSM 1032984030); with it two more of Sarzana's part, a 7.2 m² pond by
  Castelnuovo Magra (1222775477) and the 4.1 m² Cascata d'Arlecchino (1329416342), their rings'
  areas as the map held them. A cell counts only in a listed tile, as a notch's has no ground:
  Bagnone's part grew the box over 11 lakes and a river polygon in its notches (and one lay in the
  notch east of x 6000 before it, at (9149…10109, −146…908)), and the one 1.2 m of whose 77 lay
  south of y 14000, at (−15405…−15333, 13999…14075), took a 174 m level from the DTM's edge drawn on
  over it and stood over the listed nodes it reached; all 12 are left out (issue #22). A river
  polygon follows its
  waterways: every water piece with a 2 m sample inside it, a tributary running in too (by the
  Tassonaro's mouth, cut at lucido's north edge, the Tassonaro's two pieces and the Fosso di Tufo,
  which joins it; whole on Lunigiana, the Tassonaro's four, the Fosso di Tufo, the Canale della
  Trosella and two unnamed streams; at Fivizzano the Rosaro and the Fosso del Tufo; on the plain by
  Sarzana the lower Calcandola's, its namesake's since issue #20 ([section
  3](#3-features-featurests)); the Savio's in Cesena), which the game's water takes its level and
  current from where they run in it ([water.md](water.md#depth-and-current)): each 2 m sample
  segment of a waterway (each reach in the game) is cut where it crosses the polygon's edges
  (`insideSpans` in `sim/collide.ts`) and its parts inside it, 1 m long at least (`IN_POLYGON`), are
  read alone (`nearestOn`, issue #20). Read on the waterways' whole courses, a ditch on the terrace
  beside the Magra's polygon on the plain (1070845492), 259 m off outside it, held the polygon's
  water at (−15744, −4608) at 8.6 m, 7.3 m over the Magra's and 2.6 m deep; two streams mapped to
  end on its outline (373093507, 377807332), which rounding left 0.1 m inside it, held the
  floodplain round them at 3.2 m, 1.9 m over the river; and edge nodes were raised to a tributary's
  floor up the hillside outside the polygon, a 38.7 m spike among 31–34 m ground by Isola (−16304,
  2216). With the rule 4,074 of Lunigiana's polygon nodes move, by up to 6.8 m and 1.56 m RMS over
  them (the floodplain by the two dead ends 1,367, the ditch's terrace 669, the Penolo's fan 636,
  the spikes), 6 of Cesena's by 0.1 m on a seam between two of the Savio's polygons, where each
  reads the river where it runs in it and the lower floor wins, and 2 of the coast's by 3.0 m at
  (−12004, −11800); the L has no river polygon. The map file keeps a lake's `level` and a river
  polygon's `waters`.
- **The flow width of a river polygon's waterways** (`water-span.ts`, issue #21): the depth and the
  current of the game's water read, at each vertex of a waterway inside a river polygon, the
  polygon's width there where it exceeds `w` (`Water.span`, to 0.1 m, none for a piece with no
  vertex widened), so the Magra, one OSM way of 25 m from Aulla to the sea, carries 1,691 km² into
  its estuary at the polygon's width and not the line's: a spate (0.6 m³/s per km²) stood 5.46 m
  deep over a bed of −1.3 m at the Ponte della Colombiera, flooding it (deck 1.5–2.6 m), the
  service bridge 205066208 and 19 boardwalks over the estuary marsh (decks 1.0–2.2 m), and
  Sarzana's footbridge 93746068 by 0.11 m; at 221 m (the median of the Magra's 47 vertices there,
  131–343 m) it stands 2.05 m deep, 0.75 m a.s.l. (1.6–2.7 m deep, 0.3–1.4 m a.s.l.) The carve and the reach keep `w`, since a reach across a polygon would pass
  the tile's halo (32 m) and `w` carves the channel the polygon's own bed already holds. The width
  at a point of the polygon is the diameter of the widest circle inside its outer ring that holds
  it, less the share of that circle that is island (a hole, counted on a 32 × 32 lattice), the
  circle found by moving its centre uphill on its distance to the ring in steps of 1 to 32 m
  and back, in 16 directions built from square roots, so every machine gives the same bits. A
  chord square to the line, the estuary's own 170 m, measured a stream that runs into a polygon from
  the side as the river's length (450–1,100 m on the Magra's polygon at Aulla), and a circle
  kept out of the islands took the estuary at 171 m, a spate 1.09 m a.s.l., 0.09–0.11 m over four
  boardwalks' 1.0 m decks: the water across an island's two channels is the section. A polygon
  narrower than the line never deepens it (OSM drawing short of the water). The line's output keeps
  the two samples either side of every crossing of a polygon's outline (`waterLine`), so the width
  steps at the edge and not over the next segment. The vertices' widths use every river polygon
  whose waterways include the piece, the widest where two overlap. On Lunigiana 138 of 8,885 pieces
  carry a table, 9,939 vertices, 2,801 widened, in 16 of the 18 polygons with waterways: the
  estuary 184 m at the median, the Magra's polygon on the plain 137 m (480 m at the Vara's
  mouth), the Vara's 141 m, the Aulella's and the Bardine's 76 m, the Taverone's at its mouth 146
  m, the Calcandola's 14–32 m, the Tassonaro's 19 m; the depth of the water in them falls to
  0.20–0.57 of the line's at each polygon's median (0.91 in the Canale Lunense's). The change moved
  no terrain, wall or road: `pnpm map-diff` against the build before it (the integration branch's
  45e3b1fc) reads 142 water pieces changed, 138 with a table of flow widths and 103 with 167 more
  vertices at the polygons' edges (4 on the Magra), the surfaces, beds and areas of the rest
  untouched, and one land-cover cell of 86,356,250, at (−15940, −4808), scrub to pebble (a river
  line's pebble bed is painted along its vertices, and one rounded to 0.1 m a cell over); Cesena's
  two Savio pieces change the same way (a table each, 1 more vertex on one), the L none. Lunigiana's build
  hash is bab0f7b32075ce8f twice, Cesena's 2e887d82a9865b60, the L's 3eac8fd83b2979f9 as before. It clears the 21 bridges of the coast's list but the canal's
  (`water.map-test.ts`, [Known data limitations](#known-data-limitations)), and Sarzana's
  footbridge.
- **The sea beyond the play area** (issues #20 and #21): Sarzana's part grows Lunigiana's box over
  the Gulf of La Spezia, which its mask leaves out of the play area, and the coast's part (#21)
  brings the sea off Marinella and the Magra's mouth, kept in play west of the perpendicular to the
  coast at the Parmignola's mouth, so the shipped map holds the sea the coast test region built
  first. The Gulf's corner is 11 pieces in x −23100…−19995, y −8500…−5734, cut along the tiles'
  sides and the box's edges, drawn beyond the play area as its terrain and trees are; no isobath of
  Liguria's survey lies in it (data/raw/lig/sarzana's nearest vertex lies 455 m south of the box),
  so its floor is the shoreface profile's, blended to the survey's within 1 km of it ([the sea
  floor](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts), below): its 276,387
  nodes lie 5.7 m deep at the median and 11.0 m at most (2026-11-21). The coast's isobaths
  (`data/raw/lig/coast`) lie in the rest, which `coast-sea.map-test.ts` holds to the survey. The
  lakes' checks of `water-areas.map-test.ts` leave the sea out: it is carved to its floor, not to a
  lake's shelf, and a piece cut with no shore of its own (the 1,100 × 500 m one at the box's
  south-west corner) stands over every node of it. The sea's own checks run on all of it
  (`sea-checks.ts`, shared with `coast-sea.map-test.ts`): every node under 0 m but where the shore
  holds it, of 2,082,674 nodes 1,939 at the coastline, where the beach face rounds to 0 m, and 2,995
  a breakwater's or a pier's area raises (2026-12-10; 1,876,357, 1,518 and 1,565 with the coast's
  part alone, 2026-12-09). Pontremoli's part (issue #24) grew the box to x −24000 there (the harbour
  of La Spezia, with its breakwaters and piers): on its own 137,004 more sea nodes, 296 of them at
  the coastline and 924 raised, 413,391 in all, which the counts the check pins
  (`water-areas.map-test.ts`) did not expect. With the coast's part the raised nodes are 506 more
  than the two parts' summed: the coast's extract, fetched again for the merge, holds the harbour's
  strip of Sarzana's tile −12_−5 too, and its piers and breakwaters. The check measures the distance
  from the coastline on OSM's whole coastline (`shoreEdges`), not on the sea rings, which the tiles
  cut: the node (−24000, −6840) on the last tile's side stands 0.8 m from the crossing along the side
  and 0.6 m from the line that goes on beyond it, and rounds to 0 m. The coast of the strip is OSM's
  whole: `fetch-rt sarzana` read it from Sarzana's own extract, which holds the same 1,912-point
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
  1,497 shorter open lines and 315 rings of the retired coast test region's file are the survey's broken bits, every
  line of 17–25 m among them, stacked a metre of depth apart within a few metres where its rasters
  meet or end (82 line ends along N 4877234.7, and at Liguria's sea border by the Parmignola, E
  581513.3: a wall of water no sea floor holds, so the "10–21 m scour hole" by the Parmignola's
  jetties is the survey's), and rings under 16 m across, which the 4 m grid draws as a node's spike.
  The two nearest contours, at d1 and d2, weigh 1/d − 1/d3 each, d3 the third's distance (or
  `REACH`): the two-contour rule (a·d2 + b·d1)/(d1 + d2), which steps where a third contour comes
  nearer than the second, made continuous, as the third takes the second's place at no weight. In
  92,900 random runs of four points the plain rule stepped 76 times (by up to 0.33 m, 37 of them in
  water under 6 m deep), an angle-weighted one 227 times (up to 2.66 m), and this one never. Within
  `TRUST`, 1 km, of an isobath the floor is the survey's, from `REACH` on the profile's, and between
  them the one fades into the other: a short band raised the floor where the survey's deep edge
  stops, from 15 to 6.5 m south of Punta Bianca and from 13 to 8.1 m south of the mouth, while
  within 1 km lies all of the retired coast test region's sea but its south-east: the Tuscan sea south of y −13700, up
  to 1.76 km from the survey at the region's south-east corner, and a strip of Liguria's along the
  region's south edge south of Marinella (x −9800…−9050, y −15000…−14850), up to 1.17 km, where the
  floor starts fading to the profile (on a 50 m lattice of the built sea, to the 192 kept lines).
  The shoreface profile (`PROFILE`) is the issue's beach face, 8 % down to 0.6 m; then the
  median distance from the shore line of the survey's lines off Marinella (x −9700…−8800, the beach
  the Tuscan sea continues): 2 m at 81 m, 3 at 113, 4 at 169, 5 at 255, 6 at 393, 7 at 540, 8 at 692
  and 9 at 881, and 10 m at 1,212 m off Fiumaretta, where Marinella's survey stops short of that
  line; then the issue's shelf, 13 m at 2.2 km and 17 m at 7.8 km, level past it. The shelf alone
  gave 0.54 m at 243 m off Marinella, where the survey reads 5 m, and 1 and 8 m at 450 m and 1.1 km,
  where it reads 6.4 and 9.7. The floor is a function of the point alone, in + − × ÷ and sqrt
  (`sea-floor.test.ts` checks it against a read of every segment, which found an off-by-one in the
  bucket search, and that two tiles read the same bits at their seam). Built (2026-11-17), at the
  10,642 isobath vertices in the retired coast test region's sea away from the river lines and the raised rock it
  reads its line's depth to 0.00 m at the median, 96.7 % within 0.25 m (p1 −0.38, p99 +0.30 m), and
  every line a transect crosses to 0.1 m:

  | Transect | Depth by distance from the first sea point |
  |---|---|
  | Fiumaretta, x −10600, south | 4 m at 346 m, 5 at 622, 6 at 962, 8 at 1,207, 10 at 1,536, 11 at 1,788 |
  | the Magra's mouth, south from (−11300, −12775) | 3.5 m at the mouth, 6 at 480 m, 10 at 937, 13 at 1,621 |
  | Punta Bianca, x −12160, south | 10.9 m at 50 m, 14.0 at 300 m, then 14.9 to the region's edge |
  | Montemarcello, south-west | 8 m at 48 m, 15 at 343 m, 16 from 730 m |
  | the Tuscan sea, x −8300, south | 2.0 m at 100 m, 5.0 at 350, 7.0 at 700, 9.0 at 1,500 |
  | the islet at (−11810, −13624) | 0.4 m 2 m south of it, 5.3 m 20 m south |

  Off Marinella, x −9072, the floor lies 1.5 m deep 49 m from the coastline, 4.4 m at 215 m, 6.8 m
  at 470 m, 8.7 m at 900 m and 10.0 m at the region's south edge, 1,550 m out; the retired coast test region's sea
  cells are 9.60 m deep at the median and 16.0 m at most. The floor costs the tile pass 1.06 s
  over the retired coast test region's 695,649 sea nodes, 132 candidate segments a node on average (the build 8.88 s
  against about 7.7 s on the shelf before). Once the sea is carved, the ground under the piers'
  areas and the breakwaters is raised to max(z, their top) at every node a cell of theirs touches
  (`raiseAreas`, `firstCarving` in `build-grid.ts`), and no river line carves a raised node after:
  the Parmignola's line cut a jetty at its mouth 1.8 m, to −0.3 m at (−8767, −13111). All 1,502
  of the retired coast test region's raised nodes stand at their top.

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
  1.0–13.8 m under the 4 m reading (2026-11-21). On its own build the rule moved 2,107 nodes: 539,
  by up to 4.3 m, at Vezzano Ligure's mouths, 172, by up to 2.5 m, at Santo Stefano di Magra's
  (below), 1,249, by up to 0.5 m, at the Genova–Pisa's two by the play area's west edge (x −21000)
  and 117, by up to 0.2 m, at the Pontremolese's tunnel 377677709 north of Aulla, the only ones in
  the earlier parts; 25 rail pieces, and 6 roads under or by them (Via Aurelia under the
  Pontremolese by Santo Stefano di Magra by 1.6 m, the primary 1295717964 under Vezzano Ligure's
  junction by 1 m); Cesena, the L and the coast not at all.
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
  their joints stood at 24.0 and 28.7 m (21.3 and 25.0 m once the mouths took the face's foot); both
  now stand at 23.8 m. Rail and roads hold 18 such joints on Lunigiana (12 of the rail's) and none
  on Cesena, the L or the coast. The rule moved 1,994 of Lunigiana's nodes, 1,137 of them in the
  earlier parts: the Lucca–Aulla line's tunnel–bridge–tunnel by Aulla (221235472, 140772192,
  140772193) up to 1.4 m, its grade over the bridge 1.37–2.57–0.85% before, 1.54–1.62–0.77% now; the
  Pontremolese's joints at (−12130, 5131) by 1.8 m, and north of Aulla by up to 3.6 m, where the
  line climbed 0.83, 1.1, 1.1 and 0.26% through the tunnel 62120871, the viaduct's two pieces and
  the tunnel 92904197 and now climbs 0.69–0.70% all through (the joint of 1045531416 and 92904328
  stood at 89.5 m on this part's build); the A15's Galleria Calcinara (31135800, 136414830) by 3.1
  m, its bridge and bore now falling 2.3–2.4% all through, as its twin carriageway's (31135803,
  31135804) do, 1.4 m under it at their joints and 1.5 m at their north mouths (1.5 and 0.3 m over
  before); and two forest tracks by Equi Terme, whose 33 m tunnel 1181149122 climbed 19% to its
  joint with the bridge 1181149123 and the bridge fell from it, by up to 2.7 m (the ground under
  them by up to 9.1 m): 19 roads and 46 rail pieces.
- A chain of the rail that ends at a node only bridge or tunnel pieces touch (a switch in a tunnel,
  a crossover's switch on a deck, a dead end in a tunnel; `insideNodes`, `Spec.inside`) ends at no
  portal or abutment: it takes the level an earlier chain set at either end of its deck, else its
  other end's. North of Aulla a Pontremolese switch in a tunnel took the hill's 114.9 m and humped
  the line 5.5 m over about 700 m, the line being at 99 m there, and a crossover's switch on the
  second track's deck over the SS665 took the valley's 71.8 m and sagged that track 4.4 m. An end
  the play area's outline cuts (a chain's end with no id) takes its other end's level: the ground
  there is the hill over the bore or the valley under the deck. The Lupacino, cut 1,325 m in at x
  6700, took the hill's 528 m at the cut and fell 3.7% to its portal at 357 m; it now runs level
  from it. The SS63's bridge cut at y 13000 fell 17.9 m (15%) to the valley floor; it now runs level
  at 971.3 m.
- Within each pass, the next chain profiled is the longest one that touches a node an earlier
  chain already set, else the longest left. Elevations spread along the network from where it is
  pinned, so a short link is not pinned at both ends by chains fitted apart (a lane in Codiponte
  between two levels got a 93% straight line that way). Where a pass leaves a bridge short of its
  clearance over a road a chain fitted after it holds (`unmet` in `road-levels.ts`, 0.1 m under it),
  the pass is fitted again from where it began (`save` and `restore` in `profiles.ts`), the bridges
  now rising over that road from its natural level, as over a road of a later pass: up to 3 times,
  none on any pass of the earlier parts. The coast's A12 joined the carriageways across the seam
  (16.0 km to 22.5 km), longer than the A15's (17.6 km), so the A12's were fitted first, and the
  A15, pinned by its junctions, dipped only 4.4 m under the deck 84164887 where it needed 5.5 m: the
  deck stood 5.28 m over it (the other carriageway's, 27044892, had pushed it down first). Refit,
  the decks stand 30.0–30.4 m (6.6 m) over the A15 at its 23.4–23.8 m ground, the levels of the
  earlier parts' build (29.0–29.3 m), and the A15's viaducts at Aulla, 10 km on, keep theirs: a
  rule that raises every bridge over a road fitted after it moved the SS63's bridge at Comano
  1.4 m, over the lane check's bound, and one that put the road under every bridge first moved the
  A15's twin viaducts at Aulla up to 8 m.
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
  up to the formation's level: with the Vezzano mouths above, 10 places on lines 2, 4, 5 and 6
  changed grade 4% or more over 20 m, up to 7.47% (`railway.map-test.ts`), and the ATR 220's cars
  stood up to 0.075 m off the rail head on lines 2, 5 and 6's sharpest curves, Vezzano Ligure's
  west-throat crossovers ((−19650, −4234), (−19607, −4148)) and (−18715, −3262) (`consist.test.ts`).
  The junction's switches now stand at 24.8–28.2 m along the formation's climb (111646538's at 24.8
  m), no line's grade changes more than 3.48% over 20 m, and the cars stand within 0.030 m of the
  rail head. A track that diverges and is fitted before the track it leaves still ends free at its
  switch (15 switch ends on Lunigiana: 11 in Santo Stefano di Magra's yard, and by Aulla's,
  Sarzana's and Vezzano Ligure's stations and at (−17618, −3896)); a smoothing that read on past a
  chain's end over the natural profiles of the tracks running on, its weight shared among them,
  moved no level by 0.05 m once the tracks ran through (measured on the rail pass alone), so the
  pass has none. Nor does it hold such a chain back until the track through its switch is fitted:
  held so, 7 of the 15 ends took the through track's level and 8 still ended free, each waiting on
  another, 94 rail pieces moved by up to 0.3 m, and no check moved, nor the at-grade track's mean
  height off the uncarved ground (0.343 → 0.344 m; the rail pass alone, 2026-11-21). On Lunigiana
  the rule moved 12,126 nodes (up to 2.2 m, 0.34 m RMS), 1,216 of them in the earlier parts, up to
  0.8 m: 573 round Aulla's station tracks, 268 round Pieve San Lorenzo's sidings, 269 along the
  Genova–Pisa by the part's east edge and 106 north of Aulla; 378 rail pieces, 84 roads, 21
  buildings and 3 waters by them, 7 platforms, 20 parked spots, 53 lamps and 15 land-cover cells by
  Vezzano Ligure's station. On Cesena it moved 843 nodes round its station, up to 0.6 m (0.10 m
  RMS), 21 rail pieces, and the Sottopasso Ravennate, another road and a building by 0.1 m, and the
  walls along the track at x −273…−264 (5 walk and 21 drive segments for 7 and 23); the L and the
  coast not at all.
- A junction a road's fit sets stays within reach of each junction already set that a road not
  yet fitted leads it to (`junction-reach.ts`): that road's steepest grade (1.5× its class limit)
  over the way there, along it and on through joints no other road meets, or the ground's own
  climb between the two where that is steeper. A link fitted after both its ends were set is the
  straight line between them, however steep: east of Collegnago the fit of a road round a hill,
  one end pinned, left its free junction 3.3 m over the ground, and the 12 m unclassified link
  from there to the junction an earlier fit set climbed 53% where the ground climbs 18%; it now
  climbs 22%. A 55 m residential link at Giuncugnano went from 24.7% to its ground's 23.0%, and
  Sercognano's Via Vittorio Emanuele from 32–34% to its ground's 28–29%. So too of each level such
  a road keeps on the way there, at its grade: the rail's clearance over it (`limits`, `railLimits`
  in `build-terrain.ts`, issue #20). The junction 295750004 of the primaries 188216040 and
  1295717961, 3.4 m from the Pontremolese's bridge 617064928 over the primary 1295717964 by
  Vezzano Ligure, stood at 22.0 m, set by the primary fitted before it, and the road, dipping to its
  5.5 m from it, ran 2.27 m under the deck within the levels check's reach; it runs 4.87 m under it
  now. On Lunigiana the rule moves 399 nodes, by up to 2.6 m (0.75 m RMS): 176 in Sarzana's part
  at 7 places, 157 in Aulla's at 6, by up to 2.2 m, and 66 in Fivizzano's at 3, by up to 1.0 m;
  18 roads, the floors of 4 buildings by 0.1–0.3 m, the outline of a platform at (5076, 3632) and a
  paved area by it, 5 parked spots, 2 lamps, and the open mouth of a road tunnel at (−9737.8,
  4790.1), 1.1 m lower (2026-11-21). A road bridge over the rail keeps its clearance there too:
  each of its ends at least UNDER_ROAD (5.5 m) over the rail less what the deck may fall from the
  crossing to that end at its class's grade (`ROAD_PASSES`), so an end rises only where the deck
  could not clear the rail from it (`roadLimits` in `rail-levels.ts`, issue #24). By Pontremoli's
  station a oneway fitted before Via Ai Cappuccini's 16.9 m bridge 285979342 set the bridge's west
  end, the junction of the two oneways 215519481 and 542097006 4.9 m from the rail, at 236.9 m on
  the bank of the tracks' cutting, a pin the bridge's own fit could not raise, and the deck stood
  3.42 m over the rail 54568025. The junction stands at 239.5 m now, the deck 5.25 m over 54568025
  and 5.58 m over its twin 417607892: clear of the levels check's 2.5 m, short of the profiles
  check's 5.4 m, as the straight deck rises only 10% from there to its east end (241.2 m). Held at
  the full clearance at both ends, the junction stood at 240.3 m and the deck 5.82 m over the rail,
  but every bridge's end rose: Cesena's Viadotto John Fitzgerald Kennedy and Via Cavalcavia, which
  cleared the rail, by up to 4.4 m, with 405 terrain nodes. On Lunigiana the rule moved that
  junction alone: the three roads, 3 terrain nodes by up to 0.4 m at x −19592…−19560, y
  23884…23900, and the walls by the bridge's west end; Cesena not at all (2026-12-09). The rail
  keeps its own grade: the roads meet it at level crossings.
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
  over 100 m off its deck 23339993. They now leave their decks at 6%. With the profile rules below
  (`zAt` and a tunnel's bound from a road at grade of its own pass), on Sarzana's part they moved
  5,384 nodes, up to 6.2 m, 118 roads and 78 rail pieces (the twin tracks' bounds, `rail-twins.ts`);
  on the earlier parts the nodes and roads listed with those rules, and on Fivizzano's 2 nodes and
  the rail bridge 621942962 at (4952, 3617), by 0.1 m.
- Where the fit strays more than 4 m from the smoothed ground, the grade limit within 60 m is raised
  in 10% steps, up to 1.5× the class limit (`RELAX`), but for motorways and trunk roads, whose pass
  never loosens it (`relax` 1 in `ROAD_PASSES`, issue #19), as on an embankment: the A15's Parma
  carriageway at Calcinara, at grade over a dip the survey reads 13 m under its twin 12 m beside it,
  relaxed, climbed 8.5% over 8 m and 6.7% over 100 m into it and out. Junction-reach links take
  their pass's `relax` too.

| Pass (in order, `RAIL_PASS` and `ROAD_PASSES` in `profiles.ts`) | Grade limit | Smoothing half-window | Rank |
|---|---|---|---|
| rail | 2.5% | 100 m | 2 |
| motorway, trunk | 6% | 100 m | 0 |
| primary, secondary, tertiary (the SR445 is primary) | 10% | 20 m | 1 |
| unclassified, residential | 15% | 20 m | 3 |
| service, track | 20% | 20 m | 4 |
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
  grew its core from 5.55 to 6.5 m either side as far east as x −592, moving 4,878 of lucido's
  nodes 4–16 m off a road whose line and z were unchanged; and the 5.6 m SP59 di Vinca (303224617)
  was cored as its chain's 12 m road, cutting the bank 12.6 m above it at (52, −292) 17.5 m under
  the LiDAR (2.3 m now), where five houses at (45…54, −297…−275) stood on 9.4–14.4 m less base (a
  floor of 260.1 m, now 274.5). Where every piece of a chain has one width, its claim's box and
  writes are as before. The figures that follow were measured on PR #35's map (7ae0719), with each
  chain cored at its widest piece's width, and no tool in the tree measures them again. A core
  that stopped at w/2 + 0.5 left the outer node of most cells the carriageway's edge
  crossed on the hillside, so the drawn road leaned across with it: under a Panda in its lane more
  than 10% at 3.5% of 40,000 sampled positions and more than 20% at 1.2%, enough to roll an Ape
  over. With the wider core those shares are 1.1% and 0.5%, mostly at junctions and road ends. A
  core a whole cell wider (0.9%, 0.4%) cut road banks steep enough to paint as rock 2.5% more often
  (0.9% with this one), and a bank steeper than bare rock (50°) echoes: 17 of the 23 asphalt points
  of a 25 m grid over Monzone hear one (the spawn an echo 312 m away, 1.8 s, off a bank beside a
  road). The wider core also buries more of the narrow streams (under 4 m wide, which roads may
  write over): with a core a cell wider, 664 m of stream ran more than 1 m under the terrain against
  474 m before, and houses on a bank above a road lost up to 8 m of base (those above the SP59 by
  (50, −290)). At junctions the lower rank keeps the cell, so the main roads (motorway to
  tertiary) beat the rail and the rail beats the rest. But an approach's core past its deck's end,
  in its own chain or where a deck of another chain ends, yields to any other core whatever the
  ranks; behind the end the approach keeps its core (issue #19): the A15's approaches, rank 0,
  held the track 137475085 under the Parma carriageway 491154909 at 84.6–85.7 m, now 78.7–78.8 m,
  and the SP20 under 85957119 at 82.6–83.5 m, now 77.3 m, and lucido's rail bridge 140780342 held
  the track 140780582 under it at (−640, 496) at 209.3 m, now 200.1 m; Cesena moved 3 nodes so and
  the L 2.
- The tracks only the CTR has take, point by point, the elevation of the nearest running track
  (the old yards lie level with the line; Equi's sidings are 17 m from it), set right after the
  rail pass so a road crossing one is pinned to it there. They are written last (rank 5), into
  cells no road took.
- Grid nodes inside the wider streams (w ≥ 4 m) are protected (`wetOf` in `build-grid.ts`) but where at-grade track shares a
  `culvert:` vertex with the stream (the culvert a crossing at grade gets, `keepSpans`): within the rail bed's half width and a
  cell's diagonal (7.66 m) of it the bed is the track's, which holds the ground across (the Pontremolese's two tracks, 3 m
  apart, cross the Fosso della Righetta, a named stream sized 4 m, on a 4 m embankment with the stream's bed 7 m under the rail
  head: the track hung over a notch 7.4 m deep at (−20164, 24432), and water stood on the bed at 0.6 m³/s per km²; the ground there is
  now 252.3 m, the track's): no road
  writes them; so are a
  narrower stream's (within w/2 + 1 m of its line) under a road bridge's deck (its carriageway and
  1 m either side, between the deck's ends), where no road stands on the ground: an approach road's
  core reaches its full width past its end, and under the SP41's 12 m bridge at Pognana it filled a
  2 m stream's bed to the deck, where its spate then stood. At grade the stream runs in the road's
  culvert, and under the rail its channel dips under the bed ([section
  8](#8-water-under-decks-waterts)), so neither is protected. Bridges and tunnels write nothing;
  the ground under the decks is lowered once the grid is built (below).
- **Paths and steps** at grade follow the terrain as the game draws it (each vertex on the mesh
  under its point as shipped, a cell split along its south-west to north-east diagonal), but where
  they lead onto a path's or steps' bridge or into its tunnel (issue #19). Their bridges and tunnels are profiled last (`PATH_PASS`
  in `profiles.ts`, run by `path-pass.ts`), each chain from the levels set at its ends: the way it meets at grade (a
  fitted road's level), the deck of its OSM `layer` it joins, else the ground; under the rail at
  most the clearance below it. Each is fitted sample by sample (`ramps`), as a road at grade is,
  at the service and track roads' 20% (30% where the fit strays from the ground), over or under
  the ways it crosses (`road-levels.ts`: `maxheight`, else 2.5 m for a way only people use and
  4 m for one vehicles do, plus the 1.5 m deck), and straight between two pins it cannot meet
  within that grade (a stair). Unsmoothed, a deck is the line between its ends before the fit.
  A bridge's deck then spans between its humps, each sample raised to the lower of the highest
  before it and the highest after it (a bore keeps its dip, and so does a deck held under a way over
  it): fitted sample by sample, the coast's 153 m cycle footbridge 522153380 fell from 7.7 m over a
  driveway to 1.8 m and climbed back to 6.1 m over a footway, at 25–30%.
  Their decks write no cell, and no road takes a bound from a path's deck. A deck's end where a
  path or steps at grade leads on is left to the fit (`endLevel` undefined, `Spec.ends`), and that
  path is its approach (`path-approaches.ts`): it meets the deck there at its level and closes its
  offset from the terrain at its class's grade (`APPROACH_GRADE`: a path's 30%, `RELAX` × the
  pass's 20%; steps' 70%, the tangent of `WALK_SLOPE`'s 35°, a stair's 16–20 cm risers on 25–30 cm
  treads, where a path's 30% would stretch the station's 19.6 m steps at Aulla to the ground only at
  their top), straight between pins it cannot both meet; that stretch is written into the grid at
  the pass's rank, under every other claim, and the vertices it lifts pass the approach on to the
  paths at grade beyond them; a path fitted before one of its vertices was lifted is fitted again
  from it (fitted once, Aulla's path 717897182 stood 1.3 m over the steps 717897183 where they meet,
  and Fosdinovo's 1326730177 0.9 m over 1335936638). A road's level bounds an approach but never
  starts one: approaches are seeded from path decks alone, and from a pier deck's end where its way
  runs on at grade. A path deck's end stands on the deck of a road's bridge of its OSM level that
  it is drawn along, within a walker's reach of it (`footReach`: 3.9 m from a 5.2 m road's line)
  and the path's half-width, the deck's end included, as a sidewalk drawn as its own bridge starts
  flush with its road's (`deckUnder`): Pontremoli's footbridge 697178905, 3.2 m off the 5.2 m
  bridge 81988655 over the Magra, started 0.17 m before its deck and ended 3.52 m off it, a few
  centimetres past the 3.35 m the two half-widths made the reach, and both its ends took the bank's
  ground, 234.8 and 232.5 m, 4 and 6.5 m under the deck's 238.8 and 239.0, the footway leading on
  from its east end climbing 74% over 8.7 m, so that a walker along it never got onto the deck. A
  dead end stands on one of any OSM level, whatever their `layer`s
  (`deckUnder`'s `anyLevel`), else takes the uncarved ground: the sidewalk 1474250671 (`layer` 1),
  drawn as its own bridge along the SS62's 26498548 (`layer` 2) at Sarzana, fell 5.5 m in its last
  4.3 m to the ground at its dead end, 1.4 m from the sidewalk 1473703399 passing under it, which
  stood 1.48 m under it on its profile and −1.53 m on the ground, and now 3.80 and 2.87 m. The first
  `MOUTH` m (5.66) out of each joint keep the grid at the joint's level, and at a bore's mouth the
  hold is written ahead of every claim (the profiler's `mouth()` hook): the stream banks carved
  under the footbridges' ends had sunk them 2.5–3.6 m. Crossing over a fitted tunnel or under a
  fitted bridge, an approach is held at the breaking point and fitted again for its clearance
  (Cesena's 22776463 over the Sottopasso Cervese's bore), and the sample where it crosses ships the
  fit's level and is written into the grid; past a footbridge's end, under its deck, an approach's
  core yields to any other (`deckEnd` in `flatten`), as a road's does: the ramps' cores of Cesena's
  footbridge 683510421 held the ground under it at the deck's level, and the path 22776463 passing
  under it ran 3.5 m under its deck (4.5 m now). A building's floor (`z0`) reads the ground as it
  stood before the approaches' claims (`floors` of `tileByTile`, `floorsOf` in `floors.ts`), so
  the stairs to an underpass go down under it: on the grid they carved, Cesena's station (185180766)
  sank 4.8 m into its plaza, 1.0 m of its 6 m showing, and 68910735 and 1270896860 by it 2.9 and
  4.2 m, the footways to the underpass 43076054 running on its wall. Fitted at the terrain's
  level, the station's steps at Aulla Lunigiana (1388757323, 1388757324, 1388757327) stood 5.8,
  5.4 and 4.1 m over the underpass they lead into (1387000572), and now meet it, at 69–73%; the
  ramp 1408285960 went from 34% to 20%, a joint of Fosdinovo's path 1409723237 from a 7.7 m step
  to none, and 1339933984's step to none. Joints more than 0.5 m off their deck went from 68 of Lunigiana's
  189 to 0, from 17 of Cesena's 110 to 1 and from 4 of the L's 7 to 0. Lunigiana's other
  examples: the SS62 sidewalk bridge 1414943238 rose from 55.2 to 63.1 m, the old railway's
  footbridge joint 1339933985/1393381543 from 52.5 to 63.0 m, and the joint by Equi
  1181149127/1181149128 3.5 m; Cesena's footbridges keep their levels. A road tunnel under a path
  or steps at grade dips under it: Aulla's car park aisles drop 2.8–3.0 m, and Cesena's Secante
  (23130071, 23130300) 0.4–0.5 m.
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
  its stubs). These fits come first, and their claims before every other approach's, as the holds
  and the cores round a deck's ends held the ground under it at the deck's level: Via Mazzini
  (814776126) at Sarzana ran level with the Via Cittadella arch over it (814776124, 7.2 m), at
  24.6 m on its natural 20.3, and the path 205452561 under the A12's decks (205451511, 205451513)
  at 37.4–39.1 m on its natural 33.8–34.6, 2.25 m under them (0.67–0.74 m on the ground the game
  stands on); the A15's 10.2 m deck (374756512) at Santo Stefano di Magra stood 1.23 m over the
  steps 374756566 running 45 m under it at 6° by its north end (0.70 m on the ground), on ground
  the DTM reads 0.6 m under it, where a walk wall closed them (`map.map-test.ts`'s "walls: none on
  a road"). Via Mazzini now runs 3.50 m under the arch (2.58 m on the ground, where the arch's end
  node 2.4 m off it holds the mesh at the arch's 24.6 m), the path 5.27 and 5.97 m under the A12's
  decks, on the ground too, and the steps' profile 4.00 m under the A15's, but the ground 2.35 m:
  the A15's northbound carriageway 1514016673, at grade (OSM's `layer` 2, no `bridge` tag) for
  126.5 m between its Prati and Vezzano viaducts, holds the grid node 2.3 m off the steps' line at
  its 48.98 m (rank 0, 7.3 m core), which `deck-ground.ts` lowers to the slab's underside, 46.9 m,
  and a 5.4 m drop across the 2.9 m between its carriageway's edge and the steps is a wall the 4 m
  grid does not hold ([Checks and tools](#checks-and-tools)). A dip under a deck that lowered
  another road's core past its carriageway's edge cleared them on the ground by 4.00 m too, moving
  10 nodes on Lunigiana at 3 places, but its 5 m step at that carriageway's walkers' reach let a
  walker in the cut under the deck come up onto it at (−18771.4, −3701.9)
  (`under-decks.map-test.ts`), so the build has no such rule (2026-11-21). Fitted before the
  approaches out of a bore's mouth,
  the paths over the bore rise over it: Vezzano Ligure station's subway stairs 1419380930 and
  1419380931 stood 0.4 and 0.2 m over its stubs (1419380925, 1419380924) and clear them by 4.5 and
  4.2 m, and Aulla's footway 1311831119 clears the tunnel 1311831121 by 4.0 m (0.4 m). A road's
  bridge takes no bound from a path or steps at grade under it, its approaches keeping their level.
  None dips under the water within its core's reach (`coreHalf`, which its claim writes;
  `waterTopOf`: the surface, as settled, of a water whose bed reaches that far, or a lake's or a
  river polygon's): a crossing under a deck whose clearance would take it there, read under the
  deck alone (`under`), not at the steps past it, keeps none, and the path keeps the ground under
  that deck as before; one deck's bound 0.6 m under the water dropped all six of the path
  1134003774's when the guard read the whole path. The bank path 159053025 along the Canale
  Lunense, under Via Fonda's bridge (647881621) standing level with its bank (deck 19.2–19.7 m,
  bank 19.5 m, its clearance 15.3 m under the canal's 16.9 m), would have dipped to the canal and
  shipped its natural level 0.5 m over the deck; the coast's bank path 326011444 along the Fossa
  Maestra, 4 m under Via Bassagrande's bridge (463589363), at −1.53 m beside the canal near the
  sea's level. On Lunigiana, against the build before it (3bd7d0e2d848a48f), the rule, with a path
  deck's dead end standing on a road's deck beside it (above), moves 555 terrain nodes, by up to
  6.1 m (1.57 m RMS): 427 in Sarzana's part at 26 places, and 128 in Aulla's at 8, round the knot
  by Via Cospedo, the footway tunnel 717088463 and the covered car park's footways over its aisles
  (up to 4.0 m); 57 roads, the walls round them (walk +187/−166, drive +332/−299, and 4 drive
  segments by Via Mazzini in another order), 4 land-cover cells by Vezzano Ligure's subway, 1
  parked spot and 22 lamps; and Vezzano Ligure station's platform over the subway,
  cut in two (377 and 303 m²) where its stairs' approaches lowered the ground across its band, is
  one piece (714 m²). Two road tunnels' mouths bake anew: the service tunnel 376037643's at
  (−14489.6, −4827.4), open while the footway 1462688623 over it crowded its wall's room, now has
  a head wall carrying the footway over its mouth, and the aisle of Aulla's covered car park at
  (−12980.3, 5377.8) a portal 3 m in; Lunigiana's tunnels check reads 41 → 42 portals, 43 → 44
  head walls, 214 low mouths (215), open mouths 20 crowded (23) and 2 buried (0), and 29,768
  wall triangles (29,764 on the build before it; the check pins 29,716). On Cesena, with the
  junctions' reach of the rail's clearance above, it moves 922 nodes, by up to 1.9 m (0.38 m
  RMS), and the paths, footways and cycleways under its bridges and over the Secante; on the coast
  6 nodes, by 0.1 m, and the path 1379028354; the L builds the same (2026-11-21).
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
  which no chain of its approach's pass held, the residential 438625873 4.6 m; 16 of the 19 joints
  of Sarzana's part where a driver read a car past them off its level were these
  (`joints.map-test.ts`). Each other bound has its reason, measured on the build before it
  (2026-11-21): held as deep as such a corner may lie (4 × (|ux| + |uy|) m behind the mouth heading
  out (ux, uy)) across the whole core, the cells behind Fivizzano's 16 m underpass 145347886 dropped
  the nodes under the SS63's edges over it, 4.3 m behind each mouth, 6–7 m, and the node between
  them, which the junction there holds 0.4 m over the SS63's profile, stood through its ribbon,
  which read the ground at its corners alone then; read ahead along the approach's heading, the road
  out of its east mouth, turning 34° there, reached 1.2 m behind the face; held at the bore's floor
  where the bore climbs in from the mouth, the corner 2.3 m behind the underpass 378473973 stood 0.4
  m over the service 378473978 climbing out of it, and the mesh 0.12 m through its ribbon; held at
  the floor, the cell under the footway 1484690678, 5.5 m behind the east mouth of the service
  tunnel 376037643, dropped it 2.6 m, 1.7 m over the road in the bore; kept beside the bore too, the
  footway 1462688623, 3.7 m off the axis of its west mouth, lifted the road out of it 1.4 m. The
  rule moved, against the build before it, 303 terrain nodes at 125 places, up to 7.5 m: 214 at
  Sarzana's mouths, 44 at Aulla's, 22 at lucido's, 16 at Fivizzano's and 7 at Fosdinovo's; 14 of
  Cesena's nodes, 5 of the L's and 2 of the coast's; with them 17 buildings' floors or heights by
  0.1–0.2 m, three footways' vertices by 1.2–1.3 m (887058041 ending at a mouth, 1462688623 and
  1484690678 beside or over one), the stream 864556126 past the mouth at (−16023.4, −3853.9), 1
  parked spot, 4 lamps and walls round the mouths, and the mouths' bake below; and round 28 mouths
  the terrain mesh stood through the roads' ribbons less (out of Vezzano's 205452555 up to 1.8 m
  through the residential 109251723's over 14 m², then nowhere). Where a road at grade crosses over
  the bore within a cell of the mouth, a corner its carriageway's cells and the approach's share is
  held, and 64 nodes under 26 such roads stand 1.1–7.1 m under their profiles (the A12 and its slip
  roads at Sarzana's mouths, Via della Stazione over Pieve San Lorenzo's underpass, the A15 over
  Aulla's 311223875 and 85958292 mouths, and the SS63 junction over Fivizzano's west mouth): a car
  and a walker read such a road at its profile or the terrain, the higher, and its ribbon covers the
  hole. A grid of 4 m holds no face: such a corner is the approach's last metres' or the road's over
  it, and the joints' check reads the approach's. Read at its corners alone, a ribbon showed the
  nodes left beside the held ones at two mouths, so the renderer lays each ribbon on that surface
  between its corners too and the painted lines on the ribbon as drawn ([Roads at
  grade](architecture.md#roads-at-grade)): the SS63's centre line at its junction over Fivizzano's
  underpass sank 0.13 m under its own ribbon, which the held corners 3.7 m behind the west mouth
  tilt across the carriageway, and the footway 1462688623, following the held corner beside
  376037643's west mouth down 1.3 m, had the mesh 0.56 m through its ribbon (0.15 m before the
  hold); round the 427 mouths the mesh now stands no more than 2 cm through a ribbon, which shows at
  no zoom, and no line lies under its own ribbon (`checkLaid` in
  `src/render/__tests__/tunnel-checks.ts`). The footways beside 376037643 sank into the hold too, as
  a path at grade read its vertices' level off the finished grid bilinearly, which gives a cell's
  sunk corner a share where the drawn mesh, split along its south-west to north-east diagonal, gives
  it none: 1462688623's vertex 4.2 m from the west mouth lay 0.92 m under the mesh and 1484690678's
  6.8 m from the east one 0.96 m, and each climbed 1.16–1.18 m in a metre out of the dip (0.25–0.26
  m before the hold). Read off the drawn mesh at the point as shipped (`finishTerrain`), they lie on
  it and climb 0.33 m at most in a metre there; of the 47,794 vertices of Lunigiana's paths and
  steps at grade 11,205 lay 0.1 m or more off the mesh and 506 do now (the approaches' own levels,
  below), and of the 2,742 within 12 m of a mouth 67 climb more than 0.5 m in a metre (69 read
  bilinearly, 67 before the hold). Kept out of the hold instead (its vertices' cells never held,
  beside the bore too), each footway kept its level, but onto 376037643 from the service
  1579722847 at its west mouth the joints' check read a car 2 m past the joint 1.36 m off its way's
  level (14.53 m, its way 2 m before at 15.89 m), a misread the hold had fixed. A road over the tunnel or beside the mouth
  took that cell at its own level otherwise: at Pieve San Lorenzo's underpass under the station
  (756577583) Via della Stazione, a tertiary road over it 4.5 m from its south mouth, held that
  mouth 5.8 m over the floor, and Via Bugliatico, at a junction 4.2 m beyond the north one, 1.6 m
  over (its level there smoothed 1.6 m over the LiDAR's dip). With issue #17's rule both opened 0.7
  and 0.9 m over the floor; Gragnola's 52 m tunnel under Via Nuova, 1.2 m before, at its floor, two
  nodes beside its west mouth 5.1–5.3 m lower (163.4–163.6 to 158.3 m, the LiDAR 159.1–160.8 m), and
  the other road tunnels' approaches own their cells, 0.1–0.6 m from what a road beside them wrote.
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
  the lower of the road's surface and the ground at the face's ends) and its top. On Lunigiana 573
  roads in tunnels, 231 passages, 22,169 m and 69,838 wall triangles (the coast's part, issue
  #21, brought 46 tunnels, 619 m: 26 building passages (20 footways and paths, 6 service roads) in
  Castelnuovo Magra, Ortonovo, Montemarcello and Luni Mare, and 20 roads, tracks and paths under the
  A12's and the Genova–Pisa's embankments, the Luni subway 316839392 among them; their 40 mouths are
  14 head walls on 9 roads, 8 open under a house, 14 under too low a bank and 4 crowded, no portal,
  and 1,287 wall triangles; the part's terrain changes two earlier mouths, a portal, 1364364910's at
  (−18099, −1036), which became a head wall where the ground over it moved by up to 1.05 m, and an
  open one, from low to crowded; before the coast's and Pontremoli's parts 406, 153, 10,718 m and
  30,560, and with them 549, 221, 13,906 m and 39,282; the Cisa's part, issue #25, brought 24
  tunnels, 10 of them passages, 8,264 m and 30,556 triangles, with 24 mouths: 20 portals, the A15's
  Valico della Cisa's two south mouths at (−15870.3, 33502.5) and (−15897, 33512.3), those of the
  Cucchero, Polina, Montelungo and Punta Monte tunnels, 4 each, the last's two on the south-west
  side standing back 30 m, and a service road's 2 at (−20754, 27961) and (−20720, 27945), and 4 open
  ones, the tertiary 607875348 at (−22425, 27220) and the track 755443812 at (−16364, 30544), 2
  under a house and 2 under too low a bank; the Valico's bores run on under Emilia, so no mouth
  stands at the border, and no head wall stands in the part; with Pontremoli's part and not the
  coast's 527, 205, 21,551 m and 68,551, and 503, 195, 13,287 m and 37,995 before it. Comano's part,
  issue #23,
  brought 6 tunnels: the SS665's 36 m bore at (−2122, 18198), way 80936380, the only road tunnel,
  whose 2 mouths are portals, 4 building passages in Prota, Crespiano and Castello and a path under
  Cattognana's houses, 2 more mouths under a house; Pontremoli's part, issue #24, brought 97
  tunnels, 42 of them passages, 2,570 m and 102 mouths: 32 portals, 7 head walls, 1 buried, 10 under
  a house, 47 under too low a bank and 5 crowded, among them the SS62's three ways under the
  station's tracks, about 220 m, crowded at their north mouth and open at their south one, where an
  unclassified road at grade stands 8 m over the bore 3 m past its face; the A15's tunnels cut by
  the box's north edge, y 26000, had no mouth there until the Cisa's part continued them; before them 400, 149, 10,640 m, 30,408 and 457
  mouths, 42 portals, 44 head walls, 2 buried, 124 housed, 225 low and 20 crowded; 30,450 triangles
  on Bagnone's build
  before its streams' widths and the lakes' fix moved the ground over some bores; Bagnone's part,
  issue #22, brought 26 tunnels, 9 of them building passages, 343 m and 30 mouths, 19 under a house
  and 11 under too low a bank, every one an OSM way of the part's extract tagged `tunnel=yes` or
  `building_passage`, under the houses and arcades of Bagnone's old town and a few villages, and
  none a portal, a head wall, buried or crowded; before it 374, 140, 10,295 m, 29,768 and 427
  mouths, 105 under a house and 214 low; 29,764 triangles before the path pass
  fitted a path or steps at grade from its clearance, and 29,716 on the build before the same
  round's rail and water fixes, which moved the ground over 10 bores' ends and the Galleria
  Calcinara's profile, 31135800, by up to 3.1 m), and 627 mouths: 96 portals, 65 head walls and 466
  open, 3 buried
  (Vezzano Ligure station's stair stubs 1419380924 and 1419380925, sunk under the stairs over them
  since the path pass, and one of Pontremoli's), 146 under a house, 287 under too low a bank and 30
  for want of room (2026-12-10; 603
  mouths, 76 portals, 65 head walls, 462 open, 144 under a house, 285 low and 30 for want of room
  with the coast's part, before the Cisa's; 587, 96 portals, 51 head walls, 440 open, 138 under a
  house, 274 low and 25 with the Cisa's, before the coast's; 563 mouths, 76 portals, 436 open, 136
  under a house and 272 low before both; 41 portals, 342 open, none buried, 215 low and 22
  crowded before the path pass, its ground moving round three mouths; 43 head walls and 23 crowded while the paths at grade read the
  grid bilinearly: the footway 1462688623, sunk 0.92 m into the hold beside 376037643's west mouth,
  stood in its head wall's room; Sarzana's part, issue #20, brought 235 roads in tunnels and 304
  mouths, under the A12's and the A15's embankments, Sarzana's streets and Vezzano Ligure's tracks;
  with the mouths' hold behind them, above, the build before it gave 38 head walls, 7 buried, 211
  low, 25 crowded and 30,196 wall triangles: 5 of Sarzana's open mouths get a head wall and 26
  throats and boxes run 1–6 m farther in, to where the bank stands over them again). Before
  Sarzana's part 139 roads in tunnels, 67 passages, 2,875 m and 8,293 wall triangles, and 123 mouths
  (56 before Aulla's part, whose 80 tunnels brought 72, and 5 ends that are junctions in a bore left
  them): 24 portals, 3 head walls and 96 open, none buried, 27 under a house, 63 under too low a
  bank and 6 for want of room: the primary 81880660 at (−13591.3, 6129.1), the Barbarasco Parma bore
  85957081 at both ends, (−14275.0, 8330.2) and (−14250.4, 8386.5), the La Spezia bore's north mouth
  (−14244.2, 8424.2), each of the A15's twin bores' faces standing on the other carriageway
  (accepted: no rule for twin bores), the station ramp 1430018871 at (−12214.3, 6377.7) and the car
  park aisle 1452661267 at (−12980.3, 5377.8), whose face would stand on the covered aisle joining
  the two aisles' ends; the other, 1452913567, opens on a portal stood back 2 m at (−12965.8,
  5378.3), and Via Roberto Accorsi's north portal now stands at its mouth, no longer 38 m in. Before
  Aulla's part, of the 56, 12 had a portal: both of
  the SR445's 172 m tunnel by Groppoli, of the 196 m track south-east of Equi Terme (OSM 214324514),
  of the 147 m quarry track (424169576), of the 87 m path under the line at Equi Terme (1133296350,
  stood back 7 and 1 m) and of the 33 m track (1181149122), and the east mouths of Via Gioco di
  Sopra's 52 m under Via Nuova and the line in Gragnola and of a 16 m unclassified road under the
  SS63 (145347886); 2 with a head wall: the south mouth of Pieve San
  Lorenzo's 29 m underpass under the station (756577583), under Via della Stazione, and the west
  mouth of the 16 m road under the SS63, where the SS63 passes over lower than a portal's top; 42
  open: four roads under rail bridges (the SR445's 7.7 m by Gassano among them), Pieve San Lorenzo's
  north mouth (the ground over its end 4.83 m at most), Via S. Nicola's 19 m in Gragnola and an 11 m
  path (757045013), whose cover the map's ground does not hold, and Via Gioco di Sopra's west mouth,
  a garage standing over the tunnel 1.5 m in, and Fosdinovo's 28, the mouths of its 24 roads in
  tunnels, all covered alleys and lanes in its villages (Giucano, Pulica, Fosdinovo, Bardine,
  Castelpoggio, Caniparola, Ponzanello, Canova and Ceserano): 13 under houses and 15 under too low a
  bank, so it adds no portal or head wall. Cesena has 76 mouths (70184534's end where 70184520 runs
  on through the bore is a junction, no mouth), 6 with a portal (the Secante's four and Via del
  Tunnel's two), 4 with a head wall (Via Spadolini's two, beside its cycle path's own tunnel, the
  Sottopasso Cervese's east mouth at (757.4, 622.3), buried before its approach cut it, and the car
  park ramp 68296970's north mouth at (594.1, 599.6), at its square's level before issue #20), 66
  open: 2 buried (the Sottopasso del Mare's at (1932.9, 46.5) and the Sottopasso Ravennate's south
  at (−15.8, 878.2), whose ends under the rail keep its clearance, 5.2 and 5.9 m under the roads
  meeting them; issue #127), 46 under houses (the centre's arcades and covered ways), 14 under too
  low a bank (the Sottopasso Cervese's west mouth and the Sottopasso Ravennate's north among them,
  their ends risen to the ground their approaches lead on over) and 4 for want of room (the cycle
  path's 2, and the path 43076054's two under the station, cut by their approaches to 0.4 and 1.0 m
  under the ground, where a portal's face would stand on another path); 18,480 wall triangles
  (18,365 before the ramp dipped, 18,529 before the mouths held the cells behind them). The L has
  12, 3 with a portal, 9 open (1 under a house), 645 wall triangles (655 before the mouths held the
  cells behind them; Equi Terme's footway underpass 1133296350 now rises to its approach 1306844336
  at 264.2 m). A part's road tunnels need nothing more: the build finds and bakes their mouths in
  any region, and `src/render/__tests__/tunnels.map-test.ts` (with its Cesena, L and coast twins)
  checks every one drawn, finds again by geometry why each open one is open, checks the roads at
  grade round each mouth lie over the terrain and their painted lines over them, and pins each region's
  counts of roads in tunnels, passages, metres, wall triangles, mouths, portals, head walls and open
  mouths by reason, so it fails until a new part's are looked at and pinned. A bore's wall triangles
  are cut where the ground over its sides crosses its springing or foot, so they follow the ground
  beside its mouths: with each approach cored at its own width, 13 of Lunigiana's 59 tunnels changed
  theirs, 3,459 → 3,574 in all, and the L's 633 → 650. The coast's are pinned at 6 roads in tunnels,
  4 passages, 83 m, 226 wall triangles, 4 mouths, no portal, 1 head wall, 2 open under too low a
  bank and 1 with no room. That last one is underpass 205932312's south mouth, under the A12 by the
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
  written into: 823 vertices, 19.0 KB of the JSON line (223 vertices before the CTR).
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
  Magra's yard throat, leaving their switches at over 15°, stood 0.4–0.7 m apart within 6 m: 54
  pairs of tracks stood over 0.3 m apart on Sarzana's part's first build (Via Termo's hump above
  among their causes), 3 before the rail ran on through its switches (the two at Vezzano Ligure's
  west junction above, 0.30–0.31 m), 1 before a deck bent to keep to its twin, and none now. A deck
  ships straight between its ends, but where that line breaks a twin's bound inside it by more than
  the bend tolerance (`RAIL_TOL`, 0.03 m) it bends, at the bound the line breaks most, at the
  bound's level, and so on either side until no line breaks one: the fewest straight spans that keep
  to the twin, between knots (`deckKnots` in `lifted-runs.ts`). At the triangle's north apex the
  Pontremolese's up track and the link's leave one switch (687047798, (−17850, −2583)) side by side
  on decks, 1045531422 and 1045531424, and the Pontremolese climbs from there to fly over toward
  Vezzano Ligure (its next deck, 86258947, is OSM's layer 2) as the link falls to the Genova–Pisa,
  each on one deck from the switch's approach (442 m at +0.6%, 814 m at −0.5%): shipped straight,
  the bounds the track fitted first put on the other's samples held in the fit but not in the deck
  shipped, and the two stood 1.00 m apart where they part, (−17909, −2698) (1.97 m before the
  mouths' and the joints' rules above). The link's deck now climbs with the Pontremolese's at 0.7%
  for its first 88 m, within 0.1 m of it, and falls at 0.6% from there; its other track's, one 608 m
  deck (237201708), bends likewise 89 m from the switch. Shipped as fitted instead, the link held to
  the climbing track and then fell at the grade limit, its grade changing 4.18% over 20 m there
  (line 1), and shipped straight between its OSM joints (1045531422 and 1045531424 end 97–103 m from
  the switch) it stood 0.42 m off, set 237201708 0.56–0.61 m off its twin, and stood line 1's cars
  0.063 m off the rail head at the Magra bridge's west end. On Lunigiana seven decks and bores bend,
  three of them by less than the 0.05 m the map's 0.1 m rounding drops; the rule moved 13 rail
  pieces, all by the triangle's north apex and the link at Santo Stefano di Magra (1045531424 and
  237201910 by 0.96 m, 237201708 by 0.93 m), 119 terrain nodes by up to 0.5 m (0.20 m RMS) under and
  beside them, 6 roads by them (Via Pedemonte 1423036801 by 0.5 m, Via Alcide De Gasperi's profile a
  sample more, the rest by 0.1 m), two buildings' floors by 0.1–0.2 m, two parked spots and the
  drive walls at (−17096…−17068, −1276…−1200), all in Sarzana's part, and Cesena, the L and the
  coast not at all. Measured offline on the rail pass alone (2026-11-21), the earlier fits round the
  switches each mended some places and broke others: smoothing a cut window's end along its
  least-squares line, the smoothing reading the raw ground on past a switch, and binding tracks up
  to 8 m apart as one formation. The first rule moved 43 of Lunigiana's rail pieces and 452 terrain
  nodes, by up to 2.4 m, with the walls and a parked spot beside them, along the Pontremolese by
  Aulla and the sidings at x 4900–5370, and on Cesena 18 pieces, 863 nodes (up to 0.5 m), a platform
  and 28 lamps round its station and two underpass roads by 0.1 m; the formation rule moves 10 of
  Cesena's rail pieces and 311 terrain nodes round its station, by up to 0.2 m (0.10 m RMS), and its
  "Sottopasso Ravennate" under them by up to 0.4 m.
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
  under that). The bridge stood 0.85 m over the loop; it now stands 5.86 m over it, its deck 5 m
  higher (143.0 m falling to 139.2), and the loop leaves it there and falls round to pass under it
  at the ground. A bound from a road fitted before reads its level on its profile as written, the
  bends between its vertices kept (`zAt` in `profiles.ts`, issue #20): read on the chord between its
  OSM vertices, the A12's 420870862, three of them over 1.4 km, stood 17.6 m over the track's tunnel
  205932308 at (−16017, −3846), where its fit dips to 11.3 m, and the tunnel, bound 5.5 m under the
  chord, ran 0.90 m under it. With the two rules beside it (bounds held within the grade, above; a
  tunnel under a road at grade of its own pass), it moved on Aulla's part 63 nodes and 8 roads: 16
  nodes, up to 2.7 m, and the footways and steps 1311831120, 1311862946, 1311862947 and
  1311862952 (up to 1.7 m lower) round its footway tunnels by Via Cospedo at (−15348, 4933), where
  the knot 1311831120/1311862950 now clears 2.5 m, and 47 nodes and the primaries 81880655,
  81880660, 169014781 and 169014782 at (−13550, 6120) by 0.1 m; on Cesena 359 nodes, up to 6 m, and
  22 roads (the car park ramp below, the Viadotto Pontescolle's 26154028 and 26154029, 2 m); on the
  coast 863 nodes, up to 3.6 m, the A12's 205903779 and 596517075 and the path 1379028354; and
  nothing of the L's. Each bound holds on its own road's samples (`on` in `profiles.ts`): where a
  chain crosses itself, the chain's nearest sample may lie on the other level, and the bridge's
  bound lifted the loop to it. And it holds at the profile samples on both sides of the crossing
  (2 m either way), as one at the nearest sample left 0.1–0.2 m short between samples. Inside a
  bridge or tunnel it holds at both ends along the deck's slope (`tilt` in `profiles.ts`), so a
  climbing tunnel's far portal keeps its level, and bounds on one sample keep the strictest (several
  crossings under one deck). A bridge's `min` bound that the deck so carries to its ends holds at
  its own sample instead, the deck humping over it (`deckKnots`), where the fit leaves a road
  within 60 m of the ends past 1.5 times its pass's grade plus 0.0125 and past the ground's own
  climb over 8 m (the map check's bound): only the decks that leave it so hump (`fitHumped` in `deck-humps.ts`), and only the
  stretch within 150 m of them is fitted again, between the first fit's levels (a chain is one fit,
  and the A15's, refitted whole for a deck at Sarzana, moved its viaducts at Aulla 10 km on up to
  7.7 m; a window from the first such deck to the last would refit and hump a deck 3 km on that
  needed none). The A12's overpass 160009179 at
  Carrara, 187 m straight over the motorway 109 m along, stood its north-east end 9 m over the
  ground and the 59.5 m tertiary 1022894442 on to the roundabout climbed 18.8% (a tertiary road's
  10% relaxed to 15%); humped, the deck climbs from 4.4 m at its south-west end to 14.2–14.9 m over
  the A12 and falls to 8.8 m, and the link falls 6% from there to 5.2 m. In the Lucido valley the
  rule dropped the residential 328463362 1.2 m
  under the bridge 328463361 at (1643, 3286), from 4.36 to 5.52 m below its deck, and Via Gioco di
  Sopra in its tunnel under the tertiary 1001748732 at (−1661, 3550), from 5.27 to 5.57 m. In Cesena
  the least clearance under a road bridge went from 1.25 m to 5.50 m (3.92 m under the Ponte Europa
  Unita, over a road tagged `maxheight` 2.4), and the Secante's tunnels run 5.41 m or more under its
  streets. Both maps' checks (`profiles.map-test.ts`, `cesena.map-test.ts`) read every road bridge. One
  Cesena tunnel keeps less: Via Giovanni Spadolini's 166880964 runs 5.1 m under two service roads,
  its ends pinned by junctions. A bound holds across the other
  road's carriageway, not only on its centreline: every 2 m while within the other road's w/2 of
  its centreline and 2 m past, from its level beside each point; a bound at a deck's end holds
  there alone.
- **Twin carriageways** (`TWINS` in `road-levels.ts`, issue #19): two carriageways of one road (a
  motorway's or a dual carriageway's two oneway ways, each its own chain) that overlap in plan at
  grade keep within 1.5 m (`ONE_LEVEL` less 0.5 m) of the twin's fitted level where they overlap,
  and a deck or a bore of one that overlaps its twin is held at both its ends within that of the
  twin's level beside them. The A15's carriageways by Aulla, 136455102 and 491154922, stood
  0.74–2.63 m apart in level and now −1.43…0.46 m; at Calcinara 31135803 and 136414830 stood
  4.65–5.63 m apart and now 0.45–1.54 m.
- The bed against the LiDAR (every 2 m of at-grade line, leaving out the 4 m+ gaps of streams):
  0.26 m off at the mean, 0.10 m at the median and 0.86 m at p90, 432 m of the line more than 1 m
  off (before these rules: 1.18, 0.87 and 2.77 m, 2 932 m). Its grade changes by at most 3.4% over
  20 m (a vertical curve of about 590 m), at 4 places by more than 2% (42 before).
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
  is its 1.6 m cut, 5.4–5.6 m under the decks. A hold of the whole cell's corners (the hold's first
  form, which the coast's part shipped) kept the path 215212848's node (−18716, 22508) at 213.5 m
  under the west end of the rail bridge 171462124 where the first metre of track stands on the
  triangle that reads it, 6.4 m under the rail, and the track stood 1.5 m over the ground there;
  the bed raises it to 219.9 m again.
  Within 6 m of a level crossing the road decides. The terrain stood up to 0.84 m over the rail by
  Via Riolo, where two tertiary roads (rank 1) keep the cells beside the line; a corner of a cell
  the line clips lies up to 5.7 m off it, outside the profile's 4.3 m core, and one stood 7 m
  under the track in the Aulella's carve north of its bridge. A run-out's at-grade track (section
  9) gets the same caps and floors beyond the play area alone (`BedLine.writes`), so no node in
  play moves for it. On Lunigiana the pass lowers 5,191 nodes, at most 4.8 m, and raises 138 (the
  build prints them as `bed`, 2026-11-18; 3,040 and 72 before Aulla's part, 2,902 lowered before
  the run-outs). On lucido, when the bed came in with the
  trains (#61, 2026-10-29), it lowered 2 050 nodes, 25 of them by more than 0.3 m: 4.0 m on the
  slope of the cutting west of Equi Terme at (920, 756), a corner 4.7 m from the centreline, 1.5 m
  at the Ugliancaldo tunnel's east portal, up to 1.3 m by Via Riolo. 4 of those 25 lay under a
  carriageway (up to 0.8 m, under the tertiary 183923158 beside the line by Via Riolo): there the
  road's ribbon stands over lower terrain at its edge. It raised 43 nodes, 27 of them by more than
  1 m, none under a carriageway: up to 11.4 m at (16,
  368), the abutment of the rail bridge 140780349 over Via delle Cave and the Lucido, which the
  river's carve (its gravel bed, outside the protected water) had cut 11.3 m under the LiDAR.
- **Ground under the decks** (`deck-ground.ts`, issue #92): the bare-earth model has no decks, and
  nothing else writes the ground under one, so it reached into them: more than 4 m from an end on
  125 of Lunigiana's 219 decks on `main` (93 of its 167 road bridges, 32 of its 52 rail bridges), 49
  of Cesena's 56 and 32 of the L's 57. On the SP59's bridge by Vinca (310573976, at (1003, −1884))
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
  ways mid-span (24 of Lunigiana's pieces, 27 of Cesena's, 13 of the L's), and a joint is no end.
  Two decks leaving one vertex the same way stand side by side, a switch or a fork at their end with
  the line at grade behind it, an outer end of each: Santo Stefano di Magra's yard tracks over the
  road tunnel 99395994 leave their switches each on its own deck, and read as joined there they kept
  no end run, so the ground at the switch at (−17647.4, −2269.4) fell 1.4 m under the loop 377677815
  leaving it at grade, 1.07 m under its track (`rail.map-test.ts`). The rule moves 3 of that switch's
  nodes on Lunigiana, by up to 1.4 m, and 13 of Cesena's, by up to 1.6 m, where the footways'
  decks leave the Ponte del Risorgimento's end beside it (−570, 48) and where Via Ugo La Malfa's
  and Via Corradino Fabbri's decks part (1860, 148). Read on `main`'s build, the slab first stood clear more than 4 m from
  an outer end on 120 of Lunigiana's decks, 24 of them nowhere, up to 20.4 m in (the rail bridge
  621942962) and 19.1 m on a road (260987314); on 43 of Cesena's, up to 143 m of the primary
  70194399's 246 m, an OSM bridge drawn over a bank; on 26 of the L's, up to 12.8 m. Past 4 m the
  pass now lowers the ground under all of them. The pass is exact: the mesh and the deck's planes
  are linear on each triangle, so on each one the slab reaches over it holds the corners of the
  slab's part of the triangle under the plane, lowering the triangle's corner that weighs most there
  first, just enough and at most 0.9 m under the plane, floored to a whole decimetre, as the file
  ships the nodes, so the walls and parapets are traced on the shipped terrain. A deck with a
  cross-section between its end runs left in its slab (the lowered ground cleared some in an end
  run) is laid again over the new stretch, until it lies still. A road's or the rail's core holds
  its nodes only behind a deck's ends (its approach): abeam of a deck, between the lines across its
  ends, a core is an approach's reaching past its end, beside or under it. Abeam of a deck is
  between the lines across one of its segments' ends, or outside a bend, past one segment's end and
  before the next one's start (`abeamOf`, issue #20): abeam of neither of the two segments about the
  14° bend of the tertiary bridge 23277539 at (−15613.6, −6220.8), a node 6.5 m off it counted as
  behind the deck's end, where the SP331's core beside the deck held it 1.7 m over the deck, and the
  ground stood 0.87 m under its top, in its slab. Lunigiana's pass lowers
  1,522 nodes, at most 4.5 m (the build prints them as `decks`, 2026-11-18; 668 before Aulla's
  part, the deepest by 3.8 m at (1840, 11124), the end of a 12 m footbridge (1161691572) climbing
  60%, which no chain profiled then; 735 while each road chain was cored at its widest piece's
  width, 618 before Fosdinovo's part, 208 of those 618 by less than 0.5 m). Cesena's lowers 462, at
  most 2.4 m (510 and 5.2 m at (−676, −568) before the paths' decks were fitted), the L's 113, at
  most 1.8 m (118, and 132 with the widest cores), under Via delle Cave's bridge, and the coast's
  261, at most 2.9 m. The SP59's bridge now has the ground 0.12–0.92 m under its top
  along its first 4 m and clear of its slab past them, and Via delle Cave's 0.12–0.81 m under its
  top along its south end
  run and 1.03 m or more under it past 4 m from its ends. Beside the nodes, Lunigiana's map moves a
  vertex or two of 12 roads at grade where they meet a deck's end, by up to 1.6 m (they follow the
  ground), 6 buildings' floor or height by up to 0.6 m, 16 streams' floors under decks by up to
  0.54 m, two wall lamps with their buildings, the west end of Minucciano-Pieve-Casola's platform
  by 1.1 m (its lamp pole 5 cm), and a parked spot at (−40.3, 346.2) that now takes a truck;
  Cesena's a vertex of 24 roads, by up to 3.9 m, and the L's one road, 2 buildings and a stream. A
  first cut, capping every corner of each cell the slab reaches over as the rail bed does, lowered
  1,204 nodes and cut a hillside 11.2 m at (2944, −88), 7.3 m off a track bridge whose slab only
  grazed that cell; digging as deep as it took made a 6.1 m pit in a stream's bed by an abutment.
  `deck-ground.map-test.ts` checks every deck of Lunigiana, Cesena, the L and the coast ([Checks
  and tools](#checks-and-tools)).
- Every bridge and tunnel is profiled, the paths' and steps' last (above), but a pier, which the
  path pass leaves out: its deck is set vertex by vertex, at its water's level and 1 m
  (`pierDeck`, [section 3](#3-features-featurests)); the ground under it is lowered as under any
  deck (on the retired coast test region, under its piers and bridges together, 361 nodes, 3 m at most, before the
  paths' decks were fitted; 261 and 2.9 m now).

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
a service road), 0.65 m under its deck, and a spate stood on the deck's verge. On Lunigiana 8 such
ends stood less than 2.5 m under a deck (that one; 1282035813 0.70 m under Via Caduti del Lavoro's,
814831531 0.50 m under Via Falcinello's, 238380854 and 238380857 1.00 and 1.31 m and 214322146
1.80 m under tracks', 864718916 1.94 m and 205903798 2.44 m); capped, they and the water after them
lower 324 terrain nodes outside the river polygons by up to 2.0 m, along their channels. On the
coast the Canale Fossa Maestra starts 1.1 m under Via Carlo Fabbricotti's bridge (188955448), and
112 nodes go down by up to 1.4 m; Cesena and the L hold none. The deck's clearance wins over a
junction: a way ponded up to the water it joins and capped under a footbridge near its mouth ends
under that water's level, as the water after a cap falls on from it (`capUnderDecks`), so the
junctions where a water's end stands more than 0.1 m off the water it joins went from 153 to 156 on
Lunigiana with issue #20's water rules (the stream 791364133 at Aulla ends 2.1 m under the Magra's
74.7 m, where it rose 72.6 → 74.7 over its last vertices before, and 214322146, capped under a
track's bridge, 0.3 m under the Solco di Equi it joins), and from 1 to 4 on the coast, each 1.0 m
(the plain's ditches by (−11360…−11084, −11192…−11064)); Cesena holds none. Lunigiana's stood at 157
once the issue's other fixes were merged: the merge added two ends under the Vara, which took the
Magra's 25 m class (the ditch 819040162 and the 4 m stream 789356439), and took 135653583's step.
With the perched drop held at the level of the water a stream flows into (below), they go from 157
to 64 (the ends under the water they join from 102 to 9, those over it 55 as before; the vertices
standing over the one before them from 55 to 54, as 797866088 at (−1842, 4774) no longer steps 0.6 m
back up) and the L's from 9 to none; the coast's 4 and Cesena's none stay. A bridge stands its 2.5 m
over the water a walker on it could reach in a spate, which a deck over backwater that ponding held
up would not. At-grade road crossings imply a culvert, where the water dips 0.3 m below the road
(the two fords over the Aulella, at and below Codiponte, are such crossings). Water left perched
more than 1 m above the terrain (streams that end at a road cut) drops to the terrain, except inside
a wider channel it flows into or in a lake's water, whose carved beds lie under it, and there only
while it still runs downhill (a stream dropped into a river's carved bed never steps back up): the
Canale Doglio through the 18 m² lake at (2934, −2611). Within the reach (`reachOf`: its gravel bed's
half-width, or its own where wider) of a water no narrower than it that it flows into, a river it
joins or the way it continues into, any sample the drop takes drops no lower than the level it meets
that water at, as in a lake's (issue #20). Dropped to its own top there, a stream stood under that
water where they meet. Once the Vara took the Magra's 25 m class, its carve reached the ditch
819040162 at Fornola on its bank, 14 m off the Vara's line; dropped there, the ditch's samples in
the Vara's channel no longer ran downhill and fell on to their own top on its floor, 12.5 m, half
their depths' difference (0.75 m) under the Vara's 13.3 m. A way dropped into a hollow before the
way it continues into had its last samples, within 1 m of their own top, pulled down to the dropped
surface: 789354818, by (−18769, 7946), met the way after it (789354814, of its size) 0.7 m under its
start (288.14 m, 288.88 there). On the issue's merged build 102 ends on Lunigiana met the water they
join 0.2–2.1 m under; the level holds 93 of them, those 0.2–1.1 m under: 42 tributaries' mouths (21
on the Aulella, 7 on the Lucido, 5 on the Magra, 4 on the Taverone, 2 on the Vara, the ditch among
them, and one each on the Rosaro, the Fosso di Farneta and a 2 m ditch) and 51 ways' ends where the
way their stream continues in starts (24 of them a wider class, 27 one of their size); and the L's
9, on the Lucido and the Aulella. The level is read where they meet: read at the nearest point of
any wider water, it held a stream up beside the steeper sibling it runs down with (788514911 by
788514912), 1.6 m over the way both continue into. It holds in the reach, not in the channel (w/2 +
1 m) alone: held there alone, the stream 797866067, dropped to its own top on the Aulella's bank
between its channel, 7 m off its line, and its reach, 13 m off, under the Aulella's level, still
ended 0.5 m under it. Every water drops before the pieces flowing into it read its level
(`downstreamFirst`): dropped after them (the widest first, ties by index, which takes a ditch before
the way of its size it continues into), a way held 180 samples of the ways before it at its level
before its own drop, more than 1 m over their top, and the ends over the water they join went from
55 to 209. A narrower water's level is no such floor: where a 4 m stream flows into a 2 m way, the
way keeps its level in the stream's wider channel, over the bed the stream's carve lowers there, and
the 4 m streams 501653280 and 797865829, held at it, stood 1.0 and 1.4 m over their own top. Only
the water's lines move (`pnpm map-diff`: the water alone). On Lunigiana, against the merged build
(82a436ea658e8df0), 447 of the 2 m samples of 147 pieces go up, by up to 1.02 m, and none down;
shipped, 129 pieces change, 230 of the vertices they keep go up by up to 1.1 m and none down, and
the line kept within `LINE_TOL` of the samples (`waterLine`) picks other vertices on 66 of them (66
dropped, 47 added). On the L 9 pieces change, 14 vertices up by up to 1.0 m, and the line picks
other vertices on all 9 (13 dropped, 6 added), as with only the wider waters' levels held; the coast
and Cesena build the same. Of the 9 ends still under on Lunigiana, two are a deck's caps (791364133
2.1 m under the Magra, 214322146 0.3 m under the Solco di Equi), five dropped under the level of the
water they join before its reach, where the ground before it lies under that level (790365012 0.8 m
under the Fosso di Parmola, 788514332 0.7 m under the way it continues into, 790365069 0.6 m under
the Fosso di Fossa Cieca, 791364331 and 1312816849 0.2 m under the way it continues into and the
Magra), and two are those 4 m streams, 1.0 and 1.4 m under the 2 m ways. Nor do those ways drop
there, as in a channel they do not flow into: dropped, 501653277 left 501653280's 2 m sibling
501653278, which ends with it, 1.0 m over it instead. A lake's water stands within 1 m of its level;
higher, a surface inside its outline is the stream's on the bank, and drops no lower than the level,
where it meets the lake's. The Canale della Fola runs into a pond 570 m from Arlia at its ground,
1.7 m over the level the pond's outlet caps it at (its lowest edge node, down the outlet's cascade),
and its last sample there, over the cascade carved 4 m under it, stood 3.4 m over the ground; it now
meets the pond at its level. Two streams into ponds by Agnolo drop to their levels: 791367422 up to
1.4 m on the bank its pond's outline reaches up, and the Rio di Antigo to a level 0.4 m under its
own surface leaving the pond, where it steps back up. A sample after a dropped one stands no higher
than the dropped surface while its own carved ground lies under it, except in a lake's water; where
the ground rises past the dropped surface the stream keeps its own (way 791364133, past a path at
grade). The Arcinasso stepped back up 1.0 m at (−8592, 4954) and way 1430400928 0.1 m into the
Magra's gravel; fixed (issue #19, for every part), Lunigiana's samples that rise over the one before
fell from 13,507 to 56, on 34 pieces, none in a river polygon (7 were), and 13,403 vertices on 3,276
pieces lie lower, by at most 1.3 m; Cesena's water is unchanged. A perched sample after a dropped
one dropped to its own top, wherever that stood: a stream falling into the Magra's polygon by
Caprigliola (way 789354420) dropped its samples each to their own over the bed the polygon's carve
left rising under them, and stepped 0.1 m back up (32.5 m after 32.4 at (−16584.6, 2908.5)); held at
the dropped surface too (issue #20), and with the settling at rest, Lunigiana's vertices that rise
over the one before go from 74 on 42 pieces to 51 on 35, the coast's from 4 to 3 and the L's stay
none. A stream's dead end where its dropped culvert begins under at-grade track is cut back along
its line (`clearOfTrack`), to stop w/2 + a margin off the track: 1 m plus a cell's 5.66 m diagonal
for a stream 4 m wide or more, else 2 m. A stub within reach all along is dropped, and the line it joined is cut back in its turn
(`clearOfTrack` runs again until none is dropped): OSM ends the Canale del Pratello at Filattiera with a 0.6 m way
(1263508741) 4.5 m off the Pontremolese's switch at (−16202, 19231), joined to the stream (1263508739), which was kept, its
joint no dead end: the carved bed stood 1.2 m under the rail head. The stream now stops 4.0 m back (`streamEnds`). The build
lists the cuts as `streamEnds` and throws on one
past twice that reach: six, all in Aulla's part, the Fosso di Vezzale's 842172309 and 842172310 by
5.5 and 3.0 m, the Canale Manarola's 842172313 and 842172315 and the Canale del Piccardo's
1452819624 by 4.5 m and 1452819622 by 8.5 m. The line hung 4.54 m over the Manarola's bed at
(−14178, 11509), and the Piccardo stood 0.22 m deep on the rail bed at (−13423, 9190) at 1.72 m³/s
per km². A stream under a bridge's end is no culvert under its approach (`bedOf`): 38 of Lunigiana's
floors and 1 of the L's moved, by up to 4.2 m (789355109). The grid is then rounded to 0.1 m and
stored as integer decimetres. The capping and settling read no terrain and run before the grid is
built (`capUnderDecks`); the re-carve runs in each tile's window, which then reads the terrain under
the water samples of its own cells before rounding; the culverts and the perched drop run on those
readings once every tile is built (`dropPerched`).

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
  - **0, Lucca–Aulla**: 139 pieces, 25,880.1 m from the outline at Pieve San Lorenzo (6700,
    3423.2), in the Galleria del Lupacino, to Aulla Lunigiana's track 4, its stop 13949044083 at
    (−12215.7, 6354.9) on OSM way 426008617, a terminus. Its speed limits are OSM's `maxspeed`,
    pieces with one limit merged: 140 km/h through the Lupacino to s 873.7, 85 to Equi Terme's stop
    (s 5979.9), 80 to Gragnola's track-2 stop (s 12016.8), 85 to s 22904.5 and 75 to s 25861.4;
    the last 18.7 m (1571417875) carries no limit. Before Aulla's part it was 102 pieces, 16,854.7
    m, to Fivizzano's west edge by Rometta (−5300, 4621.2).
  - **1, Milano–Livorno**: 246 pieces, 60,239.4 m from the Borgallo tunnel's end at the Emilia
  border (−25612.5, 32107.8), down the
    Pontremolese's down track through Aulla Lunigiana and Santo Stefano di Magra, over the link to
    the Genova–Pisa's eastbound track and on through Sarzana and past Luni to the south-east
    terminal at the coast's outline (−6684.3, −11445.8), at 100–180 km/h (231 pieces and 52,565.2 m
    from the north edge (−22140.9, 26000) with the coast's and Pontremoli's parts; 218 and 54,018.5
    m to the south-east edge (−11500, −7535.2) with the Cisa's and Pontremoli's; 204 and 46,344.4 m
    to it with Pontremoli's part alone, 142 and 34,009.9 m from the north edge at y 13000 with the
    coast's alone, 110 and 27,789.1 m before both).
  - **2, Parma–La Spezia**: 183 pieces, 47,662.3 m (as with the Cisa's and Pontremoli's parts; 168
  and 39,988.1 m before the Cisa's part, 80 and
    21,430.6 m before Pontremoli's) from the same point (−25612.5, 32107.8) on the down track
    through Pontremoli, Filattiera, Villafranca-Bagnone, Aulla
    Lunigiana, Santo Stefano di Magra and Vezzano Ligure, over the crossovers at Vezzano's west
    throat (106.6 m OSM tags no limit on, s 21085.6–21192.2) to the west edge's westbound track
    (−19751.5, −4562.6).
  - **3, La Spezia–Pietrasanta**: 97 pieces, 17,166.9 m, the Genova–Pisa's eastbound track from the
    west edge (−19743.3, −4490.3) through Vezzano Ligure and Sarzana to the south-east terminal
    (−6684.3, −11445.8), at 105–180 km/h.
  - **4, Livorno–Milano**: 257 pieces, 60,242.2 m from the south-east terminal's westbound track
  (−6687.1, −11448.5) through Luni and
    Sarzana, over the link's other track and up the Pontremolese's up track through Santo Stefano di
    Magra, Aulla Lunigiana, Villafranca-Bagnone, Filattiera and Pontremoli to the Borgallo tunnel's
    end at the Emilia border (−25617.6, 32106.9) (240 pieces and 52,568.3 m to the north edge with
    the coast's and Pontremoli's parts; 229 and 54,026.1 m from the south-east edge with the Cisa's
    and Pontremoli's; 213 and 46,352.2 m from the south-east edge with Pontremoli's part alone, 151
    and 34,011.3 m to y 13000 with the coast's alone, 117 and 27,795.3 m before both).
  - **5, Pietrasanta–La Spezia**: 99 pieces, 17,226.7 m, the Genova–Pisa's westbound track from the
    south-east terminal (−6687.1, −11448.5) through Luni, Sarzana and Vezzano Ligure to the west edge
    (−19751.5, −4562.6), at 180, 150, 105, 115 and 105 km/h.
  - **6, La Spezia–Parma**: 183 pieces, 47,495.0 m (as with the Cisa's and Pontremoli's parts; 166
  and 39,821.1 m before the Cisa's part, 78 and
    21,265.9 m before Pontremoli's) from the Pontremolese's own track on the west edge (−19734.8,
    −4405.1) up its up track to the same end (−25617.6, 32106.9).

  Lines 1, 2, 4 and 6 share the single track north of P.P. Chiesaccia; 1 and 2 the down track and
  4 and 6 the up track as far as Santo Stefano di Magra; 2 and 5 the westbound track west of
  Vezzano Ligure's throat; 1 and 3 the eastbound track and 4 and 5 the westbound one east of the
  link ([gameplay.md](gameplay.md#the-service)). The coast's part (issue #21) runs the Genova–Pisa's
  lines on to its south-east terminal, and the lines' order, by their first piece in `MAP.rail`,
  changed with it: the La Spezia–Pietrasanta is 3 (6 before), the Livorno–Milano 4 (3) and the
  La Spezia–Parma 6 (4). Before Sarzana's part the Pontremolese's were two lines, one a track,
  from the north edge to the south edge at y 3900 (9,715.8 and 9,715.4 m).
- **Run-outs** (`continuations` in `rail-runouts.ts`, profiled in `build-terrain.ts`): past each
  terminal the build walks the track on along OSM's rail beyond the play area, cut to the built
  terrain's box (`clipBeyond`), so a train past a terminal runs on along the real line, over the
  real ground. The walk takes the terminal's own way from its cut, which lies within 10 m of the
  terminal (`JOIN`), from the terminal's point on to that way's first vertex 10 m or more from it
  (the CTR moved the line in play 0.7 m off OSM's at Rometta, and OSM's node 2.4 m past the cut
  zig-zagged the track 17°, a curve of 86 m), then at each end node the way turning least, under
  60° (`MAX_TURN`, as the lines' walk), until none runs on. Each chain is profiled with the rail
  pass from the terminal's shipped level (`start` in `profiles.ts`: pinned, and its first vertex no
  cut, so a bore from it keeps that level to the box's edge), its claims and rail bed writing only
  nodes beyond the play area (`writes`), so every node in play keeps what the lines in play wrote:
  the 3x still holds lucido's terrain node for node. In a notch the profile reads `loadDtm`'s edge
  drawn on and writes nothing, as no listed tile holds those nodes. Each stretch keeps its bridge
  and tunnel tags, and each line end's run-out ships in `MAP.railway.lines[].runOuts` ([The global
  file](#the-global-file)); the game runs a train out along it to `runOut` m past the terminal, and
  straight on and level past where it ends ([gameplay.md](gameplay.md)). Before them every line ran
  on straight and level past both terminals, and the render drew track past one only where it lay
  on the map's bounds: once Fosdinovo grew the box to x −11500, Rometta's terminal (−5300, 4621.2)
  on Fivizzano's west edge had real terrain past it, the straight run 16.75 m under the hill 192 m
  on and the hill 7.17 m under it 24 m on, with no track drawn, and trains came out of the hill.
  Lunigiana's: past Pieve San Lorenzo (6700, 3423.2) the Galleria del Lupacino, one stretch of 9
  vertices, 3,950.2 m on to the box's edge at (10600, 2795.6), level at the bed's 356.9 m, the sim
  running 2,298.6 m of it, all in the bore; past the Genova–Pisa's two terminals on the coast's
  outline in the south-east, (−6684.3, −11445.8) and (−6687.1, −11448.5), 3,634.4 m (the eastbound
  track, lines 1 and 3, 12 stretches) and 3,638.2 m (the westbound, lines 4 and 5, 13) on to
  (−3609.5, −13383.3) and (−3607.8, −13386.0), stored (1,446.7 and 1,438.0 m to the box's edge at y
  −8500, in 3 stretches, before the coast's part); and past the west edge's three, 5,735.0 m (the
  westbound track, lines 2 and 5, 17 stretches), 5,790.5 m (the eastbound, line 3, 23) and 5,828.0 m
  (the Pontremolese's, line 6, 22), to (−24388.6, −5614.4) and (−24389.9, −5610.7), stored (3,747.8,
  3,790.4 and 3,827.9 m, 10, 14 and 13 stretches, to the box's edge at x −23100, before Pontremoli's
  part). The north ends of the Pontremolese's lines, which lay on the box's edge, at y 26000, until
  the Cisa's part and had none (they left it at (−22145.6 and −22140.9) in a tunnel, the hill 48.9 m
  over the bed), end now where the track leaves the play area in the Borgallo tunnel at the Emilia
  border, (−25612.5, 32107.8) for lines 1 and 2 and (−25617.6, 32106.9) for lines 4 and 6, and each
  has a run-out of one stretch in the tunnel, 3,414.7 and 3,415.6 m on to the box's edge at y 35000,
  (−27427.8 and −27433.2), level at the bed's 424.2 m: the track straight on past them runs on in
  the bore (a terminal's piece, or the last stretch of its stored run-out, in a tunnel: `runOn`'s `level0`), as does a
  stored run-out ending short in one, and the drawn run of rails is none (`drawn-runs.ts`). Before Sarzana's
  part the Pontremolese's south ends at y 3900 ran on 3,394 and 3,393.9 m through the notch west of
  Fosdinovo's part. A terminus has no run-out. Rometta's run-out (1,154.4 m to (−6359.6, 4250.1), down the Aulella's
  valley at grade, its bank filling a gully 20–40 m past the terminal that the straight run hung
  7.2 m over) went with Aulla's part, which carries the line on in play.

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
  | Vezzano Ligure, OSM's three areas (a 33 m² tip of one dropped; the one over the subway was cut in two, 377 and 303 m², where its stairs' approaches lowered the ground across it, until the paths over the subway's stubs took their clearance, issue #20) | 714, 1,287 and 1,293 m² | 4.63–6.08 m | 1.65–1.67 m off their tracks |
  | Santo Stefano di Magra, OSM's four areas | 1,771, 2,638, 2,546 and 1,251 m² | 5.44–8.80 m | 1.63–1.68 m off their tracks |
  | Luni, OSM's platform 25.1 (way 1426257733; 88 m long in OSM, the steps of its footway subway lower the ground across its south-east half) | 164 m² | 5.90 m | 1.66 m off the westbound track |
  | Luni, OSM's platform 26.1 (way 1426257737), a walkway: no train's step reaches it | 244 m² | 3.39 m | 3.17 m off the nearest track |
  | Villafranca-Bagnone, the west strip and the building's side | 329 and 872 m² | 1.15 m on average (a 1.4 m strip, 3 m at its north end), and more | beside the line |
  | Filattiera, three platforms and two walkways | 125, 421 and 282 m², and 298 and 175 m² | — | by the line and its loop |
  | Pontremoli, four platforms (the longest 307 m, 5.9 m wide, on the outside of a bend that bows 20 m) | 1,141, 698, 503 and 1,870 m² | — | beside the yard's tracks |
  | at Scorcetoli, a disused halt (`disused:railway=halt`), so no station node and no name | 687 m² | — | beside the line |

- **Stations** (`stationsOf`): per line and station name, the extent along the line of that
  station's platforms within 2.5 m of it and of its station and stop nodes within 5 m, on the side
  of the biggest of those platforms: Minucciano-Pieve-Casola at s 1558.6–1667.1 (right of the line,
  which runs west there), Equi Terme at 5921.4–6057.0 (left), Monzone-Monte dei Bianchi-Isolano at
  8493.3–8597.1 (right, the building's side), Gragnola at 11911.6–12057.7 (left: track 2 trains call
  along the walkway), Fivizzano-Gassano at 14454.2–14550.9 (right), Fivizzano-Rometta-Soliera at
  17205.9–17295.4 (right) and Aulla Lunigiana at 25659.4–25880.1 (right); Aulla Lunigiana at
  33144.9–33554.6 on line 1, 33147.1–33556.8 on 2, 26686.7–27095.6 on 4 and 13941.2–14350.2 on 6
  (right), Santo Stefano di Magra at 42494.6–42875.2 on line 1, 42496.8–42877.4 on 2,
  17364.8–17747.4 on 4 and 4619.3–5001.9 on 6 (right), Sarzana at 51143.0–51415.4 on line 1,
  8070.5–8342.9 on 3 and 8821.4–9091.9 on 4 and 5 (right), Vezzano Ligure at 46613.8–46917.0 on line
  2, 669.9–973.2 on 3, 16184.3–16488.2 on 5 and 593.8–897.6 on 6 (left), Arcola at 13063.1–13155.5
  on lines 4 and 5, the westbound track's (left), from the coast's part Luni at 2984.5–3030.2 on
  lines 4 and 5, the westbound track's (left): its extent is 45.7 m, the one station under the 60 m
  the check asks (the platforms above), and in Pontremoli's part Pontremoli at 13194.2–13461.5 on
  line 1 (right), 13189.0–13495.5 on 2, 46781.0–47048.3 on 4 and 34033.8–34301.2 on 6 (left),
  Filattiera at 19819.4–20074.6 on line 1 and 19821.6–20076.8 on 2 (right), 40167.9–40423.1 on 4 and
  27420.8–27676.0 on 6 (left), and Villafranca-Bagnone at 24259.9–24547.0 on 1, 24262.1–24549.2 on 2
  and 35695.5–35982.2 on 4 (right) and 22948.3–23235.5 on 6 (left); Scorcetoli's disused halt has
  none (2026-12-10). A station's side is where its biggest platform's edge nearest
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
  below). The coast's part (issue #21) had its own rule for that in the rail's conflation
  (`rail-roads.ts`), which pushed Luni's road 311357972, 640 m along the Genova–Pisa 2.3–8 m from it
  with its lane 0.84 m from the rails, and Via Cerchio, which ends on it; merged with Pontremoli's
  part, `moveOffTrack` clears both (below) and that rule went. Lunigiana narrows 13 verges (5 before Aulla's
  part, below; the build prints them as `verges`). Three of the first five narrowed verges lie inside their
  carriageway, along the whole road: Piazza della Liberazione's walkers go 0.13 m inside its edge
  for its 44 m, Via Riolo's 0.12 m for its 182 m and a service road's by Gassano 0.15 m for its 153
  m.

  A lane the rule would stop the build for is first moved off the track, before the roads are
  profiled and cored into the terrain (`moveOffTrack` in `road-off-track.ts`, run by `readSources`
  once the platforms are read; [section 4](#4-the-rail-on-the-ctr) has its steps). It exists for
  Pontremoli's part, where OSM draws the SS62 (way 61544012, primary, 2 lanes) 2.5–5 m beside the
  Parma–La Spezia line for 100 m at the station, behind a wall: Regione Toscana's 2023 orthophoto
  puts its middle 8–10 m from the first track, so OSM's line sits 3–4 m too far east, and no CTR
  2019 sheet maps the town to move the rail instead. In the part's build 11 lanes of 5 roads came
  within 1.6–2.75 m of the track (the SS62 at (−19497, 23714)–(−19520, 23753); 697287835, 81987566
  and 964421686, the Viale dei Mille and its service road, at (−19644, 24142)–(−19670, 24224); and
  the start of the bridge 285979342 at (−19571, 23880)), and a verge came within 0.3 m of its
  road's middle; the build threw on the first.

  | Road | Moved | Where |
  |---|---|---|
  | SS62 (61544012) | 1.47 m | (−19503, 23722), the station's 100 m |
  | 697287835 and 81987566, and 964421686 | 1.53 and 1.32 m | (−19660, 24191), (−19670, 24216) |
  | the junction at the start of bridge 285979342, with 215519481 and 542097006 | 1.67 m | (−19573, 23881) |
  | 693895184, which shares a vertex with the SS62 | 1.47 m | (−19531, 23766) |
  | three bridge ends at grade that the clearance rule passes (below): 81523377 with 81523459, 85857553 with 85857577, 169450417 with 169450421 | 2.10, 0.48 and 1.63 m | (−17424, 20704), (−14594, 15007), (−14626, 15233) |
  | on the coast (with its part, 2026-12-10): Luni's road 311357972 with Via Cerchio 503465906 and the footway 1024278558 | 2.17 m | (−7968, −10647), (−7911, −10691) |
  | on the coast: Via Fossamaroncia 57737172, the residential 61309533, Via Luni 77287938 with 174545829 | 0.44, 0.97 and 0.41 m | (−8152, −10529), (−8021, −10754), (−8549, −10190) |

  Verges follow the lanes: the SS62's (1.23 m before) is 2.62 m, Viale dei Mille's 2.44 m.

  |---|---|---|
  | Piazza della Liberazione (700763267, service, 7 m), beside Monzone station | 1.92 m | 3.37 m (4.30) |
  | Via Riolo (183923158, tertiary, 4.8 m), along the line from its level crossing | 1.94 m | 2.28 m (3.20) |
  | Piazza Paolo Sist (140780559, 12 m), by the same crossing | 2.76 m | 6.63 m (6.80) |
  | a service road (140780574, 5.4 m) along the line at the west portal of the 169 m tunnel by Gassano | 1.90 m | 2.55 m (3.50) |
  | an unclassified road (849844675, 5 m, 16 m long) by Pieve San Lorenzo's yard | 2.59 m | 3.03 m (3.30) |

The stage takes about 0.55 s, most of it rasterising the platforms.

### 10. Collision walls (`walls.ts`, `parapets.ts`, `deck-walls.ts`)

Walls are segments of at most 16 m. Blocked 4 m cells are traced with marching squares and
simplified (Douglas–Peucker, 1.5 m tolerance); a cell whose centre lies outside the play area is
never blocked, as the outline's walls stop everyone there (it costs the stage 0.15 s of its 1.5 s).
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
  breakwater the coastline runs across holds no shore wall on its rock. On the retired coast test region 1,283 of the
  694,775 sea cells are dry so, and the shore's blocked cells go from 41,019 without the sea to
  733,868; it holds 6,137 shore walls, 32,214 walk and 37,773 drive walls (6,114, 32,096 and 37,498
  on the shelf floor before the survey's). A breakwater's or a groyne's outline (`breakwater`,
  [section 3](#3-features-featurests)) stops vehicles alone, as a guard rail does: its rocks are
  too steep to drive up and walkable. It opens only where a drivable road's middle reaches it, as
  a guard rail does, so a path onto it leaves it walled for vehicles; a crash into it sounds like
  rock ([audio.md](audio.md)). The retired coast test region's 20 made 20 of its 56 barriers.
- Where a drivable road (not a tunnel) runs through or along a footprint, the house gives way:
  OSM centrelines and the surveys' footprints disagree by a metre or two, and none of these roads is
  tagged as a passage. `clipBuildings` cuts a corridor of min(w/2, 1.2) m half-width out of the
  footprint (rasterised at 0.2 m and traced like the walls), so the house drawn and its walls are
  one outline. A footprint cut in two becomes two buildings with the same id; slivers under
  4 m² are dropped. Clipped houses lose their hip roof. A drivable bridge's deck clips over its
  whole w/2, as a motor road does, since no house stands on a bridge (issue #19): the SR445
  substation −284056252255931 stood under 552592647 at (−3256, 4472). It clips 11 footprints on
  Lunigiana (2 of them under a deck's slab, the rest beside one), 2 on Cesena (153200101,
  153200815) and 2 on the L (−284056253155587, −284056253205767), each staying one piece.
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
  side, their pieces split anew along them. On the four regions these are the barriers that change,
  all on Lunigiana (`pnpm map-diff` against the map before it, 2026-11-21): 7 walk and 7 drive walls
  for 9 and 9 at the bore, and 27 walk and 54 drive walls for as many at the underpass.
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
  between them closed to cars. Against the caps stood 4 m in along each cut end's last segment,
  whole (b5513ccf5f74b243 and the regions' builds before issue #20), Lunigiana's moved up to 3.2 m
  along their roads (68), 6 of them shortened, and 8 of Sarzana's are gone, each on a road leaving
  the play area 2.4–7.8 m past a junction whose carriageways cover its site (the Via Aurelia's
  stub 1175456486 among them, and the secondary 1338324377 at (−17213, −8244)); Cesena's 12 moved up
  to 2.6 m, 2 shortened, and 69271414's at (−66, −1996) is gone; the L's 6 moved up to 1.2 m and
  689546076's at (702, 1398), a 1 m stub off the track 227686934, is gone; the coast's 16 moved up
  to 5.8 m, 2 shortened, and 430206451's at (−12839, −11002) is gone. Where a cap is gone, the
  outline's walls stop a car at the edge.
- Tree trunks are not stored as walls. `wallsNear` indexes the trees as points and adds a 0.5 m
  square (`pushTrunk`, `TRUNK` in `kinds.ts`) around each tree a query reaches.
- **Walls with a level** (issue #91): a wall may carry a level, m a.s.l., and then stops only a body
  whose ground stands within 2 m of it (`ONE_LEVEL` in `kinds.ts`, `onOneLevel`): a car whose
  wheels, or a person whose footing, stand there. Every other wall stands at every level. The
  bridges' parapets, the walls under their decks ([below](#walls-under-the-decks)) and a house's
  or a barrier's over a bore deep under it (above) are the walls with a level. A parapet (`parapets.ts`) needs
  one: walls are flat lines, so a parapet that stopped everyone would close the road under its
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
  Lunigiana has 5,402 parapet walls (766 before the pieces were cut so, 667 before Fosdinovo's
  part), and the parapets of 30 bridges close over a road on another level; Cesena 1,040 walls and
  15 bridges; the L 218 walls and none; the coast 142 walls and 3 bridges (the build prints them as
  `parapets`, 2026-11-18). Before Aulla's part the parapets of 5 bridges closed over a road on
  another level (the viaduct; 552592647, over that loop; the SR445's 552592643, over
  a track 15.8 m under it; the Ponte di Codiponte, 328463361, over a residential road 5.5 m under
  it; and since Fosdinovo's part Via Giuseppe Verdi's at Bardine di San Terenzo, 599910879, over
  the track 599910873), and Cesena's 17 (2026-11-07; 4 before Fosdinovo's part). Read on the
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

#### Walls under the decks

A deck within `ON_DECK` (0.5 m) of the level a body was on takes its footing (`groundZ` in
`src/sim/map/ground.ts`), so the ground rising toward a deck's underside led onto its top, the head
through the 0.9 m slab first (issue #87): under Via Nuova's bridge in Gragnola (313852513) a walker
went up the bank from (−1600.7, 3675.3) and stepped from 164.26 m onto the deck's 164.76 m. The
build walls off the low space under every road deck, as an abutment would (`deck-walls.ts`, from
the ground as lowered under the decks: [Ground under the
decks](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)):
walk walls where the deck's underside (`DECK_SLAB.depth`, 0.9 m, under its top) stands less than a
person (`PERSON_HEIGHT`, 1.8 m) over the ground, drive walls where it stands less than the tallest
vehicle (the truck's 2.65 m). Someone under a bridge goes only where there is headroom, and onto its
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
  `PERSON_RADIUS`, behind the end and up to `ONTO` past it: what `open` reads below) stands that
  far under the end's top too, and where several decks end at one node (a road bridge and the
  sidewalks' bridges drawn beside it, 0.7 m higher) the end's top is the lowest of theirs: the
  ends are keyed by their node, and the last deck's top was kept. By Filattiera the secondary bridge
  85960339 ends (−15050, 14586) beside two footway bridges at 123.0 m over its 122.3 m; a wall
  of theirs 5.8 m from the road's line stood at 120.5 m, 1.85 m under the verge walker at 122.35 m
  within `ONE_LEVEL`, and shut the end (with Pontremoli's part 5 of Lunigiana's deck ends were
  walled off, 3 of them Sarzana's known limits); it stands at 119.9 m now.
- **Roads**: a road passing under a deck, its surface as the game reads it 2 m or more under the
  deck's top wherever it comes within the walls, keeps a corridor through the low space, 0.25 m past
  where its bodies go, where its ground stands 2 m or more under the top, walled along its sides;
  its carriageway and 0.25 m more (`hold`, w/2 + `CORRIDOR`) stay in the corridor whatever the
  ground, and past that a bank stays in the low space (issue #19: the walls stood up to 0.9 m inside
  the tracks 137475085 and 754019191 and the SP20 275161288 beside the A15's approaches at Aulla).
  Any other road opens a wall across its carriageway where its surface, as far along it either way
  as half the longest vehicle (3.8 m), comes within 2 m of the wall's level, read on its line,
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
  where the ground stands within 2 m (`ONE_LEVEL`) of the end's top. Farther under the deck the
  walls stay: opening as far as the walkers' reach round the end let a walker up onto bridge
  798008343 5.1 m from its end. A verge that dips 2 m or more under the end on its way (a ditch: 6.7
  m under 102308011's), or runs beside the deck more than 2 m past its end (a road turning back
  along it, as 145347889 by 1362959048), still meets the walls, as anyone under or beside a deck
  does: 5 of Lunigiana's deck ends and 1 of Cesena's.

Lunigiana has 8,734 walk walls and 18,048 drive walls under its 353 road decks, Cesena 1,757 and
2,878 under its 50, the L 614 and 1,149 under its 23, and the coast 1,509 and 2,406 under its 48
(the build prints them as `underDecks`, 2026-11-18); before Aulla's part, 6,122 and 10,346 under
199, 2,079 and 3,166, and 766 and 1,234 (2026-11-09). On the build's own ground copy they were 5,983
and 10,215 (5,120 and 8,580 under 167 before Fosdinovo's part), 2,054 and 3,130, and 740 and 1,218
(6,032 and 10,166, 2,044 and 3,109, 758 and 1,219 while each road chain was cored at its widest
piece's width, which moved the ground by the decks' ends). Moving onto the game's ground changed 774
of Lunigiana's walk walls for 635 and 1,023 drive walls for 892, round 131 and 150 of its decks,
Cesena's 139 for 114 and 217 for 181, the L's 100 for 74 and 126 for 110, and no other part of the
maps (`pnpm map-diff`): most of them by a few centimetres (half by 0.05 m or less, nine in ten by
0.16 m or less: the contour's crossings, from the junction blend summed in the game's order), the
most 2.41 m, at the north end of 140780504 by Equi Terme, where its deck within `ON_DECK` of the
terrain is now the ground at grade (0.5 m over it). Of the walls left in place 3 of Lunigiana's walk
walls and one of Cesena's took another level, by up to 0.4 m. When they came in (2026-11-06, before
Fosdinovo's part) they added 44.4 KB to Lunigiana's files gzipped (32.02 to 32.06 MB), 13.1 KB to
Cesena's and 6.0 KB to the L's, and against the same build without them `pnpm map-diff` moved the
walls alone (on Cesena their extent moves the walk walls' lattice 1.8 m). They took the walls stage
under half a second longer on Lunigiana (7.70 and 8.04 s over two builds, from 7.65 s without them).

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

- **Trees**: a jittered lattice at one tree per 50 m² inside the woods (`forest`, `conifer` and
  `mixed` areas, `WOODS`). Trees stay out of other areas, buildings (plus 2 m), roads (w/2 + 2 m),
  stream beds and the rail, its loops and sidings included (6 m), and stand 1 m inside the built
  terrain's box on the region's tiles (`tiles` in `region.ts`, those its parts' rectangles meet),
  outside the play area too. There the map holds no roads, water, rail or buildings, so the trees
  keep off the inputs' own, cut to the box beyond the outline (`clipBeyond` in `play-area.ts`; the
  roads as wide as the surveys map them, the buildings whose centre lies beyond it), and some part's
  OSM extract holds every listed tile's ground in the box ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts); `fetch-osm.test.ts` checks
  the boxes the lock records), so the trees keep off OSM's roads there too. Before, on the
  L test region's notch, 1,763 more trees grew there, 467 of them on a road, 319 in a stream and 21
  in a house of lucido's map, which holds those whole (`l-region.map-test.ts` checks it). Sparse
  trees also line the banks of the streams the map holds at least 4 m wide: a candidate every 9 m
  along the OSM way on each side, kept by a hash of the way's id, the step and the side, at most one
  in a 4 m cell, and standing bed + 2 to bed + 5 m from the centreline. The steps count from the
  way's start (`WaterF.from`, where the outline cut the piece), so they stay put when the play area
  grows, but the bed is the piece's: where the outline newly cuts a way sized by its piece (the
  Lucido and the Caldanella by the piece's mean ground, Cesena's rivers by the piece's median
  width), its bank trees move with its width. Cesena's Savio (way 1029104404) is cut into pieces
  13.8 and 14 m wide; of Lunigiana's ways sized by their ground the outline cuts only the Aulella's
  last (172808472, at Fivizzano's west edge) and the Bardine's (790365369, at Fosdinovo's north
  edge), whose pieces stay in the 12 m class, and a mask across another
  could switch its water between 8 and 4 m wide and move its bank trees 2 m. The water areas and the
  rivers' gravel are areas too, so neither lattice nor bank trees stand in them: 1,725 fewer on
  lucido, 1,655 of them in the UCS gravel, mostly by the Aulella, 31 in the lakes and the river
  polygon and 39 at their edges, where the 2 m masks reach past the outlines; and so are the sea
  and the beaches, so no tree stands on the sand or in the sea (`trees.test.ts`; on the
  retired coast test region 91,376 trees, 56 fewer than with neither). The UCS's woods add
  43,294 lattice trees, and 256 bank trees standing in them give way: 43,038 more in all. The olive
  groves grow olives on a lattice of their own, a tree every 7 m (204 a hectare: the groves round
  Gragnola hold 150–280 on the 2023 orthophoto, the tended ones about 6 m apart, the old ones 7–8
  m), each 2, 3 or 4 m into its cell (a quarter, a half and a quarter of them: up to 1 m off the
  whole metre by its middle), so the rows read as a grove's and not as a grid, and only where the
  land cover draws the grove (no area over it in `FILL`), after the woods' and the banks' trees,
  which keep out of the groves as out of every other area. They add 717,969 olives on Lunigiana
  (2026-11-21; 297,836 with Aulla's part, 216,330 before it and 139,583 before Fosdinovo's part,
  when the groves and vineyards over OSM's forest took 27,248 of its trees and 104 bank trees). No
  cap: 8 937 478 trees on Lunigiana (2026-11-21, 717 969 olives and 5 613 on the banks; 7 390 587
  with Aulla's part on 2026-11-18, 297 836 olives and 3 509 on the banks; 5 090 371 before it,
  216 330 olives and 2 829 on the banks; lucido alone's 1 079 138, 35 733 and 930) and 5 521 on
  Cesena (171 on the banks, no olive), positions rounded to 1 m (at most one tree per
  spot) and a scale of 0.8–1.3. Placement uses a fixed hash, not a random generator.
- **A fixed lattice**: it starts at the region's anchor (`anchor` in `region.ts`: Lunigiana's
  (−2900, −6100), the corner of its first part, lucido; Cesena's (−2000, −2000)), set once and never
  taken from the bounds, and its cells run on past it either way, so adding a part moves no lattice
  tree. A tree's id is its cell's number, (gj + 8192) × 16384 + (gi + 8192) for the cell gi east
  and gj north of the anchor (below 2²⁸), and a bank tree's is its 4 m cell's number past them,
  2²⁸ + (cj + 16384) × 32768 + (ci + 16384) (at most 2²⁸ + 2³⁰ − 1), and an olive's is its 7 m
  cell's number past those, `OLIVE_TREES` (2²⁸ + 2³⁰) + (gj + 8192) × 16384 + (gi + 8192) (below
  2³¹: the tiles keep ids as int32), so a tree is an olive by its id alone (`kindAt`). The cells run
  57.9 km (lattice), 65.5 km (banks) and 57.3 km (olives) from the anchor either way, and the
  scatter throws past them. The ids order the whole map's trees (south to north, west to east, then
  the banks, then the olives), seed each tree's look (3 × id, a mirror's one more:
  `src/render/trees.ts`), and never change as parts are added. A bank tree's seeds pass int32
  (Lunigiana's largest is 2 839 759 284), most olives' 2³² (Lunigiana's largest is 4 562 508 999),
  and `hash01` wraps them (ToInt32): no two seeds below 2³² meet, an olive's past it wraps onto one
  2 more than a multiple of 3, which no other tree's is, and only an olive's mirror's past it wraps
  onto a wood's tree's, one 1 431 655 765 ids lower, over 38 km away.
- **A tile at a time**: the scatter (`trees.ts`) works each of the region's tiles alone,
  rasterising its 2 m masks (the woods, the other areas, the buildings, the olive groves and the
  areas drawn over them) over the tile and a metre round
  it on the anchor's pixels, the pixels one raster of the whole map has there. A tree belongs to the
  tile of its rounded point, so two lattice points that round onto one spot, even from either side
  of a seam, meet in one tile, where a bit a metre keeps the first (the lattice's, then the bank
  trees', then the olives'). The scatter gives a part of trees for each tile, in id order, as
  32-bit integers with the scale in decimetres ([Pipeline](#pipeline)); the cut merges by id the
  trees of every part that fall in a tile (`mergeTrees` in `trees.ts`, one part in the build), and
  a reader joining the tiles back merges them all. The scatter took 0.7 s for lucido's 30 tiles (the trees stage takes 4.2 s for Lunigiana's 102, 3.0 s
  for its 79 before Fosdinovo's part and 2.7 s before the olives) and holds one tile's five masks,
  5 MB, at a time.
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
  beside them) and off a beach's sand (on the retired coast test region 538 spots, the beaches taking 8),
  with the car's box at least 2.8 m from at-grade running track (the clearance rule, which `moveOffTrack` meets first for the lanes) and 1.94 m from
  a loop or siding (a train's half-width, 1.44 m, plus 0.5 m: a spot by OSM's Gragnola loop stood
  1.4 m from it; measured from the car's centre, the rule kept a spot at (−1645.2, 3301.1) whose
  side stood 2.02 m from Gragnola's through track), and none within 20 m (in a straight line, so
  along any road too) of a level-crossing node: the Codice della Strada (art. 158) bans stopping "in
  corrispondenza o in prossimità dei passaggi a livello". That rule took three spots, 14.7–19.4 m
  from Via Nuova, Via Riolo and Viale 20 Settembre; others took their place. The two nearest the
  Carabinieri station come first (the sim parks their cars there: the station goes into the map as
  `spawns.police`, so the game never guesses it among the police POIs); the rest are the candidates
  (every 3 m along a road) whose place's hash falls under the map's share (`KERB_SHARE` in
  `spawns.ts`: 0.135 on Lunigiana, about one spot per 8 buildings, as lucido alone's 6,388 take
  795 besides the Carabinieri's 2;
  Cesena's 0.0613, a town's streets offering more candidates a building), taken in hash order 9 m
  apart, so a spot is kept or not by its own place and the candidates near it: each village gets its
  share, and a part that grows the region keeps every other part's spots (before, a count of one per
  8 buildings cut the whole map's candidates in hash order, and Fivizzano's buildings and roads
  reshuffled it). Car parks within 150 m of Monzone station add up to 6 nose-in spots each, 8 in
  all (13,356 spots on Lunigiana, 2026-11-21; 6,472 with Aulla's part, 3,500 before it, 805 on
  lucido alone). The sim decides how many cars to park on them.
- **Districts** (`districts.ts`): 14 hand-placed discs (name, centre, radius) for Monzone's station,
  streets and hill clusters, then a disc per OSM `town`, `village`, `hamlet`, `suburb`, `quarter`
  and `neighbourhood` node in play outside them (`PLACES`; 316 on Lunigiana, 2026-11-21: 26 of them
  lucido's, Gragnola, Equi Terme, Viano, Vinca, Tenerano, Ugliancaldo...; 79 Fivizzano's part's,
  Fivizzano among them; 38 Fosdinovo's, Fosdinovo, Tendola, Ponzanello, Ceserano, Castelpoggio,
  Caniparola...; 102 Aulla's, Aulla, Podenzana, Terrarossa, Barbarasco, Tresana, Licciana Nardi,
  Monti di Licciana, Bastia... (101 before Bolano's land north of y 3900 brought Montebello di Cima
  in); and 71 Sarzana's part's, Sarzana, Santo Stefano di Magra, Arcola, Vezzano Inferiore and
  Superiore, Ceparana, Caprigliola, Albiano Magra...; Fivizzano, Aulla, Sarzana, Arcola and Santo
  Stefano di Magra the towns; 244 before Sarzana's part). A town's neighbourhoods, suburbs and
  quarters are villages here since issue #20 (the user's choice): OSM tags Albiano Magra (1,907
  people) and Sarzana's quarters so, and without them the HUD named Albiano after Santo Stefano di
  Magra across the Magra, and Sarzana's east after Caniparola, a village of Fosdinovo's. Then 82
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
  short of the Righetto's, Vallingasco's is 920 m from the Cisa's node to its rim); the earlier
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
  centred by hand on the slope they name; 385 discs in all (2026-11-21: 14 Monzone's, 316 places'
  and 55 landmarks'), 309 before Sarzana's part (203 before Aulla's), and 681 with Bagnone's,
  Comano's, Pontremoli's, the coast's and the Cisa's parts (2026-12-10: 14 Monzone's, 577 places'
  and 90 landmarks'; 631 with the coast's and Pontremoli's,
  2026-12-10: 14, 535 and 82; 644 with the Cisa's and Pontremoli's, 2026-12-10: 14, 544 and 86; 594
  with Pontremoli's part alone, 2026-12-09: 14, 502 and 78; 521 with the coast's alone, 2026-12-09:
  14, 429 and 78; 484 before both, 2026-12-08: 14, 396 and 74). The castles of Trebiano and
  Bibola, 105 and 18 m from their villages' nodes, and Canarbino's fort are left to their villages'
  discs, and the Castello della Brina and Monte Zecchino get none: at 150 m their rims would name
  432 buildings of the Magra plain below the one and 57 on Bolano's ridge road by the other. The
  coast's landmarks (issues #13 and #21) are the Foce del Magra, whose disc (160 m) stood at the
  middle of the coastline's 322 m closure across the mouth (ways 1379669802 and 1379669801) between
  the jetties' heads, (−11297.7, −12785.1), and since issue #21 stands on the Magra's last node on the
  coastline, 339 m from Bocca di Magra's node, inside its 520 m disc, naming no building or spot
  (the nearest building is 245 m off); Punta Bianca, on its locality node 3200895827, with its
  rocky beach (way 176721000) out to 134 m west of it and the sea 35 m east and south; the Roman
  city of Luni, whose 250 m names the Capitolium, the forum, the museum and the theatre, with 87
  buildings and 11 parked spots that Provasco's (40), Portonetti's (34), Luni Mare's (12) and
  Tenuta di Marinella's (1) rims named before, the Anfiteatro 389 m out staying Portonetti's, whose
  rim is 334 m off; and Monte Bandita, 98.7 m inside the mask's edge (x −4600), with no building or spot
  within 200 m. Bocca di Magra, Fiumaretta, Marinella di Sarzana, Montemarcello and Luni Mare are
  OSM villages. Monzone's discs and the landmarks are kept only where the region's inputs reach, in
  the box round its input parts' rectangles, so Lunigiana holds the coast's four since its part
  (issue #21) and the retired coast test region none of the mountains' (or Monzone's): its 10 discs
  are its 8 OSM places, each at the 400 m cap before issue #20 raised it and 470–580 m since, and
  the coast's two. Foce del Magra's overlaps Bocca di Magra's and names the mouth all the same, as
  `districtAt` picks the disc a point is relatively closest to (below). On Lunigiana eleven landmark
  discs overlap a village's, thirteen overlaps in all, which `map.map-test.ts` lists: Passo
  dei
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
  them. And the coast's one (issue #21): the Foce del Magra's 160 m, inside Bocca di Magra's 520 m disc, which names no building or spot. Forte Bastia's rim names the houses on its hill's roads, 196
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
  its buildings: Aulla's 1030 m and Fivizzano's 470 m (both 400 before issue #19). The cap was 400 m
  until issue #20, where it held 53 of Sarzana's part's 62 discs and the plain's sprawl between them
  fell to the nearest rim: the user chose 600 m, at which one disc in all stands, Calcinara's by
  Aulla, and 99 of the 102 place discs that stood at 400 m in the earlier parts reach 410–600 m
  (2026-11-21; Verpiana's, Vedriano's and Malacosta's fit 400 m still). At a town reach of 1000 m
  Aulla's disc, 840 m, left 203 of the town's buildings to the Brunella's by the nearest rim, and
  capped at 400 m the Brunella named 498 buildings past its disc, out to 1.9 km. `districtAt` picks
  the disc the point is relatively closest to, or the nearest rim outside every disc. A settlement's
  buildings are found by geometry: 10 or more others within 150 m, sheds counted neither way since
  issue #20 (the user's choice), as they stand in the fields round a village as among its houses,
  and the NC5's minor buildings, every one a shed, are a third of Sarzana's part's. With the sheds
  left out and the cap at 600 m (89% of lucido's and Fivizzano's part's buildings but their sheds,
  77% of Fosdinovo's, 85% of Aulla's and 89% of Sarzana's in a settlement), 84.2% of them stand in a
  disc (41,083 of 48,807, 2026-11-21: lucido's 94.9%, Fivizzano's part's 95.0%, Fosdinovo's 90.7%,
  Aulla's 86.0% and Sarzana's 75.3%, the four earlier parts' 90.7% together, where the same count
  gives 85.7% on Aulla's part's build); with the sheds counted, as before, it would be 79.6% (56,658
  of 71,197), under the 80% below. Before Sarzana's part, with the sheds counted and the cap at 400
  m (91% of lucido's and Fivizzano's part's buildings, 82% of Fosdinovo's, 89% of Aulla's in a
  settlement), 83.5% of them stood in a disc (30,168 of 36,145: lucido's 90.0%, Fivizzano's part's
  89.5%, Fosdinovo's 80.9%, where 24 of its 38 discs stood at the cap and Ceserano's disc left its
  western borgo out, and Aulla's 77.9%, where 49 of its 101 places' discs stood at the cap: [Known
  data limitations](#known-data-limitations); 86.9% before Aulla's part); `map.map-test.ts` holds
  them to 80%.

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
  stays under the 1 MB a tracked file may take as the parts keep coming (it was 998,161 B with
  Sarzana's part, 1,134,737 B with Bagnone's in the old form, 0.37 MB in this one). `segments` holds
  the steps of the sources, each cut before its `; then` (a DTM tile's source is the chain of every
  fetch that gave it cells, up to 9 KB, and 348 tiles share most of their steps), `sources` each
  distinct source as the indices of its steps, `tags` the releases, each a tag in `REPO` or
  `owner/repo/` and the tag in a contributor's fork (two forks can pin on the same fresh tag, so the
  fork goes with the release rather than with the tag alone), and `files`, sorted by path, each file
  as `[sha256, bytes, source]`, with the release's index for a pinned one and, for an asset not
  named after its path (the OSM extract of lucido), the asset's name after it. `writeLock` fills the
  tables in the order of the files, so a re-pin's diff shows the files that changed and the indices
  that follow a new source or release; a part adds about 330 files, 0.04 MB, and the steps of its
  tiles' new chains. Today (2026-11-21, Sarzana's part pinned): 2,046 files, 177.2 MB: 238 in
  `raw-20261030`, 8.94 MB; #11's 95 in `raw-20261103`, 1.16 MB (the 2009 sheets' 82 files,
  Pontremoli's 12 DBT files and its OSM extract); #17's 482 in `raw-20261104`, 54.65 MB (386 CTR
  files, 68 of its 79 terrain tiles, 24 DBT files, the Bagnone ridge's 3 and
  `osm/fivizzano.osm.gz`); #18's 323 in `raw-20261107-2`, 20.92 MB (the 31 sheets' 248 CTR files, 38
  files of the 2009 sheets, 20 terrain tiles, Fivizzano's land cover, Liguria's 15 files and
  `osm/fosdinovo.osm.gz`); #13's 21 in `raw-20261117`, 2.67 MB (the coast test region's OSM extract,
  Liguria's 17 files and its terrain's 3); #19's 641 in `raw-20261118`, 43.00 MB (570 CTR files, 48
  terrain tiles, Liguria's 22 files and `osm/aulla.osm.gz`); and #20's 246 in `raw-20261121`, 45.82
  MB (Sarzana's 61 Liguria files and 12 new in Fosdinovo's folder, 114 CTR files, 54 terrain tiles,
  the 37 of Sarzana's own and 17 of the earlier parts', the land cover of lucido, Fosdinovo, Aulla
  and Sarzana, and `osm/sarzana.osm.gz`). On 2026-11-17 the lock held 1,191 entries, 95.0 MB, which
  `pnpm fetch-raw` downloaded whole into an empty `data/raw`, byte for byte. No entry names
  `raw-20261031` (#73's land cover), `raw-20261101` (#10's two terrains, lucido's one mosaic among
  them) or `raw-20261103-3` (#14's land cover with its woods) any more, nor `raw-20261104`'s land
  cover and 11 of its terrain tiles (6 of Fivizzano's that Fosdinovo's box grew, 5 of lucido's that
  Sarzana's grew), nor `raw-20261107` (#15's land cover of Fivizzano and lucido, which Fosdinovo's
  and Sarzana's grown boxes fetched again): only an older lock fetches them. Sarzana's part (issue
  #20) drops `raw-20261103-2`'s 16 files, the Sarzana test region's, with that region. From an
  empty `data/raw`, `pnpm fetch-raw` downloaded the 356 files of 29.3 MB the lock held on
  2026-11-03 in 41.8 s. Bagnone's part (issue #22) takes the lock to 2,375 files, 352 of them
  fetched and not yet pinned; the Cisa's part (issue #25) takes it to 3,136 files, 310.7 MB, and
  pins 126 of them, 44.80 MB, in `raw-20261210-2` (2026-12-10, 205.9 s): its 117 new files (36.78 MB: 56 CTR 1:10 000
  files, 55 terrain tiles, `osm/cisa.osm.gz`, `ucs/cisa.json.gz` and 4 crops of Liguria's DTM
  under `lig/pontremoli`, which its grown tiles reach) and 9 of Pontremoli's, changed (8.02 MB;
  4.80 MB before): the 8 terrain tiles of column −13 for j 5…12 and its land cover; its 348
  terrain tiles were 213.7 MB. With the coast's part merged in, the lock holds 3,275 files, 325.9
  MB, and the 369 terrain tiles 217.7 MB.
- **Sources**: each fetch tool calls `recordSource` for every file it writes (`fetch-rt` also for
  each file it finds unchanged). `fetch-rt` gives the archive URL of the CTR sheet or section a file
  came from, and of a DBT layer's comune with the EPSG:3003 box its records were cut to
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
  than rewrite it with its sources' names in today's order (Sarzana's part, whose box reached 113 of
  the earlier parts' files, would have re-pinned them all for the chain's new `sea`). An entry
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
  A release's download that fails (on 2026-12-10 one in CI met `read: connection reset by peer`)
  goes again after 10 s, then 60 s (`FETCH_WAITS`), with `--skip-existing`, once each file
  half written is deleted, so it fetches only what it lacks.
  It checks each download against its SHA-256 and size and moves them into place only
  when all match, so a mismatch fails the run with `data/raw` unchanged. It reports the fetched
  files and the files the lock does not list, and leaves them, or with `--prune` (CI's way) deletes
  the unlisted ones before it downloads, so `data/raw` ends as the lock lists it; a fetched file whose bytes `data/raw`
  no longer holds fails the run. From an empty folder: the 245 files before #11's in 44 s (241 in
  25 s on 2026-10-30); on a second run, none. A `data/raw` from before a move still holds the file
  at its old path, which `fetch-raw` reports as unlisted after downloading it to the new one, and
  which `pin-raw` refuses: move it there first (`mkdir -p data/raw/osm; mv
  data/raw/lunigiana.osm.gz data/raw/osm/lucido.osm.gz` and `cesena.osm.gz` under its own
  name), or delete it.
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
  (`RETRY_WAITS`); when it never goes, the draft is deleted and nothing pinned. On 2026-12-08 one
  `gh release create` of Bagnone's 352 files met GitHub's secondary rate limit (HTTP 403) four times
  running, an hour apart. It writes the lock after each release. The release notes carry each source's credit and licence
  link and say the files are changed from their sources (`NOTES`).
  241 files in 38 s.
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
  harmless while their names differ (one name is one path, which the lock merge settles). On
  2026-12-08 the lock at PR #137's head (`cd19d23`, Cesena's expansion) held 2,043 pinned assets,
  all in the 7 tags of `REPO` it names, and 3 fetched files, the ones this flow lets its author pin.
- **CI** (`.github/workflows/ci.yml`, its jobs in [architecture.md](architecture.md#ci)): the
  `plan` job looks the maps up in the cache under `maps-<os>-<node version>-<key>`, so a new Node
  is built and checked again. Every job reads the version from `.node-version`: the runner images
  update their Node 24 on their own schedules, and x64 and arm64 must agree on the key. The `raw`
  job fetches the raw inputs once a run, for the map builds and the map tests that read
  `data/raw`: `terrain-seams.map-test.ts` (the terrain fetch-rt wrote), `pontremoli.map-test.ts`
  (Pontremoli's DBT and the part's OSM extract), `sarzana.map-test.ts` (Sarzana's NC5, land use
  and DTM crops fetch-lig wrote, and the terrain tiles fetch-rt wrote from them) and
  `coast-sea.map-test.ts` (the coast's isobaths). It restores the cache under the lock's hash, or
  else the newest raw cache the run can read (its pull request's, then main's), runs
  `pnpm fetch-raw --prune`, which deletes what the lock no longer lists and downloads only what
  it adds, saves the cache under the lock's hash on a miss, and hands `data/raw` to the other jobs
  as an artifact. Before this (to 2026-12-10), each job and Pages fetched every file on a cache
  miss, and on the merges of #140 and #148 `main`'s fetch failed on GitHub's API rate limit
  (`HTTP 403: API rate limit exceeded for installation`). The `maps` job restores the maps on a
  hit, or on a miss builds them on x64 (`.github/actions/maps/action.yml`, `pnpm maps`, which
  builds the L test region too: `test-maps/`, cached and hashed with the maps,
  [Test regions](#test-regions)) while the `reproducible` job builds them on an arm64 runner
  (`ubuntu-24.04-arm`) beside it. The cache's paths are the global files, the tiles and the
  overviews (`src/sim/map/*/overview.png`, `test-maps/*/overview.png`), one list (`MAP_FILES`) in
  every cache step, so a hit brings back every file `vite build` and the map tests read but the
  raw inputs. `map-key.ts` hashes the raw lock,
  `package.json`, `pnpm-lock.yaml` and every file `build-map.ts` imports, followed from import to
  import (162 files on 2026-11-21, in `src/tools`, `src/sim`, `src/render`
  and `src/maps.ts`, through the bakes and the overview's look, `src/render/map-style.ts`), so a
  change anywhere else reuses the cached maps, and a change to the full map's look builds a new
  overview. It fails rather than miss a file: on a specifier that names no file, an `import(`
  without a string literal and any `require(`. The `check` job compares the SHA-256s of the two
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
  cannot, that the key moves with the lock and the imported code and with nothing else, and that
  no imported file calls a `Math` function or `**` that rounds differently on arm64 and x64.

## Map files

A map is a global file, one file per 2 km tile beside it and, beside the tiles, the full map's
overview ([The overview](#the-overview)). The global file holds everything sparse and topological:
the roads' attributes, the rail, the graph, the railway, the tile list, the tables baked from the
dense layers and the vectors, and what the vectors give readers far from the player (`derived`).
The tiles hold the dense layers (terrain, walls, trees and land cover) and the vectors round them:
every road line, river, barrier, building and area, each whole in every tile it comes near. So the
game downloads and decodes the vectors only near the player, as it does the dense layers: on
Lunigiana the global file and the 4 tiles within 1 km of the start (−1_−1, 0_−1, −1_0 and 0_0) are
4.28 MB to download (4,278,627 B: the global file 2,511,144 B, the tiles 1,767,483 B, 2026-12-11; 7.61 MB in format version 7, 7,606,354 B: 5,849,399 and 1,756,955 B, 2026-12-10;
7.34 MB with the coast's and Pontremoli's parts, 7,336,873 B: 5,579,951 and
1,756,922 B, and 6.71 MB with the Cisa's and Pontremoli's, 6,714,939 B: 4,959,416 and 1,755,523 B,
2026-12-10; 6.65 MB with the coast's part alone, 6,653,998 B: 4,896,972 and 1,757,026 B, and 6.45 MB
with Pontremoli's alone, 6,448,810 B: 4,693,356 and 1,755,454 B, 2026-12-09; 5.77 MB with Comano's
part, 5,767,804 B: 4,012,314 and 1,755,490 B; 5.60 MB with Bagnone's part,
5,595,153 B: 3,839,583 and 1,755,570 B, 2026-12-08; 5.29 MB with
Sarzana's part, 5,289,122 B: 3,533,654 and 1,755,468 B, 2026-11-21; 3.57 MB with
Aulla's part, 3,568,415 B: 1,822,535 and 1,745,880 B; 4.23 MB before format version 7
moved the parked spots, the farms and the lamps off the global file's line and the vectors'
coordinates off the tiles', 4,227,693 B: 2,126,214 and 2,101,479 B; 3.35 MB before Aulla's part, the
global file 1,247,151 B; 4.32 MB while the global file's line held the graph, the lanes and the
residents, before format version 6, and 3.62 MB before Fosdinovo's part; 2.31 MB on lucido alone,
whose global file is 0.31 MB, 311,589 B, 0.55 MB before version 6; 2.40 MB before the UCS's woods,
2.50 MB before its olive groves), where on lucido they were 3.10 MB with the vectors in the global
file, and a production build's JS heap after a forced GC was 179–181 MB with the coast's,
Pontremoli's and the Cisa's parts (2026-12-10, `?seed=1`, three runs, first frame 0.80–0.84 s and
p99 16.8 ms; 211 MB standing at Pontremoli, (−19758, 23938), 181 MB at Montelungo, (−17750, 31703),
165–166 MB at the Passo della Cisa, (−16117, 34427), and 159–162 MB at Marinella, (−11800, −13600)
and (−9071, −12606), on a production build with `gta` exposed in a copy of `main.ts`; the JS 1,324,426
B in all, the largest chunk 1,083,947 B); 172–173 MB with the coast's and Pontremoli's parts,
before the Cisa's (2026-12-10, `?seed=1`, three runs, first frame 0.72–0.74 s);
205–206 MB with the Cisa's and
Pontremoli's (2026-12-10, `?seed=1`, three runs, first frame 0.82–0.90 s and p99 16.8 ms; 234 MB
standing at Pontremoli, (−19758, 23938), 207 MB at Montelungo, (−17750, 31703), and 190 MB at the
Passo della Cisa, (−16117, 34427), on a production build with `gta` exposed in a copy of `main.ts`;
217, 246–248, 219 and 201–202 MB before its own cut of the graph in
[architecture.md](architecture.md#start-up), on the part's first build's map, 6ab6e11e01e567f9, 764
B under the final code's global file when gunzipped); 206–207 MB with the coast's part alone
(2026-12-09, `?seed=1`, three runs, first frame 0.66–0.79 s and p99 16.8 ms; 187 MB standing at
Marinella and 194 MB at Luni, on a production build with `gta` exposed in a copy of the bundle,
which reads 206 MB at the start; the build before the graph's and the grids' cuts read 270–271 MB,
[architecture.md](architecture.md#start-up)) and with Pontremoli's alone (2026-12-09, `?seed=1`,
three runs, first frame 0.73–0.79 s and p99 16.8 ms; 232–233 MB standing at Pontremoli, (−19758,
23938), and 210–211 MB at Villafranca, (−14425, 14769); 274, 321–323 and 285 MB before its cuts in
[architecture.md](architecture.md#start-up)), 242 MB with Comano's part (2026-12-09,
`?seed=1`, three runs, first frame 0.61–0.65 s and p99 16.8 ms; 246 MB standing in Comano, (42,
14592), 236 MB at Passo del Lagastrello and 221 MB on Monte Alto, on a production build with `gta`
exposed in a copy of the bundle, which reads 245 MB after a teleport back onto the start's spot),
230 MB with Bagnone's part (2026-12-08,
`?seed=1`, three runs, first frame 0.60–0.65 s and p99 16.8 ms; 232–233 MB standing at Bagnone,
(−10826, 16999), and 214 MB at Monte Sillara, both on a production build with `gta` exposed in a
copy of the bundle, as Aulla's), 209 MB with Sarzana's part (2026-11-21,
`?seed=1`, three runs each in turn with main's build, Aulla's part without the start's heap cuts,
which reads 216 MB; up from 160 MB with Aulla's part and the cuts, as the whole map's tables in the
global file grew with the part; and 222 MB standing in Sarzana, under the 245 MB issue #20 allows,
[Adding a part](#adding-a-part)); 160 MB with Aulla's part (2026-11-21, `?seed=1`, three runs, with
the start's heap cuts, [architecture.md](architecture.md#start-up); format version 7 holds it,
216–217 MB against 216 MB in version 6, five runs each in turn on main's code; 216 MB before the
cuts on 2026-11-18, against 164 MB for main's build that day: the whole map's graph, lanes, parked
spots and residents grew with it, and 225 MB standing in Aulla, under the 245 MB issue #19 allows);
164 MB with Fosdinovo's part (2026-11-07, three runs on #18's final code; 161 MB before its review's
fixes, against 130–131 MB for main's build beside them, and under the 245 MB issue #18 allows;
132–133 MB measured earlier that day with the olive groves, 130–132 MB before them; 89–90 MB on
lucido alone, 88–89 MB before the woods) where lucido's was 123–124 MB with the vectors in the
global file (the bot's heap mode, now `pnpm perf --desktop`, three runs each, 2026-10-31, before and after main's water
areas, #73; 2026-11-03 with the woods).

A tile is the square x 2000i … 2000(i + 1), y 2000j … 2000(j + 1) on the local origin, keyed `i_j`
(`TILE` and `tileKey` in `src/sim/map/kinds.ts`). The listed tiles are the region's, each tile one
of its parts' rectangles meets (`tiles` in `region.ts`): Lunigiana's 369 of the 546 in its box (i
−15…5, j −8…17: 21 columns by 26 rows) are the coast's i −8…−3 in rows j −8…−6, then Sarzana's i
−12…−6 and the coast's i −5…−3 in row j −5, then Sarzana's i −12…−6, Fosdinovo's i −6…−3 and
lucido's i −2…2 in rows j −4…0, then rows j 1…4 from i −12, then the whole rows j 5 and 6
(Pontremoli's rectangle from y 11900 adds i −13 there), Aulla's rectangle's i −12…−3 and Fivizzano's
i −3…5 from y 3900, where they meet Sarzana's, Fosdinovo's and lucido's, then Pontremoli's i −13…−7
and Bagnone's i −7…−3 in rows j 7…12, then Comano's i −2…4 in rows j 7…11, then the Cisa's i −15…−5
in rows j 13…17 (55 tiles, none listed before); its three notches are the 177 tiles no rectangle
meets: the 67 on the west, i −15…−14 for j −8…12 (west of the coast's, Sarzana's, Aulla's and
Pontremoli's parts), i −13…−9 for j −8…−6 (west of the coast's) and i −13 for j −5…4 (west of
Sarzana's and Aulla's), the 47 in an L south and east of lucido and the coast's part (i −2…5 for j
−8…−5 and i 3…5 for j −4…0, east of lucido), and the 63 east and north of the Cisa's and Comano's
parts, i −4…5 for j 13…17, i 5 for j 7…11 and row j 12 for i −2…5 (314 of 399 with the coast's and
Pontremoli's parts, and 348 of 483 with the Cisa's and Pontremoli's, whose rectangle (x
−28800…−9000, y 26000…35000) moved the box's west edge from i −13 to −15 and its top from j 12 to
17; 276 of 378 with the coast's part alone, whose box ended at x −23100, and 293 of 342 with
Pontremoli's alone, whose box ended at y −8500; 255 of 324 before both: Pontremoli's rectangle
filled the 30 tiles of rows j 7…12 west of Bagnone's part, i −12…−8, and moved the box's west edge
from i −12 to −13; 220 of 324 before Comano's part,
whose third notch was i −2…5 for j 7…12, 104 tiles in all; 190 of 216 before Bagnone's part, whose
rectangle took the box's top from y 13000 to 26000; 153 of 198 before Sarzana's part, with a
second notch i −12…−7 for j −4…0, west of Fosdinovo's part, now Sarzana's; 102 of 132 before
Aulla's part, the north-west notch i −6…−4 for j 2…6); Cesena's 4 are
−1…0 both ways, the whole box round its one rectangle (`tileRange`). The render's 192 m apron past
the bounds has no tiles of its own: it extends the edge nodes, as before. The game takes the box of
tile indices from the listed tiles, not from the bounds, and a region whose parts make an L lists no
tile in the notch the parts leave in the box round them: there a terrain or land-cover lookup reads
the nearest node or cell of the listed tiles in the nearest ring of tiles round the unlisted one (a
tie goes to the first in key order), so the ground past an inner edge of the play area extends that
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
tiles give: before, they held the notch's own land, up to 286 m off the extended edge on the L test
region, and 1,140 of its 4,774 heights and 488 covers differed (`l-region.map-test.ts` checks every
node against the tiles).

From every road the camera's view stays inside the render's 192 m apron, at the widest zoom and
any heading (measured before Fosdinovo's part: its edges are not), at most 121 m out, where the SP68
leaves the north edge at (2650, 13000) (`APRON` in `src/render/chunks.ts`). On foot the clear colour
shows past the apron where the ground falls away from a ridge by the edge (issue #3, step 3). On the
camera's geometry (30°, 500 m back, 8 texels a metre, the four seats), from a 25 m grid of the play
area within 600 m of an edge (2026-11-04): on the north edge, at the north-west seat, 141 view rays
from 79 points pass over the apron's last ground, by up to 64 m, and 72 rays from 44 points still do
past its mirrored tree crowns, 18 of those points within 30 m of path 495053637, round (6900–7060,
12760–12940). Bagnone's part (#22) joined that edge for x −13500…−4500 and Comano's (#23) for the
rest, this path included. Lucido's south edge, which Fivizzano's part leaves as it was, shows more:
1,089 rays pass over its ground alone, by up to
231 m.

| File | Lunigiana | Cesena |
|---|---|---|
| `src/sim/map/<name>.bin` (global) | 5.85 MB, 23.09 MB gunzipped | 0.36 MB, 1.33 MB gunzipped |
| `src/sim/map/<name>/<i>_<j>.bin` (tiles) | 369, 135.4 MB in all, 0.012 (−8_−8) to 0.60 MB (−7_−3) each | 4, 1.4 MB in all, 0.30 to 0.37 MB each |
| `src/sim/map/<name>/overview.png` | 7.42 MB, 3228 × 4096 px | 4.76 MB, 4000 × 4000 px |

With the coast's and Pontremoli's parts (2026-12-10), Lunigiana's global file was 5.58 MB (21.49 MB
gunzipped), its 314 tiles 116.4 MB in all, 0.012 (−8_−8) to 0.60 MB (−7_−3) each, and its overview
8.83 MB of 3527 × 4096 px; with the Cisa's and Pontremoli's (2026-12-10) 4.96 MB (20.10 MB
gunzipped), 348 tiles of 128.6 MB, 0.020 (−12_−5) to 0.59 MB (−7_−3) each, and 8.45 MB of 3710 ×
4096 px. With the coast's part alone (2026-12-09), Lunigiana's global file was 4.90 MB (18.88 MB
gunzipped), its 276 tiles 98.6 MB in all, 0.012 (−8_−8) to 0.57 MB (−7_−3) each, and its overview
7.51 MB of 3367 × 4096 px; with Pontremoli's alone (2026-12-09) 4.69 MB (18.53 MB gunzipped), 293
tiles of 109.6 MB, 0.008 to 0.58 MB (−7_−3) each, and 9.85 MB of 4046 × 3954 px. With Comano's part
(2026-12-09), Lunigiana's global file was 4.01 MB (15.91 MB gunzipped), its 255 tiles 92.2 MB in
all, 0.004 (−12_−5) to 0.56 MB (−7_−3) each, and its overview 8.50 MB of 3953 × 4047 px. With
Bagnone's part (2026-12-08), Lunigiana's global file was 3.84 MB (15.15 MB gunzipped), its 220 tiles
82.5 MB in all and its overview 7.72 MB of 3953 × 4047 px. With Sarzana's part (2026-11-21),
Lunigiana's global file was 3.53 MB (13.62 MB gunzipped), its 190
tiles 67.0 MB in all, up to 0.56 MB (−7_−3), and its overview 6.94 MB of 4096 × 2613 px. With
Aulla's part, in format version 7 (2026-11-21), Lunigiana's global file was 1.82 MB (7.69 MB
gunzipped), its 153 tiles 52.0 MB in all, 0.02 (−12_6) to 0.50 MB (−8_2) each, and its overview
5.18 MB of 4096 × 2392 px. In format version 6, before the parked spots, the farms and the lamps
left the global file's line and the vectors' coordinates the tiles' (2026-11-21, on the same
inputs), Lunigiana's global file was 2.13 MB (10.23 MB gunzipped) and its tiles 63.6 MB, up to
0.65 MB (−7_2), Cesena's 0.40 MB (1.74 MB) and 1.7 MB, 0.37 to 0.45 MB each. Before Aulla's part
Lunigiana's were 1.25 MB (6.21 MB gunzipped), 102 tiles of 42.4 MB and a 5.56 MB overview of
4096 × 3540 px (2026-11-18; the figures above 2026-11-21).

On lucido alone, in format version 6, they were 0.31 MB (1.50 MB gunzipped; 0.55 MB and 1.9 MB
before format version 6), 30 tiles of 9.5 MB in all (the largest 0.59 MB) and 3.25 MB
(3195 × 4096 px). With the vectors in the global file, before #63, lucido's was 1.89 MB (6.26 MB
gunzipped) and its tiles 5.70 MB, the largest 0.31 MB. Each `.bin` file is gzip (level 9)
of one JSON line, a newline, then packed sections. A run gets its map files from the map source
(`src/sim/map/source.ts`), which decodes nothing: the global file once, before the map is decoded
(handing one over after that throws: one map per process, [ADR
0002](adr/0002-one-map-per-process.md)), and any listed tile a lookup needs that is not in memory
(`setTileSource`). The game never fetches: the browser host downloads the global file, gunzips it
and hands the bytes to `provideMap` before anything imports the map module, then hands each tile to
`provideTile` (`src/sim/map/tiles.ts`) as the player moves ([architecture.md](architecture.md),
"Tile streaming"); the full map downloads the overview itself the first time it opens. Node (the
tests, the tools, `ritmo-devtools lint`) reads Lunigiana's global file from disk, or another built
map's (`useDiskMap`; a test picks Cesena by importing `src/sim/map/__tests__/use-cesena.ts` on its
first line), and a lookup in a tile not in memory reads that tile from disk beside it
(`tileFromDisk`). The single 6.7 MB `monzone.bin` the tiles replaced held every layer at once
(28.4 MB gunzipped).

The build hash (`hash`, 16 hex digits of SHA-256 over every `.bin` file unstamped) is in the
global file and in every tile: `provideTile` refuses a tile from another build ("map tile i_j is
from another build"). The overview carries no hash: `overview.map-test.ts` checks it is the
picture its map paints ([Checks and tools](#checks-and-tools)). The files are not in git:
`pnpm maps` builds both maps and the L test region from the pinned inputs, and CI
caches them ([Pinned inputs and CI](#pinned-inputs-and-ci)).

### The global file

`MonzoneMapJson` in `src/sim/map/format/global-file.ts` is the schema of the JSON line: `MonzoneMap`
(`src/sim/map/index.ts`, the decoded map the game reads; the railway's types, `Railway` and its
parts, in `src/sim/map/railway.ts`) with its bulk arrays and tables (the coarse grid's heights and
cover, the graph, the lanes and the parked spots) left to the packed sections after the line, which holds how many values each section has in
their place.
Polylines and rings are flat `[x0, y0, x1, y1, ...]` arrays. Rings are open: outer rings
counter-clockwise, holes clockwise.

| Field | Contents |
|---|---|
| `version` | `8` (`MAP_VERSION` in `src/sim/map/format/sections.ts`; the decoders throw on any other, saying to run `pnpm map`, so a stale file says so: 3 cut the dense layers into tiles and baked the tables built from them, 4 moved the vectors into the tiles, 5 gave the walls their levels, 6 moved the graph, the lanes and the residents off the line into sections and gave the lines their run-outs, 7 moved the parked spots, the farms, their centres and the lamps off the line into sections and the tiles' vector coordinates off theirs, 8 dropped the parked rests, the residents and the farms' centres, which the game works out where it reads them, and moved the farms and the lamps into the tiles that hold them, [A tile](#a-tile)). `readWholeMap` in `src/tools/map-file.ts` also reads the version before, and no older one (a format change writes the reader of the version it replaces and drops the one before it, [Map standards](standards/map.md)): a version-7 global file is read by its own layout (today's sections with the removed ones where they stood), each parked spot's `level` from its flags, the Carabinieri's cars picked as the parked bake picks them and given the rests the file held, and its farms and lamps handed to the tiles that hold them (`placement` in `src/tools/placement.ts`, the cut's own rule), each version-7 tile decoded as one with no farms and no lamps and given its share (`decodeUpgraded` in `src/tools/map-upgrade.ts`), so `pnpm map-diff` compares a build from before version 8 with one of today. A global file without the play area's `outline` makes the game throw, saying to run `pnpm maps` (`src/sim/map/global.ts`, `stale-map.test.ts`): it reads the outline everywhere and the Carabinieri's `spawns.police` |
| `name`, `hash` | the map's file name (`monzone`, `cesena`: its tiles are in the directory of that name) and the build hash |
| `origin`, `mPerDeg` | projection origin (lat, lon) and metres per degree |
| `bounds` | the built terrain's box `minX`, `minY`, `maxX`, `maxY` (m): the box round every part's rectangles, which the heightmap spans |
| `outline` | the play area's outline (`src/tools/play-area.ts`): flat rings on 0.1 m, outer counter-clockwise, holes clockwise (the play area left of every edge), each from its lowest (y, x) vertex; `insideRings` and `ringsDistance` (`src/sim/map/outline.ts`) test points against it. Lunigiana's is one ring of 59 vertices, Cesena's one ring, `bounds` itself. The game tests a point against the play area with it (`inPlay` and `outlineDistance` in `src/sim/map/index.ts`: teleports, bolts, herds, tunnel portals), the minimap clips to it, and the build's overview is transparent outside it; `bounds` is only the heightmap's extent |
| `heightmap` | the terrain lattice: `cell` (4 m), `cols`, `rows`, `x0`, `y0`, and `ax`, `ay`, the region's anchor (`region.ts`), only where it is not (x0, y0); its nodes are the tiles'. The lookups (`heightAt`, `terrainZ`, `coverAt`) and the land cover's raster (`coverBlocks`: its scanline and its cells near a wall or a road) measure a point's cell from the anchor (`anchorOf` in `src/sim/map/kinds.ts`), so a point keeps its height and its cover to the bit, and the bake its tables, when a part grows the box west or south and brings no data near the point ([What growing a region changes](#what-growing-a-region-changes)); Lunigiana's names lucido's corner, `ax` −2900, `ay` −6100, its box's corner lying at x −11500 since Fosdinovo (x −5300 with Fivizzano), and Cesena's anchor is its corner, so its file names none |
| `tiles` | `{ i, j, zmin, zmax }` per tile, south to north then west to east: its lowest and highest node, decimetres |
| `place` | `floor` and `downslope`, the sky's place ([weather.md](weather.md)), fitted at build time over every node the listed tiles hold (`listedNodes` in `grid-tiles.ts`: an L's notch has none) |
| `coarse` | `cell` (64 m), `cols`, `rows`, `x0`, `y0` on the origin's multiples over the bounds; the nodes' heights and the cover there are its two packed sections, as the tiles' lookups read them (in an unlisted tile, the nearest listed node and cell). For hosts reading far from the player, never the sim |
| `roads` | each road's attributes (`RoadInfo`), indexed by the graph's edges and the level crossings: `id`, `cls`, `name?`, `ref?`, `w`, `surface`, `oneway?`, `ramp?` (a motorway's or trunk road's slip road), `bridge?`, `tunnel?`, `passage?` (a tunnel through a building, OSM's `tunnel=building_passage`), `layer?`, `maxheight?` (an underpass's OSM clear height, m), `verge?` (where people walk, m from the centreline on either side, on the three roads pulled in off the railway; else w/2 + 0.8 m, 0.3 m on paths, steps and tracks). Its line, `pts` and `z`, is in the tiles ([A tile](#a-tile)) |
| `rail` | `id` (OSM way, negative for a track only the CTR has; not unique: the pieces cut from one way at its switches and the CTR's bridges share it), `kind?` (none on a line; off the lines `loop` or `siding`, from the topology), `bridge?`, `tunnel?`, `pts`, `z` (the bed under the sleepers per vertex, the rail head `RAIL_LIFT` 0.12 m higher, where the rails are drawn; at grade, more than 6 m from a level crossing, the terrain is at most 0.05 m higher and 0.5 m lower, but beside a lower road along the line). Tracks meet only at piece ends; no polyline repeats a vertex |
| `railway` | `lines`: `{ pieces: [{ rail, rev }], maxspeed: [[from s, to s, km/h]], runOuts: [before, after] }`, each a path of running pieces (`rail` indexes `MAP.rail`, walked backwards when `rev`) from terminal (a dead end on the play area's outline) to terminal, consecutive pieces sharing an end vertex, s in m from its first vertex, and `runOuts` its track on beyond the play area past its first terminal and past its last (`RailLine` in `railway.ts`, [section 9](#9-the-railway-railwayts-platformsts-rail-clearts)), each a list of stretches `{ pts, z, bridge?, tunnel? }` (flat x, y and the bed's z, walked away from the terminal, its first vertex the terminal's), empty where no track runs on in the box; `stations`: `{ name, line, s0, s1, side }` (side 1 right of the line's direction, −1 left), by line and s0; `crossings`: `{ road, nodes, x, y, line, s }` (`road` indexes `MAP.roads`, `nodes` the graph's nodes, `line` −1 and `s` −1 where only a loop or siding is crossed); `platforms`: `{ area, walkway?, name?, axis, top }` (`area` indexes the whole map's areas, its rings copied into `derived.platforms`; `axis` the line's centreline along it, `top` per axis vertex in m a.s.l.) |
| `pois` | `id`, `kind` (`key=value` or `area:<kind>`), `name?`, `x`, `y` |
| `districts` | `name`, `x`, `y`, `r` |
| `graph` | how many values each of `xy`, `edges`, `traffic` and `walk` holds; the node coordinates (flat x, y), the edges (flat `a, b, roadIndex` triples) and the traffic and walk edge indices are sections (below) |
| `walls` | `reach` (how far any wall sticks out of its midpoint along either axis, 33 m: the 64 m outline walls), `lattice` (each wall kind's and the trees' broad-phase corner, below) and `counts` (`walk`, `drive`) |
| `vectors` | how the vectors are cut into the tiles: `halo` (32 m, `HALO`: each feature lies whole in every tile it comes that near), `counts` (how many roads, buildings, water pieces, areas and barriers the whole map has, which a feature's index runs up to: 15,782, 77,427, 5,527, 35,629 and 498 on Lunigiana, 2026-11-21) and `lattice`, the corners of the broad phases that answer a box query over the tiles in the whole map's order, where the whole map's broad phase put them: the buildings' (the lowest corner of any building's box) and the rivers' sound's (the lowest water vertex) |
| `spawns` | `player`: `{ x, y, angle }`; `parked`: the parked spots, `{ x, y, angle, level, truck? }` decoded, `level` a bit per vehicle model (`VEHICLE_MODELS[k]` is bit k) that stands within 15° of level there, `truck` where a truck also clears the walls (baked), which sections hold (below), the line holding `{ spots, models }`: how many spots there are and the vehicle models a spot's flags name bit by bit (`VEHICLE_MODELS` when it was built, so the file does not depend on that list's order); no rest is stored: the game works a car's rest out where it parks it, `restOn`; `carabinieri`: the two spots nearest the station (below) where a Panda and a Carabinieri car both stand level, each `{ spot, rest }` (`spot` indexes `parked`, `rest` the settled `[z, pitch, roll]`), baked because their cars are placed at setup, 1.8 km from the start on Cesena, with the station's ground not in memory (`bakeCarabinieri` in `src/sim/parking.ts`, the pick `pickCarabinieri` in `src/sim/map/parked-spots.ts`); `police?`: `{ x, y }`, the Carabinieri station the build chose (Lunigiana's POI 14183344901, Cesena's 806564311) |
| `lanes` | baked: per vehicle model, each traffic edge's lane offset travelled b → a then a → b (`graph.traffic` order), −1 where the model may not drive it; the line holds `table`, every distinct offset ascending (131 on Lunigiana, 111 before Aulla's part, the lane fit's float noise such as 2.0500000000000003 among them, kept to the bit), and `counts`, each model's lanes in the order the decoded map lists the models; the lanes themselves are a section of indices into the table, which the game keeps as they are: a `Uint8Array` per model, a `Uint16Array` past 256 offsets (`LaneTable`, `offsetAt` in `src/sim/map/lane-table.ts`) |
| `derived` | what the build works out from the vectors for the readers far from the player, where the tiles holding them need not be in memory (`Derived` in `index.ts`): copies of what the railway points at, `crossings` (per level crossing, its road's line, which the trains and the crossings read anywhere), `platforms` (per platform, its area's rings, for the trains' look-out) and `stations` (per station, the first station building of its name, or null: its canopy's wall); and tables the game's own code bakes, `bells` (`{ id, x, y, z, h }`, the tallest church or tower of every district that has one, heard all over the map: 109 on Lunigiana), and `mouths` (every road tunnel's mouth, by road and its first end first: `{ road, x, y, z, angle }` where its portal stands, and either `crown`, `throat` and `back` (how far it stands back into the tunnel from the road's end, m) for its portal, `head: true`, `throat` and `back` (0) for an underpass's head wall, or `open: true` at the road's end, [section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts); 56 on Lunigiana) |

The global file's sections follow its line in file order (each coded as a tile's are, [A
tile](#a-tile)):

| Section | Integers | Bytes | Stride |
|---|---|---|---|
| coarse heights | the coarse grid's nodes, decimetres, each row delta-coded from its first node | 2 | its columns: the node to the south |
| coarse cover | the land cover of the 4 m cell north-east of each node | 1 | its columns |
| graph xy | the graph's node coordinates, decimetres (the build rounds the map to 0.1 m) | 4 | 2: the previous x or y |
| graph edges | (a, b, road) per edge | 4 | 3: the previous edge's |
| graph traffic, walk | edge indices, ascending | 4 | 1 |
| lanes | each model's lanes, model by model in the line's order, as indices into `lanes.table` | 2 | none |
| parked xy | each parked spot's (x, y), decimetres (the build rounds them to 0.1 m) | 4 | 2: the previous x or y |
| parked angles | each parked spot's angle, milliradians (the build rounds them so) | 2 | none |
| parked flags | per spot, bit k where the k-th of the line's `spawns.parked.models` stands level there, bit 6 (64) where a truck fits | 1 | none |

A section with no stride holds each value itself, zigzag-coded. The graph's integers take 4 bytes:
on Lunigiana neighbouring coordinates lie up to 212,969 dm apart, too far for 2. A zigzag-coded
byte holds lane indices below 128 only, so they take 2 bytes (0.8 KB more gzipped than 1 on
Lunigiana), and a stride on the residents could overflow on negative values. A double that is no
whole number of a unit (a rest, a farm's centre, a lamp's numbers) travels as its two int32 words,
big-endian, every value's high word and then every value's low word, so like bytes sit together,
with no stride, which would overflow across a change of sign; −0 is written as 0, as JSON wrote
it. Decoding gives plain arrays and objects, as `JSON.parse` did, each value the same double (a
coordinate's decimetres over 10, a parked spot's angle its milliradians over 1000, a lane its
table's double, a resident its float32, a double its words) and each object's keys in the bake's
order, every array of its own length (a pushed one keeps up to half its length again spare). So
nothing the sim reads moved: every value decoded from the version-7 build is the version-6
build's to the bit, keys in the same order, on Lunigiana, Cesena, the L and the coast, global file
and tiles alike, and `pnpm map-diff` found no differences (2026-11-21; version 6 against version 5
likewise on 2026-11-07). The build throws on a coordinate or parked spot that is not a whole
number of decimetres, an angle that is not one of milliradians, a double that is not finite, a
parked spot with a key the file has no place for (`PARKED_FIELDS`), a level bit no model of the line has, a lamp of another kind and more than 32,768
distinct lane values. They moved off the line for issue #5's scale check: the game parses the line
with `JSON.parse` at load, and Lunigiana's was 8,319,700 B with Fosdinovo's part (#18), 5.66 MB of
it the graph, the lanes and the residents as text (version 6), and 4,560,301 B with Aulla's part,
3.67 MB of it the parked spots (2.09 MB, their rests' 17-digit doubles most of it), the farms
(0.65 MB), the lamps (0.52 MB) and the farms' centres (0.41 MB), which Sarzana's part (issue #20)
was estimated from its inputs to take to 8.6–9.8 MB (version 7); with the part, in version 7, it is
1,850,520 B (2026-11-21), 2,001,735 B with Bagnone's part (2026-12-08), 2,082,088 B with Comano's and 2,427,812 B with Pontremoli's (2026-12-09). Lunigiana's first `decodeMap` in a fresh Node process takes 44.6–45.9 ms
after 15.2–16.4 ms of reading and gunzip with Sarzana's part (five processes, 2026-11-22, at a load
average of 3.5–3.8); with Aulla's part it took 31.0–34.7 ms after 8.6–9.9 ms, against 36.5–56.1 and
12.8–14.6 ms in version 6 (five processes each in turn, 2026-11-21, under a load average of 7–9;
23.1–23.5 and 6.5–6.6 ms in version 6 on 2026-11-07, at 3–4, against 21.2–21.6 and 12.4–12.8 ms in
version 5).

Version 8 took what the game can work out where it reads it off the file ([ADR
0009](adr/0009-per-place-tables-worked-out-or-in-the-tiles.md), issue #188): the parked rests, the
walk edges' residents and the farms' centres, 2.85 MB of the global file's 5.85 MB gzipped, and put
the farms and the lamps into the tiles that hold them, where the trees lie. Lunigiana's global
file fell from 5,849,399 to 2,511,144 B and Cesena's from 358,730 to 150,698 B (2026-12-11); the
four start tiles grew from 1,756,955 to 1,767,483 B and the 369 tiles together by 0.63 MB (a farm
costs 5 B and a lamp 45 B in a tile before gzip: 65,647 farms and 13,433 lamps on Lunigiana), the
largest, −7_−3, from 600,658 to 620,516 B, under the 700,000 B a tile may weigh. The global file
still grows with each part, by the graph, the roads' attributes, the spots and the POIs. Every
value decoded from the version-8 build equals the version-7 build's: `pnpm map-diff` found no
differences on Lunigiana, Cesena and the L, the version-7 build read as one of version 8
(`decodeUpgraded`), its Carabinieri's cars picked again and each farm and lamp placed again; and
the saves of seeds 1, 7 and 42 hash as main's every 600 steps over 3,600 steps.

The baked tables are what the game would otherwise work out at load from the dense layers and the
vectors, which it now holds only near the player. Each is computed by the game's own code at build
time (one entry each in the registry of `src/tools/bake-landings.ts` and `src/tools/bake.ts`,
[Pipeline](#pipeline)): the lanes by `bakeLanes` (`src/sim/lanes.ts`),
the parked spots' level bits and truck bit by `bakeParked` and the Carabinieri's cars by
`bakeCarabinieri` (`src/sim/parking.ts`), the water's floor by `bedOf`
(`src/sim/water/channel.ts`; it is kept on each water piece in the tiles), the farms by `bakeFarms`
(`src/sim/population/farms.ts`; each in the tile that holds its building's centre), the lamps by `bakeLamps`
(`src/render/sky/lamps.ts`; each in the tile that holds it), the road tunnels' mouths by `bakeMouths` (`src/render/mouths/index.ts`)
and the bells by `bellsOf` (`src/tools/bells.ts`).
`src/tools/__tests__/bake.map-test.ts` runs them again on the shipped map, refits the place over
the joined heightmap's listed nodes and checks `derived`'s copies against the whole map's vectors,
so a change to that code fails `pnpm test:map` until `pnpm map` bakes the tables again;
`cesena-bake.map-test.ts`
does the same for Cesena in a process of its own (a process loads one map), so a change needs
`pnpm map --region cesena` too. `bake.test.ts` and `cesena-bake.test.ts` bake again only the
parked spots, water beds and farms within 1 km of Monzone station and of Cesena's start, so
`pnpm test` already fails on most such changes (the lanes, the Carabinieri's cars, the lamps, the bells and
the mouths are worked out map-wide, and only the map checks catch them; `tunnels.test.ts` bakes
the SR445's, the 196 m track's, the 87 m path's and Pieve San Lorenzo's underpass's mouths again).

Gzipped on their own (gzip at level 9, as the files are; 2026-11-21), Lunigiana's line is 298 KB,
its biggest fields the roads' attributes 119 KB, the POIs 91 KB, the rail 43 KB and `derived` 24 KB,
and its sections the parked rests 1,038 KB, the graph's coordinates 566 KB, the farms' centres
411 KB, the residents 325 KB, the lamps 287 KB, the coarse heights 194 KB, the edges 178 KB, the
parked spots' positions 65 KB, the lanes 62 KB, the coarse cover 46 KB, the spots' angles 22 KB, and
the farms' buildings and flags, the traffic and walk sets, the spots' flags and the lamps' kinds
7 KB or less each (with Aulla's part the line 147 KB, its roads 56 KB, the POIs 46 KB, the rail
19 KB and `derived` 13 KB, and the parked rests 505 KB, the graph's coordinates 349 KB, the
residents 164 KB, the coarse heights 153 KB, the farms' centres 151 KB, the lamps 139 KB, the edges
91 KB, the spots' positions 32 KB, the coarse cover 31 KB, the lanes 28 KB and the spots' angles
12 KB). The line is 1.85 MB before gzip (1,850,520 B; 892,288 B with Aulla's part, 4,560,301 B
before version 7, 2,639,642 B before Aulla's part, 8,319,700 B before version 6 with Fosdinovo's)
and the sections 11.77 MB (6.80 MB with Aulla's part); Cesena's line is 0.34 MB (340,523 B;
340,632 B when version 7 came in, 959,515 B before version 7, 2,355,974 before version 6), lucido's
alone 0.65 MB in version 6 (651,626 B; 1.88 MB before version 6, 6.20 MB with the vectors). Gzipped
one layer and one tile at a time and summed over Lunigiana's 102 tiles before Aulla's part
(2026-11-07), the vectors are the areas 10.73 MB, the water 4.32 MB, the buildings 1.16 MB, the
roads' lines 1.08 MB and the barriers 11 KB; before gzip 30.26, 14.22, 4.95, 2.83 and 0.02 MB, the
largest tile's JSON line 0.97 MB (−4_1). On lucido alone's 30 tiles they are 1.95 (2026-11-07; 1.92
on #17's map, before the olive groves, 1.51 before the UCS's woods), 1.06 (the baked floor at full
precision 36 % of it), 0.30 and 0.28 MB and 6 KB, and its largest line 0.79 MB (0_0; 0.77 MB before
the olive groves, 0.70 MB before the woods). A feature lies whole in every tile it comes near, so a
tile's vectors repeat their neighbours': summed over the tiles, the roads' lines take 1.60 times
their bytes, the water 1.45, the barriers 1.29, the buildings 1.08 and the areas 2.97 (the box of
one forest, area 879, reaches 56 of the 102 tiles, and its 113 rings with it).

### A tile

A tile's JSON line (`TileJson` in `src/sim/map/format/tile-file.ts`) is `{ version, hash, i, j,
walls, trees, farms, lamps, coordinates, vectors }`: the counts of its walk, shore and drive walls, of
its trees, farms and lamps and of the integers its coordinates section holds, and the vectors round it (`TileVectors`, below),
each xy array (a road's, a river's or a barrier's `pts`, a building's `outer` and each of its
`holes`, each of an area's `rings`) replaced by its vertex count, its coordinates in the first
section. Each layer of the vectors is `{ ids, items }`: each feature's index in the whole map's
list, ascending, and the feature, whole:

| Layer | Each feature |
|---|---|
| `roads` | the road's line (`RoadLine`): `pts` and `z` (surface elevation per vertex); its attributes are `MAP.roads[id]` |
| `buildings` | `id` (OSM id, or negative for a survey's: `survey-ids.ts`, [section 3](#3-features-featurests)), `kind`, `name?`, `h` (wall height above `z0`), `z0` (lowest ground under the footprint: the grid at its rings' vertices, as it stood before the paths' approaches, [section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)), `style`, `ruins?`, `tint`, `outer`, `holes?` |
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
| trees | (x, y) whole metres from the same point (trees stand on whole metres), the scale in hundredths | 2 | 3: the previous tree |
| tree ids | each tree's id (its lattice cell's number, [Trees](#12-trees-spawns-districts-treests-spawnsts-districtsts); its look's seed), ascending | 4 | 1 |
| cover | 500 × 500 cells, the land-cover index | 1 | 500: the cell to the south |
| walk, drive wall levels | each wall's level (a bridge's parapet's, its deck's top; a wall under a deck's, the ground's there: [section 10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)), decimetres a.s.l., or −32768 (`NO_LEVEL`) for a wall that stands at every level | 4 | 1 |
| farm buildings | each farm's building, its index in the whole map's list of buildings (ascending, and with it the farm's index in the whole map's list) | 4 | 1 |
| farm flags | per farm, 1 where it is rural, 2 where pigs are kept by it | 1 | none |
| lamp ids | each lamp's index in the whole map's list of lamps, ascending | 4 | 1 |
| lamp kinds | per lamp, 0 for `wall`, 1 for `pole` | 1 | none |
| lamps | every lamp's x, then every one's y, z, nx and ny (m, m a.s.l.), as int32 words | 4 | none |

The coordinates come first (format version 7 moved them off the line), so a reader of the vectors
alone decodes the line and that one section (`decodeTileVectors`, through `decodeHead` in
`sections.ts`; the full map's detail reads a tile so, [architecture.md](architecture.md): in Node
1.09–1.12 ms at the median of Lunigiana's tiles and 2.27–2.39 ms for −7_2, against 1.25–1.28 and
2.49–3.45 ms parsing the line alone in version 6, five fresh processes each in turn on 2026-11-21
under a load average of 7–9), and
`relineTile`, with which the build gives each tile its vectors once the cut has packed its dense
layers, writes the line and the coordinates again and keeps the sections after them; stamping the
build hash rewrites the line alone. Every vector coordinate the build writes is a whole number of
decimetres (all 8,619,730 of Lunigiana's, Cesena's, the L's and the coast's tiles on 2026-11-21,
`pts`, rings and the water's alike), so each decodes as the double JSON gave, and the build
throws on one that is not. They take 4 bytes, from the same point as the walls: a feature lies
whole in every tile it comes near, so a forest's rings reach kilometres past it. The farms' and the lamps' numbers are doubles that are no whole number of a unit, so they travel as their two int32 words (`toWords`, `fromWords` in `baked-tables.ts`), big-endian, every value's high word and then every value's low word, so like bytes sit together, with no stride, which would overflow across a change of sign; −0 is written as 0, as JSON wrote it. As text they were
most of each line: on Lunigiana the move took the tiles from 63.6 to 52.0 MB gzipped (−18 %), the
largest from −7_2's 648,583 B to −8_2's 499,103 B (−7_2 488,678 B), the four start tiles from
2,101,479 to 1,745,880 B and the longest line from −7_2's 1,128,944 B to −10_4's 332,048 B;
Cesena's tiles from 1,678,643 to 1,383,674 B, its largest from 450,541 to 365,994 B, the L's
largest from 549,191 to 453,292 B and the coast's from 364,683 to 314,242 B (2026-11-21, the
builds either side of it). The move is for Sarzana's part (issue #20): its densest tile, −7_−3 in
the old town, estimated from its inputs at 0.70–0.75 MB in version 6, broke the 0.7 MB scale check.

The farms and the lamps come last (format version 8), the only sections the bakes complete: the cut packs the dense layers first, with none, and `relineTile` appends them once the bakes have run, beside the vectors it sets. The levels come before them (format version 5 added them). With the parapets' levels alone they added 15 KB
to Lunigiana's tiles gzipped (30.47 to 30.48 MB) and 2.5 KB to Cesena's: most walls have none, so
each tile's level sections are runs of one value (the walls under the decks, levels and all, add
44.4 and 13.1 KB: [section 10](#walls-under-the-decks)).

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
- **Farms** (`TileData.farms`): each in the tile that holds its building's centre (`buildingCentre`: the mean of its outer ring's vertices), which also holds the building (a tile holds every building whose box comes within `HALO` of its square), the same way as the trees: in an unlisted tile, in the listed tile round it nearest the centre. A farm's order key is its building's index, which ascends with the farm's index in the whole map's list, so the tiles carry no farm id of their own, and the centre is not stored: `farmsNear` works it out from the building when the tile's farms are first read.
- **Lamps** (`TileData.lamps`): each in the tile that holds its point, as the trees lie, with its index in the whole map's list of lamps, which the pieces' draw order and the night lights' pool keep.
- **Vectors**: every road's line, river, barrier, building and area with a segment's box (a
  building's or an area's outer ring's box) within `HALO` (32 m, `src/sim/map/kinds.ts`) of the
  tile's square, whole, with its index in the whole map's list, in that order (`TileVectors` in
  `src/sim/map/format/tile-file.ts`, cut by `tile-vectors.ts`). The tile indices are clamped to the
  box of the listed tiles, so an edge tile holds what lies past the bounds by it too, and a feature
  near an unlisted tile goes to all the listed tiles round it (`tilesRound`). A feature thus lies in
  every tile it comes near: on Lunigiana 13,504 of the 15,782 roads and 71,605 of the 77,427
  buildings lie in one tile, a road in up to 6, the 79 buildings by a tile corner in 4, the forest
  area 4155 in 58, and a water piece of a river polygon's in every tile the polygon lies in, the
  Vara's 135716629 in 56 (2026-11-21; with Fosdinovo's part 3,104 of the 3,969 roads and 22,344 of
  the 24,331 buildings in one, a road in up to 5, a water piece in up to 6, the 30 buildings by a
  tile corner in 4 and the forest area 879 in 56; on lucido alone 821 of 1,039 roads and 5,870 of
  6,388 buildings in one, and a forest whose box spans the bounds in all 30). The halo is more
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
`graph`, `heightAt`, `wallsNear`, `treesIn` (which hands each tree's position, scale and id),
`districtAt`, `roadClassOf` and `buildingStyleOf`. It reads the vectors through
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
  Lunigiana's is 3228 × 4096 px at 0.08 px/m (7,424,226 B, 2026-12-10, 13.2 MP, about 53 MB decoded;
  3527 × 4096 px at 0.10 px/m and 8.83 MB with the coast's and Pontremoli's
  parts and 3710 × 4096 px at 0.09 px/m and 8,451,292 B, 15.2 MP, about 61 MB decoded, with the
  Cisa's and Pontremoli's, 2026-12-10; 4046 × 3954 px at 0.12 px/m and 9,851,185 B, 16 MP, about 64
  MB decoded, with Pontremoli's part alone, 2026-12-09; 3953 × 4047 px and 8,498,210 B before Pontremoli's part, 7,721,099 B before Comano's;
  4096 × 2613 px at 0.12 px/m with Sarzana's part, 6,939,570 B;
  4096 × 2392 px at 0.13 px/m with Aulla's part, 5,175,289 B, 4096 × 3540 px at 0.19 px/m before it,
  3410 × 4096 px before Fosdinovo's; lucido's alone 3195 × 4096 px at 0.41 px/m), Cesena's 4000 ×
  4000 px at 1 px/m, the L test region's 4096 × 3328 px at 0.85 px/m, the retired coast test region's 4096 ×
  2731 px at 0.68 px/m (2,060,529 B, the sea in `seaDeep` and the beaches in `sand`, `AREA_HEX`) and
  the 3x's 4096 × 1750 px at 0.18 px/m.
- **Look**: `OVERVIEW_RATIO` is 5, so its lines are as wide as on a map 4096 / 5 ≈ 820 px on its
  long side, between a 1280 × 720 window's map (600 px on its long side, north to south again with
  the Cisa's part; 694 px east to west from Fosdinovo's part to Pontremoli's) and a 1920 × 1080
  window's (960 px; 1,111 px). Shown on those, they come out 0.73 and 1.17 times as wide as the full
  map painted them live before #63 (0.85 and 1.36 with Pontremoli's part, on a map 694 and 1,111 px
  wide, 0.73 and 1.17 before Fosdinovo's part, on a map 600 and 960 px tall): one picture cannot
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

## Checks and tools

The checks over the whole built map are map checks: `*.map-test.ts` files, which `pnpm test:map`
runs and `pnpm check` and CI run after `pnpm test`. `pnpm test` keeps only checks that read the
tiles and features round named spots, mostly Monzone station, so what it checks does not grow with
the map ([architecture.md](architecture.md#checks)). Run `pnpm test:map` after every `pnpm map`.
On 2026-10-31, with the vectors in the tiles and the water areas (#73), it ran 133 tests in 41 files
in 7.4 s on a 14-core Mac (before #73's merge: 118 in 40 files in 7.7 s at a load average of 6.5,
52 s of CPU with each file alone), the 3x test region's 5 skipped;
with the 3x built, those 5 pass in 5.4 s and 46 s of CPU alone. That morning it held 102 tests in 30
files (5.7–6.0 s, 37 s of CPU). The split took 21 s of CPU out of `pnpm test` on 2026-10-30 (228 to
207 s), when `pnpm test:map` held 58 tests in 20 files. On 2026-11-03, with #11's checks (the
buildings' ids and the 2009 sheets' buildings below, Pontremoli's town in [Test
regions](#test-regions)), it held 142 tests in 43 files, all passing with the 3x built, in 10.5 s.
On 2026-11-07, with Fosdinovo's part, it held 176 tests in 61 files, 171 passing and the 3x's 5
skipped, in 38.7 s within `pnpm check`, and with the review's fixes 181 in 64 files, all passing
with the 3x built, in 40.3 s. On 2026-11-17, with the retired coast test region's checks (issue #13), it
held 206 tests in 72 files, 201 passing and the 3x's 5 skipped.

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
bounds). On the build of 2026-12-10 (hash 974d52c5bef3d08f) the A15's lines over the part read 123
pieces and 45.6 km (y −1,805 to 34,331), 112 and 43.1 km, and a 3-piece Parma bore line of 1.28 km
(y 33,043 to 34,317).

`src/sim/map/__tests__/map.map-test.ts` (78 s alone on 2026-12-10, its profiles checks in
`profiles.map-test.ts`, 44 s) checks the built map, read whole (`wholeMap`
in `src/tools/map-file.ts` joins its tiles back into one heightmap, wall list, tree list, land cover
and list of each layer of vectors, every feature once, in the whole map's order, each road its
attributes and its line), as `rail.map-test.ts`, `railway.map-test.ts` and `clearance.map-test.ts`
read it: heightmap coverage (every listed node over −17 m and under 2030 m, whole decimetres: the
lowest the sea floor off Lerici in the coast's tiles, −16.0 m at (−15248, −15000), the Gulf of La
Spezia's in Sarzana's box, beyond its play area, −11.0 m at (−22856, −8500), none as low as the −71.8 m junk Emilia-Romagna's DTM gives outside its region; over 10 m
before Sarzana's part), spawns clear of walls and off traffic lanes (a spot's walls read on its
ground's level, as the build's clearance and the game's bodies meet them: Aulla's spot by Via Chiosi
(−13593.1, 4595.9) lies under the A15's twin viaducts 136414829 and 311245878, between their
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
theirs; and Sarzana's 58: the issue's ten first, Sarzana, Santo Stefano di Magra, Ponzano Magra,
Falcinello, Vezzano Inferiore, Vezzano Superiore, Arcola, Romito Magra, Caprigliola and Ceparana,
then every other village and hamlet in its play area the traffic graph reaches, Montebello di Cima,
Bolano's north of y 3900 in Aulla's part, among them, each on its OSM place node: Caprigliola's
166.1 m east-south-east of the issue's point, its walls' node, and Sarzana's and Arcola's in their
pedestrian centres, which the map walks as paths, 106.1 and 87.5 m from traffic (Via
Circonvallazione north of the one, a residential street, 1116520102, west-south-west of the
other), where the check lets them reach 110 and 90 m, 80 m for the rest; Vecchietto and Casa
Borsi, 103.0 and 91.2 m from traffic, are left out, and so are Valeriano, Canarbino and Monti di
San Lorenzo, whose roads reach the rest of the network only past the play area: [Known data
limitations](#known-data-limitations)); and Bagnone's 44: the issue's nine first, Bagnone,
Castiglione del Terziere, Malgrate, Virgoletta, Treschietto, Vico, Corlaga, Gabbiana and Lusana,
then every other village and hamlet in its play area the traffic graph reaches, each on its OSM
place node: Castiglione del Terziere's 46.1 m from the issue's point, its castle, Malgrate's
5.8 m, Virgoletta's 176.8 m from its castle and Treschietto's 371.3 m from its castle's ruin, and
Castiglione's lanes mapped as paths, its road ending 133.5 m from the node, so the check lets it
reach 140 m; Castello, Groppo, Montale and Valle share a name with another part's hamlet, so each
is keyed with its district's name apart; Salano and Fenale, reached by traffic, are left out:
Salano's lanes are tracks, which hold no kerbside spot, and Fenale's 90 m disc stands between
Treschietto's and Querceta's, whose rims take its spots; Baccana, Bosco, Ripola, Gavazzana, S.
Bernardino, Irola di Sopra, Biglio, Posponte di Lusignana and Vignolo di Lusignana lie 159 m to
3.0 km from any traffic; and Comano's 22: the issue's nine first, Comano, Crespiano, Camporaghena,
Torsana, Bottignana, Sassalbo, Tavernelle, Taponecco and Varano, each on its OSM place node, 0.2 to
0.5 m from the issue's point, then every other village and hamlet in its play area the traffic graph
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
`BARRIER_TOL`, as its walls are its edges cut into pieces of 16 m at most, each end rounded to
0.1 m, up to 0.071 m off it: at 0.05 m a guard rail along the deck of the Ponte "Magra"
(1512164527), opened 1.2 m each side of the track 121716422 under it, read as a terrain wall on
the track at (−19137.7, −213.4)), no drivable road inside a footprint, closed building interiors (a
body starts on the nearest road where it stands clear of the walls: one already in two is pushed out
in the order the broad phase hands them, which a grown region moves), one traffic component reaching
the station, Monzone Alto and each of those villages; `profiles.map-test.ts` holds the checks from
here to no perched water: grades within 1.5× the class limits, plus the
0.1 m elevations' rounding over the 8 m measured (every class but paths and steps has one; a track
shortcut pinned at both ends by the bends of one quarry road may only be the straight line between
them, and so may any road's stretch between two junctions where the uncarved DTM between them climbs
steeper than that itself: Sercognano's Via Vittorio Emanuele at 29%, the lane down from Posara at
43%, a track at Pieve San Lorenzo at 37%; Sarzana's three links that climb past it are listed as known
limits, each of which must still climb past its limit, so a fix drops it, while any other fails: [Known data limitations](#known-data-limitations)), bridge and underpass clearances (a road
bridge 5.4 m or more over the rail's bed; the rail over a road the road's `maxheight` plus 0.6 m,
4.6 m untagged (`UNDERPASS`, 4 m), as a sign gives a lower clearance under Sarzana's tracks: Via
Ghiarettolo's and Via Madonna dei Mari's underpasses are signed 2 m, Via Caduti del Lavoro's and
Via Penten's 2.9 m, where a blanket 4.6 m failed them; a drivable road under a road bridge its
`maxheight`, 4 m untagged, plus the 1.5 m deck, less that rounding, but the track bridge 99473194
over the A12's two carriageways at (−15376, −4706), a known limit that must still fall short), no
perched water (but a lake's own, within 1 m of its level, over its carved bed: the stream through
the pond 560 m east of Soliera stands 2.6 m over its bed), and valid names, classes, styles, area
kinds and districts (each of those villages is its own HUD name, Equi Terme's station and spa
included, the Fortezza della Verrucola Verrucola's; Monte Sagro, Pizzo d'Uccello, Cima Belfiore,
Monte Tondo and La Pizza, and Passo dei Carpinelli, Passo di Tea,
Passo del Romito and Foce del Cucco name themselves, and so do Forte Bastia, Monte Grosso and
Monte Boscoleto, found by their OSM nodes (five peaks are named Monte Grosso), as do Bagnone's
nine, Monte Sillara and Passo di Badignana among them; the Fortezza di
Sarzanello, inside Sarzana's town disc, names its hill alone, OSM's Fortezza Castracani among it,
and every building it names stands inside its disc, as the Brunella's do; a landmark disc overlaps
a village's at exactly the eight places [section
12](#12-trees-spawns-districts-treests-spawnsts-districtsts) lists; at least 80% of the buildings
in a settlement, those with 10 or more others within 150 m, sheds counted neither way, stand in a
district disc (84.2% on Lunigiana, 41,083 of 48,807, 2026-11-21; 83.5% before Sarzana's part,
sheds counted), where the share of every building fell to 79.5% with Fosdinovo's farmhouses and
huts, and would be 79.6% with Sarzana's part's; CTR street names cased like "Via XX Settembre"
and "Via Castel dell'Aquila"). It also checks, on Lunigiana, Cesena and, when built, the L (in CI
always), that no two buildings share an id but the pieces of one footprint: pieces
alike in kind, name, style, ruins and tint, a survey's each parted from the nearest other piece of
its id only across the corridors `clipBuildings` cut out of the footprint (every point of the gap
between them, every 0.25 m, within `corridorHalf` and 0.5 m, `CUT_SLACK`, a raster cell and the
trace's tolerance either side, of a road that clips), an OSM multipolygon's outer rings any
distance apart (Cesena's relations 1083815 and 2026837). A corridor parts the pieces across its
width or, along a footprint's edge, along its length: a fixed 6 m, set when the widest gap on
Lunigiana was 4.11 m (Via San Rocco's 2.4 m corridor along a house by Viano), failed the A15's toll
canopy by Pontremoli (−661966131222167), which its 7 m ramp 1416343424, a motor road's corridor its
whole width, parts 6.98 m wide (issue #24). Lunigiana holds 82 such ids (2026-11-21), 81 a survey's road clips, 78 of 2 pieces, 2 of
3 and one of 4 (21 of them the NC5's, 60 the 2019 CTR's), and OSM's building 700764113 in 2 (60
with Aulla's part, 37 with Fosdinovo's, 19 before it; lucido alone 5, all a survey's), Cesena 6 of
OSM and the L 1; a far house given another's id, in a scratch copy, failed it 7,471 m off. On the
same four maps it checks that no two buildings share one outline (two comuni's DBT archives of one
survey hold the same units, and the map drew 528 of them twice, under each comune's ids, which the
id check could not see) and that no OSM building's centre stands in a DBT unit (red on the build
that kept a zone's cut copy: 7 by the Carpinelli road, 849867953 among them; [section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). And it checks that the Carrara
side's buildings come from the CTR 1:2000 of 2009: some building carries the 2009 sheets' id slot
(`SOURCES.ctr2009` × 2¹⁶ + section 22D, 197,183), and so does the church whose outline holds (−441,
−4844), the Chiesetta alpina, which OSM's chapel 700633221 drew before. `readSurveys` skips a source
whose folder is missing, so a build on a `data/raw` without the 2009 sheets would keep OSM's
buildings there and fail no other check; on #11's first build, whose buildings are OSM's there, it
fails on both counts. And that Fivizzano's walled centre is stone: every building whose centre lies
5 m and more inside one of its four cores (`STONE_CORES`, traced on the walls' outline to 5 m) is
stone, but its churches (#17's acceptance).

`src/sim/map/__tests__/water.map-test.ts` holds the water's checks over the whole map that
`map.map-test.ts` held before issue #19: the rivers' widths by reach (the Lucido's, and the ways
either side of each threshold of the Aulella's, the Rosaro's, the Mommio's, the Bardine's, the
Bardinello's, whose gorge's pair lies within 2 m of its 267 m, the Osca's and the Penolo's, the
Taverone's and the Magra's, the Parmignola's and the plain's canals' (issue #21: the unnamed canals 135653576 at 4.57 m of ground and 135653584 at 5.13 m, either side of the 5 m that parts a canal's 4 m from a ditch's 2), the Magra's estuary 124–340 m across its polygon, the Taverone's (32 km of watercourse) and the Rosaro's (1,026 m) above Comano's part's
seam, and the Pesciola's head and last way at 6 m: with the gorge's threshold
at 270 m the rebuilt map gave 797860907 6 m, and the check fails; the sizes come from
`water-sizes.ts`), catchments growing downstream with no tributary's mouth taking the area of the
water it joins (a jump that water could not have given, reading less there, may be a D8 path
crossing the last segment: the ditch 812989995 on the plain by Santo Stefano di Magra gathers
1.47 km² 86 m before its end, where the ditch 896202894 it joins reads 0; the Lucido's 47 ± 2 km² at
its mouth: 46.4; the Rosaro's 14.5 ± 0.5 where it crosses y 13000 (an entry's where it came into the play area, until
Comano's part), near half what it
carried when its heads were sized as the gauge's 208 km² less the map's D8; the Aulella's 202.5 ± 3
at Fivizzano's west edge, x −5300, and 318.5 ± 3 at its mouth, the 10 m DTM's 319.3, and 200.7 ± 3
at the Soliera gauge's sample (the map's 199.91, under ARPAL's 208 and over its 0.95), with the
Rosaro's 83 ± 3 at its mouth in it; the Bardine's
65.3 ± 2 at its mouth (63.0 before Sarzana's part made ground of the notch beside its heads); the
Magra's 54 where it crosses y 26000 ("the Magra crosses y 26000 with 54 km²": the Magra rises in
the grid since the Cisa's part, 53.96 there; an entry's 54.1 with Pontremoli's part, 422.4 at y
13000 before it) and the Taverone's
67.9 ± 0.5 where it crosses x −4500 (the Taverone rises in play with 3 heads under 0.1 km²), the
Taverone's 86.7 ± 2 at the end of 700556145 and the Magra's 930.5 ± 5 at y 3900, where it left the
play area before Sarzana's part, each a D8 on the 10 m DTM; the Torrente Bagnone's 59.9 ± 2 where it
meets the Magra (it left the play area at x −13500 with 55.4 before Pontremoli's part), of the 59
km² the Autorità di bacino gives it; the Vara's 556.6 where the outline cuts it (552.6 over the west
edge) and 605.6 ± 5 at Fornola, which the Magra adds, and the Magra's 1,637.0 ± 5 at y
−8500 and 1,691.2 ± 5 at the sea (the coast's part, issue #21),
under the 1,700 the Autorità di bacino gives it at its mouth; every stream `OFF_MAP` lists in play
and reading its area, at least what it brings, on the piece that starts within 10 m of its point,
or, where no piece starts there, on the piece whose first sample is nearest it (an entry beyond
the outline has none, and stands alone under its name; the name's largest area let the Gordana's
lost entry pass, 3.96 km² at x −24700 and 48 further down, on the Cisa's first build, and the Pilaca's
second arm, whose one piece reads 0.04 km², hide behind the first's 3.0 until
issue #24's review; the Torrente Dorgia's entry, whose
water all runs down La Spezia's side outside the mask, failed it, where the build had added its 1.8
km² nowhere, and so did the Magra's, the Taverone's and the Rosaro's at y 13000 once Bagnone's part
grew the grid past them, the last two entries gone with Comano's part, and the Vara's, the Durasca's
and the Magra's once Pontremoli's did, and the y 26000 and x −24700 ones once the Cisa's did: [section
6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)); and none of the three a fill
lake's D8 ran a river down before the water beyond the play area was burned, the side stream
140780331 by Soliera under 1 km², Il Canalaccio under 6 and the Canale del Torchio under 5, 4.39
since Sarzana's part); the Vara–Magra confluence monotone, every piece within 3 km of Fornola and
every piece of the Vara falling down its course and meeting the water it joins at its level, none
perched more than 1 m over its bed on the plain (issue #20's acceptance), and on the plain under 15
m the Magra's and the Vara's polygons holding, at every wet point of a 16 m lattice, a waterway's
water from inside the polygon and, more than 1 m over the rivers', only a tributary's that meets
them (5,173 wet points, 8 over by up to 2.24 m; 213 faults read on the waterways' whole courses);
and no walk or drive wall a body in a wide river meets (a parapet on its deck's level meets none:
the A15's over the Magra by Caprigliola, at 69.8 m, passes 0.005 m from a vertex of the river at
41.5 m) and shore walls by it, read by the outline of the lake or river polygon the river runs in,
points within 30 m of the play area's outline left out; and Comano's lakes (issue #23): Lago Paduli
(OSM relation 1363347, 1,150 m long, no `ele`) at one level, 1,149.7 m, its spill, under the 1,150.2
m the surface model and the 10 m DTM read at its median (the issue says about 1,150 m; Wikipedia gives about 1,157 m and 38.6 ha, where OSM's ring holds 28.3, a 7 m difference no height of the surface model supports, left open), 74 %
of its ring's nodes carved under it and 25 % a bank over it, only its edge's nodes (0.4 %) between;
Lago Padule (93986030, 1,166.7 m) and Lago Lungo (145113816, 1,182.7 m), flat on the LiDAR; and Lago
Squincio (46848921), whose ring the build keeps whole, 11 of its 24 vertices in play and the rest
beyond the outline, at 1,241.5 m, the 10 m DTM's 1,242.1 at the median less its spill; and the
Cisa's part's two (issue #25): Lago Verde at (−26662, 27492), 1,044.7 m, and Lago di Screvarezza
at (−17984, 33846), 1,221.1 m, both drawn as lake areas.
`src/sim/map/__tests__/canals.map-test.ts` (issue #21's "the plain canals fall monotonically to the
sea"; `canals.test.ts` over the tile by Fiumaretta, where `bedOf` is the code under test) reads
every water of the map with a vertex under 5 m (`PLAIN`: the coast's canals, drainage ditches, the
Parmignola and the Magra, and 4 ways of the earlier parts) and fails where a surface or a bed rises
downstream of the vertex before it, or a surface of the vertex it flows into, unless a road or the
rail passes within 25 m, which explains a culvert's dip under an at-grade road or a bridge's cap and
the way back up (beds meet at a confluence where the terrain puts them, a tributary's mouth in a
culvert up to 0.3 m under the water's it joins). It read 47 beds rising 0.01–0.5 m on the build
before `bedOf` held them; 27 of the plain's canals and ditches end in a field where OSM stops
drawing them, short of the sea, so the check says they never rise, not that every one reaches it.
`src/sim/map/__tests__/carriageways.map-test.ts` joins every motorway's pieces end to start into
carriageways, on Lunigiana, Cesena and each built test region (`regions.ts` beside it, which the
levels and approaches checks read too), and checks that each climbs or falls at most the motorway
pass's 6% over any 100 m, plus the 0.1 m rounding (issue #19's acceptance): before the motorway pass
stopped relaxing its grade the A15's Parma carriageway at Calcinara sagged 8.1 m under its twin and
climbed 6.7% over 100 m out of the sag; today its steepest is 5.89%. With the Cisa's part (issue
#25) it covers the A15's lines over the part too, 123 pieces and 45.6 km (y −1,805 to 34,331), 112
pieces and 43.1 km, and a 3-piece Parma bore line of 1.28 km, all within the 100 m window, and
`map.map-test.ts`'s deck check reads every road bridge: 13 of the A15's 21 deck pieces reaching
north of y 26000 cross 9 roads at grade, in 17 crossings there, the tightest 1.40 m over the
clearance needed (695968758 over the unclassified 45013606 at (−19488, 29590), 6.9 m against 5.5 m;
the check allows 0.1 m of rounding under it).
`src/sim/map/__tests__/approaches.map-test.ts` checks, on Lunigiana, Cesena and each built test
region (`regions.ts`), that every joint of a path or steps at grade with a path's or steps' bridge
or tunnel (189 on Lunigiana before part 5, 110 on Cesena, 7 on the L, 28 on the retired coast test region), and with another path or
steps at grade (1,452, 911, 22 and 278), ships both ways at one level, within half the 0.1 m
rounding (Cesena's Sottopasso del Mare known, by OSM id; a known joint that meets its deck fails
until it is dropped): a path fitted once, before a later approach lifted a vertex it shares, stood
1.3 and 0.9 m off the steps and the path it meets at Aulla and Fosdinovo, and the coast's piers' dry
pieces 0.2–0.4 m under their decks' ends. It also checks that a building an approach (or the way on
from it) runs on, its far corners (15 m beyond those ways) on flat ground, stands no more than 1.5 m
under them, where a gentle slope keeps Cesena's apartments 153198967 1.0 m under its far corners: on
the grid the approaches carved, Cesena's station (185180766) stood 4.8 m under them. A house whose
ground falls on past those ways' reach out from its lowest corner stands on a hillside no approach
carved, and is left out: the Fortezza di Sarzanello's survey footprint (−1475604735736255) reaches
from its flat hilltop at 279.5 m 1.6 m down the hill's south face, to a corner the footway 139720096
passes 2.3 m off, and 20 m on out from that corner, past the footway's reach, the hill stands at
275.1 m. The rule still finds Cesena's station lowered the 4.8 m it once stood under its plaza,
which its own test checks. And it checks that no path's or steps' bridge dips more than 1 m between
two higher points of it (35 on Lunigiana before part 5, 19 on Cesena, 2 on the L, 24 on the retired coast test region): the coast's
cycle footbridge 522153380 sagged 4.3 m. Fitted at the terrain's level, Aulla Lunigiana station's
steps stood 4.1–5.8 m over its underpass at their joints, the sidewalk and the footway off two
footbridges stood on the SS62's deck 7.7 and 9.9 m under them, and paths off footbridges over
streams 2.5–3.6 m under them, in the bank's carve; `deckEndsShut` in the deck checks holds a path
approach's deck end shut to the ground beside it, but for the steps' bridge 717897184/1065384887 at
(−16438, 5072).

`global-file.test.ts` in `src/sim/map/format/__tests__/` round-trips a small global file through
`encodeMap` and `decodeMap` (a newline inside a name, the coarse grid, and the graph, the lanes,
their float noise and their models' order kept and a model with no lanes, and the residents, to the
bit, the line holding their counts and the lanes' table; the parked spots, a spot with no rest and
a truck's among them, the farms, their centres and the lamps to the bit, −0 read back as 0, keys in
the bake's order, and a spot's flags read against the models the line lists, in whatever order),
and `tile-file.test.ts` a tile through `encodeTile` and `decodeTile` (negative values, the widest
deltas, an empty section, walls with and without a level, the vectors' keys in their order, a
building's holes and an area's rings kilometres past the tile, the line holding each xy array's
vertex count), `decodeTileVectors` over the line and the coordinates alone, and `relineTile`
setting the vectors (its line and coordinates written again) or the hash alone as `encodeTile`
packs them; they check that a file of another version, a value too far for its section, a level
for every wall but one, a wall or tree id short of its count, a tile whose sections do not end
with the file, a graph, parked spot or vector coordinate off the decimetre, an xy array of an odd
length, a parked spot's angle off the milliradian, a rest out of the models' order, a rest, farm
centre or lamp value that is not finite, a lamp of another kind, a resident that is not a float32
or more than 32,768 lane values throws; `stale-map.test.ts` that the game refuses a global file
without the play area's outline. `anchor.test.ts` rewrites Lunigiana's
global file to start its heightmap a tile east and north of its anchor, which the file then names,
and checks that `heightAt`, `terrainZ` and `coverAt` answer to the bit as on Lunigiana itself (read
by `lookups.ts` in a process of its own) at 440 points round Monzone station; measuring from the
first node instead, as before the anchor, it fails on all three.
`src/sim/map/__tests__/tiles.map-test.ts` checks the cut: the listed tiles are the region's
(Lunigiana's 369 of its bounds' 546, south to north then west to east), each with a file and the
notches' none, with their lowest and highest nodes (the nodes two tiles share are
`seams.map-test.ts`'s, below), each wall lives in the tile of its midpoint and each tree in the tile
of its point and no wall reaches farther than `walls.reach`, `heightAt`, `terrainZ` and `coverAt`
read the tiles bit for bit as the whole heightmap and land cover give them, a point's cell counted
from the anchor and the notches' nodes and cells the nearest listed ones (at points on and beside
every seam, inside every tile, far past each corner of the bounds, and so in every tile of the
bounds, each notch's too; a notch lies at a corner of the bounds, found from the list: Lunigiana's
at the north-west and south-east today, since Sarzana's part filled the one at the south-west), and
`wallsNear` and `treesIn` answer exactly as one broad phase over the whole map does (1,500 boxes
1–60 m across, half of them within 40 m of a seam; the trees' on the region's fixed corner, which
need not be their lowest).
`tiles.long-test.ts` (`pnpm test:long`, 0.48 s alone) checks, round three boxes by Monzone
station and a fourth on a bounds wall where the outline crosses a tile seam nearest the corner
(0, 0), found by geometry ((4900, −2000) today), each box holding a wall of every kind itself (the
16 m cells' corner, each kind's lowest wall, moves as a part grows the box), that `wallsNear`
answers the same in the same order whatever is in memory and in whichever order it came: it read
the tiles round its boxes twice over in 0.45 s on main and 0.53–0.55 s with Fosdinovo's part,
whose box moved the outline's west and its tiles off the (0, 0) cluster, so it left `pnpm test`
(the Long checks rule of [CODING_STANDARDS.md](../CODING_STANDARDS.md)). `tiles.test.ts`
(0.39–0.40 s) checks that every wall whose box overlaps a query is found (among the walls of the
tiles within `walls.reach` of it: a wall lives in the tile of its midpoint), that a lookup in a
tile not in memory throws, naming it, and that `cellCorners` reads a cell's four nodes as four
`nodeAt` calls do; both read their fixtures from `tile-kit.ts` beside them.
`src/sim/__tests__/seams.long-test.ts` (`pnpm test:long`) drives two cars across the x = 0 and y = 0
seams on Via Borgo
Monzone by the station: every frame's world and the final save are the same with the tiles read in
lazily and dropped every 20 steps as with the nine tiles round (0, 0) in memory.

The vectors read from the tiles answer as the whole map's did, and the checks compare them with one
broad phase over the whole map joined from the tiles (`wholeMap`), as the game had before #63:

- `src/sim/map/__tests__/vectors.map-test.ts`: each tile holds, whole and in the whole map's order,
  exactly the features with a segment's or outer ring's box within the halo of it, or of an
  unlisted tile it is round, and the waterways of each river polygon it holds, and `buildingsIn`
  hands the same buildings in the same order as one `staticGrid` of 64 m cells over the whole map's
  (1,500 boxes 1–600 m across, half of them within 80 m of a seam and the rest within 300 m of a
  building: 35,274 found on Lunigiana on 2026-11-07, 35,876 before the copies two sources both
  mapped went, 39,266 before Fosdinovo's part), its lattice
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
  it since issue #20), at 21,257,558 points on Lunigiana before the coast's part (seeded ones, half by the seams, every
  road and river vertex, every 4 m over each lake's and river polygon's box and every 16 m bucket of
  road). One file took 611 s alone on 2026-12-10, longer than a CI shard can spare, so the check
  runs in 16 slices (`ground-slices.ts`, 45 s alone for the first, one run): each file walks every
  point and draws its random values in the order the whole check does, so each point's inputs are
  the whole check's, and compares 256 consecutive points in turn (`inSlice`), so each point is one
  slice's; `ground-slices.test.ts` checks that the files are exactly 1 to 16.
  `ground-cesena.map-test.ts` does the same on Cesena and `ground-l.map-test.ts` on the L; the
  slices add 4,000 seeded points over the coast's nine tiles, its sea included, whose pieces the
  tiles cut ([Test regions](#test-regions)). `ground.test.ts` checks round Monzone station's tile
  corner (0, 0) that they answer the same whatever tiles are in memory and in whichever order they
  came, and that a road's level is its surface's within the halo and none farther off, and, from
  the Cisa's part (issue #25's acceptance), that `groundY` on every SS62 segment midpoint within
  100 m of the Passo della Cisa (−16117, 34427) is within 0.5 m of the road's surface and over the
  terrain, as the per-tile buckets (issue #5) keep y past 32.8 km, where the old keys aliased.
- `src/tools/__tests__/deck-ground.map-test.ts`: on Lunigiana, Cesena and the L (the retired coast test region's 48
  decks among them), the ground keeps out of every road and rail deck's slab (its 0.9 m under the deck's top)
  more than 4 m in from its outer ends (the issue's measure, its own constant, not the pass's end
  runs; a joint with the next piece of the bridge is no end, `jointsOf`), and nearer them stays at
  most 0.05 m over its profile, read every 0.5 m along and across the slab on the drawn mesh; where
  a node behind the ends of the deck and of the pieces joined to it is a corner of the triangle
  drawn there (its abutment) the approach's ground decides (section 7). It fails on 125 of
  Lunigiana's 219 decks, 49 of Cesena's 56 and 32 of the L's 57 built on `main`, without the pass,
  and on 115, 45 and 30 with the pass's first end runs, as long as the slab took to stand clear; it
  takes 1.1 s.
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
  140780504) stops none. It fails on 4 of Lunigiana's bridges and 16 of Cesena's built before the
  walls had levels (none of the L's), and on 4 and 14 with the levels dropped from today's build;
  1.3 s alone before the coast, most of it reading the three maps.
- `src/sim/__tests__/under-decks.map-test.ts`, `under-decks-cesena.map-test.ts` and
  `under-decks-l.map-test.ts` (the L's skipped without its build, failing in CI; the coast's piers
  and bridges are Lunigiana's now): on every road bridge, the game's own walking and driving
  (`under-decks.ts`). From every point under its slab, every metre along and across it, where
  someone stands clear on the ground (not on another deck) with room to stand (2.7 m under the
  deck's top) next to one with less, a walker heads straight for the nearest ground under the slab
  within 0.45 m of the top and 4 m or more from its ends (the issue's measure), 5 cm a step, keeping
  to its level (`footZ`) and stopped by the first walk wall it meets (`walkBy`), or by stepping onto
  another deck: it never comes up onto the deck at a point abeam of it. Under a drivable deck a
  Panda does the same from where there is room for the tallest vehicle (3.55 m under the top), 0.1 m
  a step, its wheels on `groundZ` and stopped by the drive walls on their level (`moveCar`). And
  along each road meeting each end, from 6 m back along it to 6 m onto the deck, a walker on its
  centreline and on either verge (`walkSide`, the road's then the deck's) and a Panda on its
  centreline that with nothing in their way are on the deck as they cross its end meet no wall with
  a level. Since issue #19 each sets out on that road's level, and the car leaves out a road turning
  30° or more onto the deck, as no car turns in place onto one. A verge dipping 2 m (`ONE_LEVEL`)
  under the deck's end on its way, or running beside the deck more than 2 m past its end, is left
  out: 14 of Lunigiana's verge walks, 16 of Cesena's and 2 of the L's, the walls stopping 5
  Lunigiana deck ends' and 1 Cesena one's ([Walls under the decks](#walls-under-the-decks)). Built
  without the walls under the decks it fails on 7 of Lunigiana's 167 road decks on foot and 7 by
  car, 1 of Cesena's 50 on foot and 2 and 2 of the L's 23 (the ground the pass lowers keeps most
  decks out of reach), and on the build before the verges' openings round the ends (and the ground
  past 4 m) on 18 Lunigiana deck ends, 7 Cesena and 2 on the L. It takes 2.3, 0.3 and 0.3 s (0.33 s on the retired coast test region). On Lunigiana it lists what no rule clears, each item of which must still
  fail, so a fix drops it, while any other failure fails it ([Known data
  limitations](#known-data-limitations)): the steps' bridge 717897184's last end, in a
  micro-mapped knot by Aulla; and Sarzana's, by the user's choice after three rounds of fixes
  (issue #20): the A15's viaduct 156568131, which a walker and a car climb from the road
  491595994 beside it, and the ends of two short decks over ditches, the residential bridge
  262912001's first and the service bridge 1149354824's first, whose verges meet the walls under
  them.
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
- `src/hud/__tests__/location.map-test.ts`: the road the HUD names, read from the roads of the
  player's place, is the old answer over the whole map's roads, by every fourth vertex of every
  road, on it and off it, and along every tile seam; `location.test.ts` checks the same round
  Monzone in two residency orders, and that it names nothing where the place is not in memory.
- `src/audio/places/__tests__/water.map-test.ts`: the rivers' sound's reaches, built per tile and
  gridded at 32 m on `vectors.lattice.water`, are those of one grid over every reach of the whole
  map's water, the same in the same order, each once, with their geometry (1,500 boxes 1–800 m
  across, half of them within 80 m of a seam).
- `src/tools/__tests__/playtest-drive.map-test.ts`: the playtest bot's default drive
  (`defaultRoute`, below), chained from the whole map's roads, runs from within 600 m of the start
  to within 500 m of Vinca, across the x = 0, y = 0, y = −2000 and x = 2000 seams.
- `src/tools/__tests__/terrain-seams.map-test.ts`: the seams between the terrain's sources (issue
  #10), read from the DTM fetch-rt wrote (the tiles' files with each cell's source, or a test
  region's `dtm-src.bin`) on the build's own 4 m grid (`dtmDem`'s nodes, each the mean of a 5 m
  square), over Lunigiana's listed tiles (the 10 pairs of sources that meet there: Liguria's DTM's
  with the LiDAR and the 10 m DTM since Fosdinovo's part, and with the sea since Sarzana's, at the
  Gulf of La Spezia's corner of its tiles, beyond its play area; and the 10 m DTM's with the sea
  since the coast's part, where Massa-Carrara's 10 m DTM meets it at 0 m east of the Parmignola:
  2,437 seams, the worst 0.04 m over the steps round it; 2026-12-09, build 9154d95cb7d7a56b). Of
  the pairs, only the 10 m DTM's with the LiDAR steps over 1 m more than the terrain round it, at
  the two scarps below (0.95 m at most elsewhere; the surface model by the 10 m DTM 0.70 m, Liguria's
  DTM by the 10 m DTM 0.44 m and by the LiDAR 0.61 m), Monte Sillara's summit there (the
  highest node within 100 m of (−5336, 22825) within 5 m of its 1861 m; on the retired test region's
  terrain it stood at 1859.4 m, on Lunigiana's at 1858.8 m, on the bent 10 m DTM), and the coast
  test region ([Test regions](#test-regions)); the Sarzana test region's seam, the LiDAR's 0.34 km²
  with Liguria's DTM at 298 nodes, its worst 0.06 m under the steps round it, went with that region
  into Lunigiana's. A step is how far the height difference across a seam lies outside the
  differences beside it, 3 nodes either side on its own line and the two beside it, each within one
  source (`seamSteps` in `__tests__/seam-steps.ts`): a slope, a kink or a cliff on one side gives
  none, a ledge its height. Rough ground has steps of its own (on the retired ridge test region 0.6%
  of the LiDAR's node pairs step over 1 m, 0.005% of the 10 m DTM's and none of the surface
  model's): so the test holds every seam to at most 1 m more than the largest step within one source
  within 20 m of it. Lunigiana's seams pass it by 0.95 m at most (the worst of each two sources'
  seam in each part, 2026-11-21 and, for Bagnone's and Comano's, 2026-12-08: Comano's LiDAR by the
  10 m DTM by 0.95 m at (−3672, 20156), its surface model by the 10 m DTM by 0.70 m at (−3896,
  21508), which stepped 3.33 m, 2.14 m more than the terrain round it, at (1796, 20708) before the
  surface model gave up the ground no 10 m DTM measures ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)), and the 10 m DTM by
  Emilia-Romagna's DTM by 0.69 m at (4968, 18016); Sarzana's LiDAR by Liguria's DTM by
  0.61 m at (−12064, −5052), over its 5,633 node pairs, where its 6 node pairs between the LiDAR and
  the 10 m DTM and 2 between that and Liguria's DTM step less than the terrain round them;
  Fivizzano's surface model by the 10 m DTM by 0.53 m at (9860, 11596); lucido's by 0.30 m;
  Fosdinovo's by 0.52 m, the LiDAR by the 10 m DTM in Carrara at (−4776, −5328), its LiDAR by
  Liguria's DTM ed. 2023 by 0.37 m at (−8020, −5196) in Castelnuovo Magra and the 10 m DTM by it by
  0.19 m at (−5912, −5928) in Luni, over 1,466, 758 and 632 node pairs, 1,242, 756 and 630 before
  Sarzana's part; and the sea by Liguria's DTM by 0.21 m at (−21676, −6824), beyond the play area,
  over 4,207; Bagnone's, over its tiles' nodes north of y 13000, the LiDAR by the 10 m DTM by 0.86 m
  at (−9328, 21864), over 4,115 node pairs, the surface model by the 10 m DTM by 0.50 m at (−8816,
  24648), over 26,629, the 10 m DTM by Emilia-Romagna's DTM 5x5 on the crest by 0.27 m at (−5536,
  23140), over 2,669, and the surface model's 20 node pairs with the LiDAR under the steps round
  them). The retired Bagnone ridge test region's passed by 0.59 m (the LiDAR by the 10 m DTM; 0.94
  m, a strip of the surface model, with the canopy filter's one pass); with the band left out it
  failed by 3.9 m, with no bend at all by 12.0 m, and without the canopy filter by 8.6 m. The steps
  themselves reach 2.84 m on Bagnone's part, at (−11740, 24560), 1.73 m on that test region and 3.42
  m on lucido, under the Rocca di Tenerano, where a gully the LiDAR shows ends against the 10 m DTM,
  as steep as the gully's walls round it. Two places are excused (`SCARPS`), where the real ground
  steps at a seam and the test cannot see it: a step of the LiDAR's at its last node has no LiDAR
  node past it to bound it, so it never counts among the terrain's own. At each the 2010 flight's
  strip ends on a rock band the 2021 orthophoto (`rt_ofc.5k21.32bit`) shows, whose face its last
  metres climb and the 10 m DTM past the strip lacks. Under Fivizzano's ridge, at (9808, 10444),
  grey rock and boulders, the west face in shadow (the 2021 surface model climbs 7–8 m over 3 m
  along it): the seam there steps 2.03 m, 1.10 m more than the terrain round it. Below the ridge in
  Bagnone, at (−6624, 21444), a band of grey rock across the woods, east–west from x −6650 to −6590
  at y 21437–21447, which the LiDAR climbs 20 m over its last 8 m (6–6.5 m between its 2 m cells):
  the bent 10 m DTM carries on up from the LiDAR's last cells, 1.1–3.0 m from them, but the 4 m
  nodes either side of the seam take the face, a step of 6.46 m, 3.83 m more than the terrain round
  it. The retired ridge test region's own 2 m cells, aligned to its own crop, put the node above the
  face on the LiDAR, so it counted the face among the LiDAR's own steps there and passed. A seam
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
    building, by its id, and no id is two: 2,927 polygons of `L6871` and 1,290 of `L6870` (a
    polygon under 0.5 m² is a sliver, which every survey's reader drops, `flatRing`: 6 of the part's
    buildings and 3 of its minor buildings), and each layer's file holds the server's count
    (`numberMatched`);
  - at least 90% of the buildings (`L6871`) whose outline meets the window, clipped to it, stand
    1.5–45 m over the lowest ground at their outline on the terrain the chain wrote, as the build
    measures a building's height (`build-output.ts`): 2,868 of 2,959, 96.9%. Of the minor buildings
    496 of 1,299 do, which it prints: their eaves stand about a metre over Liguria's DTM, and the
    build gives the rest their default 2.5 m ([Known data limitations](#known-data-limitations));
  - the building under the cathedral's point (OSM's relation 14443127, the Basilica Cattedrale di
    Santa Maria Assunta, at 44.1121353, 9.9623806) is a church, the station's passenger building,
    at (−13564, −5850), a station, and every id is in the NC5's slot. Of the 4,258 buildings and
    minor buildings clipped to the window: house 2,735, shed 1,299, industrial 162, church 36 (the
    cathedral's bell tower among them, coded a church), ruins 12, construction 6, station 6, barn 2;
  - the land use's kept polygons in the window are the Magra plain's 8 natural basins (5121) and 2
    quarries (131), all south of y −6800, and the hills' 29 broadleaf and 3 mixed woods, 16 olive
    groves and 9 vineyards, 67 in all;
  - south of y −6000, away from the LiDAR on the hills at the window's north-east corner, the
    terrain is Liguria's own DTM (`ligRaster` over the window's crops) within 0.1 m at the median
    of its nodes on Liguria's DTM, as the bend fades (`LIG_FADE`);
  - `unround` settles on a crop of the DTM (−7_−3), and on the same raised 1,500 m, under
    `MAX_SWEEPS` (relaxed in 32 bits, the raised one ran all 2,000 sweeps).

The overview's checks: `src/tools/__tests__/overview.map-test.ts` fails when a built overview (both
maps' and, built or in CI, the L's) is not the image its whole map paints now,
so a change to the look, the palette or the vectors needs `pnpm maps` again, as a stale bake does;
`overview.test.ts` checks its size (3195 × 4096 px for lucido's bounds, 4000 × 4000 for Cesena's),
the look on an L-shaped map (grass on the play area alone, the areas, the water, the roads by class
narrowest first, a tunnel dashed, no paths, the buildings on top, transparent in the notch), that
three sea pieces meeting on tile lines inside a pixel, at the retired coast test region's 0.68 px/m, paint the sea's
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
round the spot with a vertex, a building's first, within 1 km, 22 and 970 by the station, 2 and
3,777 at Cesena's start), so `pnpm test` fails too: proven red by changing the parked
cars' `TILT_LIMIT` (0.26 to 0.2) and the farms' `RURAL` (60 to 50, again with #63). The lanes, the
lamps, the bells and the residents are worked out map-wide, so only the map check catches a change
to them.
`src/tools/__tests__/tile-map.test.ts` cuts a 24 m map into its four
tiles and joins them back as they were (walls in order, trees with sparse ids merged back in id
order, which is not their tiles' order) and the walls' levels, with the region's tree corner; gives a
tile the trees of every part of trees that fall in it, merged by id;
puts each vector whole, with its index and the water's baked floor, in every tile it comes within
the halo of, joins them back and writes the vectors' counts and lattice corners; gives a vector by
an unlisted tile to the listed tiles round it; refuses a road whose verge reaches past the halo and
a tile from another build; and stamps each tile as `encodeTile` packs it with the build hash.
`map-upgrade.test.ts` reads a version-7 build, written by the test with the sections that left
(the rests, the residents, the farms, their centres and the lamps) where they stood and its tiles
with no farms or lamps, as the same build of today's: the Carabinieri's cars picked, each farm and
lamp in the tile that holds it (`decodeUpgraded`).
`terrain.test.ts` checks that `decimetre`, which rounds each node of a tile's window into the
`Int16Array` the later phases and the cut read, throws for a height that does not fit int16
decimetres (4000 m, −4000 m, 3276.75 m, NaN, infinity) instead of wrapping it, and that `sampleGrid`
reads a grid in decimetres as it reads the metres they were rounded from, bit for bit.
`src/__tests__/maps.map-test.ts` checks that every listed tile of both maps and, built or in CI,
both test regions has its file, of at most 0.7 MB, and that each map's global JSON line is at most
8,000,000 B (it failed on the build before version 6: "lunigiana: the global file's JSON line is
8319700 B"), and `maps.test.ts` one tile of each.

`src/tools/__tests__/overlap.map-test.ts` reads every building of the shipped map: no two of
different sources (OSM's and each survey's, by the id's slot) share half the smaller one's area,
nor an old-schema ruin ring and a unit of its own sheet (`overlapShare` in `overlap.ts`, the build's
own measure). On the build before `apartFrom` it found 70 such pairs among the 530 it measured; now
none among 331. Two buildings of one source may stand on each other, so it reads none of those.
In the unit tests, `overlap.test.ts` checks the share (0.5 and 0.4 for half and two fifths of the
smaller covered, 0 for a courtyard's hole and for an L round a house's corner) and that `apartFrom`
drops a copy and a larger building over small kept ones, never one that overlaps none;
`surveys.test.ts` that `bySourcePriority` drops a later source's copy outside the earlier one's
mapped area but keeps units of one source stacked; `ctr.test.ts` that a synthetic 2009 sheet's
ruin ring over its house goes and an L round the house's corner stays; and `features.test.ts`
that an OSM building over a surveyed one goes and that `building=no` and `building=roof` ways and a
`building=no` multipolygon are no buildings and keep their areas' kinds (each red before its fix),
and that an OSM castle or fort stays in a survey's mapped area but where a surveyed building takes
half of it, while any other OSM building there goes (issue #20). `addresses.test.ts` checks the
address vote: an address names its own road; one by a road beyond
the play area, and one 150 m from any road, names none; one by a cut way's piece beyond the play
area names its piece in play; and a way two streets vote for goes to the one with more votes
(the old vote fails three of the four).

`src/tools/__tests__/seams.map-test.ts` is a map test: it reads every tile of both maps, so it grows
with the map and runs in `pnpm test:map`, not `pnpm test`. Wherever two listed tiles meet it checks
each tile's own copy: every node they share has one height, and the walls carry on across the seam
as the tiles store them: each wall of each kind in exactly one tile, and at both ends of every wall
that crosses a seam the tiles within `walls.reach` hold the same walls touching that point as the
whole map does (the shore walls, closed outlines, an even number); the test gathers only the walls
touching those ends, as every wall's ends at once, by point, outgrew the heap on Lunigiana's 220
tiles. On a tile with one border node
raised by a decimetre the height check fails, and with a wall crossing x = 0 moved into a tile 2 km
away (or dropped) the wall check fails. The roads need no check of their own: every tile a road
comes within the halo of holds it whole, the same line with the same z per vertex
(`vectors.map-test.ts` checks each copy against the whole map's), so a road's z has no seam, and
the ground under a road where it crosses a seam is read from the shared nodes alone (bilinear on
the seam's column or row), which the height check covers.

`src/tools/__tests__/water-areas.test.ts` checks every node of a synthetic scene against its
expected height: a lake on a flat basin (its median, capped at a low outlet's spill, OSM's `ele`
over both; its bed shelving from the shore to 3 m, an island over it left, its edge raised to hold
it), two river polygons meeting across a river and a tributary (carved to the floor at the nearest
point, the seam between them carved as their inside, a bank over the river and the outer edge
left, but raised to the floor where a ditch along it lies under it in the pass before the claims, a
gravel bar raised only in the pass that raises bars) and a river polygon no river reaches
(still water); that windows meeting at a column through the lake and its outlet, or at a row across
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
along; its level never over every node of its cells, and water in each lake but the three the LiDAR
reads no hollow under and those every node of whose cells is its edge (four on Lunigiana); a river
polygon's built surface falling downstream through it and its outer edge left over its waterways'
bed where they run in it (to the 0.1 m both are read in, and the bed a metre along the water at
most, where the build cuts it at the polygon's unrounded edge), but where a road or the rail
reaching it lies under that bed (30,998 of Lunigiana's edge nodes checked and all 523 of Cesena's,
issue #20); no tree, parked car or player spawn in the water; and Lunigiana's whole sea under 0 m but
where the shore holds it (1,876,357 nodes, 1,518 at the coastline, 1,565 raised on 2026-12-09;
`sea-checks.ts`, which `coast-sea.map-test.ts` also runs on the coast's nine tiles). `spawns.test.ts` keeps a parked car's box and the
player's spawn out of a lake, `walls.long-test.ts` (`pnpm test:long`) rings a lake with shore walls,
leaves a river polygon's carved banks open and keeps a house's walls out of the middle w/2 of a path
that reaches into it (Giucano's footway four cells into a house, and Fivizzano's 0.56 m from a
house's corner, which no cell centre's carve reached: each red before its fix), `cover.test.ts` pins
the cover bytes (the sea's 27 and the sand's 28 last), draws the woods first, the UCS's conifer and
mixed over a forest and every other area over each wood, an olive grove over a wood, grassland,
farmland and residential land and a farmyard, a park and a square over it, draws the bars over the
river and the line's bed only outside the water, and a beach's sand over the open land, the rock and
the built covers over the sand and the sea over them all, and `features.test.ts` maps the water
tags, `ele`, the POIs and the orchards (an olive orchard a grove, an untyped one below 600 m of the
ground given, none without it), and untagged water its namesake watercourse runs through a river
polygon, while a lake, a pond, water another stream or an unnamed one runs through and a namesake
that only passes by stay still water (the lower Calcandola, issue #20).

The coast's checks (issue #13, part 5 #21) read the shipped map's coast, the nine tiles x
−14000…−8000 by y −16000…−10000 (`COAST` in `coast-map.ts`): `readMapWindow` (`map-file.ts`) joins
their heightmap and land cover (the grid they span, clipped to the map's), the features in any of
them by their index in the whole map's lists (`roadIds` for the roads, which `roadLevel` takes),
and the walls and trees each tile holds, once; the game's lookups read the tiles they ask for from
disk, as `residentAround` does for the host. They are the coast test region's checks, which read
its whole build until it retired (the retired region's numbers in brackets), measured on the
build `ecb2c09e60cd7b87` (2026-12-09; the tiles' sea is the region's to the node):
- `src/tools/__tests__/coast-sea.map-test.ts` (7 tests; it reads
  `data/raw/lig/coast/isobaths.json.gz`, which CI's raw input supplies):
  - every node of the sea's areas stands under 0 m, but at the coastline, where the beach face's
    8 % gives 0.05 m at 0.625 m and the rings' rounding 0.1 m more (0 m is allowed within 0.725
    m, on 300 nodes at most), and on the raised tops (a breakwater's, a groyne's, a pier's area, 1.5
    m or 1 m, within a cell's diagonal of it): of 695,905 nodes 281 stand at 0.0 m and 333 are
    raised;
  - the floor against the survey: at the 16,234 vertices of the kept isobaths (lines 50 m long or
    more) inside the sea [10,642] the ground stands at their depth within 0.000 m at the median,
    97.4 % within 0.25 m (p1 −0.31 m, p99 +0.27 m, the extremes −1.45 and +1.18 m); the test asks
    a median within 0.02 m and 95 % within 0.25 m;
  - every sand cell stands 0–3 m over the sea at its centre on the drawn mesh (`terrainZ`; 12,377
    cells [16,581]), but where a sea node lies among its corners, a stream's bed crosses it or its
    banks shape it (within a cell of the bed's reach), or a road's claim reaches a corner (the
    core and its 8 m blend, `grid-claims.ts`: the profile reads the DTM before the beach is held):
    none at the sea, 2 in a bed, 25 by a road, since the beach face rule (below). On the build
    before it 277 cells stood under 0 m (to −1.05 m) and 209 over 3 m (to 3.6 m), every one on
    Marina di Carrara's beach, east of the Parmignola, where the ground is the 10 m DTM bent onto
    the 2021 surface model;
  - the pebble areas meeting the sea (a vertex within two cells of the coastline; 8 areas, 5,310
    cells [6, 670]): every cell stands 0 m or more over the sea, the 242 within 2 m of the
    coastline 3 m or less, with the same exceptions (243 at the sea, 22 in a bed); further in the
    ground is Liguria's DTM, ramping up to the cliffs ([Known data
    limitations](#known-data-limitations)), so the check pins its share over 3 m, 320 of the 5,068
    cells (6.3 % [46.0 %]), at 7 % at most, and its highest, 8.70 m, at 9 m;
  - the Magra's line ends at 0 m at its mouth, where `waterAt` holds its water at 0 m at the mean
    flow and the sea 20 m past it stands at 0 m; no water vertex of the coast, nor `waterAt`'s
    level at q 0, the mean or a spate, lies under 0 m, and each of the 6 pieces ending in the sea
    (found as 1 m past their last vertex lying in it, `intoSea` in `coast-map.ts`) ends at 0 m;
  - the catchments: the Magra reaches the sea with 1,691 km² of its basin (the Autorità di bacino's
    1,698.5, ± 5) and the Parmignola with 24.9 (± 0.5) [6.06 and 1.0, the ground the region held],
    every water's area growing downstream. A second test holds that no water's area jumps at its
    mouth (`coast-sea.map-test.ts`: the last of its vertices is at most 1.5 times the one before
    plus 1 km², read on the last two of every water of the whole map), and passes: the Fosso Acque
    Medie (311358858) gained 1.63 km² from 0.02 and the Fosso degli Stagni
    (311359627) 1.89 from 0 at their last vertex until `waterLine` kept the samples either side of a
    step in the catchment area ([section
    6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts));
- `coast-shore.map-test.ts` (5 tests): no walk wall stands on the sand but a house's or a
  wall's or the play area's own outline's (909 walls touch sand cells [921]); every pier, found by
  geometry (a path on a bridge with a segment's middle in a water area), is walked from the dry
  ground 2 m past its landward end (the 0.5 m past it and the 2 m both out of the water areas, or,
  for a pier no walker reached so, dry by the game's own water where a polygon overruns the bank)
  onto its deck and to its far end with no wall between, and on along every pier that meets it: 15
  decks [14], 14 landward ends. Ameglia's 1.5 m pontoon 1382979303 (x −12679…−12644, y −11038…
  −10934) is a known limit, asserted to still fail: OSM draws its landward end 2 m short of the
  bank, in 0.35 m of water, under a river polygon that runs 5 m over the bank, so `pierDeck`
  stands the end 1 m over the water, and the wading walker is stopped by the walls under the
  deck's end (level −1.5 m, inside the level rule's 2 m of its footing); the third round, a dry
  test in `pierDeck` that reads the ground against the polygon's level, made it worse (the DTM reads
  the estuary at the quay's height: the end stood 2.0 m, 1.6 m over the ground the walker reads) and
  was reverted. A drive
  wall runs all along every breakwater's and groyne's outline and a walker crosses it but where a
  tree or a house stands on it (20 outlines, 846 places, none stopped [2]); no parked spot stands
  on the sand or in the water (1,044 spots [538]), and no tree lies farther inside a sand or sea
  area than 2.12 m (103,193 trees [91,376]); the coast's eight villages (the issue's six and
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
  a tyre spinning on the sand under the sea off Marinella throwing up no dust;
  `terrain-coast.map-test.ts` the faces round the beach by the Parmignola's mouth (the 200 m
  holding most of the 95 wet cells of 12,377 [546 of 16,581]) in their cells' look, its sand wet
  only under 0.2 m, and the coast's beaches wet under a tenth of their cells, the band's inner
  edge a median 4.0 m from the sea (92 cells); and `tunnels-coast.map-test.ts` the roads in a
  tunnel in the nine tiles, inset 100 m (11 tunnels, 7 passages, 177 m, 389 samples of bore walls,
  8 mouths, 5 head walls, 2 low and 1 crowded: 5 of them the region's, the other 6 beyond its
  box, 4 more heads) drawn at their floors with their mouths clear, `checkTunnels` taking the
  roads of the window and the baked mouths of those tunnels alone;
- the shore's ground: `floorBeaches` (`water-areas.ts`, in the tile pass's first carving, after
  the sea is carved and before the beds) lifts every node a sand or pebble area's cells touch,
  but the sea's, to the beach face's height at its distance from the shore, 0 m at the waterline to
  0.6 m 7.5 m in (the mirror of the sea's shoreface), and trims the ground of a sand area within
  200 m of the shore to 3 m where it stands at most 1 m over that (a dune's crest; steeper ground
  under a sand polygon, such as the coves round Lerici, where the first build, without the 1 m,
  moved 60 nodes 2–9 m, is a slope the polygon overruns and keeps its height); `water-areas.test.ts` checks it on a synthetic beach and a dune, red
  with the lift removed. Beyond 200 m of the shore the lift is 0 m, which no inland sand or gravel lies under, and
  the cap does not reach it.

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
reads the 2019 sheets (kind, style, eave, height and courtyards by code, the box clip, the ids
against the old encoding and 23D11's `AED` record 0 worked out by hand, the road surfaces, their
names and the `AZR` rings) and the old schema (codes kept and dropped, `Quota_gr` the eave and none
without it, a ruin from a closed `ML_l` line of code 0205 alone, 23 m² as surveyed, with no eave and
numbered from 5 × 10⁴ in a sheet and 5 × 10⁶ in a section, an open wall stub and a closed line of
another code left out, only 0101 and 0102 surfaces and none in a tunnel (22D13's asphalt of `Sede`
054), `AC_a` the mapped area, ids by sheet and by section, 22D18 outside the default box), and cases
street names (proven red on "PIAZZA UNITA' D'ITALIA" and "VIA SANT'ANTONIO" before the elisions were
cased, and on "VIA DEL PRA'", "VIA G.B. NATALI", "VIA VETERANI DELLO SPORT", "VIALE DEI MILLE",
"PIAZZALE DELL'UCCELLIERA" and "PIAZZETTA DI SOMMOBORGO" before the accents, the initials, `DELLO`
and those kinds); `dbt.test.ts` `kindOf`'s every rule in its order (0603, the NC5's rail service,
a station, and 09, its farm buildings' agricultural use, a barn), the units standing on the ground
(eave and height, the code's default where `un_vol_av` is 1.06 m, the artefacts, a tank left out,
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
parts, a ring's highest Z), each kind and style of the DBT's codes, the minor buildings' ids from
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
m, the line at 77.9 m); no 40 m chord of any line curves tighter than 200 m (250 m before Aulla's
part, from RFI's 300 m for the Lucca–Aulla line: the CTR surveys 212.2 m on the line's approach to
Aulla, way 183923138 at (−11631, 4330), and the rounded tunnel 140772193 curves at 216.8 m; chords
under 40 m see the CTR's own drawing, 191 m at 20 m); two tracks side by side within 6 m stand
within 0.3 m of each other in level (the twin rule's 0.1 m, the 0.1 m rounding and `keepSamples`'
0.03 m on each track); and a parked car's box keeps 2.8 m from at-grade running track and 1.94 m
from a loop or siding; and, since the Cisa's part (issue #25's acceptance), every line climbs or
falls at most the rail pass's 2.5% over any 100 m, plus the 0.1 m rounding, up to the Borgallo
tunnel at the Emilia border, the lines reaching y 32,100 (the worst, 2.59%, at (−21732.6, 24989.5)
in Pontremoli's part, and 2.57% over the windows that start north of y 26000), which the general
check (4.25% over 8 m) did not cover. On the map before the rail moved onto the CTR the chain,
crossing,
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
rail head within the bounds (`checkDrawnRuns`: 384, 1,536 and 768 points; Lunigiana's east one lies
in the Lupacino), the last two with `checkTerminals` on Cesena and the L; each failed on its map
before (no rails drawn where the trains ride; on Cesena and the L the old apron track ran square to
the edge, not along the run-out). In `src/tools/__tests__`, `rail-runouts.test.ts` checks the walk
(OSM's way from its cut, then on at shared nodes the straightest way; none for a cut off the outline
or where no piece of the terminal's way has its cut beside it; through a way the track passes a
switch of); `rail-match.test.ts` checks the matching (a run keeps to its track past a nearer
parallel one, tunnels and track ends stay unmatched), the simplification, the smoothing spline,
`insertOn` giving its id to a vertex already there and `pruneShort`; `conflate.test.ts` conflates a
synthetic line with a tunnel, a level crossing, a culvert, a loop and a siding crossed by roads, the
half-segment guard, Gragnola-style swaps, a line no CTR maps (kept as OSM has it), the CTR's
crossing polygons, a siding the CTR draws from beside its switch (it starts at the switch) and a
road that only ends on the line, moved with it onto the CTR's track where it is nearest, as the
driveway 1455968336 at Santo Stefano di Magra; `rail-spans.test.ts` slides a bridge end to keep its
river (and its margin), adds a culvert, leaves
a stream under a CTR bridge alone, cuts at-grade track into the CTR's bridges and takes one out past
a stream crossing under it (`spanned`); `rail-graph.test.ts` cuts a piece at a switch, finds a line
straight through turnouts past a passing loop, a yard and a spur, takes junction headings over 5 m,
and finds no line on a ring, with each piece's kind; `rail-levels.test.ts` bounds the rail over a
tagged and an untagged underpass, under a road bridge, at a level crossing (no pin) and over a
river, a 2 m stream and a 4 m one, and never holds the rail under the ground where a road bridge
crosses it (the road rises over it instead); `road-levels.test.ts` bounds a road under a bridge by
its `maxheight` (4 m untagged) plus the 1.5 m deck, 2 m either side of the crossing, a bridge or
tunnel in an earlier pass by the other road's natural level, and never a road at grade over a
tunnel, and binds a chain that crosses itself from one natural level, its bridge clear over the road
below; `build-terrain.test.ts`, on the built map within 12 m of the mouths of Sarzana's service
tunnel 376037643, found by geometry, has no vertex of the paths and steps at grade there under the
terrain as drawn (within 0.05 m; a path over the bore keeps its own level, over the mouth's held
cut, as the path pass fits it) and none climbing more than 0.5 m in a metre (read bilinearly, the
footways 1462688623 and 1484690678 lay 0.92 and 0.96 m under it and climbed 1.2 m in a metre);
`features.test.ts` folds each link into the class below, gives a main road its `lanes` width, and
makes a motorway, its links and a roundabout oneway and a motorway's or trunk road's link a ramp,
makes no road of a highway line tagged `railway=platform` (Pieve San Lorenzo's footways; proven red
without the rule), keeps one vertex of two in a row on one 0.1 m point (the one another way shares)
and drops a culvert but under a bridge; `profiles.test.ts` levels a tunnel's portals and a bridge's
ends with the ground outside them, runs a tunnel the outline cuts, in two pieces, level from its one
portal, carries a tilted bound inside a climbing tunnel to its portals along its slope, writes two
roads' claims into two windows that share a seam just as into the whole grid, lays a road's bridge
of two pieces as one deck (the rail a deck a piece), opens a road tunnel's mouths at its approaches'
level against a road over it and one beside it, keeps a junction it sets within reach of the short
link to a junction set before, and holds each bound on its own piece where a chain crosses itself (a
loop clears its own bridge), cores each piece at its own width (a wider piece joined on along its
chain leaves the grid beside it as it was: with every piece cored at its chain's widest, as before,
it fails at node (0, −12)) and holds a tunnel's mouths at their approach's width (4 m and 5 m beside
a 10 m bore), and runs a chain on from a start's level (`start`: the first vertex at it, a bore from
it level to where the box cuts it, its claims only where `writes` lets them);
`junction-reach.test.ts` keeps a junction within its links' steepest grade of the junctions they
lead to; `rail-bed.test.ts` lowers a grid under a line, raises the corners far under it but a kept
one, moves a window's nodes as it moves the whole grid's, levels a siding on the line beside it, and
moves a run-out's nodes beyond the play area alone (`writes`); `deck-ground.test.ts` lowers a hump
under a deck's slab and no node off it, each node it lowers onto a whole decimetre, leaves a bank
the slab's edge grazes (the ground under the slab goes instead), brings a hillside down under the
road along a deck's end run (the SP59's by Vinca) and clears the slab past `END_RUN` (4 m) though it
first stands clear 19 m in, lowers the ground under a deck lying on it all along past its end runs,
keeps a rail deck's ground off its ballast, lowers the ground at a joint between two pieces of a
deck as under the deck whole (a deck 0.5 m off the joint's level is no piece of it), and flags the
nodes round a slab abeam of its deck or behind its ends; `grid-tiles.test.ts` checks that the tiles'
windows cover the grid, neighbours sharing their border nodes, and that the tile `cellTile` names
for a point (on and off the seams and the grid's edge) holds the four nodes of the cell read there,
a point at a corner of Lunigiana's box in a notch (found from the list: its south-east today) in a
tile off the list, and on the L test region's lattice that its notch's tiles get no window,
`listedNodes` holding every node but the notch's 285,000, and that `extendEdges` gives each of those
the listed node the game reads there (by its sides, its corner and its far corner) and leaves the
rest; `catchment.test.ts` that a notch's nodes are outlets, that an inflow from beyond the grid
comes in down its stream where it crosses a notch's edge, 12 m inside the grid, and nowhere at a
point the grid holds ground round (red while the build placed it at its point), that a river cut
short of the grid's edge
drains on down the water beyond the cut, not down a side stream beside it, and that water coming in
at the grid's edge is no outlet for the water it joins (each of the two red before the change it
guards) ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts));
`spawns.test.ts` parks cars off running track, off a siding and away from a level crossing;
`platforms.test.ts` clips a platform off a track, a road and a crossing area, makes a strip between
close tracks, a narrow one and one no edge of which comes within 2.2 m of a track walkways, and
leaves out the ground far under a platform's top; `railway.test.ts` checks the speed limits,
crossing boxes and stations; `rail-clear.test.ts` narrows a verge beside a track, leaves one at
another level, in a box or on a platform alone, and throws for a lane; `road-off-track.test.ts` moves a road out to the clearance, takes every road sharing its vertices along (a footway and a private road too), and leaves one clear, on a platform, over a tunnel, at another level, at a level crossing, a path or a dead end's tip on the track alone, and moves a bridge's end at grade but not its deck.
`src/sim/map/__tests__/railway.map-test.ts` checks `MAP.railway`, per line: each line runs terminal
to terminal or to its terminus, its pieces sharing their end vertices bit-identically, every running
piece on one (today the seven: Lucca–Aulla from the outline at Pieve San Lorenzo to its terminus at
Aulla Lunigiana, and the six OSM's train routes run from edge to edge, [section
9](#9-the-railway-railwayts-platformsts-rail-clearts)); the lines that share track share it one way
round (`checkSharedTrack`, in place of the one line's `checkNoSharedTrack`); a terminal's sample at
s 0 lies within 1 m of the outline (the SS62's case, 0.94 m); the speed limits cover each line but
over track OSM tags none in a station or on a crossover of 150 m or less with another track within 6
m of it all along (the Parma–La Spezia's 106.6 m at Vezzano Ligure's west throat), 80 or 85 km/h but
in the Galleria del Lupacino (OSM's 140), 80 km/h from Equi Terme's stop to Gragnola's; the 25
stations lie along their platforms, a station extending up to 450 m and its node by its line or by
one of its platforms, a platform's axis on the line at each one's middle, or an island's far edge
within a train's step of it, its axis on the track across it; the 31 platforms are pinned, 28 raised
and 3 walkways, Aulla's six the CTR's AGE#173–175 and OSM's 5–7; each crossing
box's nodes are vertices of its road and of the rail, the line's s on one of them (a box on a loop
alone, Pieve's foot crossing, names no line), and every vertex an at-grade road shares with at-grade
rail is in a box; the platforms stand 1.55 m or more from every track and 0.44 m or more past every
carriageway's edge (0.5 m less the rings' 0.06 m simplification), their top the rail head plus 0.25
m (Gragnola's walkway 0.02 m) and `groundZ` on them their top or the terrain where that is higher,
or a footway OSM draws along one up to 0.06 m plus 0.75 m × 8%, 0.12 m, over it (Fivizzano-Gassano's
0.09 m; Rometta's 0.106 m at a 6.1% cross-fall, footway 1352994572 at (−5638, 4445)); the line's
grade changes by under 4% over 20 m, and under 2% through a level crossing (the map before the fixes
changed it 4.1% at s 6269); through its tunnels each stretch of 100 m or more (the whole of a
shorter tunnel) climbs or falls 2.5% at most, 0.1 m more for the bed's rounding (issue #17: the
Pontremolese keeps within 2.27% over 100 m, and the Lucca–Aulla line passes 2.5% by 0.058 m at most
in any window, 2.62% over 50 m at the Aulla tunnel 140772193, within that rounding); and it runs on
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
points within 3.99 m of each other and of the crossing, so a deck's slope toward its end counts too.
A way at grade is read where the game stands on it, its profile but never under the terrain's mesh
(`roadZ` in `ground-model.ts`; the mesh as `latticeGround` draws it from the file's nodes): read on
its profiles alone, the check passed the A15's steps 374756566 at 4.00 m under its deck and Via
Mazzini at 4.30 m under the Via Cittadella arch, where someone on them stood 2.35 and 2.58 m under
them, and it reads the track 140773011 2.65 m over the Lucca–Aulla line's tunnel 140772193 (2.49 m
on its profile), whose ground stands over its profile there (issue #20).
That reach is the farthest of how far from a car's axis the person who gets into it stands
(`ENTER_GAP` and the truck's half-width, 3.225 m), how far from its middle a vehicle reaches into a
driver's path, where the driver reads its level (the truck's half-diagonal, 3.99 m), and how far
apart two bodies touching are read, each on its own axis where they touch (two trucks' half-widths,
2.45 m); a vehicle a person or an animal may run from is read on its axis abeam them, and past its
bumpers on its axis's line too; a train's car is read at the rail head under its middle, which the
line's 2.83% at most keeps within 0.28 m of the rail head where it reaches the path. Paths over
paths count since people step apart only on one level. The 0.5 m over `ONE_LEVEL` covers the
surfaces' lifts over their profiles (0.06–0.24 m), the 0.1 m rounding and a truck's wheels rolled
25° (0.16 m). It visits 660 crossings on Lunigiana (16 of them a path or steps over a path or
steps; 163 with Aulla's part, 5 of them the micro-mapped knots by Aulla), 161 on Cesena, 18 on the
L and 18 on the retired coast test region (2026-11-21; in 5.9 s with Aulla's part); outside the crossings it lists or
leaves out the least is 2.52 m on Lunigiana (the track 99473194 over the A12's carriageway
311538487 at (−15385, −4710)), 2.79 m before Sarzana's part (the track 140773011 over the rail at
(−11811, 5263), 2.49 m on its profile since the rail laid the Lucca–Aulla line's bridge and tunnel
there straight across their joint, which raised the tunnel 0.30 m under it, and 2.65 m on its
ground; a rail tunnel bound under the natural level of a road at grade over it, as a road's tunnel
is, took it to 5.61 m but bent the line 4.1% over 20 m, past `railway.map-test.ts`'s 4%, so the rail
has no such bound), 3.61 m on Cesena (the service road 699071310 over the path 166880968 at (1462,
320); 2.97 m before issue #20, the path 22776463 over the Secante at (760, 626)), 4.52 m on the L
(the rail over the path 1133296350) and 3.48 m on the retired coast test region (the road 381510717 over the footway
tunnel 757275375; 3.45 m before issue #20, Via Palmiro Togliatti over it); of a road over a road or
a path, or a path over a road, the least is the same 2.52 m on Lunigiana (3.38 m before Sarzana's
part, the path 1452661254 over the service road 1452661267), 3.61 m on Cesena (2.97 m before issue
#20), 5.58 m on the L (5.49 m) and 3.48 m on the retired coast test region (3.45 m). Cesena's and that region's crossings
that keep less are listed by OSM id ([Known data limitations](#known-data-limitations)), and each
must still fall short, so a fix drops it from the list: Cesena's one, Via Piazzale Sanguinetti
(55016697) and its car park ramp 68296970, went when the ramp's bore came to dip under the street
(issue #20), and Cesena lists none now; that region's one (`KNOWN["the coast"]`, dropped with it), a limit of the
build, is Via Bassagrande's bridge (463589363), 1.93 m over the path along the Fossa Maestra's bank
(326011444), which the canal beside it keeps from dipping under the deck (issue #20, [section
7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
On the shipped map (part 5, #21) the pair is no limit: the deck stands 7.51 m over the path's 3.42 m
at (−8556, −12613), 4.09 m apart (2026-12-09, build 297c0cc43bf6cf66, read on the two ways'
profiles), and `levels.map-test.ts` lists no crossing of the coast.
The knot by Aulla it listed, the footway 1311831119 over the tunnel 1311831121, clears ([Known data
limitations](#known-data-limitations)). Issue #20's build leaves eight short
on Lunigiana, seven on Sarzana's part and a micro-mapped knot by Aulla, which `KNOWN.lunigiana`
lists by the user's choice after three rounds of fixes, each of which must still fall short, so a
fix drops it ([Known data limitations](#known-data-limitations)): the track 99473194 1.94 m over the
A12 (300940651) and the A12 (311538487) 2.14 m over the track 99473496 by Santo Stefano di Magra,
and the SS62 (238380861) 1.37 m over the service road 378473973, each a deck or bore whose end a
road fitted in an earlier pass pinned at the ground before its clearance was fitted; Via Fonda's
bridge 647881621 1.35 m over the Canale Lunense's bank path 159053025 (above); the A15's deck
374756512 2.35 m over the steps 374756566 on the ground, as the A15's piece 1514016673, mapped at
grade between its viaducts, holds the cell 2.3 m from the steps, which drop 5.4 m in the 2.9 m past
its carriageway's edge, more than the 4 m grid holds (4.00 m on their profile,
[section 7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts));
the footbridge 93746169 −0.50 m over the path 1423036800 inside Via Aurelia's carriageway, 2.9 m
from where it leaves the road at its level; and the micro-mapped knots 717088457 over the 1.4 m
footway tunnel 717088463 (1.80 m) by Aulla, at (−16497, 5329), and 1419380935 over Vezzano
Ligure's subway 1419380923 (1.02 m), paths, stubs and bores no fit can part. The A12's foot and cycle bridge at
Luni (ways 522153379, 522153380 and 522153381) and the footway tunnel 757275375 under Via Palmiro
Togliatti (381510717), straight between their ends at the terrain's level until the path pass
fitted them, now clear what they cross. The coast was a test region then, so its crossing was listed as Cesena's was; part 5 (#21)
brought it into the shipped map, where it is Lunigiana's to fix, as a part's crossings are listed only where the user chooses it once the rounds of fixes have
left them, as for Sarzana's ([standards/map.md](standards/map.md)). With the
SR445's viaduct west of Gragnola
lowered 4 m in memory, it falls short at 1.94 m over the residential road under it.
Only crossings are visited: where a deck lifted 2.5 m or more over the terrain overlaps another
way's carriageway in plan without crossing it and the two stand 2.5 m apart or less, that way meets
the deck there, within 25 m of a node they share, or else joins its approach within three joints and
comes within 4.8 m of its end (10 ways on Lunigiana, 3 of them on the L, none on Cesena): on its
level there. `src/sim/map/__tests__/joints.map-test.ts`, `joints-cesena.map-test.ts`,
and `joints-l.map-test.ts` (each region in its own process, the test region skipped without its
build but required in CI; the retired coast test region's 6,721 places at 58 joints, its floor
5,000, are Lunigiana's now) check what a driver's level rests on where its way meets a bridge's deck or a tunnel's
floor: at every joint where a Panda may drive from a road onto or off a bridge or a tunnel, or from
one bridge way onto the next, with no junction and no turn of 30° or more, a driver standing on its
lane up to 40 m before the joint reads a Panda standing in its lane past it, together up to 40 m
apart and every 2 m along both, on its level, rolled along the arc it steers to it (`onPathLevel`,
where that arc keeps to the carriageways; `joint-checks.ts`). 40 m covers a Panda at the primary
roads' 16 m/s, which starts braking for a car standing 27.1 m ahead. It checks 230,976 places at
1,810 joints on Lunigiana, 16,189 at 105 on Cesena and 9,070 at 67 on the L (2026-11-21; 68,167 at
541 on Lunigiana and 9,077 on the L in 0.9 s on 2026-11-07, with Fosdinovo's part; 58,814 at 463
and 8,393 at 63 before #18). Read as before, nearest the driver's ground carried along its
lane's slope, the check failed at 30 joints on Lunigiana before #18 (among them the SR445 coming
down 15% onto its viaduct from the east), 7 on Cesena and 8 on the L; rolled, on Lunigiana only
at Sarzana's part's two joints no rule clears, which it lists by the user's choice after three
rounds of fixes (issue #20), each of which must still fail, so a fix drops it ([Known data
limitations](#known-data-limitations)): the SS62's 308956561 onto 301036802, at a junction pinned
at the ground before its deck's clearance was fitted; and 1352409569 onto 1352409570, where it runs
into its mouth beside the yard's tracks, whose core holds the cells under it at the rail's level.
Pieve San Lorenzo's underpass (756577583), which it listed till then, reads on its level since that
round, and Via Alta's bore 106907873 into 107843275, under the service road 378584357 at grade
2.5 m behind its south mouth, since a road at grade over a tunnel's approach with no junction with
it is another level (issue #24, [Footing](gameplay.md#footing)): the rule that cleared the SS62's
approach 607889306 into its bore 697287834 by Pontremoli, under the unclassified 81987566. `src/sim/map/__tests__/clearance.map-test.ts` checks the
clearance rule on the verges people walk
(`walkSide`) and the lanes cars drive (`laneSide`), and that no parked car stands within 20 m of a
crossing node; on a map built without the narrowed verges and the parking rule, both fail (Piazza
Paolo Sist at 2.75 m and Via Riolo at 1.92 m, a car 19.4 m from Viale 20 Settembre).

The part tools ([Adding a part](#adding-a-part)) are checked offline in `src/tools/__tests__`:
`cartoteca.test.ts` parses GML and GetFeatureInfo answers trimmed from real ones (a hole, a
multipolygon written as one `ms:GEOMETRY` per polygon, a tile in lots 004 and 006; section 249030's
editions of 1995, 2010 and 2021, its DXF and EPSG:3003 links passed over; Minucciano's two DBT
surveys; an answer with no href, no licence or no block), builds the archive URLs (and throws on a
malformed name) and `gfiUrl`, blanks the surveyors' names of a mapped area leaving its main file
byte for byte (`withoutSurveyors`, on a dummy name), keeps the records whose box meets a box, edges
included (`meetingBox`), and keeps `insidePoints` inside a wedge, a footprint with a hole and one
under 100 m tall; `dtm-mosaic.test.ts` pins `lucido`'s crop to the formula `fetch-rt` used before
parts and reads a synthetic grid; `net.test.ts` serves a local HTTP server to check the
`User-Agent`, the immediate 4xx and `overpass` moving on from a 504 or an answer with a top-level
remark (a server timeout) but not from a tag named `remark`, and `net.long-test.ts` (`pnpm
test:long`) the retry of a 5xx after 2 s; `manifest.test.ts` pins `lucido`'s 25 sheets, 85 tiles
(its rectangle's 66, 47 of 2010 before 19 of 2012, then the 19 its tiles needed once Fivizzano grew
the box, 17 before 2), one 10 m DTM, three surface-model elements and the 12 sheets of 2009, with
no CTR 1:10 000 or DBT, and reads a manifest
written before the newer lists as listing none of them, and refuses one listing Minucciano's two
DBT surveys but reads one of them alone; `fetch-rt.test.ts` runs `fetch-rt` and checks that it
refuses a stage for the coast test region and any test region with
nothing of its own, before any request; `pick-sheets.test.ts`, `pick-lidar.test.ts` and
`pick-diff.test.ts` check the area rule, first wins, the holes and the surface model's elements over
them on synthetic grids, and `pick-lidar`'s mask against `tileCrop`'s seeded crop on an L's tiles
(a cell is left to the replay exactly where the crop leaves it to the LiDAR, the notch out though
its tile's file holds it), the earlier parts' tiles before the candidates and a cell out of the
replay never counted, each proven red; `rt-index-file.test.ts` the index's box (lucido's its
rectangles' to the metre, Fivizzano's rectangles' reaching their tiles' cells, a test region's with
terrain of its own its rectangles', the coast's until it retired) and an index a
metre short of it on any side refused; `dtm-tiles.test.ts` a part's tiles and their cells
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
hole, linear in its cells); `terrain-sources.test.ts` reads ASCII grid windows (corner and centre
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
and a masked part's findings on its slanted edge; `fetch-osm.test.ts` the split on HTTP 400 with a
fake server, the part its arguments name (`partToFetch`: a Lunigiana part, Cesena's one part, a
missing or unknown key), the refusal of a test region's part (before any request) but the coast's,
the boxes it asks for (`partBoxes`: each rectangle of a part's tiles cut to
its box plus 100 m, lucido's the box its pinned extract's source names, the
L's six tiles two boxes, not its notch's two), the ground it asks for (`partGround`: a part's own
tiles cut to the grown box, then the strip the box adds to an earlier part's tiles, a tile no
rectangle meets in neither), that the extracts the lock records hold the ground of every listed
tile in Lunigiana's box (red on Fivizzano's extract over its rectangles alone: 2,790 hm² in none);
`osm.test.ts` the merge of a region's parts' extracts (`mergeOsm`,
`readOsms`: the first part's element of a duplicate id kept, each kind ordered by numeric id, not as
strings, and one extract read back in its own order); `coverage-grid.test.ts` and `coverage.test.ts`
first wins, the tally, ring assembly, no picks, a WFS error answer never cached, a mask's play area,
each fill source read from the nearest cell of a tile file (none where no file holds one) and no
fill columns while a play-area cell has no terrain, each proven red; `ortho.test.ts` and
`ortho-wms.test.ts` the pixel mapping, tiles, licences (an unlisted sibling flight is look only)
and an error answer for capabilities; `playtest-cli.test.ts` the spots and the command line (shots,
heap and drive with their defaults and flags); `playtest.test.ts` the spot script;
`playtest-drive.test.ts` the frame stats, the road chained through shared ends from the free end
nearest the start and at a fork toward the goal, the page's drive script (run in a `vm` against a
fake `gta`) and its report (the SP59 itself is `playtest-drive.map-test.ts`'s, above, as it reads
the whole map's roads); `cdp.test.ts`, on a fake Chrome, a command's own timeout and the socket
closed when a tab cannot open; `map-diff.test.ts` each category's change on small maps, a key it
does not compare, walls and trees in another order (the fewest moved counted, copies of a removed
segment left out), a tree on a spot both maps plant with another id there, buildings equal but for
their id as one `ids:` line (a farm on one no difference, `--except buildings` accepting it; one
that also changed removed and added; pieces sharing an id and identical copies paired one to one in
order), a wall that only took a level as another wall, a map from before the outline and
`--except`, and `map-diff-args.test.ts` its command line; `tuple-index.test.ts` the hash index
(`pnpm test`) and `map-diff-dense.long-test.ts` a map of 2²⁴ + 2,000 trees against itself and one
tree more (`pnpm test:long`, about 8 s; `node --test` on a bare directory of tests does not work on
Node 24, "Cannot find module": give it the glob `"src/tools/__tests__/*.test.ts"`);
`geometry.test.ts` `clipRing` to a box and `endsUnder`, the ends of a line under a deck between its
ends (red as the ditch under Via Pratolino's bridge, issue #20); `trees.test.ts` the tiles' scatters
merged by id against the scatter of their whole box (with two lattice points rounding onto one spot
from either side of a seam, and a stream beside another whose bank trees fall in its 4 m cells), a
tile's trees and ids when the region's box grows, a stream's piece the outline cut keeping the whole
stream's bank trees, a stream's banks in every listed tile and none in one left out, the last bank
cell's tree getting the largest id (its look's seeds below 2³², a cell further throwing), the
conifer and mixed woods growing a forest's trees, an open area over one keeping them out, and the
olive groves' own 7 m lattice (ids from `OLIVE_TREES`, each olive 2, 3 or 4 m into its cell, olives
over a wood or a field and none under a park, the same olives as the box grows and across the tiles,
the last olive cell's id an int32 and a cell further throwing); `region.test.ts` the regions' parts,
bounds, tiles and tree anchors, `ligDir` a part's folder under `data/raw/lig` (Sarzana's, the part
with most of its ground in Liguria), Lunigiana's 369 tiles of its box's 546 (three notches), the OSM
extracts each
region's build merges (`osmFile`, `osmFiles`: a test region Lunigiana's parts'), `checkMask` on a diagonal mask in an L and on each fault (too few vertices,
off 0.1 m, clockwise, a repeated vertex, a fold, a crossing, a strip under 2.5 m wide (a slit of
outside, a spur of play), a vertex or an edge outside the rectangles, a mask round a gap in a donut
of rectangles), and Comano's mask playing 20 m round Monte La Nuda, Monte Alto and Punta Buffanaro
with the Tuscan crest beside them and the yard between the Passo del Cerreto's house and shed (each
red on the bends before the review of #23), and the Cisa's mask playing 20 m round its five border
landmarks, the Passo della Cisa's 11 houses and the SS62 to the last of them, and the far point of
each of the 13 farm-track loops it bends round (each red on the mask without its bends);
`play-area.test.ts` the outline of one
rectangle (south, east, north, west), an L of two, overlapping rectangles, rectangles sharing a
side, a diagonal mask, a mask and a rectangle crossing off the 0.1 m lattice, a hole, two rings
touching at a corner and a hole touching the outer ring or another hole at one, `onOutline` finding
rail ends rounded off a slanted edge, the notch cutting a line in two with ids kept and cuts
id-less, each piece's start along the whole line (`clipPieces`), a line past the L's inner corner
(or a mask's slanted one) within a micrometre staying whole, a cut on the 0.1 m point of the vertex
beside it taking that vertex's place (leaving, entering, a dip into the play area on one point, the
pieces beyond it), so that no piece, rounded as the map ships it, repeats a vertex, Lunigiana's
outline one ring round lucido's rectangle and Fivizzano's, Fosdinovo's, Aulla's and Sarzana's
masks from where Sarzana's mask meets its south edge (−16893.4, −8500), its seams inside it, the
union's area the parts' summed, and clipping to one rectangle against Liang–Barsky on
4000 random lines and lines through its corners;
`src/sim/map/__tests__/outline.test.ts` `insideRings`'s margins round the L's inner corner, a
clockwise hole, and `edgeDistance` beside and past an edge; `walls.test.ts` the outline walls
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

## Adding a part

The map grows one part at a time (issue #3 holds the extent, the order of the parts and the runbook
each part follows). A part is a key in `PARTS` (`src/tools/region.ts`) with its rectangles in local
metres, on 100 m multiples, and, where it plays less than them, a mask: one simple counter-clockwise
ring on 0.1 m inside the rectangles, its edges and all it encloses, with no strip of play or of the
ground beyond it narrower than 2.5 m between two edges, the truck's 2.45 m, since the outline walls
both its sides (`checkMask` throws on any other when the region loads, naming the fault: a mask
round a gap the rectangles leave fails too). The
region's play area is the union of its parts' masks, or rectangles where a part has none, and its
`bounds`, the built terrain, the box round every part's rectangles ([section
2](#2-projection-and-play-area-geometryts-play-areats)). Lunigiana's parts are `lucido`, with no
mask, `fivizzano`, masked off Emilia-Romagna, `fosdinovo`, masked off Carrara's corner, `aulla`,
masked off Liguria's Calice al Cornoviglio and Follo, `sarzana`, masked off La Spezia's and
Lerici's suburbs and the Gulf of La Spezia, `bagnone`, masked off Emilia-Romagna beyond the ridge,
`comano`, masked off Emilia-Romagna beyond the ridge too, with its bend at the Cerreto,
`pontremoli`, with no mask, `coast`, masked to 1 km round its comuni with its sea, bent out once
round the road loops within 150 m of its edge, and `cisa`, last in `PARTS`, masked off
Emilia-Romagna beyond the ridge with its bends round the landmarks on the border, the Passo della
Cisa's houses and 13 farm-track loops. Its sources are its manifest, `data/parts/<part>.json`:
`pick-sheets` writes `ctr`, `pick-lidar` `lidar`
and `dsm2021`, and the rest are written by hand, `dtm10` from the provinces the LiDAR's holes lie in
and the older surveys from `rt-index`'s lists: `ctr2009` the 2009 sheets whose own mapped area
(`AC_a`) meets the part, among the frames `pick-sheets` lists with no 2019 sheet, and `ctr10k` and
`dbt2k` each section or comune by its archive's name with the MD5 and no extension, as `rt-index`
found it (`S_249020_2010_6707_a797…`, `DBT2K_045014_PONTREMOLI_2010_2010_3003_21f4…`). List a
1:10 000 section only where nothing finer maps the part's buildings: its mapped area drops every OSM
building in it, but only on the ground the listing part adds (its rectangles less every earlier
part's, in `PARTS` order; `sectionReach` in `reach.ts`), never on an earlier part's: a section
covers up to 40 km² of the parts beside it, and their OSM buildings stay (the user's choice on
issue #24, for Pontremoli's sections 233040, 233080, 233110 and 233120, which also cover Aulla's
and Bagnone's ground). A comune with two DBT surveys, one of 2010–2013 and one of 1988–2006 (the
cartoteca's `dbt.2k` index over Lunigiana and round it lists 20 on 2026-11-03, all in the province
of Lucca, Minucciano, Piazza al Serchio, Sillano, Camporgiano, San Romano in Garfagnana and Vagli
Sotto among them), lists the one that maps the part: `fetch-rt` pins a comune's layers by its ISTAT
code alone, and `readManifest` refuses two of one comune. A part in Liguria's comuni, which have no
CTR or land cover of Regione Toscana's, runs `pnpm fetch-lig <part>` before `pnpm fetch-rt`: the
build reads each of a region's parts' NC5 and land use from `data/raw/lig/<part>/`, and `fetch-rt`'s
chain fills the cells its LiDAR leaves from the part's DTM crops there ([section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). A part on the coast (#21)
runs `pnpm fetch-osm <part>` before `fetch-rt` too, so the order is `fetch-lig`, `fetch-osm`,
`fetch-rt`: the chain's sea step reads the coastline in the part's own extract, and without it
the sea's cells and the shore Liguria's DTM leaves empty fall through to Emilia-Romagna's DTM,
which fills them with junk rather than failing ([Known data
limitations](#known-data-limitations)). Its sea floor comes from the isobaths `fetch-lig` writes
(every Liguria part's fetch writes the file, empty inland), its beaches' material from Spiagge, and
a coastal corner past Liguria's border (the retired coast test region's Carrara wedge) needs its
province's 10 m DTM in the manifest. A part that moves the box's edge makes the earlier parts' tiles
there longer, and their ground is fetched again before its own: Pontremoli's (issue #24) moved the
west edge from x −23100 to −24700, so the tiles of column −12 (x −24000…−22000), which `fetch-rt`
had cut at x −23100, run on to their own edge: 6 of Aulla's (j 1…6) and 6 of Sarzana's (j −5…0) took
a strip of Liguria's ground of 470,222–471,865 cells of 2 m each (134,032 on −12_−5, which the box's
south edge cuts). The order was `fetch-lig` for `aulla`, `sarzana` and `pontremoli`, then `fetch-rt`
for the three (2026-12-09: `fetch-lig` 27.5, 36.8 and 16.7 s; `fetch-rt` 180.7, 137.7 and 240.5 s,
resident up to 4.98, 4.57 and 6.55 GB, Pontremoli's with 56 tiles to mosaic, 38 of them gaining
cells). The Cisa's part (issue #25) moved the west edge to x −28800 and the top from y 26000 to
35000, so Pontremoli's tiles of column −13 (x −26000…−24000) run on to their own edge now and
`fetch-lig` and `fetch-rt` for `pontremoli` ran again before the Cisa's own (2026-12-10:
`fetch-lig pontremoli` 29.4 s, `fetch-rt pontremoli` 316.7 s, 3.81 GB resident, the tiles of column
−13 gaining cells, −13_12's 675,873 among them), then `fetch-osm cisa` (43.1 s, 49,506,843 B,
219,857 nodes, 13,444 ways and 532 relations) and `fetch-rt cisa` (190.1 s, 9.38 GB resident: 1,478
land-cover polygons of the UCS; of the open ground the LiDAR leaves, the 2021 surface model fills
339,166 m² (its rim 242 cells, within −2.3 to 0.2 m of the better source, 602 fitted), 1,513,545 m²
of the 1,852,711 m² without LiDAR being canopy, pits, scraps or unmeasured past the 10 m DTMs; the
10 m DTM 4,615,703 m² (rim 50,686 cells, −16.0 to 17.7 m, 114,090 fitted) and Emilia-Romagna's DTM
5x5 43,628,947 m² of the box beyond the border (rim 37,607 cells, −14.7 to 14.1 m, 77,158 fitted)).
The tools below scope a part and check it. `rt-index`, `coverage` and `footprint-check`
write their scratch in `.research/<part>/` (gitignored), `ortho` in `.research/ortho/` unless given
a file, `playtest` in the folder it is given; every request names only the project in its
`User-Agent` (`net.ts`), and the tools print paths relative to the repository. Measured on `lucido`
on 2026-10-29, on `fivizzano`, issue #17's part, on 2026-11-04, on `fosdinovo`, issue #18's, on
2026-11-07, on `aulla`, issue #19's, on 2026-11-16, on `sarzana`, issue #20's, on 2026-11-21, on
`bagnone`, issue #22's, on 2026-12-08, on `comano`, issue #23's, on 2026-12-08 and 2026-12-09 and on
`pontremoli`, issue #24's, on 2026-12-09 and on `cisa`, issue #25's, on 2026-12-10 (arm64, Node
24.14.1).

- **`pnpm footprint-check <part> [--refresh]`** (`footprint-check.ts`, the report in
  `footprint-report.ts`, geometry in `footprint.ts`) checks what the part's edges cut through: one
  Overpass query over the box round the part's rectangles + 1 km (place nodes, building centres,
  highway ways; cached in `footprint-osm.json`). It judges the part's play area, its mask where it
  has one, else its rectangles' union, cut into straight edges named by the way they face out:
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
  `footprint.json`, with the mask when the part has one. `lucido`: 32 places, 23 clusters
  (Argigliano, 188 buildings, is cut 2 m inside the east edge), 16 drivable re-entries (the SR445
  runs 780 m outside the north edge), 15 path notes, 7 unresolved roads (the SR445 north, the SP10
  west) and 2 paths; 99 s with the query, 0.2 s cached. `fivizzano`, with its mask (42 vertices, 43
  edges, 2 of them seams with lucido: y 3900 for x −2900…4900 and x 4900 for y −900…3900), over 221
  places, 12,538 buildings and 3,186 highway ways: 15 places, 34 clusters, 40 drivable re-entries,
  12 path notes and 2 unresolved roads (the SS63 north of y 13000 and an unclassified road south of
  the leg's y −900), in 150 s with the query (one Overpass mirror answered 504 and the next served
  it). Every finding on a permanent edge lies on the Serchio side, in Minucciano and Sillano
  Giuncugnano, where the roads belong to the Garfagnana's network and the runbook's road rule cannot
  be met: 14 roads leave and come back there (towards Minucciano town, Sermezzana, Varliano, Piazza
  al Serchio and Ponteccio), and Sermezzana (148 buildings, 90 m out) and Capoli (47, 140 m) lie
  whole outside. The rest lie on edges later parts join: y 3900 west of lucido (#18, joined since),
  x −5300 (#19) and y 13000 (#22, #23) ([Known data limitations](#known-data-limitations)).
  `fosdinovo`, with its final mask (17 vertices, 18 edges, 2 of them seams: x −2900 for y
  −5324.9…3900 with lucido and y 3900 for x −5300…−2900 with Fivizzano), over 125 places, 8,926
  buildings and 2,655 highway ways: 12 places, 55 clusters, 43 drivable re-entries, 4 path notes
  and 6 unresolved roads, in 271 s with the query (one Overpass mirror timed out and the next
  served it). All lie on edges later parts join, x −11500 (#20), y −6100 west of x −4600 (#21) and
  y 3900 west of x −5300 (#19), but on its permanent edges in Carrara: Castelpoggio's houses run on
  in a chain to Noceto, whose 163 buildings cluster 147 m past the south edge (x −4600…−4000),
  Via Giacomo Ricci (61316266) loops out 583 m across y −6100 to Noceto and back, the Ruschetti
  locality and 5 houses stand 104–111 m past x −4000, and the SP73 leaves once, at (−4000, −5563),
  toward Gragnana. On the issue's mask, the line 1 km beyond the comuni alone, the critic found
  Castelpoggio 89 m out and the SP73 out 1,985 m and back, so the mask bends out east of x −4000
  ([section 2](#2-projection-and-play-area-geometryts-play-areats)). `aulla`, with its mask (178
  vertices, 179 edges, 2 of them seams: x −5300 for y 3900…13000 with Fivizzano and y 3900 for x
  −11500…−5300 with Fosdinovo), over 199 places, 15,739 buildings and 4,456 highway ways: 19 places,
  28 clusters, 38 drivable re-entries, 10 path notes and 9 unresolved roads (the A15's two
  carriageways, the SS62, the SS 665 and the SP61 north of y 13000, and the A15's two south of y
  3900 west of x −11500), one Overpass mirror timing out and the next serving it. Every finding lies
  on an edge a later part joins: y 13000 (#22, #24: Villa di Panicale's 123 buildings straddle it,
  and the SP26 by Virgoletta runs out 1,351 m and back), y 3900 west of x −11500 (#20: Via
  Calamazza and the tracks south of Aulla, and houses by Casa Borsi astride it) and the Ligurian
  mask (#20: the SP14 out 928 m and back west of Podenzana, and houses by Il Bosco astride it).
  `sarzana`, with mask R′ before the Via San Venerio bend (297 vertices, 299 edges, 2 of them
  seams: x −11500 for y −6100…3900 with Fosdinovo and y 3900 for x −21568.6…−11500 with Aulla),
  over 195 places, 38,239 buildings and 13,606 highway ways: 11 places, 107 clusters, 70 drivable
  re-entries (many on the edges part 5, #21, joins: x −11500 south of y −6100 and y −8500 east of
  x −15000), 12 path notes, 6 unresolved roads (the A12's two carriageways toward Brugnato across
  y 3900 west of Aulla's mask, an unclassified road there, the A12's two south across y −8500 and
  the SP15 west of x −23100) and a path south across y −8500. The one large cut is Termo's ribbon
  of houses at La Spezia's border, 735 of its 1,549 buildings inside, which the user chose to leave
  cut rather than bend R′ round it; the mask bends
  round the critic's clusters, out where most of a cluster lies inside and in where most lies
  outside, never into the extent's comuni ([section
  2](#2-projection-and-play-area-geometryts-play-areats)). `bagnone`, with its mask when it ran
  (116 vertices, 117 edges, 2 of them seams: y 13000 for x −13500…−5300 with Aulla and for x
  −5300…−4500 with Fivizzano; 122 vertices in the final mask), over 138 places, 5,036 buildings and
  1,834 highway ways: 24 places within 300 m of an edge, 25 clusters, 35 drivable re-entries, 68
  path notes and 2 unresolved roads (tracks leaving across x −13500 at y 23770 and y 25969). Every
  finding lies on an edge a later part joins: x −4500 (#23, joined: Tavernelle, Taponecco and Varano
  101, 104 and 176 m east of it, Tavernelle's 184 buildings cut 2 m from it, 57 of them inside, and
  the SS 665 out 1,865 m and back), x −13500 (#24: Filetto 41 m west of it, Mocrone's 102 buildings
  cut 1 m from it, the SP33 to Gigliana out 2,732 m and back) and y 26000 (#25: paths out 4,421 m
  and back). The critic's choice, to accept the temporary edge at x −4500 or to move it to
  x −3900 (+7.8 km²), went to the user, who kept x −4500. `comano`, with its final mask (201
  vertices, 2 seams: x −4500 for y 13000…22007.1 with Bagnone and y 13000 for x −4500…8939.6 with
  Fivizzano), over 101 places, 3,462 buildings and 1,706 highway ways (box −5500, 12000 to 10000,
  23400): 7 places within 300 m of an edge, all localities but the hamlet Crocetta, 102 m inside, 3
  clusters (56 buildings round (7866, 15362), on Emilia's side of the Cerreto, none inside; the
  pass's 8 buildings, all inside; Crocetta's 10, all inside), 3 drivable re-entries, 69 path notes
  and 1 unresolved road, on OSM fetched 2026-12-08 (one Overpass instance answered 502, and
  overpass-api.de served the retry). The summits' disc bends of 2026-12-09 (the review of #23) moved
  only path notes, 67 before them: the crest path 517878083 now leaves for 29 m, 4 m deep, east of
  Punta Buffanaro (37 m, 14 m deep, across the old bend's cut) and for 13 m by the border's west arm
  there, the paths round Monte La Nuda and Monte Alto leave or come back at the discs' edges, and a
  5 m note is new below Monte La Nuda. The 3 re-entries all run through Emilia's own network, which
  no bend of the mask can clear: 21.1 km by the SP22, the SP15, the Via Succiso–Scalucchia and
  tracks (out at (1104, 21297), back at (5807, 16664)); 12.3 km out by the SP58 to Cerreto Laghi at
  (7628, 15387) and back by the SS63 at (6962, 15879); and 7.9 km of tracks from Ospedalaccio (5807,
  16664) to the SS63. The unresolved road is the SP665R: it leaves the play area 1.5 km north of
  Passo del Lagastrello, at (856, 21336), and does not come back within the 1 km pad. On the mask
  before the Cerreto bend (139 vertices then) the critic found 5 re-entries, the SS63's 73 m poke
  across the edge at the pass and the SP58's 669 m one on top, and 5 of the pass's 8 buildings
  inside; the user chose the bend ([section 2](#2-projection-and-play-area-geometryts-play-areats)).
  `pontremoli`, with no mask (its rectangle, 6 edges, 3 of them seams: x −13500 for y 11900…13000
  and y 11900 for x −22056.2…−13500 with Aulla, x −13500 for y 13000…26000 with Bagnone), over 247
  places, 13,128 buildings and 2,858 highway ways (box −25700, 10900 to −12500, 27000): 16 places
  within 300 m of an edge (the nearest 61 m inside the west edge, Pedarino's), 8 clusters (7 on the
  north edge, the largest Mignegno's 158 buildings 218 m from it, all inside; Ara del Cerro's 8, 191
  m from the west edge, inside), 19 drivable re-entries (8 across the north edge, 9 across the west,
  2 across the south edge's x −24700…−22056.2 leg), no path note and 10 unresolved roads (across y
  26000 the A15's two carriageways, the SS62, the SP38, the SP39 and a track, across y 11900 the
  SP6, across x −24700 3 tracks) and 2 unresolved paths, one Overpass mirror answering 504 and
  another an error page before the next served it. Every finding lies on an edge of the box with no
  part beyond it yet, or on Liguria's: y 26000 (#25: the A15's galleries by Punta Monte leave at x
  −22078 and −22063 and the SS62 at x −19780, 1,425 m out), x −24700 (#26: the SP6 out 3,794 m
  between y 11942 and 12473, the SP36's and SP37's loops out 1,301 and 569 m and tracks out up to
  773 m) and the south edge's two tracks (77389325 and 128931058), out 2,802 m into Calice al
  Cornoviglio and back, which the mask of no part can clear ([Known data
  limitations](#known-data-limitations)). `cisa`, with its mask (487 vertices, 489 edges, 2 of them
  seams: y 26000 for x −24700…−13500 with Pontremoli and for x −13500…−10476 with Bagnone), over
  the box −29800, 25000 to −8000, 36000 (2026-12-10; OSM through the tool's four Overpass
  mirrors): 319 places, 7,783 buildings and 1,885 highway ways, 9 places within 300 m of an edge,
  2 clusters of 5 buildings or more (50 m links) and 11 drivable re-entries, 62 path notes and, not
  back, 4 unresolved roads and 1 unresolved path. The first mask, the border and its landmark
  discs (253 vertices), left 10 places, 2 clusters (the Passo della Cisa's, 5 buildings with 1
  inside and 5 with none), 22 drivable re-entries (13 within 150 m of the border, all tracks, then
  bent), 65 path notes and 4 unresolved roads (the A15's two carriageways, the SS62 and tracks);
  the user chose the Cerreto's bend at the pass and one round of bends round the 13 loops, which
  left the pass's two clusters wholly inside and 11 re-entries: the 87420297 track at the pass, 6 m
  out and crossed by the pass's bend, 6 long loops into Emilia and 4 on the south edge west of x
  −24700 (135977325 among them) ([Known data limitations](#known-data-limitations)).
- **`pnpm rt-index <part>`** (`rt-index.ts`, readers in `cartoteca.ts`, the box in
  `rt-index-file.ts`) lists the cartoteca over the box round every cell `fetch-rt` may read for the
  part, + 500 m (`indexBox`): for a Lunigiana part, the EPSG:3003 box round its tiles' squares cut to
  the region's bounds, whose cells its fetch writes (`tileNeed`); for a test region with terrain of
  its own, its rectangles' box, round the mosaic it writes. The tiles' box holds the rectangles' and
  is wider where a rectangle stops short of its tiles' edges or the region's bounds grow past a
  part's rectangles: lucido's alone was its rectangles' to the metre (1586928, 4883839 to 1595866,
  4894945), and in the region Fivizzano grew it reaches 1,101 m further west and 1,100 m further
  east, where its tiles i −2 and 2 run to x −4000 and 6000, and 116 m further north (1585827,
  4883825 to 1596966, 4895061), so lucido's index was taken again; Fivizzano's reaches 1,112 m
  further south than its rectangles', where the leg's tile runs to y −2000, and 40 m further east.
  `pick-lidar` refuses an index whose box is short of today's (`checkIndexBox`), as when a later part
  grows the region's bounds and so the part's tiles' cells. It asks WFS GetFeature on
  `rt_cartoteca.ctr2k` (sheet frames by year), `ctr10k` (section frames by edition), `lidar2k` (the
  tiles' data footprints by lot), `dbt.2k` (a block per comune and survey, its polygon the comune's,
  not the area it maps) and `lidar2k_DSM_autocorrelazione_2021`. The index has no archive names, so
  it asks a text/html
  GetFeatureInfo (`gfiUrl`) inside each tile's own footprint (`insidePoints`: the widest inside
  spans first, clear of the 50–70 m band below the north edge where the server answers nothing, up
  to 16 points, because the server's footprints do not match the WFS's to the metre) for the
  MD5-suffixed DTM archive and the owner, whose licence the answer states (RT: CC BY 4.0; MATTM: CC
  BY-SA 3.0 IT); inside each 2010 CTR 1:10 000 frame for its EPSG:6707 archive and licence
  (`ctr10k`: section, title, flight, archive, licence); and inside each DBT comune for the archive
  of that block's ISTAT code and flight years, among the comune's every survey, and its licence. It
  HEADs every 2009 and 2019 sheet (printing any whose `ctrUrl` is not the index's `fileshp`: none
  is), 1:10 000 section, DTM tile, DBT archive and DSM element and writes `index.json`. `lucido` on
  2026-11-03: 102 CTR frames (30 of 2019, 18 of 2009), 15 CTR 1:10 000 frames, the 2010 edition of 6
  sections (234140 Fivizzano, 234150 Casola in Lunigiana, 249020 Gragnola, 249030 Minucciano, 249060
  Gragnana, 249070 Gorfigliano, 2.59–3.97 MB each), 99 LiDAR tiles (54 of lot 004, 25 of 005, 20 of
  MATTM's 006), 7 DBT blocks (Minucciano 2011 and 1988–2000, Carrara 2000, Casola 1988–1993,
  Fivizzano 1993–2000, Fosdinovo 2000, Massa 2000), 15 DSM elements, all archives named and
  answering 200, every section and DBT block CC BY 4.0, in 1,451.7 s and 135.8 MB, as the server
  answered its GetFeatureInfo 503 after about 67 s that day (14 s on 2026-10-29: the run takes the
  server's time). `pontremoli-town`, the test region retired by #24: 6 CTR frames, all of 1993,
  section 233030 of 2010 (5,513,771 B), Pontremoli's DBT of 2010 (52,357,541 B), 18 LiDAR tiles and 4 DSM elements, in
  234.3 s. `fivizzano` on 2026-11-04, over 1584412, 4888033 to 1601445, 4904126: 200 CTR frames (87
  of 2019, none of 2009), 35 CTR 1:10 000 frames (the 2010 edition of 13 sections), 222 LiDAR tiles
  (163 of lot 004, 8 of 005, 1 of 003 and 4 of 010, RT's, and 45 of MATTM's 006 and one 006 tile,
  23d17, whose GetFeatureInfo names no archive), 12 DBT blocks (Giuncugnano 2011, Minucciano 2011
  and 1988–2000, Piazza al Serchio 2010–2011 and 2000, Sillano 2011 and 2000, Aulla 1998, Casola
  1988–1993, Fivizzano 1993–2000, Fosdinovo 2000, Licciana Nardi 1998) and 42 DSM elements, every
  archive answering, in 39 s; lucido's again, over its tiles' box: 135 CTR frames, 21 CTR 1:10 000
  frames, 130 LiDAR tiles, 7 DBT blocks and 25 DSM elements. `fosdinovo` on 2026-11-07, over
  1578335, 4883730 to 1588962, 4894948: 119 CTR frames (52 of 2019, 14 of 2009), 18 CTR 1:10 000
  frames (the 2010 edition of 9 sections), 122 LiDAR tiles (74 of lot 004, 13 of 005 and 10 of 003,
  RT's, and 24 of MATTM's 006 and the 006 tile 23d17, whose GetFeatureInfo names no archive), 4 DBT
  blocks (Aulla 1998, Carrara 2000, Fivizzano 1993–2000, Fosdinovo 2000) and 20 DSM elements, every
  archive answering, in 28 s; and Fivizzano's again, its box grown 698 m west to its tiles' strip
  (1583714, 4888033 to 1601445, 4904126): 208 CTR frames, 35 CTR 1:10 000 frames and 226 LiDAR
  tiles. `aulla` on 2026-11-16, over 1567652, 4891709 to 1586855, 4903919: 197 CTR frames (104 of
  2019, none of 2009), 24 CTR 1:10 000 frames (the 2010 edition of 12 sections), 284 LiDAR tiles
  (140 of lot 004, 62 of 003 and 12 of 014, RT's, the 003 tile 24c55 among them, whose
  GetFeatureInfo names no archive or owner, so `pick-lidar` skips it; and 70 of MATTM's 006), 5 DBT
  blocks (Aulla 1998, Fivizzano 1993–2000, Fosdinovo 2000, Licciana Nardi 1998, Tresana 1998–2000)
  and 38 DSM elements, every archive answering; and Fosdinovo's again, its tiles' box grown 500 m
  west to x −12000 (1577835, 4883725 to 1588962, 4894948): 119 CTR frames, 18 CTR 1:10 000 frames,
  122 LiDAR tiles, 4 DBT blocks and 20 DSM elements. `sarzana` on 2026-11-21, over 1566746,
  4881203 to 1580987, 4894846: 52 CTR frames (37 of 2019, none of 2009), 20 CTR 1:10 000 frames
  (the 2010 edition of 10 sections), 114 LiDAR tiles (58 of lot 004 and 24 of 003, RT's, and 31 of
  MATTM's 006 and the 006 tile 23c02, whose GetFeatureInfo names no archive), 2 DBT blocks (Aulla
  1998 and Fosdinovo 2000, which its manifest does not list) and 20 DSM elements, every archive
  answering, in 22 s; and lucido's, Fosdinovo's and Aulla's again, over their tiles' boxes grown to
  Sarzana's bounds. `bagnone` on 2026-12-08, over 1575581, 4901794 to 1586723, 4916914: 97 CTR
  frames (52 of 2019, none of 2009), 22 CTR 1:10 000 frames (the 2010 edition of 11 sections), 127
  LiDAR tiles (89 of lot 004, 11 of 003 and 10 of 013, RT's, the 013 tile 24c12, whose
  GetFeatureInfo names no archive, and 16 of MATTM's 006), 2 DBT blocks (Pontremoli 2010 and
  Licciana Nardi 1998, which its manifest does not list) and 32 DSM elements, every archive
  answering, in 27 s; and Aulla's, Fivizzano's again over their tiles' boxes grown to Bagnone's
  (Aulla's: 217 CTR frames, 316 LiDAR tiles and 39 DSM elements; Fivizzano's: 222, 236 and 42).
  `comano` on 2026-12-08, over 1583572, 4901892 to 1600692, 4915113: 77 CTR frames (40 of 2019, none
  of 2009), 18 CTR 1:10 000 frames (the 2010 edition of 9 sections), 73 LiDAR tiles (72 of lot 004
  and 1 of 003), 4 DBT blocks (Sillano 2011 and 2000, Fivizzano 1993–2000 and Licciana Nardi 1998;
  none maps Comano's own ground, so its manifest lists none) and 25 DSM elements, every archive
  answering, in 17 s. Its tiles grow the region's box no further, so no earlier part's index was
  taken again.
  `pontremoli` on 2026-12-09, over 1564928, 4899680 to 1578765, 4916814: 117 CTR frames (62 of
  2019, 44 of 1993, 8 of 2000 and 3 the index gives no year: 6153A, 6153B and 61505), 14 CTR 1:10
  000 frames (the 2010 edition of 14 sections, 216140–233160), 274 LiDAR tiles (143 of lot 004, 39
  of 013, 35 of 014 and 13 of 003, RT's, the 003 tile 24c03, the 013 tile 24c12 and the 014 tiles
  25c41 and 25c57, whose GetFeatureInfo names no archive or owner, so `pick-lidar` skips them; and
  44 of MATTM's 006, the tile 25c09 with no archive), 4 DBT blocks (Pontremoli 2010, Zeri 2010,
  Licciana Nardi 1998 and Tresana 1998–2000, of which its manifest lists the first two) and 38 DSM
  elements, every archive answering; and Aulla's and Sarzana's again over their tiles' boxes grown
  to Pontremoli's (Aulla's, 1565746, 4891689 to 1586855, 4904918: 217 CTR frames, 26 CTR 1:10 000
  frames, 316 LiDAR tiles, 5 DBT blocks and 40 DSM elements; Sarzana's, 1565847, 4881194 to 1580987,
  4894846: 52, 20, 114, 2 and 20). The runs were not timed.
  `cisa` on 2026-12-10 (27.5 s), over 1560761, 4915634 to 1582556, 4925860: 29 CTR frames (none of
  2019, none of 2009), 22 CTR 1:10 000 frames (the 2010 edition of 11 sections, of which 234010
  meets no play area), 130 LiDAR tiles (88 of lot 004 and 21 of 013, RT's, the 013 tiles 26c20 and
  26c21 with no archive; and 21 of MATTM's 006, 4 with no archive), 1 DBT block (Pontremoli 2010)
  and 28 DSM elements, every archive answering.
- **`pnpm pick-sheets <part> [--write]`** keeps the 2019 sheets whose mapped area (`AZR`), clipped
  to the part's rectangles, covers a positive area, and lists the frames that meet the part with
  only older sheets. Without `--write` it prints the difference from the manifest's `ctr`; with it,
  it stores them sorted by name. `lucido`: the 25 sheets of the manifest (8.66 km² of `AZR` in the
  78 km² play area); the 5 dropped (23D02, 23D04–07) lie wholly north of it, and 24 frames meet it
  with only 1987, 1993 or 2009 sheets (22D02–15 of 2009 on the Carrara side; the 12 of them whose
  `AC_a` meets lucido, 22D02–07 and 22D10–15, are its `ctr2009`). `fivizzano`: 52 sheets (16.42 km²
  of `AZR` in its 145.82 km² play area, 24E41's 0.16 km² among them), and 36 frames that meet it
  with only sheets of 1987–2006, none of 2009, in 15.5 s. `fosdinovo`: the issue's 31 sheets, every
  one kept (7.10 km² of `AZR` in its 84.98 km² play area), and 22 frames that meet it with only
  older sheets, 9 of them of 2009 (22C08, 22C16, 22D01, 22D02, 22D09, 22D10, 23C64, 23D57 and
  23D58: its `ctr2009`), the rest of 1987 and 1993, in 9.6 s. `aulla`: 75 of the index's 104
  sheets of 2019 (31.53 km² of `AZR` in its 143.80 km² play area; of the issue's 78 candidates,
  24D09, 24D41 and 24D49 map none of it), and 21 frames that meet it with only older sheets, none
  of 2009. `sarzana`: 21 of the index's 37 sheets of 2019 (4.76 km² of `AZR` in its 119.22 km² play
  area, all in its Tuscan comuni but 0.03; of the issue's 22 candidates, 23C11 maps none of it),
  and 4 frames that meet it with only sheets of 1993 (0116B, 0116C, 61305 and 61306), none of
  2009. `bagnone`: 39 of the index's 52 sheets of 2019 (12.23 km² of `AZR`; of the issue's 41
  candidates, 24C11 and 25C11 map none of it), and 14 frames that meet it with only older sheets, of
  1993 and 1997 (0216A–C, 0217A and B, 60202, 60211, 60901, 6092A–C, 6093A and B and 6169A), none of
  2009, in 17.9 s. `comano`: 29 of the index's 40 sheets of 2019, the issue's 29 candidates (7.40
  km² of `AZR` in its 80.70 km² play area; the 11 others map none of it), and 5 frames that meet it
  with only older sheets, 0735A of 1993 and 60901, 6092B, 6093A and 6093B of 1997, none of 2009, in
  7.3 s.
  `pontremoli`: 40 of the index's 62 sheets of 2019, the issue's 40 candidates (17.32 km² of `AZR`
  in its 157.92 km² play area, 11.0%; the 22 others map none of it), and 21 frames that meet it with
  only older sheets, 1440A and B, 25B05–08, 25B14–16, 25B22, 25B23, 25B31, 25B32, 25B38, 25B40,
  26B62–64, 26C57 and 6169A of 1993 and 61501 of 2000, none of 2009. `cisa`: 0 sheets of 2019
  (no CTR 1:2000 of 2019 maps it) and 29 frames that meet it with only older sheets, of 1993, none
  of 2009.
- **`pnpm pick-lidar <part> [--lots 004,005] [--write]`** replays `fetch-rt`'s first-wins mosaic
  (`dtm-mosaic.ts`'s reader) on a one-byte mask of the 1 m cells `fetch-rt` fills for the part. For
  a Lunigiana part those are the cells its tiles need (`partTiles`: each tile's square cut to the
  region's bounds, HALO round it, two 1 m cells a lattice cell each way as `tileCrop` takes them;
  `needMask`), and every other cell of the box round them is out of the replay, so an L's notch tile
  is never a hole; for a test region with terrain of its own, its rectangles' crop (`cropOf`), all
  of it to fill. A cell a tile file in `data/raw/rt/dtm` holds counts as written first, as
  `fetch-rt` keeps it; then every earlier part's manifest tiles write, in `PARTS` order, as
  `fetch-rt` mosaics them before the part's (those the index lists: any other lies past its box);
  then RT's tiles of the named lots, in lot order then by sheet, each kept when it writes a needed
  cell nothing wrote before. MATTM's lots are skipped, with their licence. It refuses an index whose
  box is short of `indexBox`'s, which may lack tiles over the rest. It reports the cells needed and
  held, each tile's area, the holes left for the terrain chain, and the surface model's elements
  whose index footprint meets a hole (`elementsOverHoles`), and without `--write` the difference
  from the manifest's `lidar` and `dsm2021`; `--write` stores both. Run it before the part's first
  `fetch-rt`: after that its own cells are held too, so a run keeps only the tiles a fetch would
  still take (where a grown box adds cells) and `--write` drops the rest; to pick a fetched part
  again from the start, delete its tiles' files first, as to fetch it again. On 2026-11-04 every one
  of the 79,588,544 m² lucido's 30 tiles need is held, so a run keeps none of its tiles. Its numbers
  below are from 2026-10-29, on its rectangles' crop before the tile files; on its tiles' cells
  without them they were not measured again, as 36 of its 66 archives are not in the cache and the
  run needs its index (`rt-index`), both over the network. `lucido` (19 s, 565 MB): the manifest's
  66 tiles; holes 654 734 m² in 5 pieces, the largest 361 141 m², exactly the cells `fetch-rt`'s
  chain fills; elements 249062 and 249064. `fivizzano` (2026-11-04, from the archive cache, its
  index over its tiles' box, a crop of 16,096 × 15,156 m): its 56 tiles need 185.43 km², 29.47 km²
  of them held by lucido's tile files, and lucido's 50 tiles over the crop write 8.89 km² first; of
  lot 004's 163 candidates 91 are kept, and lots 005, 003 and 010 (`--lots 004,005,003,010`, 176
  candidates) keep none more; one hole of 2.55 km² is left along the border with Emilia, centred at
  (10242, 11415), 872 × 3,307 m, under the surface model's elements 234123, 234124 and 234164. Its
  first run, over its rectangles' crop with no held cells and no earlier part, kept 130 tiles and
  left 2.57 km². `fosdinovo` (2026-11-07, `--lots 004,003,005`, 54 s): its 30 tiles need 97.66 km²,
  24.00 km² of them held by tile files, and lucido's and Fivizzano's 39 tiles over the crop write
  17.21 km² first; of the 97 candidates 32 of lot 004 are kept, and lots 003 and 005 keep none; one
  hole of 4.548 km² is left, centred at (−6629, −5574), 4,201 × 1,674 m (in play, 1.92 km² of
  Carrara, 1.83 of Castelnuovo Magra and 0.65 of Luni), under the surface model's elements 249052
  and 249053. Fivizzano's again, for its tiles' strip x −6000…−5300 that Fosdinovo's box adds
  (`--lots 004,005,003,010`, 126 s): its 56 tiles need 193.20 km², 185.44 km² of them held, and 11
  lot-004 tiles new to its manifest fill the rest, leaving no hole. The retired Bagnone ridge test
  region's: 8 of its 13 tiles; one hole of 12.41 km², elements 234011–234014 and 234051. PR #2 had
  found its 65 tiles with a GetFeatureInfo grid 640 m apart, which missed `22d14` of lot 004, a 98 m
  wide 2010 sliver below Picco di Navola (19 518 m² in the crop, local x 3843–3943, y −5750…−5473)
  that `pick-lidar` added: 506 heightmap nodes moved there, 474 of them under 0.5 m and none on
  average, up to 8.4 m on the steep rock face, where the 2010 and 2012 flights classify the ground
  differently. `aulla` (2026-11-16, `--lots 003,014,004`, the flood's flight first, issue #19): a
  crop of 18,266 × 11,274 m; its 60 tiles need 201.32 km², 34.61 km² of them held by tile files, and
  the earlier parts' 42 tiles over the crop write 12.34 km² first; of the 213 candidates (lot 006's
  70 not requested, the 003 tile 24c55 skipped, as no owner or licence is known) 145 are kept, 51 of
  lot 003, 9 of 014 and 85 of 004; two holes of 1.52 km² are left in Liguria past its mask, the
  larger 1.41 km² centred at (−21845, 5799), 608 × 2,360 m, under the surface model's elements
  233153, 233154 and 248034. Fosdinovo's again, for the strip x −12000…−11500 that Aulla's box adds
  to its tiles (`--lots 004,003,005`): its 30 tiles need 102.77 km², 97.66 km² of them held, and 7
  lot-004 tiles new to its manifest fill the rest but for a 348 m² hole at (−12053, −3987), 4 × 87
  m, under the element 248081, which its manifest gained too. `sarzana` (2026-11-21, `--lots
  003,004`): a crop of 13,304 × 12,706 m; its 49 tiles need 165.92 km², 42.32 km² of them held by
  tile files, and the earlier parts' 63 tiles over the crop write 24.04 km² first; of the 82
  candidates 11 are kept, 6 of lot 003 and 5 of 004; two holes of 90.27 km² are left, the larger
  89.78 km² centred at (−18099, −4321), in Liguria, which Liguria's DTM fills, under the surface
  model's elements 248032, 248034, 248042, 248043, 248081, 248082, 248121 and 249094. Its box took
  the earlier parts' again for the strips it adds to their tiles: lucido's manifest gained 16 tiles
  (2 of lot 004, 14 of 005), a hole of 0.18 km² left at (−3663, −7933) under the elements 249091 and
  249104; Fosdinovo's 9, a hole of 9.10 km² left, centred at (−6868, −7191), 7,458 × 1,974 m, under
  248121, 249091, 249094 and 249104; and Aulla's 2 (24b13, 24b21), holes of 4.04 km² left, the
  larger 3.82 km² at (−22754, 6779) in Liguria, under 233113. `bagnone` (2026-12-08, `--lots
  004,013,003`, 93 s): a crop of 10,204 × 14,182 m; its 35 tiles need 141.66 km², 10.96 km² of them
  held by tile files, and the earlier parts' 32 tiles over the crop write 10.25 km² first; of the
  110 candidates (lot 006's 16 not requested, the 013 tile 24c12 skipped, as no owner or licence is
  known) 63 are kept, 57 of lot 004 and 6 of 013, none of 003; two holes of 33.96 km² are left, the
  larger 33.96 km² centred at (−7452, 23830), 9,191 × 5,761 m, along the ridge, under the surface
  model's elements 233041, 233042, 233124, 234011, 234012, 234013, 234014 and 234051. Aulla's again,
  for the strip y 13000…14000 that Bagnone's box adds to its tiles' row j 6 (`--lots 003,014,004`):
  its 60 tiles need 231.51 km², 222.43 km² of them held, 2 tiles new to its manifest (24b13 and
  24b14, lot 014) fill the rest but for a 0.078 km² hole at (−14454, 13969), 667 × 201 m, under the
  element 233124; Fivizzano's again (`--lots 004,005,003,010`): its 56 tiles need 209.87 km², 195.29
  km² of them held, 9 lot-004 tiles new to its manifest (24d01–24d08 and 24e01) fill the rest but
  for two holes of 1.94 km², the larger 1.04 km² at (−800, 13768), 2,134 × 727 m, under 234101,
  234104, 234111 and 234124. `comano` (2026-12-08, `--lots 004`, 25.5 s): a crop of 16,184 × 12,284
  m; its 48 tiles need 193.97 km², 54.44 km² of them held by tile files, and the earlier parts' 54
  tiles over the crop write 12.34 km² first; of the 72 candidates 18 are kept; one hole of 105.24
  km², Emilia and the ridge, is left, centred at (3336, 20036), 14,098 × 10,142 m, under the
  surface model's 16 elements 234011, 234012, 234022, 234023, 234051, 234061–234064, 234072–234074,
  234101, 234104, 234111 and 234124 (the issue's list differs from them by five elements, 234052,
  234091 and 234114 against 234011 and 234124: the tool's footprint rule decides). `pontremoli`
  (2026-12-09, `--lots 013,014,004,003`, 122 s, 855 MB): a crop of 12,900 × 16,196 m; its 56 tiles
  need 204.99 km², 70.57 km² of them held by tile files, and the earlier parts' 87 tiles over the
  crop write 15.76 km² first; of the 226 candidates (lot 006's 44 not requested, the 003 tile 24c03,
  the 013 tile 24c12 and the 014 tiles 25c41 and 25c57 skipped, as no owner or licence is known) 113
  are kept, 27 of lot 013, 19 of 014 and 67 of 004, none of 003; two holes of 2.99 km² in all are
  left, the larger centred at (−23963, 10917), 1,638 × 3,031 m, in Liguria south of the part's edge,
  under the surface model's elements 233083, 233101 and 233113. `cisa` (2026-12-10, `--lots 004,013`,
  61.5 s, crop 20,858 × 9,288 m from EPSG:3003 1561230.5, 4916103.5): 107 candidates in lot order,
  its 55 tiles need 188.79 km², 1.46 km² of them held by tile files, and the earlier parts' 11
  tiles over the crop write 2.05 km² first; 79 are kept, 76 of lot 004 and 3 of 013 (lot 006's
  MATTM tiles are not requested), one hole of 48.58 km² is
  left, centred at (−14763, 31677), 20,858 × 9,046 m, in Emilia, under the surface model's elements
  216102, 216111–216113, 216122–216124, 216144, 216161, 216162, 217133, 217134, 233041 and 234014;
  the tool run again for Pontremoli over the grown box (`--lots 013,014,004,003`, 59.8 s) kept 11
  tiles and left one hole of 4.34 km², centred at (−25424, 11645), 2,034 × 3,855 m, under the
  element 233101. Its box took Aulla's and Sarzana's
  again for the strip of their column −12 it adds (x −24100…−23100, 1.0 km). Aulla's (`--lots
  003,014,004`, 50 s, 880 MB): its 60 tiles need 242.38 km², 231.53 km² of them held, and lucido's,
  Fivizzano's and Fosdinovo's 47 tiles over the crop write nothing first; 5 are kept, 4 of lot 004
  and 1 of 014, all in its manifest already, so the manifest stays; one hole of 8.76 km² is left in
  Liguria, centred at (−23596, 6906), 1,002 × 9,823 m, under the elements 233113, 233153, 233154 and
  248034, which `fetch-rt` filled from Liguria's DTM (8,757,778 m²). Sarzana's (`--lots 003,004`, 16
  s, 903 MB): its 49 tiles need 177.25 km², 165.92 km² of them held, and the earlier parts' 63 tiles
  over the crop write 0.06 km² first; none is kept and the manifest stays; one hole of 11.26 km² is
  left, centred at (−23594, −2282), 2,192 × 12,578 m, under the element 248034, which `fetch-rt`
  filled from Liguria's DTM (7.17 km²) and the sea (2.29 km²). The `dtm10` list is written by hand,
  from the provinces the holes lie in (the 10 m DTMs have no index layer: Massa-Carrara's for
  Sarzana's, Bagnone's, Comano's, Pontremoli's and the Cisa's parts, which filled 3,831 m² of
  Pontremoli's and 4.04 km² of the Cisa's play area);
  Emilia's side of Comano's hole takes Regione Emilia-Romagna's DTM 5x5 in `fetch-rt`'s chain, as
  #10 settled.
- **`pnpm coverage <part> [--refresh]`** (`coverage.ts`, raster in `coverage-grid.ts`) tallies, per
  comune (OSM `admin_level=8` boundaries), the part's play area (its mask, or else its rectangles)
  mapped by the manifest's 2019 sheets, by each LiDAR lot (the index footprints in manifest order,
  first wins) and by no LiDAR, and, once `fetch-rt` has written the part's terrain under every cell
  of its play area, by each source the chain took past the LiDAR (surface model, 10 m DTM, Liguria's
  DTM ed. 2023, DTM 5x5) at each cell's centre: for a Lunigiana part from the files of its tiles
  (`tileSource`: the nearest lattice cell, in the file of the tile whose square holds the centre),
  for a test region with terrain of its own from its `dtm-src.bin`. A source the chain gains fails
  the typecheck until it has a column, and `fillLayer` throws on one it does not know. It tallies
  the UCS 2019 woods (311–313, 324) against OSM's forest too, on 10 m cells counted when their
  centre lies in the play area; it stops when the manifest holds no picks yet. It prints the
  markdown table for the PR and writes `coverage.md` and `coverage.png`. `lucido`: 6 comuni
  (Fivizzano 50.62 km²); CTR 11.1%, lot 004 78.6%, lot 005 20.5%, no LiDAR 0.66 km² (0.7% over the
  mosaic's holes: the footprints' slivers and the 10 m cells); OSM marks 92.7% of the 54.69 km² of
  UCS woods as forest. From its tile files the chain's columns read the surface model on 0.02 km²
  and the 10 m DTM on 0.63 km², each of the 780,000 cells' source the build's sampler's (`loadDtm`)
  too (2026-11-04, the columns alone: the whole run needs its index and the Overpass answers).
  `fivizzano` (2026-11-04, its mask honoured, every part's LiDAR in `PARTS` order, so lucido's lot
  005 counts nowhere in it), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | no LiDAR | surface model | 10 m DTM |
  |---|--:|--:|--:|--:|--:|--:|
  | Fivizzano | 89.92 | 10.79 (12.0%) | 89.71 (99.8%) | 0.21 | 0.04 | 0.17 |
  | Casola in Lunigiana | 25.64 | 4.29 (16.7%) | 25.64 (100%) | 0 | 0 | 0 |
  | Minucciano | 12.49 | 0.91 (7.3%) | 12.49 (100%) | 0 | 0 | 0 |
  | Sillano Giuncugnano | 11.42 | 0 | 11.07 (96.9%) | 0.35 | 0.19 | 0.16 |
  | Licciana Nardi | 4.40 | 0.43 (9.7%) | 4.40 (100%) | 0 | 0 | 0 |
  | Comano | 1.93 | 0 | 1.93 (100%) | 0 | 0 | 0 |
  | Total | 145.82 | 16.42 (11.3%) | 145.25 (99.6%) | 0.56 (0.4%) | 0.23 | 0.33 |

  Liguria's DTM and the DTM 5x5 fill none of it (Ventasso and Piazza al Serchio hold 0.00 km² of the
  play area); OSM marks 91.4% of the 111.03 km² of UCS woods as forest (108.07 km² of OSM forest).
  `fosdinovo` (2026-11-07, its mask honoured, in 252 s with the Overpass answers), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 005) | no LiDAR | 10 m DTM | Liguria's DTM |
  |---|--:|--:|--:|--:|--:|--:|--:|
  | Fosdinovo | 44.68 | 4.99 (11.2%) | 44.67 (100%) | 0 | 0 | 0 | 0 |
  | Fivizzano | 20.02 | 1.45 (7.2%) | 20.02 (100%) | 0 | 0 | 0 | 0 |
  | Aulla | 8.84 | 0.62 (7.0%) | 8.84 (100%) | 0 | 0 | 0 | 0 |
  | Carrara | 6.31 | 0 | 2.61 (41.4%) | 1.77 (28.0%) | 1.93 | 1.93 | 0 |
  | Castelnuovo Magra | 3.48 | 0.02 (0.6%) | 1.65 (47.4%) | 0 | 1.83 | 0.04 | 1.75 |
  | Sarzana | 1.00 | 0.02 (2.2%) | 1.00 (100%) | 0 | 0 | 0 | 0 |
  | Luni | 0.65 | 0 | 0 | 0 | 0.65 | 0.17 | 0.48 |
  | Total | 84.98 | 7.10 (8.4%) | 78.79 (92.7%) | 1.77 (2.1%) | 4.42 (5.2%) | 2.13 | 2.23 |

  Lot 005's 1.77 km² in Carrara are lucido's tiles of 2012, which count first; the surface model and
  the DTM 5x5 fill none of it. OSM marks 93.4% of the 65.41 km² of UCS woods as forest (67.23 km² of
  OSM forest; the UCS stops at Liguria's border, and the tally reads none of Liguria's land use).
  `aulla` (2026-11-17, its mask honoured, every part's LiDAR in `PARTS` order, so the earlier
  parts' tiles of 2010 count first where they overlap), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 003) | LiDAR (lot 014) |
  |---|--:|--:|--:|--:|--:|
  | Tresana | 44.04 | 7.35 (16.7%) | 30.52 (69.3%) | 8.00 (18.2%) | 5.52 (12.5%) |
  | Aulla | 31.37 | 9.09 (29.0%) | 14.42 (46.0%) | 16.95 (54.0%) | 0 |
  | Licciana Nardi | 25.62 | 9.31 (36.3%) | 11.41 (44.6%) | 14.21 (55.4%) | 0 |
  | Podenzana | 15.61 | 3.34 (21.4%) | 8.26 (53.0%) | 7.34 (47.0%) | 0 |
  | Villafranca in Lunigiana | 12.00 | 0.80 (6.7%) | 7.79 (64.9%) | 4.21 (35.1%) | 0 |
  | Fivizzano | 6.72 | 1.44 (21.4%) | 6.20 (92.2%) | 0.52 (7.8%) | 0 |
  | Mulazzo | 5.75 | 0.20 (3.5%) | 2.53 (44.1%) | 3.21 (55.9%) | 0 |
  | Bagnone | 2.69 | 0.00 (0.1%) | 2.69 (100%) | 0 | 0 |
  | Total | 143.79 | 31.53 (21.9%) | 83.84 (58.3%) | 54.44 (37.9%) | 5.52 (3.8%) |

  No cell of it is without LiDAR, so no source of the chain fills any; Bolano and Calice al
  Cornoviglio hold 0.00 km² of it. OSM marks 88.8% of the 105.23 km² of UCS woods as forest
  (99.12 km² of OSM forest).
  `sarzana` (2026-11-21, its mask honoured, every part's LiDAR in `PARTS` order, 77 tiles), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 003) | no LiDAR | Liguria's DTM |
  |---|--:|--:|--:|--:|--:|--:|
  | Sarzana | 25.67 | 0.01 (0.0%) | 9.27 (36.1%) | 0.00 | 16.39 | 16.20 |
  | Aulla | 19.79 | 3.55 (17.9%) | 9.24 (46.7%) | 10.55 (53.3%) | 0 | 0 |
  | Vezzano Ligure | 18.43 | 0 | 0.65 (3.5%) | 0.29 (1.6%) | 17.49 | 17.46 |
  | Arcola | 16.39 | 0 | 0 | 0 | 16.39 | 16.39 |
  | Santo Stefano di Magra | 13.95 | 0 | 1.35 (9.7%) | 2.75 (19.7%) | 9.85 | 9.76 |
  | Bolano | 11.33 | 0.02 (0.2%) | 7.87 (69.5%) | 3.30 (29.1%) | 0.16 | 0.14 |
  | Follo | 6.60 | 0 | 3.91 (59.2%) | 0 | 2.69 | 2.62 |
  | Fosdinovo | 2.86 | 0.50 (17.4%) | 2.86 (100%) | 0 | 0 | 0 |
  | Lerici | 2.37 | 0 | 0 | 0 | 2.37 | 2.37 |
  | Podenzana | 1.60 | 0.69 (43.0%) | 1.35 (84.3%) | 0.25 (15.7%) | 0 | 0 |
  | La Spezia | 0.18 | 0 | 0 | 0 | 0.18 | 0.18 |
  | Calice al Cornoviglio | 0.07 | 0.00 (0.1%) | 0.07 (100%) | 0 | 0 | 0 |
  | Total | 119.22 | 4.76 (4.0%) | 36.56 (30.7%) | 17.14 (14.4%) | 65.52 (55.0%) | 65.11 (54.6%) |

  The surface model, the 10 m DTM, the DTM 5x5 and the sea fill none of it. OSM marks 88.3% of the
  17.35 km² of UCS woods as forest (43.92 km² of OSM forest; the UCS stops at Liguria's border,
  where the woods are Liguria's land use's, which the tally does not read).
  `bagnone` (2026-12-08, its mask honoured, every part's LiDAR in `PARTS` order, 97 tiles; its
  comune boundaries from Overpass), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 013) | no LiDAR | surface model | 10 m DTM |
  |---|--:|--:|--:|--:|--:|--:|--:|
  | Bagnone | 70.98 | 7.71 (10.9%) | 57.32 (80.7%) | 0 | 13.67 (19.3%) | 0.83 | 12.84 |
  | Filattiera | 13.53 | 0.35 (2.6%) | 8.36 (61.7%) | 0 | 5.18 (38.3%) | 0.14 | 5.04 |
  | Licciana Nardi | 12.15 | 1.18 (9.7%) | 12.05 (99.2%) | 0 | 0.10 (0.8%) | 0 | 0.10 |
  | Villafranca in Lunigiana | 8.65 | 3.00 (34.6%) | 8.62 (99.6%) | 0.03 (0.4%) | 0 | 0 | 0 |
  | Corniglio | 0.01 | 0 | 0 | 0 | 0.01 | 0 | 0.01 |
  | Monchio delle Corti | 0.01 | 0 | 0 | 0 | 0.01 | 0 | 0.01 |
  | Total | 105.34 | 12.24 (11.6%) | 86.35 (82.0%) | 0.03 (0.0%) | 18.96 (18.0%) | 0.97 | 17.99 |

  Lot 003 holds none of it, and Liguria's DTM, the DTM 5x5 and the sea fill none. The 19.3% of
  Bagnone's comune without LiDAR is the ridge band the issue counts; Corniglio's and Monchio delle
  Corti's 0.01 km² are the mask's 20 m bends round the ridge landmarks. OSM marks 90.7% of the
  87.34 km² of UCS woods as forest (82.37 km² of OSM forest).
  `comano` (its mask honoured, every part's LiDAR in `PARTS` order, 73 tiles; the CTR, LiDAR and
  woods columns on 2026-12-08 in 80 s with its comune boundaries and woods asked of Overpass and
  the UCS, every column again on 2026-12-09 from their cache, in 3 s, on the mask with the summits'
  disc bends and the Cerreto's closed one), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | no LiDAR | surface model | 10 m DTM | DTM 5x5 |
  |---|--:|--:|--:|--:|--:|--:|--:|
  | Comano | 52.85 | 6.01 (11.4%) | 21.80 (41.2%) | 31.06 (58.8%) | 1.24 | 29.80 | 0.02 |
  | Licciana Nardi | 13.78 | 0.35 (2.6%) | 9.03 (65.5%) | 4.76 (34.5%) | 0.55 | 4.21 | 0 |
  | Fivizzano | 13.77 | 1.01 (7.4%) | 13.77 (100.0%) | 0 | 0 | 0 | 0 |
  | Bagnone | 0.25 | 0.00 (0.0%) | 0.00 (0.0%) | 0.25 (100.0%) | 0.09 | 0.15 | 0 |
  | Ventasso | 0.04 | 0.02 (36.5%) | 0.04 (96.4%) | 0.00 (3.6%) | 0 | 0.00 | 0 |
  | Monchio delle Corti | 0.00 | 0.00 (13.6%) | 0 | 0.00 (100.0%) | 0 | 0.00 | 0 |
  | Total | 80.70 | 7.40 (9.2%) | 44.63 (55.3%) | 36.06 (44.7%) | 1.88 | 34.16 | 0.02 |

  Lot 003 holds none of it, and Liguria's DTM and the sea fill none. Of the 31.06 km² (58.8%) of
  Comano's comune without LiDAR the 10 m DTM fills 29.80, the surface model 1.24 and
  Emilia-Romagna's DTM 5x5 0.02. OSM marks 90.4% of the 62.40 km² of UCS woods as forest (60.31
  km² of OSM forest).
  `pontremoli` (2026-12-09, its rectangle, as it has no mask, every part's LiDAR in `PARTS` order,
  so the earlier parts' tiles of lots 003 and 014 count first where they overlap, 9.46 km² of it
  Aulla's mask; its comune boundaries and woods asked of Overpass and the UCS, in 84 s), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 003) | LiDAR (lot 014) | LiDAR (lot 004) | LiDAR (lot 013) | no LiDAR | 10 m DTM | Liguria's DTM |
  |---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
  | Mulazzo | 59.95 | 5.28 (8.8%) | 3.95 (6.6%) | 14.06 (23.5%) | 36.35 (60.6%) | 5.58 (9.3%) | 0.01 (0.0%) | 0 | 0 |
  | Pontremoli | 45.33 | 2.02 (4.5%) | 0 | 1.87 (4.1%) | 33.03 (72.9%) | 10.43 (23.0%) | 0 | 0 | 0 |
  | Filattiera | 32.72 | 6.03 (18.4%) | 0 | 0 | 21.72 (66.4%) | 11.00 (33.6%) | 0 | 0 | 0 |
  | Villafranca in Lunigiana | 9.75 | 3.83 (39.3%) | 1.64 (16.8%) | 0 | 4.03 (41.3%) | 4.01 (41.2%) | 0.07 (0.7%) | 0.06 (0.6%) | 0 |
  | Zeri | 4.15 | 0 | 0 | 0 | 4.15 (100%) | 0 | 0 | 0 | 0 |
  | Tresana | 4.10 | 0.15 (3.7%) | 0.10 (2.3%) | 0 | 4.00 (97.7%) | 0 | 0 | 0 | 0 |
  | Calice al Cornoviglio | 1.92 | 0 | 0 | 0 | 1.88 (97.9%) | 0 | 0.04 (2.1%) | 0 | 0.02 (0.9%) |
  | Rocchetta di Vara | 0.01 | 0 | 0 | 0 | 0.01 (100%) | 0 | 0 | 0 | 0 |
  | Total | 157.92 | 17.32 (11.0%) | 5.69 (3.6%) | 15.93 (10.1%) | 105.17 (66.6%) | 31.02 (19.6%) | 0.12 (0.1%) | 0.06 | 0.02 |

  The surface model fills 0.01 km² of it, the DTM 5x5 and the sea none; of the 0.12 km² without
  LiDAR (0.1%) Villafranca's comune holds 0.07, Calice al Cornoviglio's 0.04 and Mulazzo's 0.01.
  OSM marks 86.7% of the 117.21 km² of UCS woods as forest (108.40 km² of OSM forest).
  `coast` (2026-12-09, its mask honoured, every part's LiDAR in `PARTS` order, 276 tiles; the CTR,
  LiDAR and woods columns from the Overpass and UCS answers cached by its earlier runs, in 2 s), in
  km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 005) | LiDAR (lot 004) | no LiDAR | surface model | 10 m DTM | Liguria's DTM | sea |
  |---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
  | Ameglia | 14.40 | 0.00 (0.0%) | 0 | 0 | 14.40 (100.0%) | 0 | 0 | 14.31 (99.4%) | 0.09 (0.6%) |
  | Sarzana | 14.06 | 0.01 (0.1%) | 0 | 2.82 (20.0%) | 11.25 (80.0%) | 0 | 0.14 (1.0%) | 10.98 (78.1%) | 0.02 (0.2%) |
  | Luni | 13.15 | 0.00 (0.0%) | 0 | 0 | 13.15 (100.0%) | 0 | 0.75 (5.7%) | 12.40 (94.2%) | 0 |
  | Castelnuovo Magra | 11.45 | 0.00 (0.0%) | 0 | 2.59 (22.6%) | 8.86 (77.4%) | 0 | 0 | 8.77 (76.6%) | 0 |
  | Carrara | 7.53 | 0.00 (0.0%) | 0.06 (0.8%) | 0 | 7.47 (99.2%) | 0.12 (1.5%) | 7.35 (97.7%) | 0 | 0 |
  | Lerici | 3.65 | 0.00 (0.0%) | 0 | 0 | 3.65 (100.0%) | 0 | 0 | 3.65 (100.0%) | 0 |
  | Fosdinovo | 1.16 | 1.16 (99.8%) | 0 | 1.16 (100.0%) | 0 | 0 | 0 | 0 | 0 |
  | Arcola | 0.87 | 0.00 (0.0%) | 0 | 0 | 0.87 (100.0%) | 0 | 0 | 0.87 (100.0%) | 0 |
  | (no comune) | 11.36 | 0.00 (0.0%) | 0 | 0 | 11.36 (100.0%) | 0 | 0.12 (1.0%) | 0.01 (0.1%) | 11.23 (98.9%) |
  | Total | 77.63 | 1.17 (1.5%) | 0.06 (0.1%) | 6.57 (8.5%) | 71.00 (91.5%) | 0.12 (0.2%) | 8.36 (10.8%) | 50.99 (65.7%) | 11.34 (14.6%) |

  Lot 005's 0.06 km² in Carrara are lucido's tiles of 2012, which count first; lot 004's 6.57 km²
  are the 2010 flight's, in Fosdinovo's and Sarzana's tiles (5.40 km² of the part's LiDAR lies past
  the earlier parts' ground). The 2019 CTR maps 1.17 km² of it, all but 0.01 in Fosdinovo's comune,
  and Emilia-Romagna's DTM 5x5 fills none. The sea is 11.36 km² by the comuni's count and 11.34 by
  the terrain's (`terrain.sea`). OSM marks 82.5% of the 3.27 km² of UCS woods as forest (19.69 km²
  of OSM forest; the UCS stops at Liguria's border, where the woods are Liguria's land use's, which
  the tally does not read).
  `cisa` (2026-12-10, its mask honoured, every part's LiDAR in `PARTS` order; its comune boundaries
  and woods asked of Overpass and the UCS), in km²:

  | Comune | Play area | CTR 2019 | LiDAR (lot 004) | LiDAR (lot 013) | no LiDAR | surface model | 10 m DTM | DTM 5x5 |
  |---|--:|--:|--:|--:|--:|--:|--:|--:|
  | Pontremoli | 127.46 | 0.00 (0.0%) | 122.77 (96.3%) | 1.77 (1.4%) | 2.93 (2.3%) | 0.29 | 2.61 | 0 |
  | Filattiera | 2.79 | 0.00 (0.0%) | 1.31 (47.0%) | 0.00 (0.0%) | 1.48 (53.0%) | 0.08 | 1.40 | 0 |
  | Corniglio | 0.07 | 0.00 (0.0%) | 0.03 (46.3%) | 0.00 (0.7%) | 0.04 (53.0%) | 0.00 | 0.04 | 0.00 (0.3%) |
  | Borgo Val di Taro | 0.05 | 0.00 (0.0%) | 0.05 (100.0%) | 0.00 (0.0%) | 0.00 (0.0%) | 0 | 0 | 0 |
  | Berceto | 0.01 | 0.00 (0.0%) | 0.01 (100.0%) | 0.00 (0.0%) | 0.00 (0.0%) | 0 | 0 | 0 |
  | Total | 130.38 | 0.00 (0.0%) | 124.17 (95.2%) | 1.77 (1.4%) | 4.44 (3.4%) | 0.36 | 4.04 | 0.00 |

  Lot 006 (MATTM's, 17 tiles of the index, 4 with no archive) is not requested, and Liguria's DTM
  and the sea fill none. The Cisa's play area without LiDAR is 4.44 km², 3.4% (the issue counted
  6% of its research rectangle): the 10 m DTM fills 4.04 of it and the surface model 0.36. OSM marks
  93.3% of the 115.54 km² of UCS woods as forest (111.71 km² of OSM forest; Filattiera's 62.6% of
  1.43 km² lowest).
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
- **`pnpm playtest shots|perf|drive`** (`playtest.ts`, its command line in `playtest-cli.ts`, its
  CDP client in `cdp.ts`, the drive's route, page script and report in `playtest-drive.ts`, the
  start-up budgets in `playtest-perf.ts`; `pnpm perf` runs its `perf`) drives
  a headless Chrome already running ([docs/standards/playtest.md](standards/playtest.md)) in a tab
  of its own: `shots <url> <outdir> <name>:<x>,<y>[,<texels/m>] … [map]` pins the view on each spot
  (dev builds only: it needs `window.gta`) and writes a PNG each, `map` the full map; `perf <url>`
  loads the page on a cold cache as a phone (`--desktop`: as a desktop) and prints the first frame
  (the card's "Press any key"), the MB downloaded and the longest task before it, the frame rate,
  the p95, p99 and slowest frame and the JS heap after a forced GC, failing (exit 1, after the
  report) when one breaks its profile's budget ([Start-up budgets](architecture.md#start-up-budgets)),
  with `--at x,y` (dev builds) standing at that point once its tiles are in memory. Every mode fails, exit 1
  with no report, once the game stops: at once when the page logs "game stopped" (`haltOf`: the
  game's loop catches what a frame throws, so no exception reaches the CDP), else at the end when
  the Stopped card is up (`STOPPED_SCRIPT`: a tile that will never come logs nothing), the halt's
  text on stderr; before, a drive whose game had stopped went on counting frames and reported a
  clean run over part of its route. `--date YYYY-MM-DD` (both)
  starts the game on that day, the page's clock moved there before it loads, so its snow line and
  its woods' leaves are that day's ([weather.md](weather.md#the-seasons-snow-line)), and on a dev
  build stops the clock at noon under a clear sky, settled. `shots`
  pins each spot twice: first on the coarse grid's height where its tile is not in memory
  (`gta.heightAt` falls back to it), then, 2 s later, once the view's tiles have streamed in, on the
  exact ground. `lucido`, production build, `?seed=7`, three runs on 2026-10-31 interleaved with
  main's build: first frame 0.32–0.35 s, slowest frame 16.8 ms, heap 88–89 MB (array buffers
  included; on 2026-11-03 with the UCS's woods 0.35–0.37 s and 90 MB, against 0.34–0.38 s and 89 MB
  before them), against main's 0.41–0.44 s and 123–124 MB with the vectors in the global file, where
  the whole map before the tiles took 0.92–0.98 s and 250 MB (dev build then 1.01 s and 274 MB).
  On 2026-11-04 with the season's snow and leaves (the game starting that day: snow on the high
  north faces, the woods bare above about 1200 m), seven runs each interleaved with main's build:
  first frame 0.33–0.36 s against 0.32–0.35 (one cold first load after the build at 0.66 s), heap
  89–90 MB against 88–90, slowest frame 16.8 ms in every run. Standing on Pizzo d'Uccello on 1 March
  (`--at 4210,-2454 --date 2027-03-01`, dev build, the snow down to 1384 m and every wood bare):
  slowest frame 16.8 ms in three runs, heap 100 MB, the same as main's. Lunigiana with Fivizzano
  (2026-11-04, production build of 1,237,029 B of JS, `?seed=7`, three runs): first frame 0.41 s,
  slowest frame 16.8 ms, heap 130–131 MB, against main's lucido at 0.33–0.36 s and 89–90 MB;
  standing at Fivizzano (`--at=-321,8511`, dev build, two runs) 0.45–0.54 s and 160 MB. With
  Fosdinovo (2026-11-07, production build, `?seed=7`, three runs): first frame 0.41–0.47 s, slowest
  frame 16.8 ms, heap 161 MB, against main's 130–131 MB, under the 245 MB issue #18 allows; on
  #18's final code (1,036.60 kB of JS, 322.84 kB gzipped) first frame 0.40–0.41 s, slowest frame
  16.8 ms, heap 164 MB. With Aulla (2026-11-18, production build of 1,055.68 kB of JS, 331.02 kB
  gzipped, `?seed=1`, three runs): first frame 0.47–0.52 s, slowest frame 16.8 ms, heap 216 MB,
  against main's 164 MB; standing at Aulla (`--at=-12975,5867` on a production build with `gta`
  turned on in a copy of `main.ts`, two runs) 225 MB, under the 245 MB issue #19 allows, where a dev
  build reads 252–253 MB (the dev build's own 30 MB). With the start's heap cuts
  ([architecture.md](architecture.md#start-up); 2026-11-21, production build of 1,055.90 kB of JS,
  331.09 kB gzipped, three runs each interleaved with main's build, the machine under load from
  other builds): first frame 0.49–0.54 s at `?seed=1` and 0.50–0.52 s at `?seed=7`, against
  0.51–0.53 and 0.52–0.55 s, slowest frame 16.8 ms in every run, heap 160 and 161 MB against 216–217
  MB; standing at Aulla on dev builds (two runs each) 185–186 MB against 242 MB. The 40 m/s drive
  from Rometta west across the x −6000…−12000 tile seams, over the y 4000 seam into Fosdinovo and
  back, up the Magra from Aulla and east to Licciana (dev build): every seam's slowest frame 16.8
  ms, at most 8 tiles in memory, one frame of 33–50 ms by (−6500…−6760, 4434), away from a seam, in
  each of two runs. With Sarzana (2026-11-21, production build of 1,067.33 kB of JS, 335.82 kB
  gzipped, 1,293.3 kB in all, 419.6 kB gzipped, against main's 1,272.2 and 411.4 kB; `?seed=1`,
  three runs each interleaved with main's build): first frame 0.56–0.58 s against 0.46–0.48 s,
  slowest frame 16.8 ms in every run, heap 209 MB against main's 216 MB (Aulla's part, without the
  start's heap cuts); standing in Sarzana (`--at=-13599,-5397`, its tiles −8_−4, −7_−4, −8_−3 and
  −7_−3, on a production build with `gta` turned on in a copy of `main.ts`, three runs) 222 MB,
  under the 245 MB issue #20 allows. With Bagnone (2026-12-08, production build, `?seed=1`, three
  runs each): first frame 0.60–0.65 s, p99 frame 16.8 ms, heap 230 MB against 209 MB with Sarzana's
  part; standing at Bagnone (`--at=-10826,16999`) 232–233 MB and at Monte Sillara 214 MB, on a
  production build with `gta` turned on in a copy of the bundle, under the 245 MB issue #22 allows.
  With Comano (2026-12-09, production build, `?seed=1`, three runs each): first frame 0.61–0.65 s,
  slowest and p99 frame 16.8 ms, heap 242 MB against 230 MB with Bagnone's part, 3 MB under the
  245 MB issue #23 allows; standing in Comano (`--at=42,14592`) 246 MB in two runs, 1 MB over it,
  at Passo del Lagastrello (`--at=-18,19835`) 236 MB and on Monte Alto (`--at=4497,17704`) 221 MB, on a
  production build with `gta` turned on in a copy of the bundle, whose start reads 242–243 MB and
  245 MB after a teleport back onto the start's own spot: a teleport holds about 3 MB more. With
  the Cisa, before the coast's part (2026-12-10, production build of 1,320.5 kB of JS in all, its largest chunk 1,081.7 kB,
  `?seed=1`, Chrome 158 under a load average of 7–9, three runs each): first frame 0.82–0.90 s
  (0.82–0.88 s in five more runs of the start), slowest and p99 frame 16.8 ms in every run, heap
  205–206 MB, 39 MB under the 245 MB issue #25 allows; standing at Pontremoli 234 MB (246–248 MB
  before the graph's cut, over the check), at Montelungo (`--at=-17750,31703`) 207 MB and at the
  Passo della Cisa (`--at=-16117,34427`) 190 MB, on a production build with `gta` turned on in a
  copy of `main.ts`, the playtest waiting 1 s for the tiles to hold still. The first frame's margin
  to the 0.9 s check is 0 to 0.08 s: a loaded machine (load average 13–16) read 0.98–1.07 s in
  single runs, and the graph's cut moved nothing (six runs each in turn: after a cold 1.7 s,
  0.83–0.87 s without it; 0.83–0.86 s with it, besides one run each of 0.98 and 1.06 s). The cut the
  Cisa's part named next, the road graph in typed arrays, came with the coast's part
  ([architecture.md](architecture.md#start-up)).
- **`pnpm playtest drive <url> [--port N] [--speed m/s] [--seconds s] [--route x1,y1,…]`** (dev
  builds only: it needs `gta.player`, `gta.teleport` and `gta.tiles`) runs the tile streaming at
  speed. It dismisses the title card, teleports the player to the route's start and waits until the
  tiles in memory have held still for 1 s, then each animation frame teleports the player to where
  `--speed` (40 m/s) has reached along the route, held at its end, for `--seconds` (the route's
  length at that speed). The default route is the SP59 from Monzone to Vinca, chained from the
  whole map's roads with ref SP59 (`wholeMap`: their lines are in the tiles, so the tool reads all 369 at startup) through their shared ends, from the free end nearest the spawn and at a fork
  toward Vinca (it throws when the chain ends more than 500 m from Vinca, so a rebuild that splits
  the road fails loudly): 386 vertices, 7,937 m, 198.4 s at 40 m/s, through tiles 0_0, 0_-1, -1_-1,
  0_-2 and 1_-2. It prints one JSON line: the slowest and p99 frame, the slowest frame within 1 s of
  each tile seam the player crosses and of them all, the frames over 30 ms with where they came, the
  most tiles in memory at once, those in memory at the end and the heap after GC. `lucido`, dev
  build, `?seed=7`: the five seam crossings come at y = 0 at 7.4 s, x = 0 at 20.4 s and 29.3 s,
  y = −2000 at 87.7 s and x = 2000 at 183.7 s. On 2026-10-31, with the vectors in the tiles, the
  slowest frame was 16.8 ms and none passed 30 ms, at most 6 tiles were in memory, 4 at Vinca (0_-2,
  1_-2, 0_-1, 1_-1), and the heap there was 123 MB; main's build then had one frame of 33.3 ms and
  156 MB (two runs before, each seam at 16.8 ms at worst, one with a 33.3 ms frame off the seams,
  157 MB). On 2026-11-03, with the UCS's woods and the trees' species, the same but 124 MB. With
  Fivizzano (2026-11-04, dev build, 40 m/s, a `--route` of 19,838 m from Monzone station through
  Gragnola, over the y 3900 seam, through Gassano, Fivizzano, Casola and Pieve San Lorenzo and back
  over the x 4900 seam to Ugliancaldo's slope): 13 tile seams crossed, the slowest frame 16.8 ms at
  each and everywhere, none over 30 ms, at most 10 tiles in memory and 187 MB of heap at the end.
  With Fosdinovo (2026-11-07, dev build, `?seed=7`, 40 m/s, a `--route` of 23,797 m from Monzone
  station over the x −2900 seam to Marciaso, Fosdinovo, Tendola, Bardine and Ceserano and back over
  the y 3900 seam by Gragnola): 15 tile seams crossed (x −2000, −4000, −6000 and −8000, and y 0,
  −2000 and 2000, several twice), the slowest frame 16.8 ms at each and everywhere, none over 30
  ms, at most 8 tiles in memory and 210 MB of heap at the end. With Aulla's part and the start's
  heap cuts (2026-11-21, dev build, `?seed=7`, the default route, two runs each in turn with main's
  build): the five seams at 16.8 ms at worst, none over 30 ms, at most 6 tiles in memory and 186 MB
  of heap at the end, where main's build had the same seams, one frame of 49.9–50 ms about 100 s in
  by (1252…1261, −2422…−2454), off the seams, and 243–244 MB. With Sarzana (2026-11-22, dev build,
  40 m/s, a `--route` of 17,319 m in 433 s from (−9500, −3500) in Fosdinovo's part west over its
  edge into Sarzana's, through Sarzana at (−13405, −5510) and up the Magra by (−17011, 372) to the y
  3900 seam with Aulla's part and on to (−19000, 5500); seven runs one after another, five at
  `?seed=1`, one at `?seed=2` and one at `?seed=7`): 11 tile seams crossed (x −10000, −12000,
  −14000, −16000 and −18000, and y −4000 twice, −2000, 0, 2000 and 4000), the slowest frame 16.8 ms
  at each in every run, at most 8 tiles in memory and 238 MB of heap at the end (245 MB at
  `?seed=2`). Its frames over 30 ms, 33–67 ms, all fall off the seams: most every 60 s, at t ≈ 58.5,
  118.5, 178.5 … 358.5 s wherever the player is, one of 49.9–50 ms at t = 118.5 s by (−13384, −5488)
  in every run, and one of 49.9–66.8 ms at t = 100.9 s by (−12898, −4975) in four. Before the
  braking cone kept to its range round its arc ([gameplay.md](gameplay.md#traffic-ai)), 2 of 5 runs
  on the same route (2026-11-21) stopped the game, a traffic car reading the ground in a tile no
  longer in memory (−7_−4 and −9_−1), and main's build is no measure there: its play area ends at x
  −11500, where the drive held its player. With the level read kept within `SIGHT` as well, five
  more runs (2026-11-22, `?seed=1`, three in the dry and two in forced snow, grip down to 0.27 under
  the player) gave the same: no stop, every seam at 16.8 ms, at most 8 tiles, 237–238 MB at the end.
  With Bagnone (2026-12-08, dev build, 40 m/s, a route of 26.3 km up the valley and along the
  ridge): 13 tile seams crossed, each one's slowest frame at most 33.3 ms (12 of them 16.8 ms) and
  no crash, the heap 258 MB at the end (dev build); the bot, stuck on the ridge at (−7206, 23831)
  below Passo di Badignana for about 16 s, drew sustained 33 ms frames with spikes of 50 ms.
  With Comano (2026-12-09, dev build, `?seed=1`, 40 m/s, a route of 29,220 m in 730.5 s from
  (−2600, 12000) in Fivizzano's part north over y 13000 to Comano, west over x −4500 by Tavernelle
  into Bagnone's part and back, up to the Lagastrello, over Monte Alto to the Cerreto and Sassalbo
  and south over y 13000 again): every tile seam crossed while the bot moved drew at 16.8 ms at
  worst, at most 8 tiles were in memory and the heap was 260 MB at the end (dev build). Where the
  route's straight legs left the play area, over Monte Alto's west ridge (about (4000, 17900), 17 s)
  and at Passo dell'Ospedalaccio ((5837, 16612), 38 s), the bot was held at the outline and drew
  33–50 ms frames (1,051 over 30 ms, the slowest 66.7 ms); standing at those spots (`heap --at`, dev
  build) every frame drew at 16.8 ms, so the slow frames are the bot's teleport toward a goal past
  the outline each frame, as on Bagnone's ridge. With the coast (2026-12-09, dev build, `?seed=1`,
  40 m/s, a route of 17,701 m in 442.5 s south over the y −6100 seam and through the coast's part to
  about y −12400, and back): 10 tile seams crossed (y −6000, −8000, −10000 and −12000 twice each, x
  −12000 and x −10000), each one's slowest frame 16.8 ms and the p99 16.8 ms, at most 8 tiles in
  memory and 248 MB of heap at the end (dev build). Seven frames passed 30 ms, none within 1 s of a
  seam: at t = 58.5, 118.5, 178.5 … 418.5 s, every 60 s wherever the player was, of 83.3, 66.8,
  50.0, 50.0, 66.8, 66.6 and 33.4 ms, the slowest at (−12598, −6870): the periodic hitch Sarzana's
  drive drew too (33–67 ms), listed with the coast's limits ([Known data
  limitations](#known-data-limitations)).
- **`pnpm map-diff <a.bin> <b.bin> [--except <category,...>]`** (`map-diff.ts`, `map-diff-args.ts`,
  `map-diff-dense.ts`, `diff-lists.ts`) prints, category by category, what differs between two
  built maps, each a global file with its tiles in the directory of its name beside it (keep a
  build with `cp -R src/sim/map/monzone.bin src/sim/map/monzone /tmp/before/`). It joins each map
  whole (`readWholeMap` in `map-file.ts`) and compares the heightmap's grid (with the anchor its
  lookups count from where either map names one: a map grown round lucido's anchor shows only its
  grid moved) and its nodes (count, largest and RMS difference, their box), the land cover's cells,
  the coarse grid (its lattice, then how many heights and covers differ), walls (and their reach,
  lattices and counts), trees, roads, buildings, water, rail, areas, the tile list, the place, the
  name, the play area's outline (its rings as a multiset; a map built before it, issue #7, has
  none) and the baked tables (lanes, farms, lamps) and the rest, matched by id or as multisets, and
  any key it does not know as its own block; the build hash is left out, as anything else changes
  it, and so are the global file's `vectors` and `derived` (`joinTiles` drops them: the one follows
  from the vectors compared, the other from them and the bakes' code, which `bake.map-test.ts`
  checks). It compares maps of any size: the flat lists (walls, trees, graph nodes, edges, traffic
  and walk sets) and the trees' ids on a spot go through a hash index in typed arrays
  (`tuple-index.ts`), not a JS `Map`, which holds 2²⁴ = 16,777,216 entries at most and made it exit
  2 ("Map maximum size exceeded") on the 18,207,421 trees of Lunigiana with the Cisa's part (issue
  #25; output, categories and exit codes unchanged, 21 s for two Lunigiana maps). Order counts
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
  buildings` accepts, not every building removed and added and 2,402 farms with them: main's lucido
  against #11's first build, whose buildings differ only in their ids, prints `ids: 5765 of 6379
  buildings both maps hold renumbered, in x -2900..4900, y -2790..3900` and nothing else, in 1.55 s.
  A building whose id and another field both changed is still removed and added. Every copy of an
  item with a copy added or removed is left out of the order, as which copy went is unknown
  (Lunigiana's walk and drive walls each hold 4 segments twice, 8 while the buildings two sources
  both map stood twice and 4 before Fosdinovo's part, and Cesena's 28 segments 2 to 4 times, 51
  extra copies; 2026-11-07). It compares two builds of the format version the decoders read, or a
  build of the version before (6: the parked spots, the farms, their centres and the lamps on the
  global file's line and the vectors' coordinates on the tiles') with one of today: the version-6
  builds of Lunigiana, Cesena, the L and the coast against the same inputs' version 7 gave no
  differences (2026-11-21; the version-5 builds against version 6 none on 2026-11-07), and it
  exits 0 for "no
  differences", 1 when they differ and 2 on bad arguments, an unknown category among them, or a file
  it cannot read. `--except trees,walls` accepts those categories (the names its blocks print:
  `unhandled keys`, `top level`, `outline`, `tiles`, `heightmap`, `cover`, `walls`, `coarse`,
  `trees`, `roads`, `buildings`, `water`, `rail`, `railway`, `areas`, `barriers`, `pois`,
  `districts`, `spawns`, `graph`, `lanes`, `farms`, `lamps`): their differences are still printed,
  the last line names them as accepted, and the exit code is 0 unless another category differs.
  The shipped map against itself (two builds are byte-identical): no differences, 1.1 s; against
  main's build from before #63, joined from its global file and tiles: no differences either, so
  the cut moved every vector into the tiles unchanged (on Lunigiana, Cesena and the L test region).
- **The largest tile**: the build prints it; a tile is at most 0.7 MB gzipped (issue #3's scale
  checks for the parts, #18 and #21–#23; `src/__tests__/maps.map-test.ts` fails past it), and
  Lunigiana's largest, Sarzana's −7_−3 (x −14000…−12000 by y −6000…−4000: the walled town and the
  Fortezza di Sarzanello), is 0.60 MB (600,658 B) with the coast's, Pontremoli's and the Cisa's
  parts (2026-12-10; 595,433 B
  with the coast's and Pontremoli's and 586,611 B with the Cisa's and Pontremoli's, 2026-12-10;
  570,943 B with the coast's part alone and 584,448 B with Pontremoli's alone, 2026-12-09; 562,801 B
  with Comano's, 562,885 B with Bagnone's, 561,642 B on 2026-11-21). Next come Pontremoli's −10_12
  (x −20000…−18000 by y 24000…26000) 0.56 MB (563,493 B; 542,490 B with the coast's and Pontremoli's
  parts, 553,748 B with the Cisa's and Pontremoli's, 533,881 B before both), Aulla's −8_2 (x
  −16000…−14000 by y 4000…6000) 0.55 MB (551,191 B; 547,730 B with the coast's and Pontremoli's),
  Aulla's −7_2 (x −14000…−12000 by y 4000…6000: Aulla's centre, the Brunella and the A15's junction)
  0.55 MB (546,999 B; 543,833 B), −10_5 and −10_4 0.55 and 0.54 MB (545,769 and 543,449 B; 538,792
  and 539,032 B), −10_−2 0.54 MB (541,101 B; 537,370 B), the start's 0_0 0.50 MB (498,577 B) and 2_1
  (x 4000…6000 by y 2000…4000: Argigliano, Pieve San Lorenzo and its station) 0.50 MB (495,864 B),
  Comano's own largest, −2_7 (x −4000…−2000 by y 14000…16000), 0.44 MB (438,605 B), and the map's
  longest JSON line is −7_−3's, 0.65 MB (647,005 B; 635,451 B with the coast's and Pontremoli's
  parts, 552,388 B with the coast's part alone and 590,347 B with Pontremoli's alone; 521,889 B
  before both), all 2026-12-10. The coast's own largest, −4_−5 (x −8000…−6000 by y −10000…−8000), is
  0.48 MB (484,753 B), then −5_−5 0.46 MB (455,482 B) and −4_−6 0.45 MB (445,477 B), and the Cisa's
  own, −13_14 (x −26000…−24000 by y 28000…30000), 0.46 MB (457,848 B).
With Aulla's part (2026-11-21) −8_2 was the largest,
  0.50 MB (499,103 B), 0_0 0.50 MB (495,756 B), 2_1 0.49 MB (494,343 B) and −7_2 0.49 MB (488,678
  B), the longest line −10_4's, 0.33 MB (332,048 B); with the vectors' coordinates on the lines
  (format version 6, on the same inputs) −7_2 was the largest, 0.65 MB (648,583 B; its line the
  map's longest, 1.13 MB), −8_2 0.64 MB (636,552 B) and 2_1, the largest before Aulla's part, 0.63
  MB (631,901 B; 632,249 B before, 624,987 B before Fosdinovo's part; its line 0.92 MB); Fosdinovo's
  −4_1 (x −8000…−6000 by y 2000…4000: Ceserano, Canova and the Bardine) is 0.44 MB (440,301 B;
  439,342 B with Aulla's part, 537,986 B in version 6, 627,856 B before Aulla's part, its line then
  the map's longest, 0.97 MB); `lucido`'s alone, 0_0, was 0.59 MB in version 6 with its vectors (its
  JSON line 0.79 MB), where −1_−1's 0.31 MB was the largest without them (2026-11-07). Cesena's
  largest is 0.37 MB (366,387 B; 366,386 B earlier, 365,994 B when version 7 came in, 450,541 B in
  version 6), the L's 0.45 MB (453,442 B on 2026-12-10;
  453,460 B with the coast's part alone and 453,204 B with Pontremoli's alone, 2026-12-09; 453,216
  B, 453,292 B, 549,191 B) and the retired coast test region's 0.31 MB (314,261 B; 314,242 B,
  364,683 B; 2026-11-21).
- **The global file's JSON line**: at most 8 MB, 8,000,000 B (issue #5's `map.json` check, which #18
  asks of its part; `src/__tests__/maps.map-test.ts` fails past it on either map): the game parses
  it with `JSON.parse` at load, so a bulk array or table goes in a packed section after it ([The
  global file](#the-global-file)). Lunigiana's is 2,952,268 B with the coast's, Pontremoli's and the
  Cisa's parts, Cesena's 340,524 B and the L's 72,320 B (2,815,338 B and 71,814 B with the coast's and Pontremoli's
  parts and 2,564,764 B and 72,076 B with the Cisa's and Pontremoli's, 2026-12-10; 2,469,725 B and
  71,572 B with the coast's part alone, 2,427,812 B and 71,570 B with Pontremoli's alone,
  2026-12-09; 2,082,088 B, 340,523 B and 71,327 B with Comano's part, with the retired coast test
  region's 111,557 B); with Sarzana's part (2026-11-21) they were 1,850,520, 340,523, 70,223 and
  111,557 B, and Lunigiana's 2,001,735 B with Bagnone's (2026-12-08); when version 7 came in, with
  Aulla's part, they were 892,288, 340,632, 70,002 and 111,558 B, and with the parked spots, the
  farms, their centres and the lamps on it (format version 6, on the same inputs) 4,560,301,
  959,515, 390,601 and 436,086 B (Lunigiana's 2,639,642 B before Aulla's part), and Lunigiana's was
  8,319,700 B with Fosdinovo's part before version 6 (2026-11-07).

Each part's inputs are its own files since #17 (Fivizzano, the first part after lucido), so a part
adds files and cells and moves none (`--region cesena` builds the separate Cesena map instead, and
the part tools refuse it; a [test region](#test-regions) builds from Lunigiana's inputs and fetches
none, as none has terrain or OSM of its own today). `pnpm
fetch-osm <part>` writes the part's own extract, `data/raw/osm/<part>.osm.gz`, over the ground of
its tiles that the earlier parts' leave it and the ground its grown box adds to their tiles
(`partGround`), so their extracts stay as pinned, as their cells do when `fetch-rt` adds to their
tiles; the build merges every part's by id ([section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)), so overlapping parts are
harmless. Fivizzano's, its 6 ground rectangles plus 100 m (177.90 km²; the third, its tiles north of
y 4000, split in four on HTTP 400: 9 `/map` calls), then 52 multipolygon relations whole, is 195,450
nodes, 13,346 ways and 233 relations, 3,335,726 B, in about 22 s (2026-11-04); over its four
rectangles alone it was 170,947 nodes and 2,906,965 B. Fosdinovo's, its 3 ground rectangles plus 100
m (79.45 km²; the first, its tiles south of y 2000, split in four: 6 `/map` calls), then 25
multipolygon relations whole, is 115,713 nodes, 7,745 ways and 124 relations, 2,029,430 B, in 20.5 s
(2026-11-07). Aulla's, its 4 ground rectangles plus 100 m (170.15 km²; the second, its tiles north
of y 4000, split on HTTP 400: 10 `/map` calls), then its multipolygon relations whole, is 257,285
nodes, 24,576 ways and 603 relations, 4,782,564 B (60.1 MB of XML; 2026-11-16). Sarzana's, its 4
ground rectangles plus 100 m (162.75 km²; the second, its own tiles north of y −8000, split in four
on HTTP 400 and each quarter in four again, the third, the strip south of Fosdinovo's and lucido's
tiles, in four: 22 `/map` calls), then its 193 multipolygon relations whole, is 497,392 nodes,
57,317 ways and 945 relations, 9,478,450 B (118,428,904 B of XML; 2026-11-21). The Cisa's, its
rectangle plus 100 m and its multipolygon relations whole, is 219,857 nodes, 13,444 ways and 532
relations, 3,877,781 B (49,506,843 B of XML; 43.1 s, 2026-12-10). `pnpm fetch-rt
<part>` adds the cells the part's tiles need to a file a tile (`rt/dtm/<i>_<j>.bin`), keeping every
cell another part's fetch wrote, and its land cover to `rt/ucs/<part>.json.gz`. A part that grows
the region's box grows the cells the earlier parts' tiles need too: Fivizzano's added 21.8 km² to
lucido's (its tiles cut to the box reach past its rectangle), so lucido's manifest took 19 LiDAR
tiles and a surface-model element more, `pnpm fetch-rt lucido` ran again and wrote those cells alone
(69 s, 1.77 GB), and then `pnpm fetch-rt fivizzano` wrote its 49 tiles of its own and added nothing
to the 7 it shares with lucido (232 s and 3.51 GB with its downloads; [section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)). Fosdinovo's added 7.77 km² to
Fivizzano's, the strip x −6000…−5300 of its 6 tiles i −3, and none to lucido's, whose tiles i −2
Fivizzano's box had already made whole: so `rt-index fivizzano` and `pick-lidar fivizzano` ran
again, its manifest took 11 LiDAR tiles more, `pnpm fetch-rt fivizzano` wrote those cells alone (235
s, 2.38 GB, its land cover gaining 300 polygons there), and then `pnpm fetch-rt fosdinovo` wrote its
23 tiles of its own and added nothing to −3_1, Fivizzano's (115 s and 2.02 GB). Aulla's added the
strip x −12000…−11500 to Fosdinovo's 6 tiles i −6, and none to Fivizzano's column i −3, which
Fosdinovo's box had made whole: so `rt-index fosdinovo` and `pick-lidar fosdinovo` ran again, its
manifest took 7 LiDAR tiles and the surface model's element 248081 more, `pnpm fetch-rt fosdinovo`
wrote those cells alone (its land cover gaining 30 polygons there), and then `pnpm fetch-rt aulla`
wrote its 51 tiles of its own (2026-11-16). Sarzana's grew the box 1,000 m west and 2,400 m south
and added the strip y −8000…−6100 to lucido's and Fosdinovo's tiles of row −4 and x −23100…−22100 to
Aulla's of column −12: so `rt-index` and `pick-lidar` ran again for the three, whose manifests took
16, 9 and 2 LiDAR tiles more, `fetch-lig fosdinovo` wrote its 10 crops more, and `pnpm fetch-rt` for
each wrote those cells alone (lucido's 306 s and 2.66 GB, its land cover gaining 359 polygons;
Fosdinovo's 112 s and 3.40 GB; Aulla's 190 s and 4.27 GB), leaving every file it added no cell to as
it was; then `pnpm fetch-rt sarzana` wrote its 37 tiles of its own (118 s, 7.62 GB at its peak;
2026-11-21: Liguria's DTM filled 85.06 km² of their cells, the 10 m DTM 93 m² and the sea step 4.75
km², the gulf's corner beyond the play area). Bagnone's grew the box 13,000 m north and added the
strip y 13000…14000 to Aulla's tiles of row 6 (i −12…−8) and Fivizzano's (i −2…5): so `rt-index` and
`pick-lidar` ran again for the two, whose manifests took 2 and 9 LiDAR tiles and 1 and 3
surface-model elements more, and `pnpm fetch-rt` for each wrote those cells alone (their land cover
gaining 292 and 140 polygons); then `pnpm fetch-osm bagnone` (183,298 nodes, 12,497 ways and 658
relations, 55 s) and `pnpm fetch-rt bagnone` wrote its 35 tiles of its own (1,695 land-cover
polygons, 17.6 minutes; 2026-12-08). Comano's grew no box and added no cell to an earlier part's
tiles, so its own fetches were all: `pnpm fetch-osm comano` (118,104 nodes, 7,353 ways and 462
relations, 26.5 MB of XML, 2,153,329 B gzipped, 33 s) and `pnpm fetch-rt comano`, which wrote its
35 tiles (1,118 land-cover polygons, 4 min 26 s) and wrote them again after the surface model's
rule for the ground past a 10 m DTM (159 s, 8.4 GB resident at its peak; 2026-12-08 and
2026-12-09). Pontremoli's grew the box 1,600 m west and added the strip x −24100…−23100 to Aulla's
and Sarzana's tiles of column −12: so `rt-index` and `pick-lidar` ran again for the two, whose
manifests took no tile more, `pnpm fetch-lig` wrote their Liguria crops again (27.5 and 36.8 s) and
`pnpm fetch-rt` for each wrote those cells alone (6 tiles each, 180.7 s and 4.98 GB, 137.7 s and
4.57 GB; Liguria's DTM filled 8.76 and 7.17 km², the sea step 2.29 km² of Sarzana's); then
`pnpm fetch-osm pontremoli` (253,180 nodes, 22,842 ways and 671 relations, 4,861,385 B gzipped),
`pnpm fetch-lig pontremoli` (16.7 s) and `pnpm fetch-rt pontremoli`, which wrote its 56 tiles, 38
of them gaining cells (3,768 land-cover polygons, 240.5 s, 6.55 GB resident at its peak;
2026-12-09). The build names a tile whose file lacks a cell the box needs,
so a fetch left out fails it. The part tools above work on those cells: `rt-index` asks over the box
round them, `pick-lidar` replays the mosaic on them after the cells held and the earlier parts'
tiles, and `coverage` reads the chain's sources from the part's tiles' files. The build works a tile
at a time since issue #7 ([Pipeline](#pipeline)). Regione Liguria's inputs are a part's already
(`data/raw/lig/<part>/`, `fetch-lig <part>`), its DTM cropped a tile at a time round the cells the
part's tiles need in the region's box (`dtmTiles`, issue #20). Round the crop of the part's
rectangles, as before, the crops held those cells only where the rectangles reach within the crop's
margin of the tiles' outer edges or the region's bounds stop there: for the Sarzana test region's
rectangle as a part beside lucido, 47,467 of those 2 m cells, in the `HALO` bands past its tiles'
north and east edges, lay beyond every crop, and Sarzana's box, grown south of Fosdinovo's
rectangle, left its row −4's squares south of y −6100 to Emilia-Romagna's junk ([section
1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).

A part's new inputs are pinned like any other: after `pnpm fetch-osm <part>`, `pnpm fetch-rt <part>`
(and that of every part whose tiles the grown box reaches) and `pnpm map`, `pnpm pin-raw` uploads
them and the lock goes into the part's PR ([Pinned inputs and CI](#pinned-inputs-and-ci)).

### What growing a region changes

A part grows the built terrain's box, and a box grown west or south of the region's anchor moves
the grid's first node: what the build and the game measure from the anchor keeps its bits, and
what is fitted over the whole box, or cut at the box's edge, does not. Each part was measured so in
two pairs of builds, what its code alone changed and what its presence changes in the earlier
parts' rectangles, and the 3x test region shows a box grown beside lucido before a part plays.

#### Fivizzano (issue #17)

Fivizzano's code and presence moved lucido's map by these. When Fivizzano joined lucido
(issue #17), `pnpm map-diff` compared three builds of 2026-11-04: main's lucido (at ca52d42), lucido
alone at #17's code (Lunigiana's parts cut to lucido, so it reads lucido's extract alone, where the
`lunigiana-lucido` test region also reads Fivizzano's and names 6 more roads from it: [Test
regions](#test-regions)) and Lunigiana grown. The first pair shows what the code alone changed on
lucido, each a fix the new part needed and made for every part; the second what Fivizzano's
presence changes in lucido's rectangle.

The code alone (main's lucido against lucido alone):

- **Parked spots**: a spot is kept by the hash of its own place (`KERB_SHARE`, [section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts)), not cut from a count of the whole
  map's candidates: 702 of the 808 spots moved, once (807 are left), so that a later part moves none
  but along its seams.
- **The Aulella's calibration**: the 161 km² from beyond lucido (`AULELLA_OFF_MAP`) are gone, as
  Lunigiana's box holds the Aulella's catchment but the Rosaro's heads; those come in on Lunigiana's
  grid's edge (`OFF_MAP`), which lucido's grid does not share, so its Aulella carries its own D8
  area alone
  ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **Culverts and road tunnels**: the culverts under CTR rail bridges stay open streams (the Canale
  della Selva's and stream 810591045's: 2 water pieces more), the bridge over the Canale della Selva
  grows from 22.0 to 25.8 m, and the road tunnels' mouths open at their approaches' level: 91
  heightmap nodes move, up to 6.9 m and 1.77 m RMS over them, with 11 walk, 19 shore and 7 drive
  walls added and 18, 22 and 7 gone, 2 land-cover cells by the Canale della Selva's channel and 4
  buildings' height or floor and 2 roads' z by 0.1 m.
- **Lanes**: 35 of the Carabinieri car's lanes and 3 of the Panda's change (`bakeLanes`).
- **Districts**: Fivizzano's 7 landmark discs are listed, as the landmarks are not cut to the play
  area.
- **Bells**: each tower's hour-strike lag (up to 6 s, `TOWER_LAG`) is hashed from its building's id
  (`Bell.seed` in `src/audio/places.ts`), not from its place in `derived.bells`: all 27 of lucido's
  towers change their lag once, by 0.04–4.69 s (Monzone's, at (−32, −59), from 0.01 to 4.70 s), so
  that a later part, which lists them in another order, changes none.

Fivizzano's presence (lucido alone against Lunigiana), in lucido's rectangle:

- **The place** (`placeFrom`, fitted over every node the listed tiles hold): the floor goes from
  230.3 to 213.6 m and the downslope from 2.127 to 2.982 rad, and the weather with them
  ([weather.md](weather.md)).
- **The terrain**: 9,422 of lucido's 4,879,451 nodes move, up to 12.3 m and 0.85 m RMS over them,
  all in x −2864…4900, y 0…3900: 5,242 within 300 m of the seams; along the rail, whose whole line
  is fitted again (up to 1.9 m); along the roads the seams no longer cut (up to 4.7 m); and a bank
  by the Aulella the SR445 claims (12.3 m at (416, 3072)). 42 land-cover cells by the north seam
  change (y 3078…3898). That bank was the SR445's chain cored at its widest piece's width, which
  #18's review ended ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)):
  measured since against `lunigiana-lucido`, which reads Fivizzano's extract too, so only roughly,
  Fivizzano's presence moves 3,745 of lucido's nodes, up to 6.5 m at (−1524, 3724) and 0.65 m RMS,
  in x −2864…4900, y 0…3900, 1,928 of them within 300 m of the seams and the other 1,817, up to
  1.5 m, along Monzone's rail line and the roads at its crossings, all fitted again (2026-11-07).
- **Walls**: the walk and drive broad phases' corner moves 2,400 m west with the box (x −2900 to
  −5300, `walls.lattice`), so 928 walk and 1,042 drive segments both maps hold come in another
  order, and walls change along the seams, where the outline walls go.
- **Lines and buildings across the old edges**: the roads, water and rail the seams cut are whole (8
  of lucido's road pieces and 3 water pieces, the Torrente Rondonaia's and two of the Aulella's,
  join their parts past them), the Aulella's river polygon by the Tassonaro too, and 108 water
  pieces change, most of them their catchments, as what drains across the old edges counts. 5 of
  lucido's buildings go (OSM's 700764389 and 4 CTR units across its west edge, which the box no
  longer clips: kept whole or dropped by their centre) and 73 change their floor or height
  (700768027's floor 258.2 → 256.2 m).
- **Parked spots and lanes**: 20 of lucido's spots go and 22 come, all within 341 m of the seams,
  and 17 more keep their place with another rest or truck flag; the truck's lanes follow the graph's
  loops through Fivizzano's roads.
- **Trees**: 556 more stand in the 1 m strip along lucido's old box edges, which the scatter kept
  clear, and 16 of lucido's go or move, 13 of them within 10 m of those edges.
- **Tiles**: 12 of lucido's 30 change their `zmin` or `zmax`, those along its sides and north edge
  whose land past its rectangle the box now holds.
- **Owls, ambience and bells**: the owls' 500 m squares and the 32 m ambience blocks count from
  the anchor, so 212 of lucido's 216 owls keep their spot and every block its cells and shares (the
  box grew 2,400 m west, 75 blocks, so counted from its corner they would have lined up too, but
  not for a part that grows it by other than a multiple of 32 m); all 226 of its farm dogs keep
  their spot. Lucido's 27 towers take new places in `derived.bells` (Equi Terme's from 0 to 3), as
  the build lists the bells in the whole map's building order, but each keeps its hour-strike lag,
  hashed from its building's id ([audio.md](audio.md)).
- **The terrain's colours**: the ground's colour patches and stripes count from the anchor (`shade`
  in `src/render/terrain.ts`), so lucido's ground keeps its look: none of the 89,600 terrain faces
  within about 400 m of Monzone station changes colour against main's lucido, whose box corner is
  the anchor too, where counting from Lunigiana's box corner would recolour 30,145 (34%).
- **The railway**: the line runs on to Pieve San Lorenzo and Rometta, with 5 stations, 7 crossing
  boxes and 9 platforms (3, 5 and 5 on lucido alone) ([section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)).

The fixes to Fivizzano's own inputs that followed (its extract over its tiles' ground, the DBT's
larger copies, the Rosaro's measured heads) move nothing in lucido's rectangle (`pnpm map-diff` from
the build before them, 2026-11-04). Past it, 7 OSM buildings by the Carpinelli road go, with the
walls round them, and 2 DBT units there come whole, Minucciano's copies in place of Giuncugnano's
cut ones; 2 farms go; 13,446 trees go and 190 come beyond the play area, where the new extract
brings roads, buildings and water; 24 land-cover areas come and 2 go (residential 2, cemeteries 3,
quarries 3, rock 2, car parks 6, forest 4 and others), all beyond the play area but the paving by
those buildings, drawn larger (929 → 1,137 m²); 19,234 land-cover cells change (and the 75 of the
coarse grid's 75,250 nodes that sample them), 13 of them in the play area by those buildings, in x
7250…7278, y 3966…4094: 10 the larger paving takes and 3 within 3 m of the buildings that go,
which lose their paving; the Rosaro from its entry and the Aulella below its mouth carry 11.5 km²
less; and 8 heightmap nodes beyond the play area move up to 0.9 m, under a pond at (5390, −3000)
carved to its level, where the new extract brings OSM's (way 1179811014, 201 m²) and the land
cover's water body there (211 m²) gives way to it, and the place's downslope, fitted over every
node, with them (by 2.8 × 10⁻¹¹ rad).

#### Fosdinovo (issue #18)

Fosdinovo's code and presence moved the map of lucido and Fivizzano's part by these. `pnpm
map-diff` compared three builds of 2026-11-07: main's Lunigiana (at 8f9baa5), Lunigiana at #18's
code without Fosdinovo's part (`PARTS` less it, on the same `data/raw`) and Lunigiana grown. The
code alone was measured on #18's code before its review, whose fixes moved the map again (each
against the build before it, below); the presence again on its final code, Lunigiana without
Fosdinovo's part built with `region.ts` edited in memory by a module hook. The
part grows the box 6,200 m west, a length no multiple of the walls' 16 m cells nor of the render's
128 m chunks, and makes two of the earlier parts' edges seams: lucido's west side north of
Carrara's cut and Fivizzano's south side west of lucido. Fivizzano's west side, x −5300 north of
y 3900, stays an edge of the play area, now inside the box.

The code alone (main against Lunigiana without Fosdinovo's part):

- **Walls**: the arch corridors are carved 0.25 m wider through a footprint, and a footprint a
  corridor reaches by less than a cell is carved too ([section
  10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)): 1,246 walls of each kind, walk and
  drive, come and 1,341 go, in x −5052…9863. The guard rails' rule moves no wall there: no rail
  but Tendola's, in Fosdinovo's part, meets a drivable road's middle.
- **Lanes and traffic**: 17 of the Panda's lanes, 19 of the Ape's and 22 of the Carabinieri car's
  change, most of them in Gragnola's borgo (x −1810…−1540, y 3310…3580), where those walls moved,
  and one traffic edge comes, at (9400–9410, 5331–5352).
- **Catchments**: the water beyond the play area is burned and the entries keep their ground
  ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)): 67 of the
  2,079 water pieces change, 589 values in all, most by what comes in at the edges: the Fosso della
  Ruota, coming in at x 6700, carries its 2.72 km² from beyond from its first sample (0 before),
  the Fosso di Mandria 0.19 and the Canale della Scolosa 0.17; the rest move by 0.11 km² at most.
- **Districts**: Fosdinovo's 4 landmark discs are listed, as the landmarks are not cut to the play
  area.
- **Fosdinovo's sheets, read without its part**: they lie in `data/raw/rt/ctr` with the others, and
  the build reads every sheet there whatever the parts (`ctrRecords` in `ctr.ts`), so their road
  surfaces add 115 paved areas beyond the play area west of lucido (x −5300…−3592, y −6100…2794),
  with 796 of the land-cover cells there and 3 of the coarse grid's nodes, and 24 trees come and 66
  go there.

Fosdinovo's presence (Lunigiana without Fosdinovo's part against Lunigiana), in lucido's and
Fivizzano's rectangles:

- **The place** (`placeFrom`, fitted over every node the listed tiles hold): the floor goes from
  213.6 to 162.3 m, the lowest listed node now 18.1 m on the Magra plain by Sarzana, and the
  downslope from 2.982 to 2.918 rad, and the weather with them ([weather.md](weather.md));
  `REFERENCE_PLACE` follows, 162 m and 2.92 rad.
- **The terrain**: 869 of lucido's 4,879,451 nodes move, up to 13.3 m and 1.09 m RMS over them,
  all in x −2900…−2368, y −4868…3652: 471 within 300 m of its west edge, where the roads and
  streams the edge cut run on (145 on the edge itself, the 13.3 m at (−2900, −3212) among them),
  and the other 398, up to 2.5 m (0.68 m RMS), along Via San Rocco (498819412, 700763279,
  542549806, 80377931) and via Botteghino (719407874, 542549804, 498819410) by Viano, whose
  junctions are fitted again now that 719407875 runs whole to x −3277 (Via San Rocco's from 498.1
  to 500.4 m, via Botteghino's from 389.4 to 390.6 m). Nothing moves on the Strada comunale per
  Campo Cecina: on #18's code before its review 6,746 nodes moved, 0.86 m RMS, out to x −588, 3,479
  of them along that road, as Fosdinovo's 8.4 m 519669896 joined onto its chain widened its core
  ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).
  67 of Fivizzano's nodes move, up to 2.3 m at (−3288, 3900): 26 on its seam y 3900 west of
  lucido (x −5260…−3288), the other 41 within 32 m north of it (y 3904…3932); and 3 land-cover
  cells change, at lucido's west edge.
- **Walls**: the walk and drive broad phases' corner moves 6,200 m west with the box (x −5300 to
  −11500, the drive walls' from (−5301.4, −6101.2) to (−11503.5, −6102), `walls.lattice`), half a
  16 m cell past whole cells, so 2,065 walk, 2,276 shore and 5,195 drive segments both maps hold
  come in another order (2,529, 2,276 and 5,212 before the review), and walls change along the old
  edges, where the outline walls go.
- **Lines and buildings across the old edges**: 31 of lucido's road pieces become 22, whole across
  its west edge (the SP10 di Tenerano, 260987317, and Via Provinciale by Campiglione, 175092604,
  among them), its 19 water pieces there 13, and Fivizzano's 10 across y 3900 west of lucido 5. 18
  of lucido's buildings by Viano (x −2450…−2369; 21 before the review) change their floor or
  height where the ground moved (the Centro Sportivo Italiano di Viano's height 6 → 5.8 m), and on
  Fivizzano's west edge, which the box no
  longer clips, 3 CTR units come whole and OSM's 700763582 goes, kept or dropped by the centre of
  the whole. 66 areas along that edge give way to 43 the new box clips, the one forest whose box
  spans the bounds (area 879) runs on into Fosdinovo's part (113 rings, 92 before), and the 2 river
  polygons keep their rings but take new `waters` indices. 19 water pieces of the two parts change
  their catchments, most by what now drains in from beyond: the Aulella leaves with 199.4 km²
  (199.0), the Canale di Moncigoli's head west of x −5300 in the box, and the Torrente Arcinasso and
  the Fosso della Cavana move by 0.05 km² at most.
- **Districts**: two of lucido's discs change, as the buildings each place node takes change by
  the old edge: La Traggiara's r from 320 to 250 m, Vezzanello's from 200 to 210 m.
- **Parked spots and lanes**: 15 of lucido's spots go and 15 come, all along Via Provinciale
  (175092604) by Campiglione, x −2387…−2273: its candidates, every 3 m from the way's start, moved
  when the edge stopped cutting it. 7 more keep their place with another rest, where the ground
  moved, all on Via San Rocco by Viano (x −2487…−2388; 15 before the review, by Viano and on the
  Campo Cecina road). The 7 traffic edges at the old cut ends
  go, and the truck's lane changes on 394 of the old traffic edges, all in x −2887…−1164, y
  −60…1307, as the graph's loops run on through Fosdinovo's roads.
- **Trees**: 198 more stand within 1.5 m of x −5300, the box's old west edge, in the 1 m strip
  inside it the scatter kept clear, and none of lucido's or Fivizzano's go or move.
- **Tiles**: 8 of the 79 change their `zmin` (and −3_1 its `zmax`, by 0.1 m): −2_−2 and −2_0, whose
  lowest nodes now lie in their strip x −4000…−2900, which Fosdinovo's water and roads carve, and
  Fivizzano's column i −3 (−3_1 to −3_6), whose lowest nodes now lie past x −5300, the box's old
  edge (−3_2's from 105.3 to 101.0 m).
- **The coarse grid and the chunks**: the coarse grid starts at x −11520, not −5312, with 347
  columns, not 250; the render's terrain chunks count from the box's west edge less the 192 m apron,
  so every chunk's square moves 56 m (6,200 m is 48 chunks of 128 m and 56 m), while the ground's
  colour patches count from the anchor and keep their look (`terrain.test.ts` finds its wooded
  chunk by its cells, not its middle).
- **Bells**: all 84 towers keep their bell, and Fosdinovo's part adds 25.
- **The railway**: no rail runs in Fosdinovo's part, so the line keeps its pieces, stations and
  crossings, but Rometta's terminal, on the box's edge without the part, now has its box's terrain
  past it, and runs on along OSM's track there ([section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)): a run-out writes the ground beyond the
  play area along the track OSM maps on past a terminal, so a part that leaves a terminal on an
  inner edge carves its rail bed there. Rometta's moved 1,055 of Lunigiana's nodes when it came in
  (`pnpm map-diff` against the build before it), all beyond the outline in x −6000…−5304,
  y 4260…4632, each within 12.2 m of the stored run-out, up to 8.5 m (a gully 20–40 m past the
  terminal, now under its bank) and 1.047 m RMS over them, and 6 of the coarse grid's nodes; no
  node in play moved, and Cesena and the L did not change.

On the other maps the code alone moves less. On the L test region (main's against #18's): road
1002673816's cut at its notch's side, which no longer repeats a vertex (its cap 0.77 m on), 6
heightmap nodes by 0.1 m beside it (x −8…8, y 1904…1924), the walls, 13 water pieces' catchments by
0.01 km², the lanes, Fosdinovo's 4 landmark discs and the 2 street names Fosdinovo's extract gave
it, which the review's address rule took away again ([Test regions](#test-regions)). On Cesena:
the walls round its arch corridors (2,085 come and 2,208 go), the lanes, and the Cesuola's
1.74 km² that now drain to the Savio ([section
6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).

The review's fixes are code changes of their own, made for every part, each measured against the
build before it (`pnpm map-diff`, 2026-11-07):

- **Each road piece cored at its own width** ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts))
  moves far more than Fosdinovo's seam: 209,141 of Lunigiana's 26,392,176 heightmap nodes, up to
  34.8 m and 0.868 m RMS over them (147,178 by 0.5 m or less, 36,462 by up to 1 m, 19,886 to 2 m,
  4,952 to 5 m, 575 to 10 m and 88 more), almost all banks beside roads that a wider piece
  elsewhere on the chain had cored or filled. 203,888 of them come nearer the uncarved LiDAR, the
  bank over the SP59 at (52, −292) by 15.2 m among them, but not all: 30 nodes, all between a road
  and a water, end more than 5 m farther from it, as the second carve lowers every node no core
  owns and a narrower core leaves a water's trench room (the SP52's shoulder at (9628, 5660),
  −34.8 m, the worst: [Known data limitations](#known-data-limitations)). Every profiled road
  keeps its line and z; 104 paths and 16 steps change z, by up to 2.8 and 1.7 m, as they follow the
  ground; 2,280 buildings change their floor or height, 1,191 parked spots their rest, 339 lamps
  and 166 water pieces their floor; 18,804 walk and 17,056 drive walls come and 20,325 and 17,870
  go; 820 of the coarse grid's nodes move; Pieve San Lorenzo's platform loses 0.4 m at its west
  end; the ground under the decks loses 67 of its lowered nodes; and the bores' wall triangles
  follow the ground by their mouths. Cesena's terrain moves at 671 nodes, up to 3.8 m, the L's at
  14,293, up to 13.2 m. The build takes 124.8 s, against 124.4 s, and the grid stage ends at
  2,176 MB, against 2,174 MB. The `profiles.test.ts` checks fail with every piece cored at its
  chain's widest.
- **The rail's run-outs** (section 9): Rometta's 1,055 nodes beyond the outline (above) and the
  line's run-outs; on Cesena and the L, whose terminals lie on their boxes' edges, no difference.
- **The graph, the lanes and the residents in packed sections** ([The global
  file](#the-global-file)): no difference on any map, the global files 1.25 MB on Lunigiana, from
  2.21 MB, and 0.40 MB on Cesena, from 0.62 MB.
- **One copy of a building two sources map** ([section 3](#3-features-featurests)): 53 buildings
  go, with 358 walk and 358 drive walls, and 6 trees grow in their place: on lucido 11 of OSM, on
  Fivizzano's part 15 of OSM and 3 of the DBT, on Fosdinovo's 19 of OSM, 2 of the NC5 and 3 ruin
  rings, with 9 farms and 12 parked spots; 3 district discs in Fivizzano's part shrink with them
  (Pò's r from 120 to 110 m, Posara's from 320 to 310, Pratolungo's from 300 to 270). The L and
  lucido alone lose the same 11 OSM buildings, and Cesena, which has no survey, nothing; the
  build's features stage takes as long as before (8.5 s into Lunigiana's build).
- **No `building=no` or `building=roof`**: 4 buildings go (the restaurant compound by Canepari, a
  pool's pergola there and two canopies in Fivizzano's part, 622849759 and 622851417), with 31 walk
  and 31 drive walls, 2 lamps on their walls and 4 land-cover cells; 11 trees grow in the
  restaurant's grounds, and the Carabinieri car's lane past 622851417 moves from 0.25 to 0.5 m off
  the centreline. Cesena loses its 2 roofs and 108 walls of each kind; the L, lucido alone and the
  3x nothing.
- **The Torrente Pesciola a wooded torrent**: its 21 ways go from 4 to 6 m wide, their bed from 3
  to 4 m and their depth from 1 to 1.5 m, and 24 tributaries' floors move at their mouths; 5,138
  terrain nodes are carved anew along it (x −6604…−5408, y −1828…1376), up to 6.7 m and 0.66 m RMS,
  with 613 land-cover cells, 4 roads' z by up to 0.8 m where they cross it, and 191 trees off its
  banks (7 more stand); the 3x, whose terrain holds the Pesciola beyond its play area, loses 183
  trees, and Cesena, the L and lucido alone nothing.
- **An address names only the road it stands by** ([section 3](#3-features-featurests)): only
  roads differ. On Lunigiana 693993316 and 698929404 lose their names; on the L 6 ways (12 pieces)
  and on lucido alone 14 (22 pieces) lose the names voted from beyond their edges; on Cesena 18
  ways change: 5 lose names voted from 61–286 m off (Via Gianni Rodari, Vicolo Cerchia, Via
  Falconara, Via Emilia Ponente, and Via Emilia Levante on 1027495734), 695751893 takes Via San
  Cristoforo, and 12 contested ways go to the street with more votes for them (587877842 to Via del
  Mare's 26, not Via Puglie's 2).

#### Aulla (issue #19)

Aulla's code and presence moved the earlier parts' map by these. `pnpm map-diff` compared main's
builds (at 4803788, the coast's #130 merged in) with #19's final ones (2026-11-18): Lunigiana
a070f6e1eeb1cf08 → 2553b5eb503319bd, Cesena 7949b292ff6b50a6 → 1fae65b26617c8f7, the L
14225b3536fb61db → 3603bf102f978740 and the coast 2a653db1f28d317e → 0411548a5564f136. Unlike
#17's and #18's, the pair was not split into a build of the code alone and one of the part's
presence: the code alone shows on Cesena, the L and the coast, which the part does not reach, and
each fix was measured against the build before it as it came (sections 3–12 give their figures).
The part grows the box 10,600 m west, to x −22100, and makes two of the earlier parts' edges
seams: Fivizzano's west side, x −5300 north of y 3900, and Fosdinovo's north side, y 3900 for
x −11500…−5300. The box's notch north-west of Fosdinovo's part is Aulla's now, and a new one, 30
tiles west of Fosdinovo's and south of Aulla's, joins the 15 east of lucido.

The code alone (Cesena, the L and the coast):

- **Cesena**: 3,497 of 1,002,001 heightmap nodes move, up to 5.5 m and 0.765 m RMS over them (the
  paths' decks and their approaches, the bounds across a carriageway and at a deck's ends, the
  twin rule beside the station), with 6 land-cover cells; 681 walk and 1,979 drive walls come and
  1,008 and 1,823 go; 167 roads, 8 buildings, a water piece and 20 rail pieces change; a platform
  and its 33 lamps move; 2 parked spots move, a traffic edge goes and the lanes follow.
- **The L**: 2,956 of 1,172,176 nodes, up to 9.2 m and 0.531 m RMS; 22 roads, 28 buildings and 86
  water pieces change, 37 rail pieces change and 10 are cut anew (the rail's bridges of two pieces
  as one deck and its corners rounded); 2 platforms, 9 parked spots and 12 lamps move; and Aulla's 5
  landmark discs are listed, as the landmarks are not cut to the play area.
- **The coast**: 2,074 of 1,502,501 nodes, up to 5.8 m and 1.406 m RMS; 34 roads, 2 buildings and
  6 water pieces change, and the walls with them.

On Lunigiana, code and presence together:

- **The place**: the floor goes from 162.3 to 98.4 m and the downslope from 2.918 to −3.130 rad
  ([weather.md](weather.md#the-maps-place)); `REFERENCE_PLACE` follows, 98 m and −3.13 rad.
- **The grid and the tiles**: the heightmap starts at x −22100, not −11500, with 8,176 columns, not
  5,526, and the coarse grid at x −22144 with 513 columns, not 347; 153 tiles are listed, where 102
  were. Inside the old play area 12,670 of its 19.3 million nodes move, up to 10.6 m and 0.61 m RMS
  over them: the paths' approaches, the rail's twin rule and rounded corners, the clearance across a
  deck's width, the A15's twin decks and the water's fixes, each measured where it is described.
- **Walls**: the walk and drive broad phases' corner moves 10,600 m west with the box (the drive
  walls' by 10,596.5 m), so 520 walk, 2,386 shore and 2,305 drive segments both maps hold come in
  another order, and walls change along the old edges, where the outline walls go.
- **The railway**: the line runs on from Rometta's terminal, in play now, to its terminus at Aulla
  Lunigiana (25,880.1 m, from 16,854.7), and the Pontremolese's two lines come in (3 lines, from 1;
  9 stations, 13 level-crossing boxes and 17 platforms, from 5, 7 and 9); Rometta's run-out goes
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)). The rail's own fixes moved, on
  the old map, 1,246 terrain nodes by up to 7 m in x −14212…5024 (Pieve San Lorenzo's yard by
  `OWN`, and the Pontremolese north of Aulla) and the stations' POIs 1541502577 and 13949044084
  about 4.4 m back to OSM, and 63 platform lamps came and 5 went; the next round's rail fixes (the
  bridges of two pieces as one deck, the arcs at OSM's corners) moved 3,439 nodes, up to 3.6 m,
  Monzone's bridges rising 0.9–1.1 m.
- **Districts**: the town rule grows Fivizzano's disc from 400 to 470 m, which takes 39 buildings
  by the nearest rim and 6 inside Certardola-Motta's disc; Aulla's disc, 1030 m, renames 643
  buildings and 126 parked spots from the neighbouring villages' rims, and across both towns 130
  parked spots change name ([section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **Water**: the weirs' and the dam's crests left out raise 496 nodes by up to 6.4 m in x
  −12240…60, the stream that stepped back up over a dropped sample lowers 13,403 vertices on 3,276
  pieces (by at most 1.3 m), and the Aulella's last way, cut at x −5300 before, runs on to the Magra
  (172808472's 30 vertices to 372); the Rosaro's, the Aulella's and the Bardine's catchments grow
  with the box ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **Roads and buildings across the old edges**: 204 roads change, those the old edges cut running
  on whole (the SS63 23487818 from 7 vertices to 12) and others' z where the ground moved, and 132
  buildings change their floor or height; 10 go. A drivable deck clips 11 footprints over its whole
  width ([section 10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)), and the parapets,
  cut to their decks' rise, go from 766 walls to 5,402, most of them on Aulla's decks.
- **The truck network** joins north of the SR445's bridge 552592647, a change of the code alone.

#### Sarzana (issue #20)

Sarzana's code and presence moved the earlier parts' map by these. The part grows the box 1,000 m
west, to x −23100, and 2,400 m south, to y −8500, and makes two of the earlier parts' edges seams:
Fosdinovo's west side, x −11500 for y −6100…3900, and Aulla's south side, y 3900 for
x −21568.6…−11500, where Aulla's mask takes Bolano's land north of y 3900 in. The box's notch west
of Fosdinovo's part is Sarzana's now, and the one east of lucido runs on west along the box's new
south row, 26 tiles in all ([section 2](#2-projection-and-play-area-geometryts-play-areats)).

The rules the part brought apply to every map, each described where it acts:

- **Liguria's DTM crops** are taken round the cells a part's tiles need in the region's box, not
  round its rectangles' crop, and a fetch leaves a terrain tile it adds no cell to as it is
  ([section 1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts), [Pinned inputs and
  CI](#pinned-inputs-and-ci)).
- **The NC5's rings** are read in GeoJSON order, the first the outline, so a hole touching its
  outline at a vertex stays a hole (Trebiano's castle; [section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).
- **A road that only ends on the rail** keeps ending on it through the conflation (the driveway
  1455968336 at Santo Stefano di Magra; [section 4](#4-the-rail-on-the-ctr)).
- **OSM's castles and forts** stay where a survey maps the ground, the user's choice (the Fortezza
  di Sarzanello and Aulla's Fortezza della Brunella come in; [section
  3](#3-features-featurests)).
- **Untagged water its namesake runs through** is that river's polygon (the lower Calcandola;
  [section 3](#3-features-featurests)).
- **Districts**: a town's neighbourhoods, suburbs and quarters take discs as villages, a village's
  disc reaches 600 m, not 400, and sheds count neither way in the settled share, the user's
  choices ([section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The wind** counts from the sea, not from the map's floor, which Sarzana's plain took from
  98.4 m to 18.5 m, the user's choice ([weather.md](weather.md#wind)).
- **The rounds of fixes** after the part's first build, each measured where its section describes
  it: the lookups counted from the region's anchor, the place fitted again, and followers walking
  in single file on bridges and in tunnels in the sim; a river polygon's water read on its
  waterways inside it, a deck's clearance over water ending under it, and a culvert's bed falling
  through to the rail's clamp ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts), [section
  8](#8-water-under-decks-waterts)); the profiles' held bounds, the exit caps and the houses' walls
  over a bore ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  [section 10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)); the lines run where OSM's
  train routes run, the platforms OSM draws as lines and the twin tracks' formation on one level
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)); and the paths and steps at
  grade fitted from their clearance under a deck or over a bore and laid on the terrain as the
  game draws it (the path pass, [section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)).

`pnpm map-diff` compared main's builds (at bc5d4dab, format version 6) with #20's final ones
(2026-11-21, version 7): Lunigiana 2553b5eb503319bd → 25250ec895fe3e1f, Cesena 8261f9e4f88c1939 →
47be6034e12458cf, the L 3603bf102f978740 → e82344efe5af271a and the coast 0411548a5564f136 →
d51d8c72e4e766ec. As with #19's, the pair was not split into a build of the code alone and one of
the part's presence: the code alone shows on Cesena, the L and the coast, which the part does not
reach, and on Lunigiana what changed outside Sarzana's rectangle was split by where it lies:
inside main's play area (its outline, within 4 m), in Bolano's land north of y 3900, which Aulla's
mask takes in, or on the earlier parts' tiles south of y −6100, which the grown box builds beyond
the play area.

The code alone (Cesena, the L and the coast):

- **Cesena**: 2,401 of 1,002,001 heightmap nodes move, up to 6 m and 0.674 m RMS over them, and 14
  of the coarse grid's 4,225 heights; 280 walk and 554 drive walls come and 292 and 515 go; 268
  roads change, their z most (and the lines of the Sottopasso Cervese 22776463 and of 22898696), 2
  buildings their floor and 23 rail pieces; a platform's area is drawn anew, and 2 traffic edges
  come, with their lanes.
- **The L**: 11 of 1,172,176 nodes, up to 5.7 m and 1.741 m RMS; 42 roads, a building, 21 water
  pieces and 2 rail pieces change, 6 drive walls come and 7 go, a lamp changes and the railway's
  line is drawn anew; 7 villages' discs grow from the 400 m cap to 430–550 m, and Sarzana's 4
  landmark discs are listed, as the landmarks are not cut to the play area.
- **The coast**: 1,209 of 1,502,501 nodes, up to 5.6 m and 1.3 m RMS, and 139 land-cover cells; 103
  roads, a building and 10 water pieces change, 15 paved areas come and 19 go, 22 walk and 82 drive
  walls come and 24 and 49 go; its 8 villages' discs grow from the 400 m cap to 470–580 m, and a
  parked spot and 3 farms come.

On Lunigiana, code and presence together:

- **The place**: the floor goes from 98.4 to 18.5 m and the downslope from −3.13 to −2.911 rad
  ([weather.md](weather.md#the-maps-place)); `REFERENCE_PLACE` follows, 18.5 m and −2.91 rad.
- **The grid and the tiles**: the heightmap starts at (−23100, −8500), not (−22100, −6100), with
  8,426 columns and 5,376 rows, not 8,176 and 4,776, and the coarse grid at (−23104, −8512) with
  528 × 338 nodes, not 513 × 301; 190 tiles are listed, where 153 were, and 21 of the old ones
  change their lowest or highest node. Inside main's play area 9,897 of its 28.3 million nodes move,
  up to 9.1 m and 0.84 m RMS over them, the most along Fosdinovo's west edge, now a seam (3,228 in
  tiles −6_−3, −6_−2 and −6_−1), and in Aulla's centre (1,269 in −7_2), and 13 land-cover cells
  change; in Bolano's land 13,891 nodes move, up to 10.5 m, and 566 cells change; and the new row
  south of y −6100 builds 2,693,750 nodes of the earlier parts' tiles.
- **Walls**: the walk and drive broad phases' corner moves 1,000 m west and 2,400 m south with the
  box, so 1,721 walk, 2,860 shore and 10,375 drive segments both maps hold come in another order.
  Inside main's play area 1,683 walk, 301 shore and 2,691 drive segments come and 1,731, 225 and
  2,806 go, and beyond it, in Bolano's land and the new row, 10,930 walk and 10,672 drive come.
- **Trees**: 1,239 come and 3 go inside main's play area; 135,180 come in Bolano's land and 308,484
  on the new row.
- **Roads**: 1,269 pieces change, 60 of them across the seams and none wholly in Sarzana's
  rectangle: the z of 1,190 (of those wholly inside main's play area 725 by 0.1 m or less, 322 by
  up to 0.3 m, 102 by up to 1 m, 30 by up to 3 m and 9 by more, up to 5.8 m: the profiles' and the
  path pass's fixes above), the vertices of 76, 8 lines moved up to 9.9 m, 9 widths, up to 1.1 m,
  and 3 names (498810911 takes Via Giacomo Ricci, 1393551029 and 1421031372 lose theirs); 10 come,
  in Bolano's land and across the seams (the Strada Bolano Podenzana, 868403659, among them), and
  18 go inside main's play area, 10 of them across the seams (Via Carignano's two and Via
  Montedivalli among them).
- **Buildings**: 73 change, all inside main's play area, 5 of them across the seams: their floor
  (58, up to 2.3 m), height (39, up to 2.2 m), style (4, plaster to stone) or outline (8, up to
  4.2 m); 3 go, inside it; 202 come, 171 in Bolano's land, 30 across the seams and one inside, the
  Fortezza della Brunella (relation 9701877), which the castles' rule lets in.
- **Water**: 777 pieces change, 24 of them across the seams: the floor of 485 (up to 23.6 m, the
  water's fixes above), the area upstream of 138 (up to 2.32 km², as the catchments grow with the
  box), the surface of 84 (up to 1.2 m) and the vertices of 99; 6 go inside main's play area (the
  Torrente Servola's 4 pieces, the Canale di Capanno Sasso and 789354569) and 17 come, the
  Servola's and the Canale della Pioggia's pieces among them.
- **The railway**: 7 lines, from 3, 25 stations, from 9 (Santo Stefano di Magra, Sarzana, Vezzano
  Ligure and Arcola come in), the same 13 level-crossing boxes and 30 platforms, from 17, the 13
  new ones in Sarzana's part ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts));
  in the earlier parts 106 rail pieces change (the z of 83, up to 3.6 m, the vertices of 21, 5
  moved up to 8.2 m and one bridge flag) and a piece of 1501392816 goes.
- **Areas**: in the earlier parts' rectangles 1,564 come and 202 go, 8 and 124 of them inside
  main's play area (41 forests, 27 paved areas, 16 quarries and 11 olive groves among those that
  go), the rest beyond it, in Bolano's land and on the new row.
- **Districts**: 99 of the 102 place discs that stood at 400 m grow to 410–600 m, none moves, and 76
  come, 75 in Sarzana's part and Montebello di Cima's in Bolano's land; 1,059 of main's 40,822
  buildings take another name, 223 of them a disc main lacks (Bibola 80, the new Nave 49, Carignano
  33, Vecchietto 29, Paghezzana 16, Casa Borsi 13, Montebello di Cima 2 and Montebello di Mezzo 1,
  all but Montebello di Cima Sarzana's part's) and 836 a disc that grew (Aulla's to Masero 58,
  Malacosta's to Sanacco 40, Aulla's to Bagni 39 and Barbarasco's to Baltrina II 39 the most;
  [section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The rest**: in the earlier parts 158 parked spots come, 126 of them inside main's play area,
  and 120 go, 32 lamps come and 20 go, 161 farms come and 10 go, 879 graph nodes come and 105 go,
  775 traffic edges come and 19 go and 1,185 walk edges come and 47 go; 3 POIs come in Bolano's
  land, Montebello di Cima's place node among them.

#### Bagnone (issue #22)

Bagnone's code and presence moved the earlier parts' map by these. The part grows the box 13,000 m
north, to y 26000, for its five columns of tiles (324 tiles over the box, 220 listed), and makes
two of the earlier parts' edges seams: Aulla's north side, y 13000 for x −13500…−5300, and
Fivizzano's, y 13000 for x −5300…−4500. The box's top row is notches either side of Bagnone's part,
78 unlisted tiles ([section 2](#2-projection-and-play-area-geometryts-play-areats)).

The rules the part brought apply to every map, each described where it acts:

- **The build's memory**: the DTM holds each row's span of its tiles' cells, the catchments' flood
  is seeded from the border of the nodes outside the listed tiles alone, the walls' four blocked
  kinds share a byte a cell and the cut's tiles are held deflated, which took the build from
  3.14–3.29 GB resident to 2.61–2.64 GB ([Pipeline](#pipeline)).
- **Lakes** are kept off the notches and never under the terrain, and the heads a notch's edge cuts
  come in over it, measured again at Bagnone's grid ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **A dead end on the map's edge** ends at the vertex it stops beside, not a node a cell away
  ([section 11](#11-road-graph-graphts)).
- **The raw inputs' lock** keeps under the 1 MB a tracked file may take ([Pinned inputs and
  CI](#pinned-inputs-and-ci)).
- **The hand tables**: 11 stone-core discs, 9 landmarks, the Bagnone's, the Redivalle's and the
  Acquetta's widths and the 44 villages its tests list ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts), [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The full map** names the places the user asked for before the other hamlets and the rest by
  zoom, and two places of one name far apart are two ([architecture.md](architecture.md#hud)).

`pnpm map-diff` compared main's builds (at 58a5bba2) with #22's final ones (2026-12-08): Lunigiana
25250ec895fe3e1f → 4e96b6967cfb1b01 (two builds identical), Cesena and the coast unchanged
(47be6034e12458cf, d51d8c72e4e766ec) and the L e82344efe5af271a → 40e3e7f2a166dc39, changed only by
the 9 new landmark districts. The pair was not split into a build of the code alone and one of the
part's presence; the differences, by where they lie (the full diff has the lists):

- **Terrain**: the box's top grew to y 26000 (rows 5,376 → 8,626, the coarse grid's 338 → 541), and
  1,670 of the 45,298,176 shared nodes of 4 m differ, by 0.959 m RMS and at most 11.1 m, all in x
  −14332…−4492, y 9792…13000, the earlier parts' ground by the new seams; 5 of the 45,284,375 shared
  land-cover cells differ, at y 12958…12998. The place's floor goes from 18.5 to 23.5 m and its
  downslope from −2.911 to −2.519 rad ([weather.md](weather.md)).
- **Walls**: walk 1,508,582 → 1,786,028 and drive 1,918,420 → 2,191,450 segments, 278,939 and
  275,147 added and 1,493 and 2,117 removed, along the seams and the new edges; the order of 125 of
  1,507,089 shared walk segments, 95 of 349,437 shore and 798 of 1,916,303 drive moves, at
  y 12436…13000.
- **Trees**: 2,210,346 come and 3 go, in the strip y 12998 and north.
- **Roads**: 46 change (their lines or heights, and one width, 92506571's, from 3.8 to 3.4 m), 3
  pieces of 93721129 go and 1,080 come.
- **Buildings**: 28 change (their heights, floors or outlines, in x −17804.9…−4494.1,
  y 9820.3…24788.9) and 6,220 come.
- **Water**: 402 pieces change, the Magra's polygon by up to 422.47 km² of area at its head and the
  Aulella's by up to 3.1 (the catchments grow with the box), the Taverone's line takes 106 more
  vertices; 1 goes and 1,704 come, the Torrente Bagnone among them.
- **Areas, barriers and the rest**: 5,418 areas come and 290 go (forests +2,833 −220, paved +707 −5,
  grassland +292 −11, olive groves +259 −4, scree +234 −1), 287 barriers come (262 cliffs and 25
  walls), 767 POIs, 63 districts (and Corte's disc goes from 520 to 320 m), 1,014 parked spots come
  and 23 go, 27,596 graph nodes and 27,760 edges come and 30 of each go, 6,974 traffic edges come
  and 9 go, 26,807 walk edges and 19 go, 1,160 farms and 461 lamps come and 12 go.

#### Comano (issue #23)

Comano's code and presence moved the earlier parts' map by these. The part grows no box: the
region's bounds stay x −23100…10600 by y −8500…26000 (324 tiles), and 35 tiles come to the list,
i −2…4 in rows j 7…11, 255 in all, which leaves 69 unlisted in three notches ([section
2](#2-projection-and-play-area-geometryts-play-areats)). It makes two of the earlier parts' edges
seams: Bagnone's east side, x −4500 for y 13000…22007.1, and Fivizzano's north side, y 13000 for x
−4500…8939.6.

The rules the part brought apply to every map, each described where it acts:

- **The surface model's open ground** stops where no 10 m DTM measures, as the canopy filter cannot
  tell a wood's edge from ground there: its cells go to the next source. No earlier part's tile
  holds such ground, so their 220 files are byte for byte what they were ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).
- **The catchments**: the Taverone's and the Rosaro's `OFF_MAP` entries are gone, as their heads
  are the grid's own ground now, and the grid's new edges, y 24000 and x 10000, bring in no stream
  over 1 km² ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The terrain's seams** include a kind no part had, Emilia-Romagna's DTM 5x5 against the 10 m DTM
  and the surface model, held to 0.95 m at most ([Checks and tools](#checks-and-tools)).
- **The hand tables**: 9 stone-core discs (644 buildings turn stone), 10 landmarks, the Taverone's
  and the Rosaro's width reaches, and the 22 villages its tests list ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts), [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The Cerreto's bend**: the mask bends out round the SS63, the SP58 to Crocetta and the pass's
  buildings, the user's choice, so those roads drive whole ([section
  2](#2-projection-and-play-area-geometryts-play-areats)).
- **The bells** are seeded from their building's whole id, so no two towers strike together: 261
  bells, one per district disc (Comano's Castello and Montale silenced two by name before the build
  kept one per disc), every tower's lag moved once, by 0.01–5.61 s ([audio.md](audio.md)).

`pnpm map-diff` compared main's builds (at 135be4ba) with #23's final ones (2026-12-09): Lunigiana
4e96b6967cfb1b01 → de66651bc61d5955 (two builds identical), Cesena and the coast unchanged
(47be6034e12458cf, d51d8c72e4e766ec) and the L 40e3e7f2a166dc39 → 4e3c201c8a7b42e9, changed only by the 10
new landmark districts (as Bagnone's 9). The pair was not split into a build of the code alone and
one of the part's presence; the differences, by where they lie (the full diff has the lists):

- **Terrain**: 35 tiles come and 6 of the earlier ones change their lowest or highest node. Of the
  42,531,546 nodes of the earlier parts' play area, 3,437 move, up to 37.8 m at (−4548, 18464), in
  Bagnone's part, and 8.99 m RMS over them: 2,555 in Bagnone's part, 720 in Fivizzano's and 162 in
  Aulla's; 2,066 within 100 m of the nearer seam (x −4500 or y 13000), 521 at 100–300 m, 90 at 300
  m–1 km, 235 at 1–3.2 km and 525 farther. The farther ones are chains the seam made whole across x
  −4500, refitted along their length: Bagnone town's SP Diramazione di Bagnone, SP di Treschietto
  and SP di Vallescura move up to 2.0 m in z, and the SS665 chain by Licciana, in Aulla's part, up
  to 1.3 m. The largest moves are three forest tracks by Apella (93319989, 93319983 and 93320016),
  cut in two by x −4500 before and whole now, profiled to their class's grade over slopes of
  70–80% in the LiDAR: 93319989's descent cuts 44 m under the LiDAR at (−4544, 18446) (900.4 m
  against 944.1 m) and 93319983 fills 33.7 m over it at (−4502, 17668) ([Known data
  limitations](#known-data-limitations)). 3 land-cover cells of the earlier parts' ground differ
  (Fivizzano's 1, Bagnone's 2), all on the seams. The place's floor goes from 23.5 to 27.8 m and
  its downslope from −2.519 to −2.477 rad, and the map's top from 1894.9 to 2018.3 m
  ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 1,786,028 → 1,968,793 and drive 2,191,450 → 2,372,391 segments, 184,605 and
  183,257 added and 1,840 and 2,316 removed (shore 56,820 added, 217 removed), along the seams and
  in the new tiles; the order of 2,992 of 1,784,188 shared walk segments, 511 of 424,043 shore and
  17,532 of 2,189,134 drive moves.
- **Trees**: 1,890,855 come and 49 go, in x −4596…9999, y 13012…23999.
- **Roads**: 72 change (their lines or heights), 11 go and 723 come.
- **Buildings**: 15 change (their heights or floors) and 2,811 come.
- **Water**: 84 change (the Magra's polygon by up to 0.22 km² of area, the Aulella's by 0.06, the
  Taverone's line takes 358 more vertices), 2 go and 1,447 come.
- **Areas, barriers and the rest**: 1,467 areas come and 15 go, 45 barriers (cliffs) come and 1
  goes, 205 POIs, 36 districts come and 2 change (Apella's disc goes from 150 to 110 m, Ripola's
  from 570 to 170 m), 463 parked spots come and 28 go, 17,942 graph nodes and 18,047 edges come
  and 76 of each go, 6,229 traffic edges come and 10 go, 17,941 walk edges and 47 go, 328 farms and
  254 lamps come and 4 and 8 go.

#### Pontremoli (issue #24)

Pontremoli's code and presence moved the earlier parts' map by these. The part grows the box 1,600 m
west, to x −24700 (342 tiles over the box, from 324), and lists 38 more tiles, i −13 for j 5…12 and
the 30 of the notch west of Bagnone's part, i −12…−8 for j 7…12, 293 in all, which leaves 49
unlisted in three notches ([section 2](#2-projection-and-play-area-geometryts-play-areats)). Its
rectangle overlaps Aulla's mask by 9.46 km², and it adds three seams: with Aulla's part (x −13500
for y 11900…13000, y 11900 for x −22056.2…−13500) and with Bagnone's (x −13500 for y 13000…26000).
The tiles of column −12 that Aulla's and Sarzana's parts hold run on to their own west edge now, 6
of each ([Adding a part](#adding-a-part)).

The rules the part brought apply to every map, each described where it acts:

- **The CTR 1:10 000** of a manifest's sections applies only on the ground its part adds: a section
  covers up to 40 km² of the parts beside it (Pontremoli's four cover 38 km² of Aulla's and 39 of
  Bagnone's) and their OSM buildings stay ([section
  1](#1-sources-osmts-ctrts-dbtts-nc5ts-ctr-railts-shpts-ucsts-crsts)).
- **The rail on the CTR and OSM**: a CTR level crossing that a road passes under or over is OSM's
  grade separation, not a lost crossing (Filattiera's, sheet 25C34); a road OSM draws 2.5–5 m beside
  the running track (the SS62 at the station: 11 lanes within 2.8 m) is moved off it before it is
  profiled; OSM's own vertices in bends under 200 m are eased within 0.6 m (the tunnel north of
  Pontremoli bends 173 and 191 m); a vertex a road shares with a rail bridge is the road's own, and
  a crossing no line crosses has no arms ([section 4](#4-the-rail-on-the-ctr), [section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)).
- **The rail's ground**: at-grade track holds the ground across a wide stream's culvert (the Fosso
  della Righetta's), a stream's stub within reach of the track is dropped, and past a terminal in a
  tunnel the track runs on straight in it (the Pontremolese's north terminals at the box's edge); a
  station's side is where its biggest platform's nearest edge lies, and a platform's board and lamps
  stand on its side of the axis ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  [section 9](#9-the-railway-railwayts-platformsts-rail-clearts)).
- **The decks**: a sidewalk bridge within a walker's reach of its road's bridge ends on its deck,
  the walls round a deck's end stand under the lowest top of the decks that end there, a road at
  grade over a tunnel's or a deck's approach with no junction with it is another level, and a road
  bridge's end over the rail rises only where the deck could not clear from it at its class's grade
  ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts),
  [section 10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)).
- **The catchments**: the heads at the new edges are measured again (the Vara's, the Durasca's, the
  Gordana's, the Teglia's, the Magra's, the Verde's and the rest), the culverts the water drops are
  burned like the water beyond the play area, but only under ground 10 m over their upstream end (6
  of Lunigiana's 1,092) ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The hand tables**: 41 stone-core discs (1,198 buildings turn stone), 4 landmarks (Costa Ali and
  Monte Burello, and the Pieve di Sorano and the Castello di Rocca Sigillina inside their villages'
  discs), the Gordana's, the Verde's, the Caprio's, the Teglia's and the Monia's widths and the 95
  villages its tests list, 15 left out ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts), [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The build's memory**: seven changes, none moving a byte, took the build from 3.00 and 3.19 GB
  resident on the part's first build to 2.74 GB on the final code ([Pipeline](#pipeline)).
- **Three failures stay listed** after three rounds of fixes, each named in its check by OSM id and
  asserted to still fail ([Known data limitations](#known-data-limitations)).

`pnpm map-diff` compared main's builds (at 02dfccb7) with #24's final ones (2026-12-09): Lunigiana
de66651bc61d5955 → 72f898643b9ef21f (two builds identical, SHA-1
013d80c7ff73533be98f308ec87d31deff6e2167 gunzipped; the final e416603b754494af, two builds identical,
SHA-1 18c81730da1c6613a931b45e25835017f26aff27, differs from it by the Torrente Pilaca's areas
alone, the review's dropped off-map head), Cesena 47be6034e12458cf → cfaa2a93e1a58aec, the
coast d51d8c72e4e766ec → ab91d73a2d24e1b5 and the L 4e3c201c8a7b42e9 → c02f6c36a8ebb2fb. Cesena
moves by 129 of its 1,002,001 nodes (up to 2.4 m, at x 28…164, y −1688…−532), 11 roads' heights (up
to 1.8 m), 215 walk and 63 drive walls added and 213 and 73 removed, a building's height by 0.1 m,
the Torrente Cesuola's line (up to 1.03 m in its floor) and a lamp. The L changes by the 4 new
landmark districts (Costa Ali, Monte Burello, the Pieve di Sorano and the Castello di Rocca
Sigillina) and 70 walk walls added and 70 removed, the coast by 219 walk walls added and 219
removed. The pair was not split into a build of the code alone and one of the part's presence;
Lunigiana's differences, by where they lie (the full diff has the lists):

- **Terrain**: the box's west edge moves 1,600 m (the grid's columns go from 8,426 to 8,826, the
  coarse grid's from 528 to 553), 38 tiles come and 15 of the earlier ones change their lowest or
  highest node, and the 30 tiles of the notch west of Bagnone's part, which held 0 in the joined
  map, hold ground. Of the 47,582,060 nodes of 4 m inside the play area before, 11,180 move, up to
  11.2 m at (−12528, 25128) and 0.790 m RMS, all in x −22100…−12080: 7,998 in Bagnone's part (x
  −13500…−12316), 1,565 in Aulla's (y 4880…12996, up to 4.5 m) and 1,617 in Sarzana's (x
  −21428…−17152, y −2932…3152, up to 7.4 m); 2,642 within 100 m of the nearer new seam, 1,273 at
  100–300 m, 4,081 at 300 m–1 km, 1,014 at 1–3.2 km and 2,170 farther, which were not traced to a
  line. 503 of the 47,581,260 land-cover cells there differ, 494 in Bagnone's part and 9 in Aulla's,
  in x −17598…−12430. The place's floor goes from 27.8 to 30.4 m and its downslope from −2.477 to
  −2.471 rad ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 1,968,848 → 2,365,191 and drive 2,372,507 → 2,828,700 segments, 401,551 and
  459,350 added and 5,208 and 3,157 removed (shore 122,855 added, 1,140 removed), along the seams
  and in the new tiles; the order of 1,505 of 1,963,640 shared walk segments, 1,427 of 479,727 shore
  and 6,446 of 2,369,350 drive moves, and the walls' lattice corners move 1,600 m (1,602.8 m for the
  drive's).
- **Trees**: 1,926,347 come and 914 go, in x −24699…−12434, y −4513…25999.
- **Roads**: 156 change (their lines or heights, the SP33 Gigliana's width among them, 43979562's,
  from 6.5 to 5.8 m), 8 go and 2,403 come.
- **Buildings**: 41 change (their heights or floors, in x −24700…−12698.9), 1 goes and 16,210 come.
- **Water**: 110 change (the Magra's polygon by up to 3.07 km² of area, the Vara's by 3.14, the
  Durasca's by 2.25 and the Fosso di Cambertano's by 1.07; the Torrente Bagnone's line takes 88 more
  vertices and the Magra's 680), 3 go and 2,312 come.
- **Rail and railway**: 16 rails change and 194 come, 6 lines change and 6 go (the Pontremolese's
  four among them, which run on to the box's north edge), 18 stations come and 6 go, 5 level
  crossings and 12 platforms come.
- **Areas, barriers and the rest**: 6,566 areas come and 154 go (forests +2,460 −46, paved +2,165
  −47, vineyards +356, pebble +350, olive groves +331 −11, grassland +242, parking +156 −1), 29
  barriers come (8 cliffs, 16 walls, 5 guard rails) and 1 goes, 774 POIs, 110 districts come and 2
  change (Virgoletta's disc goes from 470 to 460 m, La Montata's from 540 to 450 m), 3,110 parked
  spots come and 127 go, 45,926 graph nodes and 46,539 edges come and 96 of each go, 24,727 traffic
  edges come and 36 go, 43,608 walk edges and 45 go, 24,879 lanes of the ape, the Carabinieri's car
  and the Panda come and 188 go, the truck's 26,458 and 1,767, and 4,477 farms and 1,653 lamps come
  and 4 and 32 go.

#### Coast (issue #21)

The coast's code and presence moved the earlier parts' map by these. The part grows the box 6,500 m
south, to y −15000 (x −23100…10600 by y −15000…26000, 378 tiles over the box, 324 before), and lists
21 more tiles, 276 in all, with 8 of the earlier ones changing their lowest or highest node; 102
tiles stay unlisted in four notches ([section
2](#2-projection-and-play-area-geometryts-play-areats)). It makes three of the earlier parts' edges
seams: Sarzana's south side, y −8500 for x −15000…−11500, Sarzana's east side, x −11500 for y
−8500…−6100, and Fosdinovo's south side, y −6100 for x −11500…−4600.

The rules the part brought apply to every map, each described where it acts:

- **The beach's ground**: the ground under every sand and pebble area is lifted to the beach face,
  and a dune's crest within 200 m of the shore is trimmed to 3 m (`floorBeaches`, [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). No node of the earlier
  parts' play area lies under such an area that moved.
- **The water line and the flow width**: a river's line keeps every OSM vertex and the samples
  either side of a step in its catchment's area (`waterLine`), a canal on the plain is 4 m wide and
  the Parmignola 5 m, a bed on the plain never rises downstream, and a river polygon gives its
  waterways a flow width per vertex (`Water.span`), which the depth and the current read and the
  carve does not ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The roads over what they cross**: a pass whose bridge stands short over a road a chain fitted
  after it is fitted again with the bridge rising over that road, and a deck whose carried bound
  leaves the road past its grade humps over it ([section
  7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
  the rail bed holds a footway's cut under a deck, a deck's walls open where a body at the wall
  meets the road ([Walls under the decks](#walls-under-the-decks)) and the traffic graph drops an
  edge a drive wall stands within a metre of ([section 11](#11-road-graph-graphts)).
- **The rail's conflation** leaves a bridge end the outline cut, and stands a platform's last pole
  at its last place ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)); the coast's
  rule that pushed a road drawn along the track off it (`rail-roads.ts`) went when the part met
  Pontremoli's `moveOffTrack`, which moves Luni's roads 311357972 and Via Cerchio 503465906 2.17 m.
- **The terrain's seams** include the 10 m DTM against the sea at 0 m (2,437 seams, the worst 0.04 m
  over the steps round it), and the lowest node the heightmap check lets stand is −20 m, for the sea
  floor off Lerici at −16.0 m ([Checks and tools](#checks-and-tools)).
- **The build's memory** is collected at its phase seams (`collect()`, [Pipeline](#pipeline)), and
  the game holds the road graph in typed arrays and shares the edge grids, 270–271 → 206–207 MB at
  the start ([architecture.md](architecture.md#start-up)).
- **The hand tables**: 16 stone-core discs, 4 landmarks and the 33 villages its tests list ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The full map** places the places the user asked for with the villages, and names every one at 3
  times the zoom on a 1280 × 720 screen (2 times before the part)
  ([architecture.md](architecture.md#hud)).

`pnpm map-diff` compared main's builds (at 02dfccb7) with #21's final ones (2026-12-09, at 0e59bfe2,
two builds identical): Lunigiana fccd4f2590b7ad6c → 297c0cc43bf6cf66, Cesena 47be6034e12458cf →
35da58a9c1c579d8 and the L 4e3c201c8a7b42e9 → 3eac8fd83b2979f9. The pair was not split into a build
of the code alone and one of the part's presence; the differences, by where they lie (the full diff
has the lists):

- **Terrain**: the grid grows from 8,626 to 10,251 rows (y0 −8500 → −15000, the coarse grid's 541 →
  643), and 330,389 of the 72,682,676 shared nodes differ, most of them the coast's ground in what
  the old box held beyond its play area. Of the 47,576,688 nodes of the earlier parts' play area
  (inside the outline of main's build), 9,958 move,
  up to 7.8 m at (−5612, −5832) and 0.53 m RMS: 6,425 in Sarzana's part and 3,533 in Fosdinovo's,
  2,188 within 100 m of a seam, 994 at 100–300 m, 1,400 at 300 m–1 km, 2,196 at 1–3.2 km and 3,180
  farther. By what lies within 40 m of a node: 3,853 the A12's 41 pieces, up to 3.4 m (0.39 m RMS),
  2,969 of them farther than 3.2 km from a seam, as the A12 is one chain of 22.5 km where it was
  16.0 and the motorway pass refits it along its length, with the A15 under its deck 84164887 at
  Sarzana's junction (before the refit when a bridge stands short, 1,377 nodes of tile −10_−1 moved
  up to 5.1 m, now 931 up to 1.6 m); 4,187 the 196 other roads the seams make whole (Via
  Montecchio's 331, the SP3's 254, a service road at (−8944, −6100) 252, up to 4.7 m, 2,593 of them
  within 300 m of a seam); 1,776 the six waters whose width changes, the Parmignola's two pieces (4
  → 5 m: 1,430 nodes, up to 7.8 m, the largest moves) and four of Sarzana's plain canals (2 → 4 m,
  135653564, 135653605, 135653650 and 135653663: 346 nodes, up to 2.9 m), and 110 by 16 other
  waters, up to 3.4 m; and 32 along y −8500, the old box's edge, up to 3.5 m. 841 of the 47,575,697
  land-cover cells of that area change, 124 within 100 m of a seam and 356 at 300 m–1 km: 821 become
  pebble along the same waters' beds (the four canals' 650 and the Parmignola's 143, among them), 16
  paved by the roads. The place's floor goes from 27.8 to 3.6 m and its downslope from −2.477 to
  −2.464 rad, and the map's lowest node from −11.0 m to the sea floor's −16.0 m at (−15248, −15000)
  ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 1,968,848 → 2,166,667 and drive 2,372,507 → 2,594,020 segments, 198,716 and
  223,097 added and 897 and 1,584 removed (shore 21,476 added, 455 removed), along the seams and in
  the new tiles; the order of 1,773 of 1,967,951 shared walk segments, 586 of 480,412 shore and
  5,240 of 2,370,923 drive moves.
- **Trees**: 456,848 come and 7,175 go, in x −19924…−4001, y −14962…−4575; 127 of the 13,031,903
  trees on a spot both maps plant are renumbered and 24 of 13,031,800 move in order.
- **Roads**: 162 change (their lines or heights, Via Montecchio's width from 5.4 to 5.6 m and Via
  Sarzanello's from 8 to 7.8), 2 go and 3,685 come.
- **Buildings**: 38 change (their heights or floors by 0.1–0.3 m) and 22,796 come.
- **Water**: 481 pieces change (of the 8,675 both maps hold, 437 gain vertices, 548,458 → 550,947 in
  all, the Magra's two lines 193 → 359 and 474 → 572; 129 change a flow width and 6 their width) and
  210 come, the Torrente Parmignola, the Canale Lunense's pieces and the Fosso Acque Medie among
  them. Cesena's four changed waters gain vertices too, the Cesuola's 226 → 233, the Savio's 70 → 96
  and the Rio San Mauro's 45 → 54, with a flow width on the Savio, and 2 land-cover cells and drive
  walls (2 added, 3 removed); the L's 15 waters gain vertices, and its map gains the 4 landmark
  districts (Foce del Magra, Punta Bianca, the Antica Città Romana di Luni and Monte Bandita),
  nothing else.
- **Areas, barriers and the rest**: 8,476 areas come and 289 go (farmland +730 −10, paved +3,322
  −34, parking +824 −5, forest +780 −132, grassland +560 −4, vineyards +372, scrub +282 −3,
  residential +201 −6, industrial +182), 132 barriers come and 6 go (77 walls, 20 breakwaters, 18
  cliffs and 17 guard rails), 1,072 POIs, 37 districts come and 5 change (Senato's disc goes from
  510 to 520 m, Vallecchia's from 440 to 500, Montecchio's from 460 to 520, Caniparola's from 530 to
  430 and Nave's from 560 to 550), 3,855 parked spots come and 112 go, 38,872 graph nodes and 39,841
  edges come and 162 of each go, 23,525 traffic edges come and 97 go, 38,662 walk edges and 93 go,
  17,250 farms and 2,528 lamps come and 41 and 28 go. The rail has 4 pieces change and 56 come, and
  the railway gains Luni's two stations (25 → 27) and 2 platforms (30 → 32), with 4 of its 7 lines
  written again.

#### Coast with Pontremoli's part (the merge)

The coast's part was merged with Pontremoli's (issue #24) on 2026-12-10, the coast last in `PARTS`.
`pnpm map-diff` against main's build with Pontremoli's part (c848af61), and the terrain and land
cover read over every part's play area but the coast's mask: the coast moves 6,843 of the
56,335,263 nodes of the other parts' play area, up to 7.80 m at (−5612, −5832) in Fosdinovo's part
and 0.51 m RMS, 1,228 of them within 100 m of the coast's edge and 2,272 farther than 3.2 km:
3,533 in Fosdinovo's part and 3,310 in Sarzana's, none in Pontremoli's, and 157 land-cover cells
(144 in Fosdinovo's part, 3 in Sarzana's, 4 in lucido's, 3 in Pontremoli's, 2 in Aulla's and 1 in
Fivizzano's). The merge's first build moved 4 nodes more of them (6,847: 2 in Pontremoli's and 2
in Sarzana's) and a cell more (158), the path 215212848's node (−18716, 22508) under the west end
of the rail bridge 171462124 among them: the coast's rule that keeps a path's cut round a deck at
its level against the rail bed (for the footway 677363075 under the Genova–Pisa at Luni) kept it
at 213.5 m where the rail bed raised it to 219.9 m, and the at-grade track's first metre past the
bridge stood 1.5 m over the ground, which `rail.map-test.ts` listed as a known limit. The rule
holds a node only where the mesh under the track does not read it now ([section
7](#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
and `pnpm map-diff` between the two builds moves 5 nodes and 1 land-cover cell (2026-12-10): the
path's node to 219.9 m and the one at (−15764, 18872) from 161.1 to 162.7 m, both main's again,
the two at (−13564, −5884) and (−13560, −5880) the rule's commit had moved by 0.6 m, and the
platform ring's node at (−9100, −9700) from 13.3 to 14.4 m. Luni's footway stays cut 5.4–5.6 m
under its decks, the build hash went from 580e76cfd06a70d0 to 58fb3da47d0e28ab, and no
measurement below moves with it. The whole maps differ besides in the place (floor 30.4 →
4.3 m, downslope −2.471 → −2.458), 29 tiles added and 8 whose lowest or highest node changed, 157
roads changed, 3,685 added and 2 removed, 38 buildings changed and 22,796 added, and 639 waters
changed and 210 added, most of them the coast's own or crossing its edge. The coast's OSM extract
was fetched again for the merge (371,781 nodes, 55,634 ways and 431 relations, 2026-12-10), as
Pontremoli's part widened Sarzana's tile −12_−5 west to x −24000 and the coast, the last part, owns
the ground its box adds to the earlier parts' tiles (x −24000…−23200, y −10000…−8600, 1.12 km²);
against its first fetch 5 nodes and 2 relations changed, and `fetch-rt sarzana` wrote that tile's
terrain again for both parts' strips. Where both parts met one problem the build keeps one rule:
Pontremoli's `moveOffTrack` for a road along the track, its one lane table and its trees in a part
a tile, and the coast's catchment owner table and its memory flags in place of `unmapped`.

#### The Cisa (issue #25)

The Cisa's code and presence moved the earlier parts' map by these. The part grows the box 4,100 m
west, to x −28800, and 9,000 m north, to y 35000 (483 tiles over the box, from 342), and lists 55
more tiles, i −15…−5 for j 13…17, 348 in all, which leaves 135 unlisted in three notches ([section
2](#2-projection-and-play-area-geometryts-play-areats)). Its mask is the regional border with
bends, 487 vertices, 130.38 km² of play, and it adds two seams: with Pontremoli's part (y 26000 for
x −24700…−13500) and with Bagnone's (y 26000 for x −13500…−10476). It lists column −13's tiles
whole, so Pontremoli's grid reaches x −26000 (it was x −24700) and its tiles of column −13 run on
to their own edge, 8 of them gaining cells ([Adding a part](#adding-a-part)).

The rules the part brought apply to every map, each described where it acts:

- **A corridor that only reaches a footprint** carves it padded (`REACH_PAD`, 0.25 m) in
  `clipBuildings`, as the arches' corridors do, so no drive wall stands inside a road's 1 m
  ([section 10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)).
- **A node tagged `natural=peak`** is a peak whatever else it carries, so the full map names Monte
  Marmagna ([section 3](#3-features-featurests)).
- **The catchments**: the heads at the new grid edges are measured again (the Gordana's, the
  Teglia's, the Orsara's, the Betigna's, the Verde's), the y 26000 and x −24700 entries are gone,
  and an `OFF_MAP` entry no piece starts at is read at the piece whose first sample is nearest it
  ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The stream widths** of three streams change by mean ground along their course (the Verde's, the
  Magra's, the Magriola's; [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The hand tables**: 21 stone-core discs, 8 landmarks (3 peaks, 4 passes and the Santuario) and
  the 36 villages its tests list, 6 left out ([section
  12](#12-trees-spawns-districts-treests-spawnsts-districtsts), [Known data
  limitations](#known-data-limitations)).
- **The mask's bends** at the border: a 20 m disc round each landmark on it, the Cerreto's bend at
  the Passo della Cisa and one round of bends round 13 farm-track loops ([section
  2](#2-projection-and-play-area-geometryts-play-areats)).
- **`pnpm map-diff`** compares maps of any size: it kept the trees' multiset in a JS `Map`, which
  holds 2²⁴ = 16,777,216 entries at most, and exited 2 ("Map maximum size exceeded") on the
  18,207,421 trees of this map; the flat lists (walls, trees, graph nodes, edges, traffic and walk
  sets) and the trees' ids on a spot now compare through a hash index in typed arrays
  (`src/tools/tuple-index.ts`), with the same output, categories and exit codes
  (`map-diff-dense.long-test.ts`, 2²⁴ + 2,000 trees, about 8 s, and `tuple-index.test.ts`; of
  main's `monzone.bin` and the final build's it took 21 s).
- **The tests the box moved**: the trees' ids and spots are checked unique by sorting typed arrays,
  as the map holds more trees than a `Set` does; the tile counts, the outline's area and the sky's
  place move to the Cisa's box; the lake across chunks is Lago Curadi (169 m tall, over 4 chunks),
  as the chunk lines moved; a point two buildings tie for is left out of the walls' material
  check; and the seams test starts each line where it leaves the play area and drives the A15's
  carriageways by directed reach ([Checks and tools](#checks-and-tools)).
- **The border's farm-track loops** that no bend reaches stay cut, known edge limits
  ([Known data limitations](#known-data-limitations)).

`pnpm map-diff` compared main's build (at c848af61) with the Cisa's final ones (2026-12-10):
Lunigiana e416603b754494af → 974d52c5bef3d08f (two builds identical), Cesena
cfaa2a93e1a58aec → 7a86b0c6595089b5 (10 buildings re-traced by the reach rule, 12.5 m² of their
footprints lost and none gone, 92 walk and 92 drive wall segments more), the L c02f6c36a8ebb2fb →
ffa2c26c87713f06 (the 8 new landmark districts, and 9 buildings re-traced, 4.9 m²) and the coast
ab91d73a2d24e1b5 → aa38379c6fa40111 (2 buildings, 2.6 m²). The pair was not split into a build of
the code alone and one of the part's presence; Lunigiana's differences, by where they lie (22
categories differ; the full diff has the lists):

- **Terrain**: the box's west edge moves 4,100 m and its top 9,000 m (the grid's columns go from
  8,826 to 9,851 and its rows from 8,626 to 10,876, the coarse grid's from 553 to 617 and from 541
  to 681), 55 tiles come and 7 of the earlier ones change their lowest or highest node. Of the
  76,133,076 nodes of 4 m shared, 3,659 move, up to 6.6 m and 0.829 m RMS over them, all in x
  −24648…−10856, y 24772…26000, along the new seams; 19 of the 76,115,625 land-cover cells shared
  differ, in x −24698…−46, y −7150…25998. The place's floor goes from 30.4 to 40.8 m and its
  downslope from −2.471 to −2.329 rad ([weather.md](weather.md#the-maps-place)).
- **Walls**: walk 2,365,191 → 2,642,462 and drive 2,828,700 → 3,193,211 segments, 280,880 and
  368,819 added and 3,609 and 4,308 removed (shore 108,601 added, 241 removed), in the new tiles
  and along the seams; the order of 1,011 of 2,361,582 shared walk segments, 361 of 602,341 shore
  and 1,141 of 2,824,392 drive moves, and the walls' lattice corners move 4,100 m (4,097.2 m for
  the drive's and the traffic's).
- **Trees**: 3,243,058 come and 50 go, in x −28799…−4192, y 10000…34999.
- **Roads**: 40 change (their lines or heights; the A15's carriageways, the Passo del Brattello's
  road, 72344861, from 500 to 772 values, the Via Crucis, 54568312, from 3 to 4.4 m wide) and 880
  come, in x −28800…−9941.6, y −3790.1…34517.9.
- **Buildings**: 191 change (re-traced where a corridor only reached them, or their heights, in
  x −28424.8…10327.2), 3 go (a shed of 3.4 m² and a house of 3.5 m², both under the 4 m² a piece
  needs once carved, and −1141950204627784) and 2,709 come.
- **Water**: 526 change (the Magra's polygon by 0.93 km² of area, the Torrente Teglia's one way by
  13.25 km², the Magra way 86161807's line takes 840 more values) and 2,240 come, in x
  −28800…−10018.4, y −8500…34391.
- **Rail and railway**: 8 rails change and 37 come, 4 lines come and 4 go (the Pontremolese's four,
  which now run to the Borgallo tunnel's end at the border), 12 stations come and 12 go (the same
  stations, with other extents along the longer lines) and 1 level crossing comes and 1 goes, at
  (−17422.7, 20400.3).
- **Areas, barriers and the rest**: 4,883 areas come and 256 go (forests +2,770 −176, grassland
  +486 −25, paved +433 −1, scrub +252 −17, mixed +182 −2, conifer +154 −4, scree +139 −5, sparse
  +111 −1, rock +81 −1, pebble +80 −2, residential +46 −1, farmland +38 −1, river +26 −19, parking
  +19, cemetery +17, olive +12 −1, lake +12, pitch +6, vineyard +6, farmyard +5, quarry +7, ruins
  +1), 185 barriers come (162 cliffs, 22 guard rails, 1 wall) and 17 go (cliffs), 430 POIs, 50
  districts come (the 8 landmarks and 42 places) and 3 change (Traverde's disc goes from 550 to 560
  m, Mignegno's from 470 to 490 m, Morana di Sotto's from 240 to 270 m), 488 parked spots come and
  14 go, 28,815 graph nodes and 28,941 edges come and 43 and 42 go, 10,399 traffic edges come and
  13 go, 27,544 walk edges and 30, 10,561 lanes of the ape, 10,574 of the Carabinieri's car and
  10,584 of the Panda come and 175, 188 and 198 go, the truck's 12,066 and 1,680, and 546 farms and
  319 lamps come and 58 and 59 go.

#### Beside lucido: the 3x test region and a notch

The 3x test region grows the box but not the play area, which stays lucido's: it shows what a part
changes beside lucido before it joins the play. Measured against lucido alone on 2026-11-04, with
the real terrain Lunigiana's grown box gives the 3x past lucido ([Test regions](#test-regions)),
and its place, catchments and areas again on 2026-11-07, with Fosdinovo's tiles west of lucido:
`node src/tools/build-map.ts --region lunigiana-lucido` and `--region lunigiana-3x`, then `pnpm
map-diff test-maps/lunigiana-lucido.bin test-maps/lunigiana-3x.bin`, as the shipped map is no
longer lucido:

- **The same to the bit**: every terrain node in lucido's rectangle, the land cover more than 50 m
  in from its edge, the lamps, water beds and parked spots' rests the bake makes
  (`x3-region.map-test.ts` checks these), and the roads, rail, railway (its platforms all in play,
  `x3-region.map-test.ts`) but its line's run-out, POIs, graph, lanes, lucido's trees (each with
  its id) but 2 and the coarse grid's nodes in lucido's box. Lucido's east terminal (4900, 3609.4),
  on lucido alone's box edge, runs on along OSM's track on the 3x, 7,895.0 m east past Pieve San
  Lorenzo to its box's edge, its bed written beyond the play area alone ([section
  9](#9-the-railway-railwayts-platformsts-rail-clearts)). The 2 trees (ids 155837518 and 155853902, at (4899, 3228) and
  (4898, 3240)) stood within 2 m of the east edge, 1.2 m from the bed of the Torrente Rondonaia
  (way 788514322), which on the 3x runs on past the edge and keeps trees off its bed there as in
  play (`clipBeyond`, [section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)). The
  DTM's projection lattice, the build's grid lookups, the game's (`heightAt`, `terrainZ`,
  `coverAt`) and the land cover's raster count a point's cell from the anchor ([section
  5](#5-heightmap-dtmts-terraints), [The global file](#the-global-file)). Counted from the box's
  corner, as they were before, the heights of 25 buildings, 22,698 water-bed values, 133 lamps and
  the rests of 664 parked spots differed in their last bits, and 3 land-cover cells 0.8–3.6 km in
  from the edge, where an area's edge passes a cell's centre to within a few ulps.
- **The place** (`placeFrom`) is fitted over every node of the built terrain the listed tiles hold
  (all of the 3x's): the 3x's floor is 180.8 m and its downslope 2.066 rad against lucido alone's
  230.3 m and 2.127 rad (210.9 m and 2.004 rad before Fosdinovo's tiles), and the weather moves with
  them ([weather.md](weather.md)).
- **The catchments** route D8 over the listed tiles' nodes, the grid's edge the outlet, so what
  drains across lucido's edge from the land beyond counts, and the water beyond lucido is burned
  with its own ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)): 53
  of the 583 water pieces gather other areas, 2,130 values in all, the Torrente Tassonaro's most,
  its heads past lucido's east edge (0 → 19.68 km² at its first sample, (4900, 3524.4); 68 pieces
  and 0.13 → 18.36 km² before the water beyond was burned).
- **Tiles**: the 10 tiles along lucido's west and east edges whose lowest or highest node now lies
  past them, on the real terrain there (-2_-4 to -2_1 and 2_-3 to 2_0), change their `zmin` or
  `zmax`.
- **Buildings across the edge**: on lucido each is clipped to its box and kept by the centre of what
  is left; on the 3x the box reaches past it, so it is kept whole, or dropped, by the centre of the
  whole. 9 change and 9 go, none reaching more than 19.2 m in from the edge, but no parked spot
  goes with them: a spot is kept by its own place's hash (`KERB_SHARE`), and both keep the same 805
  spots in the same order ([Test regions](#test-regions)). 2 farms go too (6 more keep their farm on
  their whole building), the paving in front of them (6 land-cover cells within 6 m of the edge) and
  10 m of a district disc of Argigliano's (r 120 → 110 m).
- **The walkers' residents** count the homes within 60 m of a walk edge's midpoint (`EDGE_REACH`),
  so the buildings across the edge change them near it: 13 of lucido's walk edges along its west
  edge, their midpoints up to 54.5 m in, 7 of them crossing `PEOPLED`.
- **Areas across the edge** are clipped to the box, not the play area, so on the 3x 87 run on
  whole past lucido's edge (64 of them forest) and 4,703 more lie beyond it (84 and 2,140 before
  Fosdinovo's tiles). A cut is rounded to 0.1 m, which moves the cut edge by up to 5 cm; the 6
  land-cover cells that differ are all the paving above.
- **Water areas across the edge**: a lake the box cuts takes its level from the nodes inside it,
  and a river polygon the waterways that run through the part of it inside, so a part that carries
  one on whole may move its level or its river: the river polygon by the Tassonaro's mouth, cut at
  lucido's north edge, follows the Tassonaro's tail, and whole with Fivizzano the Tassonaro and its
  tributaries, the Aulella running 122 m west of it. None lies across an edge the 3x grows.
- **Walls**: a cell's slope reads the nodes up to 8 m round it, and on lucido those past its edge
  are the edge's own (clamped), so the steep cells along the edge differ, and a loop of blocked
  cells that takes one in is traced and simplified anew along all its length: walk walls differ up
  to 396 m in from the edge, drive walls 104 m and shore walls 26 m, and 590 walk and 362 drive
  walls both maps hold come in another order (593 and 355 before #18's review) (a loop that changed
  starts elsewhere). The walk and drive broad phases start at the lowest corner of any of their
  walls (`walls.lattice`), which a
  building kept whole past the edge moves (to x −2917.3 on the 3x), so every wall may fall in
  another 16 m cell and a query may hand them in another order; the trees' corner is the region's,
  fixed for good.
- **The coarse grid** covers the box: its nodes past lucido's edge (x −2944 and 4928) read the
  land there, where lucido's read its edge.
- **A notch**: where a part's rectangles leave tiles of the box off the list (#17's and #18's grew
  Lunigiana's box to x −11500…10600 by y −6100…13000, 30 of its 132 tiles unlisted in two notches,
  and #19's to x −22100, 45 of its 198),
  the build reads
  no terrain ([Pipeline](#pipeline)): the place leaves those tiles out, and the catchments and the
  walls' slopes stop at the notch's sides as at the box's edge. Measured on the L test region on
  2026-11-04 against its build from main at ca52d42, which still worked the notch's 2 tiles (`pnpm
  map-diff`): its listed nodes, land cover, coarse grid, tiles' `zmin` and `zmax`, trees, roads,
  buildings, rail, areas, railway and baked tables, and its water but the catchments, are the same
  to the bit. Its place moves, the floor 179.4 → 173.1 m and the downslope 2.517 → 2.630 rad. Its
  catchments lose what the notch drained into them: 25 of its 136 water pieces, 743 of their 8,079
  values, the Torrente Aulella's most (166.52 → 161.29 km², the 161 from beyond the map included:
  it comes in from Codiponte, in the notch), Il Canalaccio's 0.23 → 0.01 km² and the Canale della
  Selva's up to 0.11 km². Its walls move within 16 m (walk: 12 added, 19 gone) and 34 m (drive: 99
  added, 102 gone) of the notch's west side, where a cell's slope reads the leg's edge extended in
  place of the notch's ground.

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
- **Sarzana's part keeps the failures three rounds of fixes left, listed** (issue #20). After three
  rounds of general fixes, the user chose to list what no rule of the build clears on Sarzana's
  part, and one knot by Aulla the same round left, as known limits: each check names them by OSM
  id, each of which must still fail, so a fix drops it, while any other failure still fails the
  check ([Checks and tools](#checks-and-tools)).
  - Eight crossings stand within the level rule's reach (`levels.map-test.ts`'s `KNOWN`), where
    the level rule takes the two ways for one level: the track bridge 99473194 1.94 m over the A12
    (300940651) and the A12 (311538487) 2.14 m over the track 99473496 by Santo Stefano di Magra,
    and the SS62 (238380861) 1.37 m over the service road 378473973, each a deck or bore whose end
    a road fitted in an earlier pass pinned at the ground before its clearance was fitted; Via
    Fonda's bridge 647881621 1.35 m over the Canale Lunense's bank path 159053025, which, under a
    bridge level with the bank, would dip into the canal; the A15's deck 374756512 2.35 m over the
    steps 374756566, as the A15's piece 1514016673, mapped at grade between its viaducts, holds
    the cell 2.3 m from the steps, which drop 5.4 m in the 2.9 m past its carriageway's edge, more
    than the 4 m grid holds; the micro-mapped knots 717088457 over the footway tunnel 717088463,
    by Aulla in Aulla's part, and 1419380935 over Vezzano Ligure's subway 1419380923, paths, stubs
    and bores no fit can part; and the footbridge 93746169 −0.50 m over the path 1423036800 inside
    Via Aurelia's carriageway, where it leaves the primary at its level.
  - Two joints read a car past them off its level (`joints.map-test.ts`): the SS62's 308956561
    onto 301036802, at a junction pinned at the ground before its deck's clearance was fitted; and
    1352409569 onto 1352409570, where it runs into its mouth beside the yard's tracks, whose core
    holds the cells under it at the rail's level. Via Alta's bore 106907873 into 107843275, listed
    with them, reads on its level since issue #24's ground rule at tunnels' approaches.
  - Three links climb past their class grade (`profiles.map-test.ts`), drawn straight between two
    junctions they cannot meet within it, over ground the survey reads gentler: Via Emiliana
    135711072 at 59.1% and 205932313 at 53.5%, each between a junction pinned at the ground and a
    deck's end whose clearance was fitted later, and the 16 m secondary 1571048638 in a junction's
    knot at (−22214, −911), 21.1% where the survey climbs 15.6%, the road it leaves (42178953)
    ending 1.65 m under the ground.
  - The track bridge 99473194 by Santo Stefano di Magra stands short over the A12's two
    carriageways (300940651, 311538487) at (−15376, −4706) (`profiles.map-test.ts`'s overpass check:
    only 2.21 and 2.83 m over them, where it asks their `maxheight`, 4 m untagged, plus the 1.5 m
    deck), its end pinned at the ground by a road fitted in an earlier pass, as at the crossings
    above.
  - A walker and a car come up onto the A15's viaduct 156568131 from beside it
    (`under-decks.map-test.ts`): Sarzana's road 491595994, 9.8 m wide on the survey's
    carriageways, runs beside it at (−19607.5, −5037.8), its centreline 6.35 m off the deck's,
    outside the deck's 5.7 m half-width, so no clearance bound holds it, and its carriageway
    overlaps the deck's edge by up to 4.25 m on terrain at the deck's level. And at two short decks
    over ditches a verge meets the walls under the deck before its end: the right verge of the
    residential road 814776139 sinks 1.46 m under the 10.7 m bridge 262912001's top at (−11882,
    −5592), short of the 2 m that would make it a ditch, and meets the wall 4.3 m before the end;
    the left verge of the service road 1149354825 meets the 19 m bridge 1149354824's, 0.6 m under
    its top, 5 m before its end at (−13108, −6415).
  - Eight passes leave a bridge's deck (`src/render/__tests__/ground.map-test.ts`, a car's wheels
    and a walker crossing every drivable bridge both ways from 12 m before it): two ramps whose
    decks fork off the A12's and the SS1's at a shared vertex and leave their level while the
    carriageways still overlap, where the ground reads the flatter deck; two decks whose end a
    junction pinned at the ground before their clearance was fitted; and four dead-end stub decks no
    road leads onto in line, which the check sets out onto from the ground straight on. They are
    182148403 a → b, 225715149 b → a, 301036802 a → b, 378584336 a → b, 373319164 b → a, 647881614 a
    → b, 1196314490 a → b and 1455968359 b → a.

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
  - The track bridge 1244970950 "Ponte Antico" (`layer` 1, its two nodes on no other way, mapped
    in the changeset that retagged the SP32's wooden bridge 96833269) starts 1.9 m off that deck's
    centreline at (−22364.6, 14551.7), inside its 7.4 m carriageway and 4.3 m under its top: a
    dead-end stub deck no road leads onto, so `ground.map-test.ts` sets out from the SP32 straight
    on and stays on its deck (`1244970950 a → b`). The 2023 orthophoto shows the one bridge.
  - The rail 417863522 stands 1.0 m over the ground at (−21000.4, 23949.6), 0.5 m past the east
    end of its bridge over the track 210633854's bore (`rail.map-test.ts`): the Fosso dell'Ardoglia
    (788274659, sized 4 m) runs under the bridge at 58°, and its bed node (−21004, 23948), 2.2 m
    off its line, which no claim writes, is a corner of the 4 m cell the at-grade track enters.
    The 2023 orthophoto shows an embankment unbroken past the bridge.
- **The coast's part keeps nine limits that no rule for every feature alike clears** (issue #21).
  The checks list the first six (by OSM id where they read features, each of which must still fail,
  so a fix drops it, while any other failure still fails the check: [Checks and
  tools](#checks-and-tools)), the footprint critic the next two and the playtest the last. The
  part's first build listed four more, which rules for every feature alike cleared, each measured on
  a rebuild (2026-12-09): the footway 677363075 under the Genova–Pisa's two bridges 126256406 and
  236531210 (the rail bed's hold of a path's cut under a deck), the residential road 45482721's wall
  (the opening of a deck's walls), the outline junction of 159555354 and 596454748 (the traffic
  graph's clearance) and the tertiary 1022894442 (a deck's hump over what it crosses), each
  described where its rule is, [section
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
  - **Two dead-end stub decks** (`ground.map-test.ts`): no road leads onto them in line, which the
    check sets out onto from the
    ground straight on, and they join Sarzana's four: the track bridge 519322932 b → a,
    flat at 0.9–1.0 m over a ditch whose far bank stands at 0.2 m, the wheels at 0.13 m at its end
    (−10280.2, −11910.7); and the service bridge 928481023 b → a by Ortonovo at 106.5–106.8 m, 1.7
    m over the ground at its end (−6257.7, −7465.8), the wheels 0.75 m under it.
  - **Luni's station is 45.7 m long**, shorter than a train, the ATR 220's 55.6 m
    (`railway.map-test.ts`'s `SHORT`), and its
    eastbound platform is a walkway ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)), so only the westbound lines call there. OSM draws the
    platform 88 m long (way 1426257733, and 1426257737 on the other side, 109 m), but the steps
    of the footway subway (381510718, 381510721) are drawn across the bands, and their approaches
    lower the ground across the first's south-east half (10.3 m against its 15.2 m top at
    (−9095, −9703)), which `PLATFORM_DROP` cuts off, as Arcola's platform 2 is. The second stands
    3.17 m off the nearest track, past `PLATFORM_EDGE`, so no train's step reaches it.
  - **The 1 km line through Marina di Carrara cuts roads that leave the play area and come back**
    (`pnpm footprint-check coast`, 2026-12-09: the shipped mask's reading). The critic finds 37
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
  - **A frame of 33–83 ms comes every 60 s of play** (`pnpm playtest drive`, dev build, 2026-12-09:
    7 frames over 30 ms in a 442.5 s drive at 40 m/s, at t = 58.5, 118.5 … 418.5 s, the slowest 83.3
    ms at (−12598, −6870); none within 1 s of a tile seam, each seam's slowest frame 16.8 ms).
    Sarzana's drive drew the same at 33–67 ms (2026-11-22), wherever the player was: it falls off the tile seams, and its cause is not traced.
- **The olive groves and vineyards are the land cover's of 2019, abandoned ones included.** On the
  2023 orthophoto (2026-11-07) many of the UCS's olive groves round Gragnola are groves going back
  to wood or to oak-dotted pasture, and of 115 ha it draws under OSM's forest 44% is closed wood:
  the map grows olives there all the same, in rows, never a grove half taken by the wood. Of its
  vineyards checked, about half the area is still worked; the rest is grass, scrub or young wood,
  and where vines and olives share a polygon (0.6 ha of olives in a vineyard at (299, 7058)) one
  kind takes it all. One of OSM's orchards with no `trees` tag, 699008679 at (−1009, 7805), is a
  young fruit or nut orchard, which the height rule makes an olive grove. The olives stand on one
  7 m lattice, where the tended groves stand about 6 m apart and the old ones 7–8, and their rows
  follow no terrace (the ground's bare strips do).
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
  part, 94.97 of its 119.22 km² and 54.6% of its terrain). Its DTM ed. 2023 is a 5 m grid of whole
  metres interpolated from the NC5's 1:5000 restitution,
  3.00 m RMS from the 2010 LiDAR where both cover the Sarzana test region's mosaic (issue #12; 0.34
  km², the DTM 0.54 m lower on average; 1.33 m RMS on ground under 3% steep), smoothed between its
  metres, so a terrace
  wall or an embankment a few metres wide is a slope there. Within about 1 km of the LiDAR the chain
  bends it onto the LiDAR (0.87–0.94 m at the median within 250 m), while the NC5's eaves stay in
  its own frame, so the buildings there stand that much shorter. It lies about a metre over the
  minor buildings' foot: their eaves stand 1.11 m over it at the median, where over the LiDAR's
  ground they stand 2.23 m, so 793 of the test region's 1,299 sheds took their default 2.5 m (803 of
  the 1,299 in the same window on Sarzana's part's terrain: `sarzana.map-test.ts`). The
  NC5's carriageways are all paved, as no field of theirs gives the surface, and unnamed, and a road
  with no carriageway has no surface (its road areas, `L6861`, are not read, where the DBT's fill
  in); its bell towers may be coded churches (Sarzana's cathedral's is); and its other man-made
  structures (`L6872`: greenhouses, silos and cabins), which the DBT's buildings take in, are not
  read yet, a follow-up. The land use keeps the open classes alone, and the Magra's gravel, inside
  its river bed (5111), is not drawn as pebble.
  The coast's pebble beaches stand on that DTM (the coast has no LiDAR), which, interpolated from
  the NC5's contours, ramps from the shore up to the cliffs behind them: on the retired test
  region, of their 670 cells 283 stood over 3 m, every one on a cell of Liguria's DTM rather than
  the sea step's, the median rising from 0.95 m within 5 m of the sea to 1.55 m at 5–10 m, 3.10 m
  at 15–20 m, 4.35 m at 25–30 m and 6.85 m at 35–40 m; the coves under Montemarcello and Punta
  Bianca held 221 of their 424 cells over 3 m, the highest 8.70 m at (−13514, −13526), 39 m from
  the sea, and Bocca di Magra's beach 62 of its 246, up to 5.25 m (2026-11-17). On the shipped
  coast's 8 areas (5,310 cells, the nine tiles) 320 of the 5,068 cells over 2 m from the coastline
  stand over 3 m (6.3 %), the highest the same 8.70 m (2026-12-09). Reshaping them by hand would
  be no survey's ground, so `coast-sea.map-test.ts` holds the 242 cells within 2 m of the
  coastline at 0–3 m, as the sand, and pins the rest: at most 7 % of them over 3 m and none over
  9 m.
- **Marina di Carrara's beach stands on the 10 m DTM, and its ground is held to the beach face.**
  East of the Parmignola the coast is Tuscany's, in Carrara, where no LiDAR flew: the terrain is
  Massa-Carrara's 10 m DTM, bent onto the 2021 surface model, which reads the waterline's cells
  down to −1.05 m and the dunes and the bathing establishments' terraces 40–150 m back up to 3.6 m
  (277 of the beaches' 12,377 sand cells under 0 m and 209 over 3 m before `floorBeaches`:
  [Checks and tools](#checks-and-tools)). The build lifts the ground under every sand and pebble
  area to the beach face (0 m at the waterline to 0.6 m 7.5 m in) and trims sand within 200 m of
  the shore to 3 m where it stands under 4 m: the wet band at the 4 m grid is one cell wide (95 sand cells wet in 12,377, 0.8
  % against 3.3 % on the test region), and the road claims over the beach keep 25 cells at
  3.05–3.25 m, which the check excuses. Ameglia's pontoon 1382979303 cannot be walked onto (its
  end stands 2 m short of the bank, [Checks and tools](#checks-and-tools)).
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
- **Roads are profiled, not copied.** Road surfaces follow the LiDAR within 0.5 m on Monzone's
  provincial roads (90th percentile), but the steep lanes of the hill villages are steeper than
  the 15% class limit and are fitted up to 3 m off the terrain there. Bridges come from the OSM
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
  off the centreline, and held it at the road's level. 30 nodes, all between a road and a water, lie more than 5 m farther from the LiDAR since the
  cores narrowed ([What growing a region changes](#what-growing-a-region-changes)); the stream's
  surface is a follow-up.
- **A run-out with no track past it goes straight on.** Past a terminal the run-out follows OSM's
  track beyond the play area as far as it runs in the built terrain's box, then straight and level
  along its heading ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)). A terminal on
  the box's own edge (Cesena's four, the L's two) has none: its run-out crosses the apron (the
  edge's heights drawn on outward, which only a track square to the edge would lie on) straight on
  at its level, and the render draws the rails where the trains ride: Cesena's at most 0.7 m over
  that ground, the L's 8.1 m under it 180 m past Equi Terme's end of the foot, (2400, 988.1), 10.3°
  off square along its hillside, and 8.8 m over it past the leg's north end, (−1859.5, 3900). A
  run-out is profiled on its own, so the line in play keeps its profile: by Rometta the grade turns
  from −6.1‰ to −24.8‰ at the terminal (the ground beyond falls 2.4 m in its first 100 m), OSM's
  line beyond meets the CTR's 0.7 m off, a 4.1° turn there, and over the drawn run OSM's polyline
  kinks 4–7° every 30–60 m, its tightest 20 m chord a curve of 152 m (Rometta's terminal, before
  Aulla's part carried the line on in play). The Pontremolese's north ends lie on the box's edge,
  so their trains run straight on past y 13000. Nothing lowers the ground under a run-out's bridge
  or draws a portal at a run-out's bore within the drawn run (`DRAWN_RUN`, 192 m): Lunigiana's
  run-outs cross their bridges 831 m or more past their terminals, but the westbound track's past
  the west edge (−19751.5, −4562.6), lines 2's and 5's, comes out of its bore 161 m on, inside the
  drawn run, with no portal there (2026-11-21, since Sarzana's part; no map had one before). Every
  cut end in play that OSM's rail carries on is profiled and carved, not a line's terminals alone.
- **A terminus is a buffer on through track.** A line ends at a terminus where OSM's train routes
  start or end, at a piece end; the map holds the one at Aulla Lunigiana's track 4, where the track
  runs on past the buffer stop as the Lucca branch to the north throat, a loop no train drives. A
  stop where a route ends mid-piece is no terminus (the Pisa => Aulla Lunigiana route ends at track
  5's stop, which sits at no piece end), and a buffer stands where the track runs on
  ([section 9](#9-the-railway-railwayts-platformsts-rail-clearts)).
- **Junction profiles disagree.** Each road's profile is a line, flat across its ribbon, so where
  two roads overlap their surfaces differ: by more than 0.15 m at 16% of the overlapping points
  and up to 2.9 m (measured over 6,000 of them). The ground the wheels and feet stand on
  (`groundZ`) blends the overlapping surfaces, so it stays continuous, while each ribbon is drawn
  at its own profile: under the highest drawn ribbon a wheel sits more than 0.3 m low at about 2%
  of the points inside two or more carriageways, up to about 2.7 m (a residential lane over the
  Via di Ugliancaldo near (4188, 1477)). Tyre marks lie on the highest ribbon within 3 m over the
  wheel (`drawnZ`), so one in a tunnel stays on its floor, not on the hill above. A road's centre
  and edge lines read its own ribbon alone, so at a junction another road's ribbon standing higher
  covers them: over the whole map, at the centroids of the lines' triangles, at 4,744 of 849,105
  points (0.56%, on 448 roads, up to 1.59 m), and round Fivizzano's two mouths at 12 and 13, up to
  1.1 cm ([architecture.md](architecture.md#roads-at-grade)). A bridge that runs into a tunnel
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
- **Roofs are procedural** (`src/render/roof.ts`: hip roof when the footprint nearly fills its
  minimum-area rectangle, flat otherwise): the CTR gives eave heights, not roof shapes. Small
  units (stairwells, extensions) are separate buildings, so roofs step where the real ones do,
  but every unit gets its own roof.
- **The surveys are of 2019 and 2009** on lucido (the DBT of 2010 joined with Pontremoli's part,
  #24) and map the villages, the settled valleys and the Carrara side; OSM fills the rest (448
  buildings on lucido alone: huts, quarry sheds). On Fivizzano the 2019 sheets map 11.3% of the play
  area (16.42 of 145.82 km²) and none of Sillano Giuncugnano's, and the DBTs of 2011 of Minucciano
  and Giuncugnano 4.21 km², 3.29 of it beyond the sheets; OSM fills the rest, 794 buildings at their
  `height` tag or the default 6 m. On Fosdinovo the 2019 sheets map 8.4% of the play area (7.10 of
  84.98 km²; 11.2% of the comune of Fosdinovo, where the issue counted 14%), the 2009 sheets its
  south-east round Castelpoggio (661 buildings) and the NC5 Liguria's comuni (561); OSM fills the
  rest, 1,528 buildings. On the Cisa's part no sheet of the 2019 CTR maps the ground
  (`pnpm coverage cisa`: 0.00 km² of its 130.38), so its buildings are the CTR 1:10 000 of 2010's,
  from 10 sections, and OSM's where those map none. Two sources' buildings meet where one's mapped
  area ends, and one sharing
  less than half the smaller one's area with the other's stands beside it: OSM's shed 700765347
  stays, 41% of it over the CTR unit −284056252255569 ([section 3](#3-features-featurests)). Road
  widths fall back to the class width where no survey has a road surface (6 of the SR445's 12 pieces
  on lucido keep its `lanes` width, 7 m), and a surface that spans several streets lends its name to
  all of them.
- **The older surveys draw less.** The 2009 sheets draw no garages, and their ruins as lines: the
  map reads the closed ones as ruins (35 on lucido, 4–263 m², all at the 2.5 m default, as they
  carry no elevation) and leaves out the open wall stubs. A sheet's mapped area replaces OSM's
  buildings in it with those surveyed in 2009: of the 33 OSM ruins among the 155 OSM buildings they
  replace, 16 stand inside a 2009 ruin, and of the other 17, 13 lie within 10 m of a wall stub and 4
  by none; 29 of the 155 overlap none of the map's 175 buildings of 2009 (26 tagged `building=yes`,
  13 of them with a `ruins` tag, 2 `building=ruins` and 1 `residential`), built since, ruins, or
  OSM's errors. Of the map's 140 units from the 2009 sheets, 130 (92.9%) take their height from the
  eave; the other 10 stand at their kind's default. The DBT counts a bell tower as a tower however
  its use is coded (Pontremoli's 2019 sheets call the 3 they share with it churches), and its
  residual is fitted at Pontremoli alone. The CTR 1:10 000, which maps all of Tuscany, merges
  terraces into one unit and lies about 1.9 m off the 1:2000, so a part lists it only where nothing
  finer maps its buildings (Pontremoli's 9 sections, on the ground the part adds).
- **Facade styles are a judgement.** The stone cores are discs traced by eye on the orthophoto;
  many old houses in the cores are plastered in reality, and a whole hamlet of up to 200
  buildings takes one style.
- **City walls are never built.** The build reads `barrier=wall`, `guard_rail` and `natural=cliff`
  as barriers (`extractBarriers` in `features.ts`), not OSM's `barrier=city_wall`: the 28 city-wall
  ways in play, 3,242 m (Sarzana's about 0.93 km, Caprigliola's 0.76, Fosdinovo's 0.54,
  Sarzanello's ring 0.36, Santo Stefano di Magra's 0.33, Monti's 0.09, Forte Bastia's 0.08 and
  Bolano's 0.07; 2026-11-21), are no walls on the map. The renderer draws no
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
  holds no water (the intermittent pond at Prati di Campocecina), nor does a pool with no node all
  four of whose cells are water (the pool on the Canale Doglio). The intermittent Bozzetti pond is
  always full; under Fivizzano's Arlia power station forebay and a pond on a slope the LiDAR reads
  no hollow either, and its 7 × 9 m pond by Pieve San Lorenzo and, on Aulla's part, two pools on
  the Torrente Arcinasso have no such node, so they hold none ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). The river polygon OSM
  draws by the Tassonaro's mouth, the edge of the Aulella's bed, follows the Tassonaro and its
  tributaries, as no piece of the Aulella, 122 m west of it, runs through it. A river polygon's
  water is its river's depth, so on Cesena's Savio, whose catchment the map holds only 4.7 km² of,
  it is a few centimetres deep: of the 5,114 cells of 4 m whose centre lies in its polygons, 60.1 %
  hold water at the mean flow and 68.0 % in a spate (`waterUnder`, 2026-11-07; 59.5 % and 67.8 %
  while it held 2.95 km², before the Cesuola's 1.74 km² of the town drained to it, [section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts); an earlier count, whose
  method is not recorded, gave 54 % and 62 %).
- **Land cover is 1:10 000.** The UCS polygons (0.5 ha minimum) generalise the edge between rock,
  pasture and wood, and their woods take in the gardens and sheds on a hamlet's edge.
- **Tree species are drawn, not mapped.** No open source maps them tree by tree: each tree's comes
  from its land cover, height and aspect by the forest inventory's shares (`speciesAt` in
  `src/render/trees.ts`), so a beech wood or a chestnut grove has its mix, not its edge. On the
  built map the beech's share of the woods' trees is 0% below 400 m, 1.3% at 400–800 m, 17.6% at
  800–1000 m, 57.8% at 1000–1200 m, 89.5% at 1200–1400 m and 98.7% at 1400–1600 m, against the
  inventory's 0, 0–1, 16, 55, 89 and 100% (`trees.map-test.ts`); the oaks' 31.6% below 200 m, 34.1%
  at 200–400 m, 18.4% at 400–800 m, 18.0% at 800–1000 m and 11.1% at 1000–1200 m against its 39, 26,
  18, 23 and 10%. The hop-hornbeam and the riparian
  trees draw as chestnut, and the black pine and Douglas fir of the plantations as the conifers'
  cone. Liguria's woods come through `UCS_CODES` too (3111–3115 as `forest`): Sarzana's part's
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
  `OFF_MAP` brings in: 199.9 km² at the gauge's sample, 202.5 at Fivizzano's west edge (x −5300) and
  318.5 at its mouth in the Magra at Aulla, as the gauge's delineation is larger than the DTMs' (the
  10 m DTM's basin at Soliera is 200.73 km², and 319.3 above the mouth: the map reads within 0.4% of
  it at both). Above the Rosaro's mouth the Aulella carries what the map's own D8 gathers and the
  Fosso Carpineto's 1.7 km² from beyond the notch at x 6000, 43–61 km² from Codiponte to the
  Lucido's mouth below Gragnola (it ran 1.39 m deep there in a spate with 41–60). Before #17 it ran
  about
  2.5 m deep there, as lucido added the 161 km² beyond its edge at Gragnola, the Rosaro's catchment
  among them, which joins only at Soliera.
- **The streams from beyond the grid come in at one point each** (`OFF_MAP` in
  `off-map.ts`, issues #19, #22, #23, #24 and #25): what a D8 on a 10 m DEM brings across the
  grid's edge down each, and down the streams that join it before the play area, enters at one water
  sample of it 12 m inside the edge, so those tributaries carry only their own area in the map until
  they join it: the Fosso Carpineto 1.7 km² over the notch's edge at x 6000, and since Pontremoli's
  part (the box and the notch it filled moved the old entries inside the grid, where the Magra's
  418.2, the Torrente Bagnone's 58.7 among them, and the Vara's, the Durasca's, the Cambertano's and
  the Gorda's came in nowhere) over the north edge at y 26000 the Magra 54.1, the Verde 47.5, the
  Magriola 22.8 and the Pilaca 3.0, and over the west edge the Vara 552.6, the
  Gordana 37.6, the Teglia 13.3, the Orsara 9.5, the Betigna 7.5 and the Durasca 7.2, until the
  Cisa's part (issue #25) grew the grid to x −28800 and y 35000 and made the y 26000 heads and the
  x −24700 ones the grid's own ground: over the edges at x −26000 (y 10000…26000) and x −28800
  the Gordana 31.3, the Teglia 10.3, the Betigna 4.6, the Orsara 3.3 and the Verde 1.9 come in
  now, and the Vara's 552.6 and the Durasca's 7.2 stand; the Taverone's
  55.2 and the Rosaro's 9.5 came in across the notch north of y 14000 until Comano's part (issue
  #23) made it ground, and the Taverone and the Rosaro are the grid's own now. The Magra rises in
  the grid, crosses y 26000 with 53.96 km² and y 3900 with 929.95 (929.03 with the coast's part,
  before the Cisa's, 930.06 with the Cisa's,
  before the coast's, 929.14 before both; the 10 m DTM's 930.5; the gauge at
  Calamazza is quoted at 932, not verified), the Torrente Bagnone meets it with 59.9 (the Autorità
  di bacino del Magra gives 59), and the Taverone crosses x −4500 with 68.17, reads 86.78 at the end
  of 700556145 (the DTM's 86.7, the Autorità's 87.2) and meets the Magra with 122.25
  ([water.md](water.md#depth-and-current)). The Magra meets the Vara at Fornola with 956.9 and
  crosses y −8500 with 1,636.16 and reaches the sea with 1,690.33 (1,635.2 and 1,689.4 with
  the coast's part, issue #21, before the Cisa's; it left the play area at y −8500 with 1,632.09
  with the Cisa's part, issue #25, before the coast's, 1,631.17 with Pontremoli's part and 1,632.99
  before it), where the Autorità di bacino del Magra gives its basin about 1,700 at the mouth.
  Before Bagnone's part the heads came in
  over y 13000 with what a D8 gave the ground north of it alone, and the map's 4 m D8 drained 6.8
  km² of land by that edge out across it, which on the 10 m DTM came back in with the rivers (3.4 by
  the Taverone, 1.5 by the Magra, 1.35 by the Rosaro): the Taverone read 82.5 and the Magra 918.0 at
  y 3900. The Vara and the streams over the west edge (issue #20, remeasured with issue #24 at x
  −24000 and −24700 on Liguria's DTM averaged to 10 m, the Toscana 10 m DTM and OSM's water burned
  in) leave out the streams under 1 km² (the Fosso di Cambertano's 0.91, the Torrente Dorgia's 0.93
  and the Caprio's 0.8), the Torrente Cappelletto's 1.30, an unnamed stream's 5.2 and the Pilaca's
  second arm's 2.0 that have no piece in the play area to carry them, the 3.7 km² over the south edge and the 0.6 over the tiles' south edge
  east of x −10000 ([section
  6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **Fivizzano's permanent edges cut the Serchio side.** Its edges in Minucciano and Sillano
  Giuncugnano face the Garfagnana, which no part of Lunigiana takes, and the roads there belong to
  its network, not to a line a rectangle can follow: 14 roads leave the play area there and come
  back (towards Minucciano town, Sermezzana, Varliano, Piazza al Serchio and Ponteccio), each capped
  where it leaves, and Sermezzana (148 buildings, 90 m outside) and Capoli (47, 140 m) lie whole
  outside (`pnpm footprint-check fivizzano`, [Adding a part](#adding-a-part)). The two Lucca
  rectangles keep Pieve San Lorenzo, Novella, Renzano, Magliano, Varliano and Montale whole.
- **Fosdinovo's permanent edges cut Carrara.** Its edges in Carrara (y −6100 for x −4600…−4000,
  x −4000 up to the line 1 km beyond the comuni, and that line) face Carrara's side of the Apuans,
  which no part of Lunigiana takes: Castelpoggio's houses run on in a chain to Noceto, whose 163
  buildings cluster 147 m past the south edge, Via Giacomo Ricci (61316266) loops out 583 m across
  y −6100 to Noceto and back, capped where it leaves, the Ruschetti locality and 5 houses stand
  104–111 m past x −4000, and the SP73 leaves once, at (−4000, −5563), toward Gragnana (`pnpm
  footprint-check fosdinovo`, [Adding a part](#adding-a-part)).
- **The seams to come are edges until their parts join.** Today those are Pontremoli's north and
  west edges, y 26000 (#25) and x −24700 (#26). The coast's part (#21) joined y −6100 for x
  −11500…−4600, x −11500 south of y −6100 and y −8500 east of x −15000 (2026-12-09): 83 of the 132
  buildings of a cluster by Caniparola stood inside y −6100, the A12's two carriageways left across
  y −8500 at x −12446 and −12435, and many of the 70 drivable roads that left Sarzana's part and
  came back did so across x −11500 south of y −6100 and y −8500 east of x −15000 (`pnpm
  footprint-check sarzana`); the A12's carriageways run whole across y −8500, a chain of 22.5 km
  where it was 16.0. Aulla's part joined x −5300 north of y 3900 and y 3900 west of it to x −11500
  (#19), where Rometta's station, the Aulella and the Bardine had met the edge, and Sarzana's x
  −11500 north of y −6100, where Canepari's houses reached within 1 m of the edge, and y 3900 from
  x −21568.6 to −11500, where the A15's carriageways left at x −14627 and houses by Casa Borsi stood
  astride it (#20), and took in Bolano's land north of y 3900 that Aulla's mask had left out; on
  2026-11-16 the critic had found the SP14 looping 928 m out across that mask and back west of
  Podenzana, and houses by Il Bosco astride it. The y 13000 edge, where Baccana's houses reached
  within 12 m of it, 30 of Villa di Panicale's 123 stood inside it, the SS63 crossed it three times
  (out at x 4441, back at 5106, out again at 5323) and the A15's carriageways, the SS62 and the SS
  665 left across it (`pnpm footprint-check aulla`), has joined along its whole length: Bagnone's
  part for x −13500…−4500 (#22), Comano's east of x −4500 (#23, 2026-12-08: the SS63 runs on across
  it into Comano's part) and Pontremoli's west of x −13500 (#24, 2026-12-09).
- **Sarzana's permanent edges cut La Spezia's and Lerici's suburbs.** Its edges along La Spezia's
  border and Lerici's at x −17000 face the Gulf of La Spezia's towns, and the 1 km line round
  Follo and Calice al Cornoviglio the rest of the Val di Vara, which no part of Lunigiana takes
  (mask R′, the user's choice, issue #20; [section
  2](#2-projection-and-play-area-geometryts-play-areats)). The footprint critic
  (`pnpm footprint-check sarzana`) found 11 places within 300 m of an edge that is no seam, 107
  clusters, 70 drivable roads that leave and come back, 12 path notes and 6 unresolved roads (the
  A12's two carriageways north toward Brugnato, which leave across y 3900 west of Aulla's mask,
  and south across y −8500, an unclassified road north of y 3900 and the SP15 west of x −23100);
  the one large cut is Termo's ribbon of houses at La Spezia's border, 735 of its 1,549
  buildings inside, which the user chose not to bend the mask round. La Spezia's 0.18 km² by
  Carozzo play, where the mask bends out for its hamlet.
- **Bagnone's temporary edges cut villages until their parts join.** The part's east edge at x
  −4500, kept at the user's choice over moving it to x −3900 (+7.8 km²), left Tavernelle (184
  buildings in its cluster, 57 inside, a house 2 m from the edge), Taponecco (115 buildings, none
  inside) and Varano (112, none inside), 101, 104 and 176 m east of it, to Comano's part (#23), and
  the SS 665, the SP22bis and the SP75's branch left across it and came back, the SS 665 1,865 m
  out. Comano's part joined it (2026-12-08): the three villages play whole, with traffic, parking
  and districts of their own (`map.map-test.ts`'s `VILLAGES`), and the roads cross the seam as
  roads, the SS 665 (way 542096995, 1147454166 and 1147454170) three times, at y 15015, 15415 and
  13605, with no cap on either side. Its west edge at x −13500 left Filetto 41 m west of it,
  Mocrone's 102 buildings (55 inside) cut 1 m from it and Gigliana's SP33 out 2,732 m, to
  Pontremoli's (#24), which joined it (2026-12-09): Filetto, Mocrone and Gigliana are districts of
  their own, and the SP33's piece in Bagnone's part (way 43979562, 11 vertices) is whole now, 263.
  Its north edge at y 26000 leaves paths out 4,421 m, to the Cisa's (#25), and two tracks ran out
  across x −13500 at y 23770 and 25969 (`pnpm footprint-check bagnone`, [Adding a
  part](#adding-a-part)). Along the ridge the mask follows OSM's regional border, so Emilia's 11.66
  km² of the rectangle is terrain only, its cirque lakes (Sillara, I Lagoni, Lago Scuro, Lago del
  Bicchiere, Lago Guadine) among them.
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
  comano`, [Adding a part](#adding-a-part)).
- **Pontremoli's west edge is temporary, its south edge's loop into Calice al Cornoviglio
  permanent.** The part has no mask, so its edges are straight: x −24700 waits for Zeri's part
  (#26), the north edge, y 26000, became a seam with the Cisa's part (#25) and Bagnone's, and the
  south edge west of x −22056.2 faces Liguria's Calice al Cornoviglio, which no part of Lunigiana
  takes (`pnpm footprint-check pontremoli`, [Adding a part](#adding-a-part)). The critic found 16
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
- **The Cisa's edges cut Emilia's farm tracks, and its west and south-west edges are temporary.**
  The mask follows the regional border with three kinds of bend (the part above), so what the
  runbook's footprint critic found there stays where no bend reaches it (`pnpm footprint-check
  cisa`, 2026-12-10, [Adding a part](#adding-a-part)): 319 places and 7,783 buildings in OSM's
  extract, 9 places within 300 m of an edge and 2 clusters of 5 buildings or more (the Passo della
  Cisa's, 5 with 1 inside and 5 with none before the bends, wholly inside after them), 11 drivable
  roads that leave and come back and 62 paths, footways and steps that do, 4 roads and 1 path
  that leave and reach the extract's edge without coming back. Of the 22 drivable re-entries the
  first mask left, 13 within 150 m of the border, all tracks, the bends joined, and 11 stay: the
  track 87420297 at the pass, 6 m out and crossed by the Cisa's own bend; six long loops into
  Emilia, 85486814 (1,580 m out, up to 537 m past the border), 1567885209 (1,688 and 626), 87443717
  (4,130 and 774), 70598529 (3,693 and 809), the SP108 at the Passo di Cirone (2,815 and 517) and
  the SP39 with 85486814 by Brattello (1,402 and 292), the user's choice to leave cut, each capped
  where it leaves; and 4 loops on the south edge west of x −24700, which join Zeri's part (#26),
  like the west edge, x −28800 for y 26000…28133.5.
- **The steep tracks' profile fit departs from the LiDAR, by up to 44 m on Apella's.** A road or
  track is profiled to its class's grade ([section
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
- **Three of Sarzana's villages are out of the traffic's reach, and two out of the check's.**
  Valeriano (Vezzano Ligure, OSM 1221791152), Canarbino (Arcola, 8631872422) and Monti di San
  Lorenzo (Lerici, 1724215146) stand 508.3, 257.1 and 738.0 m from the traffic graph: their roads
  are networks of their own that reach the rest only past the play area, Valeriano's through La
  Spezia (leaving it at (−22485, −2486) and (−22558, −2144)), Canarbino's at (−17903, −7394) and
  Monti di San Lorenzo's at (−16936, −8118), on the mask's edge by x −17000, so no car
  reaches them, and `map.map-test.ts`'s `VILLAGES` leaves them out; the mask would have to bend
  round their link roads. Vecchietto and Casa Borsi, 103.0 and 91.2 m from traffic, past the
  check's 80 m, are left out too, as Aulla's Barco was.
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
  count, 90.7% (2026-11-21, [section 12](#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **The SP57's hairpin below Ponzanello is the steepest secondary road.** Way 706390974 climbs 16.7%
  over 4 m (the build's summary) and 15.9% over 8 m at (−10485, 217), within the 1.5 × 10% the fit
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
  centreline (every 2 m along it): on 2026-12-09, before the Cisa's part, such walls stood 1.0–1.1
  m from 28 of Lunigiana's drivable roads and 14 of Cesena's (not counted again). A footprint the
  corridor only reaches, with no cell centre inside it, is carved padded since the Cisa's part
  (issue #25), which closed the one case the check met, 0.9965 m at Toplecca. Padding the cut
  ones as the arch corridors are would reshape the houses drawn ([section
  10](#10-collision-walls-wallsts-parapetsts-deck-wallsts)).
- **Emilia-Romagna's DTM answers outside Emilia-Romagna.** Its WCS gives 0 m over the sea and a
  smooth surface of its own over Liguria and Tuscany, not no-data, so the terrain chain's last
  step fills any cell a part's sources leave empty, anywhere, and its error for a cell no source
  covers never fires there: on the retired coast test region's first fetch it filled 1,374,110 m²,
  down to −71.8 m, a pit 38 m deep ([section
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
- **The Magra reaches the sea 0.4 % under its basin, and the coast's edges bring in no stream.** The
  Magra meets the sea with 1,691.2 km², where the Autorità di bacino gives its basin about 1,698.5
  at the mouth ([section 6](#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)): the
  retired coast test region read 6.06 km², its own ground alone, and the shipped map's catchments
  carry the whole basin down from Aulla's heads. The grid's open edges by the coast, x −4000 for y
  −16000…−8000 and x −16000 for y −14000…−10000, are crossed by 10 streams OSM maps; only the
  Torrente Carrione comes in, at (−4000, −10596), and it meets the sea at (−5128, −12379), 2.2 km
  outside the play area, and the other 9 flow out, so `OFF_MAP` has no entry for the coast.
- **Micro-mapped knots break the level rule.** Where OSM maps a path's bridge or tunnel too short to
  clear what it crosses from its ends at grade, the two ways stay within 2 m (`levels.map-test.ts`
  leaves out those no fit of the path pass could clear); the steps' bridge 717897184/1065384887 at
  (−16438, 5072) is `deckEndsShut`'s known one ([Checks and tools](#checks-and-tools)).
  Lunigiana's [1311831119, 1311831121], which `KNOWN` listed, clears 4.0 m since the path over the
  bore is fitted from its clearance before the approach out of it (issue #20), and `KNOWN` lists
  two knots no fit can part since that round, 717088457 over the footway tunnel 717088463 by Aulla
  and 1419380935 over Vezzano Ligure's subway 1419380923 (above).
- **No licensed photo shows most of the coast.** Regione Liguria's AGEA orthophotos name no
  licence and Regione Toscana's flights reach only 300 m into Liguria at Marinella, so the sand's,
  the sea's and the foam's colours are measured at Marinella's east end and the Tuscan beach beside
  it, and the beaches of Fiumaretta, Bocca di Magra and the coves under Montemarcello are drawn
  from Spiagge's and OSM's outlines alone, unchecked by eye.
- **Re-downloading changes the map.** `pnpm fetch-osm <part>` pulls current OSM edits;
  `data/raw.lock.json` pins the inputs the map is built from.
