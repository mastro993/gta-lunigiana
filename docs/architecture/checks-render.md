# Checks: render tests and long tests

## The schedule, effects and trains

- `src/render/__tests__/index.test.ts`: every system of every described schedule (`render` and
  `audio`) declares no writes; a detached node frees its frames, pool and proxies, not a
  vehicle's or a train's shared bodies; people, animals, vehicles, trains and the crossings' arms
  draw with the actor material; traffic and the player's car shine and get the headlight beams,
  parked cars stay dark; a traffic car braking lights its brake lamps, and one whose engine is dead
  none; one driving on down Via Cesare Battisti holds them through its pedal's dabs, changing them
  at most 3 times a second; one nearing the junction past `BATTISTI` to turn left blinks its left indicators, adding no
  light; the player's and an AI train shine, the player's beam
  in the driven slot from its leading nose, its x-ray shown and the cut at its cab, a train left
  alone dark; a crossing drawn as `LevelCrossings` has it at the drawn moment, step plus alpha;
  under the decks over roads within 1.5 km of the SR445 viaduct west of Gragnola (found by
  geometry in the tiles, `underpasses.ts`: three today, the issue's own among them), the player
  after a jump, the camera's ground (`PlayerView.z`) and the cut on the road, a passer-by and a
  cat appearing there on it too, and one walking the bridge
  on its deck at its verge; driving, the camera and the cut on the road with the car after a jump
  under each.
- `src/render/__tests__/effects.test.ts` and, on the shipped map's coast, `effects-coast.map-test.ts`
  (`pnpm test:map`; both through `skidding.ts`): `DrawEffects` lays a tyre sliding on gravel
  under the Lucido's mean flow, and on the sand under the sea off Marinella, as a mark with no
  dust, and on the dry gravel of the Lucido's bank and Marinella's dry beach as a mark and dust
  (10 and 15 puffs in half a second at 10 m/s).
- `src/render/__tests__/train.test.ts`: every car on the rail head under its pivots at grade, on
  the highest deck and round the sharpest curve, both ways; the train's s blended, never the
  cars' poses; the same cars with the cab facing either way; the head lamps at the leading nose
  and the tail lamps at the trailing one, none on a train left alone; the x-ray boxes trimmed and
  open at the joints; a train node frees only its x-ray boxes.
- `src/render/__tests__/crossings.test.ts`: a barrier and a road light per way in at each road
  box within 4 km of Monzone station (all four today), none at the foot crossing; a box hidden
  until the ground under its ways in is in memory, then standing on its road; the arms standing up
  open and in the warning, across the road to the left of the way in closed, at 45° halfway; a
  demand while they rise lowering them from where they stood; the lamps and lights lit from the
  warning until the arms are up; the skirt plumb at every angle and folded flat standing up.
## The railway, tunnels and roads

- `src/render/__tests__/rail.long-test.ts` (0.5 s alone): the chunks in the box −1000…128 ×
  −128…900 by Monzone station (a chunk's side past the x = 0 and y = 0 seams, wherever the chunks'
  squares fall), built from the pieces of the tiles under them with every tile dropped first and
  the tiles handed in key order and reversed, keeping exactly their cut of the whole build (track
  and stations, roads and rivers, lamps, buildings). `src/render/__tests__/rail.test.ts`: over the
  railway within 4 km of Monzone station (its five crossings, Monzone's, Gragnola's and Equi
  Terme's, and seven of its eleven tunnel mouths, drawn from the pieces within 100 m more), nothing 3D in a crossing's carriageway and
  the bed stopping a metre short of it; each panel, its rails and the stop lines over the road
  ribbon, and no road's centre dash under a panel (the roads within 25 m of a crossing drawn);
  sleepers and rails at reading widths; the bed's top within 0.15 m of the terrain on 90 % of the
  line at grade; a portal at every tunnel mouth, its mouth open to the dark at its throat's end;
  each arm hinged on its housing and the road light's plate behind its lens, all clear of the
  trains.
  `src/render/__tests__/drawn-runs.test.ts`: `drawnRun`, the track past a terminal as its trains
  ride it over the drawn run, walked away from the terminal in stretches of one level, at the bed
  under the rail head (the walk on along OSM's track that stores it is the build's,
  `src/tools/__tests__/rail-runouts.test.ts`, [Run-outs and the rails drawn](../map/checks-rail-profiles.md#run-outs-and-the-rails-drawn)).
  `src/render/mouths/__tests__/edge.test.ts`: Lunigiana with its outline's east side moved onto
  its easternmost tunnel mouth (`editMap`), as a region whose outline cuts a tunnel gives: no
  portal there, one at each of the other seven mouths, and a road tunnel ending on that edge baked
  a mouth at its other end alone. `src/render/mouths/__tests__/mouths.test.ts`, where the mouths'
  portals and head walls stand, with no drawing, found by geometry (the tiles round them read; the
  tunnels in `src/render/mouths/__tests__/tunnels.ts`): a portal at the end of both the SR445's
  mouths and both of the 196 m track's, crowned over the road's clear height and standing on no
  other road nor the track (`checkClear` in `src/render/mouths/__tests__/mouth-checks.ts`: the
  tops of its face wall, cornice and throat every 0.25 m against their carriageways); the 87 m
  path under the line at Equi Terme, its south portal stood back 5 m or more from the tertiary
  road it opens onto and on its line, both clear; Pieve San Lorenzo's underpass under the station,
  a head wall at its south mouth (`checkHeadWallStands`: at its end, its top 0.25 m or more under
  the bank its throat meets) clear of Via della Stazione over it, and its north mouth open, the
  ground over its end too low (`whyOpen`); a house standing at the road's level over the first
  metres of the SR445's east mouth opening it, a covered way (`whyOpen`: "housed"), and one on the
  hill 20 m in, some 16 m over the road, keeping its portal, which `whyOpen` finds no reason to
  leave open; the SR445's tunnel sunk 5 m, the ground at both its mouths over its clear height,
  both open (`whyOpen`: "buried"); Pieve San Lorenzo's underpass split into two ways 2 m from its
  south mouth, on the same line, keeping its head wall and its throat, the ground over its end
  read on along the second way, by the bake and by `whyOpen` alike; and those eight mouths baked
  as `bakeMouths` makes them now (six portals, a head wall and an open mouth).
  `src/render/__tests__/tunnels.test.ts`, the same tunnels as drawn: the SR445's drawn at its
  floor every 0.5 m, its bore's dark walls in the chunk's buried layer, nothing of it in the solid
  one, on both sides every 2 m where the hill stands 0.5 m over the floor and every edge of them,
  every 0.1 m, 0.2 m or more under the terrain; a concrete portal at both its mouths, an old stone
  one at both of the 196 m track's and where each of the path's stands, each mouth open to its
  throat's end over the road and over its clearance, no lining over the road in its throat (as on
  the SS665's by Comano, whose road falls into the hill), the dark there over the bore's walls alone
  and facing out of the hill, and each throat clipping the terrain while it is the nearest the
  focus (`checkPortal` in `src/render/__tests__/portal-checks.ts`, its top where its shape puts
  it); Pieve San Lorenzo's old stone head wall (`checkHeadWall`: its opening as wide as the bore
  and flat at its clear height, open to its throat's end, with no dark) and no portal at its
  north mouth; Via Casola's building passage drawn at its floor with no wall and no portal; and
  a ribbon on its profile, a tunnel's and a deck's, holding it along its line through a sharp bend
  on a slope (Giucano's path 1326730181 as a line of its
  own, 12% down through an 85° turn, 3 cm under its profile past the bend when its quads were
  drawn whole).
- `src/render/__tests__/drape.test.ts`: a ribbon's triangle over the road's surface everywhere
  between its corners drawn whole; one over a peak of the terrain mesh cut along its folds, the
  peak on the surface, the mesh nowhere more than 2 cm over it, and the triangle across each of its
  sides meeting it there with no step, one drawn whole across a side the surface folds under
  included (without the straight side, a 0.48 m crack); a painted line over a fold of its ribbon
  cut along it 2 cm over both sides, and whole over one plane; and round the west mouths of
  Fivizzano's underpass
  under the SS63 and of Sarzana's service tunnel 376037643 and the mouth of Via Tavolara's tunnel
  205903868, the roads at grade over the terrain
  and their lines over their ribbons (`checkLaid`; read at their corners alone, the SS63's centre
  line sank 0.13 m under its ribbon and the mesh stood 0.56 m through the footway 1462688623; with
  the section before its approach's 87° bend kept, the folded quad stood 9.6 cm over the centre
  line past it).
- `src/render/__tests__/stations.test.ts`, over the stations within 4 km of Monzone station
  (Monzone's, Gragnola's and Equi Terme's): the platforms' tops following the rail profile, their
  yellow lines, nothing standing in a train's way, one name board per platform people wait on,
  the platform lamps, a canopy only where a platform runs along a station building, and no render
  code naming a station.
- `src/render/__tests__/atr220.test.ts`: no piece of an ATR 220 car's side, its livery's
  patches included, painted twice over itself.
## Sky and light

- `src/render/sky/__tests__/*.test.ts`: the light (the settled look at 50.4°, the key's aim and
  floor, clouds taking the sun only under their shadows), the post and present passes against a
  mirror of their GLSL (fog, grades, the limit), the surface shader's key lines verbatim and its port against the
  sim's snow cover and wetness (its melt band's straight line equal to `celsiusAt`), the host (the
  shadow skip, the fog's colour, the puddles' mirror, the key fixed in the sky at four yaws, the
  sun and the moon over the loaded map's place, the shadow box held on its steps through an E at
  Monzone), the lamps' placement and lanterns, the bolts and
  the flash's limits, the drop counts and wrap (both buffers under their cap at 30 mm/h), the
  headlight pool, the lamp field (every lamp in reach of a street in its cell), the houses' shadows in it against the straight line to each lamp, the phase-locked sines, every lamp material, a vehicle's or a signal's, one
  program with its own day term, a tree's values (`treeValues`) whole in its instance
  colour's floats, its season code never rounded up by its tint's share, the tree and floor
  shaders' season against a mirror of their GLSL (`season.test.ts`: in leaf as the sight lines
  have it, each kind's summer colour, the fresh green, the autumn colours and the hop-hornbeam's
  later ones, the alder's green fall, the chestnut's and the robinia's blossom, no face of a chestnut's
  crown of 0.05 m² or more wholly in it, the oak's dead leaves, the tint, the floor, the drought by exposure, the
  evergreens' bow), a crown's snow by its tree's face as the ground under it holds it
  (`surface.test.ts`), and the host holding the day's season and the
  woods' dryness from DrawSky on.

## The pipeline, the shadow box and the actors

- In `src/render/__tests__/`, `stand-ins.test.ts`: every
  material a world build, the actors, a driven train and the crossings draw has a stand-in;
  `pipeline.test.ts`: `compile` builds into the scene's target; `shadow-box.test.ts`: the shadow
  box over a slope falling away and a gully between the view's edges, and its steps (the home
  view's 50.2 m on foot, growing at once with a tenth to spare, dropping at once from two steps
  above the fit, shrinking a second after the view asks for less, no step within a tenth of the
  300 m cap, and a zoom change on the flat moving it once); `actors.test.ts`: the vehicle
  lamps' material switch and the x-ray's yellow; `vehicle-lamps.test.ts`: every model's head, tail
  and indicator lamps on its ends, every indicator met first by a ray from outside its end, a
  traffic car's signal at the junction past `BATTISTI` (left, right, none going on about straight
  or beyond 30 m or at a bend) kept until it has turned, a signalled turn held while the route hops
  past a short exit edge to a junction turning the other way and ended once the car, cut across it,
  is past the junction lined up with the next lane, the brake lamps (lit the frame the
  pedal goes down, dark through a cruising driver's dither, steady through a corner's dabs, at most
  3 changes a second under a random pedal, free again when sim time goes back), and the blink's rate (60 to 120 a minute, at most 3
  changes a second, steady under reduced motion).

## Buildings

- In `src/render/buildings/__tests__/`, `footprints.test.ts`: a
  rectangle recovered whichever way it faces, and the wings of an L, a T, a U and a Z, the surveys'
  noise dropped; `roofs.test.ts`: every form over them covering its walls, no wall over its roof
  between the corners or at them, no roof past its eaves or over a neighbour, no slope past its
  pitch, and an outline neither a rectangle nor wings fit hipped all round, its eaves out from
  every free wall and in on a shared one, in a notch, past a short wall and beside a shared one
  with no eave over another or reaching in past a wall; `skeleton.test.ts`: the straight
  skeleton's faces each starting on its wall and in its plane, their areas adding up to the
  footprint's, whichever way the ring runs, a rectangle's ridge, a square's and an octagon's peak,
  a point surveyed twice, and the outlines it refuses; `facades.test.ts`: the columns clear of the
  corners and one another on every type's walls; `piece.test.ts`: half the windows lit of every
  type people use and of no other, no window in the ground or over the door, a flat roof's parapet
  round its courtyard too, and what a building's walls and roof are drawn up to against `topOf`;
  `details.test.ts`: a church's front on the end its street, its neighbours or the west choose, its
  back down to the ground, under a roof hipped all round rising from the eaves no higher over the
  ridge than a gable's front, a belfry's arches clear of the windows, merlons round a courtyard and a
  round tower, no corbel on a shared wall, a chimney by the ridge of three borgo houses in four,
  hipped all round too, none on an annex, its cap drawn where `chimneysOf` puts it for
  the smoke, and the outside stairs near the spawn clear of every building; `frontage.test.ts`: each sign's colours by
  day and in the glow layer, none lit out of use, the windows a shop takes and those it leaves,
  on a slope too, a board and a pharmacy's cross under low eaves, a town hall's portico, balcony and
  flag, a barracks', a school's and a hospital's fronts, no canopy or awning over a road and no
  awning on a walker's head; `homes.test.ts`: the balconies storey over storey before their windows,
  none on a shared wall, an annex or over a walker's head, a garage's door clear of the house's own
  and of the windows, a terrace's railing, a villetta no rectangle or wings fit flat under its
  terrace, else hipped all round, the coast's look, and a beach club's veranda on the side to
  the sea with no window among its cabins; `rural.test.ts`: a tall barn open on its piers with no
  opening, all of it inside its walls, a low one shut under its canopy, a works' skylights on its
  slopes and a canopy over each door, high over a road, a greenhouse's bars, a silo's hoops and a
  farmhouse's loggia with no window behind it; and over the whole map
  `roofs.map-test.ts` (no hole over a footprint, no wall over its roof),
  `building-variety.map-test.ts` (the types, forms and looks at the six baseline spots, no flat
  roof in tiles, the slabs' share by part), `building-details.map-test.ts` (the rose window of
  Sarzana's cathedral, the Campanone's belfry, Sarzanello's battlements, how many churches have a
  front, no lantern inside one or over a flight of stairs, and no flight on end),
  `homes.map-test.ts` (each detail of the modern homes at the two villette spots, the stabilimenti's
  cabins and verandas and the seaside's terraces, an annex by the sea alike its house, no awning on a
  roof in another building, and no lantern in a balcony or road under one) and
  `frontage.map-test.ts` (Pontremoli's post office's sign in the glow layer, the share of the signed
  buildings with a board, and of the town halls and the barracks with a flag).

## The world and its tiles

- `world.test.ts` (and
  `world.long-test.ts`): the glow and water meshes, the SR445 tunnel's walls in a mesh of the
  solid's material that casts no shadow, the clock moved across the seasons turning the trees'
  uniforms with no chunk built again, the world and the crossings' nodes made
  without reading a tile, a chunk built only once every tile its build reads is in and dropped
  when one goes, the same chunks vertex for vertex with the tiles handed in either order or one
  let go and handed back, and the tiles only chunks behind the near plane read not wanted;
  `chunk-tiles.test.ts` (and `chunk-tiles.long-test.ts`): a chunk's base holding its terrain's
  tiles and one tile owning each chunk over the four tiles round (0, 0), a view finding the chunks
  that measuring every chunk finds, in the same order, and a frame measuring at most 1,000 chunks,
  by Monzone and by the unlisted tiles, a chunk's build reading the ground round the segments it
  draws past its square and across a seam, a piece's own reads box across a seam making its chunk
  read that tile, and with only some tiles in every chunk that builds reading only those and
  building as with every tile in, round (0, 0), the x = 0 seam east of Monzone station and its
  level crossing and platforms.

## Trees

- `trees.test.ts`: each chunk's trees from its tiles the whole map's bucket for it, the apron's
  mirrors and order included, over the six tiles by Monzone and on the west edge, each drawn as its
  site's kind and a mirror as its tree, a variant and its variations drawn from the seed, each
  tree's phase (its phase height and face, a draw within `DRAW`, its season code with its exposure
  at its ground: half the oaks marcescent, a snag none) and its tint's share spread from shaded to
  sunlit, in its instance colour, its shadow dropping its leaves out of leaf and bowing under heavy
  snow on the day's fronts and snow line, a tree standing its crown as wide as its size's, its
  crown's height by its variant's proportions within the crown's share, and no vertex over its
  height whatever its lean (a snag too), from 3 m to 31.5 m tall, and its crown where its size puts
  it (`inCrown`: every point of the drawn crown, none of a snag, a tree bare in January or over the
  top, an oak's dead leaves for the half that keeps them); `tree-species.test.ts`: the species,
  phase height and face by cover, height and aspect (`speciesAt`: the beech's share rising with the
  height, under 5% below 700 m and over 85% above 1250 m; conifer and mixed woods, oaks, pines, the
  hop-hornbeam's, robinia's and alder's shares of the rest by band, seven chestnuts in ten out of
  the woods; on Cesena's map, `open-trees-cesena.test.ts`, its towns' pines, poplars, oaks and
  broadleaf there, and no chestnut), the riparian kinds at `RIPARIAN`'s share and split on a bank
  (`riparianOf`), the bank index (`bankIndex`, `onBank`) against a brute-force distance to every
  stream and river polygon, bounded to a region or not, a tree in a mapped poplar wood at its type's
  shares on a bank and off it, a mapped holm-oak wood's half holm oaks, in leaf in January while its
  downy oaks and broadleaf are bare, an olive grove's tree an olive by its id, the snags' share;
  `forest-kinds.test.ts`: each forest type's shares summing to 1, its own tree the most of them and
  the second its name gives 25 to 50%, the holm oak only in the holm-oak and pine woods, the
  categories' shares as the manual charts them, and the draw at those shares; `tree-models.test.ts`:
  each kind's 3–4 variants, the broadleaf, oak, hop-hornbeam, alder and robinia on the chestnut's
  very models, the holm oak's the chestnut's crowns, evergreen and darker, a deciduous one's bare
  tree inside its leafy crown with 3–5 branches, the vertex weights (nothing of a snag bends), the
  unit crown space, each round crown's leaves closed with every face outward, each kind's crown
  inside its hull at its full reach as the shader narrows it, two kinds' outlines apart variant for
  variant by more than a turned tree's own (the holm oak left out), the age shares, one model for every read, and a model
  dropping its arrays on upload and getting them back when a context is restored;
  `tree-outlines.long-test.ts`: the longest straight edge on a crown's outline at a 3 m radius.

## Ground, the ceiling and the cut

- `chunks.test.ts`: the box from the tiles' lowest and highest nodes holding the exact one, for
  every chunk of the four tiles by Monzone; `ground.test.ts`: `farTerrainY` the terrain where it is
  in memory and the coarse grid's height where not, and a car and a walker on the deck of every
  drivable bridge within 2 km of Monzone (the walker kept to its footing as `FindFooting` settles
  it, drawn by `footY` on that); `terrain-ceiling.test.ts`: `terrainAgainst` answering as
  `farTerrainY` does over a tile seam, at a notch's edge, past the map and as tiles go and come
  back, and the shadow box (`shadow-box.test.ts`) fitted against it as on the terrain itself, on a
  mountain and a plain; `index.test.ts`: no x-ray in the water, a swimmer floating at its shoulders;
  `sightline.test.ts`: a person behind a house near the spawn, under a chestnut's crown (in leaf:
  out of it the bare twigs hide nothing, and the cut opens under it in July and not in January from
  the sky host's day) or under the ground is hidden, the player at the spawn is not, a hill hiding a
  road within 1.5 km of the spawn says where it meets the line, 60 lines round it, in leaf and bare,
  meet what a look round each of their steps meets (`stepByStep`), as do lines that keep what the
  ones before read while the day, the view, the town, the height and the tiles in memory change, and
  the cut's easing, hold, radius, ground depth, reduced motion and sim time going back;
  `city-walls.test.ts`: a city wall its height over the terrain on its line, 0.7 m thick, its
  corners closed, a chunk's cut of it the cut of the wall drawn whole, and Sarzana's hiding who
  stands behind it, not over it or before it; `enclosures.test.ts`: a garden wall, a fence and a hedge
  their height over the terrain, a fence open between its kerb and its rails, and a piece for every
  kind of enclosure.
- Beside the modules they test, unit tests hold the rest of `src/render`: `swing.test.ts` (a quarter
  turn's third of a second, the follow spring's ease, frame-rate independence and settling on the
  seat), `bore-ahead.test.ts` (the cut's look ahead and its stretch along a bore, the 87 m path's bend
  included), `graphics.test.ts` (each preset's column, the preset a set of switches names, the Sun
  shafts switch blocked without Shadows), `bloom.test.ts` (the blur's weights summing to 1, the
  bloom's reach), `blobs.test.ts` (the blob shadows only with Shadows Off), `actor-shadows.test.ts`
  (a body's boxes, a car shading the road behind it, no shadow by day), `marks.test.ts`,
  `smoke.test.ts`, `trails.test.ts`, `wrecks.test.ts`, `src/render/blasts/__tests__/blasts.test.ts`
  (each layer's timing, the tempers' ranges and that no two blasts look alike, the rings and the bounces along a slope, the sort, the crater, the shake)
  and `splashes.test.ts` (each effect's counts, colours, ages and caps), `cold.test.ts` and `effects-cold.long-test.ts` (who
  leaves footprints, exhaust and breath, in what air and at which Weather detail; the second through
  `DrawEffects`, in a tunnel too), `wakes.test.ts` and
  `effects-wakes.long-test.ts` (a V behind what moves through the water, none behind what stands or
  drifts, one splash an entry, the mirror share under the foam; the second through `DrawEffects`),
  `crash-debris.test.ts` (sparks from 7.5 m/s off
  a wall or a vehicle, glass from 10 m/s once a face lying on the ground, nothing off a person or
  an animal, the oldest giving way in a pile-up, standing still while paused, what each thing
  struck throws, and `DrawEffects` throwing it), `palette.test.ts` (the measured canopy and roof
  colours), `material-code.long-test.ts` (with every colour of the palette changed, each face round Equi
  Terme keeps its material code), `plan-handover.test.ts` (a plan a host made is taken by the one `World` that asks),
  `chunk-tile-spots.test.ts` (every spot of the chunk-tile map checks belongs to one slice's
  file), `own-beam.test.ts` (no vehicle's or train's headlight beam lights its own body from close
  by, level or pitched 0.25 rad either way), `src/render/sky/__tests__/` `light`, `post`, `border` (a ragged
  border within 1 m of the cells' edge and not straight for 2 m, which covers it parts, the shader
  against `borderSide`), `detail` (a pattern for
  each material code, reading neither the clock nor the light), `lamps`, `lamp-field`, `night-lights`,
  `beams`, `precipitation` and `lightning` tests, `src/render/ambient-life/__tests__/` (the
  fireflies' season, hours, weather and cells; the leaves' rates, their gusts' pace and fall; which
  chimneys smoke and when, their plumes in calm, wind and storm from the cap up, the nearest 48 in
  a crowd; the birds' season, hours, weather and places, their wings, how they come and go, and in
  `birds.long-test.ts` their flight over Sarzana, Pontremoli, Marinella and steep villages; the
  switch) and `src/render/ground-cover/__tests__/` (the lay, nothing growing on drawn paving, the
  shapes and the material).

## Audio and the Markdown links

- the audio tests, in Node without Web Audio (see [audio.md](../audio/tests.md)).
- `lint/__tests__/markdown-links.test.ts`: every relative link and `#anchor` in the tracked
  Markdown files resolves: the link names a tracked file or folder, and the anchor a heading of
  the file it names, by GitHub's slug rules (lower case, punctuation dropped, spaces to hyphens, a
  repeated heading numbered). A renamed or deleted heading once broke dozens of links unseen.
- `src/tools/__tests__/docs.test.ts`: each topic file under `docs/` is in its hub's tables, none is
  over 5,000 words, each `src/`, `lint/` or `docs/` path the docs give in full exists, and each doc
  and quoted heading a code comment cites does too (the specs and the ADRs keep their old paths);
  and `docs-find.ts`, which prints the sections that answer some words or name a source file
  (`docs-sections.ts` parses them for it and for both tests), on small sections.

## What these tests read

Its tests read the tiles round the spots they name (`residentAround` in `src/render/testing.ts`
and `src/audio/testing.ts`), never the whole map, and no test in it checks every tile, chunk or
feature of a layer: those checks are the map checks below.

## Long tests

- every `*.long-test.ts` in `src` (`pnpm test:long`; [how its passes are kept](checks-map-tests.md#the-passes-kept)): the long checks, each a
  test that takes about 0.4 s or more alone, so `pnpm test` stays near 10 s. Each file sits beside
  the quick tests of its module and holds the long ones the bullets above name:
  `src/sim/__tests__/index.long-test.ts` the `determinism` and `saves` replays and the 30 s traffic
  runs; `animals`, `population`, `people`, `parked` and `reactions` the minute-long village, farm and
  rural-road stands, the chats, the fill round a moving player, the drive across the map and the
  jump back to the start, and the quiet Gragnola; `aftermath`, `explosions`, `sky` and `water` the small-talk watch, the player dying
  in a wreck, the weather seed after a storm and the spate replay; `seams` and `parked-far`, whole;
  the `trains`, `trains-driving`, `trains-strikes`, `trains-traffic` and `trains-world` ones the
  railway's `Determinism.check`s and saves, its own stream, the whole line on dry and wet rail, the
  drive to the next station, the creeping shoves, the queues at Via Riolo and the world with a train
  far off; `src/sim/rail/__tests__/service.long-test.ts` the two lines' first 15 minutes;
  `src/sim/map/__tests__/tiles.long-test.ts` the walls' order whatever tiles are in memory;
  `src/sim/sky/__tests__/calibration.long-test.ts` (whole) and `plan.long-test.ts` the 30- and
  300-year statistics; `src/render/__tests__/world.long-test.ts` and `chunk-tiles.long-test.ts` the
  streaming and partial-tile builds, `shadow-box.long-test.ts` the shadow box through whole turns,
  Q and E, the follow spring's half turn and a zoom change on a slope at Cortila, Monzone and the
  SR445 viaduct; `crash-debris.long-test.ts` two minutes of traffic round Monzone station
  (seed 3) throwing no debris; `src/audio/synth/crash/__tests__/crash.long-test.ts`
  every check over the twenty-seed matrix, `thunder.long-test.ts` and `explosion.long-test.ts`
  theirs;
  `src/audio/speech/__tests__/render.long-test.ts` and `lines.long-test.ts` every line rendered and
  200,000 gibberish words; `src/tools/__tests__/walls.long-test.ts` the walls round a staged lake
  and river polygon, and a house's walls kept out of the middle w/2 of a path reaching into it
  (Giucano's 1326730180 and Fivizzano's 1065669242); `net.long-test.ts` the real 2 s retries,
  `test-memo.long-test.ts` the slow tests' runner whole and
  `pin-raw.long-test.ts` the 1,001-file upload. The fixtures a file and its long tests share live in
  one helper module in the same `__tests__` folder (`railway.ts` for the trains, `joyride.ts`,
  `farms.ts`, `spots.ts`, `parking.ts`, `crossing-traffic.ts`, `killings.ts`, `lucido.ts`, `flows.ts`,
  `viaduct.ts`,
  `battisti-lane.ts`, `two-lines.ts`, `plans.ts`, `cases.ts`, `thunders.ts`, `speakers.ts`,
  `pin-fakes.ts`, `wall-segments.ts`, `shadow-turns.ts`, `tile-kit.ts`). `two-lines.ts` stages its
  map as it
  loads, so it is imported first and its files
  run in a process of their own, as every test file does.

  `pnpm test`, `test:long` and `test:map` set `NODE_COMPILE_CACHE` to
  `node_modules/.cache/node-compile`, where Node keeps each module's compiled code: a test process
  that loads the whole sim (`src/sim/index.ts`, as 59 of `pnpm test`'s 204 files do; 184 load the
  map) then takes 0.39 s of CPU, not 0.53 (8 runs each, 2026-11-01).
