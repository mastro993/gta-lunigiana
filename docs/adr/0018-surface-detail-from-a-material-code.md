---
status: accepted (2027-01-01)
---

# Surface detail is worked out in the shader from a material code, with no textures

Every lit face is one flat colour, so by day most of a town's frame is flat fill. We decided that each vertex of the lit static meshes carries a material code, and that the surface shader draws that material's pattern (tile rows, stone courses, worn plaster, grain, leaf clumps) from the code and the face's place in the world, as one or two hard steps of its own colour, behind one uniform. Patterns are sized to read at the 10–16 texels a metre a 1080p window draws, so a tile row may be drawn wider than a real one, which is about 0.25 m.

## Considered

- **Texture atlases**: real photographs of stone and tile, but every mesh would need UVs, the start would download them, and minified to 10–16 texels a metre they turn to noise or need the blur the pixel look rules out.
- **Guessing the material from the vertex colour**, as the prototype did: no new data, but a shutter and a shaded wall share colours, and any palette change breaks it.
- **A material per surface kind**: exact, but each is a program and a draw call more per chunk.
- **Modelled detail** (tiles and stones as geometry): under a texel deep, it would only feed the outlines.
