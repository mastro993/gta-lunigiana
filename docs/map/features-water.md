# Features: how the water is measured

## The coast's widths

The coast's widths (issue #21) are read on the NC5's watercourses, as Sarzana's: the layers L6896
(area bagnata), L6919 and L6920 (alveo) over the part's box, fetched for the measure and not
pinned, cut by a 40 m comb of 80 m sections square to every piece of the part's 265 waters: 2,161
sections, 984 of them over a drawn channel; the channel between the banks is the run of polygon
across the line nearest it within 6 m (sections without one are narrower than the NC5 draws, about
2 m). Canals measured 4.0 m (median of 360 drawn sections); by the D8's catchment the drawn
channels' medians run 3.0–5.2 m with no order (3–5 km² 3.8 m, 5–8 km² 5.2, 8–12 km² 3.0, 12–25 km² 5.0: one way, 135653587, 3.5–6.25 m for its first 12 km and 8–24 m in the
last 300 m before the Magra): no trend with the km of watercourse OSM maps upstream (4.4 km 3.75
m, 13 km 5.0 m), so one class. The estuary (OSM relation 21151807, `water=river`) is 124–340 m
across its polygon (median 170 m, 24 sections 250 m apart along the Magra's line below y −8183,
`water.map-test.ts`), but the Magra is one OSM way from Aulla to the sea and `w` one number a way,
and a reach of 85 m across would pass the tile's halo (`HALO`, 32 m, which a river lies whole in,
[water.md](../water/depth-current.md)), so the line keeps the Magra's 25 m for its carve and its
reach, and the width of its water in the polygon is a table per vertex of its own
(`Water.span`, [The flow width of a river polygon's waterways](water-areas.md#the-flow-width-of-a-river-polygons-waterways)).

## Where the classes part

A way's class comes from its mean LiDAR ground over its vertices (over each piece's, where the
play area's outline cuts it), so water is
extracted once the terrain is loaded. The Taverone's comes from the km of watercourse OSM maps
draining into the way instead (`upstreamKm`: the way, every way ending on one of its nodes but its
last, and theirs, each once), a measure of its basin the build has before the catchments, which
read the carved water.

### Lucido, Caldanella and the wooded torrents

The Vinca branch shows 6–11 m of open marble gravel below
250 m and 4–6 m up to 400 m; from 500 m its bed is under closed canopy. Its way from the source
under the Garnerone down to Vinca (mean 826 m) is a beech-wood gully with 3–6 m windows of bed,
so it gets 4 m. The Caldanella runs 15–16 m between walls at Equi and 5–9 m of boulders down to
Monzone. The Solco di Equi (dry, 5–7 m of gravel in the gorge) and the other named streams keep
4 m. The wooded torrents' canopy gaps show 3–10 m of bed over a LiDAR floor of 7–7.5 m (issue
#17). The Pesciola, the larger branch where it meets the Bardinello (its last way 797861233 ends
with 17.98 km² against the Bardinello's 14.96, which is drawn 6 m), runs under closed canopy all
its course, and the 2010 orthophoto's gaps show 7 m of bed at 797860993 (−6064, −1211), 8 m at
797861030 (−6281, −698) and 797861109 (−6485, −9), 10 m at 797861231 (−5916, 1052) and 7 m at
797861233 (−5550, 1172), over a LiDAR floor of a median 8–9 m (issue #18): a wooded torrent's,
which it joins by its name, as the Rosaro's streams do, since a rule by catchment alone would
widen the Aulella above 350 m and the Mommio above 775 m, measured narrow. The Aulella's 288 m
lies halfway between way 788514356 (282.2 m), its last under the Tassonaro's mouth, and 788514364
(294.3 m), the first of the gorge above it; past its first big
tributary over Casola, at 350 m, its floor narrows to a headwater's (LiDAR 4–6.5 m against 6–8 m),
and the Mommio's between 766 m (way 788514696) and 782 m (788514702).

### Bardine and Bardinello

The Bardine's classes part
at its tributaries' mouths (issue #18): its 85 m lies halfway between way 790365291 (87.8 m), its
last above the Fosso del Lombardello's mouth, and 790365292 (81.8 m), the first below it, where
its gravel bed widens to the Aulella valley's (a median 27 m against 15 m above; its LiDAR floor
17.5 m, the Aulella valley's 15.5); its 145 m between 797861302 (141.0 m), its first below the
Bardinello's mouth, and 797861301 (149.5 m), its 3.6 km² head; the Bardinello's 154 m between
797861257 (150.4 m), its first below the Torrente Pesciola's mouth (33 km² there), and 797861254
(156.9 m, 15 km²); and its 267 m between 797860930 (265.7 m), where the Canale Caldia brings it
to 9.3 km² and its LiDAR floor widens from a headwater's 6 m to the wooded torrents' 7–7.5 m, and
797860907 (268.9 m, 7.0 km²). On the 2010 flight the Bardinello's wooded reach is under closed
canopy at 9 of 14 sections, its gaps showing 3–9 m of bed over a LiDAR floor of 7 m. The 2023
orthophoto shows the Bardine narrower than the 2010 one, its bars grown over: 6–10 m of water in
a 6–25 m bed below Bardine, 3–8 m in a 5–12 m one above.

### Osca and Penolo

The Osca's and the Penolo's classes part
at their tributaries' mouths too (issue #19): the Osca's 110 m between 789355086 (110.9 m), its
last in closed woods, and 789355090 (109.0 m), its first below an unnamed stream's mouth (node
7380642386), where its bed opens; its 261 m between 789355149 (253.5 m), its first below the
Canale di Borra Grande's mouth (node 7380643617), which takes it from 4.9 to 7.4 km² and widens
its LiDAR floor from a headwater's 6.5 m to 16–17 m, and 789355154 (269.3 m); the Penolo's 93 m
between 789354987 (89.6 m), its first below the Canale della Zoppa's mouth (node 7380640243,
12.9 km²), where its gravel opens, and 789355011 (95.8 m), its last in a 5–9 m rocky bed; its
202 m between 789354799 (199.3 m), its first below an unnamed stream's mouth (node 7380637631,
8.3 km²), where its LiDAR floor widens from a headwater's 4–6 m to 7–10 m, and 789354800 (204.3
m, 7.7 km²). The lower Aulella keeps the valley class down to Aulla.

### Bagnone, Redivalle and Acquetta

The Bagnone's classes part
at its tributaries' mouths and at the LiDAR's end (issue #22): the Bagnone's 288 m lies halfway
between 791686499 (295.4 m), its last way above the Redivalle's mouth (node 7401262182, which
takes it from 28 to 45 km²), and 791686470 (281.2 m), its first below it, and its 870 m between
791686823 (901.8 m, 2.5–3.0 km²), its last above the Canale di Paitino's mouth (node
7401257538), and 791686819 (838.2 m, 5.5 km²); the Redivalle's 434 m between 791686782 (444.1 m,
4.4–4.5 km²), its last above the Fiumenta's mouth (node 7401262958), and 791686760 (423.9 m,
7.9–8.0 km²), where its canopy opens; its 763 m between 791686950 (720.1 m), its last way with
LiDAR ground, and 791686986 (805.4 m), the first wholly on the 10 m DTM; the Acquetta's 648 m
between 791686856 (627.4 m) and 791686875 (668.5 m) likewise. The Bagnone's gravel bed shows on
the 2010 orthophoto in 9 open sections below the Redivalle's mouth (13–26 m, median 17), and its
canopy hides it above (3–6 m of bed in the gaps of 4 sections); the Redivalle runs 7–15 m of open
gravel below the Fiumenta's mouth (6 sections) and shows 3–10 m of bed in the gaps of its wooded
reach, read on the 2023 orthophoto (6 sections).

### Comano's part

Comano's part (issue #23) adds two thresholds
(`TAVERONE_BED_NETWORK`, `ROSARO_WOODED_BELOW`), read on the 2023 orthophoto (rt_ofc.5k23.32bit,
20 cm; the 2010 flight, rt_ofc.2k10, is blank on the lake by Comano, so the 2023 flight is the
part's, and the 2010 one a second look at the Taverone's reach above 450 m, 5–28 m of gravel,
median 18, at 5 of 6 sections) at 30 sections of the Taverone and 12 of the Rosaro, 5 m ticks
across the line, about 2 m a reading. The Taverone's 32 km of watercourse lie halfway between
790836628 (34.3 km, 7.0 km²) and 790836648 (29.6 km, 6.3 km²), the first above the Canale
Ferneda's mouth, and its heads' 3–8 m of rocky bed (5 of 12 sections, the rest under closed
canopy) take a named stream's 4 m; so does its east branch above the Torrente Luscignano's mouth
at Comano, from 790837435 (26.7 km, 6.3 km²) up, against 790837413 (68.2 km, 15.7–16.4 km²) below
it: closed canopy at 29 of 30 sections 100 m apart (6.3 down to 3.4 km²) on the 2023 flight, a 3–4
m glimpse of rock at the 30th (790837447), and 3–6 m of rocky bed (median 4) at 10 of them on the
2010 flight, the rest hidden. The branch's ways of 3.9–6.3 km² lie at 526–706 m of mean ground, no
higher than the north branch's 790836628 of 7.0 km² (707 m), so a threshold on mean ground (720 m,
until issue #23's review) gave all 2.3 km of them the river's class. The Rosaro's 1,026 m lies
halfway between 790403970 (1,006.2 m, 5.4 km²) and 790403977 (1,046.6 m, 1.7 km²; the D8 brings
the 3.4 km² of 790403967, the way above it, down another line to 790403970). The Taverone's north
branch, 790836434…790836518 (389–520 m, 15–17 km², 53.6–62.3 km of watercourse, bed hidden at 3 of
6 sections, 5–6 m at 2), takes the river's class over a LiDAR floor like the main stem's (11 m,
median of 12 stations below 460 m; 13 m of 43 between 460 and 700 m), as it drains as much as the
main stem's open bed at Comano.

### Pontremoli's part

Pontremoli's sections are the span of the 2010 orthophoto's gravel
across OSM's line (bright, unsaturated pixels, gaps of 2.5–6 m bridged, and on the Gordana and the
Magra the dark water between bars counted), read at 20 stations on the Gordana, 21 on the Verde
and the Monia, 27 on the Teglia, 19 on the Caprio and 17 on the Magra, each under canopy counting
none; its classes part where the canopy closes, at the Caprio's river polygon and at the
Rocchetta's tail (issue #24): the Gordana's 276.6 m between 788274457 (275.3 m), the last way of
its loop with a bed (15.8, 6.8 and 6.5 m), and 788274458 (277.9 m), the first under closed canopy
(3.5 km²); the Caprio's 188.6 m between 791685039 (173.5 m, 36 km²) and 791685031 (203.7 m, 31.5
km²), the first of its wooded course; the Teglia's 341.3 m between 793968760 (331.9 m), where its
7 km² stem turns up to the Bacino della Rocchetta, and 793968752 (350.7 m, 55 m long), its last
way before the lake's tail (352.9 m); the Verde, the Monia and the Magriola take none. The Fiume
Magra is one way across the part, so one mean ground and one pair: its 25 m of water stands as
before and its bed is the OSM river polygon's, which ends at y 24709, 1.3 km short of the part's
north edge; the 2010 orthophoto's gravel is 10–15 m wide at Pontremoli's old town and over 100 m
from Groppoli to Villafranca (17 sections), and 6–42 m in the stretch above the polygon, which the
one pair gives the same 25 m of water.

### The Cisa's part

The Cisa's part (issue #25) reads the same orthophoto at 4
px a metre in sections 80 m across (the gravel's span, the water inside it where it shows, to
about 2 m), 100 m or more apart along each stream's built line, and cuts the three streams it
holds by mean ground (`water-sizes.ts`): the Verde at 308 m (`VERDE_WIDE_ABOVE`, between the
Pontremoli part's 788545716, 303.7 m, and 788545732, 312.1 m) and at 1,003 m (`VERDE_HEAD_ABOVE`,
between 788545908, 989.6 m, its first way with an open boulder bed, and 788545899, 1,017.1 m,
1.5 km² there, the last of the four heads above it); the Magra at 281 m (`MAGRA_WOODED_ABOVE`,
between 86161807, 180.0 m, which runs 28 km from Previdè to Aulla's Magra as one piece and keeps
the river's 25 m, and 789857904, 381.6 m, the last of the 40 ways of its headwaters); the
Magriola at 611 m (`MAGRIOLA_WOODED_BELOW`, between 788546523, 636.5 m, 6.4 km², the last way
under closed canopy, and 788546406, 585.8 m, 7.9 km², the first where it opens), at 385 m
(`MAGRIOLA_BED_BELOW`, between 788546038, 391.1 m, 14.1 km², and 788546033, 379.4 m, the first
below the tributary that takes it to 18.5 km²) and at 274 m (`MAGRIOLA_OWN_BED_ABOVE`, between
788545725, 276.5 m, and 788545700, 271.6 m, which run on the Magra's gravel and keep Pontremoli's
named stream's 4 m). `water.map-test.ts` asserts each pair.

### Zeri's part

The Zeri's part (issue #26) reads the
2023 orthophoto (`rt_ofc.5k23.32bit`, 20 cm) at 4 px a metre in sections 80 m across, the gravel's
span and the water inside it where it shows, to 2–3 m, on stations spread over each way's mean
ground. The Torrente Gordana's 9 sections at 376–489 m, its gorge under 33–44 km², lie under
closed canopy at 8 and show a 5 m rocky gap at the ninth: a named stream's 4 m, as in Pontremoli's
part. From 508.6 m up, in the valley below Zeri, 13 of its 16 sections (at 509, 520, 526, 531,
546, 556, 559, 563, 566, 583, 599, 620, 632, 641, 642 and 670 m) show a bed of 6–20 m, and 3 are
closed: the open bed's class, 7/7/2.5, from 498.6 m (`GORDANA_OPEN_ABOVE`, halfway between
788274091 at 488.6 m and 788274102 at 508.6 m), as the lower Gordana's. The Torrente Teglia's 9
sections at 445–575 m (4–13 km²) show 4–6 m of rock at 4 (median 5), the rest hidden: a named
stream's, its class unchanged. The Torrente Verde's 8 sections at 807–1,003 m (807 8 m, 840 12,
883 8, 899 14 and 10, 918 28, 946 22, 988 15; median 13, water 3–6 m), with the Cisa's three at
885–990 m (8, 10 and 11 m), have a median of 11 m, against the wide bed's 20 m below (788546026 at
792.6 m: 15 and 20 m on two readings): its boulder bed narrows at 800 m, halfway between 788546026
and 788546018 at 807.4 m, to the open bed's class 7/7/2.5, and the wide bed's 7/10/2.5 covers
308–800 m (`VERDE_OPEN_ABOVE`; a class of its own, 4/5.5/1.5, which the first readings suggested,
was not taken, as a blind re-measure favoured 7/7). Its heads above 1,003 m (8 sections at
1,056–1,398 m) show one 8 m gap, a fall's rock, the rest closed: a named stream's. A second
reader, blind, read 3 of the Gordana's gorge sections at 5–6 m, 1 of the Teglia's 9 at 6 m and
none of the Verde's heads, so every named class holds on both readings. No photo shows a depth:
the classes' own stand. The Magra's wooded torrent takes the
Pesciola's class: 22 sections at 392–696 m show 5–10 m of rocky bed (median 6) at 6, the rest
under canopy, and its last way, 789857904, opens to 15–25 m of gravel round 4–5 m of water at
Previdè's bridge (3 sections, one piece of 130 m, so no class of its own). Below that the one
way 86161807 runs a rocky bed of 8–15 m over its first 5 km in the part (10, 12, 10 and 8 m at 4
of 5 sections, one under canopy), narrower than the 25 m it keeps: a known limit
of a one-piece way, which `waterSize` sees as one mean ground
([The Magra below Previdè is one 25 m stream](limits-edges-villages.md#the-magra-below-previdè-is-one-25-m-stream)). Each section is read with a metre ruler across
the stream, and the LiDAR floor is the uncarved DTM's width 1 m over the thalweg, found within 6
m of OSM's line, at stations 150 m apart.

### Liguria

In Liguria, where Regione Toscana's recent photos
stop, the widths are read on the NC5's watercourses (Area bagnata di corso d'acqua and Alveo,
1:5000: WFS `M2052`, layers `L6896`, `L6919` and `L6920`), each a channel between its banks
(issue #20).

### Amola, Durasca and Calcandola

The Amola's classes part where its bed opens and closes: its 77 m
lies halfway between 206634001 (117.7 m), its one way from its source at (−13276, −153) to the
foot of its hills at (−14524, −3411), and 917637857 (36.9 m), its first on the plain, where the
NC5's riverbed widens from a 3–10 m channel to 15–30 m; its 22 m between 238383122 (29.3 m), its
last on the fan, and 238383121 (14.6 m), whose NC5 channel to the Magra is 4.8–7.3 m (OSM's
`est_width` 3.5). The Durasca, which OSM draws as a line through woods that may hide its banks,
drains 13.5 km² at the Vara, within the Pesciola's 8.9–18.0 km², and takes the wooded torrents'
class as the Pesciola does. The Calcandola keeps a named stream's 4 m: its LiDAR floor in
Fosdinovo's woods is a headwater's (median 6 m), and on its fan the OSM river polygon draws the
10–40 m of gravel the 2010 flight shows dry but for a 2–4 m channel ([Features: areas](features-areas-coast.md#areas)). Liguria's DTM, 5 m
cells of whole metres interpolated from the NC5's heights, shows none of these channels, so their
depths are the classes' own. Other rivers would be 2.5 m deep with the stream widths.
