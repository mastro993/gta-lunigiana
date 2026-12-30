# GPU measurements: light, water and weather

## Sun shafts and lamp beams

The sun shafts and the lamp beams were measured with the same Edge, machine and lever as the bloom
(2026-12-18, the game paused behind the settings). GPU time for one `view.render`: the median of 24
rounds of 30 frames at 1280×720 and 12 at 3840×2160, the six sets taking turns in one page. Monzone
station and Fosdinovo at a clear noon; Aulla and the woods south-east of it (-12600, 4700) in the
fog regime at 10:00, where the shafts march; Monzone station in rain at 23:00, where the beams
draw under the platform lamps.

| Spot | Size | Low | Medium | High | Ultra | High, no sun shafts | High, no lamp beams |
|---|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.151 ms | 0.270 ms | 0.275 ms | 0.377 ms | 0.265 ms | 0.276 ms |
| Fosdinovo | 1280×720 | 0.274 ms | 0.447 ms | 0.416 ms | 0.370 ms | 0.413 ms | 0.391 ms |
| Aulla, fog | 1280×720 | 0.110 ms | 0.260 ms | 0.277 ms | 0.375 ms | 0.241 ms | 0.278 ms |
| Woods, fog | 1280×720 | 0.146 ms | 0.253 ms | 0.264 ms | 0.434 ms | 0.260 ms | 0.276 ms |
| Monzone station, 23:00 rain | 1280×720 | 0.160 ms | 0.187 ms | 0.197 ms | 0.197 ms | 0.202 ms | 0.194 ms |
| Monzone station | 3840×2160 | 0.256 ms | 0.370 ms | 0.370 ms | 0.312 ms | 0.365 ms | 0.358 ms |
| Fosdinovo | 3840×2160 | 0.362 ms | 0.387 ms | 0.415 ms | 0.443 ms | 0.404 ms | 0.413 ms |
| Aulla, fog | 3840×2160 | 0.234 ms | 0.313 ms | 0.331 ms | 0.370 ms | 0.316 ms | 0.328 ms |
| Woods, fog | 3840×2160 | 0.231 ms | 0.331 ms | 0.343 ms | 0.342 ms | 0.344 ms | 0.350 ms |
| Monzone station, 23:00 rain | 3840×2160 | 0.263 ms | 0.294 ms | 0.320 ms | 0.292 ms | 0.287 ms | 0.293 ms |

- **The noise is about 0.03 ms.** Two sets that draw the same frame read up to 0.033 ms apart:
  High with and without the sun shafts at Monzone in rain at 23:00 at 3840×2160, where no fog
  lies and the march does not run.
- **The sun shafts cost at most 0.036 ms**, at Aulla in fog at 1280×720 (High 0.277 against
  0.241 ms without them), about the noise. The march is up to 16 shadow-map reads for each fogged
  texel of the post pass, about 100,000 texels at 1280×720 (scale 3). In the woods and at
  3840×2160 the two read within 0.015 ms.
- **The lamp beams' cost is under the noise**: 0.003 ms at 1280×720 and 0.027 ms at 3840×2160,
  Monzone in rain at 23:00, where 12 cones are one draw. Where no beam draws (a clear noon), High
  without them read up to 0.025 ms quicker (Fosdinovo at 1280×720).
- **Low is quicker than High everywhere:** by 0.04–0.17 ms at 1280×720 and by 0.05–0.11 ms at
  3840×2160.
- Low is byte-equal to the merge-base at every spot and size of these runs, and so is the
  "today's frame" set above (with both switches off) at Monzone station at noon, Sarzana in a
  storm at 23:00 and Aulla in fog at 07:45.
- **Ultra against High** moves both ways here (Fosdinovo at 1280×720 read Ultra 0.05 ms quicker):
  as with the bloom, Sharp shadows cost little here, and the gap is noise.

`pnpm perf` on the production builds, the branch's and the merge-base's in turns in one Edge:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.70–0.73 s (0.69–0.79) | 16.9 ms (16.9) | 146–147 MB (146–147) | 4.925 MB (4.923) |
| Phone at Medium | 6.39–6.49 s (6.39–6.43) | 33.1–33.2 ms (33.2–33.3) | 148–149 MB (149) | 4.925 MB (4.923) |

- **The desktop holds every budget** in four of its five runs. The first run of all, right after
  the two builds, read 1.14 s to its first frame; the merge-base's first read 0.79 s, and no later
  run of either repeated it, two of them with the merge-base's build first.
- **The phone breaks its budgets at the merge-base too** on this machine (first frame, p95 frame
  and longest load task, three runs each). The branch's numbers lie within the merge-base's: its
  longest load task 212–219 ms against 213–215 ms.

## Shine

Shine was measured on the bloom's machine before the bloom was merged (2026-12-18, dev server,
High, the game paused behind the settings): GPU time for one `view.render`, by
`EXT_disjoint_timer_query_webgl2`, the median of 24 rounds of 30 frames, Shine off and on taking
turns in one page.

| Spot | What shines | 1280×720 | 3840×2160 |
|---|---|---|---|
| The Magra's mouth, clear noon | the sea sparkles, 1.5% of the frame | 0.181 → 0.201 ms | 0.272 → 0.268 ms |
| Monzone station, rain at 23:00 | a lamp's streak on the wet road, 0.1% | 0.195 → 0.240 ms | 0.299 → 0.330 ms |

- **It costs at most 0.05 ms.** The glint is a branch on `uShine` and a few operations per light
  in the lit fragments of the water, the roads and the vehicles, at texel resolution, so the
  frame's size changes little.
- **Low is quicker than High** at every spot and size, the four presets taking turns
  (`pnpm playtest frames`, 24 rounds at 1280×720 and 12 at 3840×2160; the lever times each set
  twice a round, and both timings agree on the order):

  | Spot | Size | Low | Medium | High | Ultra |
  |---|---|---|---|---|---|
  | Monzone station | 1280×720 | 0.162 ms | 0.260 ms | 0.263 ms | 0.362 ms |
  | Sarzana | 1280×720 | 0.092 ms | 0.269 ms | 0.233 ms | 0.368 ms |
  | The Magra's mouth | 1280×720 | 0.089 ms | 0.196 ms | 0.202 ms | 0.251 ms |
  | Monzone station | 3840×2160 | 0.276 ms | 0.338 ms | 0.342 ms | 0.286 ms |
  | Sarzana | 3840×2160 | 0.184 ms | 0.290 ms | 0.295 ms | 0.271 ms |
  | The Magra's mouth | 3840×2160 | 0.183 ms | 0.268 ms | 0.246 ms | 0.332 ms |

  Ultra at 3840×2160 read 0.393 and 0.414 ms in the same rounds' other timing at Monzone station
  and Sarzana: on this GPU the noise is as large as the gap between the upper presets.
- **`pnpm perf` on the production build** held every budget on the desktop profile at High, three
  runs: first frame 0.71–0.73 s, p95 16.8 ms, heap 146–147 MB, 4.923 MB downloaded (the
  merge-base's 4.921). The phone profile at Medium broke the first frame, the longest load task and
  the p95 frame on this machine for the merge-base and the branch alike, runs taking turns: first
  frame 6.56–7.76 s against 6.47–7.91 s, longest task 221–268 ms against 216–286 ms, p95 33–67 ms
  against 50–83 ms. The phone's budgets are the M4 Pro's above.

With Shine off, the lit materials draw the merge-base's frames. `pnpm playtest frames` cannot show
it, since both of its views draw the page's own materials. A scratch lever swapped the
merge-base's materials onto the paused scene's meshes instead, and 0 pixels differed in 33 frames:
Monzone station, Sarzana, the Magra's mouth and Aulla at noon, 16:15 and 23:00 in clear weather
and rain, Sarzana in a storm at 23:00, and Aulla in fog from 07:45 to 23:00. Over the bloom's
merge-base, at High with the bloom on, 0 pixels differed in 31 of 32 more: the four spots at noon,
16:15 and 23:00 in clear weather and rain, and Sarzana and Aulla at 07:45 and 23:00 in a storm and
in fog. At the Magra's mouth at 16:15 in clear weather, one texel, 9 of the frame's 921,600 pixels
(0.001%), drew 1/255 greener, in every run and at Low without the bloom too. The same frame was
byte-equal before the rebase, so it is the compiled shaders rounding differently, not light Shine
adds.

## Water reflections

The water reflections were measured on 2026-12-19 in headless Chrome 159 (ANGLE Metal, an M4 Pro,
seed 42, dev server, a clear noon held, the game paused). GPU time is for one `view.render`, by
`EXT_disjoint_timer_query_webgl2`: the median of 24 rounds of 30 frames at 1280×720 and 12 at
3840×2160, the five sets taking turns in one page. The spots are Monzone station (-494, 437),
Sarzana (-13599, -5397) and the open sea off the Magra's mouth (-11420, -12560). Chrome reads
slower than the Edge above, so compare within this table only.

| Spot | Size | Low | Medium | High | Ultra | High, no reflections |
|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.405 ms | 0.654 ms | 0.710 ms | 0.853 ms | 0.706 ms |
| Sarzana | 1280×720 | 0.253 ms | 0.672 ms | 0.863 ms | 2.100 ms | 0.862 ms |
| The Magra's mouth | 1280×720 | 0.433 ms | 0.977 ms | 2.482 ms | 3.450 ms | 1.121 ms |
| Monzone station | 3840×2160 | 1.230 ms | 0.956 ms | 1.006 ms | 2.175 ms | 1.011 ms |
| Sarzana | 3840×2160 | 1.659 ms | 1.689 ms | 1.827 ms | 2.970 ms | 1.829 ms |
| The Magra's mouth | 3840×2160 | 1.723 ms | 1.839 ms | 3.114 ms | 4.043 ms | 1.930 ms |

- **The mirror costs where water fills the frame:** at the Magra's mouth, 1.36 ms at 1280×720
  (High 2.482 against 1.121 ms without it) and 1.18 ms at 3840×2160 timed queued, and 0.45 and
  0.39 ms timed alone (High 0.955 against 0.509 ms, and 0.937 against 0.543 ms: Timing each
  frame alone, 24 and 12 rounds, load average 8). That frame is 97% open sea, and each water
  texel's ray marches to the target's top and meets nothing: about 100,000 texels, each reading
  up to 270 depths, at 270 texels tall (four times the texels and up to 512 steps at 540: [The
  picture 540 texels tall](render-gpu-post.md#the-picture-540-texels-tall)). A river in a town
  (Sarzana) costs under the noise in both timings. The target is the size of the texels, so the
  screen's size changes the cost little.
- **A coarser march was tried and dropped.** It read every 4th texel, and every texel of a run
  that started or ended near a drawn surface. Timed queued, that cut the sea's cost to 0.75 ms
  (every 8th: 0.51 ms), but a bare tree's thin branches stand far clear of the ground behind
  them, so it drew the tree's mirror at Sarzana in stripes. Against the fine march in one page,
  1,656 pixels differed, where a step of 1 differs by 9–63 pixels of float rounding. The depth
  blocks (below) skip empty texels exactly, at the price of a pass, a target and a
  program.
- **Low is quicker than High** at every spot and size except Monzone station at 3840×2160. There
  Low read 1.230 against 1.006 ms, and the merge-base's view read the same way (1.544 against
  0.847 ms). Shadows Off read 0.4–0.5 ms dearer there: Medium 0.952 ms, 1.429 ms with Shadows Off,
  and Low with Normal shadows 0.858 ms. The queued timing caused it, not Shadows Off: timed alone,
  Low is quicker there too (Timing each frame alone, at the end of this section).
- **Ultra's Sharp shadows** read up to 1.2 ms more than High here timed queued, and at most
  0.21 ms timed alone (Timing each frame alone).
- **The merge-base's view differs at the Magra's mouth only in alpha:** 97% of the pixels, by at
  most 102 of 255, which is 0.4 × 255. The frames lever's base view draws the page's water
  material, and the merge-base's present pass hands that material's mirror share to the canvas. The materials
  lever below checks the colour.

With the new switch off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone
station at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false`). The
water material writes its mirror share whatever the switch says. Swapped for the merge-base's on
the paused scene's water meshes, it drew 0 pixels differently in 32 frames: Monzone station,
Sarzana, the Magra's mouth and Aulla (-12975, 5867) at noon, at 16:15 in rain, at 23:00 in a
storm and at 07:45 in fog, each at today's set and at High without the reflections.

The switch changes the frame only on the water. Across 28 previews (Monzone's Via delle Cave
bridge, a Sarzana canal, the pier at the Magra's mouth and pools on a gravel bank at Aulla, at
noon, 16:15 and 23:00 in clear weather and rain, and at 07:45 in fog), no pixel changed more than
2 pixels from the water. The share of the water that mirrors something:

| Spot | Mirrored share of the water |
|---|---|
| Monzone, Via delle Cave bridge | 92–94% |
| Aulla, pools on a gravel bank | 43–51% |
| Sarzana canal | 22–27% |
| The Magra's mouth, open sea | 1.4–2.6% |

`pnpm perf` on the production builds, the branch's and the merge-base's in turns, three runs
each:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.63–0.64 s (0.63–0.72) | 16.7 ms (16.7–16.8) | 145–147 MB (146–147) | 4.927 MB (4.926) |
| Phone at Medium | 5.63–5.78 s (5.65–5.73) | 16.8 ms (16.7–16.8) | 148–149 MB (149) | 4.927 MB (4.926) |

- **The desktop holds every budget.**
- **The phone's longest load task breaks its 200 ms budget at the merge-base too** on this
  machine: 221–233 ms against 223–224 ms. Every other phone number holds.

## Depth blocks

The depth blocks cut the mirror's cost over open sea to half or less, and add at most 0.025 ms where
no water is in view. They were measured on 2026-12-30 in headless Chrome (ANGLE Metal, an M5 Pro,
seed 42, dev server, a clear noon held, the game paused, load average 5–27), each frame timed alone
by `pnpm playtest frames`: the median of 24 rounds of 30 frames at 1280×720 and 12 at 3840×2160. The
mirror's cost is High less High with `waterReflections=false`. The base is the same build with a
march of a texel a step and no blocks, taking turns in the same page. Low to high of three runs, two
for the rivers and the lake:

| Spot | Size | A texel a step | With the blocks |
|---|---|---|---|
| The Magra's mouth (-11420, -12560) | 1280×720 | 0.352–0.436 ms | 0.102–0.122 ms |
| The Magra's mouth | 3840×2160 | 0.249–0.259 ms | 0.109–0.119 ms |
| Monzone station (-494, 437), no water | 1280×720 | 0.000–0.003 ms | 0.017–0.021 ms |
| Monzone station | 3840×2160 | -0.002–0.004 ms | 0.021–0.024 ms |
| Sarzana (-13599, -5397), no water | 1280×720 | -0.005–0.016 ms | 0.012–0.018 ms |
| Sarzana | 3840×2160 | -0.022–-0.004 ms | 0.011–0.025 ms |
| The Magra by Aulla (-13281, 6491) | 3840×2160 | 0.240–0.247 ms | 0.122–0.142 ms |
| A lake (625, 20232) | 3840×2160 | 0.141–0.164 ms | 0.094–0.116 ms |
| Sarzana's river (-13709, -5158) | 3840×2160 | 0.102–0.115 ms | 0.119–0.120 ms |
| Monzone's river (-483, 370) | 3840×2160 | 0.104–0.116 ms | 0.149–0.219 ms |

- **A narrow river between banks gains nothing.** Its rays meet a bank after a few texels, so they
  try blocks they cannot step over: at Monzone's the mirror costs 0.03–0.12 ms more at 3840×2160.
- **A vertex stage that reads the scene's target costs about 0.2 ms a frame.** The first blocks (2 × 8
  texels, 2026-12-25, measured then on a CPU renderer only) sampled its alpha there, to write none
  where little water was in view. On the M5 Pro they cost 0.19–0.27 ms at Monzone station and
  Sarzana, with no water in view, and 0.37–0.41 ms at the Magra's mouth, more than the march alone.
  With no texture read there, writing no block and writing them all cost the same (0.039 ms each at
  Monzone station, in one run under load).
- **The heights were chosen at the Magra's mouth at 3840×2160**, where the march alone cost 0.25 ms:
  2 × 8 blocks alone 0.18 ms, 2 × 16 alone 0.14 ms, 4 and 32 rows 0.11 ms, 4 and 16 rows 0.13 ms,
  4 and 64 rows 0.15 ms, and 2, 8 and 32 rows 0.11 ms, but 0.03 ms dearer than 4 and 32 at Monzone's
  river. Blocks 4 texels wide cost more than 2 at both.
- **The frame is the same to the byte** as the texel march's, in all 648 frames compared (538 with
  something mirrored): the Magra's mouth, Monzone station, two reaches of Monzone's river, Sarzana
  and its river, Aulla and the Magra by it and a lake, at noon, in fog at 07:45 and a storm at 23:00,
  at headings 0, 0.7, 2.1 and 4, at all three zooms, at 1280×720 and at 1003×617.
- **The step has to add the stride as the march does.** A prototype that jumped by the stride times 8
  drew 18 pixels differently, by up to 12 of 255, at Monzone (-483, 370), heading 2.1. The water's
  depths round, so level water's ray drifts too, there by 0.007 texel a step; after 69 steps the
  march's ray stood at column 138.9999 and the jumped one at 139.0002, and the two met neighbouring
  texels. On that frame's depths, worked through in 32-bit floats, 14 rays met another texel with
  the product, and none with the additions.

## Weather detail

Weather detail was measured on 2026-12-19, before the review fix in 9d75393a (an alpha and an
outline test in the splashes' early exit, no texture tap), with the same Chrome, machine and lever
as the water reflections, a storm at noon held (the rain the splashes need), the game paused: GPU time for one
`view.render`, the median of 24 rounds of 30 frames at 1280×720 and 12 at 3840×2160, the six sets
taking turns in one page, at the same three spots.

| Spot | Size | Low | Medium | High | Ultra | High, detail Off | High, detail Low |
|---|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.406 ms | 0.485 ms | 0.584 ms | 0.593 ms | 0.545 ms | 0.579 ms |
| Sarzana | 1280×720 | 0.405 ms | 0.787 ms | 0.947 ms | 0.980 ms | 0.931 ms | 0.956 ms |
| The Magra's mouth | 1280×720 | 0.445 ms | 0.778 ms | 2.447 ms | 2.449 ms | 2.443 ms | 2.458 ms |
| Monzone station | 3840×2160 | 1.135 ms | 1.489 ms | 1.639 ms | 1.683 ms | 1.638 ms | 1.701 ms |
| Sarzana | 3840×2160 | 1.655 ms | 1.502 ms | 1.673 ms | 1.630 ms | 1.676 ms | 1.680 ms |
| The Magra's mouth | 3840×2160 | 1.837 ms | 1.607 ms | 3.062 ms | 3.028 ms | 3.048 ms | 3.092 ms |

- **The splashes cost at most 0.04 ms** (Monzone station at 1280×720, High against High with the
  detail Off), and within the noise elsewhere: the hash comes first, and only the 5% of cells
  that splash read their slopes. The paused frame lays no trails, so the table times the splashes
  alone; the trails draw at most 4,096 more quads and 256 more puffs in programs the frame
  already runs.
- **Low is quicker than High** at every spot and size. Ultra costs no more than High in a storm:
  the overcast skips the shadow pass, Sharp's 4096 map included.

With the switch off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station at
noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false,weatherDetail=off`).
That lever draws both views with the page's materials, so it cannot see the actors' new alpha:
the merge-base's actor materials swapped onto the paused scene's opaque actor meshes drew 0
pixels differently with Weather detail Off, today's set and High's, at the same four spots as
the water reflections' materials check, at noon, 16:15 in rain, 23:00 in a storm, noon in rain
and 07:45 in fog (40 frames). At High in rain they differed at Monzone station by 267–477
pixels: the splashes the merge-base's material let land on the actors there.
Across 28 previews (Monzone's Via delle Cave bridge, a Sarzana canal, the Magra's mouth and
Aulla, at noon, 16:15 and 23:00 in clear weather and rain, and at 07:45 in fog), the switch
changed the frame only in the rain, by single texels on the ground and roofs, and on the water
only where it mirrors nothing.

`pnpm perf` on the production builds, the branch's (before the review fix in 9d75393a, which
adds no load work) and the merge-base's in turns, three runs each, while other work kept the
machine's load average at 13–26:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.61–0.68 s (0.61–0.63) | 16.7–16.8 ms (16.7) | 146 MB (145) | 4.929 MB (4.927) |
| Phone at Medium | 5.96–6.43 s (5.93–6.20) | 16.8 ms (16.8) | 148–149 MB (147–148) | 4.929 MB (4.927) |

- **The desktop holds every budget.**
- **The phone's first frame passed its 6 s budget in 2 runs of 3 on each build** under that load
  (the water reflections' runs read 5.63–5.78 s): the merge-base's too, so this slice did not
  cause it. Its longest load task held (167–172 ms against 167–183 ms), as did every other phone
  number.

## Frames timed alone

Timing each frame alone (2026-12-19, the same Chrome, machine and lever, seed 42, dev server, a
clear noon held, the game paused behind the settings) puts Low below High everywhere, Monzone
station at 3840×2160 included. Until this date the frames lever timed 30 frames queued back to
back. ANGLE's Metal timer adds up the GPU spans of the command buffers inside a query
(`QueryMtl.mm`, `mtl_command_buffer.mm` in ANGLE), and a frame queued behind another overlaps it
on the GPU, so its span takes in its neighbour's work. At Monzone station at 3840×2160, 30 queued
frames of High with Shadows Off took 0.497 ms a frame from the first draw to the last read back,
while their queries added up to 1.633 ms a frame. The lever now drains the GPU after each timed
frame with a 1 px read back, as the game draws one frame a display refresh. High against High
with Shadows Off there, 12 rounds of 30 frames in turns in one page:

| Timing | High | High, Shadows Off |
|---|---|---|
| Queued (the lever before) | 1.012 ms | 1.633 ms |
| Each frame alone (the lever now) | 0.836 ms | 0.620 ms |
| Wall time of a draw and a read back | 1.833 ms | 1.393 ms |

- **Skipping the shadow pass is what read dearer.** Off's three parts timed apart: the pass
  skipped alone read 1.716 ms queued against High's 1.020 ms; the map's darkening at 0 and the
  blob shadows each read within 0.007 ms of High. Timed alone, the skipped pass saves 0.21 ms.
- **The lever's two views still read apart, so compare sets within one view.** At Low both draw
  the same frame byte for byte. At Monzone station at 3840×2160 the merge-base's view and the
  page's read 1.456 and 1.222 ms queued, and 0.532 and 0.526 ms timed alone. Across the three
  runs below, timed alone, the page's view reads from 0.02 ms quicker to 0.13 ms slower. At the
  other sets the merge-base's view reads lower still: the lever copies only the post pass's
  cells into it, so its depth effects and bloom stay off.

The presets timed alone, the median of 24 rounds of 30 frames at 1280×720 and 12 at 3840×2160,
the five sets taking turns in one page, load average 3–4:

| Spot | Size | Low | Medium | High | Ultra | High, Shadows Off |
|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.497 ms | 0.904 ms | 0.882 ms | 0.869 ms | 0.474 ms |
| Sarzana | 1280×720 | 0.343 ms | 0.719 ms | 0.560 ms | 0.726 ms | 0.412 ms |
| The Magra's mouth | 1280×720 | 0.139 ms | 0.342 ms | 0.839 ms | 0.932 ms | 0.585 ms |
| Monzone station | 3840×2160 | 0.524 ms | 0.811 ms | 0.845 ms | 0.969 ms | 0.626 ms |
| Sarzana | 3840×2160 | 0.381 ms | 0.705 ms | 0.741 ms | 0.955 ms | 0.458 ms |
| The Magra's mouth | 3840×2160 | 0.287 ms | 0.476 ms | 0.967 ms | 1.038 ms | 0.662 ms |

- **Low is quicker than High at every spot and size**, here and in two more runs taken while
  other work kept the load average at 6–11: by 0.15 ms at the least (Sarzana at 1280×720, 0.467
  against 0.619 ms).
- **Shadows Off is quicker than Normal everywhere**, in all three runs: 0.15–0.41 ms below High
  in this one.
- **Sharp shadows cost at most 0.21 ms**, Ultra against High.
- **Runs differ by up to 0.77 ms under load** (Medium at Monzone station at 3840×2160: 0.811,
  1.037 and 1.578 ms), so compare sets only within one run. Medium read above High at Sarzana at
  1280×720 in this run, and below it in the other two and in a separate page with the presets in
  both orders (0.390 and 0.375 against 0.414 and 0.438 ms).
- The tables above keep their numbers as measured, queued.

The heap cut (slice 10) changes no draw call, buffer or program: its figures are under [Start-up
budgets](start-up-budgets.md). With every new switch off, `pnpm playtest frames` is byte-equal to the
merge-base at Monzone station at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45.

The ground cover (slice 11) has its lay time, GPU time, heap, budgets and slowest frame in
[Ground cover](render-ground-cover.md)'s Cost bullet. With its switch off, `pnpm playtest frames` is
byte-equal to the merge-base (42902076) at Monzone station at noon, Sarzana in a storm at 23:00
and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false,weatherDetail=off,groundCover=false`;
2026-12-19, run again after its review's fixes, which test the cover's alpha in the post pass and
draw it after the x-ray).

The ambient life (slice 12) has its gathering, GPU time, heap and budgets in its Cost bullet under
`DrawEffects` ([Rendering](render-schedule.md)). With its switch off, `pnpm playtest frames` is byte-equal
to the merge-base (a5a12195) at Monzone station at noon, Sarzana in a storm at 23:00 and Aulla in
fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false,weatherDetail=off,groundCover=false,ambientLife=false`;
2026-12-20).
