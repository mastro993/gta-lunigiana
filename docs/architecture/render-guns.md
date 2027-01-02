# Rendering: the guns' fire and the blood

What the sim's `Shot` events show, drawn by `DrawEffects` with the
[other effects](render-effects.md).

## The guns' fire

`Gunfire` (`src/render/gunfire.ts`) draws each `Shot` within `VIEW_REACH` of the player, by sim
time:

- **A flash** at the muzzle, 0.85 m before the shooter and 0.3 m to their right, where the gun is,
  for 0.05 s, and **a streak** from it to where the bullet ended, its tail catching up over 0.08 s.
  Both are fire's material, so they glow and bloom.
- **A hole** where it met a wall or the ground: a dark chip 0.13 m wide, two texels on foot, 3 cm
  off the face it looks out of, or lying on the ground as drawn. It goes after 60 s, as the tyre
  marks do, or when 256 newer ones are there.
- **Dust** off a wall, in the colour its debris has in a crash (`thrownBy`), and off the ground, in
  the surface's (`PUFF`), but none where water stands over it, as with a tyre's; **sparks** off a
  vehicle and a train.

The gun itself is in [A gun in hand](render-schedule.md#a-gun-in-hand).

## The blood

`Bloodshed` (`src/render/bloodshed.ts`) draws what each `Shot` that hit a person or an animal sheds,
in `PALETTE.blood`. No setting turns it off.

- **A spray** of 12 drops leaves the far side of the body along the bullet's way, and lies where it
  lands for a second or so.
- **On a wall** up to 2 m behind them, 7 rays scattered round that way each leave a ragged splat
  where they meet it (`wallBehind` in `src/sim/shots.ts`): a house's, a garden's or a town's, never
  over its top. A trunk, a parapet and a tunnel's side get none: what is drawn there is not the flat
  wall the sim has.
- **Behind a person who runs on**, a drop at each step for 20 s after the hit, lying on the ground
  as it slopes; none over water, nor once they are dead.
- Splats and drops go after 60 s in the dry, shrinking over the last quarter. Rain washes them out
  faster, in 30 s at the game's usual 2 mm/h, in 17 s in a storm's 5 (`WASH`, TUNED). The newest of
  384 takes the oldest's place.

The pool under the dead is in [Blood pools](render-schedule.md#blood-pools).
