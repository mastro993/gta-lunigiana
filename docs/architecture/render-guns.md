# Rendering: the guns' fire and the blood

What the sim's `Shot` events show, drawn by `DrawEffects` with the
[other effects](render-effects.md).

## The guns' fire

`Gunfire` (`src/render/gunfire.ts`) draws each `Shot` within `VIEW_REACH` of the player, by sim
time:

- **A flash** at the muzzle, 0.85 m before the shooter (1.3 m for a long gun) and 0.3 m to their
  right, where the gun is, for 0.05 s, one a shot, and **a streak** from it to where each bullet or
  pellet ended, its tail catching up over 0.08 s. Both are fire's material, so they glow and bloom.
- **A hole** where it met a wall or the ground: a dark chip 0.13 m wide, two texels on foot, 3 cm
  off the face it looks out of, or lying on the ground as drawn. It goes after 60 s, as the tyre
  marks do, or when 256 newer ones are there.
- **Dust** off a wall, in the colour its debris has in a crash (`thrownBy`), and off the ground, in
  the surface's (`PUFF`), but none where water stands over it, as with a tyre's; **sparks** off a
  vehicle and a train. A heavy bullet leaves the same marks on each garden wall and vehicle it went
  through.

A launcher's shot draws the flash alone: its round flies.

The gun itself is in [A gun in hand](render-schedule.md#a-gun-in-hand).

## Rockets

`Rockets` (`src/render/rockets.ts`) draws each `Rocket` where it is between two steps: a green round
0.6 m long, larger than life as the pistols are, no nearer the shooter than 1.3 m, with a flame
behind it and a puff of smoke every metre of its way, which hangs and thins for 1–2 s after it has
burst. The burst is drawn as a wreck's ([Rendering: explosions](render-blasts.md)), its debris charred.

## The blood

`Bloodshed` (`src/render/bloodshed.ts`) draws what each `Shot` that hit a person or an animal sheds,
in `PALETTE.blood`. No setting turns it off.

- **A spray** of 12 drops leaves the far side of the body along the bullet's way, and lies where it
  lands for a second or so. How far through the body that is comes with the shot (`Ray.through`), so
  it is a person's or a cow's own.
- **On a wall** up to 2 m behind their middle, 7 rays scattered round that way each leave a ragged splat
  where they meet it (`wallBehind` in `src/sim/shots.ts`): a house's, a garden's or a town's, never
  over its top. A trunk, a parapet and a tunnel's side get none: what is drawn there is not the flat
  wall the sim has.
- **Behind a person who runs on**, a drop at each step for 20 s after the hit, lying on the ground
  as it slopes; none over water, nor once they are dead.
- Splats and drops go after 60 s in the dry, shrinking over the last quarter. Rain washes them out
  faster, in 30 s at the game's usual 2 mm/h, in 17 s in a storm's 5 (`WASH`, TUNED). The newest of
  384 takes the oldest's place.

The pool under the dead is in [Blood pools](render-schedule.md#blood-pools).

## Measured performance

On 2027-01-02, issue #414, headless Edge on a Windows PC, which drew an even 57 frames a second:

- **The blood**, in a dev build at the spawn by day, 7 s a run, two runs without any and two with
  both pools kept full (384 marks, 128 drops of spray) in turns: p95 frame 18.0–18.1 ms with it and
  18.1 ms without, the slowest 18.1–18.2 ms both ways. One `update` of the full pools takes 26 µs.
- **The production build**, which has no guns, over seven `pnpm perf` runs in turns with main's: first
  frame 0.88 s (0.87–0.94; main 0.88, 0.85–0.89), p95 frame 18 ms on both, JS heap after GC 153 MB
  (main 152).
