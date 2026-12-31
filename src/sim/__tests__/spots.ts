/**
 * The spots the population and sky tests stand at, the hours and the weather the population tests
 * set, and the population tests' `share`, each shared by a test file and its `*.long-test.ts`.
 *
 * @module sim/__tests__/spots
 */
import { DAY, daysFromCivil, utcFromRome } from "../sky/calendar.ts"
import { REGIME_SPECS } from "../sky/regimes.ts"

/** Calibrated spots: the village centres, and the SR445 between Gragnola and Monzone, with no house within 140 m. */
export const GRAGNOLA = { x: -1751.2, y: 3360.4 },
  VINCA = { x: 2273, y: -2620 },
  RURAL = { x: -279, y: 3736 }
/** Fivizzano's walled centre, a town: 406 residents within 140 m. */
export const FIVIZZANO = { x: -526, y: 8474 }
/** A lane by a lone house or two, between Equi Terme and Monzone: residents nearby, none of the walk edges around it peopled. */
export const ISOLATED = { x: 1049, y: 1388 }
/** The player out of the way, in the map's empty south-west corner: Populate brings nobody near. */
export const FAR_AWAY = { x: -2800, y: -6000, angle: 0 }

/** `hour` (fractional for minutes) of `y`-`m`-`d`, Rome time, as the game clock counts it. */
export const rome = (y: number, m: number, d: number, hour: number) =>
  utcFromRome(daysFromCivil(y, m, d) * DAY + hour * 3600)
/** The busiest hour for people out (`outShare` 1), 11:00 on Saturday 24 October 2026: the residents' share alone is out. */
export const BUSIEST = rome(2026, 10, 24, 11)
/** Fine weather, the clear regime's: no rain and no storm, so the hour alone sets how many are out (`outShare`). */
export const FINE = REGIME_SPECS.clear

/** The share of `items` that pass `is`. */
export const share = <A>(items: ReadonlyArray<A>, is: (a: A) => boolean) =>
  items.filter(is).length / items.length
