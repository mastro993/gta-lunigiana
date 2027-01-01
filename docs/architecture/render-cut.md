# Rendering: see-through cut

While the world hides the player, a circle round them on screen opens and the world inside it that
stands between them and the camera is not drawn, so the player and the ground they are heading for
show behind houses, trees and hills. In a road tunnel, and heading into one, it opens over the bore
whether or not they are hidden, and shows its road inside the hill.

## When

**When** (`SeeThrough` in `src/render/sightline.ts`): each frame two sight lines run from the player
toward the camera (along its back axis, 30° up), one 0.4 m over their feet and one 0.1 m under their
top (`sight`). Every 2 m up to 500 m along each they look for terrain over the line, and where they
first meet it (past the tiles in memory on the coarse grid, `farTerrainY`); then every 0.75 m up to
100 m (50 m up) for a building (inside its walls, under its ridge or its parapet's top: `topOf` in
`src/render/buildings/recipes.ts`, kept by the building's index in the whole map's list once worked
out), a city wall, or a garden wall OSM tags taller than a hedge, it crosses (`crossesWall`, where it meets the wall's line rather than by
steps, as the wall is thinner than one) and a tree crown (`inCrown` in `trees.ts`: its
variant's hull, the planes round each lobe or tier of its crown, narrowed as its kind is
(`narrowing` in `src/render/sky/season.ts`), as its placement turns, leans and
scales it, of the tree's site, `siteAt`, its site shapes included, and size, each tree's site read
once and kept by its seed, across frames, up to 4,096 before they are forgotten at once (`SITES`);
the gaps between a crown's [leaf clumps](render-trees.md#crowns-in-leaf-clumps) count as crown, 15 to
27% of its picture and up to 37% of a poplar's, so the cut can open on a player seen through one; a
snag hides nothing, nor does a felled tree (`World.down`) or one out of leaf: the season is the one
the trees wore last frame, the sky host's `season`, which `main.ts` hands `SeeThrough` to read). The
buildings (`buildingsIn`) and the trees (`treesIn`) in the box round those 100 m, 87 m over the
ground, are looked up once a line, the trees with `CROWN_REACH`, 13.5 m, to spare: the widest crown
widened and leaning its most. Each is then tested only at the line's steps near it (`hiddenNear`), a
crown placed once for all of them. The lookups read the tiles under the buildings' 64 m cells,
within 151 m of the player along either axis, inside the `STEP_REACH` the host keeps in memory.
Either line blocked holds the cut open; it opens over 0.2 s, stays 0.4 s after the player was last
hidden (it does not flicker at a wall's edge) and shuts over 0.2 s. Under `prefers-reduced-motion`
it opens and shuts at once. When sim time goes back (a state the devtools replay restores), it
forgets when the player was last hidden, so the cut is not held open until the clock catches up. A
sight line that nothing blocks costs 0.016–0.025 ms at the median, two a frame, and one a house or a
crown blocks 0.011–0.023 ms; looking the buildings and the trees up afresh at each step, placing
each crown at each, and reading the terrain all along the far march, they cost 0.19–0.30 ms and
0.023–0.071 ms (Node, 2026-12-26, a 4-core container, 722 lines round each of Monzone, Sarzana and
Aulla, 7 rounds in turn). Baldur's Gate 3 traces from its characters toward the camera the same way.

## What

**What** (`src/render/see-through.ts`): a circle whose radius is a fifth of the view's height on
screen (6.75 m on foot, 9 m in a car, 10.8 m above 16 m/s, in any window: 40 % of the view's height
across) round the middle of the
player's body. Inside it, a fragment
nearer the camera than that middle is dropped (`discard`, before it is shaded) when it is:
- a building, city wall, bridge, platform, lamp, tree or lit pane (`CUT_ABOVE`) more than 0.4 m over
  the player's feet: walls stand as stubs round the ground, as in The Sims' cutaway, and the trunks
  as stumps;
- the terrain, a road or a river (`CUT_GROUND`) more than `uCutGround` m nearer: 2 m (the
  march's step) short of where a sight line first meets the terrain, measured along the view from
  the body's middle, and at least 1 m; while no terrain hides the player, none is cut. A hill
  that hides the player goes in a full circle, however far off and high it stands, while the
  ground between them and the hill stays. The last value holds while the cut shuts. An earlier
  rule cut only the ground above the player's feet on screen, which left a half disc under a
  mountain. With the clear colour painted magenta, a path at a cliff's foot (the terrain 1–3 m
  off) and a mountain road under a ridge 135 m off showed no hole.

## Tunnels

**Tunnels** (`boreAhead` in `src/render/bore-ahead.ts`, the user's choice of 2026-12-21): in a
road tunnel's bore, and heading into one whose mouth lies up to 4 radii ahead (27–43 m, two to
three seconds at each zoom's speeds) on the ground the player goes on, the cut opens whether or
not the world hides them. Out of the bore, while the world hides them (or did within 0.4 s), the
hidden player comes first: the circle stands round them and cuts the ground by depth as anywhere,
and the bore's rule below takes what falls within it. The heading is the way they moved since the last frame while they move
at 1 m/s or more, kept while they stand and forgotten after a jump of over 25 m; with none, only
the bore they stand in counts. The ground model's `boreAt` says where a point lies in a bore
(inside its walls, short of its mouths, on the level nearest the one asked within `ONE_LEVEL`):
its floor, its grade and its line's way. The look ahead reads it every 1 m, each step on the level
of the ground there (`groundZ`), as the SR445's east approach climbs 3–4 m to its mouth over its
last 20–30 m. From where the player's way meets the bore, its line is followed both ways every 0.5
m, each step along the way the line runs there, to its mouths or 2.5 radii past where the circle
reaches. Each step goes on from the last one's point, brought back onto the line only sideways:
snapped to the line's nearest point, a step just past a joint fell back on the joint, which the
last segment's round end holds, so the march stuck there and the stretch ran on past the mouth of
a bent bore. The circle stands half a radius past the player, or past the mouth ahead, along their
heading, short of the far mouth. A shut cut opens where it stands; open, its offset from the player slides there as one vector at 25 m/s,
so a heading turned about (a car bouncing off a wall, the player getting out) swings it across
rather than flipping it; back onto a hidden player it slides within 0.2 s. Sliding from the player
as it opened, it reached the mouth 0.75 s into the 2.2 s a car at 70 km/h has before going in. Inside it, every cut material's
fragment more than 0.4 m over the floor's plane (`uCutFloor`: its height and grade where the
circle stands) between the mouths along the bore's way (`uCutAlong`) is dropped, near or far: the
hill, the throats' lining, the portal at the near mouth and the walls above their stubs go, while
the road, the cars on it, the approaches outside the mouths and whatever stands past the far one
stay, and the ground's depth rule is off. Followed along the bore, not along the heading, the
stretch keeps its walls cut for a player heading across it or round its bend: marched along the
heading it ended at the wall, which then stood as a black band at the circle's edge after a car
spun at the SR445's east mouth. `boreAhead` costs 8–18 µs a frame (Node, 2026-12-21: off every
tunnel at the spawn, 20 m short of the SR445's east mouth and 20 m inside).

## Rock

Where the cut leaves nothing drawn, inside a hill, the post pass shifts the clear colour to the
hill's rock (`CUT_ROCK_GLSL`: `stoneDark` less `forestDark`, lit like the ground as the clear colour
is, `uCutRock`), so the smoke and the beams blended over it stay, and lays the atmosphere over it at
the depth of the circle's centre, so the haze of the far plane does not turn it to the sky. Before,
the clear colour's dark forest showed round the road in a bore, and under a hill wherever the cut
took the ground and nothing lay behind it (a train in a rail tunnel).

## Look

The edge is hard, and the outline pass (which darkens a texel whose neighbour lies over 1 m deeper)
draws it as a crisp ring; a dithered edge would have left outline specks. The shadow pass draws the
whole world, so the cut moves no shadow. People, animals, vehicles, the marks and the blood are
never cut. The x-ray silhouette still shows where the cut leaves the player hidden.

## Cost

Every cut material reads the shared `CUT_UNIFORMS` cells (`uCutCentre`, `uCutFeet`, `uCutRadius`, 0
while shut, `uCutGround`, `uCutFloor`, `uCutAlong`) and picks its rule by a `#define` fixed at
compile time, so opening it recompiles nothing; the post pass reads the centre and the radius for
the rock. The terrain left `solidMaterial` for its own `terrain` variant, one program more (19 at
"Press any key"). Measured in headless Chrome (M4 Pro, 1280×720, dev server, seed 7, a fresh profile
per run, walking behind the houses at the spawn with the cut open for 15 s), against `main`: "Press
any key" at 806–850 ms (809–812 ms), JS heap after GC 103.8–104.2 MB (104.1–104.2 MB), 60 fps with
no frame over 16.8 ms (the same).

## Limits

The sight lines start at the body's middle, so a car whose rear alone is behind a wall keeps the cut
shut (the x-ray shows the rear). Inside a cut house the floor is the terrain under it, and walls
standing below the player's feet (a house downhill) stay whole. The ground cut is one depth for the
whole circle, from the lines through the body: a hill off to one side of them, nearer than that
depth, stays. A tunnel's floor is cut over as one plane, straight along the bore's way where the
circle stands: round a bend, or where its grade changes, the road can lie a little over or under it.
A rail tunnel has no bore in the ground model: in a train the player gets the cut of a hidden
player, and the rock round them. Within the circle, past the map's edge or over a chunk not built
yet, the rock shows where the forest would.
