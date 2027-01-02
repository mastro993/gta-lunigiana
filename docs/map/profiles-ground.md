# Profiles: terrain under carriageways and decks

## Terrain under the carriageways

- **Terrain under the carriageways** (`carriageway-lid.ts`, issue #211): an at-grade road never
  dips under the terrain (`roadZ` in `ground-model.ts`), and the mesh spans each 4 m cell from its
  four nodes (`terrainZ`), so one corner standing over the road lifts the road's edge with it. The
  claims' cores ([Profiles: grade limits and the grid](profiles-grades.md#writing-profiles-into-the-grid)) left the corner of a cell the carriageway's edge crossed out in the blend
  wherever the road cut across a slope, and at junctions, bends and road ends: three in four of
  Lunigiana's at-grade roads had terrain more than 0.1 m over their carriageway, Via
  Canossa 1.07 m at (−15615, 14412) and the SR445's bend 1.86 m at (−414, 3862), and a tractor with
  its outer wheels there overturned at 4 m/s as at 8. Once every tile is written, before the decks'
  pass, each at-grade road but the paths and steps is laid on the mesh as it ships (its line and
  levels, `lineOut`) and as the game reads a road (`groundZ`): w/2 either side of each segment at
  the segment's level, and a disc w/2 round each vertex at the vertex's level, its outer wedge at a
  bend and its half past an end (a polygon round the arc; `carriagewayPieces`). The game's road
  surface reaches a pad 0.3 m past w/2 (`ROAD_PAD`), which the pass leaves to the terrain as it
  leaves the shoulder past it. Each is clipped against each triangle of the mesh with a corner over
  the road, and the mesh and the road's level are both linear over a piece, so its corners bound it: the
  triangle's corners that stand over the road come down by the least common share of their excess
  that brings the whole piece under it, rounded to the decimetre the nodes ship in. So the terrain
  stands at most 0.05 m over any carriageway but where the ground is held (below), and
  only the corners the mesh needs move, only down
  and no further than it needs: beside a steep road a corner comes down to the road's level beside
  it, never to the level a cell further down. A node of the rail bed's track cells stays at its
  floor (`bedLimits`, a run-out's beyond the play area too), the triangle's other corners coming
  down further; a lake's edge stays at the lake's level, so the shore still holds the water drawn
  over its cells (`lakeEdges`); the nodes within 6 m of a level crossing stay as the crossing's
  road leaves them (`BED_CLEAR`), where a road beside it on a lower level would have brought them
  under the panel; the nodes within 12 m of a joint, where an at-grade road goes on as a bridge or
  a tunnel (`JOINT_REACH`), stay as the deck's end run, the cells held behind a mouth and the
  approaches' claims shape them, which a walker's way onto a deck, a truck's lane past a deck's end
  walls and the roads laid round a mouth read; and the notch's nodes stay. The
  roads are taken one after another on the grid as lowered, so where carriageways overlap (a
  hairpin's arms, a junction, a road passing under a bridge's end) the lowest wins: the terrain
  comes down to the lower road, by up to some 14 m where it stood over it as a spike. The game
  blends overlapping at-grade surfaces by how deep inside each a point is (`groundZ`), and the
  terrain held the lower one up to the upper one's level there before, so the upper road's edge now
  dips toward the lower one: about twice as many points on such edges stand more than 1 m under
  their road, and about a third fewer on the lower roads stand more than 1 m over theirs. A road
  now keeps the level of a road it crosses from a junction across that road's carriageway (its
  junction overlap, [Profiles: chains, junctions and decks](profiles-chains.md#junction-levels)), so the two profiles agree there; where one forks off the other at a
  shallow angle, or its overlap let go, they still do not (a known limit). The pass
  lowers whatever stands there, a narrow stream's rock or a river's gravel bar, and what stands on
  the ground follows it: a building's floor (capped at a node the paths' approaches moved,
  `floors`), the walls' slopes, the lanes and the water samples (the perched check,
  [Water under decks](water-under-decks.md)). The decks' pass then reads where a deck stands clear
  of the ground as lowered, so beside a few decks it lowers the ground less than before, by up to
  some 0.3 m. Its costs on Lunigiana, against
  the cores alone: three and a half times as many nodes within 1.5 m past a carriageway's edge stand
  more than 0.25 m under the road beside them (one in 28 of them), where a wheel off the edge drops;
  the rock triangles within 16 m of a road grow by a twentieth; a little less of the narrow streams
  lies buried, the pass clearing more of them than it buries; one building floor in 18 comes down,
  one in some 2000 by more than 1 m (at most some 5 m, a tall block in a town), and none goes up. A
  core a whole cell wider still left most roads of the L test region over 0.1 m at their junctions
  and bends, and cut banks on both sides of every road steep enough to paint as rock, and a bank
  steeper than bare rock (50°) echoes; it buried more of the narrow streams (under 4 m wide, which
  roads may write over), and houses on a bank above a road lost base. A lid in the claims
  themselves, each node of a cell the carriageway runs in held under the segment's level carried
  along its line, lowered every such node whole where one triangle needed only part of it: it sank
  nearly twice as many nodes past the edge under the road as this pass, and the tractor overturned
  more often ([ADR 0012](../adr/0012-terrain-under-the-carriageways.md)).
  `carriageway-terrain.map-test.ts` checks every
  at-grade road of every region ([Checks: decks and tunnels](checks-decks-tunnels.md)).
## Ground under the decks

- **Ground under the decks** (`deck-ground.ts`, issue #92): the bare-earth model has no decks, and
  nothing else writes the ground under one, so it reached into most of them more than 4 m from an
  end. On the SP59's bridge by Vinca (310573976, at (1003, −1884))
  the hillside stood 0.93 m over the road 9 m from its end, covering it and its parapet, and on Via
  delle Cave's (140780480, at (−368, 391)) 0.21 m over it. Once every tile is written, each road and
  rail deck's slab as drawn (`DECK_SLAB` in `kinds.ts`: 0.9 m deep under the deck's top, 0.4 m past
  the carriageway or the rail deck's 3.2 m of ballast either side, `src/render/lines.ts`) is read
  every 0.5 m along it, each cross-section across the slab every 0.5 m on the mesh the game draws
  (the ground model's `terrainZ` over the grid as it is lowered, `src/tools/build-ground.ts`).
  Walking in from each outer end, the deck's end run lasts until its slab first stands clear of the
  ground all across, and `END_RUN` (4 m, the issue's "more than a few metres") at most: there it
  meets the ground, which only stays at most 0.05 m (the rail bed's `BED`) over its profile, under
  every road's surface (`ROAD_LIFT`, 0.06 m or more). Between its end runs, the ground stays under
  the slab. A deck's pieces join where they share a vertex with tops within `ON_DECK` (`jointsOf`)
  and the other runs on past it, through it or leaving it the other way: OSM splits a viaduct into
  ways mid-span, and a joint is no end.
  Two decks leaving one vertex the same way stand side by side, a switch or a fork at their end with
  the line at grade behind it, an outer end of each: Santo Stefano di Magra's yard tracks over the
  road tunnel 99395994 leave their switches each on its own deck, and read as joined there they kept
  no end run, so the ground at the switch at (−17647.4, −2269.4) fell 1.4 m under the loop 377677815
  leaving it at grade, 1.07 m under its track (`rail.map-test.ts`). It holds the ground on Cesena
  too, where the footways' decks leave the Ponte del Risorgimento's end beside it (−570, 48) and
  where Via Ugo La Malfa's and Via Corradino Fabbri's decks part (1860, 148). Past 4 m the pass
  lowers the ground under every deck, an OSM bridge drawn over a bank too (Cesena's primary
  70194399). The pass is exact: the mesh and the deck's planes are linear on each triangle, so on
  each one the slab reaches over it holds the corners of the slab's part of the triangle under the
  plane, lowering the triangle's corner that weighs most there first, just enough and at most 0.9 m
  under the plane, floored to a whole decimetre, as the file ships the nodes, so the walls and
  parapets are traced on the shipped terrain. A deck with a cross-section between its end runs left
  in its slab (the lowered ground cleared some in an end run) is laid again over the new stretch,
  until it lies still. A road's or the rail's core holds its nodes only behind a deck's ends (its
  approach): abeam of a deck, between the lines across its ends, a core is an approach's reaching
  past its end, beside or under it. Abeam of a deck is between the lines across one of its segments'
  ends, or outside a bend, past one segment's end and before the next one's start (`abeamOf`, issue
  #20): abeam of neither of the two segments about the 14° bend of the tertiary bridge 23277539 at
  (−15613.6, −6220.8), a node 6.5 m off it counted as behind the deck's end, where the SP331's core
  beside the deck held it 1.7 m over the deck, and the ground stood 0.87 m under its top, in its
  slab. What stands on the lowered ground follows it: a road's vertex at grade where it meets a
  deck's end, a building's floor, a stream's floor under a deck, a wall lamp, a platform's end and a
  parked spot. A first cut, capping every corner of each cell the slab reaches over as the rail bed
  does, cut hillsides metres deep off decks whose slab only grazed their cell; digging as deep as it
  took made pits in streams' beds by abutments. `deck-ground.map-test.ts` checks every deck of
  Lunigiana, Cesena and the L ([Checks: decks and tunnels](checks-decks-tunnels.md)).
## Piers

- Every bridge and tunnel is profiled, the paths' and steps' last ([Profiles: paths and steps](profiles-paths.md)), but a pier, which the
  path pass leaves out: its deck is set vertex by vertex, at its water's level and 1 m
  (`pierDeck`, [The sea and the shore](features-areas-coast.md#the-sea-and-the-shore)); the ground under it is lowered as under any
  deck.
