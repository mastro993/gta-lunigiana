# Rendering: marks, smoke, wakes, blasts, crash debris, ambient life

- `DrawEffects` reads the `Skid`, `Explosion` and `Impact` events since the last frame, every vehicle's
  `Damage`, and the `Vehicle`, `Pose`, `Motion` and `Chassis` of every vehicle with the `Weather`
  and `GameClock` for the trails, the cold and the ambient life round the player (below), and feeds the
  effects host (`makeEffects` in `src/render/effects.ts`, made in `main.ts`
  beside the registries, passed as the `Effects` service, and `gta.effects` in dev builds). The
  marks, the smoke, the flames, the footprints, the exhaust and breath, the wakes, the crash debris,
  the falling leaves, the fireflies, the chimneys' smoke and the birds age by sim time (`Time.step` plus the
  render alpha), so they stand still while the game is paused. They are host state for the page's
  life: nothing loads a save in the browser.
  - Tyre marks (`src/render/marks.ts`): one dynamic mesh for the whole map, a ring buffer of 4,096
    quads, the oldest overwritten first. Each (car, wheel) draws a strip joining its consecutive
    steps; a step without a skid breaks it. Width by model's tread (Panda, 500 and Grande Punto
    0.18 m, Ape 0.1 m, Tipo SW 0.21 m, Duster and Giulia 0.22 m, the truck's twin tyres 0.35 m),
    rubber on asphalt and stone, an earth rut on the rest, the damp sand under a beach's
    (`sandWet`, the beaches' measured wet sand), turning to a
    dark slush rut with the snow under the wheel (`Skid.snow`), opacity by `amount`, fading out
    over 60 s. A quad lies 4 cm over the ground the event
    names or the highest road ribbon drawn within 3 m over it (`drawnZ`; on a hairpin or at a
    junction the wheels' blended ground can sit under it, while a tunnel's hill stands higher),
    which clears the centre dash (2 cm over its road), and the material is pulled towards the
    camera in depth like the decals. Only the slots written since the last
    frame are uploaded (`addUpdateRange`), plus the whole colour buffer on a fade pass every
    0.25 s of sim time (≈ 0.5 ms for a full buffer). It draws right after the blob shadows
    (render order 1), which share its material.
  - Smoke and dust (`src/render/smoke.ts`): one `InstancedMesh` of up to 256 low-poly puffs
    (an icosahedron tinted per puff, 60 % opaque), spawned at `rate` × `amount` × `slip` puffs a
    second: white-grey burnt rubber on asphalt and stone, tan dust on gravel and dirt, dark brown
    on leaves, a pale spray on sand (`sand`, the thickest: 3 puffs a second per m/s of slip, dirt
    2.5), hardly any on grass, turning to white spray with the snow (`Skid.snow`), and none from
    a wheel under water (a river's, a lake's or the sea's: `waterOver` at its contact point, in
    `DrawEffects`), which still leaves its mark, since a Panda bogged in the surf off Marinella,
    spinning its wheels on the sand under the sea, threw up a dry sand plume out of the water. A
    puff swells, rises, drifts and thins away over 1–2 s; when all 256 are in the air, the puffs owed
    meanwhile are dropped. Being transparent it draws after every opaque mesh, the x-ray
    silhouettes included, and after the marks (render order 1), and it writes no depth.
  - Trails (`src/render/trails.ts`, Weather detail; [weather.md](../weather/look.md#what-it-looks-like)):
    each frame `DrawEffects` hands it every vehicle within the view's reach of the player that
    moves and stands on its wheels, with the ground under each wheel (`underfoot` over `airAt` and
    `snowAspect`, the grip's `groundAt`, `surfaceAt` and `waterOver`, and `groundZ`). A vehicle whose
    wheels' level (`wheelsAt`) stands over the ground under its middle by more than its springs' sag,
    where a wheel there would carry no load, is in the air: it leaves nothing, and its tracks end
    there. From Low, a wheel on ground with at least
    0.1 of snow lays a point every 0.3 m or more into a second ring of 4,096 quads in the tyre
    marks' program, a strip per wheel a tyre wide in the slush rut's colour at 0.45 × the snow's
    cover, fading over the marks' 60 s; a point over 2 m from its strip's end (a teleport, a long
    frame), bare ground or a landing starts a new strip, and a strip's end is kept as long as it takes to fade, so a
    car stopped in the snow carries its tracks on. At High, a rear wheel (behind the centre of mass)
    of a vehicle over 4 m/s throws puffs into a second pool of 256 in the smoke's program: 2.5 a
    second per m/s over 4 × the road's wet as pale spray (0.5–1 s), or off dry gravel, dirt or
    sand 1.5, 2 and 2.5 × how dry and bare it is as dust in the ground's colour (1.5–3 s); none
    from a wheel under water, and no frame throws for more than 0.25 s. Off feeds and shows
    neither; the rings keep what they hold, shown again when the level returns.
  - The cold (`src/render/cold.ts`, Weather detail; [weather.md](../weather/look.md#weather-detail)):
    each frame `DrawEffects` hands it the running vehicles and the person nodes within the view's
    reach of the player, as placed this frame, with the air's temperature at a height (`celsiusAt`),
    the wind and the snow under a foot (`snowyUnderfoot`, which the footsteps' crunch reads too). An
    engine runs in traffic or with the player at the wheel, unless its vehicle is a wreck
    (`wrecked`); a parked car's does not. Trains leave none. From Low, a walker's or a runner's step
    (`strideOf` in `src/render/people.ts`, the count their drawn legs follow) that comes down where
    the snow covers half the ground or more stamps one quad, 0.24 × 0.11 of their height, left and
    right in turn, into a third ring of 4,096 quads in the tyre marks' program, in the slush rut's
    colour and fading over the marks' 60 s, so a crowd never evicts a tyre mark or a snow track. None
    wading, lying or at the wheel, nor where the ground drawn (`groundZ`) lies over 0.3 m from their
    feet: a walker on a bridge keeps to a verge past the slab's edge; nor where its ends lie farther
    apart in height than it is long, so a foot put down over an edge leaves none hanging from it. At
    High, in air at 7 °C or colder, an engine puffs from its tailpipe (under the tail on the right;
    the tractor's stack) twice a second standing, up to 6 on the move, a puff lasting 1.4–2.2 s
    standing and half that at 8 m/s, unevenly, so behind a fast car a few loose puffs show and no
    line down the road; none from a pipe under water. A living person puffs one breath from the
    mouth 0.4 times a second, 0.8 running. Both go into a pool of 256 in the smoke's program, 0.55
    opaque, its oldest puff giving way to a new one, and drift on 0.4 of the wind. Off feeds and
    shows neither. Cost (2027-01-01, headless Edge on Windows, High at 1280×720, under load from
    other jobs): walking through Zeri in snow at 08:00 on 10 January, a frame takes 17.5 ms at the
    median and 18.0 ms at the 95th percentile with the effects on and off alike, none over 30 ms in
    3 rounds of 5 s each.
  - Wakes (`src/render/wakes.ts`, no switch; [water.md](../water/look.md#wakes-and-splashes)): each
    frame `DrawEffects` hands it every vehicle within the view's reach with the water over its wheels'
    ground (`waterOver`, as the physics takes it) and everyone swimming there (`InWater`, `waterUnder`).
    A body lays two flecks of its arms and one of churn for each 0.25 m plus a quarter of its width it
    goes through the water, whatever the frame rate, in a pool of 640 flat squares in the smoke's
    program, at the marks' order, pulled towards the camera in depth farther than the water's own
    material is; a splash adds 40 flecks and 72–168 drops. The drops are `Shards`
    (`src/render/shards.ts`), which the crash debris throws its sparks and glass with. The foam blends
    as the smoke does, so its opacity covers the mirror share the water writes in the target's alpha,
    and the water's shader knows nothing of it. It keeps whether each body was in the water by entity
    id, forgotten 1 s after it was last fed, so one first seen afloat throws no splash.
  - Marks and smoke are lit like the people and cars (the `actor` weather variant: cloud shadows,
    no snow, no wet darkening), so they are not left sunlit under an overcast sky.
  - Pools (`src/render/pool.ts`): the smoke's puffs, the flames, the blasts' pieces, the crash
    debris and the falling leaves each live in a `Pool`, the scaffolding they share: live pieces
    packed at the front of one `InstancedMesh`, each with its floats in one array and a tint per
    instance. A piece that goes leaves its slot to the last one, and a pool with nothing live now
    or last frame uploads nothing. A full pool takes no new piece, but one told where each piece's
    birth sits in its floats (the crash debris's, the wakes') lets its oldest give way to the new.
  - Damaged engines (`src/render/wrecks.ts`), by the stage of damage
    ([gameplay.md](../gameplay/damage.md#damage)): white smoke from the medium stage (10 puffs a second,
    0.5–0.9 m in radius at their peak, a little bigger than a tyre's 0.4–0.8), black from the severe
    (12), and once destroyed black smoke billowing from 0.5 m over the engine (12) above flames (40
    a second). Each leaves its model's engine (`ENGINE` in `src/render/actors.ts`, just outside the
    body: over each car's bonnet, in front of the truck's grille, behind the Ape's cab), so a car
    on its side or roof smokes from over its body. Only 8 damaged engines within
    150 m of the player smoke (`PLUME_REACH`: the view reaches 90): burning wrecks first, as they
    are about to blow, then the smoking ones, white or black alike so a near one is not dropped for
    a far one, each the nearest first, and the charred shells last. The pools are sized for 8 plumes
    and fires with every puff and flame living its longest, so they always hold them in full. Each
    node keeps what it owes, so emission does not depend on the frame rate; each puff is born when
    it was due, where the engine was then, so a moving car trails its smoke, while the flames burn
    on the engine as it is placed each frame, so they stay with it as it moves, stops dead or
    tumbles. The smoke is a pool of `Smoke` puffs of its own (336), so wrecks and tyre smoke never
    starve each other. The flames are 224 small octahedra in one `InstancedMesh` with an unlit
    material, so they glow in shadow: they lick up within 0.5 m of the engine, rise 1.2–2 m/s,
    shrink and turn from yellow through orange to red over 0.35–0.7 s, their colours over 1 so they
    burn hot through the pipeline, and they draw after the smoke and write no depth, so the outline
    pass leaves their edges alone. An empty pool uploads nothing. A charred shell gives off only a
    thin dark grey smoke (`PLUMES.burnt`: 4 puffs a second, 0.3–0.5 m, rising 0.6–1 m/s for 2–3 s)
    and no flames.
  - Blasts (`src/render/blasts.ts`), from the `Explosion` events within 150 m of the player, each
    started at the drawn moment's sim time: a flash (an unlit icosahedron swelling from 1.2 to 4 m
    in radius, 2.4 to 8 m across, in 0.12 s, white-hot to yellow, gone by 0.3 s), a fireball of 40
    unlit octahedra flung out and up at 4–12 m/s (air drag 3/s, rising 4 m/s², 0.7–1.7 m in radius,
    0.6–1.2 s, white through yellow and orange to red), 30 embers (0.12–0.24 m in radius, 6–14 m/s
    under gravity, about 1 s), 24 pieces of debris (boxes 0.25–0.6 m long, lit like the cars by
    the `actor` variant, a third in the body's paint, the rest charred, thrown at 4–11 m/s and
    spinning, gone when they fall back to the ground or after 2.5 s) and 24 black puffs of its own `Smoke` pool (1.2–2.2 m in radius, rising
    1.5–2.5 m/s for 3–5 s). A falling piece's ground is where it comes down, found as it is thrown:
    where it would land on level ground at the wreck's foot, then twice more where it would land on
    the ground found the pass before, on the level nearest the wreck's (a bridge's deck, then the
    valley past its edge). Each pass only lowers it, so it is never over the wreck's foot and a bank
    across a valley does not lift it back up. On a hillside falling away at 50 % every shard lands
    within 0.35 m of the ground (with the wreck's ground alone some vanished 6 m up in the air); off
    5 bridges 6.5–24 m over their valleys, 10 blasts each, 2 of the 975 shards that came down
    vanished over 0.5 m up (514 of 1,205 with the wreck's ground alone). Each layer is one
    `InstancedMesh` sized for 4 blasts at once, dropping the pieces of any more; the fire draws over
    the smoke and writes no depth. No light: a light's count is part of every lit program's key, so
    adding one would recompile them all. All the meshes are in the scene from the first frame, so
    their programs compile behind the title card. The flash writes no depth, so the outline pass
    draws the car's edges as faint lines through it for about 0.2 s.
  - Crash debris (`src/render/crash-debris.ts`, no switch: it completes a look every preset
    draws), from the `Impact` events within the view's reach of the player whose vehicle is
    drawn, each thrown at the drawn moment's sim time. A hit under 7.5 m/s (`CRASH.hard`) throws
    nothing, nor does a person or an animal struck. The threshold lies past what traffic does to
    walls on its own: in two minutes round Monzone station (`?seed=3`) AI cars brush the walls
    129 times, none over 3 m/s ([Steering](../gameplay/traffic.md#steering)). Past the
    threshold:
    - What a wall hit struck is the sim's `struckAt` (`src/sim/map/struck.ts`, the audio's
      `wallAt` reads it too): the nearest trunk, building wall or barrier within 3 m of the contact
      point, if it is the nearest drive wall, else the bank. A building, a garden wall or a town's
      wall throws sparks and puffs of dust in its walls' colour (`lookOf`'s `wallHex`, the garden
      wall's by its line, `stoneMid`); a fence or a guard rail sparks; a cliff, a breakwater or a
      bank of rock, quarry or scree sparks with grey dust; any other bank gives off brown dust
      alone. A tree sheds leaves out of its crown in its colour now (its kind's in leaf, its autumn
      colour from its colouring day, a marcescent oak's dead ones; none bare or from a snag), and
      a hedge in its green from the point struck: the falling leaves' flight, in a pool of their
      own. Another vehicle or a train struck throws sparks.
    - Sparks: 10–36 (more the harder, all of them from 20 m/s) unlit octahedra 0.05–0.1 m in
      radius, white-hot through yellow and orange to red, thrown from the contact at the car's
      centre of mass's height at 2.5–7 m/s within 70° of straight back off the wall (every way off
      another vehicle), falling under gravity and gone when they land or after 0.25–0.55 s. They
      draw with the blasts' fireball (render order 4).
    - Glass: a hit of 10 m/s or more (`CRASH.glass`; through a fence or a hedge, the speed breaking
      it cost the car, `broke.lost`, as the damage reads it) bursts the glass of each face struck,
      the front, a side or the rear by the face of the car's box the point is nearest in proportion
      (`zoneOf`, `src/sim/zones.ts`, the audio's zone; a ground hit's by the face that struck, a
      roof's a side's, none from under), once a face (each vehicle's burst faces are kept until it
      despawns; a burnt-out shell has none), both vehicles' in a crash between two: 12–24 pale chips
      0.16–0.26 m long (under the 30° view a smaller chip lying down is less than a texel deep), lit
      like the cars and pulled toward the camera like the roads they lie on (`glassMaterial`: a
      road's offset hid every chip on the asphalt), thrown from 0.45 m over the centre of mass at
      2–5 m/s, within 86° either way out of the face (back off a wall, so they land on the car's
      side of it and past its body, which hides the ground by its nose from the following camera),
      tumbling down to the ground on the level nearest the car's where each comes down (`drawnY`, a
      road ribbon's over the ground), found in three passes, where they lie flat 4 cm over it for
      6–10 s, then shrink away over 0.5 s.
    - The pools hold 256 sparks, 192 shards, 96 puffs and 96 leaves; in a pile-up the oldest give
      way to the newest. Nothing reads a light, so no program recompiles, and every mesh is in the
      scene from the first frame.
    - Measured (headless Edge on a desktop GPU, 2026-12-31): six cars crashing at 20 m/s every
      frame for 2 s, the glass pool full, hold 60 fps. Over 13 runs the slowest frame was
      16.9–18 ms against 17 ms with no crash, but for one of 33.5 ms and one of 100 ms, each in a
      tab already through a dozen crash runs and after the crashes had stopped; `impact` and
      `update` together took at most 1.3 ms of a frame, and the program count stayed at 27.
  - Ambient life (`src/render/ambient-life/`, its graphics switch, on from Medium;
    [the graphics spec](../specs/graphics-quality.md)): five pools round the player, in the scene
    from the first frame and fed by `DrawEffects` while the switch is on (`AmbientLife`, with the
    weather, the wind and the air at the player's ground, the air as `DrawEffects` has it). Turned
    off, the pools empty and hide and nothing is worked out for them; turned on, the fireflies and
    the chimneys' plumes show at once for the last frame's player and time, so the frame behind
    the paused settings (`redrawPaused`) shows them, while the leaves start falling with play. The
    trees within 40 m, the firefly cells within 50 m and the chimneys within 120 m are gathered
    again once the player has moved 4 m, the Rome day has changed or the fireflies' night has begun
    or ended: nothing they hold changes within a day. The swifts and the gulls are its other two
    pools, in [Rendering: swifts and gulls](render-birds.md).
    - Falling leaves (`leaves.ts`): each tree of a kind that drops its leaves (`SEASONAL`) within
      40 m (`treesIn`; its season as its chunk draws it, `treeSeason`, kept by id while it is near)
      gives off 0.015 leaves a second on its colouring day (`since(season.colour)`, 23 days before
      its fall), rising straight to 0.1 on its fall day, and a marcescent oak in its dead leaves
      (`Crown` "dead") a tenth of their mean from its fall to its leaf-out (`leafRate`); a gust
      rolling downwind adds a quarter of that per m/s of wind at its peak, of the crowns' first
      gust's length and pace (40 m, at the wind's speed) but not in step with it, and a frame
      stands for at most 0.25 s of them. A leaf is a quad 0.4 × 0.25 m, twice a
      chestnut leaf so it read as 2–3 texels at 5–8 texels a metre (270 texels tall; 4–6 at 540),
      drawn on both faces in its
      tree's autumn colour (the crowns', `oakDead` for the dead leaves) × 0.85–1.15. It is born in
      the crown, 0.55–0.95 of the tree's height up (none where that spot is under the ground of a
      steep slope), falls at 0.8–1.4 m/s drifting at 0.6 of the wind, swinging 0.15–0.4 m to and
      fro at 2–4 rad/s and tumbling, until it meets the drawn ground, lies there 3 s and shrinks
      away over 0.5 s. Where it meets the ground is found as it is born: its fall is marched in
      steps of at most 0.5 s and 2 m of travel and the step that meets the ground halved six
      times, so a slope up or down the wind moves it, and a leaf still in the air 90 m from the
      player it was born for (past the farthest ground the view shows, `VIEW_REACH`) or after 60 s
      (one drifting down a slope as steep as its fall) shrinks away in the air over its last
      0.5 s. So every ground it reads stands within 90 m of the player, well inside the tiles a
      step needs in memory (`STEP_REACH`, 600 m), and the pool holds no leaf long out of view.
      128 at most: when all are out, a tree's next leaf waits. Their material is the smoke's at
      opacity 1, so its program (`weather-actor`, the blend being the GPU's state, not
      the program's), transparent at render order 2 and writing no depth, so the outline pass draws
      no line round a leaf in the air (the lines of what lies behind it still cross it, as they
      cross the smoke). It covers the colour behind it, and the target's alpha keeps the higher of
      the leaf's 1 and its own (`MaxEquation`): over the ground cover (16) or an actor (2) a leaf
      keeps their mark, so the outlines and the rain splashes leave it as they leave them, and
      over the water (under 1) it hides the mirror; over wet paving (just over 1) it keeps the
      paving's share.
    - Fireflies (`fireflies.ts`): a lattice of 8 m cells keyed to the map's anchor, each with a
      spot hashed in it, within 50 m of the player (`fireflyCells`). A cell holds one when its hash
      falls under 0.4, its spot's cover is meadow, grassland, scrub, olive grove, park or sparse
      ground, or a wood's within 8 m of one, its ground is inside the fireflies' season at its
      height (25 May to 10 July at sea level, 3.5 days later per 100 m up) and no street lamp stands
      within 25 m (`lampsIn`: the lamps come on about 10 minutes after sunset, so every one counts
      as lit through the fireflies' hours); an open meadow's 50 m holds about 49 (43 at (600, 800)
      at Mezzana). They fly only on their nights (`fireflyNight`): from an hour after sunset to
      23:30 Rome time, no rain or snow falling (under 0.01 mm/h at the player's ground), the wind
      there under 4 m/s and the air at 15 °C or more, which on a clear August night at 1,400 m
      (14–15 °C at 22:30) lets them fly on the mild ones only. The nearest 64 are unlit points
      two texels wide (`Fireflies`), each drifting 0.5–2 m over its spot's ground and up to 1.5 m
      from it, flashing every 0.85–1.15 s by its seed, lit for 0.45 s in a sin² pulse (`glowOf`),
      and glowing a steady half under reduced motion. Their light, linear (2.4, 5, 0.6) × the glow ÷
      the exposure (as the lit windows'), is past full brightness, so the bloom spills a soft glow
      some 12 texels (0.75 m on foot) round a lit one; they draw last with the lamp beams (render
      order 7), added to the colour with the target's alpha left as it was, and write no depth, so
      the outline pass leaves them alone. Their points are the one program the slice adds.
    - Chimney smoke (`chimney-smoke.ts`): which chimneys smoke and when is the weather's
      ([Chimney smoke](../weather/look.md#chimney-smoke)). Each one's place and its cap's top come
      from `chimneysOf`, which the building draws its chimneys from
      ([Details](render-buildings.md#details)). The chimneys within 120 m are gathered
      (`CHIMNEY_REACH`: `VIEW_REACH` and the 30 m farther a 17 m house's top still shows on level
      ground; on a steep slope, as at Vinca, a cap at the frame's edge can stand past it), and the
      nearest 48 whose fire burns (`CHIMNEYS`) give off 2.5 puffs a second each: under 3, so no
      texel one plume crosses flickers faster than WCAG 2.3.1 allows. The pool holds 840, those 48
      with every puff living its longest (7 s), and the oldest gives way. Over the whole map about 70
      chimneys at most smoke within 120 m of a player, in Sarzana's centre. A chimney just come near
      brings its whole plume, and one just lit starts from its cap. A puff leaves the cap at
      1.5–1.9 m/s and slows over 5 s, is taken up by half the wind at the cap's height (`windAt`),
      widens to a radius of 0.4–0.65 m and thins to nothing over the last 40% of its life. It is
      drawn out along its way, so the puffs read as one wisp at the cap and part toward the end,
      and each chimney's are up to 25% stronger or weaker, by its house's id. At 4 m/s of wind it
      rises for half as long and at 6 m/s it lives half as long (`inWind`), so a storm's plume lies
      flat and short. The puffs are `marbleWhite` at opacity 0.3 in the smoke's program
      (`puffMaterial`). As the leaves, they stay in the see-through circle over the player, and in
      heavy snowfall they are hard to see.
    - Cost of the leaves and the fireflies (2026-12-20, headless Chrome 159 with ANGLE Metal on an
      M4 Pro). Gathering the trees (`leafTrees`) takes 0.05 ms on average walking through the chestnut wood at (-1300, 8700),
      0.36 ms at the 99th percentile and 0.12 ms from cold, and the firefly cells about 0.02 ms
      (0.05 ms at the 99th; Node), at most once a Rome day, at the night's turns or every 4 m.
      Finding where a leaf comes down takes 8–11 µs a leaf (Node, the chestnut wood's 99 trees, a
      calm, the Rain regime's wind and the Windy one's). The pools cost no GPU time the timer can
      see: with them drawn and without, a frame at High reads from 0.033 ms quicker to 0.016 ms
      slower in every run (2026-12-20, each frame timed alone with the player at the spot, the
      game paused, three runs of the median of 24 rounds at 1280×720 and 12 at 3840×2160, load
      average 2–6). The fireflies, by `pnpm playtest frames` with Ambient life on against off at
      the meadow at Mezzana (600, 800) at 22:30 on 20 June, 43 in view every round: 1.340–1.375
      against 1.341–1.386 ms at 1280×720 and 1.565–1.582 against 1.579–1.587 ms at 3840×2160. The
      leaves, by their mesh shown against hidden, as turning the switch off lets them go and the
      paused game gives off no more: at a chestnut wood's edge (-2380, 10080) at noon on 5
      November, 42–65 leaves in the air, 1.286–1.322 against 1.285–1.334 ms and 1.471–1.501
      against 1.456–1.504 ms. The pools hold under 30 KB.
      `pnpm perf`, three runs of each build in turn against the merge-base (a5a12195, production
      builds), Ambient life on: the phone at Medium, under a load average of 4–14, 129–130 MB of
      heap (130), first frame 5.74–5.83 s (5.69–6.07), longest task 162–167 ms (159–178), p95 frame
      16.8 ms (16.8), 4.939 MB downloaded (4.935); the desktop at High, measured before a leaf's
      landing was marched and under a load average of 19–35 from another job on the machine,
      128–129 MB (129), first frame 0.69–0.71 s (0.69–1.36), p95 frame 16.7–16.8 ms (16.7–16.8).
      Every budget held, but for the merge-base's phone first frame in 1 run of 3 (6.07 s against
      6 s).
    - Cost of the chimneys' smoke (2027-01-01, Windows, under a heavy load from other jobs).
      Gathering the chimneys takes 0.03 ms at the median and 0.26 ms at the 99th percentile (Node,
      3,000 steps of 4 m through Sarzana, Pontremoli, Vinca, Monzone and two more dense places, the
      median of 9 runs a step), at most once every 4 m; it is the houses new to the reach that
      cost, so the query's 64 m cells are cut to the reach first (0.58 ms before). The first
      gathering after a jump takes 0.10 ms at the median and 3.8 at the 99th. In play at Sarzana with
      570–582 puffs in the air (headless Edge, High, 1280×720, five turns each way of about
      290 frames), a frame took 17.5 ms at the median and 18.0 at the 95th percentile with
      Ambient life on and off alike, its own work 0.1 ms at the median and 0.2 at the 99th. The
      program count stays at 27.
  - Measured in headless Chrome on an M4 Pro, 1280×720, dev server, seed 7: "Press any key" at
    ≈ 0.66–0.69 s (0.68–0.85 s before the change); JS heap after GC at the spawn 96.1–96.6 MB
    (96.0 MB before), 97.2 MB with a full ring of marks and the smoke at its cap; 60 fps and no
    frame over 16.8 ms through handbrake slides on asphalt and a dirt track, and with 4,095 marks
    and up to 256 puffs in view.
  - Measured the same way with the damaged engines' smoke and fire (a fresh Chrome profile per run):
    "Press any key" at 758–811 ms (753–764 ms before), JS heap after GC at the spawn 92.9 MB
    (92.4–92.5 MB before); with every parked car started damaged (a third each burning, at 0.5 and
    at 0.8), 8 plumes in view, 226 puffs and 64 flames in the air: 60 fps, no frame over 16.8 ms,
    94.7 MB. With the two Carabinieri cars burning by the spawn and blowing up 3 s apart, over the
    12 s around both blasts: 60 fps, no frame over 16.8 ms (as without the blasts); JS heap after
    GC 93.9 MB before them and 94.0 MB after (93.6 and 93.8 MB without).
