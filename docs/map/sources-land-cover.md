# Sources: land cover and trees

## Land cover

Regione Toscana's "Uso e copertura del suolo" 1:10 000, 2019 (UCS, CC BY 4.0, 0.5 ha minimum unit),
from its WFS. OSM maps the woods and the quarries well but only about a fifth of the Apuans' bare
rock and half their pastures, so `ucs.ts` adds the open covers: quarries (UCS 131), natural pastures
(321), heath and scrub (322), bare rock and cliffs (332) and sparse vegetation (333). It also adds
the rivers' gravel ("spiagge, dune e sabbie", 331: inland, the bars of the beds, 64 polygons and
17.9 ha on the Aulella and the lower Lucido, where OSM draws the woods the 2011–2014 floods scoured;
the 2023 orthophoto shows open gravel there) and the water bodies ("corpi d'acqua", 512), but not
one OSM already draws ([Features: areas, the sea and the shore](features-areas-coast.md#areas): the one in the bounds is OSM's lake by
the Solco di Equi). And it adds the woods by type, the trees' species' first clue where no forest type is mapped (`speciesAt` in
`src/render/tree-species.ts`): broadleaf woods (311) as `forest`, conifer woods (312) as `conifer`
and mixed woods (313) as `mixed`. Inside OSM's forest the conifer and mixed woods refine it, and
elsewhere a UCS wood holds only ground no OSM area claims ([Features: areas, the sea and the shore](features-areas-coast.md#areas)): in
lucido's box the UCS's 51.5 km² of broadleaf woods lie 48.2 km² in OSM's forest and 2.19 km² on
ground OSM leaves bare (the 2023 orthophoto shows the woods round the sound tests' meadow on Monte
dei Bianchi, (−329, 1078), where OSM maps none), its 0.45 km² of conifer woods (all at 800–1400 m,
the plantations) and 0.74 km² of mixed ones (600–1200 m) 82% and 94% in OSM's forest. OSM's own
`leaf_type` tags one wood in the box, so it is not read. And it adds the olive groves (oliveti, 223)
as `olive` and the vineyards (vigneti, 221) as `vineyard`, which OSM maps little on the hills: where
the UCS draws hundreds of olive groves and vineyards, the OSM extracts hold a few orchards, none
tagged with its trees, and a few vineyards. They draw over OSM's woods, its open covers, grassland,
farmland and residential land, and under its farmyards, parks, squares and the like ([Features: areas, the sea and the shore](features-areas-coast.md#areas)), as the 2023 orthophoto bears out where they overlap the woods,
grassland and fields (22 olive and 23 vineyard patches checked by eye, the overlaps counted in
patches of 0.1 ha or more): under OSM's farmland (11 ha) the olive groves are kept rows, under its
grassland (10 ha) two thirds olives, and under its forest (115 ha) 28% kept olives, 26% olives the
woods are taking back and 44% closed wood; the vineyards under its forest (9 ha) 44% vines and 33%
wood, under its farmland (20 ha) 57% vines, and of 7 UCS vineyards no OSM area overlaps, about half
the area is still worked, the rest gone back to grass, scrub or young wood since 2019. Past
Tuscany's border, Regione Liguria's land use 1:10 000, ed. 2025 (Uso del Suolo, Geoportale id 2660,
CC BY 4.0; its woods surveyed again to 2024, the rest of La Spezia's province of 2019) takes the
same place: Corine's classes, to the fourth level (5121 natural basins, 2211 vineyards mixed with
olives, 3111 holm oak and maquis), in EPSG:25832, read by their first three digits through the same
`UCS_CODES`, so its broadleaf woods (3111–3115) are `forest` and its abandoned olive groves (2231)
`olive`, but where the fourth names another kind (`kindOfCode`): its vines mixed with olives (2211)
are olive groves, and its vines and other permanent crops left untended (2212) no kept class.
`fetch-lig` writes the polygons of the kept classes (the query asks by the third digit, and
`kindOfCode` drops a 2212) to `data/raw/lig/<part>/uds.json.gz` as `ucs.json.gz` holds Tuscany's
(each polygon's `ID_RLIG`, its whole code, its rings on the decimetre), and `readUcs` reads each
file by its `crs`, a polygon two parts' files hold once; in Sarzana's town's window (x
−14400…−12800, y −8000…−3600) `sarzana.map-test.ts` checks the Magra plain's natural basins (5121)
and quarries (131), and the hills' woods, olive groves (vines mixed with olives among them) and
vineyards. In the lower Val di Magra its sand (331) is the coast's beaches, whose material Spiagge
gives ([Beaches and the sea floor](sources-terrain.md#beaches-and-the-sea-floor)): a Liguria 331 polygon that shares ground with a Spiagge polygon is dropped
(`offBeaches` in `shore.ts`: the beach strip from Fiumaretta to Marinella, 31907, on Spiagge's sand,
is one), and one on no beach stays a river's gravel. The Magra's bed is a river bed (5111, with its
channel), which no kept class takes.

## Land cover round Cesena

Regione Emilia-Romagna's "Uso del suolo di dettaglio" of 2023 (ed. 2025, 1:10 000, CC BY 4.0: [its
record](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/pianificazione-e-catasto/uso-del-suolo/layer-uso2023))
says what the ground is that OSM leaves bare, most of Cesena's plain and hills. It is in Corine's classes, to the fourth level, and `EMILIA_ROMAGNA` in `ucs.ts` keeps them by the
third (`RER_CODES`):

| Classes | Kind |
|---|---|
| arable land and vegetables (211, 212) | `farmland` |
| vineyards (221), orchards (222) | `vineyard` |
| olive groves (223) | `olive` |
| timber plantations (224), broadleaf woods (311) | `forest` |
| conifer (312) and mixed woods (313) | `conifer`, `mixed` |
| permanent meadows (231), high pastures (321) | `grassland` |
| scrub (322), ground going back to wood and new plantings (323) | `scrub` |
| bare rock (332) | `rock` |
| the badlands (333) | `sparse` |

An orchard is a `vineyard` because Romagna's fruit grows as its vines do, in rows with grass between
them. No kind takes the nurseries (2122, half of them greenhouses), the mixed plots (24x, mostly
kitchen gardens, which no one cover draws), nor what OSM maps better: the built land, the parks, the
quarries, the water and the beaches. Nurseries and mixed plots stay meadow where OSM says nothing.

Where OSM and the survey disagree the raster's order decides ([Areas](features-areas-coast.md#areas)),
as the 2023 orthophoto bears out on 12 random spots of each pair:

- The survey wins over OSM's open ground. Its arable land under OSM's grassland is fields, not
  lawns; its vines and orchards under OSM's farmland stand in rows; its scrub and badlands under
  OSM's woods are open ground with some trees.
- It wins over OSM's residential land too, where its crops are open plots rather than gardens.
- OSM wins with its parks, pitches, schools, cemeteries, farmyards, car parks, industry and water,
  and with its vineyards over the survey's arable land, a few of which are ploughed by now.

The edition of 2020 gives 92% of the cells the same third level, and where the two differ the 2023
one matched the orthophoto. Every kind is cut on the 500 m squares the woods are, since one field of
the plain runs over many tiles.

## The trees' canopy

Regione Toscana's 2021 surface model (`DSM_autocorrelazione_2021`, 1 m in EPSG:7791, CC BY 4.0, the
terrain chain's first step ([Terrain beyond the
LiDAR](sources-terrain.md#terrain-beyond-the-lidar)), so credited already) less the terrain the
tiles' dtm files hold decides where trees stand ([Trees, spawns,
districts](graph-trees-spawns.md#trees-spawns-districts), [ADR
0004](../adr/0004-trees-from-canopy-height.md)). The 2021 flight covers every Tuscan tile and holds
the woods grown since the LiDAR flew. `fetch-rt` pins it as the canopy, a file a tile ([Sources:
fetching them](sources-fetching.md#the-canopy)); the manifest's `canopy` lists its elements. It
holds roofs and anything else that stands, so a tree may stand on a roof no survey maps ([A roof no
survey maps reads as canopy, and past the 2021 model the canopy is older or
coarser](limits-buildings-water-trees.md#a-roof-no-survey-maps-reads-as-canopy-and-past-the-2021-model-the-canopy-is-older-or-coarser)).
Where it does not reach (Liguria's and Emilia-Romagna's ground in Lunigiana's tiles), the canopy's
chain reads two more sources, each only for the pixels the sources before it leave: Regione
Toscana's LiDAR surface models of 2010–12, and then CHMv2 (the entries below). Neither passes the
canopy gate; the user chose both (2026-12-13), since each draws the trees outside the woods the flat
canopy has none of. Cesena's canopy is CHMv2's alone, since Emilia-Romagna publishes no surface
model ([below](#emilia-romagnas-lidar-202324-surface-model-not-published)).

## Tree cover, as a land cover class, not used

ESA WorldCover 2021 (10 m, CC BY 4.0) draws the valley floors' open ground as tree. On a 730 × 420 m
crop of Monzone's floor (local x −342…387, y 60…477; LiDAR sheet 23d36, 2026-12-09) it calls 84.7%
of the cells tree, where Regione Toscana's 2021 surface model less the LiDAR terrain stands 3 m or
more on 53.3% (roofs included), and only 57.8% of its tree cells hold such a canopy: the meadows,
the gardens, the road and the gravel the 2023 orthophoto shows open. The LiDAR's own surface model
(first return, beside each DTM tile, Regione Toscana's, CC BY 4.0) is not used for the trees where
the 2021 surface model reaches: on that sheet the 2021 surface model's canopy is tree on 15.9% of
the cells where 2010's was not, the woods grown since, and the 2021 one covers the crests the LiDAR
misses ([ADR 0004](../adr/0004-trees-from-canopy-height.md)). Past the 2021 model it is the chain's
next step (the entry below).

## Canopy height where the 2021 model does not reach

Regione Toscana's LiDAR surveys' surface models (first return), each listed beside its survey's
terrain in the cartoteca's LiDAR index (`rt_cartoteca.lidar2k`'s `dsmname`, downloaded as
`lidarDsmUrl` in `cartoteca.ts` says), are the chain's second step, each less its own survey's
terrain: lots 004 (2010), 003 (2011) and 013 (2012), at 1 m, whose GetFeatureInfo reads "Licenza
Creative Commons Attribuzione 4.0". The flights reach past Toscana's border onto Liguria's and
Emilia-Romagna's ground. Newer flights go first (`pick-canopy`, [Tools](tools.md#pnpm-pick-canopy-part---write)). They fail the canopy gate
(the entry below says how it is measured; [`canopy-gate.ts --lot`](tools.md#measure-the-canopy-gate)): on 23d36, 23c04 and 25b07, 2010's
lot 004 has a precision of 94.5, 83.3 and 84.1% and a recall of 89.6, 75.1 and 76.3% on the whole
sheet, and 79.3, 75.3 and 82.0% and 67.1, 66.0 and 71.1% outside the woods; 2011's lot 003 on 23c04
86.1 and 76.0% whole and 79.1 and 65.2% outside; and 2012's lot 013 on the part of 25b07 it flew
88.8 and 72.4%, 86.4 and 69.3% (2026-12-13). Part of what they miss is the woods grown since they
flew (the entry above). Outside the woods they find 65 to 71% of the trees to CHMv2's 44 to 49%,
more precisely, so the user chose them before CHMv2 (2026-12-13).

## The Ministry of the Environment's LiDAR, not used

Its lots 006 (2008, at 1 or 2 m) and 007 (2010, at 1 m) in the same index, whose GetFeatureInfo
reads "Per i dati di proprieta' del MATTM la licenza e': … Licenza Creative Commons Attribuzione
Condividi allo stesso modo 3.0 Italia", and whose archives' `licenza_dati_Lidar.pdf` reads "Il
dataset è rilasciato con licenza CC BY-SA 3.0 Italia" (2026-12-13). On 23c04 lot 006 has a precision
of 82.3% and a recall of 70.9% on the whole sheet and 71.5 and 61.2% outside the woods, and on the
part of 25b07 it flew 85.9 and 75.2%, 81.8 and 70.3% (2026-12-13). After Regione Toscana's sheets it
would fill canopy pixels on the coast's tiles and one of the Cisa's, which CHMv2 fills instead. Its
share-alike would bind the trees built from those pixels, and so the map, which is a derived
database of OpenStreetMap under the ODbL, a licence CC BY-SA 3.0 cannot join; the user chose to
leave it out (2026-12-14), after choosing it the day before.

The ministry gives out its own copy under another licence: "I dati sono distribuiti con licenza CC BY
4.0 con obbligo della citazione della paternità del dato"
(https://gn.mase.gov.it/portale/distribuzione-dati-pst, 2027-01-01). Its 1 m terrain was tried as
Liguria's ground, which a 5 m grid gives
([the limit](limits-terrain-roads-rail.md#ligurias-sources-are-coarser-than-tuscanys)), and the user
chose to leave it out (2027-01-01): the difference was hard to see in the game, for about 35 MB more
of published inputs.

## Canopy height where no LiDAR flew

Meta and WRI's CHMv2 (Version 2 High Resolution Canopy Height Maps, 2026, from satellite images by
machine learning; about 1.2 m in EPSG:3857, in zoom-10 tiles on AWS's open data registry,
`dataforgood-fb-forestsv2`, whose record reads `License:
https://creativecommons.org/licenses/by/4.0/` and asks for the citation "Meta and World Resources
Institude (WRI) - 2026. Version 2 High Resolution Canopy Height Maps (CHMv2). Source imagery for CHM
© 2016 Vantor. Accessed DAY MONTH YEAR.") is the only canopy model found over Liguria and
Emilia-Romagna, and the chain's last step: it fills the pixels no LiDAR sheet measures, its height
itself (`chm.ts`, the tallest of the nearest pixels at each 2 m pixel's four points 0.5 m in from
its corners). It fails the canopy gate ([Measure the canopy gate](tools.md#measure-the-canopy-gate)), which a source
passes when, on three Tuscan LiDAR sheets each with a valley floor (23d36 round Monzone, 23c04 round
Aulla, 25b07 round Pontremoli), on the whole sheet and on its ground outside the woods, at least 85%
of its tree pixels (3 m or more) are tree in Regione Toscana's 2021 canopy, and at least 85% of that
canopy's tree pixels are tree in it; outside the woods is where a source adds what the flat canopy
lacks. On the whole sheets 93.3, 86.8 and 80.7% of CHMv2's tree pixels are tree in the 2021 canopy,
which it finds 87.4, 70.3 and 63.0% of; outside the woods 68.2, 74.9 and 73.3%, and it finds 46.4,
44.2 and 48.7% (2026-12-13). So outside the woods it draws about half the trees, and about a quarter
of those it draws stand where the 2021 canopy has none. The flat canopy finds none of them, so the
user chose CHMv2 over it, for Lunigiana (2026-12-13) and for Cesena (2027-01-01). Over Cesena no
surface model measures it, so it was read by eye: laid on the 2023 orthophoto of the town's centre,
the station, the Savio at Ponte Vecchio, the hippodrome, Cesenatico's canal port and the fields of
the plain (2027-01-01), its trees stand on the photo's crowns, the avenues' rows and the car parks'
single trees among them, and none on a roof, a track or a square; the young trees of a new park and
the orchards, under 3 m, are missing.

## Emilia-Romagna's LiDAR 2023–24 surface model, not published

Regione Emilia-Romagna's geoportal indexes the 2023–24 survey's products (the DTM, the first- and
last-pulse surface models and the classified point clouds) in its record `Quadro di unione
RER2023-24 - Prodotti LiDAR`, whose `license_type` reads "CC BY 4.0 (Creative Commons -
Attribuzione)" and whose `download_type` "No download"; its altimetry catalogue publishes the
survey's DTM (`DTM 0,5x0,5m - RER 2023-24`, CC BY 4.0) and no surface model (2026-12-13).
Lunigiana's ground past the Apennine ridge reads CHMv2 (above), and so does Cesena's map.

## The woods' types in Liguria

Regione Liguria's Tipi Forestali map each wood's type, the only licensed source of the woods'
species found over the map: a tree standing in one takes its kind from it ([Tree species are drawn
at
shares](limits-buildings-water-trees.md#tree-species-are-drawn-at-shares-not-mapped-tree-by-tree)).
Two editions are read, both in EPSG:25832 from the Geoportale's WFS:

- **Tipi Forestali della Regione Liguria sc. 1:10000 - ed. 2025** (id 2661, WFS `M2661`, layer
  `L10450`), photo-interpreted on AGEA's 2019 and 2022 orthophotos and satellite images over the
  whole region, each polygon a type (`cod_tipofo`) with its land use's class (`cod_uso`).
- **Tipi Forestali della Regione Liguria sc. 1:25000 - ed. 2010** (id 1363, WFS `M1363`, layer
  `L3522`), the same typology (`cod_var`), photo-interpreted on QuickBird images and checked on the
  ground.

Each one's ISO metadata
(`https://srvcarto.regione.liguria.it/geoservices/REST/metadata/scheda_xml/2661` and `…/1363`, read
2026-12-30) gives under `useConstraints` "Creative Commons Attribuzione 4.0 Internazionale (CC BY
4.0)", linked to `https://creativecommons.org/licenses/by/4.0/`, and under `accessConstraints`
"Nessuna limitazione al pubblico accesso"; each WFS's capabilities say "NONE" under both `Fees` and
`AccessConstraints`.

The 2025 edition gives every wood its type but those in the rivers' beds: the land use it is drawn
on takes a bed whole, trees and all (511x, "alvei di fiumi e torrenti con vegetazione abbondante"
among them), and calls it "aree non classificabili". There alone the 2010 edition's type stands,
most of it the lower Magra's poplar woods ("pioppeto ripario", FR30X). The rest of the ground the
2025 edition gives no type is towns, fields and groves, where it is the later word. The shrublands
(its categories AM, CP and MM) are no woods and are left out, so a tree in one keeps the rule off
Liguria's woods. `TYPES` in `src/tools/forest-types.ts` gives each of the survey's codes its type in
the tiles (`FOREST_TYPES`, [A tile](file-tile.md)); `fetch-lig` and the build throw on a code it lacks.

No such source was found for the rest of the map: Regione Toscana's forest inventory has no licence
record (below), and Emilia-Romagna's forest areas carry no species (its forest inventory, below,
gives Cesena's woods their shares).

## Forest inventories, for constants only

- **Forest inventory, for constants only**: Regione Toscana's Inventario Forestale (IFT, WFS
  `ms:rt_ucs.idift.rt.all` on `map=wmsucs`, 400 m cells with each sample point's species
  `SPECFOR_1`, `QUOTA` and `ESPOSIZ`) has no licence record (its capabilities say only
  "AccessConstraints none"), so none of it is shipped. Issue #14 tabled its beech shares by band
  over the 14 Lunigiana comuni, which `BEECH` in `src/render/tree-species.ts` follows and
  `trees.map-test.ts` checks; its forest points round Fivizzano, Casola and
  Comano (lon 10.0–10.3, lat 44.1–44.35) gave the oaks' shares of the broadleaf on south and north
  faces by band (`OAKS`; the Massa-Carrara points alone give the same below 400 m to 0.1 point) and
  the conifers' at 800–1400 m and elsewhere (`CONIFERS`). A logistic fit to its forest points
  (maximum likelihood, flat ones out) puts the beech's belt at 1115 ± 15 m, 96 ± 6 m wide and 58 ±
  21 m lower on north faces over the 2,141 in Massa-Carrara, and 1134, 87 and 52 m over all 2,833.
  Issue #144 took its points' species, heights and aspects to find the woods whose colours it
  measured on the 2023 orthophoto: the chestnut, oak and conifer woods round each point
  (`PALETTE.conifer` in `src/render/palette.ts`, `SUMMER_COLOUR.oak` in
  `src/render/sky/season.ts`), and the hop-hornbeam's, robinia's and alder's against the
  chestnut points nearest each of the Massa-Carrara points whose first species it is (within
  1.5 km, facing the same way within 45°, at least 80% of each 30 m square on the map's woods: 46,
  42 and 38 points; `SUMMER_COLOUR`). Its forest points in the 14 Lunigiana comuni by first species
  give the shares of the hop-hornbeam, the robinia, the alder and the rest of the broadleaf among
  the broadleaf that is neither beech nor oak, by band (`REST`: 142, 517, 724, 683, 348 and 91
  points from the coast up). Issue #147 took
  the share of poplars and willows among its points within 18.5 m of a stream 4 m wide or more
  (`RIPARIAN` in `src/render/tree-species.ts`: 269 points on the map's woods, 126 off them, each
  point's species weighted by its cover) and measured the two kinds' colours round its points
  (`PALETTE.poplar` and `willow`).
- **The composition of Liguria's woods, for constants only**: "I Tipi forestali della Liguria"
  (Camerano, Grieco, Mensio and Varese, Regione Liguria, 2008), the manual of the typology below,
  charts each category's species in the region's forest inventory by stem volume, says in its
  text which of the holm-oak and pine woods' oaks are deciduous (the downy oak's 2% of the holm-oak
  woods' volume) and what a variant's name means, and lists each type's trees by their
  Braun-Blanquet class on its sheet: the robinia woods' (no other type's sheet holds the robinia
  in its tree layer, so the mixed broadleaf woods' chart is taken less its robinia) and the
  riparian woods'. `FOREST_MIXES` in `src/render/forest-kinds.ts` holds the shares, and nothing of
  it is reproduced.
- **Italy's forest inventory, for constants only**: INFC2015 (Arma dei Carabinieri CUFA and CREA
  Foreste e Legno; Tab. 1.1.1, 1.3.1, 2.1.1 and 2.2.1 for Toscana) gives the snags' share of the
  woods' trees, the standing dead's stem volume over the living's in the tall-tree forest (11.7 of
  162.0 m³/ha, 7.2%; by count 13.8%, most of them thin, suppressed stems): a fact only, no table
  reproduced (`SNAGS` in `src/render/tree-species.ts`).
- **Emilia-Romagna's forest inventory, for constants only**: [Inventario forestale regionale,
  risultati
  finali](https://ambiente.regione.emilia-romagna.it/it/parchi-natura2000/foreste/quadro-conoscitivo/inventari-e-carte-forestali/inventario-forestale/IFER_dati_finali.pdf)
  (Regione Emilia-Romagna, 2006, fieldwork 1984–94) gives each wood type's species by stem volume
  (Tab. 1.3.2, 1.4.2, 1.5.2 and 1.6.2 for the oak, hop-hornbeam and mixed coppices, nine in ten of
  those woods in the Cesena Apennines, Tab. 3.16.5; 1.7.1 for the hills' conifers, 1.8.1 and 1.8.2
  for the riparian woods) and each type's area in the province of Forlì-Cesena (Tab. 2.7.3): mixed
  oak 17,127 ha, hop-hornbeam 8,847, dry downy oak 8,823, Turkey oak 3,071, chestnut 1,018.
  `CESENA_MIXES` in `src/render/cesena-kinds.ts` holds the shares, and no table is reproduced. Which
  woods face south and which north follows the Natura 2000 site on the hills over Cesena (IT4080014,
  Rio Mattero e Rio Cuneo); the alder's rarity on the Savio's low course, the Comune di Cesena's
  report on its protected landscape (2025). The coast's pinewoods take their shares by basal area in
  three of Ravenna's and Ferrara's ([Cantiani et al., Annali CRA-SEL 35,
  2008](https://creajournals.crea.gov.it/index.php/asr/article/download/873/pdf_22), Tab. 1).
