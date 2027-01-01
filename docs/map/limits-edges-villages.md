# Known data limitations: map edges and villages

## Fivizzano's permanent edges cut the Serchio side

Its edges in Minucciano and Sillano Giuncugnano face the Garfagnana, which no part of Lunigiana
takes, and the roads there belong to its network, not to a line a rectangle can follow: 14 roads
leave the play area there and come back (towards Minucciano town, Sermezzana, Varliano, Piazza al
Serchio and Ponteccio), each capped where it leaves, and Sermezzana (148 buildings, 90 m outside)
and Capoli (47, 140 m) lie whole outside (`pnpm footprint-check fivizzano`, [Adding a
part](adding-a-part.md)). The two Lucca rectangles keep Pieve San Lorenzo, Novella,
Renzano, Magliano, Varliano and Montale whole.

## Fosdinovo's permanent edges cut Carrara

Its edges in Carrara (y −6100 for x −4600…−4000, x −4000 up to the line 1 km beyond the comuni, and
that line) face Carrara's side of the Apuans, which no part of Lunigiana takes: Castelpoggio's
houses run on in a chain to Noceto, whose 163 buildings cluster 147 m past the south edge, Via
Giacomo Ricci (61316266) loops out 583 m across y −6100 to Noceto and back, capped where it leaves,
the Ruschetti locality and 5 houses stand 104–111 m past x −4000, and the SP73 leaves once, at
(−4000, −5563), toward Gragnana (`pnpm footprint-check fosdinovo`, [Adding a
part](adding-a-part.md)).

## Sarzana's permanent edges cut La Spezia's and Lerici's suburbs

Its edges along La Spezia's border and Lerici's at x −17000 face the Gulf of La Spezia's towns, and
the 1 km line round Follo and Calice al Cornoviglio the rest of the Val di Vara, which no part of
Lunigiana takes (mask R′, the user's choice, issue #20, bent since round three villages' link roads,
issue #249; [Projection and play area](parts.md#projection-and-play-area)). The footprint critic
(`pnpm footprint-check sarzana`) finds 9 places within 300 m of an edge that is no seam, 88
clusters, 41 drivable roads that leave and come back, 11 path notes and 4 unresolved roads (the
A12's two carriageways north toward Brugnato, which leave across y 3900 west of Aulla's mask, an
unclassified road north of y 3900 and the SP15 west of x −23100); the one large cut is Termo's
ribbon of houses at La Spezia's border, 735 of its 1,549 buildings inside, which the user chose not
to bend the mask round. La Spezia's 0.18 km² by Carozzo play, where the mask bends out for its
hamlet.

## Bagnone's ridge edge leaves Emilia out

Along the ridge the mask follows OSM's regional border, so Emilia's part of the rectangle is terrain
only, its cirque lakes (Sillara, I Lagoni, Lago Scuro, Lago del Bicchiere, Lago Guadine) among them.

## Comano's permanent edges cut Emilia-Romagna, and three roads leave through its network

The mask follows OSM's regional border on the ridge, so Emilia's 46.2 km² of the rectangle are
terrain only, and the roads of the border's far side belong to Emilia-Romagna's own network, which
no part takes. Three drivable loops leave the play area through it and come back, and no bend of the
mask can clear them: 21.1 km by the SP22, the SP15, the Via Succiso–Scalucchia and tracks (out at
(1104, 21297), back at (5807, 16664)); 12.3 km out by the SP58 to Cerreto Laghi at (7628, 15387) and
back by the SS63 at (6962, 15879); and 7.9 km of tracks from Ospedalaccio (5807, 16664) to the SS63,
each road capped where it leaves. The SP665R leaves the play area 1.5 km north of Passo del
Lagastrello, at (856, 21336), and does not come back within the footprint check's 1 km pad. The 56
buildings round (7866, 15362), on Emilia's side of the Cerreto, lie wholly outside. Passo della
Scalucchia, Monte Casarola and the Alpe di Succiso lie 4.7, 1.4 and 1.1 km into Emilia, out of play,
so the map's top, 2018.3 m on the Alpe di Succiso, is terrain only (`pnpm footprint-check comano`,
[Tools for parts and maps](tools.md)).

## Pontremoli's south edge's loop into Calice al Cornoviglio is permanent

The part has no mask, so its edges are straight: x −24700 became a seam with Zeri's part (#26) and
the north edge, y 26000, one with the Cisa's part (#25) and Bagnone's, and the south edge west of x
−22056.2 faces Liguria's Calice al Cornoviglio, which no part of Lunigiana takes (`pnpm
footprint-check pontremoli`, [Tools for parts and maps](tools.md)). The critic found 16
places within 300 m of an edge, 8 clusters (Mignegno's 158 buildings 218 m inside the north edge,
all inside; Ara del Cerro's 8, 191 m inside the west edge), 19 drivable roads that leave and come
back (8 across the north edge, 9 across the west, 2 across the south), 10 unresolved roads and 2
unresolved paths, among them the A15's two carriageways in the Galleria Punta Monte, the SS62, the
SP38, the SP39 and a track across y 26000, which the Cisa's part took in (the A15 runs unbroken
across the seam, `seams.map-test.ts`), the SP6 and 3 tracks across the south and west edges, and the
SP6 loops 3,794 m out across the west edge between y 11942 and 12473, up to 988 m past it. Two
tracks (77389325 and 128931058) loop 2,802 m out into Calice al Cornoviglio from the south edge, up
to 582 m past it, leaving at (−23448, 11900); the user accepted them, each road capped where it
leaves.

## The Cisa's edges cut Emilia's farm tracks

The mask follows the regional border with three kinds of bend ([the `cisa` part](parts.md#cisa)), so what the
runbook's footprint critic found there stays where no bend reaches it (`pnpm footprint-check cisa`,
[Tools for parts and maps](tools.md)): places within 300 m of an edge, drivable roads, paths,
footways and steps that leave and come back, and roads that leave and reach the extract's edge
without coming back. The bends joined the re-entries within 150 m of the border, all tracks (the
Passo della Cisa's two clusters lie wholly inside since), and these drivable ones stay: the track
87420297 at the pass, 6 m out and crossed by the Cisa's own bend; six long loops into Emilia,
85486814 (1,580 m out, up to 537 m past the border), 1567885209 (1,688 and 626), 87443717 (4,130 and
774), 70598529 (3,693 and 809), the SP108 at the Passo di Cirone (2,815 and 517) and the SP39 with
85486814 by Brattello (1,402 and 292), the user's choice to leave cut, each capped where it leaves.
The 4 loops on the south edge west of x −24700 stay in play since Zeri's part (#26) made that edge
and the west edge, x −28800 for y 26000…28133.5, seams.

## Zeri's edges cut loops of tracks and roads past the mask

The mask follows the border of Liguria and Emilia-Romagna and the comuni + 1 km with three kinds of
bend ([the `zeri` part](parts.md#zeri)), so what the runbook's footprint critic found stays where no bend reaches it
(`pnpm footprint-check zeri`, [Tools for parts and maps](tools.md)). The bends joined the
drivable re-entries within 150 m of the edge, and these stay cut, each road capped where it leaves:
the SP32's dips below y 13400, the extent's south edge (267–779 m out); the road past Il Pirolo's
bend (86499796, 364125271, 295027009 and 295027010, 328 m); Case Castellaro's (364125270 177 m;
229339733 with 364125271 and 86499796, 422 m); Torpiana's tracks and streets (87536899 196 m, three
more of 485–991 m, and the SP5's 364102352 with the track 1209190954, 191 m); the SP25 by Airola
(49788673 and others, 589 m); the SP5's tracks by Valgiuncata (364110305 and others, 1,409 m); and
Albareto's tracks from the Passo dei Due Santi (44367253 and the "Albareto-Passo dei Due Santi" way
82675117 among them, 1,527 m). Of the roads the issue names, the SP5 Zeri–Rastrello–Torpiana leaves
the outline once, into Liguria; Rossano's road to Zeri (Via Rossano and the SP36's Via Pradalinara)
and the tertiary road to the Passo dei Due Santi (909578039) lie wholly inside; and the SP37 crosses
only at the Pontremoli seam. Rossano has no paved road south or east: over OSM's drivable graph with
tracks weighted ×50, the way south runs through Zeri and the Rastrello, and east only by tracks, so
the loops by Case Castellaro are on no road to Rossano.

## Three of Zeri's places are out of the traffic's reach or have no spot

Fontana Fredda (OSM 1434344845) and Case Castellaro (10974521029) stand over 2 km from the traffic
graph: their roads (way 86499895 from the south edge at (−26595, 13400), which joins Il Pirolo's
295027010 and tracks, and 295024940, which joins 364125270) join the rest of the graph only past y
13400, the mask's known limits above. Casa del Tagi (1929067304) stands far from traffic, with a
path near it and no kerbside spot. All three are left out of `map.map-test.ts`'s `VILLAGES`, which
holds Zeri's other places: the issue's nine (Zeri, Coloretta, Adelano, Bergugliara, Noce, Chiesa di
Rossano, Paretola, Castoglio and Bosco di Rossano, each with a kerbside spot in its district) and
Villaggio degli Aracci, Villaggio del Rastrello, Case Biagi, Montelama, Valle, Piagna, La Dolce, San
Lorenzo, Castello, Casa da Madalena, Tosi, Orneto, Patigno, Calzavitello, Frandalini and Case
Bornia. Valle, Paretola, San Lorenzo and Castello share a name with a village of Aulla's,
Fivizzano's, the Cisa's and Sarzana's, so their keys read "Valle (Zeri)" and so on, with `district`
naming the disc. Arbioli (9215890796) is the Cisa's, left out there; the Liguria and Emilia hamlets
(Sesta Godano, Godano, Antessio and the rest) lie outside the play area.

## Two boardwalks of the Magra's estuary flood in a spate

Since Zeri's part the grid holds the Gordana's, the Teglia's, the Orsara's and the Betigna's basins,
and the Magra brings more area down to its estuary, so a spate (0.6 m³/s per km²; depth goes with
area^0.547, `STAGE`) stands a few millimetres higher over the marsh's bed and floods the 1.5 m wide
boardwalks 203887802 (at (−13398, −8745)) and 203887804 (at (−13406, −8710)), whose decks Liguria's
DTM sets at 1.0 m, by millimetres over a walker's footing; they were dry by as little before. The
new area is the truer, and no rule of the data lifts a deck whose vertices Liguria's DTM sets at 1.0
m or lowers the Magra's flow under its basin's, so the user accepted both as known limits
(2026-12-11). They are listed with the service bridge 205066208 in
`src/sim/__tests__/water.map-test.ts`, where they must still flood
([water.md](../water/tests-limits.md#known-limits)).

## The steep tracks' profile fit departs from the LiDAR, by up to 44 m on Apella's

A road or track is profiled to at most 1.5 times its class's grade ([The ground's climb and the passes](profiles-grades.md#the-grounds-climb-and-the-passes)),
so where the LiDAR's slope is 70–80% the profile leaves the LiDAR's ground: Apella's three forest
tracks (93319989, 93319983 and 93320016), which x −4500 cut in two until Comano's part made them
whole, fit 93319989's descent 44 m under it at (−4544, 18446) (900.4 m against 944.1 m) and 93319983
33.7 m over it at (−4502, 17668). The same fit departs 20–99 m from the DTM elsewhere on the shipped
map already (lucido's quarries −98.8 m at (−572, −3700), Aulla's −69.1 m at (−16268, 12972),
Bagnone's +29.2 m at (−11068, 20892)), so it is a follow-up for every track alike, not a limit of
this part.

## Lago Squincio is cut by the border

The lake (OSM way 46848921) stands on it: 11 of its 24 vertices lie in play and the rest in
Emilia-Romagna, outside the outline. The build keeps its ring whole at one level, 1,241.5 m, and the
part beyond the outline is not played ([Water areas](water-areas.md#water-areas)).

## Four of Comano's villages are out of the traffic's reach, or have no spot

Crocetta (OSM 4868480428, by the Passo del Cerreto) stands 144 m from the nearest traffic, Via
Provinciale (a track passes at 18 m), and holds no kerbside spot; Capugnano (6564800485) 112 m,
paths passing at 8 m, from Via Prota; Cattognana (10710061333) 122 m, with no spot; and Cassettana
(10710043253) is reached, 17 m from Via Montale, a service road, which holds no kerbside spot
(parked spots stand on primary to residential roads). All four are left out of `map.map-test.ts`'s
`VILLAGES`, as Bagnone's Salano and Fenale were. The other 22 of the part's villages and hamlets
meet the check at its 80 m, Camporaghena at 60 m.

## Some of Bagnone's villages are out of the traffic's reach, or have no spot

Salano and Fenale, which traffic reaches, are left out of `map.map-test.ts`'s `VILLAGES`: Salano's
lanes are tracks, which hold no kerbside spot, and Fenale's 90 m disc stands between Treschietto's
and Querceta's, whose rims take its spots. Baccana, Bosco, Ripola, Gavazzana, S. Bernardino, Irola
di Sopra, Biglio, Posponte di Lusignana and Vignolo di Lusignana lie 159 m to 3.0 km from any
traffic, and Biglio's roads have no traffic within 1.4 km. Castiglione del Terziere's lanes are
mapped as paths, its road ending 133.5 m from its node, so the check lets it reach 140 m.

## Castevoli is no village of the map

The issue's tenth, OSM's node 6534473242 names the frazione and stands in woods about 300 m from any
house, between its hamlets Borgo and Pieve, whose discs take its houses; the one spot within 400 m
of it falls to Foce's rim, so no spot stands in a disc of its own name, and `map.map-test.ts`'s
`VILLAGES` leaves it out. Its old core, the castle borgo, is Borgo's (a stone core there).

## Some of the Cisa's villages are out of the traffic's reach, or have no spot

Of the 42 place nodes in the part's play area (OSM's towns, villages, hamlets, suburbs, quarters and
neighbourhoods inside x −28800…−9000, y 26100…35000), 36 are in `map.map-test.ts`'s `VILLAGES` and 6
are left out: Arbioli (1,749 m from the traffic graph, the nearest track 35 m), Lagoscuro (420 m; a
track 36 m off), Ceresola (446 m; 10 m), Ravunello (1,117 m; 15 m) and Succisa (295 m; 10 m) are
reached by tracks only, and La Piagna (21 m from traffic) has no spot in its district: the nearest
is 386 m off and is Toplecca di Sopra's. The issue's Montelungo and Guinadi are OSM's Montelungo
Terme (village 992037984, 0.4 m from (−17750, 31703)) and Guinadi San Rocco (hamlet 577508497, 0.4 m
from (−23519, 29739)); OSM has no Guinadi node. Monti and Groppoli, whose names Aulla's and
Pontremoli's villages hold, are "Monti (Cisa)" and "Groppoli (Cisa)", each with its `district` name.
Montelungo inferiore (node 9215953699) and the scattered hamlets of Gravagna and Vallingasco show no
dense block on the 2010 orthophoto and have no stone core.

## Some of Pontremoli's villages are out of the traffic's reach, or have no spot

Il Posticcio and Terceretoli (11 buildings each) have none within 350 m, La Costa's and Montale's
fall to Canossa's rim and Percangiola's to Sogaglia's and Pieve's. Ca' del Prato (149 m), Campodone
(509 m), Canciola (270 m), Cologna (277 m), Gigliola (198 m) and Il Cargedo (404 m) are reached by
tracks and paths only and have no spot either; Ara del Cerro (1.5 km), Rottigliana di Sotto (180 m)
and Serla (104 m) have spots and no traffic within the check's 80 m. All 14 are left out of
`map.map-test.ts`'s `VILLAGES`, as are Castevoli (the section above, the 15th of Pontremoli's left
out). Campoli and Popetto stand in the overlap at y 11900...13000 and are listed once, as Aulla's. The Castello del Piagnaro
gets no landmark, inside Pontremoli's disc.

## Traffic keeps off two of Sarzana's villages by more than the check's 80 m

Vecchietto (OSM 1267021713) stands among paths alone, 103.0 m from the nearest road traffic takes,
and Casa Borsi (1445480557) 91.2 m from its nearest (way 131315525), so `map.map-test.ts` gives each
its own reach, 105 and 95 m, as it does Sarzana's and Arcola's pedestrian centres.

## Cima Belfiore's summit plays past OSM's border

OSM puts the summit node (577763720, at (9705.5, 12014.0)) 3.6 m inside Emilia-Romagna (Ventasso),
and the landmark point (9706, 12014) 4.1 m; the mask bends out to (9726, 12014) round both, so the
summit and a sliver of Emilia round it are in play, and the rest of Emilia's 0.76 km² in the
rectangles is not.

## Two districts are named Magliano, and two Bardine

OSM's hamlet by Fivizzano's west edge (−5078, 9369) and the one by the SR445 in Minucciano (9883,
6122) each name a disc, and so do Aulla's Bardine in the Bardine valley (−9182, 2896) and
Fivizzano's hamlet of the name (node 1411140437, at (−3920, −1160)), so the HUD's name alone does
not tell them apart; `map.map-test.ts` checks Aulla's, and its parking by the disc at its point, not
by the name.

## Ceserano's disc leaves half its western borgo out

OSM's Ceserano node (251993868) stands in the eastern borgo, 598 m east of the Chiesa di San
Bartolommeo (OSM's 700763868), round which the western one stands, so the village's disc, 560 m
since issue #20 raised the cap to 600 m, takes 42 of the 78 buildings within 150 m of the church,
and took none of them at the 400 m cap; the HUD names the rest Ceserano by the nearest rim. With
Fosdinovo's 24 discs at the 400 m cap, its part's settled buildings stood 80.8% in a disc; with the
cap at 600 m and the sheds left out of the count, most of them ([Trees, spawns, districts](graph-trees-spawns.md#trees-spawns-districts)).

## The SP57's hairpin below Ponzanello is the steepest secondary road

Way 706390974 climbs 16.7% over 4 m and 15.5% over 8 m at (−10479, 214), within the 1.5 × 10% the
fit may relax a secondary road to plus the 0.1 m rounding (16.25% over 8 m, `profiles.map-test.ts`),
while the LiDAR's ground between its vertices 8 m apart there climbs 62%. The SP72's hairpins, issue
#18's measure, stay within 11.7% (way 706146404 at (−8400, −1596)), under the 15% a primary road may
reach.

## The catchments still fill lakes behind the water's dead ends

Where a stream's mapped water stops (a culvert the build drops, [Features: water widths](features-water-widths.md#water)), its trench ends 100 m under the ground and the fill makes it a lake: 65
km of the play area's water, in 2 m samples, lies in fill lakes more than 1 m deep, all but 0.75 km
of it behind such dead ends, where D8 may route the water a short way across the lake ([The water beyond the play area](water-carving.md#the-water-beyond-the-play-area)).

## A road through a house may pass a wall 0.88 m off its centreline

`clipBuildings` cuts a drivable road's corridor of min(w/2, 1.2) m through a footprint unpadded
where the corridor holds a raster cell centre, so the traced walls may stand inside it by up to half
a raster cell and the trace's tolerance: about 0.88 m from the centreline at worst (an estimate; no
road meets it today), under the 1 m `map.map-test.ts` keeps every drive wall off a drivable road's
centreline (every 2 m along it). A footprint the corridor only reaches, with no cell centre inside
it, is carved padded (issue #25), which closed the one case the check met, 0.9965 m at Toplecca.
Padding the cut ones as the arch corridors are would reshape the houses drawn ([Collision walls](walls.md)).

## Emilia-Romagna's DTM answers outside Emilia-Romagna

Its WCS gives 0 m over the sea and a smooth surface of its own over Liguria and Tuscany, not
no-data, so the terrain chain's last step fills any cell a part's sources leave empty, anywhere, and
its error for a cell no source covers never fires there: on the coast's first fetch, before its sea
step, it filled the sea and the shore with junk down to −71.8 m, a pit 38 m deep ([Terrain beyond the LiDAR](sources-terrain.md#terrain-beyond-the-lidar)). A part's manifest must list
its province's 10 m DTM where Liguria's stops, and a coastal part fetch its OSM extract before its
terrain; only a look at the mosaic (`pnpm coverage`, `preview-map`) catches one that does not.

## The sea floor is a survey of 2010–2019, read between its lines

The P.T.A.M.C.'s isobaths stop at Liguria's sea border by the Parmignola, so the Tuscan sea past it
is the shoreface profile, the medians of Marinella's lines and the issue's two EMODnet constants,
not a survey; its model of the floor starts 1.5 m deep and its shallowest lines are 2 m, so within
about 80 m of the shore the floor is the profile's (the issue's 8 % beach face to 0.6 m, then
Marinella's medians), not a survey. Between the lines the rule leaves small artefacts: past the
deepest line the floor eases back toward the line before it, by 0.1 m off Punta Bianca; just short
of a line whose next line lies nearer than the shore line it dips up to 0.11 m (a synthetic case);
and faint creases show in the south-east at 9–13 m deep. The sea stands still at 0 m, with no tide
or waves ([water.md](../water/tests-limits.md#known-limits)).

## The Magra reaches the sea a little under its basin, and the coast's edges bring in no stream

The Magra meets the sea a few km² under the 1,698.5 km² the Autorità di bacino gives its basin at
the mouth ([The checks on the catchments](water-carving.md#the-checks-on-the-catchments)), as the
shipped map's catchments carry the whole basin down from Aulla's heads but not the rivulets beyond
the grid's edges: `water.map-test.ts` holds the mouth within 5 km² under the basin's 1,698.5. The
grid's open edges by the coast, x −4000 for y −16000…−8000 and x −16000 for y −14000…−10000, are
crossed by 10 streams OSM maps; only the Torrente Carrione comes in, at (−4000, −10596), and it
meets the sea at (−5128, −12379), 2.2 km outside the play area, and the other 9 flow out, so
`OFF_MAP` has no entry for the coast.

## Micro-mapped knots break the level rule

Where OSM maps a path's bridge or tunnel too short to clear what it crosses from its ends at grade,
the two ways stay within 2 m. `levels.map-test.ts` leaves out such a crossing where no fit of the
path pass could clear it. It lets the bridge or tunnel climb or dip 30% (`RELAX` ×
`PATH_PASS.grade`) from each end the pass pins (at a road's level, or at the ground's where no path
or steps at grade leads on), a path or steps at grade it crosses climb its class's
`APPROACH_GRADE` from each vertex it shares with another way, and any other way keep its level, and
compares the two at the crossing and 5.03 m (`REACH` − `STEP`) back toward the pinned end. It
leaves out three crossings. At Sarzana the footbridges 1392737825 and 1392737826, 3.2 and 2.4 m
long, climb 4.2 m from low ends on the ground at 24.9 m, 1.5 and 1.3 m past where they cross Via
Torrione San Francesco (48560613): within the check's 5.53 m of the crossings they stand 0.10 m
under and 0.17 m over the street. On Cesena the path tunnel 1564622924 passes under the service
road 1564622920 at (17684, −7877), 5.8 m from its west mouth at the road's level: within 5.53 m of
the crossing the road stands 0.49 m over it. The L has none.

## The shore keeps OSM's coastline to within 12 m of a beach's edge

The sea's edge is OSM's coastline, led round each beach of Regione Liguria's that reaches 12 m or
more past it ([The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)), as
Fiumaretta's, Bocca di Magra's northern beach and two coves under Montemarcello do. What the rule
leaves, seen on AGEA's 2022 orthophoto
([its licence](sources-fetching.md#published-figures-and-sources-used-only-to-verify)):

- **Narrower strips** stay sea: Marinella's, up to 11.3 m wide, lie in the waves' wash on the photo.
- **The cove at (−14,860, −12,330)** under Montemarcello: Regione Liguria's beach ends half-way
  along it, so the shore steps about 20 m back to OSM's coastline there, near (−14,840, −12,305).
  South of the step the coastline runs a few metres inland of the surf, and OSM's own beach outline
  runs out over it, so the sea covers that part of the outline.

With the map's outlines drawn over that photo and compared by eye, the rest lines up: the beaches,
groynes and breakwater from Fiumaretta to x −9,250 at Marinella, Bocca di Magra's other beach and
its rocks south to y −13,750, and the coves at (−14,430, −12,730), (−13,590, −13,520) and
(−12,790, −13,730). The photo is one moment of the tide and the season. The cliffs between the
coves are not checked, nor whether those beaches are pebble or dark sand, which it cannot settle,
and the sand's, the sea's and the foam's colours are measured at Marinella's east end and the
Tuscan beach beside it alone.

## Re-downloading changes the map

`pnpm fetch-osm <part>` pulls current OSM edits; `data/raw.lock.json` pins the inputs the map is
built from.
