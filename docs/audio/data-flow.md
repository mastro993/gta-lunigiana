# Data flow and state

## Data flow

```
VehiclePhysics, Contacts,
TrainPhysics, TrainContacts Impact─┐
VehiclePhysics ─────────────Skid───┤
TrafficAI ──────────────────Honk───┤
TrafficAI ───────────────AirBrake──┤
Melee ──────────────────MeleeSound─┤
Perceive, Animals, Startle ──Cry───┤
AdvanceWeather ────────Lightning───┤
Explode ───────────────Explosion───┤
TrainAI ─────────────────Whistle───┤
Shoot ──────────────────────Shot───┤
components, Time, GameClock,       │
LevelCrossings, Weather, Rivers,   │
Input (horn, lowHorn) ─────────────┴─► audio schedule (Lunigiana/Hear) ──Heard──► director
                                                                                     │
                                 hold / play / stop / flush, each with a Placement   │
                                                                                     ▼
          speakers ◄── mixer (reverb, limiter) ◄── emitters ◄── synths ◄── Speaker (Web Audio)
```

### Simulation events

1. **Simulation events** (`src/sim/schema.ts`). Ten events carry moments the audio reads (one more
   it does not: `DoorsOpen`, which only the sim reads, for the passengers stepping off a train,
   [gameplay.md](../gameplay/trains-passengers.md#getting-off)); only `Impact`, `Honk` and
   `Whistle` of the ten leave a trace in the world's state: the
   damage an impact does (`CrashDamage`, [gameplay.md](../gameplay/damage.md#damage)), and the moods
   both set in the people and animals around (`Perceive`, `Startle`, `Animals`,
   [gameplay.md](../gameplay/people.md#reactions)):
   - `Impact` (`hit`, `x`, `y`, `speed`, `mass`, `car`, `other?`, `face?`, `fatal?`, `broke?`): a vehicle
     hit something this step, with the mass behind it in tonnes (the vehicle's, or the reduced
     mass of two).
     `VehiclePhysics` emits `ground` when a car lands hard or its body strikes the ground rolling
     over, naming the `face` that struck: `under` (the suspension bottoming out over a hump or on a
     landing: routinely 1.5–4 m/s on rough roads, a few steps a landing), `roof`, `side`, `front` or
     `rear`. It emits `wall` for every drive-wall hit that costs over 0.05 m/s, with the
     car's velocity into the wall at contact (a car wedged so that no move fits emits its whole
     speed). The speed lost in the step would be less by what the step travelled before contact,
     the rest lost the next step, so one hit would read as two softer ones: a 15 m/s hit as 7 and
     4 m/s. The contact point is where the car's collision capsule (circles of radius W/2 along
     ±(L/2 − W/2)) reaches furthest in the direction of the lost velocity u (the velocity, when
     wedged): the end circle that leads, W/2 along u from its centre. So an oblique hit lands on the
     front corner, on the wall itself, and a square-on side hit in the middle of the side. The
     speed is never more than the car was going (a push-out of the body is not part of the hit).
     A `wall` hit that broke a fence or a hedge says so (`broke`: which, and the speed it cost the
     car); its `speed` is the car's into it.
     `Contacts` emits `car` when two vehicles close on each other: the closing speed, the reduced
     mass 1/(1/m₁ + 1/m₂), at the contact point (`car` and `other` follow query order, not who
     struck whom). It emits `person` or `animal` for each person or light animal it knocks down or
     kills (`fatal`): the car's speed before a pin stops it, the car's mass, at the body; `animal`
     for a cow it closes on faster than 3 m/s, at the closing speed; and `wall` when a person or a
     light animal pinned against a wall stops a car faster than 3 m/s, as fast as it was going into
     them, at the wall behind them. Trains strike too ([gameplay.md](../gameplay/trains.md)):
     `TrainContacts` emits `train` when a vehicle and a train meet faster than 3 m/s (`car` the
     vehicle, `other` the train, `fatal` when it wrecks the vehicle), and `person` or `animal` with
     the train as `car`; `TrainPhysics` emits `train` when two trains meet (`car` the striking one,
     `other` the struck one, the reduced mass) and `wall` when the player's train strikes its
     buffer stop (the train as `car`, 108 t).
   - `Skid` (`car`, `wheel`, `x`, `y`, `z`, `slip`, `amount`, `surface`, `snow`, `step`): a tyre
     slid this step, sideways past its grip, spinning or locked: `slip` its sliding speed in m/s,
     `amount` 0…1 how far past its grip (0.25 an ABS stop at the limit, 1 sliding, locked or
     spinning), on `surface`, `snow` 0…1 how snow-covered the ground is there. The audio ignores
     `snow`; the render lays tyre marks and smoke from it too (slush ruts and white spray on snow).
   - `Honk` (`car`, `model`, `x`, `y`): `TrafficAI` emits it once per stuck episode, when a driver
     has been held up for `HONK_STEPS` (1.5 s; see [Honking](../gameplay/traffic-stuck.md#honking)).
   - `AirBrake` (`car`, `x`, `y`): `TrafficAI` emits it when a bus comes to stand at a bus stop and
     its brakes vent their air ([gameplay.md](../gameplay/traffic.md)).
   - `MeleeSound` (`kind`, `heavy`, `x`, `y`, `z`): `Melee` (`src/sim/systems/melee.ts`) emits it on
     the contact frame of each committed punch: `kind` `swing`, `hit` or `block`, `heavy` for a
     heavy punch, at torso height (`z` m a.s.l.; [gameplay.md](../gameplay/people.md)).
   - `Cry` (`who`, `x`, `y`, `feeling`): a person or an animal cried out this step, in `fright`,
     `shock`, `anger` or `surprise`. `Perceive` emits it when a pedestrian's mood changes into a
     reaction ([gameplay.md](../gameplay/people.md#reactions)), `Animals` and `Startle` when an animal takes
     fright or a dog barks ([gameplay.md](../gameplay/animals.md)).
   - `Lightning` (`x`, `y`, `bolt`, `power`, `seed`, `step`): `AdvanceWeather` emits it for each
     flash of a thunderstorm ([weather.md](../weather.md)): a ground strike at (x, y) when `bolt`,
     else a flash in the cloud above it (which may lie off the map), `power` 0…1, and `seed`, the
     integer that draws both the bolt the render shows and the channel the thunder is rendered
     from.
   - `Explosion` (`car`, `model`, `x`, `y`, `z`): `Explode` emits it once when a burning wreck blows
     up, 5–10 s after it caught fire, at its centre of mass (`z` m a.s.l.); the wreck is left a
     charred shell (`Damage.exploded`) that burns no more.
   - `Whistle` (`train`, `x`, `y`, `urgent`): `TrainAI` emits it when an AI train sounds its horn at
     its nose: once, 30 m before it enters a tunnel 200 m long or more, or, `urgent`, while it is
     held by something on the track: on taking the hold and every 2 s after, however often it is
     held again, so no two alarms (1.6 s each) overlap ([gameplay.md](../gameplay/trains.md)).
   - `Shot` (`gun`, `shooter`, `x`, `y`, `z`, `rays`, `step`): `Shoot` emits it for each pull of the
     trigger that fired, from the muzzle, in a game with guns only ([What a shot
     hits](../gameplay/guns.md#what-a-shot-hits)). The audio ignores `rays` and `step`.
   - The `horn` (H) and `lowHorn` (N) bindings are read only by the audio schedule.

   Events are not saved: snapshots hold components and resources only. `CrashDamage`, `Perceive` and
   `Startle` read each `Impact`, and `Perceive` and `Animals` each `Honk` and `Whistle`, in the step
   it is emitted, so neither determinism nor saves lose one (both tests run with the events emitted,
   a crash included).

### The audio schedule

2. **The audio schedule** (`src/audio/index.ts`): one system, `Lunigiana/Hear`, ticked once per
   animation frame. It reads the world and builds one `Heard` (`src/audio/types.ts`, its trains
   and crossings in `src/audio/rail-types.ts`):
   - `listener`: the player's pose and velocity, their footing (`z`, m a.s.l.: their
     `Footing`, so under a bridge the road, not the deck), the vehicle they sit
     in, and the view's yaw as the host last drew it (the `DrawnView` service, which `main.ts`
     provides: the camera's swing through the quarter turns and after the car), which the stereo
     image turns with;
   - `vehicles`: every vehicle that runs (AI traffic, or the player's car, unless a wreck: destroyed or its engine drowned), moves
     (faster than 0.01 m/s, spinning, or its body rising, falling, pitching or rolling faster than
     0.01 m/s or rad/s, so a car rolling over on the spot is heard) or burns (destroyed, its
     `Damage` at 1, and not yet blown up: `burning` in `src/sim/damage.ts`), however still it lies.
     Parked cars nobody touches are left out; so are a charred shell once it lies still, as it burns
     no more, and a vehicle off the tiles in memory ([Reading the map far
     off](propagation.md#reading-the-map-far-off)). Each carries the elevation of its centre of mass
     (`Chassis.z`), its `Damage` amount (0 as new … 1 destroyed), whether it burns, the engine's
     revs, load and misfire as the sim's drivetrain turns them (`engineRevs` from the `Chassis` gear
     and shift, the forward speed, the `CarInput` throttle, the `Time` step and the engine's wear:
     what is heard is what pushes the car; the load is the pedal's share, the misfire the 0.25 s
     windows in which a badly damaged engine gives no drive, and a dead engine, destroyed or
     drowned, has no revs at all), whether its wheels are down (not overturned, as `chassis.ts` has it, and its centre of
     mass less than 0.3 m above where it sits at rest over the ground under it), whether its body is
     down (`hullDown`: a corner of its box at or under the ground, as the physics's hull contacts
     take it: on its roof, side or belly, never on the bump stops alone), and its skid: of the
     `Skid` events since the last frame, the most any wheel went past its grip, the fastest any
     slid, and the surface under the one furthest past;
   - `people`: everyone on foot (pedestrians, and the player when not driving), living or dead:
     their footing (`z`: their `Footing`, which every person has from their spawn, as the render
     stands them),
     age group and sex (the voice), the mood and the point (fx, fy) it is about (the player walks,
     about their own position), knocked down, dead, and `with`, the person they walk with: a
     follower's leader, and for a leader its first follower who is a person (a dog on a lead is no
     partner);
   - `animals`: every animal: species, position, its footing (`z`, its `Footing` as
     for people), velocity, size, its `Roam` mood, knocked down, dead;
   - `trains` (`src/audio/rail.ts`): every train, running or standing (its engines idle): its line,
     its active cab's nose `s`, its speed toward +s and the way that cab faces, its cars from that
     cab back (`carsOf` at its `s`: each car's middle on the track with the rail head's z, its
     heading, length, its middle's s and whether it stands in a tunnel), its power packs' revs and
     load (`trainRevs`: through the hydrodynamic transmission the engine idles with the power off
     and runs up to its rated 1800 rpm at full power, the load the power's share), its brakes
     (0…1 of the emergency rate), the rail head at the active cab's driver's place (`cabOf`) and
     whether the player drives it;
   - `crossings`: every road's level crossing (`CROSSINGS`; a foot crossing has no bell), how far
     its nearest arm's post is from its centre (`posts`), and whether its bell rings now
     (`crossingAt` at the `Time` step: from the warning until the arms are down);
   - `fires` (`src/audio/wildfires.ts`): the burning cells of the wildfires, gathered by the 16 m patch they
     burn on, each patch its middle, the ground there and how many of its cells burn;
   - `happenings`: the `MeleeSound`, `Impact`, `Honk`, `AirBrake`, `Cry`, `Lightning`, `Explosion`,
     `Whistle` and `Shot` events since its last run, in that order (`Skid` is folded into
     `vehicles`). A punch carries its `contact` (the event's `kind`), `heavy` and the point (`x`,
     `y`, `z`); a vent its bus and where it stands (`car`, `x`, `y`). A flash carries `x`, `y`,
     `bolt`, `power` and `seed`; an explosion its wreck and the point it blew up at (`car`, `x`,
     `y`, `z`); a whistle its train, where it sounded and the rail head under the train's cab car
     (`z`: on its own level, whatever the ground's there), and `urgent`; a shot its gun, its shooter and its
     muzzle. Each impact carries the `body` of the vehicle `car` (and `otherBody` of `other`, for a
     `car` hit): its model, and the zone of its L × W box the contact point lies on, by the face it
     is nearest in proportion (front when along/L exceeds |across|/W, rear when −along/L does, else
     the side: a Panda's wall hit is front to about 54° off square, a T-bone on its front door a
     side). A ground hit's zone is its face's: `under` under, the roof and a side the side (no
     bumper and no airbag, the glass goes), the nose the front, the tail the rear. They come from
     every vehicle, parked ones too (a struck parked car is not in `vehicles`); an impact whose
     vehicle has despawned since is dropped. A hit with a train in it is rewritten as bodies the
     director knows (`railImpact`): a vehicle and a train meeting is the vehicle's own `wall` hit,
     its `material` the train's steel (`sheet`, until a train's own is judged by ear) and the train
     its `other`, so the player driving the train hears it as their own hit; a train's own hits (two
     trains meeting, a hit for each; its buffer stop) are `wall` hits of a heavy steel body (the
     truck's, on the train's front or rear by the nearer end) on steel; a person or an animal it
     strikes is a hit with no `body` (the director never reads one there);
   - `horn` and `lowHorn`: whether the horn key and the train horn's low tone key are held;
   - `sky` (`skyAt` from the `GameClock`): the game time in Unix UTC seconds, the Rome calendar day
     (days since 1 January 1970 there), the hour and minute there, and the sun's elevation over the
     map in degrees;
   - `weather`: a copy of the `Weather` resource, which the director turns into the weather at the
     ears;
   - `discharge`: what the rivers carry, m³/s per km² of catchment (`specificDischarge` of the
     `Rivers` resource), which the water's loudness follows
     ([A spate's loudness](propagation.md#a-spates-loudness)).

   It hands that to the `Audio` service and writes nothing (`src/render/__tests__/index.test.ts` checks it).
   It does no acoustics. Once a system has run, it receives every event of the update steps
   between two frames; `main.ts` ticks the schedule once right after `setup`, so the first steps'
   events are not lost.

### The director

3. **The director** (`src/audio/director`, assembled by `makeDirector` in
   `src/audio/director/index.ts`) is the `Audio` service: plain TypeScript, tested in Node. Each
   frame it:
   - places the ears on foot 1.6 m above the player's footing (`listener.z`: a
     bridge deck, not the river under it; under the deck, the road), in a car 1.6 m above its
     wheels' ground (`wheelsAt`, so they fly with it), or in a train's cab 1.6 m above
     its floor, 1.2 m over the rail head at the driver's place (on a rail deck 20 m over a valley
     too, `seatOf`), and notes the cabin around them;
   - works out the weather at the ears with the sim's own `conditionsAt` (at the ground under
     them): the air's temperature, which sets how the air absorbs on every way to the ears
     ([Air absorption](propagation.md#air-absorption)), the rain and snow falling (mm/h), the
     ground's wetness and snow cover, the fog
     ([Day, night and weather](day-night-weather.md));
   - asks the world part for the masking floor, how enclosed the street or the tunnel is and how
     far into a bore the ears are (`world.ts`, [Tunnels and decks](day-night-weather.md#tunnels-and-decks)),
     and every 1 s or 10 m looks up the rock faces that echo;
   - lets its vehicle (`vehicles.ts`, with what a crash leaves sounding, `stricken.ts`), train and
     crossing (`rail.ts`), people (`people.ts`: steps, cries, punches and the player's insults),
     combat (`combat.ts`: the words of a fight), talk (`talk.ts`: conversations), animal
     (`animals.ts`), world (`world.ts`), thunder (`thunder.ts`) and gun (`gunfire.ts`) parts place
     their sounds through the acoustic chain (`hearing.ts`), by the way each takes to the ears
     (`ways.ts`, [Tunnels](propagation.md#tunnels)). Combat and insult lines share one speaking turn
     (`captioned-speech.ts`, [Conversations and cries](weather-voices.md#conversations-and-cries));
   - plays one-shots at once (with their echoes, `one-shot.ts`; the direct sound of a gunshot at
     most 4 dB over gain 1, of a crash 8, of an explosion 10, of a thunder or a train's honk 2,
     `MOST_DB`), and keeps the
     loudest offered continuous voices of each kind up to its cap (`frame.ts`), the own horn,
     the siren, a train cab's horn and a curve's squeal at most 2 dB over gain 1, the squeal's
     own fade counted (`MOST_DB` too);
   - re-measures a few stale obstacle paths (`occluder.ts`), tells the speaker which reverb rings
     (`bore`: the street's, the bore's or a mix) and flushes it.

   Time is the speaker's clock. Before the AudioContext exists it reads 0 and the frame is not
   `live`: the director still tracks who sits where, but measures and plays nothing, thunders no
   flash and rings no bell. A frame longer than 0.25 s counts as a stall, not as time passing.

### The speaker's requests

4. **The speaker** (`src/audio/speaker.ts`) plays the requests with Web Audio. `hold(key, sound,
   at)` keeps one live voice per key, built from the `Voices` table on the first frame it is held
   and updated every frame after; at `flush` every voice not held since the last flush fades out
   and is freed. `play(sound, at, delay)` schedules a one-shot from the `Shots` table; talk,
   animal calls and explosions first wait for their samples from the
   [sound worker](host.md#the-sound-worker). `render(sound, soon)` renders a thunder ahead of its play, in
   that worker or, when it plays `soon`, on the main thread. At most 32 one-shots play (or wait to)
   at once: a new one replaces the quietest if it is louder, else it is dropped. `stop(sound)` fades
   out every play of that params object, its echoes included, with a 0.25 s time constant
   (`STOP_FADE`: a tail under a louder sound ebbs away, 35 dB a second); the director stops a thunder
   so. A synth that throws is logged once and that kind is muted for the session; the game loop never
   sees the error.

### Emitters and the mixer

5. **Emitters and the mixer.** Each voice or one-shot plays through its own emitter
   (`emitter.ts`): a lowpass (Butterworth, at the placement's cutoff), the placement gain, a
   stereo pan, and a send to the shared reverb. A started `ConstantSourceNode` carries the Doppler
   shift in cents into the synth's detunes. Gain, pan, send and pitch glide with a 50 ms time
   constant, the cutoff with 100 ms. The mixer (`mixer.ts`) sums the dry signals and the reverb
   return (a street's and a tunnel bore's convolver, crossfaded at equal power at their inputs by
   `bore` with a 50 ms time constant, [Tunnel reverb](hearing.md#tunnel-reverb)) into a master
   gain (0.8), then a limiter (threshold −6 dBFS, knee 6 dB, ratio 12, attack 1 ms, release
   250 ms, its built-in makeup gain of 2.14 dB trimmed off), an analyser for the
   level meter, and the output. The 1 ms attack holds the near sounds that still go past gain 1 (a
   honk close by, a clunk, a door): before their cap, crashes got through a 3 ms attack to
   +0.1…+2.4 dBFS (see [Calibration and mix](calibration.md)).

## Where state lives

### Nothing is saved

The events are transient, and the audio host never writes the world.

### The director's memory

**The director's memory**, all of it per entity and pruned:
- vehicles: the listener's car or train and the running vehicles of the last frame (to hear
  getting in, getting out and the starter), the horn key's last state (the siren toggles on a press), engines
  still cranking, sirens on (off once the car is wrecked), each car's last crash or clunk (to
  merge one hit's steps), the cars scraping, with what they scrape along (and a new wall met but
  not yet switched to), and each car's last skid, held 0.05 s (a frame with no sim step in it, as
  on a 120 Hz display, reports none, and the squeal would flutter). Each entry ends when its time
  is over or its vehicle stops running. Each crashed vehicle's wear, the hardest crush each of its
  zones took, is kept for the 256 most recently crashed;
- people: per person on foot, the last position, the step phase, the last voice cue and the
  person last heard walking with them (so a death, when the sim takes the party's `Follows`
  away, still finds their own), and the lines waiting for their frame. A person not heard in a
  frame (despawned, or the player now in a car) is dropped;
- conversations: per pair talking, who speaks first and whose turn it is, when the next line
  may start, the lines said, a party's burst and whether the last line asked; dropped once the
  pair no longer talks;
- animals: each animal's last call, and the calls waiting for their frame;
- trains: each train's brakes last frame (to hear them release), dropped once the train is no
  longer heard. Each train's rolling voice keeps, per axle, the s up to which its clacks are
  scheduled (in the voice, `synth/rail.ts`), so each switch clacks once per pass;
- the valley: the water, farm dogs and owls near the ears (looked up again every 0.25 s or 2 m),
  the eased street, the loudest water heard last frame, each owl's last call, the last bell ring
  (the game's day and hour) and its strokes to come;
- the thunders: each flash on its way (where it struck, the ground under it, the speaker time of
  the flash, its level, and its timing once asked to render) until its sound arrives, and those
  still rolling, until they end;
- the occluder: the obstacles of each source's path, forgotten 2 s after nobody asks for them;
- what each source was heard to lose in the last frame, for one that passes a tunnel's mouth to run
  on from (`passing.ts`);
- the echoes around the ears, looked up again every 1 s or 10 m.

### The speaker

The live voices by key, the one-shots playing or waiting for their samples, the sound worker, and
the kinds muted after a failure. The gunshot's takes, decoded when the speaker starts
([Gunshots](host.md#gunshots)). The crash, explosion, thunder, speech and animal-call shots keep
each render per params object (a `WeakMap`), so an echo replays its sound.

### Static data

**Static data** never changes once built. The bells come with the map (`MAP.derived.bells`): the
build finds them over the whole map's buildings (`src/tools/bells.ts`), since they ring all over
it and a tile holds only the buildings round it. Each line's switches are found on the first train
heard (`places/track.ts`); the crossing bell's loop is rendered once per context on its first
ring (1.287 s of samples, 1.9 ms at 48 kHz in Node); a tile's water reaches on the first water
query that reads the tile, kept while it is in memory and dropped with it ([Point and line
sources](propagation.md#point-and-line-sources)). The 32 m ambience blocks (counted, as the owls' squares are,
from the region's anchor, `anchorOf`, so a part that grows the box moves none of them), the farm
dogs (per building) and the owls (per 500 m square, on the same squares and in the same order and
draws as over the whole map) are each worked out where first asked for, round the ears, once the
tiles they read are in memory, and then kept: at most 4096 ambience blocks (about a 2 km
square), the oldest dropped first. Until a block's tiles are in memory it reads as the coarse
cover's kind at its centre for that ask, and is not kept. In an unlisted tile (an L's notch,
[map.md](../map/files.md)) a block reads the cover the nearest listed cells extend into it, and
an owl's tries there are skipped, so no owl calls from woods the notch only borrows. The
road-surface index is built on the first footstep or tyre, unless the physics built it first.
The land cover is read from the tiles (`coverAt` in `src/sim/map/cover.ts`), and `surfaceAt` is
the sim's (`surface.ts`), shared with the tyres' grip.
Measured in Node (the director's rig at the spawn, every tile in memory, three fresh processes; in
brackets the same with the vectors still in the global file, when the first water query gridded
every reach of the map): the first `hear` 18.9–19.5 ms (28.8–29.2); the first `waterNear`
13.0–13.8 ms (25.5–27.2), the reaches of the 2 tiles under its cells built in it; the dogs within
200 m 1.2–2.0 ms (0.52–0.53 through the 64 m building grid, where `dogsNear` scans every building
of the tiles under its box); the owls within 600 m 0.13–0.15 ms and `ambienceAt` 0.16–0.17 ms
(the same); `streetAt` 0.27–0.34 ms (0.22–0.29) and `echoesAt` 0.37–0.42 ms (0.39–0.48); all 209
owls of the map 0.49–0.52 ms and all 225 farm dogs the map held then (230 since #11's 2009
sheets, and 216 owls and 226 dogs since #14's woods) 3.6–3.7 ms (1.9–2.2). Since #17's Fivizzano
the map held 711 owls and 618 dogs: 2.3–2.8 ms and 9.0–10.4 ms, each the first call in a fresh
process with every tile in memory (no director; 20 processes on 2026-11-04 under a load average
of 5–7); since #15's olive groves and vineyards, a dog's yard too, it held 710 owls and 625 dogs
(not timed again), and since #18's Fosdinovo it held 932 owls and 953 dogs: 2.4–2.8 ms and
11.5–13.0 ms, timed the same way (20 processes on 2026-11-07 under a load average of 3–4, but
for 4 of the owls' calls at 7.1–7.4 ms and one of the dogs' at 18.7 ms); since #19's Aulla it
held 1,399 owls and 1,494 dogs (not timed then), and since #20's Sarzana it holds 1,701 owls and
4,116 dogs: 3.5–4.1 ms and 28.0–45.5 ms, timed the same way (20 processes on 2026-11-22 under a
load average of 3–4, but for 2 of the owls' calls at 12.3 and 12.9 ms).

### Randomness

**Randomness** in the director (birds, owls, farm dogs, animal calls, what people say) and the
synths (variants, jitter, a fire's crackle, a texture's segments, a backfire) is `Math.random`:
`?seed=N` replays the world, not the birds. The owls draw after the farm dogs and only at night,
so a day's draws come in the order they always did. A worn engine's misfires are the sim's
(`misfires` in `src/sim/damage.ts`, drawn per vehicle from its entity id), so they replay with the
world. The director draws each gunshot's take, pitch and level (`makeGunshots`, never the same take
twice running). The crash, explosion, speech and animal-call renderers take their random source as a
parameter (the game passes `Math.random`), so their tests seed it and every render is
reproducible; a thunder's channel is drawn from its flash's `seed`, so one flash always thunders
alike.
