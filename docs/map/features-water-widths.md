# Features: water widths

## Water

Every watercourse (`waterway` river, stream, canal, ditch or drain: `WATERCOURSES`) except culverts
(a stream crossing a road at grade dips under it, [Water under decks](water-under-decks.md)), but
for a culvert under a CTR rail bridge (`AFE` `Sede` 063), which runs in the open under its span
(`openCulvert` in `build-sources.ts`): OSM maps the Canale di Campiglia's pass under the line by
Gassano as a culvert (way 865496237), under the CTR's 6.7 m bridge, its channel open under the span
on the 2010 and 2023 orthophotos; dropped, its two ends dug the bank beside the bridge and left 1.0
m of track over the ground. Two more stay on lucido: the Canale della Selva's under the 22 m bridge
south of Gragnola and a stream's under the 114 m bridge by Equi Terme. A weir's or a dam's way is
its crest across the river, which no water runs along, so it is left out (since issue #19): carved
as a 2 m stream it cut a channel along the crest and burned it into the catchments, the weir
1161664525 across the Taverone stepping 0.3 m back up at its middle and Fivizzano's dam 172651758
running 24 m along its crest 6.2 m down into the gorge and 1.8 m back up, and the headrace
1109597179 started 6.4 m under its own ground.

### Width, bed half-width and depth

Each piece of water has a water width, a gravel-bed half-width and a depth. A stream or a river that
drains 2 km² or more takes them from its own channel, reach by reach; every other watercourse has a
class, by its name and kind.

#### By reach

`reaches` in `water-reaches.ts` cuts a way into pieces where its width changes, since OSM draws a
river as few long ways: the Fiume Magra is one way of 28 km from Previdè. A piece has one size, so
the file format and the game know nothing of the cuts.

- **The channel's floor** is measured on the uncarved terrain, in sections 20 m apart square to the
  line: the run of ground within 1 m of the section's lowest point, the gravel beside the water
  included, which is sought within 12 m of the line, as OSM's line lies off the channel in places. A
  reach's floor is the median of the sections within 150 m up and down it. A way with fewer than
  five sections has none.
- **What the catchment gives** is 4.8 m × (km²)^0.27, which follows the medians, over all of
  Lunigiana's streams, of the ground within 0.5 m of the lowest point, the channel the usual flow
  keeps: 5.5 m at 1–2 km², 9 at 8–20, 13 at 35–60, 15 at 60–120 and 23 at 120–300. The catchments
  themselves read the carved water, so the build takes a stream's catchment as the km of watercourse
  OSM maps upstream of it (`upstreamKm`: each way that ends on it, and theirs, each once; an arm of
  a river brings the river's, and a mill's or a ditch's way out of one that goes on under its name
  none of it) over 3.8 km a km², the maps' median at every size. What comes in from beyond the grid
  (`OFF_MAP`) counts too.
- **The bed's width** is the geometric mean of the two, to 2 m, and 6 m at least, the narrowest the
  4 m grid carves. The floor counts between 0.4 and 2.5 times what the catchment gives: past that it
  is a terrace beside the channel, or a terrain too coarse to show one (Liguria's 5 m cells, the
  10 m DTM). So a gravel fan is wide and a gorge narrow, and one odd section makes no step.
- **The water** takes half a wide bed, and all but 1 m either side of a bed up to 8 m wide; between
  them it is 6 m. It is a quarter as deep as it is wide, from 1 to 2.5 m. The bed stops at 27 m and
  the water at 25 m, the Magra's below Aulla: past that an OSM river polygon draws the river and
  carves its bed, and gives its water the width it flows over
  ([The flow width of a river polygon's waterways](water-areas.md#the-flow-width-of-a-river-polygons-waterways)).

| Bed | Water | Bed half-width | Depth |
|---|---|---|---|
| 6 m | 4 m | 3 m | 1 m |
| 8 m | 6 m | 4 m | 1.5 m |
| 12 m | 6 m | 6 m | 1.5 m |
| 16 m | 8 m | 8 m | 2 m |
| 26 m | 13 m | 13 m | 2.5 m |
| 40 m | 20 m | 13.5 m | 2.5 m |

A way is cut where the width moves by a quarter, 200 m from its ends and from the last cut at least,
and never at a node another way holds, so a stream still meets a river that runs on past its mouth.

#### By class

| Water | Width | Bed half-width | Depth |
|---|---|---|---|
| Streams OSM names, where they drain under 2 km² or run on the plain (under 5 m of ground, `PLAIN`), and named canals and ditches | 4 m | 3 m | 1 m |
| Unnamed streams there, ditches and drains (the NC5 draws a ditch's channel at 82 of 169 sections; counting the others as under 2 m, their median is 2.0 m), and an unnamed canal above 5 m of ground | 2 m | 3 m | 1 m |
| A `waterway=canal` on the plain: 4.0 m between its banks on the NC5 at 360 sections of 37 ways (2.8–7.2 m between the 10th and the 90th percentile) | 4 m | 3 m | 1 m |
| Canale Lunense: a lined channel 3.3–6.3 m between its walls on the NC5 (median 5.3, 80 sections), 4–7 m of water on the 2010 orthophoto by Albiano | 5 m | 3.5 m | 1 m |
| Torrente Parmignola: 5 m between its banks on the NC5 (146 sections 40 m apart, 2.75–14.75 m; OSM's `width=15` is nominal) | 5 m | 3.5 m | 1 m, a river's ways 2.5 m |
| Torrente Lucido, its river part, from Monzone to Gragnola: 22 m of gravel on the 2010 orthophoto, where its channel gives 16 m | 11 m | 11 m | 2.5 m |
| Cesena's Torrente Borello: 10 m of floor within 0.5 m of its lowest point on the 5 m DTM and 18 m within 1 m (medians of 177 sections) | 12 m | 6 m | 2.5 m |
| Cesena's Torrente Mazzocco: 28 and 70 m (78 sections) | 14 m | 11 m | 2.5 m |
| Cesena's rivers between banks OSM draws | the banks' median distance | half of it and 1 m | 2.5 m |

The named ones of the table are in `MEASURED` (`water-sizes.ts`): the terrain does not show their
channel, or shows it too coarsely. The Lucido's river is there because the game starts beside it, and
the rule draws it narrower than it is.
