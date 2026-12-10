// The catchments that come into the map's grid across its edges from beyond it, which a D8 on the
// grid's own ground cannot gather (`inflows` in build-terrain.ts).

/**
 * Catchments beyond the map's grid that drain into it, km², each at the point on the grid's edge
 * (the box's, or a notch's: tiles no part lists) where its stream comes in (OSM's crossing): what a
 * D8 brings across the edge down the stream and the streams that join it before the play area, the
 * grid's own ground that leaves it across an edge and comes back included, as the map's catchments
 * drain that ground out and add none of it back (catchment.ts). A stream over 1 km² is listed, and
 * reaches the play area.
 *
 * Measured on a 10 m DEM in the local frame (2026-12-09): Regione Toscana's Massa-Carrara 10 m
 * DTM, and Regione Liguria's DTM ed. 2023 (5 m cells) where it has none, 6,500 × 4,900 cells over
 * x −66000…−1000, y −9000…40000, OSM's rivers and streams burned 10 m into it, by the build's own
 * priority flood and D8 (the steps of `catchments`): the Taverone's 33.76 at its crossing, the
 * Rosaro's 7.13 and the Canale del Lamaro's 1.25 agree with the 33.7, 7.1 and 1.2 of the part
 * before (issue #22), and the Vara reads 553.6 at x −23100 where that part's D8 gave 552.4.
 * Pontremoli's part (issue #24) grew the grid west to x −24700 (y 10000…26000; x −24000 below) and
 * filled the notch north of y 14000 west of x −13500, so the Magra's, the Torrente Bagnone's and
 * the Vara's heads, the Durasca's, the Fosso di Cambertano's and the Gorda's no longer lie on an
 * edge: they are the grid's ground. What comes in over the new edges with over 1 km²: over the
 * west edge the Vara (552.6 at (−24000, 3995), the basin's 553 km² in Liguria and Zeri up to
 * x −53130), the Durasca 7.2, the Torrente Gordana 37.6 (its last crossing, after two that lose it
 * again), the Teglia 13.3, the Orsara 9.5 and the Betigna 7.5; over the north edge, y 26000, the
 * Magra 54.1 (down from its source at (−16580, 29042) and the ridge east of it), the Torrente Verde
 * 47.5, the Magriola 22.8 and the Pilaca 3.0. Left out: streams under 1 km²
 * (the Fosso di Cambertano's 0.91 and the Torrente Dorgia's 0.93 at x −24000, the Caprio's 0.8,
 * the Canale dei Boschi's 0.75, the Mangiola's 0.72), and the Torrente Cappelletto's 1.30, a
 * stream OSM leaves unnamed that comes back in at (−24000, 9530) with 5.2 and the Pilaca's second
 * arm's 2.0 at (−24014, 26000), none with a piece in the play area to carry it (as the Torrente
 * Dorgia's before them): the only piece there, OSM way 788274864, runs 82 m along y 26000 and
 * reads 0.04 km².
 * Comano's part (issue #23) filled the notch from x −4000 to 10000 up to y 24000, so the Torrente
 * Taverone's 55.2 at (−2435, 14000) and the Torrente Rosaro's 9.5 at (4879, 14000), which came in
 * across it, are the grid's own ground now and their entries are gone (an entry off the grid's edge
 * adds nothing, so a stale one would claim area the map's own ground holds). The part's new edges,
 * y 24000 for x −4000…10000 and x 10000 for y 14000…24000, bring in no stream over 1 km²: 10
 * streams OSM maps cross them and all 10 flow out (the Torrente Liocca, the Rio dei Frasconi, the
 * Torrente Enza, the Torrente Cedra, the Andrella, the Secchia, the Torrente Biola, the Rio
 * Torbido, the Rio de Vinduri and an unnamed one: they run down the Po's side of the ridge, which
 * is Toscana's border), and a D8 on the ground of the tiles and of Emilia-Romagna's DTM 5x5 beyond
 * them (3 km north, 2.8 km east), the streams burned 10 m, brings at most 0.40 km² across them, at
 * (10005, 17565), against the 1 km² listed; the same D8 gathers the Taverone's 33.8 and the
 * Rosaro's 7.1 at their own crossings of y 14000, as the entries' 33.7 and 7.1 were. Over the notch
 * east of x 6000 south of y 2000 the edge is as before (issue #22): the Fosso Carpineto 1.7: 1.0
 * at its crossing and the Fosso dei Panni's 0.4 and rivulets' 0.3, which join it before the play
 * area's edge at x 5700.
 * The coast's part (issue #21) adds the grid's east edge, x −4000 for y −16000…−8000 (the tiles past
 * its rectangle at x −4600, none listed), and its west edge, x −16000 for y −16000…−10000, and
 * brings the Magra across the old south edge: the Overpass API (2026-12-09) maps 5 streams across
 * the east edge, one coming in, the Torrente Carrione at (−4000, −10596), which goes into a tunnel
 * at (−5128, −12379) and meets the sea at (−6238, −14403) (way 86258980's end, on the coastline),
 * 1.07 km from the play area's outline at its nearest, where it crosses the edge (1.71 and 1.93 km
 * at the tunnel and the sea): it enters no play, as the Torrente Dorgia's, and the 3 unnamed streams and the Fosso di Valenza
 * flow out (y −8967, −9052, −9317 and −8512); and 5 across the west edge, all flowing out
 * (y −10164, −10335 and the tunnels at −10987, −11161, −11485). None brings a km² into play.
 */
export const OFF_MAP: ReadonlyArray<{
  readonly name: string
  readonly at: readonly [number, number]
  readonly km2: number
}> = [
  { name: "Fosso Carpineto", at: [6000, 1062], km2: 1.7 },
  { name: "Fiume Vara", at: [-24000, 3995], km2: 552.6 },
  { name: "Durasca", at: [-24000, -1331], km2: 7.2 },
  { name: "Torrente Gordana", at: [-24700, 22314], km2: 37.6 },
  { name: "Torrente Teglia", at: [-24700, 17534], km2: 13.3 },
  { name: "Torrente Orsara", at: [-24700, 17090], km2: 9.5 },
  { name: "Torrente Betigna", at: [-24700, 24115], km2: 7.5 },
  { name: "Fiume Magra", at: [-19538, 26000], km2: 54.1 },
  { name: "Torrente Verde", at: [-22000, 26000], km2: 47.5 },
  { name: "Torrente Magriola", at: [-19920, 26000], km2: 22.8 },
  { name: "Torrente Pilaca", at: [-23296, 26000], km2: 3.0 },
]
