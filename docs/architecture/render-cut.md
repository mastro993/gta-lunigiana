# Rendering: see-through cut

What hides the player from the camera turns to a ghost of itself: the player and the ground they are
heading for show through it, and its shape, its outline and a quarter of its colour stay, a house's
over a solid base of concrete, so the place still reads. Whole obstacles fade so in GTA: Chinatown
Wars and Stardew Valley (the user's choice, 2027-01-02, over the hard-edged circle the cut was
before). In a tunnel the hill goes another way: [the earth section](render-underground.md).

## When

**When** (`SeeThrough` in `src/render/see-through-host.ts`, the lines themselves in
`src/render/sightline.ts`): each frame two sight lines run from the player toward the camera (along
its back axis, 30° up), one 0.4 m over their feet and one 0.1 m under their top (`sight`). Every 2 m
up to 500 m along each they look for terrain over the line, and where they first meet it (past the
tiles in memory on the coarse grid, `farTerrainY`); then every 0.75 m up to 100 m (50 m up) for a
building (inside its walls, under its ridge or its parapet's top: `topOf` in
`src/render/buildings/recipes.ts`, kept by the building's index in the whole map's list once worked
out), a city wall, or a garden wall OSM tags taller than a hedge, it crosses (`crossesWall`, where
it meets the wall's line rather than by steps, as the wall is thinner than one) and a tree crown
(`inCrown` in `trees.ts`: its variant's hull, the planes round each lobe or tier of its crown,
narrowed as its kind is (`narrowing` in `src/render/sky/season.ts`), as its placement turns, leans
and scales it, of the tree's site, `siteAt`, its site shapes included, and size, each tree's site
read once and kept by its seed, across frames, up to 4,096 before they are forgotten at once
(`SITES`); the gaps between a crown's [leaf clumps](render-trees.md#crowns-in-leaf-clumps) count as
crown, 15 to 27% of its picture and up to 37% of a poplar's, so the cut can open on a player seen
through one; a snag hides nothing, nor does a felled tree (`World.down`) or one out of leaf: the
season is the one the trees wore last frame, the sky host's `season`, which `main.ts` hands
`SeeThrough` to read). The buildings (`buildingsIn`) and the trees (`treesIn`) in the box round
those 100 m, 87 m over the ground, are looked up once a line, the trees with `CROWN_REACH`, 13.5 m,
to spare: the widest crown widened and leaning its most. Each is then tested only at the line's
steps near it (`hiddenNear`), a crown placed once for all of them. The lookups read the tiles under
the buildings' 64 m cells, within 151 m of the player along either axis, inside the `STEP_REACH` the
host keeps in memory. Either line blocked turns what blocks it to a ghost over 0.2 s; it stays one
0.4 s after it last hid the player (it does not flicker at a wall's edge) and comes back over 0.2 s.
While they are hidden, the houses are looked for from the middle of the body and from half its reach
either side of it (`housesOn`; 0.6 m on foot, a quarter of a car's length), so the next house of a
row goes before it hides them. In a tunnel nothing is looked for: the [earth
section](render-underground.md) shows them. Under `prefers-reduced-motion` it goes and comes back at
once. When sim time goes back (a state the devtools replay restores), it forgets when the player was
last hidden, so nothing is held gone until the clock catches up. A sight line that nothing blocks
costs 0.016–0.025 ms at the median, two a frame, and one a house or a crown blocks 0.011–0.023 ms;
looking the buildings and the trees up afresh at each step, placing each crown at each, and reading
the terrain all along the far march, they cost 0.19–0.30 ms and 0.023–0.071 ms (Node, 2026-12-26, a
4-core container, 722 lines round each of Monzone, Sarzana and Aulla, 7 rounds in turn). Baldur's
Gate 3 traces from its characters toward the camera the same way.

## What

**What** (`src/render/see-through.ts`) goes, as `cutTaken` tells each fragment how far, 0 to 1:
- a house whole, with its panes, its annexes and its ruin, down to [its base](#the-base). Each
  vertex of a building carries its owner (the building's map id: `ownerOf` in
  `src/render/buildings/piece.ts`) and the ground under it (`owner`), and the houses that hide the
  player stand in 12 uniform cells (`uCutHouses`), the last seen first;
- a tree whole but the lowest 0.5 m of its trunk, when its crown or its trunk covers the player's
  middle on the screen, or comes within 0.6 to 1.8 m of it, and its foot or its crown lies nearer
  the camera (`treeTaken`, on its instance matrix): by the foot alone, a crown over a player beside
  its trunk stayed solid at 5 to 6% of the spots round the spawn that trees hide;
- what belongs to no house (a city wall, a bridge, a lamp, a platform) nearer the camera than the
  player's middle, over 0.5 m above their feet, round them on the screen: all of it within 0.45 of a
  radius, none past the radius, 0.3 of the view's height (10 m on foot, 13.5 m in a car, 16 m above
  16 m/s);
- the terrain, a road or a river round them in the same way, more than `uCutGround` m nearer: 2 m
  (the march's step) short of where a sight line first meets the terrain, measured along the view
  from the body's middle, and at least 1 m; while no terrain hides the player, none goes. The last
  value holds while the ground comes back.

People, animals, vehicles, the marks and the blood never go.

### The base

A ghost keeps its lowest 0.5 m (`BASE`) solid, as the earth section keeps a tunnel's walls: without
it a house left bare ground, and nothing said where it stood. A house's turns to dark concrete as
the house goes (`CUT_BASE` in `src/render/sky/surface-cut.ts`; the user's choice, 2027-01-02, over a
flat slab in the walls' colour): gravel and cracks in the earth section's own grain
(`src/render/underground/grain.ts`), a joint between two pours every 4 m, no snow or rain on it, and
the sky's light alone, since the house's shadow cut it in two.

The walls are cut at that height over the ground along them, so the base climbs a slope with its
house. Its top closes it over the whole footprint (`drawBase` in `src/render/buildings/base.ts`): a
triangle is split wherever the ground stands over 0.25 m above the line between its corners, as the
ground showed through houses on steep slopes, down to 1 m², as a terrace's step under a house never
evens out. The walls and the roof hide it while the house is whole, so it is always drawn, 4 to 9%
of the buildings' triangles round Equi, Aulla, Sarzana and Monzone; a hay barn open to its yard has
none, as its floor is in sight.

## Look

**Two passes.** A frame with a ghost in it is drawn twice (`PixelView.render`, while `uCutOn`): the
world without what goes (`cutSkips`), then only what goes, into a target of its own with its alpha
how far it is gone (`drawGhosts`, `uCutGhosts`). The second pass draws the camera layer
`GHOST_LAYER` alone, the chunks and the trees, under the same lights and the shadows the first has
made; the shadow pass draws the whole world, so the cut moves no shadow. The post pass then lays the
ghosts over the world (`GHOST_GLSL` in `src/render/ghosts.ts`), with their own outline: a quarter of
a face is kept and half of an outline. Blended in the scene itself, a house's back walls and floors
would show through its front; here only its nearest face does.
- Over a house's own base (its alpha `BASE_ALPHA`) only 6% of the face is kept, as its roof tinted
  the concrete red.
- The player's own texels (an actor's, within their reach of their middle) stay clear of it.
- A ghost is whole again where what lies behind it is 40 to 90 m farther than the player: a hole
  through a mountain showed the sky's haze or the far side of the valley, and said nothing.

Where a ghost still covers the player, or something the cut leaves does, the x-ray silhouette shows
them. Its box is tested 1.5 m nearer the camera than it stands (`XRAY_NEARER` in
`src/render/actors.ts`): without it the slope before the feet lit a bar of silhouette under them.

## Cost

Every cut material reads the shared `CUT_UNIFORMS` cells and picks its rule by a `#define` fixed at
compile time, so opening the cut recompiles nothing. With no ghost the frame is one pass, as it was.
With one, on a desktop with a Radeon RX 9070 XT (headless Edge, 1920×1080, dev server, GPU timer,
the median of 5 rounds of 20 frames, each drawn with the cut and without it in turn, 2027-01-02):
behind a house in Sarzana 0.89 ms against 0.72, behind one in Aulla 1.04 against 0.80, under a hill
2.61 against 1.45; the draw calls take up to 0.4 ms more of the CPU.

At the start, against `main` at 4ef6f4a3 (production builds, headless Edge, 1280×720, six runs of
each in turn, 2027-01-02, medians): "Press any key" at 0.93 s on both, JS heap after GC 161 MB
against 158.5, 5.20 MB over the wire against 5.19, and on both a 95th-percentile frame of 18 ms and
none over 18.5, the machine's pacing. A chunk, which now holds its houses' bases, its vertices'
owners and whole railway tunnels, builds in 2.39–2.55 ms at the median against 2.17–2.43, and its
longest single step takes 6.8–10.3 ms against 2.7–16.9 (Node, the 100 chunks round five spots, all
tiles in, three runs of each in turn).

## Limits

A sight line starts at the body's middle, so a car whose rear alone is behind a wall keeps the house
whole (the x-ray shows the rear). Inside a house the floor is the terrain under it. The ground goes
by one depth for the whole round, from the lines through the body: a hill off to one side of them,
nearer than that depth, stays.
