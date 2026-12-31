// The OSM waterways' sizes by name and reach, measured on the 2010 orthophoto and the LiDAR: the
// thresholds on a way's mean ground (and the Taverone's on the watercourse draining into it) where a
// stream's bed changes, and the sizes they pick (`extractWater` in features.ts reads them).
import { PLAIN } from "../sim/map/kinds.ts"
import { toLocal } from "./geometry.ts"
import type { Osm, OsmWay } from "./osm.ts"

/** Mean ground (m) below which a Lucido or Caldanella way runs on the valley floor; above it, the stream is a wooded mountain gully. */
const MAIN_BELOW = 500
/**
 * Mean ground (m) below which a Torrente Aulella way runs in its open valley bed: halfway between
 * lucido's 788514356 (282.2 m), its last way under the Tassonaro's mouth, and 788514364 (294.3 m),
 * the first of the wooded gorge above it.
 */
const AULELLA_VALLEY_BELOW = 288
/** Mean ground (m) below which the Aulella's gorge keeps its bed: above it, past its first big tributary over Casola, its floor narrows to a headwater's (LiDAR 4–6.5 m against 6–8 m). */
const AULELLA_GORGE_BELOW = 350
/** Mean ground (m) below which the Torrente Mommio keeps its bed: its floor narrows between 766 m (way 788514696) and 782 m (788514702). */
const MOMMIO_GORGE_BELOW = 775
/**
 * Mean ground (m) below which a Torrente Bardine way runs in its open valley bed: halfway between
 * fosdinovo's 790365291 (87.8 m), its last above the Fosso del Lombardello's mouth by Bardine (OSM
 * node 7389111706), and 790365292 (81.8 m), the first below it: below that mouth its gravel bed
 * widens to the Aulella valley's (a median 27 m against the trunk's 15 m above).
 */
const BARDINE_VALLEY_BELOW = 85
/**
 * Mean ground (m) below which a Torrente Bardine way carries the Bardinello's water: halfway between
 * 797861302 (141.0 m), its first below the Bardinello's mouth (node 7462482431), and 797861301
 * (149.5 m), its 3.6 km² head down from the Canale del Vezzanello.
 */
const BARDINE_BED_BELOW = 145
/**
 * Mean ground (m) below which a Torrente Bardinello way runs in the Bardine's gravel bed: halfway
 * between 797861257 (150.4 m), its first below the Torrente Pesciola's mouth (node 7462482051, 33
 * km² there), and 797861254 (156.9 m, 15 km²), its last above it.
 */
const BARDINELLO_BED_BELOW = 154
/**
 * Mean ground (m) below which the Torrente Bardinello is a wooded torrent: halfway between 797860930
 * (265.7 m), its first below the Canale Caldia's mouth (node 7462477158), where it drains 9.3 km²
 * and its LiDAR floor widens from a headwater's 6 m to the wooded torrents' 7-7.5 m, and 797860907
 * (268.9 m, 7.0 km²).
 */
const BARDINELLO_GORGE_BELOW = 267
/**
 * Mean ground (m) below which a Torrente Osca way runs on its open gravel fan: halfway between
 * aulla's 789355086 (110.9 m), its last in closed woods, and 789355090 (109.0 m), its first below
 * an unnamed stream's mouth (OSM node 7380642386), where its bed opens.
 */
const OSCA_FAN_BELOW = 110
/**
 * Mean ground (m) below which the Torrente Osca is a wooded torrent: halfway between 789355149
 * (253.5 m), its first below the Canale di Borra Grande's mouth (node 7380643617), which takes it
 * from 4.9 to 7.4 km² and widens its LiDAR floor from a headwater's 6.5 m to 16-17 m, and 789355154
 * (269.3 m).
 */
const OSCA_GORGE_BELOW = 261
/**
 * Mean ground (m) below which a Torrente Penolo way runs on its open gravel fan: halfway between
 * 789354987 (89.6 m), its first below the Canale della Zoppa's mouth (node 7380640243, 12.9 km²),
 * where its gravel opens, and 789355011 (95.8 m), its last in a 5-9 m rocky bed.
 */
const PENOLO_FAN_BELOW = 93
/**
 * Mean ground (m) below which the Torrente Penolo is a wooded torrent: halfway between 789354799
 * (199.3 m), its first below an unnamed stream's mouth (node 7380637631, 8.3 km²), where its LiDAR
 * floor widens from a headwater's 4-6 m to 7-10 m, and 789354800 (204.3 m, 7.7 km²).
 */
const PENOLO_GORGE_BELOW = 202
/**
 * Mean ground (m) below which a Torrente Amola way runs on its open gravel fan across the plain:
 * halfway between sarzana's 206634001 (117.7 m), its one way from its source at (-13276, -153) to
 * the foot of its hills at (-14524, -3411), and 917637857 (36.9 m), its first on the plain, where
 * the NC5's riverbed widens from a 3-10 m channel to 15-30 m.
 */
const AMOLA_FAN_BELOW = 77
/**
 * Mean ground (m) below which a Torrente Amola way runs in its banked channel to the Magra: halfway
 * between 238383122 (29.3 m), its last on the fan, and 238383121 (14.6 m), whose NC5 channel is
 * 4.8-7.3 m (OSM's est_width 3.5).
 */
const AMOLA_CHANNEL_BELOW = 22

/**
 * Mean ground (m) below which a Torrente Bagnone way runs in its open valley bed: halfway between
 * bagnone's 791686499 (295.4 m), its last way above the Torrente Redivalle's mouth (OSM node
 * 7401262182, which takes it from 28 to 45 km²), and 791686470 (281.2 m), the first below it.
 */
const BAGNONE_VALLEY_BELOW = 288
/**
 * Mean ground (m) below which the Torrente Bagnone is a wooded torrent: halfway between 791686823
 * (901.8 m, 2.5-3.0 km²), its last way above the Canale di Paitino's mouth (node 7401257538), and
 * 791686819 (838.2 m, 5.5 km²), the first below it; above, it is a named stream's.
 */
const BAGNONE_WOODED_BELOW = 870
/**
 * Mean ground (m) below which the Torrente Redivalle runs in an open gravel bed: halfway between
 * 791686782 (444.1 m, 4.4-4.5 km²), its last way above the Torrente Fiumenta's mouth (node
 * 7401262958), and 791686760 (423.9 m, 7.9-8.0 km²), the first below it, where its canopy opens.
 */
const REDIVALLE_OPEN_BELOW = 434
/**
 * Mean ground (m) below which the Torrente Redivalle is a wooded torrent: halfway between 791686950
 * (720.1 m), its last way with LiDAR ground, where its floor is 12 m wide (median, 15 stations),
 * and 791686986 (805.4 m), the first wholly on the 10 m DTM, whose cells show no channel.
 */
const REDIVALLE_WOODED_BELOW = 763
/**
 * Mean ground (m) below which the Torrente Acquetta is a wooded torrent: halfway between 791686856
 * (627.4 m), its last way over LiDAR ground, and 791686875 (668.5 m), the first over the 10 m DTM.
 */
const ACQUETTA_WOODED_BELOW = 648
/**
 * Watercourse (km) draining into a Torrente Taverone way (`upstreamKm`) from which it runs in the
 * river's bed, down from the heads of Comano's part (issue #23): halfway between 790836628 (34.3 km,
 * 7.0 km²), its last in a bed that shows 20 m of boulders under the road at 790836604 (-2070, 18189,
 * 8.0 km²), and 790836648 (29.6 km, 6.3 km²), the first above the Canale Ferneda's mouth, under
 * closed canopy. Above it the Taverone is a named stream's (4 m of bed in the gaps at 0.1-6.3 km²):
 * its east branch above the Torrente Luscignano's mouth at Comano too, from 790837435 (26.7 km,
 * 6.3 km²) up, where the river's bed stops at 790837413 (68.2 km, 15.7-16.4 km²) below it. A mean
 * ground cannot part the two branches: the east one's ways of 3.9-6.3 km² lie at 526-706 m, no
 * higher than the north one's 790836628 of 7.0 km² (707 m).
 */
const TAVERONE_BED_NETWORK = 32
/**
 * Mean ground (m) below which a Torrente Rosaro stream way is a wooded torrent: halfway between
 * 790403970 (1,006.2 m, 5.4 km²), the last way over 5 km² of the two heads' meeting, and 790403977
 * (1,046.6 m, 1.7 km²), the first way of the heads above it (issue #23): under closed canopy,
 * with a rocky bed of 5 m in the gap at 790403967 (6235, 14968).
 */
const ROSARO_WOODED_BELOW = 1026
/** The Torrente Parmignola's names in OSM: the regional border, a 5 m channel between its banks on the NC5 along its whole course (median of 146 sections, 4.6-5.5 m by reach). */
const PARMIGNOLA: ReadonlySet<string | undefined> = new Set(["Torrente Parmignola", "Parmignola"])

/**
 * Mean ground (m) below which a Torrente Gordana way runs in its open gravel bed: halfway between
 * pontremoli's 788274457 (275.3 m), the last way of its loop with a bed (stations of 15.8, 6.8
 * and 6.5 m), and 788274458 (277.9 m), the first closed by canopy (3.5 km² there).
 */
const GORDANA_BED_BELOW = 276.6
/**
 * Mean ground (m) from which a Torrente Gordana way runs in its open gravel bed again, in Zeri's
 * valley (issue #26): halfway between zeri's 788274091 (488.6 m, 33 km²), the last way of the gorge
 * under closed canopy, and 788274102 (508.6 m), the first where the 2023 orthophoto shows a bed.
 * The gorge's ways below it keep a named stream's 4 m.
 */
const GORDANA_OPEN_ABOVE = 498.6
/**
 * Mean ground (m) below which a Torrente Caprio way runs in its open gravel bed at its mouth, in
 * the OSM river polygon there: halfway between pontremoli's 791685039 (173.5 m, 36 km²) and
 * 791685031 (203.7 m, 31.5 km²), the first of its wooded course.
 */
const CAPRIO_MOUTH_BELOW = 188.6
/**
 * Mean ground (m) below which a Torrente Teglia way is a wooded torrent (7-16 km²): halfway between
 * pontremoli's 793968760 (331.9 m), where its stem turns up towards the Bacino della Rocchetta, and
 * 793968752 (350.7 m, 55 m long), its last way before the lake's tail (352.9 m); above, in the
 * lake's own water and the head's 0.5-3.6 km², it is a named stream.
 */
const TEGLIA_WOODED_BELOW = 341.3

/**
 * Mean ground (m) from which a Torrente Verde way is a headwater under closed canopy, a named
 * stream (issue #25): halfway between cisa's 788545908 (989.6 m, its first with an open boulder bed
 * of 10 m) and 788545899 (1,017.1 m, 1.5 km² there), the last of the four above it, which run under
 * the beech and fir (5 of the 6 sections the 2010 photo shows are under canopy, the sixth a 5 m gap).
 */
const VERDE_HEAD_ABOVE = 1003
/**
 * Mean ground (m) from which a Torrente Verde way runs the open boulder bed of Zeri's part (issue
 * #26), the Rosaro's class, and below which it keeps the wide boulder bed of Grondola's valley:
 * halfway between 788546026 (792.6 m), the last way of the wide bed (15 and 20 m on two readings),
 * and 788546018 (807.4 m, 8 m).
 */
const VERDE_OPEN_ABOVE = 800
/**
 * Mean ground (m) from which a Torrente Verde way runs in the wide boulder bed of Grondola's and
 * Guinadi's valley (issue #25), and below which it keeps Pontremoli's: halfway between pontremoli's
 * 788545716 (303.7 m, the way over the seam, sized there) and cisa's 788545732 (312.1 m), the first
 * wholly on this side.
 */
const VERDE_WIDE_ABOVE = 308
/**
 * Mean ground (m) from which a Fiume Magra way is the upper river's wooded torrent (issue #25):
 * halfway between pontremoli's way 86161807 (180.0 m), which runs 28 km from Previdè to Aulla's
 * Magra as one piece with one mean ground and keeps the river's 25 m, and cisa's 789857904
 * (381.6 m), the last of the 40 ways of its headwaters.
 */
const MAGRA_WOODED_ABOVE = 281
/**
 * Mean ground (m) below which a Torrente Magriola way is a wooded torrent and above which a named
 * stream (issue #25): halfway between cisa's 788546523 (636.5 m, 6.4 km²), the last way under
 * closed canopy, and 788546406 (585.8 m, 7.9 km²), the first where the canopy opens, as the Teglia's
 * wooded 7-16 km² over its named heads.
 */
const MAGRIOLA_WOODED_BELOW = 611
/**
 * Mean ground (m) below which a Torrente Magriola way runs in an open gravel bed: halfway between
 * cisa's 788546038 (391.1 m, 14.1 km²) and 788546033 (379.4 m), the first below the tributary that
 * takes it to 18.5 km².
 */
const MAGRIOLA_BED_BELOW = 385
/**
 * Mean ground (m) from which that gravel bed is the Magriola's own, and below which it runs on the
 * Magra's gravel and keeps pontremoli's named stream's 4 m: halfway between 788545725 (276.5 m) and
 * 788545700 (271.6 m), the first of the two last ways above the Magra.
 */
const MAGRIOLA_OWN_BED_ABOVE = 274
/** A wooded torrent's size (`wooded` below), for a river kind that would otherwise take a river's depth. */
const WOODED_TORRENT = { w: 6, bed: 4, depth: 1.5 } as const

/**
 * Water width, gravel-bed half-width and depth, m, from the way's name, kind, mean ground `z`
 * (LiDAR, over its vertices) and the km of watercourse draining into it, `upstream` (`upstreamKm`;
 * the Taverone's alone reads it). The rivers are measured on the 2010 orthophoto: the Aulella runs in
 * a 25-35 m gravel bed at Gragnola (a wooded 10 m channel at Codiponte), the Lucido in a 22 m one
 * below Monzone, the Rosaro in a 10-28 m one (median 13-15 m, its water 2-8 m) from Fivizzano to
 * Soliera. The Bardine runs in an 18-47 m one (median 27 m, its water 4-18 m, median 10) from
 * Bardine to the map's edge, as wide as the Aulella; above, from the Bardinello's mouth, and the
 * Bardinello below the Pesciola's, in a 6-32 m one (median 15 m, its water 2.5-12 m, upper quartile
 * 7), as the Rosaro (issue #18). The Taverone runs in a 6-55 m one (median 17 m, its water 4-10 m,
 * median 5) from the map's north edge to the Magra, as the Rosaro: its top 1.5 km, a wooded 6-11 m
 * rocky bed, is of its one way 700556145 above (-12205, 7165) and takes its class (issue #19). The
 * Aulella keeps its valley bed down to Aulla: 8-21 m of water (median 11) in a 15-45 m bed (median
 * 30) from Fivizzano's west edge to x -8164, where the OSM river polygon draws its bed. The Osca and
 * the Penolo below their woods spread 8-47 m of gravel (median 28-32) round little water: the Osca's
 * 2.5-4.5 m, the Penolo's dry on both flights but at the head of its fan, where the 2010 one shows a
 * 12 m pool and a 7-14 m channel at (-15329, 8657) and (-15226, 8552). Their water is a named
 * stream's, their gravel the valley bed's (`fan`). The Fiume Magra's water is 18-37 m wide (median
 * 25) on both flights from Barbarasco to below the Aulella's mouth, in a gravel bed of 29-282 m that
 * the OSM river polygon draws and carves over its whole course on the map: its line takes the water
 * alone, as Cesena's rivers do between their banks. The Lucido's Vinca branch and the Caldanella (from Equi) are the
 * main streams on the valley floor (5-16 m of open marble gravel below 400 m). The Aulella's gorge
 * above the Tassonaro's mouth, the Rosaro above Fivizzano, the Mommio, the Bardinello above the
 * Pesciola's mouth and the Torrente Pesciola, all its drawn course (8.9-18 km²), are torrents of
 * 9-49 km² in closed woods, whose canopy gaps show 3-10 m of bed over a LiDAR floor of 7-7.5 m
 * (`wooded`, issue #17). The Pesciola's gaps on the 2010 orthophoto show 7 m of bed at 797860993
 * (-6064, -1211), 8 m at 797861030 (-6281, -698) and 797861109 (-6485, -9), 10 m at 797861231
 * (-5916, 1052) and 7 m at 797861233 (-5550, 1172), over a LiDAR floor of a median 8-9 m: at its
 * mouth it drains 18 km² to the Bardinello's 15 (issue #18). Above Vinca the Lucido runs in a
 * beech-wood gully with only 3-6 m of bed showing, like the other named streams (4 m); unnamed ones
 * are 2 m. In Liguria, where Regione Toscana's recent photos stop, the widths are read on the
 * NC5's watercourses (Area bagnata di corso d'acqua and Alveo, 1:5000: M2052 layers L6896, L6919
 * and L6920), each a channel between its banks (issue #20). The Vara's is 12-139 m across its
 * channels (median 34) at 17 sections from the play area's north edge to Fornola, in a gravel bed
 * of 100-290 m that its OSM river polygon draws and carves all its course on the map: as the
 * Magra's, its line takes the water alone. The Amola on the plain, from the foot of its hills to
 * 238383122, crosses a riverbed of 15-30 m (median 20) round a 5.8-24 m channel (median 8), 18-25 m
 * of bright gravel on the 1978 flight: a fan's. The Durasca, 11.0 km² across the play area's west
 * edge and 13.5 at the Vara, runs in a 4.3-12.8 m channel between its banks (median 8) down to
 * x -21085 and a 10.5-18 m one (median 15) below, over a LiDAR floor of 12-21 m: a wooded
 * torrent's, as the Pesciola's. The Canale Lunense is a lined channel 3.3-6.3 m between its walls
 * (median 5.3, 80 sections; OSM tags its Sarzana stretches width=8), 4-7 m of water on the 2010
 * orthophoto by Albiano. The Calcandola keeps a named stream's 4 m: its LiDAR floor in Fosdinovo's
 * woods is a headwater's (median 6 m), and on its fan the OSM river polygon draws the 10-40 m of
 * gravel the 2010 flight shows dry but for a 2-4 m channel; so does the Amola in its hills (a
 * 3-10 m channel, median 6) and to the Magra (4.8-7.3 m, median 6.7). The depths are the classes'
 * own, as no photo shows them and Liguria's DTM, 5 m cells of whole metres interpolated from the
 * NC5's heights, shows none of these channels. The Torrente Bagnone runs in a gravel bed of 13-26 m
 * (median 17, 9 sections on the 2010 orthophoto; the LiDAR floor 1 m over its thalweg 19 m, 40
 * stations) from the Redivalle's mouth to the Magra, its water 2-4 m (median 3): a river's depth
 * (issue #22). Above, to the Canale di Paitino's mouth, it is a wooded torrent of 9-45 km²: canopy
 * gaps show 3-6 m of bed over a LiDAR floor of 11 m (median, 43 stations). The Torrente Redivalle
 * below the Fiumenta's mouth runs in an open gravel bed of 7-15 m (median 10, 6 sections) round
 * 1-3 m of water, and is wooded above it to where the LiDAR ends; the Torrente Acquetta is wooded
 * under the 10 m DTM's reach, its canopy gaps showing 2-8 m of bed over a floor of 13 m. The
 * Torrente Taverone above Bagnone's seam (issue #23, Comano's part) runs in the river's class from
 * its lower reach up to where 32 km of watercourse drain into it: on the 2023 orthophoto (20 cm,
 * rt_ofc.5k23.32bit, read with a 5 m ruler across the stream, about 2 m a reading) its beds read
 * 12-25 m of gravel (median 22, 4 of 6 sections open) in the 21-30 km² below 450 m, and 7-25 m
 * (median 14, 5 of 6) above it (5-28 m, median 18, 5 of 6 open on the 2010 flight), round 3-6 m of
 * water; its branch from the north, 15-17 km² under closed
 * canopy at 390-520 m, shows 5-6 m at 2 of 6, over a LiDAR floor like the main stem's, 11 m (median,
 * 12 stations below 460 m) and 13 m (43 between 460 and 700 m). Its heads above the threshold show
 * 3-8 m of rocky bed (median 4, 5 of 12 sections, the rest hidden): a named stream's. So does its
 * east branch above the Torrente Luscignano's mouth at Comano: closed canopy at 29 of 30 sections
 * 100 m apart from 6.3 down to 3.4 km² on the 2023 flight (a 3-4 m glimpse of rock at 790837447),
 * and 3-6 m of rocky bed (median 4) at 10 of them on the 2010 one, the canopy hiding the rest. The
 * Torrente Rosaro above y 13000 keeps the wooded torrents' class up to 1,026 m of mean ground: its
 * 5-13 km² show 6-8 m of bed (median 8) in the canopy's gaps at 3 of 7 sections and a 28 m gravel
 * bar at a fourth, over a LiDAR floor of 15 m (median, 21 stations at 700-1,000 m); its heads of
 * 1.4-3.4 km² above show 5 m at one of 5 sections over a floor of 10 m (13): a named stream's.
 * In Pontremoli's part (issue #24) the 2010 orthophoto is read in sections across each line (the
 * gravel's span, 90 m across at most, the water inside it where it shows): the Gordana's open bed is
 * 5.5-26 m (median 13, 18 of 20 sections; the 2 others lie under canopy) from the Magra up to its
 * loop west of Pontremoli (x -22900...-22400), the Rosaro's class; the Verde's is 1.8-47 m beside
 * one of 80 m at (-21393, 25260) (median 13, 19 of 21 sections) all its course on the map, the same;
 * the Caprio's at its mouth, in its river polygon, 15 and 21 m (2 of 3 sections), the same. The
 * Caprio above it (10-31 km²) and the Teglia (7-16 km² to the Bacino della Rocchetta) are wooded
 * torrents as the Pesciola's: of the Teglia's 27 sections 6 stand in a canopy gap, showing 1.8-12.5
 * m of gravel (median 5.7), and of the Caprio's 16 one shows 3.8 m. The Monia (2.6-11.5 km²) keeps
 * a named stream's 4 m: of 21 sections one shows a bed, on the Magra's gravel at its mouth; the
 * Magriola's one way, 193 m at the part's north edge, runs on the Magra's own gravel (8-31 m of it,
 * 3 sections) and keeps it too. The Fiume Magra is one way across the whole part, so one mean
 * ground and one pair: its 25 m of water stands as before and its bed is the OSM river polygon's,
 * which stops at y 24709, 1.3 km short of the part's north edge; the orthophoto's gravel is 10-15
 * m wide at Pontremoli's old town and over 100 m from Groppoli to Villafranca (17 sections).
 * In the Cisa's part (issue #25) the same 2010 orthophoto is read at 4 px a metre in sections
 * 80 m across (the gravel's span, the water inside it where it shows), 100 m or more apart along
 * each stream's built line. The Torrente Verde runs a boulder bed of 8-60 m
 * (median 20, 22 sections at 308-1,003 m of mean ground, 2 more hidden) round 2-8 m of water
 * (median 4.5) from Guinadi's valley down to the seam, wider than its 7 m bed of Pontremoli's
 * part (median 13): the bed's half-width is 10 m there; its four heads above 1,003 m, 0.2-1.5 km²
 * under closed canopy, show a 5 m gap at one of 6 sections (3 more lie past the photo's edge): a
 * named stream's. The Fiume Magra is a wooded torrent from its source (7-21 km²) to Previdè,
 * its 22 sections at 392-696 m showing 5-10 m of rocky bed (median 6) at 6, the others under
 * canopy: the Pesciola's class; its last way, 789857904, opens to 15-25 m of gravel round 4-5 m of
 * water at the bridge of Previdè (3 sections), and from there the one way 86161807 runs a rocky
 * bed of 8-15 m (10, 12, 10 and 8 m at 4 of its 5 sections over its first 5 km in this part, one
 * under canopy), but it is one piece with one mean ground, so it keeps the river's 25 m. The Torrente Magriola is closed canopy over its
 * heads (8 sections at 611-880 m, a 4 m gap at one): a named stream's; a wooded torrent from 7.9
 * km² down to the tributary at (-19494, 28381) (13 sections at 385-611 m, 6-10 m of bed, median 8,
 * at 5); and a gravel bed below it, to the Magra's own gravel at its last two ways, of 15-25 m at
 * 9 of 17 sections at 274-385 m (median 20, the others hidden) round 3-6 m of water (median 4), but
 * of 5-17 m at 8 of 19 more, an independent re-measure's (median 12): the bed varies along the
 * reach, so it takes the 7 m half-width between the two medians, the lower Verde's class.
 * In Zeri's part (issue #26) the 2023 orthophoto (20 cm, rt_ofc.5k23.32bit) is read at 4 px a metre
 * in sections 80 m across, the gravel's span and the water inside it where it shows. The Torrente
 * Gordana's 9 sections at 376-489 m of mean ground, its gorge under 33-44 km², lie under closed
 * canopy at 8, a 5 m rocky gap at the ninth: a named stream's, as in Pontremoli's part; from 508.6
 * m up, in the valley below Zeri, 13 of its 16 sections show 6-20 m of boulders and gravel (median
 * 12, the other 3 hidden) round 3-5 m of water: the open bed's class, 7/7/2.5. The Torrente
 * Teglia's 9 sections at 445-575 m (4-13 km²) show 4-6 m of rock at 4 (median 5), the rest hidden:
 * a named stream's, so its class is unchanged. The Torrente Verde's boulder bed narrows above 800 m
 * of mean ground, where 8 sections at 807-988 m read 8-28 m (median 13) and 6 of them, read again
 * by a second reader, 8-22 m (median 16), round 3-6 m of water, against the 20 m median of its wide
 * bed below: the open bed's class, 7/7/2.5, as its lower course in Pontremoli's part. Its heads
 * above 1,003 m show one 8 m gap, a
 * fall's rock, at 8 sections (1,056-1,398 m), the others under canopy: a named stream's.
 * Two of Cesena's torrents bring 129 and 47 km² to its rivers with no banks in OSM, and are read on
 * the 5 m DTM, in sections 60 m apart. The Borello's floor is 10 m wide within 0.5 m of its lowest
 * point and 18 m within 1 m (medians of 177 sections), under steep banks: a channel 12 m between
 * them with no gravel beside it. At 4 m a yearly spate would run over its road bridges, and the
 * lower Lucido's 22 m bed cut 9 m away under a house 11 m off its line by its mouth. The Mazzocco's
 * is 28 and 70 m (78 sections): the lower Lucido's class.
 */
export const waterSize = (
  name: string | undefined,
  kind: "river" | "stream",
  z: number,
  upstream: number,
  waterway?: string,
): { readonly w: number; readonly bed: number; readonly depth: number } => {
  if (
    (name === "Torrente Aulella" && z < AULELLA_VALLEY_BELOW) ||
    (name === "Torrente Bardine" && z < BARDINE_VALLEY_BELOW)
  )
    return { w: 12, bed: 13, depth: 2.5 }
  if (name === "Torrente Bagnone" && z < BAGNONE_VALLEY_BELOW) return { w: 4, bed: 9, depth: 2.5 }
  if (name === "Torrente Redivalle" && z < REDIVALLE_OPEN_BELOW) return { w: 3, bed: 5, depth: 1.5 }
  if ((name === "Fiume Magra" && z < MAGRA_WOODED_ABOVE) || name === "Fiume Vara")
    return { w: 25, bed: 13.5, depth: 2.5 }
  if (name === "Fiume Magra") return WOODED_TORRENT
  if ((name === "Torrente Lucido" && kind === "river") || name === "Torrente Mazzocco")
    return { w: 14, bed: 11, depth: 2.5 }
  if (name === "Torrente Borello") return { w: 12, bed: 6, depth: 2.5 }
  if (name === "Torrente Verde" && z >= VERDE_WIDE_ABOVE && z < VERDE_OPEN_ABOVE)
    return { w: 7, bed: 10, depth: 2.5 }
  if (
    (name === "Torrente Rosaro" && kind === "river") ||
    (name === "Torrente Taverone" && upstream >= TAVERONE_BED_NETWORK) ||
    (name === "Torrente Verde" && z < VERDE_HEAD_ABOVE) ||
    (name === "Torrente Magriola" && z >= MAGRIOLA_OWN_BED_ABOVE && z < MAGRIOLA_BED_BELOW) ||
    (name === "Torrente Gordana" && (z < GORDANA_BED_BELOW || z >= GORDANA_OPEN_ABOVE)) ||
    (name === "Torrente Caprio" && z < CAPRIO_MOUTH_BELOW) ||
    (name === "Torrente Bardine" && z < BARDINE_BED_BELOW) ||
    (name === "Torrente Bardinello" && z < BARDINELLO_BED_BELOW)
  )
    return { w: 7, bed: 7, depth: 2.5 }
  const fan =
    (name === "Torrente Osca" && z < OSCA_FAN_BELOW) ||
    (name === "Torrente Penolo" && z < PENOLO_FAN_BELOW) ||
    (name === "Torrente Amola" && z < AMOLA_FAN_BELOW && z >= AMOLA_CHANNEL_BELOW)
  if (fan) return { w: 4, bed: 13, depth: 1.5 }
  const main = (name === "Torrente Lucido" || name === "Torrente Caldanella") && z < MAIN_BELOW
  const wooded =
    (name === "Torrente Aulella" && z < AULELLA_GORGE_BELOW) ||
    (name === "Torrente Rosaro" && z < ROSARO_WOODED_BELOW) ||
    (name === "Torrente Mommio" && z < MOMMIO_GORGE_BELOW) ||
    (name === "Torrente Bardinello" && z < BARDINELLO_GORGE_BELOW) ||
    name === "Torrente Pesciola" ||
    (name === "Torrente Osca" && z < OSCA_GORGE_BELOW) ||
    (name === "Torrente Penolo" && z < PENOLO_GORGE_BELOW) ||
    name === "Durasca" ||
    (name === "Torrente Bagnone" && z < BAGNONE_WOODED_BELOW) ||
    (name === "Torrente Redivalle" && z < REDIVALLE_WOODED_BELOW) ||
    (name === "Torrente Acquetta" && z < ACQUETTA_WOODED_BELOW) ||
    (name === "Torrente Teglia" && z < TEGLIA_WOODED_BELOW) ||
    name === "Torrente Caprio" ||
    (name === "Torrente Magriola" && z >= MAGRIOLA_BED_BELOW && z < MAGRIOLA_WOODED_BELOW)
  // A `waterway=canal` on the plain (PLAIN, the Luni plain's 0-5 m, issue #21) is 4 m between its
  // banks on the NC5 (median of 360 sections along 37 ways, 2.8-7.2 m between the 10th and the 90th
  // percentile), where a ditch there, whose channel the NC5 draws at half its sections, keeps the
  // 2 m of the streams in the hills.
  const plainCanal = waterway === "canal" && z < PLAIN
  const w = main
    ? 8
    : wooded
      ? 6
      : name === "Canale Lunense" || PARMIGNOLA.has(name)
        ? 5
        : name === undefined && !plainCanal
          ? 2
          : 4
  return {
    w,
    bed: Math.max(w / 2 + 1, 3),
    depth: kind === "river" ? 2.5 : main || wooded ? 1.5 : 1,
  }
}

/**
 * The km of watercourse draining into each of `ways` (OSM's waterways, each flowing from its first
 * node to its last), the way itself included: every way ending at one of its nodes but its last, and
 * theirs, each counted once, so the water above a braid's two arms counts once.
 */
export const upstreamKm = (osm: Osm, ways: ReadonlyArray<OsmWay>): ((way: OsmWay) => number) => {
  const km = new Map<string, number>(),
    into = new Map<string, Array<OsmWay>>()
  for (const way of ways) {
    const at = way.nds.map((id) => {
      const n = osm.nodes.get(id)!
      return toLocal(n.lat, n.lon)
    })
    let m = 0
    for (let k = 1; k < at.length; k++)
      m += Math.hypot(at[k]![0] - at[k - 1]![0], at[k]![1] - at[k - 1]![1])
    km.set(way.id, m / 1000)
    const end = way.nds.at(-1)!
    into.set(end, [...(into.get(end) ?? []), way])
  }
  return (way) => {
    const seen = new Set([way.id]),
      open = [way]
    let total = 0
    for (let w = open.pop(); w !== undefined; w = open.pop()) {
      total += km.get(w.id)!
      for (const id of w.nds.slice(0, -1))
        for (const up of into.get(id) ?? [])
          if (!seen.has(up.id)) {
            seen.add(up.id)
            open.push(up)
          }
    }
    return total
  }
}
