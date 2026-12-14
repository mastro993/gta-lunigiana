---
status: accepted (2026-12-14)
---

# Effects run in our own post chain at texel resolution, read normals from depth and are switched by uniforms

The graphics effects ([spec](../specs/graphics-quality.md)) need screen-space passes, and the post pass ran once per device pixel (9 to 64 times per texel). We decided that the post pass renders at texel resolution into a 32-bit float target, a present pass upscales it with the limit and the sRGB step, and the effects join that chain, each locked to the world's texels: ambient occlusion, edge highlights, splashes and reflections read normals rebuilt from the depth texture (exact per face under the orthographic camera and flat shading), water marks its mirror share in the target's alpha, and every switch is a shared uniform cell, so no material writes a second buffer, no switch compiles a shader, and with every new switch off the frame stays today's to the byte wherever the browser renders to a 32-bit float target.

## Considered

- **three's `EffectComposer` with its addons** (`GTAOPass`, `SAOPass`, `UnrealBloomPass`, `SMAAPass`): each pass renders the scene again or needs a normal pass, works at full resolution unless told otherwise, blurs its result across texels, and `UnrealBloomPass` expects tone mapping; the existing pass already holds the camera's exact world point per texel.
- **A normal buffer through multiple render targets**: exact normals, but every material drawn into the target (the unlit glow, fire, rain, bolts, x-ray and smoke included) would have to write the second output, a new program key each; flat shading makes the depth's normals exact on every face, and only a texel on an edge, where the outlines already draw, differs.
- **A HalfFloat target for the graded image**: half the memory, but its rounding moves the 8-bit output by a step on some texels, so "every new switch off is today's frame" could not be checked byte for byte.
- **`#define`s per switch, the shaders compiled again on a change**: the leanest shader per setting, but a hitch on every change and against the render standards' rule that the weather and the lights never recompile a program.
- **Planar reflections for the water**: a second render of the scene, and the rivers' surfaces stand at their own levels (`uRiverStage`), not one plane.

Revisit when the game moves to three's WebGPU renderer (its node post chain replaces this one), or when an effect needs exact normals on edges that depth cannot give.
