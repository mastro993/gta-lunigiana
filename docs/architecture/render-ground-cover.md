# Rendering: ground cover

While the Ground cover switch is on (High and Ultra; [the graphics spec](../specs/graphics-quality.md),
[ADR 0013](../adr/0013-ground-cover-is-laid-per-chunk-while-on.md)), each built chunk lays grass
tufts, flowers and stones on its terrain (`src/render/ground-cover/`), and off, the world holds no
byte of them.
`chunkCover` (`index.ts`) is the entry: from the vectors of the tiles under a chunk it runs the
blockers, the lay and the shapes and returns one mesh per kind that grows there; `freeScratch`
lets go of the lay's scratch.

## Where, and what

**Where, and what** (`layCover` in `lay.ts`): each 4 m cell inside the map's bounds has 12
spots, each placed in its cell, given its kind and its code by a hash of the cell counted from
the region's anchor (`anchorOf`) and the spot's number, so a chunk's cover is the cut of any
larger block's. The cell's land cover gives each kind's share of its spots (`GROWS`: a meadow
55% tufts and 8% flowers, grassland and pistes 50% and 5%, parks and olive groves 40% and 4%,
gardens, schools, scrub and vineyards 30–35% tufts, sparse ground and ruins 25% tufts with 12%
and 15% stones, scree, rock, quarries and gravel 15–25% stones; woods, fields, yards, paving,
water and sand nothing); a triangle drawn as bare rock grows rock's
stones, and a school's, a vineyard's or an olive grove's cell drawn in its bare variant grows
nothing. A spot by a ragged border takes the shares of the side the terrain draws it from
(`borderSide`, [Ragged borders](render-world.md#ragged-borders)), so no tuft stands on drawn
paving. A spot stands on the drawn triangle under it (the cell split south-west to north-east,
from `terrainNodeY`).

## Where none grows

**Where none grows** (`Blockers` in `blockers.ts`): the features of the tiles the chunk's terrain
reads, each once, the platforms and the railway near it, listed per 4 m cell: a road's carriageway out to
`surfaceAt`'s 0.5 m verge (a deck's or a tunnel's only where its profile runs within 1 m of the
terrain, so the meadow over a road tunnel keeps its tufts), the track bed out to its foot
(`trackNear`, `BED.foot` from the track; a bridge only at grade), a river line's drawn water
(`reachOf` wide, whatever the flow), a building's footprint and a station platform's, whose slab
stands over the terrain (the copy of its rings the map keeps, `MAP.derived.platforms`, so no tile
is read for it). Nothing live is read, so a
chunk's cover never changes while it is in memory.

## Meshes

**Meshes** (`coverMesh` in `shapes.ts`): one instanced draw per kind per chunk, a `Mesh`
over an `InstancedBufferGeometry` (`instanceCount`) with its own copies of the shape's
attributes, so freeing a chunk's frees no other's. A tuft is seven blades fanned round its root,
0.22–0.34 m tall (42 vertices, each blade drawn from both sides), a flower four shorter blades,
a stem and a head of two crossed squares (54), a stone four sides and a wide flat top, 0.45 m
across and 0.1 m high (30). A blade's, a stem's and a head's normal is the ground face's the
code holds, so they take the light the ground under them takes; a stone's faces are lit as
faces. Each instance is one `vec4`, its place (x, height, −y) and its code (`CODE`: a seed of 16
steps, size and tint, and its ground face's north part in 8 bits and east part in 6, each over
±0.8, with level ground exact; a steeper face is bare rock's, which holds no snow read at the
span), which leaves the heap once three has uploaded it, the bounding spheres worked out first. The cover receives the sun's shadows and casts none, and draws after the x-ray
silhouettes (`DRAW_ORDER.cover`), which three draws in the opaque list before it: a silhouette
lights where something nearer already wrote depth, and a tuft in front of the player's legs must
hide them as grass. Stepping the player 0.25 m at a time 45 m across the meadow by Monzone
(-194, 617) at High, the x-ray lit no texel more with the cover than with it hidden; drawn
before the x-ray, the cover lit it yellow at 21 of the 180 steps (2026-12-19).

## Drawn by the run

**Drawn by the run** (`CoverMesh` in `shapes.ts`): a chunk's spots of a kind lie in the buffer by
blocks of 16 m, row by row, each block with its bounding sphere. As three tests the mesh against
the view, it finds the first block in the view and the last, and draws the spots from the one to
the other: one draw, or none where the view meets only the sphere round the chunk. WebGL 2 draws
instances from the first of an attribute alone, so a run that starts at another block takes
another view of the same buffer (an `InterleavedBufferAttribute` from the block's first spot on),
and nothing is uploaded again. A chunk is 128 m wide and the view on foot 57 × 67 m of level
ground, so drawn whole, most of the cover lay off the view. Against that build, on 10 May at
High (2026-12-25, headless Chromium on SwiftShader, 4 cores, no GPU): on foot at noon a frame
submits 31,786–51,504 of the cover's triangles at Monzone (213,860–267,168 before, four
headings), 8,890–16,576 at Aulla (131,844–182,716, two) and 67,832 at the meadow (-194, 617)
(236,764), in 6–10 fewer draws, and at the widest zoom under a low sun 70,294–88,800 at that
meadow (219,686–458,856, four headings); every frame compared was the same to the byte.
The JS of `view.render` stays within the runs' spread, medians of the rounds taken in turns: at
the meadow 2.6 ms a frame (2.9 before) and 11.5 ms with the CPU slowed 4 times (12.3), at Monzone
station 2.0 ms (2.0) and 8.9 ms (8.3), turning there 2.2 ms (2.4) and 10.0 ms (11.5). Meshes of
64 m blocks, measured beside it, took more draws than whole chunks and longer than both: 3.3 ms
at the meadow, 14.8 ms slowed. Ordering the spots makes a lay longer: 0.76–0.84 ms a chunk on
average against 0.61–0.77 on that machine (Node, the 992 chunks below, two runs of five passes
each, in turns), and 2.0–2.3 ms against 1.4–3.8 at the 99th percentile. The heap after GC at the
start reads 129–131 MB (128–130; production builds, desktop, three loads of each in turns).

## The material

**The material** (`coverMaterial` in `material.ts`): Lambert with vertex colours, patched as the
terrain's weather variant (snow, wet darkening, cloud shadows, the see-through cut) without the
wood floor's litter, on a key of its own (`weather-cover`); its stand-in compiles it behind the
title card. The vertex shader reads the ground face from the code (its up part from the north
and east, and the snow that settles on it from the up part, as the terrain's fragments have it),
turns the shape by its seed (16 steps), sizes it 0.75–1.25 by its size step and tints it; folds a flower's stem and head into its root outside its days (the
flowers' front, `uFlowers`, the height whose flowers open that day and how far it climbs a day,
which the sky host writes each frame, `applyFlowers`: open from 10 April at sea level, 5 days
later per 100 m, for 42 days, each flower ±7 days by its seed); sinks the whole shape where the
terrain shows snow at its root, by the terrain's rule from its height, `weatherSnowEdge` and the
code's face, by its height and 0.25 m more, and hands that face to the fragments, whose snow
takes it in place of their own normal, so a blade on a bare south face stays green; turns the blades toward straw
by 0.7 of the summer's dryness (`uDryness`); and sways the blades' and the flowers' tips along
the camera's right in whole texels, by a quarter of the crowns' sway (`uSway`, `uSwayLean`) on a
flutter of its own, a wave 20 m long rolling downwind at the wind's speed, each 1 m cell lagged by
the lattice: its phase is twice the trees' gust-front phase (`uGustShift`), which the wind
carries on, so the blades by the player also keep their phase as the wind turns however far they
are from the map's origin.

## No outline rings a tuft

The texel over a shape's top shows ground more than 1 m deeper wherever the top stands over about
0.43 m on level ground at 8 texels a metre and about half that at 16 (on foot, 540 texels tall:
the step scales with the texel's metres), less on a slope falling away from the view: on the
meadow at (-194, 617) the outlines would have darkened 34% of the open flower heads and 18% of the
tufts (slice 11's review). So the cover writes `COVER_ALPHA` (16) into the scene target's alpha
after three's `opaque_fragment`, and the post pass darkens no texel so marked ([Post
pass](render-post.md#post-pass)); the rain splashes leave it too, as the tips sway through the world's cells, and
the water mirrors none of it. Drawn with the outline's darkening and without it, at that meadow and
at a 20° one facing north (-1534, 677), at 8 and 16 texels a metre, the outline darkened none of the
17,922–63,975 texels the cover draws (2026-12-19, 10 May at a clear noon, High).

## Laid as the switch says

**Laid as the switch says** (`World.groundCover` in `src/render/world.ts`, set by
`applyGraphics`): on, `World.update` lays the cover of the built chunks that have none after its
builds, nearest first, in what is left of the same budget, so in play it comes in over the next
frames inside the 4 ms they share, and behind the paused settings `buildView` lays every chunk's
at once before the frame is drawn again. Off drops every chunk's cover, frees its buffers and lets
go of the lays' scratch (`freeScratch`, a chunk's spots per kind, about 576 KiB). A
chunk dropped drops its cover; a lost WebGL context drops both, and they build again together.

## Cost

Growing by the drawn side (2027-01-01, Node on an 8-core desktop, 45 chunks round five spots, in
turns with the build before it) takes a lay from a median of 0.43–0.46 ms to 0.79 ms, and the
slowest of them from 0.65 to 1.28 ms. The figures below come from before it.

**Cost** (2026-12-19, headless Chrome 159 with ANGLE Metal on an M4 Pro). Laying a chunk's cover
(`chunkCover`: its blockers, the lay and its meshes) over the 992 chunks the four tiles by
Monzone own, 1,205,635 spots, takes 0.33–0.36 ms on average, 0.77–0.90 ms at the 99th
percentile (1.28 ms in one pass of the ten) and 3.3–4.2 ms at most (Node, two runs of five
passes, after the review's fixes added the platforms and the face's east part), so a frame that
lays the slowest can run that far past what its builds left of the 4 ms. At a meadow by Monzone
(-194, 617) on 10 May at High, the 27 chunks in memory lay 73 meshes and 79,536 tufts, flowers
and stones; behind the settings three draws 14 more geometries with the cover on, and the heap
after GC reads 1.2 MB more (the meshes not yet drawn keep their instances until three uploads
them) and the same as before it once it is off again. The cover adds about 0.3 ms of GPU time a
frame at High (2026-12-20, `pnpm playtest frames`, each frame timed alone with the player at
the spot, a clear noon on 10 May, three runs, load average 2–6): at 1280×720, 0.26–0.32 ms at
Monzone station (0.866–0.976 against 0.593–0.658 ms) and 0.29–0.32 ms at the meadow
(1.272–1.282 against 0.967–0.985 ms); at 3840×2160, 0.28–0.29 ms (1.089–1.109 against
0.813–0.820 ms) and 0.30 ms (1.441–1.459 against 1.140–1.155 ms). `pnpm perf` holds every
budget, three runs of each build in turn against the merge-base (42902076, production builds,
load average 2.5–3.5): the phone at Medium, the cover off, 130 MB of heap in each run (130),
first frame 5.54–5.57 s (5.55–5.63), longest task 141–144 ms (146–150), p95 frame 16.8 ms
(16.8); the desktop at High, the cover on, 128 MB in each (127), first frame 0.60–0.63 s
(0.60–0.61), p95 frame 16.7 ms (16.7); 4.934 MB downloaded (4.917). A 40 m/s drive at High
through the meadows by Monzone (`pnpm playtest drive --route=-2000,1000,1000,1000,-549,500,2049,2000`,
7,628 m in 190.7 s, dev server, six runs with the cover and four without, in turns) draws at
60 fps, 16.8 ms at the 99th percentile either way, and breaks the render standards' 30 ms with
or without it: each run, with the cover or not, has the same four frames of 33–67 ms, three
60 s apart (the hour's bells, since made cheaper: [audio.md](../audio/hearing.md#voice-caps)) and one as the
route crosses the x = 0 tile seam. In one run of the six with the cover, one more frame took
83 ms at (606, 1167), which no other run repeated. The heap after GC at the end reads 178–181 MB
with the cover and 176–180 MB without.
