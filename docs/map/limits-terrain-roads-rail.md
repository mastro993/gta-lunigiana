# Known data limitations: terrain, roads and rail

## The olive groves and vineyards are the land cover's of 2019, abandoned ones included

On the 2023 orthophoto many of the UCS's olive groves round Gragnola are groves going back to wood
or to oak-dotted pasture, and of 115 ha it draws under OSM's forest 44% is closed wood: where the
pinned canopy reads 8 m or more the woods' trees stand instead, but where no source measured it (the
flat canopy) the map grows olives all the same, in rows, never a grove half taken by the wood. Of
its vineyards checked, about half the area is still worked; the rest is grass, scrub or young wood,
and where vines and olives share a polygon (0.6 ha of olives in a vineyard at (299, 7058)) one kind
takes it all. One of OSM's orchards with no `trees` tag, 699008679 at (−1009, 7805), is a young
fruit or nut orchard, which the height rule makes an olive grove. The olives stand on one 7 m
lattice, where the tended groves stand about 6 m apart and the old ones 7–8, and their rows follow
no terrace (the ground's bare strips do).

## Cesena's orchards are drawn as vines, and its mixed plots as meadow

The land use of 2023 tells an orchard from a vineyard, but the map has one cover for both, so a
peach orchard shows a vineyard's rows, and its trees stand only where the canopy measures 3 m or more. The mixed
plots and the nurseries stay meadow ([Land cover round
Cesena](sources-land-cover.md#land-cover-round-cesena)), and the survey draws no plot under 0.16 ha.

## The terrain is 4 m

The LiDAR resolves 1 m (stored at 2 m), but the game grid averages it over 4 m cells: terrace walls,
steps and narrow road benches are smoothed into slopes. Slopes come from a 12 m baseline. The LiDAR
is from 2010 (2012 on the Carrara side), so earthworks since then are missing: the quarry floors of
the Sagro and Solco basins have moved since, and the OSM and UCS quarry outlines (2019–2026) do not
match the terrain cut there. The datum residual is fitted on the 2010 flight; the 2012 tiles agree
with it within about 0.2 m of elevation, but their horizontal fit is not checked (the 2009 sheets'
buildings stand there, but nothing has matched them against the 2012 flight's surface model). The
cells no flight covers ([Terrain beyond the LiDAR](sources-terrain.md#terrain-beyond-the-lidar)) are smoother: the 10 m DTM's
(0.63 km² of lucido, south of Tenerano and round the Cava Bardiglio, and 0.33 km² of Fivizzano's
0.56 km² without LiDAR, along the border with Emilia in Fivizzano's and Sillano Giuncugnano's
comuni, where the surface model holds the other 0.23 km², and 2.13 km² of Fosdinovo's 4.42 km²
without LiDAR, in Carrara, Castelnuovo Magra and Luni, where Liguria's DTM holds the other 2.23 km²)
misses the small relief and shows its own 10 m creases, and the bend carries the LiDAR's relief only
50 m in, so a gully or a rock face the LiDAR shows ends against the fill: where a face under the
Rocca di Tenerano meets it, at (−1272, −2660), the 2 m cells step up to 5.3 m (5.2 m with the fill
before the chain); under Fivizzano's ridge, at (9808, 10444), and below the ridge in Bagnone, at
(−6624, 21444), the LiDAR's strip ends on a rock band the 10 m DTM past it lacks, and the game's 4 m
grid steps 2.03 and 6.46 m at the seam (`terrain-seams.map-test.ts` excuses both). The surface
model's cells are the ground of 2021, a decade after the LiDAR, and its canopy filter takes any bump
or pit narrower than 9 m and 0.7 m high or deep for a tree or a failed match, the relief of bare
rock included, and, in its second pass, a few metres of ground round what the first cleared: on
Bagnone's part it cleared 3.50 of the 4.58 km² of open ground without LiDAR and keeps 1.07 km²
(23%), and the bent 10 m DTM fills the rest, Monte Sillara's summit included; on Comano's tiles it
keeps 1.65 of the 8.29 km² (20%), and 36.06 of the part's 80.70 km² (44.7%) have no LiDAR, 34.16 of
them the 10 m DTM's. A wood wider than the square whose canopy is smooth all over would still stand
as ground: the filter clears a wood by its rough crowns, and the second pass its edge.

## Liguria's sources are coarser than Tuscany's

**Liguria's sources are coarser than Tuscany's** (issue #12; Fosdinovo's part's in Castelnuovo
Magra, Sarzana and Luni, 561 of its buildings and 2.23 km² of its terrain, and most of Sarzana's
part, 95.53 of its 119.78 km² and 54.6% of its terrain). Its DTM ed. 2023 is a 5 m grid of whole
metres interpolated from the NC5's 1:5000 restitution, metres RMS from the 2010 LiDAR where both
cover Sarzana's town (issue #12), smoothed between its metres, so a terrace
wall or an embankment a few metres wide is a slope there. Within about 1 km of the LiDAR the chain
bends it onto the LiDAR, while the NC5's eaves stay in its own frame, so the buildings there stand
that much shorter. It lies about a metre over the minor buildings' foot, so most sheds take their
default 2.5 m (`sarzana.map-test.ts` prints their share). The
NC5's carriageways are all paved, as no field of theirs gives the surface, and unnamed, and a road
with no carriageway has no surface (its road areas, `L6861`, are not read, where the DBT's fill
in); its bell towers may be coded churches (Sarzana's cathedral's is); and its greenhouses, silos
and transformer cabins carry no height, so each stands at its type's typical one. The land use keeps
the open classes alone, and the Magra's gravel, inside its river bed (5111), is not drawn as pebble.
The coast's pebble beaches stand on that DTM (the coast has no LiDAR), which, interpolated from
the NC5's contours, ramps from the shore up to the cliffs behind them, metres high within 40 m
of the sea, most in the coves under Montemarcello and Punta Bianca. Reshaping them by hand would
be no survey's ground, so `coast-sea.map-test.ts` holds the cells within 2 m of the coastline at
0–3 m, as the sand, and pins the rest: at most 7 % of them over 3 m and none over 9 m.

The ministry's 1 m LiDAR was tried on Liguria's ground and left out
([its entry](sources-land-cover.md#the-ministry-of-the-environments-lidar-not-used)).

## Marina di Carrara's beach stands on the 10 m DTM, and its ground is held to the beach face

East of the Parmignola the coast is Tuscany's, in Carrara, where no LiDAR flew: the terrain is
Massa-Carrara's 10 m DTM, bent onto the 2021 surface model, which reads the waterline's cells down
to −1.05 m and the dunes and the bathing establishments' terraces 40–150 m back up to 3.6 m ([Checks: water and the coast](checks-water.md#the-coast)). The build lifts the ground under every sand and pebble area to the
beach face (0 m at the waterline to 0.6 m 7.5 m in) and trims sand within 200 m of the shore to 3 m
where it stands under 4 m: the wet band at the 4 m grid is one cell wide, and the road claims over
the beach keep a few cells just over 3 m, which the check excuses. Ameglia's pontoon 1382979303
cannot be walked onto (its end stands 2 m short of the bank, [Checks: water and the coast](checks-water.md#the-shore-and-the-piers)).

## The rail is the CTR's where the CTR maps it, and OSM disagrees at Gragnola

OSM draws Gragnola's loop on the east track, its "main" way crossing over to the west track inside
the station and a south switch at (−1674.0, 3189.9); the map follows the CTR, the orthophoto and
RFI's track use instead ([The rail on the CTR](rail-on-ctr.md)), so OSM's loop ways and that switch
are not used. Where the CTR has no line (the tunnels, the 190 m north of the Terma tunnel, the 912 m
north of Gragnola and the 1,780 m west of Gassano, which no 2019 sheet maps), the track is OSM's,
moved and smoothed: the tunnels' axes are estimates, the open line there lies 3.4 and 3.6 m from
OSM's vertices at most, and the Galleria del Lupacino, at the line's end, is OSM's drawing moved
1.6–1.7 m. Pieve San Lorenzo's yard siding 621942965 ends at the loop's switch, 0.9 m off its CTR
track, and the CTR draws two of the yard's tracks 2 m apart up to its east switch (5875295216), so
the line jogs 2 m sideways there, and short pieces between two switches in a yard keep their
corners. So does a line where it changes track at a switch: 9.1° at Vezzano Ligure's west throat
(−19650, −4234) and 7.1° at Villafranca-Bagnone's south one (−14537, 14478). Elsewhere no vertex
turns more than 5.5° (`rail.map-test.ts`). The CTR is from 2019: Monzone's and Equi Terme's old
sidings may since have been lifted. The Via Castel dell'Aquila track-2 crossing slides 1.60 m of a
3.26 m road segment, 0.03 m inside the half-segment guard, so an OSM edit there can stop the build.
Where a road runs beside the line above it (Via Riolo), the rail bed leaves the road's ribbon up to
0.8 m over the terrain at its edge.

## The 4 m grid holds one level where a road runs beside the line below it

By the Aiola tunnel's west portal the tertiary 542115787 runs 5.4 m beside the line and 6 m below
it, south of Gragnola the Via Provinciale 9.6 m off and 6.7 m below: the road's core keeps the
cells, so 26 m of track stands up to 5.7 m over the drawn ground there and 1 m at (−1248.6, 2001.7).
The retaining walls between them are for the render to draw.

## The rail's level is the LiDAR's, smoothed under a 2.5% grade limit

The CTR's track lines carry no heights. On the line's at-grade track, sampled every 2 m against the
LiDAR's ground (`loadDtm`), the bed lies within 0.09 m of it at the median and 0.56 m at p90 (0.10
and 0.90 m on lucido alone, whose figures by an earlier measure were 0.10 and 0.86 m: [The ground's climb and the passes](profiles-grades.md#the-grounds-climb-and-the-passes));
where the ground is steeper than the limit allows or bends within the 100 m smoothing it stays off:
up to 1.3 m under the ground and 3.2 m over it along Monzone's station (s 8568–8818), 2.2 m under it
south of Gragnola (s 11318–11568), 4.5 m over it past the Aulella bridge north of Gragnola (s
12525–12550), where the bridge holds it 3 m over the river, and 6.0 m over it on the 1.8 km west of
Gassano that OSM alone draws (s 15000–15300). The short bridges the CTR maps over ditches keep the
line's level, under 3 m over their streams.

## Platforms are the CTR's outlines at an assumed height

Their top is the rail head plus 0.25 m: the sources say only that the platforms are low. The CTR's
outlines reach past the platform proper: Monzone's north one runs up to the street, where the
terrain stands up to 0.30 m over its top on 8% of it (people stand on the terrain there); Gragnola's
wraps the station building and is cut where the ground lies 1 m under its top, on the forecourt
side. Along Monzone's platforms the rail's bed, and the platforms with it, lie a median 0.29 m (up
to 0.72 m) under the LiDAR ground (0.62 m, up to 1.34 m, while the Lucido's banks held the bridge
ends low), the cost of the profile's 2.5% grade limit and 100 m smoothing; Equi Terme's island lies
within 0.24 m of it at p90. The 4 m terrain under a platform is not shaped to it: what is drawn
there has to be the platform itself. Gragnola's trains call along the walkway between its tracks
(RFI's step-free access reaches only track 1). A station has one side, its biggest platform's:
Monzone's smaller one across the line counts towards its extent, not its side. The strip the CTR
maps as a platform north of Pieve San Lorenzo's line (`23D15 AGE#252`) is a walkway on the map, as
no edge of it comes within 2.2 m of a track (2.44 m off): bare ground on the 2010 orthophoto, a
path, three low structures and a cabinet on 2023's, so nobody waits there and no yellow line is
drawn, though the CTR codes it a platform. An island platform's subway has no stairwell on the map: its
stairs lie flat on the platform, and it holds none at Santo Stefano di Magra. The game stands
a [stairhead](../gameplay/trains-passengers.md#stairheads) there, which passengers go into and are
gone.

## A narrowed verge holds along its whole road

`verge` is one value per road, both sides: Via Riolo's 2.28 m keeps its walkers 0.12 m inside the
carriageway's edge for all its 182 m, Piazza della Liberazione's 3.37 m 0.13 m inside for all its 44
m and a service road's by Gassano (140780574) 2.55 m 0.15 m inside for all its 153 m, not only along
the line.

## Roads are profiled, not copied

Road surfaces follow the LiDAR smoothed along their line (20 m either side, a motorway's or trunk
road's 100 m), and a road climbs its hillside only up to 1.5 times its class's grade ([ADR
0014](../adr/0014-roads-follow-the-grounds-climb.md)), so the hill villages' lanes steeper than that
are fitted off the terrain there. Bridges come from the OSM tags: the LiDAR terrain has no decks, so
the build lowers the ground under them ([Profiles: terrain under carriageways and decks](profiles-ground.md#ground-under-the-decks)).
Where a deck lies on the ground near its ends (an OSM bridge drawn over the bank, the SP59's by
Vinca for its first 13 m) the ground stays in its slab, the slab's sides buried, and in the
triangles of the drawn mesh at a deck's very ends its approach's ground holds: there a footbridge's
end, which takes the elevation model's point, can sit under the ground beside it (0.2–0.3 m at
307484962's north end, (5336, 3542)).

## A stream drawn off its valley runs in a trench

A stream's surface never climbs downstream ([The water
surface](water-carving.md#the-water-surface)), so where OSM's line leaves its valley and crosses a
spur the bed is a trench through it: the stream 214322148 lies 81 m under the ground at (2664, 680).
A stretch whose ground climbs in the middle of a watercourse keeps its trench too, as turning it
would leave the water above it no way down: the Torrente Teglia's (way 793968752), up to the mouth
of its culvert. Beside a stream's trench a road's shoulder past its core falls into it.

## A run-out with no track past it goes straight on

Past a terminal the run-out follows OSM's track beyond the play area as far as it runs in the built
terrain's box, then straight and level along its heading ([The railway in the map](railway.md)). A terminal on the box's own edge (Cesena's
four, the L's two) has none: its run-out crosses the apron (the edge's heights drawn on outward,
which only a track square to the edge would lie on) straight on at its level, and the render draws
the rails where the trains ride: Cesena's at most 0.7 m over that ground, the L's 8.1 m under it 180
m past Equi Terme's end of the foot, (2400, 988.1), 10.3° off square along its hillside, and 8.8 m
over it past the leg's north end, (−1859.5, 3900). A run-out is profiled on its own, so the line in
play keeps its profile: on Rometta's terminal, before Aulla's part carried the line on in play, the
grade turned from −6.1‰ to −24.8‰ at the terminal (the ground beyond fell 2.4 m in its first 100 m),
OSM's line beyond met the CTR's 0.7 m off, a 4.1° turn there, and over the drawn run OSM's polyline
kinked 4–7° every 30–60 m, its tightest 20 m chord a curve of 152 m. Nothing lowers the ground under
a run-out's bridge or draws a portal at a run-out's bore within the drawn run (`DRAWN_RUN`, 192 m):
Lunigiana's run-outs cross their bridges 831 m or more past their terminals, but the westbound
track's past the west edge (−19751.5, −4562.6), lines 2's and 5's, comes out of its bore 161 m on,
inside the drawn run, with no portal there. Every cut end in play that OSM's rail carries on is
profiled and carved, not a line's terminals alone.

## A terminus is a buffer on through track

A line ends at a terminus where OSM's train routes start or end, at a piece end; the map holds the
one at Aulla Lunigiana's track 4, where the track runs on past the buffer stop as the Lucca branch
to the north throat, a loop no train drives. A stop where a route ends mid-piece is no terminus (the
Pisa => Aulla Lunigiana route ends at track 5's stop, which sits at no piece end), and a buffer
stands where the track runs on ([The railway in the map](railway.md)).

## Junction profiles disagree

Each road's profile is a line, flat across its ribbon, so where two roads overlap their surfaces
differ, by metres at worst. The ground the wheels and feet stand on (`groundZ`) blends the
overlapping surfaces, so it stays continuous, while each ribbon is drawn at its own profile: under
the highest drawn ribbon a wheel can sit metres low (a residential lane over the Via di Ugliancaldo
near (4188, 1477)). Tyre marks lie on the highest ribbon within 3 m over the wheel (`drawnZ`), so
one in a tunnel stays on its floor, not on the hill above. A road's centre and edge lines read its
own ribbon alone, so at a junction another road's ribbon standing higher covers them, at a small
share of the lines' points ([architecture.md](../architecture/render-roads.md#roads-at-grade)).

## Paths and steps follow the terrain

**Paths and steps follow the terrain**, but their approaches to a path's or steps' bridge or
tunnel ([Profiles: paths and steps](profiles-paths.md)),
and approaches are seeded from the paths' decks alone: a path leading onto a road's bridge keeps
the terrain's level up to it. They can be very steep (the summary prints the worst grade per
class). The steps an approach fits at a steps' 70% stay steep: the station's steps at Aulla climb
69–73%.

## The A15's Parma approach at Calcinara runs under its twin

Its carriageway 696529104, at grade over a dip the LiDAR reads under it, runs 6.4 m below the La
Spezia carriageway 12 m away, climbing 5.89% over 100 m out of the dip, the steepest of the map's
motorway: the motorway pass never relaxes its 6%, and the twin rule binds the two only where they
overlap in plan. Cesena's Secante, trunk, climbs 8.94% over 100 m at Via Ugo La Malfa (23136193, at
(1119.4, 487.7)), which `carriageways.map-test.ts`, reading motorways alone, does not check.

## Roofs are procedural

**Roofs are procedural** ([architecture.md](../architecture/render-buildings.md): by the building's type and
its footprint): the CTR gives eave heights, not roof shapes. Small units (stairwells, extensions)
are separate buildings, so roofs step where the real ones do, but every unit gets its own roof. A
footprint that is neither a rectangle nor right-angled wings is hipped all round, 14% of the borgo
houses among them: no source says where its gables are, so a slope rises from a shared wall too,
and two neighbours' roofs meet in a valley along it where the real ones may run one ridge over
both. 1,811 such outlines are flat under the terrace their recipe lays. One with a courtyard (171
buildings, 17 of them borgo houses), one whose slopes would meet 12 m or more in from its walls (7)
and 3 outlines the skeleton cannot settle, two of them crossing themselves, are flat behind a
parapet, where the real ones are pitched.
