# How sound travels

`hearing.ts` runs one chain per source, every loss in dB relative to the source's level at 1 m,
summed and converted once:

- level at the ears = level at 1 m − spreading − ground − snow − foliage − diffraction − cabin;
- gain = `mixGain(level at 1 m, losses)` × `audibility(level at the ears, floor)` (the beds and
  water, whose level is known at the ears, are compressed at that level: see
  [Calibration and mix](calibration.md));
- lowpass = the lowest of the air, diffraction and cabin cutoffs;
- pitch = the Doppler shift (vehicle voices only);
- reverb send = from the street around the ears and the distance; none in the open.

Distances are three-dimensional. The ears are 1.6 m above the ground; sources stand at their own
height above theirs: a vehicle's voices at its centre of mass (`Chassis.z`: at rest the Panda's
0.56 m up, the truck's 1.7 m, and in the air wherever it flies), a vehicle's one-shots 0.8 m over
the contact point (a blast at the wreck's centre of mass), a person 1 m over their `Footing` (the
thud of anyone hit over the body's, an animal too), an animal's mouth over its `Footing` (`MOUTH`:
a dog 0.5 m, a cat 0.25, a cow 1.3, a pig 0.5), so under a bridge they are heard on the road and on
it on the deck, water
2 m (lifted out of its carved bed), a bell at its tower's top, a bird 6–12 m up a tree, an owl 8 m,
a farm dog 0.5 m, a thunder where its render starts over the ground under the flash (an in-cloud
flash's channel about 4 km up, `IN_CLOUD`). A train's sources stand over its rail head, on a rail
deck or in a cutting alike: its wheels 0.4 m, its power packs 0.8 m (under the floor), its horn
3.6 m (on the cab's roof, at the nose); a level crossing's bell 2.5 m over the road at the box's
centre.

Each class of sound behaves differently:

| Class | Source | Doppler | Waits its travel time | Echoes | Occluded |
|---|---|---|---|---|---|
| Vehicle voices: engine, tyres, horn, siren, beeper, scrape, fire | point | yes | no (continuous) | no | yes, except the player's own car |
| Vehicle one-shots: crash, explosion, clunk, thud, door, ignition, honk | point | no | past 40 m | crashes from 6 m/s, explosions, honks | yes, except the player's own crashes, clunks, doors and starter |
| People: steps, talk, yell, scream, groan | point | no | past 40 m | yells, screams | yes, except the player's own steps |
| Animals: moo, grunt, squeal, yelp, meow, hiss, bark | point | no | past 40 m | barks, moos, squeals | yes |
| Water | line (rivers, streams), point (fountains, the Cascata di Equi) | no | no (continuous) | no | yes |
| Birds, owls, farm dogs, bells | point | no | past 40 m | barks, bells | yes |
| Thunder | a point aloft, its channel kilometres above every ridge and roof: no ground or snow loss | no | yes, in the director, from its first sound; at once within 40 m | yes | no (through the cabin only) |
| Wind, rain, crickets, cicadas | a bed at the ears, centred | no | no | no | no (through the cabin only) |
| Rain on the roof | at the seat, centred | no | no | no | no, nor the cabin: the roof drums inside |
| Train voices: engine (a power pack under each end car), rails, brakes, curve squeal, the player's horn | point; the wheels a line along the cars in the open; in a tunnel out of its mouth | yes | no (continuous) | no | yes, except the player's own train: each power pack by its car, the wheels and the brakes by one path in the open and one a car in a tunnel, the curve squeal by its own |
| A train's honk (`trainHonk`) | point at its nose; in a tunnel out of its mouth | no | past 40 m | yes | yes |
| A level crossing's bell (`plBell`) | point at the box's centre | yes (the listener's motion) | no (continuous) | no | yes |

### Point and line sources

#### Point sources

**Point sources** lose 20·log10(r) dB: 6 dB per doubling of distance. Inside `rMin`, the
source's size, they get no louder (the calibration table gives it per kind).

#### Rivers and streams are line sources

**Rivers and streams are line sources** (`lineLevel` in `acoustics.ts`): each water piece is a
polyline of incoherent segments, and the level at the ears is the exact sum
Lp = 10·log10 Σ 10^(Lw′/10)·θ/(4π·d), with d the distance to each segment's line (at least 1 m)
and θ the angle it subtends. Close to a long reach that falls 3 dB per doubling; far away, 6.
Pieces of one named river are one body, heard from its nearest point.

#### A train's wheels are a line source

**A train's wheels are a line source** too: each car in the open is a segment from its rear end
to its front, of Lw′ = 102.3 dB(A) per metre at 130 km/h (`ROLLING`), and the level at the ears
is the same exact sum, d counting the ears' height over or under the train (on a deck over the
listener, a hill over a cutting), heard from its nearest point. So 10 m abreast the rear car of
a passing ATR 220 it rolls 0.4 dB under abreast its middle, where a point at its middle would be
6 dB down; and from under a rail bridge 22 m up it plays 2.6 dB over 22 m beside it at grade
(less ground effect under a source aloft), where the ground's distance alone made it 13 dB
louder.

#### Water loudness

**Water loudness** (`places/water.ts`): each reach's sound power Lw′ at the rivers' usual flow
comes from the water's width (the wider rivers carry more) and its grade smoothed over ±40 m
(rapids against calm reaches), calibrated at 2 m from the bank: the Torrente Lucido ≈ 70 dB(A) in
rapids and ≈ 62 on calm reaches, the 8 m torrents ≈ 64, the 4 m named streams ≈ 55, the unnamed
2 m gullies ≈ 40. Drinking fountains, taps and the Fontana di Aiola lavoir are point sources of
65 dB(A) at 1 m, and the Cascata di Equi (hard-coded at (1835, 530): only the raw OSM has it) one
of 80 at the usual flow. What the rivers carry moves all but the fountains
([A spate's loudness](#a-spates-loudness)). Bodies within 400 m are looked up, and over its last
50 m each fades out (`EDGE`: its power times a smoothstep to 0 at 400 m), so a river in spate,
still loud there in the open, does not stop at the edge; those under 13 dB(A) at the ears, even in
the clear, are left out: the cull at the still night's floor (`NIGHT_DB` − 15), so a stream does
not vanish at night. The water's voice stands at the built surface `Water.z`.

#### A spate's loudness

**A spate's loudness** (`spateDb` in `places/water.ts`): the rivers, the streams and the Cascata
play 10 dB louder for each tenfold of what they carry over their usual flow, up to the median
year's highest flow; the fountains run from springs and mains, as loud whatever the weather. One
catchment model runs every reach ([The rivers' flow](../water/flow.md)), so each carries the same
share of its usual flow: the discharge per km² of catchment `Hear` reads from the sim's `Rivers`
(`Heard.discharge`) over `DISCHARGE.usual`, the flow the model's rivers run above half the time
(4.55 m³/s at Soliera).

The law is the sound power growing as the water does: Osborne et al. (2021) heard every reach of
the River Washburn about 20 dB louder (18–21 dB SPL in the 0.05–1 kHz band, by the size of its
rocks) near bankfull, 8.55 m³/s, than at 0.08 the same day, 10 dB a decade. It holds to
`DISCHARGE.yearly`, the median year's highest flow (232 m³/s at Soliera): the measurements reach
no higher, and past the banks the rocks that break the water drown (Osborne et al. 2022 found the
sound–stage curve kinks once the flow tops its obstacles). Against the usual flow the rivers play
7 dB under in a dry summer's lowest weeks (0.91 m³/s, exceeded 355 days a year), 10.2 dB under
at the 30 years' lowest (0.43), 10 dB over at ten times the usual flow (45 m³/s, exceeded 8 days
a year) and 17.1 dB over from the yearly flood on (exceeded a few hours a year). The mix plays
0.6 dB for each dB (`mixGain`): on a bank 15 m from the Lucido its voice's gain is −1.2 dB at the
usual flow, −5.4 in the dry summer, +4.8 at ten times it and +9.0 in the yearly flood. Nearer, the
water plays and masks at most `ROAR_DB` (79 dB(A), gain +10.2), past which the master limiter
would hold the whole mix down ([Calibration and mix](calibration.md)): 2 m from the Lucido's
rapids the yearly flood is 87 dB(A), and the Cascata's foot is 80 at the usual flow.

A spate keeps the usual flow's colour (`flow`, from the width and the grade): the measurements
give no one law for it (the band that follows the stage best differs from site to site, Osborne
et al. 2021), and the synth's `flow` brightens the river as it rises (its A-weighted centroid from
1.5 kHz at 0.1 to 2.4 kHz at 1, the kit's noises through the voice's filters), so a spate plays
the usual flow's voice, louder.

#### The reaches come from the tiles

**The reaches come from the tiles** (`reachesIn` in `places/water.ts`). Each water piece lies
whole in every tile it comes within 32 m of (`HALO`), so a reach's grade reads its piece end to
end. A tile's reaches are gridded in 32 m cells on the rivers' lattice
(`MAP.vectors.lattice.water`: the lowest water vertex, (−2900, −6100) on Lunigiana, the corner the
one grid over the whole map's reaches had), each with the id piece index × 65536
(`WATER_VERTICES`) + its first vertex. A query walks the cells south to north, west to east, each
cell's reaches by id, and gives each reach once, though every tile round a seam holds it: the
whole map's order, so the levels sum in the order they always did. A tile grids only the reaches
a query that reads it can ask for: within 2 × 400 m + 4 cells of its region (`tileRegion`: its
square and those of the unlisted ones that read it), as a query's box spans at most a 400 m
disc's and a cell (`reachesIn` throws past that). A tile holds whole every river whose river
polygon comes near it, round Pontremoli the Magra and the Vara down to the sea, whose 17 × 34 km
of 32 m cells took 2.4 MB a tile. While a tile under the query's
cells is not in memory, `reachesIn` reads none and answers false, and only the fountains and the
Cascata are heard; within 600 m of the player that never happens, since the 400 m disc's cells
reach at most 432 m out. A fountain stands on the ground `terrainAt` gives
([Reading the map far off](#reading-the-map-far-off)), the coarse grid's off the tiles in memory.

### Air absorption

Air absorbs high frequencies first, so distance is a lowpass, not a level loss. The cutoff is where
the air's absorption reaches 3 dB (`airCutoff`), from ISO 9613-1's pure-tone absorption at the
temperature the weather has at the listener (`absorptionAt`, worked out each frame from the sim's
`conditionsAt`), at 70 % relative humidity and sea-level pressure. It holds past 2 km and opens to
20 kHz within 6–10 m:

| Air | 10 m | 25 m | 50 m | 100 m | 200 m | 500 m | 1 km | 2 km |
|---|---|---|---|---|---|---|---|---|
| 0 °C | 16.6 kHz | 6.6 kHz | 4.2 kHz | 2.8 kHz | 1.9 kHz | 1.2 kHz | 769 Hz | 475 Hz |
| 15 °C | 15.1 kHz | 9.1 kHz | 6.3 kHz | 4.3 kHz | 2.9 kHz | 1.5 kHz | 679 Hz | 315 Hz |
| 30 °C | 19.7 kHz | 12.0 kHz | 8.0 kHz | 5.0 kHz | 2.5 kHz | 817 Hz | 487 Hz | 321 Hz |

Cold air dulls a sound within a few hundred metres more than mild air does, and hot air one farther
off. The simulation keeps no humidity, so the air is taken at 70 %. Against ISO 9613-1 at the
air's true humidity, the cutoff 50 m–1 km off strays at most 0.36 octave in air of 60–100 % at −10
to 40 °C, where the fixed 15 °C air strayed up to 1.23 octave. Drier air strays further: 0.64
octave in air of 30 % at 20–40 °C, and up to 1.94 in cold, dry air (−9 °C, 30 %, 50 m off), more
than the fixed air's 1.69 there. Pressure is left at sea level: 1000 m up moves a cutoff 0.5 %. The rock's echoes take
the same air at 1 kHz on their way out and back ([Echoes](hearing.md#echoes)), and a thunder's
render crosses it too ([Thunder](weather-voices.md#thunder)).

### Ground and foliage

- **Ground effect** over soft ground (ISO 9613-2 §7.3.2): max(0, 4.8 − (2h/r)(17 + 300/r)) dB,
  h the mean height of the path above the terrain at both ends (an end in a
  tunnel's bore, above its floor: [Tunnels](#tunnels)). Up to 4.8 dB at a distance.
- **Foliage** (ISO 9613-2 Annex A, at 1 kHz): the metres of woods (broadleaf, conifer or mixed) on
  the straight path (sampled every 8 m on the land cover, the coarse grid's past the tiles in
  memory: [Reading the map far off](#reading-the-map-far-off)) cost nothing under 10 m, 1 dB for
  10–20 m, then 0.06 dB per metre, at most 12 dB.
- **Snow** (`snowLoss` in `acoustics.ts`): fresh snow is soft, porous ground, over which a pulse
  falls as r^−1.6 against r^−1.2 over summer ground (Albert, CRREL), so a snow cover adds
  cover · min(12, 8·log10 r) dB. The cover at the ears stands for the whole path but the share of it
  in a tunnel ([Tunnels](#tunnels)). A source aloft
  (thunder) takes neither the ground effect nor this.

### Buildings and terrain

`occlusion.ts` finds the worst edge between source and ears: building walls up to their eaves
(`z0 + h`; the outline's exact crossings) and the terrain sampled every 7 m (3 m in from each end,
the coarse grid's past the tiles in memory). The edge with the largest Maekawa path difference
δ = |ST| + |TR| − |SR| wins; `diffraction` turns it into a loss and a lowpass (the 250 Hz Maekawa
value, and a cutoff matching the tilt):

| δ | 0 | 0.05 m | 0.1 m | 0.25 m | 0.5 m | 1 m and more |
|---|---|---|---|---|---|---|
| Loss | 0 | 6.5 dB | 7.7 dB | 10.1 dB | 12.5 dB | 15 dB |
| Cutoff | 20 kHz | 1.8 kHz | 1.5 kHz | 1.4 kHz | 1.9 kHz | 2.8 kHz |

- Only the buildings on the tiles in memory count (`buildingsInMemory` in `src/sim/map/vectors.ts`),
  so a path to a bell 5 km off reads no tile that is not there. A path whose tiles are all in
  memory is exact; past them it meets only the coarse terrain. The largest δ wins, so the order the
  buildings come in does not matter.
- A building an endpoint stands in hides nothing from it: a bell at the top of its tower rings
  out over its own walls.
- Trees, water banks and the sim's collision walls are not edges (trees count as foliage).
- Paths are cached per source (`occluder.ts`): a new source is measured at once; a known one is
  re-measured at most every 150 ms, at most 12 a frame (oldest first), and only if someone asked
  for it since, and eases to each new measure over the 150 ms after it, its loss in dB and its
  cutoff in octaves. So a source passing behind a house or a hill fades into its shadow: a Panda at
  full revs driving behind a 10.7 m house 42 m off at 50 km/h fades 11.6 dB and back, at most
  1.5 dB and 0.11 octave a frame at 60 Hz. A train's wheels and brakes in the open keep
  a path of their own, from the point they are heard from as it runs along the train; each power pack
  keeps its car's, and the horn its own.
  A source too faint to hear even in the clear is never measured.
- A way is measured only as far as it can matter: the ground is walked every 16th sample first
  (`STRIDE`) and no further once an edge is over 1 m deep (`DEEPEST`), and the woods are counted up
  to 200 m (`THICKEST`), past which `diffraction` and `foliageLoss` take no more.

### Reading the map far off

Only the tiles round the player hold the exact map, so a read that can stray past them takes the
coarse 64 m grid there (`src/audio/ground.ts`, over `src/sim/map/coarse.ts`), or goes without what
only the tiles hold (buildings, rivers), and never reads a tile that is not in memory.

- **Exact or coarse**: `exactAt(x, y)` holds when every tile the 4 m terrain cell at (x, y) touches
  is in memory: it checks the four corners of the cell grown by 1 m (`isResidentAt`), since the
  cell's east and north nodes can lie in the next tile and the lookups' arithmetic can round across
  a seam. `terrainAt`, `landAt` and `groundAt` read `heightAt`, `coverAt` and `groundZ` where it
  holds, else `coarseHeightAt` and `coarseCoverAt`.
- **What goes through it**: occlusion's terrain samples every 7 m, the mean path height at both ends
  (ISO 9613-2), `forestAlong`'s 8 m samples, the director's `groundAt` (re-exported by
  `director/frame.ts`: the ground under a lightning strike, under a ringing level crossing's bell and
  under the vehicles' sounds; people and animals stand on their `Footing`), a whistle's height off
  every line (`src/audio/index.ts`) and a fountain's (`waterNear`).
- **What only the tiles in memory give**: occlusion's buildings (`buildingsInMemory`: past the
  tiles in memory a path meets only the coarse terrain), the buildings `dogsNear` finds its dogs at
  (the same reader, sorted by index into the whole map's order) and the rivers and streams
  `waterNear` hears (`reachesIn`: none while a tile under its 32 m cells is missing), and the
  road tunnels a sound goes through (`buriedAt` in `places/bores.ts`: off the
  tiles in memory a source is in no bore, so a bell or a strike km off is taken for one outdoors, and
  with only the tiles within 1.5 km of the SR445's tunnel in memory and no tile source, the 09:00
  bells and a strike 3 km off play from inside it). Round the player all of them are in memory, so
  there the answers are the exact map's.
- **What stays exact**: the reads within 600 m of the player (`STEP_REACH`, whose tiles are always
  in memory) read the map directly: `echoesAt` (up to 400 m), `streetAt` (15 m) and `wallAt` (3 m),
  whose buildings come through the tiled `buildingsIn` (`src/sim/map/vectors.ts`, the tiles of the
  64 m cells round the box, in the whole map's order), and `birdSpot` (up to 70 m).
- **Vehicles**: the audio schedule projects no vehicle whose pose fails `exactAt`. Such a vehicle
  stands frozen more than 600 m from the player along an axis (1 km or more once the stream has
  caught up), where a fire (82 dB at 1 m) arrives at 26 dB at most, under the 28 dB night floor.
- **Unchanged where the tiles are in**: against the map before the tiles, all 225 farm dogs and 209
  owls, `ambienceAt` on a 13.7 × 17.3 m grid over the bounds ± 50 m, `pathDifference` and
  `forestAlong` on 300 random paths across the map and `wallAt` at 200 random points match. Against
  the vectors in the global file, with every tile in memory, these gave the same answers bit for
  bit: `waterNear` at 4,813 spots (15,979 bodies), `wallAt` at 69,276 contact points (9,096 of them
  beside barriers), `streetAt` at 34,603 points, `dogsNear` at 400 spots and over the whole map's
  225 dogs, and `pathDifference` on 6,000 paths. With only the tiles within 1.2 km of Monzone
  station in memory and no tile source, 3,180 water spots, 4,148 dog searches and 1,316 paths
  within them matched, and 1,684 longer paths stayed finite without reading a missing tile.

### Tunnels

A sound in a tunnel is heard along the bore or out of its mouths, never through the hill
(`director/ways.ts`, over the bores `places/bores.ts` finds). Of the ways there are to the ears, it
takes the one losing least:

- **straight**, when both ends are in the open, over what stands between;
- **along the bore**, when both are in the same one, round its bends too: nothing in the way and no
  snow;
- **out of a mouth**, when one end is in a bore and the other is not;
- **through a tunnel**, when both are in the open and one of its mouths lies within 300 m of the
  ears (`TUNNELS_REACH`): a car that has driven out of the far end is still heard back through it.

The laws are the same for road and rail:

- **The length** is what the sound travels, along the bore and then on from the mouth: it spreads
  over all of it, waits its travel time and crosses its air. A metre of bore takes 0.05 dB more
  (`BORE_DB`, TUNED).
- **The turn at the mouth** takes 0.115 dB for each degree off the bore's axis, 10 dB at 90° and
  past it (`TURN_DB`): ray tracing's figure for a tunnel with bare walls (Probst 2008, DataKustik).
  A source at the mouth goes every way alike and one deeper in by 1 − e^(−x/10 m) of that, as in
  Sakamoto's 1/40 scale model (2018); the ears' way out counts the same.
- **Outdoors**, from the mouth on, what stands in the way is measured from the mouth, at the
  source's height over the floor (the ears' where the ears are in the bore), and snow counts for the
  outdoor share of the way.
- **Its place** is the mouth, up to 10 m on toward the source (`PAST`), so the pan and the Doppler
  shift run on as well.

At the mouth itself every way is the same, so a level runs on as the ears or the source pass it. At
the SR445's tunnel by Groppoli, a horn 20 m in plays at 4.0 dB of gain half a metre before the mouth
and 4.8 half a metre in; while only ears in the bore heard along it, it went from −14.9 to 5.8. Off
the axis it falls away: heard from 10 m before the mouth and 15 m to the side, a horn 20 m in is
4 dB under the same horn heard from 20 m straight before it.

The obstacles of the ways before and after a mouth are kept under keys of their own, measured at
different times ([Buildings and terrain](#buildings-and-terrain)): a pack going in at 80 km/h is
still easing toward what stood in its way 3 m back, when the way out of the mouth is measured new.
So a source heard in the frame before runs on from what it was heard to lose there, and eases to
what its way takes now over the same 150 ms (`director/passing.ts`), going in or coming out, and so
when the ears pass. Nothing is measured for it, and a source not heard in the frame before is heard
as it is at once.

A road tunnel's bore is its roads in line, joined where their ends meet (OSM splits a tunnel where
its name or limit changes). A sound is in it when `boreAt` says so 1 m under it, so a horn's 0.5 m
and a mouth's 1.6 m over the floor count. A horn 10 and 30 m off along the SR445's bore plays within
3 dB of the same horn as far off in an open meadow, its ground effect worked out over the floor.

A train's power packs and horn lie in a tunnel or not by their own place on the line. Its wheels are
one voice summed from parts (`rollingOf`): the train's length in the open as a line, heard from its
nearest point at the rail's height there, and each car's length in a tunnel as a point of that
length's sound power (Lw′ + 10·log10 of it, 11 dB under at 1 m); a car across a portal is cut there.
Each part takes its own way, and their energy adds up, heard from the loudest's place; the brakes
and the air they vent share theirs by length. Round every portal of the Lucca–Aulla (720 places of
the ears and the train), a pack, the wheels or the horn, each level settled, steps 2.2 dB at most as
its car passes; before, a pack stepped up to 27.7 dB, the wheels 26.3, and a horn whose nose was out
while its car's middle was in was not heard at all. Of a train riding past at 80 km/h, heard frame
by frame from six places round each portal, a pack steps 2.2 dB a frame at most (12.1 before) and
the wheels 4.1 (6.0), the most where they fade into the beds: the first and last half metre of a
train out of a portal doubles its length in the open in a frame, 3 dB. Heard from 15 m before a
portal of the 3.2 km tunnel, a train at full power fades out about 220 m in by day and 480 m in on a
still night. The player's own train is heard from its cab ([Inside a
vehicle](hearing.md#inside-a-vehicle)), in a tunnel too.

A listener in a tunnel, in a road tunnel's bore or in their train in one, hears the bore's reverb
round them and none of the weather outside once deep in it ([Tunnel
reverb](hearing.md#tunnel-reverb), [Tunnels and decks](day-night-weather.md#tunnels-and-decks)).

A bore that a line's run-out carries on past its terminal ([The
service](../gameplay/trains.md#the-service)) pairs its mouth in play with its end along the run-out: where
the run-out comes out of the hill, as the Genova–Pisa's and the Pontremolese's do 161–337 m past
the west edge's terminals (issue #20), or the run-out's far end, where the track trains ride stops
inside the hill: the Galleria del Lupacino runs 1,324.6 m from its west
mouth at (5392, 3627) to Pieve San Lorenzo's terminal at (6700, 3423), then 2,298.6 m on in the
bore along the run-out trains enter by, to (8970, 3058), 842 m south of the play area's nearest
edge (y 3900). A train near that far end is heard from it, though not at that edge; in the bore in
play it is heard from the west mouth alone, so it is silent next to the terminal.

### Doppler

Vehicle voices shift with the motion of both ends: f′/f = (c − v_L·u)/(c − v_S·u), u the unit
vector from source to listener, c = 340.4 m/s (15 °C), the ratio clamped to 0.7–1.4 and no shift
within 1 m. A car at 12 m/s coming straight at the player sounds 62 cents sharp; at 42 m/s,
+228 cents approaching and −201 receding. Water, the beds and one-shots do not shift.

### Propagation delay

One-shots farther than 40 m start r/c later: 0.29 s from 100 m, 0.88 s from 300 m. Nearer, the lag
(under about 120 ms) goes unnoticed, so they play at once (ITU-R BT.1359). Continuous voices are
never delayed. Thunder waits in the director instead, seconds to tens of seconds, and is placed
only when its sound arrives, wherever the listener has moved meanwhile ([Thunder](weather-voices.md#thunder)).
