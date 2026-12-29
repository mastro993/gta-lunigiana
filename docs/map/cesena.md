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
heights instead of inventing terrain. The region's [DBTR building volumes
(UVL_GPG)](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/cartografia-di-base/database-topografico-regionale/immobili-e-antropizzazioni/edificato/layer-6)
are CC BY 4.0. Their queried heights supplement OSM for the Rocca's curtain walls and one keep, the
main railway station building, and the two open roofs at the Manuzzi. These are approximate volume
heights, not facade measurements. The build reads the matched values from the source table without
a network request. The Manuzzi's two surveyed open roofs retain their mapped outlines and draw
above the ground instead of standing as solid buildings. Open roofs do not replace the land cover
used to scatter trees.

## Excluded sources

The Tuscany CTR, LiDAR and UCS inputs do not cover Cesena and are not reused there. The DBTR volumes
do not supply architectural details, and a single sample from a larger complex is not applied to
the whole building.

## Build

`pnpm map --region cesena` writes only `src/sim/map/cesena.bin` and its 255 tiles and overview in
`src/sim/map/cesena/` (tile indices i −5…9, j −12…4), using the same profiles, collision, road
graph, parking and packed format as Lunigiana. The source terrain has 5 m cells; resampling onto the
game's 4 m grid does not make it a finer survey.

## Rail

The shared railway pipeline uses Cesena's OSM tracks and platforms, with no Tuscany survey tracks or
Gragnola-specific layout corrections. The bundled Cesena map is rebuilt when the shared packed
format changes, so both regional maps use the same decoder.

## Features

The roads take the classes Lunigiana's do ([Features: roads, rail, barriers, POIs](features-roads.md)): the SS726 Secante
(Via Ugo La Malfa) is the region's trunk road, its 27 slip roads primary, and the secondary roads
keep their class. Its 80 roundabout ways, which carry no `oneway` tag, are oneway as OSM implies.
Cycleways are walkable paths. The stone-paved outline of Piazza del Popolo around Fontana Masini
paints the square itself, not just its paths. The Rocca's mapped courtyard is cut out of its curtain
walls, not out of the separate tower roofs. OSM building height tags are used where present, then
matched DBTR heights, then existing defaults. Road widths use class defaults, or on the main roads
their `lanes` width: the Secante's `lanes=2` makes it 7 m, not trunk's 8.5 m, and 58 of the 148
secondary pieces take 3.5, 7 or 10.5 m. The Savio's width is the median of perpendicular
cross-sections through its OSM bank polygons (each piece the play area's outline keeps of a way on
its own: way 1029104404's two are 13.8 and 14 m), not the mountain-stream fallback. Neighbourhood
labels come from OSM place nodes, without Monzone's hand-placed districts or stone cores.

## Landmarks

The full map labels the Rocca, Piazza del Popolo, Fontana Masini, the Biblioteca Malatestiana, the
Abbazia di Santa Maria del Monte, Ponte Vecchio, the station, the Manuzzi, Teatro Alessandro Bonci,
Teatro Verdi and Parcheggio Piazza Aguselli when zoomed into the city. Their positions come from the
corresponding OSM features, not nearby road signs or similarly named sites in other towns.

The stadium's two OSM roof outlines draw at their surveyed elevations above the pitch and its
surroundings. The lower west tribuna is separate from the joined two-tier bowl on three sides.
Individual seats, yellow aisle edges, the Distinti lettering, roof edges and exterior concrete bays
follow the [club's views](https://www.cesenafc.com/en/society/stadium) and the [StadiumDB photo
gallery](https://stadiumdb.com/stadiums/ita/stadio_dino_manuzzi). The concrete stands, goal nets and
team shelters have collision. Exterior flights lead on foot from the concourse to the rear aisles
of the four stands; the same treads carry the player's feet and draw the steps. Wheels cannot take
those stairs. The west corner passages still reach the pitch without a fence along the home
sections. The concourse has collidable steel mesh panels and open gates toward Via dello Stadio,
Via Maratona, Piazzale Olimpia and the north forecourt. The fence style follows visible sections in
the photos; the full fence alignment, gate and stair positions, and seating details are approximate.
Canopy supports join the surveyed roofs to the stands, with the inner aprons set back to leave the
front rows uncovered. The four towers stand outside the terraces and light the pitch after dusk.

The Rocca's brick curtain and keeps replace the generic castle battlements with swallowtails and
add a patrol walk around the open courtyard, following the [municipal
exhibit](https://artsandculture.google.com/story/rocca-malatestiana-comune-di-cesena/gwVx3IUCoP0kIQ?hl=it).
Piazza del Popolo has [Palazzo Albornoz's loggia](https://cultura.gov.it/luogo/palazzo-comunale-2)
and clock. Piccolo Bar and Tre Papi have simplified glazed fronts and outdoor tables at their mapped
locations. The walking routes across Piazza del Popolo and Piazza Bufalini render in the colour of
the surrounding paving. The Biblioteca's Piazza Bufalini frontage follows the [published entrance
view](https://www.corrierecesenate.it/nuovo-ingresso-per-la-biblioteca-malatestiana/), with a
rusticated base and shuttered windows. The hilltop abbey has a raised nave and a tiled octagonal
drum over the presbytery, based on the [exterior view from Romagna
Tourism](https://romagnatourism.it/monumenti/madonna-del-monte).

The station keeps its mapped railway, platforms and nearby parking. It adds a paved forecourt and
a two-storey, hipped-roof frontage with pale arches, a brick upper storey and a clock fronton, based
on [ATRIUM's street view](https://www.guidaallacittadelnovecento.it/it/stazione-ferroviaria/).
Teatro Alessandro Bonci uses its mapped footprint and a recessed nine-arch portico, pale balustrade,
Ionic upper front and pediment based on the [municipal
exhibit](https://artsandculture.google.com/story/teatro-bonci-comune-di-cesena/cgVR41maWpDbIA?hl=it).
Teatro Verdi uses its mapped footprint and a simplified garden frontage with a stepped parapet and
an exterior stair based on the [published
view](https://viaggiart.com/cesena/teatro/12248/teatro-verdi.html). On foot the stair carries the
player up each tread to the landing, with solid railings and access from the garden at the lower end;
the theater interior is not playable.

These are original low-poly exterior models: dimensions not in the map data are approximate,
building collision footprints and access roads are unchanged, and interiors and retail signs are
not modeled. Piazza Aguselli is the [municipality's public
lot](https://www.comune.cesena.fc.it/articoli/mappa-dei-parcheggi/). Its two existing OSM surfaces
(`270556045`, `270556043`) keep their outlines and access from Piazza Aguselli streets; the painted
bay layout is approximate. Ponte Vecchio keeps its mapped drivable deck and approaches, with three
segmental masonry arches based on [published span and deck
dimensions](https://ilromagnolo.info/rubriche/luoghi/ponte-clemente-o-vecchio-a-cesena/). The arch
rise and stonework are approximations. Fontana Masini has a custom low-poly model aligned to OSM way
`354608075`. Its three steps, stone basin, corner tritons and two stacked bowls follow the published
descriptions from [Romagna Tourism](https://romagnatourism.it/en/monuments/piazza-del-popolo-cesena)
and [Il Romagnolo](https://ilromagnolo.info/rubriche/arte/fontana-masini-a-cesena/); no source mesh
or images are used. Walkers and vehicles collide with the clipped outer step, not the surrounding
paving. Sculptural details and heights are approximations, and the basin water is visual only.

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
Saraceno, that every piece of the Savio is over 8 m and at most 120 m wide, the clearance under
every road bridge, and the Secante and its slip roads: trunk and ramps, in the traffic graph but no
Ape's lanes, off the walk graph and with no parked car by them. Run `pnpm check` after a build.
Preview the map with `node src/tools/preview-map.ts 0.04 -10000,-24000,19000,10000
.research/cesena-preview.png --region cesena`. Repeat builds must have identical decompressed
hashes, as for Lunigiana.
