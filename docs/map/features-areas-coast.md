# Features: areas, the sea and the shore

## Areas

Landuse, leisure, amenity, railway platform, historic ruins, grassland and wood polygons, mapped to
`AREA_KINDS`, plus pedestrian squares as `paved`; the sea, the beaches, the piers' and the
breakwaters' come from the shore's own rules ([The sea and the shore](#the-sea-and-the-shore)). OSM's platforms only stand where the 2019
CTR's sheets map no ground; elsewhere the CTR's replace them ([The railway in the map](railway.md)): all three of OSM's here. An orchard of olive
trees (`landuse=orchard` with `trees=olive_trees`) is an `olive` grove, and on Lunigiana one with no
`trees` tag too, where its outer ring's mean ground lies below 600 m (`UNTYPED_OLIVES_BELOW`; higher
up a chestnut grove is likelier): its such orchards all lie below it, and on the 2023 orthophoto
most are olive groves. Cesena's 62 untyped orchards are Romagna's fruit, so its build passes no
ground and they stay no area, nor is an orchard of other trees one; the region's land use draws
Cesena's orchards ([Land cover round Cesena](sources-land-cover.md#land-cover-round-cesena)). Mountain covers:
`landuse=quarry` is `quarry`, `natural=bare_rock`/`rock` is `rock`, `natural=scree` is `scree`
(mostly ravaneti, the quarries' marble waste), `natural=scrub`/`heath` is `scrub`, and
`natural=fell`, `landuse=meadow`/`grass` are `grassland`. Water: `natural=water` with `water=river`
(or `waterway=riverbank`) is a `river` polygon, the bed its river spreads over; with `water=lake`,
`reservoir`, `pond` or `basin`, or no `water` tag, a `lake`, its level its `ele` when it has one
(the rule is in [Water areas](water-areas.md#water-areas)), but
water with no `water` tag that a watercourse of its very name runs through (a vertex inside it) is
that river's polygon (`riverOf` in `features.ts`, issue #20): OSM's lower Calcandola (way
814811500), held as a lake at its lowest edge node, 3.1 m by the Magra and up to 17 m under the
ground the stream through it crosses, dried the stream's last 568 m, 1% of the polygon wet at the
mean flow, where 52% is now and 91% in a spate. Of the 95 water polygons in Lunigiana's OSM, and
those of the coast, Pontremoli and Cesena, it changes that one alone: Lago Fario and the Canale di
Agnolo's reservoirs, which unnamed or other streams run through, stay lakes. Other `water` values
are left out, and a `water` tag without `natural=water` is not water (the ruins of a reservoir by
the south edge stay `ruins`). `natural=shingle`, a river's gravel, is `pebble`. Lunigiana's lakes
and ponds include the Bozzetti pond at Equi, the quarry ponds by Cave Crespina, Lago Fario by
Soliera, Lago Restì, the Arlia power station's forebay and the UCS's water bodies, some beyond the
play area; its river polygons include the Tassonaro's mouth (whose waterways are the Tassonaro's and
its tributaries': the Aulella runs 122 m west of it), the Rosaro's at Fivizzano, the Taverone's by
Aulla, the Aulella's and the Bardine's above their meeting, the Magra's from the box's north edge
down past Sarzana (the Vara's 135716629 and the Aulella's 172808472 among its waterways), the
Vara's, the Calcandola's and OSM's lower Calcandola (above), and the Canale Lunense's two in
Sarzana; Cesena's, 12 river polygons along the Savio, a basin and a reservoir. The UCS land cover
adds its quarries, rock (`rock`), sparse vegetation (`sparse`), pastures (`grassland`), heath
(`scrub`), the rivers' gravel (`pebble`), its water bodies (`lake`), its woods (`forest`, `conifer`,
`mixed`: `WOODS` in `kinds.ts`), its olive groves (`olive`) and its vineyards (`vineyard`). The land
cover's raster fills the woods first, broadleaf then conifer and mixed over it, and every other area
over them by kind (`FILL` in `src/sim/map/raster.ts`; the minimap, the full map and `preview-map`
paint in that order too, `fillRank`, grassland and residential land in the play area's grass, so a
park over residential land shows as on the ground), so a UCS conifer wood inside OSM's forest makes
it conifer, and a UCS wood holds only ground no OSM area claims. Cesena's land use adds its fields
(`farmland`) as well. The vineyards and the olive groves
come after the open covers (scrub, sparse ground, scree, rock, quarries), grassland, farmland and
residential land, and a farmyard after them (a farm's yard, smaller than the land cover's half
hectare), so both draw over the woods and those and under a farmyard, a park, a school, a cemetery,
a pitch, a car park, industrial land, a square, a platform or a ruin ([Sources: land cover and trees](sources-land-cover.md#land-cover) has what the
orthophoto shows where they overlap); they turn mostly meadow, and some forest and farmland, into olive groves and
vineyards. The paving between a house and a road keeps to meadow and residential grass, as on the
fields. A field's and a vineyard's rows stop 3 m from the edge of each road and path on their ground,
at a headland of meadow (`HEADLAND` in `raster.ts`), since a dirt track is as brown as the rows and
would not show among them; under a bridge and over a tunnel they run on, and an olive grove's grass
runs to the road. The woods come cut on a 500 m grid on the local origin, each piece 4 m past its square so
the maps paint no seam (`piecesOf` in `ucs.ts`): an area lies whole in every tile its outer ring's
box comes within the halo of, so a wood across the valley, uncut, would lie whole in many tiles and
swell each one. All of Cesena's land use is cut so, its fields too. The surveys' asphalt road surfaces are added as `paved` areas: squares, lay-bys and
station forecourts (most of the map's `paved` areas).

## The sea and the shore

**The sea and the shore** (issue #13; `coast.ts`, `beach-coast.ts`, `shore.ts`): the sea from OSM's coastline, the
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
  sea ([water.md](../water/depth-current.md)). Unlike the woods' pieces, which reach 4 m past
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
- **The coastline round the beaches** (`aroundBeaches`): OSM's coastline is older than the beaches of
  Regione Liguria's Spiagge, drawn on AGEA's 2022 photo, and ran inland of the sand at Fiumaretta,
  of Bocca di Magra's northern beach and of two coves under Montemarcello, so the sea covered them.
  Where a Spiagge polygon of sand or pebbles reaches `BEACH_OUT`, 12 m, or more past the coastline
  at its widest, the line follows that beach's seaward edge instead, from where the line enters the
  beach to where it next leaves it, and joins a beach whose ends stand a few metres off it with no
  inlet behind. All the build reads off the line moves with it: the sea's areas and floor, the
  beach face and the shore walls. A narrower strip stays sea: along Marinella the two lines lie up
  to 11.3 m apart, and the photo shows the waves' wash between them. OSM's own beach outlines move
  nothing: the one under Montemarcello runs out over the surf.
- **The beaches**: OSM's `natural=beach`, `sand` and `dune` closed ways and multipolygons (no
  building, no `area=no`) are `sand` (cover byte 28, and the surface `sand`:
  [gameplay.md](../gameplay/driving.md#the-body)), `pebble` or `rock` (`beachKind`): Spiagge's material where
  its polygons of one material hold half the beach's points or more on a 2 m lattice (its centre
  where none falls in it; [Beaches and the sea floor](sources-terrain.md#beaches-and-the-sea-floor)),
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
  is drawn as a path's asphalt
  ([The ribbon's colour](../architecture/render-roads.md#the-ribbons-colour)). It is cut where it
  crosses a water area's edge
  (`splitPiers`): over the water a deck, its z (`pierDeck`) `PIER_DECK`, 1 m, over the water's
  level under it (the sea's 0 m, a lake's level, a river polygon's surface), whatever the DTM
  reads there (Liguria's reads the Magra's estuary 1.4–1.8 m up, as high as its quays), or the
  ground where that stands higher, and an end on dry ground (none of the water 0.5 m on past it,
  `PAST_END`) at that ground, so a walker steps on from the beach or the quay (`ON_DECK`); on dry
  ground a path at grade, the deck's approach (`path-approaches.ts`), which meets its end at its
  level (it took the finished grid, under it, at 1382979298, 1382979299 and 1382979302). The two
  pieces share the cut, a vertex `pier:<way>:<x>,<y>`, so the road
  graph joins them there and keeps the deck's end where it is ([Road graph](graph-trees-spawns.md#road-graph)): left with no id, the cut read as one of the outline's, and the
  deck's end came off the path it leaves, 8 m back. Kept whole, the lowering of the ground under
  the decks dug metres deep under piers OSM draws over dry ground (the boardwalk 1382979300, and
  1382979301 and 1382979302 round a basin the map holds no water in) and sank a building's base
  under the sea. A closed pier (`area=yes`) is a `paved` area raised to 1 m, as 685310267 by
  Punta Bianca.
- **The breakwaters**: `man_made=breakwater` and `groyne` closed ways and multipolygons as OSM
  draws them, and an open way as a ring 3.5 m wide along it (mitred at its bends, at most 2 half
  widths out), are `rock` areas raised to `BREAKWATER_TOP`, 1.5 m a.s.l., once the sea is carved
  under them ([The sea floor](water-areas.md#the-sea-floor)),
  walkable but walled for vehicles along each ring (a `breakwater` barrier, [Collision walls](walls.md)): rocks too steep to drive
  up. Most lie on the land side of OSM's coastline, which runs round them (the Molo di Fiumaretta,
  681229214, among them), and the reef is a hole in the sea.
- **The fill** (`FILL`): `sand` comes after the open ground (grassland, scrub, sparse ground,
  scree) but before `rock` and every cover after it, so a beach's outline drawn over a groyne, a
  breakwater, a rocky shore, a promenade or a car park leaves them theirs: drawn over them, OSM's
  and Spiagge's beaches took groyne, breakwater, paved, car park and residential cells. The
  rivers, the lakes and a river's gravel bars come after it, and the sea last, over every beach
  that reaches into it, so the shore drawn is the coastline as led round the beaches; a river line's gravel bank paints
  over no water area, the sea's included.
