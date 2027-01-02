/**
 * What a blast does to the light things standing round it: it blows down every fence and hedge near
 * the wreck and fells the trees too close to it, a slighter tree from farther off. Both are a breach
 * (`breaches.ts`) that mends as a vehicle's does. A garden wall and a house stand.
 *
 * @module felling
 */
import { halfLength, offBlast, wallsAlong } from "./body.ts"
import { type Breach, breakableNear, type Felled } from "./breaches.ts"
import { heightAt, heightOf, treesIn } from "./map/index.ts"
import type { PoseValue } from "./schema.ts"
import type { VehicleModel } from "./vehicles.ts"

/** A tree `h` m tall falls within `strength` / h m of the wreck's body, never farther than `most`: 4.4 m for the woods' middle tree round Monzone (13.5 m), 2.4 for a 25 m one. TUNED. */
const FELLS = { strength: 60, most: 8 } as const
/** Fences and hedges go this far past the wreck's nose and tail, m. TUNED. */
const PAST = 3
/** A blast this far over the ground, m, or farther (on a bridge), leaves what stands there alone. */
const OVER = 4

/** How near the wreck's body a blast fells a tree `height` m tall, m. */
export const fellsWithin = (height: number): number => Math.min(FELLS.most, FELLS.strength / height)

/** Whether a blast at (x, y, z m a.s.l.) goes off near enough the ground to reach what stands and grows on it. */
export const onGround = (x: number, y: number, z: number): boolean =>
  Math.abs(z - heightAt(x, y)) < OVER

/** The ids of the trees down in `breaches`. */
export const downIn = (breaches: ReadonlyArray<Breach>): ReadonlySet<number> =>
  new Set(breaches.flatMap(({ trees }) => trees?.map(({ id }) => id) ?? []))

/** What the blast of a wreck of `model` (none: a rocket's, from a point) at `at`, `z` m a.s.l., breaks that `breaches` have not taken yet; undefined when nothing near it breaks. */
export const blownDown = (
  model: VehicleModel | undefined,
  at: PoseValue,
  z: number,
  breaches: ReadonlyArray<Breach>,
): Breach | undefined => {
  if (!onGround(at.x, at.y, z)) return undefined
  const half = halfLength(model),
    reach = half + FELLS.most,
    down = downIn(breaches),
    trees: Array<Felled> = []
  treesIn(at.x - reach, at.y - reach, at.x + reach, at.y + reach, (x, y, size, id) => {
    if (!down.has(id) && offBlast(model, at, x, y) < fellsWithin(heightOf(size)))
      trees.push({ x, y, size, id })
  })
  const r = half + PAST,
    walls = wallsAlong("drive", at.x, at.y, 0, 0, r, undefined, breaches),
    opens = breakableNear(walls, at.x, at.y, r)
  if (!opens && trees.length === 0) return undefined
  return { x: at.x, y: at.y, r: opens ? r : 0, ...(trees.length > 0 && { trees }) }
}
