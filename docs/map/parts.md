# The parts of Lunigiana

## Projection and play area

Modules: `geometry.ts`, `play-area.ts`.

The map is projected onto a plane, and everything in it is clipped either to the play area, the
union of the region's parts, or to the built terrain, the box round them.

Equirectangular around the region's origin (lat 44.16175, lon 10.13; `LUNIGIANA_ORIGIN` in
`src/tools/region.ts`, written into the map file as `MAP.origin`, which the sky reads through
`place()`), with `M_PER_DEG` = 111115.37 m per degree of latitude and 79987.94 m per degree of
longitude. x = east, y = north, in metres, rounded to 0.1 m. Lunigiana's play area is eleven parts
(`PARTS` in `region.ts`, for `fetch-rt` and the part tools: [Adding a part](adding-a-part.md)):

### `lucido`

**`lucido`**, the rectangle x −2900…4900 m, y −6100…3900 m (7.8 × 10 km; lat 44.1069–44.1968, lon
10.0937–10.1913): the whole catchment of the Lucido, ridge to ridge, from its mouth in the Aulella
below Gragnola up both branches. Up the Vinca branch: the SP59, Vinca and its valley to Foce di
Vinca, the Garnerone and Foce di Giovo, with Monte Sagro, Monte Borla and their quarries on the
ridge. Up the Equi branch: Equi Terme, the Solco di Equi and its quarries, Pizzo d'Uccello and
Ugliancaldo. West of the Lucido: Tenerano and the SP10, Viano, Pieve di Viano, Colognola,
Campiglione and Vezzanello; Monzone, Aiola, Codiponte and Casciana in the middle. Being a
rectangle, it also takes in some of the Aulella side (Argigliano), the Bardine side and the
Carrara side of the ridge (Campocecina).

### `fivizzano`

**`fivizzano`** ("Fivizzano, Casola and the upper Aulella", issue #17), north and east of it
(lat 44.1537–44.2787, lon 10.0637–10.2625): issue #17's L, the rectangle x −5300…10100,
y 3900…13000 (15.4 × 9.1 km: the Aulella from Soliera, where it leaves the play area at x −5300,
up past Casola in Lunigiana to its heads; the Rosaro with Fivizzano, Gassano, Moncigoli and
Verrucola, and the SS63 up to Passo del Romito; Mommio, Cima Belfiore and Monte Tondo on the
Apennine ridge) and its leg x 4900…5700, y −900…3900 along lucido's east side (Pieve San Lorenzo
in Minucciano, the station and the rail to the Galleria del Lupacino), and two rectangles of
Lucca's land the footprint critic added ([Footprint](../standards/map.md#new-map-part-or-biome)) so
that no permanent edge cuts a village, the user's choice: x 5700…6700, y 2900…3900, so Pieve San
Lorenzo, Novella and Renzano stand whole, and x 10100…10600, y 4600…7800, so Magliano, Varliano
and Montale do. Its mask, a ring on 0.1 m, is the rectangles less Emilia-Romagna, which lies into
them north-east of Cima Belfiore: the regional border as OSM maps it (ways 783897858, 866778403
and 443598856, `admin_level` 4) from (10100, 11909.4) on the east side to (8939.6, 13000) on the
north. Round the summit, whose peak node (577763720, at (9705.5, 12014.0)) OSM puts 3.6 m beyond
the border, in Ventasso (the landmark point (9706, 12014), the node to the metre, 4.1 m), the mask
bends out to (9726, 12014), so the summit plays.

### `fosdinovo`

**`fosdinovo`** ("Fosdinovo, the Bardine valley and the Apuan foothills", issue #18), west of
lucido and south of Fivizzano's part (lat 44.1069–44.1968, lon 9.9862–10.0937): the
rectangle x −11500…−2900, y −6100…3900 (8.6 × 10 km: Fosdinovo and its Castello Malaspina on
their crag; the Bardine valley with Tendola, Ponzanello, San Terenzo Monti, Bardine and Ceserano,
down to where the Bardine leaves at y 3900; Marciaso, Pulica and Gignago; the SP72 from
Caniparola on the Magra plain over Foce del Cucco toward Aulla; and on the Apuan foothills La
Pizza, Monte La Pianaccia and Carrara's Castelpoggio) less Carrara's corner. Its mask, a ring on
0.1 m, runs from the south-west corner along y −6100 to (−4000, −6100), up x −4000 to (−4000,
−5025.3), then east along the line 1 km beyond the extent's comuni to (−2900, −5324.9): their OSM
boundaries (`admin_level` 8 relations Carrara 42819, Fosdinovo 42880, Castelnuovo Magra 42852,
Luni 42833, Sarzana 42821, Fivizzano 42886, Aulla 42922 and Massa 42813), buffered 1 km and
simplified to 2 m. On that line alone, the issue's mask, the footprint critic
([Footprint](../standards/map.md#new-map-part-or-biome)) found Castelpoggio 89 m past the edge and
the SP73 out 1,985 m and back, so the mask bends out east of x −4000, the user's choice:
Castelpoggio (node 579493397, 1.29 km into Carrara) plays whole and the SP73 leaves the play area
once, toward Gragnana. Castelnuovo Magra, Sarzana and Luni, in Liguria, play, as #12 has landed
(the user's choice).

### `aulla`

**`aulla`** ("Aulla and the Magra–Aulella–Taverone confluence", issue #19), west of Fivizzano's
part and north of Fosdinovo's and Sarzana's (lat 44.1968–44.2787, lon 9.8537–10.0637):
the rectangle x −22100…−5300, y 3900…13000 (16.8 × 9.1 km: Aulla, rebuilt after the
flood of 25 October 2011, under the Fortezza della Brunella, where the Aulella and the Taverone
meet the Magra, and Aulla Lunigiana station, where the Lucca–Aulla line ends and the Pontremolese
passes; west of the Magra Podenzana, Terrarossa, Barbarasco, Tresana, Villa, Giovagallo and
Lusuolo; on the Licciana side Licciana Nardi, Monti, Pontebosio, Bastia and Bigliolo; down the
Aulella Serricciolo and Olivola; the A15 della Cisa's two carriageways over the Magra's viaducts
and through the Calcinara and Barbarasco tunnels, the SS62, the SS63 and the SS665; and on the
Ligurian border Passo Alpicella and Monte Borra Grande) less Liguria's west corner. Its mask, a
ring on 0.1 m, is the rectangle less Calice al Cornoviglio and a sliver of Follo: Regione
Toscana's border as those comuni's OSM boundaries draw it (`admin_level` 8 relations Calice al
Cornoviglio 42939 and Follo 42908), simplified to 5 m. Bolano's land north of y 3900 plays too,
since Sarzana's part plays Bolano whole (the user's choice, issue #20, relation 42917, simplified
to 5 m), so the two parts meet along y 3900 from x −21568.6 east, Montebello di Cima's hamlet in
play.

### `sarzana`

**`sarzana`** ("Sarzana and the lower Val di Magra", issue #20), west of Fosdinovo's part and
south of Aulla's (lat 44.0853–44.1968, lon 9.8412–9.9862): the rectangle
x −23100…−11500, y −8500…3900 (11.6 × 12.4 km: Sarzana, its walled town, the
Fortezza Firmafede, its cathedral and station, and the Fortezza di Sarzanello on its hill; Santo
Stefano di Magra, Ponzano Magra, Ponzano Superiore and Falcinello; Vezzano Inferiore and
Superiore; Arcola, Ponte di Arcola, Romito Magra and Trebiano; Caprigliola's walls, Albiano
Magra and Bibola, Aulla's; Ceparana and Bolano; Forte Bastia and Monte Grosso; the lower Magra
between its levees and the Vara joining it at Fornola, the Canale Lunense, the Calcandola, the
Amola and the Durasca; the A12 and the A15 with their junction, the SS1 Aurelia, the SS62 and
the SS330; and the Genova–Pisa and Parma–La Spezia lines through Sarzana's, Santo Stefano's,
Vezzano's and Arcola's stations), less La Spezia's and Lerici's suburbs and the Gulf of La
Spezia. Its mask, a ring on 0.1 m (mask R′, the user's choice), is the extent's comuni whole
(Sarzana, Santo Stefano di Magra, Vezzano Ligure, Arcola, Aulla, Fosdinovo and Podenzana), Bolano
whole, Follo and Calice al Cornoviglio within 1 km of the extent and the SP10 between Piano di
Follo and Piana Battolla within 80 m, and Lerici east of x −17000, as their OSM `admin_level` 8
relations draw them, simplified to 5 m; La Spezia and the rest of Lerici stop at the comune border
on the ridge, and no sea of the gulf lies within 1 km of the extent. Where an edge cut a cluster
of buildings the footprint critic ([Footprint](../standards/map.md#new-map-part-or-biome)) found, the
edge bends round it, out where most of the cluster lay inside and in where most lay outside, never
into the extent's comuni: so La Spezia's ground at Carozzo plays. Where La Spezia's border runs
down Via San Venerio's centreline (x −22062…−22006), the edge runs 12 m west of it, so the road
plays whole: on the border its traffic edge stood under a metre from the outline's wall. Round the
link roads of Valeriano, Canarbino and Monti di San Lorenzo, which reached the rest of the network
only past the ring, it bends out so that traffic reaches the three villages (the user's choice,
issue #249): Via Montalbano, Via Canarbino along the ridge and Località Monti San Lorenzo, each
buffered by half its class's width + 12 m, with the pocket between the road and the ring filled,
as a mask is one simple ring. That takes in 0.56 km² of La Spezia and Lerici, 0.46 of them the
hillside inside Via Canarbino's loop. Most of the part lies in Liguria. The user chose R′ over the
rectangle less everything past 1 km of the extent (which played much of La Spezia and left
Bolano's village in a hole) and over R′ bent round the Termo ribbon too, which stays cut.

### `bagnone`

**`bagnone`** ("Bagnone and its valley up to the Sillara–Matto–Marmagna ridge", issue #22), north
of Aulla's and Fivizzano's parts (lat 44.2787–44.3957, lon 9.9612–10.0737): the
rectangle x −13500…−4500, y 13000…26000 (9.0 × 13.0 km: the Torrente Bagnone from the
Magra's side at x −13500 up its valley, with the Redivalle, the Acquetta, the Bagnolecchia and the
Tanagorda; Bagnone, the arcaded borgo above the torrent's bend; the castles of Castiglione del
Terziere, Malgrate, Virgoletta and Treschietto; Vico, Corlaga, Gabbiana, Lusana, Apella, Biglio
and Lusignana; the roads from Villafranca to Bagnone and Treschietto and a stretch of the SS 665;
the Collesino and Colletta passes; and on the Apennine ridge Monte Sillara, the Nuda di Iera,
Monte Matto and Monte Brusà over the passi di Compione, delle Guadine and di Badignana) less
Emilia-Romagna beyond the ridge. Its mask, a ring on 0.1 m, is
the rectangle less Emilia: the regional border as OSM maps it (the `admin_level` 4 ways 783899191,
783873496 and 783883005 in the rectangle, of relations 41977 and 42611),
simplified to 5 m and drawn from (−4500, 22007.1) round the ridge to (−10476, 26000). The ridge's
peaks and passes stand on the border (Monte Brusà's node 279303239 lies 1.9 m beyond it, Passo
delle Guadine's 388404497 0.1 m), so round each of the six `LANDMARKS` on it (Monte Sillara, the
Nuda di Iera, Monte Brusà and the passi di Badignana, delle Guadine and Compione) the edge drops
its vertices within 30 m and bulges 20 m beyond the node, 20 m either side along the border, so
each plays with 20 m round it (the user's choice, as Belfiore's bend in Fivizzano's mask). Its
east edge stays at x −4500, the user's choice over moving it to x −3900 (+7.8 km²): Tavernelle
(101 m east of it), Taponecco (104 m) and Varano (176 m) stood outside it until Comano's part
(#23) joined along it, and Filetto lies 41 m west of x −13500 and waits for Pontremoli's (#24).
Its south edge, y 13000, is a seam, with Aulla's part for x −13500…−5300 and with Fivizzano's for
x −5300…−4500.

### `comano`

**`comano`** ("Comano, the Lagastrello and the Cerreto", issue #23), north of Fivizzano's part and
east of Bagnone's (lat 44.2787–44.3633, lon 10.0737–10.2425): the rectangle
x −4500…9000, y 13000…22400 (13.5 × 9.4 km: the Torrente Taverone's heads and the
Rosaro's above Fivizzano; Comano, Crespiano, Camporaghena, Torsana, Bottignana and Sassalbo, and
Tavernelle, Taponecco and Varano along the seam with Bagnone's part; the SS 665 past Lago Paduli
to Passo del Lagastrello and the SS63 to Passo del Cerreto; and on the Apennine ridge Monte Alto,
Monte La Nuda and Punta Buffanaro over the passi dell'Ospedalaccio and del Giogo and the Foce di
Torsana) less Emilia-Romagna beyond the ridge. Its mask, a ring on
0.1 m, is the rectangle less Emilia: the regional border as OSM maps it (the `admin_level` 4 ways
783873499, 847730657, 783879478, 783879481, 783897858 and 866778403, of relations 41977 and
42611), simplified to 5 m and drawn from Fivizzano's seam vertex (8939.6, 13000)
round the ridge to Bagnone's (−4500, 22007.1), both of which it meets exactly, bent at three
summits and the Cerreto. Each bend is the ring's union with its
shapes, closed (dilated, then eroded, by 3 m, so no gap narrower than 6 m is left between them),
traced on a 0.25 m raster and simplified to 0.5 m, so it only adds ground. Three of the ridge's
landmarks stand on the border (Monte La Nuda's summit node lies 0.7 m beyond it, Monte Alto's
3.6 m and Punta Buffanaro's 2.7 m inside), so each bend's shape is a 20 m disc round the node
(padded by the simplification and half a cell's diagonal): each plays with 20 m round it, and the
edge otherwise follows the border. A disc, not two points 20 m out from the nearest stretch of
border, as Monte Alto and Punta Buffanaro each stand at the apex of a V in the border, where such
a bend turns with one arm and cuts the border's ring beside it (the review of #23). Passo
dell'Ospedalaccio lies 59 m inside and needs none. At Passo del Cerreto the edge bends further,
the user's choice (#23): OSM's border runs along the road there, so the SS63 leaves Toscana at the
pass node, the SP58 from the pass to Crocetta runs into Emilia, and 3 of the pass's 8 buildings
(OSM ways 168420999, 168421280 and 168422214, Regione Emilia-Romagna's) stand past it. The bend's
shapes are the pass's 20 m disc, the SS63 as far as the join of its service ways (445360298 and
445360299), those ways and the SP58 (49790819, 449604676, 1177233804 and 449605888), each
centreline buffered by half its class's width plus 12 m, and the 3 buildings buffered 12 m; the
closing fills the needles of Emilia between them, one of which, between the pass's house and shed,
the outline once walled in their yard (the review of #23): `checkMask` refuses any strip narrower
than 2.6 m between two edges. So those roads drive whole and the pass's buildings all play. Passo
del Lagastrello lies inside Toscana by OSM's border and plays whole. Passo della Scalucchia (4.7
km into Emilia), Monte Casarola (1.4 km) and the Alpe di Succiso (1.1 km) lie out of play, and the
user left the first two out of the `LANDMARKS`. Its west edge, x −4500 for y 13000…22007.1, is the
seam with Bagnone's part, and its south edge, y 13000 for x −4500…8939.6, the seam with
Fivizzano's.

### `pontremoli`

**`pontremoli`** ("the middle Magra: Villafranca, Filattiera, Mulazzo and Pontremoli", issue #24),
west of Bagnone's part and north of Aulla's (lat 44.2688–44.3957, lon 9.8212–9.9612):
the rectangle x −24700…−13500, y 11900…26000 (11.2 × 14.1 km, no mask, a strip of it inside
Aulla's mask: the Magra from Villafranca up past Pontremoli, with the Verde and the Gordana
joining it; Pontremoli's old town under the Castello del Piagnaro, Filattiera, Mulazzo,
Villafranca, Groppoli, Montereggio and Filetto; the A15 della Cisa and the SS62; the
Pontremolese's line with Pontremoli's, Filattiera's and Villafranca-Bagnone's stations; and the
peaks Costa Ali and Monte Burello). Its east edge, x −13500 for y 11900…13000, and its south edge
east of x −22056.2, y 11900, are seams with Aulla's part, and its east edge for y 13000…26000 the
seam with Bagnone's, and its north edge, y 26000 for x −24700…−13500, the seam with the Cisa's;
its west edge, x −24700 for y 13400…26000, is the seam with Zeri's (issue #26), and the same edge
for y 11900…13400 and its south edge west of x −22056.2, facing Liguria's Calice al Cornoviglio,
are outline.

### `coast`

**`coast`** ("The coast: Bocca di Magra, Marinella, Luni and Montemarcello", issue #21), south of
Fosdinovo's and Sarzana's parts (lat 44.0268–44.1069, lon 9.9425–10.0725), part of it Sarzana's
overlap: the rectangle x −15000…−4600, y −15000…−6100 (10.4 × 8.9 km: the Magra's mouth between
its jetties and Bocca di Magra, Fiumaretta and Marinella di Sarzana and Luni Mare on the beaches,
Luni's Roman city, the Luni plain and its canals, the Torrente Parmignola on the regional border,
Ameglia and the Montemarcello headland to Punta Bianca, and Castelnuovo Magra, Ortonovo and Fontia
on the hills behind, with the Genova–Pisa line and the A12 through the plain), less what lies
outside its mask. Its mask, a ring on 0.1 m (the user's choice, #21), is the rectangle's part
within 1 km of the extent's comuni in it (Sarzana, Ameglia, Luni, Castelnuovo Magra, Arcola and
Fosdinovo, as their OSM `admin_level` 8 relations draw them), the sea, and Sarzana's overlap whole
(x −15000…−11500, y −8500…−6100). The sea is what OSM's `natural=coastline` leaves on its right,
kept west of the line from the Parmignola's mouth, (−8888.8, −13014.4), where Regione Toscana's
`admin_level` 4 way 784022736 ends on the coast, perpendicular to the coast to (−10314.5, −15000):
OSM draws no maritime border, and the perpendicular splits the sea by the nearer coast. The whole
ring is simplified to 5 m, and bent out once round the drivable loops the footprint critic found
within 150 m of the edge (the roads that leave the play area and come back): the mask united with
each road's centreline outside it, buffered by half its class width plus 12 m, as Via San
Venerio's and the Cerreto's bends, then simplified to 5 m again. Two thin rectangles hold the
bends over the rectangle's sides, x −15300…−15000 by y −11700…−10800 (the SP28 at Zanego and three
tracks) and x −4600…−4500 by y −9300…−9100 (Via Nuova di Fontia), so the mask reaches x −15122 and
x −4530. The user chose it over the comune border (which cuts Carrara along the Parmignola, the
regional border, dropping Avenza whole) and over the critic's repeated rounds of bends, which ran
many rounds and took thousands of Marina di Carrara's buildings into its street grid: one round
only. The 1 km line still cuts Marina di Carrara's grid ([The coast's part keeps eight limits that no rule for every feature alike clears](limits-accepted.md#the-coasts-part-keeps-eight-limits-that-no-rule-for-every-feature-alike-clears)). Most of it is Liguria's DTM and sea. It joins Sarzana's
part along y −8500 for x −15000…−11500 and x −11500 for y −8500…−6100, and Fosdinovo's along y
−6100 for x −11500…−4600; its other edges are outline: x −15000 south of y −8500 (Lerici's cut and
the sea off it), x −4600 and the 1 km line (Carrara's cut), and the sea's y −15000 and the
Parmignola's line.

### `cisa`

**`cisa`** ("The Cisa, Brattello and Cirone passes: the upper Pontremolese and the source of the
Magra", issue #25), north of Pontremoli's and Bagnone's parts (lat 44.3957–44.4767,
lon 9.7699–10.0175): the rectangle x −28800…−9000, y 26000…35000 (19.8 × 9.0 km: the
Passo della Cisa, 1,041 m, and the Santuario della Madonna della Guardia; the SS62's hairpins down
by Montelungo Terme and Gravagna San Rocco, the Passo del Righetto, 972 m; the Valdantena, the
upper Magra, with Cavezzana d'Antena, Groppodalosio, Previdè and the Passo di Cirone, 1,266 m; the
Verde valley with the Passo del Brattello, 950 m, Guinadi, Grondola, Cervara and Bratto; Monte
Marmagna, 1,852 m, Monte Orsaro, 1,830 m, and Monte Molinatico, 1,550 m; Lago Verde and Lago di
Screvarezza; the A15 della Cisa through its Valico della Cisa, Cucchero, Polina, Montelungo and
Punta Monte tunnels and its viaducts; and the Pontremolese climbing to the Borgallo tunnel by
Grondola) less Emilia-Romagna beyond the ridge (Borgo Val di Taro, Corniglio and
Berceto), terrain only. Its mask, a ring on 0.1 m, is the rectangle less Emilia:
the regional border as OSM maps it (the `admin_level` 4 ways 783873487, 783892645, 783892643,
783892646 and 783899191), simplified to 5 m and drawn from Bagnone's seam
vertex (−10476, 26000) round to x −28800, which it meets at y 28133.5, unioned with
three kinds of bend (the user's choices on issue #25), the union closed (dilated, then eroded, by
3 m, mitred), clipped to the rectangle and simplified to 0.5 m, so it only adds ground:
- round each landmark on the border (the Passo della Cisa, the Santuario, Monte Orsaro, the
  Passo di Cirone and Monte Marmagna, each a few metres either side of it) a 20.6 m disc round its
  node, so it plays with 20 m round it, as Bagnone's and Comano's;
- at the Passo della Cisa, where the pass's houses stand in Emilia (Berceto), the Cerreto's bend
  (Comano's part): the pass's two clusters and the Santuario with its neighbour (11 buildings,
  each buffered 12 m), its steps and their landing (half their class's width + 12 m) and the SS62
  from the pass to its last house (3.5 + 12 m), so the pass plays as a place to stop;
- one round of bends round the drivable loops the footprint critic
  ([Footprint](../standards/map.md#new-map-part-or-biome)) found leaving across the border and coming
  back within 150 m of it, all farm tracks: each loop's stretch beyond the simplified border,
  buffered by half its class's width + 12 m, and the pocket between it and the border filled, so
  the tracks drive whole, as the coast's ([Adding a part](adding-a-part.md)). The loops these bends
  cross and the longer ones (the SP39's past Brattello, the SP108's at Cirone and longer tracks)
  stay cut, known limits at the edge.

Its south edge, y 26000, is a seam with
Pontremoli's part for x −24700…−13500, with Bagnone's for x −13500…−10476 and with Zeri's for x
−28800…−24700, and its west edge, x −28800 for y 26000…28133.5, a seam with Zeri's too. No sheet
of the CTR 1:2000 of 2019 maps it.

### `zeri`

**`zeri`** ("Zeri, the Gordana and Teglia valleys, the Rossano plateau and the Passo dei Due
Santi", issue #26), west of Pontremoli's part and south-west of the Cisa's: the rectangle x
−36300…−24700, y 13400…28200 (11.6 × 14.8 km) and a thin one, x −26000…−25800, y 13300…13400,
which holds one bend below y 13400 (track 77388187), as the coast's thin rectangles do. The comune
of Zeri, whole, with its valleys, the Gordana and the Teglia, and the Rossano plateau, with
Coloretta, Adelano, Bergugliara, Noce, Chiesa di Rossano, Paretola, Castoglio and Bosco di
Rossano; the Passo dei Due Santi, 1,392 m, with the Zum Zeri ski area on Monte Fabei, 1,590 m, and
Lago degli Aracci; Monte Gottero, 1,639 m, on the ridge; and the SP5 over the Passo del Rastrello.
Its mask, a ring on 0.1 m, is the rectangles ∩ the comuni of Zeri, Pontremoli and Mulazzo, as
OSM's `admin_level` 8 relations 43014, 43060 and 43005 draw them, buffered 1 km, on this side of
the regional border (the `admin_level` 4 ways 27975327, 27975140, 783873488, 783873487 and
783892645, Liguria–Emilia-Romagna and Toscana–Emilia-Romagna), simplified to 5 m. The rectangle's
corner x −28800…−24700, y 26000…28200 is the Cisa's mask's, so Zeri's leaves it to the Cisa's. The
ring is unioned with three kinds of bend (the user's choices on issue #26), the union closed
(dilated, then eroded, by 3 m, mitred), clipped to the rectangles and simplified to 0.5 m, so it
only adds ground:
- round each landmark on or beyond the border (Monte Gottero, Fabei, the Foce dei Tre Confini and
  the Passo dei Due Santi) a 20.6 m disc round its node, so it plays with 20 m round it, as
  Bagnone's, Comano's and the Cisa's; Monte Colombo, well inside, takes none;
- the Cerreto's bend where buildings stand in Emilia-Romagna beyond the border: at the Passo dei
  Due Santi the chapel 179875038 and the building 1574261767, each + 12 m, and the track from the
  pass to the last of them (half its class's width + 12 m); and round the Zum Zeri ski area, whose
  piste 49049392 runs beyond the border: the OSM ski area (`landuse=winter_sports` 334551085) and
  every piste and lift line + 12 m, so every piste and lift plays whole;
- one round of bends round the drivable loops that leave across the border and come back within
  150 m, found by the footprint critic, as the coast's ([Adding a
  part](adding-a-part.md)): the tracks north of the pass, Il Pirolo's road, tracks
  364110305 and 364114526, and track 77388187 below y 13400.

Its seams are x −24700 for y 13400…26000 with Pontremoli's part, and y 26000 for x −28800…−24700
and x −28800 for y 26000…28133.5 with the Cisa's: the border crosses x −28800 at the Cisa's
vertex, so no gap or slit lies between the masks. The rest of its edge is outline. No sheet of the
CTR 1:2000 of 2019 maps it. The drivable loops one round of bends leaves are known limits of the
mask ([Zeri's edges cut loops of tracks and roads past the mask](limits-edges-villages.md#zeris-edges-cut-loops-of-tracks-and-roads-past-the-mask)).
