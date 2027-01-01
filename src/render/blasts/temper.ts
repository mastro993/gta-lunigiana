/**
 * What sets one blast apart from the next: its temper, drawn as it goes off. How big it is, whether
 * it shoots up or spreads low, which ways its fire bursts out and how much later each burst comes
 * (a second tank going up), how long it burns before it turns to soot, how dark and thick its smoke
 * is, and how many streams of earth, burning bits and small fires it has.
 *
 * @module render/blasts/temper
 */
import type { Range } from "../shards.ts"
import { between } from "../smoke.ts"

/** The ranges a blast's temper is drawn from; 1 is the middling blast the layers' numbers give. */
export const TEMPER = {
  /** Its size: how far and how big everything it throws is. */
  size: [0.72, 1.3],
  /** How much higher, and as much less wide, it shoots up: under 1 it spreads low. */
  tall: [0.72, 1.4],
  /** How fast its fire cools to soot. */
  cools: [0.65, 1.6],
  /** Share of its smoke it gives off, and how far toward the browner end of the soot its tint lies. */
  smoke: [0.55, 1],
  brown: [0, 1],
  /** The bursts its fire goes out in, and how late the ones after the first may come, s. */
  lobes: [2, 5],
  late: [-0.15, 0.32],
  streams: [8, 17],
  bits: [3, 11],
  fires: [1, 3],
} as const satisfies Record<string, Range>

/** One burst of the fireball: its heading and climb (rad), and how long after the blast it goes, s. */
interface Lobe {
  readonly heading: number
  readonly climb: number
  readonly late: number
}
/** One blast's own temper. */
export interface Temper {
  readonly size: number
  readonly tall: number
  readonly cools: number
  readonly smoke: number
  readonly brown: number
  readonly lobes: ReadonlyArray<Lobe>
  readonly streams: number
  readonly bits: number
  readonly fires: number
}

/** A whole number out of `range`, its ends included. */
const whole = (random: () => number, [least, most]: Range): number =>
  Math.min(most, Math.floor(between(random, [least, most + 1])))

/** A blast's temper, drawn from `random`. */
export const temperOf = (random: () => number): Temper => ({
  size: between(random, TEMPER.size),
  tall: between(random, TEMPER.tall),
  cools: between(random, TEMPER.cools),
  smoke: between(random, TEMPER.smoke),
  brown: between(random, TEMPER.brown),
  lobes: Array.from({ length: whole(random, TEMPER.lobes) }, (_, n) => ({
    heading: random() * 2 * Math.PI,
    climb: between(random, [0.15, 1.35]),
    // Under 0 it goes with the first: about a third of them.
    late: n === 0 ? 0 : Math.max(0, between(random, TEMPER.late)),
  })),
  streams: whole(random, TEMPER.streams),
  bits: whole(random, TEMPER.bits),
  fires: whole(random, TEMPER.fires),
})
