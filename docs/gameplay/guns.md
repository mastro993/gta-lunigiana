# Guns

Guns are in development and in dev builds only: `makeRuntime`'s `gunplay` turns them on, which
`src/main.ts` sets to `import.meta.env.DEV`. Without it the player starts with none, and no step of
the game differs. A bullet wounds and kills people, animals and the player; one that ends on a
vehicle does nothing to it or to those inside yet.

## Carrying guns

The player carries four guns (`src/sim/carried.ts`): two **small** ones, pistols, revolvers and
SMGs, in slots 1 and 2, and two **long** ones, of the other classes, in slots 3 and 4, with a stock
of ammunition for each class. A new game's player holds a **Basco 92** in slot 1, loaded, with two magazines beside it
(`FIRST_GUNS`). The long guns not in the hand show on the back.

Guns are not found on the map yet (#419). In a dev build `gta.gun(name)` gives any of them
(`basco92`, `pitone`, `basco12`, `schietti12`, `kalinka47`, `dragone`, `barile50`, `motosega42`,
`razzo7`) by one rule (`taken`):

- It takes a free slot of its size, loaded. With both full it replaces the gun in hand, if that is
  of its size, else the first of that size, and the replaced gun and its loaded rounds are gone.
- Two magazines go to its class's stock, up to the ceiling: pistol 90, revolver 36, SMG 160,
  shotgun 40, assault rifle 180, tactical rifle 60, sniper rifle 30, machine gun 300, launcher 5
  (TUNED).
- Taking a gun draws nothing; one that replaces the gun in hand is in the hand, and starts afresh.

## The gun in hand

`HandleGuns` (`src/sim/systems/handle-guns.ts`) switches between the slots and hands free
([Controls](../controls.md)). Time does not slow, and an empty slot is skipped.

- **Keys** 1–4 draw the gun of their slot and 0 goes hands free. The **mouse wheel** steps through
  hands free and the filled slots, one a notch or a trackpad's flick, however far it scrolls, sprinting or not.
- **The wheel of guns** holds the four slots and hands free round a circle. On a gamepad it is open
  while LB is held: the right stick, pushed half way or more, picks a place, and letting LB go takes
  it. A tap of 0.25 s or less with nothing picked takes what was held before, and a longer hold
  changes nothing.
- **The stick that aims also picks**, so while LB is held the gun points where it did as LB went
  down (hands free, the way they face). A stick already leaning then picks nothing until it moves:
  comes to rest, or turns 30° (`TURNED`). Once it has moved, it aims again only after coming to rest,
  or, if it is worn and rests short of the middle, once it has sprung back under a quarter tilt
  (`SPRUNG`, TUNED) and is pushed past it again, so letting LB go with it leaning toward the place
  picked does not swing the gun there. A tap with
  the stick still leaning as it was takes the last gun and aims on with it.
- **On a touch screen** a tap on the gun's icon opens the wheel, a tap on a place takes it, and
  another on the icon shuts it. While it is open every other button goes, so each place takes its tap
  over its whole area.
- **With a gun in hand** the mouse's left button, RT and the edge of the right touch stick fire, so
  RT and LT no longer punch and guard. J, K, L and G (B on a gamepad, Grab on a touch screen) put
  the gun away first, then do what they do hands free; a gamepad's RB does nothing.
- **It cannot be used** in the water, at the wheel, knocked down, dead or while a blow of the
  player's own is under way: it is out of hand until then (`Aiming` is there only while it can be
  used). At the wheel nothing switches (#418). Grabbing a body puts the gun away, and none is drawn
  while the body is dragged.
- **Another gun** is drawn down and cold: it has to be raised again.

## Reloading

Reloading moves rounds from the class's stock into the magazine, and keeps those left in it. It
starts on its key, or by itself on pulling the trigger with the magazine empty. Rounds move only as
a load completes, so one cut short loses none: switching, a punch, putting the gun away or a
knockdown cancels it. The Schietti 12 loads shell by shell, 0.5 s each, until full or the stock is
out, and a shot stops the loading.

## Aiming

- **The crosshair** (`src/sim/crosshair.ts`) stands under the pointer, or at the gun's range in its
  direction when the pointer is farther. The host sends the point as if it lay at the player's level
  ([Input](../architecture/host-loop.md#input)); the sim finds what the picture shows there, nearest
  the camera first: a person, an animal, a vehicle or a train drawn under the pointer, aimed at 0.6
  of its height, or the ground, up or down a slope, as far as 30 m over or under the player
  (`LEVELS`). Nobody behind a rise is taken, nor under the deck the player stands on; a deck over
  the player's own level hides nobody from the pointer. It turns red over a person whom no wall and
  no ground hides from the player, so it gives away nobody behind a house. While a hill hides the
  player, whom the see-through cut or the earth section then shows, the pointer takes the ground at
  their level, and whoever it is on.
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
| moving | 1.5° at a walk for a pistol, a revolver, an assault or tactical rifle and a launcher, 0.5° for an SMG and a shotgun, 3° for a machine gun and 4° for a sniper rifle, in proportion to the speed |
| a hit taken that staggers | 3° at once, closing as a shot's does |
| swinging the aim faster than 180° a second | up to 3°, at 360° a second |
| health under 30 | 2° as long as it lasts, the hands shaking |

A swing is averaged over 0.1 s (`swung`): the pointer moves once a frame, which at 30 frames a
second is every other step. Only the turn of the aim counts, so walking past what the pointer is on
is none, nor is drawing the gun with the pointer behind the player.

## Firing

`Shoot` fires one round a press, or for the Basco 12, the Kalinka 47 and the Motosega 42 for as long
as the trigger is held, no
faster than the gun's rate, which switching guns does not get round; a press up to 0.15 s early
counts. A rate between two steps takes turns, so 800 a minute is a shot every 4 and 5 steps
(`shotSteps`). At the edge of the touch stick, and only there, a gun of one shot a press repeats at
70% of its rate. The Motosega fires only standing or at a walk, never at a run. A pull of the
Schietti 12 spends one shell and sends 8 pellets, each scattered inside the spread. The scatter
draws from a random stream of the guns' own (`GunRng`), so a shot changes no traffic, people or
weather.

## What a shot hits

A bullet lands the step it is fired ([ADR 0019](../adr/0019-bullets-land-at-once.md)). `flight`
(`src/sim/shots.ts`) runs it from the muzzle, 1.4 m over the shooter's feet, straight toward the
crosshair, its height going evenly from the one to the other and on past it, to the first thing that
stops it or the gun's range:

- **Stop it**: a house, a tree's trunk and a town's wall up to their tops; the ground, each metre on
  the level nearest the last, so a bullet fired on a deck stays over it; a bridge's parapet and a
  tunnel's wall for who is on their level; a train; a person and an animal; a garden wall, even for a
  bullet that passes over it less than 2 m above its level, as from above that would look like a hit;
  and a vehicle, through its side or its top.
- **Pierced**: a bullet of an assault, tactical or sniper rifle or a machine gun goes through two
  garden walls or vehicles at most, and its damage halves at each; the third stops it. Two pieces of a wall crossed at their joint are one.
- **Do not**: hedges, fences and guard rails. Every bullet passes by a child.
- **Cover**: someone within 1 m of a garden wall fires over it, and over the pieces that carry it on
  in the same line, and so does someone beside a vehicle that stands still, unless they aim at that
  vehicle.

Each shot is a `Shot` event, with where its bullet ended and on what (a rocket's, where it was aimed), which the render draws ([The
guns' fire](../architecture/render-guns.md#the-guns-fire)) and the audio plays from its muzzle
([Gunshots](../audio/host.md#gunshots)).

## Rockets

The Razzo 7's round does not land at once: it flies, as the one entity a shot adds (`Rocket`).
`FlyRockets` (`src/sim/systems/rockets.ts`) moves it at 90 m/s (`ROCKET_SPEED`) along a line from the
muzzle toward the crosshair, scattered inside the spread like a bullet, and asks `flight` each step
what that stretch meets. It bursts on the first wall, ground, person, animal, vehicle or train, and
else where the crosshair was: 45 m takes 0.5 s. It passes by a child, and someone behind cover as a
bullet does. One the player has jumped away from goes without bursting.

The burst is a wreck's explosion, from a point instead of a body, which spares children, and a
vehicle struck takes a crash at 47 m/s ([Explosions](damage.md#explosions)). The blast kills the
shooter too when it is near.

## Wounds and health

`Wound` (`src/sim/systems/wounds.ts`) takes each bullet's damage from the health of whoever it hit,
the same `Fighter` health blows and flames take, in the step it is fired.

- **Damage** is the gun's own up to a third of its range, and from there falls in a straight line to
  its least at full range (`damageAt`), a pellet's as a bullet's. It is halved for each garden wall or
  vehicle gone through, and rounded; a shot's bullets and pellets count together.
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
half-widths, in degrees.

| Gun | Class | Range | Damage, close and at full range | Magazine | Action, a minute | Spread aimed, from the hip, widest | Opens a shot | Closes a second | Raise | Reload |
|---|---|---|---|---|---|---|---|---|---|---|
| Basco 92 | pistol | 25 m | 34, 20 | 15 | semi, 300 | 0.8, 3, 5 | 0.9 | 8 | 0.15 s | 1.6 s |
| Puledro Pitone | revolver | 25 m | 55, 34 | 6 | semi, 150 | 0.3, 3, 8 | 6 | 7 | 0.2 s | 3.2 s |
| Basco 12 | SMG | 30 m | 21, 10 | 32 | auto, 550 | 2, 3.5, 7 | 0.35 | 7 | 0.2 s | 2 s |
| Schietti 12 | shotgun | 15 m | 8 pellets of 15, 9 | 8 | semi, 120 | 4, 5, 8 | 1 | 5 | 0.3 s | 0.5 s a shell |
| Kalinka 47 | assault rifle | 50 m | 26, 17 | 30 | auto, 600 | 0.8, 4, 6 | 0.55 | 6 | 0.3 s | 2.4 s |
| Dragone | tactical rifle | 65 m | 55, 45 | 10 | semi, 120 | 0.3, 5, 8 | 2 | 5 | 0.45 s | 2.6 s |
| Barile .50 | sniper rifle | 80 m | 150, 120 | 10 | semi, 40 | 0.15, 9, 14 | 6 | 4 | 0.7 s | 3.5 s |
| Motosega 42 | machine gun | 55 m | 36, 24 | 100 | auto, 800 | 1.2, 4.5, 8 | 0.25 | 4 | 0.9 s | 5 s |
| Razzo 7 | launcher | 45 m | the blast | 1 | single, 60 | 0.5, 3, 5 | 0 | 4 | 0.6 s | 4 s |

The guns are modelled on the Beretta 92FS, the Colt Python, the Beretta PM12, the Franchi SPAS-12,
the AK-47, the Dragunov SVD, the Barrett M82, the MG 42/59 and the RPG-7. Their magazines are the
real ones': the SPAS-12's 8 is in [Franchi's manual](https://www.tiropratico.com/manuali-pdf/2015-F/Franchi%20Spas12.pdf),
the RPG-7 is loaded from the muzzle with one grenade
([US Army ODIN](https://odin.t2com.army.mil/WEG/Asset/8c30bf8ddb0219ad823b8ce4f803b5b1)), and the
Motosega's 100 rounds are two of its 50-round belts. The Basco 12's 550 and the Kalinka's 600 a minute
are the real ones', as is the Motosega's 800 with the Italian 1200 g bolt (Armi e Tiro;
it.wikipedia). Everything else is TUNED. At rest and aimed, a person 5 m off dies of 1 hit of the
Barile, 2 of the Pitone and the Dragone, 3 of the Basco 92 and the Motosega, 4 of the Kalinka, 5 of the
Basco 12, and of one pull of the Schietti 12 in at least 9 fights of 10; at 12 m the Schietti takes
3 pulls or more on average (`gun-table.test.ts`).

## Tests

`src/sim/__tests__/spread.test.ts`, `shots.test.ts`, `crosshair.test.ts`, `guns.test.ts`,
`shooting.test.ts`, `wounds.test.ts`, `carried.test.ts`, `long-guns.test.ts`, `rockets.test.ts`,
`gun-table.test.ts` and
`guns.long-test.ts` ([Guns](../architecture/checks-sim.md#guns)).
