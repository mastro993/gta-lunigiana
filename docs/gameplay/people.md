# People and their reactions

People on foot walk the village streets at their own pace, alone or in parties, and react to what
happens around them. `Perceive` (`systems/perceive.ts`, with the vehicle checks in
`systems/senses.ts`) sets each pedestrian's mood from what it sees and hears, and `Pedestrians`
(`systems/pedestrians.ts`) moves it as the mood says. Who is out, and where, is under
[Population](population-traffic.md#population).

### Walking

- **Water.** People take no step into the water by choice, unless they flee; knocked
  or swept into it, they wade or swim for the nearer bank, and the current takes the down and the
  dead ([water.md](../water/in-the-water.md#people-and-animals-in-the-water)).
- **Routes.** People walk `graph.walkEdges` along the walk line of each (`src/sim/walk-line.ts`): on
  the verge of roads (w/2 + 0.8 m, on either side) and 0.3 m off the middle of paths, steps and
  tracks, or nearer the middle where a road's verge would run within 2.8 m of the railway (its
  `verge`: Piazza della Liberazione by Monzone station, Via Riolo and Piazza Paolo Sist by its level
  crossing; [map.md](../map/railway.md)), and on a bridge inside its railings
  ([On a bridge](#on-a-bridge)). At a junction a walker
  takes each way with the weight of the most lived-in walk edge up to 120 m down it
  (`WALK_AHEAD`, TUNED: about a village block) plus 0.5 (`WALK_FLOOR`, TUNED), and turns back
  only at dead ends. The ways are weighed by where they lead, not by the edge itself, because
  residents are counted within 60 m of each edge, so all the edges at one junction count about the
  same houses. With the floor, a lane into the fields draws about 1 walker in 36 against a typical
  village street (17.3 residents, the median of the peopled walk edges with Sarzana's part,
  2026-11-22; 15.8 with Aulla's, 1 in 33; 15.4 with Fosdinovo's, 1 in 32; 15.6 before it; 17 on
  lucido alone, 1 in 35). Of 200 walkers set off for 1.5 km from each centre, the share of the
  distance walked on peopled streets:

  | Centre | This choice | The edge's own residents | Random |
  |---|---|---|---|
  | Gragnola | 92 % | 69 % | 68 % |
  | Vinca | 95 % | 60 % | 55 % |
  | Monzone | 83 % | 61 % | 62 % |
  | Equi Terme | 63 % | 40 % | 40 % |

  36 % of the walkers from Gragnola still end more than 300 m out of it (68 % with a random choice).
- **Pace.** Comfortable walking pace (Bohannon & Andrews 2011, a meta-analysis of 23,111 people)
  and running pace (TUNED), m/s, each scaled by the person's height over its group's mean, within
  ±10 %:

  | | Men | Women | Running |
  |---|---|---|---|
  | Adults | 1.40 | 1.35 | 4.5 |
  | Elders | 1.25 | 1.15 | 2.5 |
  | Kids (an estimate: a child walks at a grown-up's side) | 1.2 | 1.2 | 3.5 |

- **Moving.** A person changes velocity at most 3.5 m/s² (estimate: an untrained adult reaches a
  4.5 m/s run in about 1.3 s), so someone startled by a car needs time to get clear. Stopping to
  wait at a shop's door, chat, look or in shock, they slow at 3 m/s² and turn on the spot at
  6 rad/s to face what they attend to (TUNED). Gathering, they walk to a spot near the victim on
  the side they came from, each at its own distance from 2 to 2.8 m so a crowd forms a loose ring
  (a kid 1 m), and stand facing it.
- **Round the houses.** A road's verge runs through the houses along a narrow alley, so a walker
  looks 1.5 m ahead (`LOOK`) for a way its body fits between the walls (`clearAhead`): to its verge,
  else to half as far off the middle, else to the middle. With a house corner right beside it and no
  such way ahead, it first steps aside to where one starts.
- **Blocked** (making less than half the wanted progress along the way it found clear, or along the
  lane where it found none), a walker tries the other verge after 0.5 s, then turns back,
  alternating. Stepping across to the other verge or round a corner is progress; sliding sideways
  along a wall that blocks the way is not. Someone fleeing is never counted as
  blocked: turning and speeding up would read as a wall, so they keep to the way they chose.
- Knocked down or dead, they slide to a stop.
- Rain, snow and the night do not change how they walk.

### On a bridge

People cross a bridge on its deck, inside its railings, and go round a railing's end, never through
it (issue #478; before, they kept to the verge, 0.4 m past the edge of the deck as drawn, in mid-air).

- **The line.** On a bridge the walk line runs 0.2 m inside the carriageway's edge (`RAILING`), so a
  grown-up's shoulder, 0.27 m, clears the railing, whose inner face is drawn 0.075 m past that edge.
  On the ways straight on to a bridge it draws in by 0.35 m a metre (`EASE`) and is inside 1 m before
  the railing begins (`EVEN`); past the bridge it runs out again as gently. Paths, steps and tracks keep to
  their middle, on a bridge too, and a street that leads on to a footbridge keeps its verge.
- **Round the railing's end.** Coming onto a bridge from the side or leaving it round a corner, a
  walker takes the parapets the map holds for the cars (`railingsNear`) as walls in its choice of a
  way ahead, and where its line runs on the other side of one it goes back to the bridge's end
  (`ROUND`). The map's walls under the decks, which stop the cars alone too but stand farther out, are
  no railings (`railingsOf`). They stop nobody: someone knocked down or shoved still goes through.
  Where the map's wall is open and a railing is drawn all the same ([Bridges'
  railings](../architecture/render-roads.md#bridges-railings)), a walker takes no notice of it.
- **The drop beside its end.** Within 30 m of a bridge (`APPROACH`), where the verge ahead drops over
  0.5 m (`DROP`) a walker keeps just inside the road's edge if that way is level, and so comes onto the
  deck. A few ends still lose them ([Onto a deck beside its
  end](footing.md#on-decks-and-in-tunnels)).
- **Standing.** Whoever gathers round someone struck on a bridge stands inside its railings, and so
  do those brought out on one, a cat too (`insideRailing`).
- **The cars** go round them nearer the middle, or wait behind them ([Round people on a
  bridge](traffic.md#round-people-on-a-bridge)). Someone standing at a bridge, or where the line draws
  in to one, stays where they are and watches a car that would pass them at least 0.1 m off
  (`letsPass`, `STAND_CLEAR`), unless it alarms them: there is nowhere to step aside to, and running on along the
  railing took them into the cars at its end.

### Walking together

A party's followers (a kid, a partner, a dog on a lead: `Follows`) keep a place beside its leader:
`side` m to its right and `back` m behind it, in the leader's heading frame.

- A follower moves at the leader's velocity plus 2/s × the gap to its place (`FOLLOW_GAIN`,
  TUNED), at most its own running pace. More than 3 m from its place it heads for the leader
  itself, whose path is walkable. When a walk wall stands in the way, it heads 1.5 m on along the
  leader's lane, no nearer the leader than its place: in single file round a corner. At a house
  corner in Vinca a kid stays within 1.92 m and a dog within 1.46 m of their leader; with no such
  rule they fell 19.7 m and 17.1 m behind. It walks in single file too where there is no room
  abreast (`inFile`): in a tunnel, on a bridge and where the walk line draws in toward one. The
  leader walks close inside the railing there, so a kid 0.5 m on its outer side would stand in the
  railing, and one on its inner side among the cars.
- It takes the leader's route each step, so it can carry on alone, and copies the leader's
  reactions: the mood, its point and its end.
- A fleeing leader runs no faster than its slowest follower on its feet, so a 1.1 m kid stays
  within 0.6 m of a fleeing parent (it fell 8.1 m behind a 1.85 m father who ran at his own pace).
- Members of a party never push each other apart: they walk touching.

### Reactions

Each step, after the contacts, every pedestrian on its feet who follows nobody takes in what is
around it and keeps the strongest stimulus. Moods rank `walk` (with a passenger's `wait`, `board`
and `alight`, [Passengers](trains-passengers.md#reactions)) < `errand` (standing at a shop's door:
[What people do by the hour](population-people.md#what-people-do-by-the-hour)) = `chat` < `look` <
`gather` < `shock` < `flee`. A stimulus takes over a mood it ranks at least as high as, or one that
has run out; on a tie a death seen wins over a car to dodge, which comes again the next step. A mood
changing into a reaction may draw a cry (`Cry`, which the audio voices; a kid cries in surprise
where a grown-up would in anger). All values are TUNED unless a source is given.

| Stimulus | When | Mood | Cry |
|---|---|---|---|
| Danger | a vehicle faster than 3 m/s (`KNOCK_SPEED`: any that could knock them down) whose body, both keeping their velocities, passes within 0.5 m of them in the next 1.5 s, or 0.6 s when it comes from behind (they only hear it); or one faster than 10 m/s, closing, that passes within 0.75 m plus 0.1 s × its speed above 1.2 × its street's traffic | `flee` 4 s along their route away from it, to the verge on their own side of its path | fright, only when it alarms them (below) |
| Someone struck | an `Impact` on a person or an animal, seen within 40 m with nothing that hides it on their level between (`inSight`, from their `Footing`: a house, a slope, a hedge or a wall of 1.6 m or more; they see over a garden wall, through a fence and through a breach), or heard within 15 m | within 8 m of the car, `flee` 6 s from it; farther, a person killed: `shock` 3 s; a person knocked down: `look` 4 s; an animal: `look` 3 s (`shock` if it died) | fright when fleeing, else shock or surprise |
| A body | a dead person within 10 m, in sight, for a walker out of a cooldown | `shock` 2.5 s | shock |
| A crash | a vehicle into a wall, another vehicle or the ground faster than 6 m/s within 35 m | `look` 3 s | surprise, 60 % |
| Speeding | a vehicle faster than 13.9 m/s (50 km/h, the limit in built-up areas, Codice della Strada art. 142) within 15 m, or 8.3 m/s (30 km/h, a village's zona 30) within 6 m, and faster than 1.2 × its street's traffic | `look` 2.5 s | anger, 50 % |
| A horn | an AI driver's `Honk` within 12 m | `look` 1.5 s | anger, 30 %, only from the one it honks at |
| A shove | the player on foot faster than 3 m/s within 1 m | `look` 2 s | anger, 70 % |
| Panic | someone running away, not a follower, within 8 m | `look` 2 s toward what they run from; a look never spreads further | none |
| A chat | two calm grown-ups (walking, out of a cooldown, neither following anyone) within 1.6 m | `chat` 8–25 s, a chance of 0.35 a second, facing each other; it ends when the partner leaves | none |
| A train's whistle | an AI train's `Whistle` within 60 m | `look` 1.5 s | none |
| A train's alarm | an urgent `Whistle`, standing in the train's path: on its track ahead of its leading end within 700 m, their body within its half-width and 1.3 m of the centreline, on its level | `flee` 4 s from its nose, to the verge on their own side of its path | fright |
| A crossing closing | a level crossing within 30 m in every phase but open (a foot crossing while a train demands it), their next metre along their way within 3 m of a track crossing it, they not | `look` 1 s at the box, renewed each step: they stand short of the track | none |

Two more causes of a mood are the player's own acts on foot: a punch or kick seen near a victim
makes a witness flee or join the fight, and an insult makes its target look, answer or flee
([Melee](player.md#melee), [Body dragging and Italian insults](player.md#body-dragging-and-italian-insults)).

#### Trains

Each car of a moving train is a vehicle to the Danger and Speeding stimuli, with its line's speed as
its street's traffic, so a train at line speed passes the people waiting at a crossing (3.5 m from
the centreline, 1.7 m between their body and its) and on the platforms' paths (2.6 m or more from
the centreline) without a flight or a glare. A car farther than 80 m (`TRAIN_SENSED`) is out of
their senses, and only people on its level sense it: under a rail bridge, over a tunnel or on a road
bridge over the line it passes them by ([Around the trains](trains-around.md)).

#### On their level

A vehicle counts to the Danger and Speeding stimuli only on their level: its level read toward where
they stand (`onOneLevel`, [On one level](damage.md#knockdowns-deaths-and-score): past its bumper rolled on
along its heading, read every metre, each the surface nearest the last, `rolledTo`: the deck it
drives, or the road under it, as a driver reads its way) stands within 2 m of their `Footing`
([Footing](footing.md)). Someone abeam its body is read on its own level, since only who it could hit
fears it: a car on a deck does not scare someone on the ground beside the deck, nor one on a road
someone on a bank more than 2 m over or under it (a walker 8 m off on a 30% side slope stands 2.4 m
over the road). Under the SR445's viaduct west of Gragnola a passer-by stands as a Panda rolls over
them on its deck; before, they ran 10.5 m from it, crying out in fright. Nor do they look at one
speeding over them there at 22 m/s, as they do standing beside its lane on the deck. Read under the
car's middle, the level would lose a car coming down a hill at them: at the foot of a 30% lane a
passer-by then ran from a Panda coming down at 8 m/s only 6.4 m short of it, and was struck; now
they run 12.4 m short of it (middle to middle), its wheels 4.0 m over them. Read where they stand
nearest its wheels' ground carried along its pitch, a passer-by under the viaduct's deck 12 m past
the sag at its east end, where the ground lies 3.5 m under the deck, ran from a Panda still coming
down the 15% approach 14–22 m off; rolled, its level keeps to the deck.

#### The gap, not the distance

Danger is the gap to the car's body, because a distance from its centre made every walker on the
verge run from ordinary traffic. A Panda in its lane passes a walker on the verge with 0.88 m or
more between its body and them on 95 % of the map's 12 m/s (tertiary) lanes and 0.62–0.67 m on most
9 m/s ones (measured over the traffic lanes), and nobody runs from that; a car at 28 m/s (100 km/h)
on a 12 m/s street startles them from 2.1 m.

#### Every threat re-aims a flight

Someone already running turns from a new threat and steps out of a car's path too.

#### Fright only when it alarms them

Everyone steps aside, but cries out only when the car is faster than 1.2 × its street's traffic, or
they stand in its path (within half its width plus 0.35 m of its axis, ahead of the bumper) closer
than its full-braking stopping distance, v² / (2 × its braking deceleration): 4.05 m for a Panda at
9 m/s. Coming that close while already running draws the cry too. Crying out at every car made an
idle Gragnola scream 5 times a minute.

#### Speeding counts over the street's traffic

Only a vehicle faster than 1.2 × its street's `cruiseSpeed` counts, so people do not glare at every
car on the main roads, whose traffic keeps 12 m/s (16 on the SR445) about 1 m from the verge.

#### A horn angers only the one it honks at

Standing in front of the honking car within 1.8 m of its axis (the traffic AI's cone, which honks at
whoever holds it up), out of a cooldown. When every bystander could, the 41 AI honks a minute in
Gragnola's centre drew 7 angry yells a minute. The player's horn is heard only by the audio, so it
moves nobody ([Horn and siren](handling.md#horn-and-siren)).

#### Cooldowns

A look, gather, flight, chat or shock that runs out ends in a walk with a cooldown: 30 s, 45 s after
a chat, and 180 s after a mood about a body (a dead person within 2 m of its point), so nobody makes
small talk a minute after a killing. In a cooldown a walker neither chats nor reacts to a body, and
a horn does not anger them.

Measured with the player standing still: in Gragnola's centre traffic and its horns draw under
1 cry of fright and 2 of anger a minute (`reactions.long-test.ts` checks it over two seeds of 3 min);
at Monzone's start (seed 11, 3 min) people cry out 2.5 times a minute (surprise and anger) and cats
3 times.

### Witnesses and the dead

- **A killing.** Witnesses within 8 m of the car jump back from it for 6 s, crying out in fright;
  once clear they are shocked for 3 s (crying out in shock). Farther witnesses are shocked at once.
  A walker who comes on a body is shocked for 2.5 s. Each is a `Witness` (saved), and its shock ends
  in a choice: a grown-up with no kids who can see the body stays by it for 20–40 s with a chance of
  0.4, while fewer than 4 already gather within 3 m of it; everyone else runs from the body for 6 s.
  A witness who only heard it through a house never goes to stand by the body, nor does one in a
  river or stream: staying, they would wade beside a body the current takes.
- **A knockdown** draws a 4 s look and nobody goes over: the victim is up and running after 2.5 s.
- A witness's, a shocked person's and a gatherer's point keeps to the body lying within 2 m of it
  as the body slides to a stop.
- **Parties.** A leader stays by a follower knocked down while it lies there, and followers by a
  knocked-down leader. A leader whose follower is killed stops running as soon as nothing comes at
  it, is shocked for 3 s if it saw the killing, then keeps a 120 s vigil by the body, crying out in
  shock, and walks on. A partner whose leader is killed lets go and keeps the same vigil. A kid whose
  parent is killed stays by the body, going back to a body within 40 m whenever something drives it
  off, until both are despawned: it never walks alone. A kid cries out in fright when its family
  runs and its leader cried out in that step, or when its leader falls. In a staged scene, a car at
  25 m/s kills a child beside its mother at 1.2 s; she is shocked at 1.3 s, begins her vigil at
  4.3 s and stands 2.36 m from the body from about 12 s.
