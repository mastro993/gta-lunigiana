# Features: buildings

## Buildings

The surveys' wherever they map the ground, OSM's elsewhere (an OSM building is dropped when its
centroid lies in any survey's mapped area, or where it shares half the smaller one's area with a
surveyed building, below), each building once. OSM's castles and forts (`historic=castle` or `fort`,
`building=castle` or `fortress`, `fortified` in `building-features.ts`) stay wherever a survey maps
the ground, dropped only where a surveyed building takes half of one (the user's choice, issue #20):
a survey may keep one among its monuments rather than its buildings, as the NC5 keeps the Fortezza
di Sarzanello (OSM 89665866, `historic=castle`), which its mapped area dropped, so the map had no
fortress there. On the part's first build the rule brought in Sarzanello, Bibola's ruin, three of
Sarzana's wall pieces and Aulla's Fortezza della Brunella, of whose ring 6% had been built before;
the Firmafede, Arcola's castle and the others the surveys map stay theirs. An OSM outline tagged
`building=no` (it says the outline is none) or `building=roof` (a canopy open at ground level, which
the surveys leave out too) is no building (`isBuilding` in `features.ts`, as `bridge=no` is no
bridge), and an area tagged with one keeps its kind: Lunigiana's extracts hold 2 of the one and 15
of the other, and the map drew 4 as closed 6 m blocks, among them the restaurant compound by
Canepari (way 1496142522, `amenity=restaurant`), 2,060 m² over its house, garden, sheds and drive,
whose house's top it buried by 1.3 m; Cesena loses its 2 roofs (124108196, 185186329).

### One record and the sources' priority

- **One record**: each adapter reads its source into `Survey` (`ctr.ts`): its buildings
  (`SurveyBuilding`: id, what the source says it is
  ([Building types](building-types.md)), the surveyed eave
  elevation or height where there is one, the outer ring and its holes), its road
  surfaces (`RoadArea`: rings, asphalt or dirt, a street name) and the outer rings of the area
  it maps. The build reads that record alone (`readSurveys` in `surveys.ts`), so a new source is
  an adapter, not a change through the pipeline.
- **The priority**: `readSurveys` merges the surveys in the order of their precision and age, the
  CTR 1:2000 of 2019, then the DBT 1:2000 (2010), then the CTR 1:2000 of 2009, then Liguria's NC5
  1:5000 (2018), then the CTR 1:10 000 of 2010 (`bySourcePriority`), and OSM stands where none maps
  the ground; Tuscany's surveys stop at its border and the NC5 at Liguria's. A source's
  building or road surface is kept where no source before it maps the ground, by the centroid of
  its outline or outer ring, and a building only where it also shares less than half the
  smaller one's area with every building an earlier source keeps (`apartFrom` in `overlap.ts`,
  for OSM's buildings too); every source's mapped area is kept: the newer, finer survey wins
  wherever two overlap, and a building is kept whole or left out, never cut at another survey's
  edge. The overlap is counted on a 0.25 m raster from (0, 0) (`fillPolygon`), holes excluded:
  the mapped areas alone kept an earlier source's building outside its own area twice, each copy
  at its own height, as along the 2019 CTR's edge, where OSM drew a building over a CTR unit
  beside the `AZR`, or at the Liguria border, where a 2019 house kept its NC5 copy (main's map
  held 46 such pairs, 42 of them an OSM building over a 2019 unit and 4 a 2019 unit and a DBT
  one, and Fosdinovo's part brought 28 more). A centroid test would miss a later building over
  smaller kept ones (OSM's 700763305, 646 m², over 10 CTR units) and drop a ring wrapped round a
  house's
  corner it shares no ground with (the 2009 ruin −846894537277171, which stays). Two buildings of
  one source may still stand on each other, as the 2019 CTR's volumetric units do. The platforms
  alone go by the 2019 sheets' mapped area: theirs is the only rail the build reads
  (`ctr-rail.ts`), so OSM's platforms stand wherever those sheets do not map. The 2009 sheets draw
  lucido's Carrara side, where OSM drew it before (OSM's church 700633221 at (−442, −4844) gives
  way to a 2009 unit beside it). Most of the map's buildings are the 2019 CTR's and the NC5's,
  OSM's standing only where no survey maps.

### Ids

- **The ids**: a survey's building has a negative id, so it never meets an OSM id, unique over
  every source and section (`survey-ids.ts`): −(local + 2³² × slot). The slot is the source
  (`SOURCES`: the 2019 CTR 1, the DBT 2, the 2009 CTR 3, the 1:10 000 4, the NC5 5) × 2¹⁶ plus
  its section's code, fixed by the section's name alone, so adding a part never renumbers a
  building another part holds: a 1:2000 sheet's section, 23D, is 23 × 26 + 3 (`sheet2k`), a
  1:10 000 section, 249020, 249 × 16 + 2 − 1 (`section10k`), an NC5 1:5000 element, 248082,
  its section's code × 4 + 2 − 1 (`element5k`), and a DBT comune's ISTAT number, 045014,
  45 × 512 + 14 (`comune`, provinces under 128). Sheets 23D11, 22D11 and 24C11, whose ids would collide without
  the section, differ. The local number, under 2³¹, numbers the record within its sheet or
  section: on a 1:2000 sheet, its number × 10⁵ plus the layer's base (`AED` and `AE_a` 0, `AGE`
  and `ML_l` 5 × 10⁴) plus the record's index; in a 1:10 000 section, the layer's base (`AE_a` 0,
  `ML_l` 5 × 10⁶) plus the record's index; in the DBT, RT's own serial (the last 8 digits of
  `un_vol_id`, or of `suolo_id` for an artefact, from 10⁹), not the record's place in the file,
  which moves with the box a part cuts the comune's layers to; in the NC5, the serial of the
  feature's `classref` (a minor building's from 10⁹, a structure's from 2 × 10⁹). A record's further
  polygons step by 10⁷ (10⁸ in the DBT). The largest slot, 2²¹ − 1, keeps every id a safe integer
  (2²¹ × 2³² = 2⁵³). So 23D11's `AED` record 0 is −(11 × 10⁵ + 2³² × 66,137) =
  −284,056,253,155,552.
- **The looks kept**: the low 32 bits of a survey's id are its local number (`id | 0` is
  −local), which for the 2019 sheets is the whole id their buildings had before the sources and
  sections were added. Every look the renderer draws from the id ([its roof, colours and
  windows](../architecture/render-buildings.md)) reads those bits alone (`hash01` truncates a seed to
  int32), so the 2019 buildings kept theirs, where an offset of 10⁸ would have changed most.

### What each source holds, and heights

- The 2019 CTR's buildings are the `AED` volumetric units plus garages and ruins from `AGE`; the
  old schema's, its `AE_a` units plus the ruins `ML_l` draws as closed lines (code 0205; an open
  one, a wall stub, makes no footprint; a ring sharing half its area with a unit of its sheet,
  the unit's outline again, none), with no garages. Each unit is one building: a terrace
  of houses becomes one building per house, each with its own height and roof. Not buildings here:
  overhangs, canopies, tents, porticoes, loggias and semi-basements.
- The DBT's buildings are its units standing on the ground (`un_vol_por` 01; not those over
  porticoes 03, underpasses 04 or covered passages 09, open at ground level, nor the
  semi-basements 08, under it); loggias and pressurised tents are no buildings. The greenhouses,
  silos and transformer cabins of `020201_mn_ind`, which no unit holds, are buildings too, as are
  those of the NC5's `L6872`.
- Height: the surveyed eave elevation (the 2019 CTR's `Qt_grmax`, the old schema's `Quota_gr`, the
  DBT's `un_vol_qe`, an artefact's top `mn_ind_qe`) minus the lowest ground under the footprint
  (see `z0` below), when that comes to 1.5–45 m. Otherwise the DBT's own height of the unit over
  its foot (`un_vol_av`) where that is 1.5–45 m, else, for a generic home in Liguria, its census
  section's floors ([The census](building-types.md#the-census)), else its type's typical height
  (`TYPICAL` in `building-types.ts`), as for the 2019 CTR's garages and ruins, the old schema's ruins and
  the NC5's structures (3 m a greenhouse, 8 m a silo, 4 m a transformer cabin), which carry no
  elevations. The surveys' ground elevations are not used: the 2019 CTR's
  disagrees with the LiDAR on a quarter of the units, and the LiDAR decides where the walls start.
- A surveyed building inside an OSM footprint takes that building's name, its storeys where they
  are tagged and what its tags say it is (the bell tower of San Prospero is an OSM tower), but a
  named use a surveyed unit inside the same footprint claims itself: where the CTR maps the church,
  the other units in an OSM church outline are the houses around it (Tenerano, Vinca, Viano).
- OSM buildings (outside the surveys' areas and off their buildings: 448 of lucido alone's
  6,388, mountain huts and quarry sheds among them; no `building=no` or `building=roof`): height
  is the `height` tag clamped to 2.5–22 m (a tag of 0 is none), else 3 m for each of
  `building:levels`, else, for a generic home in Liguria or Cesena, its census section's floors
  ([The census](building-types.md#the-census)), else the type's typical height.

### Stone cores

- The **stone cores** (`STONE_CORES` in `stone-cores.ts`; discs traced on the 2010 orthophoto: the
  dense blocks around the church or castle) say which homes are old where no dated footprint does
  ([Building types](building-types.md)). The cores are Monzone
  Alto, Aiola, the Castellaccio, Gragnola's borgo by the Lucido and the Castello dell'Aquila, Equi
  Terme's old village under the church, Viano, Pieve di Viano, Campiglione, Vezzanello, Colognola,
  Terma, Isolano, La Rocca di Monzone, Monte dei Bianchi, Mezzana, Fazzano, La Giunca-Mozzano,
  Folegnano, the borgo west of Pian del Molino, Cortila, La Traggiara, Codiponte's borgo south of
  the Aulella, Casciana, Vinca's borgo around Sant'Andrea and its upper street, Tenerano's ring,
  Ugliancaldo's castle ring and its borgo down the ridge to Sant'Andrea, and Argigliano's borgo
  below Santa Maria.

#### Fivizzano's cores

Fivizzano's 18, each traced as an outline on the 2010 orthophoto's crops
  (checked on 2023's) with the built buildings over it and each disc the smallest, to 5 m, that
  holds the outline's buildings: Fivizzano's walled town in four discs (OSM maps no city walls:
  they are traced), Verrucola's fortress with the church below it and its borgo, Casola's borgo
  round Santa Felicita in two, Soliera's castle borgo and its borgo along Via del Convento,
  Gassano's and Moncigoli's borghi round their churches, Mommio's in three, Pugliano's round its
  two churches and Pieve San Lorenzo's by the station and round the pieve. Mommio's third disc,
  its eastern lane's row, is untraced, and Pieve San Lorenzo's two are grown past their outlines
  (55 and 65 m to 70 and 75 m), so that each borgo carries its hamlet's one age ([Which homes are old](#which-homes-are-old)).

#### Fosdinovo's cores

Fosdinovo's 29, traced as Fivizzano's (Castelpoggio's on the 2023 orthophoto and checked on
  2009's, as the 2010 flight has no image there): Fosdinovo's borgo in five discs, from Piazza
  Cairoli up to the Castello Malaspina on its crag and the houses at its gate (OSM's castle,
  relation 16127043, is 13 CTR house units and 3 towers there),
  Ponzanello's in three (its castle, a ruined ring in the woods with no building, gets none),
  Tendola's in three, Marciaso's ring on its knoll, Pulica's in two, Bardine's old houses north of
  its node (its outline's 45 m grown to 65 m to carry the hamlet, 11 newer houses along the road
  with it), Bardine di San Terenzo's borgo on both sides of Via Verdi, San Terenzo Monti's in
  four, Ceserano's in five (the western borgo round San Bartolommeo, the old houses above the road
  and the eastern borgo's three), Gignago's along Via Gignago and Castelpoggio's in three.

#### Aulla's cores

Aulla's
  37, traced as Fivizzano's (on the 2010 flight's crops, checked on 2023's): Aulla's borgo inside
  Via Nazionale's bend, the blocks on Via Apua and the houses above the Aulella in three (the
  regular radial blocks of the rebuilt town between Via Don Minzoni and Via Pisacane, the
  courtyard school by San Caprasio and the buildings that replaced older ones by 2023 are new,
  and two houses on Via Mastro Andrea, in a terrace block the school outvotes, get no
  disc), Podenzana's castle, the houses at its gate and its old hamlet in four, Tresana's castle
  ruins and borgo in two, Villa di Tresana's castle and borgo in three, Lusuolo's castle and borgo
  in four, Terrarossa's church, blocks and castle in seven, Licciana Nardi's borgo and castle in
  seven, Monti's castle and borgo in four and Bastia's castle and borgo in three.

#### Sarzana's cores

Sarzana's 39
  (issue #20), each core an outline traced on the built buildings (Regione Liguria's NC5 in
  Liguria) with OSM's city walls, gates and castles over them, each disc the smallest, to 5 m,
  that holds its slice of the outline's buildings (cut along the outline's long axis), but where
  grown: the 2010 flight reaches Santo Stefano, Caprigliola, Albiano and Bibola; Sarzana, Ponzano
  Superiore, Falcinello, Trebiano and Bolano only the 1978 one (`rt_ofc.10k78`, CC BY), which
  shows the old fabric but is misregistered on the hills, so the line is the buildings'; and no
  Regione Toscana photo reaches Vezzano or Arcola, traced on the NC5's footprints and OSM alone
  (Regione Liguria's copies of AGEA's photos name no licence and were not used). Sarzana's walled town in ten
  discs, from Porta Parma to Porta Romana and the Fortezza Firmafede, inside the streets named
  after its bastions and the squares on its walls and moats; Santo Stefano di Magra's borgo in
  three; Ponzano Superiore's ring in two and Falcinello's borgo in three, each grown till it
  carries its hamlet's age (71 of Ponzano's 135 buildings, 73 of Falcinello's 136); Vezzano
  Inferiore's in three and Vezzano Superiore's in two; Arcola's castle, Torre Pentagonale and
  borgo in six; Trebiano's in two; Caprigliola's within its walls in three; Albiano Magra's old
  village round San Martino, 500 m north-east of its OSM node on the plain, in two; Bolano's in
  two; and Bibola's ring borgo round the castle's ruins. Ponte di Arcola and Romito Magra,
  20th-century towns on the plain, take none. And one disc on each fortress OSM maps where a
  survey keeps none among its buildings, built from OSM since issue #20 (castles and forts, at the top of this section), on its centroid
  as Castello dell'Aquila's: the Fortezza di Sarzanello's (40 m) and the Fortezza della Brunella's
  at Aulla (35 m).

#### Bagnone's cores

Bagnone's 11 (issue #22), traced as Fivizzano's (on the 2010 flight's crops,
  checked on 2023's, each disc the smallest, to 5 m, holding its slice of the outline's
  buildings): Bagnone's arcaded borgo above the Torrente Bagnone's bend in one disc (95 m, 75 of
  its 145 buildings in the outline, the whole cluster stone), Castiglione del Terziere's old
  village round its castle (its outline's 60 m grown to 75 m to carry the hamlet, 37 of its 72
  buildings), Malgrate's borgo and castle, Virgoletta's ridge borgo in three discs (its 210
  buildings, over 200, keep the core split), Treschietto's borgo and its hamlet of Castello in one
  each, Vico's old houses (its outline's 55 m grown to 75 m, 57 of its 110 buildings) and
  Corlaga's lower houses and its row up the lane to the church: 602 buildings turn stone, all
  inside those villages (the commit that traced the discs said 506). The ruin of Treschietto's
  castle, 370 m west of its borgo, has no house near it, and gets no disc.

#### Comano's cores

Comano's 9 (issue #23),
  traced as Bagnone's on the 2023 orthophoto alone, the only one of Regione Toscana's 1:2000
  flights that reaches the part, and checked on the 1978 one (`rt_ofc.10k78`, CC BY), which shows
  which fabric is old: Comano's San Giorgio and the row west of it on the road (its outline's 17
  buildings in a 35 m disc, grown to 160 m so that the borgo carries its hamlet: 98 of the
  hamlet's 189 buildings stand in it, and its newer houses along the road turn stone with them),
  Crespiano's borgo round Santa Maria Assunta in the Taverone's bend, Camporaghena's whole village
  on its slope and Torsana's in one disc each, and Sassalbo's dense borgo in
  five discs, a cluster that keeps its core split.

#### The coast's cores

The coast's 16 (issue #21), each core an outline traced on the NC5's footprints with OSM's
  walls, churches and castles over them, in Castelnuovo Magra on the 2010 flight
  (`rt_ofc.2k10`, CC BY), in Fontia on 2009's (`rt_ofc.2k09`) with 1978's (`rt_ofc.10k78`), in
  Ortonovo and Nicola on 1978's, in Ameglia on 1954's (`rt_ofc.10k54`, IGM-RT, CC BY), whose
  flight shows the ring of the castle hill, and in Montemarcello on the footprints alone,
  since that flight stops 50 m north of its lanes; Regione Liguria's copies of AGEA's photos name no
  licence and were not used. Each disc is the smallest, to 5 m, holding its slice of the
  outline's buildings cut along its long axis (a disc is tested on a building's centroid):
  Montemarcello's grid of lanes in two discs (97 buildings in the outline), Ameglia's ring
  borgo and the terrace row up to the road's bend in three (77), Castelnuovo Magra's long
  borgo between its ring roads in four (82), Ortonovo's ring in two (43), Nicola's ellipse in
  three (29) and Fontia's in two (61), but where an outline's slices would not carry their
  block: the pipeline gives one age to each group of up to 200 buildings within 25 m of each
  other, and each terrace block within 6 m takes its majority, so Ameglia's ring (86 stone
  houses against the 101 newer ones its lanes join it to) and Ortonovo's (44 against 49)
  came out new whole (simulated over the built map's buildings). Ameglia's west disc grew
  from 55 to 75 m and Ortonovo's ring from 45 to 60 m, the least that flips each block.

#### Pontremoli's cores

Pontremoli's 41 (issue #24), traced as Fivizzano's (on the 2010
  flight's crops at 4-6 px a metre, checked on 2023's): the old town in six discs between the
  Magra and the Verde, along Via Garibaldi, Via del Piagnaro, the Duomo and Piazza della
  Repubblica down to Via Cavour, the Castello del Piagnaro's courtyard buildings and the
  statue-stele museum in a seventh, and the east bank's terrace chain from the Magra's bridge to
  the station in nine; Villafranca's borgo along Via Borgo and the SS62 in four, each disc grown
  25 m past its outline's so that the 169-building hamlet it stands in is old (the outline
  holds 64 of the cluster's 169 buildings and the discs 95, over half); Filattiera's hill borgo,
  200 m east of its OSM node, in four; Mulazzo's ridge borgo and the lane down Via Costigliolo in
  nine; Montereggio's street in four; and Filetto's round Piazza Immacolata in three, whose east
  side lies past the x -13500 seam, in Bagnone's part. Of the issue's Castevoli and Groppoli,
  Borgo's disc stands for the one and none for the other. Castevoli's OSM node stands in closed
  woods, 300 m from the nearest house, so its old core is the castle borgo at Borgo (the castello
  di Borgo, OSM node 1466763310, 15 m from Borgo's place node 1003621996): one 35 m disc holds 24
  of the outline's 25 buildings and turns the cluster's 33 old. Groppoli's old nucleus, two
  terrace rows and the blocks round their courtyard (8 houses), gets none: the smallest disc that
  holds it alone, 30 m, turns none old, as the 64-building roadside cluster it stands in takes
  its new majority, and it takes 80 m of disc to turn the cluster old, 59 newer houses with
  it.

#### The Cisa's cores

The Cisa's 21 (issue #25), traced as Pontremoli's (an outline on the 2010 orthophoto's crops
  at 2–4 px a metre with the built buildings over it, each disc the smallest, to 5 m, holding its
  slice of the outline's generic buildings, cut along the outline's long axis to at most 80 m a
  disc; the buildings are the CTR 1:10 000's of 2010 and OSM's; none of the seven clusters reaches
  200 buildings, so the hamlet rule below applies to each): Montelungo Terme's old core between
  the SS62's hairpins in one disc (the cluster's 21 buildings, 19 held, turn old);
  Groppodalosio's upper block in two discs (40 buildings, 23 held) and its lower row in two (15
  buildings, 8 held, a one-building margin over the majority); Cavezzana d'Antena's nucleus in one
  (6 of 6); Guinadi San Rocco's in four (a cluster of 83: the three discs on its traced outline
  hold 39, 3 short of the 42 the majority needs, and the disc on the interlocked block west of the
  stream, 5 buildings, makes it 44; a disc on the newer west-end scatter, 12 houses, was dropped,
  as Pontremoli's part refused such growth at Groppoli); Grondola's in four (59 buildings, 47
  held); Cervara's in four (145, 110 held); and Bratto's in three (clusters of 40, 25 held, 3 and
  2). OSM's place nodes name Montelungo Terme and Guinadi San Rocco for the issue's Montelungo and
  Guinadi, and Montelungo inferiore, Gravagna and Vallingasco's scattered hamlets get no disc:
  their houses lie over meadows with no dense block of blank-walled stone.

#### Zeri's cores

Zeri's 28 (issue #26), in 17 nuclei,
  traced as the Cisa's (an outline on a crop of the 2010 orthophoto at 0.4–0.5 m a pixel, checked
  on the 2023 one, with the built buildings over it, each disc the smallest, to 5 m, holding its
  slice of the outline's generic buildings, cut along the outline's long axis to at most 80 m a
  disc, its centre to 1 m). The hamlet rule below gives each cluster of up to 200 buildings 25 m
  apart its majority's age, so a nucleus is traced over the hamlet's whole old fabric and grown
  where it must hold more than half of its cluster; a cluster over 200 turns old by its 6 m
  terrace blocks. Zeri's village in three discs (241 buildings, over 200: 120 held, 50 %, and the
  terrace blocks turn 129 old); Coloretta's in two (182 buildings, 93 held: 2 over the 91
  needed); Adelano's in two, the west row grown to 25 m (28 buildings, 14 held, a tie, 18 with
  the grown disc); Bergugliara's in two (65, 41); Noce's in two (85, 47, and a cluster of 28 of
  its own, 26); Castello's borgo (78, 52); Chiesa di Rossano's in two, the ribbon grown (40, 31);
  Paretola's (57, 48); Valle's (75, 72) and the hamlet 340 m south-west of its node (52, 48);
  Bosco di Rossano's in four (184, 156); Castoglio's (89, 68); Piagna's (88, 67); Montelama's in
  two (53, 49); Tosi's (25, 23); Orneto's (35, 27); and Case Biagi's, grown to 45 m (29 buildings,
  28 held, from 13 held by the traced nucleus alone: 15 are needed). No disc: San Lorenzo (a
  nucleus of 7 beside the cemetery's cluster of 13), La Dolce (10 in a cluster of 28), Frandalini
  (26), Calzavitello (15 and 13), Case Bornia (18 and 13), Casa da Madalena (20), the scatter
  north of Zeri at (−29866, 21924) (82 buildings, none dense) and Villaggio degli Aracci's and del
  Rastrello's chalets, which are newer; Patigno is the cluster of Zeri's capoluogo. A
  second reader, blind, traced a draw of three discs afresh (Orneto's, Valle's and Case Biagi's)
  and agreed within 5 m of centre and radius, but for Case Biagi's, where the traced nucleus alone
  (13 of the cluster of 29) leaves the hamlet new and the disc turns it old from 40 m.
  `map.map-test.ts` checks that no modern home stands 5 m or more inside a disc's rim but those a
  dated footprint shows came after 1954. The newer houses along the main roads (Molina di Equi,
  Pian del Molino, the SR445 in Gragnola) stand in none.

### Which homes are old

- Where no dated footprint says, a home is **old** in a core or in a mostly old census section
  ([The census](building-types.md#the-census)), and the buildings within 25 m of each other form a hamlet (`building-age.ts`; churches, towers, stations, ruins and plants count neither way): one of up
  to 200 buildings mostly in such places is old whole, so it never splits at a core radius. Bigger
  clusters (Gragnola, Codiponte, Mezzana, Equi Terme) keep the split, but each terrace block
  (buildings within 6 m) mostly in such places is old whole.
