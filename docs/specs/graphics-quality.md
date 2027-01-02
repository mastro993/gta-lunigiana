# Graphics quality

**Status:** built (issues #218–#224). The Problem describes the game before it; what the game does now
is in [Rendering: post pass and bloom](../architecture/render-post.md) and the other render topics of
[architecture.md](../architecture.md).

## Problem

The game has one look, the same on every machine, with no way to make it richer on a strong
computer or lighter on a weak one. The look is the settled one ([render
standards](../standards/render.md)): low-poly 3D in a target about 270 texels tall, upscaled
nearest-neighbour, with depth-edge outlines, fog, haze, exposure and the night grade in one post
pass, hard 2048 sun shadows (`BasicShadowMap`, `src/main.ts`) and flat Lambert materials. What the
code shows today:

- **Nothing shines.** Every lit material is a `MeshLambertMaterial` with flat shading
  (`src/render/geometry.ts`): no water, wet road or car body catches the sun or a lamp.
- **No contact shade.** Only the sun's shadow map darkens a corner: under a car, at a wall's foot or
  between the houses of a village, a face lit by the sky is as bright as one in the open.
- **Lamps clip.** A texel past full brightness is scaled down whole (`atmosphere` in
  `src/render/sky/post.ts`), so a lamp, a lit window or a fire never spills light round it, though
  the HalfFloat target holds the excess.
- **The post pass repeats itself.** Its fragment shader (`FRAGMENT` in `src/render/pipeline.ts`)
  runs once per device pixel and works out its texel from `gl_FragCoord`, so the outlines' five
  depth taps and the fog run 9 times per texel on the desktop profile (1280 × 720, scale 3), 16
  times on the phone profile (844 × 390 at a pixel ratio of 3, scale 4) and at 1080p, and 64 times
  at 4K (scale 8). Every effect added to that pass would pay the same factor.
- **A weak computer has no way out.** The shadow pass is the costliest GPU item
  ([architecture](../architecture/render-sky.md#lights)), and only the night turns it off.
- **The ground is bare and still.** A meadow, a river's gravel or a scree slope is one colour per
  4 m cell (`COVER_LOOK` in `src/render/cover-look.ts`), with nothing standing on it at the camera's
  12–20 cm texels, and the countryside has no small life: no leaves falling in autumn, no
  fireflies over the meadows on a June night.

## Outcome

On a strong computer the world looks richer: contact shade, lit crease edges, distance haze, lamps
that glow, light in the fog, water, wet roads and cars that shine, rain that splashes, grass tufts,
flowers and stones on the ground, leaves falling in autumn and fireflies on summer nights. On a weak
one the player opens Settings, picks Low, and the game drops its shadows and every new effect, and
takes less GPU time per frame than at High. We know it when the checks under Acceptance pass and
each slice's before/after previews show its effect at several map areas and conditions.

## Scope

In: a Graphics section in Settings with four graphics presets and a graphics switch per effect;
the post pass moved to texel resolution; ten effects and a Shadows switch, each in the table
under Behavior (a planned eleventh effect, Smooth gradients, was dropped in slice 4:
Assumptions); and, from issue #224, a cut of the start heap, then ground cover (grass tufts,
flowers, stones) and ambient life (falling leaves, fireflies), a switch each (decisions 7 to 9).

Out: chimney smoke (decision 10, since superseded). Out for good, as they fight the settled look (decision 6):
antialiasing, soft shadows, a higher internal resolution, depth of field, motion blur, film grain,
chromatic aberration, filmic tone mapping, lens flare and screen-space god rays. Out: lowering the
quality by itself (decision 3).

## Behavior

Decisions (the user's, 2026-12-14):

1. **The set.** Every effect in the table below, each with its own switch. Ground cover and ambient
   life wait for a follow-up issue, behind the heap budget (issue #224, decided in 7 to 10).
2. **The first launch** picks the preset by device: Medium where the pointer is coarse (the game's
   mobile mode, phones and tablets), High elsewhere. A choice the player made wins from then on.
3. **No automatic lowering.** Only the player changes the quality; the game never steps it down on
   a slow frame.
4. **The new look is on by default**, by the table's columns: Medium turns on the cheap effects,
   High the rest. Each effect's pull request shows before/after previews, and the user can veto
   any effect's default there.
5. **Hard pixel look kept.** Every effect is computed at texel resolution, locked to the world's
   texels, and upscaled nearest-neighbour with the rest; shadows stay hard (`BasicShadowMap`); no
   effect blurs across the texel grid or swims as the view scrolls.
6. **Not built**: the techniques under Scope's "Out for good", for the reasons in
   [ADR 0010](../adr/0010-graphics-presets-of-switches.md).

Decisions (the user's, 2026-12-19, issue #224):

7. **The heap first.** A slice of its own cuts the start heap before either new effect is built,
   with the game's behaviour unchanged, so they land with room under the 150 MB budget.
8. **Two switches.** Ground cover (grass tufts, flowers and stones) and Ambient life (falling
   leaves and fireflies), each a checkbox like the other effects, not one per thing.
9. **Their presets.** Ground cover is on at High and Ultra only, so a phone's first launch
   (Medium) draws none of its tufts; Ambient life is on from Medium.
10. **No chimney smoke.** No building has a chimney yet (they come with the building types' slice 3,
    issue #162), and ambient life is the falling leaves and the fireflies. Superseded by issue
    #338: the houses have chimneys now, and they smoke under Ambient life
    ([Chimney smoke](../weather/look.md#chimney-smoke)). Since issue #340 swifts and gulls fly under
    it too ([Rendering: swifts and gulls](../architecture/render-birds.md)).

### The switches

| Switch | What the player sees | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| Shadows | Off: no sun shadows and no hill shade, a soft round shadow under each person, animal and vehicle; Normal: today's 2048 map, 0.3 m a shadow texel at the widest zoom; Sharp: a 4096 map, 0.15 m | Off | Normal | Normal | Sharp |
| Ambient occlusion | Dark contact under cars and people, at eaves and wall feet, in the gaps between houses, in two or three hard steps | off | off | on | on |
| Edge highlights | A one-texel light line along convex creases (roof ridges, wall corners, kerbs, car bodies), beside today's dark depth outlines | off | on | on | on |
| Distance haze | Ground far behind the focus fades toward the sky's colour by its depth, so ridges stand in layers | off | on | on | on |
| Surface detail | Tile rows on roofs, courses in bare stone, worn plaster, the grain of roads and ground, leaf clumps in the crowns | off | on | on | on |
| Bloom | Lamps, lit windows, headlights, signal lamps, fire, explosions and bolts spill light into the texels round them | off | on | on | on |
| Sun shafts | The sun through valley fog or hill cloud draws lit and shadowed beams; needs Shadows on | off | off | on | on |
| Lamp beams | At night in rain, snow or fog, headlight cones and street lamps' light show in the air | off | off | on | on |
| Shine | The sun and moon sparkle on water; lamps and headlights streak on wet roads, squares and puddles; the sun glints on vehicles' bodies and in windows | off | on | on | on |
| Reflections | Banks, bridges and houses mirrored in the water, people, cars and lights in wet roads and squares | off | off | on | on |
| Weather detail | Off; Low: rain splashes on the ground, snow tracks behind wheels and footprints in snow (#339); High: also spray behind cars on wet roads and dust behind them on unpaved ones, and exhaust and breath in cold air (#339) | Off | Low | High | High |
| Golden hour | Warmer light at sunrise and sunset, bluer at dusk; noon untouched | off | on | on | on |
| Ground cover | Grass tufts standing in the meadows, pastures, gardens and olive groves, flowers among them in spring and early summer, and stones on scree, bare rock and the rivers' gravel | off | off | on | on |
| Ambient life | Leaves falling from the broadleaf trees round the player while they drop them in autumn, fireflies blinking over meadows and wood edges on warm early-summer nights, smoke from the chimneys of lived-in houses on cold days, and by day swifts over the old centres in early summer and gulls along the coast | off | on | on | on |

### Flows

- **Choosing a preset.** Esc (or II on a touch screen) opens Settings; the game pauses and the
  last frame shows dimmed behind the dialog. Under Gameplay's Vehicle physics, a Graphics section
  holds the four presets as radios, as Vehicle physics does, and under them the switches. Picking a
  preset sets every switch to its column, and the frame behind the dialog is drawn again at once
  with the new switches (the sky host's draw, then the view, with the sim still paused), so the
  player sees the change before resuming.
- **Changing one switch.** The switch applies at once, the frame behind redraws, and when the
  switches no longer match a preset none is checked and a note reads "Custom", as Vehicle physics'
  note does.
- **Sun shafts without shadows.** The shafts read the shadow map, so with Shadows Off the Sun
  shafts switch is disabled, its note says it needs Shadows, and no march runs. Whenever the sky
  host skips the shadow pass (no key light through the clouds, a moonless night) the shafts skip
  their march too.
- **Next visit.** The choice is kept in `localStorage`: a preset's name while the switches match
  it, else the switches themselves. Where storage is blocked the game starts at the device's
  preset and keeps the choice for the session only.
- **A stored choice the game cannot read** (an unknown preset name, a missing or unknown switch, a
  value of the wrong kind) falls back switch by switch to the device's preset; nothing is reported
  to the player.
- **A switch that is off costs little.** Its passes are not rendered, and its shader code sits
  behind a branch on a uniform the whole frame shares, so its texture taps are skipped. Changing a
  switch compiles no shader, during play or behind the dialog. A change can still reallocate GPU
  memory on the next frame: when Ambient occlusion, Edge highlights or Bloom moves the target's
  margin, `PixelView` resizes the scene target, `graded` and the bloom's grids (`fit`), and a
  change to or from Sharp resizes the shadow map on the next shadow pass.
- **Ground cover on and off.** Turning Ground cover on behind the dialog, where the game is paused
  and nothing streams, lays the tufts, flowers and stones of every chunk in memory at once (about
  1 ms a chunk) before the frame behind is drawn again, so the player sees them before resuming;
  turned on in play, it lays them over the next frames, nearest first, inside the 4 ms a frame the
  chunks share. Turning it off removes them at once and frees their buffers. No shader compiles
  either way.
- **Reduced motion.** Under `prefers-reduced-motion` the water's sparkle and the rain's splashes
  hold still instead of twinkling, and the fireflies glow steadily instead of blinking.

## UX

The Graphics section reuses the Settings dialog's markup and its Vehicle physics pattern
(`src/hud/settings.ts`, `index.html` `#settings`, `src/hud/hud.css`): a `fieldset` of preset
radios with a one-line description each, then one row per switch (a checkbox for on/off; a radio
group for Shadows and Weather detail), each with its one-line "what you see" from the table above.
The game has no component library; the settings' own elements are the components to reuse. Focus,
Esc and the pause button behave as they do today ([HUD standards](../standards/hud.md)).

On a phone held landscape (390 CSS px tall) the dialog no longer fits: its body scrolls between the
title and a Resume button pinned at its foot, so Resume is always one tap away (a touch screen has
no Esc).

## Design

How it is built ([ADR 0011](../adr/0011-effects-in-a-texel-post-chain.md)):

```
scene ──► target (texel res + margin, HalfFloat, depth; water's mirror share in alpha)
            │
            ▼
        post pass (texel res) ──► graded (texel res, 32-bit float, linear, before the limit)
          water reflections · outlines · edge highlights · ambient occlusion · rain splashes ·
          fog · haze · distance haze · sun shafts · exposure · overcast and night grades ·
          golden hour
            │
            ├──► bloom (only when on): bright pass at ½, blur at ¼, grids on the world's texels
            ▼
        present pass (device res): graded[texel] + bloom ─► limit ─► sRGB, sub-texel offset
```

- **Post at texel resolution.** The post pass renders into a texel-sized 32-bit float target
  (`graded`), and a present pass upscales it with today's integer scale and sub-texel offset; the
  limit and the sRGB step move to the present pass. A 32-bit float stores the shader's value
  exactly (a HalfFloat rounds it, and the 8-bit output would differ by a step on some texels).
  Where the browser cannot render to a 32-bit float target (`EXT_color_buffer_float`), `graded`
  falls back to HalfFloat. The outlines and fog then run once per texel.
  [ADR 0011](../adr/0011-effects-in-a-texel-post-chain.md).
- **A wider margin.** The target keeps a margin of texels past the screen on each side (1 before
  slice 3, for the sub-texel offset); it grows to the widest kernel an effect reads sideways (ambient
  occlusion's radius at the nearest zoom, the bloom's blur), so nothing pops in at the screen's
  edge. The margin grows by whole texels on both sides, so every texel's world point is unchanged,
  and only while an effect that reads past the screen is on: a bigger target changes the
  projection's rounding, and shadow edges flip (slice 3 measured it). The water reflections are
  the exception: a ray reads up to 256 texels up the screen, more than any margin would hold, so
  the margin never grows for them and a mirror fades out over the ray's last 16 steps before it
  would leave the target, by the top or by the side it climbs toward (slice 8).
- **Normals from depth.** The orthographic camera makes each texel's world point exact from the
  depth texture (the fog already uses it), and flat shading makes each face's normal the cross of
  its neighbours' differences, taking on each axis the side whose two texels continue the texel's
  own face (the nearer neighbour picked the flatter face at a crease), so an edge never bends it.
  Ambient occlusion, edge highlights, splashes and reflections read these normals (slice 3 builds
  them); no material writes a second buffer.
- **World-locked grids.** Every pattern an effect lays down is keyed to the world, not to the
  target, so the static world never shimmers as the view scrolls, as `pipeline.ts` promises today.
  The bloom's ½ and ¼ cells are keyed to the snapped camera's texel index (the world's texels,
  `uBloomPhase`). The splashes' and the sparkle's hashes are keyed to cells of 0.25 m on the map
  (`SPLASH.cell` in `src/render/splashes.ts`, `SHINE.water.cell` in `src/render/sky/shine.ts`).
- **The mirror share in the target's alpha.** three's opaque materials write alpha 1
  (`opaque_fragment` under `OPAQUE`); the water variant's patch sets `gl_FragColor.a` after that
  chunk, below 1 by how much the water mirrors. Wet paving writes 1 plus a sixteenth of its share
  (`PAVED_MARK` in `src/render/reflections.ts`, under 1.03125). The actor variant's patch writes 2 (`ACTOR_ALPHA`
  in `src/render/sky/surface.ts`, slice 9): the rain splashes skip the people, animals, vehicles
  and trains, and the reflections read it as no mirror share. Every other opaque material keeps 1,
  and smoke or rain blended over water or wet paving draws it toward 1, so less mirrors under them; the lamp beams add to
  the colour only and leave it. The post pass reflects first, where alpha is under 1 or in the paving's range, from the
  scene as drawn (before the outlines and the atmosphere); the present pass writes alpha 1 to the
  canvas (the renderer has no alpha).
- **Shine in the materials.** One patch of the lit variants' direct-light step
  (`src/render/sky/surface.ts`) adds a specular term, quantised to two steps, for the key light and
  the night lights alike, scaled per variant: the water's sparkle (its normal jittered by a
  world-locked hash), the road's by its wetness, and the vehicles' through a new vehicle material
  on the actor program (a per-material uniform, as the lamp materials' `uDay` is, with its own
  stand-in). A vehicle's glass is vertex-coloured boxes merged into its body, told apart by
  nothing but colour, so paint and glass glint alike.
- **Switches are uniforms.** Every effect in a shader reads a shared uniform cell, as the weather
  does (`SKY_UNIFORMS`), and is never a `#define`; the lights rule in the render standards holds
  (no light added, removed or its `castShadow` toggled). Each effect writes its per-frame uniforms
  every frame, on or off, so a switch turned on behind the dialog shows the right frame.
- **Shadows through the sky host.** The sky host takes the Shadows level as an input to its one
  decision on the shadow pass (`shadowMap.autoUpdate`, today the key light's share through the
  clouds): Off sets the key light's `shadow.intensity` to 0 and skips the pass, so the lit
  programs still sample the map once per fragment but the pass, the costliest GPU item, is gone;
  Sharp sets the map to 4096, which resizes on the next shadow pass, so a change of level sets
  `shadowMap.needsUpdate`. A 4096 map holds about 128 MB of GPU memory against 32 MB at 2048 (a
  depth and a colour attachment; slice 2 measures it). The blob shadows are a dark disc under each
  person, animal and vehicle, fading at the rim, drawn only while Shadows is Off.
- **Sun shafts** march each fogged texel's view ray through the fog layers in 8 to 16 steps,
  sampling the key light's shadow map (a nearest-filtered depth texture in three 0.186), so the sun
  lights the fog only where nothing shadows it. The map is cast from at least 20° up
  (`SHADOW_FLOOR`, [architecture](../architecture/render-sky.md#lights)), and the beams follow that
  direction, as the shadows on the ground do. Texels with no fog, and frames whose shadow pass is
  skipped, skip the march.
- **Lamp beams** are one instanced additive cone mesh over the headlight pool's 4 lights and
  the street lamps round the view, placed each frame, drawn only when the lamps are on, the air holds
  rain, snow, fog or haze, and the switch is on.
- **Draw order.** Two new transparent objects take `DRAW_ORDER` slots (`src/render/order.ts`): the
  blob shadows first, before the tyre marks; the lamp beams last, after rain and snow. Neither
  needs a stand-in (`src/render/stand-ins.ts`): the blob shadows draw in the tyre marks' material,
  so they share its program, and the lamp beams' mesh is in the scene from the sky host's
  construction, so the warm-up compiles it with the scene.
- **Weather detail.** Splashes are drawn in the post pass on up-facing texels, hashed by world cell
  and sim time and scaled by the rain at the focus, with no geometry. Spray and dust are a pool of
  256 puffs of their own in the smoke's instanced program (`src/render/smoke.ts`), emitted by the
  effects host (`src/render/effects.ts`) behind each vehicle in view on a wet road or an unpaved
  one. Snow tracks are a second ring buffer of 4,096 quads in the tyre marks' program
  (`src/render/marks.ts`), fed by every wheel of a vehicle in view that rolls where the sim's snow
  on the road (`groundAt`) covers it, so they never evict the skid marks.
- **Ground cover is laid per chunk while it is on**
  ([ADR 0013](../adr/0013-ground-cover-is-laid-per-chunk-while-on.md)). A spot grows what the
  terrain draws under it: a triangle drawn as bare rock (its normal under `ROCK_NORMAL_Y`) grows
  stones, as rock does, and a cell drawn in its cover's bare variant (a school's asphalt, a
  vineyard's dirt rows, an olive grove's terrace strips) grows nothing; otherwise its 4 m cell's
  land cover decides:

  | Grows | Covers |
  |---|---|
  | grass tufts, flowers among them | meadow, grassland, piste, park, olive |
  | grass tufts | residential, school, scrub, sparse, vineyard, ruins |
  | stones | scree, rock, sparse, quarry, pebble, river, ruins |
  | nothing | forest, conifer, mixed, farmland, farmyard, pitch, cemetery, parking, industrial, paved, platform, lake, sea, sand, and every apron cell past the map's bounds |

  A cell has 12 spots (slice 11's previews set it), each placed, given its kind and
  sized by a hash of the cell's index counted from the region's anchor (`anchorOf`) and the spot's
  number, so a chunk's cover is the whole-map build's cut. A spot grows nothing where an at-grade
  road's carriageway or paving lies over it at the terrain's height (a test beside `surfaceAt`,
  built: on the roads of the tiles the chunk's terrain reads, each once, out to `surfaceAt`'s 0.5 m
  verge, skipping a deck or a tunnel more than 1 m off the terrain as `surfaceAt` does: `surfaceAt`
  alone answers "gravel" or "stone" for a track and a scree alike), on the track bed out to its foot
  (`trackNear` in `src/render/track-index.ts`), inside a river line's drawn water (the ribbon
  `waterPiece` lays, `reachOf` wide whatever the flow), inside a building's footprint or on a
  station platform, whose slab stands over the terrain (built: the copy of its rings the map keeps,
  `MAP.derived.platforms`; slice 11's review found 827 spots standing through the slabs). The river
  cover's stones lie on its bed whatever the day's flow, under the water when it runs high, so no
  lay reads the live discharge. The lifts' stations and carpets stand on few cells, and a tuft may
  stand under one: a known limit. Each spot stands on the drawn terrain's triangle under it
  (`terrainNodeY`, the cell split south-west to north-east). A chunk draws each kind as one
  instanced draw of a shared low-poly shape (a tuft of seven blades, built: three or four read as one-texel specks on slice 11's previews, a flower on its stem,
  a stone), with one `vec4` an instance: its place, and a code holding its seed, size, tint and
  ground face (whether it faces north, for the snow, as a tree's face rides in its phase's
  fraction; built: its north and east parts, which also light the blades as the ground under them
  and draw their snow by the ground's face, not their own normal); the array leaves the heap once uploaded. The world lays the cover as the flows say
  ("Ground cover on and off"), drops it when the switch turns off, and builds it again with the
  chunks after a lost WebGL context (slice 10). Its material is a lit weather variant with a
  stand-in (render standards, "Lit materials"): tufts receive the sun's shadows and cast none,
  sink away where the terrain shows snow (the terrain's rule, by height and the face in the code),
  dry toward straw with the summer drought (`uDryness`), and sway at their tips with the crowns'
  wind (built: the crowns' sway uniforms, its amplitude, lean and axis, with a flutter of their own
  in place of `VERTEX_SWAY`'s gust front, whose constants sit in a map input: a 20 m wave, half
  the front's, shifted by its `uGustShift` as the wind turns). A flower is open
  from 10 April at sea level, 5 days later per 100 m up (24 June at 1,500 m), for 42 days, its own days drawn within ±7 by its seed, and is drawn as a tuft
  outside them. The depth outlines would ring a shape whose top stands over about 0.5 m, as the
  ground behind it from the 30° view lies twice its height deeper, past the outlines' 1 m (built:
  the texel over a top lies a texel further down the ground, and a slope falling away from the
  view adds more, so a top over about 0.43 m is ringed on level ground at 8 texels a metre; slice
  11's review found 34% of the open flower heads and 18% of the tufts ringed on a meadow). So the
  cover marks its texels in the scene target's alpha (16, over the actors' 2), and the post pass
  outlines none of them; the rain splashes leave them as they leave the actors'.
- **Ambient life is two pools near the player**, made at start in the effects host
  (`src/render/effects.ts`) and fed each frame by `DrawEffects`, held still while the game is
  paused as the smoke is. Falling leaves: 128 small quads, each its tree's autumn colour, given
  off by the broadleaf trees within 40 m of the player from each tree's colouring day to its leaf
  fall (the 23 days `COLOURING` puts before the fall, each tree's days by its draw, as `leavesOf`
  meets them), more as its fall day nears and in a gust; a marcescent oak, whose dead leaves hang
  on (`Crown` "dead"), gives off a tenth as many from its fall to its leaf-out. A leaf flutters
  down drifting with the wind, lies on the ground under it for 3 s and shrinks away (built: one the
  wind carries out of view, 90 m from the player, shrinks away in the air). Fireflies: 64
  unlit points of one texel, bright enough for the bloom to spill round them, kept on a lattice of
  8 m cells keyed to the world within 50 m of the player: a cell qualifies when its cover is
  meadow, grassland, scrub, olive, park or sparse, or a wood's within 8 m of open ground, inside
  the fireflies' season at its height, from an hour after sunset to 23:30, with no rain falling,
  the wind under 4 m/s, the air at 15 °C or more and no lit street lamp within 25 m (`lampsIn`),
  and holds one when its hash falls under 0.4: about 49 in an open meadow, of the 123 cells within
  50 m, and past 64 the farthest stay dark. Each drifts 0.5–2 m over the ground and flashes about
  once a second.
- **The heap cut** (slice 10) frees about 19 MB of the phone's start heap at Medium (148.8 MB on
  `main` at b5be179b, 2026-12-19), each cut answering exactly as before, as the cuts under
  [Start-up](../architecture/start-up.md) did. The reading (`usedJSHeapSize`) counts every
  ArrayBuffer's backing store, and typed arrays held 60% of it, so the cuts are there:
  - the world's tree buckets hold one `Int32` a tree (its index in its tile's list and which of
    its nine images, itself or a mirror, stands in the chunk), where they held four `Float64`s,
    and a chunk's build works out its trees' place, size and seed from them (`bucketTileTrees` in
    `src/render/trees.ts`): 7.8 MB;
  - a chunk's static meshes drop their arrays once three has uploaded them (`staticMesh` in
    `src/render/world.ts`), as the tree models' do; nothing on the CPU reads them, and after a
    lost WebGL context the world drops every chunk in memory, so each builds again, its ground
    cover with it: 4.9 MB at the start, more as more chunks are drawn;
  - the world reads the chunk plan's boxes rather than a copy of them (`src/render/world.ts`):
    3.5 MB;
  - the global pieces by chunk are a map over the 867 chunks a piece reaches, not an array over
    all 145,780 (`bucketPieces` in `src/render/pieces.ts`): 2.8 MB.

  A prototype holding these and the tile trees as `Int32` read 126.1 MB against 148.8 (three runs
  each, alternating, production builds, headless Chrome on an M4 Pro), its first frame, longest
  task, p95 frame and download unchanged. The tile trees as `Int32` (3.3 MB, map-format code the
  map build imports), each edge's length worked out when read (3.3 MB) and the walk edges' list
  dropped once flagged (1.6 MB) are left for later: the four cuts clear the bar without them.
- **The settings.** The presets and the switches' type live in `src/render/graphics.ts`, with the
  one function that applies a set of switches to the view, the sky host and the effects; the
  player's choice lives in a store in `src/hud/graphics.ts`, kept in `localStorage` as
  `src/hud/handling.ts` keeps the vehicle physics, and parsed there at the boundary (the flow on an
  unreadable choice above).
- **Measuring the GPU.** `pnpm perf` never slows the GPU, so a preset's cost is its GPU time: slice
  1 adds a measure of the GPU time per frame (`EXT_disjoint_timer_query_webgl2` where the browser
  exposes it, else the frame time with vsync and the frame-rate limit off) at the desktop profile
  and at a 3840 × 2160 page, and each slice records its effect's cost in architecture.md.

## Assumptions

- **Shine is one switch** for water, wet roads, vehicles and windows: they share one shader patch
  and one cost; if the user wants them apart, the switch splits into a uniform each with no other
  change.
- **Vehicle shine** covers the road vehicles, not the trains, whose livery is matte, and glints on
  paint and glass alike.
- **Ultra is High with Sharp shadows.** A further Ultra-only knob waits until an effect needs one.
- **Sun shafts follow the shadows' direction**, cast from at least 20° up: a beam in the fog then
  lines up with the shadow it leaves on the ground.
- **Smooth gradients**, a 4 × 4 ordered dither of under one 8-bit step after the sRGB step, was to
  ship only if a preview showed banding in fog or sea gradients at Medium; with none, the slice
  closed with its screenshots and no code for it. Slice 4 found none: Medium frames of the valley
  fog at Aulla and Fosdinovo and of the sea off the Magra's mouth at noon, sunset and night step by
  single 8-bit levels (about 0.5 L* in the darkest sea), with no band visible at native scale, so it
  is not built.
- **The splashes and sparkle twinkle** at most 3 times a second per texel over small areas, under
  WCAG 2.3.1's flash threshold; a firefly flashes about once a second in one texel, under it too.
- **What grows where** follows the terrain's covers as Design lists them; how dense the tufts
  stand, their sizes and the flowers' colours (poppy red, daisy white, buttercup yellow, a few
  violet) are tuned on slice 11's previews, where the user can veto them (decision 4).
- **No ground cover in the woods, on roofs, decks or in tunnels**: the woods' floors keep their
  litter and undergrowth, and the cover grows on the terrain alone. Grass does not bend under feet
  or wheels.
- **The fireflies' season and hours** are the Italian species' (Luciola italica and lusitanica,
  Lampyris noctiluca: [lampyridae.it](https://www.lampyridae.it/en/notes-on-biology-of-italian-taxa/),
  [kraugh.it](https://www.kraugh.it/lucciole/)): from the end of May on the plain to the end of
  August at 1,300–1,500 m, from about an hour after sunset to 23:30, over meadows, hedgerows, wood
  edges and stream banks, shunning lit streets. The window is set from 25 May to 10 July at sea
  level, 3.5 days later per 100 m up (13 July to 28 August at 1,400 m); the rain, wind and 15 °C
  limits are ours.
- **Leaves fall only from the broadleaf trees** that drop them (`SEASONAL` in
  `src/sim/sky/leaves.ts`), not from evergreens, and gather in no pile: the woods' floor already
  turns to litter as they fall (`litterOf`).

## Acceptance

1. **Today's frame kept.** With every new switch off and Shadows Normal, shots at Monzone station at
   noon, in a night storm at Sarzana and in valley fog at dawn equal shots of the slice's merge-base
   taken in the same run at the same seed, game time and sim step. Slice 1 builds the lever (it
   holds the clock and pauses the sim before each shot, and shows first that the merge-base against
   itself is byte-equal). The bar is byte equality; where a slice's new shader code makes the GPU's
   compiler reorder float maths, at most 1/255 per channel, and the PR states the share of texels
   that differ.
2. **No compile on a change.** Cycling every switch on and off behind the Settings dialog and in
   play leaves `gta.renderer.info.programs.length` as it was at "Press any key", read once each
   effect has drawn with its switch on (Ground cover with its tufts in view, Ambient life with a
   firefly or a leaf in view).
3. **Budgets and GPU time.** `pnpm perf` holds every start-up budget on the desktop profile at High
   and on the phone profile at Medium ([Start-up budgets](../architecture/start-up-budgets.md)),
   and the GPU time per frame (Design, "Measuring the GPU") at Low is below High's at the desktop
   profile and at 3840 × 2160. A real phone's frame rate stays issue #178's.
4. **The choice kept.** A first launch with a coarse pointer starts at Medium, with a fine one at
   High; a reload keeps the player's preset or Custom switches; a stored choice with an unknown
   preset or switch starts at the device's preset for what it cannot read (unit tests on the
   store). With Shadows Off the Sun shafts switch is disabled.
5. **Each effect where it belongs.** Each effect's switch, turned on at its preset, changes the
   frame where the table says: each slice's previews show it before/after, with a difference image
   of on against off, at Monzone, Sarzana, the Magra's mouth and a valley in fog, at noon, at sunset
   and at night, in clear weather and in rain or snow.
6. **Reduced motion.** Under `prefers-reduced-motion` the sparkle's and the splashes' phase uniform
   holds still, and a firefly glows at a steady level instead of flashing (unit tests).
7. **Room in the heap.** The phone profile's JS heap after GC at Medium reads at least 15 MB under
   the merge-base's (production builds, three runs of each, alternating), and the cut changes
   nothing else: the saves of seeds 1, 7 and 42 hash as the merge-base's every 600 steps over
   3,600 steps, acceptance 1's shots are byte-equal, a chunk's trees are the whole-map build's
   cut, and after a lost and restored WebGL context (`WEBGL_lose_context`) every chunk in view
   draws again.
8. **Ground cover where it belongs.** Over the chunks round Monzone station (found by geometry),
   no tuft, flower or stone stands on an at-grade carriageway or paving, on the track bed, inside a
   river line's drawn water, inside a building or on a platform, while the meadow over a road tunnel keeps its
   tufts; each stands on the drawn terrain; each cover and each rock-drawn triangle grows only its
   kinds; a chunk's cover equals the same area cut from a whole-map build; a flower is open only
   inside its window at its height, and a tuft on a north face sinks under snow at the height
   the terrain shows it there (unit tests). A chunk's cover takes at most 1 ms on average and
   2 ms at the 99th percentile to lay (Node, the four tiles by Monzone, as `treeMeshes` is
   measured). Turning the switch off, and a chunk with cover dropping, bring
   `gta.renderer.info.memory.geometries` back to its count before, and the heap after GC back to
   its reading with the switch off; after a lost and restored WebGL context (`WEBGL_lose_context`)
   the cover draws again.
9. **Ambient life when and where.** A firefly cell holds one only inside the season at its height,
   the hours, the weather and away from lit lamps, never in a wood's interior or on a paved cover,
   and an open meadow's 50 m holds about 49; leaves fall only from a broadleaf crown between its
   colouring day and its fall, and from a marcescent oak a tenth as many until its leaf-out, never
   in summer, nor from evergreens (unit tests).

## Slices

In order; each one lands alone with `pnpm check` green, and updates the docs its change makes
wrong: architecture.md's "Post pass", "Shader warm-up and draw order" (its program count) and
"Measured", and the Settled design in [render standards](../standards/render.md) for the effects it
turns on by default.

1. **Post at texel resolution.** The post pass renders into `graded` at texel resolution, the
   present pass upscales it with the limit and the sRGB step, and the GPU-time measure is built.
   Acceptance 1 (with its lever) and 3; the post pass's runs per texel drop to one. Depends on
   nothing.
2. **Graphics settings and Shadows.** `src/render/graphics.ts`, the store, the Settings section
   with its scrolling body, the device default, the redraw behind the dialog, and the Shadows
   switch through the sky host with its blob shadows and its Sharp map. Acceptance 1 to 4. Depends
   on 1.
3. **Ambient occlusion and edge highlights**, with the normals from depth and the wider margin.
   Acceptance 1, 2, 3, 5. Depends on 2.
4. **Distance haze and golden hour.** Acceptance 1, 2, 3, 5. Depends on 3. Smooth gradients was
   planned here too and dropped (Assumptions).
5. **Bloom.** Acceptance 1, 2, 3, 5. Depends on 4.
6. **Sun shafts and lamp beams.** Acceptance 1 to 5. Depends on 5.
7. **Shine** (water sparkle, wet roads, vehicles). Acceptance 1, 2, 3, 5, 6. Depends on 2.
8. **Water reflections**, with the mirror share in the target's alpha. Acceptance 1, 2, 3, 5.
   Depends on 6 and 7 (the post pass and the water variant).
9. **Weather detail.** Acceptance 1, 2, 3, 5, 6. Depends on 8.
10. **Room in the heap** (issue #224, decision 7). The heap cut (Design). Acceptance 1, 3, 7.
    Depends on 9.
11. **Ground cover**, its switch and its row in Settings. Acceptance 1, 2, 3, 5, 8, its previews
    on game dates that show each kind: a meadow on 10 May, a snow day, a dry August afternoon and
    a scree slope and a river's gravel at noon. Depends on 10.
12. **Ambient life**: its switch and row, the falling leaves and the fireflies. Acceptance 1, 2, 3,
    5, 6, 9, its previews on a chestnut wood in early November and a meadow at 22:30 on 20 June
    (built: 22:00 falls before the fireflies' hour, the sun setting there at 21:06). Depends on 10.

Slices 3 to 6, 8 and 9 edit the post pass and run one after another; slice 7 edits the materials
and can run beside slices 3 to 6. Slices 11 and 12 both add a switch to `src/render/graphics.ts`
and Settings, so they run one after the other, ground cover first, as it holds the most risk
(the chunks' build time and the look).

## Open questions

None.
