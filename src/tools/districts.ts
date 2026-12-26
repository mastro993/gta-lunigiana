// HUD district discs (`districtAt` in src/sim/map/index.ts): Monzone's named clusters, placed by
// hand, every OSM town, village and hamlet elsewhere, centred on its place node with a radius fitted to
// the buildings nearest it, and the mountains' and the coast's landmarks, placed by hand; those two
// lists where the region's inputs reach.
import type { District } from "../sim/map/index.ts"
import type { BuildingF } from "./features.ts"
import { centroid, r1, toLocal } from "./geometry.ts"
import type { Osm } from "./osm.ts"
import { inPlay } from "./play-area.ts"
import { REGION, inputParts, rectsBox } from "./region.ts"

/** A district with the class of its OSM place (`town`, `hamlet`): none for a landmark, where nobody lives. */
export interface PlacedDistrict extends District {
  readonly place?: string
}

/** Monzone's station, streets and hill clusters: OSM names only Monzone (Alto) and Aiola there. */
const MONZONE: ReadonlyArray<District> = [
  { name: "Monzone (Stazione)", x: -500, y: 480, r: 250 },
  { name: "Via Riolo", x: -200, y: 310, r: 160 },
  { name: "Immacolata", x: -90, y: 120, r: 120 },
  { name: "Santa Lucia", x: 44.6, y: 223.8, r: 130 },
  { name: "Via per Equi", x: 260, y: 370, r: 190 },
  { name: "Caldanella", x: 570, y: 510, r: 110 },
  { name: "Cimitero", x: -45, y: -70, r: 70 },
  { name: "Monzone Alto", x: -34.4, y: -300.3, r: 170 },
  { name: "Collecchia", x: -140, y: -480, r: 100 },
  { name: "Torrignana", x: -398.7, y: -99.1, r: 200 },
  { name: "Aiola", x: 720, y: 190, r: 240 },
  { name: "Castello di Aiola", x: 420, y: -260, r: 110 },
  { name: "Novicchia", x: -924.1, y: -397.1, r: 220 },
  { name: "Acquanera", x: 117.2, y: -95.6, r: 120 },
]

/**
 * The unpopulated mountains, so the HUD never names the nearest village on Monte Sagro or Cima
 * Belfiore: peaks, saddles, huts and castles on their OSM elements, quarries on their pits,
 * localities and ridges centred by hand on the slope they name. None overlaps a village disc but
 * Passo dei Carpinelli, inside Casone Carpinelli's, kept small enough to take none of its
 * buildings: the pass names its own district (issue #17); the Fortezza della Brunella, inside
 * Aulla's town disc (issue #19), the Fortezza di Sarzanello, inside Sarzana's (issue #20), and the
 * Pieve di Sorano and the Castello di Rocca Sigillina, inside Filattiera's and the hamlet's
 * (issue #24); and
 * three the villages' larger discs reach since their cap went from 400 to 600 m (the user's choice,
 * issue #20), the overlap named by the nearest rim: Foce del Cucco's by Monte Carboli's 63 m,
 * Castello di Bigliolo's by Fertigliana's 89 m and Sarzanello's by Bradia's 68 m (map.map-test.ts
 * lists them). The Carrara and Massa sides of the ridge are in the rectangle too.
 * And the coast's: the Magra's mouth, the headland of Punta Bianca, Roman Luni and Monte Bandita.
 */
export const LANDMARKS: ReadonlyArray<District> = [
  { name: "Torre di Monzone", x: 300, y: -2560, r: 380 },
  { name: "Alpe di Monzone", x: -530, y: -2386, r: 200 },
  { name: "Rocca di Tenerano", x: -728, y: -3012, r: 300 },
  { name: "Balzone", x: 900, y: -3700, r: 360 },
  { name: "Monte Borla", x: 495, y: -4789, r: 250 },
  { name: "Cava Castelbaito", x: 800, y: -4320, r: 200 },
  { name: "Cava Fratteta", x: 1040, y: -4450, r: 100 },
  { name: "Cava Bardiglio", x: 1531, y: -4536, r: 50 },
  { name: "Cava Vittoria", x: 1401, y: -4795, r: 240 },
  { name: "Cave Crespina", x: 1284, y: -5241, r: 280 },
  { name: "Foce di Pianza", x: 907, y: -5154, r: 130 },
  { name: "Capanne del Sagro", x: 1796, y: -5497, r: 120 },
  { name: "Monte Sagro", x: 2364, y: -5129, r: 450 },
  { name: "Foce di Vinca", x: 3083, y: -5035, r: 200 },
  { name: "Capanna Garnerone", x: 4100, y: -4530, r: 200 },
  { name: "Cresta Garnerone", x: 4570, y: -4050, r: 250 },
  { name: "Foce di Giovo", x: 4511, y: -3252, r: 200 },
  { name: "Capanne di Giovo", x: 4090, y: -3150, r: 220 },
  { name: "Pizzo d'Uccello", x: 4210, y: -2454, r: 300 },
  { name: "Cresta di Capradossa", x: 4600, y: -1950, r: 250 },
  { name: "Pizzo dell'Aquila", x: 2391, y: -1592, r: 300 },
  { name: "Cave del Cantonaccio", x: 4042, y: -1744, r: 160 },
  { name: "Cava Col Pelato", x: 3673, y: -1271, r: 200 },
  { name: "Cava di Poggio di Sante", x: 3812, y: -979, r: 60 },
  { name: "Alpe d'Ugliano", x: 4662, y: -681, r: 250 },
  { name: "Cava Cattani", x: 3263, y: -768, r: 230 },
  { name: "Solco di Equi", x: 2850, y: 0, r: 420 },
  { name: "Monte Puntone", x: -2371, y: -2956, r: 250 },
  { name: "Passo della Gabellaccia", x: -2529, y: -4225, r: 200 },
  { name: "Canal d'Abbia", x: -1800, y: -4850, r: 200 },
  { name: "Piastriccioni", x: -1450, y: -5700, r: 300 },
  { name: "Cava Lorano", x: -640, y: -5760, r: 260 },
  { name: "Cave del Morlungo", x: 270, y: -5203, r: 310 },
  { name: "Il Boscaccio", x: 1140, y: -5900, r: 350 },
  { name: "Capanne di Navola", x: 3460, y: -5560, r: 350 },
  // Fivizzano's part (#17): on their OSM nodes, radii fitted on rt_ofc.5k23.32bit with the built
  // terrain's contours over it. The Fortezza della Verrucola stands in the hamlet's own disc.
  { name: "Passo dei Carpinelli", x: 8127, y: 4287, r: 70 }, // saddle 1449319916, in Casone Carpinelli's disc: its pass, and none of its buildings or spots
  { name: "Passo di Tea", x: 7993, y: 6034, r: 200 }, // saddle 577776308: the road's loop and the Spedale di Tea's ruins
  { name: "Passo del Romito", x: 2854, y: 10936, r: 200 }, // saddle 2453324916: the SS63's hairpin by the old road house
  { name: "Cima Belfiore", x: 9706, y: 12014, r: 400 }, // peak 577763720: the summit meadow, its Emilia side out of play
  { name: "Monte Tondo", x: 10006, y: 10324, r: 400 }, // peak 577763716: the summit meadow, its east half past the play area
  { name: "Monte Cucu", x: 8184, y: 9997, r: 260 }, // peak 2453127410: a knoll in beech wood; past 260 m the ridge climbs over it
  { name: "Monte Chiaro", x: 1083, y: 6242, r: 300 }, // Castello di Monte Chiaro's node 12089556144, on the hilltop (OSM's peak 72 m east)
  // Fosdinovo's part (#18): on their OSM nodes, radii fitted on rt_ofc.5k23.32bit with the built
  // terrain's contours over it. The Castello Malaspina stands in Fosdinovo's own disc; the Castello
  // di Ponzanello, 67 m past Ponzanello's, takes the hamlet's name by the nearest rim.
  { name: "Foce del Cucco", x: -8448, y: -1684, r: 200 }, // saddle 251988270: the SP72's and SP9's junction on the pass and its 17 houses; Monte Carboli's disc 47 m off at the 400 m cap, 63 m over it at 600
  { name: "La Pizza", x: -3774, y: -4254, r: 300 }, // peak 4884214211: the wooded cone down to about its 800 m contour, and the Campo Cecina road's bends under its faces
  { name: "Monte La Pianaccia", x: -4815, y: -4449, r: 300 }, // peak 4878663147: the wooded dome, the Campo Cecina road across its south flank and its picnic site; past 300 m east the saddle holds Maestà's houses
  { name: "Monte Grugola", x: -7395, y: -3672, r: 250 }, // peak 4885328769: the wooded top and the SP73 under its west flank; past 250 m the ridge climbs to Monte Primicerri
  // Aulla's part (#19): on their OSM elements, radii fitted on rt_ofc.5k23.32bit with the built
  // terrain's contours over it. The Fortezza della Brunella stands inside Aulla's town disc and
  // names its hill alone, the town round it keeping Aulla's name. The Pieve di Santa Maria di
  // Venelia stands 194 m inside Monti di Licciana's disc, among its houses, so it is left to the
  // village. Passo Alpicella lies 365 m past the play area, in Liguria, where the RT photo has all
  // but stopped: its disc is fitted on the contours alone, and names the play area's Tuscan flank
  // below it by the nearest rim.
  { name: "Fortezza della Brunella", x: -12550, y: 5236, r: 150 }, // relation 9701877's outer way 698125674, its box's centre: the fortress and its wooded hill to the foot, under 70 m at 126–164 m west to south
  { name: "Castello di Giovagallo", x: -19888, y: 7334, r: 120 }, // ruin 700011600: the castle's wooded knob; past 106–118 m south and south-west the ridge climbs over its 462 m
  { name: "Castello di Bigliolo", x: -6329, y: 9169, r: 130 }, // castle 6703673726: the ruin's spur, under 200 m at 70–116 m south-west to south; north and east the ridge climbs to Fertigliana, whose disc was 11 m off at the 400 m cap and is 89 m over it at 600
  { name: "Passo Alpicella", x: -21897, y: 8680, r: 150 }, // saddle 577382401, out of play in Liguria: the col; Monte Alpicella's slope passes 730 m at 92–106 m south and south-west, the flanks drop under 680 m at 58–90 m east and north-west
  { name: "Monte Borra Grande", x: -21833, y: 11192, r: 200 }, // peak 2539782572: the wooded dome to about its 900 m contour (109–267 m out, inside 200 m on 10 of 15 rays) and the forest track round its flanks; its Liguria side out of play
  // Sarzana's part (#20): on their OSM elements, radii fitted on the built terrain's contours, over
  // rt_ofc.5k23.32bit in Tuscany; in Liguria, where of the traceable RT flights only 1954's and
  // 1978's reach, at Sarzanello alone (rt_ofc.10k54, 10k78), over OSM and Regione Liguria's NC5
  // footprints. The Fortezza di Sarzanello, OSM's Fortezza Castracani (its Wikipedia article and
  // its own site name it so; OSM's Sarzanello is the neighbourhood 1.8 km south-east), stands
  // inside Sarzana's town disc and names its hill alone, as the Fortezza della Brunella does in
  // Aulla's. Forte Bastia's rim names the houses on its hill's roads (the user's choice, issue #20).
  // The castles of Trebiano and Bibola, 105 and 18 m from their villages' nodes, and Canarbino's
  // fort are left to their discs. Castello della Brina and Monte Zecchino get none: at 150 m their
  // rims would name 432 buildings of the Magra plain below the one and 57 on Bolano's ridge road
  // by the other.
  { name: "Fortezza di Sarzanello", x: -12694, y: -5172, r: 150 }, // castle 89665866, its box's centre: the fortress, its outer wall 233737328 (to 86 m) and its hilltop, under 80 m at 90–125 m on 11 of 16 rays; 37 m inside Sarzana's rim, so its own rim names nothing; Bradia's disc 68 m over it
  { name: "Forte Bastia", x: -20850, y: -2468, r: 200 }, // castle 980696353: the fort (its wall 157086371; NC5's four houses and two sheds within 46 m) and its hilltop to about its 250 m contour, inside 200 m on 12 of 16 rays (125–300 m out); with its rim it names 196 buildings and 21 parked spots out to 731 m, along Via Bastia, the road OSM names Forte Bastia and the SP16
  { name: "Monte Grosso", x: -13587, y: 1920, r: 200 }, // peak 9485751677 (665 m): the wooded dome to about its 600 m contour, inside 200 m on 10 of 16 rays (115–330 m out), the ridge north-west holding 600 m to 530 m
  { name: "Monte Boscoleto", x: -12720, y: 675, r: 150 }, // peak 10555505668 (599 m): the wooded top to about its 560 m contour, inside 150 m on 12 of 16 rays (80–195 m out), the ridges west-north-west and east-south-east holding it to 495 and 370 m
  // Bagnone's part (#22): on their OSM nodes, each radius the median, to 10 m, over 16 rays (every
  // 22.5 degrees) of the distance out to where the built terrain stands 60 m above or below the node:
  // a summit's cone, a col's notch between its flanks. None reaches a village's disc: the nearest,
  // the Valico di Collesino's, stands 26 m short of Collesino's. The ridge's peaks and passes name
  // the high ground the villages' rims, 4 km away, would otherwise name.
  { name: "Monte Sillara", x: -5335.7, y: 22825, r: 140 }, // peak 26863972 (1861 m; the terrain 1858): the 60 m is out in 35-255 m, median 137
  { name: "Nuda di Iera", x: -4838.7, y: 22288.9, r: 150 }, // peak 1453565765 (1840 m): the 60 m is out in 90-375 m, median 145
  { name: "Monte Matto", x: -6981.7, y: 23532, r: 100 }, // peak 279599290 (1838 m): the 60 m is out in 65-345 m, median 98
  { name: "Monte Brusà", x: -8741.2, y: 24684.6, r: 160 }, // peak 279303239 (1797 m): the 60 m is out in 105-275 m, median 160
  { name: "Passo di Badignana", x: -7403.8, y: 24024.2, r: 210 }, // saddle 388404621 (1686 m): the 60 m is out in 75-685 m, median 213
  { name: "Passo delle Guadine", x: -9058.4, y: 24974.5, r: 330 }, // saddle 388404497 (1681 m): the 60 m is out in 90 m to past 1.5 km (one ray), median 325; overlaps Monte Brusà's disc by 60 m, which districtAt settles by the closer rim
  { name: "Passo Compione", x: -4559.2, y: 22071.8, r: 190 }, // saddle 388404897 (1794 m): the 60 m is out in 95-1330 m, median 190
  { name: "Valico di Collesino", x: -6144.5, y: 17093.3, r: 180 }, // saddle 402377446 (775 m): the pass of the tertiary road; the 60 m is out in 110-555 m, median 183
  { name: "Passo della Colletta", x: -11392.9, y: 22973.1, r: 320 }, // saddle 1011214347 (826 m): the pass of the forest track; the 60 m is out in 160-940 m, median 318
  // Comano's part (#23): on their OSM nodes, each peak's and pass's radius the median, to 10 m, over
  // 16 rays (every 22.5 degrees) of the distance out to where the built terrain stands 60 m above
  // or below the node, as Bagnone's; but a radius that would name a village's own buildings or
  // parked spots (inside its disc) is cut to the largest 5 m that names none, as Passo dei
  // Carpinelli's. Where the radius names buildings no village's disc holds, the nearest rim named
  // them before and now names them by the closer one: the Cerreto's 28 (the pass's hotels and
  // houses, Crocetta's and Sassalbo's rims before), the Giogo's 18 (the NATO base on Monte del
  // Giogo, 1 km off, Lagastrello's rim before) and La Nuda's 2 (Cima Belfiore's before).
  { name: "Passo del Lagastrello", x: -18.4, y: 19835.5, r: 45 }, // saddle 1922556207 (terrain 1197.3 m): the 60 m is out in 195-2348 m, median 809, but 810 m would name 46 buildings and 17 parked spots of Lagastrello (8 and 4 inside its disc, the rest by its rim), whose houses line the SS665 from the saddle; 45 m is the largest 5 m naming none (50 m takes a spot): the saddle and its road, inside the hamlet's disc
  { name: "Passo del Cerreto", x: 6969.3, y: 15815.5, r: 530 }, // saddle 262464234 (1252.6 m): the 60 m is out in 273-1330 m, median 534; the pass's hotels and houses (25 buildings, 5 parked spots) belong to no village, Crocetta's rim 900 m off named them
  { name: "Passo dell'Ospedalaccio", x: 5803, y: 16555.5, r: 480 }, // saddle 575728664 (1284.8 m): the 60 m is out in 245-1407 m, median 480
  { name: "Passo del Giogo", x: 330, y: 18414.6, r: 470 }, // saddle 558561046 (1280.9 m): the 60 m is out in 245-1114 m, median 470; its rim names 18 buildings and 6 parked spots, most of them the NATO base's on Monte del Giogo, 1 km off
  { name: "Foce di Torsana", x: 1604.6, y: 19066.1, r: 360 }, // saddle 388405563 (1334.1 m): the 60 m is out in 198-1293 m, median 359
  { name: "Monte Alto", x: 4496.7, y: 17703.6, r: 110 }, // peak 1297068142 (1902 m; the terrain 1899): the 60 m is out in 58-312 m, median 109
  { name: "Monte La Nuda", x: 8587.3, y: 13289.6, r: 130 }, // peak 1780176158 (1895 m; the terrain 1894): the 60 m is out in 85-231 m, median 125; the summit's own building
  { name: "Punta Buffanaro", x: 3465, y: 18358.7, r: 90 }, // peak 2452170908 (the terrain 1866.5 m): the 60 m is out in 68-218 m, median 88
  { name: "Lago Paduli", x: 634.5, y: 20364, r: 620 }, // relation 1363347, the Lagastrello reservoir (1149.7 m): the smallest disc holding its ring's 371 vertices (the box's centre, (662, 20365), holds them in 631 m); its south shore overlaps Lagastrello's disc, the nodes 545 m apart, and names 11 buildings and 4 parked spots no village's disc holds (the dam's and the shore's, Lagastrello's rim before), none of the hamlet's
  { name: "Castello di Comano", x: 731.9, y: 15019.5, r: 130 }, // ruins 10693962691, OSM's only element: it maps no historic=castle, and the issue's (792, 15179) is the hamlet Castello's node, 171 m north; the ring of walls on its own knoll (out to 51 m on the 2023 orthophoto) with its round tower, inside Castello's disc (300 m) and Croce's (340 m from its node, 560 m), as the Brunella in Aulla's. districtAt names a point by its distance over each disc's radius, so the radius is the smallest 10 m at which every point 51 m out scores under both hamlets', not the ring's own: toward Castello's node 51/130 = 0.39 against 120/300 = 0.40 (128 m the least), toward Croce's 0.39 against 289/560 = 0.52 (at 60 m only the inner 29-43 m named it). It names the hill, the round tower, the ruin and the ring's three wall towers (5 buildings), the hamlet keeping its houses, the nearest 66 m off (no house moves up to 180 m)
  // Pontremoli's part (#24): the two peaks on their OSM nodes, each radius the median, to 10 m, over
  // 16 rays (every 22.5 degrees) of the distance out to where the built terrain stands 60 m above or
  // below the node, as Bagnone's; neither reaches a village's disc, their nearest, Ara del Cerro's
  // and Soglio's, ending 786 and 809 m off their rims. The Pieve di Sorano and the Castello di Rocca
  // Sigillina stand inside their villages' discs and name their own sites (the user's choice, issue
  // #24), as the Fortezza di Sarzanello does in Sarzana's: each disc is centred on its monument's
  // grounds and holds them with 5 m to spare, and by `districtAt`'s relative distance names what
  // stands within it, leaving the village the rest.
  { name: "Costa Ali", x: -24195.9, y: 12497.2, r: 150 }, // peak 9516586063 (1163 m; the terrain 1160): the 60 m is out in 95-305 m, median 148
  { name: "Monte Burello", x: -24142.3, y: 20876.6, r: 170 }, // peak 2570238458 (1102 m; the terrain 1090): the 60 m is out in 87-503 m, median 166
  { name: "Pieve di Sorano", x: -16014.8, y: 18959.2, r: 50 }, // OSM's Pieve di Santo Stefano (way 699298865, in the issue at (-16031, 18965)) and its walled churchyard, on the centre of the cemetery 255005833: the church's west end 30 m out, the walls 38-44 m; 100 m inside Filattiera's rim, 440 m from its node, so its rim names the pieve and the graves, and the museum 58 m off stays the village's
  { name: "Castello di Rocca Sigillina", x: -13904.5, y: 22791.8, r: 30 }, // the centre of the box of way 699299994 (the castle's unroofed walls, in the issue at (-13898, 22798)) and the ruin on its knoll (way -284275296537662), their corners 25.1 m out; 200 m inside the hamlet Rocca Sigillina's rim, 120 m from its node, the nearest house 42 m off stays the hamlet's
  // The Cisa's part (#25): the three passes' and three peaks' nodes, each radius the median, to 10 m,
  // over 16 rays (every 22.5 degrees) of the distance out to where the built terrain stands 60 m
  // above or below the node, as Bagnone's; the Santuario's disc is its church's. None overlaps a
  // village's disc: the nearest, Montelungo Terme's, ends 107 m short of the Righetto's, and the
  // Cisa's and the Santuario's nearest, Vallingasco's, 920 m from the Cisa's node to its rim. The
  // border ones are inside the play area by their 20 m disc of the mask (their nodes stand 16-23 m
  // from its edge; the Santuario's church 8 m), the discs reaching on into Emilia. Where a radius names buildings no village's disc
  // holds, the nearest rim named them before and now names them by the closer one.
  { name: "Passo della Cisa", x: -16117.4, y: 34426.7, r: 340 }, // saddle 767152113 (1041 m; the terrain 1040): the 60 m is out in 150-1135 m, median 335; its rim names the pass's houses, the Santuario's (by its own disc) and the SS62's down to the Casa cantoniera at km 55 (Vallingasco's rim, 920 m off, before)
  { name: "Santuario della Madonna della Guardia", x: -16204.5, y: 34435.9, r: 85 }, // OSM's church (way 180288931, in the issue at (-16205, 34436)) and its second unit, on the mean of the way's nodes: 16.8 m to the farthest corner, which at 85 m scores 0.198 against the Passo della Cisa's 0.210 (71.6 m of its 340 m; the pass's node is 88 m off), and 85 m is the smallest 5 m at which every corner wins by 0.01, so it names the church and the ground within about 25 m of it and leaves the pass's houses (the nearest, 70 m east) to the pass, as the Pieve di Sorano's
  { name: "Passo del Righetto", x: -16889.3, y: 32298.4, r: 420 }, // saddle 281422923 (972 m; the terrain 980; OSM's alt_name Passo del Righedo): the 60 m is out in 270-2115 m, median 423; ends 107 m short of Montelungo Terme's disc; names 7 buildings and 2 parked spots on the SS62 and its lanes no disc holds (Vallingasco's rim 6, Montelungo Terme's 2, Gravagna San Rocco's 1)
  { name: "Passo di Cirone", x: -10142.2, y: 30785.4, r: 480 }, // saddle 587068753 (1266 m; the terrain 1267): the 60 m is out in 205-2395 m, median 475; names 9 ruins and 1 parked spot of the Parma side's track (Pracchiola's rim 3 km off before)
  { name: "Passo del Brattello", x: -24415.8, y: 32947.2, r: 500 }, // saddle 577509293 (950 m; the terrain 947): the 60 m is out in 185-1500 m, median 498; names the pass's houses and barns and the SP39's (31 buildings, 2 parked spots: Bratto's rim 29, Braia's 4)
  { name: "Monte Marmagna", x: -10684.3, y: 26133.9, r: 160 }, // peak 279303167 (1852 m; the terrain 1851): the 60 m is out in 70-370 m, median 160; the summit cross
  { name: "Monte Orsaro", x: -11042.1, y: 27588.5, r: 140 }, // peak 4254283121 (1830 m): the 60 m is out in 95-265 m, median 143
  { name: "Monte Molinatico", x: -21256.8, y: 34355.8, r: 240 }, // peak 577510663 (1550 m; the terrain 1544): the 60 m is out in 105-630 m, median 235; names 4 buildings (2 houses and 2 sheds on its flank, Bratto's rim before)
  // Zeri's part (#26): the two passes' and three peaks' nodes, each radius the median, to 10 m, over
  // 16 rays (every 22.5 degrees) of the distance out to where the built terrain stands 60 m above
  // or below the node, as Bagnone's, and Lago degli Aracci on its OSM polygon. None reaches a
  // village's disc but the lake's, inside Villaggio degli Aracci's: the nearest, Aracci's, ends 1.3
  // km from the pass's rim. The border ones are inside the play area by their 20 m disc of the mask
  // (Monte Gottero's node stands 20.1 m from its edge, the Foce dei Tre Confini's 20.1, Fabei's 37.8
  // and the pass's 56.1 m), the discs reaching on into Liguria and Emilia. The issue's Zum Zeri
  // (-28790, 24263) is the node of OSM's Villaggio degli Aracci, the ski village, left to its disc;
  // the ski area, OSM's "Area Scistica Zum Zeri", is the landmark Zum Zeri (the user's choice,
  // 2026-12-11), on its polygon. Fabei's and the pass's discs, which its pistes and lifts cross, are
  // cut to the largest 5 m radius at which no point of them names the peak or the pass. Where a
  // radius names buildings no village's disc holds, the nearest rim named them before and now names
  // them by the closer one.
  { name: "Passo dei Due Santi", x: -30176.3, y: 25208.3, r: 60 }, // saddle 563870587 (1392 m; the terrain 1392.5; OSM's loc_name Zum Zeri): the 60 m is out in 205-2380 m, median 370, but its rim is cut to the largest 5 m at which no point of the ski area names the pass (see Zum Zeri below: 65 m takes 9 of the pistes' and lifts' points, 60 m none), so Zum Zeri names 18 of the 23 buildings the 370 m disc named (the pass's houses, sheds and garages), the 5 within 60 m left to the pass, and no parked spot changes name
  { name: "Foce dei Tre Confini", x: -35451.3, y: 22681, r: 310 }, // saddle 563722945 (1408 m; the terrain 1413.3): the 60 m is out in 145-920 m, median 312.5; no building or spot within 1.5 km
  { name: "Fabei", x: -30918.3, y: 24856.3, r: 15 }, // peak 622125792 (1590 m; the terrain 1590.0): the 60 m is out in 160-725 m, median 205, but the summit stands inside the ski area (see Zum Zeri below), 40 m from the chair lift's top end, so its rim is cut to the largest 5 m at which no point of the ski area names it (20 m takes a vertex of 49049390's 20 m wide upper leg, 15 m none): the summit, naming none of the 3 sheds its 210 m disc named (the lift's top buildings, now Zum Zeri's)
  { name: "Monte Colombo", x: -29351.3, y: 25388.6, r: 270 }, // peak 563887961 (1562 m; the terrain 1567.1): the 60 m is out in 140-745 m, median 272.5; no building or spot within 600 m
  { name: "Monte Gottero", x: -36120.6, y: 22395.3, r: 150 }, // peak 26863874 (1639 m; the terrain 1629.5): the 60 m is out in 85-4000 m (one ray over 4 km along the ridge), median 152.5; no building or spot within 1.9 km
  { name: "Lago degli Aracci", x: -28818.5, y: 24068.2, r: 75 }, // OSM's pond 136034709 (1168 m; the built lake 1170.4 m, 74 × 58 m), the box's centre: 75 m is the smallest 5 m at which every vertex and every 3 m point of the lake scores under Villaggio degli Aracci's disc (196 m off, 340 m) by 0.02 or more (70 m by -0.015), so it names the lake and its shore and no building or spot
  { name: "Zum Zeri", x: -30504, y: 24890, r: 470 }, // landuse=winter_sports way 334551085 "Area Scistica Zum Zeri" (the user's choice, 2026-12-11: the HUD names the pistes Zum Zeri): the smallest circle holding its 18 vertices is (-30504, 24890) and 464.9 m, taken to 470 m. Its disc names every vertex of the pistes' bands and the lifts' lines and every 5 m of the polygon's edge (map.map-test.ts), the Fabei's and the pass's discs cut to hold none of them; the pass's node stands 457 m from its centre and the summit's 416 m, each naming itself. It overlaps no village's disc (Villaggio degli Aracci's rim is 1.1 km off) and names 25 buildings and no parked spot: the 18 of the pass's and the 3 sheds of the Fabei's, and by its rim 3 of Villaggio degli Aracci's and 1 of Zeri's, standing 1.1 to 1.9 km off in the ground between
  // The coast (#13, #21): the Magra's mouth and the headland of Punta Bianca, which no village names,
  // the Roman city of Luni and Monte Bandita. Bocca di Magra, Fiumaretta, Marinella di Sarzana,
  // Montemarcello and Luni Mare are OSM villages, with discs of their own, and the Roman villa, the
  // Torre di Montemarcello and the Castello dei Vescovi di Luni stand inside those of Bocca di
  // Magra, Montemarcello and Castelnuovo Magra, left to them.
  { name: "Foce del Magra", x: -11279.5, y: -12779.5, r: 160 }, // node 1038351330, the Magra's last on the coastline (way 23497642; OSM names no element): the mouth between the jetties' heads, whose closure (ways 1379669802 and 1379669801) is 322 m; 339 m from Bocca di Magra's node, inside its 520 m disc, and it names no building or spot (the nearest building is 245 m off)
  { name: "Punta Bianca", x: -12162.7, y: -13987.1, r: 150 }, // locality 3200895827: the headland's tip, the sea 35 m east and south of it, its rocky beach (way 176721000) out to 134 m west
  { name: "Antica Città Romana di Luni", x: -8968, y: -10864, r: 250 }, // the centre of site relation 1174832 (OSM's name for it: "Luni" is the comune's town, 3.1 km north-east, and Luni Mare's), the relation's box (800 × 576 m) centred to 0.5 m: the Capitolium, the forum, the Casa dei Mosaici, the Domus degli affreschi, the national museum, the Grande Tempio (200 m) and the Teatro romano (214 m); the Anfiteatro, 389 m out, stays Portonetti's, whose rim is 334 m off. It names 87 buildings and 11 parked spots no village's disc holds (Provasco's 40, Portonetti's 34, Luni Mare's 12 and Tenuta di Marinella's 1 by their rims before)
  { name: "Monte Bandita", x: -4698.7, y: -7601.9, r: 160 }, // peak 3203018097 (572 m; the terrain 565.6): the 60 m is out in 110-445 m over 16 rays, median 160, as Bagnone's; 98.7 m inside the mask's edge (x −4600) on the Luni and Carrara ridge, so part of its disc lies past it; no building or spot within 200 m
]

/**
 * Populated places only: a `locality` (a named hillside, a field) would claim the village's
 * buildings around it. Fivizzano, Aulla, Sarzana, Arcola and Santo Stefano di Magra are OSM's towns
 * in Lunigiana's play area. A town's neighbourhoods, suburbs and quarters are villages here: OSM
 * tags Albiano Magra (1,907 people) and Sarzana's quarters so, and without them the HUD named
 * Albiano after Santo Stefano di Magra across the Magra and Sarzana's east after Caniparola, a
 * village of Fosdinovo's (issue #20).
 */
const PLACES: ReadonlySet<string> = new Set([
  "town",
  "village",
  "hamlet",
  "suburb",
  "quarter",
  "neighbourhood",
])
/** A building farther than this (m) from every village and hamlet node is no village's. */
const REACH = 600
/**
 * A town's reach (m): its streets run on past a village's, Aulla's 1.5 km up the Aulella from its
 * node. At 1000 m its disc (840 m) left 203 of the town's buildings to the Fortezza della
 * Brunella's by the nearest rim; at 1200 m (1030 m) the fortress names its hill's 21 alone.
 */
const TOWN_REACH = 1200
/** Share of a place's buildings its disc covers; the rest are outliers. */
const FIT = 0.9
/**
 * A disc's radius (m); a town's reaches past `max`, as far as its buildings (issue #19). At 400 m
 * the cap held 53 of Sarzana's part's 62 discs, and the plain's sprawl between them fell to the
 * nearest rim (the user's choice of 600 m, issue #20).
 */
const RADIUS = { min: 80, max: 600 }

/**
 * MONZONE, then a disc per OSM place outside it, in node id order, then LANDMARKS, those two lists
 * where the region's inputs reach (the box round its input parts: the L holds none of the coast's). Each building outside MONZONE goes to the
 * nearest place node within its reach (REACH, a town's TOWN_REACH); the disc covers FIT of them
 * (plus 10 m), clamped to RADIUS (a town's to its minimum alone) and rounded to 10 m.
 */
export const fitDistricts = (
  osm: Osm,
  buildings: ReadonlyArray<BuildingF>,
): Array<PlacedDistrict> => {
  if (REGION.id === "cesena")
    return [...osm.nodes.values()].flatMap((node) => {
      const [x, y] = toLocal(node.lat, node.lon)
      const name = node.tags.name
      return name !== undefined &&
        ["city", "town", "suburb", "neighbourhood", "village", "hamlet"].includes(
          node.tags.place ?? "",
        ) &&
        inPlay(x, y)
        ? [
            {
              name,
              x: r1(x),
              y: r1(y),
              r: node.tags.place === "city" ? 1000 : 500,
              place: node.tags.place!,
            },
          ]
        : []
    })
  const [x0, y0, x1, y1] = rectsBox(inputParts(REGION).flatMap((p) => p.rects))
  const reached = (ds: ReadonlyArray<District>) =>
    ds.filter(({ x, y }) => x >= x0 && x <= x1 && y >= y0 && y <= y1)
  const monzone = reached(MONZONE)
  const inMonzone = (x: number, y: number) =>
    monzone.some((d) => Math.hypot(x - d.x, y - d.y) <= d.r)
  const places = [...osm.nodes.values()].flatMap((n) => {
    const [x, y] = toLocal(n.lat, n.lon)
    const name = n.tags.name
    return PLACES.has(n.tags.place ?? "") && name !== undefined && inPlay(x, y) && !inMonzone(x, y)
      ? [{ name, x, y, place: n.tags.place!, near: [] as Array<number> }]
      : []
  })
  for (const b of buildings) {
    const [cx, cy] = centroid(b.outer)
    if (inMonzone(cx, cy)) continue
    let best: (typeof places)[number] | undefined,
      bestD = Infinity
    for (const p of places) {
      const d = Math.hypot(p.x - cx, p.y - cy)
      if (d < bestD && d < (p.place === "town" ? TOWN_REACH : REACH)) [best, bestD] = [p, d]
    }
    best?.near.push(bestD)
  }
  return [
    ...monzone.map((d) => ({ ...d, place: "hamlet" })),
    ...places.map(({ name, x, y, place, near }) => {
      near.sort((a, b) => a - b)
      const fit = Math.max(RADIUS.min, (near[Math.floor(FIT * (near.length - 1))] ?? 0) + 10)
      return {
        name,
        x: r1(x),
        y: r1(y),
        r: Math.round((place === "town" ? fit : Math.min(RADIUS.max, fit)) / 10) * 10,
        place,
      }
    }),
    ...reached(LANDMARKS),
  ]
}
