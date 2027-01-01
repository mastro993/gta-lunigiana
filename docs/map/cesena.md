# Cesena

Cesena is a separate experimental regional map; it loads instead of Lunigiana, not alongside it.
The [pipeline](pipeline.md) and the rest of these docs describe Lunigiana unless a Cesena
difference is noted here.

## Selection

The title card links to `?map=cesena`; an omitted `map` selects Lunigiana. `src/maps.ts` validates
the name before download, and the boot host updates the title and credits. Switching maps reloads
the page and starts a fresh world. The links preserve an explicit seed.

## Extent

`region.ts` centres Cesena at latitude 44.1391, longitude 12.2429, with one part, `cesena`: the
local rectangle −10000 to 19000 m east-west and −24000 to 10000 m south-north, played whole. Its 29
by 34 km continuous area runs from the Adriatic coast through Cesena and Cesenatico to Mercato
Saraceno.

## Accepted sources

OpenStreetMap (ODbL) supplies roads, buildings, water, land use and names. `pnpm fetch-osm --region
cesena` pins its one part's extract, `data/raw/osm/cesena.osm.gz`, with the same API fetcher, which
splits a box the API refuses as too large. Regione Emilia-Romagna's [DTM 5x5 - ultima
edizione](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/altimetria/layer-2)
is accepted under the catalogue's CC BY 4.0 licence. `pnpm fetch-rer --region cesena` checks that
licence and requests WCS coverage `DTM5X5_RDN32_RMD` in bounded EPSG:4326 GeoTIFF tiles, which it
mosaics into the terrain raster. The pinned `data/raw/cesena/source.json` records each request and
the raster SHA-256. `loadGeoDtm` rejects incorrect CRS, incomplete coverage and invalid or missing
heights instead of inventing terrain.

The region's land use of 2023 (CC BY 4.0) draws the fields, the orchards and vines, the olive groves,
the meadows, the woods, the scrub and the badlands OSM leaves bare ([Land cover round
Cesena](sources-land-cover.md#land-cover-round-cesena)). `pnpm fetch-rer --region cesena landuse` pins
it, `data/raw/cesena/uso-suolo.json.gz`.

Meta and WRI's CHMv2 (CC BY 4.0) says where the trees stand and how tall they are ([Canopy height
where no LiDAR flew](sources-land-cover.md#canopy-height-where-no-lidar-flew)). The same command pins
it as the map's canopy, a file a tile, `data/raw/cesena/canopy/<i>_<j>.bin`; `pnpm fetch-rer --region
cesena canopy` fetches it alone, and only the pixels its files lack.

Arpae Emilia-Romagna's [sub-basins of the surface water
bodies](https://servizi-gis.arpae.it/server/rest/services/Geoportal/ACQUESuperficiali/MapServer/24)
(Sottobacini dei corpi idrici superficiali, Piano di gestione 2021) are accepted under their CC BY
4.0 licence for the catchments the rivers bring from beyond the map ([Rivers from beyond the
map](#rivers-from-beyond-the-map)). The map service states no licence: the dataset's page in Arpae's
open data catalogue did ([its copy of April
2026](https://web.archive.org/web/20260412055245/https://dati.arpae.it/dataset/arpa_acq_superficiali_bacini_dq60_pdg_21)),
and the catalogue no longer lists it. `OFF_MAP` lists the figures drawn from the sub-basins' areas,
so no input file holds them. The Autorità di bacino distrettuale del Po's 2025 monograph on the
Savio (CC BY 4.0) is left out: its 639.6 km² at San Carlo stand over the Annali idrologici's 585.8.

ISTAT's census of 2011 (CC BY 4.0) says which census sections are old and how many floors their homes
have ([The census of 2011](sources-surveys.md#the-census-of-2011)): OpenStreetMap dates no building
there and measures few. `pnpm fetch-istat --region cesena` pins its sections,
`data/raw/istat/cesena.json.gz`.

## Excluded sources

The Tuscany CTR, LiDAR and UCS inputs do not cover Cesena and are not reused there. No other
terrain, building or imagery source is included for Cesena.

## Build

`pnpm map --region cesena` writes only `src/sim/map/cesena.bin` and its 255 tiles and overview in
`src/sim/map/cesena/` (tile indices i −5…9, j −12…4), using the same profiles, collision, road
graph, parking and packed format as Lunigiana. The source terrain has 5 m cells; resampling onto the
game's 4 m grid does not make it a finer survey.

## Rivers from beyond the map

The Savio, the Borello, the Uso, the Marecchia, the Mazzocco and the San Marino come in over the
map's south and west edges with the catchments `OFF_MAP` lists for Cesena ([Streams from beyond the
grid](water-carving.md#streams-from-beyond-the-grid)): what Arpae's sub-basins hold where each ends,
less the map's own ground there (the Uso's, its first sub-basin's ground past the edge). So the
Savio drains 556 km² below the Borello's mouth, and the Marecchia 462 below the San Marino's. Their
flow per km² is the Aulella's at Soliera, as every river's is
([Catchments](../water/depth-current.md#catchments)), more than Romagna's drier hills give.

## Rail

The shared railway pipeline uses Cesena's OSM tracks and platforms, with no Tuscany survey tracks or
Gragnola-specific layout corrections. The bundled Cesena map is rebuilt when the shared packed
format changes, so both regional maps use the same decoder.

## Features

The roads take the classes Lunigiana's do ([Features: roads, rail, barriers, POIs](features-roads.md)): the SS726 Secante
(Via Ugo La Malfa) is the region's trunk road, its 27 slip roads primary, and the secondary roads
keep their class. Its 80 roundabout ways, which carry no `oneway` tag, are oneway as OSM implies.
Cycleways are walkable paths. OSM building height tags are used where present, otherwise a home takes its
floors from [the census](building-types.md#the-census) and any other building its type's height. The
old houses are plastered under tiled roofs, not Lunigiana's bare stone and slabs
([Recipes](../architecture/render-buildings.md#recipes)). Road widths use class defaults, or on the main roads their `lanes` width: the
Secante's `lanes=2` makes it 7 m, not trunk's 8.5 m, and 58 of the 148 secondary pieces take 3.5, 7
or 10.5 m. The Savio's width is the median of perpendicular cross-sections through its OSM bank
polygons (each piece the play area's outline keeps of a way on its own: way 1029104404's two are
13.8 and 14 m), not the mountain-stream fallback. Neighbourhood labels come from OSM place nodes,
without Monzone's hand-placed districts or stone cores: the census says which quarters are old.

The trees stand where they do in the real place, in the gardens, avenues and car parks, on the
Savio's banks and along the plain's ditches, by Lunigiana's rules
([Trees](graph-trees-spawns.md#trees)). Their kinds are Romagna's own (`src/render/cesena-kinds.ts`,
[On Cesena's map](limits-buildings-water-trees.md#on-cesenas-map)): oaks on the hills' sunny faces
and hop-hornbeams on the shady ones with a chestnut here and there, poplars, willows and robinias
along the Savio, pines in the coast's pinewoods, black pines in the hills' plantations, and out of
the woods what Romagna's towns plant, never the chestnut.

## Start

The build puts the player on a clear sidewalk along Via Roversano, on the east approach to Ponte
Vecchio. The nearest level civilian spot within 25 m always gets a Panda, whatever the seed. Police
and station parking use Cesena's mapped Carabinieri headquarters (the Compagnia, POI 806564311,
which the map names as `spawns.police`: the game parked them by the first police POI, the
Commissariato 1.9 km away, until the build named it) and railway station.

## Checks

`src/tools/__tests__/cesena.test.ts` checks landmarks, connected networks, the outdoor spawn, the
guaranteed nearby car and deterministic simulation startup. It reads its buildings and road lines
from the tile round the start, near Ponte Vecchio, and fails when it reads none, so its checks
cannot pass on nothing. `cesena.map-test.ts` (`pnpm test:map`) reads Cesena whole
(`wholeMap("cesena")`, the vectors joined from the tiles) and checks that every road has its line (2
vertices or more, a z per vertex), that the traffic graph reaches Cesena, Cesenatico and Mercato
Saraceno, that every piece of the Savio is over 8 m and at most 120 m wide, every stream `OFF_MAP`
brings in reading its area, what the Savio, the Borello and the Marecchia drain, no fork's arms
carrying more than its river (but on the plain by Cesenatico, where D8 runs the first 45 m of the
arm 141819343 backwards into the Mesola del Montaletto, so both count the 33 km² of the canal that
joins it there), the clearance under every road bridge, and the Secante and its slip roads: trunk
and ramps, in the traffic graph but no Ape's lanes, off the walk graph and with no parked car by
them. Run `pnpm check` after a build. Preview the map with `node src/tools/preview-map.ts 0.04
-10000,-24000,19000,10000 .research/cesena-preview.png --region cesena`. Repeat builds must have
identical decompressed hashes, as for Lunigiana.
