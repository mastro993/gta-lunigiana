# Start-up budgets

## The ceilings

A cold start has a ceiling for each number a player feels, so that a map part or a feature cannot
make the game heavier unnoticed. `pnpm perf <url>` (`src/tools/playtest-perf.ts`, run by the
playtest bot, [docs/standards/playtest.md](../standards/playtest.md)) loads the page with the cache
off at 1280×720, reports one JSON line and exits 1 when a number breaks its budget:

| Number | Budget |
|---|---|
| first frame (the card's "Press any key") | 0.9 s |
| MB over the wire before it | none, reported |
| longest task before it | none, reported |
| 95th-percentile frame over 10 s after the card | 17.5 ms |
| JS heap after GC | none, reported |

The machine and the network are as they are, and the player stands still at the spawn. The game is
not measured as a phone. Until 2026-12-28 it was, against a first frame of 6 s and a longest task of
200 ms: the "phone" in the measurements below, and across these docs, is that profile, a CPU slowed
4×, 1.5 MB/s down at a 100 ms round trip and an 844×390 screen at a pixel ratio of 3. A frame is due
every 16.7 ms at 60 Hz.

The heap has no ceiling on any start, cold or warm, the user's decision on 2027-01-02 (issue #491):
a game may use much more memory than the 150 MB it was held to, and phones get an optimization of
their own later. Issue #180 had set that number as the target of one piece of work (issue #5's
245 MB before it), not from what a device can hold, and the game runs the same above it. The heap's
budget in the measurements below, and across these docs, is one of those two.

## Bytes: cold and warm

The bytes have no ceiling on a cold start, so the game may grow: the service worker keeps the files
a player has downloaded, and a warm start is held to 0.5 MB. A file comes over the wire again when a
deploy changes it, as a new map does the global file, or when the browser drops or refuses the
storage ([Repeat visits](repeat-visits.md)).
They had one of 5.0 MB from issue #180 until 2026-12-28, when the start stood at 4.995 MB and any
addition broke it. A warm start that day downloaded 0.004 MB (production build, three runs, headless
Chrome 159 on an M5 Pro). The first frame's budget is measured on a local server, so it holds the
decode of the files loaded before it, not their download.

The bytes count the document and every file whose response ended before the first frame (Resource
Timing's `transferSize`, headers included; on a [warm start](repeat-visits.md) also the service
worker's own requests).

## Heap and speed: what each change cost

One grid of every edge (issue #187, ADR 0009's last heap cut) took the phone's heap after GC from
155–156 MB on main (after format version 8) to 144–145 MB, and the desktop's from 154 MB to
142–143 (three runs of each build in turn, production build, headless Chrome 158 on an M4 Pro,
2026-12-11): the typed arrays of the three grids it replaces held 8.6 MB in Node, and the pastures'
edge list and its grid's closures go too. The 95th-percentile frame stayed 16.8 ms. A query visits
the edges of every network that share a cell, so 20,000 `nearest` pairs round Monzone took 72–73 ms
against main's 58–59 ms, 20,000 `around` over the traffic network 36–38 ms against 24–26 ms, and
over the walk network 20 ms against 18 ms (Node, best of 7). The saves of seeds 1, 7 and 42 hash as
main's every 600 steps over 3,600 steps. The heap budget fell to 150 MB with it, the last of the
three cuts (#188, #186, #187) ADR 0009 asks for.

### The sliced start

The first frame's budget is only meaningful under a load average below about
5: the machine's other work moves it, not the cache. The start runs in slices and overlaps its
downloads ([Start-up](start-up.md)): the global file decodes a section at a time while the start
tiles download beside it, the traffic lanes (each lane class's dead ends peeled over typed arrays,
`peel` in `src/sim/lanes.ts`), the rail lines and roads and the chunk plan are
built while they download, and `main.ts` pauses between its steps. The game no longer checks the
parts' masks (a tool does, and the region test checks every region's), `rail/roads.ts` tests each
traffic edge's box against the line grid before sampling it, and `staticGrid`'s cell loops are
written out.

Measured on 2026-12-12 (production builds served by `vite preview`, headless Chrome 158 with
`--mute-audio` on an M4 Pro under a load average of 5–8, three runs each, alternating main at 8e416f9f and
the sliced start):

| | Phone first frame | Phone longest task | Bytes | Heap |
|---|---|---|---|---|
| main | 6.32, 6.18, 6.17 s | 641, 617, 609 ms | 4.9 MB | 144–145 MB |
| sliced start | 5.59, 5.52, 5.52 s | 145, 147, 142 ms | 4.9 MB | 146 MB |

Every phone budget holds, with 0.4 s to spare on the first frame and 50 ms on the longest task. A
warm start (`pnpm perf --warm`) downloads 0.003 MB. The CPU profile that guided the slicing (issue
#179, dev server, before the one grid of every edge) left, at 150–190 ms each, the grids of
`edges.ts`, the pastures' grid, `setup` and `makeRuntime`, whose cost is their own computing: the
grids' cell counts, the first fill, the river and weather spin-up.

### Lane classes

The van's lane class (map format 12, issue #172) adds its lanes to the global file: 32 KB over the
wire (4.556 MB on main at a5697a1a, 4.588 MB with it) and 2–4 MB of heap after GC. Three phone runs
each, alternating (production builds, headless Chrome 158 on an M4 Pro, 2026-12-13, load average
3–5): heap 149, 149 and 149 MB against main's 147, 147 and 145; first frame 5.42, 5.38 and 5.37 s
against 5.35, 5.30 and 5.38; longest task 143, 147 and 151 ms against 155, 145 and 158. The desktop
holds 147 MB. Every budget holds, the heap with 1 MB to spare. A phone run on a browser and server
just started once took a 249 ms longest task; none of the six alternating runs did, on either build.

The tractor's lane class (map format 13, issue #173) took the phone's heap past its budget, as
its lanes and the farm edges first baked in the file added to it; keeping each lane class's dead
ends as bits ([Start-up](start-up.md#what-the-load-builds)) brings it back under. The farm edges are no longer in the file: they are worked
out where read ([ADR 0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)), so the file
holds none. The figures measured on each build are in its pull request (#225).

### The tree models and the woods

The tree models (issue #147) draw each tree as one of 3–4 variants (and, until #150 merged it
into its variant, a bare twin out of leaf) and two snags, and change what a chunk's trees cost.
Three phone runs each, alternating (production
builds, headless Chrome 159 on an M4 Pro, 2026-12-15, load average 6–7, against `main` at
4e01576a): heap after GC 147, 146 and 147 MB against 146, 146 and 146; first frame 5.64, 5.66 and
5.66 s against 5.64, 5.62 and 5.62; longest task 156, 160 and 161 ms against 165, 162 and 161;
4.882 MB over the wire against 4.878 (the first run of a just started browser, on this build, read 6.11 s
and a 556 ms task and is left out). Three desktop runs each: heap 144, 144 and 144 MB
against 144, 144 and 143; first frame 0.62, 0.62 and 0.62 s against 0.60, 0.59 and 0.61; 95th
percentile frame 16.7–16.8 ms on both. A chunk's trees (`treeMeshes` over the 1,087 chunks and
278,453 trees of the four tiles by Monzone, in Node, three passes after a warm-up, the models
built) take 0.20 ms on average, 0.36 ms at the 99th percentile and 0.50–0.56 ms at most, against
`main`'s 0.135, 0.21 and 0.39–0.42 ms. Every budget holds, the phone's heap with 3 MB to spare.

The woods through the year (issue #150) draw each deciduous tree as one model holding its bare
tree inside its leafy crown, 336–516 vertices against `main`'s 90–246 in leaf and 276–354 out of
it, and carry the floor's season in one float a terrain vertex (`litter`). A first build that
carried it in four floats, and each chunk's trees in a geometry of its own, took the phone's heap
to 149 MB of its 150: a build with no `litter` at all read 147, so the floor's floats were the
cost, and the browser's heap reading counts them. Three phone runs each, alternating (production
builds, headless Chrome 159 on an M4 Pro, 2026-12-16, load average 9–21, against `main` at
cc6b55a4, with the bus and the wider Cesena map): heap after GC 147, 148 and 148 MB against 147,
147 and 147; first frame 5.85, 5.69 and 5.63 s against 5.82, 5.90 and 5.64; longest task 177, 154
and 159 ms against 159, 161 and 156; 4.915 MB over the wire against 4.913; 95th percentile frame
16.8 ms against 16.7–16.8. Three desktop runs each: heap 146, 147 and 146 MB against 145, 145 and
145; first frame 0.63–0.64 s against 0.62–0.63; 60 fps on both. A chunk's trees (`treeMeshes`, the
four tiles by Monzone, 1,024 chunks and 264,669 trees, in Node, three passes after a warm-up,
against `main` at 475c9826) take 0.19 ms on average and 0.34–0.35 ms at the 99th percentile on
both; a chunk's terrain (`terrainChunk`) 0.80–0.83 ms on average and 0.96–1.00 ms at the 99th
percentile against 0.76 and 0.88–0.90, its cells' phase heights worked out. Every budget holds,
the phone's heap with 2 MB to spare.

The snow by each crown's ground face, the summer drought and the evergreens' bow under heavy snow
(issue #150) ride in the trees' instance colour (the face in the phase's fraction, the exposure in
the season code's bits) and one uniform (`uDryness`), so they add no attribute and no buffer. Three
phone runs each, alternating (production builds, headless Chrome 159 on an M4 Pro, 2026-12-16, load
average 9–21, against the seasons on `main` at cc6b55a4): heap after GC 148, 148 and 149 MB against
147, 148 and 148; first frame 5.70, 5.64 and 5.63 s against 5.85, 5.69 and 5.63; longest task 161,
155 and 160 ms against 177, 154 and 159; 4.916 MB over the wire against 4.915; 95th percentile
frame 16.8 ms on both. Three desktop runs each: heap 146 MB in each against 146, 147 and 146; first
frame 0.62–0.65 s against 0.63–0.64; 60 fps on both. A chunk's trees (`treeMeshes`, as above, each
tree's exposure worked out) take 0.19–0.20 ms on average and 0.34–0.36 ms at the 99th percentile
against 0.19 and 0.34–0.36. Every budget holds, the phone's heap with 1 MB to spare.

The site shapes (issue #150) work out each tree's leans and flattening as its chunk builds: the
4 × 4 corners round its square, and for a wood's tree the trees within 14 m, gathered once a chunk
into a grid of 14 m cells, a tree with a neighbour in each quadrant told closed at once. A chunk's
trees (`treeMeshes`, as above, in Node, 2026-12-16, two runs each in turn under a load average of 8)
take 0.27 ms on average, 0.45–0.46 ms at the 99th percentile and 0.53–0.78 ms at most, against
0.195, 0.35–0.36 and 0.48–0.56 ms before. A chunk's base now also holds the tiles of the trees
within 14 m round its square, whose tree grids (`treesOf`, which the sim's walls and the audio
build for the tiles round the player too) it builds when first read.

The crowns' bend in the wind (`TREE_SWAY`, a few more operations a vertex) and the site
shapes together, with the stem broken at the crown's base (30–66 more vertices a model: a
deciduous tree's 366–582, an evergreen's 96–312), in the browser: three phone runs each,
alternating (production builds, headless Chrome 159 on an M4 Pro, 2026-12-16, load average 9–13,
against the snow and drought on `main` at cc6b55a4): heap after GC 148, 149 and 149 MB against 148
in each; first frame 5.71, 5.65 and 5.68 s against 5.74, 5.61 and 5.62; longest task 160, 155 and
155 ms against 163, 155 and 161; 4.918 MB over the wire against 4.916; 95th percentile frame
16.7–16.8 ms against 16.8, 59 fps. Three desktop runs each: heap 146, 145 and 146 MB against 147,
146 and 146; first frame 0.62–0.63 s against 0.62–0.64; 60 fps with no frame over 16.8 ms on both.
Every budget holds, the phone's heap with 1 MB to spare.

The bus's lane class and the bus stops (map format 14, issue #174) cost little: the class's lanes
are a byte or two each, indices into the one table of offsets every class shares (`lane-table.ts`),
and the stops are points in the global file, snapped to their lanes in play on the first bus's step,
not in the file. Every phone budget holds with them; the figures measured on each build are in its
pull request.

### The render's heap cuts

The render's heap cuts ([Start-up](start-up.md#the-renders-hold-on-the-heap), issue #224) took the phone's heap after GC from
148–149 MB to 129–130 MB, and the desktop's from 146 MB to 127 MB. Three runs of each build in
turn (production builds served by `vite preview`, headless Chrome 159 with `--mute-audio` on an M4
Pro, 2026-12-19, load average 2–4, against `main` at 6c565f9f):

| Profile | Heap (main) | First frame (main) | Longest task (main) | p95 frame (main) | Downloaded (main) |
|---|---|---|---|---|---|
| Phone at Medium | 130, 129, 130 MB (148, 149, 149) | 5.58, 5.57, 5.66 s (5.60, 5.57, 5.56) | 143, 142, 154 ms (142, 139, 142) | 16.8 ms (16.8) | 4.929 MB (4.929) |
| Desktop at High | 127 MB in each (146 in each) | 0.61, 0.62, 0.61 s (0.63, 0.64, 0.66) | 59–66 ms (58–67) | 16.7–16.8 ms (16.7–16.8) | 4.929 MB (4.929) |

Every budget holds, the phone's heap with 20 MB to spare. The cuts change nothing else: the saves
of seeds 1, 7 and 42 hash as `main`'s every 600 steps over 3,600 steps; a `World` of `main` and
one with the cuts, in one Node process, build the same 764 chunks within 400 m of Monzone station,
Sarzana and Aulla (at two view headings), the same 8,904 meshes attribute for attribute and the
same 118,381 tree instances; and a context lost (`WEBGL_lose_context`) behind the open settings
and restored 0.5 s later draws the paused frame again on its own, the same to the byte once
redrawn at Monzone station and Aulla, while in play one restored as soon as Chrome allows finds
every chunk in reach built before its first frame (headless Chrome, nothing streaming the world
but the game). `main` keeps its chunks over the loss and deletes their old buffers on the
restored context as they stream out: 266 WebGL "object does not belong to this context" warnings
over the two spots, until Chrome stops reporting them, against 12. Over the 10 s after the card
the phone's slowest frame read 100–117 ms against 67–150 ms, at 59 fps on both, and the
desktop's 16.8 ms on both, at 60 fps.

A chunk's build (`World`'s: its pieces, water, terrain, static meshes and trees), over the 992
chunks the four tiles by Monzone own and their 283,326 trees, in Node, `main`'s `World` and the
cut's in one process, a warm-up pass then five passes each in turn, two runs (the second with the
cut first), load average 3:

| | Average | 99th percentile | Most |
|---|---|---|---|
| The cut | 0.891–0.964 ms | 2.52–2.99 ms | 4.06–5.33 ms |
| `main` at 6c565f9f | 0.825–0.896 ms | 2.29–2.86 ms | 3.74–5.29 ms |

The 0.05–0.10 ms more on average, pass for pass, is the static meshes' bounding spheres, 0.068 ms a chunk on average
(0.20–0.22 ms at the 99th percentile), which three worked out on the chunk's first draw before (its
frustum test computes a missing one): the cost moved into the build, inside the frame's 4 ms of
building, rather than coming on top. Working a chunk's trees out of their codes and merging them
(`chunkTrees`) takes 0.004 ms on average against 0.001 ms for `main`'s merge alone.
