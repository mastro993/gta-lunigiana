---
status: accepted (2026-12-30)
---

# The picture is about 540 texels tall, and shows the same ground in every window

The scene rendered about 270 texels tall, so a person was about 12 texels tall on foot. We decided to render it about 540 texels tall, still enlarged nearest-neighbour by a whole number of device pixels, at least 2 so that the pixels always show. The texels a metre follow the picture's height, so the view shows 33.75 m of height on foot, 45 m in a car and 54 m above 16 m/s in any window. What the player reads by its size (the see-through circle, the bloom, the water's mirror, rain, snow, bolts, fireflies) keeps its size in metres; the outlines and the edge highlights stay one texel wide and get finer. The look replaces the one before it, with no setting for the old size. It reverses one line of [ADR 0010](0010-graphics-presets-of-switches.md), which rejected a higher internal resolution.

## Considered

- **Staying at 270 texels**: keeps every tuned size, but the art cannot show more than it does now.
- **Full resolution with soft shadows** (the "scale model" prototype) and **full resolution with ink lines and flat tones** (the "ink and colour" prototype): both leave the pixels behind. The first drew a 1080p frame in 6.2–8.5 ms and the second in 3.4–5.1 ms, against 1.1–1.9 ms for this one (M5 Pro, unoptimised prototypes). The second also lost the night's contrast.
- **A resolution setting**: every size tuned by eye would have to be judged twice.
- **Fixed zooms, twice today's**: the whole-number upscale rounds more coarsely at 540 texels, so a 1366×768 window would show 48 m of height on foot instead of 32 m, and more ground at speed than the spawns keep clear.

Revisit when screens under 700 device pixels tall become common, since the 2-pixel floor leaves them under 350 texels.
