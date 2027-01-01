/**
 * The wildfires as they are heard: the burning cells (src/sim/wildfire.ts) gathered by the patch of
 * ground they burn on, each patch one place to hear, so a spreading front crackles all along it with
 * no voice for every cell.
 *
 * @module audio/wildfires
 */
import { FIRE_CELL, type Fire } from "../sim/wildfire.ts"
import { groundAt } from "./ground.ts"
import type { HeardFire } from "./types.ts"

/** A patch's side, cells: 16 m. */
const PATCH = 4

/** The patches of `fire` alight at `step`, each at its middle however little of it burns, so its sound never jumps. */
export const heardFires = (fire: Fire, step: number): ReadonlyArray<HeardFire> => {
  const patches = new Map<string, { i: number; j: number; cells: number }>()
  for (const { i, j, lit, out } of fire.burning) {
    if (step < lit || step >= out) continue
    const at = { i: Math.floor(i / PATCH), j: Math.floor(j / PATCH) },
      id = `${at.i},${at.j}`,
      patch = patches.get(id)
    if (patch === undefined) patches.set(id, { ...at, cells: 1 })
    else patch.cells++
  }
  return [...patches].map(([id, { i, j, cells }]) => {
    const x = (i + 0.5) * PATCH * FIRE_CELL,
      y = (j + 0.5) * PATCH * FIRE_CELL
    return { id, x, y, z: groundAt(x, y), cells }
  })
}
