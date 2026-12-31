# Checks: rail and profiles

## The rail in the built map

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
m, the line at 77.9 m); no 40 m chord of any line curves tighter than 200 m (RFI gives 300 m for the
Lucca–Aulla line, but the CTR surveys 212.2 m on the line's approach to Aulla, way 183923138 at
(−11631, 4330), and the rounded tunnel 140772193 curves at 216.8 m; chords under 40 m see the CTR's
own drawing, 191 m at 20 m); two tracks side by side within 6 m stand within 0.3 m of each other in
level (the twin rule's 0.1 m, the 0.1 m rounding and `keepSamples`' 0.03 m on each track); and a
parked car's box keeps 2.8 m from at-grade running track and 1.94 m from a loop or siding; and,
since the Cisa's part (issue #25's acceptance), every line climbs or falls at most the rail pass's
2.5% over any 100 m, plus the 0.1 m rounding, up to the Borgallo tunnel at the Emilia border, which
the general check (4.25% over 8 m) did not cover. On the map before the rail moved onto the CTR the
chain, crossing, terrain-over-track and parked-car checks fail; the curve check fails without the
spline's reweighting (249 m at the Terma tunnel's south portal); on the map before the switches, the
bridges and the parked cars were mended the repeated vertex (Gragnola's loop at the stub's switch),
the ground (8.2 m under the track north of the Aulella bridge) and the parked car (2.02 m) fail.
## Run-outs and the rails drawn

`src/sim/rail/__tests__/lines.map-test.ts` holds each line's run-out ([The railway in the
map](railway.md)) on the stored track vertex by vertex, straight and level past its end, and over
the drawn run (within the bounds, off bridges, out of tunnels) the terrain at most 0.05 m over its
bed and 0.5 m under it (the rail bed's `BED` and `BANK`, `checkTerminals`; at the terminal itself,
in play, the terrain may lie at most 1 m under the bed, `IN_PLAY_UNDER`: the SS62 runs 7.9 m off the
Pontremolese's north terminal, 2.7 m under it, and the terrain there lies 0.94 m under the bed): the
map before the run-outs had it 16.75 m over the bed 192 m past Rometta, and 174 m past Pieve San
Lorenzo, whose straight run had been at grade inside the hill. The same file checks that two of the
map's lines share track exactly where they run the same pieces or past the same terminal, at the
same points (`checkSharedTrack`). `src/render/__tests__/rail.map-test.ts`, `rail-cesena.map-test.ts`
and `rail-l.map-test.ts`, each in a process of its own, find both rails drawn every metre of every
drawn run out of a tunnel, at the rail head within the bounds (`checkDrawnRuns`; Lunigiana's east
one lies in the Lupacino), the last two with `checkTerminals` on Cesena and the L; each failed on
its map before (no rails drawn where the trains ride; on Cesena and the L the old apron track ran
square to the edge, not along the run-out). In `src/tools/__tests__`, `rail-runouts.test.ts` checks
the walk (OSM's way from its cut, then on at shared nodes the straightest way; none for a cut off
the outline or where no piece of the terminal's way has its cut beside it; through a way the track
passes a switch of); `rail-match.test.ts` checks the matching (a run keeps to its track past a
nearer parallel one, tunnels and track ends stay unmatched), the simplification, the smoothing
spline, `insertOn` giving its id to a vertex already there and `pruneShort`; `conflate.test.ts`
conflates a synthetic line with a tunnel, a level crossing, a culvert, a loop and a siding crossed
by roads, the half-segment guard, Gragnola-style swaps, a line no CTR maps (kept as OSM has it), the
CTR's crossing polygons, a siding the CTR draws from beside its switch (it starts at the switch) and
a road that only ends on the line, moved with it onto the CTR's track where it is nearest, as the
driveway 1455968336 at Santo Stefano di Magra; `rail-spans.test.ts` slides a bridge end to keep its
river (and its margin), adds a culvert, leaves a stream under a CTR bridge alone, cuts at-grade
track into the CTR's bridges and takes one out past a stream crossing under it (`spanned`);
`rail-graph.test.ts` cuts a piece at a switch, finds a line straight through turnouts past a passing
loop, a yard and a spur, takes junction headings over 5 m, and finds no line on a ring, with each
piece's kind; `rail-levels.test.ts` bounds the rail over a tagged and an untagged underpass, under a
road bridge, at a level crossing (no pin) and over a river, a 2 m stream and a 4 m one, and never
holds the rail under the ground where a road bridge crosses it (the road rises over it instead);
`rail-crossings.test.ts` slides a road that only ends on the rail to where the moved rail is nearest
and throws where the moved rail no longer crosses a road through it, puts a road OSM lays under
at-grade track it crosses with no node in common into a tunnel, unshares a vertex a road at grade
holds with a rail bridge, and takes a CTR crossing a road passes under or over as no level crossing;
`rail-extra.test.ts` numbers each track only the CTR has by its sheet's section, record and part;
`rail-routes.test.ts` reads a train route's ways in running order, platforms left out, and a route's
first and last stops but a stop any route makes on its way; `rail-twins.test.ts` keeps a track to
the level of its twin fitted before it (on its deck too), pairs tracks of one kind side by side,
near parallel or within `SIDE`, and binds tracks on one formation however far apart they lie.
## Unit tests: levels, profiles and terrain

`road-levels.test.ts` bounds a road under a bridge by its `maxheight` (4 m untagged) plus the 1.5 m
deck, 2 m either side of the crossing, a bridge or tunnel in an earlier pass by the other road's
natural level, and never a road at grade over a tunnel, binds a road running along under a bridge's
edge, and binds a chain that crosses itself from one natural level, its bridge clear over the road
below; `carriageway-footprints.test.ts` walks and drives such a road, built with its deck, its
ground and its walls, and finds no way up onto the deck, and has a road into a tunnel's mouth take
the nodes a higher road's core holds past its carriageway; `build-terrain.test.ts`, on the built map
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
it and holds the grid along an approach's first 5.7 m and its core's round end past them, no other
node, at the approach's levels, on a straight approach and on one turning 87° or 120° 7.3 m out at
every offset on the grid (held at their end's level, the node 4.3 m past them stood 0.87 m off its
profile; run on round the bend, its core took nodes beside them), keeps a junction it sets within
reach of the short link to a junction set before, and holds each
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
`carriageway-lid.test.ts` brings a bank's triangles under a road off the grid's lines and leaves the
bank past them and the downhill side, lowers a lump beside a steep road to the road's level beside
it and nothing else, clears a hairpin's lower arm of the slope its upper arm climbs, keeps a node at
its floor (the rail bed's) and brings the triangle's other corners down instead, and lowers nothing
where the terrain stands under every road; `profile-fit.test.ts` raises a broken minimum toward the
bound beside it no higher than the maximums allow; `road-passes.test.ts` refits the junctions round
a deck: a junction a road at grade sets a few metres from a later pass's deck rises until the link
keeps its grade and the deck clears, a deck between two junctions of an earlier pass clears the road
under it with those roads climbing to it within their grade, a bore keeps its clearance under the
road over it (mapped as one piece or two), a junction far from the road under the deck rises by its
share alone, a deck crossed near one end or at its middle, and a deck that clears as first fitted
asks nothing; `path-pass.test.ts` fits the paths' and steps' decks (`waterTopOf`,
`clearancesAtGrade`, `pathPass`: a path's tunnel meets each road at grade on its level and dips
under the rail between, a bridge ending at a lift runs level to it, a footway leaving a lift over
the bore that ends at it stays on the street, a bore ending at a door ends under the ground);
`path-approaches.test.ts` climbs a path or steps at grade from its deck's level to the ground at its
class's grade, holds the cell where it meets a deck at the deck's level (its core's round end at
its end's level), keeps the clearance over a
tunnel and under a bridge it crosses, fits a path again when a later approach sets the level of a
vertex it shares, and lets a path over a bore lie on the finished grid where that keeps its
clearance; `end-falls.test.ts` lets a path or steps fall off a bridge's end at its class's grade
alone, from way to way, by the shortest way and as far as the next level set; `indoor-ends.test.ts`
joins a lift to the ways of one level, never a bore or a bridge to a way on another, and reads a
bore's dead end at a door as indoors, one a way goes on from or at no door as a mouth;
`floors.test.ts` reads each building's floor off the ground as it stood before the approaches.
## Unit tests: tiles, catchments, spawns, platforms and clearance

`grid-tiles.test.ts` checks that the tiles' windows cover the grid, neighbours sharing their border
nodes, and that the tile `cellTile` names for a point (on and off the seams and the grid's edge)
holds the four nodes of the cell read there, a point at a corner of Lunigiana's box in a notch
(found from the list: its south-east today) in a tile off the list, and on the L test region's
lattice that its notch's tiles get no window, `listedNodes` holding every node but the notch's
285,000, and that `extendEdges` gives each of those the listed node the game reads there (by its
sides, its corner and its far corner) and leaves the rest; `catchment.test.ts` that a notch's nodes
are outlets, that an inflow from beyond the grid comes in down its stream where it crosses a notch's
edge, 12 m inside the grid, and nowhere at a point the grid holds ground round (red while the build
placed it at its point), that a river cut short of the grid's edge drains on down the water beyond
the cut, not down a side stream beside it, and that water coming in at the grid's edge is no outlet
for the water it joins (each of the two red before the change it guards) ([The water beyond the play area](water-carving.md#the-water-beyond-the-play-area)); `spawns.test.ts` parks cars off running
track, off a siding and away from a level crossing; `platforms.test.ts` clips a platform off a
track, a road and a crossing area, makes a strip between close tracks, a narrow one and one no edge
of which comes within 2.2 m of a track walkways, and leaves out the ground far under a platform's
top; `railway.test.ts` checks the speed limits, crossing boxes and stations; `rail-clear.test.ts`
narrows a verge beside a track, leaves one at another level, in a box or on a platform alone, lets a
path use its mapped platform at the platform's track clearance, and throws for a lane;
`road-off-track.test.ts` moves a road out to the clearance, takes every road sharing its vertices
along (a footway and a private road too), and leaves one clear, on a platform, over a tunnel, at
another level, at a level crossing, a path or a dead end's tip on the track alone, and moves a
bridge's end at grade but not its deck; `platform-lines.test.ts` makes a band of each platform OSM
draws as a line, by its width tag, and none of an area or a bus stop (`platformLines`).
## `railway.map-test.ts`

`src/sim/map/__tests__/railway.map-test.ts` checks `MAP.railway`, per line: each line runs terminal
to terminal or to its terminus, its pieces sharing their end vertices bit-identically, every running
piece on one (today the seven: Lucca–Aulla from the outline at Pieve San Lorenzo to its terminus at
Aulla Lunigiana, and the six OSM's train routes run from edge to edge, [The railway in the
map](railway.md)); the speed limits cover each line but over track OSM tags none in a station or on
a crossover of 150 m or less with another track within 6 m of it all along (the Parma–La Spezia's
106.6 m at Vezzano Ligure's west throat), 80 or 85 km/h but in the Galleria del Lupacino (OSM's
140), 80 km/h from Equi Terme's stop to Gragnola's; the stations lie along their platforms, a
station extending up to 450 m and its node by its line or by one of its platforms, a platform's axis
on the line at each one's middle, or an island's far edge within a train's step of it, its axis on
the track across it; the platforms are pinned, raised and walkways, Aulla's six the CTR's
AGE#173–175 and OSM's 5–7; each crossing box's nodes are vertices of its road and of the rail, the
line's s on one of them (a box on a loop alone, Pieve's foot crossing, names no line), and every
vertex an at-grade road shares with at-grade rail is in a box; the platforms stand 1.55 m or more
from every track and 0.44 m or more past every carriageway's edge (0.5 m less the rings' 0.06 m
simplification), their top the rail head plus 0.25 m (Gragnola's walkway 0.02 m) and `groundZ` on
them their top or the terrain where that is higher, or a footway OSM draws along one up to 0.06 m
plus 0.75 m × 8%, 0.12 m, over it (Fivizzano-Gassano's 0.09 m; Rometta's 0.106 m at a 6.1%
cross-fall, footway 1352994572 at (−5638, 4445)); the line's grade changes by under 4% over 20 m,
and under 2% through a level crossing; through its tunnels each stretch of 100 m or more (the whole
of a shorter tunnel) climbs or falls 2.5% at most, 0.1 m more for the bed's rounding (issue #17: the
Lucca–Aulla line passes 2.5% over 50 m at the Aulla tunnel 140772193, within that rounding); and it
runs on over lucido's seam with fivizzano at Gragnola, between stations, within 2.5% over 100 m
either way. Monzone's platform tops fall 0.23 m along them, the LiDAR ground 0.35 m
(`station-checks.ts` fails past 0.15 m against it: they rose 0.51 m while the rail kept a deck a
piece).
## `levels.map-test.ts`

`src/sim/map/__tests__/levels.map-test.ts` checks what the level rule (`onOneLevel`, 2 m, in
`src/sim/one-level.ts`) rests on, on Lunigiana, Cesena and, when built, the L (in CI always):
wherever two ways cross on two levels with no node in common, but a crossing on a path's or steps'
bridge or tunnel no fit of the path pass could clear from its ends at grade ([Micro-mapped knots break the level rule](limits-edges-villages.md#micro-mapped-knots-break-the-level-rule)) (a road, path or rail bridge over a road, a path, steps or the
rail, or a road, a path or the rail over a tunnel: `passesOver` in `road-levels.ts`), unless both
are the rail, the way above stands more than 2.5 m over the one below between any two of their
points within 5.53 m of each other and of the crossing, so a deck's slope toward its end counts too.
Two ways it reads as on one level, not two (issue #247): a path or steps at grade inside the
carriageway of a road at grade that a path's bridge leaves from (`besideRoad`), and one that runs on
the top of a bridge over water, within 0.2 m of it all across (`runsOver`); one anywhere between
that top and the clearance fails. A way at grade is read where the game stands on it, its profile
but never under the terrain's mesh (`roadZ` in `ground-model.ts`; the mesh as `latticeGround` draws
it from the file's nodes): read on its profiles alone, the check passed the A15's steps 374756566 at
4.00 m under its deck and Via Mazzini at 4.30 m under the Via Cittadella arch, where someone on them
stood 2.35 and 2.58 m under them, and it reads the track 140773011 2.65 m over the Lucca–Aulla
line's tunnel 140772193 (2.49 m on its profile), whose ground stands over its profile there (issue
#20). That reach is the farthest of how far from a car's axis the person who gets into it stands
(`ENTER_GAP` and the bus's half-width, 3.275 m), how far from its middle a vehicle reaches into a
driver's path, where the driver reads its level (the bus's half-diagonal, 5.53 m; the truck's 3.99 m
before it), and how far apart two bodies touching are read, each on its own axis where they touch
(two buses' half-widths, 2.55 m); a vehicle a person or an animal may run from is read on its axis
abeam them, and past its bumpers on its axis's line too; a train's car is read at the rail head
under its middle, which the line's 2.83% at most keeps within 0.28 m of the rail head where it
reaches the path. Paths over paths count since people step apart only on one level. The 0.5 m over
`ONE_LEVEL` covers the surfaces' lifts over their profiles (0.06–0.24 m), the 0.1 m rounding and a
truck's wheels rolled 25° (0.16 m). A rail tunnel is not bound under the natural level of a road at
grade over it, as a road's tunnel is: the bound bent the line 4.1% over 20 m, past
`railway.map-test.ts`'s 4%. Crossings that keep less are listed by OSM id ([Known data
limitations](limits-accepted.md)), and each must still fall short, so a fix drops it from the list:
Cesena's one, Via Piazzale Sanguinetti (55016697) and its car park ramp 68296970, went when the
ramp's bore came to dip under the street (issue #20), and Cesena lists four now: a micro-mapped knot
of paths (1442543982 over 1442544012 and over 1442547826) and, within the bus's reach, the tertiary
28972899 over the railway 183061409 and the path 841400855 over the path 840414820 ([Cesena's checks and the deck-end checks list the failures their data leaves](limits-accepted.md#cesenas-checks-and-the-deck-end-checks-list-the-failures-their-data-leaves)). Via Bassagrande's bridge (463589363) over the path along the
Fossa Maestra's bank (326011444) clears, as the canal beside it keeps the path from dipping under
the deck (issue #20, [Profiles: paths and steps](profiles-paths.md#approaches-to-decks-and-bores)),
and `levels.map-test.ts` lists no crossing of the coast. The knot by Aulla it listed, the footway
1311831119 over the tunnel 1311831121, clears ([Micro-mapped knots break the level rule](limits-edges-villages.md#micro-mapped-knots-break-the-level-rule)). Issue
#20's build left more short on Lunigiana, listed by the user's choice after three rounds of fixes;
each clears since (issues #244 and #247), so `KNOWN.lunigiana` lists none of them. The bus's reach
(issue #174) adds one, still over the 2 m rule but within the 0.5 m margin where the bus's end
reaches: the SS63's bridge 48966619 2.26 m over the SP25dir (883152665); and since the terrain was
brought under the carriageways (issue #211) one more stands inside the margin, the track 140773011
at grade 2.35 m over the railway's shallow bore 140772193 at (−11811, 5263) ([Sarzana's part keeps the failures three rounds of fixes left, listed](limits-accepted.md#sarzanas-part-keeps-the-failures-three-rounds-of-fixes-left-listed)). The A12's foot and cycle bridge at Luni (ways 522153379,
522153380 and 522153381) and the footway tunnel 757275375 under Via Palmiro Togliatti (381510717),
straight between their ends at the terrain's level until the path pass fitted them, now clear what
they cross. A part's crossings are listed only where the user chooses it once the rounds of fixes
have left them, as for Sarzana's ([standards/map.md](../standards/map.md)). With the SR445's viaduct
west of Gragnola lowered 4 m in memory, it falls short at 1.94 m over the residential road under it.
Only crossings are visited: where a deck lifted 2.5 m or more over the terrain overlaps another
way's carriageway in plan without crossing it and the two stand 2.5 m apart or less, that way meets
the deck there, within 25 m of a node they share, or else joins its approach within three joints and
comes within 4.8 m of its end: on its level there.
## The joints' checks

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
east among them); rolled, it fails on none. Pieve San Lorenzo's underpass (756577583), listed till
issue #20's round of fixes, reads on its level since, and Via Alta's bore 106907873 into 107843275,
under the service road 378584357 at grade 2.5 m behind its south mouth, since a road at grade over a
tunnel's approach with no junction with it is another level (issue #24,
[Footing](../gameplay/footing.md)): the rule that cleared the SS62's approach 607889306 into its
bore 697287834 by Pontremoli, under the unclassified 81987566.
## `clearance.map-test.ts`

`src/sim/map/__tests__/clearance.map-test.ts` checks the clearance rule on the verges people walk
(`walkSide`) and the lanes cars drive (`laneSide`), and that no parked car stands within 20 m of a
crossing node; on a map built without the narrowed verges and the parking rule, both fail (Piazza
Paolo Sist at 2.75 m and Via Riolo at 1.92 m, a car 19.4 m from Viale 20 Settembre).
