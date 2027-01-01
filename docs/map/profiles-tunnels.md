# Profiles: road tunnel mouths

## The mouth's level

- A road tunnel's mouth opens at its approaches' level: each approach's first 5.7 m out of the mouth
  (a cell's diagonal, the farthest a corner of the cell holding the mouth lies), within its approach
  piece's own core, and behind the mouth, within that core along the bore, the corners of the cells
  its carriageway runs in ahead of the mouth's face (across the bore's line at the mouth: less than
  a cell's side from a point of it along both axes of the grid, `carriagewayCells`) at the bore's
  floor, never over the mouth's level, is written before every other claim and kept against all of
  them (`mouthsAlong` in `grid-claims.ts`, from `profiles.ts`). An approach of another chain (its
  class another pass's, or a junction at the mouth) holds it too, from its own end at grade, the
  cells behind it at its level (`tunnelEnds` in `makeProfiler`). Every other node behind the mouth
  keeps what stands there, and so does the cell under each vertex of a path or steps at grade over
  the bore (within its kerbs, 1 m past the carriageway, of the bore's line: `footways`), as it
  follows the terrain. Held ahead of the mouth alone (issue #17's rule), the corners behind it kept
  the level of what stands over the bore, and the terrain mesh lifted the approach's last metres
  toward it: at Sarzana the A12, 5.7 m over the underpass 89579488 at its north mouth, lifted the
  road out of it 2.4 m within 2 m of the mouth, and the hill over the service tunnel 438625870,
  which no chain of its approach's pass held, the residential 438625873 4.6 m, and a driver at such
  a joint read a car past it off its level (`joints.map-test.ts`).
- The core's round end past those 5.7 m, out to the core's half-width (5.8 m for a 7 m road), takes
  the approach's levels at each node's foot, as a road's mouth runs its line on along its approach
  at grade. The hold keeps no other node: it writes only those within its core of the 5.7 m and of
  the bore (`holds` on its claim), as the line run on round a sharp bend just past them reached
  nodes beside them. Held at the level of the 5.7 m's
  end, those nodes stood a flat shelf over a road climbing into its mouth: at the SR445's east mouth
  by Groppoli (552592651), climbing 14.8%, the nodes 8–11 m out stood 0.28–0.78 m over the profile,
  and a bus stopped at the shelf's foot did not move off (`lane-climbs.map-test.ts`). Left to the
  claims after the mouth's instead, a path's mouth 5.6 m from the mouth of Cesena's Via San Vito
  (160396648) took two of them, in its carriageway, 0.9–1.2 m over its profile. A path's hold at a
  deck's end or a mouth (`fitApproach` in `path-approaches.ts`) keeps its end's level: its path
  follows the ground past it.

### Why each other bound stops where it does

  Each other bound has its reason:
  held as deep as such a corner may lie (4 × (|ux| + |uy|) m behind the mouth heading out (ux, uy))
  across the whole core, the cells behind Fivizzano's 16 m underpass 145347886 dropped the nodes
  under the SS63's edges over it, 4.3 m behind each mouth, 6–7 m, and the node between them, which
  the junction there holds 0.4 m over the SS63's profile, stood through its ribbon, which read the
  ground at its corners alone then; read ahead along the approach's heading, the road out of its
  east mouth, turning 34° there, reached 1.2 m behind the face; held at the bore's floor where the
  bore climbs in from the mouth, the corner 2.3 m behind the underpass 378473973 stood 0.4 m over
  the service 378473978 climbing out of it, and the mesh 0.12 m through its ribbon; held at the
  floor, the cell under the footway 1484690678, 5.5 m behind the east mouth of the service tunnel
  376037643, dropped it 2.6 m, 1.7 m over the road in the bore; kept beside the bore too, the
  footway 1462688623, 3.7 m off the axis of its west mouth, lifted the road out of it 1.4 m. Where a
  road at grade crosses over the bore within a cell of the mouth, a corner its carriageway's cells
  and the approach's share is held, and the nodes under such roads stand metres under their profiles
  (the A12 and its slip roads at Sarzana's mouths, Via della Stazione over Pieve San Lorenzo's
  underpass, the A15 over Aulla's 311223875 and 85958292 mouths, and the SS63 junction over
  Fivizzano's west mouth): a car and a walker read such a road at its profile or the terrain, the
  higher, and its ribbon covers the hole. A grid of 4 m holds no face: such a corner is the
  approach's last metres' or the road's over it, and the joints' check reads the approach's.

### Ribbons and footways at the hold

  Read at
  its corners alone, a ribbon showed the nodes left beside the held ones at two mouths, so the
  renderer lays each ribbon on that surface between its corners too and the painted lines on the
  ribbon as drawn ([Roads at grade](../architecture/render-roads.md#roads-at-grade)): the SS63's centre line at its
  junction over Fivizzano's underpass sank 0.13 m under its own ribbon, which the held corners 3.7 m
  behind the west mouth tilt across the carriageway, and the footway 1462688623, following the held
  corner beside 376037643's west mouth down 1.3 m, had the mesh 0.56 m through its ribbon (0.15 m
  before the hold); round the 427 mouths the mesh now stands no more than 2 cm through a ribbon,
  which shows at no zoom, and no line lies under its own ribbon (`checkLaid` in
  `src/render/__tests__/tunnel-checks.ts`). The footways beside 376037643 sank into the hold too, as
  a path at grade read its vertices' level off the finished grid bilinearly, which gives a cell's
  sunk corner a share where the drawn mesh, split along its south-west to north-east diagonal, gives
  it none: 1462688623's vertex 4.2 m from the west mouth lay 0.92 m under the mesh and 1484690678's
  6.8 m from the east one 0.96 m, and each climbed 1.16–1.18 m in a metre out of the dip (0.25–0.26
  m before the hold). Read off the drawn mesh at the point as shipped (`finishTerrain`), they lie on
  it and climb 0.33 m at most in a metre there. Kept out of the hold instead (its vertices' cells
  never held, beside the bore too), each footway kept its level, but onto 376037643 from the service
  1579722847 at its west mouth the joints' check read a car 2 m past the joint 1.36 m off its way's
  level (14.53 m, its way 2 m before at 15.89 m), a misread the hold had fixed. A road over the
  tunnel or beside the mouth took that cell at its own level otherwise: at Pieve San Lorenzo's
  underpass under the station (756577583) Via della Stazione, a tertiary road over it 4.5 m from its
  south mouth, held that mouth 5.8 m over the floor, and Via Bugliatico, at a junction 4.2 m beyond
  the north one, 1.6 m over (its level there smoothed 1.6 m over the LiDAR's dip). With issue #17's
  rule both opened 0.7 and 0.9 m over the floor; Gragnola's 52 m tunnel under Via Nuova, 1.2 m
  before, at its floor, two nodes beside its west mouth 5.1–5.3 m lower (163.4–163.6 to 158.3 m, the
  LiDAR 159.1–160.8 m), and the other road tunnels' approaches own their cells, 0.1–0.6 m from what
  a road beside them wrote.

## What is baked

- What a road tunnel's mouth holds for the game is baked (`bakeMouths` in
  `src/render/mouths/index.ts`, the global file's `derived.mouths`), since its tunnel, and the roads
  and the houses round it, reach past the tiles round it: a mouth is an end of a road in a tunnel,
  not a building passage, that no other road in a tunnel goes on from or runs through (a way ending
  where another runs on through the bore is a junction inside it, no mouth: Aulla station's ramps
  1408285960 and 1408285964 meet the underpass 1387000572 at its inner vertices), more than 0.5 m
  inside the play area. It holds its road, where its portal or head wall stands (the road's end, or
  `back` m into the tunnel along its line where a portal at the end would stand on another road),
  the road's surface there (the profile and `ROAD_LIFT`) and the heading out of the hill over 5 m,
  and either a portal (its arch's crown and how far its throat runs in:
  [architecture.md](../architecture/render-tunnels.md)), an underpass's head wall (`head`, how far its
  box runs in, `back` 0) or `open`. Its end of the tunnel is its road's line from the mouth, run on
  along the roads of its tunnel that go on from it (each way a fork takes, so a way split inside a
  tunnel reads as one), 40 m in, short of the tunnel's middle (`src/render/mouths/tunnel-lines.ts`,
  every 0.5 m). The mouth is open, buried, where the ground at the mouth already stands the bore's
  clear height over the road's surface (its ramp not in the map's ground, so a face would stand
  inside it); else where a building stands over the way there at its level, the ground under its
  lowest corner (`z0`) less than the bore's clear height over the road (a covered way, which its
  house hides; a house on the hill over a bore hides nothing); else a portal stands where the ground
  over the tunnel (the roads in a tunnel joined end to end with it, every 2 m) rises as high over
  the road as a portal's springing and face wall (`leastCover`: 6.2 m where the way has no
  `maxheight`) and a spot within 40 m of the end, short of the tunnel's middle, leaves it clear of
  the other roads and the track; else a head wall stands at the end where the ground over its end of
  the tunnel rises as high over the road's surface as its coping and 0.25 m (`leastWall`: 5.05 m
  untagged) and its box, clear of them, reaches that bank (in whole metres behind the wall, short of
  the tunnel's middle: `whyOpen` reads the bank as far as that too, so Via Termo's 29.3 m underpass
  under Vezzano Ligure's four tracks, rising to 5.02 m over its floor only 14.5 m in from its east
  mouth, past the 14 m its box reaches, is open on too low a bank); else the mouth is open. A way
  leading out of a mouth crowds it where it passes between the wall's foot (`wallFoot`: 0.5 m under
  the lower of the road's surface and the ground at the face's ends) and its top. A part's road
  tunnels need nothing more: the build finds and bakes their mouths in any region, and
  `src/render/__tests__/tunnels.map-test.ts` (with its Cesena and L twins) checks every one
  drawn, finds again by geometry why each open one is open, checks the roads at grade round each
  mouth lie over the terrain and their painted lines over them, and pins each region's counts of
  roads in tunnels, passages, metres, wall triangles, mouths, portals, head walls and open mouths by
  reason, so it fails until a new part's are looked at and pinned. A bore's wall triangles are cut
  where the ground over its sides crosses its springing or foot, so they follow the ground beside
  its mouths. One open mouth with no room is underpass 205932312's south mouth, under the A12 by the
  coast's east edge, which the bake leaves open because the road out of it turns 43° and climbs
  across where the head wall's side would stand: `whyOpen` (`mouth-checks.ts`) counts a road leading
  out of a mouth as crowding its head wall where the road's carriageway reaches past the arch's
  side, where it skipped every road leading out before and failed the mouth (a unit test in
  `mouths.test.ts`); Lunigiana, Cesena and the L give the same counts as before.
