# Profiles: grade limits and the grid

## The ground's climb and the passes

- Every road but the motorways and trunk roads follows the ground's climb (`climbs` in
  `ROAD_PASSES`, `climbOf` in `profile-fit.ts`, [ADR
  0014](../adr/0014-roads-follow-the-grounds-climb.md)): each segment's grade limit rises to 1.5 times
  the grade of the smoothed ground between the points 40 m either side of it, where that is steeper
  than the class's grade, up to the same 1.5× the class limit the fit relaxes to. A hillside climbs
  over the whole 80 m, so the road lies on it; a step in the survey shorter than that (the gap an
  unmapped bridge's deck leaves in the LiDAR, a wall its line crosses) climbs only its height over
  the 80 m, and the road bridges a low one at its class's grade (up to about 5 m on a main road, 8 m
  on a lane, 10 m on a track; a taller one up to the relaxed grade). Within 40 m of a chain's end
  the window is cut there, so the road follows the climb of the ground beside its end, and a low
  step there reads steeper and may be climbed up to the relaxed grade: shifted inward to keep its
  80 m, the window read a lane's climb up a bank from its junction over the flatter ground past the
  bank's top, and held the lane under the bank. Held to its class's grade until it strayed 4 m, a road climbing a steeper hillside ran in
  a cutting up it and on a bank down it. The steepest each class may climb is what it was, though
  more of its length climbs near that. Without the ceiling the road followed the survey's ground
  wherever it climbed, and where an OSM line leaves its road's bench (the inside of a hairpin) or
  crosses a cliff, it climbed past what the traffic climbs (ADR 0014 holds the measures).

| Pass (in order, `RAIL_PASS` and `ROAD_PASSES` in `profiles.ts`) | Grade limit | Smoothing half-window | Rank |
|---|---|---|---|
| rail | 2.5% | 100 m | 2 |
| motorway, trunk | 6% | 100 m | 0 |
| primary, secondary, tertiary (the SR445 is primary) | 10%, up to 15% on a steeper hillside | 20 m | 1 |
| unclassified, residential | 15%, up to 22.5% on a steeper hillside | 20 m | 3 |
| service, track | 20%, up to 30% on a steeper hillside | 20 m | 4 |
| tracks only the CTR has (written after every road) | the nearest running track's level | – | 5 |
| paths and steps: their bridges and tunnels, and the paths and steps at grade that lead onto them (`PATH_PASS`, after every road) | 20% (30% relaxed) | none | 6 |

- Motorways and trunk roads take the rail's long smoothing and a gentle grade, and their rank keeps
  their cells against every road and the rail. The A15's two carriageways keep within the
  motorway's 6% over any 100 m, plus the 0.1 m rounding (`carriageways.map-test.ts`, on every
  region). Primary and secondary roads share tertiary's pass
  and rank, so the SR445 keeps the profile it had as a tertiary road.

## Writing profiles into the grid

- Each profile is written into the grid (recorded as a claim, then written in each tile's window in
  the order of the passes, as [Pipeline](pipeline.md) says): the core (max(w/2 + 0.3 + 2, 3) m, half a
  4 m cell past the carriageway's edge, `coreHalf` in `grid-claims.ts`) takes the road elevation,
  and the next 8 m blend back to the terrain. Each piece is cored at its own width: a claim holds a
  core half-width per segment, and `flatten` (`terrain.ts`) writes each node by the core of its
  nearest segment. `Spec.w` in `profiles.ts` is one width for every piece (the rail's and the CTR
  tracks' 4 m) or each piece's own (a road's `w`). Cored at its widest piece's width, as before
  #18's review, a chain widened its core all along wherever a wider piece joined it: Fosdinovo's
  8.4 m 519669896, joined at (−4469, −4510) onto the chain of the Strada comunale per Campo Cecina,
  grew its core as far east as x −592, moving lucido's nodes 4–16 m off a road whose line and z
  were unchanged, and the 5.6 m SP59 di Vinca (303224617), cored as its chain's 12 m road, cut the
  bank above it at (52, −292) far under the LiDAR, under five houses. Where every piece of a chain
  has one width, its claim's box and writes are as before. A core that stopped at w/2 + 0.5 left
  the outer node of most cells the carriageway's edge crossed on the hillside, so the drawn road
  leaned across with it, enough to roll an Ape over. The wider core still leaves it wherever the
  edge crosses a cell past the core, at junctions, bends and road ends as on banks, so once the grid
  is built the terrain is brought under the carriageways ([Profiles: terrain under carriageways and decks](profiles-ground.md),
  issue #211). At junctions the lower rank keeps the cell, so the main roads (motorway to
  tertiary) beat the rail and the rail beats the rest. But an approach's core past its deck's end,
  in its own chain or where a deck of another chain ends, yields to any other core whatever the
  ranks; behind the end the approach keeps its core (issue #19): the A15's approaches, rank 0,
  held the track 137475085 under the Parma carriageway 491154909 up at the deck's level.
  And a way that sinks beside another takes the nodes its core reaches from the other's shoulder,
  the part of its core past its carriageway's edge, whatever the ranks, where the other stands more
  than `ONE_LEVEL` over it there (`Claim.sinks`, `Claim.half` and `flatten`'s `shoulder`, issue
  #245): a road at grade out from a tunnel's mouth, as far as it climbs a bore's cover (5.5 m) at
  its pass's steepest (`sinking` in `grid-claims.ts`; behind the mouth only the corners of the cells
  its carriageway runs in ahead of it, as its mouth's claim does), and a path or steps at grade
  under a deck (`path-approaches.ts`). The nodes in the other's own carriageway stay its, as do
  those in the carriageway of a third way on the other's level. The yard's tracks by Vezzano held
  the road 1352409569's approach to its mouth at the rail's level by their cores, so a driver read
  a car past the mouth off its level, and the A15 held the steps 374756566's cell under its deck
  ([Profiles: paths and steps](profiles-paths.md#approaches-to-decks-and-bores)).
- The tracks only the CTR has take, point by point, the elevation of the nearest running track
  (the old yards lie level with the line; Equi's sidings are 17 m from it), set right after the
  rail pass so a road crossing one is pinned to it there. They are written last (rank 5), into
  cells no road took.
- Grid nodes inside the wider streams (w ≥ 4 m) are protected (`wetOf` in `build-grid.ts`) but where at-grade track shares a
  `culvert:` vertex with the stream (the culvert a crossing at grade gets, `keepSpans`): within the rail bed's half width and a
  cell's diagonal (7.66 m) of it the bed is the track's, which holds the ground across (the Pontremolese's two tracks, 3 m
  apart, cross the Fosso della Righetta, a named stream sized 4 m, on a 4 m embankment with the stream's bed 7 m under the rail
  head: the track hung over a notch 7.4 m deep at (−20164, 24432), and water stood on the bed at 0.6
  m³/s per km²): no road writes them; so are a
  narrower stream's (within w/2 + 1 m of its line) under a road bridge's deck (its carriageway and
  1 m either side, between the deck's ends), where no road stands on the ground: an approach road's
  core reaches its full width past its end, and under the SP41's 12 m bridge at Pognana it filled a
  2 m stream's bed to the deck, where its spate then stood. At grade the stream runs in the road's
  culvert, and under the rail its channel dips under the bed ([Water under decks](water-under-decks.md)), so neither is protected. Bridges and tunnels write nothing;
  the ground under the decks is lowered once the grid is built
  ([Profiles: terrain under carriageways and decks](profiles-ground.md)).
  A wide stream's protected band yields on the apron past each end of a deck that spans it (`bankOf`
  and `spans` in `build-grid.ts`, for every bridge alike). A deck spans a stream when its line
  crosses the line of a band (sampled every 2 m). The apron runs from the deck's end out one cell
  (4 m), and abeam of the deck's line it reaches half the deck's width + 1 m + half a cell.
  Its nodes are not wet, so the approach's holds and cores write the deck's level there. A deck
  shorter than its stream's band stands on land at its ends: the Torrente Gordana's 7 m, 4.5 m either
  side of its line, passes under the track bridge 291684961 by Zeri, 8.5 m, one end 2 m off the
  line. Without the apron the nodes past that end kept the channel's 592.5 m, 4.6 m under the deck's
  end at 597.1 m, and a car's left wheels rolled down the bank. The channel beside the apron and
  everything under the deck keep their bed. A disc round the end dammed Fosso del Bastardo's channel
  3.3 m high at (1644, 3168), which walled off bridge 689547596's end, so the apron is a cell
  deep and no more.
