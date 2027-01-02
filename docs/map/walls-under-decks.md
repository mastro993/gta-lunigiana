# Walls under the decks

A deck within `ON_DECK` (0.5 m) of the level a body was on takes its footing (`groundZ` in
`src/sim/map/ground.ts`), so the ground rising toward a deck's underside led onto its top, the head
through the 0.9 m slab first (issue #87): under Via Nuova's bridge in Gragnola (313852513) a walker
went up the bank from (−1600.7, 3675.3) and stepped from 164.26 m onto the deck's 164.76 m. The
build walls off the low space under every road and rail deck, as an abutment would (`deck-walls.ts`, from
the ground as lowered under the decks: [Ground under the
decks](profiles-ground.md#ground-under-the-decks)):
walk walls where the deck's underside (`DECK_SLAB.depth`, 0.9 m, under its top) stands less than a
person (`PERSON_HEIGHT`, 1.8 m) over the ground, drive walls where it stands less than the truck
(2.65 m: `TALLEST`, the tallest vehicle's but the bus's 3.46 m, which would wall for every car the
roads under decks only the bus does not clear). Someone under a bridge goes only where there is headroom, and onto its
deck only from its level, along the road at its ends.

## The low space

**The low space** (`deck-space.ts`) runs round each deck's line out to where its walls stand:
past where its walkers go (`footReach`, w/2 + 1.3 m on a road, and the slab's 0.4 m past the
carriageway at least) for the walk walls, half a metre past its parapets for the drive walls; and
round its ends too, the top there the end's. There the ground at the terrain's level, as the game
reads it (`atGrade`: the terrain, a station platform's top, or a road at grade over it, or a deck
within `ON_DECK` of the terrain, at its ends), stands within that headroom of the deck's top.
Where a road at grade meets a deck's end, its surface stops there under the deck, inside the
width of any deck segment (`underCut` in `ground-buckets.ts`, issue #19), whichever of its segments
reaches that far, a curve's being a metre or two long; beside the deck it keeps
its rounded end, as the track 173044034 does at its 78° joint with the bridge 697036175. Before,
an approach's carriageway floated at the deck's level past its end, over far lower ground. The
build reads it through the game's ground model (`src/tools/build-ground.ts`, issue #113): its own
copy before left the platforms and the decks out and summed the junction blend in another order.
Decks whose walls would touch are one space.

## The walls

**The walls** trace its outline on a lattice 0.25 m apart (marching squares with the crossings
between the nodes, `traceContours` in `loops.ts`; simplified within 0.1 m, in pieces of at most
4 m), and, inside it, the outline of the ground on the deck's level (within `ON_DECK` of its top)
where the low space lies beyond: so nobody under the deck's level reaches that ground from below,
even along a road passing through.

## Their level

Each wall takes the ground just outside it (0.25 and 0.5 m out, every 0.5 m along it; a wall is
split where that ground spans 3 m or more, along a step), midway through it, but stands at least
`ONE_LEVEL` + `ON_DECK` (2.5 m) under every deck over it, to 0.1 m: anyone a deck holds, on it or on
the road at its ends, passes every wall, and anyone on the ground below, within 2 m of that level,
meets them. So a deck's ends stay open to its road's level by the walls' level alone. A wall within
the walkers' reach of a road meeting a deck's end (`footReach` + `PERSON_RADIUS`, round the road's
line to the end: what `open` reads below) stands that far under the end's top too, and where several
decks end at one node (a road bridge and the sidewalks' bridges drawn beside it, 0.7 m higher) the
end's top is the lowest of theirs: the ends are keyed by their node, and the last deck's top was
kept. By Filattiera the secondary bridge 85960339 ends (−15050, 14586) beside two footway bridges at
123.0 m over its 122.3 m; a wall of theirs 5.8 m from the road's line stood at 120.5 m, 1.85 m under
the verge walker at 122.35 m within `ONE_LEVEL`, and shut the end; it stands at 119.9 m now.

## Roads

A road passing under a deck, its surface as the game reads it 2 m or more under the deck's top
wherever it comes within the walls, keeps a corridor through the low space, 0.25 m past where its
bodies go, where its ground stands 2 m or more under the top, walled along its sides; its
carriageway and 0.25 m more (`hold`, w/2 + `CORRIDOR`) stay in the corridor whatever the ground, and
past that a bank stays in the low space (issue #19: the walls stood up to 0.9 m inside the tracks
137475085 and 754019191 and the SP20 275161288 beside the A15's approaches at Aulla). Any other road
opens a wall across its carriageway where its surface, as far along it either way as half the
truck's length (3.8 m, `LONGEST`), comes within 2 m of the wall's level, read on its line, where a
car's middle stands, and where a body at the wall stands, over the ground there (a bank beside it
rising over its profile; read on its line alone, the residential road 45482721 by Ortonovo at the
start of the bridge 928481024 stood 108.36 m at the wall by its deck's end and left 1.1 m of its
carriageway walled, 1.96 m over the wall's 106.4 m; read at the wall alone a lane of Sarzana's at
(−18903, −3424) was walled, which a car's middle meets): a road carrying on from a deck's end,
leaving it at an angle (the path 1240691428 off the end of 140780504 by Equi Terme), or passing
through. No wall stands on a road on its level.

## The verges at a deck's end

Pedestrians walk a road's verges (`walkSide`), off its carriageway, and onto a deck's at its end,
where their ground comes within `ON_DECK` of it. A verge a few tenths of a metre to a metre under
the end's top lies in the low space, so the walk walls round the end stopped them there (18 of
Lunigiana's deck ends, 7 of Cesena's, 2 of the L's). A road meeting a deck's end (a vertex of its at
the end) opens the walk walls round it as far as its walkers go (`footReach` + `PERSON_RADIUS`),
behind the end and up to `ONTO` (2 m) past it, where the ground stands within 2 m (`ONE_LEVEL`) of
the end's top. It follows the road's line out to the walls, whatever its segments' lengths: followed
over one, 0.5 m long on the service road 1149354825, the walls of the deck 1149354823 beside
1149354824 shut its verge 5 m before the end (issue #246). Beside the decks the walls open
`PERSON_RADIUS` (0.35 m) farther past the end, clear of a walker's body: cut at `ONTO`, a wall's end
stood in the way of the walker 1.9 m past the end of 262912001, whose road 814776139 turns 78° onto
it. Under a deck they open to `ONTO` alone: opened as far there, they let a walker with headroom
under 849844664 up onto its end, where the under-decks check, which leaves out a deck's last 4 m,
does not look. So they do where the ground drops 2 m or more within a body's radius of the wall:
opened there, they let a walker from beside 427139263 up the 3.7 m side of the service road's
carriageway at its end. Farther under the deck the walls stay: opening as far as the walkers' reach
round the end let a walker up onto bridge 798008343 5.1 m from its end. A wall at the edge of a cut
in the verge, where the ground drops 2 m or more within a body's radius, stays wherever it stands
(`atCut`, issue #245), if none of the verge's ground that near lies within 2 m of its level: nobody
on the verge meets it, and it stops whoever stands in the cut. A verge that dips 2 m or more under
the end on its way (a ditch: 6.7 m under 102308011's), lifts its walkers 1 m or more onto the road
in one step ([The steps round a deck's end](#the-steps-round-a-decks-end)), or runs beside the deck
more than 2 m past its end (a road turning back along it, as 145347889 by 1362959048), still meets
the walls, as anyone under or beside a deck does.

## The steps round a deck's end

**The steps round a deck's end** (`end-steps.ts`, issue #300): a road at grade never dips under the
terrain but may float metres over it, as the build lays no embankment under it, so the road carrying
on from a deck's end can stand that far over the ground beside it and under the deck. Past its edge
its surface is the only ground, so someone walking out from under the deck, with headroom and so
with no low space to stop them, was lifted onto the road, or onto the deck, in one step: 5 m under
the end of the residential bridge 843689153. A walk wall stands along each edge a surface has there,
up to 6 m (`ROUND`) past the deck's walk walls (`walkSide`) from the end's point on the deck's line,
and nowhere farther off (a road's sides and round its vertices, and where it stops under the deck,
`underCut`), wherever the ground at the terrain's level steps 0.8 m or more across it, read up to
0.15 m either side (`STEP`: under the metre the check measures, as a walker crosses an edge at a
slant; `ACROSS`: where the edges of two roads on two levels cross, their surfaces blend into a ramp
with a flat foot along each, and read 0.1 m off, the 5 m one at the SS1's fork by Sarzana, 86257908,
was no step). Its level is the ground's at its foot, or 2.5 m under the ground over the step where
that is lower, so whoever stands at its foot meets it and nobody on the road does. It stands 0.07 m
in from the edge (`INSIDE`), as far as rounding its ends to 0.1 m may move them: a few centimetres
outside it, it pushed whoever stepped down off the path past the end of 314323375 back up onto it.
An edge that steps at one point alone, such as the tip of a path's round end past its deck
(1311443757), has a wall half the reading's 0.25 m either side. The build first walks each road
meeting the end onto the deck, on its centreline and both verges, from 6 m back to 6 m on
(`waysOnto`): where that walk reaches the deck's top with no step of 1 m or more (`LIFT`), nor one a
pace off it any way (who crosses an edge at a slant takes more of a step than who walks square to
it), no wall stands within a body of it. A verge that takes such a step is walled, though its own
walkers came onto the deck by it: on the inside of a bend onto the deck it ran 1.1–1.7 m under the
road, and whoever came out from under the deck was lifted there too, so the user chose the wall over
the verge (issue #300), at 262912001 too, whose verge issue #246 had opened. The road and its other
verge still lead on. Nor does one stand on a road at the step's foot, on its level, but where the
ground over the step covers it 0.7 m or more off its middle (`MIDDLE`), as whoever walks in under
that ground is lifted onto it: the motorway 520616095 reaches 5 m in under the end of the service
bridge 100468174 (`map.map-test.ts` lets a wall there only with the ground stepping up behind it).
And never in a tunnel, whose hill covers all of it, out to its bore's walls. Opened wherever a verge
stood within 2 m of the end instead, the walls let walkers from under the decks up onto them.

The walls under the decks are worked out on the game's ground, as a deck's ends meet it: on the
build's own ground copy they stood a few centimetres off, the most 2.41 m at the north end of
140780504 by Equi Terme, where its deck within `ON_DECK` of the terrain is the ground at grade.
