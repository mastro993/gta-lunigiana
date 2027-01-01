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
`water.map-test.ts`), but `w` is one number a piece of water, and a reach of 85 m across would pass
the tile's halo (`HALO`, 32 m, which a river lies whole in, [water.md](../water/depth-current.md)),
so the line keeps 25 m at most for its carve and its reach, and the width of its water in the
polygon is a table per vertex of its own
(`Water.span`, [The flow width of a river polygon's waterways](water-areas.md#the-flow-width-of-a-river-polygons-waterways)).

## The beds the orthophotos show

The rule of [Width, bed half-width and depth](features-water-widths.md#width-bed-half-width-and-depth)
was judged against the gravel or rock seen between the canopies on Regione Toscana's 2010 orthophoto,
and on the 2023 one (`rt_ofc.5k23.32bit`, 20 cm) in Comano's and Zeri's parts, in sections across
each stream. `water.map-test.ts` holds the built beds to them at a point of 16 reaches.

On 21 reaches of 6 to 200 km² whose gravel lies open, the rule's bed averages 0.96 of the width
seen, with a typical error of a factor of 1.4 (the Lucido's river, measured by hand, is not among
them). With the floor read within 0.5 m of the lowest point instead of 1 m it averaged 0.79: that is
the channel of the usual flow, without the gravel a spate fills.

| Reach | Bed seen | Water seen |
|---|---|---|
| Fiume Magra, its source to Previdè | 5–10 m, median 6 | |
| Fiume Magra, first 5 km below Previdè | 8–12 m at 4 of 5 sections | |
| Fiume Magra at Pontremoli | 6–42 m, 10–15 at the old town | |
| Fiume Magra, Groppoli to Villafranca | over 100 m | |
| Fiume Magra, Barbarasco to Aulla | 29–282 m | 18–37 m, median 25 |
| Torrente Aulella, Fivizzano's west edge to Aulla | 15–45 m, median 30 | 8–21 m, median 11 |
| Torrente Aulella at Gragnola | 25–35 m | |
| Torrente Aulella at Codiponte | 10 m, wooded | |
| Torrente Lucido, Monzone to Gragnola | 22 m, wider at Pian del Molino | |
| Torrente Lucido, Vinca branch | 6–11 m below 250 m, 4–6 m up to 400 m, a 3–6 m gorge under Vinca | |
| Torrente Rosaro, Fivizzano to Soliera | 10–28 m, median 13–15 | 2–8 m |
| Torrente Bardine below Bardine | 18–47 m, median 27 (6–25 m on the 2023 photo, its bars grown over) | 4–18 m, median 10 |
| Torrente Bardine and Bardinello above it | 6–32 m, median 15 | 2.5–12 m, median 5 |
| Torrente Pesciola | 7–10 m in the canopy's gaps | |
| Torrente Taverone | 6–55 m, median 17 | 4–10 m, median 5 |
| Torrente Bagnone below the Redivalle | 13–26 m, median 17 | 2–4 m, median 3 |
| Torrente Redivalle below the Fiumenta | 7–15 m, median 10 | 1–3 m |
| Torrente Verde, Guinadi to Pontremoli | 8–60 m, median 20 | 2–8 m, median 4.5 |
| Torrente Gordana below Zeri | 6–20 m, median 12 | 3–5 m |
| Torrente Magriola below 385 m of ground | 5–25 m | 3–6 m, median 4 |
| Torrente Teglia | 2–12 m, median 6, in the canopy's gaps | |
| Torrente Osca and Torrente Penolo on their fans | 8–47 m, median 28–32 | under 5 m |

In Liguria, where Regione Toscana's recent photos stop, the widths were read on the NC5's
watercourses (WFS `M2052`, layers `L6896`, `L6919` and `L6920`), each a channel between its banks
(issue #20): the Fiume Vara's channels are 12–139 m across (median 34), the Durasca's 4.3–12.8 m
(median 8) down to x −21085 and 10.5–18 m (median 15) below, and the Torrente Amola's 3–10 m in its
hills, 5.8–24 m (median 8) in a riverbed of 15–30 m across the plain, and 4.8–7.3 m to the Magra.
