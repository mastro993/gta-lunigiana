// The historic stone cores' discs (step 6.1 of the map-part skill,
// .claude/skills/map-part/SKILL.md), whose homes `oldBuildings` (building-age.ts) makes old: hand-traced
// on Regione Toscana's orthophotos with the built buildings over them (`pnpm ortho`), and in
// Liguria, where no recent Regione Toscana flight reaches, on the built buildings (Regione
// Liguria's NC5) with OSM's walls, gates and castles (Sarzana's part, issue #20).

/**
 * Historic stone cores (x, y, r), traced on the 2010 orthophoto (dense irregular blocks around the
 * church or castle), or in Liguria on the NC5's footprints and OSM's walls; newer houses along the
 * main roads are plaster.
 */
export const STONE_CORES: ReadonlyArray<readonly [number, number, number]> = [
  [-20, -300, 170], // Monzone Alto
  [720, 170, 220], // Aiola, with its eastern houses
  [420, -260, 120], // Castellaccio
  [-1730, 3350, 95], // Gragnola, the borgo by the Lucido
  [-1309, 3278, 40], // Castello dell'Aquila, Gragnola (one OSM footprint, centred on its vertex mean)
  [1797, 665, 80], // Equi Terme, the old village under the church
  [-2300, 55, 80], // Viano
  [-2025, 855, 50], // Pieve di Viano
  [-2205, 1540, 70], // Campiglione
  [-2540, 1370, 90], // Vezzanello
  [-1725, 1135, 60], // Colognola
  [-1550, 645, 80], // Terma
  [-1030, 490, 70], // Isolano
  [-1050, 1135, 40], // La Rocca di Monzone
  [65, 1140, 75], // Monte dei Bianchi
  [705, 1215, 65], // Mezzana
  [415, 2025, 60], // Fazzano
  [-245, 2035, 70], // La Giunca-Mozzano
  [-790, 2355, 85], // Folegnano
  [-1462, 1955, 50], // the borgo west of Pian del Molino
  [-1860, 2540, 65], // Cortila
  [-2270, 2790, 50], // La Traggiara
  [1605, 3195, 100], // Codiponte, the borgo south of the Aulella
  [1735, 3180, 55], // Codiponte, the eastern houses
  [2050, 2300, 120], // Casciana
  [2275, -2630, 115], // Vinca, the borgo around Sant'Andrea
  [2165, -2565, 48], // Vinca, the old houses along the upper street west of the core
  [-2212, -865, 65], // Tenerano, the ring borgo
  [4130, 1445, 55], // Ugliancaldo, the castle ring
  [4205, 1405, 60], // Ugliancaldo, the borgo along the ridge
  [4270, 1320, 65], // Ugliancaldo, the borgo down to Sant'Andrea
  [4805, 3225, 65], // Argigliano, the borgo below Santa Maria
  // Fivizzano's part (#17): each core traced as an outline on rt_ofc.2k10 crops (checked on
  // rt_ofc.5k23.32bit, CC BY 4.0) with the built buildings over them, each disc the smallest, to
  // 5 m, holding the outline's buildings, but where a comment says it was grown so the borgo
  // carries its hamlet's one style (HAMLET). OSM maps no city walls: Fivizzano's are traced.
  [-630, 8340, 95], // Fivizzano, the walls' south-west round Piazza Garibaldi
  [-565, 8450, 105], // Fivizzano, the walled centre round Piazza Medicea
  [-520, 8575, 60], // Fivizzano, the walls' north, Via Pognana up to the gate
  [-450, 8505, 60], // Fivizzano, the walls' east, the Via Roma row
  [485, 8990, 45], // Verrucola, the fortress and the church below it
  [565, 8995, 50], // Verrucola, the borgo east to the road's bend
  [3610, 4200, 50], // Casola, the borgo round Santa Felicita
  [3670, 4200, 35], // Casola, the borgo's eastern houses
  [-5025, 4830, 70], // Soliera, the castle borgo on Via Soleria di Castello
  [-4905, 5060, 75], // Soliera, the borgo along Via del Convento
  [-3055, 4700, 85], // Gassano, the borgo round its church
  [-3305, 6600, 95], // Moncigoli, the borgo round its church
  [5055, 9840, 40], // Mommio, the borgo at the village node
  [5015, 9965, 40], // Mommio, the houses round the church
  [5095, 9910, 40], // Mommio, the eastern lane's row: untraced, so the borgo carries its 104 (63 stone)
  [5285, 4970, 95], // Pugliano, the borgo round its two churches
  [5330, 3585, 70], // Pieve San Lorenzo by the station: its outline's 55 m grown to carry the hamlet
  [5405, 3425, 75], // Pieve San Lorenzo round the pieve: its outline's 65 m grown to carry the hamlet
  // Fosdinovo's part (#18), traced as Fivizzano's: an outline on rt_ofc.2k10 crops (checked on
  // rt_ofc.5k23.32bit, CC BY 4.0) with the built buildings over them, each disc the smallest, to
  // 5 m, holding the outline's buildings, but where a comment says it was grown. Castelpoggio is
  // traced on 5k23 and checked on rt_ofc.2k09: the 2010 flight has no image there. Ponzanello's castle is a ruined ring
  // in the woods with no building, so no disc reaches it.
  [-9000, -3135, 50], // Fosdinovo, the borgo's west end round Piazza Cairoli
  [-8915, -3125, 55], // Fosdinovo, Piazza Garibaldi and the lower Via Roma
  [-8875, -3025, 50], // Fosdinovo, the upper Via Roma round the Annunziata and Piazza Matteotti
  [-8790, -2980, 50], // Fosdinovo, Via Papiriana and Via Rocca, up from San Remigio
  [-8740, -2895, 55], // Fosdinovo, the Castello Malaspina on its crag and the houses at its gate
  [-10390, 410, 40], // Ponzanello, the borgo's south-west end at the SP57's bend
  [-10320, 465, 45], // Ponzanello, the borgo round San Martino
  [-10275, 535, 40], // Ponzanello, the borgo's north end below the castle's ruined ring
  [-7375, -75, 35], // Tendola, the borgo's south end on Via Collo
  [-7315, -20, 45], // Tendola, the borgo along Via Alfieri
  [-7285, 55, 55], // Tendola, the borgo round Santa Caterina
  [-4185, -1635, 75], // Marciaso, the borgo's ring on its knoll
  [-6755, -1710, 40], // Pulica, the borgo round San Giovanni Battista and the Oratorio
  [-6735, -1650, 35], // Pulica, the borgo's two lanes north, Via Galliano and Via Toselli
  [-9175, 2935, 65], // Bardine, the old houses north of the node: its outline's 45 m grown to carry the hamlet
  [-5290, 1740, 80], // Bardine di San Terenzo, the borgo on both sides of Via Verdi
  [-6465, 1305, 40], // San Terenzo Monti, the western borgo's ring
  [-6435, 1265, 35], // San Terenzo Monti, the western borgo's row down to the road
  [-6385, 1290, 55], // San Terenzo Monti, the borgo round San Terenzio
  [-6330, 1200, 55], // San Terenzo Monti, the borgo south of the road
  [-6590, 3320, 50], // Ceserano, the western borgo round San Bartolommeo on Via Castello
  [-6450, 3380, 25], // Ceserano, the old houses above the road mid-village
  [-6045, 3365, 35], // Ceserano, the eastern borgo's west rows at the village node
  [-6005, 3415, 35], // Ceserano, the eastern borgo's houses up the hill
  [-5965, 3395, 40], // Ceserano, the eastern borgo's east terraces
  [-8620, -4305, 40], // Gignago, the borgo along Via Gignago
  [-4475, -5620, 55], // Castelpoggio, the borgo's west terraces above Via Trento
  [-4410, -5615, 55], // Castelpoggio, the borgo round Piazza Santa Maria
  [-4350, -5670, 40], // Castelpoggio, the spur's tip round the church
  // Aulla's part (#19), traced as Fivizzano's: an outline on rt_ofc.2k10 crops (checked on
  // rt_ofc.5k23.32bit, CC BY 4.0) with the built buildings over them, each disc the smallest, to
  // 5 m, holding the outline's buildings. Aulla's regular radial blocks between Via Don Minzoni and
  // Via Pisacane, the courtyard school by San Caprasio and the buildings that replaced older ones by
  // 2023 (on Via Nazionale at Piazza della Repubblica) are plaster. San Caprasio is a church
  // already. Its two houses on Via Mastro Andrea share a 6 m terrace block with the school and four
  // more buildings, which outvote them, so no disc goes there.
  [-12810, 5155, 40], // Aulla, the borgo inside Via Nazionale's bend, either side of Via Nicolò Riccardi
  [-12875, 5165, 35], // Aulla, the blocks on Via Apua between Piazza Mazzini and Via Venti Settembre
  [-12870, 5050, 25], // Aulla, the houses on Via del Fiore and Via Pisacane above the Aulella
  [-14125, 5055, 20], // Podenzana, the Castello Malaspina at the end of via Castello di Podenzana
  [-14085, 5050, 25], // Podenzana, the houses at the castle's gate
  [-14990, 5105, 35], // Podenzana, the old hamlet on Via del Gaggio
  [-14965, 5065, 25], // Podenzana, the Via del Gaggio hamlet's houses below the road
  [-17175, 10370, 30], // Tresana, the Castello Malaspina's ruins and the houses at their foot
  [-17135, 10310, 30], // Tresana, the borgo down the spur round its church
  [-18615, 10160, 20], // Villa di Tresana, the Castello di Villa
  [-18590, 10105, 40], // Villa di Tresana, the borgo round its church
  [-18555, 10065, 15], // Villa di Tresana, the borgo's south-east houses above the road's bend
  [-14585, 11570, 25], // Lusuolo, the castle at the street's north end
  [-14605, 11500, 25], // Lusuolo, the borgo's north end round the church
  [-14620, 11455, 30], // Lusuolo, the borgo along Via Lusuolo
  [-14635, 11410, 25], // Lusuolo, the borgo's south end over the Canale di Favalecchio
  [-13305, 7605, 25], // Terrarossa, San Giovanni Battista and the row west of it
  [-13255, 7605, 30], // Terrarossa, the blocks north of Via Nazionale east of the church
  [-13290, 7570, 20], // Terrarossa, the terrace south of Via Nazionale, west half
  [-13240, 7570, 20], // Terrarossa, the terrace south of Via Nazionale, east half
  [-13170, 7570, 25], // Terrarossa, the Castello Malaspina east of the SS62
  [-13185, 7615, 35], // Terrarossa, the borgo north of the castle on the SS62's east side
  [-13130, 7610, 25], // Terrarossa, the borgo's eastern houses
  [-7420, 11445, 35], // Licciana Nardi, the borgo's west end above Piazza Anacarsi Nardi
  [-7370, 11455, 35], // Licciana Nardi, the borgo along Via Montebello
  [-7320, 11470, 30], // Licciana Nardi, the borgo's east blocks below the castle
  [-7300, 11505, 20], // Licciana Nardi, the Castello Malaspina
  [-7280, 11465, 25], // Licciana Nardi, the borgo round San Giacomo's dome
  [-7385, 11410, 25], // Licciana Nardi, the borgo's south terraces
  [-7340, 11495, 20], // Licciana Nardi, the houses on the walls along the Strada Statale Massese
  [-10070, 9910, 25], // Monti, the Castello Malaspina and its round towers
  [-10105, 9885, 20], // Monti, the borgo below the castle's gate
  [-10120, 9855, 25], // Monti, the borgo down Via Ca' Mornello
  [-10150, 9840, 15], // Monti, the borgo's lower end by the Oratorio di San Rocco
  [-6585, 11430, 40], // Bastia, the borgo west of the castle
  [-6530, 11410, 35], // Bastia, the castle and the borgo south of it
  [-6490, 11425, 10], // Bastia, the houses east of the castle
  // Sarzana's part (#20): each core an outline traced on the built buildings (Regione Liguria's NC5
  // in Liguria) with OSM's city walls, gates and castles over them, each disc the smallest, to 5 m,
  // holding its slice of the outline's buildings (cut along the outline's long axis), but where a
  // comment says it was grown. rt_ofc.2k10 reaches Santo Stefano, Caprigliola, Albiano and Bibola;
  // Sarzana, Ponzano Superiore, Falcinello, Trebiano and Bolano only rt_ofc.10k78 (1978, CC BY),
  // which shows the old fabric but is misregistered on the hills, so the line is the buildings'; no
  // RT photo reaches Vezzano or Arcola, traced on the NC5 footprints and OSM alone (Regione
  // Liguria's copies of AGEA's photos name no licence and were not used; AGEA's own 2022 copy is
  // CC BY 4.0). Sarzana's walled town runs from Porta Parma to Porta Romana and the Fortezza
  // Firmafede (OSM's gates and outline), inside the streets named after its bastions and the squares
  // on its walls and moats (Piazza San Giorgio, Piazza Cesare Battisti). Caprigliola's, Trebiano's, Bolano's and Bibola's discs hold most of
  // their hamlet, which carries stone (HAMLET); Ponzano Superiore's (71 of 135, grown the least, 5
  // m) and Falcinello's (73 of 136, grown 20 m: 15 m, the least, carries 70, so a rebuild that
  // flipped two would lose it) only once grown. Albiano Magra's old village is round San Martino,
  // 500 m north-east of its OSM node on the plain. Ponte di Arcola and Romito Magra, 20th-century
  // towns on the plain, take no disc.
  [-13710, -5385, 95], // Sarzana, the walls' north-west: Porta Parma, the Torrione Genovese and Via Bertoloni
  [-13660, -5300, 70], // Sarzana, the walls' north row on Via Torrione Stella Nord by the Torrione San Carlo
  [-13605, -5485, 95], // Sarzana, the walls' west round Piazza San Giorgio, Via Gramsci and Via Landinelli
  [-13505, -5350, 90], // Sarzana, Piazza Matteotti and the Pieve di Sant'Andrea up to Via Torrione San Francesco
  [-13480, -5550, 95], // Sarzana, Via Mazzini and Via Landinelli round the cathedral
  [-13405, -5430, 80], // Sarzana, Via Mascardi, Via Fiasella and Via Cattani
  [-13365, -5625, 90], // Sarzana, Piazza Garibaldi and Via Mazzini down to Porta Romana and the Testaforte
  [-13305, -5515, 75], // Sarzana, Piazza della Cittadella and Piazza Firmafede under the fortress's west front
  [-13245, -5560, 40], // Sarzana, the Fortezza Firmafede's keep and its south bastion
  [-13195, -5510, 45], // Sarzana, the Fortezza Firmafede's north and east wings
  [-17060, 345, 50], // Santo Stefano di Magra, the walls' south-west corner on Via Piave and the Borgo storto
  [-16995, 390, 55], // Santo Stefano di Magra, the Borgo dritto and the Borgo storto mid-town
  [-16940, 425, 55], // Santo Stefano di Magra, round the church and the Oratorio di San Leonardo up to Via Poggio
  [-14790, -620, 75], // Ponzano Superiore, the ring's south half round Palazzo Remedi: its outline's 70 m grown to carry the hamlet
  [-14775, -505, 75], // Ponzano Superiore, the ring's north half up to Piazza Aia di Croce: its outline's 70 m grown to carry the hamlet
  [-13540, -1075, 85], // Falcinello, the rows along Via Volpara and Via Borgo Di Sotto: its outline's 65 m grown to carry the hamlet
  [-13490, -1035, 80], // Falcinello, the borgo round the church: its outline's 60 m grown to carry the hamlet
  [-13450, -975, 55], // Falcinello, the borgo up Via Torricella to Via S. Rocco: its outline's 35 m grown to carry the hamlet
  [-19275, -2135, 60], // Vezzano Inferiore, the borgo's west end round the Torre Pentagonale
  [-19195, -2115, 55], // Vezzano Inferiore, the borgo along Via Vittorio Emanuele III
  [-19115, -2110, 50], // Vezzano Inferiore, the borgo's east end above Via Cornia
  [-19910, -2285, 45], // Vezzano Superiore, the borgo's south end on Via Gramsci and Via Magenta
  [-19875, -2215, 45], // Vezzano Superiore, the borgo up Via Castello
  [-17975, -5300, 50], // Arcola, the Castello and the Torre Pentagonale with the rings south of them
  [-18005, -5255, 45], // Arcola, the borgo's western rings
  [-17910, -5270, 45], // Arcola, the borgo's east side on Via Eraldo Bernabò
  [-17935, -5215, 50], // Arcola, the borgo's north rings round San Nicolò
  [-17860, -5210, 30], // Arcola, the rows down Via Eraldo Bernabò below the borgo
  [-17830, -5165, 30], // Arcola, the rows at Via Eraldo Bernabò's foot by Via Luigi Valentini
  [-16610, -6575, 60], // Trebiano, the borgo under the castle on Via Sottocastello and Via Rocca
  [-16555, -6550, 60], // Trebiano, the borgo's east on Via di Mezzo, Via Sanbernardo and Vicolo Scolastico
  [-15880, 1500, 40], // Caprigliola, the walls' west end on Via Borgo Dritto and Via Sotto 'l Po
  [-15815, 1475, 45], // Caprigliola, the borgo round San Niccolò and the Torre rotonda
  [-15760, 1430, 40], // Caprigliola, the walls' east end on Via Borgo Pozzo and Salita La Grottola
  [-17155, 1680, 45], // Albiano Magra, the old village up Via S. Antonio and Via della Torre
  [-17150, 1625, 40], // Albiano Magra, the ring of Borgo chiuso above San Martino
  [-18875, 2810, 65], // Bolano, the rows of Via Borgo Chiusura below Via Dietro le Mura
  [-18770, 2875, 80], // Bolano, the borgo round Santa Maria Assunta
  [-11905, 3370, 80], // Bibola, the ring borgo round the castle's ruins and San Bartolomeo
  // Bagnone's part (#22), traced as Fivizzano's: an outline on rt_ofc.2k10 crops (checked on
  // rt_ofc.5k23.32bit, CC BY 4.0) with the built buildings over them, each disc the smallest, to 5
  // m, holding its slice of the outline's buildings (cut along the outline's long axis), but where
  // a comment says it was grown so the borgo carries its hamlet's one style (HAMLET): Vico's 110
  // buildings and Castiglione del Terziere's 72 need more than half in a disc. Only Virgoletta's
  // 210 buildings, over 200, keep the core split. Treschietto's castle, 370 m west of its borgo,
  // is a ruin with no house near it: no disc reaches it.
  [-10830, 17020, 95], // Bagnone, the arcaded borgo above the Torrente Bagnone's bend
  [-11075, 14740, 75], // Castiglione del Terziere, the old village round its castle: its outline's 60 m grown to carry the hamlet (37 of its 72 buildings)
  [-12740, 16890, 60], // Malgrate, the borgo and the castle at its head
  [-12670, 15015, 65], // Virgoletta, the ridge borgo's south-west end
  [-12590, 15070, 45], // Virgoletta, the ridge borgo's middle
  [-12540, 15110, 50], // Virgoletta, the ridge borgo's north-east end with the castle
  [-9495, 19560, 60], // Treschietto, the borgo along the road's bend
  [-9710, 19615, 60], // Treschietto, the hamlet of Castello
  [-10280, 19795, 75], // Vico, the old houses at the valley's head: its outline's 55 m grown to carry the hamlet (57 of its 110 buildings)
  [-10770, 18795, 35], // Corlaga, the lower houses round the junction
  [-10760, 18855, 40], // Corlaga, the row of houses up the lane to the church
  // Comano's part (#23), traced as Fivizzano's, but on rt_ofc.5k23.32bit (CC BY 4.0) alone: no
  // earlier flight of Regione Toscana's 1:2000 series reaches it, and 1978's (rt_ofc.10k78, CC BY)
  // shows which fabric is old. Each disc the smallest, to 5 m, holding its slice of the outline's
  // buildings (cut along the outline's long axis), but where a comment says it was grown so the
  // borgo carries its hamlet's one style (HAMLET): more than half of a hamlet's buildings must stand
  // in a disc.
  [-105, 14425, 160], // Comano, San Giorgio and the row west of it on the road: its outline's 35 m at (-90, 14330) (17 buildings) grown to carry the hamlet (98 of its 189 buildings, most of them newer than 1978: the user's choice, issue #23)
  [-2260, 13985, 30], // Crespiano, the borgo round Santa Maria Assunta in the Taverone's bend
  [3240, 15680, 80], // Camporaghena, the whole village on its slope (129 buildings: the old fabric is all of it)
  [2600, 16710, 50], // Torsana, the village round San Giacomo (45 buildings)
  [4955, 14075, 55], // Sassalbo, the borgo's west end above the Rosaro
  [5010, 14095, 85], // Sassalbo, the church (5053, 14127) and the blocks round it
  [5065, 14075, 75], // Sassalbo, the dense blocks along the lanes below the church
  [5150, 14075, 60], // Sassalbo, the borgo's eastern blocks
  [5210, 14075, 30], // Sassalbo, the east end's last rows
  // Pontremoli's part (#24), traced as Fivizzano's: an outline on rt_ofc.2k10 crops at 4-6 px a
  // metre (checked on rt_ofc.5k23.32bit, CC BY 4.0, where the fabric is the same) with the built
  // buildings over them, each disc the smallest, to 5 m, holding its slice of the outline's
  // buildings (cut along the outline's long axis), but where a comment says it was grown so the
  // village carries its one style (HAMLET): a cluster of at most 200 buildings 25 m apart takes
  // its majority, so Villafranca's 169 needed over half of them in a disc. Pontremoli's cluster
  // (354 within reach of the discs) and Filetto's (925) are over the cap and keep the discs, but
  // a terrace block (6 m apart) takes its majority too: the 127 buildings of the east bank's
  // terrace chain need its whole length traced, down to the bridge. The cores hold the DBT 2010
  // units in the town and the CTR 10k 2010's elsewhere. Castevoli's OSM node stands in closed
  // woods, 300 m from the nearest house; its old core is the castle borgo at Borgo (the castle's
  // node 1466763310, Borgo's place node 1003621996), traced here. Groppoli gets no disc: its old
  // nucleus, two terrace rows and the blocks round their courtyard (8 houses), stands in a
  // 64-building roadside cluster whose plaster majority (HAMLET) the smallest disc holding it, 30
  // m, would not turn; it takes 80 m of disc to turn the cluster stone, 59 newer houses with it.
  [-19805, 24260, 55], // Pontremoli, the old town's north end on Via Garibaldi under the Piagnaro, between the Magra and the Verde (its outline's 314 buildings in 6 slices)
  [-19815, 24140, 80], // Pontremoli, Via del Piagnaro's blocks and the terraces down to the Verde
  [-19795, 24050, 75], // Pontremoli, the blocks round Santa Maria del Popolo and San Geminiano
  [-19750, 23940, 65], // Pontremoli, the Duomo and the blocks round Piazza della Repubblica
  [-19705, 23860, 65], // Pontremoli, the blocks either side of Via Cairoli over the Verde
  [-19665, 23760, 55], // Pontremoli, the old town's south tip at the Magra and the Verde's meeting, on Via Cavour by the Ponte Cesare Battisti
  [-19870, 24275, 40], // Pontremoli, the Castello del Piagnaro with the statue-stele museum and its courtyard buildings (9 units)
  [-19575, 23730, 45], // Pontremoli, Oltremagra, the east bank's north end by the round church at the Magra's bridge (its outlines' 135 buildings in 9 slices)
  [-19570, 23655, 45], // Pontremoli, Oltremagra, the blocks round the courtyard north of the Fosso della Carpanella
  [-19535, 23610, 50], // Pontremoli, Oltremagra, the L-shaped block and the street's west side
  [-19510, 23535, 40], // Pontremoli, Oltremagra, the street's blocks above the gardens
  [-19500, 23465, 50], // Pontremoli, Oltremagra, the blocks either side of the street towards the station
  [-19485, 23415, 35], // Pontremoli, Oltremagra, the street's houses at the station's car park
  [-19470, 23360, 35], // Pontremoli, Oltremagra, the cloister block and the houses west of it
  [-19475, 23300, 35], // Pontremoli, Oltremagra, the cloister block's south wing and the lane's houses
  [-19475, 23245, 45], // Pontremoli, Oltremagra, the south end's blocks up from the bridge
  [-14510, 14235, 75], // Villafranca in Lunigiana, the borgo's south-west end by Piazza San Nicolò on the SS62: its outline's 50 m grown to carry the village (the outline's 64 of its hamlet's 169 buildings, 95 of them inside a disc)
  [-14450, 14270, 65], // Villafranca in Lunigiana, Via Borgo's blocks: its outline's 40 m grown to carry the village
  [-14390, 14310, 70], // Villafranca in Lunigiana, the borgo's middle by Piazza della Repubblica: its outline's 45 m grown to carry the village
  [-14335, 14355, 65], // Villafranca in Lunigiana, the borgo's north end round San Giovanni Battista and the ethnographic museum by the Bagnone's bridge: its outline's 40 m grown to carry the village
  [-15415, 18765, 70], // Filattiera, the hill borgo's south end on Borgo Santa Maria (its outline's 142 buildings in 4 slices; the borgo stands 200 m east of the OSM node, on its hill)
  [-15410, 18800, 75], // Filattiera, the borgo's south-centre round Santa Maria
  [-15405, 18845, 75], // Filattiera, the borgo's north-centre along Via Pierino Volpi
  [-15400, 18885, 55], // Filattiera, the borgo's north end by Via Piazza Castello
  [-19310, 17115, 50], // Mulazzo, the ridge borgo's west end on Via Franceschino Malaspina (its three outlines' 123 buildings in 9 slices)
  [-19265, 17130, 40], // Mulazzo, the borgo's middle on Via Pompeo Signorini
  [-19240, 17130, 30], // Mulazzo, the blocks by the Casa di Dante and the Malaspina archive museum
  [-19185, 17125, 25], // Mulazzo, the row south-west of the hexagonal pavilion
  [-19200, 17190, 30], // Mulazzo, the houses north of the car park on Via Spino Secco
  [-19145, 17175, 30], // Mulazzo, the houses east of the pavilion
  [-19090, 17125, 25], // Mulazzo, Via Costigliolo's first houses down the lane
  [-19070, 17090, 30], // Mulazzo, Via Costigliolo's terraces
  [-19055, 17050, 20], // Mulazzo, Via Costigliolo's last houses
  [-22995, 15040, 45], // Montereggio, the ridge village's north end (its outline's 72 buildings in 4 slices)
  [-22965, 14975, 35], // Montereggio, the upper street
  [-22965, 14900, 40], // Montereggio, the street's middle
  [-22940, 14840, 40], // Montereggio, the south end round San Francesco and Piazzale Micco
  [-13540, 15540, 55], // Filetto, the blocks round Piazza Immacolata on Borgo di Mezzo (its outline's 61 buildings in 3 slices; the east side lies past the x -13500 seam, in Bagnone's part)
  [-13525, 15505, 70], // Filetto, the blocks and the convent on Piazza Fatebenefratelli's south-east
  [-13540, 15460, 25], // Filetto, the south end's houses by the Oratorio dei Santi Filippo e Giacomo
  [-17775, 14325, 35], // Borgo, the castle borgo on its spur: the castello di Borgo's corner tower and the houses round its courtyard and down the lane (its outline's 25 buildings in one slice, 24 held; the cluster's 33 turn stone)
  // The Cisa's part (#25), traced as Pontremoli's: an outline on rt_ofc.2k10 crops at 2-4 px a
  // metre with the built buildings over them, each disc the smallest, to 5 m, holding its slice of
  // the outline's generic buildings (cut along the outline's long axis, at most 80 m a disc), and
  // grown where a comment says so, the cluster of buildings 25 m apart taking its majority (HAMLET:
  // none of the seven reaches 200). The buildings are the CTR 10k 2010's and OSM's. OSM's place nodes
  // name Montelungo Terme and Guinadi San Rocco for the issue's Montelungo and Guinadi. Montelungo
  // inferiore, Gravagna and the other hamlets get no disc: their houses lie scattered over meadows
  // with no dense block of blank-walled stone.
  [-17748, 31705, 70], // Montelungo Terme, the old core: the interlocked blocks on both sides of the SS62 between its hairpins (its outline's 18 buildings in one slice; the cluster's 21 turn stone)
  [-15117, 29147, 45], // Groppodalosio, the upper block: the dense houses round the bend of the lane above the village (its outline's 21 buildings in 2 slices)
  [-15065, 29077, 50], // Groppodalosio, the upper block's south end down the lane
  [-15158, 28950, 15], // Groppodalosio, the lower row's west end, on its own outline (3 buildings)
  [-15020, 28940, 25], // Groppodalosio, the lower row's blocks above the Magra, on its own outline (4 buildings); the two discs hold 8 of the lower row's cluster of 15 (the outline's 7 and one more), a one-building margin over the majority HAMLET needs
  [-16363, 30493, 50], // Cavezzana d'Antena, the hamlet's one nucleus round its courtyard (6 buildings in one slice; the cluster of 6 is held whole)
  [-23584, 29736, 75], // Guinadi San Rocco, the dense blocks along the lane west of the village node (its outline's 33 buildings in 3 slices)
  [-23517, 29741, 60], // Guinadi San Rocco, the blocks round the node
  [-23436, 29701, 55], // Guinadi San Rocco, the east blocks by the lane's end
  [-23687, 29781, 30], // Guinadi San Rocco, the interlocked block west of the stream, where the lane bends (5 buildings): the disc that carries the cluster of 83, whose three core discs hold 39, 3 short of the majority HAMLET needs (42), and this one makes it 44
  [-22199, 28621, 50], // Grondola, the north nucleus's west blocks (its two outlines' 46 buildings in 4 slices)
  [-22121, 28605, 45], // Grondola, the north nucleus's east blocks above the road
  [-22102, 28507, 45], // Grondola, the ribbon's north end down the lane
  [-22141, 28395, 75], // Grondola, the ribbon's south end: the terraced houses to the last bend
  [-24946, 28710, 80], // Cervara, the village's north-west blocks (its outline's 94 buildings in 4 slices)
  [-24870, 28679, 70], // Cervara, the north-east blocks
  [-24979, 28596, 75], // Cervara, the west blocks along the lane
  [-24915, 28552, 80], // Cervara, the south blocks, to the church's lane
  [-22534, 32482, 70], // Bratto, the north row along the lane (its two outlines' 21 buildings in 3 slices)
  [-22536, 32415, 65], // Bratto, the east blocks
  [-22616, 32391, 45], // Bratto, the dense south-west block
  // Zeri's part (#26): each core an outline traced on a rt_ofc.2k10 crop (checked on
  // rt_ofc.5k23.32bit, CC BY 4.0) with the built buildings over them, each disc the smallest, to
  // 5 m, holding its slice of the outline's buildings (cut along the outline's long axis to a disc
  // of at most 80 m), its centre to 1 m. A cluster of at most 200 buildings 25 m apart takes its
  // majority's age (HAMLET, building-age.ts), so the cores of a hamlet are traced over its whole
  // old nucleus, grown where a comment says so, to hold more than half of its cluster; a larger
  // one (Zeri's 241) turns stone by its 6 m terrace blocks (BLOCK_LINK). No disc: San Lorenzo,
  // Calzavitello, Frandalini, Case Bornia, Casa da Madalena and La Dolce (a nucleus of 10 in a
  // cluster of 28) stand too loose or too small to carry their clusters, the scatter north of
  // Zeri (82 buildings, none dense) and Villaggio degli Aracci's and del Rastrello's chalets are
  // newer plaster.
  [-29212, 21042, 65], // Zeri, the old village's south blocks (46 buildings)
  [-29254, 21153, 80], // Zeri, the middle blocks along the road's loop (34)
  [-29308, 21127, 45], // Zeri, the west row by the road (19); with the two above the 241-building cluster holds 120 and the 6 m terrace blocks turn 129 stone
  [-29434, 19952, 70], // Coloretta, the old nucleus round the village node (39)
  [-29500, 19822, 75], // Coloretta, the nucleus' south half along the stream (44); with it 93 of the cluster of 182 stand in discs, 2 more than the 91 HAMLET needs
  [-32064, 21556, 40], // Adelano, the nucleus round the lane's bend (14 of the cluster of 28)
  [-32105, 21596, 25], // Adelano, the west row by the bend, grown to carry the hamlet: the core holds 14 of the cluster of 28, a tie, and these 4 houses make 18
  [-31377, 21000, 40], // Bergugliara, the upper nucleus on the lane (12)
  [-31278, 20945, 45], // Bergugliara, the nucleus on the stream (21); 41 of the cluster of 65
  [-28664, 20715, 70], // Noce, the dense nucleus east of the stream (43)
  [-28768, 20677, 45], // Noce, the western nucleus by the stream (25), a cluster of 28 of its own; the first disc holds 47 of its cluster of 85
  [-30323, 20365, 65], // Castello, the borgo on its spur (43 of the cluster of 78)
  [-27114, 18427, 45], // Chiesa di Rossano, the nucleus on the road north of the church (19), grown with the next to carry the ribbon: 31 of its cluster of 40
  [-27046, 18329, 80], // Chiesa di Rossano, the blocks down to the church and the bend (20); the church's own cluster of 13 stands in it
  [-27336, 18004, 70], // Paretola, the nucleus round the road's fork (41); 48 of the cluster of 57
  [-27571, 18086, 70], // Valle, the dense nucleus on its knoll (57); 72 of the cluster of 75
  [-26679, 15934, 65], // Bosco di Rossano, the borgo along the Canale del Bosco, west half (39)
  [-26584, 15964, 45], // Bosco di Rossano, the borgo's east half (40)
  [-26461, 16030, 50], // Bosco di Rossano, the upper borgo up the stream (57); with the two above 156 of the cluster of 184
  [-26768, 15900, 25], // Bosco di Rossano, the lower houses at the west end (10)
  [-26035, 17932, 65], // Castoglio, the hilltop borgo (66 of the cluster of 89)
  [-26901, 18738, 65], // Piagna, the borgo on its knoll (62 of the cluster of 88)
  [-28177, 17811, 45], // Montelama, the strip's north half (24)
  [-28114, 17744, 50], // Montelama, the strip's south half (24); 49 of the cluster of 53
  [-27920, 18326, 55], // the hamlet 340 m south-west of Valle's node (Valle's district, no OSM place of its own): its borgo (47 of the cluster of 52)
  [-32814, 21334, 40], // Tosi, the borgo (22 of the cluster of 25)
  [-33157, 20989, 40], // Orneto, the borgo on its lane (23 of the cluster of 35)
  [-32812, 21639, 45], // Case Biagi, the nucleus grown to carry the hamlet: the traced nucleus is 13 of the cluster of 29 (a second tracing's 30 m disc holds the same 13) and 15 are needed; this disc holds 28
  // The fortresses OSM maps where a survey keeps none among its buildings, built from OSM since
  // issue #20, each one footprint centred on its centroid, as Castello dell'Aquila's.
  // The coast's part (#21): each core an outline traced on the built buildings (Regione Liguria's NC5)
  // with OSM's walls, churches and castles over them, each disc the smallest, to 5 m, holding its
  // slice of the outline's buildings (cut along the outline's long axis), but where a comment says
  // it was grown so the borgo carries its block (BLOCK_LINK: the 6 m-linked terraces take one style
  // by their majority, and a borgo's lanes join it to the plaster houses round it). Castelnuovo
  // Magra's outline is traced on rt_ofc.2k10 (CC BY); Fontia's on rt_ofc.2k09 (CC BY) beside
  // rt_ofc.10k78 (1978, CC BY), Ortonovo's and Nicola's on 10k78, which shows each borgo as it stood
  // then, and Ameglia's on rt_ofc.10k54 (1954, IGM-RT, CC BY), whose flight shows the ring of the
  // castle hill. Montemarcello's lies in the white of that flight's edge (it stops 50 m north of the
  // lanes): its outline is the NC5's and OSM's alone. Regione Liguria's copies of AGEA's
  // photos name no licence and were not used (AGEA's own 2022 copy is CC BY 4.0).
  [-13145, -12840, 55], // Montemarcello, the lanes' north half, up to the village's north arc
  [-13135, -12880, 55], // Montemarcello, the lanes' south half, down to the village's south edge
  [-13850, -10625, 75], // Ameglia, the terrace row from the road's bend to the castle hill's west: its outline's 55 m grown 20 m to carry the block (the ring's 86 stone against the village's 101 plaster houses)
  [-13810, -10655, 60], // Ameglia, the ring borgo on the castle hill, from the Pieve di San Vincenzo Martire round OSM's Castello di Ameglia (castle 223085281)
  [-13785, -10695, 50], // Ameglia, the ring's south-east arc down the hill
  [-9050, -6835, 60], // Castelnuovo Magra, the borgo's north end below the Castello dei Vescovi di Luni
  [-9025, -6900, 60], // Castelnuovo Magra, the borgo's three long blocks between its ring roads
  [-9005, -6990, 45], // Castelnuovo Magra, the long blocks' south end above the churches
  [-8975, -7065, 75], // Castelnuovo Magra, the churches' square and the south end's blocks round the hairpin
  [-6110, -8030, 60], // Ortonovo, the ring on the hilltop: its outline's 45 m grown 15 m to carry the block (the ring's 44 against the 49 houses linked to it)
  [-6120, -7990, 45], // Ortonovo, the ring's north arc
  [-7220, -9245, 30], // Nicola, the borgo's south end by the road's bend
  [-7190, -9200, 45], // Nicola, the borgo's middle round its lanes
  [-7170, -9160, 30], // Nicola, the borgo's north end round its church
  [-5135, -9535, 30], // Fontia, the old village's west half
  [-5095, -9555, 30], // Fontia, the old village's east half on the road's bend
  [-12700, -5170, 40], // the Fortezza di Sarzanello (way 89665866, 1,839 m², 37.3 m to its farthest corner)
  [-12550, 5235, 35], // the Fortezza della Brunella, Aulla (relation 9701877's outer way 698125674, 1,588 m², 33.3 m)
]
