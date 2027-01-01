# Checks: felled trees and wildfires

What guards the rules in [What a blast does to the land](../gameplay/wildfire.md) and their
[drawing](render-wildfire.md).

## The rules

- `src/sim/__tests__/felling.long-test.ts`, by trees and enclosures found on the built map
  (`vegetation.ts`, `enclosures.ts`): a blast fells the trees close to the wreck and none farther
  off, takes a fence and a hedge but no garden wall, and nothing under a bridge; a save keeps the
  trees down, and they stand again once the player is over 400 m off. `wildfire.test.ts` and
  `wildfire.long-test.ts`: the chance of catching against the fitted model's; over six seeds a fire
  on a dry meadow spreads, stays within 45 m and burns out, one on wet ground or snow barely starts,
  wind and drought carry it farther; a save plays on the same.

## The drawing

- `src/render/__tests__/felled.test.ts` and `felled.long-test.ts`: a felled tree falls away from the
  blast about its break and lies on the ground, its chunk not built again, and stands exactly as it
  did once it mends, and with its tile out of memory nothing reads the ground there.
  `wildfire.test.ts`: the flames stay on their cell and under its height, the same each time a
  moment is drawn. `src/render/blasts/__tests__/scenery.long-test.ts`: rails fly only off a fence
  the blast takes. `src/render/sky/__tests__/blast-marks.test.ts`: the burns' texture and the
  shoves' uniforms.
