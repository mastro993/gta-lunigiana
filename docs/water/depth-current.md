# Depth and current

Every vertex of a river or stream knows the catchment upstream of it, so its depth and current
follow from the discharge per km², q.

## Catchments

**Catchments** (`src/tools/catchment.ts`): the map build burns the water's profiles 100 m into the
4 m terrain grid, fills it (priority-flood with an epsilon, Barnes et al. 2014), routes each node
to its steepest lower neighbour (D8) and accumulates the 4 m cells downstream. Each piece starts
with what the pieces ending where it begins bring, and each vertex keeps the most its own burned
nodes gather within a node of it, never less than upstream but past a fork, whose arms share the
river ([Forks](#forks); `Water.area`, km²). Nodes
within two of another water's are left out, and a piece's last vertex keeps what came down to it:
D8 may route the water it joins through a tail running beside it. The grid's edge is the outlet,
and so is every node no listed map tile holds (an L-shaped region's notch, which the build reads
no terrain in: [map.md](../map/pipeline.md)), so no ground beyond either counts. The water past the
play area's outline but inside the box is burned too, owning no node, so a river the outline cuts
short of the box's edge or a notch drains on down its own water: without it, its trench ended 100
m under the ground past the cut, the fill made it a lake as high as its lowest way out, and D8
crossed the lake down a side stream. Water coming in from beyond the grid keeps its ground at its
first nodes, so it is no outlet for the water it joins
([The water beyond the play area](../map/water-carving.md#the-water-beyond-the-play-area)). The grid
holds the whole basin above the Soliera gauge, the Rosaro's heads under the Cerreto pass included
(issue #23), and the Fosso Carpineto's 1.7 km² come in from beyond the notch east of x 6000
(`OFF_MAP` in `src/tools/off-map.ts`). ARPAL gives the gauge 208 km², more than the DTMs' basins
there, so the flows per km² come from the gauge's 208 and the map's Aulella at Soliera carries its
own area's share of the gauge's flow. The Bardine joins the Aulella below the gauge, so it changes
nothing of the gauge's flow. `water.map-test.ts` holds the Aulella and its tributaries' areas to a
D8 on the 10 m DTM, each within a tolerance (the list is in
[The checks on the catchments](../map/water-carving.md#the-checks-on-the-catchments)).

## Forks

The arms of a fork share the river by their widths and bring it back whole where they meet
(`shareWater` in `src/tools/share-water.ts`). D8 sends all of a river down one arm and none down the
others, so what it gathers on an arm is corrected by what that arm has more or less than its share,
and where the arms meet the corrections cancel. By width, as a flow's depth goes with the water per
metre of width, the arms stand about as deep as each other and a 2 m side arm takes little of a 9 m
river. The arm D8 ran down is the one that gathers the most along the first stretch of it that can
be read, above the rejoin: an arm of a few metres lies too near the others to be read itself.

Arms are the pieces that start where another ends, and a piece that leaves a river whose line runs
on and meets it again, where it has the river's name or D8 sent the river down it (two unnamed side
arms of the Savio). Where the two never meet the river keeps its water and the piece what it
gathers: OSM stops the Uso's line at Bellaria 9 m short of its next piece, and a share left on it
would be lost to the 3.5 km below. Any other piece that leaves a river running on is a mill's or a
ditch's and brings none of its water, as in the widths by reach (`upstreamKm` in `water-sizes.ts`).

## The Magra's and the Taverone's heads

**The Magra's and the Taverone's heads** (issues #19, #22, #23, #24, #25 and #26): the grid holds
the Magra's source, the Torrente Bagnone's basin and the Taverone's, and the Gordana's, the
Teglia's, the Orsara's and the Betigna's basins, so they rise in play. The
Magra's top piece, OSM way 789858145, starts at (−12757, 30369) where the Canale di Ronco and the
Fosso del Morasco meet; the Torrente Bagnone meets it at (−14849, 14198), and the Taverone, with
the Civiglia, meets it at Aulla. Their flows per km² are the Aulella's at Soliera: the Magra has
no gauge the calibration reads, and the gauge at Calamazza is quoted at 932 km², not verified
([The streams from beyond the grid come in at one point each](../map/limits-buildings-water-trees.md#the-streams-from-beyond-the-grid-come-in-at-one-point-each)). The Autorità di bacino del Magra gives the Bagnone
59 km² and the Taverone 87.2, and the map reads within the checks' tolerances of a D8 on the 10 m
DTM.

## The Vara

**The Vara** (issue #20) comes in over the box's west edge with 552.6 km² (`OFF_MAP`, a D8 on
Liguria's DTM and Regione Toscana's 10 m DTM where it crosses x −24000 at y 3995) and meets the
Magra at Fornola (the Autorità di bacino del Magra's PGRA gives it about 600 km² there). The
Magra meets the sea at (−11280, −12780) with a little under the about 1,700 km² the Autorità di
bacino gives its basin at the mouth (1,698.5), as the map leaves out the rivulets beyond the
grid's edges and the Vara's D8 reads under the Vara's basin. Their flows per km² are the Aulella's
at Soliera too. Over the west edge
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

## The channel

**The channel** (`channelOf`, `channel.ts`): as wide as the water (`Water.w`, or a vertex's flow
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
surface nor the deeper of `depth` and its flood's depth (`FLOOD`, 1.72 m³/s per km², the design
flood) under the rail bed: the map build lays the rail bed across a stream at grade, banks
it up beside it and leaves the ground under a low CTR bridge at the track's level, and the stream
runs through the culvert or under the deck. Near is within the water's own reach (`reachOf`, its
gravel bed's half-width: 3 m on a narrow stream) of the rail bed's 4 m, since a vertex holds water
that far across it: the vertices within 2 m of the centreline alone left 0.06 m on the bed's edge
beside two of the culverts at the mean flow and 0.24–0.31 m in a 0.6 m³/s per km² spate. The whole
rail bed stays dry where the streams cross it at every flow up to the design flood (357 m³/s at
Soliera, 1.72 m³/s per km², the highest hourly flow of 30 years of the model's weather when the
culverts were sized; [the weather's own now runs over it](tests-limits.md#known-limits)), whatever
their catchment: a ditch by Luni station (503040141)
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

## At a point

**At a point** (`waterAt`, `rivers.ts`): the nearest reach within its gravel bed's half-width
(`Water.bed`; a narrow stream's 3 m). Across the reach the surface is level, so the depth is the
level less the floor a body stands on; the water spreads over the gravel as it rises. The current
runs down the reach at the mean speed × (depth / mean depth)^0.83 (Manning's speed with depth,
at most 1.5 times the mean depth's), so it slows to nothing at the water's edge.

## From the point's tile

**From the point's tile** (`placeAt` in `src/sim/map/tiles.ts`): every river and stream lies
whole in each tile its bed or water reaches (`max(HALO, Water.bed, Water.w / 2)`), so the
tile under a point holds every reach whose bed reaches it, every lake and river polygon over it,
and each such polygon's waterways (the cut puts them in every tile the polygon lies in). A tile's
reaches go into 32 m buckets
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

## In a river polygon

**In a river polygon** (`Area.waters`,
[Water areas](../map/water-areas.md#water-areas)): the nearest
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
falls into the Magra's polygon (the Calcandola's, 375205186's and 238380857's). The way to the bank
is square to the reach, as on a line: an edge of the polygon may be
another polygon's of the same river (the Savio is 12 of them in Cesena). OSM's water with no
`water=*` tag is a lake, but one a watercourse of its very name runs through is that river's
polygon (`riverOf` in `src/tools/features.ts`, issue #20,
[Features: areas, the sea and the shore](../map/features-areas-coast.md#areas)): the lower Calcandola, way 814811500, read as a lake held
at its lowest edge node (3.1 m, by the Magra) up to 17 m under the ground the stream through it
crosses, left the stream dry for its last 568 m and 1% of the polygon wet at the mean flow; as
the Calcandola's polygon, 52% of it is wet at the mean flow and 91% in a spate. Of the water
polygons in Lunigiana's OSM (95) and the coast's, Pontremoli's and Cesena's, the rule changes
this one alone: Lago Fario and the Canale di Agnolo's reservoirs, which unnamed or other streams
run through, stay lakes.

## What a tile's first water lookup works out

Which parts of a river polygon's waterways run in it. Each reach is cut and tested against the
outline's edges in its bands of y alone (`bandedSpans` in `src/sim/water/spans.ts`), to the bit as
the build's `insideSpans` over the whole outline. A polygon a tile in memory has worked out already
is taken from that tile (`riversHere` in `rivers.ts`): each tile it lies in holds it and its
waterways whole, so each would work out the same, and it goes with the last tile in memory that
holds it. A chunk's build works it out in steps of 256 reaches or a water area over several frames
(`readyWater` in `rivers.ts`, `derivedInSteps` in `src/sim/map/stepped.ts`); a lookup of the sim's or
another's that comes first, or while it is half made, takes the whole answer at once, the same one.
Whole, it is one step's or frame's work: in Node on a 4-core cloud container, over the 133 tiles
with a river polygon, a tile's whole water takes 18 ms as the first tile to hold its polygons (30 ms
the slowest) and 7.5 ms as a later one (17 ms), 2 of the 133 over 16 ms, and took 53 ms (64 ms), 90
of them over 16 ms, with the outline walked whole for each reach (medians of 5 builds, the code
compiled).

## What a lookup reads of a river polygon

**What a lookup reads of a river polygon** (`holds` in `spans.ts`, `nearestIn` in `rivers.ts`): a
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

## A river polygon's flow width

**A river polygon's flow width** (`Water.span`, `src/tools/water-span.ts`, issue #21): the depth and
the current of a waterway where it runs in a river polygon follow the polygon's width, not the
line's `w`, which is 25 m at most. The Magra carries close to 1,700 km² into an estuary 124–340 m
across (OSM relation 21151807): a spate (0.6 m³/s per km²) stood 5.46 m deep there over a bed of
−1.3 m, flooded the Ponte della Colombiera 162856704 (deck 1.5–2.6 m), the service bridge 205066208
and 19 boardwalks over the marsh, and left Sarzana's footbridge 93746068 0.11 m under the water.
The build gives each vertex of a waterway inside a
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
estuary's spate stands about 2 m deep and under a metre and a half a.s.l., under the deck of every
bridge across it but the canal's and two boardwalks' ([Known limits](tests-limits.md#known-limits)).
A tributary running into a polygon takes the
river's width there too, so its water, the polygon's nearest reach near its mouth, is shallower
where it enters than upstream: the Tassonaro's in its polygon by Argigliano (19 m at the
median) 0.42 of the depth its 4 m line gave.

## In a lake

**In a lake** (`Area.level`): still water at its level, whatever the rivers carry, with no
current; the way to the bank is toward its nearest shore. The Cisa's part has two, Lago Verde at
(−26662, 27492), level 1,044.7 m, and Lago di Screvarezza at (−17984, 33846), 1,221.1 m, and the
Zeri's four ponds by the Zum Zeri ski area and Monte Gottero: Lago degli Aracci, the Villaggio's
artificial pond, Lago Peloso and Lago Grande, which straddles the box's west edge. A lake's level
is the terrain's, the LiDAR's flat surface over it capped at its spill, and OSM's `ele` raises it
only as high as the highest node inside the lake: OSM's 1,244 m for Peloso and 1,550 m for Lago
Grande stand over every node of theirs and are not believed
([Water areas](../map/water-areas.md#water-areas)). A lake wins
over a stream through it. Its bed shelves 0.1 m a metre from the shore, 3 m deep at most: the lake
by the Solco di Equi is 1.5 m deep in its middle, the Bozzetti pond 0.5 m, Lago Fario 2.98 m.

## In the sea

**In the sea** (`Area.level` 0, `SEA_LEVEL` in `channel.ts`): still water at 0 m, as a lake is,
over the sea floor the map build carves from Regione Liguria's survey of it, 9.60 m deep at the
median of the retired coast test region's sea cells and 16.0 m at most
([The sea floor](../map/water-areas.md#the-sea-floor)), its edge
OSM's coastline, led round the beaches it cuts ([The sea and the shore](../map/features-areas-coast.md#the-sea-and-the-shore)). The build cuts it into a piece per
tile, each the tile's square cut to the map's bounds, so a piece's ring runs along tile lines and
bounds where the sea goes on: those edges are cuts, not shore (an edge along x or y = k × 2000 m,
or along the bounds; `isCut` in `banks.ts`, for any still water: the L test region's bounds cut
the lake by the Solco di Equi at x 2400, and a swimmer there heads for its shore, not the cut).
The way to the bank is toward the nearest coast of any sea piece the point's tile holds
(every piece within 32 m of the tile, whole), islets included; where none holds any coast, the
nearest edge of the point's own piece. An edge that closes a river or a lake of the tile across
its mouth is no coast either (`coastOf`: the water's area lies 0.5 m off the edge's middle on its
land side, as the build's shore line has it,
[The sea floor](../map/water-areas.md#the-sea-floor)), as the water
goes on into the river there: 20, 60 and 120 m out from the middle of the Magra's closure a
swimmer headed north across it into the river, whose bank sent it back out to sea, and slid
along the mouth between the two; it now heads west, for the shore and the jetty west of the
mouth (banks (−0.92, −0.40), (−0.99, −0.13) and (−0.97, 0.24)). Before the cuts were told from
the shore, a swimmer headed for the nearest coast from about a fifth of the sea alone, and some
swam straight away from it, for a cut 12.5 m off. A tile that holds a sea piece but not the
river polygon past its mouth keeps the closure as coast: the retired coast test region's 3 southern
tiles and −5_−7 keep the Magra's 2 edges, the nearest coast of no point of the lattice there.

## Where a river meets the sea

**Where a river meets the sea** no river stands under the sea's level: its level is the larger of
its bed plus its depth (stage × q^0.353) and 0 m, so at its mouth the sea holds it up at 0 m at
low flow and a spate lifts it over. Where the sea holds it up the same flow runs through the
deeper water slower, at the mean speed × (its depth at that flow / the water's depth over the
bed). Where every bed lies above 0 m nothing changes: the lookups answer to the bit as before the
rule. The Magra's bed lies more than 3 m under the sea's level at its mouth, and the canals of the
coastal plain, beds under 0 m too, stand at 0 m.

| Where | at 1 m³/s (Soliera) | 9 m³/s, the mean | 21 m³/s | 125 m³/s, a spate |
|---|---|---|---|---|
| Torrente Lucido below Monzone station (34.8 km², 11 m, 1.9 %) | 0.08 m, 0.19 m/s | 0.26 m, 0.52 m/s | 0.41 m, 0.77 m/s | 1.10 m, 1.72 m/s |
| Torrente Aulella above Gragnola (59.5 km², 9 m, 0.3 %) | 0.13 m, 0.24 m/s | 0.44 m, 0.65 m/s | 0.70 m, 0.95 m/s | 1.86 m, 2.13 m/s |
| Torrente Caldanella at Equi (10.9 km², 6 m, 0.6 %) | 0.06 m, 0.14 m/s | 0.21 m, 0.38 m/s | 0.33 m, 0.56 m/s | 0.87 m, 1.25 m/s |

At the mean flow nearly all of the 2 m and 4 m streams carry water (a catchment over 0 km²); the
rest are headwater gullies, dry as real ones are.
