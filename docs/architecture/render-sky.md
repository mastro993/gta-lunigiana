# Rendering: sky, lights and night

## The sky

The sky host (`src/render/sky/host.ts`) turns the saved clock and weather into the light, the
atmosphere and the weather on screen every frame; the parts it drives live beside it in
`src/render/sky/`. How each hour and regime looks is in [weather.md](../weather.md).

- **One host, made before the first frame.** `main.ts` makes one `SkyHost` before the world and
  passes it as the `Sky` service. Its constructor adds every light and weather mesh to the scene
  (the key light and its target, the hemisphere, the rain and snow, the bolts, the night lights),
  so each lit program compiles once with the final light count; after that it drives them only by
  colour and intensity. In dev builds `gta.skyLook()` returns what it drew last: the sky frame, the
  sun and moon, the light, the exposure, whether shadows are drawn, the fog layers and the weather
  at the focus.
- **Each frame**, once the camera has moved, `draw(view, renderer)`:
  1. works out the sun (`sunOver`), the moon and its phase (`moonAt` over `place()`, the place
     `sunOver` reads, and `moonPhase`), the weather at the focus (`conditionsAt`) and the fog layers
     (`fogLayers`), all the sim's pure functions;
  2. takes this frame's light (`skyLight`) and eases the exposure (time constant 1.5 s, in log
     space) and the lamps (1.2 s), landing both at once after a clock jump of more than 1,800 game
     seconds beyond the clock's own run (the dev menu);
  3. strikes the steps' lightning and takes the scene flash;
  4. aims, colours and fits the key light and its shadow box (its size held in steps, `holdBox`),
     and sets the hemisphere (which carries the flash), the clear colour (dark forest, lit like
     the ground, where nothing is drawn) and the see-through cut's rock (stone lit the same);
  5. builds the `SkyFrame` every effect reads (sim time, night and lamp levels, ambient light,
     flash, wind, rain and snow at the focus), writes the shared uniforms (`applyFrame`), the post
     pass (`writePost`), the day's season fronts (`applySeason`) and the surface weather
     (`applySurface`), and moves the rain, the snow and the night lights.
- **Two clocks.** Everything that animates (the rain's and snow's fall, the clouds' drift, the
  canopies' sway, bolts, flashes) runs on sim seconds, `(Time.step + alpha) · STEP.dt`, so it
  stands still in the pause and does not run 60 times too fast with the game clock. Only the sun
  and moon, the temperature, the regimes, the wetness, the snow line and the woods' season fronts
  follow game time.
- **Shared uniforms** (`uniforms.ts`, `SKY_UNIFORMS`): the `{ value }` cells every patched and
  glowing material holds by reference. Three gives each program its own uniforms object, so a cell
  replaced or cloned would reach no material: write `.value` only. They are `uLamps`, `uNight`,
  `uAmbient`, `uExposure`, `uTime`, the 17 surface-weather cells, the sea's swell (`uSwell`, `uSwellWay`,
  `uSwellAt`), and Shine's switch and the water's sparkle phase (`uShine`, `uSparkle`). `uTime` is sim seconds modulo
  600 (`TIME_WRAP`), and every sine on it turns a whole number of times in 600 s (`phaseLocked`),
  so nothing jumps at the wrap (`uniforms.test.ts` and `surface.test.ts` check every shader).
- **Season uniforms** (`season.ts`, `SEASON_UNIFORMS`): the day's season fronts, the leaf-out per
  seasonal kind, the colouring, the leaf fall and each flowering kind's flowering (the chestnut's
  and the robinia's), each a height and its
  pace (`seasonOn` in `src/sim/sky/leaves.ts`), and how dry the woods are (`uDryness`, DrawSky's
  `drynessOf`). The tree materials and the surface patches hold them by reference like the shared
  uniforms, and the sky host writes them each frame (`applySeason`). The trees' shadow material
  holds the shared snow line and its aspect (`uSnowLineY`, `uSnowAspect`) too, for the evergreens'
  bow.

### Lights

The light is a pure function (`light.ts`) anchored on the settled look: with the sun 50.4° up in a
clear sky it gives exactly the fixed light the game had before the day cycle (sun 0xfff0d8 × 2,
hemisphere 0xdbe8f5 / 0x9a8a68 × 1.8, exposure 1).

- **One key light**, a `DirectionalLight`: the sun, or the moon once the sun is 4° under the
  horizon (fading in by 8° under, at 0.17 × its lit fraction^1.5 when full and high). One light and
  one shadow map at every hour, so the light count, and with it every program, never changes. The
  sun's colour comes from the clear sky's optical depth along its air mass, with half the real
  dimming toward the horizon kept so the low sun still warms the walls it faces; it sets over
  2° to −1°. A `HemisphereLight` gives the sky and the ground's bounce, by keyframes of the sun's
  elevation from −18° (night) to 30° (the settled noon).
- **Its aim moves in steps** of 0.75° (every 3–4 real seconds at the normal clock), so hard shadow
  edges do not crawl; a clock jump lands at once. `keyDirection` maps it into three space untouched
  by the view's yaw: the settled rule that the sun stays where it really stands.
- **Shadows are cast from at least 20° up** (`SHADOW_FLOOR`) while the colour follows the true
  elevation: long low shadows stay legible and inside the streamed chunks, and at 15° a shadow edge
  across a wall broke into light dashes. The shadow pass is skipped (`shadowMap.autoUpdate =
  false`) while the key light times its share through the clouds is under 0.002, on a moonless
  night or under a full overcast: the costliest GPU item, saved without a recompile.
- **The Shadows switch** (graphics settings, `SkyHost.shadowLevel`) is an input to that one
  decision. Off skips the pass at any hour and sets the key light's `shadow.intensity` to 0, since
  the lit programs still sample the stale map; the blob shadows (`src/render/blobs.ts`) then lay a
  disc under each standing person, animal and vehicle in view. Normal draws the 2048 map, Sharp a
  4096 one (0.15 m a shadow texel at the widest zoom). Off also draws no hill shade, and stops the
  shadows in the lamps' and the headlights' light ([Night lights and glow](#night-lights-and-glow)).
  A change of level sets `shadowMap.needsUpdate`, and three resizes the map on that pass. Off keeps
  a 2048 map, so leaving Sharp frees the bigger one. The map is a colour target (RGBA8) with a
  32-bit depth texture, 8 bytes a texel: 32 MB at 2048, 128 MB at 4096
  ([Measured](render-gpu-post.md)). No light changes, so no level compiles a shader. The sun shafts
  ([Post pass](render-post.md#post-pass)) read the same decision: no shadow pass, no march, and with
  Shadows Off the Sun shafts switch is disabled in Settings, its note saying it needs Shadows
  (`whyBlocked` in `src/render/graphics.ts`).
- **Clouds take the direct light only where their shadows fall** (the surface shader), so the key
  light keeps the clear sky's intensity and a cloudy sky keeps its sunny gaps. `Lighting.direct`,
  `throughClouds(cover)`, is the mean share through the clouds: it sets the irradiance, the
  exposure, the lamps, the fog's light and the shadow skip.
- **Hills take the sun's direct light off the ground they shade** (hill shade, `hill-shade.ts`), at
  the same place in the surface shader as the clouds. A field worked out from the coarse 64 m grid
  gives, round the view, the height a point needs to see the sun at its true elevation; a fragment
  under it gets no direct sunlight, with a hard edge that sweeps as the sun moves. The terrain
  itself casts nothing into the shadow map. It follows the Shadows switch (none at Off), and
  moonlight takes none.
  - The field is 80 × 80 nodes of the coarse grid, 2.5 km either way of the focus, as a view from a
    summit shows ground 2.2 km off; ground past it is sunlit. Its nodes and the lines it is worked
    out along are the grid's own, so the edge holds still as the view moves.
  - It is worked out for two moments 120 game seconds apart (2 s of play, 0.5° of the sun's way),
    and the shader blends them by the clock, as the key light's 0.75° steps would make the edge
    jump.
  - One moment takes 0.2–0.3 ms at the median at 9:18 on 21 December at Monzone and Sarzana, 0.4 at
    most, and about 1 ms with the sun on the horizon; the focus leaving the field's middle (every
    256 m) or a clock jump works out two. Reading it adds 0.005 ms to a 1.03 ms frame on the GPU,
    and the frame times are `main`'s (2027-01-02, a Windows desktop, headless Edge, High, 1920 ×
    1080 for the GPU).
  - The sun's light goes out only 1° under the horizon, so the shade lasts as long, for a sun taken
    on the horizon: ended at 0°, the valleys would light up again for the last minutes of dusk.
  - The nearest row of nodes toward the sun never shades a point, and the ground must lie 2 m under
    the field: the grid stands over the real ground in places. Round Monzone station on 21 December
    that shades under 0.5% of the ground the exact terrain leaves in the sun, and misses 12% of the
    ground the exact terrain shades, much of it behind banks the grid does not hold
    (`hill-shade.long-test.ts`).
- **The exposure** is a partial adaptation, (settled noon / clear sky now)^0.6 × (clear sky /
  weather-dimmed sky)^w, clamped to 1…4; a flash never moves it. By day w is 0.35, as the eye
  adapts to a dull day: at noon on 20 April an overcast frame's mean linear luminance is 0.64 of the
  clear noon's at Equi Terme and 0.61 at Sarzana (0.52 and 0.49 at the night's 0.15, which read as
  dusk). It eases to 0.15 as the sun sinks from 3° to −3°, so the night's look is unchanged, and a
  clear sky's exposure is the same at any w. The lamps come on as the light,
  relative to the settled noon, falls from 0.125 to 0.08 (about 10 minutes after sunset), in a
  thunderstorm and in thick fog.

### Night lights and glow

Night is lit by a fixed pool of headlights, by every street lamp round the view, and by unlit
glowing materials, all made before the first frame.

#### The headlight pool

**The headlight pool** (`night-lights.ts`): 4 `SpotLight`s for headlight beams (the first follows
the player's car, the others the nearest cars with lamps on, taken within 80 m and kept to 110 m).
The sky host's constructor makes them, and they are never added, removed or hidden after: the light
counts are in every lit program's key, so changing one would recompile everything, a frame
hitch. An unused light has intensity 0; none casts shadows; a light hands over to another car only
after fading out over 0.35 s.

**Where a beam starts** (`vehicleBeam` in `vehicle-lamps.ts`): 2 m ahead of the centre of mass and
0.25 m over it, or 0.1 m off the nose of a vehicle that reaches further; a train's at its leading
nose, at its head lamps' height (`beamOf` in `train.ts`). A light that casts no shadow shines on its
own car too: one inside the body burns a white disc on any outer face ahead of it and below it, as on
the van's stepped-down bonnet. The truck and the bus keep the 2 m, which is inside them: their flat
fronts stand taller than the light, and off the nose it would push the bus's pool 3.5 m up the road.
`own-beam.test.ts` holds what each body takes from its own beam under 10 lx.
- The beam pitches with the body, its start and its aim, so the pool lies on a slope as on the flat.
  Held level, it came down near the road on a climb, and out of a car's bonnet on a steep way down.

#### The lamp field

**The lamp field** (`lamp-field.ts` fills it, `lamp-light.ts` holds its textures and GLSL): every
street lamp round the view lights its street, with no three light. (Until it, 8 `PointLight`s
stood under the 8 lamps nearest the focus and the rest of a town lay dark under its lit lanterns.)
- A window of 64 × 64 cells of 8 m round the focus lists in each cell the lamps whose light reaches
  it, 16 at most, and a second texture holds each lamp's place, 512 at most
  (`lamps.map-test.ts` checks both over the map). The window is filled again when the focus has
  moved 32 m or a tile under it came or went, past the frame's edge, and only while the lamps are on: filled by day, it
  held up the first frame.
- Every weather variant reads its cell at the head of three's light loops and passes each lamp
  through `RE_Direct`, so wet roads streak and vehicles glint. By day (`uLamps` 0) it costs one
  comparison.
- A lamp shines 10 cd at full night over 18 m, with decay 1 and its glass taken as 2.5 m wide, so the
  wall behind it does not blow out.
- A quarter of its light comes back off the street and the fronts (`BOUNCE`) on faces that look
  level or down, so a narrow street glows whole while the roofs over it stay dark.

#### The houses' shadows in it

**The houses' shadows in it** (`lamp-walls.ts`): a lamp's light, its bounce included, ends at the
houses, at every level of Shadows. Lamps and houses never move, so a third texture holds a table a
lamp, worked out once from the footprints and eaves within its 18 m, and a fragment reads its own
direction's entry.
- A table has 256 directions, 0.44 m apart at the light's end, each with two walls: the nearest
  front of a house taller than the lantern, and the back of a lower one, which the light passes
  over. An entry holds the wall's line and not its distance, so a front seen aslant from its own
  lamp does not shade itself in blocks.
- Over 10,469 points of ground round Monzone's lamps the tables answer as the straight line to the
  lamp does in all but 0.5%, and over 1,708 points of lit fronts in all but 0.9%
  (`lamp-walls.test.ts`).
- A lamp keeps its table while it stays in the window. After a teleport, filling the window takes
  12 ms at the 232 lamps round Sarzana's Piazza Matteotti, 42 ms the first time in a process (Node,
  a Windows desktop), and 1–5 ms every 32 m of the way after (Node, a developer's Mac).
- Only houses end the light: garden walls, trees and the hillside do not, and a headlight's beam
  still passes through a house.

#### Shadows in that light

**Shadows in that light** (`src/render/actor-shadows.ts` writes the bodies, `sky/actor-shade.ts`
holds the shader's side): people, animals, vehicles and train cars shade the street lamps and the
headlights, with no shadow map, as one a lamp would draw the scene again for each.
- A body is four boxes cut from the geometry it is drawn with that frame: the two sides of its lower
  part, its middle and its top. So a stride, a fall and a car's cabin show in the shadow. A
  geometry's boxes are kept until its corners are written again.
- Each frame while the lamps are on, the 96 bodies nearest the focus, within 90 m, go into one
  texture, and beside each light the 16 nearest it into another: within 12 m of a lamp and 32 m of a
  headlight, fading out over the last 3 m and 8 m, where the light itself is faint. A headlight
  casts no shadow of its own car.
- A fragment follows the ray to each light that reaches it and takes the light only where no box
  stands in between. So the edges are hard, a person between two lamps throws two shadows, and the
  shadow swings round as they walk past. The light the street gives back still reaches it. A body
  never shades itself.
- The lamps and all these shadows add at most 0.2 ms to a frame's 1.1–1.9 ms in Sarzana and Pontremoli,
  clear and in rain (2026-12-28, headless Chrome, ANGLE Metal, 1280×720, High, medians of 150
  frames each, the switches flipped in turns).

#### The glow layer

**The glow layer** (`Sink.glow`, `glow.ts`): half the windows of a building people live or work in
(a hash per window) add a pane, as wide as the gap between open shutters, or as the glass a roller
shutter leaves bare; sheds, garages, barns, metati, ruins, building sites, towers, castles and
buildings out of use add none ([Buildings](render-buildings.md)). A shop's windows are lit whole, and a
sign adds a pane before its board, its stripe and its cross, each in that part's own colour. Each
lantern adds its glass. One glow mesh per chunk, unlit (`glowMaterial`, reading `uLamps`,
`uAmbient` and `uExposure`), casting no shadow. By day the
panes are not drawn at all (under `uLamps` 0.02), so the windows keep their [look by day](render-surface.md#windows-by-day);
lit, their colour is divided by the exposure, so a window shines as bright at dusk as at
midnight. Each lamp's lantern adds 6 glass quads.

#### Street lamps

**Street lamps** (placed by `lamp-places.ts`, which the map build runs; found and drawn by
`lamps.ts`): OSM has no lamp data (two `street_lamp` nodes in the raw OSM), so
wall lanterns are placed from the map's roads and buildings: along primary, secondary, tertiary,
unclassified, residential and service roads, paths and steps (`LIT`; no motorway or trunk road
runs between houses), about every 28 m, on a house wall that fronts the road within 6 m, with at
least four buildings within 40 m, ten by a path or steps (a centre's pedestrian streets, which the
map folds into `path`, and not a footpath by a hamlet), the bracket 4.5 m up between two columns of its openings (`columnsOf`).
Then, by the same rule, round the edge of the pedestrian squares OSM names (`squaresOf`), on the
walls within 10 m of it: the fronts of a square stand back from the footways over it (6.6–7.5 m on
the north and west of Sarzana's Piazza Matteotti), so the streets' lamps leave most of them dark. No lantern hangs where a
house hides it from the square. A square asks for no
count of buildings: a town's great blocks may leave fewer than four within 40 m, as round most of
Cesena's. A lamp of a square moves none of a street's. A pedestrian square with no name in OSM gets none: the map holds it as it does
the surveys' asphalt (yards, lay-bys), a `paved` area. Only walls hold lanterns, so the middle of a
square more than about 40 m wide stays dark. After them come the platforms' pole lamps
(`platformLamps` in `src/render/station-places.ts`, [Track and
stations](render-rail.md#track-and-stations)), each `StreetLamp` saying which (`kind`: `wall` or `pole`).
Placing them reads the terrain and the buildings by every house that fronts a lit road, all over
the map, so the build places them (`bakeLamps(roads, areas)`, handed the whole map's roads and
areas joined from the tiles, in its order; it reads the buildings through `buildingsIn`, in the whole map's order,
so ties resolve as before) and each tile file keeps the lamps that stand in it, each with its
index in the whole map's list (`TileData.lamps`, the heights in m a.s.l.). A lamp's piece is made
when its tile comes in (`Pieces.provide`) and keeps its place in the draw order, after the global
pieces, by that index. The lamp field reads the lamps of the tiles in memory: `lampsIn` (32 m
cells on the region's anchor, per tile, made on first use) hands each lamp with its id. Bracket, cap, lantern
body and foot are solid, a pole lamp's grey pole and bracket too; the glass glows.

#### Vehicle lamps

**Vehicle lamps** (`vehicle-lamps.ts`): each model's head lamps, tail lamps and four amber
indicators (under the outer half of each head and tail lamp, or either side of a single middle one;
the van's front ones outboard of its head lamps, which sit on its bumper) are one shared child mesh
of the body (the Ape and the truck have them too), never disposed with a node, each vertex marked
with its lamp (`lamp`: head, tail, left or right, `LAMP_ROLE`). `DrawSky` gives each car one of
`vehicleLampMaterials` each frame: `off` when it is parked or left or its engine is dead
(`wrecked`), else `lit({ brake, blink })`, one of six, all one program. A lit car's head lamps
shine at night and its tail lamps at 0.25 of a lit lamp; while its brake lamps show they shine
full, by day too, four times as bright at night.

The brake lamps (`brakeLampOf`, kept on `VehicleNode.brake`) show the brake pedal: the throttle
against the motion past `BRAKING` (0.5 m/s, `brakePedal`, the physics' own), by more than 0.05. A
traffic driver's pedal is proportional to the speed it wants, so it dithers about naught as it holds
its speed, and dabs on and off through a corner: the lamps stay dark through the dither, stay lit
0.5 s after the pedal's last press, and show no change within 0.35 s of their last, so they change
at most 3 times in any second (WCAG 2.3.1). From dark they light the frame the pedal goes down. The
handbrake alone and the pedal up light none. When sim time goes back (a state restored, as the
devtools' replay does), the timings start again.

Unlit, a car's indicators are dark glass (× 0.25, as an unlit signal lamp is): at the 0.7 of its
other lamps an unlit amber one showed (203, 125, 36) at noon beside a lit one's (255, 159, 48), and
the blink barely read by day.

A traffic car signals (`signalOf`) within 30 m of the junction its edge ends at (a node where three
traffic edges or more meet, not a bend in one road) when its next edge (`Autopilot.next`) turns off
by more than 30°, toward that side. It keeps that signal (`VehicleNode.signal`, with the heading of
the lane it leaves by) while it is within 30 m of the junction and its heading is still more than
0.2 rad off that lane, on the signalled side, whatever edges its route moves on to: the route moves
on within 4 m of a node and can hop past a short exit edge mid-turn, so the next junction's turn
signals only once this one is made. A car that cuts across a short exit edge never takes its
heading, so the turn is made too once it is past the junction and within 0.2 rad of the lane its
route is on. Only the next edge is chosen, so it signals from its last edge
before the junction, at most about 25 m off. The indicators blink every 0.75 s (80 a minute), lit
half of it, so a texel changes 2.7 times a second, under the 3 of WCAG 2.3.1; each car's blink is
staggered by its id, and under reduced motion they glow steadily. The player's car has no indicator
key. No light is added: the bloom gives the glow.

#### A train's windows

**A train's windows** (`train.ts`, `glow.ts`): every car's window band carries a pane on each
side, standing out of the body between the side's livery and its doors (so a door keeps its
own), in the cool white of the saloon's LED light (`cabinLit`); the cab's windscreen and side
window, the driver's, stay dark. `cabinLightMaterial` is on the lamp program with `uPane` 1:
under `uLamps` 0.02 it is not drawn, as a house's panes are not, so by day the body's own dark
window band shows; lit, its colour × `uLamps` × 1.2 (a pane's gain) over the exposure. One more
draw per car at night.

#### Signal lamps

**Signal lamps** (`glow.ts`): a train's head and tail lamps and a level crossing's arm lamps
and road lights shine by day too, so they take `signalLampMaterials`. A lamp shines with
`max(uLamps · uNight, uDay)` of its role over its day look, its colour × ambient × its role's
`uPaint`. `uNight`, `uDay` and `uPaint` (a value for each role: head, tail, left, right; a mesh with
no `lamp` attribute is all head) are uniforms of each material (all 1 on a lit signal lamp, a
vehicle's by what it shows), not `#define`s, so all ten lamp materials (the train's windows too) are one program
and a lamp lit for the first time compiles nothing (`uniforms.test.ts`). By day a lit signal
lamp is its colour × (0.7 × ambient + 3), past full brightness, so the present pass dims it whole and
keeps its hue: a lit red lamp shows (255, 72, 63) on screen at noon and at night alike. An unlit
one is dark glass, × 0.25 × ambient (a car's unlit head and tail lamps keep the 0.7 of its paint, its indicators are dark glass too): a
trailing cab's unlit head lamps show (134, 132, 127) at noon, where at 0.7 they showed (199,
197, 189), a white dot as bright as a lit one (255, 252, 242). No light is added: a train's beam
borrows the headlight pool, and the crossings' lights are emissive only.

#### Lamp beams

**Lamp beams** (`beams.ts`, a graphics switch, High and Ultra): one `InstancedMesh` of open
cones, one for each headlight of the pool and each lamp of the lamp field, placed every frame. A headlight's opens 0.3 rad
round its beam's aim over 16 m; a street lamp's points down, 0.5 rad wide over 5 m, and the
ground cuts it (depth-tested, writing no depth). Each fades linearly from its lamp, brighter
through its middle than at its rim (each face by how squarely it faces the camera), in its
light's colour × the light's share of its full intensity × 0.3 (a headlight) or 0.35 (a street
lamp) × the air: fog at the focus shows them fully from 0.6, rain and snow (rain + 3 × snow,
mm/h of water) by the square root of the rate over 4 mm/h (`airFor`). Added to the colour,
leaving the target's alpha (the water's mirror share, [Post pass](render-post.md#post-pass)) as it was, and
divided by the exposure as the lit windows are, so a beam shows as bright at dusk as at
midnight. Drawn only while the switch is on, the lamps are on and the air is above 0; a dark
light's cone has a zero scale. The mesh is in the scene from the sky host's construction,
hidden, so the warm-up compiles its program as it does the hidden crossings'.

### Rain, snow and lightning

Precipitation and bolts are scene objects the sky host makes, drawn after the world.

- **Rain and snow** (`precipitation.ts`): static buffers of 12,288 one-texel streaks and 36,864
  one- to two-texel flakes (0.84 MB), anchored to the world on the camera plane and wrapped by the
  vertex shader in a box around the focus (the widest zoom's view plus 4 m a side, in 16 m steps),
  so nothing is uploaded per frame and zooming never reshuffles them. The count shown is the draw
  range, from the mm/h at the focus; the fall is integrated on the CPU in float64 from sim seconds,
  slanted by the wind. Over the widest 1080p view the buffers keep thickening past the heaviest the
  weather sends on high ground, 30 mm/h of water: rain to about 57 mm/h at 16:9 and 38 at 21:9,
  snow to about 54 and 33. The flakes are laid in order, so snow under about 11 mm/h (6.5 at 21:9)
  draws only the first 16,384, as before the buffer grew. In this orthographic view rain falls in
  front of what it falls on, so the drops ignore depth.
- **Seeded draws** (`sky/random.ts`): `stream(seed)` is a seeded uniform stream in [0, 1)
  (mulberry32, 32-bit integer steps only), so the same seed gives the same bolt and lays the rain
  and snow the same way on every load and every machine.
- **Bolts** (`lightning.ts`): a fixed pool of 3 `LineSegments` in an HDR colour, depth-tested but
  writing no depth; each channel is drawn from its flash's seed and timed at the event's
  `step · STEP.dt`. The scene flash is one smooth pulse per flash, carried by the hemisphere, and a
  new pulse waits at least 0.4 s after the last, so the screen never flickers (WCAG 2.3.1). Under
  `prefers-reduced-motion` the bolt does not flicker and the flash is halved. An in-cloud flash
  draws no bolt, only the flash, and may lie off the map (`farTerrainY` clamps its ground to the
  map's). A bolt's ground is read through `farTerrainY`, the coarse grid's where its tiles are not in
  memory.
