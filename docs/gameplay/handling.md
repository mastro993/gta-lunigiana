# Driving: handling presets and knobs

## Handling

The handling is 16 knobs over the vehicles' real data that make driving easier or harder: each is
a multiplier (×) of the real value, a share from 0 (none) to 1 (real), or an on/off switch
(`HANDLING` in `src/sim/handling.ts`). At every knob's real value (`REAL_HANDLING`) each vehicle
drives as its data says. Three presets set every knob at once ([Presets](#presets)), and a new
game starts on Balanced (`DEFAULT_HANDLING`).

- **Every vehicle**: one handling applies to every vehicle on the map, the player's, parked and
  traffic alike. `tuned` applies the knobs that are part of a vehicle's data to its spec, and
  `rigFor` (`src/sim/chassis.ts`) adds the surface grips, the weight transfer and the steering.
- **Traffic keeps its real comfort**: the traffic AI keeps the sideways acceleration it takes a
  curve at and the lean at which it stops ([Traffic AI](traffic.md)) from the real rigs
  (`RIGS`), so it drives no faster where a knob adds grip and no slower where one takes it away;
  it reads only how far the physics will turn its wheels (`comfortSpeed` steers with `rigFor`),
  so at steering at speed ×2 it slows to the same comfort rather than corner twice as hard. Its
  caution on wet and snowy roads does follow a knob, the weather grip loss: it drives as carefully
  as the grip that knob leaves, as a real driver feels the road.
- **Saved**: the `Handling` resource is part of the saved world, so a restored snapshot or a
  replay drives with the handling it was played with.
- **Set from the settings and the debug menu**: the player picks a preset in the game settings
  (Esc, Gameplay, "Vehicle physics"), in every build; the dev-only debug menu (P, or the Debug
  button beside the Ritmo monitor) has the same presets and every knob (see
  [architecture.md](../architecture/hud.md)). Each change is a `SetHandling` request, which
  `ApplyHandling` keeps inside the knob's range (a switch to 0 or 1) and drops when it is not a
  number. The choice persists in the browser (`localStorage`), so a reload keeps it, and a mix of
  knobs set by hand that matches no preset shows as Custom in both.

### Presets

Each preset (`HANDLING_PRESETS` in `src/sim/handling.ts`) sets all 16 knobs; their values are
the Simulation, Balanced and Arcade columns of the [knob table](#knobs).

- **Simulation** (`REAL_HANDLING`): the real data. Cars slide on gravel, grass, wet roads and
  snow, wheels lock and spin without driver aids, and the Ape and the laden truck roll over in
  sharp turns.
- **Balanced**, a new game's (`DEFAULT_HANDLING`): in the middle. A little more grip, power,
  braking and steering, ABS and traction control on every vehicle, half the off-road grip loss and
  0.6 of the weather's, less weight transfer and stiffer bars: the Panda and the Giulia stay upright
  in corners, while the Ape still tips in a hard handbrake turn and the laden truck at full lock
  from 84 km/h.
- **Arcade**: pure fun. Twice the grip, off the road too (no off-road loss), rain and snow taking
  0.3 of what they really take, two and a half times
  the power and the brakes, razor-sharp steering, and the two assists no real car has at full: the
  stability assist keeps a car on the line it steers (full lock held 5 s at 100–160 km/h slides a
  Giulia or a Panda at most 4°, and a Giulia floored at full lock circles at 128 km/h), and
  self-righting rolls a vehicle left on its side or roof back onto its wheels. Nothing rolls over
  in a turn. Less weight transfer leans a vehicle further on a side slope: an Ape crawling across
  a grass bank at 2 m/s stays upright up to 45% on Balanced and 75% on Simulation, and on Arcade
  to 75% because self-righting catches it (50% without).

What each preset drives like, measured with `drive` (`src/sim/testing.ts`) on flat test ground
and asphalt unless named; `src/sim/__tests__/handling.test.ts` pins the Panda's quicker 0–100 km/h and
shorter gravel stop from preset to preset, which vehicles roll over on which, and Arcade's
half-second tap. Top speed is the speed after 180 s floored; a lateral g is the steady sideways acceleration at full lock held
at 15 m/s; a rollover is the lowest speed a vehicle set going at 15–120 km/h, in 3 km/h steps,
tips over from, at full lock held for 10 s or in a handbrake turn (the Ape is set going faster
than it can drive):

| Model | Case | Simulation | Balanced | Arcade |
|---|---|---|---|---|
| `panda` | 0–100 km/h | 12.6 s | 10.9 s | 5.2 s |
| | top speed | 164 km/h | 176 km/h | 182 km/h |
| | stop from 100 km/h, asphalt | 42.4 m | 38.0 m | 20.9 m |
| | stop from 100 km/h, gravel | 68.4 m | 47.0 m | 20.9 m |
| | stop from 50 km/h, asphalt: dry / fully wet / packed snow | 10.8 / 14.2 / 33.2 m | 9.6 / 11.3 / 16.0 m | 5.4 / 5.8 / 6.7 m |
| | after 10 s floored up a 15% grass bank | 0.0 m/s | 14.9 m/s | 31.6 m/s |
| | lateral g | 1.01 | 1.06 | 2.08 |
| `carabinieri` | 0–100 km/h | 6.5 s | 5.8 s | 3.1 s |
| | top speed | 243 km/h | 260 km/h | 357 km/h |
| | stop from 100 km/h | 39.4 m | 35.8 m | 19.8 m |
| | lateral g | 0.99 | 1.11 | 2.26 |
| `ape` | 0–30 km/h | 16.9 s | 13.5 s | 5.7 s |
| | top speed | 41 km/h | 45 km/h | 47 km/h |
| | stop from 40 km/h | 9.6 m | 8.4 m | 4.4 m |
| | lateral g | 0.70 | 0.74 | 1.09 |
| | rolls over at full lock from | 78 km/h | 90 km/h | never |
| | rolls over in a handbrake turn from | 39 km/h | 42 km/h | never |
| `truck` | 0–50 km/h | 15.1 s | 13.4 s | 8.1 s |
| | top speed | 90 km/h | 90 km/h | 90 km/h |
| | stop from 90 km/h | 56.9 m | 49.9 m | 25.5 m |
| | lateral g | 0.55 | 0.54 | 0.95 |
| | rolls over at full lock from | 57 km/h | 84 km/h | never |

The Panda and the Giulia roll over in neither test on any preset, nor the truck in a handbrake
turn; on Arcade nothing does, and on Balanced the Ape's full-lock rollover lies beyond its top
speed.

### Knobs

The knobs, in the menu's order and groups (Tyres; Engine and brakes; Driving aids; Steering;
Body and suspension), with each preset's value. Multipliers and shares move in steps of 0.05.

| Knob | Key | Range | Simulation (real) | Balanced (new game) | Arcade | Changing it |
|---|---|---|---|---|---|---|
| Tyre grip | `grip` | 0.5–2.5 × | 1 | 1.1 | 2 | every tyre's grip on every surface: higher corners faster, stops shorter and slides less, but lets a tall vehicle corner hard enough to roll over (a Panda held at full lock tips from 36 km/h at ×1.1 once held for 30 s, 41 km/h within 5 s, and from 24 km/h at ×1.5), so lower the weight transfer with it (at 0.5 none of the four tips at full lock at ×1.5); lower slides and spins sooner |
| Off-road grip loss | `looseGround` | 0–1 | 1 | 0.5 | 0 | how far every surface but asphalt (stone, gravel, dirt, grass, leaves, sand) differs from it in grip, sliding friction and rolling resistance; at 0 every surface drives like asphalt |
| Weather grip loss | `weatherGrip` | 0–1 | 1 | 0.6 | 0.3 | how much wet ground and snow cover take from every tyre's grip ([Surfaces](driving.md#the-body)): at 1 a wet road keeps 0.72 of its dry grip and packed snow 0.27, so stops are longer, corners slower and the lock at speed smaller; at 0 every vehicle drives as on a dry day whatever the weather. The traffic AI drives as carefully as the grip it leaves |
| Engine power | `power` | 0.5–4 × | 1 | 1.15 | 2.5 | every engine's torque and power: harder acceleration where the tyres can take it (else the driven wheels spin), steeper climbs and a higher top speed; the truck's limiter still holds it to 90 km/h |
| Brake power | `brakes` | 0.5–4 × | 1 | 1.15 | 2.5 | the brakes' force: higher stops shorter until the tyres' grip runs out, lower stops longer |
| Air drag | `drag` | 0–2 × | 1 | 0.9 | 0.6 | air resistance: lower raises the top speed and coasts further, higher holds a vehicle back at speed |
| ABS on every vehicle | `abs` | off, on | off (each vehicle's own) | on | on | on: no vehicle's brakes lock its wheels, so it still steers braking hard (the Ape and the tractor have no ABS of their own); the handbrake still locks the rear wheels |
| Stability assist | `stability` | 0–1 | 0 (off) | 0 | 1 | an assist no real car has: it turns a sliding car's yaw back toward the line it steers (the steered yaw rate, v · tan(steer) / wheelbase, capped at what the tyres' grip can turn the path at) and damps the rear axle's sideways slide (not the centre of mass's, which a clean turn has too); at 1 a car holds the line it steers and does not spin (a Panda tapped to full lock at 160 km/h off the throttle, which spins round at 0; on Arcade, full lock held 5 s at 100–160 km/h slides a Giulia or a Panda at most 4°), except while the handbrake is held, so a handbrake turn swings it round exactly as without it; off in the air and under 2 m/s |
| Self-righting | `selfRighting` | off, on | off | off | on | on: a vehicle lying on its side or roof, or rolling up onto some of its wheels, tilted more than 25° and nearly stopped (under 3 m/s), rolls back onto its wheels by itself, hopping off its roof: every model from its side in 0.3 s and from its roof in about 1.1 s on flat ground, and the laden truck across a 20% slope too, without falling back; an overturned vehicle asleep wakes for it; a wreck, destroyed or drowned, stays where it lies ([Damage](damage.md#damage)) |
| Traction control on every vehicle | `traction` | off, on | off (each vehicle's own) | on | on | on: no vehicle spins its driven wheels; the engine gives only what the tyres can take and leaves them grip to corner (only the truck, the Giulia, the Duster, the Tipo SW, the van and the bus have it of their own) |
| Steering at speed | `steering` | 0.5–2.5 × | 1 | 1 | 2 | how far the wheels turn at speed, where the lock shrinks to what the grip (the weather's included) and the tipping point allow (full lock at walking pace stays): higher turns tighter but slides or tips sooner, lower is steadier |
| Steering speed | `steeringRate` | 0.5–4 × | 1 | 1.4 | 3 | how fast the wheels turn toward the keys (2.5 rad/s) and back to straight (4 rad/s): higher reacts at once but is twitchy, lower is smoother but slower |
| Weight transfer | `weightTransfer` | 0–1 | 1 | 0.8 | 0.4 | how much cornering, braking, accelerating and a crash's sideways shove tilt the body onto its outer, front or rear wheels (the lever of the tyres' forces about the centre of mass): lower keeps the body flatter and the grip even; at 0 none of them tips a vehicle over, though a jump or a side slope still can, and a side slope leans it further (with no lever the tyres no longer hold the body up against it: an Ape parked across a 40% slope leans about 38° at 0 against 23.5° at 1) |
| Anti-roll bars | `antiRoll` | 0–3 × | 1 | 1.3 | 2.5 | the bars that share the load between an axle's left and right wheels: stiffer leans less and, on four wheels, resists tipping (the Ape's only bar is at the rear, and stiffer tips it a little sooner), softer leans more and keeps the wheels on the ground over bumps |
| Suspension stiffness | `stiffness` | 0.5–2 × | 1 | 1.1 | 1.5 | the springs' stiffness (the ride frequency goes as its square root): stiffer leans, dives and bottoms out less, softer soaks up bumps but wallows and dives |
| Suspension damping | `damping` | 0.3–2 × | 1 | 1.2 | 1.8 | the dampers: higher settles the body at once after a bump or a landing, lower lets it bounce |

#### The assists

The two assists are `steadying` and `righting` in `src/sim/assists.ts`, which `integrate` applies
with the tyres' and the body's forces each substep:

- **Stability assist.** It pulls the yaw rate toward the steered one at 6/s and the rear axle's
  sideways speed toward none at 4/s, both times the knob's share, the sideways push at most the
  vehicle's weight. It does nothing in the air (fewer than two wheels down), under 2 m/s, or while
  the handbrake is held.
- **Self-righting.** A vehicle on the ground but not on all its wheels, tilted more than 25° (up
  axis's cosine under 0.9), and slower than 3 m/s, has its roll and pitch rates turned toward
  upright at up to 2.5 rad/s (slower within 2 rad of upright, in proportion to the angle left, at a
  gain of 30/s); on its roof it hops up at 1.5 m/s so the roof's edge does not hold it.

#### Measured effects

What one knob changes, measured with `drive` (`src/sim/testing.ts`: `advance` alone, flat test
ground and asphalt unless named, no walls), the scenarios of `src/sim/__tests__/handling.test.ts`:

| Knob | Case | Real | Changed |
|---|---|---|---|
| Tyre grip 1.5 | a Panda's stop from 100 km/h on gravel | 68.4 m | 47.7 m |
| Off-road grip loss 0 | a Panda floored for 10 s up a 15% grass bank | 0.0 m/s | 16.2 m/s |
| Weather grip loss 0 | a Panda's stop from 50 km/h on packed snow (on a fully wet road) | 33.2 m (14.2 m) | 10.8 m, as dry (10.8 m) |
| Weather grip loss 0 | a Panda's road-wheel angle after 0.5 s of full left at 15 m/s on packed snow | 5.9° (0.66 of dry) | 8.9°, as dry |
| Engine power 2 | a Panda floored from 20 m/s, 5 s on | 25.4 m/s | 32.1 m/s |
| Brake power 0.5 | a Panda's stop from 100 km/h | 42.4 m | 72.0 m |
| Air drag 0 | a Panda coasting from 30 m/s, 5 s on | 27.2 m/s | 28.8 m/s |
| ABS on | an Ape braking from 11 m/s: steps of the first 2 s (120) with a locked wheel | 17 | 0 |
| Traction control on | a Panda floored from rest on gravel: steps of the first 2 s (120) with a wheel spinning | 120 | 0 |
| Steering at speed 2 | a Panda's road-wheel angle after 1 s of full left at 20 m/s | 7.1° | 14.4° |
| Steering speed 2 | a standing Panda's road wheels after 5 steps (1/12 s) of full left from straight | 11.9° | 23.9° |
| Weight transfer 0 | an Ape's handbrake turn at 11.5 m/s | tips over | stays upright |
| Anti-roll bars 3 | a Panda's lean 2.5 s into a corner at 14 m/s, steering 0.6 | 3.0° | 1.5° |
| Suspension stiffness 2 | a Panda's deepest dive braking hard from 20 m/s | 3.5° | 1.7° |
| Suspension damping 2 | a Panda dropped 0.3 m onto its wheels: still (under 1 cm/s) after | 1.7 s | 0.8 s |
| Stability assist 1 | a Panda tapped to full lock for 0.5 s at 160 km/h, off the throttle | spins round | holds its line |
| Self-righting on | a Panda left on its roof | stays there | on its wheels after 1.1 s |

## Horn and siren

H sounds the car's horn while held, from the driver's seat only: on foot, or in a wreck, destroyed
or drowned ([Damage](damage.md#damage)), it does nothing. In the Carabinieri Giulia each press of H turns the two-tone
siren on or off instead; the siren stops when the player gets out or the car is wrecked. Neither
has a gameplay effect: nobody gets out of the way. The `horn` binding is read only by the audio
host ([audio.md](../audio.md)); the people and cows that react to a horn react to the traffic AI's
`Honk` events ([Reactions](people.md#reactions), [Animals](animals.md)).
