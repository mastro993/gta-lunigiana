# Rendering: wet and snowy surfaces, shader warm-up

## Surface weather

The lit world's materials are patched once into six weather variants (`surface.ts`), and every
effect is driven by the shared uniforms, never by a `#define` flipped at run time, so the weather
never recompiles a shader. Every variant takes the hills' shade as it takes the clouds' shadows
([Lights](render-sky.md#lights)).

| Material | Variant | Draws | Weather on it |
|---|---|---|---|
| `solidMaterial` | `solid` | buildings, bridges, the ballast bed, platforms, canopies, name boards, crossing housings, tunnel portals, the road tunnels' walls, the lamps' iron and poles | snow, wet darkening, cloud shadows; on its windows, a reveal, the sky in the glass and Shine ([Windows by day](#windows-by-day)) |
| `terrainMaterial` | `terrain` | the terrain | snow (lower on north faces), wet darkening, cloud shadows; on its paving, puddles and Shine as a road's |
| `decalMaterial` | `road` | roads, sleepers and rails, crossing panels and stop lines, platform lines | snow (0.6 of it), wet darkening, puddles, cloud shadows; Shine by its wetness |
| `waterMaterial` | `water` | rivers, streams, lakes, the sea | the level and the current's streaks the rivers run at, the sea's colour by its depth (river water the sea holds up's too), its swell and its foam, rain rings, cloud shadows, Shine's sparkle, its mirror share in the target's alpha ([Post pass](render-post.md#post-pass)); no snow, no darkening |
| `treeMaterial` | `tree` | the instanced trees | snow on the canopy tops and half of it on their sides, wet darkening, cloud shadows, the bend in the wind |
| `actorMaterial` | `actor` | people, animals, trains, burnt-out wrecks, tyre marks, smoke | cloud shadows only |
| `vehicleMaterial` | `actor` | road vehicles, until one burns out | cloud shadows, Shine |
| `bloodMaterial` | `actor` | blood pools, pulled toward the camera like the decals | cloud shadows only |
| `glassMaterial` | `actor` | a crash's glass, pulled toward the camera like the decals | cloud shadows only |
| `coverMaterial` | `terrain`, keyed `weather-cover` | the ground cover's tufts, flowers and stones ([Ground cover](render-ground-cover.md)) | as the terrain, the snow sinking each shape at its root; no wood floor's litter |

### Patching, snow and wetness

- `onBeforeCompile` replaces each anchor chunk exactly once (it throws on a missing or repeated
  anchor) and `customProgramCacheKey` returns `weather-<variant>`, so each variant is one program.
  Only the key light is clouded or hidden by a hill (`directLight.color *= weatherSun`), never the
  hemisphere or the night lights.
- The snow cover and the wetness are the sim's (`groundAt`): the snow edge's lattice hash and value
  noise are ported to 32-bit unsigned GLSL, with the sim's `EDGE`, `FEATHER`, `MELT_BAND`,
  `MELT_FULL`, `ROCK_NORMAL_Y` and `SNOW_SETTLES` written into the shader text and the day's snow
  aspect in a uniform (`uSnowAspect`, `snowAspect` in `applySurface`), so the white edge on screen is
  where the tyres lose grip. The season's snow line and its aspect are in
  [weather.md](../weather/ground.md#the-seasons-snow-line): on the terrain (`WEATHER_ASPECT`, the terrain
  variant's alone) the line stands `uSnowAspect` m lower for each unit of the face's normal toward
  the north, as the sim's `facingAt` gives the same triangle (`terrain.test.ts` compares every face
  of a chunk); a crown (`WEATHER_TREE`) takes its tree's ground face (`treeNorth()`, an olive's
  level) at its own height; and roads, decks and roofs take the level line, as `facingAt` gives
  what is not the terrain. On the GPU the edge came within 2 mm of the sim's over 65,536 map points;
  `surface.test.ts` holds the key GLSL lines verbatim and checks a line-for-line port against the
  sim.
- Snow settles only on faces flatter than `ROCK_NORMAL_Y` (0.64, `src/sim/sky/local.ts`), the slope
  the terrain paints as bare rock, so cliffs stay bare; the sim's `groundAt` thins it the same way.
  A crown (`canopy` 1) holds `CANOPY_SNOW` (0.5) of the cover on its sides as well, so a snowy wood
  is flecked white.

### Surface detail

**Surface detail** (a graphics switch, Medium, High and Ultra; `detail.ts`;
[ADR 0018](../adr/0018-surface-detail-from-a-material-code.md)) draws what a face is made of on it.

- **The code.** Each vertex of the chunks' meshes, the terrain and the tree models carries a byte,
  `code` (`CODE` in `src/render/material-code.ts`): clay tiles, stone slabs, sheet metal, stone,
  plaster and concrete, asphalt, paving, gravel, earth, grass, rock or leaves; `plain` (0) takes no
  pattern, nor do the windows' four codes ([Windows by day](#windows-by-day)). A builder gives it with the colour, in the colour's top byte (`made(CODE.stone, hex)`),
  so what picks, dulls or hands on a colour takes the material with it and no change to the palette
  moves a code. A mesh without the attribute (the ground cover, a stand-in) reads 0. By a [ragged
  border](render-world.md#ragged-borders) the terrain takes the code of the side it draws.
- **The pattern.** `surfaceDetail` gives how much lighter or darker than its own colour a face is at
  a point of the world: tile rows down the slope, each tile a shade of its own; courses of stone
  blocks and flagstones in a running bond; worn and bleached patches on plaster; patches and a
  0.25 m grain on roads and ground; boughs and tufts in a crown's volume. It multiplies the albedo
  before the wet, the puddles and the snow, which lie over it, and the lights and shadows are as
  without it.
- **No crawl.** Nothing in a pattern reads the clock or the light. The point is worked out from the
  texel's whole number on the world's grid (`uTexelCorner`, which `PixelView.render` writes) and the
  face's plane, never from the interpolated varying: that one drifts by hundredths of a millimetre
  as the view scrolls, and 24–138 texels in 340,000 crossed a mark's edge at each step. A
  scroll now changes no more of them by over 2/255 than it does with the switch off. A crown, which the wind
  shears, keeps the varying. Marks a texel wide or less at the view's zoom fade out, and the tile
  rows' channels from 12 texels a metre down, so a turn or a fast car's wider view does not shimmer.
- **How flat the frame is** (2027-01-01, 1920 × 1080, a clear 15:00 on 20 June, High, on foot): the
  share of texels with the colour of all four neighbours falls from 77% to 3% at Equi Terme (1804,
  721), from 80% to 4% in Sarzana (−13599, −5397) and from 70% to 5% at Monzone station (−494, 437).
- **Cost** (2027-01-01, Radeon RX 9070 XT, Edge, the switch off and on in turn, the median of 24
  pairs): +0.03 to +0.05 ms of GPU time a frame at 1280 × 720 and +0.06 to +0.08 ms at 3840 × 2160 at
  the same three spots. The switch compiles nothing: 27 programs before and after it.

### Windows by day

**Windows by day** (`windows.ts`, in the solid variant alone) look like glass set in a wall, from the
window codes their faces carry ([Openings](render-buildings.md#openings)). Every preset draws them;
only the glint has a switch, [Shine](#shine)'s.

- **The reveal.** The first texel under a window's head, and the one beside the jamb the sun stands
  behind, take half the face's colour (`REVEAL`): the jamb's shadow falls on the side the sun comes
  from, as in any recess. With the sun within 0.2 of square to the wall (`ASIDE`) no jamb throws one.
  The lines are one texel wide at any zoom. Closed shutters take them too.
- **Where a window ends.** No vertex carries it. A wall's quad ends each of its triangles on its head,
  one at each jamb, and a flat varying is its triangle's last vertex, so `vFacePoint` is the corner the
  shadow runs from (`windows.test.ts` checks the quads). Under a roller shutter the line starts where
  the shutter's foot, 3 cm out (`LIP`), leaves the pane in sight.
- **The sky in the glass.** Glass adds a share of the sky's radiance (`uSkyColour`, which the puddles
  mirror too), 0.31 in streaks that slant down the panes and 0.18 between them (`SKY_HELD`), so it is
  blue at a clear noon, grey under an overcast sky and warm at sunset: a streak on a school in Sarzana
  reads (103, 110, 118), (99, 101, 105) and, at 20:40 on 20 June, (137, 108, 84). The thin streak of
  each pair goes where it would be under 1.5 texels wide. A hash leaves 38% of the pairs out
  (`PLAIN`), so the panes of a long front differ and about a third are plain. It goes by the pair's
  place along the wall and the window's head, as nothing tells a pane's two triangles they are one
  pane: a hash of their jambs would cut it along its diagonal.
- **Night.** Reveal, sky and glint fade by `uNight` and are gone at full night: at 23:30 in Sarzana,
  Fivizzano and Monzone at most 4 texels of 921,600 moved, by 1/255 (2027-01-01).
- **Cost** (2027-01-01, a busy Ryzen 7 9800X3D, each in turn with the build before): drawing the
  buildings of Sarzana's 182 chunks takes 0.72 ms a chunk (0.74), the slowest 3.5 ms (3.3), with the
  same triangles; a frame of the school above at sunset takes 0.41 ms of GPU time at 1280 × 720 on a
  Radeon RX 9070 XT (0.39, the median of 24 rounds).

### Flowers on the crowns

A crown's flowers are drawn in the tree variant's fragment stage (`TREE_BLOSSOM`,
`src/render/sky/season.ts`), before surface detail, so its clumps, the wet and the snow lie over them.

- The vertex stage decides which faces are in flower ([Flowering](../weather/leaves.md#flowering)) and
  hands each its flowers' colour (`vBlossom`, black for none) and its normal in the world (in
  `vFaceNormal`), flat over the face. The vertex colour stays the leaves'.
- The fragment stage lays a grid across the face and down it and hangs one tassel in each cell
  (`TASSEL`). A threshold on the leaf clumps' noise, tried first, gathered the flowers into patches like
  camouflage.
- The grid reads the crown's rest pose, which moves neither with the view nor with the wind: a crown
  moved seven texels took 99% of its flowers' texels with it, and a scroll changed at most 2 of 7,000.
- Out of flower the frame is the one without it, texel for texel (20 April, 25 July and 28 October at
  Mezzana and in the wood at (−1300, 8700), 2027-01-01).
- The flowers do not fade as the view zooms out, as surface detail's marks do: faded to their mean they would
  be the flat pale faces they replace. A tassel is 1.25 texels wide from a fast car at 1920 × 1080 and
  0.83 at 1280 × 720.
- Cost (2027-01-01, Radeon RX 9070 XT, Edge, 1920 × 1080, the median of 24 pairs or more against the
  shader without them): +0.05 ms of GPU time a frame at Mezzana and +0.2 ms in the wood, whose millions of
  tree vertices each work out their face's flowers, in flower or not.

### The vertex flat values come from

`vCode`, `vFaceNormal`, `vFacePoint` and `vBlossom` are `flat`: one vertex gives each to its whole
face. WebGL takes the face's last vertex and Direct3D its first, so Edge and Chrome on Windows
(ANGLE) put a geometry shader in front of every lit face to turn it round.

- The trees, which are most of a wood's faces, take the first: `flatFromFirst`
  (`src/render/provoking.ts`) asks for it through `WEBGL_provoking_vertex` as each tree mesh is drawn
  and gives WebGL's order back after it. A browser offers the extension only where the first vertex is
  the cheaper; without it the trees are drawn as before. Chrome, Edge and Firefox have it on
  Direct3D. A tree's face has no `vFacePoint`, and its vertices agree on every other value but
  one: a conifer's tiers and every trunk keep the smooth normals of three's cones and cylinders, so
  `vFaceNormal` turns with the vertex there. A trunk has no pattern to show it and a tier only its
  5% speckle; a pattern that reads the normal on either needs flat ones first.
- Everything else keeps the last, as [a window's reveal](#windows-by-day) starts from it: asked for
  over the whole frame, the first moved 54,512 texels of Sarzana's 2,073,600, and for the trees alone
  none.
- It saves a third of a wood's frame, as much as over the whole frame: 2.32 to 1.59 ms of GPU time at
  (−1300, 8700) on 10 June and 2.29 to 1.59 ms on 5 November, before the crowns had leaf clumps
  (2027-01-01, Radeon RX 9070 XT, Edge, 1920 × 1080, 7 rounds in turn, the shadow pass included).

### Rivers, lakes and the sea

- Rivers and streams left the decal mesh for their own layer (`RibbonSpec.flowing` in `ribbons.ts`),
  cut by the same chunk rule, so a chunk still equals a cut: water takes no snow and no wet
  darkening. Its vertices lie on the bed and carry `stage`, `flow` and `held` (`WaterTriangles` in
  `geometry.ts`); `uRiverStage` (q^0.547) lifts them to the rivers' level, at least `held` (how far
  the bed lies under the sea's level), and `uRiverSpeed` (q^0.453) carries the streaks, slower by
  the same share where the sea holds the water up, both written by `applyWater`
  (`render/sky/water-shader.ts`, the water variant's GLSL) from `SkyViewModel.flow`. A lake's
  vertices lie at its level and the sea's 0.05 m over it (`OVER_BED`, as a river polygon's over its
  bed, so the two meet flush at a mouth), with `stage` 0, and carry their `still` depth, which
  shades them and lifts nothing. Each vertex carries its share of the sea's look (`sea`): the sea's
  1, river water the sea holds up by how far it holds it (`seaShare`: none to 0.5 m, whole from
  1.2 m; a river polygon's by its own waterway's bed, the piece of its reaches whose bed lies
  deepest), the rest 0. The shader draws a lake's and a river's shallows and depth under it and
  over them the sea's colour, from its shallows' (`PALETTE.seaShallow`) to the deep sea's over
  0–6 m, in the bands of its swell (`swellAt` in `swell.ts`, which the sky host rolls on each
  frame), and on the sea's own water, which no river lifts, its foam wherever it is under 0.3 m
  deep, a crisp edge, and none of the current's streaks ([water.md](../water/look.md)). The two
  attributes cost nothing measurable: on Lunigiana at the start (seed 7, dev server) the JS heap
  after GC is 191 MB with them and without, the chunks within 640 m of Monzone station build in 174
  ms (177 without, Node, the third pass); on the retired coast test region 110 m off Marinella's
  beach, where the chunks within 640 m hold 802,944 water vertices, 78–79 MB (77 without) and 212 ms
  (202), and both hold 60 fps with no frame over 16.8 ms (2026-11-17).
### Cost

- Cost: +0.015 ms a render at Monzone with snow, wet, clouds and wind on (0.25–0.27 ms against
  0.24–0.26 ms unpatched, 640 × 317 target, about 92 draw calls).
### Shine

- **Shine** (a graphics switch, Medium, High and Ultra; `shine.ts`). The water, road, terrain, solid
  and actor variants define `SHINE`, and their direct-light step (`RE_Direct`) wraps three's Lambert one.
  After the diffuse light, each light that reaches the face's front adds a glint in two steps:
  `SHINE_GAIN × SHINE_HALF` of the light's colour where the half vector lies within the outer cone
  of the shine normal, `SHINE_GAIN` within the inner one (0.175 and 0.5 on the water and the roads,
  0.28 and 0.8 on the windows, 0.06 and 0.4 on the vehicles). The key light (sun or moon, clouded), the 4 headlight spots and
  the street lamps all take it, so the night lights glint with no light added; on the paving the key
  light does not (`SHINE_KEY`), as it would whiten every wet road at once.
  - **How much shines.** The water shines whole. A road shines by its wetness off the snow
    (`wet · (1 − snow)`), so a dry road stays matte, and the terrain does the same where it is paved. An actor shines by its material's own `uGloss`
    uniform, as the lamp materials' `uDay` is one: 1 on `vehicleMaterial`, 0 on `actorMaterial`, the
    blood, the tyre marks and the smoke. So cars glint while people, animals and trains stay matte,
    and a burnt-out wreck goes back to `actorMaterial`. Of the solid variant only the streaks in the
    windows' glass shine, by how far it is day; walls and roofs stay matte.
  - **The windows.** A view from 30° up never sees the sun mirrored in an upright pane, so a window
    glints by heading alone (`SHINE_PLAN`): where the sum of the directions to the sun and to the camera, seen
    from above, points straight out of the front. The higher the sun, the less its heading counts. No lamp
    or headlight glints in it (`shineLight`), though lamps burn by day in fog. Each streak is tilted its own way, so a front lights some of them and
    others as the sun moves on, while its heading crosses some 50°.
  - **The streak.** On the road the cone is 8 times longer toward the camera than across
    (`SHINE_STRETCH`), so a lamp's glint draws out toward the viewer.
  - **The sparkle.** Each 0.25 m square of water tilts its shine normal by a lattice hash of its
    place on the map, so the sun lights scattered texels rather than one disc. A wet road's grain
    tilts less and holds still, and a puddle not at all. The water's tilt re-rolls once per tick of
    `uSparkle`, at the square's own offset in the tick: 3 ticks a second of sim time
    (`SPARKLE.hz`), under WCAG 2.3.1's three flashes (`shine.test.ts`). The phase stands still in
    the pause and under `prefers-reduced-motion` (`advanceSparkle`).
  - **No compile.** `uShine` and `uGloss` are uniforms, so the switch compiles nothing, and cars
    share the actor program with the rest. Off, the wrap adds nothing to any light.
  - **With the bloom.** A full glint of the sun can pass full brightness, so with the bloom on it
    spills a faint halo round it as a lamp does ([Bloom](render-post.md#bloom)): at the Magra's mouth at a clear
    noon the switch then changes 42% of the frame, by 6/255 on average, against 1.5% without.

## Shader warm-up and draw order

Every program is compiled before the first frame, and every transparent object has a fixed draw
order.

- `PixelView.compile(scene, extra)` binds the HalfFloat target, then compiles the scene and the
  stand-ins (`src/render/stand-ins.ts`): one tiny mesh per material the world and the actors draw,
  the blood pools' `bloodMaterial` included, built as the real meshes are (vertex colours; a tree
  instanced with instance colours; a car with its lamps off and its x-ray box shown, since a node
  builds its proxy only the first time it shows one, a mesh with lamps on, and meshes with the
  signal lamps on and off), never drawn and freed after. A train needs nothing more: its bodies,
  lamps and x-ray boxes use materials the stand-ins hold, so one first met mid-game compiles
  nothing. The level crossings' nodes are in the scene from the start (`makeEffects`), hidden until
  their ground is in memory; their materials are among the stand-ins'. Without
  the target bound, each program compiled as an sRGB-output twin no frame uses (26 programs at
  ready), and the real one again at the first draw. `stand-ins.test.ts` fails when a material a
  world build, an actor, a driven train with its lamps both ways or a crossing lit and dark draws
  is missing from the stand-ins.
- Transparent objects draw in an explicit `renderOrder` (`DRAW_ORDER` in `src/render/order.ts`),
  so their order never depends on three's sort by distance: blob shadows 0, tyre marks, wakes
  and a blast's crater 1, smoke (tyres, engines, chimneys), a blast's billows and a crash's dust, the
  falling leaves (a crash's too) and the x-ray proxies 2, a wreck's flames and the fires a blast
  leaves and the birds 3, a blast's and a crash's sparks 4, bolts 5, rain and snow 6, the lamp beams
  and the fireflies 7. The x-ray proxies and the ground cover are opaque, and three draws the opaque
  list by the same order before the transparent one: the proxies after the opaque world, the cover
  (3) after them, so a tuft never lights a proxy. The blob shadows draw in the tyre marks' material
  and vertex layout, so their program is the marks' and needs no stand-in of its own. The snow
  tracks share the tyre marks' order and program, and the spray and dust the smoke's
  (`render/trails`), as the footprints do and the exhaust and breath (`render/cold`); three draws a
  tie in the order the meshes were made, and the tracks are made first, so a skid mark shows over
  the track it crosses. The lamp beams need none either: their mesh waits hidden in the scene from
  the sky host's construction, and three's `compile` builds hidden meshes too. Nor do the falling
  leaves, the fireflies, the chimneys' smoke and the birds: all wait in the scene from
  `makeEffects`, the leaves, the chimneys' puffs and the birds in the smoke's program and the
  fireflies' points with their own, whether Ambient life is on or off.
- 28 programs at "Press any key" (seed 3, 2027-01-01): the blasts' `weather-billow` added 1 to the
  27 before it, and 28 held after two blasts in play. 27 before it (seed 42, 2026-12-30): the water
  reflections' depth blocks added 1 to the 26 before them, drawn once behind the title card whether
  the switch is on or off; 27 held after the switch went off and on in play and behind the settings.
  26 before it (2026-12-20): the fireflies' points added 1 to the 25 before them, and the falling
  leaves none; 26 held with 43 fireflies drawn on a June night by the Magra and with 49 leaves in
  the air at a wood's edge on 5 November, each after every switch's every level set in play and
  behind the settings; still 26 once the leaves kept the higher alpha (a blend, not a program), with
  119 leaves in the Windy regime there. 25 before it (2026-12-19): the ground cover's
  `weather-cover` added 1 to the 24 before it, compiled by its stand-in whether the switch is on or
  off; 25 held once the cover had drawn at High, and after every switch's every level set in play
  and behind the settings. 24 before it (2026-12-18): the lamp beams' cones added 1 to the 23 before
  them; the sun shafts add none, a branch of the post pass, and Shine none, as the vehicles share
  the actors' program. The water reflections add none either (2026-12-19), a branch of the post pass
  and a line of the water variant, and 24 held after each preset, Shadows level and effect switch
  each way in the dialog and in play. Weather detail adds none (2026-12-19): the splashes are a
  branch of the post pass, the snow tracks a second ring in the tyre marks' program and the spray
  and dust a second pool in the smoke's, as the footprints, the exhaust and the breath (2026-12-31)
  are a ring and a pool more in the same two; 24 held in a storm after each of its levels in the
  dialog and in play, with every preset, Shadows level and effect switch. The bloom's bright pass
  and blur (one program the blur draws with twice) had added 2 to the 21 before them, which were one
  more than before the blit's split into the post and present passes. Still 24 after every graphics
  preset, every Shadows level and every effect switch each way, in play and behind the settings,
  from a first start at High and from a stored Low (2026-12-18: each preset, Shadows level and
  effect clicked in the dialog, then each changed in play; 45 counts each; Shine kept 21 before the
  bloom, 23 with it and 24 with the lamp beams, through every preset and every switch's every level
  set in play through `gta.graphics`). One of them, not in the list below, is the lamp program a
  second time: each level crossing's lenses wait hidden on an empty geometry until their ground is
  in memory, and three's `compile` builds hidden meshes too, so the lamp shader compiles once more
  without a position or a normal, a variant no frame draws. 19 when counted after the see-through
  cut, still 19 after 15 s behind the houses with the cut open (18 before the cut's terrain variant,
  still 18 after a blast beside the player in a night storm; 10 before the day cycle; 16 with it
  before the wrecks and blasts, still 16 after a tour of the map's corners, Monte Sagro and Viano at
  every hour and regime, bolts and a night drive): `weather-solid`, `-terrain`, `-cover` (the ground
  cover's, since 2026-12-19), `-road`, `-water` and `-tree`; `weather-actor` four times (people,
  animals, cars in `vehicleMaterial`, trains, the crossings' arms and blood pools; marks with vertex
  alpha; instanced smoke and the falling leaves; a blast's instanced debris and a crash's glass);
  `weather-billow` (a blast's fire, smoke and dust); the glow and lamp materials (the vehicle and
  signal lamps share one); rain and snow; the lamp beams; the fireflies' points; the bolts' line
  material; the fire (a wreck's flames, a blast's small fires and sparks, a crash's sparks); the
  x-ray; two depth programs; the post pass, the bloom's bright pass and blur, and the present pass.
  All but the present pass write linear colour into a target.
