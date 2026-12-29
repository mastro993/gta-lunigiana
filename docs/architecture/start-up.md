# Start-up

## The loading steps

The title card doubles as the loading screen: it says the game is in early development, downloads
the map's global file and the tiles round the start, builds in named steps, and asks for a key only
once the first frame is drawn.

1. `index.html` is static, so the card shows before any script runs. Its entry, `src/boot.ts`,
   imports the card (`src/hud/title.ts`), map selection (`src/maps.ts`), the map source
   (`src/sim/map/source.ts`, where a run gets its map files, which decodes nothing) and the
   download helpers (`src/stream.ts`, which imports no sim module), keeping simulation setup out of
   the entry module.
2. `boot.ts` validates `?map=` and fetches the selected global file, a hashed asset: `monzone.bin`
   by default, or `cesena.bin` for `?map=cesena` ("Downloading map"). It counts the bytes against
   `Content-Length` (the bar's first 22%, with "x / y MB"), gunzips with `DecompressionStream`
   while the file arrives, then decodes it itself (step 3) and hands the map to
   `provideDecodedMap`, which throws once the map is decoded (one map per process, [ADR
   0002](../adr/0002-one-map-per-process.md); a host with no decode of its own hands the bytes to
   `provideMap`). It also sets the page title, the card's place name and subtitle and, for Cesena,
   the credits' text, and points the card's map links (`#map-choice`) at their maps, keeping `?seed=`.
   The files are named `.bin`, not `.gz`: Vite's server would label a `.gz` as
   `Content-Encoding: gzip`, and the browser would then gunzip it first.
3. It imports the game in parts, with a paint between them, because each import evaluates only the
   modules the earlier ones left, and so that no piece of work holds the page for long: a task over
   50 ms is a long one, and a start's should stay under 200 ms.
   Work that would run longer runs in slices: a generator that yields at its seams, driven by
   `drive` (`src/slices.ts`), which pauses on a message (`yielded`: a timer in a background tab
   waits about a second) whenever 50 ms have passed since the last pause. "Decoding map" reads the
   global file's line (`globalHeadOf`), names the start tiles from it (`tileIndex`,
   `src/sim/map/tile-index.ts`, which `src/sim/map/tiles.ts` is built on) and starts their download
   at once, then decodes its packed sections in slices, a section at a time (`decodeMapSteps`,
   [Where state lives](state.md)). It imports `src/sim/map/index.ts`, which takes that map
   (`takeDecodedMap`), and `src/sim/map/tiles.ts`. While the start tiles' bytes come ("Downloading
   terrain", then "Planning traffic" from when they are in, whether the decode or this work is
   left, until "Decoding terrain") everything that reads the
   map but no tile is imported or built, each piece in a task of its own: `src/sim/edges.ts`'s
   indexes, `src/sim/route.ts` with each lane class's dead ends (`readyDeadEnds`, a class a
   step), the rail lines, the crossings and `src/sim/rail/roads.ts`, and which tiles each chunk of the
   world reads (`chunkTilesSteps` in `src/render/chunk-tiles.ts`, 64 chunks a step, handed to the `World` by
   `providePlan`). The modules come as `import()`s started together, so their files download at
   once, and `main.ts` is imported too: its imports evaluate and it makes the renderer and the sky
   host, then waits at `handedOver` (`src/handover.ts`) for the plan and the tiles. The start tiles
   are every listed tile over [`MAP.spawns.player` ± 1000 m]² (`tilesOver`, `NEAR`), on Lunigiana
   -1_-1, 0_-1, -1_0 and 0_0. They come in parallel, all
   their headers first, so the bar (22% to 60%, `GLOBAL` and `DOWNLOAD` in `boot.ts`, shares set by
   the bytes of the global file and its start tiles) counts the bytes against their summed
   `Content-Length` and never runs backwards. "Decoding terrain" hands each to `provideTile`. Then it
   lets `main.ts` go on (`handOver`, "Loading the game").
4. `main.ts` first makes the renderer and the sky host, every light and weather mesh in it, so they
   exist before any shader compiles; this runs while the start tiles download (step 3). Once
   `boot.ts` has handed over the tiles and the plan it builds the rest in steps with top-level
   `await`, each named on the card and each task short (`yielded`): the world ("Planting trees":
   `new World`, which reads no tile and takes the chunk plan `boot.ts` made, then `tileProvided` for
   each tile `boot.ts` handed over, a task apiece, bucketing its trees and making its buildings,
   roads and rivers into pieces) and the tile stream (the steps "Planting trees" and "Waking the valley"), then the HUD, the runtime (its making and
   `setup`, about 24 ms in Node: the farm list and the first fill, each a task of its own), the
   clock's hold and the first audio tick, then every chunk of the first view ("Building the first view"), built 40 ms at a time
   nearest first (`World.update`'s budget, as one pass would build them). Every tile the first steps
   read is in memory already: `boot.ts` handed over every tile within 1 km of the start, more than
   the 600 m round the player a step reads.
5. `main.ts` compiles every program the game draws (`view.compile` with the stand-ins, see
   [Rendering](render-schedule.md)), runs the render schedule once (it makes a node for every actor in
   view) and draws the first frame itself, each a task: a throw there fails start-up on the card
   with the step's name (step 6), not inside the loop ([Host loop](host-loop.md#host-loop)).
   It then drops the presses of keys hit while loading (held keys stay held, as `pausable` does),
   starts the loop, arms M and calls `titleReady`. The card swaps the bar for "Press any key"
   ("Tap to play" in mobile mode) and hides on the next key, click or tap, which runs the game
   clock ([Host loop](host-loop.md#host-loop)). Once the card is up, `boot.ts` registers the service worker
   that keeps the downloaded files for the next visit ([Repeat visits](repeat-visits.md)).
6. If any step throws (the download, a missing WebGL), the card keeps the step's name, shows the
   error (`role="alert"`) and a Retry button that reloads; a failed module import stays failed
   until a reload. A failure also drops the service worker's cache (`dropAssets`,
   [Repeat visits](repeat-visits.md)), so the reload reads the network, unless a map file's download
   lost its connection for the first time in a row (`ConnectionError` in `src/stream.ts`). Retry
   stops Enter and Space from reaching the game's keyboard, which cancels them at the window. When
   the scripts themselves fail to load (a network error, or an `index.html` cached from before a
   deploy asking for removed assets), a small inline script in `index.html` shows the same error and
   Retry, and drops the cache the same way.

## Screen readers and background tabs

The step name is a polite live region, so screen readers hear each step; the byte count beside it
is not, so chunks stay quiet. A background tab has no animation frames and slows timers to about
one a second, so there each step yields on a `MessageChannel` message instead (the seven steps would
otherwise add ≈ 7 s), as every pause between slices does (`yielded`).

## Measured start

Measured with the production build in headless Chrome on an M4 Pro, 1280×720, before the day
cycle (its dev-server numbers are under [Measured](render-gpu-post.md)):

| Case | Before | After |
|---|---|---|
| local server | first frame at 1.9 s; JS heap after GC 117 MB | "Press any key" at 0.63 s; 88 MB |
| 4× CPU, 1.5 MB/s | the 15 MB script in at 9.8 s (a dead "Press any key" until then), one 3.5 s task, first frame at 13.5 s | map in at 4.6 s, ready at 7.1 s, longest task 0.64 s |

## Limits as the map grows

The limits issue #5 set on the game hold for every part: the first frame within 0.9 s and the JS
heap after GC at the start within 150 MB (issue #180's, 245 MB before it; `pnpm perf` on a
production build, three runs, standing in the part's towns too:
[Adding a part](../map/adding-a-part.md)), every tile at most 0.7 MB gzipped and the global file's
JSON line at most 8,000,000 B (`src/__tests__/maps.map-test.ts`). Lunigiana holds 4 tiles at the
start, so the vectors of the others stay on the server, and the
start's four hardly change as parts join. What grows with the map at the start is what the game
holds whole: the global file, its JSON line (the roads' attributes and the POIs most of it), and
the chunk plan over the box and its apron ([Rendering](render-schedule.md)). Fosdinovo's part took the line
past the 8 MB, which the game parses at load, so the graph, the lanes and the residents moved into
packed sections after the line (format version 6, [Where state lives](state.md)), and
Sarzana's inputs (issue #20) put the line and the largest tile past their limits again, so format
version 7 moved the parked spots, the farms, their centres and the lamps into sections after the
line and each tile's vector coordinates into a section after its own ([map.md](../map/file-tile.md)).
Cesena's 255 tiles cover its region and stream around the player, so its vectors are stored with the tiles and loaded only near the player.

## What the load builds

What the game builds at load from the whole map grows with every part as well: the road graph and
the lookups over it, and the static grids over the whole map's box. Each part from Sarzana's on
brought the start near or past the 245 MB check, and these cuts keep it compact, each answering
exactly as before (the saves of seeds 1, 7 and 42 after 3,600 steps hash the same with them and
without, SHA-256 of the save's JSON every 600 steps, and every map built with them is the build
before to the byte):

- `staticGrid` lets go of its fill's cursor once filled (the fill's arrow captured it in the scope
  the returned query closes over, so every grid kept a second cell-sized `Int32Array` alive), and
  keeps a bit per cell for whether it holds any item and the lists of those that do, where it kept
  a list start per cell: most cells of a grid over the whole box are empty. The bits, a count of
  held cells per 32 and the held cells' starts give each query the same items in the same order.
- `graph` holds the road graph in typed arrays and builds no object per node or per edge. A node is
  an index into `MAP.graph.xy` (`graph.nodeX`, `graph.nodeY`), an edge one into `MAP.graph.edges`
  (`graph.edgeA`, `edgeB`, `edgeRoad`) and a `Float64Array` of its length (`edgeLength`, the sum of
  the squares' root as before), and the edges at a node come from two `Int32Array`s, each node's
  run of edge indices in edge order (`graph.edgesAt`, which hands back an array of its own).
- `src/sim/edges.ts` reads each edge's chord and midpoint from its two nodes when asked, with the
  same arithmetic on the same doubles, instead of keeping an object of each per edge. The queries
  build nothing per edge, as they run every step.
- `isTrafficEdge` and `isWalkEdge` keep a byte per edge for the two networks, where the walkers'
  routes kept a `Set` of the walk edges and the level crossings and their traffic rules a `Set` of
  the traffic edges each.
- `edgeIndex(...).where(keep)` gives the queries over the edges `keep` holds on the grid of the set
  they come from, in its order and with the answers an index of the subset alone gave: the four
  lane classes' `usableByClass` ask `trafficIndex`, and `peopledIndex` asks `walkIndex`. A grid is a
  cell index over the whole map's box (4–5 MB) however few edges it holds.
- One table from each traffic edge to its place among the traffic edges (`trafficSlot`) reads every
  lane class's lane offsets from `MAP.lanes`, where `route.ts` copied each model's into a table over
  every edge and direction.
- A tile holds whole every river whose river polygon comes near it (Pontremoli's tiles hold the
  Magra, the Vara and their tributaries down to the sea), so what the sound and the water's lookups
  build from a tile keeps only what a lookup reading the tile can ask for (`tileRegion`,
  `placeRegion` in `src/sim/map/tiles.ts`; [audio.md](../audio.md), [water.md](../water.md)).
- The global file's float decoders `slice()` their arrays to their length, as `fromWords` already
  did: an array grown by pushes keeps up to half its length again spare.
- Each lane class's dead ends are bits, one per direction of every edge (`peel` returns them; `Bits`
  in `src/sim/bits.ts`), where `route.ts` kept a `Set` of each class's dead-end steps, an entry
  apiece where the bits take one bit. The tractor's class (issue #173) had taken the phone's heap
  after GC past the budget.

## The render's hold on the heap

The render's own hold on the start heap was cut too, to make room for the ground cover and the
ambient life under the budget (issue #224, the graphics spec's slice 10). The heap reading counts
every `ArrayBuffer`'s backing store, so the cuts are typed arrays, each drawing exactly as before:
every chunk round Monzone station, Sarzana and Aulla builds the meshes the world built before them,
to the byte, tree instances included ([Start-up budgets](start-up-budgets.md)).

- The world's tree buckets hold one `Int32` a tree, its index in its tile's list and which of its
  images stands in the chunk (itself, or a mirror across one or two map edges), where they held its
  x, y, size and seed as four `Float64`s; a chunk's build works the four out from it (`chunkTrees`
  in `src/render/trees.ts`). The four start tiles' 278,453 trees and mirrors took 8.9 MB and take
  1.1 MB.
- A chunk's static meshes (its terrain, solid, buried, decal, water and glow) drop their arrays once
  three has uploaded them, keeping the bounding sphere culling reads, worked out as the chunk
  builds, as the tree models do (`staticMesh` in `src/render/world.ts`): nothing on the CPU reads
  them after. A lost WebGL context takes their buffers with it, so the world then drops every chunk
  in memory (`World.contextLost`, on `webglcontextlost` in `src/main.ts`), and the restore builds
  every chunk the view shows again at once (`buildView`, which lays their ground cover too while
  its switch is on: [Ground cover](render-ground-cover.md)), in play or behind the paused settings,
  whose frame it draws again: no frame streams them in while the game is paused, and in play the
  first frame after it would only build a few. Dropped while the context is lost, their buffers'
  deletes are no-ops, not calls on a context already back.
- The world reads the chunk plan's boxes, narrowing a chunk's to its exact box in place once its
  terrain is in, where it kept a copy: six `Float32`s for each of 145,780 chunks, 3.5 MB (`takePlan`
  hands the plan to that world alone).
- The global pieces by chunk are a map over the 867 chunks the railway, the stations and the lifts
  reach, not an array of lists over all 145,780 (`bucketPieces` in `src/render/pieces.ts`).

## Finding what grows

One way of saving more held more: `edgeIndex` copying the edges it is given into an `Int32Array`
(a dead end's steps as a byte per direction did too, before their bits). A typed array counts in the heap this check reads, and a plain array of small integers is four bytes an
entry as it is, so only a set's or an object's overhead goes. To find what grows, take heap
snapshots at the start and standing in the part's towns, or a sampling heap profile
(`HeapProfiler.startSampling`, live objects after a forced GC) on the dev server.

The desktop's first frame is mostly the global file's gunzip and decode, which grow with every
part, so the next part that pushes it past the 0.9 s budget starts there.
