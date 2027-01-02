# Collision walls

Modules: `walls.ts`, `parapets.ts`, `mouth-links.ts`, `bore-walls.ts`, `deck-walls.ts`,
`rail-deck-ends.ts`.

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
| `cliff` and `city_wall` barriers, and the garden walls, fences and hedges ([Garden walls, fences and hedges](enclosures.md)) | yes | no | yes |
| `guard_rail` barriers, and `breakwater` ones (a breakwater's or a groyne's outline) | no | no | yes |
| The play area's outline (each ring's edges in ring order, 64 m pieces) | yes | no | yes |
| Road-exit caps (4 m in along the road, where drivable roads leave the area: across its carriageway and 1 m past, but on no other drivable road's carriageway, `exit-caps.ts`) | no | no | yes |
| Bridge parapets (w/2 + 0.25 m each side of a drivable bridge's deck, where `lines.ts` draws them, each at its deck's level; open where the carriageway of a road on the deck's own level, as drawn, lies across them: a junction on the deck, a road or tunnel that turns as it carries on from it, and the inside of the deck's own bends, where one segment's piece runs on across the next one's carriageway; and on along a mouth link to its tunnel's mouth, [Mouth links](#mouth-links)) | no | no | yes, on the deck's level |
| Bore walls (w/2 + 1 m each side of a road tunnel's carriageway, `BORE_KERB`, where `bores.ts` draws its walls, each at its floor's level; round the outside of each bend and round each joint or fork of bores, out to the narrowest one's walls, and across each end of a bore at a joint or on a bore running on through; open where a road on the floor's level reaches them, a bore's room out to its walls, a joint's disc or another road's carriageway: the inside of a bend, a junction in the tunnel, the next bore at a joint, a ramp beside it; and where the hill over them stands 0.25 m or less over the floor, where none is drawn; ending at each mouth) | yes, up to 1.75 m under the highest floor by each (`WALK_SINK`), on its level over a road 2 to 3.85 m under it | no | yes, on the floor's level |
| A path's or steps' bridge's indoor end 2 m or more over the ground (`lift-ends.ts`, issue #247), unless another such bridge goes on from it: at a lift whose shaft the map does not draw, across it 0.35 m past its last point and 2 m back along both sides, at the deck's level (the goods lifts' bridges 838329916 and 838329918 by Pontremoli end about 23 and 17 m up, and a walker went on off them) | yes, on the deck's level | no | yes, on the deck's level |
| A building passage's floor's edge (`passage-edges.ts`): its walkers' reach (`footReach`) either side of its line and round each vertex, but no farther past a vertex along the segments meeting it than the carriageway's half and 0.3 m, where the game's floor ends (`onVerge` in `ground-model.ts`), where the footing 0.1 m past it, where a walker stepping off lands, lies more than 2.1 m (`ONE_LEVEL` and the levels' rounding) under the floor, so nobody on that lower ground meets it; open where a way goes on at the floor's level. OSM often draws the way on past its house, where no bore wall stands: in Gragnola the floor of 700763260 stood 5 m over the stream's bank | yes, on the floor's level | no | no |
| A rail bridge's deck (`rail-deck-ends.ts`): no rail deck is ground, so someone walking the track onto a bridge stepped off its end onto the ground under it, and someone coming in at an angle or round an end's tip stepped onto it from beside it ([Nobody on a rail deck](../gameplay/trains-player.md#nobody-on-a-rail-deck)). Round each rail deck (its pieces joined on one level, `jointsOf` in `deck-ground.ts`) wherever the ground under its slab, read every 0.5 m along and across it, falls more than `ON_DECK` (0.5 m) under its top: on the slab's outline (2.0 m off the track's line), so a body outside it never stands over the slab: across each end that no other piece goes on from, and along both sides of every piece (each segment's edge on to where the next one's begins, so a bend leaves no gap) wherever the ground where someone beside it stands, a body's radius out, lies within `ONE_LEVEL` and 0.1 m (`LEVEL_STEP`) of the top, at the deck's top there; open where a road's walkers (`footReach`) or a platform reach it on its level (within `ONE_LEVEL` and 0.1 m), as a parapet opens | yes, on the deck's level | no | no |
| The low space under a road bridge's deck ([Walls under the decks](walls-under-decks.md)), on the ground's level | where the deck's underside stands under 1.8 m over the ground | no | under 2.65 m |

Water stops neither feet nor wheels: the player wades and swims, and vehicles float
([water.md](../water.md)). The shore walls are the water's edge: the game joins them to the walk walls
for where people and animals spawn, and to the drive walls for the AI drivers' lanes and the
vehicle spawns (`wallsNear`'s `land` and `traffic`). The build still keeps the spawns
and traffic's dead ends clear of the water: it checks them against the walk walls with the shore
and against the drive walls with the water's cells open where a drivable road crosses, as the drive
walls held them before, and stores neither of those.

## How walls are traced

### Road buffers and river banks

- Road buffers are padded by half a cell plus the simplification tolerance, so no traced wall
  comes within w/2 of a centreline. The carved banks of the wider streams skip the slope test, and
  so does the edge of a river polygon its river runs through (2 cells either side of its rings),
  carved to its river's floor: they are the way out of the water. A lake's bed only shelves, and so
  does a river polygon's whose river the map does not hold, so their banks are walled as steep as
  they are.
### The sea's cells and breakwaters

- **The sea's cells** (issue #13) are the shore's as a lake's are, but where the ground at a cell's
  centre (on the SW–NE diagonal the terrain splits it along) stands over the sea's 0 m: a
  breakwater or a pier's area raised in the sea, or a shore cell's dry half, is dry land, so a
  breakwater the coastline runs across holds no shore wall on its rock. A breakwater's or a groyne's
  outline (`breakwater`, [The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)) stops vehicles alone, as a guard rail
  does: its rocks are too steep to drive up and walkable. It opens only where a drivable road's
  middle reaches it, as a guard rail does, so a path onto it leaves it walled for vehicles; a crash
  into it sounds like rock ([audio.md](../audio.md)).
### Roads through houses

- Where a drivable road (not a tunnel) runs through or along a footprint, the house gives way:
  OSM centrelines and the surveys' footprints disagree by a metre or two, and none of these roads is
  tagged as a passage. `clipBuildings` cuts a corridor of min(w/2, 1.2) m half-width out of the
  footprint (rasterised at 0.2 m and traced like the walls), so the house drawn and its walls are
  one outline. A footprint cut in two becomes two buildings with the same id; slivers under
  4 m² are dropped. A clipped house takes a pitched roof only where what is left still nearly fills
  its rectangle or splits into wings. A drivable bridge's deck clips over its
  whole w/2, as a motor road does, since no house stands on a bridge (issue #19): the SR445
  substation −284056252255931 stood under 552592647 at (−3256, 4472).
### Arches, and houses over a bore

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
  does cut keeps its unpadded carve, bit for bit ([A road through a house may pass a wall 0.88 m off its centreline](limits-edges-villages.md#a-road-through-a-house-may-pass-a-wall-088-m-off-its-centreline)). A motor road's corridor is
  its whole w/2: no arch spans a motorway's or trunk road's tunnel, and the 1.2 m left the Secante's
  7 m tunnel under a house in Cesena a 2.4 m gap, too narrow for traffic, which cut 1.45 km of it
  off. A tunnel opens a house's walls only where its bore passes the house at its level, the house's
  floor (`z0`) less than the bore's clear height (its `maxheight`, else 4 m, `UNDERPASS` in
  `kinds.ts`) over the road abeam the footprint's middle (its level read off the ground model,
  `levelOn`), as the mouths' bake reads a house over a way (`houseWalls` in `house-walls.ts`). Over
  a bore deep under it the house keeps its walls (issue #20), and those within the bore's corridor
  and a 1 m kerb, where its traffic goes, take a level (a wall with a level, [Walls with a level](#walls-with-a-level)): the terrain's
  midway along each, split where that ground spans 3 m or more (`SPAN`, as under the decks), so each
  stops anyone on the hill round the house within 1.5 m of its level and nothing in the bore; the
  rest stand at every level. The A15's 10 m Galleria Fresonara opened the house −1475651980358925 on
  the hill 80 m over it at (−19236.6, −4601.2), and anyone walked in; each of a house's walls
  levelled whole at the ground at its middle, the wall from (−13542.7, −5846.7) to (−13555.5,
  −5846.3) stood 2.59 m off its level at its east end, and a walker passed it there.
### A barrier over a road tunnel's bore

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
### Road-exit caps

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
### Tree trunks

- Tree trunks are not stored as walls. `wallsNear` indexes the trees as points and adds a 0.5 m
  square (`pushTrunk`, `TRUNK` in `kinds.ts`) around each tree a query reaches.

## Walls with a level

**Walls with a level** (issue #91): a wall may carry a level, m a.s.l., and then stops only a body
whose ground stands within 2 m of it (`ONE_LEVEL` in `kinds.ts`, `onOneLevel`): a car whose
wheels, or a person whose footing, stand there. Every other wall stands at every level. The
bridges' parapets, the road tunnels' bore walls, the walls under their decks
([Walls under the decks](walls-under-decks.md)) and a house's or a barrier's over a bore deep under it ([How walls are traced](#how-walls-are-traced))
are the walls with a level. A parapet (`parapets.ts`) needs one: walls are flat lines, so a
parapet that stopped everyone would close the road under its
deck too, and so it used to open wherever any
road's carriageway reached it, the road under the deck included, and a car on the SR445's viaduct
west of Gragnola (552592654, at (−2674, 4584)) drove off it there and dropped from 148.5 m onto
the residential road 140780578 under it. Each parapet wall takes its deck's top at its middle (its
profile plus `ROAD_LIFT`, to 0.1 m), and a parapet opens only where a road's carriageway, as it is
drawn, lies across it with its surface as the game reads it (`roadLevel` in `ground-model.ts`: at
grade, over the terrain where that stands higher) within 2 m of the deck's top there. A carriageway
is drawn square at its road's ends and fills the outside of its bends (`carriagewayCorners` in
`src/sim/map/carriageway.ts`, which opens the drawn railing too, [Bridges'
railings](../architecture/render-roads.md#bridges-railings)). So a road that turns as it carries on
from the deck opens the parapet on the inside of the turn, however the two are tagged, and one that
carries straight on leaves both whole to the deck's end, however wide it is: a road opened them in a
half circle past its own end too, and a car drove through the last metres of the railing, 3.7 m at
the viaduct 552592654's west end (issue #488). One passing under the deck does not open it, even the
SR445 itself, which runs on from its bridge 552592647 west of Gragnola and turns back under it 5.8 m
lower. A deck is cut into parapet pieces whose top rises at most 0.1 m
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

### Mouth links

A deck's parapets run on along a mouth link to its tunnel's mouth (`mouth-links.ts`, `parapets.ts`):
a drivable road at grade, no longer than the shortest vehicle (`LINK`, the Ape's 2.9 m), from a
drivable bridge's end to a drivable tunnel's mouth (a building passage's too), that no other
drivable road meets. Any vehicle on one stands partly on the deck or in the tunnel, so the three
are one way through and open none of its walls.
These stand w/2 + 0.25 m off its line, at its surface, each joined to the deck's parapet where that
one stops: at the deck's end, or farther back where a link that turns opens it. Any other road on its
level, a footway too, opens them. Without them, a car dropped up to 5.5 m into the river off the
2.2 m between Via Borgo Lucido's bridge at Gragnola (140780476) and its passage.

## Bore walls

### The floor of a bore

**Bore walls** (`bore-walls.ts`, issue #265): before, nothing stood where `bores.ts` draws a road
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
every built map (`floorFaults`).

### A road at grade inside a bore's walls

A known limit, left on purpose: where a road at grade reaches inside a bore's walls, the nearest
surface wins (`groundZ`), so a wheel thrown up off the floor can land on that road, as in the kerb
of Cesena's trunk tunnel 58683568. Of 7,320 passes aimed at the 40 drivable tunnels with such
points, 43 had a wheel lifted over `ON_DECK` (0.5 m), and 10 ended elsewhere for it. Holding the
floor by the wheel's height, the car's level or the ground its wheels last touched gave the floor
to cars on the road beside in 94, 33 and 15 of 5,232 passes, and left 0, 19 and 28 of the lifts.

### The walls on the floor's level

The build
stands the walls on the floor's level as the parapets stand on the deck's (`pushLevelled`'s
pieces), so they stop a car in the bore and none on the hill over it, and in the walk walls too:
among the drive walls alone, they let someone walking at the side of the SR445's tunnel through
and, past its floor, 16.7 m up onto the hill (issue #268). There they stand up to 1.75 m lower
(`WALK_SINK`, `ONE_LEVEL` less `COVER`): a body meets a wall within 2 m of its level, and on the
floor's own they stopped someone on the ground 0.7 m over an underpass. Each reaches just over the
highest floor along it and a person's radius past it, as a path tunnel climbs up to 86%, and,
where the two leave room, no higher than the ground over it. Over a road 2 to 3.85 m under the
floor, which the lowered wall would cross (Cesena's stacked garages below), they keep the floor's
level.

### The edge of a bore's room

The walls are the edge of the room the bores leave on the floor's level: each segment's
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
end stands.

### What is on the floor's level

On that level is within `ONE_LEVEL` + 0.1 m of the floor at the wall or `REACH` (5.4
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

## Levelled pieces

**Levelled pieces** (`pushLevelled` in `wall-pieces.ts`, the parapets' and the bore walls'): a
segment is cut into even pieces by all its surface rises and falls, read every metre, so that
surface changes `LEVEL_STEP` (0.1 m) at most along a piece where it changes evenly, each piece 0.5
m long at least, but a segment shorter than that, which stands whole. Cut by its ends' levels
alone, Cesena's 111 m path tunnel 23605012, whose floor sags 5.4 m and back, stood in 16 m pieces
up to 2.2 m off its floor; and every 0.1 m of a 1.4 m path tunnel climbing 3.9 m (Lunigiana's
717088463) made pieces 4 cm long, nothing once on 0.1 m.
