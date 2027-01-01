# What a blast does to the land: felled trees and wildfires

A burning wreck that blows up ([Explosions](damage.md#explosions)) breaks the light things round it
and, on dry ground, leaves a fire that spreads. How both look is in
[Rendering: felled trees and wildfires](../architecture/render-wildfire.md).

## What falls

`blownDown` (`src/sim/felling.ts`) says what a blast takes, and `Explode` adds it to `Breaches`:

- **Trees** fall within 60 / h m of the wreck's body, h their height in metres, and never farther
  than 8 m: a 13.5 m tree, the middle one of the woods round Monzone, within 4.4 m, a 25 m one
  within 2.4. The distance is from the body, not its centre. Both values are TUNED.
- **Fences and hedges** go within 3 m of the wreck's nose and tail, as a breach a vehicle leaves
  ([Breaking a fence or a hedge](driving.md#breaking-a-fence-or-a-hedge)). A garden wall and a house
  stand.
- A wreck more than 4 m over the ground, as on a bridge, takes nothing under it.

A felled tree stops no one: its trunk's walls are gone (`unbroken`), and the tree lying there is not
a wall. It stands again, as a breach mends, once the player is more than 400 m away and no vehicle
is in the breach or where a trunk stood. A breach that took only trees has radius 0, so it opens no
fence. Saves keep both.

## Wildfires

`SpreadFire` (`src/sim/systems/wildfire.ts`) burns the ground in cells of 4 m, by the rules in
`src/sim/wildfire.ts`. Fire and burnt cells are saved (`Wildfire`).

- **Catching.** A blast lights three quarters of the cells that can burn within 4 m of the wreck's
  nose and tail, fewer the wetter the ground ((1 − wet)² of them) and none under snow. Woods, olive
  groves, scrub, meadows, grassland, parks, gardens, fields and vineyards burn. Roads, paving, sand,
  rock, water and buildings do not, so a road is a firebreak.
- **Spreading.** Every half second a burning cell may light each of its eight neighbours. The chance
  over its whole burn is the cellular model Alexandridis et al. fitted to the 1990 fire on Spetses
  (Applied Mathematics and Computation 204, 2008): 0.58 on level grass in still air, more with the
  wind, less against it, and e^0.078 times as much for each degree uphill. The land cover multiplies
  it (woods and scrub 1.4, fields 0.7), and so does the ground's dryness.
- **Dying out.** A real fire would go on for hours. Here each blast's fire has 16–26 m to go, which
  every cell it crosses spends, twice that in the worst drought (`drynessOf`), farther downwind and
  less far upwind. Grass burns 9–15 s a cell, scrub 16–26 s, woods 22–36 s. These are TUNED. A fire
  on a dry meadow is out in 15–120 s, and at most 240 cells burn at once.
- **Mending.** Burnt ground does not burn again. It is whole once the player is more than 400 m
  away. Past the reach of the map in memory nothing spreads.

## Limits

- Fire hurts nobody and lights no car: people, animals and vehicles cross it unharmed, and nobody
  reacts to it.
- Rain falling on a fire stops it spreading, as the ground gets wet, but puts out no burning cell
  early.
