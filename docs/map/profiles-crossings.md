# Profiles: rail, overpasses and twins

## Rail

### Rail over and under roads and streams

- Rail (`rail-levels.ts`): at a level crossing the rail keeps its own grade and the road meets it
  (the road's profile, after the rail's, is pinned to it at the shared node): a rail pinned to the
  road's natural level made a V of 3.8–5.1% in its grade within ±5 m (an 82 m vertical curve at
  Via Nuova). A road under a rail bridge (or in a tunnel under the rail) keeps at least
  `maxheight` (4 m when untagged) plus a 1.5 m deck below it, and a tagged underpass at grade under
  a rail bridge keeps the rail at least that far over the road's natural level: a sign gives the
  least clearance, and an exact pin at Via delle Cave (`maxheight` 3.20, the deck 1.1–3.3 m higher
  on the LiDAR) held the line 2.5–3.0 m under its bed for 1.9 km, from Equi Terme to the Aiola
  tunnel. A road's tunnel under the rail gives the rail no such bound: the ground over its bore is
  the rail's own bank, not the road, so the road dips under the rail instead. Read off the bank, the
  seven tagged tunnels under Sarzana's part's tracks asked the rail 2.6–6.6 m over its bank, humps
  (Via Termo's, under Vezzano Ligure's four tracks, read 30.5 m off their 29.4–31.4 m bank and held
  them at 35.9 m, with the platforms along them; Via Emiliana's, under the Genova–Pisa's 4 m bank
  across the plain, at 19.8 m over its 14.5 m); the three tagged underpasses in Tuscany are roads at
  grade under bridges. A road bridge over
  the rail keeps its surface at least 5.5 m over the rail's bed (the rail head 0.12 m, the ATR
  220's 4.185 m, 0.3 m clear and the render's 0.9 m deck), the rail held under the line between
  the uncarved ground at the bridge's ends less 5.5 m: at the Equi Terme overpass the roof
  stood 0.46 m in the deck, and now clears it by 1.14 m. That deck stands at least 5.5 m over the
  uncarved ground at the crossing, where the track runs (the bare-earth model has no deck), so the
  rail is never held under its ground there and the road, profiled after it, rises instead: the
  line between the ends' ground of the SR445's 396 m viaduct north of Gragnola (152.6 and 144.9 m,
  its ends down in the valley; the track's ground 157.3 m) held the line 12 m under the ground, and
  a 22 m residential bridge by Gassano, 4.7 m over the track's ground, dipped it 0.8 m in a V whose
  grade changed 4.2% over 20 m. Both now run at grade, the viaduct level at 162.8 m over them: its
  ends' ground is the valley's as the LiDAR flew it before the road's 2017 variant was built (the
  2010 orthophoto shows no road there, the 2023 one the deck's shadow cast far off it over the
  Aulella and the line), so the line between them is no guess of its deck. In Cesena the line ran
  2.9 m under its ground below the Viadotto Pontescolle and 4.1 m below the Viadotto John
  Fitzgerald Kennedy, and now runs at grade under both. The rail stays at least 3 m above a river
  it bridges (wider than 4 m); over the rest, under the CTR's short bridges, it keeps its level and
  the water dips under the deck ([Water under decks](water-under-decks.md)). The named streams' 4 m
  is the build's guess where it measured none ([Width, bed half-width and depth](features-water-widths.md#width-bed-half-width-and-depth)): under the
  CTR's 6.7 m bridge by Gassano the Canale di Campiglia runs 1.5 m under the line, and held 3 m
  under it the line rose 1.9 m, its grade changing 4.1% over 20 m. A rail tunnel
  passes under everything: the 3.2 km of the line's tunnel from Equi Terme to Argigliano run under
  the streams on the hillside. The rail's output keeps the profile samples where its elevation
  bends by more than 0.03 m (roads: 0.25 m), so the line drawn and driven follows the grid it was
  written into.
### Twin tracks

- **Twin tracks** (`rail-twins.ts`, issue #19): two tracks side by side stand on one formation. The
  rail is profiled a chain at a time, each track of a double line its own chain, so each was fitted
  apart from the other: north of Aulla the Pontremolese's two, 3.9–5.6 m apart, stood 1.5 m apart in
  level at their twin tunnels' south portals and 2.8 m at the north ones. A track fitted after a
  twin of its kind (both bridges, both tunnels or both at grade) keeps within 0.1 m of the twin's
  level where they stand on one formation: no gap over 6 m (`SIDE`, `TWIN`) between the tracks of
  their kind lying from one to the other (a deck or a bore between two tracks at grade is no track
  of their formation; on Lunigiana's rail the kind filter changes no profile), whatever their
  headings (a switch's diverging track, a crossing at grade); past that the allowance grows by 2/3 m
  a metre of the widest gap (`PART`, a 2:3 bank between their formations) between tracks within 15°
  of parallel, up to 40 m apart (`REACH`, a yard's width), past which they bind each other no more.
  Its points 2 m apart along it take the bounds, each holding at its own sample (`Bound.here`), on a
  deck or not. Bound only by a twin within 6 m and 15° of parallel, the outer two of Vezzano
  Ligure's four tracks, 15–17 m apart with 3.4–6 m between neighbours, were fitted each from its own
  ground, 2.6 m apart, and the two between could keep to neither; the tracks of Santo Stefano di
  Magra's yard throat, leaving their switches at over 15°, stood 0.4–0.7 m apart within 6 m. A deck
  ships straight between its ends, but where that line breaks a twin's bound inside it by more than
  the bend tolerance (`RAIL_TOL`, 0.03 m) it bends, at the bound the line breaks most, at the
  bound's level, and so on either side until no line breaks one: the fewest straight spans that keep
  to the twin, between knots (`deckKnots` in `lifted-runs.ts`). At the triangle's north apex the
  Pontremolese's up track and the link's leave one switch (687047798, (−17850, −2583)) side by side
  on decks, 1045531422 and 1045531424, and the Pontremolese climbs from there to fly over toward
  Vezzano Ligure (its next deck, 86258947, is OSM's layer 2) as the link falls to the Genova–Pisa,
  each on one deck from the switch's approach: shipped straight, the bounds the track fitted first
  put on the other's samples held in the fit but not in the deck shipped, and the two stood 1 m
  apart where they part, (−17909, −2698). The link's deck now climbs with the Pontremolese's, within
  0.1 m of it, and falls from there; its other track's deck (237201708) bends likewise. Shipped as
  fitted instead, the link held to the climbing track and then fell at the grade limit, its grade
  changing past `railway.map-test.ts`'s 4% over 20 m. Of the decks and bores that bend, some move by
  less than the 0.05 m the map's 0.1 m rounding drops. The earlier fits round the
  switches each mended some places and broke others: smoothing a cut window's end along its
  least-squares line, the smoothing reading the raw ground on past a switch, and binding tracks up
  to 8 m apart as one formation.

## Overpasses

### Roads under and over roads

- Overpasses (`road-levels.ts`): the rail bridge's rule holds under every road bridge too, so local
  roads pass under a motorway's overpasses. A drivable road under a profiled road's bridge, or in a
  tunnel under a road, keeps its `maxheight` (4 m when untagged) plus a 1.5 m deck under it. Of the
  two roads, the one profiled second takes the bound: it dips under the road above, or, a bridge,
  rises over the road below. A bridge or a tunnel in an earlier pass than the other road takes it
  too, from that road's natural level (its mean uncarved ground within 35 m) and 0.3 m more, as the
  rail does over a tagged underpass: a junction pinned under a Cesena slip road's bridge held a
  service road 1.6 m under its deck (0.18 m over its natural level, which without the 0.3 m left it
  5.32 m), and the Secante's tunnels ran 2.8 m under Cesena's streets. A road at grade never rises
  over a tunnel: a car park's ramp under a Cesena square lifted the square 5.6 m. So a tunnel
  fitted before a road at grade of its own pass over it takes the bound from that road's natural
  level too (issue #20): bound by nothing, the A15's slip road 1364364906 at (−18155, −1218),
  fitted before the A12's slip road 23487716 over it, stood 0.36 m over it, and Cesena's car park
  ramp 68296970 at its square's level, 0.24 m over Via Piazzale Sanguinetti at (586, 579); the ramp
  now runs 29.3–29.4 m, 5.9 m under the street, its north mouth at (594.1, 599.6) under a head
  wall, and the roads at grade at its two mouths fall 6 m into it ([Cesena's car park ramp drops into a garage mapped at grade](limits-accepted.md#cesenas-car-park-ramp-drops-into-a-garage-mapped-at-grade)). One chain that
  crosses itself (the SR445's loop at Gassano, built in 2017, runs under its own bridge 13.6 m from
  where it leaves it) takes both bounds from one natural level, as one fit sets both roads: the road
  below stays at most 0.3 m over its own, and a bridge keeps the clearance over that (over its own
  tunnel, a road at grade stays at least 0.3 m under its natural level, and the tunnel the clearance
  under that). Before the rule the bridge stood 0.85 m over the loop; now the loop leaves it and
  falls round to pass under it at the ground. A bound from a road fitted before reads its level on
  its profile as written, the bends between its vertices kept (`zAt` in `profiles.ts`, issue #20):
  read on the chord between its OSM vertices, the A12's 420870862, three of them over 1.4 km, stood
  17.6 m over the track's tunnel 205932308 at (−16017, −3846), where its fit dips to 11.3 m, and the
  tunnel, bound 5.5 m under the chord, ran 0.90 m under it.

### Roads running along under a deck's edge

  A road at grade that runs along under a
  bridge's edge, its centreline never crossing the bridge's, is under it as well where the deck
  covers the middle of its nearer lane (within half the deck's width and a quarter of the road's of
  its line: `laneReach` and `lanesUnderDecks` in `deck-lanes.ts`, issue #245), all along that stretch
  and abeam of the deck: it dips under a deck fitted before it, and a deck fitted after it rises over
  it. Bound by its crossings alone, Sarzana's 9.8 m road 491595994, 6.35 m off the line of the A15's
  11.4 m viaduct 156568131, ran at the deck's level under its edge, and a walker or a car on it came
  up onto the deck. A deck fitted before the road is not raised over it as over a road it crosses:
  the ground beside a deck may be the bank its road came on. A road that meets the deck at a node,
  the other carriageway of the deck's road, one within 4 m (`END_RUN`) of an end where the bridge
  meets the ground, and a path take no such bound. One that crosses the deck's line has its
  crossing's, and this one too where it then runs on along the edge past them, more than 4 m past
  the deck's half-width (`CROSSED`). Nor does one that leads there onto another bridge the deck
  does not pass over: bound, Cesena's track 1501218485 ended 5.4 m under the footbridge 1446448275
  it leads onto, beside the bridge 191640668. The bounds under an edge hold their own samples
  alone (`Bound.pulls`): each pulling the road round it toward its level, as a crossing's few do,
  they took 491595994 1.7 m lower past the deck than under it, and back up at
  20%. Each bound holds on its own road's
  samples (`on` in `profiles.ts`): where a chain crosses itself, the chain's nearest sample may lie
  on the other level, and the bridge's bound lifted the loop to it. And it holds at the profile
  samples on both sides of the crossing (2 m either way), as one at the nearest sample left 0.1–0.2
  m short between samples. Inside a bridge or tunnel it holds at both ends along the deck's slope
  (`tilt` in `profiles.ts`), so a climbing tunnel's far portal keeps its level, and bounds on one
  sample keep the strictest (several crossings under one deck).

### Decks humped over a bound

  A bridge's `min` bound that the deck
  so carries to its ends holds at its own sample instead, the deck humping over it (`deckKnots`),
  where the fit leaves a road within 60 m of the ends past 1.5 times its pass's grade plus 0.0125
  and past the ground's own climb over 8 m (the map check's bound): only the decks that leave it so
  hump (`fitHumped` in `deck-humps.ts`), and only the stretch within 150 m of them is fitted again,
  between the first fit's levels (a chain is one fit, and refitting the A15 whole for one deck at
  Sarzana moved its viaducts at Aulla, 10 km on; a window from the first such deck to the last would
  hump decks that need none). Shipped straight, the A12's overpass 160009179 at Carrara stood its
  north-east end 9 m over the ground, and the tertiary 1022894442 on to the roundabout climbed past
  its relaxed 15%; humped, the deck rises over the A12 and the link falls 6% from it. Both maps'
  checks (`profiles.map-test.ts`, `cesena.map-test.ts`) read every road bridge. One
  Cesena tunnel keeps less: Via Giovanni Spadolini's 166880964 runs 5.1 m under two service roads,
  its ends pinned by junctions. A bound holds across the other
  road's carriageway, not only on its centreline: every 2 m while within the other road's w/2 of
  its centreline and 2 m past, from its level beside each point; a bound at a deck's end holds
  there alone.
### Twin carriageways

- **Twin carriageways** (`TWINS` in `road-levels.ts`, issue #19): two carriageways of one road (a
  motorway's or a dual carriageway's two oneway ways, each its own chain) that overlap in plan at
  grade keep within 1.5 m (`ONE_LEVEL` less 0.5 m) of the twin's fitted level where they overlap,
  and a deck or a bore of one that overlaps its twin is held at both its ends within that of the
  twin's level beside them. Fitted each on its own, the A15's carriageways at Calcinara, 31135803
  and 136414830, stood up to 5.6 m apart.
## Rail bed

- **Rail bed** (`rail-bed.ts`): once the grid is rounded to 0.1 m, each stretch of at-grade rail
  centreline inside a cell caps that cell's four corners at the stretch's lower rail elevation
  plus 0.05 m, floored to 0.1 m, so no interpolation of the cell (bilinear, or the drawn mesh's
  triangles) stands more than 0.05 m over the rail, and raises them to its higher rail elevation
  less 0.5 m, unless a road's core (`ROAD_RANKS`), a wide stream's protected bed, or the core of a
  path's or steps' approach round a deck's slab holds them, the last only where the drawn mesh
  under the track does not read them: `bedLimits` flags each corner of a triangle a stretch lies in
  (each cell split along its south-west to north-east diagonal, as `terrainZ` splits it; the
  diagonal's two corners belong to both triangles), and the bed raises a flagged corner whoever
  holds it. The cell the track's at-grade stretch clips at the end of a rail bridge reaches under
  it, and raised the footway 677363075's cut 1.6 m under the Genova–Pisa's bridges 126256406 and
  236531210 at Luni to the rail's 6.7 m on its flank (nodes (−7032, −11232) at 6.7 m and (−7036,
  −11232) at 7.2 m beside cut nodes at 1.6 m), 2.02 m under the decks; the stretch stands on the
  triangle that leaves the cut node (−7032, −11232) out, so the terrain the game stands the path on
  is its 1.6 m cut, 5.4–5.6 m under the decks. A hold of the whole cell's corners left the track
  standing over the ground where its first metre off a rail bridge stands on the triangle that
  reads the held corner (the path 215212848's node (−18716, 22508), under the rail bridge
  171462124). Within 6 m of a level crossing the road decides. The terrain stood up to 0.84 m over
  the rail by Via Riolo, where two tertiary roads (rank 1) keep the cells beside the line; a corner
  of a cell the line clips lies up to 5.7 m off it, outside the profile's 4.3 m core, and one stood
  7 m under the track in the Aulella's carve north of its bridge. A run-out's at-grade track
  ([Run-outs](railway.md#run-outs)) gets the same caps and floors beyond the play area alone (`BedLine.writes`), so no node in
  play moves for it. Where the bed lowers a corner under a carriageway, the road's ribbon stands
  over lower terrain at its edge.
