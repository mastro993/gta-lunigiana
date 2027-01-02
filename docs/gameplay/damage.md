# Damage, explosions, deaths and score

## Damage

Crashes, and a wildfire's flames ([What the flames hurt](wildfire.md#what-the-flames-hurt)), wear
vehicles out, every vehicle alike: the player's, parked and traffic. `CrashDamage`
(`systems/damage.ts`, the rules in `src/sim/damage.ts`) keeps each vehicle's `Damage`: the share of
its durability its crashes have used up, from 0 (as new) to 1 (destroyed). Nothing repairs it.

### What a crash costs and what it shows

- **What a crash costs.** Each `Impact` is a hit at the struck vehicle's barrier-equivalent speed:
  the speed into a wall that would shake it as hard. A wall counts at the impact's speed, a fence or a
  hedge that breaks at the speed it cost the car ([Breaking a fence or a hedge](driving.md#breaking-a-fence-or-a-hedge)); two
  vehicles split their closing speed by mass, each taking the other's share, so a Panda driven
  into the laden truck takes 96% of it and the truck 4%. A landing on the wheels (`under`) counts
  less the 2 m/s the bump stops take, and a side or the roof striking the ground counts at least
  half the body's speed over it, so a car rolling over at speed takes a beating at each turn.
  Knocking a person down costs nothing. An animal struck counts as a vehicle of its mass would,
  so a cow dents the car and a cat does not: by the rule, a Panda into a 600 kg cow takes 0.01 at
  50 km/h and 0.07 at 90 km/h (more than a scuff from 29 km/h), a 120 kg pig only scuffs it below
  102 km/h, and a dog or a cat only ever scuffs it. A person or a light animal pinned against a
  wall does not cushion the car: it is a wall hit as hard as the car was going into it. A hit up
  to 3 m/s (`SCUFF`) only scuffs. Past that a crash at `v` costs ((v − 3) / (d − 3))^1.5, where the
  durability `d` is the barrier speed of the one crash that destroys the model outright
  (`DURABILITY`): growing faster than the speed but slower than the crash's energy, so one
  ordinary fast crash rarely skips a stage. A crash makes more than one contact with what it
  strikes (the body still pressing into the wall the next step, a rebound), so hits within 0.2 s
  of the crash's first on the same vehicle or animal, or on any wall or the ground (an `Impact`
  does not say which wall), cost only what a harder one adds: a crash costs what its hardest hit
  does.
- **A train** counts as a wall at the full closing speed (it is about 100 times a Panda's mass),
  the train being what was struck. A train that strikes a vehicle faster than 14 m/s, or drags one
  a wall holds, wrecks it outright ([Trains](trains-around.md#what-a-train-strikes)).
- **Stages.** What the player sees and hears, by damage (`STAGE_FROM`): under 0.4 no smoke shows and
  the engine loses no drive, though it already sounds duller, and rough from 0.2
  ([audio.md](../audio/vehicles.md#engines)); from 0.4 (medium) the engine smokes white, from 0.7 (severe)
  black, and at 1 (destroyed) it burns under black smoke
  ([architecture.md](../architecture/render-schedule.md), [audio.md](../audio.md)).
- **The engine.** From the medium stage the engine gives less torque, falling in a straight line
  to 60% just short of destroyed, and from the severe stage it misfires: a share of 0.25 s
  windows, none at 0.7 and 20% at the brink, gives no drive at all, so the car coughs and lurches
  under the pedal. The drivetrain reports both (`engineRevs`), so the engine heard misfires when
  the one that drives does. The misfires are drawn per vehicle and window from its entity id, so
  a replay misfires alike.
- **Destroyed.** The engine is dead, and with it the horn and the siren: no drive and no engine
  braking, though the steering and the brakes still work and the wreck rolls. It burns until it
  blows up ([Explosions](#explosions)), and the handling's self-righting leaves it where it lies.
  Nobody can get in (`vehicleInReach`, so the HUD offers nothing); a player inside can still get
  out. A traffic car is abandoned the step it is destroyed: its driver gets out at the first free
  door and flees for 4 s, as from a carjacking (a wreck more than 250 m from the player has no driver
  to flee), and it stops being traffic, its handbrake on.
  `Populate` removes a wreck once it is out of view (farther than `VIEW_REACH`, 90 m), whoever it
  belonged to, so wrecks never pile up; a parked car's wreck goes the same way, in `PopulateParked`,
  which keeps its spot empty ([Parked cars](population-traffic.md#parked-cars)).
- **Drowned.** Water over the air intake drowns the engine for good (`Damage.drowned`, set by
  `VehiclePhysics`; [Vehicles in the water](../water/in-the-water.md#vehicles-in-the-water)), a
  user decision: a hydrolocked engine is wrecked. The vehicle is a wreck as a destroyed one is
  (`wrecked`), all of the above but the fire: the engine dead in the water and out of it (the
  drivetrain takes it as destroyed, `engineWear`), the horn, the siren and the lamps with it, no
  self-righting, nobody getting in, a traffic car abandoned, the wreck removed out of view. It
  neither burns nor blows up, and its crash damage goes on as before.

### Damage by crash speed

A vehicle rolled square on into a house wall on Via Cesare Battisti, its damage after the one
crash (the handling does not change what a crash costs):

| Model | Durability | 30 km/h | 50 | 70 | 90 | 110 | 130 | 150 |
|---|---|---|---|---|---|---|---|---|
| `ape` | 26 m/s (94 km/h) | 0.11 | 0.32 | 0.60 medium | 0.93 severe | destroyed | | |
| `cinquecento` | 38 m/s (137 km/h) | 0.06 | 0.17 | 0.32 | 0.50 medium | 0.70 medium | 0.92 severe | destroyed |
| `panda` | 40 m/s (144 km/h) | 0.05 | 0.16 | 0.30 | 0.46 medium | 0.64 medium | 0.84 severe | destroyed |
| `punto` | 42 m/s (151 km/h) | 0.05 | 0.15 | 0.27 | 0.42 medium | 0.59 medium | 0.78 severe | 0.99 severe |
| `duster` | 44 m/s (158 km/h) | 0.05 | 0.14 | 0.25 | 0.39 | 0.55 medium | 0.72 severe | 0.91 severe |
| `tipo` | 44 m/s (158 km/h) | 0.05 | 0.14 | 0.25 | 0.39 | 0.55 medium | 0.72 severe | 0.91 severe |
| `van` | 44 m/s (158 km/h) | 0.05 | 0.14 | 0.25 | 0.39 | 0.55 medium | 0.73 severe | 0.91 severe |
| `carabinieri` | 46 m/s (166 km/h) | 0.04 | 0.13 | 0.24 | 0.37 | 0.51 medium | 0.67 medium | 0.85 severe |
| `bus` | 50 m/s (180 km/h) | 0.04 | 0.11 | 0.21 | 0.32 | 0.45 medium | 0.59 medium | 0.76 severe |
| `tractor` | 54 m/s (194 km/h) | 0.03 | 0.10 | 0.18 | 0.28 | 0.40 | 0.52 medium | 0.66 medium |
| `truck` | 60 m/s (216 km/h) | 0.03 | 0.08 | 0.15 | 0.24 | 0.34 | 0.45 medium | 0.56 medium |

So a Panda turns white after three crashes into a wall at 50 km/h, black after five and burns
after seven; at 90 km/h it takes one, two and three.

### A worn engine

How a worn engine drives, floored from rest on flat test ground (`drive`, the Simulation preset,
misfire seed 7): the time to 100 km/h (30 km/h for the Ape, 50 km/h for the truck), the speed
after 180 s, and the steepest grade it still climbs from rest. The 0.85 and 0.99 columns depend on
when the misfires fall, drawn from the vehicle's id: over seeds 1, 3, 7, 42 and 100 the times move
by 1–4 s, except the Ape at 0.85, which reaches 30 km/h in 61–107 s:

| Model | As new (and up to 0.4) | 0.55 | 0.7 | 0.85 | 0.99 |
|---|---|---|---|---|---|
| `panda` | 12.7 s, 164 km/h, 36% | 14.2 s, 159 km/h, 32% | 16.3 s, 152 km/h, 28% | 22.0 s, 137 km/h, 21% | 30.7 s, 125 km/h, 16% |
| `carabinieri` | 6.5 s, 243 km/h, 60% | 7.0 s, 233 km/h, 60% | 7.6 s, 222 km/h, 60% | 9.0 s, 204 km/h, 55% | 11.6 s, 184 km/h, 42% |
| `ape` | 17.0 s, 41 km/h, 18% | 20.3 s, 40 km/h, 16% | 25.9 s, 38 km/h, 14% | 106.9 s, 31 km/h, 10% | never, 24 km/h, 8% |
| `truck` | 15.1 s, 90 km/h, 16% | 16.5 s, 90 km/h, 15% | 18.3 s, 90 km/h, 16% | 24.3 s, 90 km/h, 15% | 31.6 s, 84 km/h, 16% |

The Giulia's climb is held by its grip on the steepest grades (60% is as far as was tried), and the
laden truck's by its tyres at about 15% whatever the damage. Traffic hardly wears itself out: with
the player standing 3 minutes at the start while traffic fills the roads (seed 1, in Node), 10 of
the 44 traffic vehicles on the map in that time (24 at once) took any damage, at most 0.065.

### Explosions

`Explode` (`systems/explosions.ts`) blows burning wrecks up, and bursts the Razzo 7's rockets
([Rockets](guns.md#rockets)) with the same blast:

- **The fuse.** The step after a vehicle is destroyed its fuse is lit: 5–10 s (`FUSE`), drawn from
  the world's `Rng`, so a replay blows up alike. When it burns down the wreck explodes (an
  `Explosion` event, which the render draws and the audio plays) and is left a charred shell
  (`Damage.exploded`): it leaps 4 m/s and tumbles at up to 1.5 rad/s, then lies smoking.
- **Vehicles.** Every other vehicle whose body is within 10 m of the wreck's (their half lengths
  apart) takes a hit like a crash at up to 45 m/s barrier-equivalent, less in a straight line with
  the gap, and a shove of up to 12,000 N·s away from it and a third as much again upward (`BLAST`).
  A Panda parked bumper to bumper (0.8 m) is destroyed and blows up in turn 5–10 s later, one 6.3 m
  off takes 0.22, and the laden truck 2.35 m behind 0.41; the shove sends a Panda off at up to 12
  m/s and the truck at under 0.5.
- **People.** On foot within 5 m of the wreck's body they die (`Dead`), within 12 m of it they are
  knocked down for 2.5 s, and both are thrown away from its centre at up to 9 m/s; walkers within
  30 m of its centre run off for 4 s. The reach is from the body (`offBody`: the hull its collision
  circles sweep), not the centre, so standing 1.3 m off a truck's tail, 5.1 m from its centre, is
  as deadly as standing beside a Panda. The player sitting in the wreck dies with it, thrown out at
  a door. Anyone sitting in another vehicle is shielded by it. The dead lie where they fall and
  never get up, as those a car kills do: walkers who come on a body are shocked
  ([Witnesses and the dead](people.md#witnesses-and-the-dead)), traffic stops for it but does not wait for
  it to move on ([Traffic AI](traffic.md)), and `Populate` removes it beyond 140 m, as it does
  the living ([Population](population-traffic.md#population)). A blast neither harms nor scares the animals. Nothing
  scores. No wall shields anyone from it.
- **A rocket's burst** is the same blast measured from its point instead of a wreck's body: dead
  within 5 m of it, down within 12 m, running within 30 m, and vehicles within 10 m of it, their
  half lengths apart. Unlike a wreck's it spares children, who are neither hurt nor thrown. A
  vehicle it strikes takes a crash at 47 m/s barrier-equivalent instead, which destroys everything
  but the tractor, the bus and the truck (`DIRECT`).
- **The land.** Trees, fences and hedges too close go down, and dry vegetation catches fire
  ([What a blast does to the land](wildfire.md)), which hurts people and sets the cars in it alight
  ([What the flames hurt](wildfire.md#what-the-flames-hurt)).
- **Dying and coming back.** Killed, the player lies still for 4 s (`WASTED`) under the HUD's "Sei
  morto", unable to act, then `Respawn` brings them back on foot at the start, where a new game
  begins (in front of the Carabinieri station). The score, the world and its wrecks stay as they
  are, and the start's empty spots out of the view from where they died get their parked cars
  back that step ([After a jump](population-traffic.md#after-a-jump)).

## Knockdowns, deaths and score

`Contacts` (`systems/contacts.ts`) resolves touching bodies after physics, shoving them apart (`src/sim/shoving.ts`). Nothing is ever
shoved through a wall; a fence or a hedge breaks behind someone a fast car pushes into it ([Breaking a
fence or a hedge](driving.md#breaking-a-fence-or-a-hedge)).

- **Car and car**: they separate by mass share and exchange an impulse (restitution 0.2).
- **Car and a standing person or a light animal** (a dog, a cat, a pig): a car moving into them
  faster than 3 m/s (`KNOCK_SPEED`) knocks them down for 2.5 s or kills them (below). They are
  thrown with 0.6 of the car's velocity plus 3 m/s away from it. Slower, the car pushes them aside.
  One pinned against a wall stops the car instead (a wall hit for the car, [Damage](#damage)). The
  car's own speed decides, so running into a parked car never floors the runner.
- **Car and cow** (an animal of 200 kg or more): it meets the car like another vehicle would: they
  separate by mass share, the cow never shoved through a walk wall, and exchange an impulse
  (restitution 0.2). Closing faster than 3 m/s is an `Impact`; only faster than 6 m/s
  (2 × `KNOCK_SPEED`) does she fall, or die. A Panda nudging a cow at walking pace shoves her.
- **People and animals** step apart, each moving by the other's share of the mass (a person 70 kg,
  an animal its species' mass × its size³). The members of a party do not.
- **On one level**: only bodies on one level touch, their levels within 2 m (`onOneLevel` in
  `src/sim/one-level.ts`, `ONE_LEVEL`, the rule between any two bodies, and a body and a wall): a
  person or an animal by its `Footing` ([Footing](footing.md)), a train's car by its rail head, a
  vehicle by its level read toward the contact: the ground under its middle (`wheelsAt`)
  carried along its pitch out to its bumpers, past them rolled on along its heading, never sideways
  (the ground beside it, as under one thrown off an embankment, is not what it stands on). So a
  Panda rolling at 11 m/s along the SR445's viaduct west of Gragnola passes over the player, a
  passer-by, a parked Panda and a dead dog on the road 6.07 m under its deck as over nobody, and the
  player standing under the deck and a passer-by over him on it do not step apart; before, it
  knocked the player down at 11.0 m/s, and hit the parked Panda at 10.7 m/s and stopped dead. Read
  under their middles, two trucks bumper to bumper on a 30% lane stand 2.5 m apart and would pass
  into each other; read where they touch, they meet.

A vehicle that knocks a pedestrian or an animal down kills them with the chance
1 / (1 + e^((h − v) / 3.59)), v the impact speed and h the speed that kills half the time, rolled
with the world's `Rng`. The curve is fitted by least squares in log-odds to Tefft 2011 (AAA
Foundation for Traffic Safety): 10, 25, 50, 75 and 90 % at 23, 32, 42, 50 and 58 mph (10.3–25.9 m/s),
where the fit gives 9.7, 24.7, 53.3, 75.6 and 89.3 %.

- h is 18.3 m/s for adults, and for kids (an estimate), and 13.8 m/s for elders: 4.5 m/s lower, an
  estimate after Tefft's age comparison, in which a 70-year-old struck at 25 mph runs the risk of
  severe injury or death of a 30-year-old at 35 mph, carried over to death alone. An elder hit at
  11.2 m/s (25 mph) dies 32.6 % of the time, an adult at 15.6 m/s (35 mph) 32.0 %.
- An animal's h is its species' `lethal` speed ([Animals](animals.md)).
- Nobody dies under 5 m/s, and no vehicle kills the player; a blast can
  ([Explosions](#explosions)), and so can a train, which strikes by a curve of its own
  ([What a train strikes](trains-around.md#what-a-train-strikes)).
- The killed get `Dead` (the step they died) beside their `Down`, are thrown like a knockdown, and
  lie where they slide to: the dead never get up. The `Impact` says `fatal`.
- Fists and kicks kill too, when a character's health reaches 0: they fall (a 4.5 s phase) and
  are `Dead` and `Down` for good, like the others and without a score or a blood pool ([Strikes and
  fighters](player.md#strikes-and-fighters)); a player killed so comes back as after a blast.

`Recover` lifts the knocked down when their 2.5 s are over, never the dead: a pedestrian then runs
along its route away from the nearest vehicle for 4 s, an animal bolts from it for 3 s. The player
can be knocked down too, and cannot act until they get up.

`Score` has two counters, kept in the save but not shown: the HUD has no score until its design is
settled.

- **Auto rubate** (cars stolen): +1 on the first entry of a vehicle or a train.
- **Persone investite** (people hit): +1 for each person the car (or the train) the player is
  driving knocks down or kills. Animals score nothing.
