# Checks: water and the coast

## `water.map-test.ts`

`src/sim/map/__tests__/water.map-test.ts` holds the water's checks over the whole map that
`map.map-test.ts` held before issue #19: the rivers' beds against those read on the
orthophotos at a point of 16 reaches ([The beds the orthophotos
show](features-water.md#the-beds-the-orthophotos-show)), no bed doubling or halving where a way is
cut, nor halving into the next way of its name (red at a braid's arm of the Vara, drawn as two
ways, with the river's water on the first alone), the Parmignola's 5 m and the plain's canals'
(issue #21: the unnamed canals 135653576 at 4.57 m of ground and 135653584 at 5.13 m, either side
of the 5 m that parts a canal's 4 m from a ditch's 2), the Magra's estuary 124–340 m across its
polygon, catchments growing downstream but past a fork with no tributary's mouth taking the area of
the water it joins (a jump that water could not have given, reading less there, may be a D8 path
crossing the last segment: the ditch 812989995 on the plain by Santo Stefano di Magra gathers 1.47
km² 86 m before its end, where the ditch 896202894 it joins reads 0); the arms of no fork that meet
again carrying more than the river brings them but for the land beside them (`fork-checks.ts`, which
`cesena.map-test.ts` runs on Cesena's); the catchments' areas within the tolerances [The checks on
the catchments](water-carving.md#the-checks-on-the-catchments) lists, each a D8 on the 10 m DTM or
the Autorità di bacino's basin; every stream `OFF_MAP` lists in play and reading its area, at least
what it brings (`off-map-checks.ts`, which `cesena.map-test.ts` runs on Cesena's), on the piece that
starts within 10 m of its point, or, where no piece starts there, on the piece whose first sample is
nearest it (an entry beyond the outline has none, and stands alone under its name; the name's
largest area let a lost entry pass, and an entry whose water runs outside the mask, the Torrente
Dorgia's, failed it, as does every entry a part grows the grid past); and none of the three a fill
lake's D8 ran a river down before the water beyond the play area was burned, the side stream
140780331 by Soliera under 1 km², Il Canalaccio under 6 and the Canale del Torchio under 5); the
Vara–Magra confluence monotone, every piece within 3 km of Fornola and every piece of the Vara
falling down its course and meeting the water it joins at its level, none perched more than 1 m over
its bed on the plain (issue #20's acceptance), and on the plain under 15 m the Magra's and the
Vara's polygons holding, at every wet point of a 16 m lattice, a waterway's water from inside the
polygon and, more than 1 m over the rivers', only a tributary's that meets them; and no walk or
drive wall a body in a wide river meets (a parapet on its deck's level meets none: the A15's over
the Magra by Caprigliola, at 69.8 m, passes 0.005 m from a vertex of the river at 41.5 m) and shore
walls by it, read by the outline of the lake or river polygon the river runs in, points within 30 m
of the play area's outline left out; and Comano's lakes (issue #23): Lago Paduli (OSM relation
1363347, 1,150 m long, no `ele`) at one level, 1,149.7 m, its spill, under the 1,150.2 m the surface
model and the 10 m DTM read at its median (the issue says about 1,150 m; Wikipedia gives about 1,157
m and 38.6 ha, where OSM's ring holds 28.3, a 7 m difference no height of the surface model
supports, left open), 74 % of its ring's nodes carved under it and 25 % a bank over it, only its
edge's nodes (0.4 %) between; Lago Padule (93986030, 1,166.7 m) and Lago Lungo (145113816, 1,182.7
m), flat on the LiDAR; and Lago Squincio (46848921), whose ring the build keeps whole, 11 of its 24
vertices in play and the rest beyond the outline, at 1,241.5 m, the 10 m DTM's 1,242.1 at the median
less its spill; and the Cisa's part's two (issue #25): Lago Verde at (−26662, 27492), 1,044.7 m, and
Lago di Screvarezza at (−17984, 33846), 1,221.1 m, both drawn as lake areas.
## `canals.map-test.ts`

`src/sim/map/__tests__/canals.map-test.ts` (issue #21's "the plain canals fall monotonically to the
sea"; `canals.test.ts` over the tile by Fiumaretta, where `bedOf` is the code under test) reads
every water of the map with a vertex under 5 m (`PLAIN`: the coast's canals, drainage ditches, the
Parmignola and the Magra, and 4 ways of the earlier parts) and fails where a surface or a bed rises
downstream of the vertex before it, or a surface of the vertex it flows into, unless a road or the
rail passes within 25 m, which explains a culvert's dip under an at-grade road or a bridge's cap and
the way back up (beds meet at a confluence where the terrain puts them, a tributary's mouth in a
culvert up to 0.3 m under the water's it joins). Before `bedOf` held them, beds rose up to 0.5 m.
Some of the plain's canals and ditches end in a field where OSM stops drawing them, short of the
sea, so the check says they never rise, not that every one reaches it.
## `carriageways.map-test.ts`

`src/sim/map/__tests__/carriageways.map-test.ts` joins every motorway's pieces end to start into
carriageways, on Lunigiana, Cesena and each built test region (`regions.ts` beside it, which the
levels and approaches checks read too), and checks that each climbs or falls at most the motorway
pass's 6% over any 100 m, plus the 0.1 m rounding (issue #19's acceptance): before the motorway pass
stopped relaxing its grade the A15's Parma carriageway at Calcinara sagged under its twin and
climbed past 6% out of the sag. Since the Cisa's part (issue #25) it covers the A15's lines up to
the Valico bores, the Parma bore line among them, and `map.map-test.ts`'s deck check reads every
road bridge, the A15's decks over the roads they cross at grade among them, against the clearance
those roads need, less 0.1 m of rounding.
## `approaches.map-test.ts`

`src/sim/map/__tests__/approaches.map-test.ts` checks, on Lunigiana, Cesena and each built test
region (`regions.ts`), that every joint of a path or steps at grade with a path's or steps' bridge
or tunnel or the end of a road's or rail's bridge, and with another path or steps at grade, ships both ways at one level, within half the
0.1 m rounding: a path fitted once, before a later approach lifted a vertex it shares,
stood 1.3 and 0.9 m off the steps and the path it meets at Aulla and Fosdinovo, and the coast's
piers' dry pieces 0.2–0.4 m under their decks' ends. It also checks that a building an approach (or
the way on from it) runs on, its far corners (15 m beyond those ways) on flat ground, stands no more
than 1.5 m under them, where a gentle slope keeps Cesena's apartments 153198967 1.0 m under its far
corners: on the grid the approaches carved, Cesena's station (185180766) stood 4.8 m under them. A
house whose ground falls on past those ways' reach out from its lowest corner stands on a hillside
no approach carved, and is left out: the Fortezza di Sarzanello's survey footprint
(−1475604735736255) reaches from its flat hilltop at 279.5 m 1.6 m down the hill's south face, to a
corner the footway 139720096 passes 2.3 m off, and 20 m on out from that corner, past the footway's
reach, the hill stands at 275.1 m. The rule still finds Cesena's station lowered the 4.8 m it once
stood under its plaza, which its own test checks. And it checks that no path's or steps' bridge dips
more than 1 m between two higher points of it: the coast's cycle footbridge 522153380 sagged 4.3 m.
Fitted at the terrain's level, Aulla Lunigiana station's steps stood 4.1–5.8 m over its underpass at
their joints, the sidewalk and the footway off two footbridges stood on the SS62's deck 7.7 and 9.9
m under them, and paths off footbridges over streams 2.5–3.6 m under them, in the bank's carve;
`deckEndsShut` in the deck checks holds a path approach's deck end shut to the ground beside it.

## Water areas

`src/tools/__tests__/water-areas.test.ts` checks every node of a synthetic scene against its
expected height: a lake on a flat basin (its median, capped at a low outlet's spill, OSM's `ele`
over both; its bed shelving from the shore to 3 m, an island over it left, its edge raised to hold
it), two river polygons meeting across a river and a tributary (carved to the floor at the nearest
point, the seam between them carved as their inside, a bank over the river and the outer edge
left, but raised to the floor where a ditch along it lies under it in the pass before the claims, a
gravel bar raised only in the pass that raises bars), a river polygon no river reaches
(still water) and one whose waterway reaches it only by its corner, 0.5 m inside (a waterway still); that windows meeting at a column through the lake and its outlet, or at a row across
the river polygons and the bar, carve every node as the whole grid does (red with the ring of cells
round a window left out); and which nodes the roads may not claim. `water.test.ts` checks that
`dropPerched` keeps a lake's samples, and drops a surface more than `PERCH` (1 m) over a lake's
level, which is no water of the lake's, to that level; that no sample after a dropped one, perched
too or not, steps back up over it; that a ditch dropped down the bank of the wider water it flows
into, the Vara's class and the Aulella's valley bed, drops no lower than the level it meets that
water at in its channel and, past it, within its reach (red with the drop to its own top there, and
the second with the channel alone), and a ditch dropped into a hollow just before the way of its
size it continues into no lower than that way's start (red with only wider waters' levels held),
that way dropped first where it stands perched itself (red with the ditch dropped first, in index
order or the widest first: issue #20); that a ditch leaving a river keeps its surface out to the
edge of the river's bed, and a way that narrows does not (red with the river's water alone); that a
way held up by the water it joins backs up the way it continues while a way's own ground holds
nothing up; and that a held way capped under a deck falls on from the cap (each red before its fix,
issue #20); and that `crossedBy` finds each water a road at grade or a deck crosses, at its own
level there, and one ending under the deck. `water-areas.test.ts` also checks that a pool all of
whose nodes are its edge stands at
its spill as the tile pass leaves it, the lines carved twice (red with them carved once), that a
ring holds a cell only where a cell's centre
lies in it, in a listed tile (`holdsCell`), that a river polygon's level, where its outline cuts a
waterway between two samples, is the waterway's at the nearest point, and that the polygon is carved
to its waterways
where they run in it,
not to a ditch's course on the terrace beside it, and where two meet at a seam to the lower of their
floors (red with the whole courses read; `rivers.test.ts` checks the game reads it so, a ditch
ending on the outline 0.05 m inside it reading none). `water-areas.map-test.ts` checks both maps, on
the nodes their listed tiles hold (the joined heightmap holds 0 in a notch, where Fivizzano's 1 km
lake at x 9150…10110 by y −150…910 lies): lucido's 7 lakes (the one by the Solco di Equi OSM's, at
272.0 m) and the Aulella's river polygon on every stream with a sample in it, the Fosso di Tufo too;
the UCS gravel at Pian del Molino; each water area's level in whole decimetres or its waterways, and
at least one cell; a lake's nodes carved under its level or a bank over it, its edge holding it but
where a stream's channel (its bed's half-width and a cell, as `carve` reaches) runs in, out or
along; its level never over every node of its cells, and water in each lake but the ones the check
lists as dry, where the LiDAR reads no hollow under the lake or every node of its cells is its edge
(eight on Lunigiana, Zeri's UCS pond 9937 among them); a river
polygon's built surface falling downstream through it and its outer edge left over its waterways'
bed where they run in it (to the 0.1 m both are read in, and the bed a metre along the water at
most, where the build cuts it at the polygon's unrounded edge), but where a road or the rail
reaching it lies under that bed (issue #20); no tree, parked car or player spawn in the water; and
Lunigiana's whole sea under 0 m but where the shore holds it (`sea-checks.ts`, which
`coast-sea.map-test.ts` also runs on the coast's nine tiles). `spawns.test.ts` keeps a parked car's
box and the player's spawn out of a lake, `build-walls.test.ts`, each scene on a piece of flat
ground of its own, rings a lake with
shore walls, leaves a river polygon's carved banks open, walls a ramp for walkers where it is
steeper than 35° and for vehicles where it is steeper than 25°, and keeps a house's walls out of the middle
w/2 of a path that reaches into it (Giucano's footway four cells into a house, and Fivizzano's 0.56
m from a house's corner, which no cell centre's carve reached: each red before its fix),
`cover.test.ts` pins the cover bytes (the sea's 27 and the sand's 28 last), draws the woods first,
the UCS's conifer and mixed over a forest and every other area over each wood, an olive grove over a
wood, grassland, farmland and residential land and a farmyard, a park and a square over it, draws
the bars over the river and the line's bed only outside the water, and a beach's sand over the open
land, the rock and the built covers over the sand and the sea over them all, and `features.test.ts`
maps the water tags, `ele`, the POIs and the orchards (an olive orchard a grove, an untyped one
below 600 m of the ground given, none without it), and untagged water its namesake watercourse runs
through a river polygon, while a lake, a pond, water another stream or an unnamed one runs through
and a namesake that only passes by stay still water (the lower Calcandola, issue #20), and `culverts.test.ts` that `extractCulverts` finds again the culverts `extractWater` drops under ground over 10 m (`CULVERT_SILL`) above their upstream end, but not those the build's `open` test says run in the open.

## The coast

The coast's checks (issue #13, part 5 #21) read the shipped map's coast, the nine tiles x
−14000…−8000 by y −16000…−10000 (`COAST` in `coast-map.ts`): `readMapWindow` (`map-file.ts`) joins
their heightmap and land cover (the grid they span, clipped to the map's), the features in any of
them by their index in the whole map's lists (`roadIds` for the roads, which `roadLevel` takes),
and the walls and trees each tile holds, once; the game's lookups read the tiles they ask for from
disk, as `residentAround` does for the host. They are the coast test region's checks, which read
its whole build until it retired:
### The sea

- `src/tools/__tests__/coast-sea.map-test.ts` (7 tests; it reads
  `data/raw/lig/coast/isobaths.json.gz`, which CI's raw input supplies):
  - every node of the sea's areas stands under 0 m, but at the coastline, where the beach face's
    8 % gives 0.05 m at 0.625 m and the rings' rounding 0.1 m more (0 m is allowed within 0.725
    m, on 300 nodes at most), and on the raised tops (a breakwater's, a groyne's, a pier's area, 1.5
    m or 1 m, within a cell's diagonal of it);
  - the floor against the survey: at the vertices of the kept isobaths (lines 50 m long or more)
    inside the sea the ground stands at their depth within 0.02 m at the median and within 0.25 m
    at 95 % of them;
  - every sand cell stands 0–3 m over the sea at its centre on the drawn mesh (`terrainZ`), but
    where a sea node lies among its corners, a stream's bed crosses it or its banks shape it (within
    a cell of the bed's reach), or a road's claim reaches a corner (the core and its 8 m blend,
    `grid-claims.ts`: the profile reads the DTM before the beach is held). Before the beach face
    rule (below), Marina di Carrara's beach, east of the Parmignola, where the ground is the 10 m
    DTM bent onto the 2021 surface model, stood both under 0 m and over 3 m;
  - the pebble areas meeting the sea (a vertex within two cells of the coastline): every cell
    stands 0 m or more over the sea, those within 2 m of the coastline 3 m or less, with the same
    exceptions; further in the ground is Liguria's DTM, ramping up to the cliffs ([Liguria's sources are coarser than Tuscany's](limits-terrain-roads-rail.md#ligurias-sources-are-coarser-than-tuscanys)), so the check holds its share over 3 m to 7 % at most,
    and its highest to 9 m;
  - the Magra's line ends at 0 m at its mouth, where `waterAt` holds its water at 0 m at the mean
    flow and the sea 20 m past it stands at 0 m; no water vertex of the coast, nor `waterAt`'s
    level at q 0, the mean or a spate, lies under 0 m, and each piece ending in the sea
    (found as 1 m past their last vertex lying in it, `intoSea` in `coast-map.ts`) ends at 0 m;
  - the catchments: the Magra reaches the sea with its basin (the Autorità di bacino's 1,698.5 km²,
    ± 5) and the Parmignola with 24.9 (± 0.5),
    every water's area growing downstream. A second test holds that no water's area jumps at its
    mouth (`coast-sea.map-test.ts`: the last of its vertices is at most 1.5 times the one before
    plus 1 km², read on the last two of every water of the whole map): the Fosso Acque Medie
    (311358858) and the Fosso degli Stagni (311359627) jumped at their last vertex until `waterLine`
    kept the samples either side of a step in the catchment area ([The shipped water line](water-carving.md#the-shipped-water-line));
### The shore and the piers

- `coast-shore.map-test.ts` (5 tests): no walk wall stands on the sand but a house's or an
  enclosure's or the play area's own outline's; every pier, found by
  geometry (a path on a bridge with a segment's middle in a water area), is walked from the dry
  ground 2 m past its landward end (the 0.5 m past it and the 2 m both out of the water areas, or,
  for a pier no walker reached so, dry by the game's own water where a polygon overruns the bank)
  onto its deck and to its far end with no wall between, and on along every pier that meets it.
  Ameglia's 1.5 m pontoon 1382979303 (x −12679…−12644, y −11038…
  −10934) is a known limit, asserted to still fail: OSM draws its landward end 2 m short of the
  bank, in 0.35 m of water, under a river polygon that runs 5 m over the bank, so `pierDeck`
  stands the end 1 m over the water, and the wading walker is stopped by the walls under the
  deck's end (level −1.5 m, inside the level rule's 2 m of its footing); the third round, a dry
  test in `pierDeck` that reads the ground against the polygon's level, made it worse (the DTM reads
  the estuary at the quay's height) and was reverted. A drive
  wall runs all along every breakwater's and groyne's outline and a walker crosses it but where a
  tree, a house or an enclosure stands on it; no parked spot stands on the sand or in the water, and no tree lies
  farther inside a sand or sea area than 2.12 m; the coast's eight villages (the issue's six and
  Cafaggio and Portonetti, found by their POIs' kind) and Punta Bianca name their own districts,
  and the Magra's mouth is the Foce del Magra. The test region's outline check (its walls end to
  end along a rectangle's edges, a walker's flood) has no twin: the shipped outline is the
  part's mask, and `outline-checks.ts` reads edges along the axes alone (the L's);
### How the coast is drawn

- in `src/render/__tests__`, `water-coast.map-test.ts` checks the sea's quads off Marinella, 0.05
  m over 0 m, as deep as it stands over each node; the sea carried on over the apron south of the
  map; the Magra's polygon (its mouth's nodes in the coast's tiles; upstream, at Sarzana, its
  drawn level is 0.8 mm off `waterAt`'s at the mean flow, a fault outside the coast) drawn where
  `waterAt` has its level at the mean flow and in a spate, meeting the sea flush at the nodes
  they share and wholly in the sea's look there, and the ribbons of the rivers whose bed dips
  under 0 m never drawn under it ([water.md](../water/look.md)), and a cat swimming under the
  pier off Bocca di Magra drawn in the water, not on the deck over it; `effects-coast.map-test.ts`
  a tyre spinning on the sand under the sea off Marinella throwing up no dust; and
  `terrain-coast.map-test.ts` the faces round the beach by the Parmignola's mouth (the 200 m
  holding most of the wet cells) in their cells' look, its sand wet only under 0.2 m, and the
  coast's beaches wet under a tenth of their cells;
### The shore's ground

- the shore's ground: `floorBeaches` (`water-areas.ts`, in the tile pass's first carving, after
  the sea is carved and before the beds) lifts every node a sand or pebble area's cells touch,
  but the sea's, to the beach face's height at its distance from the shore, 0 m at the waterline to
  0.6 m 7.5 m in (the mirror of the sea's shoreface), and trims the ground of a sand area within
  200 m of the shore to 3 m where it stands at most 1 m over that (a dune's crest; steeper ground
  under a sand polygon, such as the coves round Lerici, which the first build without the 1 m
  moved metres, is a slope the polygon overruns and keeps its height); `water-areas.test.ts` checks
  it on a synthetic beach and a dune, red with the lift removed. Beyond 200 m of the shore the lift
  is 0 m, which no inland sand or gravel lies under, and the cap does not reach it.

## The coast on synthetic inputs

The sea and the shore (issue #13) are checked on synthetic inputs in `pnpm test`. `coast.test.ts`
chains the coastline's ways in OSM's direction and throws where they branch or a node is missing,
closes a coastline across a box into one counter-clockwise sea ring on its right, walks the box's
corners on the sea's side alone, makes an islet a clockwise hole though it covers the box's
centre, a box no line crosses sea or land whole by the nearest segment's side, two seas apart in
one box two areas, leaves no spike where the coastline runs along the box's edge, throws on lines
that disagree on the sea's side or end in the box, measures the distance from the coastline
exactly against every segment, and drops from the shore line the segments that close a water
across its mouth. `beach-coast.test.ts` leads the coastline round a beach reaching 12 m or more into
the sea and along no narrower strip, rocky shore, river course or islet, and leaves no inlet behind
a beach standing off it; over the whole map `water-areas.map-test.ts` holds that the sea covers no
Spiagge beach of sand or pebbles that far in. `sea-fill.test.ts` fills the sea's cells and the empty shore it reaches, never
a pocket inland, bends it onto the land, and gives a crop wholly on the land's side no sea step.
`sea-floor.test.ts` reads a line's depth on it and two lines' between them by distance, the
shoreface profile by the shore where no line lies across, the fade into the profile from 1 to
1.5 km with no step, an islet's shore as shore, no line under 50 m, the same bits whichever read
of the same inputs asks in whatever order, and each depth's nearest isobath exactly.
`shore.test.ts` gives a beach Spiagge's material where it holds half the beach, else OSM's
`surface`, else sand, a multipolygon beach its holes, Spiagge's own sand, pebbles and rocky shore
as areas and no fill or river course, drops the land cover's gravel on a Spiagge polygon alone,
makes an open pier a path on a bridge and a closed one a paved area raised to the deck, a
breakwater or a groyne rock at 1.5 m (3.5 m wide along a line) with a drive wall round it, a
pier's deck 1 m over the water whatever the DTM reads and its dry ends at the ground, cuts a pier
at the water's edge, and cuts a breakwater wholly in the sea out of it. `water-areas.test.ts`
carves the sea node by node to its floor in the pass before the claims and leaves it in the pass
after them, the same in windows meeting through it as on the whole grid, raises a breakwater over
it, keeps the sea's level and refuses a sea with no floor, reads the water's level for the piers,
and marks the sea's nodes, no lake's, for the catchments; `build-grid.test.ts` carves no river
line through a raised breakwater; `water.test.ts` keeps every water surface at the sea's level or
over it, through the decks' cap and the perched check too, a river reaching the sea meeting it at
0 m; `catchment.test.ts` drains the plain and a river into the sea's nodes, its ground never read;
`walls.test.ts` opens a breakwater's outline only where a drivable road crosses it, and
`build-walls.test.ts` rings the sea with shore walls but none on a raised breakwater, walled for
vehicles alone; `spawns.test.ts` parks no car on sand or in the sea; `trees.test.ts` keeps the
trees off the sand and the sea; and `districts.test.ts` gives Lunigiana the mountains' landmarks and
none of the coast's, and fits a village's disc to 90% of its buildings within 600 m, clamped to
600 m (460 m for one whose fourth of five houses stands 450 m out), a town's to its buildings within
1200 m uncapped, and a neighbourhood's as a village's (issue #20).
