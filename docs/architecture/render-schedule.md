# Rendering: schedule, people and animals

The render schedule (`src/render/index.ts`) uses `@typeonce/ritmo-render`. Its fifteen systems
run in this order: `SyncPeople`, `ShowBodyDrag`, `SyncAnimals`, `SyncVehicles`, `SyncTrains`, `MarkDriven`,
`PlacePeople`, `PlaceAnimals`, `PlaceVehicles`, `PlaceTrains`, `SpreadPools`, `DrawCrossings`,
`DrawEffects`, `DrawSky`, `FollowPlayer`. The train, crossing and effects systems live in their own
modules (`src/render/train.ts`, `src/render/crossings.ts`, `src/render/effects.ts`), the people,
animal and vehicle registries in `src/render/registries.ts`, and `RenderClock` in
`src/render/clock.ts`, so those modules read them without importing the schedule
(`src/render/index.ts` re-exports what `main.ts` wires).

- `SyncPeople`, `SyncAnimals`, `SyncVehicles` and `SyncTrains` (`RenderSync.system`) keep one
  three.js node per entity with a `Person`, an `Animal`, a `Vehicle` or a `Train`, in the `People`,
  `Animals`, `Vehicles` and `Trains` node registries (the services `Lunigiana/PeopleNodes`,
  `Lunigiana/AnimalNodes`, `Lunigiana/VehicleNodes` and `Lunigiana/TrainNodes`, which
  `makeRegistries` makes in `main.ts`). A detached node frees what it owns: the frames it made, its
  blood pool and its x-ray proxies; a vehicle node frees only its proxy, since its body is shared per
  model and paint, and a train node only its cars' proxies, since its bodies and lamps are shared
  per model and car. A person in a car is hidden. `SyncPeople` hands
  each node the person's mood, speed (from `Motion`, so a follower catching up is drawn running)
  and the sim time, and lays it down while `Down` or `Dead`; `SyncAnimals` hands on the speed and
  lays the animal down. A vehicle that has blown up (`Damage.exploded`) shows a charred shell
  (`vehicleBody` in `src/render/actors.ts`): its body's geometry with every vertex colour turned to
  its luminance and blended 90% toward `PALETTE.outline`, cached per model and paint like the
  intact one and never disposed.
- `SyncPeople` also hands each node its `CombatMove` and, while an `Insulted` person's gesture
  lasts, the `confused` frame (a calm one) or the `angry` frame (anyone but a scared one).
- `SyncPeople` also hands whoever has `Guns` and `Aiming` the gun they hold, how far it is up and
  whether their hands shake (`armedWith` in `src/render/gun-in-hand.ts`; [A gun in
  hand](#a-gun-in-hand)).
- `ShowBodyDrag`, right after `SyncPeople`, clears every person node's `dragging` and `dragged` and
  sets them from the player's one `BodyDrag` relation: the player's node is `dragging`, the
  victim's `dragged`. They pick the drag and struggle frames (A person's frame, below).
- For a `CombatMove`, `PersonNode` blends keyed box-figure poses at the interpolated simulation
  step (`src/render/melee-poses.ts`: its `COMBAT_STANCES` are the key poses, in the walk cycle's
  figure topology so their vertices blend, and `combatPose` names the two poses and the blend for
  a move's kind and phase: a wind-up loads then extends, a recovery returns to standing, a guard,
  dodge, counter or stagger eases in and out, a fall tips toward the lying pose). A melee fall eases into the lying pose without a blood pool. A pedestrian who dies
  stays down; the player respawns. The node owns and disposes its blend geometry.
- `MarkDriven` shows the x-ray silhouette (drawn only where the world hides the actor) on the
  player's car or train and no other (the driven one found by `Game.Entity.id(driving.vehicle)`,
  since `Driving` holds a `CarInput` handle for both). `SyncPeople` shows it on the player's
  figure. Its yellow is divided by the post pass's exposure, as the lamps are, so it stays the same
  yellow at night as at noon (at a night's exposure of 4 it would clip to lemon).
- `PlacePeople` and `PlaceAnimals` blend `PrevPose` → `Pose` at the render alpha, stand each figure
  on the ground under its drawn place on the level of its sim `Footing` (`footY` in
  `src/render/ground.ts`: the sim's `settleFooting` there, decks and tunnels out to their walkers'
  verges), which every person and animal has from its spawn, add the metres it covered, and show the
  frame for what it does (below). The renderer keeps no height of its own: once it stood each figure
  on the level nearest the height it last drew it at, or the highest level where it had none, so
  after a jump to the road under the SR445 viaduct west of Gragnola the player was drawn on the deck
  at 148.49 m while the sim stood them on the road at 142.41 m, where they are drawn now, and so was
  anyone appearing under a deck.
- `PlaceVehicles` puts each vehicle's node at its centre of mass from the sim, with no ground
  lookup of its own: x and y blended `PrevPose` → `Pose`, and the `Chassis` height, pitch and
  roll stepped back from the current step along their rates (`vz`, `pitchRate`, `rollRate`) by
  (1 − alpha) of a step: close to the previous step's values (within a few cm and about 1° as a
  car lands from a jump, since the physics moves them in four substeps), with no previous copy
  saved. A heading more than a quarter turn on from `PrevPose` is a tumble's angles folding
  (heading + π, pitch π − pitch, roll + π: the same body), so the blend unfolds them first.
  Rotation order YZX turns the node as the sim turns the body: heading, pitch about its right
  axis, roll about its forward axis (a positive roll tips the roof to the right). Each mesh
  stands on y = 0 at rest, centred on the centre of mass, with its wheels where `VEHICLES` puts
  them (the truck's one sim rear axle drawn as a tandem 1.3 m apart); body and x-ray proxy hang
  `cg` below the node (`VehicleNode` in `src/render/actors.ts`).
- `PlaceTrains` puts each train's cars on the rails: the train's s blended `TrainMotion.prev` → `s`
  at the render alpha, then every car from the sim's `carsOf` at that s (`src/sim/rail/consist.ts`,
  shared with the sim and the audio): its middle on the rail head (`pointAt`'s z, the profile plus
  `RAIL_LIFT`, at grade and on decks), heading, then pitch. Each pivot stands its spacing on from
  the one before along the chord, not the arc, so neighbouring cars meet at their Jacobs joint on
  any bend: placed by arc length they stood 2.6 cm apart on the kink of the crossover at Vezzano
  Ligure's west throat that the Parma–La Spezia trains take (122 m in radius over 5 m). Blending
  each car's pose instead would cut the chord inside a curve, up to 0.33 m off the rails (the
  chord's sagitta) for a 20 m step on the Lucca–Aulla line's sharpest curve (151 m in radius, at
  grade by Pian del Molino). Below, [Trains](render-rail.md#trains-and-crossings).
- `SpreadPools` spreads each dead body's blood pool under its node as placed this frame (below).

- `DrawCrossings` sets every level crossing's arms and lights from the `LevelCrossings` resource at
  the drawn moment (below). It, the audio's `heardCrossings` and the sim's `busyBoxes` and train
  senses go over every box each frame or step, which this map's five boxes make nothing; a railway
  with hundreds would want them looked up near the view, as the traffic's queue look is.
- `DrawSky`, after the placing systems so the cars and trains stand where they are drawn, hands the
  sky host (the `Sky` service, [The sky](render-sky.md#the-sky)) the game time blended at the render alpha
  (`seconds + alpha · rate`), the clock's rate, the `Weather`, the sim time
  (`(Time.step + alpha) · STEP.dt`), the rivers' specific discharge (`specificDischarge`), every `Lightning` since the last frame, and how dry the woods
  are (`drynessOf` of the `Rivers`' season low, `src/sim/water/flow.ts`). Then it switches
  every car's lamps, on in traffic and in the player's car, off when parked or its engine is dead
  (`SyncVehicles` hides a charred shell's), with its brake lamps and a traffic car's indicators
  ([Vehicle lamps](render-sky.md#vehicle-lamps)), and every train's,
  on with an AI driver or the player at the controls, off when left; and it hands the sky the cars
  and trains whose lamps are on, for the headlight beams: each with its entity id, its heading and
  pitch and where its beam starts ([The headlight pool](render-sky.md#the-headlight-pool)); the
  player's takes the driven slot. They are handed after `sky.sky()`, which empties the sky's list of
  lit cars.
- `FollowPlayer`, after the placing systems, hands the see-through cut (the `Cut` service,
  [See-through cut](render-cut.md)) the player as drawn (`src/render/shown.ts`): on foot their
  figure's feet and height (0.5 m lying), driving their car's ground (`cg` under the node) and its
  spec's height, driving a train its leading cab at the driver's place (the crew door's 2.5 m behind
  the nose), on the rail head, and the train's height; with no player it shuts the cut. Like every
  render system it writes nothing: `src/render/__tests__/index.test.ts` checks the schedule's
  declared access.

People and animals (`src/render/people.ts`, with a figure's boxes and poses in `person-figure.ts`,
and `src/render/animals.ts`, sharing `figure.ts` and `blood.ts`) are low-poly box figures built from
their look, one geometry per frame, made the first time the frame is shown (`Frames`, below):

## People

**People** have the frames of `PERSON_FRAMES`: `stand`, `walk1`, `walk2`, `run1`, `run2`, `shock`
(hands to the head), `talk` (a forearm raised), `confused` and `angry` (an insulted person's
gestures), `drag1` and `drag2` (the player hauling a body), `struggle1` and `struggle2` (the body
hauled, if alive), `swim1` and `swim2` (a crawl's two strokes), and the combat stances of
`COMBAT_STANCES` (`guard`, the wind-ups, the strikes, `dodge`, `stagger`). The
proportions are stylised, since a big head reads at the
game's pixel size: an adult's head is 0.19 of its height and its legs 0.47; a kid's head is
0.3·√(h / 1.2) m and its legs 0.42 of its height (the artists' canon: a 6-year-old is about six
heads tall, an adult seven and a half). Widths go as √(h / 1.75 m) (a kid's as 1.1 × h / 1.75 m,
a little stockier); the shoulders are 0.49 m across a man and 0.42 m across a woman at 1.75 m;
elders stoop 0.17 rad (TUNED). The arm's segments follow Drillis & Contini 1966 (upper arm 0.186
and forearm 0.146 of the height; the hand drawn at 0.09, shorter than their 0.108). Trousers
cover the leg, shorts leave the shins bare, a skirt flares from the waist to the knee, and a
dress is the skirt in the shirt's colour; shoes are dark. Every elder and about a third of the
rest wear long sleeves (0.28–0.33 measured, in a dress or not), picked from the look's colours.
Hair is short, long (to the shoulders), a bun, bald (a horseshoe fringe round a bare crown) or
under a flat cap in one of two tweeds with a 7 cm brim. Each frame is lowered until its lowest
foot touches the ground, and the standing frame is the look's height within 8 cm.

## A person's frame

**A person's frame** (`framePerson`): lying (down or dead), the standing frame laid flat, or a
struggle frame, one per 0.35 s, for a living person being dragged; swimming, a stroke frame each
`STROKE_TIME` (1.25 s); being dragged, the struggle frames; dragging, the drag frames, one per half
step; gesturing after an insult, the `confused` or `angry` frame; in
shock, hands to the head; under 0.2 m/s, standing, and a chatting person turns to the talking
frame every other 1.1 s (TUNED) at a phase of its own, so two talkers do not gesture in step;
fleeing, or faster than 2.42 m/s, the run frames, a frame per 0.8 × its height covered (2.42 is
the 2.06 m/s walk-to-run transition of Hreljac 1993, raised to 1.1 × the player's 2.2 m/s walk so
that still looks like walking); otherwise the walk cycle `walk1`, `stand`, `walk2`, `stand`, a
frame per half step of 0.41 × its height (an estimate, as is the run's).

## A gun in hand

The gun (`GunInHand` in `src/render/gun-in-hand.ts`) is a mesh of a few boxes in the right hand,
lying along the forearm. The Basco 92 is a third of a metre long, larger than life as the heads are
(a pistol's real 22 cm would be three texels), and hangs at the side, pointing ahead as the arms
come up; the Puledro Pitone hangs and comes up as it does, as does the Basco 12, and the long guns
are drawn about their size and carried across the front in both arms. A Razzo 7 with no rocket in
its tube is drawn without its warhead, in the hand and on the back. The standing, walk and run
frames each have others with the arms on a gun (`aim-stand` for a pistol held up, `long-stand` for a
long gun held up, `ready-stand` for one carried…), the same legs under other arms, and the node
blends two of them by how far the gun is raised, on the same blend geometry as the fights'. A shot
from the hip brings the arms up too, for the 0.5 s the body faces it. With health under 30 the gun
trembles, dropping up to 0.14 of the way down about nine times a second. A blow that staggers its
holder leaves it in their hand; lying and in the water none shows in the hand.

Each long gun not in the hand is slung on the back (`onBack`, `slungOn`), its barrel up over one
shoulder, two of them crossed. The x-ray silhouette encloses the gun in hand and those on the back.

## Animals

**Animals** have one box model per species at size 1: a dog 0.8 m long and 0.55 m at the back, a
cat 0.45 m long and 0.25 m tall, a cow 2.3 m long and 1.4 m at the withers with horns and an
udder, a pig 1.2 m long and 0.7 m tall with a snout and ears; each scaled by the animal's size.
The patch colour marks the coat: not at all on a plain coat; as a belt round a pig's shoulders
and forelegs (the Cinta Senese); paler, on the belly, chest, socks and face; darker, as a cat's
tabby stripes; otherwise as patches placed by a seed from the entity (a Frisona's, a calico's).
Its frames, `stand`, `step1` and `step2`, swing the legs ±0.3 rad in diagonal pairs, a frame per
half step of 0.8 × the leg's height (an estimate); under 0.1 m/s it stands.

## Lying

The node stays upright and its body turns, so the pool under it lies flat: a person tips forward
onto its face along its heading, its feet where it stood; an animal rolls onto its right side.

## Blood pools

**Blood pools** (`src/render/blood.ts`): a dead body's pool is a flat, dark red (`PALETTE.blood`)
fan of 9 ragged corners, its outline seeded by the entity, under a person's chest and head or an
animal's trunk. Its radius grows as √(t / 6 s) (`SPREAD`, TUNED: a steady flow of a fixed
thickness covers an area in proportion to the volume shed) to 0.8 m for a person, 1.1 m for a cow,
0.6 m for a pig, 0.45 m for a dog and 0.25 m for a cat (animals × their size; TUNED); t comes from
`Dead.since` and the sim time (`Time.step` plus the render alpha), so it stands still while the
game is paused. Each corner lies 5 cm over the ground or road ribbon under it (`drawnY`; over the
centre dash's 2 cm and the tyre marks' 4 cm), in `bloodMaterial`: pulled toward the camera like
the decals, but lit by the `actor` weather variant, so it takes the clouds' shadows and no snow or
puddles cover it. On a bridge deck or in a tunnel (the body more than `ON_DECK`, 0.5 m, off the
ground at grade) it lies flat: its corners past a deck's edge dropped metres to the ground below
on 32 of 47 bridges. It is redrawn only when its radius or its node moves.

## X-ray proxies

A node builds a proxy the first time it shows one, and only the player and the car they drive ever
do, so no other person, animal or car builds one. The player's proxy fits the gait shown, so the
silhouette does not jump every half step and the body's own limbs never poke out in front of it
(they would show yellow): walking it encloses the standing and walk frames (x −0.44 to 0.48 m, z
±0.41 m for the player's look), running the run frames (x −0.63 to 0.71 m, z ±0.41 m), lying the
body as it lies (y 0.15 to 0.40 m). Aiming it encloses the aimed frames, and with a gun in hand
every gait has a proxy of its own round the gun in each frame too, which would else show yellow
where it sticks out. The shock and talk frames, which the player never shows, are left out: one box
round all seven frames reached 0.31 m into a wall the 0.35 m body touches, where the walking box
reaches 0.06 m. Every proxy keeps its bottom 0.15 m over the ground (`XRAY_FLOOR`).

## Frames made when first shown

A node makes only its standing frame; `Frames.get` makes any other the first time the node shows it
and keeps it until the node is freed, which makes none. A frame depends on the look and the seed
alone, so its bytes are the same whatever was shown before. Made all at once, a person's frames cost
1.2 ms on the tick it appeared.

## A fright's frames made ahead

`PlacePeople` makes at most one of `run1`, `run2` and `shock` a render tick, the newest person's
first (nobody's in a car, down or dead), and none on a tick that had to make a frame people show. So
a crowd that takes fright at once finds its frames made: 22 people, the most there are, have theirs
after some 70 ticks. Animals make none ahead.

## Measured

**Measured**, main against this, in Node on a 4-core container (medians of 5 and 4 rounds): carried
through Sarzana at 14 m/s, a render tick that brings new people fell from 4.4 to 1.8 ms, and the
drive's worst tick from 9.2 to 4.7 ms. 22 people frightened 3 s after they came out cost 1.0 ms at
most on both (5.6–6.8 ms without the frames made ahead). A tick that makes one ahead costs 1.1 ms,
a usual one 0.7. Calm people hold 127 KB of frames each, not 203. At 11 frames a second (Chrome,
the CPU slowed 4x) 3 s are too few ticks: 10 and 16 frames were still missing.

## Size

A person (a skirt, long hair) has 192 triangles a frame, a patched cow 348. In headless Chrome (M4
Pro, 1280×720, dev server, seed 7, at the player's start, before the day cycle) the JS heap after GC
is 101.1–101.5 MB (98.9–99.1 MB with the earlier box figures and pedestrians), and the game holds 60
fps with no frame over 16.8 ms for 20 s at the start and for 30 s in Gragnola's centre (19 people, 5
animals).

## Limit

In the dense centres (Gragnola, Vinca) the camera sees mostly roofs, so people in the alleys are
hidden; only the player has an x-ray silhouette and the see-through cut.
