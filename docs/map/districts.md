# Districts

## Districts

**Districts** (`districts.ts`): 14 hand-placed discs (name, centre, radius) for Monzone's station,
streets and hill clusters, then a disc per OSM `town`, `village`, `hamlet`, `suburb`, `quarter`
and `neighbourhood` node in play outside them (`PLACES`; Fivizzano, Aulla, Sarzana, Arcola and
Santo Stefano di Magra the towns). A town's neighbourhoods, suburbs and
quarters are villages here since issue #20 (the user's choice): OSM tags Albiano Magra (1,907
people) and Sarzana's quarters so, and without them the HUD named Albiano after Santo Stefano di
Magra across the Magra, and Sarzana's east after Caniparola, a village of Fosdinovo's.

### The landmarks

Then 97
hand-placed landmark discs for the unpopulated mountains and the coast (lucido's 35: Monte Sagro, Pizzo
d'Uccello, Foce di Vinca, Cava Cattani, Capanna Garnerone..., and the quarries of the Carrara
side; Fivizzano's 7: Passo dei Carpinelli, Passo di Tea, Passo del Romito, Cima Belfiore, Monte
Tondo, Monte Cucu and Monte Chiaro; Fosdinovo's 4: Foce del Cucco, La Pizza, Monte La Pianaccia
and Monte Grugola; Aulla's 5: the Fortezza della Brunella (−12550, 5236, 150 m), the Castello di
Giovagallo (−19888, 7334, 120 m), the Castello di Bigliolo (−6329, 9169, 130 m), Passo Alpicella
(−21897, 8680, 150 m) and Monte Borra Grande (−21833, 11192, 200 m); Sarzana's 4 (issue #20): the
Fortezza di Sarzanello (−12694, −5172, 150 m), Forte Bastia (−20850, −2468, 200 m), Monte Grosso
(−13587, 1920, 200 m) and Monte Boscoleto (−12720, 675, 150 m), the last the user's addition;
Bagnone's 9 (issue #22): Monte Sillara (−5335.7, 22825, 140 m), Nuda di Iera (−4838.7, 22288.9,
150 m), Monte Matto (−6981.7, 23532, 100 m), Monte Brusà (−8741.2, 24684.6, 160 m), Passo di
Badignana (−7403.8, 24024.2, 210 m), Passo delle Guadine (−9058.4, 24974.5, 330 m), Passo Compione
(−4559.2, 22071.8, 190 m), the Valico di Collesino (−6144.5, 17093.3, 180 m) and Passo della
Colletta (−11392.9, 22973.1, 320 m), each on its OSM node and its radius the median over 16 rays
of the distance to where the built terrain stands 60 m above or below it, none within 26 m of a
village's disc; Comano's 10 (issue #23): Passo del Lagastrello (−18.4, 19835.5, 45 m), Passo del
Cerreto (6969.3, 15815.5, 530 m), Passo dell'Ospedalaccio (5803, 16555.5, 480 m), Passo del Giogo
(330, 18414.6, 470 m), Foce di Torsana (1604.6, 19066.1, 360 m), Monte Alto (4496.7, 17703.6, 110
m), Monte La Nuda (8587.3, 13289.6, 130 m), Punta Buffanaro (3465, 18358.7, 90 m), Lago Paduli
(634.5, 20364, 620 m) and the Castello di Comano (731.9, 15019.5, 130 m), the peaks' and passes'
radii by that rule but the Lagastrello's (the rule gives 810 m, which would name 46 buildings and
17 parked spots of Lagastrello, 8 and 4 of them inside its disc: 45 m is the largest 5 m that
names none), the lake the smallest disc holding the 371 vertices of its relation 1363347's ring,
the castle on OSM's `historic=ruins` node, since OSM maps no `historic=castle` (the issue's point
is the hamlet Castello's node, 171 m north), its radius sized by `districtAt`'s score ([The places' discs](#the-places-discs)) so
that its whole wall ring on the 2023 orthophoto, out to 51 m, names it; the issue's Passo della
Scalucchia and Monte Casarola, 4.7 and 1.4 km inside Emilia-Romagna and out of play, get none (the
user's choice); Pontremoli's 4 (issue #24): Costa Ali (−24195.9, 12497.2, 150 m, OSM's peak
9516586063, 1163 m) and Monte Burello (−24142.3, 20876.6, 170 m, peak 2570238458, 1102 m), by the
same rule, 786 and 809 m from the nearest village's disc, and the Pieve di Sorano (−16014.8,
18959.2, 50 m) and the Castello di Rocca Sigillina (−13904.5, 22791.8, 30 m), inside the discs of
Filattiera and of the hamlet Rocca Sigillina (the user's choice); the coast's 4 (issue #21): the
Foce del Magra on node 1038351330, the Magra's last on the coastline (−11279.5, −12779.5, 160 m),
Punta Bianca on its locality node (−12162.7, −13987.1, 150 m), the Roman city of Luni on the
centre of its site relation 1174832 (−8968, −10864, 250 m), named "Antica Città Romana di Luni"
after the relation, since "Luni" is the comune's town 3.1 km north-east and Luni Mare is next
door, and Monte Bandita on its peak node 3203018097 (−4698.7, −7601.9, 160 m), the radius by
Bagnone's rule; the Roman villa, the Torre di Montemarcello and the Castello dei Vescovi di Luni
stand in the discs of Bocca di Magra, Montemarcello and Castelnuovo Magra and get none; the Cisa's
8 (issue #25): the Passo della Cisa (−16117.4, 34426.7, 340 m, its saddle node 767152113, 1,041
m), the Santuario della Madonna della Guardia (−16204.5, 34435.9, 85 m, OSM's church, way
180288931, and its second unit), the Passo del Righetto (−16889.3, 32298.4, 420 m, saddle
281422923, 972 m), the Passo di Cirone (−10142.2, 30785.4, 480 m, saddle 587068753, 1,266 m), the
Passo del Brattello (−24415.8, 32947.2, 500 m, saddle 577509293, 950 m), Monte Marmagna (−10684.3,
26133.9, 160 m, peak 279303167, 1,852 m), Monte Orsaro (−11042.1, 27588.5, 140 m, peak 4254283121,
1,830 m) and Monte Molinatico (−21256.8, 34355.8, 240 m, peak 577510663, 1,550 m), each radius the
median, to 10 m, of the distance over 16 rays (every 22.5°) out to where the built terrain stands
60 m above or below the node, as Bagnone's, except the Santuario's, which is the smallest 5 m at
which the Cisa's disc, 88 m away, takes none of the church's 11 corners (the church scores 0.198
at its farthest corner, 16.8 m out, against the pass's 0.210; each corner wins by 0.01 at 85 m),
so it names the church and the ground within about 25 m of it and leaves the pass's houses, the
nearest 70 m east, to the pass; none overlaps a village's disc (Montelungo Terme's ends 107 m
short of the Righetto's, Vallingasco's is 920 m from the Cisa's node to its rim); Zeri's 7
(issue #26): the Passo dei Due Santi (−30176.3, 25208.3, saddle 563870587, 1,392 m, OSM's
`loc_name` Zum Zeri), the Foce dei Tre Confini (−35451.3, 22681, 310 m, saddle 563722945, 1,408
m), Fabei (−30918.3, 24856.3, peak 622125792, 1,590 m), Monte Colombo (−29351.3, 25388.6, 270 m,
peak 563887961, 1,562 m), Monte Gottero (−36120.6, 22395.3, 150 m, peak 26863874, 1,639 m), Lago
degli Aracci (−28818.5, 24068.2, 75 m, the centre of the box of OSM's pond 136034709, 74 × 58 m)
and [Zum Zeri](#zum-zeri), each radius the median, to 10 m, of the distance over 16 rays out to where
the built terrain stands 60 m above or below the node (Due Santi 205–2,380 m, Tre Confini
145–920, Fabei 160–725, Colombo 140–745, Gottero 85–4,000, one ray over 4 km along the ridge;
the pass's 370 m and Fabei's 210 m are cut, [below](#zum-zeri)), the lake's the smallest 5 m at which every vertex and every 3 m point of the pond scores under Villaggio
degli Aracci's disc (197 m off, 340 m) by 0.02 or more (70 m fails by 0.015; 80 m gives 0.054; the
margin 0.022 at 75 m), so it names the lake and its shore and no building or spot.

### Zum Zeri

The ski area,
OSM's "Area Scistica Zum Zeri" (landuse=winter_sports, way 334551085, 18 vertices), is the
landmark Zum Zeri (the user's choice, 2026-12-11: the HUD names the pistes Zum Zeri), a disc on
its polygon: the smallest circle holding its vertices, (−30504, 24890) and 464.9 m, taken to 470
m, which holds the pass's node 457 m from its centre (13 m inside its rim) and Fabei's 416 m, so
their discs, 370 and 210 m before, are cut to the largest 5 m at which no point of the ski area
names them: the pass to 60 m (65 m takes 9 of the 2,658 points), Fabei to 15 m (20 m takes a vertex of
the band of 49049390's 20 m upper leg),
the points being every 5 m of each piste's and lift's OSM line and of the polygon's edge, and
every vertex of the pistes' bands and the lifts' lines (`map.map-test.ts` checks those vertices
all name Zum Zeri; the peak and the pass still name themselves at their nodes). It overlaps no
village's disc. The mountain landmarks on the border stand in play, which the mask's 20 m discs
keep round them. The issue's Zum Zeri (−28790, 24263) is the node of OSM's hamlet Villaggio degli Aracci, the ski
village, 0.2 m off: left to that village's disc, as the locality of the same name (node
402497309, 49 m from the pass) is to the pass's; the earlier
parts' radii fitted
on the 2023 orthophoto with the built terrain's contours over it, and in Liguria, where of Regione
Toscana's traceable flights only 1954's and
1978's reach, and those at Sarzanello alone, on the contours over OSM's and the NC5's footprints):
peaks, saddles, huts and castles on their OSM elements (Monte Chiaro on its castle's node, on the
hilltop, 72 m west of OSM's peak; the Brunella on the centre of the box of relation 9701877's
outer way 698125674, Giovagallo on the ruin 700011600, Bigliolo on the castle node 6703673726,
Sarzanello on the centre of the box of its castle 89665866, OSM's Fortezza Castracani, as its
Wikipedia article and its own site name it, where OSM's Sarzanello is the neighbourhood 1.8 km
south-east; Forte Bastia on its castle 980696353), quarries on their pits, localities and ridges
centred by hand on the slope they name. The castles of Trebiano and
Bibola, 105 and 18 m from their villages' nodes, and Canarbino's fort are left to their villages'
discs, and the Castello della Brina and Monte Zecchino get none: at 150 m their rims would name
432 buildings of the Magra plain below the one and 57 on Bolano's ridge road by the other. The
coast's landmarks (issues #13 and #21) are the Foce del Magra, whose disc (160 m) stood at the
middle of the coastline's 322 m closure across the mouth (ways 1379669802 and 1379669801) between
the jetties' heads, (−11297.7, −12785.1), and since issue #21 stands on the Magra's last node on the
coastline, 339 m from Bocca di Magra's node, inside its 520 m disc, naming no building or spot
(the nearest building is 245 m off); Punta Bianca, on its locality node 3200895827, with its
rocky beach (way 176721000) out to 134 m west of it and the sea 35 m east and south; the Roman
city of Luni, whose 250 m names the Capitolium, the forum, the museum and the theatre, which the
rims of Provasco, Portonetti, Luni Mare and Tenuta di Marinella named before, the Anfiteatro 389 m
out staying Portonetti's, whose rim is 334 m off; and Monte Bandita, 98.7 m inside the mask's edge
(x −4600), with no building or spot within 200 m. Bocca di Magra, Fiumaretta, Marinella di
Sarzana, Montemarcello and Luni Mare are OSM villages.

### Where the lists apply, and the overlaps

Monzone's discs and the landmarks are kept
only where the region's inputs reach, in the box round its input parts' rectangles, so a test
region holds only those in its own box. Foce del Magra's overlaps Bocca di Magra's and names the
mouth all the same, as `districtAt` picks the disc a point is relatively closest to ([The places' discs](#the-places-discs)). On
Lunigiana twelve landmark discs overlap a village's, fourteen overlaps in all, which
`map.map-test.ts` lists: Passo dei
Carpinelli's, 70 m, inside Casone Carpinelli's and small enough to take none of its buildings or
spots, so the pass names its own district (issue #17); the Fortezza della Brunella's, inside
Aulla's town disc, 761 m from its node (issue #19): it names its hill alone, 21 buildings standing
at 77–138 m over the valley floor's 55–65 m, out to 97–130 m, the town round it keeping Aulla's
name; and the Fortezza di Sarzanello's, 37 m inside Sarzana's town disc, so its own rim names
nothing, and Bradia's disc reaching 68 m over it (issue #20); and since the villages' cap went
from 400 to 600 m, Foce del Cucco's 200 m, which holds the SP72's and the SP9's junction on the
pass and its 17 houses, under Monte Carboli's by 63 m (47 m short of it at the 400 m cap, issue
#18), and the Castello di Bigliolo's under Fertigliana's by 89 m (11 m short at 400 m), the
overlap named by the nearest rim. And Comano's part's three (issue #23): Passo del Lagastrello's
45 m, 325 m from Lagastrello's node inside its 420 m disc, which names the saddle and its road and
no house; Lago Paduli's, whose south shore lies 545 m from Lagastrello's node and which names the
11 buildings and 4 parked spots at the dam and along the shore that no village's disc held
(Lagastrello's rim named them before); and the Castello di Comano's 130 m, 171 m from the hamlet
Castello's node (300 m disc) and 340 m from Croce's (560 m), on the castle's knoll. As
`districtAt` names a point by its distance over each disc's radius, a radius of the ring's own 51
m (60 m at first) named only the inner 29–43 m of the ruins, the ring itself reading Castello or
Croce; 130 m is the smallest 10 m at which every point 51 m out scores under both hamlets' discs
(toward Castello's node 51/130 = 0.39 against 120/300 = 0.40; 128 m the least). It names its hill,
its round tower, the ruin and the ring's three wall towers (5 buildings, two of them Castello's
before and one Croce's), the hamlet keeping its houses, the nearest 66 m off: up to 180 m no house
moves. The Cerreto's 530 m names the 28 buildings and 5 parked spots of the pass's hotels and
houses that no disc holds (Crocetta's rim, 900 m off, and Sassalbo's named them), the Giogo's 470
m 18 buildings and 6 spots, most of them the NATO base's on Monte del Giogo, 1 km off
(Lagastrello's rim named them), and Monte La Nuda's 130 m the summit's building and one more (Cima
Belfiore's rim named them). And, in Pontremoli's part (issue #24, the user's choice), the Pieve di
Sorano's, which holds OSM's Pieve di Santo Stefano and its walled churchyard (the cemetery's
centre, 50 m: the church's west end 30 m out, the walls 38–44 m), 100 m inside Filattiera's rim,
and the Castello di Rocca Sigillina's, on the centre of the box of the castle's unroofed walls and
the ruin on its knoll (30 m, the corners 25.1 m out), 200 m inside the hamlet Rocca Sigillina's
rim: each names the buildings of its monument by `districtAt`'s relative distance and leaves the
village the rest, the museum 58 m off the pieve and the nearest house 42 m off the castle among
them. And Zeri's one (issue #26): Lago degli Aracci's 75 m, 197 m from the ski village's node
inside its 340 m disc, which names the lake and no building or spot. And the coast's one (issue #21): the Foce del Magra's 160 m, inside Bocca di Magra's 520 m disc, which names no building or spot. Forte Bastia's rim names the houses on its hill's roads, 196
buildings and 21 parked spots out to 731 m along Via Bastia, the road OSM names Forte Bastia and
the SP16, which the user kept (issue #20). The Fortezza della Verrucola is left to Verrucola's
disc, the Castello Malaspina to Fosdinovo's, the Pieve di Santa Maria di Venelia, 194 m inside
Monti di Licciana's disc among its houses, to that village, and the Castello di Ponzanello, 67 m
past Ponzanello's disc, takes the hamlet's name by the nearest rim. Passo Alpicella lies 365 m
past the play area, in Liguria, where the RT photo all but stops: its disc is fitted on the
contours alone and names the play area's Tuscan flank below it by the nearest rim. A `locality` (a
named hillside or field, like I Pianelli above Equi Terme) gets none: it would claim the village's
station and spa.

### The places' discs

Each building outside Monzone's discs goes to the nearest place node within 600 m
(`REACH`), or a town's within 1200 m (`TOWN_REACH`: a town's streets run on past a village's,
Aulla's 1.5 km up the Aulella from its node); the place's disc is centred on its node and covers
90% of those buildings plus 10 m, clamped to 80–600 m, but a town's has no cap, reaching as far as
its buildings (issue #19). The cap was 400 m until issue #20, where it held most of Sarzana's
part's discs and the plain's sprawl between them fell to the nearest rim: the user chose 600 m. At
a town reach of 1000 m Aulla's disc left part of the town to the Brunella's by the nearest rim.
`districtAt` picks
the disc the point is relatively closest to, or the nearest rim outside every disc. A settlement's
buildings are found by geometry: 10 or more others within 150 m, sheds counted neither way since
issue #20 (the user's choice), as they stand in the fields round a village as among its houses,
and the NC5's minor buildings, every one a shed, are a third of Sarzana's part's. With the sheds
left out and the cap at 600 m, `map.map-test.ts` holds the share of a settlement's buildings that
stand in a disc to 80% at least; with the sheds counted, Lunigiana falls under it.
