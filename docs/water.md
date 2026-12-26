# Water

The rivers and streams carry what the weather's rain leaves them: they rise in a storm and fall back
over the following days, and their depth and current follow from each reach's catchment, width and
grade. Where OSM draws a river's water as a polygon, the river spreads over it; the lakes and ponds
stand still at their level, and the sea at 0 m, which holds a river up where it meets it. The
player wades through them and swims once they lift him off his feet or the current takes them from
under him; people, animals and vehicles meet the same water. Nobody drowns.

The code is in `src/sim/water/` (`flow.ts`, `channel.ts`, `rivers.ts`, `banks.ts`, `swim.ts`),
the `Wade` system in `src/sim/systems/water.ts`, a swimmer's footing in `FindFooting`
(`src/sim/systems/footing.ts`), the catchment areas and the lakes' levels in the map build
(`src/tools/catchment.ts`, `src/tools/water-areas.ts`) and the drawn water in
`src/render/lines.ts`, `src/render/water.ts` and `src/render/sky/water-shader.ts`.

## The rivers' flow

One catchment model serves every river and stream: it gives the discharge per km² of catchment, and
each reach carries that times the area upstream of it (the drainage-area ratio).

`riversAfter` (`flow.ts`) moves the saved `Rivers` resource on by each step's game seconds
(`AdvanceRivers`, after `AdvanceWeather`; nothing moves at rate 0). Its four stores are mm of
water over the catchment:

- **Snow**: the precipitation's snow share at the catchments' mean height (`snowShare` of the air
  there) lies as snow and melts by 3 mm a day for each °C above 0 (a common degree-day factor).
- **Soil** (HBV's routine): rain and melt wet it, and the share (soil / 78 mm)^1.9 of them runs
  off; it dries at the potential evapotranspiration down to 71 % of its capacity, slower below.
  `low` is its lowest level since the woods could last show a drought (from 1 May to 1 December,
  restarting from the soil outside them, and when the clock is set back or into another year): a store that has
  run under 6.15% of its capacity browns the woods' exposed crowns, and a shower does not green them
  again (`drynessOf`, [weather.md](weather.md#the-woods-leaves)).
- **Quick runoff** and **groundwater**: half the runoff each, draining as linear reservoirs with
  time constants of 7.4 game hours and 49.5 game days. The discharge per km² is their outflow.

The input is the weather's precipitation at sea level × `orographic` at 667 m, the mean height of
the catchment the model is fitted to, × 1.27: that catchment receives 1668 mm a year (the Annali's
mean "afflusso"), the game's weather 1312 mm at that height. The air there is the day's normal
(`dailyMean`) plus the weather's anomaly. The potential evapotranspiration is Thornthwaite's (1948)
from the climate's monthly normals at 667 m: 685 mm a year on the shipped map, 8 mm in January to
129 mm in July.

### The calibration

The model is fitted to the Torrente Aulella at Soliera, the gauge 4 km below Gragnola (ARPAL,
Annali Idrologici 2017, part II: 208 km², gauged 1956–58, 1962, 1964–77, 1993–96 and 2009–12).
`flow.test.ts` runs 30 years of the game's weather an hour at a time and holds the model to it.
Six of its eight parameters (the soil's capacity, shape and evapotranspiration share, the split
and the two time constants) were fitted to the gauge's monthly means and duration curve; the
gain and the melt are set as above.

| Month | J | F | M | A | M | J | J | A | S | O | N | D | Year |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Soliera, m³/s | 15.49 | 11.81 | 9.00 | 10.99 | 7.69 | 4.74 | 2.53 | 2.94 | 4.39 | 7.02 | 12.01 | 13.86 | 8.51 |
| the model | 8.93 | 11.12 | 9.01 | 9.58 | 8.33 | 5.26 | 2.91 | 2.54 | 5.55 | 8.10 | 11.64 | 10.89 | 7.80 |

| Exceeded on, days a year | 10 | 30 | 60 | 91 | 135 | 182 | 274 | 355 |
|---|---|---|---|---|---|---|---|---|
| Soliera, m³/s | 44.2 | 20.25 | 12.49 | 8.95 | 6.56 | 4.78 | 2.47 | 1.07 |
| the model | 38.62 | 17.37 | 9.53 | 7.14 | 5.60 | 4.52 | 2.63 | 0.93 |

The test holds the year's mean within 10 %, each month within 1.5 times above and 1.75 times below
(December and January run 21 % and 42 % low: the gauge's winters carry the autumn's water over,
January's runoff 1.45 times its rain), November to February above three times July and August,
and the duration curve within 25 %. Its highest hourly flow in the 30 years is 357 m³/s, its
median year's highest 219 m³/s; the gauge's highest daily mean over its years is 242 m³/s and its
record flood 688 m³/s (16 November 1968).

Six game hours of settled rain on a new game (seed 3, 22 October) raise the flow at Soliera from
6.3 m³/s to 55.7; a clear day brings it back to 16.3 in 12 game hours and 8.5 in 24.

### A new game's rivers

A new game's rivers come from the year before its start, run an hour at a time under the weather
those days' plans bring (`initialRivers`): each day's plan comes from the weather seed and the day
alone, so the rivers carry what the season and the last weeks' rain left. It takes about 28 ms in
Node, and is kept for the same start and seed. On 22 October 2026 the flow at Soliera starts at
23.9, 3.9, 6.3, 1.9, 2.6 and 8.8 m³/s for seeds 1 to 6 (the month's mean is 7.02). A new game
still starts on dry roads under a clear sky ([weather.md](weather.md)); a jump of the clock from
the debug menu moves the rivers on from where they are (its season low starts again from the soil when it goes back or into another year).

## Depth and current

Every vertex of a river or stream knows the catchment upstream of it, so its depth and current
follow from the discharge per km², q.

- **Catchments** (`src/tools/catchment.ts`): the map build burns the water's profiles 100 m into the
  4 m terrain grid, fills it (priority-flood with an epsilon, Barnes et al. 2014), routes each node
  to its steepest lower neighbour (D8) and accumulates the 4 m cells downstream. Each piece starts
  with what the pieces ending where it begins bring (a confluence adds them up, a fork shares them
  among its arms, so a braid's rejoin adds back to the whole), and each vertex keeps the most its
  own burned nodes gather within a node of it, never less than upstream (`Water.area`, km²). Nodes
  within two of another water's are left out, and a piece's last vertex keeps what came down to it:
  D8 may route the water it joins through a tail running beside it. The grid's edge is the outlet,
  and so is every node no listed map tile holds (an L-shaped region's notch, which the build reads
  no terrain in: [map.md](map.md#pipeline)), so no ground beyond either counts. The water past the
  play area's outline but inside the box is burned too, owning no node, so a river the outline cuts
  short of the box's edge or a notch drains on down its own water: without it, its trench ended 100
  m under the ground past the cut, the fill made it a lake as high as its lowest way out, and D8
  crossed the lake down a side stream. Water coming in from beyond the grid keeps its ground at its
  first nodes, so it is no outlet for the water it joins
  ([map.md](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). The grid
  holds the whole basin above the Soliera gauge, the Rosaro's heads under the Cerreto pass included
  (issue #23), and the Fosso Carpineto's 1.7 km² come in from beyond the notch east of x 6000
  (`OFF_MAP` in `src/tools/off-map.ts`). ARPAL gives the gauge 208 km², more than the DTMs' basins
  there, so the flows per km² come from the gauge's 208 and the map's Aulella at Soliera carries its
  own area's share of the gauge's flow. The Bardine joins the Aulella below the gauge, so it changes
  nothing of the gauge's flow. `water.map-test.ts` holds the Aulella and its tributaries' areas to a
  D8 on the 10 m DTM, each within a tolerance (the list is in
  [map.md](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)).
- **The Magra's and the Taverone's heads** (issues #19, #22, #23, #24, #25 and #26): the grid holds
  the Magra's source, the Torrente Bagnone's basin and the Taverone's, and the Gordana's, the
  Teglia's, the Orsara's and the Betigna's basins, so they rise in play. The
  Magra's top piece, OSM way 789858145, starts at (−12757, 30369) where the Canale di Ronco and the
  Fosso del Morasco meet; the Torrente Bagnone meets it at (−14849, 14198), and the Taverone, with
  the Civiglia, meets it at Aulla. Their flows per km² are the Aulella's at Soliera: the Magra has
  no gauge the calibration reads, and the gauge at Calamazza is quoted at 932 km², not verified
  ([map.md](map.md#known-data-limitations)). The Autorità di bacino del Magra gives the Bagnone
  59 km² and the Taverone 87.2, and the map reads within the checks' tolerances of a D8 on the 10 m
  DTM.
- **The Vara** (issue #20) comes in over the box's west edge with 552.6 km² (`OFF_MAP`, a D8 on
  Liguria's DTM and Regione Toscana's 10 m DTM where it crosses x −24000 at y 3995) and meets the
  Magra at Fornola (the Autorità di bacino del Magra's PGRA gives it about 600 km² there). The
  Magra meets the sea at (−11280, −12780) with a little under the about 1,700 km² the Autorità di
  bacino gives its basin at the mouth (1,698.5), as the map leaves out the rivulets beyond the
  grid's edges and the Vara's D8 reads under the Vara's basin. Their flows per km² are the Aulella's at Soliera too. Over the west edge
  come in the Vara and the Durasca, each at its own crossing, as `OFF_MAP` lists them with the
  Fosso Carpineto. The grid holds the basins of the Torrente Gordana, the Teglia, the Orsara, the
  Betigna and the Torrente Verde, so an entry for them would add nothing, and `off-map.test.ts`
  fails an entry that lies on no edge of the grid. No other stream over 1 km² comes in across the
  grid's edges: the Gottera winds across its west edge far from the play area's outline and leaves
  it again at once, and every other OSM stream across them flows out, the D8 draining nothing in. The
  streams under 1 km² are left out, and so are those with no piece in the play area to carry them
  (the Torrente Dorgia's, the Torrente Cappelletto's, an unnamed stream's and the Pilaca's second
  arm's): listed, they were added to no water and nothing failed, so `water.map-test.ts` checks that
  every stream `OFF_MAP` brings in is in play and reads its area at the piece that starts at its
  point or, where no piece starts there, at the piece of its name whose first sample is nearest it:
  a check that read the largest area of a name passed a lost entry. The coast's edges, the grid's
  east edge, x −4000 for y −16000…−8000, and west edge, x −16000 for y −16000…−10000, bring in no
  stream that reaches play: the Torrente Carrione comes in at (−4000, −10596) and goes into a
  tunnel to the sea 1 km or more from the play area's outline, and the other streams flow out, so
  `OFF_MAP` has no entry for the coast.
- **The channel** (`channelOf`, `channel.ts`): as wide as the water (`Water.w`, or a vertex's flow
  width where a river polygon draws it wider: below), its bed the terrain drawn under the centreline
  (except under an at-grade road, where it stays `depth`/2 under the culvert's dip, so the road
  stays dry until a flood overtops it; under ground standing more than `depth`/2 over the water's
  own surface (the build's carve leaves its gravel at most `depth`/4 over it), where it runs in a
  culvert `depth`/2 under its surface: a road's fill over the channel, or the bank the 4 m grid
  reads under a narrow stream's line. Beside a road on the plain below Arcola a stream (373093516)
  had the road's fill for its bed, 1.2–2.5 m over its surface, and a spate stood on the verge of the
  6 m bridge 373320292 over it. Such vertices' floors lie `depth`/2 under the surface; and near the
  track, on the ground, on a bridge or in either culvert (a culvert takes the track's rule too since
  issue #20, which moved no vertex of the four maps), where it is no higher than `depth`/2 under its
  surface nor the deeper of `depth` and its flood's depth (`FLOOD`, 1.72 m³/s per km², the 30 years'
  highest flow) under the rail bed: the map build lays the rail bed across a stream at grade, banks
  it up beside it and leaves the ground under a low CTR bridge at the track's level, and the stream
  runs through the culvert or under the deck. Near is within the water's own reach (`reachOf`, its
  gravel bed's half-width: 3 m on a narrow stream) of the rail bed's 4 m, since a vertex holds water
  that far across it: the vertices within 2 m of the centreline alone left 0.06 m on the bed's edge
  beside two of the culverts at the mean flow and 0.24–0.31 m in a 0.6 m³/s per km² spate. The whole
  rail bed stays dry where the streams cross it at every flow up to the 30 years' highest (357 m³/s
  at Soliera, 1.72 m³/s per km²), whatever their catchment: a ditch by Luni station (503040141)
  drains 4.4 km² in 2 m, so its flood stands 1.87 m deep, 0.5 m over a culvert `depth` (1 m) under
  the rail bed, and stood 0.54 m on the track (0.17 m with the lowered vertex 5.0 m from the rail
  and the next 5.6 m, which the line now keeps every 2 m within reach of the track, `trackNear`);
  its bed lies 1.87 m under the rail bed, and the rule moved no bed of Lunigiana's other three
  crossings, where `depth` was the deeper). On the plain (`PLAIN`, 5 m) the 4 m grid holds a narrow
  channel up to 0.8 m off its surface, so a bed read off it rose downstream by 0.01–0.5 m at 47
  places on the coast's canals, ditches and the Magra: no bed there stands over the least bed
  upstream of it along its piece, but at the culverts', the rail's and the dips' vertices (where the
  surface stands over a later vertex's, a road's or a bridge's cap and the way back up), which keep
  theirs. It moved 314 vertices of the coast's waters, by up to 2.6 m (the rail's culverts), and 7
  on 6 ways of the earlier parts' plain, up to 0.48 m; `canals.map-test.ts` checks that no surface
  or bed of the water on the plain rises downstream (within 25 m of a road or the rail, which
  explain a culvert's dip and the way back up, and across a junction for the surface alone, the beds
  meeting where the terrain puts them); and its grade the surface's fall over ±40 m. The bed reads
  the terrain along the whole water, which the game holds only near the player, so the build works
  it out (`bedOf`) and every tile holding the piece keeps it per vertex (`Water.floor`), which
  `channelOf` reads. Depth and mean speed follow Manning's equation with Jarrett's (1984) roughness
  for high-gradient streams, n = 0.39 S^0.38 R^−0.16, fitted on Colorado mountain streams of 0.2–5.2
  % grade (flatter and steeper reaches are held to that range); for a wide channel Q = w h^1.83
  S^0.12 / 0.39, so the depth goes as q^0.547 and the speed as q^0.453.
- **At a point** (`waterAt`, `rivers.ts`): the nearest reach within its gravel bed's half-width
  (`Water.bed`; a narrow stream's 3 m). Across the reach the surface is level, so the depth is the
  level less the floor a body stands on; the water spreads over the gravel as it rises. The current
  runs down the reach at the mean speed × (depth / mean depth)^0.83 (Manning's speed with depth,
  at most 1.5 times the mean depth's), so it slows to nothing at the water's edge.
- **From the point's tile** (`placeAt` in `src/sim/map/tiles.ts`): every river and stream lies
  whole in each tile its bed or water reaches (`max(HALO, Water.bed, Water.w / 2)`), so the
  tile under a point holds every reach whose bed reaches it, every lake and river polygon over it,
  and each such polygon's waterways (the cut puts them in every tile the polygon lies in). A tile's reaches go into 32 m buckets
  on its first use, each built from the whole piece the tile holds (`channelOf` over the whole
  polyline and its baked floor), and go with the tile when it is dropped. Only the reaches that
  reach a bucket over the points that read the tile (`placeRegion`: its square, out to infinity
  past the map's side) go in: round Pontremoli a tile holds the Magra, the Vara and their
  tributaries whole down to the sea, and bucketing them all, with a river polygon's surface keeping
  every reach and edge of the tile, took about three times the memory a tile (`waterIndex` takes
  the region; a test's covers everything). Of equally near reaches
  the first in (piece, vertex) order wins, as in the one grid over the whole map's water the game
  had before the tiles, so `waterAt`, `waterUnder` and `walkDry` answer the same whichever tiles
  are in memory.
- **In a river polygon** (`Area.waters`,
  [map.md](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)): the nearest
  reach of its own waterways where they run in it, however far across it, so the river's level and
  current hold out to the polygon's outline over the bed the map build carves flat to the river's
  floor; its gravel bars stand dry 0.3 m over the build's surface until a spate tops them. Its
  waterways are every piece with a sample inside it, a tributary running in too, which `settle`
  brings to the river's level where they meet: 4 m from the Fosso di Tufo's mouth in the Aulella's
  polygon by Argigliano the water is the Fosso's, whose 0.86 km² lift it 0.18 m from the mean flow
  to a spate, while the Tassonaro's 17.7 km² at the mouth lift theirs 0.92 m, so there it stands
  0.80 m under the Tassonaro's in a spate. Each reach is cut where it crosses the polygon's edges
  and only its parts inside, 1 m long at least (`IN_POLYGON`), hold the polygon's water (`insideOf`,
  as the map build carves it, issue #20): read on a waterway's whole course, a ditch on the terrace
  beside the Magra's polygon on the plain (1070845492), 259 m off outside it, held the polygon's
  water at (−15744, −4608) at 8.6 m, 7.3 m over the Magra's and 2.6 m deep, and two streams mapped
  to end on its outline, which rounding left 0.1 m inside it, held the floodplain round them at
  3.2 m, 1.9 m over the river. On a 16 m lattice of the Magra's and the Vara's polygons on the plain
  below 15 m, a point holds water more than 1 m over the rivers only where a tributary's own water
  falls into the Magra's polygon (the Calcandola's, 375205186's and 238380857's). The way to the bank is square to the reach, as on a line: an edge of the polygon may be
  another polygon's of the same river (the Savio is 12 of them in Cesena). OSM's water with no
  `water=*` tag is a lake, but one a watercourse of its very name runs through is that river's
  polygon (`riverOf` in `src/tools/features.ts`, issue #20,
  [map.md](map.md#3-features-featurests)): the lower Calcandola, way 814811500, read as a lake held
  at its lowest edge node (3.1 m, by the Magra) up to 17 m under the ground the stream through it
  crosses, left the stream dry for its last 568 m and 1% of the polygon wet at the mean flow; as
  the Calcandola's polygon, 52% of it is wet at the mean flow and 91% in a spate. Of the water
  polygons in Lunigiana's OSM (95) and the coast's, Pontremoli's and Cesena's, the rule changes
  this one alone: Lago Fario and the Canale di Agnolo's reservoirs, which unnamed or other streams
  run through, stay lakes.
- **What a tile's first water lookup works out**: which parts of a river polygon's waterways run in
  it. Each reach is cut and tested against the outline's edges in its bands of y alone
  (`bandedSpans` in `src/sim/water/spans.ts`), to the bit as the build's `insideSpans` over the
  whole outline. A polygon a tile in memory has worked out already is taken from that tile
  (`riversHere` in `rivers.ts`): each tile it lies in holds it and its waterways whole, so each
  would work out the same, and it goes with the last tile in memory that holds it. It is one step's
  or frame's work: in Node on a 4-core cloud container, over the 133 tiles with a river polygon, a
  tile's whole water takes 18 ms as the first tile to hold its polygons (30 ms the slowest) and 7.5
  ms as a later one (17 ms), 2 of the 133 over 16 ms, and took 53 ms (64 ms), 90 of them over 16 ms,
  with the outline walked whole for each reach (medians of 5 builds, the code compiled).
- **What a lookup reads of a river polygon** (`holds` in `spans.ts`, `nearestIn` in `rivers.ts`): a
  polygon and its waterways lie whole in every tile the polygon lies in, the Magra's with 1,632
  vertices on its outline and 2,302 reaches, and every vehicle, parked ones too, person and animal
  looks up its water. So whether a point is inside reads only the outline's edges in the point's
  band of y (`edgesAcross` in `src/sim/map/outline.ts`, the play area's own index), and its nearest
  reach is sought among those that can be the nearest to a point of its 32 m square: the ones no
  farther from the square's middle than the nearest and the square's diagonal. A ring's bands are
  gathered on its first lookup and a square's reaches on the square's, by one walk over them all, as
  every lookup took before; both go with the last tile that holds the polygon. The answers are the
  full walk's to the bit, of equally near reaches the first still.
  In Node on a 4-core cloud container a lookup at a road point takes 0.55 µs in Sarzana's tile (4.40
  walking them all), 0.48 µs in one of the Magra's higher up (5.39) and 0.18 µs in Monzone's (0.21),
  and a step on foot in Sarzana 2.51 ms (3.10; medians of three runs' means). A square's first
  lookup took 0.2 ms, 0.38 at most, as traffic crossed two of the Magra's bridges, one in a step.
  The lists take 22 KB a tile (median of 65 with a river polygon), 250 KB at most, once every square
  has been looked up. A shared polygon gathers the lists of every square the player has passed for
  as long as a tile near the river is in memory: on a drive down the whole Magra (58.8 km, 6,311 of
  its polygon's 6,340 squares looked up), the heap after a collection ended at 67.7 MB and peaked at
  77.1 MB, 67.6 and 77.9 MB with each tile keeping its own and no lists, and stood at 56.2 and 56.1
  MB once every tile was dropped.
- **A river polygon's flow width** (`Water.span`, `src/tools/water-span.ts`, issue #21): the depth and
  the current of a waterway where it runs in a river polygon follow the polygon's width, not the
  line's `w`, which is one number a way. The Magra is one OSM way of 25 m from Aulla to the sea and
  carries close to 1,700 km² into an estuary 124–340 m across (OSM relation 21151807): a spate (0.6
  m³/s per km²) stood 5.46 m deep there over a bed of −1.3 m, flooded the Ponte della Colombiera 162856704
  (deck 1.5–2.6 m), the service bridge 205066208 and 19 boardwalks over the marsh, and left Sarzana's
  footbridge 93746068 0.11 m under the water. The build gives each vertex of a waterway inside a
  river polygon the polygon's width there, `max(w, width)` to 0.1 m, in a table per vertex that
  `channelOf` reads for the depth (`w` in the stage's `(ROUGH·area/(w·S^GRADE))^STAGE` becomes the
  vertex's) and the speed (the discharge over the width and the depth), and `bedOf` for the flood
  under the track. The carve and the reach (`reachOf`) keep `w`, so a reach stays within the tiles'
  halo (32 m): a width past it would not be held by the tile. The width at a vertex is the diameter
  of the widest circle inside the polygon's outer ring that holds it, less the share of that circle
  that is island (the polygon's holes), the circle found by moving its centre uphill on its
  distance to the ring: direction-free (a chord square to a stream that runs into the polygon from
  the side measures the river's length, 450–1,100 m on the Magra's polygon at Aulla), and the
  water across an island's two channels, not the narrowest (a circle kept out of the islands read
  the estuary at 171 m at the median, and a spate at 1.09 m a.s.l. at the boardwalks, 0.09–0.11 m over
  four decks of 1.0 m). A polygon narrower than the line (OSM drawing short of the water the orthophoto and the LiDAR
  measured) never deepens it. The samples either side of where a line crosses a polygon's outline
  are kept (`waterLine`), so the width changes at the edge, not along a long segment to the next
  vertex. On Lunigiana the waterways of most river polygons carry a table: the Magra's estuary
  reads up to 343 m across, and its depth falls to about a third of what the line's width gave. The
  estuary's spate stands about 2 m deep and under a metre and a half a.s.l., under the deck of every bridge across it but the canal's and two boardwalks' ([Known limits](#known-limits)). A tributary running into a polygon takes the
  river's width there too, so its water, the polygon's nearest reach near its mouth, is shallower
  where it enters than upstream: the Tassonaro's in its polygon by Argigliano (19 m at the
  median) 0.42 of the depth its 4 m line gave.
- **In a lake** (`Area.level`): still water at its level, whatever the rivers carry, with no
  current; the way to the bank is toward its nearest shore. The Cisa's part has two, Lago Verde at
  (−26662, 27492), level 1,044.7 m, and Lago di Screvarezza at (−17984, 33846), 1,221.1 m, and the
  Zeri's four ponds by the Zum Zeri ski area and Monte Gottero: Lago degli Aracci, the Villaggio's
  artificial pond, Lago Peloso and Lago Grande, which straddles the box's west edge. A lake's level
  is the terrain's, the LiDAR's flat surface over it capped at its spill, and OSM's `ele` raises it
  only as high as the highest node inside the lake: OSM's 1,244 m for Peloso and 1,550 m for Lago
  Grande stand over every node of theirs and are not believed
  ([map.md](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)). A lake wins
  over a stream through it. Its bed shelves 0.1 m a metre from the shore, 3 m deep at most: the lake
  by the Solco di Equi is 1.5 m deep in its middle, the Bozzetti pond 0.5 m, Lago Fario 2.98 m.
- **In the sea** (`Area.level` 0, `SEA_LEVEL` in `channel.ts`): still water at 0 m, as a lake is,
  over the sea floor the map build carves from Regione Liguria's survey of it, 9.60 m deep at the
  median of the retired coast test region's sea cells and 16.0 m at most
  ([map.md](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)), its edge
  OSM's coastline ([map.md](map.md#3-features-featurests)). The build cuts it into a piece per
  tile, each the tile's square cut to the map's bounds, so a piece's ring runs along tile lines and
  bounds where the sea goes on: those edges are cuts, not shore (an edge along x or y = k × 2000 m,
  or along the bounds; `isCut` in `banks.ts`, for any still water: the L test region's bounds cut
  the lake by the Solco di Equi at x 2400, and a swimmer there heads for its shore, not the cut).
  The way to the bank is toward the nearest coast of any sea piece the point's tile holds
  (every piece within 32 m of the tile, whole), islets included; where none holds any coast, the
  nearest edge of the point's own piece. An edge that closes a river or a lake of the tile across
  its mouth is no coast either (`coastOf`: the water's area lies 0.5 m off the edge's middle on its
  land side, as the build's shore line has it,
  [map.md](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)), as the water
  goes on into the river there: 20, 60 and 120 m out from the middle of the Magra's closure a
  swimmer headed north across it into the river, whose bank sent it back out to sea, and slid
  along the mouth between the two; it now heads west, for the shore and the jetty west of the
  mouth (banks (−0.92, −0.40), (−0.99, −0.13) and (−0.97, 0.24)). Before the cuts were told from
  the shore, a swimmer headed for the nearest coast from about a fifth of the sea alone, and some
  swam straight away from it, for a cut 12.5 m off. A tile that holds a sea piece but not the
  river polygon past its mouth keeps the closure as coast: the retired coast test region's 3 southern
  tiles and −5_−7 keep the Magra's 2 edges, the nearest coast of no point of the lattice there.
- **Where a river meets the sea** no river stands under the sea's level: its level is the larger of
  its bed plus its depth (stage × q^0.353) and 0 m, so at its mouth the sea holds it up at 0 m at
  low flow and a spate lifts it over. Where the sea holds it up the same flow runs through the
  deeper water slower, at the mean speed × (its depth at that flow / the water's depth over the
  bed). Where every bed lies above 0 m nothing changes: the lookups answer to the bit as before the
  rule. The Magra's bed lies more than 3 m under the sea's level at its mouth, and the canals of the
  coastal plain, beds under 0 m too, stand at 0 m.

| Where | at 1 m³/s (Soliera) | 9 m³/s, the mean | 21 m³/s | 125 m³/s, a spate |
|---|---|---|---|---|
| Torrente Lucido below Monzone station (34.8 km², 14 m, 1.9 %) | 0.07 m, 0.18 m/s | 0.22 m, 0.46 m/s | 0.36 m, 0.69 m/s | 0.96 m, 1.55 m/s |
| Torrente Aulella at Gragnola, above the Lucido's mouth (59.6 km², 12 m, 1.1 %) | 0.10 m, 0.23 m/s | 0.35 m, 0.62 m/s | 0.55 m, 0.91 m/s | 1.46 m, 2.04 m/s |
| Torrente Caldanella at Equi (10.9 km², 8 m, 2.3 %) | 0.05 m, 0.14 m/s | 0.16 m, 0.35 m/s | 0.26 m, 0.53 m/s | 0.69 m, 1.19 m/s |

At the mean flow nearly all of the 2 m and 4 m streams carry water (a catchment over 0 km²); the
rest are headwater gullies, dry as real ones are.

## People and animals in the water

`Wade` (before the movement systems) gives every person on foot and every animal standing in a
river, a stream, a lake or the sea the saved `InWater` component, `swimming` once it is off its
feet, and takes it away on dry ground.

- **On a bridge or under it.** A body not yet in the water stands on the highest ground at its
  point, a bridge's deck when it is within 1 m of the deck's edge (a walker keeps to the verge, half
  a metre past the carriageway), so a bridge keeps it dry; one already in the water stands on the
  terrain under any bridge and swims under it.
- **Off its feet** (`swept`, `swim.ts`): when the water reaches 0.7 of its height (an adult's
  chest, Cox et al.'s 1.2 m for adults) or the depth × speed passes its hold (`holdOf`). Cox, Shand
  and Blacka (2010, Australian Rainfall and Runoff Revision Project 10, as WRL Technical Report
  2014/07 reports them) find most adults lose their footing at 1.2 m²/s; the hold scales with
  height × mass (a person's mass at a BMI of 24.5), so a 1.2 m child keeps it to 0.39 m²/s, their
  0.4 for children. An animal's height is its shoulder's (`FAUNA`: a dog 0.55 m, a cat 0.25, a cow
  1.4, a pig 0.7) and its mass its species' × size³; none stands more than an adult. Back on its
  feet only under 0.85 of either.
- **Afloat** (`feetAfloat`, `swim.ts`): a swimmer's footing, the level it meets cars and others at
  and the camera stands at, is where its feet hang, 0.7 of its height under the surface (the depth
  that lifts it off them), never under the bed; wading, it is the bed (`FindFooting`). So in deep
  water it meets a car afloat beside it: in Lago Fario's 2.94 m the player's feet hang 1.25 m under
  the surface, 1.69 m over the bed, and a Panda afloat beside him, its wheels' ground 2.38 m over
  the bed, is 0.69 m from them. While a swimmer's level was the bed, a car afloat in water deeper
  than about 2.4 m stood more than 2 m over it, out of reach, and drifted through every swimmer
  there, and the camera, which stands at the player's footing, looked at the bed under him: 2 km
  off Marinella's beach, 9.9 m under the surface, with the swimmer 215 px up the 720 px screen.
- **Wading** (`waterVelocity`): toward where it wants to go at its walking speed × (1 − 1.15 ×
  depth × 1.75 / height), at least a quarter (knee-deep water, 0.35 m, slows an adult by about
  two fifths: trials of 188 people in "Impacts of water depth on pedestrian speed, gait, and
  stability", Acta Polytechnica CTU Proceedings, found 39 % for men and 45 % for women), plus the
  current × (depth × speed / hold)², so the push grows toward the footing's loss. Running is
  slowed more (`wadingSpeed`): the legs' drag grows with the square of their speed, so whatever a
  body wants past a walk (1.4 m/s) fades out by the time the water reaches its knees (0.28 of its
  height; estimates). In 0.15 m of water the player walks at 1.62 m/s (2.2 dry) and sprints at
  3.5 (5.5 dry); by the knees a sprint is a wade.
- **Swimming**: the velocity closes on the current plus a stroke along the keys (time constant
  0.5 s): an adult 0.9 m/s, a child 0.6, an elder 0.7, the player sprinting 1.6 times that
  (estimates: an unhurried breaststroke near 2 minutes per 100 m). An animal paddles at its
  species' speed (a dog 0.9, a cat 0.4, a cow 0.6, a pig 0.5 m/s, estimates). The down and the
  dead float where the current takes them.
- **Never drowning.** Swept far, the player swims out wherever he heads; there is no breath or
  stamina. Put in the sea south of Marinella's beach on the retired coast test region, at (−9072, −14600),
  1,349 m from the coastline over 9.4 m of water, and heading north, the player swims 1,626 m in
  1,807 s (0.9 m/s), finds his feet 1.06 m deep, wades the last 39 m in 99 s and walks out at
  1,906 s, 32 minutes of play.
- **Keeping out by choice** (`walkDry`). People and animals keep to the walk walls they meet on
  their footing's level like the player, but one still dry takes no step into the water unless it
  flees: it stops at the water's edge where the level stands now, so a rising river pushes it back
  and it can walk off a river's dry gravel bed. In the water, they carry on as they were where it is
  slack and below their knees (under 0.3 of their height deep and 0.25 of their hold), so a cow
  wades a trickle to its pasture; deeper or faster, they head square across for the nearer bank. A
  witness in the water never stays by a body: it runs
  ([gameplay.md](gameplay.md#witnesses-and-the-dead)).

## Vehicles in the water

A vehicle standing in a river (`waterAround`, the water over the ground its wheels stand on) is
buoyed and dragged by it in its body's own physics (`integrate`, `src/sim/dynamics.ts`), each
quarter of its underbody by the water over that quarter:

Vehicles cover twice their nominal physics distance ([gameplay.md](gameplay.md#driving));
river currents keep their world-time speed when applied to it, so the current itself is not
tripled.

- **Buoyancy**: half the body box under the water buoys it (`SEALED`, the air its cabin holds).
  WRL Technical Report 2017/07 (UNSW Water Research Laboratory) floated a 1.0 t Toyota Yaris in
  0.6 m of still water and a 2.4 t Nissan Patrol in 0.95 m; their wheels come off the ground once
  the body has risen by its springs' sag (about 0.1 m), and half the box over the floor then
  floats both (the Yaris's 0.3 m of a 3.9 × 1.7 m box, 1.0 t; the Patrol's 0.55 m of a 4.97 ×
  1.94 m box, 2.65 t). A Panda keeps its four wheels down in 0.3 m of still water and floats in
  0.7 m. As the water lifts the body the springs unload, and the tyres lose their grip with them.
- **Drag**: the current against the side and end the submerged body shows it, drag coefficient
  1.1 (a bluff box), and the water damps the body's rise and fall.
- **Ploughing**: each wheel drags through the water over the ground under it, its tread end-on
  and the wetted segment of its side sideways (drag coefficient 1, an estimate), so shallow water
  the body never touches still slows a car hard: tread widths are each model's stock tyre's (a
  Panda's 175/65 R14, an Ape's 4.00-10, the truck's 315/80 R22.5, a Giulia's 225/55 R17). Coasting
  in at 10 m/s, a Panda is down to 6.5 m/s after a second in 0.15 m of still water and 3.6 in
  0.3 m (9.8 dry); the laden truck to 9.5 and 9.2.
- **Stalling**: water over the engine's air intake cuts its drive (`stalled`): a Panda's at 0.6 m,
  an Ape's at 0.45, a Giulia's at 0.55, the truck's stack at 2.4 (estimates from each model's
  layout). Out of the water the engine runs again.
- **No sleeping**: a vehicle at rest in a river within 500 m of the player along both axes is never
  put to sleep, so a rising flood floats a parked car off. In the Lucido below Monzone a parked
  Panda holds at the mean flow and is carried off downstream in a spate. Farther off a vehicle
  stands frozen, so a
  flood does not move it until the player comes near
  ([gameplay.md](gameplay.md#vehicles-far-from-the-player)).

- **Getting in** keeps to the player's level ([gameplay.md](gameplay.md#entering-stealing-carjacking-exiting)):
  the ground under the car's wheels within 2 m of his `Footing`, which wading is the bed and
  swimming where his feet hang (0.7 of his height under the surface). A
  car standing on the bed is in reach from the water beside it, and from the bank where that stands
  within 2 m of the bed under it: 0.6 m off the side of a Panda at the water's edge, every 4 m along
  both banks of Lunigiana's water where no walk wall lies between, at nearly every place by the
  rivers and the streams. From a
  steeper bank the player wades down to it. Afloat, its wheels' ground rises with the water, 1.98 m
  over the bed for a Panda in 2.5 m of still water and 2.11 m for an Ape (the truck stays down in
  3.5 m), so a swimmer gets into a car afloat in water of any depth, a car on the bed only while
  his feet hang within 2 m of its wheels' ground.
- **Touching** keeps to the same level ([gameplay.md](gameplay.md#knockdowns-deaths-and-score)): a
  car afloat strikes or shoves a wader or a swimmer where its wheels' ground stands within 2 m of
  their footing, in water of any depth.

AI drivers keep to their lanes; a car shoved into a river is carried off like any other.

## Walls

Water stops neither feet nor wheels. The map build traces the water's cells (within max(w/2, 2) m
of a centreline, and the lakes', river polygons' and the sea's cells, not on a road, but a sea
cell whose ground at its centre stands over 0 m: a breakwater's rock raised in it, a shore cell's
dry half) as their own walls, the shore, and `wallsNear` answers four kinds:

| Kind | Walls | Who keeps to them |
|---|---|---|
| `walk` | buildings, slopes over 35°, cliffs, walls, the play area's outline, trunks, the low space under a road deck (on the ground's level, under 1.8 m of headroom) | everyone on foot and every animal |
| `land` | `walk` and the shore | where people and animals spawn; a follower's way to its leader |
| `drive` | `walk`'s but those under the decks, slopes over 25° off the roads, guard rails, the breakwaters' and groynes' outlines, parapets (on their deck's level), the low space under a road deck (on the ground's level, under 2.65 m of headroom), road-exit caps | every vehicle's physics |
| `traffic` | `drive` and the shore | AI drivers' lanes (`fitLanes`), where vehicles spawn |

Traffic's dead ends and the spawns are worked out against the water's edge, as before, so the road
graph, the parked spots and the player's spawn are the same; a parked car's box and the player's
spawn also keep out of the lakes, the river polygons and the sea, whose shore opens where a road
runs beside them, and a parked car off a beach's sand.

## How it looks

- **The level**: each river and stream is drawn as a ribbon over its whole bed (twice
  `Water.bed`), with a darker channel 0.45 of the water's width down the middle of the 8 m ones and
  wider, laid on its bed. Each vertex carries its `stage` and its `flow` (the way down and the mean
  speed per unit); the water shader lifts it by `stage` × q^0.547, the uniform `uRiverStage`, so the
  surface stands where the sim's is, and the terrain above it hides it: in a spate the water spreads
  over the gravel. Each vertex also carries how far its bed lies under the sea's level (`held`,
  `heldBySea`), and it rises at least that far, so a river meets the sea at 0 m as the sim has it,
  its streaks slower by the same share.
- **Lakes, the sea and river polygons** (`render/water.ts`): a quad over each cell of the area (its
  centre inside, as the land cover paints it), its corners on the cell's nodes. A river polygon's
  lie on the bed of its nearest waterway with that reach's `stage`, `flow` and `held`, so the shader
  lifts them as it lifts the ribbon, to where `waterAt` has the level (0.05 m over the bed, over the
  ribbon and a wide river's deep channel, so where the area's water half covers a quad of them it
  stays under); a lake's lie at its level and the sea's 0.05 m over it, as a river polygon's lies
  over its bed, each carrying how deep the water stands over its node (`still`), which lifts
  nothing. So the Magra's polygon, held up to the sea at its mouth, meets the sea flush at the 98
  nodes they share: drawn at 0 m, the sea stood 0.05 m under it, and from the sea's side the view
  saw the floor through the step, a line of light and dark dashes along the mouth. A river's
  ribbon leaves out each quad their water covers whole, and one reaching the sea runs on under its
  edge. The terrain above the level hides the water, so the shore is where they meet. Past the
  map's edge the edge cells' water goes on over the apron at their nodes' depth, so the sea runs on
  192 m beyond the play area over the edge's sea floor (10.0 m deep at x −9072 on the coast test
  region's south edge); past the apron the screen shows the clear colour, dark forest green, and
  the minimap and the full map their background, the same green, where the sea would go on (the
  user's choice, 2026-11-17).
- **Finding a node's reach** (`riverNodes` in `render/water.ts`): a node of a river polygon asks only
  the reaches that can be its nearest. A chunk first keeps, of all the polygon's, those no farther
  from its middle than the nearest there plus twice its half diagonal, then each square of 8 × 8
  nodes keeps, of those, the ones near it by the same rule. A reach left out is farther from every
  node there than the one nearest the middle, so the water drawn is that of a search of them all, a
  tie too, to the bit. The Magra's and the Vara's polygon has 2,302 reaches, and a search of them
  all at every node made a chunk beside the Magra overrun the stream's 4 ms a frame alone. Measured
  on 2026-12-26 in Node in a 4-core Linux container, on top of the lookup by bands and squares,
  `poolWater` alone over 331 of the 1,333 chunks a river polygon's outline crosses (the median of 5
  builds each, the two builds taking turns): the median chunk 1.7 → 0.9 ms, the 95th percentile 4.9
  → 2.2, the slowest 7.7 → 3.8, all of them 0.71 → 0.37 s, and 40 → 0 of them over 4 ms. Whole
  frames gain less, as a chunk builds more than its water
  ([architecture.md](architecture.md#rendering)).
- **The colour**: the water's own colour (and the darker channel's) shows from 0.05 m of mean depth
  and fully from 0.7 m; shallower, it is the limestone pebbles seen through it, tinted 0.6 of the
  way to the water's green (TUNED by eye), so an ankle-deep torrent reads as wet gravel with the
  current on it and a spate as a river. A lake darkens to the deep water's colour from 0.7 m deep
  to 2.5 m (TUNED by eye). The sea, in its shallows' colour (`PALETTE.seaShallow`, measured a few
  metres out), darkens to the deep sea's (`seaDeep`, measured 7–8 m deep) from 0 to 6 m deep, and
  foams (`foam`) wherever it is under 0.3 m deep and nowhere deeper: a crisp band along the
  waterline, stair-stepped as the game's pixels are, within the cells it crosses (the user's
  choice, 2026-11-17, over a soft edge fading from 0.15 m).
- **The estuary**: river water the sea holds up takes the sea's colours by its depth, as far as the
  sea holds it (each vertex's `sea`, the sea's own 1: `seaShare` in `render/sky/water-shader.ts`),
  so the Magra's mouth reads as one water with the sea (the user's choice, 2026-11-17). The share
  grows smoothly with how far the bed lies under the sea, none to 0.5 m and whole from 1.2 m (TUNED
  by eye and to the retired coast test region's beds): it follows the bed down a reach, so no seam crosses
  the river where its bed sinks under the sea, and the plain's ditches, their beds 0.07–0.50 m under
  the sea for kilometres inland (the Fossa Maestra, the Fosso Acque Medie and the Fosso della Casina
  among them), keep the river's look whole down to the sea; the Parmignola, its bed 0.2–1.2 m under
  the sea for its last 1.4 km, takes up to 0.98 of it, 0.93 at its mouth. A river polygon takes it
  as its own waterway does there (the reach of its piece whose bed lies deepest, the one that runs
  on to the sea), not by the nearest reach as its level does: a stream joining it would split its
  water where its reach comes nearest, as the Fosso Acque Medie's did the Magra's by Fiumaretta, a
  straight edge across the estuary. The Magra's polygon takes the whole of it but within 128 m of
  the retired coast test region's north edge, where its bed rises to 1.0 m under the sea (0.80 there). Held
  river water never foams: the foam is the surf on the sea's own shore.
- **The current**: streaks 1.6 m long and 0.3 m wide carried downstream at the water's speed
  (`uRiverSpeed` = q^0.453), two phases 2 s apart dissolving into each other cell by cell; 2 % of
  them show on still water, up to 30 % at 3 m/s and over (TUNED by eye).
- **The sparkle** (the graphics settings' Shine, Medium and up;
  [architecture.md](architecture.md#surface-weather)): rivers, lakes and the sea glint where the
  sun, the moon, a street lamp or a headlight mirrors in them toward the camera, in two hard
  steps. Each 0.25 m square tilts its face by a hash fixed in the world, so the glint is scattered
  texels rather than one disc. The tilt re-rolls at most 3 times a second, each square at its own
  moment, so the water twinkles without flashing, and it holds still in the pause and under
  reduced motion. A low sun sparkles only from beyond the water or beside it, never from behind
  the camera, so a turn of the view can take it away; a high summer sun sparkles from every side.
- **The mirror** (the graphics settings' Water reflections, High and Ultra;
  [architecture.md](architecture.md#post-pass)): banks, bridges, houses, trees and boats mirror in
  rivers, lakes and the sea by 0.4 of the water's colour (`MIRROR` in
  `render/sky/water-shader.ts`, TUNED by eye), where the frame shows what the water's reflected ray
  meets: the post pass climbs the screen from each water texel until the ray passes behind what is
  drawn there. The foam, the current's streaks and the rain's rings mirror nothing, as they break
  the surface. What the frame does not show mirrors nothing, so the water keeps its own colour
  under the sky and under what stands past the screen's top edge, the mirror fading over the 16
  texels below that edge. The water at the screen's sides mirrors in full.
- **Swimmers**: a person swimming crawls (two frames, a stroke every 1.25 s), floating with its
  feet 0.66 of its height under the surface, so the water reaches its shoulders; an animal paddles
  with its trunk half under; the down and the dead float (a person 0.15 m under the surface, an
  animal by half its flank). Nothing floats under the bed, the ground at grade the water lies on
  (`atGradeY`): a swimmer's footing hangs in the water, and where the water under a deck is deep
  the deck is the level nearest it, so floating over the ground on its footing's level drew a cat
  swimming under the pier off Bocca di Magra on the deck. Wading, a body stands on the bed and
  the surface hides its legs. The player's x-ray shows no silhouette while he is in the water.

## Sources

The model takes a handful of published figures as facts, the way the climate model takes its
papers' ([weather.md](weather.md#the-climate-sources-record)); none of their data is shipped.

- ARPAL (Agenzia Regionale per la Protezione dell'Ambiente Ligure), *Annali Idrologici 2017*, part
  II: the Aulella at Soliera's catchment (208 km², mean height 667 m), its monthly mean flows, rain
  and runoff and its flow-duration curve over the years it was gauged, its 2017 daily flows (whose
  recessions halve in about a day), and its record flood (688 m³/s, 16 November 1968).
- Cox, Shand and Blacka (2010), *Australian Rainfall and Runoff Revision Project 10: Appropriate
  Safety Criteria for People*, as UNSW Water Research Laboratory Technical Report 2014/07 quotes
  it: the depth × speed people keep their footing to.
- UNSW Water Research Laboratory Technical Report 2017/07, *Vehicle Stability Testing for Flood
  Flows*: the depths a Toyota Yaris and a Nissan Patrol float at.
- Jarrett (1984), "Hydraulics of high-gradient streams", Journal of Hydraulic Engineering 110(11):
  the roughness of mountain streams.
- Thornthwaite (1948), "An approach toward a rational classification of climate", Geographical
  Review 38(1): the potential evapotranspiration.
- Barnes, Lehman and Mulla (2014), "Priority-flood: an optimal depression-filling and
  watershed-labeling algorithm", Computers & Geosciences 62: the map build's fill.
- "Impacts of water depth on pedestrian speed, gait, and stability: results from an experimental
  study", Acta Polytechnica CTU Proceedings: walking pace in knee-deep water.

## Tests

| File | Covers |
|---|---|
| `src/sim/water/__tests__/flow.test.ts` | the calibration against Soliera (mean, months, seasons, duration curve), Thornthwaite's 685 mm, a new game's rivers alike for a start and seed and spread across seeds, the woods' drought threshold on the 30 summers' soil lows, its hold through a shower, its eased edges and the 30 years' browning |
| `src/sim/water/__tests__/channel.test.ts` | a river's depth and speed read its flow width where a polygon draws it wider than `w`, the same flow through it, the bed unchanged; the rail bed within 4 km of Monzone station dry where a stream crosses it, at the mean, in a spate and in the 30 years' highest flood; streams within 1 km of it set 2 m under the ground (a road's fill over the channel) running in a culvert under it, the ground dry in a spate (red with the bed read on the fill) |
| `src/sim/water/__tests__/channel.long-test.ts` (`pnpm test:long`) | a ditch of 4.4 km² in 2 m crossing the track within 4 km of Monzone station running under it in a culvert as deep as its record flood, the rail bed dry at 1.72 m³/s per km² |
| `src/sim/water/__tests__/channel.map-test.ts` (`pnpm test:map`) | the whole rail bed of the map dry where a stream crosses it, at the same three flows |
| `src/sim/water/__tests__/spans.test.ts` | `bandedSpans` giving `insideSpans`' parts to the bit, for segments on a polygon's edges and vertices, across them, by them and clear of them |
| `src/sim/water/__tests__/spans.map-test.ts` (`pnpm test:map`) | the same for every waterway of every river polygon |
| `src/sim/water/__tests__/rivers-shared.test.ts` | the Tassonaro's polygon worked out once for the two tiles it lies in, the same whichever came first, and again once every tile that held it is dropped (red with each tile working out its own) |
| `src/sim/water/__tests__/rivers-shared.map-test.ts` (`pnpm test:map`) | in every tile, the river polygons it takes from the others to the bit those it works out alone |
| `src/sim/water/__tests__/swim.test.ts` | the hold (an adult's 1.2 m²/s, a child's 0.4), off the feet and back on, a swimmer's feet 0.7 of its height under the surface and never under the bed, wading's slowing, a sprint slowed to a wade by knee depth |
| `src/sim/__tests__/water.test.ts` | the Lucido's depth and current at the mean and in a spate; the player wading across, swept, swimming and out, and dry once he gets into a car in the water; people and animals swimming out and the dead drifting; a calm dog stopping at a spate's edge; a Panda holding in the Lucido and floating off in a spate; buoyancy at 0.3 and 0.7 m; a Panda ploughing to a third slower in a second of ankle-deep water, the truck hardly; stalling; a bridge keeping a walker dry, on every verge over the water of the bridges within 2 km of Monzone; the rivers rising under rain and falling back; determinism and a save mid-swim (determinism in `water.long-test.ts`) |
| `src/tools/__tests__/water-span.test.ts`, `water.test.ts` (`waterLine`) | a polygon's width the same along a straight river and across it, an island taking its share off it (95 m of a 100 m river with a 20 m island), a creek running in from the side the river's width at its mouth and its own 10 m up it; a vertex in a polygon taking its width where wider than the line's, none for a line with no vertex widened; the samples either side of a polygon's edge kept |
| `src/tools/__tests__/catchment.test.ts` | a braid's arms sharing the river's area at the fork and adding back to it at the rejoin; an unlisted tile's nodes (an L's notch) never read, outlets as the grid's edge is, so the ground beside them drains out and they bring no area; a river cut short of the grid's edge draining on down the water beyond the cut, not down a stream beside it; water coming in at the grid's edge no outlet for the water it joins; an inflow from beyond the grid carried down its stream from its node, and only there |
| `src/sim/water/__tests__/rivers.test.ts` | over a synthetic river polygon with an island and a lake a stream runs through (`waterIndex`): the river's level and current across the polygon, the island dry, the river's own bed beyond it; the bank square to the reach either side of the seam between two polygons of one river; the lake still at its level, its bank the nearest shore, winning over the stream; a water area's surface as the render draws it; a river polygon holding the river's water 14 m from a ditch's course outside it, and the ditch's own on its course inside (red with the nearest reach read on the whole course); over a sea cut into pieces along a tile line and the map's bound, the bank toward the coast across the cuts, from a piece with no coast of its own too, an islet's shore a shore, and the nearest edge from a piece alone; an edge closing a river polygon across its mouth no coast, a swimmer off the mouth heading for the beach beside it (red with the closure a coast); a stream with its bed under the sea's level standing at 0 m, slower by the depth the sea holds it at, and running as any river once a spate lifts it over; a long winding river polygon with an island and two waterways 64 m apart answering, on its vertices and edges, where they cross its bands' and squares' sides, and midway between the waterways, as a walk over every edge and reach (`walked.ts`, `water-oracle.ts`); a second lookup in it reading under a tenth of its outline and reaches (red with every lookup walking them all); working out which reaches run in one reading under half of its outline for each reach (red with `insideSpans`); the Tassonaro's polygon by Argigliano as the walk answers |
| `src/sim/water/__tests__/rivers-walked.map-test.ts`, `rivers-walked-cesena.map-test.ts` (`pnpm test:map`) | in every tile, `waterAt` over the ground at the mean flow, in a spate and in a great flood, and a river polygon's surface, to the bit as a walk over every edge and reach answers, at each water area's vertices, edges and band and square crossings, a hair either side of them, and on its squares' corners: Lunigiana's 1,140,842 points and Cesena's 596,505, 37,384 and 40,296 of them wet in the flood and dry at the mean flow |
| `src/sim/__tests__/water.test.ts` (the lakes) | the player swimming in the lake by the Solco di Equi and out; a Panda afloat there, drifting under 1 m with no current; in Lago Fario's 2.94 m, the swimming player's feet 0.7 of his height under the surface and his getting into a Panda afloat beside him, its wheels' ground more than 2 m over the bed |
| `src/render/__tests__/water.test.ts`, `water-cesena.test.ts` | the Bozzetti pond one quad a cell at its level with its `still` depth; the Aulella's water and a chunk of the Magra's drawn, to the bit, as a search of every reach of the polygon gives it at each node, and that chunk reading the reaches near its nodes, not every one at each (red with the whole polygon's searched); neighbouring chunks sharing their nodes (over Lago Curadi, taller than a chunk at 169 m, so across chunks wherever a part puts the box's corner, and the Aulella's polygon); on Cesena, whose Savio's polygon reaches its map's east edge, the polygon carried on over the apron east of the map; `inPool` by cell; a ribbon's quad left out only under the water on all four corners, the Aulella's ribbons stopping over its polygon; a river's ribbon over a bed falling from 0.5 m over the sea to 1.5 m under it, each vertex carrying `heldBySea` of its bed and `seaShare` of that, never drawn under 0 m at the mean flow (red with the two left off the ribbon, or `held` taken from the drawn height rather than the bed) |
| `src/render/__tests__/water-searched.map-test.ts`, `water-searched-cesena.map-test.ts` (`pnpm test:map`) | on both maps, every chunk a river polygon's water is drawn in, the apron's too, drawing at each node, to the bit, what a search of every reach of the polygon gives there, where two reaches lie as near too (Lunigiana's 1,732 chunks and 792,029 nodes, 33,795 of them ties; Cesena's 823 and 159,659) |
| `src/render/__tests__/water-coast.map-test.ts` (`pnpm test:map`, on the shipped map's coast) | off Marinella, the sea one quad a cell 0.05 m over 0 m in its shallows' colour, the sea's whole, as deep as it stands over each node; the sea carried on over the apron south of the map at the edge nodes' depth; the Magra's polygon at its mouth drawn where `waterAt` has its level at the mean flow and in a spate, the sea holding it up; the polygon meeting the sea flush at every node they share, wholly the sea's look there (red on the sea drawn at 0 m); the polygon's share of the sea's look at least 0.75, never stepping 0.2 between two neighbouring nodes (red with the share taken from the nearest reach: 0 where the Fosso Acque Medie's comes nearest); the ribbons of the 27 pieces whose bed dips under 0 m, 41,160 vertices, 24,975 of them on 26 pieces held up by the sea, none drawn under 0 m at the mean flow or in a spate, each in `seaShare` of its hold (red with the hold left off the ribbons); a cat swimming under the pier off Bocca di Magra, 1.66 m deep, floating in the water under its deck (red with the node floated over the ground on its footing's level: on the deck, 0.91 m) |
| `src/render/sky/__tests__/water-shader.test.ts` | `seaShare` none to 0.5 m, whole from 1.2 m, growing with no step between |
| `src/render/__tests__/reflections.test.ts` | level water in front of a house mirroring what its reflected ray meets first, the wall within 2 texels of the height the ray climbs to and nothing where the ray clears the roof; a bridge's deck mirrored in the water under it and the wall past it; the mirror share 0.4, fading at the target's top edge and not at its sides, none on dry ground or with the switch off |
| `src/tools/__tests__/water-areas.test.ts`, `water-areas.map-test.ts` (`pnpm test:map`) | the lakes and river polygons carved ([map.md](map.md#checks-and-tools)); on both maps, the lakes' beds, levels and shores (the sea left out: its floor is its own), the dry ones, a pool all of whose nodes are its edge at its spill as the tile pass carves the lines past it (red with the lines carved once), a ring holding a cell where a cell's centre lies in it, in a listed tile (`holdsCell`), a river polygon carved to its waterways where they run in it, not a ditch's course on the terrace beside it (red with the whole course read), a river polygon's surface falling through it and its outer edge left over its waterways' bed inside it but where a road under that bed claims it, no tree, parked car or spawn in the water; Lunigiana's sea beyond the play area under 0 m but at its coastline and where the shore raises it, with no isobath of the survey in it (`sea-checks.ts`, the coast's checks) |
| `src/sim/__tests__/water.map-test.ts` (`pnpm test:map`) | every verge over the water of every bridge of the map on the deck in a spate, but the service bridge 205066208 over the canal by the Magra's mouth and the boardwalks 203887802 and 203887804 ([Known limits](#known-limits)), which must still flood, so a fix drops them |
| `src/sim/map/__tests__/ground.test.ts`, `ground-slice-N.map-test.ts` (`pnpm test:map`) | `waterAt` and `waterUnder`, with the ground and surface lookups, read from the tiles: round Monzone station and over the x = 0 and y = 0 seams, the same answers whichever of the 4 tiles there came in whichever order, with nothing else read; over the whole of Lunigiana, at 21,257,558 points before the coast's part (seeded ones, half of them by the seams, every road and river vertex and a 4 m lattice over each lake's and river polygon's box) dry, at the mean, in a spate and in a great flood, to the bit what one grid over the whole map's water answered (`water-oracle.ts`, with the sea's rules: still water's cuts no shore, the sea pieces' coast shared, its closures across a river's or a lake's mouth no coast, no river under the sea, and a river polygon's water read on its waterways where they run in it) |
| `src/sim/map/__tests__/water.map-test.ts` (`pnpm test:map`) | the rivers' widths by reach (the Lucido's, the Aulella's, the Rosaro's, the Mommio's, the Bardine's, the Bardinello's, the Pesciola's, the Taverone's (32 km of watercourse) and the Rosaro's (1,026 m) above Comano's seams, the Osca's, the Penolo's, the Magra's, the Vara's, the Amola's, the Durasca's and the Canale Lunense's, and the coast's: the Torrente Parmignola's 5 m and the plain's canals' 4 m either side of the 5 m of ground that parts them from the ditches' 2 m (135653576 and 135653584), with the Magra's estuary 124–340 m across its polygon, from `water-sizes.ts`, and its vertices' flow width 200–240 m at the median there, 1.5–2.8 m of spate deep and under 1.5 m a.s.l.; every table of flow widths never under the line's `w`, wider only inside a polygon of the piece, and the polygon's width there; the Verde's, the Magra's and the Magriola's above y 26000, by the ways either side of each threshold of the Cisa's part, and the Gordana's, the Teglia's and the Verde's again in the Zeri's: the Gordana 4/3/1 at 788274091 and 7/7/2.5 at 788274102 and 788274114, the Teglia 4/3/1 at 788273636 and 788273607, the Verde 7/7/2.5 at 788546018 above 800 m and 7/10/2.5 at 788546026 below); Lago degli Aracci, the Villaggio's pond, Lago Peloso and Lago Grande at the water the LiDAR reads over them (1,170.6, 1,193.5, 1,240.2 and 1,522.3 m within 0.5, 0.5, 0.5 and 1.5 m), holding water, their shores not raised over it; every stream `OFF_MAP` lists in play and reading its area there, at the piece that starts at its point or, for an entry beyond the outline, at the piece of its name whose first sample is nearest it (red with the Torrente Dorgia's entry, with the north's once Bagnone's part grew the grid past y 13000, with the west edge's, the Vara's, once Pontremoli's part grew the box past x −23100, and with the Gordana's once the Cisa's part moved it to x −26000: the largest area of its name passed it; and `src/tools/__tests__/off-map.test.ts`, that every entry lies on an edge of the grid, red on the Gordana's at (−26000, 21126) once the Zeri's part grew the grid); catchments growing downstream with no jump at a tributary's mouth the water it joins could have given (812989995's 1.47 km² over its last segment, where the ditch it joins reads 0, may; the Fosso degli Stagni's 1.89 km², which the D8 brings in 20 m from its head, is a step `waterLine` keeps, not a jump over its last segment), the Lucido's 47 ± 2 km², the Rosaro's 14.5 ± 0.5 at y 13000 and 83 ± 3 at its mouth, the Aulella's 202.5 ± 3 at x −5300, 200.7 ± 3 at the Soliera gauge's sample (under ARPAL's 208) and 318.5 ± 3 at its mouth, the Bardine's 65.3 ± 2; the Magra's 54 (crossing y 26000, 53.96 on the map) and the Taverone's 67.9 ± 0.5 where it crosses x −4500, the Taverone's 86.7 ± 2 1.3 km above its mouth and the Magra's 937.5 ± 5 at y 3900; the Torrente Bagnone's 59.9 ± 2 where it meets the Magra; the Vara's 556.6 ± 2 where the outline cuts it and 605.6 ± 5 at Fornola, adding to the Magra, which crosses y −8500 with 1,644.9 ± 5 and reaches the sea with 1,698.5 ± 5, under it; Comano's lakes (Lago Paduli at 1,149.7 m, Padule, Lungo and Squincio, each one level, flat over its ring); the Vara–Magra confluence monotone, each water within 3 km of Fornola and every piece of the Vara meeting the water it joins at its level, none perched over its bed on the plain (red with a way ponded at its mouth left lower at its start); on the plain, the Magra's and the Vara's polygons holding their waterways' water from inside them, over the rivers by more than 1 m only a tributary's that meets them (red with the whole courses read: 213 points of a 16 m lattice); `canals.map-test.ts`, the surface and the bed of every water on the plain never rising downstream but within 25 m of a road or the rail (red with 47 beds rising 0.01–0.5 m on the coast's canals and the Magra), and every bridge's verges dry in a spate but the 22 known limits listed there (the Magra's estuary and its canal by the mouth); none of the outline's cuts draining a river down a side stream (the stream by Soliera, way 140780331, under 1 km², Il Canalaccio under 6, the Canale del Torchio under 5); no walk or drive wall a body in a wide river meets (a parapet on its deck's level meets none), shore walls by it, read by the outline of the lake or river polygon it runs in, points within 30 m of the play area's outline left out |
| `src/render/__tests__/index.test.ts`, `figures.test.ts` | no x-ray in the water, a swimmer floating at its shoulders and never under the bed; the swim frames |

## Known limits

- **One catchment model.** Every reach runs at the same discharge per km², so a 1 km² stream
  rises and falls as slowly as the 208 km² Aulella, and the Lucido's higher, wetter catchment
  runs as the Aulella's mean one does.
- **The weather's floods are small.** The weather's heaviest day drops 109 mm at 667 m (138 with
  the gain), so the model's floods peak near 360 m³/s at Soliera, half its record.
- **Wide channels.** The depth comes from a rectangular channel as wide as the water; a spate
  spreading over the gravel would run lower than that.
- **No pools.** The rivers have no deeper pools or weirs: in a dry summer the water is nowhere
  deep enough to swim in but in the lakes.
- **A screen's mirror.** The water mirrors only what the frame shows: the sky, the far side of a
  house and what stands past the screen's top edge mirror nothing, so a turn of the view or a
  vehicle driving off the top of the screen changes what a river mirrors.
- **Still lakes.** A lake keeps its level whatever the weather (no storage in the flow model), so an
  intermittent pond is always full and a stream through a lake steps to the lake's level at its
  shore. Lakes make no sound.
- **A river polygon's depth** comes from its waterways' flow width where it is wider than their line
  (`Water.span`, above), but the water across a polygon is its nearest reach's: where a tributary
  runs into the Aulella's polygon by Argigliano its own water, 0.86 km² (the Fosso di Tufo) or 17.7
  (the Tassonaro), stands lower than the river's across the width its polygon draws. Cesena's Savio,
  whose catchment the map holds only 4.7 km² of (2.95 until the Cesuola stopped draining out of the
  box's south edge, [map.md](map.md#6-river-carving-and-catchments-waterts-water-areasts-catchmentts)),
  reads a few centimetres over its polygons.
- **Snow at one height.** The snowpack lies at 667 m; the high Apuan snow and its spring melt are
  not modelled.
- **Silent floods.** The rivers sound as they do at their usual flow ([audio.md](audio.md)),
  whatever they carry.
- **Under a bridge.** A body that walks under a bridge on the bank (not yet in the water) is taken
  to be on its deck there.
- **Two boardwalks in a spate.** The estuary's boardwalks 203887802 (at (−13398, −8745)) and
  203887804 (at (−13406, −8710)), their decks at about 1.0 m, stand millimetres under a spate over
  the marsh: the Zeri's part's basin brought the Magra's area at y −8500 nearer the D8's (depth goes
  with area^0.547, `STAGE`), millimetres more water where they had stood dry by as little. The new
  area is the truer, and no rule of the data lifts a deck whose vertices Liguria's DTM sets at 1.0
  m, or lowers the Magra's flow under its basin's. Known limits the user accepted (2026-12-11),
  listed with the next in `water.map-test.ts`, which must still flood
  ([map.md](map.md#known-data-limitations)).
- **A canal's mouth in a spate.** The service bridge 205066208 (deck 0.6–0.7 m) over the 18 km²
  canal 135653587, 120 m above its mouth in the Magra's estuary polygon, stands 0.42 m under a
  spate (the canal's 4 m line, 1.05 m over a bed of −0.5 m): the NC5 draws its last 300 m 8–24 m
  across, and 7.1 m would clear it. The polygon's width covers only the canal's last two vertices
  (247 and 280 m). A known limit after three rounds ([map.md](map.md#known-data-limitations)).
- **Engines.** An engine that stalled in the water runs again once out of it: nothing hydrolocks.
- **A still sea.** The sea stands at 0 m: no tides, waves or currents, and a river stands no lower
  than it wherever its bed lies under 0 m, up a canal too, not only at its mouth.
- **The estuary's depth.** A river polygon held up by the sea is coloured by its waterway's depth
  over its bed, the sea by its own over the ground, so where they meet the colour steps a little:
  along the Magra's mouth the polygon reads 2.56–3.23 m deep, the sea 1.3–3.5 m (its nodes on the
  closure stand on the polygon's ground, 1.3 m under the sea), a few lighter triangles along the
  closure. The full map and the minimap draw the estuary in the rivers' colour still.
- **Far out to sea.** A swimmer heads for the nearest coast of the sea pieces its tile holds
  (those within 32 m of it); more than a tile's width out, where none of them has any coast, it
  heads for the nearest edge of its own piece, a cut, and finds the coast from the next tile. The
  retired coast test region had no such water.
