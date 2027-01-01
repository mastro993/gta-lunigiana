# Rendering: felled trees and wildfires

How a blast moves, fells and burns what stands round it. The rules are the sim's
([What a blast does to the land](../gameplay/wildfire.md)). Everything here moves by sim time, so it
stands still while the game is paused, and none of it adds a light.

## What bends and flies

- **The shove** (`src/render/sky/shoves.ts`). Each blast throws the crowns and the tufts of grass
  within 32 m away from it as its shock passes at 70 m/s: up to 2.6 m at a tall crown's top beside
  it, swinging back and forth until it rests, within 4 s. The vertex shaders work it out from the
  last eight blasts' places and ages (`blastShove` in `TREE_SWAY`, `src/render/sky/sway.ts`), so a
  whole wood moves with nothing done on the CPU.
- **What flies** (`src/render/blasts/scenery.ts`). Trees within 15 m shed leaves in their season's
  colour, none when bare. A fence the blast takes goes off in rails and lumps of its kerb, which
  bounce and lie 9–16 s; a hedge goes in leaves.

## Felled trees

`FelledTrees` (`src/render/felled.ts`) lays each felled tree down where its chunk drew it. It
rewrites that one instance's matrix: turned about the break, 0.45 m over the ground, and its trunk
cut there. So the tree keeps its kind, season and snow, and its chunk is not built again.

- It falls away from the blast, slowly at first and then faster, in 0.35 s + 0.42 s for each √m of
  its height (1.9 s for a 13.5 m tree), and bounces once. It comes to lie along the slope on its
  crown, which gives a quarter of its width.
- A splintered stump stands where each of the last 256 in the built chunks fell. Outside them a
  felled tree is not drawn and reads no ground.
- A felled tree hides nobody from the camera (`World.down`, which the see-through cut reads) and
  sheds no leaves in a later blast.
- A tree is found in its chunk by its seed, which `TreeMesh` keeps beside its instances. A chunk
  built while a tree lies takes it as it lies. When the breach mends, the matrix it stood with goes
  back.

## Burnt ground

`src/render/sky/burns.ts` writes the sim's cells into one 256 × 256 texture, a texel a cell: how
charred it is (red) and how it glows (green). It repeats every 1,024 m, past twice what burns round
the player, and is written at most every 0.1 s, and only while something changes. The materials read
it where they stand:

- the terrain chars to black earth and grey ash along a ragged edge, and glows where it burns;
- the grass and flowers burn down to a quarter of their height;
- a broadleaf loses its leaves face by face and blackens, and an evergreen's crown draws in to a
  charred spindle. Their shadows follow.

## Flames and smoke

`WildfireView` (`src/render/wildfire.ts`) draws the burning cells within the view's reach: 12
tongues a cell, low-poly and yellow at the foot to red at the tip, as high as the land cover burns
(1.2 m on grass, 3 m in woods). They lean downwind, let go of the ground and shrink away. A tongue's
place and moment come from its cell and the sim time alone, so no state is kept for it. The smoke is
a pool of 420 puffs of its own (`Smoke`).

## Measured

Headless Edge on Windows, High, 1920 × 1080, 1 January 2027. A wood with 238 cells burning (2,856
tongues and 416 puffs) took 2.8 ms a frame to draw against 2.7 ms with the fire hidden, and 0.3 ms
to move. With 73 cars blowing up in that wood within 10 s, while a video was encoded, a frame took
17.4 ms at the median (the browser's refresh) and 19.6 ms at the 95th percentile.
