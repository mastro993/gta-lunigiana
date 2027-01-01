# Rendering: the static world

## Chunks

### The chunks and their meshes

The static world (`src/render/world.ts`) is cut into 128 m chunks (`src/render/chunks.ts`), and only
the chunks around the camera exist as meshes. Their squares count from the built terrain's
south-west corner less the 192 m apron (`ORIGIN` there), so a part that grows the box west or south
moves every square against the ground by the growth modulo 128 m (a part that moves the west edge
6,200 m moves every square 56 m west), and a lake or a building that lay in one chunk may lie across
two. A test that wants a chunk of some kind finds it by its cells, not by where its square falls
(`terrain.test.ts`; `water.test.ts` takes a lake across chunks from Lago Curadi, whose 864 cells
over 124 × 169 m lie in 4 chunks and are taller than a chunk's 128 m, so across chunks wherever the
corner lies, `rail.long-test.ts` a box a chunk's side past each seam), and the cover's colours count
from the region's anchor instead (below). A built chunk has a terrain mesh, a solid mesh (buildings,
roofs, bridges, the railway's ballast bed, platforms, canopies and name boards, the level crossings'
housings and cabinets, tunnel portals, the lamps' iron, poles and lantern bodies), a buried mesh
(the road tunnels' walls: the solid's material, casting no shadow, as the terrain over them casts
none), a decal mesh (roads, in their tunnels too, the track's sleepers and rails, crossing panels
and stop lines, the platforms' yellow lines), a water mesh (rivers and streams, laid on their beds:
the shader lifts them to the level the rivers run at, never under the sea's,
[water.md](../water/look.md); and a quad over each cell of the lakes, the sea and the river
polygons, `src/render/water.ts`, from the chunk's own cells), a glow mesh (lit window panes and
lantern glass) and one `InstancedMesh` per tree model it holds (each kind's 3–4 variants, each
deciduous one holding its bare tree inside its leafy crown, and the two snags:
`src/render/tree-models.ts`); the buried, water, glow
and tree meshes exist only where the chunk has some.

### Tree sites and seasons

A tree's site (`siteAt` in `src/render/tree-species.ts`) gives its kind and whether it is a snag: an
olive grove's tree by its id, a tree where Liguria maps its wood's forest type (`forestTypeAt`) by
that type's shares (`kindIn` in `src/render/forest-kinds.ts`), and any other by its land cover,
height and aspect at the forest inventory's shares (`speciesAt`, of chestnut, broadleaf, oak,
hop-hornbeam, robinia, alder, beech, conifer and pine: [Tree species are drawn at
shares](../map/limits-buildings-water-trees.md#tree-species-are-drawn-at-shares-not-mapped-tree-by-tree));
such a tree of a broadleaf or mixed wood, or out of the woods, within `RIPARIAN.reach` of the bank
of a stream 4 m wide or more, or of a river polygon, is a poplar or a willow at `RIPARIAN`'s share
whatever its species would be (drawn first; a conifer wood's trees stay), and a wood's tree a snag
at the share of the standing dead in the forest inventory (`SNAGS`), and its phase height (its
height, more on a north face) for the season, its ground's face (the north part of its square's
normal), and its site shapes (`src/render/tree-shape.ts`): a lean down a slope steeper than 30%, a
crown flatter and wider near the treeline or on a crest and leaning downwind there, and a wood's
living tree with open ground on half its round leaning out to it
([weather.md](../weather/leaves.md)). Each chunk's tree mesh carries every tree's phase in its
instance colour, which holds no colour (`treeValues`: its phase height in whole metres plus its face
as a share, its draw of days early or late, and its season code, its kind, a marcescent oak and
its exposure to a drought, plus its tint's share; a geometry of its own per chunk to
carry them as an attribute held about 900 bytes of heap per tree mesh more, and had to be freed
apart from the shared models); the tree shader and its shadow's read it against the day's fronts in
their uniforms, which the sky host writes each frame (`applySeason`, `src/render/sky/season.ts`):
out of leaf the leaves shrink away round the bare tree, an oak may hold its dead leaves, and the
crowns go fresh, in flower and autumn-coloured on their days, brown in a summer drought by their
exposure and, an evergreen's, bow under heavy snow; the snow on a crown takes its face
([weather.md](../weather/leaves.md)).

### The wind and the woodland floor

The tree shader alone, not its shadow, bends each
crown in the wind: every vertex by its model's `bend` weight (0 up to the crown's base, 1 at its
top, 0 all over a snag; the stem and an old tree's forks are broken at the base, so the trunk under
the crown stands), by its kind and leaves, in whole texels of its own along the camera's
right, its gust's phase running with the tree's place along the wind (`uDownwind`) and with the
front's phase (`uGustShift`), so a gust rolls across the woods at the wind's speed and the front
swings round the player as the wind turns, the sky host carrying it on (`rollGusts`, as it keeps
the clouds' drift with `driftClouds`; `VERTEX_SWAY` in `src/render/sky/surface.ts`). The terrain
carries one float a vertex for its floor (`litter`, written by `litterOf`): its cell's phase height
where the floor turns to leaf litter out of leaf, that height plus 10 000 where it turns to the
undergrowth's dark, less 10 000 where it stays and less 20 000 where it stays and is paved; the
floor turns while the chestnut there is out of leaf. Moving the clock rebuilds no chunk.

### Tree models

Each tree's
seed picks its variant, an age class (young 20%, grown 60%, old 20%) then one of that age's models,
and its variations: its turn, a lean of up to 4°, and a tint on a smooth range from the shaded
crowns' to the sunlit ones'. Its site's leans add to its seed's, the total held within 4°, and a
flattened crown stands up to 35% lower and 25% wider (`FLATTEN`), its tree's height kept.
A variant is built in a unit crown space (its crown's base at y 0, its
top at 1, reaching 1 from the trunk's axis, its middle up to 10% off it), and its matrix
(`placement` in `src/render/trees.ts`) scales it to the canopy's crown radius across and to its crown
height up: the variant's own proportions at that radius, held between 35% of the tree's height in a
wood (50% out of one) and 80% of it, the user's choice. The trunk runs from inside the crown down
to 1.2 m under the ground, so it takes the rest of the height, and its girth follows its crown's
width and its variant's age; no point of a tree stands over the canopy's height: its lean lowers it
by as much as its crown's shoulder could rise past its top. The shared model's trunk runs
4 crown heights under the crown's base (`DEPTH`: a flattest wood crown, 22.75% of its tree's
height, needs 3.4–3.8 for a tree 12 m or taller; a shorter one's stops short of the 1 m under its
base, never short of its base); each tree's matrix carries its own length, its z axis up
to 0.4% shorter than its x, and the tree's shader and its shadow's cut the model there
(`TRUNK_GLSL` in `src/render/sky/surface.ts`). Left whole, a tall tree's trunk ran up to 90 m into
the ground, and the see-through cut's hole under a hill showed it as a pole. A snag is its height tall and
its crown's radius wide. No tree's whole shape is stretched to its height, as #145's stopgap drew a
tall wood's narrow tree as a spindle. The models live on the GPU: each variant's model is
built when a chunk first draws it and shared by every chunk,
its arrays leave the heap once three has uploaded it, it keeps the
bounding sphere its instances' culling reads, and `restoreTreeModels` builds the arrays afresh for
a restored WebGL context to upload again (`webglcontextrestored`, in `src/main.ts`). A chunk's own
meshes drop their arrays once uploaded too, so a lost context drops every chunk in memory, and the
restore builds those the view shows again at once (`World.contextLost`, [Start-up](start-up.md)).

### The apron

A 192 m apron of extra chunks continues
the terrain, lines, trees and water areas beyond the map bounds, the built terrain's box (its edge
nodes' heights, the sea floor's below 0 m too, so the sea runs on over the apron at the edge's
depth: 10.0 m at x −9072 on the retired coast test region's south edge; past the apron the clear
colour, dark forest green, shows where the sea would go on, as the user chose on 2026-11-17); inside
it, past an inner edge of a play area of parts in an L, the notch's unlisted tiles draw the ground
and cover the nearest listed tiles extend into it, with no trees, and the lines stop at the outline
(only a road or a river ending on the bounds runs on across the apron, `throughApron`; the track
runs on past each line's terminals over its drawn run, wherever the terminal lies: [Track and
stations](render-rail.md#track-and-stations)).

### Terrain colours

Terrain cells take their colours from the land cover, read from the
tiles cell by cell (`coverIndexAt` in `src/sim/map/cover.ts`, painted by `COVER_LOOK` in
`src/render/cover-look.ts` in patches and stripes counted from the region's anchor, so a part that
grows the box repaints none of the ground built before it, `terrain.test.ts`, and an olive grove's
dry grass bare in a 2.5 m strip along each terrace's edge, every 3 m of rise (a cell whose middle
lies within half a strip of one, by its height and slope), so the strips follow the contours; a
beach's sand wet (`sandWet`) where a cell's middle lies under 0.2 m a.s.l., the user's choice
(2026-11-17), as the 2023 orthophoto shows the sand wet only in a band about 6 m wide along the
water: 546 of the retired coast test region's 16,581 sand cells (3.3 %), the band's inner edge a
median 2.4 m from the coastline (one cell, 4 m, from the nearest sea cell's centre;
`terrain-coast.map-test.ts`), where issue #13's 0.8 m wet 9,556 (57.6 %) and put it 30 m in (0.4 m
7.6 % and 2.9 m, 0.6 m 43.5 % and 24 m, measured on the cells' middles as the terrain shades them);
a broadleaf wood's floor in its leaf litter out of leaf): the map's areas, meadow where none covers
a cell, paving where open ground lies within 3 m of both a wall and a road's edge (house fronts,
sidewalks, alleys), and pebble beds along the wide streams outside the lakes, the river polygons and
the sea. A cover's byte in the tiles is its place in `COVERS` (`src/sim/map/raster.ts`; new kinds go
at the end), and the order the areas are filled in is its own (`FILL`: a river's gravel bars over
its water, a wood under every other area, a ski piste's cut over the woods and under every other
cover (grass, `COVER_LOOK` as grassland), an olive grove over a wood, grassland, farmland and
residential land, a beach's sand over the open ground and under rock and every cover after it, and
the sea last, so the shore drawn is OSM's coastline, led round the beaches: [Features: areas, the sea and the shore](../map/features-areas-coast.md#areas)).

### Ragged borders

Where two land covers meet, the terrain draws a ragged border, not the 4 m cells' straight edges
(`src/render/sky/border.ts`; `borderSide` there is the rule, `borderPaint` the same in the shader).

- **The rule.** A point of the ground is moved by noise locked to the world, less than 1 m along
  each axis (`STRAY`), and drawn as the cell it lands in. A point 1 m or more inside its cell so
  always shows its own cover. The noise has two octaves, 1.5 m and 0.4 m. Over 40 km of border on
  ten lines it strays 0.88 m at most, and runs straight (within 0.1 m) for over 2 m 12 times, 2.35 m
  at the longest. A finer or stronger second octave ended those runs, but frayed the border into
  crumbs (2027-01-01).
- **One side for everything.** The side found gives the ground's colour, its surface detail,
  whether it is paved (puddles, the mirror, Shine) and what the ground cover grows there
  ([Ground cover](render-ground-cover.md#where-and-what)). Snow and wet lie over it by place, whatever the cover. The land
  cover and the sim's grip stay by cell.
- **Which borders stray** (`strays`): those between two covers, and between a cover's own colour
  patches (a meadow's green and dry grass). Not the stripes of fields, vineyards and pitches, a
  grove's terraces, a beach's wet sand, nor sand against the sea. A triangle drawn as bare rock
  keeps its facet's edge, on both sides of it.
- **Woods.** A wood's floor drawn across a border turns with the season at the height of the cell it
  is drawn in, not its own, so for a few days in spring and autumn a strip by the border can show
  the other season's floor. Two cells of one wood and one paint have no border, and meet straight
  while the season passes between them.
- **What a vertex carries.** Each of a cell's six vertices holds the paint (a colour, its material
  code and its floor, by its place in `PAINTS`) of the four cells across its edges (`edges`) and the
  four across its corners (`corners`), 0 where the border stays straight: 8 bytes a vertex. The
  chunk reads a ring of one cell round itself for them, inside the 14 m its base tiles cover, so
  two chunks draw their shared border alike. The shader finds the cell's corner from
  `gl_VertexID`, so the order of a cell's vertices matters.
- **Cost.** A terrain chunk builds in 0.47–0.52 ms, 0.7 ms at worst, against 0.37–0.40 and 0.5
  before (2027-01-01, Node on a busy 8-core desktop, the medians of 45 chunks round five spots, three runs of
  both builds in turns). A frame takes 0.01–0.02 ms more of GPU time at 1280 × 720 and 0.02–0.03 ms more at
  3840 × 2160 (Radeon RX 9070 XT, Edge, three spots on foot at High, the borders ragged and straight in
  turn, medians of 12 pairs).

## Building chunks as the view moves

Each frame finds the chunks in reach of the view and asks for the tiles their builds read, and a
chunk builds only once every tile its build reads is in memory.

- **The chunks in reach** (`chunksWithin` in `src/render/chunk-tiles.ts`): the chunk grid is cut
  into blocks of 64 × 64 chunks (8.2 km) and those into blocks of 8 × 8 (1 km), each with a box
  round its chunks' boxes. A frame measures the big blocks, then the small ones in those within
  reach, then the chunks in those: at most 704 chunks over any spot of a 1 km grid on Lunigiana,
  looking each of the four ways, and 512 on Cesena's 500 m one (`mostMeasured` in
  `chunk-tile-checks.ts`). A block is a square of the grid, not a tile: the ground over the unlisted
  tiles (a notch, the apron) belongs to a listed tile beside it, so one tile owns 11,686 chunks
  where most own about 256, and while the chunks were found tile by tile, a frame near a notch
  measured up to 14,600. The chunks come by the tile that owns them, then by key, so the tiles are
  asked for in that order. `World.update` with nothing to build, standing, in Node (2026-12-25, a
  4-core Linux container, two runs each in turn, medians): 0.045–0.046 ms at Sarzana, 0.034–0.057 at
  Ceparana and 0.043 at Lagastrello, against 0.86–0.87, 0.99–1.10 and 0.54–0.60 ms tile by tile, and
  0.036 ms or less at Monzone, Aulla and Marinella against 0.087–0.089, 0.067 and 0.054. In headless
  Chrome there (a production build, no GPU, the GL draws stubbed) it means 0.14–0.16 ms a frame at
  Sarzana against 1.7–1.9, 2 % of the frame's main-thread time against 21 %. The plan's build in
  Node takes 184–187 ms against 195–208, its longest step 3–4 ms against 13–14.
- `new World(scene)` prepares, once, and reads no map tile (it once made every piece of the map,
  five times as slow, and built the whole map's land cover and tree buckets): the chunk plan (which
  tiles each chunk reads, and the blocks' boxes, `chunkTiles` in `src/render/chunk-tiles.ts`, with
  no terrain read) and the global pieces, bucketed per chunk with the range of segments that reach
  it. A `Piece` is an anchor polyline plus a `draw` function; the global ones are the track, the
  crossings' fixed parts, the tunnel portals (the railway's, then the road tunnels' portals and head
  walls, each a one-point piece at its mouth, from `MAP.derived.mouths`: [Road
  tunnels](render-tunnels.md)), the platforms, the name boards and the canopies, and the lifts (a
  piece a lift, its pylons' polyline the anchor: [Lifts](render-roads.md#lifts)), made from
  `MAP.rail`, `MAP.railway`, `MAP.derived` and `MAP.lifts`. The buildings, roads, rivers, city walls
  and lamps come with the tiles (below).
- **Pieces per tile** (`Pieces` in `src/render/pieces.ts`): `tileProvided(key)` makes the pieces of
  the tile's buildings, roads (a road's ribbons, then its deck on a bridge or its bore in a tunnel),
  rivers, city walls and lamps from its vectors (`tileVectors`), its lamps (`tileLamps`) and the
  roads' attributes in `MAP.roads`. A feature lies whole in every tile within the halo of it, so its
  piece is made once, however many of the tiles in memory hold it, and goes with the last of them.
  Every piece has a key in the whole map's draw order (the buildings by index, then each road's
  ribbons and deck or bore, then the rivers, the city walls, then the global pieces, then the lamps
  by their index in the whole map's list), and a chunk draws the pieces of the tiles under its
  square but their lamps, each once, in that order, then the global ones, then the lamps (`entries`;
  a lamp lies in one tile alone, the one that holds its point). It draws each piece's segments plus
  one neighbour on each side (for ribbon mitres) and keeps exactly the triangles that fall in the
  chunk, so it gets the very triangles, in the very order, that cutting a whole-map build gives it,
  whichever order the tiles came in (`rail.map-test.ts` checks every chunk of the map against its
  cut of the whole build of every tile's vectors joined, the tiles handed in reverse key order;
  `rail.long-test.ts` the chunks by Monzone station, the tiles handed both ways).
- **What a build throws away**: the triangles outside the chunk go to a sink of their own
  (`thrownSink` in `src/render/thrown.ts`), and roads and rivers leave them out before working
  them out (`cutStrips` in `src/render/lines.ts`), but for a ribbon with painted lines over it,
  which a line in the chunk can lie on across its edge. Before, 70–76% of the quads of painted lines
  and of the rivers' pool checks round Sarzana were worked out to be thrown away, 54–55% round
  Aulla. On a 1.5 km drive by Sarzana at 20 m/s (Node, 4 cores, 5 runs each in turn, medians) the 44
  updates that build a chunk now take 409 ms in all, against 591, and 4.0 ms at the median, against
  12.5; the worst stays at 65 ms, a tile's rivers sorted at its first use.
- **The tiles a chunk reads**: its terrain lies on the tiles under its square (an apron chunk's, the
  edge tiles it clamps to; a notch chunk's, the listed tiles round the notch, `tilesOver`), which
  hold every building, road and river it draws. Its base is those and, for an apron chunk, the tiles
  under its square mirrored across the map edge, where its mirrored trees stand, and the tiles of
  the trees within 14 m round its square (`EDGE`, on the trees' 16 m lattice cells: `standReads` in
  `src/render/tree-shape.ts`), which its trees' wood edges read (`base`). What the
  chunk draws, and so what else it reads, is known only once its base is in, so its needs come in
  two steps: until every base tile has been handed to the world (`tileProvided`, after
  `provideTile`), the chunk wants its base alone; then its needs box is worked out, once: the base's
  box and each piece's `reads` box (a building's footprint, a platform's rim, a canopy's footprint,
  the road ribbons a crossing lies over) or the vertices k0−1…k1+2 it draws, all grown by 50 m
  (`REACH`: a mitred ribbon's edge, the ballast bed's foot, a portal's throat), and the chunk builds
  once every tile under that box is in. A chunk's draw list is a merge of the lists its tiles
  already hold. `tileDropped(key)` (before `dropTile`) drops every built chunk whose
  needs include the tile, forgets what the chunks whose base includes it draw, drops the tile's
  pieces no other tile in memory holds and frees its tree buckets. The sweep test
  (`buildsWithSomeTiles` in `chunk-tile-checks.ts`) builds a world round each spot with only some of
  the tiles it wants in and the tile source off: every chunk that builds equals, vertex for vertex
  and tree instances included, the chunk a world with every tile in builds, and a read of a tile
  not handed over throws "map tile … not loaded".
- **Trees per tile**: `tileProvided(key)` also buckets that tile's trees per chunk, the apron's
  mirrors included (`bucketTileTrees` in `src/render/trees.ts`), as one `Int32` a tree: its index
  in the tile's list and which of its images stands in the chunk, itself or a mirror across one or
  two map edges. A chunk's build works out each tree's x, y, size and seed from it (`chunkTrees`),
  then each tree's site (`siteAt`: an olive by its id, else
  its land cover, and its height and aspect on its tile's 20 m squares, each square's corners read
  once a build, and its banks, indexed once per place in 64 m cells: the place's own stream and
  ring points, referenced, and each cell's segments packed in typed arrays, only those that reach
  the place's own square (`bankIndex` in `tree-species.ts`, as `waterIndex` does), the rings' also
  by the rows they cross, as the inside test counts their crossings east of a point; a lookup
  allocates nothing; its site shapes, the slope and the crest from the 4 × 4 corners round its
  square, and a wood's edge from the trees within 14 m round it, gathered once a build over the box
  its trees stand in, into 14 m cells, with the mirrors past the map's edges: `standOver` in
  `src/render/tree-shape.ts`; a tree with a neighbour in each quadrant is told closed without a
  bearing; a mirror is its tree's site, its leans mirrored).
  Bucketing by kind at the tile near doubled
  `tileProvided`, so the kinds wait for the chunk's build, which the stream budgets (4 ms a frame).
  A chunk merges its tiles' buckets in seed order, so its instances come in the whole-map buckets'
  order, and every tree keeps its look (seed 3 × its id, a mirror's one more; the id is its lattice
  cell's number, which no added part changes:
  [map.md](../map/graph-trees-spawns.md#trees-spawns-districts)).
- **Two levels**: each tile plans the chunks whose middle it holds, a notch chunk's the first listed
  tile its middle reads, and its box is the union of their boxes, so the apron chunks belong to the
  edge tiles. Distances are measured on the screen plane, from the focus to each box projected along
  the camera's right and up axes, terrain relief included: a valley far below a ridge counts as near
  when the camera shows it beside the focus. The tile boxes are projected again whenever the view's
  yaw changes, which is every frame of a turn and every frame the view follows a turning car; a
  frame then measures only the chunks of the tiles within the load radius, plus every built chunk
  (for the drops), not every chunk box of the map.
- **Chunk boxes**: until its terrain's tiles are in, a chunk's box spans the lowest and highest
  nodes of the tiles under its square (`MAP.tiles`' `zmin` and `zmax`), larger than the exact box,
  so a chunk loads early, never late. It turns exact (`exactBox`) the first time the chunk is within
  the load radius with its terrain's tiles in, and stays exact after they go (lucido's 5,248 took
  45 ms, about 9 µs a chunk).
- **`wanted()`** lists the tiles the chunks within the load radius read, as far as their boxes and
  needs are known, but for chunks wholly behind the camera's near plane (`BEHIND` in
  `src/render/pipeline.ts`, 499 m back from the focus along the view's back axis): they show
  nowhere, so they never make the stream fetch a tile (along the SP59, 151 of 312 views at 8 yaws
  held such a tile, which the follow camera would swing in and out again and again); they still
  build when their tiles are in, as a shadow may fall from them. The stream keeps the wanted tiles
  in memory. At the origin with reach 60 it is 4 tiles: -1_-1, -1_0, 0_-1 and 0_0. A chunk whose
  base is not all in wants its base alone, so a tile that only its pieces read past the base is
  asked for one update after the base lands: on 104 views along the SP59 (every 30th point of the
  drive's route, 4 yaws, reach 210) the wanted sets once settled are the build before's in all 104,
  and the first update's is one tile smaller in 5.
- `world.update(focus, yaw, reach, budgetMs)` runs every frame. `reach` is the half-diagonal of the
  view at the widest zoom (`WIDEST_VIEW`, 54 m tall), so zooming out never shows a missing chunk.
  Chunks within reach + 64 m are built, nearest first, until 4 ms of the frame are spent (at least
  one per frame). Chunks beyond reach + 64 + 128 m are dropped: removed from the scene, their
  geometry and instance buffers disposed (the tree models are shared and stay).
- Before the first frame, `main.ts` builds every chunk the spawn view needs, so nothing pops in: one
  `world.update` does, since a chunk's needs are worked out in the update that finds its base in, and
  `boot.ts` has handed over every tile within 1 km of the start.
- Measured (focus swept at 40 m/s through Monzone, Equi Terme and Gragnola): the chunks per view
  do not grow with the map's area, as only the tiles round the view are built. Load times and heap
  are under [Start-up](start-up.md), and a drive across tile seams under [Tile
  streaming](tile-streaming.md).
- Beside the Magra a node of the river's polygon asks only the reaches near it
  ([water.md](../water/look.md)). Measured on 2026-12-25, against a build that also lacked the
  lookup by bands and squares, in a 4-core Linux container with no GPU, the builds before and after
  taking turns, each drive from no tile in memory. In Node, `World.update` at 20 m/s for 40 s (five
  rounds, medians, over the frames that build): on the A15 by Aulla (38 of them) the worst 78 → 60
  ms, the 95th percentile 60 → 57, those over 16.7 ms 8 → 2 and all of them 480 → 326 ms; by Sarzana
  (44) the worst 64 → 62 ms, the 95th percentile 35 → 20, those over 16.7 ms 16 → 5 and all of them
  608 → 401 ms. In headless Chrome with the draw calls stubbed, on the A15 at 40 m/s for 10 s (two
  laps), the worst update went from 115–123 to 69–72 ms, and with the CPU slowed 4 times from
  663–854 to 320–326 ms.
- What still overruns the 4 ms there, measured the same day: the first chunk of a tile that reads
  its water works out the tile's rivers whole (`waterIndex`, 65–72 ms of two chunks' 88 and 75 ms
  under the profiler, 45–56 of it `insideOf` cutting the river to its polygon, which reads only the
  edges near each reach since); a chunk of many overlapping roads in Sarzana's plain, at (−14412,
  −6552), takes 26 ms with its tiles warm, most of it draping the ribbons one over another
  (`layOver` in `src/render/drape.ts`, 15 ms); and one by the river at (−15436, −5912) 15 ms, half
  of it asking each ribbon's corners whether a river polygon holds them (`inPool`, 7.5 ms).
