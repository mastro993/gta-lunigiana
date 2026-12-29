# Play area and built terrain

## The play area

**The play area** is the union of the region's parts, each its mask or else its rectangles.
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
meets it east of Lerici), with the coast's own edges ([`coast`](parts.md#coast)). Pontremoli's south
side west of x −22056.2 (y 11900), facing Liguria, is outline, and so are Zeri's south side (y
13400 and the bend below it), its west side and its north side, facing Liguria and Emilia-Romagna;
the regional border's 5 m line from (−10476, 26000) to (−4500, 22007.1), Bagnone's, to (−28800,
28133.5), the Cisa's, and from there west along Zeri's mask, with its bends, is outline, Emilia
beyond it terrain only.
Comano's border, from (−4500, 22007.1) to (8939.6, 13000), is outline, Emilia beyond it
terrain only. Cesena's is its square, south, east, north, west. Only + − × ÷ and square roots go
into it, so every architecture builds the same.

## The built terrain

**The built terrain** is the box round every part's rectangles, `BOUNDS` (`REGION.bounds`, written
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
i −19…−16 for j 15…17 ([Map files](files.md)). A later part fills a notch when its rectangles
cover it.

## Lines

**Lines** (roads, water, rail, barriers and the CTR's tracks) are clipped to the play area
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
outline in the box (`clipBeyond`), for the trees there to keep off ([Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts)), and the water for the catchments to
burn, so a river the outline cuts drains on down it ([The water beyond the play area](water-carving.md#the-water-beyond-the-play-area)); the map never carries
those.

## Rings

**Rings** (OSM and UCS areas, the surveys' road surfaces and mapped areas, the CTR's rail
polygons) are clipped to the built terrain's box with Sutherland–Hodgman, which only a convex
window clips right. **Buildings** are clipped to it too, then kept only where the centre of the
clipped outline (its vertices' mean) is in the play area: a house an outline edge inside the box
cuts (an L's notch, a mask) stands whole or not at all, while one across the box's edge is clipped
to it and kept by the centre of what is left. So are the level
crossings and platforms (`heldInPlay`), which belong to the rail and roads the outline cuts.

## Points

POIs, bus stops, OSM place nodes, the player's spawn (1.3 m from the outline) and the parked spots
(5 m) must lie in the play area (`inPlay`, an edge counting as in it). Trees cover the region's
tiles, beyond the play area too, 1 m inside the built terrain's box ([Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts)), so the tiles an L leaves unlisted
have none.
