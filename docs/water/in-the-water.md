# People, animals and vehicles in the water

## People and animals in the water

`Wade` (before the movement systems) gives every person on foot and every animal standing in a
river, a stream, a lake or the sea the saved `InWater` component, `swimming` once it is off its
feet, and takes it away on dry ground.

### On a bridge or under it

A body not yet in the water stands on its own level, its `Footing` (`waterUnder`): on a bridge's
deck when it is within 1 m of the deck's edge (a walker keeps inside its railings, but the deck
holds who is knocked past them) and its feet stand within `ONE_LEVEL` (2 m) of the deck, so a bridge keeps it dry; on
the bank under the deck, the ground at the terrain's level, so it wades into the river there and one
keeping out of the water stops at its edge. One whose feet stand 2 m or more off both, on another
level (the lower of two decks, a motorway tunnel under a stream), is not in the water. One already
in the water stands on the terrain under any bridge and swims under it.

### Off its feet

**Off its feet** (`swept`, `swim.ts`): when the water reaches 0.7 of its height (an adult's
chest, Cox et al.'s 1.2 m for adults) or the depth × speed passes its hold (`holdOf`). Cox, Shand
and Blacka (2010, Australian Rainfall and Runoff Revision Project 10, as WRL Technical Report
2014/07 reports them) find most adults lose their footing at 1.2 m²/s; the hold scales with
height × mass (a person's mass at a BMI of 24.5), so a 1.2 m child keeps it to 0.39 m²/s, their
0.4 for children. An animal's height is its shoulder's (`FAUNA`: a dog 0.55 m, a cat 0.25, a cow
1.4, a pig 0.7) and its mass its species' × size³; none stands more than an adult. Back on its
feet only under 0.85 of either.

### Afloat

**Afloat** (`feetAfloat`, `swim.ts`): a swimmer's footing, the level it meets cars and others at
and the camera stands at, is where its feet hang, 0.7 of its height under the surface (the depth
that lifts it off them), never under the bed; wading, it is the bed (`FindFooting`). So in deep
water it meets a car afloat beside it: in Lago Fario's 2.94 m the player's feet hang 1.25 m under
the surface, 1.69 m over the bed, and a Panda afloat beside him, its wheels' ground 2.38 m over
the bed, is 0.69 m from them. While a swimmer's level was the bed, a car afloat in water deeper
than about 2.4 m stood more than 2 m over it, out of reach, and drifted through every swimmer
there, and the camera, which stands at the player's footing, looked at the bed under him: 2 km
off Marinella's beach, 9.9 m under the surface, with the swimmer 215 px up the 720 px screen.

### Wading

**Wading** (`waterVelocity`): toward where it wants to go at its walking speed × (1 − 1.15 ×
depth × 1.75 / height), at least a quarter (knee-deep water, 0.35 m, slows an adult by about
two fifths: trials of 188 people in "Impacts of water depth on pedestrian speed, gait, and
stability", Acta Polytechnica CTU Proceedings, found 39 % for men and 45 % for women), plus the
current × (depth × speed / hold)², so the push grows toward the footing's loss. Running is
slowed more (`wadingSpeed`): the legs' drag grows with the square of their speed, so whatever a
body wants past a walk (1.4 m/s) fades out by the time the water reaches its knees (0.28 of its
height; estimates). In 0.15 m of water the player walks at 1.62 m/s (2.2 dry) and sprints at
3.5 (5.5 dry); by the knees a sprint is a wade.

### Swimming

The velocity closes on the current plus a stroke along the keys (time constant 0.5 s): an adult 0.9
m/s, a child 0.6, an elder 0.7, the player sprinting 1.6 times that (estimates: an unhurried
breaststroke near 2 minutes per 100 m). An animal paddles at its species' speed (a dog 0.9, a cat
0.4, a cow 0.6, a pig 0.5 m/s, estimates). The down and the dead float where the current takes them.

### Never drowning

Swept far, the player swims out wherever he heads; there is no breath or stamina. Put in the sea
south of Marinella's beach on the retired coast test region, at (−9072, −14600), 1,349 m from the
coastline over 9.4 m of water, and heading north, the player swims 1,626 m in 1,807 s (0.9 m/s),
finds his feet 1.06 m deep, wades the last 39 m in 99 s and walks out at 1,906 s, 32 minutes of
play.

### Keeping out by choice

**Keeping out by choice** (`walkDry`). People and animals keep to the walk walls they meet on
their footing's level like the player, but one still dry takes no step into the water unless it
flees: it stops at the water's edge where the level stands now, so a rising river pushes it back
and it can walk off a river's dry gravel bed. In the water, they carry on as they were where it is
slack and below their knees (under 0.3 of their height deep and 0.25 of their hold), so a cow
wades a trickle to its pasture; deeper or faster, they head square across for the nearer bank. A
witness in the water never stays by a body: it runs
([gameplay.md](../gameplay/people.md#witnesses-and-the-dead)).

## Vehicles in the water

A vehicle standing in a river (`waterAround`, the water over the ground its wheels stand on; none
for one in a road tunnel, nearer its floor than the ground over it, whatever runs on the hill:
`waterOver`) is buoyed and dragged by it in its body's own physics (`integrate`,
`src/sim/dynamics.ts`), each quarter of its underbody by the water over that quarter:

- **Buoyancy**: half the body box under the water buoys it (`SEALED`, the air its cabin holds).
  WRL Technical Report 2017/07 (UNSW Water Research Laboratory) floated a 1.0 t Toyota Yaris in
  0.6 m of still water and a 2.4 t Nissan Patrol in 0.95 m; their wheels come off the ground once
  the body has risen by its springs' sag (about 0.1 m), and half the box over the floor then
  floats both (the Yaris's 0.3 m of a 3.9 × 1.7 m box, 1.0 t; the Patrol's 0.55 m of a 4.97 ×
  1.94 m box, 2.65 t). A Panda keeps its four wheels down in 0.3 m of still water and floats in
  0.7 m. As the water lifts the body the springs unload, and the tyres lose their grip with them.
- **Drag**: the current against the side and end the submerged body shows it, drag coefficient
  1.1 (a bluff box), and the water damps the body's rise and fall.
- **Ploughing**: each wheel drags through the water over the ground under it, its tread end-on
  and the wetted segment of its side sideways (drag coefficient 1, an estimate), so shallow water
  the body never touches still slows a car hard: tread widths are each model's stock tyre's (a
  Panda's 175/65 R14, an Ape's 4.00-10, the truck's 315/80 R22.5, a Giulia's 225/55 R17). Coasting
  in at 10 m/s, a Panda is down to 6.5 m/s after a second in 0.15 m of still water and 3.6 in
  0.3 m (9.8 dry); the laden truck to 9.5 and 9.2.
- **Drowning**: water over the engine's air intake (`drowns`) drowns it for good, running or not
  (hydrolock, `Damage.drowned`): the vehicle is a wreck, its engine dead in the water and out of it
  ([Damage](../gameplay/damage.md#what-a-crash-costs-and-what-it-shows)). The intake stands at 0.6
  m over its wheels' ground in a Panda, 0.45 in an Ape, 0.55 in a Giulia, and at 2.4 m in the
  truck's stack (estimates from each model's layout). A car floats before still water reaches its
  intake: settled in still water of any depth, a Panda stands at most 0.54 m deep over its wheels'
  ground, an Ape 0.40, a tractor 1.18, while the truck stays on the bed and drowns past 2.4 m. So
  a car drowns where it plunges in, or where the water rises over it faster than it floats up.
  Driven off Lago Fario's west shore at (−4351, 5030), throttle held, a Panda floats on with its
  intake dry at 3–10 m/s and drowns at 15 and 20 m/s (0.64 and 0.71 m over its wheels' ground). The
  Lucido rising from its mean to a spate round a parked Panda drowns it if the rise takes a second
  or less, as at the clock's fastest rates, but not over 10 s. A vehicle frozen beyond the
  player's reach cannot float up, so on its first step back in reach `VehiclePhysics` lifts it
  onto the water risen round it meanwhile, upright, level and still, at the depth it floats
  (`afloat`, `floatDepth`: the water holding up its mass by the sealed half of its box under the
  surface, 0.53 m over a Panda's wheels' ground), before reading its intake: a Panda left in the
  Lucido while it rose to a spate comes back afloat, 0.53 m deep where its intake is at 0.6. The
  truck, too heavy to float, stays on the bed, and a vehicle on its side or roof as it lies.
- **No sleeping**: a vehicle at rest in a river within 500 m of the player along both axes is never
  put to sleep, so a rising flood floats a parked car off. In the Lucido below Monzone a parked
  Panda holds at the mean flow and is carried off downstream in a spate. Farther off a vehicle
  stands frozen, so a
  flood does not move it until the player comes near
  ([gameplay.md](../gameplay/driving.md#vehicles-far-from-the-player)).

- **Getting in** keeps to the player's level
  ([gameplay.md](../gameplay/player.md#entering-stealing-carjacking-exiting)):
  the ground under the car's wheels within 2 m of his `Footing`, which wading is the bed and
  swimming where his feet hang (0.7 of his height under the surface). A
  car standing on the bed is in reach from the water beside it, and from the bank where that stands
  within 2 m of the bed under it: 0.6 m off the side of a Panda at the water's edge, every 4 m along
  both banks of Lunigiana's water where no walk wall lies between, at nearly every place by the
  rivers and the streams. From a
  steeper bank the player wades down to it. Afloat, its wheels' ground rises with the water, 1.98 m
  over the bed for a Panda in 2.5 m of still water and 2.11 m for an Ape (the truck stays down in
  3.5 m), so a swimmer gets into a car afloat in water of any depth, a car on the bed only while
  his feet hang within 2 m of its wheels' ground.
- **Touching** keeps to the same level ([gameplay.md](../gameplay/damage.md#knockdowns-deaths-and-score)): a
  car afloat strikes or shoves a wader or a swimmer where its wheels' ground stands within 2 m of
  their footing, in water of any depth.

AI drivers keep to their lanes; a car shoved into a river is carried off like any other.

## Walls

Water stops neither feet nor wheels. The map build traces the water's cells (within max(w/2, 2) m
of a centreline, and the lakes', river polygons' and the sea's cells, not on a road, but a sea
cell whose ground at its centre stands over 0 m: a breakwater's rock raised in it, a shore cell's
dry half) as their own walls, the shore, and `wallsNear` answers four kinds:

| Kind | Walls | Who keeps to them |
|---|---|---|
| `walk` | buildings, slopes over 35°, cliffs, walls, the play area's outline, trunks, the low space under a road deck (on the ground's level, under 1.8 m of headroom) | everyone on foot and every animal |
| `land` | `walk` and the shore | where people and animals spawn; a follower's way to its leader |
| `drive` | `walk`'s but those under the decks, slopes over 25° off the roads, guard rails, the breakwaters' and groynes' outlines, parapets (on their deck's level), the low space under a road deck (on the ground's level, under 2.65 m of headroom), road-exit caps | every vehicle's physics |
| `traffic` | `drive` and the shore | AI drivers' lanes (`fitLanes`), where vehicles spawn |

Traffic's dead ends and the spawns are worked out against the water's edge, as before, so the road
graph, the parked spots and the player's spawn are the same; a parked car's box and the player's
spawn also keep out of the lakes, the river polygons and the sea, whose shore opens where a road
runs beside them, and a parked car off a beach's sand.
