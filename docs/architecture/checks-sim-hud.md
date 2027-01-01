# Checks: simulation, streaming and HUD tests

`node --test` over every `*.test.ts` in `src`, `lint` and `.claude/hooks`. A test lives in a
`__tests__` folder beside the module it tests (`src/sim/route.ts` is tested by
`src/sim/__tests__/route.test.ts`; `test-files/in-tests-folder` enforces it). Beside the unit
tests, these guard the architecture (where a module's long ones sit in its `*.long-test.ts`, run
by `pnpm test:long`, both files are named):

## Determinism, saves and the sky

- `determinism` (`src/sim/__tests__/index.long-test.ts`): `Determinism.check` runs a 600-frame
  scripted
  joyride twice, with the handling off its real values (`SetHandling`), the clock at ten game
  minutes a step (`SetClock { rate: 600 }`: 100 game hours of weather, its days planned from the
  weather seed, the roads wetting and drying under the car), a car crashing into a house wall to
  drive on misfiring, one going through a garden's fence and a wreck blowing up beside a passer-by, a gamepad's
  light pull and lean at the wheel and its stick at half push on foot, and requires identical state,
  transient components included. Its cast reaches the population's state: a mother, her son and
  their dog on a lead come on a man lying dead (shocked, they run), a cat sits across the street,
  and `PopulateParked` parks cars 90–300 m round the player (`Parked`) and takes a parked car's
  wreck out of view, its spot then empty for good (`Parking.wrecked`).
- `saves`: a snapshot taken mid-joyride, with a changed handling, the clock at rate 600, a forced,
  settled thunderstorm, cars parked round the player and the wrecked spot kept empty
  (`Parking.wrecked`), goes through JSON, restores into a fresh runtime of another seed (its
  streams and `Parking` come from the save), and plays on identically for 1,200 frames, its
  lightning included (some, and the same); so does one taken while a walker stands shocked by a
  body (a `Witness`), whose choice to gather or run comes out alike.
  `src/sim/__tests__/animals.test.ts` (and `animals.long-test.ts`) replays a walk about a farm
  with its animals, and restores
  animals mid-roam and a save taken in the step a car strikes a dog, the cat by it scared in that
  step (`Startle`).
- `src/sim/__tests__/sky.test.ts` (and `sky.long-test.ts`): the clock in the runtime (08:00 in
  Rome on the start day, each
  step's rate, none at rate 0, through a save), `SetClock` and `SetWeather` sent before the first
  update still applied, a forced storm's lightning (bolts on the map, with the clock stopped, the
  same in the same game), the weather seed kept through a save and replaying the same days, the
  seed alone planning the days whatever the storms drew, the weather's stream never reaching
  traffic or pedestrians, and a car braking further on a wet road.
- `src/sim/sky/__tests__/*.test.ts`: the calendar (every day from 1900 to 2100, the summer-time
  switches), the sun and the moon against JPL Horizons and USNO, the national normals, the odds
  and the day plan against their tables (300 years at 38, 42 and 45.5 N), the weather as it falls
  against the table and the snow targets (30 years, `calibration.long-test.ts`), the weather's
  steps,
  ground, fog, wind, storm cell and lightning, the woods' season (`leaves.test.ts`: the fronts'
  days by height against MeteoSwiss's fits, every front a number and every crown bare over the
  turn of the year, the leap year 2028 between), and the readout's words; `mapfree.test.ts`: the
  schema, the train models and the map-free sky modules decode no map, and once the map is decoded
  `place()` is its origin and the floor and slope the build baked.
- `src/sim/__tests__/melee.test.ts`: a punch commits once after its wind-up and a restored wind-up
  reproduces the hit, punches whiff outside reach and behind the attacker, a walk wall or a
  difference in footing stops a close strike, an engaged pedestrian knocks the player out and the
  player respawns at the start, a front guard reduces a punch and leaving the fight clears the
  grudge, repeated heavy punches kill for good while a witness flees unharmed, J alternates punches
  and kicks, and a short pedestrian and a dog on the same footing can be hit.
  `interactions.test.ts`: one G press grabs a body, which follows on collision-safe ground, and
  another releases it (dead bodies stay limp, a jump releases them, a melee press releases first, a
  melee corpse stays grabbable through its fall), insult lines shown once with another on repeat
  and persistent aggression handed to melee, a standing NPC not grabbable but still an insult
  target, and the interaction randomness replaying with a stable personality.
- `src/sim/__tests__/aftermath.long-test.ts`: nobody who saw a killing makes small talk in the
  minutes after; `explosions.long-test.ts`: the player sitting in a wreck dies with it, out of its
  door, and comes back on foot at the start 4 s later; `people.long-test.ts`: `Populate` fills
  traffic and pedestrians in out of view round a moving player within the limits, and far ones go;
  `src/sim/population/__tests__/outings.test.ts`: no hour of any kind of day puts out more than the
  most (a Saturday's 11:00), rain keeps 0.45 of them in and a thunderstorm 0.6 while drizzle keeps
  nobody in, the cows and pigs are out from 07:00 to 19:00, and over the count only parties wholly
  out of view go home, the farthest first; `activities.test.ts` beside it: 0.3 of the parties run
  errands in the shops' hours and 0.5 go out for the evening from 18:00 to 24:00, no draw is made at
  an hour when everyone walks, and from 22:00 to 06:00 only adults come out; and
  `activities.long-test.ts`: Gragnola's first fill on eight seeds has people waiting at its shops'
  doors at noon and none in a group, and at 22:00 groups at its bars and squares, nobody at a shop
  and only adults, and as a thunderstorm comes on an evening those waiting at a shop's door or
  talking in a group go home only out of view, the farthest first.

The railway's tests (the trains and `src/sim/rail`) are in [Checks: railway tests](checks-rail.md).

## Handling, walls, levels and reach

- `src/sim/__tests__/handling.test.ts`: each handling knob's effect, the weather grip loss's
  included (a Panda brakes about 1.3 times further on a wet road and 3 times on packed snow, and
  turns its wheels less at speed; at 0 the weather changes nothing), each preset's behaviour, and
  `SetHandling` kept in range and through a save.
- `src/sim/__tests__/walls.test.ts` (traffic): a driver stops for a car standing across its lane,
  backs up short of the car queued behind, waits for a car beside its front as it steers back
  into its lane, backs up straight past a car alongside, and keeps slower and further back on a
  wet road, each on the first seed from 1 on which its car backs up rather than turns round.
- `src/sim/__tests__/turning.long-test.ts` (traffic): held up on three narrow roads beside a drop
  and one between walls, a Panda and an Ape turn round in moves on the carriageway, hitting nothing;
  the last of a queue turns first; a truck never does, nor a Panda beside a railway's track. Askew to
  either side behind a parked car they get away, one that comes round backing up drives on at once,
  and at three dead ends they turn round on the road. A van 5 cm from a wall and a Panda with its
  wheels by a level road's edge back away, and a Punto with a wheel in a ditch backs out of it.
- `src/sim/__tests__/breaches.test.ts`: the speed from which a vehicle breaks a fence or a hedge, what
  the break costs it, the width a breach opens and what it leaves of a segment. `enclosures.test.ts`, on
  enclosures of the built map: a Panda stopped by a fence at 18 km/h, a hedge at 8 and a garden wall at
  50, through a fence at 24 and a hedge at 13, and on at 46 after a fence at 50, only scuffed; a breach
  walked and seen through, kept by a save and mended once the player is over 400 m off, but not round a
  car; one price for a fence gone through aslant, by seven models, to 10° off its line, and another for a car
  that comes back through the breach off its middle; a person between the car and the fence; people seen over
  a wall and through a fence, not through a hedge, and none of the three struck through.
- `src/sim/__tests__/viaduct.test.ts` (parapets, issue #91, at the crossing `viaduct.ts` finds
  for the level tests too): a Panda driven across the SR445's viaduct west of Gragnola over the
  residential road under it, either way, stays on the deck (before, it dropped 8 m onto that
  road), and a traffic car on that road passes under it (with the parapets meeting every level,
  it stops 9.1 m off the deck's centreline).
- `src/sim/__tests__/tunnels.test.ts` (bore walls, issue #265, in the SR445's straight tunnel
  south-east of Gragnola, 552592651): a Panda and a bus with their sides 0.5 m into the kerbs,
  either side, from just inside its east mouth, drive on along the floor with no impact (before,
  they met the hill over the tunnel, rolled onto their roof or were thrown back out), a Panda
  coming in off the approach at 43 km/h in either lane or on the centreline meets nothing in it
  (before, a step at the mouth, or the hill over it), a Panda steered into either wall meets
  a wall, no ground, its wheels on the floor, and someone walking into either wall, square on or
  at 30° to it, stops there on the floor (before, they stood on the hill, issue #268), while
  someone on that hill walks across the walls under it.
- `src/sim/__tests__/under-decks.test.ts` (issue #87): under the decks of Via Nuova in Gragnola,
  Via Borgo Lucido and Via delle Cave (each the road bridge nearest the point the issue walked
  from), the player walking up the bank with the arrow keys, from beside the wall where there is
  2.7–3.3 m of room under the deck's top (on Via delle Cave's bank, 1.85 m steep a metre, the
  nearest spot clear of the wall with more), ends up against a wall more than 0.5 m under the
  deck's top (before, it stepped from 164.27 m onto Via Nuova's 164.76 m, from 158.03 onto Via
  Borgo Lucido's 158.52 and from 210.03 onto Via delle Cave's 210.48), and from 6 m back on the
  road at each end the player walks onto the deck and a Panda rolling from 8 m back drives across
  it to 4 m past its far end, its wheels within 0.3 m of the deck's top all the way over it.
- `src/sim/__tests__/freeze.test.ts`: `inReach` (within `FROZEN_BEYOND` along both axes, and
  everywhere with no player); a car rolling at 5 m/s and a parked car touching its tail about
  5.7 km from the start, their tiles dropped and no tile source, keeping their state bit for bit
  for 120 steps and moving again once `SetPlayer` brings the player within reach; a destroyed
  traffic car there abandoned only then, reading no tile before, its driver fleeing only when the player
  comes within `PEOPLE_BEYOND` of it; a jump leaving
  no one behind, and 60 steps run with only the target's tiles in memory; a walker 0.32 m short
  of the end of its lane at a node 300–500 m from a far parked spot (found by geometry, one that
  reads a way ahead past the spot's step reach) gone after a jump to the spot, and 20 steps run
  with only the spot's step-reach tiles and no tile source (reading "map tile i_j not loaded"
  with the bound at 500 m); `SetPlayer` on foot and
  driving, and its bad requests dropped. `src/sim/__tests__/seams.long-test.ts`: two cars driven
  across
  the x = 0 and y = 0 seams on Via Borgo Monzone by the station, every frame's world and the final
  save the same with the tiles read in lazily and dropped every 20 steps as with the nine tiles
  round (0, 0) in memory.
- `src/sim/__tests__/drivetrain.test.ts`: the brake pedal (the throttle against a motion past
  `BRAKING`), the torque curves, the automatic gearbox climbing every gear and holding a steady
  speed, launch and reverse; `vehicles.test.ts`: no model longer or wider
  than the class model its lane class's lanes and level bits were fitted to, and each lane class's
  model reading that class's lanes; `drivable.long-test.ts`: every car, the van, the tractor and
  the bus can be entered at its door, driven 50 m down a straight road, stopped and left;
  `physics.long-test.ts`: every vehicle rolled off a sheer edge of 0.8 to 1.2 m at up to 3 m/s
  drives away.
- `src/sim/__tests__/body.test.ts`: `clearSpot` keeps a clear spot and puts the player, or the
  whole car, out of a house and clear of its walls; `vehicleInReach` takes a car only from ground on
  its wheels' level, and a walk wall on another level does not keep them out.
  `one-level.test.ts`: two levels are one within `ONE_LEVEL`, a vehicle's level runs along its
  pitch and heading and never sideways (a truck on a 40 % lane, a car thrown over an embankment, a
  Panda on a deck and under it, past its end through a sag, over a crest into a tunnel).
  `footing.test.ts`: the first, settled and driving footing round the SR445's viaduct;
  `footing.long-test.ts`: after every step of the joyride each footing is settled where its body
  now is, and the player's under the car they drive.
- `src/sim/__tests__/parked-class.test.ts` (and `parked-class.map-test.ts` over every spot of the
  map): every model, or a Panda in its place, parks upright where its lane class's level bit says
  it does, and a 500 drawn for a spot on a bank's edge parks as a Panda.
  `farm-edges.test.ts`: the farm edges' answer is the same on every ask, an edge that carries no
  traffic is none, and a read where the land cover's tiles are not in memory throws and keeps
  nothing (`farm-edges.map-test.ts`: the edges lie by fields and fit a tractor).
  `cesena-carabinieri.test.ts`: Cesena's Carabinieri park by the station the build chose, on the
  spots kept for them.

## Tiles, lookups and the stream

- `src/sim/map/__tests__/tiles.test.ts` (0.39–0.40 s) and `tiles.long-test.ts`, both reading
  their fixtures from `tile-kit.ts`: in the long file, `wallsNear` the same whatever is in memory
  and in whichever order it came (three boxes by Monzone station and a fourth on a bounds wall
  reaching into the next tile, where the play area's outline crosses a tile seam nearest the tile
  corner (0, 0), found by geometry: today (4900, −2000); the tiles they read and their neighbours
  in, both ways round; each box holding a wall of every kind itself, not merely in the 16 m cells
  round it that its broad phase reads, whose corner, the kind's lowest wall, moves as a part grows
  the box); in the quick one, every wall whose box overlaps a query found among the walls of the
  tiles within `walls.reach` of it, and a lookup in a tile not in memory throwing with its name, and
  `cellCorners` reading a cell's nodes as four `nodeAt` calls do round Monzone
  station's seams; `ground-model.test.ts`: the ground model's rules on hand-made scenes
  (`ground-scenes.ts`, no map loaded): the terrain split along its cells' diagonal, a deck within
  `ON_DECK` of the last level holding an actor and a deck's end at grade, the walkers' verges and
  their end cap, a tunnel's floor, a junction's blend (continuous, the higher ribbon drawn over it),
  a platform's top, a road's level within the halo, `facingAt`, `rolledTo`, the buckets refusing
  roads out of index order, and the model's imports reaching no module that decodes the map;
  `vectors.test.ts`: `buildingsIn` the same buildings in the same order, each once,
  whatever is in memory and in whichever order it came (boxes across the x = 0 and y = 0 seams by
  Monzone station and round the tile corner (0, 0)), a lookup at a point reading its tile alone
  (a road's line there, none far from it), a building by its index near it, and
  `buildingsInMemory` reading no tile not in memory; `ground.test.ts`: the ground, the surface and
  the water the same whatever tiles are in memory and in whichever order they came, round the
  tile corner (0, 0), and a road's level its surface's within the halo of it and none farther off;
  `src/render/__tests__/ground.test.ts` also reads `groundY` on every SS62 segment within 100 m of
  the Passo della Cisa (y 34.4 km), within 0.5 m of the road's surface and over the terrain;
  `buckets.test.ts`: buckets 4096 apart north and one west hold their own items (the key was
  once `bx * 4096 + by`, which aliased them from y 32.8 km at 8 m); `graph.test.ts` and
  `graph.map-test.ts`: `graph.edgesAt` lists each edge at both its ends in edge order, for the
  nodes within 1.5 km of Monzone station and for every node (the map has no self-loop to list
  twice).
  `src/sim/population/__tests__/worked-out.test.ts`: the residents of the walk edges within 150 m
  of the start are float32 counts, the same on every ask, and an edge nobody walks has none (no
  map file holds them).
  `src/sim/population/__tests__/density.test.ts` and `farms.test.ts`: round Monzone station (625
  points every 50 m and 2,401 every 25 m, out to 600 m, across the x = 0 and y = 0 seams), the
  residents round a point, the farms' ground checks, the buildings near a point, the farms'
  buildings and the spots off their walls the same with every tile dropped and read lazily as with
  only the tiles that run read, handed over in key order and reversed with no tile source.
  `src/tools/__tests__/bake.test.ts` and `cesena-bake.test.ts`: the parked spots, water beds and
  farms within 1 km of Monzone station and of Cesena's start are what the game's code makes of
  them now ([Overviews, bakes and overlaps](../map/checks-places-bakes.md#overviews-bakes-and-overlaps)).
- `src/__tests__/stream.test.ts`: the tile stream on fakes: the tiles the next step reads asked
  for first, then the rest within 1 km, three at a time, with a fourth for a tile
  the next step reads when the three are not; `ready` round the player and the extra
  point; a tile let go only past 1.5 km, never while the view or the extra point needs it and only
  at the second update that would let it go (the frame after a jump), the world told first; a
  failed download tried again after a wait that doubles, within half a second once the browser is
  `online`, within 2 s without it when the next step reads the tile, and no sooner when the server
  answered with an error; the `online` listener there only while a failed tile waits, and not once
  one is gone; one stalled for 15 s, or that trickles, cancelled and tried again, one that brings
  16 kB in every 15 s never; one nothing needs any more cancelled with no failure; a tile the
  store refuses or the server has not (404) gone, named and never asked for again; a download that
  lands once nothing needs it let go; the files gunzipped as they arrive, their bytes counted; a
  failed download naming the file and its status. With a decoder off the page: a tile put together
  2 ms a frame, more on a slow host, one at a time; one the game stands still for, a jump's four, or that the player
  comes to while it is away or half together, in memory at once; one that could not be decoded
  there decoded on the page from the file it has; one from another build gone with the store's
  words; one nothing needs any more let go at either stage and downloaded again when needed.
  `src/__tests__/tile-decoder.test.ts`: the tile worker started by the first tile and never before,
  and each way it can fail giving every tile back. `src/__tests__/tile-parts.test.ts`: Monzone's
  tile through the worker's parts the one `decodeTile` gives, to the bit and key for key, and of the
  same hidden classes to the engine;
  `tile-parts.map-test.ts`: every tile of both maps and the test region.
  `src/__tests__/maps.test.ts`: a tile each map's
  global file lists has its file at its tile URL, in the map's own directory.
  `src/__tests__/browser.test.ts`: no module the pages load (`src/boot.ts`'s,
  `src/audio/lab.ts`'s and the tile worker's imports, followed by `importClosure` in `map-key.ts`)
  imports a Node built-in, which Vite leaves out of the page, so the game would
  fail to start on reading it: the game reads the map tools' `geometry.ts` (`hash01`, `segDist2`),
  and through it `region.ts`; and `main.ts` starts the tile worker by the literal URL Vite needs to
  build its script, `boot.ts` not at all.
- `src/sim/map/__tests__/tile-index.test.ts`: a box over listed tiles names them in key order, one
  over the notch the listed tiles round it, and one past the listed range the tile at the side;
  `source.test.ts` and `source-decoded.test.ts`: a map handed over once the map is decoded throws,
  naming the import order, and a map the host decoded itself is taken once.
  `src/sim/population/__tests__/worked-out-cesena.test.ts` runs the worked-out checks round
  Cesena's start, in a process that loads Cesena.

## The notch and the anchor

- The `notch.test.ts` beside each runtime reader of the map's tiles and play area, each on
  Lunigiana's global file rewritten before the map module decodes it (`notchMap` in
  `src/sim/map/__tests__/edit-map.ts`), cut to lucido's rectangle with its four tiles north-east
  of (2000, 0) unlisted and an L outline, as a region of parts in an L gives, a notch that stays
  put however the region grows: in `src/sim/map/__tests__` the lookups there read
  the nearest listed tiles' nodes and cells and never throw, `tilesOver` and `isResidentAt` name
  those tiles, and `inPlay` and `outlineDistance` answer on the L; in `src/render/__tests__` the
  render plans every chunk once; in `src/sim/__tests__` a teleport into the notch is dropped,
  herds keep to the L, and so do pigs where every pen in their reach lies in the notch; in
  `src/sim/sky/__tests__` bolts strike only the L; in `src/hud/__tests__` the minimap paints only
  listed tiles and lays its open land on the L and clips to it (the overview's transparency outside
  the L is in `src/tools/__tests__/overview.test.ts`); in `src/audio/places/__tests__` no owl
  perches on an unlisted tile. In `src/sim/map/__tests__` a vector lookup in the notch reads the
  vectors of the listed tiles round it, merged.
  `src/sim/map/__tests__/anchor.test.ts`: Lunigiana's global file rewritten to start its
  heightmap a tile east and north of its anchor, which it names (`ax`, `ay`), as a region whose
  parts lie east or north of its anchor gives: `heightAt`, `terrainZ` and `coverAt` at 440 points
  round Monzone station (40 of them a hair short of a line of the 4 m lattice) the same to the bit
  as on Lunigiana itself, read in a process of its own (`lookups.ts`); `kinds.test.ts`:
  `anchorOf`, `laneOffset` (a oneway 11 m motorway's lane inside its right lane) and `laneWidth`;
  `src/render/__tests__/lines.test.ts`: `roadLines`, the white lines along the main roads, and
  `roadHex`, a road drawn as the surface the sim reads it as.

## The controls

- `src/sim/__tests__/controls.test.ts`: the same outing scripted on the keyboard, a gamepad and a
  touch screen (10 m at 30° to the screen's axes, the keys at 45°, half speed at half push, a sprint,
  50 m in a car with a turn, and out); `driveOf` over the triggers, the stick and a key beside them;
  an outing recorded on the keyboard and a gamepad replaying to an equal save.
- `src/hud/__tests__/gamepad.test.ts`: a scripted pad dismissing the title card, working the settings
  and the map and pausing the game as it is unplugged (not while the keys play), the steps a held
  stick takes, the one in play of two dropping out, a stick or a trigger held as the map opens, whose
  buttons the hints name, and a stick behind the title card or a button held through a menu doing
  nothing in the game.

## The HUD

- `src/hud/__tests__/handling.test.ts`: the handling store (what it stores, restores and
  sends); `src/hud/__tests__/settings.test.ts`: the settings' keys (Esc on to the router, every
  other key kept from the game) and the preset they show (Custom for a hand-set mix);
  `src/hud/__tests__/hud.test.ts`: the prompt by key and by gamepad button, the Esc and M routing (`overlayKey`), the pause, the loop's rest
  and its waking (`restingSource`), and a train's prompt offering to get out only below
  `BOARD_SPEED`;
  `src/hud/__tests__/minimap.test.ts`: the minimap turned screen-up to the top at every yaw, the
  tiles its turned square can reach, nearest first and none off the map, Monzone's tile canvas,
  painted from only its own vectors, getting every fill and stroke (points, colour, width,
  opacity) the 3 × 3 tiles round it would draw on it, in order (`tile-paint.ts`), and a tile
  painted only once it is in memory, nearest first, the minimap never asking for one, and the
  minimap 16:9, 160 × 90 canvas px; `blips.test.ts`: each point of interest's blip, the most
  important kinds first, a blip over a name or an earlier blip left out, each kind's own look, and
  Lunigiana holding a blip of every kind;
  `src/hud/__tests__/location.test.ts`: the road named in a tunnel under a road, beside another
  bore and by its mouth, on a deck and under it, and a path named by its name, never its ref, on
  hand-built roads; Via Buca, a pedestrian lane in Equi Terme, named; on a grid round Monzone and
  at every road vertex in it, away from bridges and tunnels, the old answer over every road near
  them, in two residency orders, and none where the tile is not in memory (every named tunnel and
  bridge of the built maps in `location.map-test.ts`); `src/hud/__tests__/worldmap.test.ts`: the places the user asked
  for, one place each, each in play and in the HUD district of its name; zoomed in, only the
  places on the frame named, inside it, some the whole map leaves out among them; the whole map's
  names inside the room within the margins; the names coming with the zoom (the towns alone, the
  villages and asked-for places from 0.03 px/m, the hamlets from 0.08, the player's place at any
  zoom); and the
  full map's canvases free of the HUD's letter-spacing, a name centred on its place as wide as
  the names' font measures it, every place spelled in characters the font's table holds, and the
  player marker's blinking, which ends with the map's closing; `labels.test.ts`: the labels (ranks
  in order, the fewest free sides first, each name on its first free side and never over a dot but
  its own on its `onDot` side, a dot under a name going with its label; the majors named together, a
  town's name taking its second side to leave a village its only one, on the side that leaves the
  hamlets the most room, rank by rank, the town first, when together they leave out a town, the
  player's place named rather than a town that wants the same room, and together still when a
  village or the player's place no order names is left out; crowded, where the same rule tested on
  every pair of boxes puts them, and twice as many for about twice the tests); `map-view.test.ts`:
  the fit inside the margins, centred, north up and its aspect kept, and the room within the
  margins, a point on its screen the map point painted there, the zoom about the cursor, the pan
  never past the map's edges, and the gestures; `overview-bitmap.test.ts`: the overview's download
  (once, and again after one that failed while the map was shut), decode (at each opening) and
  release (at each closing, a late one included), and the small overview shown before it, kept where
  it is as sharp, and shown alone when the overview's download drops, the overview alone when the
  small one is missing, drops or does not decode, one decode however often the map is zoomed, and
  nothing held once it closes; `src/tools/__tests__/vite-overview.test.ts`: the small overview's
  size, palette and clear ground, and the plugin that emits and serves it
  (`vite-overview.long-test.ts`: a build with the project's config holds both maps' under hashed
  names, listed in `sw.js`); `src/tools/__tests__/overview.test.ts` and `paint-raster.test.ts`: the
  overview's size under Safari's 16.7 MP, the full map's look in it (open land on the play area
  only, roads by class narrowest first, a tunnel dashed, buildings on top, the sea's pieces with no
  seam on the tile lines between them), the same bytes every run, and the raster painter's fills,
  strokes and clips; `src/render/__tests__/map-style.test.ts`: the areas in the land cover's order,
  the water opaque, and a road in a tunnel dashed in its own look from its start, half its line
  drawn, a path in a tunnel left out, and every fill and stroke in the maps' own colours
  (`PALETTE.map*`), none of the land cover's; `src/hud/__tests__/touch.test.ts`: a hidden stick or
  button letting go, and in a train only ◀ ▶ hidden (read from hud.css and index.html, and marked by
  `draw` on the controls, `data-vehicle="train"`).
- `src/hud/__tests__/combat-captions.test.ts`: the subtitle choice surviving reloads both ways,
  blocked storage, and captions following the audio time across a pause;
  `src/hud/__tests__/debug.test.ts`: each kind of knob read its own way (a scale as ×, a share as a
  plain number, a switch as On or Off), the menu's sections following the knob table, and P opening
  the menu by the character it types, never as a repeat or a chord;
  `src/hud/__tests__/map-detail.test.ts`: the detail painting the listed tiles under the frame and
  none past the map, a road painted about as wide as it is, and the 64 km² threshold, further in on
  a small screen than on a big one.

- `src/hud/__tests__/trains.test.ts`: the trains store (a call shown taken until the game steps,
  by `takesCall`, and over a real game read as the game holds it after the step);
  `src/hud/__tests__/debug-trains.test.ts`: the Trains area's texts (lines and their ends named
  by their stations, or by compass points where a line calls at one station alone, waits, trains,
  crossings).
- `src/hud/__tests__/clock.test.ts`: the clock's text and the weather's, its Italian word and the
  sim's English one;
  `src/hud/__tests__/sky.test.ts`: the sky store (clamped as the sim clamps, what it sent shown
  until the game steps, Auto heading for and settling on the day's plan, the title card's hold);
  `src/hud/__tests__/debug-sky.test.ts`: the menu's rates and readouts, the odds and seed texts,
  the odds readout equal to `oddsAt`, and the regime's countdown;
  `src/hud/__tests__/title.test.ts`: the clock held behind the title card while the world moves
  on.
