# Checks: decks and tunnels

## The ground, the carriageways and the parapets

- `src/tools/__tests__/deck-ground.map-test.ts`: on Lunigiana, Cesena and the L, the ground keeps
  out of every road and rail deck's slab (its 0.9 m under the deck's top) more than 4 m in from its
  outer ends (the issue's measure, its own constant, not the pass's end runs; a joint with the next
  piece of the bridge is no end, `jointsOf`), and nearer them stays at most 0.05 m over its profile,
  read every 0.5 m along and across the slab on the drawn mesh; where a node behind the ends of the
  deck and of the pieces joined to it is a corner of the triangle drawn there (its abutment) the
  approach's ground decides ([Ground under the decks](profiles-ground.md#ground-under-the-decks)). Built without the pass, or with the pass's first end runs,
  it fails on most decks of every region.
- `src/sim/map/__tests__/carriageway-terrain.map-test.ts`: on every region, no at-grade road's
  carriageway (the pieces the pass lids, `carriagewayPieces`: w/2 either side of each segment, an
  end's half disc and a bend's outer wedge) has the drawn mesh more than 0.051 m over the road's
  level (the decimetre rounding of a lowered node and a millimetre), each piece of it in each mesh
  triangle judged at its corners, where a linear mesh over a linear level is worst
  (`terrainOverCarriageways` in `carriageway-terrain.ts`); a corner may stand where the pass holds
  it: at an at-grade rail's level (a run-out's too) where its line runs in one of the node's cells,
  the rail bed's track cells, at a lake's level on its edge, and at any level within 6 m of a level
  crossing or 12 m of a joint. It
  judges only the points on the grid, where the mesh is drawn: a road may run on a metre or two
  past the map's bounds, beyond the play area, where it reads the edge's nodes. On Lunigiana it
  checks that an at-grade road of its class still holds each of the issue's places: Via Canossa
  (−15615, 14412) and the SR445 at (−311, 3772) and on its bend at (−414, 3862). Built without the
  pass, it names nine in ten of Lunigiana's at-grade roads.
- `src/tools/__tests__/parapets.map-test.ts`: on Lunigiana, Cesena and the L, every drivable
  bridge's parapets and every mouth link's ([Mouth links](walls.md#mouth-links)) read every 0.25 m
  along both sides of each deck or link segment (`parapetFaults` in `parapets.ts` beside it): a car
  on the deck meets a wall wherever no road on the deck's level (its surface as the game reads it,
  `roadLevel`, within 2 m of the deck's top, 0.15 m to spare; for a link, a road other than the
  link, its deck and its tunnel) reaches the parapet (its carriageway as drawn, square at the road's
  ends, 0.5 m to spare: the build reads it every 0.25 m, on 0.1 m); a car on a road well inside its
  carriageway there meets no parapet (but a deck's mouth link or its tunnel, whose join to the
  deck's parapet is walled whatever they reach), its surface read where the parapet stands, which a
  junction on the deck closed or a parapet with the wrong level would (read on the profile alone, it
  missed the 4.7 m Cesena's trunk bridge 24557433 closed over the primary road 23136540, and read
  beside the parapet's end it failed the parapet that now ends there, where that road's surface
  climbs 0.4 m a metre with the terrain); and no wall with no level stands there over a road passing
  under or over the deck. A car keeps to the drivable roads: a levelled wall across a footpath (the
  walls under a deck across the path off the end of 140780504) stops none. It fails on bridges of
  Lunigiana and Cesena built with the walls' levels dropped or opened in a half circle past a road's
  end (issue #488), and on Lunigiana's and the L's mouth link at Gragnola built without its
  parapets.
## Road tunnels

- `src/tools/__tests__/bore-walls.map-test.ts` (issue #265): on Lunigiana, Cesena and the L, every
  road tunnel's bore walls (`boreFaults` in `bore-walls.ts` beside it), read every 0.25 m along both
  sides of each bore, round each bend and joint of bores and across each end at a joint or on a bore
  running on through: a car among the drive walls and someone on foot among the walk walls on the
  floor meets a wall wherever no road on the floor's level reaches the edge of its room (a bore's
  out to its walls, 0.05 m to spare, another road's carriageway, 0.1 m to spare for the lines the
  map ships on 0.1 m; each ending square where it ends on a road running on through) and the hill
  stands more than 0.4 m over the floor, over 0.5 m of the edge or more in a row (the build walls a
  stretch only where two of its 0.25 m samples in a row close it, so it leaves one closed sample
  open: at the mouth of Lunigiana's 717088463, a path tunnel 1.4 m long climbing 3.9 m); and no bore
  wall (for the car, a wall within 0.25 m of the level of a bore's floor by it; for someone on foot,
  that or one within 0.6 m of 1.75 m under it, as over a lower road their walls stand on the floor's
  level), read every 0.5 m along it, stands 0.5 m inside the carriageway of a road the body uses (a
  drivable one's for the car, any for someone on foot) with that road's surface, read every 0.5 m to
  `REACH` either way along it for a car and a person's radius either way on foot, within 1.85 m of
  the wall's level. And a car or someone on foot on each bore's floor, read every metre along it and
  every 0.5 m across it out to 0.05 m inside its walls, and every 0.5 m round each bend and joint
  out to there, short of the lines across a mouth, stands within `ON_DECK` of the floor
  (`floorFaults`; a joint's floors blend within that) and never on the bare hill 0.05 m or more off
  it, and where the hill alone is the ground there, 0.5 m or more off the floor, a wheel thrown 0.6
  m or 1.9 m up off the floor lands on no hill (where a road at grade lies there, on the surface
  nearest it). It failed on the maps built before the walls, on a joint of bores before its rooms
  ended square, on Cesena's side-by-side service tunnels while the build read a road's level at the
  wall alone, and on a path tunnel whose floor sags, cut by its ends' levels alone; the floor check
  fails on the SR445's tunnel with the floor reaching `ROAD_PAD` past the carriageway alone, or with
  no hold, on four path tunnels of Lunigiana and Cesena with the floor stopping at its segments'
  ends near a mouth (Lunigiana's 1326730181 among them), and on 13 of Lunigiana's tunnels and 12 of
  Cesena's with the floor cut to the carriageway's half past each segment's end for someone on foot,
  and on 9 and 10 with the floor stopping past a mouth's chord line alone. `bore-walls.test.ts`
  holds its rules on made-up hills: the walls' place and level, openings at a branch, a bend and a
  joint, an opening shorter than two samples, a ramp beside a bore, a joint of bores, wide into
  narrow and a stair's into a path's, a wide bore ending on a narrow one running through, square and
  15° off, a building passage ending on a bore running through, a sagging floor, and the floor's
  reach, a car or someone on foot on the bare hill under it and a wheel thrown up off it.
- `src/sim/__tests__/tunnels.test.ts` (issue #265): in the SR445's straight tunnel south-east of
  Gragnola, found by geometry, a Panda and a bus with their sides in the kerbs, from just inside its
  east mouth, drive on along its floor, a Panda coming in off the approach in either lane or on the
  centreline meets nothing in it, and a Panda steered into either wall meets the wall on the floor's
  level, never the hill; `BORE_PAD` reaches past every model's corners. `ground-model.test.ts` holds
  the floor's reach on made-up scenes: past the walls, past a mouth and both lines across it, square
  to the way in over 5 m and to its end segment, an approach climbing to it and one at grade
  stopping there, a bend near both mouths for a car and on foot, a tunnel turning back past its own
  mouth's line beside it, behind it and under it, a building passage going on from its end, at a
  joint, a bore running through and a loop's own ends, and an actor inside the walls under
  `ONE_LEVEL` over the floor, under a hill lower than that, standing on it.
- `src/sim/__tests__/passage-floors.map-test.ts`, `passage-floors-cesena.map-test.ts` and
  `passage-floors-l.map-test.ts` (the L's skipped without its build, failing in CI), and
  `passage-floors.test.ts` on the passages in Gragnola: from the line of every building passage,
  where someone stands clear on its floor, a walker heads square to each segment either side every
  metre, and out of each end straight on and fanned 30° at a time to square either side, to 1.5 m
  past its walkers' reach, 5 cm a step, sliding along the walls as in the game (`passageFalls` in
  `passage-floors.ts`): no step from the floor falls more than 2.1 m (`ONE_LEVEL` and the levels'
  rounding, the walls' own rule). Built without the walls
  along the passages' floors ([Collision walls](walls.md)), it fails on every region.
  `src/tools/__tests__/passage-edges.test.ts` holds the walls' rule on a made-up passage: along its
  edge and round its end over a bank a level down, at the floor's level, and nowhere else; none
  where the bank lies within a level, nor round an end a street goes on from on its level; none
  for a street at grade, a bored tunnel or a bridge; and, on the game's own ground, a wall on the
  way out of an open end in the air, straight on or up to square, before its floor ends.

## Under the decks and at their ends

- `src/sim/__tests__/under-decks.map-test.ts`, `under-decks-cesena.map-test.ts` and
  `under-decks-l.map-test.ts` (the L's skipped without its build, failing in CI; the coast's piers
  and bridges are Lunigiana's now): on every road bridge, the game's own walking and driving
  (`under-decks.ts`). From every point under its slab, every metre along and across it, where
  someone stands clear on the ground (not on another deck) with room to stand (2.7 m under the
  deck's top) next to one with less, a walker heads straight for the nearest ground under the slab
  within 0.45 m of the top and 4 m or more from its ends (the issue's measure), 5 cm a step, keeping
  to its level (`footZ`) and stopped by the first walk wall it meets (`walkBy`), or by stepping onto
  another deck: it never comes up onto the deck at a point abeam of it. Under a drivable deck a
  Panda does the same from where there is room for the truck (3.55 m under the top), 0.1 m
  a step, its wheels on `groundZ` and stopped by the drive walls on their level (`moveCar`). And
  along each road meeting each end, from 6 m back along it to 6 m onto the deck, a walker on its
  centreline and on either verge (`walkSide`, the road's then the deck's) and a Panda on its
  centreline that with nothing in their way are on the deck as they cross its end meet no wall with
  a level. Since issue #19 each sets out on that road's level, and the car leaves out a road turning
  30° or more onto the deck, as no car turns in place onto one. A verge dipping 2 m (`ONE_LEVEL`)
  under the deck's end on its way, running beside the deck more than 2 m past its end, or lifting its
  walker 1 m or more onto the road in one step (issue #300), is left
  out, as are the walls under the decks that stop some of those verges ([Walls under the
  decks](walls-under-decks.md)). Built without the walls under the decks, or without the verges'
  openings round the ends, it fails on every region (the ground the pass lowers keeps most decks
  out of reach).
- `src/sim/__tests__/deck-end-lifts.map-test.ts`, `deck-end-lifts-cesena.map-test.ts` and
  `deck-end-lifts-l.map-test.ts` (issue #300; the L's skipped without its build, failing in CI):
  from 1.5 to 14 m in from each end of every road bridge, every 0.5 m, at five places across it,
  where the open ground stands 2.75 to 8 m under its top, a walker heads for three points 1 m past
  the end, 0.1 m a step, sliding along the walls as in the game (`deckEndLifts` in
  `under-decks.ts`): no step lifts them 1 m or more onto the deck, nor onto a road meeting the end.
  At the bridges that did, each for a cause of its own, many more walks (`WALKS.named`)
  start from nine places across the deck and head out past its verges too.
- `src/sim/__tests__/rail-decks.map-test.ts`, `rail-decks-cesena.map-test.ts` and
  `rail-decks-l.map-test.ts` (the L's skipped without its build, failing in CI), and
  `rail-decks.test.ts` on the rail bridges within 2.2 km of the player's start: from 3 m short of
  each outer end of every rail deck, on the track's line and 1.2 m either side of it, where the
  ground stands within `ON_DECK` of the end's top, a walker heads for a point 15 m on, straight in
  along the end's first segment and every 5° out to 45° either side of it, and from the line round
  each of the end's tips (0.8 m past the end and 2.9 m off the line, outside its wall) back onto the
  line 3 m in and on to 12 m in, 5 cm a step, sliding along the walls as in the game
  (`railDeckFalls` in `rail-decks.ts`): over any rail deck, its footing never sinks more than
  `ON_DECK` under the deck's top. A walk that steps down off the track's level short of a deck,
  where the ground falls before its end or beside it, stops there. The ends a road or a platform
  opens ([Collision walls](walls.md)) are listed ([Nobody on a rail
  deck](../gameplay/trains-player.md#nobody-on-a-rail-deck)). Built without the walls along the
  rail decks' sides, or without those across their ends, it fails on every region.
## Unit tests of the walls round the decks

- `src/tools/__tests__/deck-space.test.ts`, `deck-sidewalks.test.ts`, `end-steps.test.ts`,
  `lift-ends.test.ts`, `rail-deck-ends.test.ts` and `exit-caps.test.ts` hold the walls' rules on
  made-up scenes. `deck-space`
  the fields of the low space (`fieldsOf` holds a value at every lattice node within reach of a long
  diagonal deck and at no other, `valueAt` none past the rows or columns or where it holds NaN);
  `deck-sidewalks` the sidewalks beside a bridge (one on its layer a bridge as far as the deck runs,
  its pieces sharing the cuts, a cut near a vertex taking it; one on another layer, out of the
  walkers' reach, across the deck or in a tunnel left as it is); `end-steps` the steps round a
  deck's end (a wall wherever the road there would lift someone on the ground 5 m under the end and
  none on the road; none where the road's edge stands under 0.8 m over the ground, nor along a
  raised road out of the ends' reach, nor in a tunnel's bore under the edge of the road beside the
  end; a path meeting the end over the road's edge stays open, and the verge of a road turning onto
  a deck stays open round its corner, but where it lifts its walkers 1 m; nobody coming out from
  under the deck is lifted where a wide road reaches far in under the end, nor where the edge of a
  road crosses under the end's; the tip of a path's end past its deck is walled, and a verge that
  lifts whoever crosses its road's edge at a slant; nobody who steps down off a path past its deck's
  end is pushed back up onto it); `lift-ends` the walls round a footbridge that ends at a lift in
  the air (across it and back along its sides, at its deck's level; none where the end is on the
  ground, goes on in the open or is a bore's or a road's, nor at a lift another bridge goes on
  from); `rail-deck-ends` the walls round a rail deck (across both outer ends of a deck over a
  gully, and along both its sides where the gully's banks stand on its level, on its slab's
  outline, at its top's level; along the whole of a shallow gully's, or of a cut no wider than the
  slab, where whoever stands beside it is on the bank, and at its top where it climbs; none on a
  deck lying on the ground all over, nor between the pieces of one deck; walled where the ground
  falls beside a short deck's line alone; open where a path or a platform meets an end or a side on
  its level, closed where they lie a level down); `exit-caps` the road-exit caps (4 m inside the cut
  end, a metre past the carriageway's edges, on no other drivable road's carriageway, whole through
  a joint with the continuation, a piece narrower than a car dropped, not split where another
  carriageway crosses it narrower than a car, and not trimmed by the piece joined on past a joint it
  stands just short of).
