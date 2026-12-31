# Water tests and known limits

## Tests

### Flow, channel and swimming

| File | Covers |
|---|---|
| `src/sim/water/__tests__/flow.test.ts` | the calibration against Soliera (mean, months, seasons, duration curve), Thornthwaite's 685 mm, a new game's rivers alike for a start and seed and spread across seeds, the woods' drought threshold on the 30 summers' soil lows, its hold through a shower, its eased edges and the 30 years' browning |
| `src/sim/water/__tests__/channel.test.ts` | a river's depth and speed read its flow width where a polygon draws it wider than `w`, the same flow through it, the bed unchanged; the rail bed within 4 km of Monzone station dry where a stream crosses it, at the mean, in a spate and in the design flood; streams within 1 km of it set 2 m under the ground (a road's fill over the channel) running in a culvert under it, the ground dry in a spate (red with the bed read on the fill) |
| `src/sim/water/__tests__/channel.long-test.ts` (`pnpm test:long`) | a ditch of 4.4 km² in 2 m crossing the track within 4 km of Monzone station running under it in a culvert as deep as its record flood, the rail bed dry at 1.72 m³/s per km² |
| `src/sim/water/__tests__/channel.map-test.ts` (`pnpm test:map`) | the whole rail bed of the map dry where a stream crosses it, at the same three flows |
| `src/sim/water/__tests__/spans.test.ts` | `bandedSpans` giving `insideSpans`' parts to the bit, for segments on a polygon's edges and vertices, across them, by them and clear of them |
| `src/sim/water/__tests__/spans.map-test.ts` (`pnpm test:map`) | the same for every waterway of every river polygon |
| `src/sim/water/__tests__/rivers-shared.test.ts` | the Tassonaro's polygon worked out once for the two tiles it lies in, the same whichever came first, and again once every tile that held it is dropped (red with each tile working out its own) |
| `src/sim/water/__tests__/rivers-shared.map-test.ts` (`pnpm test:map`) | in every tile, the river polygons it takes from the others to the bit those it works out alone |
| `src/sim/water/__tests__/swim.test.ts` | the hold (an adult's 1.2 m²/s, a child's 0.4), off the feet and back on, a swimmer's feet 0.7 of its height under the surface and never under the bed, wading's slowing, a sprint slowed to a wade by knee depth |
| `src/sim/__tests__/water.test.ts` | the Lucido's depth and current at the mean and in a spate; the player wading across, swept, swimming and out, and dry once he gets into a car in the water; people and animals swimming out and the dead drifting; a calm dog stopping at a spate's edge; a Panda holding in the Lucido and floating off in a spate; buoyancy at 0.3 and 0.7 m; a Panda ploughing to a third slower in a second of ankle-deep water, the truck hardly; stalling; a bridge keeping a walker dry, on every verge over the water of the bridges within 2 km of Monzone; the rivers rising under rain and falling back; determinism and a save mid-swim (determinism in `water.long-test.ts`) |

### Catchments, river polygons and lakes

| File | Covers |
|---|---|
| `src/tools/__tests__/water-span.test.ts`, `water.test.ts` (`waterLine`) | a polygon's width the same along a straight river and across it, an island taking its share off it (95 m of a 100 m river with a 20 m island), a creek running in from the side the river's width at its mouth and its own 10 m up it; a vertex in a polygon taking its width where wider than the line's, none for a line with no vertex widened; the samples either side of a polygon's edge kept |
| `src/tools/__tests__/catchment.test.ts` | a braid's arms sharing the river's area at the fork and adding back to it at the rejoin; an unlisted tile's nodes (an L's notch) never read, outlets as the grid's edge is, so the ground beside them drains out and they bring no area; a river cut short of the grid's edge draining on down the water beyond the cut, not down a stream beside it; water coming in at the grid's edge no outlet for the water it joins; an inflow from beyond the grid carried down its stream from its node, and only there |
| `src/sim/water/__tests__/rivers.test.ts` | over a synthetic river polygon with an island and a lake a stream runs through (`waterIndex`): the river's level and current across the polygon, the island dry, the river's own bed beyond it; the bank square to the reach either side of the seam between two polygons of one river; the lake still at its level, its bank the nearest shore, winning over the stream; a water area's surface as the render draws it; a river polygon holding the river's water 14 m from a ditch's course outside it, and the ditch's own on its course inside (red with the nearest reach read on the whole course); over a sea cut into pieces along a tile line and the map's bound, the bank toward the coast across the cuts, from a piece with no coast of its own too, an islet's shore a shore, and the nearest edge from a piece alone; an edge closing a river polygon across its mouth no coast, a swimmer off the mouth heading for the beach beside it (red with the closure a coast); a stream with its bed under the sea's level standing at 0 m, slower by the depth the sea holds it at, and running as any river once a spate lifts it over; a long winding river polygon with an island and two waterways 64 m apart answering, on its vertices and edges, where they cross its bands' and squares' sides, and midway between the waterways, as a walk over every edge and reach (`walked.ts`, `water-oracle.ts`); a second lookup in it reading under a tenth of its outline and reaches (red with every lookup walking them all); working out which reaches run in one reading under half of its outline for each reach (red with `insideSpans`); the Tassonaro's polygon by Argigliano as the walk answers |
| `src/sim/water/__tests__/rivers-walked.map-test.ts`, `rivers-walked-cesena.map-test.ts` (`pnpm test:map`) | in every tile, `waterAt` over the ground at the mean flow, in a spate and in a great flood, and a river polygon's surface, to the bit as a walk over every edge and reach answers, at each water area's vertices, edges and band and square crossings, a hair either side of them, and on its squares' corners: Lunigiana's 1,140,842 points and Cesena's 596,505, 37,384 and 40,296 of them wet in the flood and dry at the mean flow |
| `src/sim/__tests__/water.test.ts` (the lakes) | the player swimming in the lake by the Solco di Equi and out; a Panda afloat there, drifting under 1 m with no current; in Lago Fario's 2.94 m, the swimming player's feet 0.7 of his height under the surface and his getting into a Panda afloat beside him, its wheels' ground more than 2 m over the bed |

### The drawn water

| File | Covers |
|---|---|
| `src/render/__tests__/water.test.ts`, `water-cesena.test.ts` | the Bozzetti pond one quad a cell at its level with its `still` depth; the Aulella's water and a chunk of the Magra's drawn, to the bit, as a search of every reach of the polygon gives it at each node, and that chunk reading the reaches near its nodes, not every one at each (red with the whole polygon's searched); neighbouring chunks sharing their nodes (over Lago Curadi, taller than a chunk at 169 m, so across chunks wherever a part puts the box's corner, and the Aulella's polygon); on Cesena, whose Savio's polygon reaches its map's east edge, the polygon carried on over the apron east of the map; `inPool` by cell; a ribbon's quad left out only under the water on all four corners, the Aulella's ribbons stopping over its polygon; a river's ribbon over a bed falling from 0.5 m over the sea to 1.5 m under it, each vertex carrying `heldBySea` of its bed and `seaShare` of that, never drawn under 0 m at the mean flow (red with the two left off the ribbon, or `held` taken from the drawn height rather than the bed) |
| `src/render/__tests__/water-searched.map-test.ts`, `water-searched-cesena.map-test.ts` (`pnpm test:map`) | on both maps, every chunk a river polygon's water is drawn in, the apron's too, drawing at each node, to the bit, what a search of every reach of the polygon gives there, where two reaches lie as near too (Lunigiana's 1,732 chunks and 792,029 nodes, 33,795 of them ties; Cesena's 823 and 159,659) |
| `src/render/__tests__/water-coast.map-test.ts` (`pnpm test:map`, on the shipped map's coast) | off Marinella, the sea one quad a cell 0.05 m over 0 m in its shallows' colour, the sea's whole, as deep as it stands over each node; the sea carried on over the apron south of the map at the edge nodes' depth; the Magra's polygon at its mouth drawn where `waterAt` has its level at the mean flow and in a spate, the sea holding it up; the polygon meeting the sea flush at every node they share, wholly the sea's look there (red on the sea drawn at 0 m); the polygon's share of the sea's look at least 0.75, never stepping 0.2 between two neighbouring nodes (red with the share taken from the nearest reach: 0 where the Fosso Acque Medie's comes nearest); the ribbons of the 27 pieces whose bed dips under 0 m, 41,160 vertices, 24,975 of them on 26 pieces held up by the sea, none drawn under 0 m at the mean flow or in a spate, each in `seaShare` of its hold (red with the hold left off the ribbons); a cat swimming under the pier off Bocca di Magra, 1.66 m deep, floating in the water under its deck (red with the node floated over the ground on its footing's level: on the deck, 0.91 m) |
| `src/render/sky/__tests__/water-shader.test.ts` | `seaShare` none to 0.5 m, whole from 1.2 m, growing with no step between |
| `src/render/__tests__/reflections.test.ts` | level water in front of a house mirroring what its reflected ray meets first, the wall within 2 texels of the height the ray climbs to and nothing where the ray clears the roof; a bridge's deck mirrored in the water under it and the wall past it; the mirror share 0.4, fading at the target's top edge and not at its sides, none on dry ground or with the switch off |

### Water in the built map

| File | Covers |
|---|---|
| `src/tools/__tests__/water-areas.test.ts`, `water-areas.map-test.ts` (`pnpm test:map`) | the lakes and river polygons carved ([Water areas](../map/checks-water.md#water-areas)); on both maps, the lakes' beds, levels and shores (the sea left out: its floor is its own), the dry ones, a pool all of whose nodes are its edge at its spill as the tile pass carves the lines past it (red with the lines carved once), a ring holding a cell where a cell's centre lies in it, in a listed tile (`holdsCell`), a river polygon carved to its waterways where they run in it, not a ditch's course on the terrace beside it (red with the whole course read), a river polygon's surface falling through it and its outer edge left over its waterways' bed inside it but where a road under that bed claims it, no tree, parked car or spawn in the water; Lunigiana's sea beyond the play area under 0 m but at its coastline and where the shore raises it, with no isobath of the survey in it (`sea-checks.ts`, the coast's checks) |
| `src/sim/__tests__/water.map-test.ts` (`pnpm test:map`) | every verge over the water of every bridge of the map on the deck in a spate, but the service bridge 205066208 over the canal by the Magra's mouth and the boardwalks 203887802 and 203887804 ([Known limits](#known-limits)), which must still flood, so a fix drops them |
| `src/sim/map/__tests__/ground.test.ts`, `ground-slice-N.map-test.ts` (`pnpm test:map`) | `waterAt` and `waterUnder`, with the ground and surface lookups, read from the tiles: round Monzone station and over the x = 0 and y = 0 seams, the same answers whichever of the 4 tiles there came in whichever order, with nothing else read; over the whole of Lunigiana, at 21,257,558 points before the coast's part (seeded ones, half of them by the seams, every road and river vertex and a 4 m lattice over each lake's and river polygon's box) dry, at the mean, in a spate and in a great flood, to the bit what one grid over the whole map's water answered (`water-oracle.ts`, with the sea's rules: still water's cuts no shore, the sea pieces' coast shared, its closures across a river's or a lake's mouth no coast, no river under the sea, and a river polygon's water read on its waterways where they run in it) |
| `src/sim/map/__tests__/water.map-test.ts` (`pnpm test:map`) | the rivers' widths by reach (the Lucido's, the Aulella's, the Rosaro's, the Mommio's, the Bardine's, the Bardinello's, the Pesciola's, the Taverone's (32 km of watercourse) and the Rosaro's (1,026 m) above Comano's seams, the Osca's, the Penolo's, the Magra's, the Vara's, the Amola's, the Durasca's and the Canale Lunense's, and the coast's: the Torrente Parmignola's 5 m and the plain's canals' 4 m either side of the 5 m of ground that parts them from the ditches' 2 m (135653576 and 135653584), with the Magra's estuary 124–340 m across its polygon, from `water-sizes.ts`, and its vertices' flow width 200–240 m at the median there, 1.5–2.8 m of spate deep and under 1.5 m a.s.l.; every table of flow widths never under the line's `w`, wider only inside a polygon of the piece, and the polygon's width there; the Verde's, the Magra's and the Magriola's above y 26000, by the ways either side of each threshold of the Cisa's part, and the Gordana's, the Teglia's and the Verde's again in the Zeri's: the Gordana 4/3/1 at 788274091 and 7/7/2.5 at 788274102 and 788274114, the Teglia 4/3/1 at 788273636 and 788273607, the Verde 7/7/2.5 at 788546018 above 800 m and 7/10/2.5 at 788546026 below); Lago degli Aracci, the Villaggio's pond, Lago Peloso and Lago Grande at the water the LiDAR reads over them (1,170.6, 1,193.5, 1,240.2 and 1,522.3 m within 0.5, 0.5, 0.5 and 1.5 m), holding water, their shores not raised over it; every stream `OFF_MAP` lists in play and reading its area there, at the piece that starts at its point or, for an entry beyond the outline, at the piece of its name whose first sample is nearest it (red with the Torrente Dorgia's entry, with the north's once Bagnone's part grew the grid past y 13000, with the west edge's, the Vara's, once Pontremoli's part grew the box past x −23100, and with the Gordana's once the Cisa's part moved it to x −26000: the largest area of its name passed it; and `src/tools/__tests__/off-map.test.ts`, that every entry lies on an edge of the grid, red on the Gordana's at (−26000, 21126) once the Zeri's part grew the grid); catchments growing downstream with no jump at a tributary's mouth the water it joins could have given (812989995's 1.47 km² over its last segment, where the ditch it joins reads 0, may; the Fosso degli Stagni's 1.89 km², which the D8 brings in 20 m from its head, is a step `waterLine` keeps, not a jump over its last segment), the Lucido's 47 ± 2 km², the Rosaro's 14.5 ± 0.5 at y 13000 and 83 ± 3 at its mouth, the Aulella's 202.5 ± 3 at x −5300, 200.7 ± 3 at the Soliera gauge's sample (under ARPAL's 208) and 318.5 ± 3 at its mouth, the Bardine's 65.3 ± 2; the Magra's 54 (crossing y 26000, 53.96 on the map) and the Taverone's 67.9 ± 0.5 where it crosses x −4500, the Taverone's 86.7 ± 2 1.3 km above its mouth and the Magra's 937.5 ± 5 at y 3900; the Torrente Bagnone's 59.9 ± 2 where it meets the Magra; the Vara's 556.6 ± 2 where the outline cuts it and 605.6 ± 5 at Fornola, adding to the Magra, which crosses y −8500 with 1,644.9 ± 5 and reaches the sea with 1,698.5 ± 5, under it; Comano's lakes (Lago Paduli at 1,149.7 m, Padule, Lungo and Squincio, each one level, flat over its ring); the Vara–Magra confluence monotone, each water within 3 km of Fornola and every piece of the Vara meeting the water it joins at its level, none perched over its bed on the plain (red with a way ponded at its mouth left lower at its start); on the plain, the Magra's and the Vara's polygons holding their waterways' water from inside them, over the rivers by more than 1 m only a tributary's that meets them (red with the whole courses read: 213 points of a 16 m lattice); `canals.map-test.ts`, the surface and the bed of every water on the plain never rising downstream but within 25 m of a road or the rail (red with 47 beds rising 0.01–0.5 m on the coast's canals and the Magra), and every bridge's verges dry in a spate but the 22 known limits listed there (the Magra's estuary and its canal by the mouth); none of the outline's cuts draining a river down a side stream (the stream by Soliera, way 140780331, under 1 km², Il Canalaccio under 6, the Canale del Torchio under 5); no walk or drive wall a body in a wide river meets (a parapet on its deck's level meets none), shore walls by it, read by the outline of the lake or river polygon it runs in, points within 30 m of the play area's outline left out |
| `src/render/__tests__/index.test.ts`, `figures.test.ts` | no x-ray in the water, a swimmer floating at its shoulders and never under the bed; the swim frames |

## Known limits

- **One catchment model.** Every reach runs at the same discharge per km², so a 1 km² stream
  rises and falls as slowly as the 208 km² Aulella, and the Lucido's higher, wetter catchment
  runs as the Aulella's mean one does.
- **The weather's floods are small.** The weather's heaviest day drops 127 mm at 667 m (158 with
  the gain), so the model's floods peak near 390 m³/s at Soliera, half its record.
- **The weather's highest flood tops the track's culverts.** The culverts under the track carry
  the design flood (`FLOOD`, 1.72 m³/s per km², 357 m³/s at Soliera), the highest hourly flow of
  30 years of the model's weather when they were sized; since the odds move day by day that run
  peaks at 386 m³/s (1.86 per km²) for an hour, when the ditch by Luni station (503040141, 4.4 km²)
  stands up to 5 cm on the rail bed's edge at (−6870, −11335), at 5 of the bed's 25 cm samples.
  `FLOOD` is a map input: raising it rebuilds every map.
- **Wide channels.** The depth comes from a rectangular channel as wide as the water; a spate
  spreading over the gravel would run lower than that.
- **No pools.** The rivers have no deeper pools or weirs: in a dry summer the water is nowhere
  deep enough to swim in but in the lakes.
- **A screen's mirror.** The water mirrors only what the frame shows: the sky, the far side of a
  house and what stands past the screen's top edge mirror nothing, so a turn of the view or a
  vehicle driving off the top of the screen changes what a river mirrors.
- **Still lakes.** A lake keeps its level whatever the weather (no storage in the flow model), so an
  intermittent pond is always full and a stream through a lake steps to the lake's level at its
  shore. Lakes make no sound.
- **A river polygon's depth** comes from its waterways' flow width where it is wider than their line
  (`Water.span`, [a river polygon's flow width](depth-current.md)), but the water across a polygon
  is its nearest reach's: where a tributary runs into the Aulella's polygon by Argigliano its own
  water, 0.86 km² (the Fosso di Tufo) or 17.7
  (the Tassonaro), stands lower than the river's across the width its polygon draws. Cesena's Savio,
  whose catchment the map holds only 4.7 km² of (2.95 until the Cesuola stopped draining out of the
  box's south edge, [The water beyond the play area](../map/water-carving.md#the-water-beyond-the-play-area)),
  reads a few centimetres over its polygons.
- **Snow at one height.** The snowpack lies at 667 m; the high Apuan snow and its spring melt are
  not modelled.
- **Silent floods.** The rivers sound as they do at their usual flow ([audio.md](../audio.md)),
  whatever they carry.
- **Under a bridge.** A body that walks under a bridge on the bank (not yet in the water) is taken
  to be on its deck there.
- **Two boardwalks in a spate.** The estuary's boardwalks 203887802 (at (−13398, −8745)) and
  203887804 (at (−13406, −8710)), their decks at about 1.0 m, stand millimetres under a spate over
  the marsh: the Zeri's part's basin brought the Magra's area at y −8500 nearer the D8's (depth goes
  with area^0.547, `STAGE`), millimetres more water where they had stood dry by as little. The new
  area is the truer, and no rule of the data lifts a deck whose vertices Liguria's DTM sets at 1.0
  m, or lowers the Magra's flow under its basin's. Known limits the user accepted (2026-12-11),
  listed with the next in `water.map-test.ts`, which must still flood
  ([Two boardwalks of the Magra's estuary flood in a spate](../map/limits-edges-villages.md#two-boardwalks-of-the-magras-estuary-flood-in-a-spate)).
- **A canal's mouth in a spate.** The service bridge 205066208 (deck 0.6–0.7 m) over the 18 km²
  canal 135653587, 120 m above its mouth in the Magra's estuary polygon, stands 0.42 m under a
  spate (the canal's 4 m line, 1.05 m over a bed of −0.5 m): the NC5 draws its last 300 m 8–24 m
  across, and 7.1 m would clear it. The polygon's width covers only the canal's last two vertices
  (247 and 280 m). A known limit after three rounds ([The coast's part keeps eight limits that no rule for every feature alike clears](../map/limits-accepted.md#the-coasts-part-keeps-eight-limits-that-no-rule-for-every-feature-alike-clears)).
- **Engines.** An engine that stalled in the water runs again once out of it: nothing hydrolocks.
- **A still sea.** The sea stands at 0 m: no tides, waves or currents, and a river stands no lower
  than it wherever its bed lies under 0 m, up a canal too, not only at its mouth.
- **The estuary's depth.** A river polygon held up by the sea is coloured by its waterway's depth
  over its bed, the sea by its own over the ground, so where they meet the colour steps a little:
  along the Magra's mouth the polygon reads 2.56–3.23 m deep, the sea 1.3–3.5 m (its nodes on the
  closure stand on the polygon's ground, 1.3 m under the sea), a few lighter triangles along the
  closure. The full map and the minimap draw the estuary in the rivers' colour still.
- **Far out to sea.** A swimmer heads for the nearest coast of the sea pieces its tile holds
  (those within 32 m of it); more than a tile's width out, where none of them has any coast, it
  heads for the nearest edge of its own piece, a cut, and finds the coast from the next tile. The
  retired coast test region had no such water.
