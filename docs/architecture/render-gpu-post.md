# GPU measurements: presets and post effects

Measured in headless Chrome (ANGLE Metal, 1280×720, seed 42, dev server), against `main` before
the day cycle:

| Measure | Day cycle | Before |
|---|---|---|
| "Press any key", warm server | 686–751 ms over 8 loads | 687–828 ms over 4 loads |
| programs at ready / after 60 s | 16 / 16 | 10 / 10 |
| JS heap after GC, after 60 s | 99.3 MB, a night storm | 97.2 MB, a clear noon |
| draw calls a frame (scene and blit) | 40, a night storm | 52, noon |
| 60 s of frames | 60 fps, worst 16.8 ms: a settled storm at 23:00, 5 mm/h, lamps on, 10 flashes with bolts | 60 fps, worst 16.8 ms: a clear noon |

A four-minute night drive in the storm also held 60 fps with no frame over 16.8 ms. In Node, 83
chunk builds swept through Monzone take 0.92 ms on average and 2.6 ms at worst, against 0.88 and
2.3 ms before the glow and water meshes and the lamps. With the rivers' level and current (the
water ribbons over the whole bed, with their own attributes), the 121 chunks within 640 m of Monzone
station build in 0.40 ms on average and 2.05 ms at worst, against 0.38 and 1.59 ms before (Node,
the third pass); a minute of a spate on the Lucido with the player swimming in it holds 60 fps
with no frame over 16.8 ms, 19 programs and 72 draw calls (headless Chrome, seed 1).

## Post pass per texel

Running the post pass once per texel instead of once per device pixel (2026-12-14, headless
Chrome, ANGLE Metal, seed 42, `pnpm playtest frames` against `main` at fd63b268, the GPU's own
time per frame by `EXT_disjoint_timer_query_webgl2`, median of 5 rounds of 30 frames) kept every
frame byte for byte and cut the frame's GPU time:

| Spot | 1280×720 (scale 3) | 3840×2160 (scale 8) |
|---|---|---|
| Monzone station, clear noon | 0.875 → 0.537 ms | 3.80 → 2.05 ms |
| Sarzana, a storm at 23:00 | 0.679 → 0.359 ms | |
| Aulla, valley fog at 07:45 | 1.396 → 0.693 ms | 5.83 → 2.22 ms |

`pnpm perf` on the production build held every start-up budget: the desktop's first frame 0.65 s,
p95 16.7 ms, heap 147 MB; the phone's first frame 5.76 s, p95 16.8 ms, heap 149 MB.

## The presets

The graphics presets (2026-12-15, headless Chrome 159, ANGLE Metal, an M4 Pro, seed 42, dev
server, a clear noon held, the game paused behind the settings) cost this much GPU time for one
`view.render`, by `EXT_disjoint_timer_query_webgl2`: the median of 24 rounds of 30 frames, the
four presets taking turns in one page. The frames lever times one preset a run, and the GPU's
clock between runs moves more than the 0.1 ms between Low and High.

| Spot | Size | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.533 ms | 0.502 ms | 0.508 ms | 2.434 ms |
| Sarzana | 1280×720 | 0.195 ms | 0.272 ms | 0.273 ms | 2.297 ms |
| Monzone station | 3840×2160 | 1.953 ms | 1.893 ms | 1.891 ms | 3.427 ms |
| Sarzana | 3840×2160 | 1.695 ms | 2.005 ms | 1.975 ms | 3.523 ms |

Round by round, Low against High:
- **Sarzana:** Low is 0.08 ms quicker at 1280×720, quicker in 23 rounds of 24. At 3840×2160 it is
  0.26 ms quicker, in 16 of 24.
- **Monzone station:** a tie, Low 0.04 and 0.03 ms slower, quicker in only 10 and 11 of 24.
  - Timed alone, Low is quicker there today (Timing each frame alone, at the end of this
    section). Queued timing turns the result over only at 3840×2160: today it reads Shadows Off
    quicker at 1280×720 too, so what made these runs tie is not known.
  - Medium against High (the same switches before the depth effects) puts the noise at about
    0.03 ms.
  - Off still samples the map in every lit program: only `shadow.intensity` drops to 0, so
    nothing compiles.
  - The blob shadows add one draw.

Timed queued, Sharp's 4096 pass read 1.5–2.0 ms more than Normal's everywhere; timed alone it
costs at most 0.21 ms more (Timing each frame alone, at the end of this section). It also takes
96 MB more of graphics memory in Chrome's GPU process (macOS `footprint`: 195 → 291 MB), back to
195 MB at Off or Normal.

With Shadows Normal, `pnpm playtest frames` is byte-equal to the merge-base at three spots:
Monzone station at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45.

`pnpm perf` on the production build held every budget, three runs each, the merge-base's build
taking turns with it in one Chrome:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.60–0.62 s (0.59–0.64) | 16.7–16.8 ms (16.7–16.8) | 143–144 MB (143–145) | 4.880 MB (4.878) |
| Phone at Medium | 5.62–5.72 s (5.61–5.63) | 16.8 ms (16.8) | 145–146 MB (146) | 4.880 MB (4.878) |

The very first desktop run after the two builds took 1.29 s to its first frame. A fresh Chrome
with either build first did not repeat it.

## Depth effects

The depth effects (2026-12-16, the same Chrome, machine and lever, a clear noon held, the game
paused behind the settings, load average 8–9) cost this much GPU time for one `view.render`: the
median of 24 rounds of 30 frames, the four sets taking turns in one page, Shadows Normal in each.

| Spot | Size | Both off | Edge highlights | Ambient occlusion | Both |
|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.424 ms | 0.450 ms | 0.460 ms | 0.473 ms |
| Sarzana | 1280×720 | 0.351 ms | 0.415 ms | 0.469 ms | 0.502 ms |
| Monzone station | 1920×1080 | 0.476 ms | 0.519 ms | 0.548 ms | 0.551 ms |
| Monzone station | 3840×2160 | 1.043 ms | 1.411 ms | 1.536 ms | 1.697 ms |
| Sarzana | 3840×2160 | 1.799 ms | 1.970 ms | 2.102 ms | 2.173 ms |

- **The work is the same at every size.** 1920×1080 and 3840×2160 drew the same 480×270 texels
  when these were measured, at 270 texels tall; at 540 both draw 960×540.
  Timing each `renderer.render` alone (12 rounds of 20 frames, Monzone), the effects add the same
  at both sizes: 0.11 ms (edges), 0.17 ms (AO) and 0.22 ms (both) to the post pass, and 0.03–0.05
  ms to the scene pass for the wider margin.
- **How much of that a whole frame shows depends on its size.** The whole frame shows 0.075 ms of
  it at 1920×1080 and 0.63 ms at 3840×2160. Reversing the sets' order gave 1.080, 1.433, 1.598
  and 1.707 ms at 3840×2160. These frames were queued back to back. Timed alone (Timing each
  frame alone, at the end of this section; 2026-12-19, 12 rounds, load average 6–8), both effects
  add 0.076 ms at 1920×1080 and 0.185 ms at 3840×2160.
- **Sarzana costs more than Monzone at 1280×720.** Its roofs, walls and kerbs put more texels next
  to a step that falls away, and only those texels work out a neighbour's normal.
- **Compare numbers only within the page's own view.** At 3840×2160 the merge-base's view,
  timed first in each round, read 0.19–0.30 ms slower than the page's for the same frame (both
  effects off). At 1280×720 the two agree within 0.004 ms. Timed alone, the gap changes side and
  stays up to 0.13 ms (Timing each frame alone).

The presets in turns (1280×720 over 24 rounds, 3840×2160 over 12):

| Spot | Size | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.481 ms | 0.448 ms | 0.471 ms | 2.116 ms |
| Sarzana | 1280×720 | 0.254 ms | 0.505 ms | 0.685 ms | 2.634 ms |
| Monzone station | 3840×2160 | 1.421 ms | 1.474 ms | 1.851 ms | 3.495 ms |
| Sarzana | 3840×2160 | 1.770 ms | 2.053 ms | 2.218 ms | 3.994 ms |

- **Low is quicker than High** at Sarzana (by 0.43 ms at 1280×720) and at both spots at
  3840×2160 (by 0.43 and 0.45 ms).
- **At Monzone station at 1280×720 the two tie.** Three runs read Low 0.481, 0.479 and 0.415 ms
  against High 0.471, 0.481 and 0.469 ms. The merge-base's own Low read 0.50–0.54 ms there against
  its High 0.42 ms. Timed alone today, Shadows Off is quicker there; queued timing today reads
  it quicker at 1280×720 too, so what made these runs tie is not known.
- **The effects add little to Medium and High there:** 0.026 ms with edge highlights alone, 0.049
  ms with both.
- **The edge test's early-out cut the cost.** The edge test checks that a neighbour falls behind
  the texel's face before it works out that neighbour's normal. That cut Sarzana at 1280×720 from
  0.651 to 0.505 ms at Medium and from 0.769 to 0.685 ms at High, with every frame unchanged.

`pnpm perf` on the production build held every budget, three runs each, the merge-base's build
taking turns with it in one Chrome:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.62–0.63 s (0.62–0.63) | 16.7–16.8 ms (16.7) | 145–146 MB (145–146) | 4.903 MB (4.901) |
| Phone at Medium | 5.64–5.65 s (5.63–5.66) | 16.7–16.8 ms (16.7–16.8) | 147 MB (147) | 4.903 MB (4.901) |

With both effects off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station
at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false`), and at Low in every run above.

## Distance haze and golden hour

Distance haze and the golden hour (2026-12-17, the same Chrome, machine and lever, a clear noon
held, the game paused behind the settings, load average about 9) cost this much GPU time for one
`view.render`: the median of 24 rounds of 30 frames, the six sets taking turns in one page.

| Spot | Size | Low | Medium | High | Ultra | High, no distance haze | High, no golden hour |
|---|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.387 ms | 0.609 ms | 0.632 ms | 0.814 ms | 0.634 ms | 0.633 ms |
| Sarzana | 1280×720 | 0.192 ms | 0.314 ms | 0.448 ms | 2.628 ms | 0.411 ms | 0.387 ms |
| Fosdinovo | 1280×720 | 0.859 ms | 1.349 ms | 1.370 ms | 1.509 ms | 1.368 ms | 1.372 ms |
| Monzone station | 3840×2160 | 0.648 ms | 0.909 ms | 0.952 ms | 1.980 ms | 0.948 ms | 0.950 ms |
| Sarzana | 3840×2160 | 1.403 ms | 2.011 ms | 2.253 ms | 4.234 ms | 2.204 ms | 2.227 ms |
| Fosdinovo | 3840×2160 | 1.104 ms | 1.594 ms | 1.669 ms | 1.833 ms | 1.672 ms | 1.671 ms |

- **Neither effect costs more than the noise.** At Monzone station and Fosdinovo, High with one of
  them off reads within 0.004 ms of High at both sizes. At Sarzana the gaps reach 0.06 ms, but
  its High itself moved by 0.05 ms between two runs of the same sets (0.497 ms, then 0.448 ms at
  1280×720). Each effect is one branch on a uniform and a few operations per texel of the post
  pass, which works out the depth past the focus plane already.
- **Low is quicker than High everywhere:** by 0.25–0.51 ms at 1280×720 and by 0.30–0.85 ms at
  3840×2160.
- **The merge-base's column is not a preset's cost.** The lever copies the page's post cells to
  the merge-base's view once, at the first set (Low), and the depth effects' switches not at all,
  so only the page's numbers are given.

`pnpm perf` on the production build held every budget, three runs each, the merge-base's build
taking turns with it in one Chrome (before lamps were spared the twilight's blue, which adds a
`smoothstep` and a `mix` to the post pass):

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.63–0.65 s (0.64–0.67) | 16.7–16.8 ms (16.7) | 146 MB (146) | 4.921 MB (4.920) |
| Phone at Medium | 5.71–5.75 s (5.70–5.71) | 16.7–16.8 ms (16.8) | 149 MB (148–149) | 4.921 MB (4.920) |

With the new effects off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station
at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,goldenHour=false`), and at Low in every run above.

## Bloom

The bloom was measured on another machine, so compare its numbers only with each other: headless
Edge 159 on Windows, ANGLE D3D11, an AMD Radeon RX 9070 XT, 2026-12-18, seed 42, dev server, the
game paused behind the settings. GPU time for one `view.render`: the median of 24 rounds of 30
frames at 1280×720 and 12 at 3840×2160, the five sets taking turns in one page, Monzone station
and Fosdinovo at a clear noon, Sarzana at a clear 23:00.

| Spot | Size | Low | Medium | High | Ultra | High, no bloom |
|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.230 ms | 0.400 ms | 0.416 ms | 0.450 ms | 0.376 ms |
| Fosdinovo | 1280×720 | 0.338 ms | 0.547 ms | 0.586 ms | 0.595 ms | 0.527 ms |
| Sarzana, 23:00 | 1280×720 | 0.123 ms | 0.268 ms | 0.292 ms | 0.382 ms | 0.229 ms |
| Monzone station | 3840×2160 | 0.281 ms | 0.438 ms | 0.462 ms | 0.523 ms | 0.422 ms |
| Fosdinovo | 3840×2160 | 0.381 ms | 0.594 ms | 0.589 ms | 0.588 ms | 0.596 ms |
| Sarzana, 23:00 | 3840×2160 | 0.210 ms | 0.295 ms | 0.312 ms | 0.442 ms | 0.283 ms |

- **The bloom costs 0.03–0.06 ms**, High against High without it: 0.040–0.063 ms at 1280×720 and
  0.029–0.040 ms at 3840×2160. At Fosdinovo at 3840×2160 the two read within 0.007 ms, under the
  noise. Its three draws run over the ½ and ¼ grids, so their work does not grow with the screen;
  the present pass adds one texture read per device pixel.
- **Low is quicker than High everywhere:** by 0.17–0.25 ms at 1280×720 and by 0.10–0.21 ms at
  3840×2160.
- **Sharp shadows are cheap here too:** Ultra costs at most 0.13 ms more than High, as on the M4
  Pro once each frame is timed alone (at most 0.21 ms; the M4 Pro's queued 1.5–2.0 ms above came
  from the timing).
- Low is byte-equal to the merge-base at every spot and size of these runs.

`pnpm perf` on the production builds, the branch's and the merge-base's in turns in one Edge:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.76–0.79 s (0.75–0.76) | 16.8 ms (16.8) | 146–148 MB (146) | 4.923 MB (4.921) |
| Phone at Medium | 6.74–6.93 s (6.53–7.17) | 33.3–33.4 ms (33.3–33.4) | 148–149 MB (149–150) | 4.923 MB (4.921) |

- **The desktop holds every budget.** These are two runs each. A third pair ran while the map
  tests were running beside it and read 1.02 s on the branch (0.84 s on the merge-base).
- **This machine's phone breaks the budgets at the merge-base too**, under the 4× CPU slowdown.
  In six runs its first frame and its p95 frame broke them every time, and its longest load task
  (165–261 ms) in five. The branch's numbers lie within the merge-base's spread, except in the
  first pair, which ran beside the map tests (p95 50 ms on the branch, 33.4 ms on the merge-base).
  The phone half of the budgets was last shown on the M4 Pro above.

With the new switches off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station
at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,goldenHour=false,bloom=false`).

## The picture 540 texels tall

Drawing the picture 540 texels tall instead of 270 was measured on the bloom's machine (headless
Edge 159, ANGLE D3D11, an AMD Radeon RX 9070 XT, 2026-12-30, dev server, a clear noon held, the
game paused behind the settings). GPU time for one `view.render`, each frame timed alone: the
median of 12 rounds of 30 frames, the four presets taking turns in one page, the merge-base's view
(270 texels tall) and the branch's showing the same metres. The CPU was fully loaded by other work
during these runs.

| Spot | Size | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| Monzone station | 1920×1080 | 0.160 → 0.318 ms | 0.287 → 0.492 ms | 0.333 → 0.580 ms | 0.458 → 0.697 ms |
| Sarzana | 1920×1080 | 0.118 → 0.244 ms | 0.216 → 0.381 ms | 0.244 → 0.443 ms | 0.417 → 0.611 ms |
| The Magra's mouth | 1920×1080 | 0.108 → 0.257 ms | 0.175 → 0.376 ms | 0.277 → 0.733 ms | 0.362 → 0.797 ms |
| Monzone station | 3840×2160 | 0.231 → 0.386 ms | 0.359 → 0.562 ms | 0.410 → 0.650 ms | 0.534 → 0.771 ms |
| Sarzana | 3840×2160 | 0.187 → 0.312 ms | 0.287 → 0.448 ms | 0.313 → 0.510 ms | 0.488 → 0.686 ms |
| The Magra's mouth | 3840×2160 | 0.178 → 0.325 ms | 0.248 → 0.448 ms | 0.343 → 0.783 ms | 0.424 → 0.866 ms |

- **Four times the texels cost 1.4–2.7 times the time.** Every frame stays under 0.9 ms.
- **The water's mirror grows the most.** Over the open sea, High (Medium with the mirror and five
  more effects) costs 0.36 ms more than Medium at 1920×1080, against
  0.10 ms at 270 texels tall: four times the water texels, each marching up to 512 texels instead
  of 256.
- **The two sizes cost about the same.** 1920×1080 and 3840×2160 both draw 960×540 texels; the
  larger screen adds its present pass.
- The switches compile nothing: `renderer.info.programs.length` stays at 27 over two rounds of the
  four presets, as at the merge-base.

`pnpm perf` on the production builds, the branch's and the merge-base's in turns in one Edge, three
runs each, held every desktop budget:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.76–0.78 s (0.75–1.01) | 16.8–16.9 ms (16.8–16.9) | 138–139 MB (137–138) | 5 MB (5) |

The merge-base's 1.01 s was the first run of the set. Three earlier pairs, run while the CPU was
fully loaded, broke the first frame on both builds (0.93–1.08 s, merge-base 0.98–1.05 s).
