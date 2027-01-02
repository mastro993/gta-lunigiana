# Render standards

Checks for a change in `src/render`, the camera, the view or the keys, on top of the steps in
[CODING_STANDARDS.md](../../CODING_STANDARDS.md):

- **Settled design**: the user chose the look and the controls, so keep them unless the user asks
  for a change:
  - **Rendering style** (2026-12-30): real low-poly 3D rendered about 540 texels tall and upscaled
    nearest-neighbour, each texel at least 2 device pixels, with no sprites.
  - **Camera**: an orthographic camera at 30°, for exact 2:1 pixel lines; the home view
    north-west of the player; quarter turns on Q/E, eased over about 1/3 s; driving, a view that
    follows the car on a spring, the road ahead up the screen, and settles on the nearest quarter
    turn when the player gets out (a train is followed as a car is); aiming a gun slides the view
    toward the crosshair (2026-12-31).
  - **Sun**: the sun on its real arc for the game date and time, fixed in the sky whichever way
    the view looks, so turning the view never moves a shadow.
  - **Keys**: F or Enter as the action key. The whole game, its menus included, plays on a gamepad
    too (2026-12-31): the left stick walks and steers, RT and LT are the gas and the brake. A gun is
    for the mouse, the gamepad and the touch screen (2026-12-31): the left button and RT fire, the
    right button and LT hold it up, the pointer and the right stick aim. Guns switch on 1–4 and the
    mouse wheel, 0 going hands free, on a wheel held with LB, and by a tap on the gun's icon on a touch
    screen; time does not slow (2026-12-31).
  - **Touch screens**: every control on the screen (a stick to walk in any direction, slowly when
    pushed lightly, and one to aim (2026-12-31); in a vehicle ◀ ▶ buttons on the left, hidden in a
    train, and Gas and Brake on the right) and the game landscape only, turned a quarter when the
    phone is held upright.
  - **See-through cut** (2027-01-02): what hides the player turns to a ghost of itself, a house or a
    tree whole, a hill round them, its shape and outline still there, and comes back once they are
    in sight again; no circle with an edge. A house's base stays solid, dark concrete textured like
    the earth section.
  - **Tunnels from inside** (2027-01-02): the player must see that they are underground: the hill is
    taken away and the inside of the earth shows, soil, subsoil and beds of rock, the tunnel an open
    trench in it, from a little before its mouth.
  - **The coast** (2026-11-17): sand wet only under 0.2 m, the sea's foam a crisp band where it is
    under 0.3 m deep, river water the sea holds up in the sea's colours, and the clear colour and
    the maps' background past the play area left forest green; the sea's swell rolls along the wind
    in lighter crests and darker troughs, and adds no foam past the 0.3 m band (2027-01-01).
  - **The HUD maps** (2026-12-31): a stylised game atlas, not a satellite picture: the minimap
    and the full map paint in their own colours (`PALETTE.map*`), open land sage, woods deeper
    green, the towns blue-grey under slate buildings, water cyan, the sea deep blue and the roads
    cream; the minimap 16:9, as a game's radar, small and drawn sharp, not in
    chunky pixels, the weather's icon and the temperature in its top-left corner and the time in
    its top-right one, in small white outlined text with no panel, zoomed out a little while
    driving (2027-01-02) ([The minimap](../architecture/hud.md#the-minimap));
    the places named as a game map names them, white condensed names with a dark outline centred
    on the place with no dot, sized by importance ([Labels](../architecture/hud-map.md#labels)),
    zoomed out the towns alone and the villages, then the hamlets, with the zoom
    ([Names and blips by zoom](../architecture/hud-map.md#names-and-blips-by-zoom)); and
    round blips of the project's own drawing on stations, fuel, food and drink, shops, banks, post
    offices and landmarks, on both maps, with a legend on the full map
    ([Blips](../architecture/hud-map.md#blips)).
  - **Field rows** (2027-01-01): a field's and a vineyard's rows stop 3 m short of roads and paths,
    at a strip of grass, on both maps, so a dirt track shows among them
    ([Areas](../map/features-areas-coast.md#areas)).
  - **Tunnel mouths** (2026-12-20): open; the road or the track is seen running in under the
    throat's dark lining, and a car or a train going in, as far as the dark at the throat's far
    end.
  - **Vehicle lamps** (2026-12-31): tail lamps brighten while the driver brakes, by day too, and a
    traffic vehicle's indicators blink before it turns.
  - **Windows by day** (2027-01-01): a shadow one texel wide under each window's head and down the
    jamb toward the sun, and the sky's colour in its glass in slanted streaks, at every preset; homes'
    shutters stay shut by day.
  - **Night** (2026-12-28): the towns glow; every street lamp in view lights its street and the
    house fronts in amber, under dark roofs, the pedestrian streets of the historic centres too,
    its light ending at the houses with a hard edge, and people, animals, cars and trains cast
    hard shadows in the lamps' and the headlights' light.
  - **The woods' kinds** (2026-12-31): the hop-hornbeam, the alder and the robinia are kinds of
    their own on the chestnut's crowns, as the deciduous oak is: each its own summer colour,
    leaf-out, autumn colour and leaf fall, with no model or draw call of its own; the robinia
    flowers white in May as the chestnut flowers in June. Each narrows the chestnut's crown its own
    way in the shader, and every round crown's outline is leaf clumps, not a polyhedron
    (2027-01-01). The hazel, a bush under the measured canopy, stays drawn as the rest of the
    broadleaf.
  - **Ragged borders** (2027-01-01, on every preset): two land covers meet along a ragged line, up
    to 1 m either side of their cells' edge; stripes, terraces, wet sand and bare rock keep theirs.
  - **Explosions** (2027-01-01): as in the reel the user chose, in low-poly layers: a flash gone in
    0.1 s, about a second of lumpy fire that cools from pale yellow to red cracks in soot, a shock
    wave and a ring of dust over the ground, earth shot up in streams, burning bits trailing smoke,
    sparks that bounce, smoke that stays the longest, and a crater and a few small fires left behind;
    no two look alike;
    the camera shakes, but not under reduced motion.
  - **What a blast does round it** (2027-01-01): it moves the trees and the other light things near it
    and destroys those too close, and near vegetation it leaves fire that spreads.
  - **Graphics presets** (2026-12-14, [the spec](../specs/graphics-quality.md)): Low, Medium, High
    and Ultra presets and a switch per effect in Settings, Medium at a touch screen's first launch
    and High elsewhere, never lowered by the game itself. The effects by level:
    - **Shadows**: stay hard (`BasicShadowMap`): the 2048 map at Medium and High, a 4096 one at
      Ultra (Shadows Sharp), and none at Low (Shadows Off), where a dark disc fading at its rim
      lies under each standing person, animal and vehicle instead. Where a hill hides the sun, its
      shade falls on the valley with a hard edge at Medium, High and Ultra (hill shade).
    - **Ambient occlusion and edge highlights**: ambient occlusion darkens contacts in two or
      three hard steps, no noise, at High and Ultra, and edge highlights light a one-texel line on
      the lit side of convex creases beside the dark outlines at Medium, High and Ultra.
    - **At Medium, High and Ultra**: ground far behind a crest fades toward the sky's colour
      (distance haze); the frame warms with the sun low and turns bluer at dusk, noon and night
      untouched (golden hour); the sun, the moon and the night lights glint in two hard steps on
      the water, which sparkles, on road vehicles' bodies, never on trains, and, the sun alone,
      in the windows' glass by day, while street lamps
      and headlights streak on wet roads and squares toward the camera (shine); and lamps, lit
      windows, headlights, signal lamps, fire and bolts spill their light past full brightness into
      the texels round them, stepping texel by texel (bloom). Roofs show their tile rows, bare
      stone its courses, plaster its worn patches, roads and ground their grain and crowns their
      leaf clumps, in hard steps of the face's own colour (surface detail; 2027-01-01).
    - **At High and Ultra**: trunks, houses and ridges leave dark streaks in the sunlit valley fog
      and hill cloud (sun shafts, which need Shadows on); at night in rain, snow or fog a cone of
      light shows ahead of each headlight and under each street lamp (lamp beams); banks, bridges,
      houses and boats mirror in the sea, lakes and rivers, where the frame shows them, by 0.4 of
      the water's colour, never on foam, the current's streaks or rain rings, and people, cars,
      house fronts and lit windows mirror in wet roads, paved squares and their puddles
      (reflections); and grass tufts stand in the meadows, pastures, gardens and olive groves,
      swaying at their tips, drying to straw in a summer drought and sinking under snow, with
      poppy red, daisy white, buttercup yellow and a few violet flowers among them for six weeks
      from 10 April, later the higher, and stones lie on scree, bare rock and the rivers' gravel
      (ground cover).
    - **Ambient life** (at Medium, High and Ultra): leaves in their tree's autumn colour fall from
      the deciduous trees round the player from each tree's colouring to its fall, and a few from
      the marcescent oaks' dead leaves until spring, drifting with the wind and lying a few
      seconds where they land, and fireflies flash yellow-green about once a second over meadows
      and wood edges, away from street lamps, on dry, calm, mild nights of their early-summer
      season (later the higher) from an hour after sunset to 23:30, two texels wide each with the
      bloom round it, glowing steadily under reduced motion; and smoke rises from lived-in houses'
      chimneys on cold days, leaning and thinning with the wind. By day, in bands of 5–20, swifts race
      over the old centres from mid-April to late July, most in the hour before sunset, and gulls
      glide along the coast all year.
    - **Weather detail**, a level of its own (Off at Low, Low at Medium, High at High and Ultra):
      from Low, rain splashes as pale texels on the ground and roofs that change 3 times a second
      and hold still under reduced motion, and wheels leave tracks in the snow; at High, cars also
      throw pale spray on wet roads and dust on dry unpaved ones. Since 2027-01-01 (#339), from Low
      people leave footprints in snow; at High exhaust and breath show in cold air.
- **Axes**: Three.js world axes are (east, up, −north), so the map point (x, y) at height h is
  (x, h, −y).
- **Streaming**: a chunk build keeps giving the same result as cutting the same area from a
  whole-map build ([Chunks and the tiles they read](../architecture/render-world.md#building-chunks-as-the-view-moves)). A chunk builds only once
  every map tile its build reads is in memory (`src/render/chunk-tiles.ts`), since a read off the
  tiles in memory throws "map tile i_j not loaded": a new piece that reads the ground more than
  50 m from the segments it draws gives that area as its `reads` box (`Piece.reads`). Nothing at
  `World` construction, nor in `makeCrossings`, reads a tile (`world.test.ts` checks both), as the
  host then holds only the start's tiles: build such geometry on the piece's first draw. A new mesh,
  geometry or buffer is disposed when the chunk or node that owns it is dropped: an x-ray proxy once
  leaked GPU memory.
- **Terrain fits**: anything fitted to the terrain samples the whole view, interior included: a
  valley deep inside the frame escapes a fit built on the view's edges (PR #2's shadow box).
- **Lit materials**: a new lit material takes a weather variant (`weatherMaterial` in
  `src/render/sky/surface.ts`, with its own `customProgramCacheKey`) and gets a mesh in
  `src/render/stand-ins.ts`, or `stand-ins.test.ts` fails: a program the warm-up misses compiles
  when the player first meets it, a frame hitch, and an unpatched one is never wet, snowy or
  cloud-shaded. Weather is driven through the shared `SKY_UNIFORMS` cells, never a `#define`
  flipped at run time, which recompiles the program.
- **Lights**: every light is made before the first frame (the sky host's constructor) and driven
  only by colour and intensity, never added, removed or hidden, nor its `castShadow` toggled: the
  light counts are part of every lit program's key, so a change recompiles every program at once.
- **Draw order**: a transparent object takes its `renderOrder` from `DRAW_ORDER` in
  `src/render/order.ts` (blob shadows 0, tyre marks, wakes and craters 1, smoke (the chimneys' too),
  a blast's billows and dust, the falling leaves and the x-ray 2, a wreck's flames and a blast's
  small fires and the birds 3, a blast's and a crash's sparks and a shot's flash and streak 4, bolts
  5, rain and snow 6, the lamp beams and the fireflies 7; [Shader warm-up and draw
  order](../architecture/render-surface.md#shader-warm-up-and-draw-order)): three otherwise sorts
  transparents by distance, and their order flips as the camera moves.
- **Performance**: measure in the browser ([playtest.md](playtest.md)) and update
  the performance numbers in the render docs ([architecture.md](../architecture.md)): first frame, JS heap after GC, chunk build times, and
  60 fps with no frame over 30 ms. They are the record the next render change measures against,
  so they stay in the doc ([map.md](map.md) sends a map build's figures to the PR body).
