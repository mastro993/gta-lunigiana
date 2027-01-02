# Footing: which level a body stands on

Where each body on foot stands (`Footing`, `footing.ts`), so the railway's rules, getting
into a vehicle ([Entering](player.md#entering-stealing-carjacking-exiting)), what traffic brakes for
([Traffic AI](traffic.md)), what bodies touch ([Knockdowns](damage.md#knockdowns-deaths-and-score)) and
what people and animals run from ([Reactions](people.md#reactions), [Animals](animals.md)) can tell its level.

## On decks and in tunnels

- **Kept from step to step.** Each step, once everything has moved (`FindFooting`, after
  `RideAlong`), every body on foot (the player out of a vehicle, each pedestrian and each animal)
  keeps to the level it was on: the ground where it is now nearest its last footing, a road
  bridge's deck or a road tunnel's floor reaching out to its walkers' verges alongside it, and past
  its ends no farther along it than a wheel's reach (`settleFooting`, `footZ` with that height; the
  render draws each figure there at its drawn place the same way). What moves and touches in a step
  reads the footing its body ended the step before on, at most a step's travel (9 cm at the
  player's sprint) behind, far inside the 2 m of one level; what people take in (`Perceive`) reads
  the footing settled that step. So it walks onto a
  deck along its carriageway (at the verge, see the limit below) or into a tunnel along the road,
  and stays on the track over a road tunnel or under a road bridge. The verges once reached as far
  past a span's end as beside it, which held a walker on the level of a span's end over the next
  span rising from there: 0.54 m under its deck between OSM ways 689547598 and 1312766682, the one
  joint of the 297 crossings of every drivable bridge, both ways, from 12 m before it, where a
  walker kept to its footing strayed 0.5 m or more from the deck (`ground.map-test.ts` in
  `src/render`, which since issue #19 sets out along the road leading onto the bridge, on that
  road's level: the one most nearly in line at the deck's end, at whatever angle, then those that
  lead on with no turn of 30° or more, straight on where none does. It makes no pass from a stub
  deck's end, which no drivable road reaches, issue #248).
- **Over a tunnel's or a deck's approach.** In front of a tunnel's mouth or a deck's end, abeam the
  last straight of the road at grade running onto it (its segments within 0.5 m of their chord), at
  the level of its own profile there, a road at grade that meets it at no vertex (no junction with
  it) runs on another level (on the cutting's bank, over the bore, beside the ramp): a body there
  keeps whichever of the two surfaces lies nearer its last level, as it keeps a deck, and only with
  no last level to go by do the two blend (`approachUnder` in `ground-buckets.ts`, issue #24). The
  unclassified 81987566 runs along the top of the SS62's cutting by Pontremoli 7 m over it and
  crosses over its 5.2 m bore 697287834 3 m past the mouth at (−19673, 24212): its 8.4 m carriageway
  reached over the 10.4 m approach's last 15 m, the blend lifted the ground on the approach's east
  lane from 236.8 to 240.6 m at the mouth, and a driver read a car 2 m into the bore off its level
  (`joints.map-test.ts`); the lane now falls with the approach to 235.3 m. The same rule cleared
  Sarzana's Via Alta's bore 106907873, under the service road 378584357. By the station the oneways
  215519481 and 542097006 climb beside the SS62 (12 m wide, 2 m lower) onto Via Ai Cappuccini's
  bridge 285979342, whose west end lies inside its carriageway: the blend kept a car's wheels 0.89 m
  under the deck's top as they came onto it (`ground.map-test.ts`). The rule reaches no farther than
  `HALO` (32 m) from the deck's end or the mouth, where every tile reading it holds that deck or
  tunnel: past it, the A12's twin carriageways' 64 and 80 m last segments onto their decks at
  (−17560, −2030) reached into the tile north of y −2000, which holds one deck's end and not the
  other's, and the tiles' ground differed from the whole map's there. Held only as far as the grid's
  hold round a mouth (5.66 m), the lane stepped down 1.6 m there; cut whatever the caller's level, a
  car on a street over a footway's underpass ramp would sink into the ramp at its carriageway's
  edge. On Lunigiana 600 approaches, 169 of them a tunnel's, have such a road reaching over them
  (726 road and approach pairs, 211 at tunnels; 2026-12-09). The walls under the decks, traced on
  the ground at the terrain's level, moved by the tunnels' rule only under a deck at (−13478, −5327)
  by Sarzana, and by the decks' at 31 drive segments for 24 at x −19613…−13410; on Cesena, the L and
  the coast nothing.
- **Up off a deck or out of a tunnel.** Within `HALO` of where a road at grade meets a deck's or a
  tunnel's end, or crosses a road tunnel at a vertex, a body going up it stays on it (`leadsOff` in
  `ground-buckets.ts`): where it stands within `ON_DECK` of the body's last level, higher than the
  deck or the tunnel's floor there, and the body lies as deep inside it as inside them (a share of
  each one's reach), it wins over them. So whoever goes along a tunnel past the foot of the steps off
  its side stays on its floor, and no road leads past its own end: its round end there, over the
  hill, lifted a car 4.6 m in Cesena's building passage 646065319. And where the terrain stands `ON_DECK` or more over the body and the road's own profile
  does not, the body keeps to the profile, under the hill, until it comes out of it. The 4 m grid
  holds no cut as narrow as the steps out of an underpass beside a street or a track, so the hill
  stands up to 5 m over the foot of such steps, and the tunnel's floor, which reaches past their
  foot, kept a walker on its level. `approach-walks.map-test.ts` walks every such road both ways, and
  every tunnel down its middle on foot and on wheels, and names the ways left ([their
  data](../map/limits-accepted.md#cesenas-checks-and-the-deck-end-checks-list-the-failures-their-data-leaves)).
  Going down such steps from the hill, a body stays on the hill, over the tunnel.
- **At a fork and at a widening.** Where several decks are within `ON_DECK` of the level a body
  was on (one viaduct forking in two, the joint of two spans), their surfaces blend, each weighted
  by the square of how far inside its reach the body stands, as a share of that reach, and by how
  much nearer than `ON_DECK` it stands, so it keeps to the deck it is on (`groundZ` in
  `ground-model.ts`). The deck nearest its last level alone kept a car on the SS1's deck 86257908,
  climbing 8.3% from its fork with the flat tertiary 23277539 by Sarzana (−15552, −6175), up to
  0.48 m under it, and a walker 0.93 m (`ground.map-test.ts` failed there); now 0.10 and 0.13 m,
  and on the tertiary 0.11 and 0.07 m (0.02 and 0.03 before). Weighted by the depth in metres,
  the SS1's 12 m carriageway drew a car on the tertiary 0.5 m over its deck. The build keeps a deck
  that forks off another at that deck's level until it leaves its surface ([Bridges that fork off a bridge](../map/profiles-chains.md#bridges-that-fork-off-a-bridge),
  issue #245), so the two part only where the body stands on one of them. And where a road at
  grade goes on in line (a turn under 30°) from a narrower one, no third road ending at the joint
  or running on through it, the wider reaches behind the joint no farther than the narrower one,
  along every segment of it within its half-width of the joint (`behind` in `ground-buckets.ts`):
  the A15's toll plaza 520616095, 24 m wide on OSM's `lanes=6` from its first vertex on, reached
  12.3 m back round its joint with the 10 m 287552094, over the ramp of the service road 100468086
  climbing beside it to its bridge 100468174 over the plaza (−18206, −1691), and the ground blended
  the ramp with the plaza 1–2.4 m under it: a car on the ramp stood 2.68 m and a walker 5.6 m under
  the bridge's deck, and a driver read a car on the bridge off its level (`joints.map-test.ts`);
  now both cross on the deck. The rule cuts 1,041 joints on Lunigiana and 83 on Cesena, of the
  1,393 and 129 where two roads at grade of two widths meet end to end with no third; at a turn of
  30° or more (352 and 46; 240 and 29 of 45° or more) the wider one's round end still fills the
  corner's outside, where a widening's start is no reason to cut it. Cut
  round its first segment's end alone, the wider kept the next segment's round end reaching behind
  the joint where its first was shorter than the two halves' difference (11 joints on Lunigiana:
  205932305, 12 m wide, at (−14524.5, −4924.6) after 1.7 m). The walls under the decks are traced on
  this ground, so the fork's and the joint's rules put 11 walk and 19 drive walls for 8 and 16 at
  the ends of decks at three places on Lunigiana (the SS1's fork, 368233634 at (−16850, −700) and
  26498548 at (−14050, −5800)), and 1 drive wall for 2 at the end of Cesena's bridge 23775227 at
  (−276, 545), a few centimetres apart: there the residential 23047267's last 12.7 m, from
  (−270.2, 531.3) to its dead end 7.2 m short of the deck's end, joins the traffic graph, a lane
  for each vehicle (`pnpm map-diff`, 2026-11-21).
- **Onto a deck beside its end (a limit).** A body comes onto a deck only where its footing at the
  deck's end stands within 0.5 m of it (`ON_DECK`, `src/sim/map/ground-model.ts`). Where a road comes
  onto its bridge on an embankment, the verge beside it lies on the terrain, lower. So within 30 m of a
  road bridge's end (`APPROACH`) a walker whose way ahead drops over 0.5 m keeps to the road
  instead, just inside its edge ([On a bridge](people.md#on-a-bridge)). Walking every road bridge
  (`bridge-walks.ts`: by every way on and off, on both sides, from 8 m before it), 26 of Lunigiana's
  3,788 walks still pass under the deck, where they kept to the verge 556 did, and 13 fall over 1 m off a
  wall or a bank beside the road before or past it, for 316. Five cross a railing, three of them the 2 m of it between the
  end of bridge 198285518 and the track 1484303635 that joins it, off the track's verge. One more comes down 2 m off
  a rail bridge's deck beside the road's ([Bridges' supports: limits](../map/supports.md#limits)). Cesena has
  26 walks with a fault of its 2,250, 7 of them falls, for 82. `bridge-walks.map-test.ts` and
  `bridge-walks-cesena.map-test.ts` hold the bridges where one is left. The 17 path and steps
  bridges, whose walkers keep to their middle, are as they were: walked on their centreline and both
  verges (102 walks), 71 stray 0.5 m or more from the deck, 54 by more than 2 m, on 15 of them. The
  walls under the decks (issue #87) stop a walker on the ground below where the deck's underside
  comes within 1.8 m of its head, and a pedestrian turns back there (**Blocked** in [People and
  their reactions](people.md#walking)); they open round a deck's end along the verges of the roads
  meeting it, up to 2 m past the end, where the ground stands within 2 m of the end's top, so a
  verge rising to the deck there still leads onto it ([map.md](../map/walls-under-decks.md)).
- **Into a road tunnel's mouth.** An at-grade road's surface never dips under the terrain, and the
  map build cuts the mouths of the underpasses (it once buried them 5.0–5.4 m deep,
  [map.md](../map.md)), so walking in along a road keeps to it and onto the tunnel's floor, with no
  rule of its own: one keeping walkers within 6 m of a mouth to their road's profile changed no
  walk's footing by more than 0.5 m (walking in along every road at grade out of every road tunnel's
  mouth, on its centreline, its carriageway's edge and its verge, both sides, from 12 m out to 3 m
  in: 228 walks); off those walks it only held a few metres of verge at the road's level by a 7 m
  road tunnel whose road runs 5 m over the terrain, where every other stretch of that road's verge
  lies on the terrain. Along every road into the road tunnels under the line (`underpassWays()` in
  `src/sim/rail/testing.ts`: both
  ends of the four under its bridges and Equi Terme's pedestrian underpass from the street, nine
  ways), the footing under the track is the floor, 5.5–9.7 m under the rail; the player standing
  there, a train passes over at 25 m/s and they are not struck. Equi Terme's underpass from the
  north, its path joined 1.7 m over its floor, is a map limit ([Train limits](trains-player.md#train-limits)).
## Where a body starts and where it is set down

- **The first.** Every person and animal is brought out with one: its way's road where that is a
  deck or a tunnel's floor, else the ground at the terrain's level (`firstFooting`). The road's
  level is read only within 32 m of the road (`roadLevel`, as a spawned car's), which a body on its
  way always is; farther off it takes the terrain's level.
- **Driving.** While the player drives, their footing is the ground under the car on its wheels'
  ground, or the rail head under the train's active cab: the camera stands on
  it (`PlayerView.z`), and getting out starts from it.
- **Set down.** Getting out of a vehicle, the player stands on the ground beside it on the level of
  their footing in it (the ground under the car on its wheels' ground, out of a train the rail
  head); thrown from a wreck, on the level its wheels stood on; coming back at the start, or put
  somewhere by `SetPlayer`, on the ground there. A driver who gets out and runs starts on the same
  level.
- Measured on the track over Equi Terme's pedestrian underpass (s 4080, the tunnel's floor 6 m
  under the rail): the player there is struck by a train at 30 m/s, and a man standing there holds
  an AI train 300 m off, which sounds the alarm. Taken from the place alone, they were in the tunnel
  below, and neither happened.
