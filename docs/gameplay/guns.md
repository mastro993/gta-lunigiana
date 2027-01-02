# Guns

Guns are in development and in dev builds only: `makeRuntime`'s `gunplay` turns them on, which
`src/main.ts` sets to `import.meta.env.DEV`. Without it the player starts with none, and no step of
the game differs. A bullet wounds and kills people, animals and the player; one that ends on a
vehicle does nothing to it or to those inside yet.

## The gun in hand

A new game's player holds a **Basco 92**, loaded, with two magazines beside it (`FIRST_GUN`).
`HandleGuns` (`src/sim/systems/guns.ts`) draws it and puts it away: its key draws it, 0 goes hands
free, and a tap on LB, or on the gun's icon on a touch screen, switches between the two
([Controls](../controls.md)).

- **With a gun in hand** the mouse's left button, RT and the edge of the right touch stick fire, so
  RT and LT no longer punch and guard. J, K, L and G (B on a gamepad, Grab on a touch screen) put
  the gun away first, then do what they do hands free; a gamepad's RB does nothing.
- **It cannot be used** in the water, at the wheel, knocked down, dead or while a blow of the
  player's own is under way: it is out of hand until then (`Aiming` is there only while it can be
  used), and a reload under way is lost. At the wheel nothing draws it or puts it away. Grabbing a
  body puts it away, and it stays away until it is drawn again, which it cannot be while the body is
  dragged.
- **Reloading** moves rounds from the stock into the magazine when its time is up, and keeps those
  left in it. It starts on its key, or by itself on pulling the trigger with the magazine empty. A
  blow, a fall or putting the gun away cancels it.

## Aiming

- **The crosshair** (`src/sim/crosshair.ts`) stands under the pointer, or at the gun's range in its
  direction when the pointer is farther. The host sends the point as if it lay at the player's level
  ([Input](../architecture/host-loop.md#input)); the sim finds what the picture shows there, nearest
  the camera first: a person, an animal, a vehicle or a train drawn under the pointer, aimed at 0.6
  of its height, or the ground, up or down a slope, as far as 30 m over or under the player
  (`LEVELS`). Nobody behind a rise is taken, nor under the deck the player stands on; a deck over
  the player's own level hides nobody from the pointer. It turns red over a person whom no wall and
  no ground hides from the player, so it gives away nobody behind a house. While a hill hides the
  player, whom the see-through circle then shows, the pointer takes the ground at their level, and
  whoever it is on.
- **On a stick** it stands at full range the way the stick leans, or on the nearest person within 4°
  of it, in range, in sight and with no ground in the bullet's way. The mouse gets no help.
- **Holding the gun up** (right mouse button, LT, or the right touch stick) raises it over its raise
  time. The body turns to the crosshair and steps any way at 1.3 m/s (`AIM_SPEED`), sprint or not,
  and the view slides toward what is aimed at ([Aiming slides the
  view](../architecture/render-camera.md#aiming-slides-the-view)).
- **From the hip** the player keeps their speed, and the body turns to the crosshair for the shot
  and 0.5 s after it (`FACES_SHOT`).

## Spread

A bullet leaves anywhere inside the spread, each angle as likely (`scattered`). The ring round the
crosshair is as wide on the ground as the spread is at the crosshair's distance, so it shows where
the bullet can go. `src/sim/spread.ts` holds what opens it, over the gun's width aimed or from the
hip, never past its widest:

| Cause | Opens it by |
|---|---|
| each shot | the gun's own, closing again at its pace from 0.12 s after the last |
| moving | 1.5° at a walk for a pistol, in proportion to the speed |
| a hit taken that staggers | 3° at once, closing as a shot's does |
| swinging the aim faster than 180° a second | up to 3°, at 360° a second |
| health under 30 | 2° as long as it lasts, the hands shaking |

A swing is averaged over 0.1 s (`swung`): the pointer moves once a frame, which at 30 frames a
second is every other step. Only the turn of the aim counts, so walking past what the pointer is on
is none, nor is drawing the gun with the pointer behind the player.

## Firing

`Shoot` fires one round a press, no faster than the gun's rate, which putting the gun away and
drawing it again does not get round; a press up to 0.15 s early counts. At the edge of the touch
stick, and only there, the gun repeats at 70% of its rate. The scatter draws from a random stream of
the guns' own (`GunRng`), so a shot changes no traffic, people or weather.

## What a shot hits

A bullet lands the step it is fired ([ADR 0019](../adr/0019-bullets-land-at-once.md)). `flight`
(`src/sim/shots.ts`) runs it from the muzzle, 1.4 m over the shooter's feet, straight toward the
crosshair, its height going evenly from the one to the other and on past it, to the first thing that
stops it or the gun's range:

- **Stop it**: a house, a tree's trunk and a town's wall up to their tops; the ground, each metre on
  the level nearest the last, so a bullet fired on a deck stays over it; a bridge's parapet and a
  tunnel's wall for who is on their level; a train; a garden wall, even for a bullet that passes
  over it less than 2 m above its level, as from above that would look like a hit; and a vehicle,
  through its side or its top.
- **Do not**: hedges, fences and guard rails. Every bullet passes by a child.
- **Cover**: someone within 1 m of a garden wall fires over it, and over the pieces that carry it on
  in the same line, and so does someone beside a vehicle that stands still, unless they aim at that
  vehicle.

Each shot is a `Shot` event, with where its bullet ended and on what, which the render draws ([The
guns' fire](../architecture/render-guns.md#the-guns-fire)) and the audio plays from its muzzle
([Gunshots](../audio/host.md#gunshots)).

## Wounds and health

`Wound` (`src/sim/systems/wounds.ts`) takes each bullet's damage from the health of whoever it hit,
the same `Fighter` health blows and flames take, in the step it is fired.

- **Damage** is the gun's own up to a third of its range, and from there falls in a straight line to
  its least at full range (`damageAt`). It is rounded, and a shot's bullets count together.
- **The player** takes half, rounded down. An unhurt person dies of 3 hits of the Basco 92 close by
  and of 5 at its full range, the player of 6 and of 10.
- **A hit** pushes at 2 m/s the way the bullet went and staggers for 0.2 s (`IMPACT`, TUNED),
  guarding or not; an animal runs from the shooter for 4 s.
- **At no health** they are `Dead` and `Down` for good, over a pool of blood as if struck by a car.
  The player comes back as after a blast ([Explosions](damage.md#explosions)).

**The player's health climbs back to 50** (`Heal`; `HEALS` in `src/sim/health.ts`) at 5 a second
once 10 s have gone by without a hit, on foot or at the wheel, and no further; over 50 it stays
where it is. A blow or a flame restarts the 10 s as a bullet does. Nobody else's comes back, and in
a game without guns neither does the player's.

How they bleed is in [The blood](../architecture/render-guns.md#the-blood).

## The guns

`GUNS` in `src/sim/guns.ts` has a row for each, and `GUN_CLASSES` what a class shares. Angles are
half-widths, in degrees. The 15 rounds are the Beretta 92FS's, the gun it is modelled on; the rest
is TUNED.

| Gun | Class | Range | Damage, close and at full range | Magazine | Rate | Spread aimed, from the hip, widest | Opens a shot | Closes a second | Raise | Reload |
|---|---|---|---|---|---|---|---|---|---|---|
| Basco 92 | pistol | 25 m | 34, 20 | 15 | 300 a minute | 0.8, 3, 5 | 0.9 | 8 | 0.15 s | 1.6 s |

## Tests

`src/sim/__tests__/spread.test.ts`, `shots.test.ts`, `crosshair.test.ts`, `guns.test.ts`,
`shooting.test.ts`, `wounds.test.ts` and `guns.long-test.ts` ([Guns](../architecture/checks-sim.md#guns)).
