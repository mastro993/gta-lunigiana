# A per-place table is worked out where it is read, or lies in the tiles; the graph stays whole

Every start downloads and decodes the whole global file, and each map part grew it: 5,849,399 B
gzipped on Lunigiana's 369 tiles, 8.0 MB in all before the first frame and a heap of 181–183 MB on
the phone profile, against the 5.0 MB and 150 MB issue #180 asks for. Sixty percent of the file is
per-place tables the game reads only near the player: the parked rests (1,708,868 B gzipped), the
farms' centres (640,109 B), the walk edges' residents (503,721 B), the lamps (457,408 B), the parked
spots (148,714 B) and the farms (21,420 B). We decided that a table is stored only where the game
cannot work its answer out where it reads it. An answer's **read reach** is how far from the player
the map it reads can lie; inside the **step reach** (600 m) the game works it out when asked, with
the code that baked it, and beyond it the build bakes it, into the tiles when its readers stand
near the player and into the global file when they do not.

- **Worked out when read, stored nowhere**: a parked car's rest (`settle` on its spot, when the car
  is parked), a walk edge's residents (`residentsAlong`, on first use, kept in a memo per edge) and
  a farm's centre (from its building, when its tile's farms are first read). The bake check already
  proves the game's code gives the stored values on every build (`assertBakesCurrent`), and on
  2026-12-11 the three matched to the bit at seven towns (924 edges, 947 rests, 5,383 centres). Slice 5 of #173 adds a fourth, a traffic edge's farm bit,
  the answer the tractors' spawn reads (`isFarmEdge`, on first use, kept in a memo per traffic edge;
  it reads the land cover within 100 m of the edge, inside the step reach, so no check against a
  stored value is needed). It was a baked bit per traffic edge in the issue's first plan, and this
  follows the decision above over it.
- **In the tiles**: the farms (each one's building and flags) and the lamps, each in the tile that
  holds its point with its index in the whole map's list, as the trees lie. `farmsNear` reads the
  tiles its cells reach and answers in the order the whole map's grid gave.
- **Whole, in the global file**: the parked spots' poses with a bit per model that stands level and
  the truck's bit (the Carabinieri's pick and `pristine` read them anywhere), the Carabinieri's two
  rests (their cars are placed at setup, 1.8 km from the start on Cesena), the POIs, the road
  graph with its lanes and the roads' attributes, and the bus stops as OSM gives their points
  (slice 6 of #168): which lane each serves and where along it is worked out where read, on the
  first bus's step, from the lanes the global file holds, as the issue's first plan baked it.

The graph stays whole because nothing needs it otherwise: routing looks one edge ahead and vehicles
past 500 m stand frozen, so a coarse routing graph would have no reader, while three scans at load
read every edge (the dead ends, the edges beside the track, the crossings' approaches), saved state
holds edge indices, and the hot path reads nodes and edges by index. Both budgets are reached
without tiling it.

So that a walker's choice of its next edge stays inside the step reach, people left more than 250 m
behind by a jump go at the end of that step (500 m before); in play they stand within about 160 m.

Measured on the built map and the production build (2026-12-11): the global file falls to
2,511,086 B and the four start tiles grow by 10,547 B, so about 4.67 MB before the first frame
(estimated from those two and the 8.0 MB measured today); the largest tile becomes 620,818 B. The
heap read 163 MB in the game with the tables kept only where the start tiles would hold them (three
runs, phone profile), about 161 MB for this design. The 150 MB needs two more cuts, each its own
decision and neither a format change: the lanes decoded as an index into their table of offsets
(1.5 MB in place of 12.2 MB), and one grid over every edge with the traffic, walk and pasture edges
as views of it (8.8 MB less; 200,000 queries answered as today's three grids, 38–47% slower each).

## Considered options

- **Every per-place table stored in the tiles**, the rests, the centres and the residents
  included: the start falls to about 4.43 MB. Rejected: Sarzana's tile −7_−3 reaches 708,643 B,
  past the 700,000 B a tile may weigh, before building types add to it; it ships 2.85 MB of answers
  the game can work out; `Parked` would carry a copy of its spot's pose; and each parkable lane
  class would grow the town tiles again.
- **The parked spots in the tiles too**: 148,714 B less at the start and about 2 MB of heap.
  Rejected for now: `pristine` reads a parked car's spot wherever the car stands, so `Parked` would
  hold the spot's pose (a saved-state change), and `spotsWithin` would need its order proven on a
  per-tile lattice. A reserve if the bytes' budget is cut.
- **The graph in the tiles, with a coarse graph whole** (the issue's first plan): the global file
  would fall to about 0.85 MB. Rejected: the dead ends, the beside-track edges and the crossings'
  approaches would each become a bake, every edge and node a lookup by id in a tile on the hot path,
  and every edge query's order reproved, for budgets already met. The nodes' coordinates do not
  shrink while whole: coded from a graph neighbour they gzip to 924,421 B against 968,890 B.
  Revisit when the map grows past issue #3's ten parts, when a budget drops below what this design
  reaches, or when a real phone shows the graph's decode holding the first frame.
- **The residents kept whole**, so no walker reads buildings far ahead and the people's bound stays
  at 500 m: 5.18 MB before the first frame. Rejected: over the budget.
- **The POIs the game does not read dropped from the game file** (6,458 of 7,666; 130,673 B
  gzipped): rejected for now, since 13 test files read the POIs, most to find their anchors among
  those. The other reserve: into the tiles, with the tests reading the whole map's.

## Consequences

- The next format version and its upgrader: the global file loses the rests, the residents, the
  farms, their centres and the lamps; a tile gains its farms and lamps. The parked spots' sections
  keep their bytes. Every map is rebuilt.
- The residents bake and the farms' centres go. The parked bake keeps the level bits and the
  truck's bit and gains the Carabinieri's pick and rests.
- A parked model stands on its own `settle`, so [ADR 0007](0007-lanes-per-lane-class.md)'s parked
  rests per lane class are not needed: the build keys the level bits by parkable class, and a new
  model needs no rest and no test of one. (Slice 3, #171: a model's own wheels can tilt it past the
  limit on a spot its class's model stands level on, so there a Panda parks in its place, and the
  parked-class checks bound how often.)
- The global file still grows with each part, by the graph, the roads' attributes, the spots and
  the POIs: about 6.8 KB a tile where it was 15.9 KB. Issue #180's second acceptance is reworded to
  that list.
- A change to the homes' rule changes the residents with no rebake; the farms' rural bit and the
  lamps still need one.
- After a jump of roughly 110–640 m the dice can differ from an earlier build's, since a walker
  250–500 m out no longer steps for the half second before `Populate` takes it.

## Amendments

- 2026-12-28: the 5.0 MB ceiling is gone, as the service worker keeps what a player has downloaded,
  and so is the phone profile ([Start-up budgets](../architecture/start-up-budgets.md)).
- 2027-01-02 (issue #491): the 150 MB limit on the heap is gone, the user's decision. This decision
  stands on the 0.9 s first frame, most of which is the global file's gunzip and decode. An option
  rejected here for its bytes or its heap alone (the residents kept whole) may be weighed again
  against it.

Issue: [#180](https://github.com/mastro993/gta-lunigiana/issues/180), under
[#176](https://github.com/mastro993/gta-lunigiana/issues/176).
