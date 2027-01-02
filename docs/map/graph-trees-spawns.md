# Road graph, trees and spawns

## Road graph

Modules: `graph.ts`.

Nodes come from shared vertex ids (OSM's nodes, the conflation's `ctr:` and `culvert:` ones, and a
pier's cuts at the water's edge, `pier:`); points the outline cuts get their own, and edges are
split to at most 25 m. A road's own curve ([Bends are curves](features-roads.md#bends-are-curves)) has a vertex every
metre or two, which becomes a node only where the edge between OSM's two vertices would else run
more than 0.5 m off it (`CHORD`): a driver sees no farther than the edge after its own
([Steering](../gameplay/traffic.md#steering)), so an edge for each of them would leave it nothing to
aim at. Every vertex of OSM's stays a node, as the houses give way to OSM's straights too. Where a road leaves the play area, its end is pulled back 8 m, past the exit
cap, or to the vertex it would stop within 0.15 m of (a cell's diagonal: a node there would round to
the vertex's own, and an edge of no length would join them; Bagnone's path 542096989 stopped within
0.15 m of its last vertex). `traffic` is the largest connected component of the `motorway` to
`service` edges (`isTraffic`: living streets and links included), minus private roads, edges a
drive wall stands within 1 m of along their chord (the check's bound: the junction of the tertiary
roads 159555354 and 596454748 at (−6728.8, −11508.5) lies 0.17 m inside the outline, whose 0.2 m
stub of the road leaving it has no exit cap, and a car on either touched the wall), dead-end
tunnel spurs, and dead-end tips with no room for a car to turn (a 2.3 m circle clear of trunks and
of the drive walls on the road's level, at its surface there: lanes that end between houses); tracks
are drivable by the player but get no AI traffic. `walk` is the largest connected component of every
edge except tunnels and motor roads (`isMotorRoad`: motorways, trunk roads and their slip roads,
where the Codice della Strada, art. 175, bans people on foot), so nobody walks the Secante. The
build keeps each vertex id's node (`ids`), so the level-crossing boxes name their nodes without
matching coordinates.

## Trees, spawns, districts

Modules: `trees.ts`, `spawns.ts`, `districts.ts` ([Districts](districts.md)).

### Trees

A tree stands where the canopy, the height of what grows over the terrain, is 3 m or more, and
nowhere else but an olive grove ([ADR 0004](../adr/0004-trees-from-canopy-height.md)): under 3 m it
is scrub, vines or crops. The canopy is the pinned one ([The trees'
canopy](sources-land-cover.md#the-trees-canopy)) where a source measured the pixel, else the flat
one: 12 m where the land cover draws a wood (`forest`, `conifer` or `mixed`: `WOODS`), 4 m where it
draws an olive grove, 0 elsewhere. "Draws" is the area filled last over the pixel (`fillRank`,
`FILL` in `raster.ts`), so an area drawn over a wood takes its trees and a wood drawn over a field
gives them. The flat canopy is the design value of ground no source covers, which neither map holds
today ([The trees' canopy](sources-land-cover.md#the-trees-canopy)): it keeps the woods' and the
groves' trees and none elsewhere, and holds no treetops. Where the canopy is pinned, trees stand
where the real ones do, in a field, a garden, a street and a hedgerow, and none stands in a wood's
clearing. Three kinds stand:
- the **lattice**: a jittered point in each 50 m² cell, a tree where the canopy at the point is 3
  m or more. In a drawn olive grove it takes only a canopy of 8 m or more, where the woods have taken
  the grove back, and the olives keep the rest;
- the **treetops**, for the crowns the lattice misses (a lone tree, a hedgerow's): a treetop is a
  pixel of the pinned canopy of 3 m or more (in a grove 8 m or more), where a tree may stand, that
  none of its eight neighbours tops (a tie goes to the pixel first in id order, south to north,
  then west to east, so an even canopy has none inside it). A treetop with no lattice tree within
  4 m is a candidate, since a lattice tree there already stands for the crown, and a candidate
  gets a tree at its pixel's centre where no higher candidate lies within 6 m (as high: the one
  first in id order). 6 m spans a 4 m cell's diagonal, so a cell holds one such tree at most;
- the **olives**: a tree every 7 m (204 a hectare: the groves round Gragnola hold 150–280 on the
  2023 orthophoto, the tended ones about 6 m apart, the old ones 7–8 m), each 2, 3 or 4 m into its
  cell (a quarter, a half and a quarter of them: up to 1 m off the whole metre by its middle), so
  the rows read as a grove's and not as a grid, only where the land cover draws the grove and the
  canopy is 1.5 m to under 8 m, an olive's crown ("8 m or more" is the woods': the canopy's
  half-metre steps hold 8.0–8.49 m alike).

Each tree is tested at its point rounded to the metre, the one the map stores, and may stand 1 m
inside the built terrain's box on the region's tiles (`tiles` in `region.ts`, those its parts'
rectangles meet), outside the play area too; off every building's pixels; clear (strictly nearer
than the radius is inside) of the roads (w/2 + 2 m), the buildings (2 m), the stream beds and the
rail, its loops and sidings included (6 m, its tunnels not); and not in a water area (river, lake
or sea), sand or a piste, whatever the land cover draws over it (a river polygon's gravel is still
its water), whose masks reach past their outlines on the 2 m pixels, so no tree stands at their
edges either (`trees.test.ts`). The pistes hold the
corridor cut under every lift (`lifts.ts`, the user's decision of 11 December 2026), whose pylons
the surface model reads as crowns. Fields, residential land, gravel and rock no longer keep trees
out: where the canopy stands there, so do they. Beyond the play area
the map holds no roads, water, rail or buildings, so the trees keep off the inputs' own, cut to
the box beyond the outline (`clipBeyond` in `play-area.ts`; the roads as wide as the surveys map
them, the buildings whose centre lies beyond it), and some part's OSM extract holds every listed
tile's ground in the box ([Sources: OSM and the surveys](sources-surveys.md#osm); `fetch-osm.test.ts` checks
the boxes the lock records), so the trees keep off OSM's roads there too. Before, trees grew on
the L test region's notch on roads, in streams and in houses of lucido's map, which holds those
whole (`l-region.map-test.ts` checks it). The hashed bank trees, a candidate every 9 m along the
streams the map holds at least 4 m wide, are gone on every map: the canopy shows a riverside row
where one stands, and the hash moved with the width of a piece the outline cut. No cap on the
trees' count, positions rounded to 1 m (at most one tree per spot). Placement uses a fixed hash,
not a random generator.

### Height and crown

**Height and crown** (issue #145): each tree is as tall as the canopy's highest within 2 m of its
point (the pixels whose centres lie within it, pinned or flat: 12 m in a wood where nothing is pinned, 4 m
in a grove), but never taller than 50 m (`TALLEST_TREE` in `src/sim/map/kinds.ts`): the pinned
canopy reads higher only on steep wooded slopes, where its surface model errs, and 50 m is as far
over the ground as the renderer's chunk boxes and sightline look. Its crown's radius is how far out the canopy round it stays at half that height
or over: along each of eight rays (the axes and the diagonals), sampled every metre, half a
metre short of the first sample under it (8 m where none is), the rays' mean, at most half the
way to its nearest tree, clamped to 1.5–8 m (`CROWN_RADII` in `src/sim/map/kinds.ts`). On the flat
canopy no ray falls, so a crown is half the way to the next tree, about 3.5 m on the lattice.
Both are kept to the decimetre, packed in the tree's third value as height × 128 + crown (its
size: `treeSize`, `heightOf` and `crownOf` in `kinds.ts`), where the random scale of 0.8–1.3 was.
The renderer draws each kind's shape stretched to them ([Tree models](../architecture/render-trees.md#tree-models)), and
`tree-checks.ts` checks every tree of every map against the canopy and its neighbours.

### A fixed lattice

It starts at the region's anchor (`anchor` in `region.ts`: Lunigiana's (−2900, −6100), the corner of
its first part, lucido; Cesena's (−2000, −2000)), set once and never taken from the bounds, and its
cells run on past it either way, so adding a part moves no lattice tree. The anchor also starts the
2 m pixels the scatter reads (the canopy, the land cover as it is drawn, the buildings), on even
metres, which are the pinned canopy's own, so any region's anchor reads the same pixels. A tree's id
is its cell's number, (gj + 8192) × 16384 + (gi + 8192) for the lattice cell gi east and gj north of
the anchor (below 2²⁸), and a treetop's is its 4 m cell's number past them, 2²⁸ + (cj + 16384) ×
32768 + (ci + 16384) (at most 2²⁸ + 2³⁰ − 1), in the range the bank trees held, and an olive's is
its 7 m cell's number past those, `OLIVE_TREES` (2²⁸ + 2³⁰) + (gj + 8192) × 16384 + (gi + 8192)
(below 2³¹: the tiles keep ids as int32), so a tree is an olive by its id alone (`siteAt`). The
cells run 57.9 km (lattice), 65.5 km (treetops) and 57.3 km (olives) from the anchor either way, and
the scatter throws past them. The ids order the whole map's trees (south to north, west to east,
then the treetops', then the olives), seed each tree's look (3 × id, a mirror's one more:
`src/render/trees.ts`), and never change as parts are added. A treetop's tree's seeds pass int32,
most olives' 2³², and `hash01` wraps them (ToInt32): no two seeds below 2³² meet, an olive's past it
wraps onto one 2 more than a multiple of 3, which no other tree's is, and only an olive's mirror's
past it wraps onto a wood's tree's, one 1 431 655 765 ids lower, over 38 km away.

### A tile at a time

The scatter (`trees.ts`) works each of the region's tiles alone. A tile places the trees 16 m round
itself as well, twice the widest crown, so a tree by its edge has its crown capped by a neighbour
past it, and reads the canopy, and rasterises the land cover and the buildings, over those and 13 m
round them (a rival candidate 6 m off, on to its lattice trees 4 m, a pixel for the 3 × 3, and the
metre a lattice point moves when rounded), on the anchor's pixels, the pixels one raster of the
whole map has there, so any cut of the ground into windows gives the same trees with the same ids
(`trees.test.ts` cuts a box into nine and into one). A tree belongs to the tile of its rounded
point, so two lattice points that round onto one spot, even from either side of a seam, meet in one
tile, where a bit a metre keeps the first (the lattice's, then the treetops', then the olives'). The
scatter gives a part of trees for each tile, in id order, as 32-bit integers with their sizes
([Pipeline](pipeline.md)); the cut merges by id the trees of every part that fall in a tile
(`mergeTrees` in `trees.ts`, one part in the build), and a reader joining the tiles back merges them
all. The scatter holds one tile's rasters at a time.

### Player spawn

The Via Cesare Battisti sidewalk nearest the Carabinieri station, with 1.3 m clear of walk and drive
walls. Cesena uses the connected road nearest its Via Roversano target on the east approach to Ponte
Vecchio; a test region without the Carabinieri uses the node nearest the origin (`startNear`). The
final rounded position must lie outside every building footprint and the water areas, and have a
walk-clear route to its street centreline, sampled at intervals no greater than 0.5 m. Wall distance
alone can accept a point deep inside a building, leaving the player trapped.

### Parked spots

On the right kerb of primary, secondary, tertiary, unclassified and residential roads (not bridges
or tunnels; never by a motor road, where art. 176, comma 5 bans stopping on the carriageways and
ramps), at least 12 m from junctions and 9 m from each other, with two or more buildings within 40
m, off every carriageway (tunnels included), clear of walls, its box's centre and corners out of the
lakes, the river polygons and the sea (whose shore walls open on the roads beside them) and off a
beach's sand, with the car's box at least 2.8 m from at-grade running track (the clearance rule,
which `moveOffTrack` meets first for the lanes) and 1.94 m from a loop or siding (a train's
half-width, 1.44 m, plus 0.5 m: a spot by OSM's Gragnola loop stood 1.4 m from it; measured from the
car's centre, the rule kept a spot at (−1645.2, 3301.1) whose side stood 2.02 m from Gragnola's
through track), and none within 20 m (in a straight line, so along any road too) of a level-crossing
node: the Codice della Strada (art. 158) bans stopping "in corrispondenza o in prossimità dei
passaggi a livello". The two nearest the Carabinieri station come first (the sim parks their cars
there: the station goes into the map as `spawns.police`, so the game never guesses it among the
police POIs); the rest are the candidates (every 3 m along a road) whose place's hash falls under
the map's share (`KERB_SHARE` in `spawns.ts`: 0.135 on Lunigiana, about one spot per 8 buildings;
Cesena's 0.0613, a town's streets offering more candidates a building), taken in hash order 9 m
apart, so a spot is kept or not by its own place and the candidates near it: each village gets its
share, and a part that grows the region keeps every other part's spots (before, a count of one per 8
buildings cut the whole map's candidates in hash order, and Fivizzano's buildings and roads
reshuffled it). Car parks within 150 m of Monzone station add up to 6 nose-in spots each. The sim
decides how many cars to park on them.
