# Sources: terrain, beaches and sea floor

## LiDAR

Regione Toscana's 1 m digital terrain model, in EPSG:3003 (Monte Mario / Gauss-Boaga west), in the
order each part's manifest lists it, the parts in `PARTS` order. Lucido's (`data/parts/lucido.json`)
lists the 2010 flight (lot 004) first, then the 2012 flight (lot 005) for the Carrara side of the
ridge and Monte Sagro, which 2010 flew only in part, then the tiles for the cells of its tiles past
its rectangle, which the box Fivizzano grew holds. Fivizzano's and Fosdinovo's list 2010's tiles
alone, as no other lot (003 of 2011, 005, 010 of 2006) gives any of their cells first, each with the
last tiles for the strip the next part's box adds to its tiles. Aulla's list the flood's flight
first (issue #19: the flood of 25 October 2011 moved the Magra's and the Aulella's beds): lot 003
(2011, "CGR - AULLA (ALLUVIONE)", flown on 28 October 2011), then lot 014 (2012, "TEGLIA, OSCA,
MANGIOLA") and lot 004 (2010), the order `pick-lidar aulla --lots 003,014,004` kept them in; all
three are Regione Toscana's, CC BY 4.0. The earlier parts' tiles of 2010 count first where they
overlap (`pnpm coverage aulla`). `crs.ts` converts with the EPSG:1660 datum shift plus a residual of
(−0.4, +0.5) m, fitted by matching the 2010 surface model to the 2019 CTR building outlines. The
MATTM 2008 flight (lot 006) adds nothing here and is CC BY-SA, so it is not used.

## Terrain beyond the LiDAR

**Terrain beyond the LiDAR** (issue #10): the cells no flight covers are filled by a fallback
chain (`fill-chain.ts`; the sources as `terrain-sources.ts` reads them). Each source in turn fills
the 1 m cells still empty that it has data for and may fill, and is bent onto every source before
it ([The bend](#the-bend)), in this order:

### The chain's steps

1. Regione Toscana's 2021 surface model (`DSM_autocorrelazione_2021`, 1 m in EPSG:7791, CC BY
   4.0, image matching of the 2021 flight), the elements the manifest lists (`dsm2021`), on open
   ground alone: the UCS 2019 classes without canopy (211 arable land, 231 meadows, 321 pastures,
   322 heath, 331 sand and gravel, 332 bare rock, 333 sparse vegetation, from the same WFS answer
   as the land cover), less what stands on it or sinks into it (`clearCanopy`). Its height over
   the 10 m DTM is opened and closed by a 9 m square; a cell 0.7 m over its opening or under its
   closing is a tree, a shrub or a failure of the image matching (pits up to 25 m deep), and so is
   every cell within 2 m of one (a crown's edge); the ground left is opened by the same square, so
   no scrap or strip of it narrower than 9 m stays among the fill. The pastures in the Apennine
   woods carry scattered trees, UCS's 1:10 000 polygons take in the woods' edge, and before this
   filter the seams round them stood up to 15 m high. It runs twice (`PASSES`), the second time
   over the ground the first left: a wood the pasture's polygon takes in is wider than the square,
   so the first clears it by its rough crowns alone, and the smooth canopy along its edge, as high
   as the lowest of a square on the wood, stayed as ground, its flank 3–12 m over the clearing.
   Under Fivizzano's ridge, at (10196, 10796), the 10 m DTM bent onto such a flank stepped 1.86 m
   at the seam, 1.70 m more than the terrain round it; measured on the clearing beside it alone, the
   second pass takes it. A third would take ground: where the surface model's ground and the 10 m
   DTM part by more than 0.7 m across a square, the edge of what the pass before cleared stands
   over its opening too, and each pass eats a few metres more, where the second took the wood's
   edge. On bare
   rock the filter clears the rock's own relief too, and is meant to: there the model stands
   metres over the survey. Monte Sillara's
   summit, 1861 m on the maps and 1861.4 m on the 10 m DTM, tops out at 1863.8 m in the surface model; with
   the rock let off the canopy test it stood at 1866.2 m on the game's grid, more than 5 m too
   high, and the ridge's seams passed the terrain's own steps by 3.2 m.
   A cell the filter cannot measure, where no 10 m DTM has data (or the surface model none), is no
   ground either: past a province's 10 m DTM nothing tells the canopy from the ground. On Comano's
   ridge, by (1796, 20708), Massa-Carrara's DTM stops 38 m short of the regional border, and the
   beech wood's edge on the meadow past it, 6–10 m over the grass (`pnpm ortho
   1736,20648,1856,20768 rt_ofc.5k21.32bit --px 0.2` shows the wood and no rock), stood as ground
   until this rule: the 10 m DTM bent onto it stepped 3.33 m at the seam, 2.14 m more than the
   terrain round it. No earlier part's tile held such ground when the rule came in (#23), so
   fetching them again would change none of their cells.
2. The 10 m DTM of each province the manifest lists (`dtm10`, in its order: Massa-Carrara's,
   `MS_dtm10x10_…_f691fc7f…`, and on Fivizzano then Lucca's, `LU_dtm10x10_…_da6bf64d…`, first used
   there for Minucciano and Sillano Giuncugnano), Regione Toscana's, derived from the CTR 1:10 000
   (CC BY 3.0 IT), whose data stop at about the province's border: on the Bagnone ridge
   Massa-Carrara's run 0.4 km² past the crest into Emilia (Monchio delle Corti, Corniglio), where
   it is taken before the DTM 5x5, and on Fosdinovo's part they run 0.04 km² into Castelnuovo
   Magra and 0.17 km² into Luni, where they are taken before Liguria's DTM. The canopy filter
   reads the 10 m DTMs together, the first with data at a cell.
3. Regione Liguria's DTM ed. 2023 (Modello Digitale del Terreno, Geoportale id 2056, CC BY 4.0 in
   its ISO metadata), from the crops `fetch-lig` wrote for the part
   (`data/raw/lig/<part>/dtm/<i>_<j>.tif`: each 2 km tile the cells `fetch-rt` fills for the part
   meet and 10 m round it, `dtmTiles`, the WCS's native cells as one deflated GeoTIFF; `fetch-rt`
   reads those tiles' crops alone): 5 m cells of whole metres in EPSG:3003, interpolated in La
   Spezia's province from the NC5's own heights (not a LiDAR), clipped at Liguria's border (under
   1% of the Tuscan comuni beside it have data, the sea none). `ligRaster` pastes the crops onto
   the DTM's lattice and smooths the whole metres (`unround`): the smoothest surface (a membrane,
   each cell its neighbours' mean) within 0.5 m of each cell, by over-relaxed sweeps clamped to
   that band, in 64 bits (in 32 the stored heights' rounding kept cells over 1024 m moving for
   ever: a crop raised 1,500 m ran all 2,000 sweeps of `MAX_SWEEPS`, which `fetch-rt` reports
   reaching), sampled bilinearly in the crop's own EPSG:3003 (Liguria's transformer, on the IGM's
   grids, puts Sarzana 0.33 m from ours, a fifteenth of a cell). Rounded to whole metres, a plain
   that rises less than a metre a cell steps by a metre every few cells, which drew terraces across
   Sarzana's plain on the hillshade of the 2 m mosaic; a 5-cell binomial left them, and a blur wide
   enough to hide them would flatten the relief too. Where the LiDAR (2010, lot 004) meets it at
   Sarzana's town the two stand metres apart RMS, and the residual at the rim reaches about ±9 m.
   Its bend fades over 500 m (`LIG_FADE`, the
   filler's `fade`: the lattice pulls each node toward 0 by MU × (50 / 500)², so its membrane
   decays over that distance), as the NC5's eaves stand in the DTM's own frame: unfaded, the
   lattice carried the rim's residual on as a constant and lifted Liguria's ground a metre 4 km
   from the LiDAR, and the buildings' eaves stood that much lower over it. Faded, the terrain is
   Liguria's DTM kilometres from the LiDAR (`sarzana.map-test.ts` holds the town's terrain south
   of y −6000 to Liguria's DTM within 0.1 m at the median: [Checks: trees, regions, seams and bakes](checks-places-bakes.md)).
   It fills most of the ground in play past Tuscany's border, where no LiDAR or 10 m DTM measures.
4. The sea (issue #13, `sea-fill.ts`), on a part whose own OSM extract holds a coastline
   (Lunigiana's coast part; Cesena's extract holds none): 0 m on the 1 m cells seaward of OSM's
   coastline (the build's `seaAreas` over the crop's local box, [The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)), and on the cells still empty that it reaches from there through
   empty cells (8-connected steps) within `SEA_REACH`, 150 m. Liguria's DTM has no data over the
   sea, and it stops short of OSM's coastline by up to 60 m on the beaches and leaves the Magra's
   last 138 m between its jetties, which the coastline closes at their heads, empty as sea: the
   reach takes the widest of those. An empty pocket inland the sea does not reach stays empty and
   falls through to the next step (`sea-fill.test.ts`). Its bend fades over `SEA_FADE`, 50 m,
   one step of the bend's lattice, so the land's height at the shore falls to the sea's 0 within
   about that rather than lifting the sea round a cliff far out. It is the terrain's source code
   5 (`SOURCES` in `terrain-sources.ts`): appended, though it fills before Emilia-Romagna's DTM,
   so the codes 0–4 in the files written before keep their meaning. The build carves the sea's
   nodes again, to the sea floor ([The sea floor](water-areas.md#the-sea-floor)).
5. Past Tuscany, Regione Emilia-Romagna's DTM 5x5 (CC BY 4.0), its WCS's native 5 m grid in
   EPSG:7791 over the box round the cells left. Issue #10 named TINITALY 1.1 (INGV, 10 m, CC BY
   4.0) here; Emilia-Romagna's survey is finer, under the same licence and already fetched for
   Cesena, and PR #2 had found TINITALY's valley floors 16–37 m off, so TINITALY is not used. On
   Lunigiana it fills the cells of the tiles past the regional border with Emilia-Romagna, which
   the parts' masks leave out of play (by Cima Belfiore, on Fivizzano's tiles). Its WCS answers
   outside Emilia-Romagna too, with no no-data: 0 m over the sea, and over Liguria and Tuscany a
   smooth surface of its own, so a cell the sources before leave empty anywhere takes it, and the
   chain's error for a cell no source covers never fires there ([Emilia-Romagna's DTM answers outside Emilia-Romagna](limits-edges-villages.md#emilia-romagnas-dtm-answers-outside-emilia-romagna)).

### The bend

The bend: the residual (better − filler) on the better cells within 2 m of what the filler
filled is fitted by a membrane on a 50 m lattice (least squares on its bilinear, harmonic where no
residual is, solved by conjugate gradients) and read bilinearly per cell: the residual's long
waves, tens of metres across a big hole. What the lattice leaves at the cells beside the fill (the
better source's relief finer than 50 m, which a 10 m DTM lacks) is carried 50 m in by a membrane
on the 1 m cells (over-relaxed sweeps, held at that leftover beside the rim and at 0 past 50 m).
Both cost a bounded amount per cell, so a hole fills in time linear in its cells, where the
inverse-squared-distance spread before cost the cells times the rim; a 5 km hole leaves no step
over 0.1 m at its rim (`fill-chain.long-test.ts`). Within 2 m, not only beside
it: a pocket of surface model a cell or two off the LiDAR is bent onto it too, so the 10 m DTM
between them finds them agreeing. Wider, the fit reads relief the hole does not share, and moves
the fill metres off.

### Beaches and the sea floor

- **Liguria's beaches**: Regione Liguria's Spiagge (Geoportale id 1219, 2022, CC BY 4.0 in its ISO
  metadata; its coast information system's, drawn with the Università di Genova's Dip.Ter.Is.),
  photo-interpreted on AGEA's 2022 orthophoto, on WFS `M1219`, layer `L3118`, in EPSG:25832: each
  polygon's physical character (`cod_caratt_fis`), 102 sand (spiaggia sabbiosa), 103 pebbles
  (spiaggia ciottolosa), 104 rocky shore (battigia rocciosa), 106 fill (terrapieno: promenades,
  boatyards), 301 and 302 a river's course. OSM tags a third of the coast's `natural=beach` with a
  `surface`, and it maps a beach on few of the coves and, of the rocky shore under Montemarcello and
  Punta Bianca, only a small piece by Punta Bianca's tip (way 176721000), so Spiagge gives the
  beaches' material and the shore OSM leaves out ([The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)).
- **The sea floor**: Regione Liguria's P.T.A.M.C. - C01 Batimetrie (the Piano di Tutela
  dell'Ambiente Marino e Costiero's, Geoportale id 2112, 2023, CC BY 4.0 in its ISO metadata), its
  isobaths ("Isobatimetriche di dettaglio", WFS `M2112`, layer `L7174`, EPSG:25832): a line every
  metre of depth, each its `VALUE` (m, negative under the sea) and a unique `ID1`, from the
  multibeam surveys of 2010–2019 (a 1 m model of the floor from 1.5 to 30 m deep; its ambiti
  16–18 approved by D.C.R. n. 2 of 21/02/2023). It stops at Liguria's sea
  border by the Parmignola, so the Tuscan sea past it takes the shoreface profile ([The sea floor](water-areas.md#the-sea-floor)). The build reads its lines
  of 50 m or more (`SHORT` in `sea-floor.ts`).
- **EMODnet, for constants only**: issue #13's reading of EMODnet's depth samples off Marinella, 13
  m at 2.2 km and 17 m at 7.8 km from the shore line, ends the shoreface profile past the survey's
  deepest lines; no EMODnet data is fetched or shipped, so it is not credited. Its nearer samples
  are not used: 1 m at 450 m and 8 m at 1.1 km, where the survey reads 6.4 and 9.7 m.
