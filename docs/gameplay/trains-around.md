# Trains: what happens around them

What the world does about the trains (`rail/roads.ts`, `rail/senses.ts`, `rail/strikes.ts`,
`rail/bodies.ts`), the same on every line, from the map's lines and boxes alone:

- **On its level only.** Every rule between a train and a body applies only where the body's
  level stands within 2 m of the rail head there (`onOneLevel`): a vehicle's read toward it, a
  person's or an animal's on foot from its `Footing` ([Footing](footing.md)). So a train on the rail
  bridge over Via delle Cave by Monzone, over the underpass east of the station (a road in a tunnel
  5.5 m under the track, which crosses it on a 20.7 m bridge), in the Ugliancaldo tunnel under the
  fields (at its middle the ground stands 440 m over the rail) or under the road bridge by Equi
  Terme meets nothing on the other level: a car and a walker on the road under it go on exactly as
  with no train overhead, a cow over the tunnel keeps grazing, and a walker on the deck over the
  track is passed by. Someone on the track itself under the road bridge, or over Equi Terme's
  pedestrian underpass (the track at grade over it), is on the train's level: struck, held for and
  whistled at, as anywhere at grade; walking the track onto the bridge over the underpass, they are
  stopped at its end ([Nobody on a rail deck](trains-player.md#nobody-on-a-rail-deck)).
- **Under the rail bridges, in the water.** No deck of a rail bridge is ground anyone stands on, so
  whoever is at one is under it, wading on the river's bed or swimming in it (someone walking the
  track onto a bridge is stopped at its end, [Nobody on a rail
  deck](trains-player.md#nobody-on-a-rail-deck)): a swimmer swept under the Aulella's bridge at
  Gragnola in a spate (its deck 9 m over the bed) is passed over exactly as with no train. The three
  streams that cross the track run through its culverts or under its deck ([Depth and
  current](../water/depth-current.md)), so its whole rail bed stays dry there at every flow up to the
  design flood.
- **A train's bodies** (`trainCars`): each car is a capsule along its axis, round at the train's two
  noses (a radius of half its width, 1.44 m) and square at the joints, moving along the track at the
  train's speed, its line's speed its street's pace. Each car stands on two pivots on the track
  (`carsOf`, `rail/consist.ts`), so on a curve its body is the chord between them and the cars
  meet at the joints.

## Traffic at the crossings

`TrafficAI` keeps to `atCrossings` (`rail/roads.ts`) on each way into a box (`APPROACHES`: the step
the car is on or the next one):

### Stop for a box not open

A car stops with its nose 0.3 m short of the stop line (`LINE_SLACK`), or, once past it, of the box
entry, braking along a 3.5 m/s² curve (`STOP_DECEL`) and then the cone's 0.8 m/s per m, and never
nearer the track than 0.5 m outside a train's envelope (`ENVELOPE_SLACK`; the envelope is the widest
train's half-width and 0.3 m, 1.74 m from the centreline), measured from its body along its heading:
where a junction lies inside the box, as at Via Riolo's south-east side, a car coming round its
corner is past the table's line and entry before it reaches the track. In the warning it stops only
if it can at 3.5 m/s² or gentler (one braking already, at 6 m/s², `HARD_DECEL`, under the Ape's and
the truck's 6.5): else, or past the entry, it clears the box, as the law asks of a car already at
the line when the light comes on (CdS art. 147). From the lowering on it always stops: no car drives
onto the track under arms coming down or down. A car whose body already reaches into the envelope
clears the box, whatever the phase. At 7 m/s with the bell just rung, a Panda 12 m short of the line
(2.1 m/s² to stop) stops; one 5 m short (4.3 m/s²) goes over.

### Keep clear

Within 30 m of the entry, a car does not drive onto a box, open or not, while a vehicle slower than
2.5 m/s stands in its lane within its length and 2 m past the far side: the box is no place to stop.
In its lane is within 0.15 m of its footprint, as its braking cone keeps clear (`LANE_CLEAR`), and,
for one heading its way, 0.5 m more (`PATH_SLACK`): the box's straight on past its far side, where
the lane is measured from, may stray from where the lane runs (0.37 m on Via Volturno, where the
road bends a little past the box), the car from its lane (0.14 m there), and the cone bends with the
wheel. One coming the other way, queued in its own lane, never takes the room: it drives through
toward the car, and the two holding for each other would wait for good. Too near its line to stop
there at 6 m/s², it stops short of the envelope instead. That hold counts as stuck as usual, so a
deadlock beyond the box still unsticks; but no car turns round on a road within 12 m of a line's
track at grade (`nearTrack`: its turning circle would sweep over it), it backs up instead. Measured
with a Panda standing on the road's axis 3.5 m past the far side of each box, the box open, and a
Panda, an Ape and a truck at its road's cruise speed (7–12 m/s) on every way in each may drive: none
stands in the envelope (on Via Volturno from Viale 20 Settembre a Panda did for 5.3 s at a time with
no slack).

### No backing onto the track

A car backing up to get unstuck near a box that is not open stops 0.5 m outside the envelope
(`backRoom`): one that has just cleared the box and stands stuck in the queue past it, heading away,
counts as stuck (nothing ahead of it is a box to wait for), and without this it backed onto the
track behind it with the arms down. Measured at Via Riolo with a Panda stopped just over, its tail
0.5 m short of the far entry and a parked Panda 1 m ahead: it backs 2.5 m and stands 1.4 m clear of
the envelope, where it backed 4.3 m and 0.5 m into it.

### The junction before the way in

Toward a box not open, a car whose way in starts at a junction it has not reached does not enter the
junction while the way in holds a queue with no room for it behind (its length and 2 m): it stands
short of the junction by the widest other road there's half-width and 0.5 m. The first in line may
stand with its tail in the junction: Via Riolo's north-west stop line is 3.65 m from the junction
with Via delle Cave. Its south-east one lies 1.41 m short of the junction where Piazza Paolo Sist
and Via Riolo meet, which is itself in the box, 4.9 m from the centreline: cars from either arm stop
short of the envelope there. Measured, a Panda and an Ape coming at 8 m/s from 20 m up either arm
(or its whole 8.8 m) keep their bodies 2.4–6.1 m from the centreline with the arms down, and 2.4–5.8
m with the box open and a car standing just past it. No truck crosses Via Riolo: its ways in are too
narrow for one (`allowsModel`).

### Patience

While a box is not open, every car on a way into it (and any other within 60 m of it heading toward
it, the queue spilling back past the tabled ways in, found through a static grid of the boxes, so
the look costs the same however many the railway has: 0.004–0.008 ms a step for 60 cars with 5 to
2,000 boxes, against 0.23 ms at 2,000 checking each) waits patiently, its stuck count frozen: no
honk, no backing up, no turning round. That lasts while the arms rise, for 120 s from the start of
the warning (`PATIENT_FOR`; the closures measured below last 52–74 s), and longer only while a train
moves within the box's strike-in. A box held down by a standing train (stolen and left on it, or an
AI train held there) lets its queue honk and turn round after that: in the test the first honk comes
6 s after the 120 s, a train across the road counting four times slower.

### Trains as obstacles

Each car of a train on the car's level is an obstacle in its cone that moves on ([Traffic
AI](traffic.md)).

### No traffic brought out within 15 m of a box

**No traffic brought out within 15 m of a box** ([Population](population-traffic.md#population)).

Measured at Via Riolo from the north-west, two Pandas arriving 4 m and 14 m short of the junction
with Via delle Cave as the bell rings and a walker on the verge 1 m into the way in, the train 980 m
off at 80 km/h: the first car stands with its nose 0.87 m short of the stop line, the second short
of the junction, its middle 6.9 m from the node; the walker holds 3.5 m from the centreline. The arms
are down at 19 s, the train reaches the box at 46.7 s, they rise from 54.2 s and are up at 66.2 s;
the cars are over the box 3.9 and 6.2 s later, the walker 15.6 s later. Nobody honked or counted as
stuck, and no car came within 2 m of the track while the train was on the box.

## People and animals

- **Danger and speeding** ([Reactions](people.md#reactions)): each car of a moving train is a vehicle, at its
  line's pace, felt only on its level. Its braking is the emergency rate, so someone ahead in its
  path within its stopping distance cries out in fright.
- **The whistle** draws a look from everyone within 60 m (`WHISTLE_RANGE`); the alarm (urgent)
  sends whoever stands in the train's path, on its track ahead of its leading end within 700 m,
  their body within 1.3 m of the train's side, on its level, running off it in fright.
- **Holding at a crossing.** A walker whose next metre along its way would take it within 3 m of a
  track crossing a box within 30 m (`HOLD_CLEAR`, outside the 2.54 m at which a passing train at
  line speed alarms), while it is not, holds there watching the box: at a road box in every phase
  but open, warning included (CdS art. 147 c.3: not while the light shows or the arms move), at
  Equi Terme's foot crossing while a train demands it. Someone already on the track walks clear.
  Followers stand with their leader, and a dog on a lead with its walker. Walkers wait as
  patiently as drivers (`patientAt`): for 120 s from the warning, while the arms rise, and longer
  only while a train moves within the box's strike-in. Then they walk on, and where a train stands
  in the way they turn back, as a walker blocked does: by a train left across Via Riolo, a walker
  holds 115 s on and has gone another way, more than 8 m from the track, 40 s later.
- **Animals** run from a train's car by its body and from its whistle (`FEARS`, [Animals](animals.md)),
  and never pick a place to go on or over the track at grade.

## What a train strikes

`TrainContacts` (`rail/strikes.ts`), right after `Contacts`, resolves what touches a train's cars on
their level. A train is shoved by nothing and keeps its speed (a car is under a hundredth of its
mass): the other body takes the whole separation and, with no bounce (restitution 0), the train's
speed along the contact.

### A vehicle

**A vehicle** is shoved clear, walls permitting; closing faster than 3 m/s it is a `train`
`Impact` (its `car` the vehicle, `other` the train), which `CrashDamage` counts as a wall at the
closing speed. A train striking it faster than 14 m/s (`WRECK_SPEED`, 50 km/h: a train's broadside
crushes a car a wall at that speed would only dent; an estimate) wrecks it outright, `fatal`: it
burns and blows up 5–10 s later ([Explosions](damage.md#explosions)). One a wall holds, a moving train
drags along with it, sliding along the wall at the train's pace as far as the wall lets it, and
wrecks it so faster than 3 m/s (`IMPACT_SPEED`): creeping on at a walk, the AI driver only shoves
it along, and the AI driver creeps for as long as a vehicle touches its body
([The AI driver](trains.md#the-ai-driver)). A vehicle beyond the player's reach (`inReach`) stands frozen: the train passes through it. A
contact is one `Impact`: only one that begins (the two were
apart when the step began) is a hit, so a car held against the train is not struck again each
step, and the blow that wrecks it is the other. Measured 3 m short of a cutting's slope walled
across Monzone's line (`acrossWall()`, s 1328, at (5388, 3627)), a Panda across the track: an AI
train coming at 20 m/s stops, sounds the horn, creeps into it and shoves it along unharmed; a
driverless train at 6 m/s strikes it at 5.9 m/s and wrecks it against the slope 0.32 s later, two
hits in all, and slid along the slope it makes 3 wall hits there (2026-11-06). Under the road
bridge by Equi Terme, where it was measured before, nothing holds it now: what held it there were
the bridge's parapets, which stand on the deck's level, 6.3 m over the track (issue #91). Beside a
wall 3.3–5 m off the centreline (`besideWall()`, s 4300 and 4623), a Panda across the track that
an AI train from 400 m at 15 m/s and from 600 m at 20 m/s stops for, then creeps into, is shoved
against the wall and left beside the track 3.0–3.1 m off its centreline; the train creeps past it
scraping its side at 1 m/s, then runs on 172 and 175 s after it set out, no hit and no damage. A
Panda standing across Via Riolo, struck at 18.9 m/s by a train coming at 80 km/h from 60 m (its
emergency brake on from the first step), is destroyed and thrown 47 m along, off the track and
down its bank into the Torrente Lucido beside it, where it comes to rest 5 m off the centreline in
0.3 m of water; a
Panda rolling at 8 m/s into a standing train's side takes a wall's hit at 8 m/s and stops against
it.

### A person or an animal

**A person or an animal** is pushed aside; struck by the train's own speed into them faster than 3
m/s (`KNOCK_SPEED`; as with a car, running into a standing train only stops the runner) it is
knocked down and thrown on with 0.6 of the train's velocity and 3 m/s to the side, away from the
track, or killed, by that speed: a `person` or `animal` `Impact` with the train as its `car`. The
player on foot too: killed, they come back at the start ([Explosions](damage.md#explosions)); in the cab,
never. A knockdown by the train the player drives scores, as a car's does.

### The death curve

**The death curve** (`trainDeath`): a train striking someone at v m/s kills them with the chance
1 / (1 + e^((10.5 − v) / 8.1)), or a car's at that speed where that is higher, nobody under 5 m/s.
It is fitted by weighted least squares in log-odds to the 2136 train–pedestrian casualties of
Southwest China in 2011–2020 by train speed ("Characteristics of Train–Pedestrian Collisions in
Southwest China, 2011–2020", Int. J. Environ. Res. Public Health 2022, 19(10), 6104): 57.3, 57.7,
71.7, 80.0 and 89.7 % died at up to 50, 51–60, 61–70, 71–80 and over 80 km/h (taken at 40, 55.5,
65.5, 75.5 and 90 km/h), where it gives 52, 65, 72, 78 and 86 %; at 30 km/h it gives 43 %, where
a tram kills almost 40 % (Gaca & Franek 2021, "Pedestrian fatality risk as a function of tram
impact speed", Open Engineering 11). An estimate: the data pools every age, and animals take it
as people do. At 80 km/h it kills 81 % of adults and 91 % of elders (a car's curve, higher for
them there), at 30 m/s 96 % of adults.
