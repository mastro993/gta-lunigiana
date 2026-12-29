# Features: pistes and lifts

## Pistes and lifts

**Pistes and lifts** (issue #26; `pistes.ts`, `lifts.ts`): the Zum Zeri ski area, by the Passo
dei Due Santi. The user chose each piste as its OSM line widened to the cut the orthophotos show,
and the lifts static: ropes on pylons with a station at each end, no chairs (issue #26).

### The piste area

- **A `piste` area** (the 29th of `AREA_KINDS`, the 30th and last of `COVERS`: cover byte 29),
  from each OSM way tagged `piste:type=downhill`, called by `build-sources.ts` after
  `extractAreas`. The way is widened to its measured width (below), not the whole
  `landuse=winter_sports` polygon, so the woods between runs stay: a band of half that width
  either side (`band()` of `platform-lines.ts`, mitred), clipped to the built terrain's box like
  any OSM area. A band that crosses itself (a hairpin) is split at its middle vertex into two,
  recursively, with a 12-gon disc of 1.04 × the half width at the split to close the wedge the cut
  leaves outside the bend, since the cover and the tree masks fill each ring even-odd and OR
  across rings, and a ring that crossed itself would hold a hole. A closed way tagged `area=yes`
  is its polygon. `piste:type=uphill`, `nordic`, `sled`, `skitour` and `connection`, relations and
  the winter-sports polygon are no pistes, so Zum Zeri's one uphill way (155960934) is left out.

### The cover

- **The cover** fills after the woods and before every other cover (`FILL` in
  `src/sim/map/raster.ts`): a piste clears the woods under it, OSM's and the UCS's, and nothing
  else, so a piste band over a road's paving, a house, a field, a rock, a scree, a car park or a
  river leaves them theirs. Trees keep off it, as off every area that is no wood
  (`treeScatter`'s open mask). It looks and grips as grassland (`COVER_LOOK`, `COVER_SURFACE`
  "grass", the audio's "open", the minimap's grass), and cows and dogs treat it as pasture and
  open ground (`farms.ts`, [gameplay.md](../gameplay.md)). Snow ignores the cover (`snowCoverAt`
  reads the height, the aspect and the slope), so a piste whitens with the snow line as the ground
  round it does ([weather.md](../weather/ground.md#the-seasons-snow-line)).

### The widths

- **The widths** (`PISTE_WIDTHS` by OSM way id; `PISTE_WIDTH` = 18 m, the table's median, for a
  way not in it) were measured on Regione Toscana's two summer orthophotos, `rt_ofc.5k21.32bit`
  (2021) and `rt_ofc.5k23.32bit` (2023), 20 cm, CC BY 4.0. The 2010 flight (`rt_ofc.2k10`) and the
  2024 one (`rt_ofc.5k24.32bit`) are leaf-off, with no contrast between the beech and the cut,
  and served for looking only. Transects every 10 m along each way (6 at least), ±60 m across it,
  sampled every 0.3 m on the photo's 1.5 m mean luminance (5 × 5 px): ground is open where it is
  over the Otsu threshold of the 1050 × 950 m crop (94 on 2021, 99 on 2023), gaps of 2 m or less
  are bridged, and the width is the run of open ground that holds the way's point or the nearest
  open sample within 4 m of it. Each flight's median per way, the two averaged and rounded to the
  metre, gives the width; the way lies near the cut's middle (median offset 0–5 m), so the band is
  centred on it. A threshold of 75 in place of Otsu's gave 14–53 m against 5–41 m: the cut's edge
  is the beech's soft edge, so a width moves by up to ±8 m with the threshold.

  | OSM way | stations | 2021, m | 2023, m | kept, m |
  |---|--:|--:|--:|--:|
  | 49049390 | 142 | 8.7 | 10.2 | 8 (legs below) |
  | 49049391 | 80 | 12.0 | 17.4 | 15 |
  | 49049392 | 77 | 18.3 | 19.8 | 19 |
  | 49049661 | 45 | 18.0 | 18.6 | 18 |
  | 49049664 | 17 | 18.0 | 20.7 | 19 |
  | 49049667 | 11 | 25.2 | 24.9 | 25 |
  | 49049669 | 44 | 18.0 | 49.5 | 34 |
  | 49049670 | 14 | 3.9 | 7.2 | 6 |
  | 49050073 | 33 | 24.6 | 22.5 | 24 |
  | 49050074 | 81 | 12.3 | 16.2 | 14 |
  | 283650351 | 90 | 16.5 | 15.0 | 16 |
  | 957148713 | 46 | 38.7 | 43.8 | 41 |
  | 49049394 | 6 | 49.2 | 4.8 | 18 (default) |

  A way whose cut changes along it has legs besides (`PISTE_LEGS`: from one of its nodes to a
  later one, a width of its own, and a 12-gon disc at the node where two widths meet closes the
  bend's wedge): 49049390 (1,302 m) is the one, and measured by the same transects, its stations
  split at the nodes 622380870 (69 m along it, the chair lift's second pylon) and 622380888
  (1,222 m):

  | 49049390's leg | stations | 2021, m | 2023, m | kept, m |
  |---|--:|--:|--:|--:|
  | 622380868 to 622380870 (69 m, the ski area) | 8 | 19.1 | 20.3 | 20 |
  | 622380870 to 622380888 (1,152 m, a forest track) | 118 and 122 | 8.0 | 8.7 | 8 (the way's) |
  | 622380888 to 622380890 (80 m, the Passo dei Due Santi's meadow) | 9 | 63.9 | 76.5 | 70 |

  The link 49049394, 46 m long at the base, has 6 stations and the two flights disagree, so it
  takes the default. 49049390's whole-way median, 9 m, is its forest track's, 6–10 m wide (1,152
  of its 1,302 m); one width for the way would clear two fifths of its ski-area leg, 20 m (the
  review of 2026-12-11), so the table takes a stretch of a way by two of its nodes. The meadow
  leg's 70 m is a floor, the transects reaching ±60 m, as 49049669's and 957148713's: they run
  along the open summit meadows, where the cut reaches the ±60 m of the transect (15 to 43 % of
  their stations), so their width is a floor of the open ground. The polygons, drawn over
  the 2023 orthophoto, follow the cuts with no hole and no gap on the bends.

### A lift

- **A `Lift`** (`MonzoneMap.lifts`, in the global file, not in the tiles), made by `lifts.ts` from
  each OSM way tagged `aerialway=<kind>` of a drawn kind (`LIFT_SHAPES`): `chair_lift`, `gondola`,
  `cable_car` and `mixed_lift` are ropeways (two ropes on 9 m masts), `drag_lift`, `t-bar`,
  `j-bar`, `platter` and `rope_tow` are tows (one rope on 6.5 m poles), and `magic_carpet` is a
  belt on the ground with no rope or pylon. `zip_line`, `goods`, an untyped `yes`, the `pylon` and
  `station` nodes, a lift with an end outside the play area (the cut would leave a station in the
  open and the ropes running on beyond the tiles) and a lift of one point are not drawn. Its `pts`
  are the way's first vertex, its `aerialway=pylon` nodes where it has any, else its vertices with
  a pylon added in every span longer than `PYLON_SPACING` (70 m a ropeway, 40 m a tow), and the
  last vertex; a carpet has its two ends. Its `stations` are [start, end], each false where a
  building (the build's final outlines) lies within `STATION_ROOM`, 12 m, of that end: OSM maps
  Zum Zeri's stations as buildings 5 to 34 m off the ends (700614275 5 m off the Fabei lift's
  lower end), and a drawn one would stand on it. The line keeps a tree-free corridor (the user's
  decision of 2026-12-11), a `piste` band along its pylon line (`liftCuts`, added after `extractPistes` in
  `build-sources.ts`), so no tree stands under a rope. Its width, `LIFT_CUT_WIDTHS` by shape, is
  the cut measured on RT's 20 cm 2021 and 2023 orthophotos by the pistes' method: 13 m under a
  ropeway (the Fabei chair lift read 12.6 and 12.9 m), 6 m under a tow (the Cippo 15 platter read
  5.4 and 7.2 m). A carpet takes the tow's 6 m by choice: its transects read the meadow round it.

### The format

- **The format** takes no version: `lifts` is a key of the global file's JSON line only where the
  map has lifts (`globalOf` in `tile-map.ts`; `encodeMap` spreads the map and JSON drops an absent
  key), so a map with none writes the bytes it always did, and a build before this one reads as
  having none (`MAP.lifts ?? []`), as `spawns.police?` does. `pnpm map-diff` has a `lifts`
  category (`--except lifts`) and `preview-map` draws them, magenta with a dot a pylon.

### Zum Zeri's lifts

- **Zum Zeri's lifts**, from OSM: the chair lift "Fabei" 49049396, on its `aerialway=pylon`
  nodes, the platter "Cippo 15" 49049395, with no pylon nodes, so on pylons added every
  `PYLON_SPACING`, and the magic carpet 325060822. Only the chair lift's stations are false (OSM's buildings stand at both ends, so a mast carries
  its ropes there: `drawSpan` draws a station where its flag keeps one, else a mast the height
  where the ropes end, 4.4 m a ropeway, 3.2 m a tow); the platter's and the carpet's are
  [true, true]. The Cerreto, Pratospilla and Lagdei lifts lie outside the play area, so
  `extractLifts` keeps none; but `extractPistes` clips to the built terrain's box, as every OSM
  area is, so the pistes beyond the play area (the Cerreto's, in Emilia-Romagna, terrain only)
  paint the ground there.

### How they are drawn

- **Drawn** (`src/render/lifts.ts`; how the chunks draw it, its layers and its shadows are in
  [architecture.md](../architecture/render-roads.md#lifts)): a ropeway's masts are 0.6 m square and 9 m over the
  ground at the foot, with a 5 m cross arm (2.2 m either side of the line) and two ropes at the
  arm, sagging 1.2 % of the span at the middle; its station's roof stands 3.2 m over the ground
  with the bull wheel's housing on it (the rope's end at 4.4 m); an end whose `stations` flag is
  false has a mast of an inner one's make rising to that height instead, so the ropes end on it. A
  tow's poles are 0.3 m and 6.5 m, with one rope sagging 0.8 % and a hut of 3.6 × 2.6 × 3 m. A
  carpet is a belt 1.2 m wide and 0.12 m over the ground, in flat stretches of at most 4 m, with a
  housing (1.6 × 1.8 × 1 m) at each end. The colours reuse `PALETTE`: `railSteel` ropes,
  `signalPole` masts, `cabinetGrey` stations, `canopyGrey` roofs, `signalBlack` belts. The rope
  runs straight, with its sag, between mast tops, so a crest between two masts could clip it:
  `ropeClearance` reads the least height of any rope over the ground under it, every metre of each
  span and both ropes of a ropeway, and `lifts.map-test.ts` demands 2 m (a person's 1.8 m and a
  little more); with the masts 4 m high in place of 9 it fails.
