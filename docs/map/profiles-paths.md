# Profiles: paths and steps

## Paths and steps

**Paths and steps** at grade follow the terrain as the game draws it (each vertex on the mesh
under its point as shipped, a cell split along its south-west to north-east diagonal), but where
they lead onto a bridge or into a path's or steps' tunnel (issue #19: a path's or steps' bridge;
issue #26: the end of any road's or rail's bridge, which can stand over the ground where the
bridge clears a stream: the track bridge 291684961 by Zeri, 8.5 m long, ended 2.5 m over the bank
where the hiking path 291684761 at grade met it). Their bridges and
tunnels are profiled last (`PATH_PASS`
in `profiles.ts`, run by `path-pass.ts`), each chain from the levels set at its ends: the way it meets at grade (a
fitted road's level), the deck of its OSM `layer` it joins, else the ground. Each is fitted
sample by sample (`ramps`), as a road at grade is, at the service and track roads' 20% (30%
where the fit strays from the ground), over or under the ways it crosses (`road-levels.ts`:
`maxheight`, else 2.5 m for a way only people use and 4 m for one vehicles do, plus the 1.5 m
deck) and under the rail where the track crosses (`roadBounds` in `rail-levels.ts`: `maxheight`,
else 4 m, plus the deck, on the sample nearest the crossing, which an end's pin outranks when
that sample is the end), and straight between two pins it cannot meet within that grade (a
stair). So a tunnel whose ramps OSM maps inside it dips in its bore from the roads at grade at
its ends: held at the rail's clearance at an end where a road had set its level, Cesena's
Sottopasso del Mare (23605012), the Sottopasso Ravennate's south end (69738415) and the
underpass 64924424 by Via Sant'Andrea stood 5.4–5.8 m under the road they share a node with, and
their mouths were buried (issue #127). Unsmoothed, a deck is the line between its ends before the
fit.
### The humps of a deck

A bridge's deck then spans between its humps, each sample raised to the lower of the highest
before it and the highest after it (a bore keeps its dip, and so does a deck held under a way over
it): fitted sample by sample, the coast's 153 m cycle footbridge 522153380 fell from 7.7 m over a
driveway to 1.8 m and climbed back to 6.1 m over a footway, at 25–30%.
### The approaches of a path's deck

Their decks write no cell, and no road takes a bound from a path's deck. A deck's end where a
path or steps at grade leads on is left to the fit (`endLevel` undefined, `Spec.ends`), and that
path is its approach (`path-approaches.ts`; the two ends of every road's and rail's bridge that
hold a level in `nodeZ` seed it as a path deck's nodes do): it meets the deck there at its level
and closes its offset from the terrain at its class's grade (`APPROACH_GRADE`: a path's 30%,
`RELAX` × the pass's 20%; steps' 70%, the tangent of `WALK_SLOPE`'s 35°, a stair's 16–20 cm risers
on 25–30 cm treads, where a path's 30% would stretch the station's 19.6 m steps at Aulla to the
ground only at their top), straight between pins it cannot both meet; that stretch is written into
the grid at the pass's rank, under every other claim, and the vertices it lifts pass the approach
on to the paths at grade beyond them; a path fitted before one of its vertices was lifted is
fitted again from it (fitted once, Aulla's path 717897182 stood 1.3 m over the steps 717897183
where they meet, and Fosdinovo's 1326730177 0.9 m over 1335936638). A road's level bounds an
approach but never starts one: approaches are seeded from path decks alone, and from a pier deck's
end where its way runs on at grade.

### Sidewalks beside a bridge

OSM draws some of a bridge's sidewalks as footways of their own beside it and leaves `bridge` off
them. One on the same OSM `layer` as a road's bridge, over the ground's, that runs within the reach
of the deck's walkers (`footReach` and its own half-width) for half the deck's length or more is a
bridge as far as the deck runs (`deckSidewalks` in `deck-sidewalks.ts`): cut at the deck's ends, or
at a vertex within 1 m of one, its ends take the road's deck's level (`deckUnder`). Read as paths at
grade, the two along Cesena's Via Ponte Uso (53601607) were laid as ground over the street under it,
one 10 m up, which lifted whoever walked in under its edge 7.2 m (issue #300), and one down into the
valley and up again onto the deck. A footway beside a bridge with no `layer` of its own stays at
grade: nothing in OSM says it is on the deck.

### A path's fall off a bridge's end

A path or steps at grade that meets a bridge's end on the natural ground takes the finished grid
from there on, and where another way's cut or a stream's bed had lowered the grid beside the end it
fell with it: off the steps bridge 717897184 by Aulla, 3 m in 0.2 m into the cut of the passage
under it, whose walkers were lifted onto the deck and whose own never got onto it (issue #300), and
off the footbridge 684173552, 9.8 m in 11 m into the stream's bed. So off a bridge's end it goes
under the uncarved ground no faster than its class's grade (`APPROACH_GRADE`), from way to way,
until the grid catches it up (`endFalls` in `end-falls.ts`, looked for 8 m down); till then it
stands over the grid, as a road at grade does. A node whose level the fits set keeps it, and so does
a way that keeps a clearance under a deck or over a bore.

### Where a path deck's end stands

A path deck's end stands on the deck of a road's bridge of its
OSM level that it is drawn along, within a walker's reach of it (`footReach`: 3.9 m from a 5.2 m
road's line) and the path's half-width, the deck's end included, as a sidewalk drawn as its own
bridge starts flush with its road's (`deckUnder`): Pontremoli's footbridge 697178905, 3.2 m off
the 5.2 m bridge 81988655 over the Magra, started 0.17 m before its deck and ended 3.52 m off it,
a few centimetres past the 3.35 m the two half-widths made the reach, and both its ends took the
bank's ground, 234.8 and 232.5 m, 4 and 6.5 m under the deck's 238.8 and 239.0, the footway
leading on from its east end climbing 74% over 8.7 m, so that a walker along it never got onto the
deck. A dead end stands on one of any OSM level, whatever their `layer`s
(`deckUnder`'s `anyLevel`), else takes the uncarved ground: the sidewalk 1474250671 (`layer` 1),
drawn as its own bridge along the SS62's 26498548 (`layer` 2) at Sarzana, fell 5.5 m in its last
4.3 m to the ground at its dead end, 1.4 m from the sidewalk 1473703399 passing under it, which
stood 1.48 m under it on its profile and −1.53 m on the ground.

### Ends indoors

An end indoors takes no level of
its own (`indoorEnds` in `indoor-ends.ts`, issue #247): its deck or bore runs level to it from its
other end (`Spec.inside`), but where something it crosses bends it: a bridge's or a bore's end at
a lift (OSM's `highway=elevator`), unless every way through the lift is on that end's OSM level,
and a bore's or a bridge's dead end at a door (`entrance`, `door`). A lift is one node that the
ways of two levels share, so the build gives such an end a node of its own, one a level, and a
bridge or bore that passes the lift on its way takes it too: joined at
the lift, Vezzano Ligure's footway 1419380935 set out from the floor of the subway's stub
1419380934, 4 m under the street, and passed 1.02 m over the subway 1419380923. Pinned at the
ground over its basement door, the 1.4 m bore 717088463 by Aulla stayed at 350.8 m, and the
landing 717088457 rose 2.6 m over the ground to clear it and still fell short. Left to the fit
alone, an end indoors climbed or fell toward the ground at the grade limit: that stub 0.6 m in 2.4
m, and the goods lifts' bridges 838329916 and 838329918 by Pontremoli 3.8 m in 12.7 m and 5.0 m in
16.8 m. The steps 984450799 beside one such lift in Cesena's hills are mapped 2.7 m long from the
subway's floor to the street: with the street back on its own ground there they climb 4.6 m
in that length, too steep to pass for a stair (1.3 m before, when the lift's end sank the street
3.7 m).

### Mouths, crossings and floors

The first `MOUTH` m (5.66) out of each joint keep the grid at the joint's level, and at a
bore's mouth the
hold is written ahead of every claim (the profiler's `mouth()` hook): the stream banks carved
under the footbridges' ends had sunk them 2.5–3.6 m. Crossing over a fitted tunnel or under a
fitted bridge, an approach is held at the breaking point and fitted again for its clearance
(Cesena's 22776463 over the Sottopasso Cervese's bore), and the sample where it crosses ships the
fit's level and is written into the grid; past a footbridge's end, under its deck, an approach's
core yields to any other (`deckEnd` in `flatten`), as a road's does: the ramps' cores of Cesena's
footbridge 683510421 held the ground under it at the deck's level, and the path 22776463 passing
under it ran 3.5 m under its deck. A building's floor (`z0`) reads the ground as it
stood before the approaches' claims (`floors` of `tileByTile`, `floorsOf` in `floors.ts`), so
the stairs to an underpass go down under it: on the grid they carved, Cesena's station (185180766)
sank 4.8 m into its plaza, 1.0 m of its 6 m showing, and 68910735 and 1270896860 by it 2.9 and
4.2 m, the footways to the underpass 43076054 running on its wall. Fitted at the terrain's
level, the station's steps at Aulla Lunigiana (1388757323, 1388757324, 1388757327) stood 5.8,
5.4 and 4.1 m over the underpass they lead into (1387000572), and now meet it. A road tunnel under
a path or steps at grade dips under it: Aulla's car park aisles drop 2.8–3.0 m, and Cesena's
Secante (23130071, 23130300) 0.4–0.5 m.

## Approaches to decks and bores

- A path or steps at grade that crosses a fitted deck or bore on another level is fitted as an
  approach is, from its clearance there, whether or not a deck of the path pass leads onto it
  (issue #20; `clearances` and `clearanceAcross` in `road-levels.ts`, `clearancesAtGrade` in
  `path-pass.ts`, `crossing` in `path-approaches.ts`): under a road's or a path's bridge, the
  clearance under its deck (a person's 2.5 m and the 1.5 m deck, or `maxheight`) every 2 m along
  it as far off the deck's line as the deck's walk walls read a way under it (`walkSide`, the
  way's walkers' reach and the corridor's 0.25 m, [Walls under the decks](walls-under-decks.md))
  and a step past, so it keeps a corridor through the low space; under the rail's, the rail's
  5.5 m as far as its ballast's slab and the way's walkers' reach (`RAIL_SIDE`: bound where the
  lines cross alone, the sidewalk 1473703387 by the SS62 at Sarzana kept 5.50 m under the rail
  bridge 86258970 there and 4.33 m within the levels check's reach, 5.50 m now); over a tunnel, the
  bore's clearance over it, across its carriageway. Each holds only abeam of the deck or the bore,
  strictly between its ends: past an end the nearest point of it is that end, at the ground's
  level where a deck meets it, and the sidewalk 1473703399 by the SS62, 5.8 m past the end of the
  sidewalk bridge 1474250671 then pinned at the ground, dipped to 6.50 m, 4.4 m under the terrain
  beside the road's core. Where the ground breaks a clearance, the fit holds the one it breaks most
  first, so that of two on one sample the tighter holds (taken in turn, Via Torrione San Francesco,
  48560613, shipped the 24.06 m the footbridge 1392737826 asked where 1392737825 beside it asked
  23.2 m), dips to it and closes back to the ground at its class's grade (`APPROACH_GRADE`). Where
  the ground keeps a deck's clearance, it claims its natural level there but ships the grid as
  finished (`held`): another road's core may hold the grid under it, and the deck's clearance
  bounds it from above (shipped at its uncarved 11.0 m, the sidewalk 1473703387 stood 1.6 m over
  the mesh of the SS62's cut it runs in); over a bore it ships its level, which the bore's mouth's
  hold may have lowered the grid under (on the grid, the footway 1462688623 ran 0.01 m over the
  service tunnel 376037643's mouth, and Vezzano Ligure station's subway stairs 0.40 and 0.20 m over
  its stubs), but where the finished grid keeps the clearance it ships that (`shippedLevel`): at its
  uncarved 30.9 m on ground cut to 30.45 m, 4.4 m over the subway's stub, the footway 1419380935
  stood 0.41 m over the platform it runs on.

### The order of the fits

  These fits come first, and their claims before every
  other approach's, as the holds
  and the cores round a deck's ends held the ground under it at the deck's level: Via Mazzini
  (814776126) at Sarzana ran level with the Via Cittadella arch over it (814776124, 7.2 m), at
  24.6 m on its natural 20.3, and the path 205452561 under the A12's decks (205451511, 205451513)
  at 37.4–39.1 m on its natural 33.8–34.6, 2.25 m under them (0.67–0.74 m on the ground the game
  stands on); the A15's 10.2 m deck (374756512) at Santo Stefano di Magra stood 1.23 m over the
  steps 374756566 running 45 m under it at 6° by its north end (0.70 m on the ground), on ground
  the DTM reads 0.6 m under it, where a walk wall closed them (`map.map-test.ts`'s "walls: none on
  a road"). Via Mazzini now runs 3.50 m under the arch (2.58 m on the ground, where the arch's end
  node 2.4 m off it holds the mesh at the arch's 24.6 m), the path 5.27 and 5.97 m under the A12's
  decks, on the ground too, and the steps 4.00 m under the A15's, on their profile and on the ground:
  the A15's northbound carriageway 1514016673, at grade (OSM's `layer` 2, no `bridge` tag) for
  126.5 m between its Prati and Vezzano viaducts, held the grid node 2.3 m off the steps' line at
  its 48.98 m by its core (rank 0, 7.3 m), 1.5 m past its carriageway's edge, which the steps take
  since issue #245. The step in the ground at that carriageway's edge is walled from the cut under
  the deck ([Walls under the decks](walls-under-decks.md)): with the walls opened there for the
  carriageway's own walkers, a level over them, a walker in the cut came up onto the deck at
  (−18771.4, −3701.9) (`under-decks.map-test.ts`). Fitted before the approaches out of a bore's
  mouth, the paths over the bore rise over it: Vezzano Ligure station's subway stairs 1419380930 and
  1419380931 stood 0.4 and 0.2 m over its stubs (1419380925, 1419380924) and clear them by 4.5 and
  4.2 m, and Aulla's footway 1311831119 clears the tunnel 1311831121 by 4.0 m (0.4 m). A road's
  bridge takes no bound from a path or steps at grade under it, its approaches keeping their level.


### A sidewalk, and a path under water

  A path or steps at grade inside the carriageway of a road at grade that a
  path's bridge leaves from is that road's sidewalk there, and no crossing (`sidewalk` in
  `road-levels.ts`, issue #247): the footbridge 93746169 rose 4.7 m in its first 5 m off Via Aurelia
  to clear the footway 1423036800, 3.4 m off the road's centreline, which dipped 1.3 m under the
  road. None dips under the water within its core's reach (`coreHalf`, which its claim writes;
  `waterTopOf`: the surface, as settled, of a water whose bed reaches that far, or a lake's or a
  river polygon's): a crossing under a deck whose clearance would take it there, read under the
  deck alone (`under`), not at the steps past it, keeps none, and the path keeps the ground under
  that deck as before; one deck's bound 0.6 m under the water dropped all six of the path
  1134003774's when the guard read the whole path. Where the uncarved ground under that deck is on
  the deck's own level, within `ONE_LEVEL` all across it, the path runs over the deck instead
  (`Clearance.deck`, issue #247): it ships the deck's level across the carriageway and writes
  nothing there, as the deck carries it over the water. The bank path 159053025 along the Canale
  Lunense meets Via Fonda's bridge (647881621) so (deck 19.2–19.7 m, bank 19.5 m, its clearance 15.3
  m under the canal's 16.9 m): on the ground the canal carves, it ran 1.35 m under the deck, where
  nobody passes. Over the bridge, not under it, is the user's choice (issue #247). Cesena's path
  1543258759 meets Via del Laghetto's bridge (1543258762) over its stream the same way. The coast's
  bank path 326011444 along the Fossa Maestra, 4 m under Via Bassagrande's bridge (463589363), at
  −1.53 m beside the canal near the sea's level, keeps the ground.
