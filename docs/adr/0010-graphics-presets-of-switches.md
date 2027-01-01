---
status: accepted (2026-12-14)
---

# Graphics quality is four presets over one switch per effect, picked by device and changed only by the player

Amended (2026-12-19, issue #224): ground cover and ambient life join the set after a cut of the start heap, as two switches, Ground cover (on at High and Ultra) and Ambient life (on from Medium); chimney smoke is dropped, since no building has a chimney yet ([ADR 0013](0013-ground-cover-is-laid-per-chunk-while-on.md)).

Amended (2026-12-30): the internal resolution is about 540 texels tall ([ADR 0016](0016-a-picture-540-texels-tall.md)). The other rejections below stand.

Amended (2027-01-01, #326): Surface detail joins as a switch of its own (on from Medium; [ADR 0018](0018-surface-detail-from-a-material-code.md)). Chimney smoke, dropped on 2026-12-19 for want of chimneys, joins Ambient life with swifts and gulls, as the historic houses have had chimneys since #162. Footprints, exhaust and breath join Weather detail. What corrects or completes a look every preset draws (the overcast light, the roads' surfaces, the ground's edges, the crowns, the windows, the swell, brake lights, crash debris, wakes) takes no switch.

The game had one look on every machine. We decided that Settings holds a Graphics section with four presets (Low, Medium, High, Ultra) over one switch per effect, that the first launch picks Medium on a coarse pointer and High elsewhere, that only the player changes it, and that the new effects are on by default by the presets' columns (Medium the cheap ones, High the rest), so a weak computer gets out with one click and a strong one gets the richer look by default ([spec](../specs/graphics-quality.md)). Every effect stays in the settled pixel look: computed at texel resolution, upscaled nearest-neighbour, with hard shadows.

## Considered

- **Lowering the quality by itself** when frames run slow (one preset down after 10 s under 50 fps): rejected by the user (2026-12-14); the player alone changes it.
- **The new look off by default**, the effects opt-in: rejected by the user (2026-12-14); each effect's PR shows before/after previews instead, and the user can veto its default there.
- **Ground cover and ambient life** in this set: moved to a follow-up issue by the user (2026-12-14), since the start heap stands at 144–146 MB of its 150 MB budget.
- **Antialiasing (FXAA, SMAA, MSAA, TAA)**: smooths the texel edges the nearest-neighbour upscale keeps sharp on purpose, and TAA ghosts on a camera that snaps to the texel grid.
- **Soft shadows (PCF, PCSS)**: soft edges against hard pixel art; `BasicShadowMap` was chosen for its hard edge.
- **A higher internal resolution**: changes the settled texel size (about 270 texels tall) and every threshold tuned to it; a lower one saves little once the post pass runs per texel.
- **Depth of field, tilt-shift, motion blur, film grain, chromatic aberration**: blur across the texel grid or add noise finer than a texel.
- **Filmic tone mapping (ACES, AgX)**: repaints the settled noon, which the post pass leaves exactly as drawn at exposure 1.
- **Lens flare and screen-space god rays**: the camera looks down at 30°, so the sun is never on screen; the sun shafts march the shadow map in the fog instead.

Revisit when a real phone (issue #178) cannot hold 60 fps at Medium, or when an effect needs a level past on and off beyond Shadows and Weather detail.
