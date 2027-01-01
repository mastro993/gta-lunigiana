// The catchments that come into each map's grid across its edges from beyond it, which a D8 on the
// grid's own ground cannot gather (`inflows` in build-terrain.ts).
import type { MapId } from "../maps.ts"

/** A stream coming in: its OSM name, where it crosses the grid's edge and the catchment it brings. */
interface Entry {
  readonly name: string
  readonly at: readonly [number, number]
  readonly km2: number
}

/**
 * Catchments beyond the map's grid that drain into it, km², each at the point on the grid's edge
 * (the box's, or a notch's: tiles no part lists) where its stream comes in (OSM's crossing): what a
 * D8 brings across the edge down the stream and the streams that join it before the play area, the
 * grid's own ground that leaves it across an edge and comes back included, as the map's catchments
 * drain that ground out and add none of it back (catchment.ts). A stream over 1 km² is listed, and
 * reaches the play area. A test region takes the entries of the map it is built from.
 *
 * Lunigiana's, measured on a 10 m DEM in the local frame (2026-12-09): Regione Toscana's Massa-Carrara 10 m
 * DTM, and Regione Liguria's DTM ed. 2023 (5 m cells) where it has none, 6,500 × 4,900 cells over
 * x −66000…−1000, y −9000…40000, OSM's rivers and streams burned 10 m into it, by the build's own
 * priority flood and D8 (the steps of `catchments`): the Taverone's 33.76 at its crossing, the
 * Rosaro's 7.13 and the Canale del Lamaro's 1.25 agree with the 33.7, 7.1 and 1.2 of the part
 * before (issue #22), and the Vara reads 553.6 at x −23100 where that part's D8 gave 552.4.
 * Pontremoli's part (issue #24) grew the grid west to x −24700 (y 10000…26000; x −24000 below) and
 * filled the notch north of y 14000 west of x −13500, so the Magra's, the Torrente Bagnone's and
 * the Vara's heads, the Durasca's, the Fosso di Cambertano's and the Gorda's no longer lay on an
 * edge. What came in over its new edges with over 1 km²: over the west edge the Vara (552.6 at
 * (−24000, 3995), the basin's 553 km² in Liguria and Zeri up to x −53130), the Durasca 7.2, and at
 * x −24700 the Torrente Gordana 37.6 (its last crossing, after two that lose it again), the Teglia
 * 13.3, the Orsara 9.5 and the Betigna 7.5; over the north edge, y 26000, the Magra 54.1, the
 * Torrente Verde 47.5, the Magriola 22.8 and the Pilaca 3.0. Left out: streams under 1 km² (the
 * Fosso di Cambertano's 0.91 and the Torrente Dorgia's 0.93 at x −24000, the Caprio's 0.8, the
 * Canale dei Boschi's 0.75, the Mangiola's 0.72), and the Torrente Cappelletto's 1.30, a stream OSM
 * leaves unnamed that comes back in at (−24000, 9530) with 5.2 and the Pilaca's second arm's 2.0
 * at (−24014, 26000), none with a piece in the play area to carry it (as the Torrente Dorgia's
 * before them): the only piece there, OSM way 788274864, runs 82 m along y 26000 and reads 0.04 km².
 * Only the Vara's, the Durasca's and the Carpineto's edges are as they were.
 * The Cisa part (issue #25) grew the box to x −28800 and y 35000 and listed column −13's tiles
 * whole, so its grid reaches x −26000 (y 10000…26000): the y 26000 heads (the Magra, the Verde,
 * the Magriola, the Pilaca: their sources now lie in the grid, which gathers them) and the x
 * −24700 ones lay inside it and came in nowhere, and the Magra left the play area with 1,580.7 km²
 * of its 1,633. Measured again by a D8 over x −58000…−4000, y 8000…48000 (2026-12-10): the build's
 * own terrain tiles over the grid and Massa-Carrara's 10 m DTM beyond it, unburned (nodata, past
 * the regional border, is an outlet; no basin below reaches it). It gives the heads of the part
 * before as they were measured: the Magra's 54.11 at y 26000, the Verde's 47.66, the Magriola's
 * 22.84, the Gordana's 37.2, the Teglia's 13.3, the Orsara's 9.6, and 421.5 for the Magra at
 * (−14776, 14000) against 418.2. A D8 burned with the extracts' water read 0.1 km² along the
 * trenches, OSM's lines lying tens of metres off the 10 m valleys. The new edges (x −26000 for y
 * 10000…26000, y 10000 for x −26000…−24000, y 26000 for x −28800…−26000, x −28800, y 35000, and
 * x −8000 for y 26000…35000) take what the ground beyond them drains across: over x −26000 the
 * Torrente Gordana 31.3 at OSM's crossing (−26000, 21126), the Teglia 10.3 (9.04 at (−26000,
 * 17590) and the Fosso dell'Ardotta's 1.21 at y 18235, which joins it before the play area), the
 * Betigna 4.6 at (−26000, 23975) and the Orsara 3.3 (the Canale del Bosco's, at (−26000, 16575),
 * which joins it before the play area); over x −28800 the Torrente Verde 1.9 at (−28800, 27009).
 * Under 1 km² and left out: the Torrente Serra's 0.65 and the Torrente Darnia's 0.53 at y 26000,
 * the Fosso del Baione's 0.94 and rivulets of 0.25–0.65 along x −26000. Every OSM stream over the y
 * 35000 and x −8000 edges leaves the grid (the Baganza, the Parma's streams, the Tarodine), and the
 * D8 drains no ground in across them.
 * The Zeri part (issue #26) grew the box to x −36300 and listed the tiles over y 12000…30000 west
 * of the Cisa's, so the grid's west side is x −36300 for y 12000…30000, its south side y 12000 for
 * x −36300…−26000, its north side y 30000 for x −36300…−30000, and the Cisa's west side x −30000
 * (the tile edge under its x −28800) for y 30000…35000; x −26000 is an edge for y 10000…12000 alone.
 * All five entries of the Cisa's part (the Gordana's, the Teglia's, the Orsara's and the Betigna's
 * at x −26000, the Verde's at (−28800, 27009)) lie inside it now and add nothing (`entries` in
 * catchment.ts): the grid holds their basins and the map reads the Magra 421.39 km² at (−14776,
 * 14000) against the D8's 421.82 (it read 414.4), 936.03 at y 3900 against 937.55. Over the new
 * edges a D8 on the same 10 m DEM (the build's tiles, Massa-Carrara's 10 m DTM beyond them and, over
 * x −38000…−36300, Liguria's DTM crops of the tile column −19; the streams not burned) brings no
 * stream over 1 km² in. Over x −36300 the Rio dei Pianazzi (OSM 447748279, flowing east into play
 * at y 25913) reads 0.02 km² at the edge, the unnamed streams 291218363, 291218862 and 295271062
 * (y 18589, 17436, 21760) 0.35, 0.39 and 0.17; the Gottera, which winds across it at y 14380…14505
 * 6 km from the play area's outline (it leaves play at (−33755, 19968)), re-enters with 33.63 and
 * leaves again 90 m on. Over y 12000 the Mangia, the Canale di Suvero (twice) and the Torrente
 * Bruschi, and over y 30000 the Gotra, the Lecora, the Rio, the Barbigareccia and the Userecchia,
 * leave the grid; the Vara's entry (the basin's 553 km² up to x −53130) stands, its D8 holding the
 * ground of the grid that drains south across y 12000, and the north's streams run down to the Taro.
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
 *
 * Cesena's are what Arpae Emilia-Romagna's sub-basins of the surface water bodies (Piano di gestione
 * 2021, CC BY 4.0) hold more than the map's own ground gathers where each sub-basin ends: the Savio
 * drains 427.3 km² above the Borello's mouth at (−4686, −9671), 99.4 of them the map's, the Borello
 * 128.7 (28.3), the Mazzocco 46.8 (7.9) and the San Marino 34.7 (16.3) at their mouths, and the
 * Marecchia 461.9 where it passes (13049, −17584), 56.9 of them the map's and 57.3 what the last two
 * bring. The Uso's is its first sub-basin's ground south of the edge. The rest are ditches.
 */
export const OFF_MAP: Readonly<Record<MapId, ReadonlyArray<Entry>>> = {
  lunigiana: [
    { name: "Fosso Carpineto", at: [6000, 1062], km2: 1.7 },
    { name: "Fiume Vara", at: [-24000, 3995], km2: 552.6 },
    { name: "Durasca", at: [-24000, -1331], km2: 7.2 },
  ],
  cesena: [
    { name: "Fiume Savio", at: [-6495, -24000], km2: 327.9 },
    { name: "Torrente Borello", at: [-10000, -14972], km2: 100.4 },
    { name: "Uso", at: [464, -24000], km2: 3.2 },
    { name: "Marecchia", at: [6521, -24000], km2: 347.7 },
    { name: "Torrente Mazzocco", at: [11107, -24000], km2: 38.9 },
    { name: "Rio San Marino", at: [14703, -24000], km2: 18.4 },
  ],
}
