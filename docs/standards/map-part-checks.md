# Map checks for a part

The map checks a new part's build must pass, and what a part may move (the [map-part
skill](../../.claude/skills/map-part/SKILL.md) runs them).

## Known limits

- A new part's failures of the map checks are fixed by a rule for every feature alike, as each check
  below says; the failures three rounds of such fixes leave are its known limits, the one exception
  to each check's "never" below (the user's choice, issue #20, after the third round on Sarzana's
  part). The check lists each by OSM id, with a comment giving the reason no rule clears it, and
  asserts that it still fails, so a fix fails the check until the item is dropped; every other
  failure still fails the check. Each is listed in the part's PR and in [Known data
  limitations](../map/limits-accepted.md), with the check that lists it: Sarzana's crossings
  in `levels.map-test.ts`, for one. A rule for every feature alike reaches the maps the part leaves
  alone too, Cesena's among them: the moves it makes there are meant, and the part's PR names the
  rule that made them.
## Decks, parapets and bore walls

- Every bridge's deck keeps the ground out of it: `deck-ground.map-test.ts` reads every road and
  rail deck of Lunigiana, Cesena and the L, and fails where the terrain stands within the
  0.9 m slab under a deck's top more than 4 m in from its outer ends (a joint with the next piece of
  the bridge is none), or more than 0.05 m over its profile nearer them, but at its abutments
  ([Ground under the
  decks](../map/profiles-ground.md#ground-under-the-decks)).
  The build lowers the ground (`deck-ground.ts`) for every deck from the shipped lines alone, so a
  failure on a new part is the data's (a bridge's ends or profile, two decks at odds) or the pass's:
  fix that for every deck alike, never with an exception for one bridge or one part but a known
  limit (above).
- Every bridge's parapets hold on its deck's level and only there: `parapets.map-test.ts` reads
  every drivable bridge and mouth link of Lunigiana, Cesena and the L, and fails where a car on the
  deck or the link meets no wall and no road on the deck's level (within 2 m of its top) reaches
  the parapet with its carriageway as drawn, where a car on a drivable road reaching it meets a
  parapet (a junction on the deck closed, a road under it walled off by a parapet's wrong level), or
  where a wall with no level stands on the parapet over a road under or over the deck ([Collision
  walls](../map/walls.md)). The build (`parapets.ts`) opens and levels every parapet from the
  shipped roads and the terrain alone (`roadLevel`), so a failure on a new part is the data's (a
  bridge's or a road's profile, a junction's roads at odds by 2 m or more, a barrier drawn along a
  deck's edge) or the build's: fix that for every bridge alike, never with an exception for one
  bridge or one part but a known limit (above).
- Every road tunnel's bore walls hold on its floor's level and only there: `bore-walls.map-test.ts`
  reads every bore of Lunigiana, Cesena and the L, and fails where a car or someone on foot on the
  floor meets no wall
  on 0.5 m or more of the edge of the room the bores and the roads on its level leave, under a hill
  standing more than 0.4 m over the floor (the build's `COVER`, 0.25 m, and 0.15 m for the profiles
  stored on 0.1 m), or where a bore wall (a wall on a bore's floor by it) stands inside a drivable
  road's carriageway, or any road's for someone on foot, on its level anywhere a body touching it
  stands (`REACH` along the road for a car, a person's radius on foot), or
  where a car or someone on foot on a bore's floor anywhere inside its walls stands `ON_DECK` (0.5
  m) or more off it or on the bare hill, or a wheel thrown up off it lands on the hill (issue #265).
  The build (`bore-walls.ts`) opens and levels every bore wall from the shipped roads and the
  terrain alone, and the ground model (`groundZ`) holds a car on the floor: fix a failure for every
  tunnel alike, never with an exception for one tunnel or one part but a known limit (above).
## Under the decks, and ways on two levels

- Nobody comes up onto a bridge's deck from under it: `under-decks.map-test.ts` and its Cesena and L
  twins walk the game's own walker (`footZ`, `walkBy`) under every road deck, from where
  there is room to stand (2.7 m under its top) toward the ground near its top, drive a Panda
  (`groundZ`, `moveCar`) the same way under every drivable one, from where there is room for the
  truck, and walk every road meeting its ends onto it, on its centreline and its verges,
  and drive it, each setting out on that road's level and a car leaving out a road that turns 30° or
  more onto the deck (no car turns in place onto a deck), and fail where the walker or the car comes
  up onto the deck or where a wall with a level shuts an end that led onto it ([Walls under the
  decks](../map/walls-under-decks.md)). The build (`deck-walls.ts`) walls every road deck from
  the shipped roads, the platforms and the ground as lowered under the
  decks alone, read through the game's ground model (`build-ground.ts`), so a failure on a new part
  is the data's (a road at grade meeting a deck's level with no junction between them, a deck's or
  an approach's profile at odds with the ground at its end, ground left near a deck's top) or the
  pass's: fix that for every deck alike, never with an exception for one bridge or one part but a
  known limit (above).
- Nobody walking out from under a bridge past its end is lifted a metre or more onto its deck in one
  step, nor onto the road there: `deck-end-lifts.map-test.ts` and its Cesena and L twins ([Walls
  under the decks](../map/walls-under-decks.md)).
  The build (`end-steps.ts`) walls every sheer step round a deck's end from the shipped roads and
  the ground alone.
- Nobody walking off a building passage's floor falls a level: `passage-floors.map-test.ts` and its
  Cesena and L twins ([Checks: decks and tunnels](../map/checks-decks-tunnels.md#road-tunnels)).
  The build (`passage-edges.ts`) walls every such edge from the shipped roads and the ground alone,
  so a new failure is the rule's: fix that for every passage alike.
- Nobody walking the track onto a rail bridge, straight, at an angle or round an end's tip, steps
  off its deck onto the ground under it: `rail-decks.map-test.ts` and its Cesena and L twins
  ([Checks: decks and tunnels](../map/checks-decks-tunnels.md#under-the-decks-and-at-their-ends)).
  The build (`rail-deck-ends.ts`) walls every rail deck's outer ends and sides from the shipped
  rail, roads and platforms and the ground alone, so a new failure is the data's (a road or a
  platform meeting a deck on its level, which opens the wall) or the rule's: fix that for every
  deck alike, or list the end as a known limit ([Nobody on a rail
  deck](../gameplay/trains-player.md#nobody-on-a-rail-deck)).
- What stands on a bridge stays apart from what runs under it:
  `src/sim/map/__tests__/levels.map-test.ts` reads every crossing of two ways on two levels with no
  node in common on Lunigiana, Cesena and the L (a road, path or rail bridge over a road,
  a path, steps or the rail; a road, a path or the rail over a tunnel; rail over rail left out), and
  fails where the way above stands 2.5 m or less (the level rule's 2 m, `ONE_LEVEL`, and a 0.5 m
  margin) over the one below between points of the two within 5.53 m (the bus's half-diagonal) of each other and of the
  crossing, a way at grade read where the game stands on it (never under the terrain's mesh), but
  where the two are on one level (a sidewalk inside the carriageway a footbridge leaves, and a path
  running over the top of a bridge over water), at the crossings it lists by OSM id, Sarzana's
  known limits (above) and the two only the bus's
  reach finds on Lunigiana,
  each of which must still fall short, and at a crossing on a path's or steps'
  bridge or tunnel no fit of the path pass could clear from its ends at grade, a path or steps at
  grade it crosses free between the vertices it shares with another way (micro-mapped crossings too
  short from their ends, left out by rule: [Micro-mapped knots break the level rule](../map/limits-edges-villages.md#micro-mapped-knots-break-the-level-rule)). The level rule (`onOneLevel`) is code, so a
  failure on a new part is the data's (a deck too low over what it crosses, a crossing a fit could
  clear) or the profiles' pass's: fix that for every crossing alike, never by listing a new part's
  crossing but a known limit (above; [Checks: rail and profiles](../map/checks-rail-profiles.md#levelsmap-testts)).
## Grades, clearances and joints

- A motorway keeps its grade, its carriageways and tracks their twins' level, every way its
  class's grade and every deck its clearance:
  `src/sim/map/__tests__/carriageways.map-test.ts` joins every motorway's pieces into carriageways
  on every built region and fails where one climbs or falls more than the motorway pass's 6% over
  any 100 m, plus the 0.1 m rounding; `rail.map-test.ts` fails where two tracks side by side within
  6 m stand more than 0.3 m apart in level; `approaches.map-test.ts` where a path or steps at
  grade meets its path's deck off its level; and `src/sim/map/__tests__/profiles.map-test.ts` where a
  road climbs more than 1.5 times its pass's grade over 8 m, plus the 0.1 m rounding (the rail
  4.25%), but on a stretch drawn straight between two junctions over ground the survey reads
  steeper, and where a deck stands short of its clearance: 2.4 m over water, a road bridge 5.4 m
  over the rail, a road bridge over a drivable road that road's `maxheight` (4 m untagged,
  `UNDERPASS`) plus the 1.5 m deck, and the rail over a road that road's `maxheight` plus 0.6 m
  (4.6 m untagged); but at the one crossing it lists, Pontremoli's known limit (above), the bridge
  285979342 over the rail, which must still fall short
  ([Checks: the built map and its files](../map/checks-built-map.md#the-profiles-checks)). The rail's clearance follows the road's sign
  as the build fits it (`rail-levels.ts`: the sign plus the 1.5 m deck): the check asked 4.6 m
  over every road until issue #20, and Sarzana's tracks pass lower over the underpasses whose sign
  gives less, 2 m at Via Ghiarettolo's and Via Madonna dei Mari's and 2.9 m at Via Caduti del
  Lavoro's and Via Penten's. The passes' grades, the twin rules (`TWINS` in `road-levels.ts`,
  `rail-twins.ts`) and the paths' approaches (`path-approaches.ts`) are code, so a failure on a
  new part is the data's (a survey's dip under one carriageway, a micro-mapped joint) or the
  pass's: fix that for every road alike, never by loosening the bound for one way or one part but
  a known limit (above).
- A driver reads its way on its level onto and off every bridge and tunnel:
  `src/sim/map/__tests__/joints.map-test.ts`, `joints-cesena.map-test.ts`, `joints-l.map-test.ts`
  stand a driver on its lane up to 40 m before every joint where a
  Panda drives from a road onto or off a bridge or a tunnel, or from one bridge way onto the next,
  with no junction and no turn of 30° or more, and fail where it reads a Panda standing in its lane
  past the joint off its level (`onPathLevel`, `joint-checks.ts`; [Checks: rail and
  profiles](../map/checks-rail-profiles.md#the-joints-checks)).
  The reading follows the map's surfaces, so a failure on a new part is the data's or the profiles'
  (a joint whose two profiles meet a step apart, a deck whose start stands off its approach): fix
  that for every joint alike, never by listing a new part's joint but a known limit (above).
## Tunnel mouths, the shadow box and bridges

- Every road tunnel is drawn at its floor under the hill, and no road runs into a bank:
  `src/render/__tests__/tunnels.map-test.ts` and its Cesena and L twins check every road in a
  tunnel drawn at its floor along its whole line (every 0.5 m, 2 cm or less off it: a sharp bend's
  mitre tilted a covered alley of Fosdinovo's 10.3 cm off its floor between 2 m samples), its
  bore's dark walls under the hill along both its sides (none in a building passage), its mouths
  baked as `mouthsOf` finds them, each portal facing out of the hill and each underpass's head wall
  facing out of its bank at the bore's width and clear height with its top under that bank, either
  clear of every other road and the track, an open mouth with none and a reason for it found again
  by geometry (`whyOpen`: the ground at the mouth the clear height over the road, buried; a house at
  the way's level over it by the mouth, the ground over it, as far in as a head wall's box may
  run, lower than a head wall, or another road or the track in the wall's room; any other open
  mouth fails),
  round each mouth the roads at grade over the terrain (2 cm at most under it, `DRAPE_POKE`) and
  their painted lines 1 cm or more over their ribbons, with no step where a ribbon's triangles
  meet (`checkLaid`: the hold behind a mouth drops the ground as much as 7 m under a road over a
  shallow bore), and the chunks round it as a whole-map build cuts them, and pin each region's
  counts (roads in tunnels, passages, metres, wall triangles, mouths, portals, head walls and open
  mouths by reason)
  ([Profiles: road tunnel
  mouths](../map/profiles-tunnels.md#what-is-baked)).
  A new part changes the counts: look at its tunnels drawn (its new head walls and open mouths
  in the browser too), then pin the new counts. A failure of the checks themselves is the data's (a
  tunnel's profile over the hill, a mouth's road, a ramp the ground does not hold) or the build's
  (the mouths' bake, `src/render/mouths/`, `bores.ts`, the ribbons' `ribbons.ts` and `drape.ts`): fix
  that for every tunnel alike, never with an exception for one tunnel or one part.
- The shadow box holds its size through a turn over the region's ground:
  `src/render/__tests__/shadow-box.map-test.ts` and `shadow-box-cesena.map-test.ts` turn the view
  a whole turn each way on foot and in a car (16 and 12 texels a metre on a 1920 × 1080 screen)
  at Lunigiana's and Cesena's steepest fall,
  deepest gully and flattest ground (found by the terrain's shape on the coarse lattice, so a new
  part may move them), and fail where the box changes size more than 20 times a turn, on two frames
  in a row more than once or where the view did not force it, back to the size it held two frames
  before (a strobe), or below what the fit asks or more than a step over it
  ([Rendering](../architecture/render-schedule.md)). The box's steps are render code
  (`src/render/shadow-box.ts`), so a failure on a new part's ground is fixed there for every spot
  alike, never by loosening the bounds for one region or one part.
- A car's wheels and a walker crossing a bridge stay on its deck:
  `src/render/__tests__/ground.map-test.ts` crosses every drivable bridge of Lunigiana both ways
  from 12 m before it along the road that reaches its end, at whatever angle, and those leading on
  to that one (no turn of 30° or more; straight on where none leads on in line), setting out on that
  road's level, each wheel keeping to the level of its last contact as the drive physics does and the
  walker to its footing as `FindFooting` does, drawn where the renderer draws it, and fails where the wheels or the walker stand 0.5 m or more off the deck's
  top, but from a tunnel's mouth, the play area's edge or a stub deck's end
  ([Footing](../gameplay/footing.md)). A failure on a new part is the data's (a bridge's ends or
  profile off its approach, two spans at odds where they join) or the ground's (`groundZ`, `footZ`,
  the decks' verges): fix that for every bridge alike, never by skipping one but a known limit
  (above).
## What a part moves

- Adding a part, or growing the built terrain's box (`BOUNDS`) with it, moves no lattice tree and
  changes no tree's id (its look's seed): the lattice starts at the region's fixed `anchor`
  (`region.ts`), never at the box, and a tree's id is its cell's number. Never move an
  anchor: every tree would move and look different. The 2 m pixels the scatter reads (the canopy,
  the land cover, the buildings) and the 4 m cells that number a treetop's tree start at the anchor
  too, and the pinned canopy is fetched a pixel at a time that no later part's fetch changes, so a
  part moves no other's trees ([Trees in
  map.md](../map/graph-trees-spawns.md#trees-spawns-districts)). Trees cover the
  region's tiles, beyond the play area too, 1 m inside the box; `pnpm map-diff` names a tree that
  keeps its spot but not its id (`ids:` under trees). Each tile stores each tree's place and crown as
  their offsets from its guess, the place its id gives and a lattice tree's closed-wood crown
  (`tree-guess.ts`). A survey's building keeps its id
  too: the id is its source, its section's name and its record's own number (`survey-ids.ts`),
  never an index over the map or a cut of the box, so `ids:` under buildings stays empty.
- Growing the box alone, with no new part beside the earlier ones, moves no bit of their terrain,
  nor of their land cover more than 50 m in from their old edge, nor of a baked table or a value
  worked out when read farther in than a count over the buildings across that edge reaches: the box
  no longer clips them, so it keeps each whole or drops it, and the walkers' residents count the
  homes within 60 m of a walk edge's midpoint (`EDGE_REACH`), a farm's rural flag those within 140 m
  (`RURAL_REACH`). The DTM's projection lattice, every terrain and cover lookup, the terrain's
  colour patches, the owls' squares and the ambience blocks count from the anchor too, and so do the
  game's lookups whose order it draws on (`ANCHOR`: the traffic and walk edges round a point, the
  parked spots and the farms near one), and a bell's seed comes from its tower's id:
  `far-part.long-test.ts` grows Lunigiana by a synthetic part beyond its south-west corner and finds
  them all as they were round Monzone. The buildings' and the walls' lattices do not yet: they count
  from the lowest corner of their items (`MAP.vectors.lattice.buildings`, `MAP.walls.lattice`), so a
  part reaching farther south or west reorders the houses a cat picks from and the walls a body
  meets, and a seeded game round the earlier parts plays out anew ([Where state
  lives](../architecture/state.md)). `x3-region.map-test.ts` checks the terrain, the
  land cover, and the lamps, water beds and parked spots' levels on the 3x test region against
  lucido alone (`lunigiana-lucido`, as the shipped map is no longer lucido). The grown box alone
  does change the place, the catchments, the tiles' `zmin` and `zmax`, the walls near the old edge,
  the buildings, areas and farms across it, and the residents of the walk edges near it ([Adding a
  part](../map/adding-a-part.md)).
- A part's own data moves more, near it, since roads, rail and rivers are carved and fitted whole:
  the place and the catchments; terrain nodes within a few hundred metres of the seams, and along a
  line the seams no longer cut only where its refitted z moves (the line made whole is profiled
  again, and the ground its core holds follows its new z), with the lamps and parked spots' levels
  there; land-cover cells, parked spots, their flags and the lanes by the seams; the district discs
  of the villages by the seams, as each building goes to the nearest place node in play within 600 m
  (`REACH` in `districts.ts`), a town's within 1200 m (`TOWN_REACH`); walls and buildings along the
  old edge; all that stands on the ground an earlier part's mask gains; the tiles' `zmin` and
  `zmax`; the railway, and the ground beyond the play area under a terminal's run-out where the
  grown box gives it real ground (`rail-runouts.ts`, which writes no node in play); and trees in
  the strip along the old box edges. Keep that list true when a part shows more, and treat any
  other move as a bug, since a part's data reaches the earlier parts only across the seams and
  through the z of the lines it makes whole, and through the order the profiles fit their chains in:
  `grownChains` in `chain-order.ts` fits the longest chain touching a node an earlier one set, so a
  line made whole fits earlier and moves the junction z of chains it never touches (Pontremoli's
  A15, SS62 and Pontremolese moved Sarzana's junctions at Santo Stefano di Magra and Vezzano
  9–15 km south). A line's core width never moves the ground: each piece is cored at its own width
  (`Spec.w` in `profiles.ts`), not its chain's widest, so a part that joins a wider piece onto a
  chain leaves the ground along the rest of it as it was.
## Rivers and buildings

- Every river leaves the play area down its own course, wherever the outline cuts it: the catchments
  (`catchment.ts`) burn the water beyond the play area too, owning no node, and keep the water that
  comes in from beyond the grid at its ground, so that an entry is no outlet for the water it joins
  ([The water beyond the play area](../map/water-carving.md#the-water-beyond-the-play-area)). An edge
  with ground past it, short of the box's edge or a notch, is no outlet: with the play area's water
  alone burned, the fill made a lake of a river cut there, and D8 drained it out along another
  water's trench (Fosdinovo's north edge cut the Bardine, whose basin drained out up the Canale del
  Torchio, so that the Bardine read twice its basin). A new part's edges cut new rivers: read the
  area each one leaves with against its basin, and the most any unnamed stream reads. A part lists
  in `OFF_MAP` (`off-map.ts`) every stream OSM maps that brings more than 1 km² in over the grid's
  edge, the box's or a notch's (tiles no part lists), and reaches the play area: at OSM's crossing,
  with what a D8 on the ground beyond brings down it, the streams that join it before the play area
  and the grid's own ground that leaves across an edge and comes back included, as the catchments
  add none of that back; the rivulets under 1 km² each are left out. `catchment.ts` adds an entry
  only where its point lies on the grid's edge, so a part that grows the grid past one measures it
  again at the new edge, on a D8 over the ground beyond it (the build's own steps on a 10 m DEM of
  the Regione Toscana's Massa-Carrara DTM and Liguria's DTM ed. 2023, with no water burned in, as
  OSM's lines lie tens of metres off the 10 m valleys; the part's issue and `OFF_MAP`'s comment say
  which numbers it matched), and an entry that now lies inside the grid goes: a stale entry changes
  no byte of the map, so `off-map.test.ts` fails each entry that lies on no edge of the grid. A
  check that read the most any piece of an entry's name brought passed a lost entry: an entry no
  piece starts at is read at the piece whose first sample is nearest it, and the check wants at
  least what the entry brings. `src/sim/map/__tests__/water.map-test.ts` checks the main rivers' areas at the edges they
  cross and at their mouths against their basins (the Autorità di bacino del Magra's, ARPAL's
  gauge), and that every stream `OFF_MAP` lists is in play and reads its area (the Torrente
  Dorgia's entry, whose stream runs down La Spezia's side to the gulf with no piece in play, added
  its area nowhere and nothing failed), and `catchment.test.ts` the rules; a failure is the
  catchments' code, so fix it for every river alike, never with an exception for one river or one
  part.
- No building stands twice: `src/tools/__tests__/overlap.map-test.ts` reads every building of
  Lunigiana and fails where two of different sources (by the id's slot, `survey-ids.ts`), or an
  old-schema ruin ring and an `AE_a` unit of its own sheet, share half the smaller one's area or
  more. The build drops a later source's copy by that share (`apartFrom` in `overlap.ts`): a
  centroid test had kept the later copy of any building lying outside its own source's mapped area,
  two 2019 CTR houses at the Liguria border with the NC5's copies among them. A failure on a new
  part or source is the merge's: fix it for every source alike, never by dropping one building by
  hand.
