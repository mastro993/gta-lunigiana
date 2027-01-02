---
status: accepted (2026-12-19)
---

# Ground cover is placed per chunk while its switch is on, its buffers left on the GPU

Amended (2027-01-02, issue #491): the start heap has no limit any more ([Start-up
budgets](../architecture/start-up-budgets.md#the-ceilings)). The decision stands as built; the
150 MB below no longer argues against an option that keeps its arrays on the heap.

Ground cover (grass tufts, flowers and stones, [spec](../specs/graphics-quality.md)) puts thousands
of small shapes on the ground in view, and the start heap stood at 148–149 MB of its 150 MB budget
on the phone at Medium (PR #259). We decided that each chunk lays its own ground cover when it
builds, from what its terrain draws (each 4 m cell's land cover, and bare rock on steep
triangles) on a lattice keyed to the region's anchor, as the terrain's colour patches are, so a
chunk's cover is the whole-map build's cut (the render standards' streaming rule); that a spot on
an at-grade carriageway, the track bed, a river line's drawn water or inside a building gets none,
each by a test that reads no live state; that each kind is one instanced draw per chunk whose
per-instance array leaves the heap once three has uploaded it, as the tree models' arrays do
(`onGpu` in `src/render/tree-models.ts`); and that the world builds the cover only while the
Ground cover switch is on: when it turns on, for every chunk in memory at once behind the paused
Settings dialog, or over the next frames within the chunks' 4 ms in play, and dropped when it
turns off. A preset with the switch off (Low, Medium) then holds no byte of it, and after a lost
WebGL context it builds again with the chunks, which drop their own arrays once uploaded too
(the spec's heap cut, slice 10).

## Considered

- **One field round the camera, placed on the GPU** (the instance number picks a world-locked
  cell, a hash its spot, and the vertex shader reads the ground's height and cover from a top-down
  render of the chunks round the focus): no per-tuft data on the CPU at all, but a new pass and
  target, roads, decks and roofs to mask out of it, a field edge that moves with the player, and a
  height that is the top-down render's rounding rather than the terrain's triangle. Kept as the
  fallback if the chunks' build time breaks the 4 ms a frame they share.
- **Tufts baked in the map's tiles**: every look change (density, which covers grow flowers)
  becomes a rebuild of every region, and the tiles grow toward their 0.7 MB limit, against
  [ADR 0005](0005-buildings-carry-a-type.md)'s reasoning for recipes over stored choices.
- **Painted in the terrain's fragment shader** (world-locked speckles of lighter grass, flower
  dots): no geometry and no heap, but flat: nothing stands up from the ground, so a slope's skyline
  and the ground beside a wall look as they do today.
- **Arrays kept on the heap**: no restore path is needed, but a meadow chunk's 8,000 tufts at
  16 bytes each hold 128 KB, about 2 MB over the chunks in reach, which the heap reading counts.

Revisit when the game moves to three's WebGPU renderer, whose compute shaders make the field round
the camera cheap, or when a chunk's ground cover takes more than 1 ms to lay.
