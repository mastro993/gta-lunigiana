# Rendering: camera and sun shadows

## The view and its turns

The pixel pipeline (`src/render/pipeline.ts`):

- An orthographic camera at 30° elevation. At that angle the ground axes project to exact 2:1
  pixel lines.
- In its home view the camera sits north-west of the focus and looks south-east: the mountains
  rise to the south and east, so this side sees every street. On foot Q and E turn it a quarter
  at a time (the sim's `View`); driving it follows the car. `screenAxes(turns)` in
  `src/sim/view.ts` gives the screen axes on the ground for each turn, and `axesAt(yaw)` for any
  yaw. The sim maps on-foot keys through them, and the camera and minimap are built from them.
- The host turns the camera's yaw with `swingView` (`src/render/swing.ts`). On foot it eases
  toward `turns × π/2` (`turnToward`): a quarter turn takes about a third of a second and stops
  exactly on the heading, so at rest the 2:1 lines and the texel snapping are exact again.
  Driving, it follows the yaw that puts the car's heading up the screen (`followYaw`) on a
  critically damped spring (`followToward`), the short way round; getting out, the spring settles
  it exactly on the seat the sim picked (`settleOn`). Under `prefers-reduced-motion` the view turns
  at once, but in a car it only jumps onto it and then keeps the spring, which moves it less than
  the car's heading does. Measured in headless Chrome (1280×720, dev server, seed 7), driving the
  Carabinieri car round a corner with the view following: 60 fps, no frame over 16.8 ms, at most
  0.017 rad of turn in a frame; out of the car the view landed exactly on its seat.
- A blast near the player shakes the view: `main.ts` adds the blasts' offset (`Blasts.shake`) to the
  focus each frame after it is set, so the camera comes back to where it was; not under
  `prefers-reduced-motion` ([Blasts](render-blasts.md#the-layers)).
## The passes

- The scene renders into a low-resolution HalfFloat target about 540 texels tall: the window's
  device pixels over the whole upscale nearest to 540, at least 2 pixels a texel, so a 1280 × 720
  window draws 360 texels, a 1366 × 768 one 384, a 1920 × 1080 or 3840 × 2160 one 540 and a
  2560 × 1440 one 480 ([ADR 0016](../adr/0016-a-picture-540-texels-tall.md)). The post pass
  then runs once per texel into a texel-sized 32-bit float target ([Post pass](render-post.md#post-pass)). With
  the water reflections on, a pass before it writes the depth blocks their march steps over. In
  order, it mirrors the scene in the water (water reflections), darkens depth edges (outlines),
  adds the ambient occlusion and edge highlights, draws the rain splashes (Weather detail), and lays
  the sky's atmosphere over each texel: fog with its sun shafts, haze, distance haze, exposure,
  grades and golden hour. Each step but the outlines, fog, haze, exposure and grades runs only
  while its graphics switch is on. With its switch on, the bloom gathers the light past full
  brightness and blurs it ([Bloom](render-post.md#bloom)). The present pass runs once per device pixel: it
  upscales by an integer factor, adds the bloom, limits each texel past full brightness and
  converts to sRGB.
- The camera snaps to the texel grid and the remainder becomes a sub-texel scroll offset. The
  static world never shimmers, but the view still scrolls smoothly.
## Aiming slides the view

While the player holds a gun up, the view leads them not by their velocity but toward the crosshair,
just enough to stand it 3 m inside the picture (`aimSlide` in `src/sim/view.ts`, through `slide` in
`src/hud/gunplay.ts`; [ADR 0020](../adr/0020-aiming-slides-the-view.md)), at the same zoom. It stops
where the picture's farthest corner would show ground over `VIEW_REACH` (90 m) from the player,
inside which nobody appears. At 4:3, 16:9, 19.5:9 and 21:9 that leaves room for every range up to 80
m in every direction (`view.test.ts`, each 1°). On 16:9 the picture reaches 30 m and more each way,
so a pistol's 25 m never moves it; on 4:3 it slides up to 5.5 m. It eases in and out as the
look-ahead does, and cuts under `prefers-reduced-motion`.

## Zoom and following the player

- Zoom (`viewHeightFor`): the view shows 33.75 m of height on foot, 45 m in a car and 54 m above
  16 m/s (back to 45 below 13 m/s), whatever the window. The host eases that height and sets the
  texels a metre from the picture's own height (`texelsPerMetre = view.y / height`, `main.ts`), so a
  resize shows the same ground at once: 16, 12 and 10 texels/m at 540 texels tall. What is sized in
  texels of the 270-texel picture the effects were tuned on keeps its metres by taking
  `PixelView.tuned` (`view.y / 270`) of them: the bloom's spread and the water's mirror. At the
  widest zoom a 16:9 view is 96 × 54 m, 96 × 108 m on the ground, so with the full look-ahead no
  ground on screen lies past `VIEW_REACH` (90 m).
- The camera leads the player by 0.6 s of velocity, at most 14 m (`LOOK_AHEAD`), and eases toward
  its target, at the height of the ground under the player on the level the sim has them on
  (`PlayerView.z`, their `Footing`): on foot the ground they stand on, driving a car the ground
  under it on its wheels' ground, driving a train the cab's rail head, which a rail bridge has and
  the map's ground has not. It never takes the highest level there, as it once did after a jump:
  under the SR445 viaduct west of Gragnola it stood on the deck at 148.49 m, over the player on the
  road at 142.41 m. It trails the player by about 26 m at most, so when they are more than 200 m off
  (`CUT_BEYOND` in `main.ts`: the respawn, a teleport) it cuts to them instead of gliding over tiles
  no longer in memory.
## The sun's shadow box

- The key light (the sun, or the moon at night) stands on its real arc for the game time over the
  map's origin, fixed in the sky whichever way the view looks ([Lights](render-sky.md#lights)): a turn moves the
  camera, never the shadows. Its shadow box (`src/render/shadow-box.ts`, which the sky host fits and
  places each frame) follows the view, snapped to shadow-map texels. The box covers the ground the
  view shows (`shadowFit`): a 5 × 5 grid of rays across the view is marched down to the terrain,
  because a slope falling away from the camera shows ground far past the flat rectangle (at most
  300 m across the light) and a valley seen between the view's edges can lie hundreds of metres
  deeper along the light. Its depth also reaches 1.5 km toward the sun for the ridges that shade a
  valley. The depth bias stays 0.45 m whatever the depth range. The rays, which reach up to 2.5 km
  off, read the terrain through `farTerrainY` (`src/render/ground.ts`): the exact terrain where the
  tiles of the cell's four nodes are in memory (`terrainResident`), else the coarse 64 m grid's
  height, so nothing changes near the player. Most of a ray hangs far over the ground, so it asks
  `terrainAgainst` (`src/render/terrain-ceiling.ts`), which reads the terrain only where the ray is
  under the ceiling of its 80 m block. That takes a fit from 0.29 to 0.11–0.13 ms at the median, and
  a sight line that nothing blocks, whose far march asks it too, from 0.029–0.036 to 0.016–0.025 ms
  (Node, 2026-12-26, a 4-core container, round Monzone, Sarzana and Aulla).
### The terrain ceiling

- A terrain ceiling is a decimetre over a block's highest terrain node, and over the coarse nodes
  round it, which the tile's last row and column fall back to while the next tile is out: it holds
  whichever tiles come and go. Each is worked out from its tile alone when a march first crosses the
  block, not when the tile arrives (about 1.4 µs a block, 0.9 ms if a march ever crossed all of a
  tile's), and is kept beside the tile and dropped with it: 1,250 bytes a tile, 25 × 25 blocks. Off
  the listed tiles, and where the tile is out, the terrain is read as before.
### The box's size steps

- The box's size changes only in a few fixed steps per zoom (`holdBox`), so the shadows hold still
  through a turn. The texel snap holds a shadow edge still only while the box keeps its size: each
  change of size rescales the map (2048 at Shadows Normal) and moves its texel grid, which redraws every edge at once.
  Sized for each frame's yaw, the box changed size on 220 of the 359 degrees of a turn by the trees
  at Cortila (50.2–236.6 m on foot, a texel from 4.9 to 23.1 cm), and the shadows blinked. The
  steps start at the zoom's flat fit (`shadowBase`: 55.2 m on foot, 70.2 m in a car and 82.2 m above
  16 m/s on a 16:9 screen) and each is √2 the last, up to 300 m; a step that would land within
  a tenth of 300 m gives way to it, as crossing it redrew every edge for a texel at most 6 % finer
  (on foot 55.2, 78.0, 110.3, 156.0, 220.6 and 300 m; in a car 70.2, 99.3, 140.4, 198.6 and
  300 m; above 16 m/s 82.2, 116.3, 164.5, 232.6 and 300 m). The box:
  - grows at once when the fit outgrows it, so no ground shown goes without shadows, to the step
    that holds the fit with a tenth to spare, so a fit still growing through a turn seldom takes
    another step the next frame;
  - drops at once to the fit's own step when it stands more than a step above it, so shadows are
    never more than a step coarser than the fit asks;
  - otherwise shrinks only once the view has asked for a smaller step for 1 s of sim time, to the
    step that holds the most it asked meanwhile, so a turn or a winding road does not pump it. The
    wait holds while the zoom eases (about 1.8 s), and starts once it rests.

  At rest the home view keeps its own step (55.2 m on foot at Cortila, Monzone and the SR445
  viaduct). While the zoom eases between two, the steps are the wider zoom's, so a zoom
  change moves the box once on the flat. On a slope it moved twice in 7 of 432 eases at those three
  spots (every 10° of yaw, foot to car, car to the fast zoom and back, on the 1280 × 720 view of
  2026-11, 53 × 30 m on foot): in 6 the widening view
  outgrew the wider zoom's first step mid-ease, and getting out at Cortila facing 260° the box
  dropped mid-ease to the car's step, then to the foot's once the zoom rested.

  Through a whole turn at a degree a frame (60 fps; following a car round a corner the view turned
  at most 0.017 rad, a degree, a frame), the box changed size 2–8 times at those three spots at
  each of the three zooms, on two frames in a row once (Cortila on foot, turning right: a drop from
  the cap to the flat ground's step the frame before the fit outgrew it; `shadow-box.long-test.ts`),
  and 4–11 times at Lunigiana's and Cesena's steepest fall, deepest gully and flattest ground
  (`shadow-box.map-test.ts`), there at most once a turn on consecutive frames, and never back to the
  size it held two frames before. The view turns faster than that: Q and E turn 16° in their first
  frame, and the follow spring up to 4.4° a frame. Through an E, as the view turns onto a slope
  falling away, the fit grows by four or five steps within 3–7 frames, and the box, at most a step
  above it, grows step by step: 3 changes at Cortila on foot, 4–5 at Monzone at each zoom, up to
  three of them on consecutive frames; Q and E change it 0–5 times at those spots and the follow
  spring's half turn 0–6 times, never in a row (all on a 1920 × 1080 screen, 2026-12-30, the ground
  every window shows since [ADR 0016](../adr/0016-a-picture-540-texels-tall.md)). In the browser
  (2026-11-06, 08:00 on 4 November, Cortila) one E changed it 3 times (70.9, 200.6 and 300 m, the
  first two on consecutive frames), where it changed 18 times before, and a whole turn at a degree a
  frame 9 times on foot and 9 in a car, never on consecutive frames, at 60 fps with no frame over
  16.8 ms. The user chose this (2026-11-07) over sizing the box for where a Q or E will end, which
  would change it once a turn but leave it up to four steps coarser than the fit for about a third
  of a second.

  Two things make the box change on consecutive frames. The fit itself can leap steps between two
  frames, as a ray finds or loses a cliff's foot or passes a ridge's crest. And the drop lands on
  the fit's own step, with no room above it: at Lunigiana's steepest fall on foot (the 1280 × 720
  view of 2026-11) the fit went 54.5, 50.2 and 52.8 m on three frames and the box 100.3, 50.2 and
  70.9 m. Dropping with a tenth to spare, as growing does, changed the box 208 times against 189
  over the long and map checks' 30 whole turns on Lunigiana, and on the 1920 × 1080 view it took
  the long check's whole turns from 6 to 8 changes at Monzone and at Cortila above 16 m/s while
  removing the one change on consecutive frames, so the drop keeps no spare.

  The map check's spots are found by the terrain's shape, not where the fit leaps most. At some
  points of the play area the fit flips between the first step and 300 m from one degree to the
  next, and the box, at most a step above it, follows it: through a whole turn on foot at (1000,
  −3000) it changed size 37 times, 19 of them on the frame after another and 16 of those back to the
  size it held two frames before (a strobe); at (2000, 0) 28 times; at (−3000, −3000) 17. Taking the
  need as the largest fit of the last 0.25 s removed every strobe there (9, 10 and 9 changes on
  foot, none in a row) but held the box more than a step above the fit's own step, up to five, for
  66–82 frames of each turn (20–28 at Cortila and Monzone), and is not built: the issue asks for a
  box never more than a step above the fit, and the user kept that rule and accepted the strobe at
  such points (2026-11-07).
## The far plane

- The far plane is 3 km from the camera (2.5 km past the focus): from the Apuan summits the
  deepest ground in view is ≈ 2.45 km from the camera, past the 1 km the plane used to stop at.
  With the Cisa's part (issue #25) the plane still holds, with 132 m to
  spare: `shadowFit`'s rays over the part's 31,789 coarse nodes (64 m apart, y ≥ 26000, in play),
  each at 8 yaws on a 1920 × 1080 screen at the widest zoom (54 m tall), found the deepest ground
  in view 2,868 m from the camera, 1,153 m under the focus on Monte Marmagna's south flank (−10688,
  26112); the plane lies 1,250 m under the focus along the view's centre ray and 1,219 m along its
  top edge's. No ray that started above the ground missed it (21,895 of the 6.4 million started
  inside a hill behind the focus, as on the Apuan, and cross no ground). The shadow box's casters
  stand up to 1.5 km along the light past the ground shown (`CASTERS`): 513 m above it at the 20°
  sun floor, 1.4 km off. Against the part's relief (Monte Orsaro 1,830 m and Monte Marmagna 1,852 m
  over the Valdantena at about 400 m, the part's lowest coarse node 267 m by the Magra) a crest's
  shadow is in the box only on the ground within 1.4 km of it, and not where a low sun throws it
  farther (Orsaro's reaches 3.9 km at 20°), as on the Apuan's larger relief; the box was not
  changed. The map check's three spots (`shadow-box.map-test.ts`: the steepest fall, 579 m over 192
  m at (3904, −2240), the deepest gully, 163 m at (640, −2944), and the flattest ground, 1.0 m of
  relief at (−22784, −7872)) are where they were before the part, and change the box as many times a
  turn (14, 8, 12 and 8; 9, 7, 9 and 7; 4, 4, 8 and 8, on foot and in a car, to the left and the
  right, on the 1280 × 720 view of then): the part's own steepest fall is 240 m over 192 m (−11136,
  26048), its deepest gully 99.6 m (−14592, 32064) and its flattest ground 36.6 m of relief. With
  the Zeri's part (issue #26) the plane holds too, by the same method over the part's coarse nodes
  in play: the deepest ground in view stands well short of it, and no ray that started above the
  ground missed it. Against its relief the shadow box fares as on the Apuan's: a crest about a
  kilometre toward the sun casts into it, a higher one farther off does not, and the box was not
  changed. The clear colour needs no change either: the apron beyond the box (`APRON`) carries the
  edge nodes' heights on, and no ray crosses the box's edge and apron above the ground. That check
  is a script of the model's own, not a look in the browser.
