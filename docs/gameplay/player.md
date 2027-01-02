# The player: view, on foot, melee, dragging, getting in

## Start

`SpawnWorld` puts the player on the Via Cesare Battisti sidewalk in front of the Carabinieri station
in Lunigiana. In Cesena it puts the player on the Via Roversano sidewalk near Ponte Vecchio.
The map build rejects positions inside buildings and requires an open walking route to the street,
so the player can leave the starting spot. The two parked spots nearest the station (the one the
build chose, `MAP.spawns.police`: in Cesena the Compagnia Carabinieri, not the Commissariato) get
Carabinieri cars. The spots within 300 m of the start get the cars the spots' hash gives them
([Parked cars](population-traffic.md#parked-cars)), with a Panda reserved within 25 m of the Cesena start:
9 cars for seed 1 in Lunigiana, in view as well as out of it, which the title card hides coming.
Each car stands settled on its springs with the ground's slope. Settling reads the terrain at the
spot (`restOn` in `src/sim/parking.ts`, run where the car is parked, the tiles round the player
being in memory), and a truck's clearance the walls, so the build works out for every parkable lane
class's model
on every spot where it stands level and whether a truck fits (`bakeParked`) and the map file keeps
them (`MAP.spawns.parked`); `SpawnWorld` reads the Carabinieri's rests from it, whose ground is not
in memory wherever the player is, and works the others out. Then the first
fill puts the people and animals around the start out at once ([The first fill](population-people.md#the-first-fill)),
and each line's first train stands at its station nearest the start ([Trains](trains.md)). The world's
`Rng` makes every other choice but the trains' (`RailRng`), so `?seed=N` replays the same start. The
game begins on today's date at 08:00 in Rome, under a clear sky on dry roads, once the title card is
dismissed; the clock, the sun and the weather are in [weather.md](../weather.md). In dev builds the
player starts with a [gun in hand](guns.md#the-gun-in-hand).

## The view

The camera turns a quarter at a time on foot and follows the car while the player drives.

`TurnView` (`src/sim/index.ts`) turns the camera a quarter left (Q, counter-clockwise seen from
above) or right (E), once per press, on foot. The `View` resource counts the net quarter turns. It
is saved state, because the on-foot keys follow it. In the home view (0), the camera sits
north-west of the player and looks south-east: the mountains rise to the south and east, so this
side sees every street.

Driving, the view follows the car instead: it turns with it, so the road ahead is always up the
screen, and Q and E do nothing (mobile mode hides ↺ and ↻). `TurnView` keeps `View` on the
quarter seat nearest the car's heading (`nearestSeat` in `src/sim/view.ts`, counted on from the
last seat so it winds with the car). Getting out, or killed at the wheel, the player is left in the
seat nearest where the car faced, at most 45° from its heading, and the view settles on it. Driving
keys steer the car and do not depend on the view.

The host (`src/render/swing.ts`) swings the camera through each quarter turn in about a third of a
second. Following the car it eases on a critically damped spring (`followToward`), so it never
jumps or overshoots: from rest it covers 95% of a half turn in 1.2 s, and it trails a car turning
steadily by half a second of its turn. At rest it holds still until the car's heading is 1.1°
(0.02 rad) off, so it does not creep after every wobble. Got out, the same spring settles the view
on the seat the short way round (`settleOn`), closing at least 0.1 rad/s at the end. The view
trails a turning car, so out of a car turning at 0.5–1.5 rad/s it can be 58–87° off the seat, and
it lands there within 1.7 s; until then the walking keys follow the seat, not the screen. Under
`prefers-reduced-motion` the view turns at once, except while it follows the car: it jumps onto it
on getting in, then follows on the spring, which turns it less than the car's own wobbles would.
The minimap turns with it, so its top always matches the screen; the sun stays where it really
stands, so the shadows hold still on the ground while the view turns. While it follows the car the walls lose their exact 2:1 pixel lines, which come
back once it rests on a seat.

## On foot

`PlayerFoot` (`systems/foot.ts`):

- The movement keys walk along the screen axes of the turned view (`screenAxes` in
  `src/sim/view.ts`). In the home view, up walks south-east on the ground and right south-west;
  each quarter turn of the view swings both a quarter. The body turns to face the keys.
- Walking speed is 2.2 m/s, sprinting (Shift) 5.5 m/s, with an acceleration of 30 m/s². Wet ground
  and snow slow only tyres, not feet. Holding a gun up, the player walks at 1.3 m/s and the body
  faces the crosshair instead ([Aiming](guns.md#aiming)).
- The body is a circle of radius 0.35 m. It slides along the walk walls it meets on its footing's
  level and never passes through them (`walkBy` in `src/sim/body.ts`). Velocity is what actually
  happened, so a wall stops it. Water is no wall. A ski lift's pylons, ropes and stations raise no
  wall, as a street lamp's pole raises none: the player walks and drives through them.
- **Under a bridge** (issue #87) walls stand round the space where the deck's underside, 0.9 m under
  the road, is less than a person's height (1.8 m, `PERSON_HEIGHT`) over the ground, and round the
  ground that comes up to within 0.5 m of the deck, where the deck would take the footing: going up
  a bank under a deck, the player stops where the headroom runs out, and comes onto the deck only at
  its level, along the road at its ends. The walls stand at the ground's level, 2.5 m or more under
  the deck, so nobody on the deck or on the road onto it meets them
  ([map.md](../map/walls-under-decks.md)), which `under-decks.map-test.ts` checks at every deck.
  Past a deck's end, where the road carrying on stands a step over the ground beside it, a wall at
  its edge stops the player from being lifted onto it (issue #300).
- **In a road tunnel** the bore walls, 1 m past its carriageway, stop anyone on foot on its floor as
  they stop a car, and open where a road on that level joins the bore (issue #268); nobody on the
  hill over the tunnel meets them, however shallow (`WALK_SINK`), but where a steep floor lies so
  near the ground that one wall cannot tell the two apart: there it holds the floor.
- Knocked down, the player cannot steer and slides to a stop (10 m/s²).
- **In a river, a stream, a lake or the sea** the player wades, slower the deeper it is (a sprint
  most of all) and pushed by the current, until the water reaches his chest or the current takes
  his feet (an adult's 1.2 m²/s of depth × speed); then he swims with the current at 0.9 m/s of his
  own (sprinting, a hard crawl at 1.4 m/s), his feet hanging 0.7 of his height under the surface,
  his level, and swims out wherever he heads. He never drowns. Knocked down in the water, the
  current takes him. The rivers' depth and current follow the rain; a lake stands still at its
  level, the sea at 0 m ([water.md](../water.md)).

## Melee

On dry ground, face a character and press **J** for a punch, then a kick, alternating left and right
hands between kicks. Press **K** for a slower, stronger punch. Hold **L** to guard from the front
and move at a reduced pace. The touch buttons do the same. With a gun in hand each of the three puts
it away first ([The gun in hand](guns.md#the-gun-in-hand)). An attack commits the character through
its wind-up and recovery. It checks for one target at contact, not when the button goes down:
stepping out of range, behind the punch, onto another level or behind a wall can make it miss.

Pedestrians remember the player who struck them. Timid pedestrians flee; brawlers press in,
while defensive fighters can read a wind-up, block or dodge it, and counter. Nearby witnesses
who see the fight may run or join on the pedestrian's side. Several can engage at once; they
give up when the player gets away, becomes unavailable or the fight goes quiet. All
pedestrians and animals can be hit, regardless of visual height. Children and elders flee
rather than retaliate, and animals use their existing flight behavior. Melee is unavailable
in a vehicle, in water or while knocked down.

Clean hits stagger and push the victim using the existing on-foot collisions. Frontal guards
reduce the damage; a dodge can avoid it. Repeated hits kill a pedestrian or animal when
their health reaches zero; they fall and do not get back up. A knocked-out player returns at the
normal map start with full health. Melee does not count toward the traffic score or leave a
blood pool. The player's health meter appears after taking damage. Health does not recover
between fights; only respawning restores it, but for the player's in a game with guns, which climbs
back to half ([Wounds and health](guns.md#wounds-and-health)).

### Strikes and fighters

`src/sim/melee.ts` holds the four strikes (`STRIKES`); steps are 1/60 s, reach is centre to centre,
and a strike hits only a target ahead of the striker (within about 52° of its facing, `faces`)
that `canReach` accepts: within 0.85 m of its level, within the reach (an animal's body radius over
0.25 m adds to it), and in sight of each other across the walk walls.

| Strike | Key | Wind-up | Recovery | Reach | Damage | Push | Stagger |
|---|---|---|---|---|---|---|---|
| left punch | J | 9 | 20 | 1.13 m | 18 | 1.9 m/s | 15 |
| right punch | J | 11 | 21 | 1.18 m | 21 | 2.2 m/s | 17 |
| kick | J | 14 | 25 | 1.4 m | 24 | 2.6 m/s | 20 |
| heavy punch | K | 18 | 31 | 1.31 m | 36 | 3.1 m/s | 24 |

- **The player's sequence** is left punch, kick, right punch, kick; the heavy punch leaves it where
  it was. Everyone starts at `FULL_HEALTH` (100), held in `Fighter`, which exists once someone is
  first hit or strikes.
- **Phases.** `CombatMove` is the wind-up, recovery, guard (24 steps, held while L is held for the
  player), dodge (16), counter (24), stagger or fall. In a wind-up and a recovery the fighter brakes
  at 35 m/s² and cannot walk; in a dodge or a stagger at 9 m/s². Guarding walks at 0.55 of the
  walking pace. A counter (a light strike) follows a victim's dodge, or a blow a pedestrian blocks.
- **A guard** facing the attacker (within about 70° of it) takes 12% of a light strike's damage and
  30% of a heavy punch's or a kick's, rounded up, and is neither pushed nor staggered unless the hit
  kills.
- **Who fights how.** Each pedestrian's fighting profile is fixed by its id: 33% timid (reaction 24
  steps), 24% brawler (16), 23% guard (7), 20% dodger (10). A guard and a dodger answer a wind-up
  they face once their reaction has passed, within the strike's reach plus 0.18 m: the guard raises
  its arms, the dodger steps aside at 2.4 m/s and counters. A brawler opens with a heavy punch 38%
  of the time. A defensive fighter waits out a wind-up rather than start a strike.
- **Grudges.** A struck pedestrian keeps a `Grudge` against the player for 7 s (420 steps) and gives
  up beyond 9 m or a level away. The one hit retaliates unless it is timid or not an adult; a
  witness within 5 m of the victim, in sight of it, retaliates 19% of the time if an adult. Everyone
  else struck or watching flees for 4 s (240 steps).
- **Falling.** At 0 health a character is `Down` and `Dead` and falls (a 4.5 s, 270-step phase) and
  does not get up; a player is brought back by `Respawn` after `WASTED`
  ([Explosions](damage.md#explosions)), which also clears `Fighter` and `CombatMove`. A struck
  animal flees for 4 s (240 steps) from the attacker.

Fighters speak Italian when a fight starts, they attack or retaliate, they take a hit, they
flee, or they win. Witnesses who flee or join can speak too. Turn on **Italian combat subtitles**
under **Settings → Gameplay** to read the same lines.

## Body dragging and Italian insults

On foot, the HUD names the people interactions in reach. Press **G** to grab or release one
pedestrian already on the ground, alive and knocked down or dead; only one relation can exist. Press **I** to insult the
nearest living pedestrian in earshot. The touch pads press the same actions. Grabbing is available
within 1.6 m and insults within 3.5 m (TUNED: a hand's reach plus one step, and conversational
distance), on one `Footing` level and with no walk wall in between: `personInReach`
(`src/sim/interactions.ts`) picks the nearest such person, for the systems and the HUD's
`PlayerView` alike, and `combatBlocksGrab` is the combat test (`GRAB_REACH`, `INSULT_REACH`). A
vehicle, committed combat wind-up, dodge or guard pose, knockdown or death makes the player unable
to begin either interaction. A fatal melee strike's short recovery pose does not hide its corpse: G
remains available immediately. Starting melee, guarding, entering a vehicle or using F releases a
held body before the action.

Standing pedestrians cannot be grabbed. `BodyDrag` belongs to the player, so a save can never hold two bodies or a duplicate relation on
the victim. The body seeks a point 1.15 m behind the player's heading at 5.2 m/s maximum, pulled
through the 12/s spring shared with normal wall collision. `walkBy` sweeps its body circle through walk walls and slides round corners; a tether over 2.8 m
releases rather than crossing a wall or teleporting. `FindFooting` keeps the body on its current
ground level after every move. A dead or downed body stays in the existing lying render pose, with
the same water and blood behaviour; a living victim on the ground struggles, cries, and tries to
escape after 6–11 s (TUNED), then runs from the player once it recovers. A knocked-down body stays
down while held and the dead never get up.

`Insulted` keeps each NPC's stable personality, offence count and previous Italian lines
(`BodyDrag` and `Insulted` are built in `src/sim/interaction-state.ts`; `BodyDrag` requires
`Player` and `Insulted` requires `Pedestrian`). Personalities are calm, annoyed, aggressive or
scared, drawn from the entity id and the look (`personalityOf`, `src/sim/npc-dialogue.ts`), so a
replay draws the same: a kid is scared 75% and calm 25%; an elder annoyed 25% and calm 75%; an
adult calm 35%, annoyed 27%, aggressive 20%, scared 18%. A calm person who is insulted a third
time answers as annoyed. The player chooses from mild, medium and
hard colloquial lines; hard lines remain off the first exchange. The shared bank is filtered by
the target: children, adult men, adult women and elders each also get lines with their own
address and wording. The NPC may ignore a first calm
provocation, look confused, back away, reply angrily or flee and call for help. A scared body
already held reacts in fright. An aggressive NPC acquires a `Grudge` from the second offence (ready
after 0.7 s, held 10 s), so the existing melee AI can warn, approach, guard, dodge or retaliate
rather than a second fight system running beside it. Every spoken line uses the existing formant
speech synthesizer, and each insult and reply is captioned by the audio director like combat lines
(when the setting is on), so only the lines actually played get a subtitle; insults add no separate
cries. The nearest-context reaction always replaces the previous visual gesture, and both actions do
not repeat the immediately previous line. `spokenAt` belongs to `Insulted`: audio notices each new
exchange once and shares one speaking turn across all targets and combat lines. If that turn is
busy, another insult still affects the NPC but does not add speech to a queue.

## Entering, stealing, carjacking, exiting

`EnterExit` (`systems/enter-exit.ts`) handles the action key (F or Enter), once per press. A
train is boarded at its cab doors ([Driving a train](trains-player.md#driving-a-train)); the rest is about vehicles:

- **Enter**: on foot and standing, the player enters the vehicle whose body is nearest, within
  2 m (`ENTER_GAP`), on his level, with no walk wall he meets on that level in between, unless it
  lies on its side or roof or is a wreck, destroyed or drowned ([Damage](damage.md#damage)), or a train's door nearer still. The
  HUD prompt uses the same test (`boardingAt`, `rail/boarding.ts`, over `vehicleInReach`), so it
  shows exactly what the key would do: `steal`, `enter` or `carjack`.
- **On his level**: the vehicle's level stands within 2 m of his `Footing` ([Footing](footing.md)),
  the rule a train's door keeps (`onOneLevel`, [On one level](damage.md#knockdowns-deaths-and-score)), so
  under the SR445's viaduct west of Gragnola, 6.07 m under its deck, he cannot take a car on the
  deck over him, nor from the deck one on the road under it. Its level is read toward him: along its
  pitch from the ground under its middle (`wheelsAt`) out to its bumper, past it rolled on
  along its heading: 1.8 m off the front bumper of the marble truck on a 40% lane (the lane down
  from Posara climbs 42.6%), the ground under its middle lies 2.36 m under his; read so, it is his.
  In a river he gets into
  a car from the water beside it, or from a bank within 2 m of its wheels
  ([water.md](../water/in-the-water.md#vehicles-in-the-water)).
- **Steal**: the first entry of any vehicle or train scores one theft and tags it `Stolen`.
  Entering it again scores nothing.
- **Carjack**: entering a traffic car removes its AI. Its driver gets out at the first free door
  as a pedestrian, on the verge on that side, and flees for 4 s. If no door is free, no driver
  appears.
- **Exit**: the player gets out at the first free door, tried in this order: left (the driver's
  side, in Italy), right, front, back. A door is free when it is clear of the walk walls a person
  meets on the level of the car's wheels, with none of them between it and the car. If no door is
  free, the player stays in. The car is left with its handbrake on.

Entering or leaving sets the player's velocity to zero. The camera's look-ahead follows velocity,
not the pose, so the hop to the seat or the door does not swing the view.
