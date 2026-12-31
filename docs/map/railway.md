# The railway in the map

Modules: `railway.ts`, `platforms.ts`, `rail-clear.ts`.

Once the rail is profiled and its bed laid, the build reads the railway off the shipped (rounded)
rail, so the game finds the same arc lengths in `MAP.rail` (`MAP.railway`).

## Lines

**Lines** (`findLines` in `rail-graph.ts`): the rail is a graph whose junctions are piece ends
([The rail on the CTR](rail-on-ctr.md)). A terminal is a dead end on the play area's outline, where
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
there ([gameplay.md](../gameplay/trains.md#the-service)); the termini of one station (the stops' name) end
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
link ([gameplay.md](../gameplay/trains.md#the-service)). The lines are numbered by their first piece in
`MAP.rail`, so a part that adds track can renumber them (the coast's part, issue #21, did).

## Run-outs

**Run-outs** (`continuations` in `rail-runouts.ts`, profiled in `build-terrain.ts`): past each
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
file](file-global.md)); the game runs a train out along it to `runOut` m past the terminal, and
straight on and level past where it ends ([gameplay.md](../gameplay.md)). Before them every line ran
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

## Kinds

**Kinds** (`kindsOf`): a piece on no line is a `siding` when it leads only to dead ends (pieces
with an end no other track shares, other than on a line, are taken away until none is left, the
same `deadEnds` the lines' walk keeps out of), else a `loop`: Gragnola's track 1 (two pieces),
Pieve San Lorenzo's loop (13), Aulla's track 5 and the Lucca branch north of the terminus to the
north throat are loops; Gragnola's stub, Monzone's siding (two), Equi Terme's five pieces and
Pieve San Lorenzo's yard (11, its track only the CTR has among them) are sidings. Lunigiana holds
497 running, 169 loop and 79 siding pieces (432, 167 and 77 before the coast's part; with
Sarzana's part's lines along OSM's train routes; 34 loop and 28 siding pieces before that part). OSM's `service` tags play no part, so an
OSM passing loop or siding gets its kind the same way.

## Platforms

**Platforms** (`platforms.ts`): each CTR `0141` polygon (OSM's platform areas where the 2019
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
for Sarzana's platform 4 runs along a siding no line takes, the two pieces of its band 2.21 m or
more off the loops beside it). A piece under 100 m² (`MIN_AREA`) is dropped: room for neither a name board nor two lamps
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

## Stations

**Stations** (`stationsOf`): per line and station name, the extent along the line of that
station's platforms within 2.5 m of it and of its station and stop nodes within 5 m, on the side
of the biggest of those platforms. Luni's extent is 45.7 m, the one station under the 60 m the
check asks (the platforms above). A station's side is where its biggest platform's edge nearest
the line lies: the middle of its ring lay across the line for
Pontremoli's 307 m platform on the outside of a bend, and its station read the far side. A station's
extent may reach 450 m.

## Level crossings

**Level crossings** (`crossingBoxes`): every vertex a rail piece shares with a road, grouped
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

## Clearance

**Clearance** (`rail-clear.ts`): outside the crossing boxes (within 15 m of a box's nodes, on its
road or within its verges: the crossing road's lanes and verges come within 2.8 m of the track up
to 12.4 m away, Viale 20 Settembre crossing at a slant) and the platforms, no walk verge or
traffic lane comes within 2.8 m of an at-grade running-track centreline at its level (within 2 m
of the rail's bed): the ATR 220's half-width, a person's radius (0.35 m) and 1 m between them. A
road whose verge would is given a narrower one (`verge`, both sides, 0.05 m clear); a lane that
would stops the build, as does a verge that would come within 0.3 m (`MIN_VERGE`) of its road's
middle, so a road drawn along the track is first moved off it (`moveOffTrack`,
[A road OSM draws too near the track](rail-on-ctr.md#a-road-osm-draws-too-near-the-track)). Luni's road 311357972, which OSM draws 640 m along the Genova–Pisa with its lane 0.84 m
from the rails, is one it moves. A narrowed verge may lie inside its carriageway along the whole
road: Via Riolo's walkers go 0.12 m inside its edge. The build prints the narrowed verges as
`verges`. A mapped path inside a platform footprint may use the platform's 1.6 m track clearance
where the generated platform surface is clipped off an overlapping road; this exception applies
only to paths, never traffic lanes. At Savignano sul Rubicone, OSM's footway 1238264580 meets the
permit service road 1238264570 inside the platform polygon, so the road clips the platform
surface at the footway while the footway remains on the mapped platform.

A lane the rule would stop the build for is first moved off the track, before the roads are
profiled and cored into the terrain (`moveOffTrack` in `road-off-track.ts`, run by `readSources`
once the platforms are read; [The rail on the CTR](rail-on-ctr.md) has its steps). It exists for
Pontremoli's part, where OSM draws the SS62 (way 61544012, primary, 2 lanes) 2.5–5 m beside the
Parma–La Spezia line for 100 m at the station, behind a wall: Regione Toscana's 2023 orthophoto
puts its middle 8–10 m from the first track, so OSM's line sits 3–4 m too far east, and no CTR
2019 sheet maps the town to move the rail instead. Unmoved, the SS62's lanes came within 2.8 m of
the track and the build threw. A moved road takes the roads sharing its vertices with it, and its
verges follow its lanes; the build prints the moved roads as `offTrack`.
