# Heightmap, river carving and catchments

## Heightmap

Modules: `dtm.ts`, `terrain.ts`.

The LiDAR terrain is sampled through the projection (computed exactly on a 50 m lattice, bilinear in
between). Each node of the 4 m grid over the bounds is the mean of a 5 × 5 m square of samples,
worked out tile by tile over the listed tiles ([Pipeline](pipeline.md): an L's notch reads none). A
tile's nodes (`grid` of `dtmDem` in `dtm.ts`) read each sample's projection from the two terms of
the lattice's bilinear that one lattice row shares, worked out once per row and sample column, so a
sample costs about one DTM read. Cesena's GeoTIFF has its rows along parallels, so its pixels and
weights are worked out once for a sample column and once for a row (`geoDem`). Neighbouring nodes'
squares share their edges, whose samples are taken once: 16 a node, not 25 (`boxMeans` in
`terrain.ts`, which averages both). They are the same operations on the same doubles as a mean of
the sampler's heights at 25 points (`dtm.test.ts` holds them to the same bits), several times faster
than a bilinear a sample. The DTM read has a function of its
own (`dtmHeight`), apart from the lattice's bilinear with its anchor's offsets: through that one V8
did not inline it into the samples. The lattice's nodes lie every 50 m from 100 m south-west of
the region's anchor (`anchor` in `region.ts`), and a sample's fraction of a lattice cell is measured
from there, not from the box's corner; the build's grid lookups (`sampleGrid`, `cellTile`, the
catchments' and the rail bed's) measure a point's 4 m cell from the anchor the same way. A part that
grows the box west or south so changes no bit of the terrain under the others (`dtm.test.ts` and
`terrain.test.ts`; counted from the box's corner, nearly every node differed in its last bits).
Lunigiana's anchor is lucido's south-west corner (−2900, −6100), and Cesena's is its box's corner.
This grid is carved and flattened by the next steps; profiles and water sample the untouched terrain
(the "ground"). Over the sea the grid reads the sea step's 0 m ([Terrain beyond the LiDAR](sources-terrain.md#terrain-beyond-the-lidar)), which the carving takes down
to the sea floor ([The sea floor](water-areas.md#the-sea-floor)).

## River carving and catchments

Modules: `water.ts`, `uphill-water.ts`, `water-areas.ts`, `catchment.ts`,
`share-water.ts`.

### The water surface

- A watercourse runs the way OSM draws it, but one drawn up its valley is turned round first
  (`turnDownhill` in `uphill-water.ts`), both in play and in the extract past it: its ground climbs
  over 10 m from its first vertex to its last, no other water holds its last, and at its first no
  other water stands or some runs on from there. Drawn uphill, it would keep its foot's level under
  the whole hill, in a trench. A piece with an end off the listed tiles stays as drawn, as the
  heights there are the DTM's edge drawn on.
- The water surface is sampled every 2 m at ground − depth/2. It is made monotone downstream and
  continuous at confluences: a tributary's tail is lowered (by at most 0.25 extra slope) or ponded
  up to the level of the water it joins. The Lucido meets the Aulella below Gragnola, the Rosaro at
  Soliera. A way continuing another starts no higher than it ends and no lower than the level the
  water it joins holds its mouth at (a receiver's, the sea's, or a held way's it continues into), so
  a way held up by the water it joins backs up the way it continues too (issue #20); a way's own
  ground holds nothing up. Lowered at its start to the end of the way it continues, then ponded
  again at its mouth, round after round, such a way never came to rest, and the settling ran out of
  rounds. The water capped under a deck after the settling is settled on downstream again, so a
  held way capped there falls on from the cap rather than rising back to its level. No surface
  stands under the sea's 0 m (raised to it, and again after the decks' cap and the perched check),
  and a piece that reaches the sea (the point 1 m on past its last vertex lies in it) meets it at
  0 m as a tributary meets the water it joins, its tail lowered with the same fade (`waterProfiles`
  in `water.ts`): a river stands at the sea's level where it meets it, not under it.
### The catchment upstream of each sample

- Before the carving, the catchment upstream of every water sample is measured (`catchment.ts`):
  the samples are burned 100 m under their own surface into a copy of the grid, which is filled so
  every node drains (priority-flood with an epsilon, Barnes et al. 2014; the grid's edge is the
  outlet), each node routed to its steepest lower neighbour (D8), and the 4 m cells accumulated
  downstream. A node no listed tile holds (an L's notch, never built: [Pipeline](pipeline.md)) is
  an outlet too, below any ground and never read: the flood starts from it, so the listed nodes
  beside it are an edge, D8 drains them out of the grid into it, and it brings no area of its own,
  as no ground beyond the edge does (`catchment.test.ts` checks that a notch's ground, however high,
  changes nothing, and that it gives the fill and areas of a pit there the box's edge drains). So
  is every node of the sea, carved to its floor (`sea` of the tile pass, issue #13), so the rivers
  and the canals that reach the sea drain into it. Each piece starts with what the pieces ending
  where it begins bring, and a sample keeps the most its own burned nodes gather within a node of it
  (D8 cuts a bend's corner past a node), never less than upstream but past a fork, whose arms share
  the river by their widths (`share-water.ts`, [Forks](../water/depth-current.md#forks)); nodes
  within two of another water's are left out, and a piece's last sample keeps what came down to it
  (D8 may route the water a tail joins through it). The grid holds the Aulella's whole catchment
  down to the Soliera gauge, 4 km below Gragnola and below the Torrente Rosaro's mouth, the Rosaro's
  heads included (issue #23).
### Streams from beyond the grid

- **Streams from beyond the grid** come in as `OFF_MAP` (`off-map.ts`) lists them: each at
  OSM's crossing of the grid's edge, the box's or a notch's, with what a D8 on the ground beyond
  brings down it, the streams that join it before the play area and the grid's own ground that
  leaves across an edge and comes back included, as the map's catchments drain that ground out and
  add none of it back. The catchments add an entry at the sample of its stream's water, in play or
  beyond it, nearest its point and at least 12 m inside the grid along each axis from every node
  water leaves it at, as D8 drains no edge node; an entry whose point lies on no edge of the grid (a
  test region's, or one the grid has grown past) adds nothing (`catchment.test.ts`), and
  `off-map.test.ts` fails an entry that lies on no edge of the grid (a side of a listed tile cut to
  the box, with ground on one side and none on the other, 1 m either way). A stream under
  1 km², or one with no piece in the play area to carry it, is left out. `OFF_MAP`'s comment
  records how each entry was measured: by `catchment.ts`'s own steps (priority flood, D8,
  accumulation) on a 10 m DEM beyond the grid (the Regione Toscana's Massa-Carrara DTM, Liguria's
  DTM ed. 2023 where it has none, Emilia-Romagna's DTM 5x5 past the ridge), and the streams it
  leaves out. A part that grows the grid past an entry's point leaves the entry on no edge, so its
  stream's heads come in nowhere: when Bagnone's part (issue #22) did, the Magra came into the play
  area with 4.27 km², not 422. Such a part measures the D8 at its new edges again and moves or
  drops the entries: on a 10 m DEM of the build's terrain tiles where a listed tile lies, the
  Massa-Carrara 10 m DTM beyond them and Liguria's DTM crops where the box's edge cuts a tile
  column, nodata an outlet. Past Liguria's crops the D8 has no ground, so a basin that reaches past
  them is cut there and reads a lower bound. Zeri's part (issue #26) grew the grid over the Cisa's
  entries for the Gordana, the Teglia, the Orsara, the Betigna and the Verde, which then added
  nothing and went, and its new edges bring in no stream over 1 km² (the Gottera winds out across x
  −36300 and back in and out within 90 m, far from play), so `OFF_MAP` keeps the Fosso Carpineto,
  the Vara and the Durasca. A D8 burned with the extracts' water reads too little along the trenches where
  OSM's lines lie tens of metres off the 10 m valleys, so the entries of issue #25 come from the
  unburned DEM.
- Those are Lunigiana's; `OFF_MAP` lists Cesena's rivers from Arpae's sub-basins instead ([Rivers
  from beyond the map](cesena.md#rivers-from-beyond-the-map)).
### The checks on the catchments

- **The checks on the catchments** (`water.map-test.ts`, [Checks: water and the coast](checks-water.md))
  hold the map's areas to a D8 on the 10 m DTM, each within a tolerance: the Magra crosses y 26000
  with 54.1 ± 0.5 km² and y 3900 with 937.5 ± 5; the Taverone crosses x −4500 with 67.9 ± 0.5 and
  drains 86.7 ± 2 1.3 km above its mouth; the Torrente Bagnone meets the Magra with 59.9 ± 2; the
  Rosaro crosses y 13000 with 14.5 ± 0.5 and meets the Aulella with 83 ± 3; the Aulella reads
  200.7 ± 3 at the Soliera gauge's sample (−5119, 4715), 202.5 ± 3 where it crosses x −5300 and
  318.5 ± 3 at its mouth; the Bardine meets it with 65.3 ± 2 and the Lucido with 47 ± 2; the Verde
  drains 68 ± 2 and the Gordana 50 ± 2 at their mouths, both past braids. The Autorità di bacino del
  Magra's Piano stralcio "Assetto idrogeologico" (Relazione generale, D.C.I. n. 3 of 29/06/2016, p.
  27) gives the Taverone 87.2 km², the Bagnone 59, the Verde 68, the Gordana 50 and the Aulella
  317.6. ARPAL gives the Soliera gauge 208 km²: the gauge's own delineation is larger than the
  DTMs', so the map reads under it, and the flows per km² still come from the gauge's flows over its
  208 ([water.md](../water.md)). Sized as the gauge's 208 less the map's own D8, the Rosaro's heads
  were near twice their ground. Each `OFF_MAP` entry is read at the piece that starts within 10 m of
  its point, or, for an entry no piece starts at, at the piece whose first sample is nearest it, and
  its stream must read at least what the entry brings: a check that read the name's maximum let a
  lost head pass. The flood's heap keeps each open node's height beside it in typed arrays, and
  holds no node outside the listed tiles but those beside a listed one, the D8 stores a direction (1
  byte) and an inflow count (1 byte, the flood's mark before) a node, and the accumulation walks
  down from each node with nothing above it, last first, with no stack (the order a stack of them
  gave, so the same sums).
### The Vara and the streams over the west edge

- **The Vara and the streams over the west edge** (issue #20) come in as the Magra's heads did
  (`OFF_MAP`): the Fiume Vara and the Durasca, measured on Liguria's DTM ed. 2023 and
  Massa-Carrara's 10 m DTM. A stream that crosses the edge but never reaches the play area has no
  entry: the Torrente Dorgia runs down La Spezia's side to the gulf, outside the mask, and the
  entry `OFF_MAP` held for it until issue #20's review added its area nowhere. `water.map-test.ts`
  checks that every stream `OFF_MAP` brings in is in play and reads its area. It holds the Vara's
  first piece, where the play area's outline cuts it, at 556.6 ± 2 km² (the entry and the grid's
  own ground in between), and the Vara at Fornola at the D8's 605.6 ± 5 (the Autorità di bacino
  del Magra's PGRA, 2016, gives about 600). The Magra crosses y −8500 with 1,644.9 ± 5 and reaches
  the sea at (−11280, −12780) within 5 km² under the Autorità's 1,698.5 (Piano stralcio,
  Relazione generale). The coast's edges (issue #21) bring in no stream over 1 km² that reaches
  play, so `OFF_MAP` has no entry for it ([water.md](../water/depth-current.md)).
### A deck's clearance over water

- **A deck's clearance over water** (`profiles.map-test.ts`): 2.4 m over the water under it,
  which the build keeps by lowering the water (`capUnderDecks`, BRIDGE_CLEAR 2.5 m) but never under
  the sea's level, so where the sea holds the water at 0 m (`SEA_LEVEL`) the check asks only that
  the deck stand over it: the coast's plain has decks under 2.4 m over the sea's level (issue #21),
  such as the Ponte della Colombiera 162856704 over the Magra's estuary, standing where the ground
  does.
### The shipped water line

- **The shipped water line** (`waterLine` in `water.ts`, issue #21): every OSM vertex, the samples
  that keep the dips under decks and culverts within `LINE_TOL`, the two samples either side of a
  step of the catchment area of 0.1 km² or more (`AREA_STEP`), and every 2 m sample within
  `TRACK` + the water's reach of the track (`trackNear`). Lines between vertices spread an area
  step over the segment: the Fosso degli Stagni (311359627) starts 7 m from the canal it takes its
  water from (OSM leaves them unjoined), and the D8 brings the canal's 1.89 km² in 20 m from its
  head, so it read 0 km² at its third vertex and 1.89 at its mouth 540 m on, which the check of a
  tributary's mouth reads as the fault of a mouth taking the water it joins; and a 5 m ditch by
  Luni station (503040141) had one vertex 5.0 m from the rail and the next 5.6 m, which left 0.17 m
  of flood on the rail bed between them.
### The water beyond the play area

- **The water beyond the play area** (issue #18), in the box (`beyond` in `build-sources.ts`, which
  the trees keep off too), is burned with the play area's, owning no node and never read: each 2 m
  sample at its ground less depth/2, the lowest so far along each stretch on listed nodes. It is not
  `settle`d, as the running minimum would carry a notch's drawn-on edge into listed ground: at the
  Fosso della Lama Vecchia's (7152, 2028) that put the trench 360 m under the LiDAR's 830 m ground.
  So a river the outline cuts short of the box's edge or a notch drains on down its own water, to
  its outlet or back into the play area: the Fossi del Caresciale and della Tignosa leave
  Fivizzano's part at y 3900 and come back down the Fosso della Maulina at x 6700, and the Canal
  Grosso leaves at x 10100 and comes back at y 7800. And where water comes in from beyond the grid,
  on its edge or beside a notch, its first nodes keep their ground: a trench 100 m under it there
  would be an outlet for every water it joins. Burned alone, the play area's water held while every
  edge a river left by was the box's own, its trench ending on an outlet. Where the outline cut a
  trench short of one, it ended 100 m under the ground past the cut, and the fill made it a lake as
  high as its lowest way out, which D8 crossed by the shortest trench: where the box's west edge cut
  the Aulella 700 m short of the notch, a 2 m side stream by Soliera (way 140780331) read 108.5 km².
  Cesena's Cesuola (69271394) had the same false exit at its south edge, and drains to the Savio
  now. Each half of the rule alone fails one of these: with the entries kept but no water beyond,
  the side stream still read 108.5 km², and with the water beyond but no entries kept, an entry from
  a notch was a false exit. `catchment.test.ts` checks both: a river cut short of the grid's edge
  drains on down the water beyond the cut, not down a side stream across the lake, and water coming
  in at the grid's edge is no outlet for the water it joins. The fill lakes more than 1 m deep that
  are left lie behind places where the mapped water stops (culverts the build drops, [Features: water widths](features-water-widths.md#water)). The culverts under ground more than 10 m over their upstream end
  (`CULVERT_SILL`) are burned too (issue #24, `extractCulverts` in `culverts.ts`), owning no node
  like the water beyond the play area, so the water goes on through them; the others sit under
  embankments, where the pit fills a few metres and spills over, as the water does, and burning them
  all moved the catchments that lie by their ditches. The Torrente Teglia runs 80 m under
  Pontremoli's ridge in one (OSM's tunnel=culvert, between (−22546, 18225) and (−22484, 18277)), and
  unburned, its trench, a pit at its upstream end, filled the whole valley to the ridge's 380.3 m
  sill, so that D8 ran its 26.5 km² across the lake into the trench of its tributary the Canale
  della Madonna (793968736).
### The bed

- The bed is carved into the grid: depth/2 below the surface inside w/2, a gravel slope out to the
  bed width, then a one-cell bank back to the terrain.
