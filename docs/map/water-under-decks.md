# Water under decks

Modules: `water.ts`.

## Clearance under a deck

Bridges keep 2.5 m of clearance over the water (`BRIDGE_CLEAR`) and piers 1 m (`PIER_DECK`), as a
pier's deck stands that high over the water's level (`pierDeck`; capped 2.5 m under it, a river
under a pontoon fell 1.5 m under its own level there and on downstream): the surface is capped
there, settled again downstream, and re-carved outside road cores. A water ending under a deck keeps
the clearance there too, as one crossing it does (`crossedBy`, by `endsUnder` in `geometry.ts`): its
first or last
vertex within the deck's half-width and its own bed's reach of the deck's centreline, between the
deck's ends (issue #20). Where the build drops the culvert OSM maps on under a bridge ([Features: water widths](features-water-widths.md#water)), the ditch either side ends there without crossing the deck: the ditch
864556128 by Piano di Vezzano started 2.7 m off the centreline of Via Pratolino's bridge (878660856,
a service road), 0.65 m under its deck, and a spate stood on the deck's verge. Capped, such ends and
the water after them lower the terrain along their channels outside the river polygons. The deck's
clearance wins over a junction: a way ponded up to the water it joins and capped under a footbridge
near its mouth ends under that water's level, as the water after a cap falls on from it
(`capUnderDecks`): the stream 791364133 at Aulla ends under the Magra's level. A bridge stands its
2.5 m over the water a walker on it could reach in a spate, which a deck over backwater that ponding
held up would not.

## Culverts and perched water

At-grade road crossings imply a culvert, where the water dips 0.3 m below the
road (the two fords over the Aulella, at and below Codiponte, are such crossings). Water left
perched more than 1 m above the terrain (streams that end at a road cut) drops to the terrain,
except inside a wider channel it flows into or in a lake's water, whose carved beds lie under it,
and there only while it still runs downhill (a stream dropped into a river's carved bed never steps
back up): the Canale Doglio through the 18 m² lake at (2934, −2611). Within the reach (`reachOf`:
its gravel bed's half-width, or its own where wider) of a water no narrower than it that it flows
into, a river it joins or the way it continues into, any sample the drop takes drops no lower than
the level it meets that water at, as in a lake's (issue #20). Dropped to its own top there, a stream
stood under that water where they meet. Once the Vara took the Magra's 25 m class, its carve reached
the ditch 819040162 at Fornola on its bank, 14 m off the Vara's line; dropped there, the ditch's
samples in the Vara's channel no longer ran downhill and fell on to their own top on its floor, 12.5
m, half their depths' difference (0.75 m) under the Vara's 13.3 m. A way dropped into a hollow
before the way it continues into had its last samples, within 1 m of their own top, pulled down to
the dropped surface: 789354818, by (−18769, 7946), met the way after it (789354814, of its size) 0.7
m under its start (288.14 m, 288.88 there). The level is read where they meet: read at the nearest
point of any wider water, it held a stream up beside the steeper sibling it runs down with
(788514911 by 788514912), 1.6 m over the way both continue into. It holds in the reach, not in the
channel (w/2 + 1 m) alone: held there alone, the stream 797866067, dropped to its own top on the
Aulella's bank between its channel, 7 m off its line, and its reach, 13 m off, under the Aulella's
level, still ended 0.5 m under it. Every water drops before the pieces flowing into it read its
level (`downstreamFirst`): dropped after them (the widest first, ties by index, which takes a ditch
before the way of its size it continues into), a way held the ways before it at its level before its
own drop, more than 1 m over their top. A narrower water's level is no such floor: where a 4 m
stream flows into a 2 m way, the way keeps its level in the stream's wider channel, over the bed the
stream's carve lowers there, and the 4 m streams 501653280 and 797865829, held at it, stood 1.0 and
1.4 m over their own top. Only the water's lines move. So an end still meets the water it joins
under its level where a deck caps it, where it drops under that level before the water's reach
because the ground there lies under it, or where it is a wider stream that flows into a narrower
way. Nor does the narrower way drop there, as in a channel it does not flow into: dropped, 501653277
left 501653280's 2 m sibling 501653278, which ends with it, 1.0 m over it instead. A lake's water
stands within 1 m of its level; higher, a surface inside its outline is the stream's on the bank,
and drops no lower than the level, where it meets the lake's. The Canale della Fola runs into a pond
570 m from Arlia at its ground, 1.7 m over the level the pond's outlet caps it at (its lowest edge
node, down the outlet's cascade), and its last sample there, over the cascade carved 4 m under it,
stood 3.4 m over the ground; it now meets the pond at its level. Two streams into ponds by Agnolo
drop to their levels: 791367422 up to 1.4 m on the bank its pond's outline reaches up, and the Rio
di Antigo to a level 0.4 m under its own surface leaving the pond, where it steps back up. A sample
after a dropped one stands no higher than the dropped surface while its own carved ground lies under
it, except in a lake's water; where the ground rises past the dropped surface the stream keeps its
own (way 791364133, past a path at grade). The Arcinasso stepped back up 1.0 m at (−8592, 4954) and
way 1430400928 0.1 m into the Magra's gravel before the rule (issue #19, for every part). A perched
sample after a dropped one dropped to its own top, wherever that stood: a stream falling into the
Magra's polygon by Caprigliola (way 789354420) dropped its samples each to their own over the bed
the polygon's carve left rising under them, and stepped 0.1 m back up (32.5 m after 32.4 at
(−16584.6, 2908.5)); held at the dropped surface too (issue #20).

## Stream ends at the track

A stream's dead end where its
dropped culvert begins under at-grade track is cut back along its line (`clearOfTrack`), to stop
w/2 + a margin off the track: 1 m plus a cell's 5.66 m diagonal for a stream 4 m wide or more, else
2 m. A stub within reach all along is dropped, and the line it joined is cut back in its turn
(`clearOfTrack` runs again until none is dropped): OSM ends the Canale del Pratello at Filattiera
with a 0.6 m way (1263508741) 4.5 m off the Pontremolese's switch at (−16202, 19231), joined to the
stream (1263508739), which was kept, its joint no dead end: the carved bed stood 1.2 m under the
rail head. The stream now stops 4.0 m back (`streamEnds`). The build lists the cuts as `streamEnds`
and throws on one past twice that reach. Uncut, the line hung 4.54 m over the Canale Manarola's bed
at (−14178, 11509), and the Canale del Piccardo stood on the rail bed at (−13423, 9190) in a spate.
A stream under a bridge's end is no culvert under its approach (`bedOf`). The grid is then rounded
to 0.1 m and stored as integer decimetres. The capping and settling read no terrain and run before
the grid is built (`capUnderDecks`); the re-carve runs in each tile's window, which then reads the
terrain under the water samples of its own cells before rounding; the culverts and the perched drop
run on those readings once every tile is built (`dropPerched`).
