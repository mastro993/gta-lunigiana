/**
 * The baked lanes as the game holds them: per model, each lane's index in one table of the distinct
 * offsets, ascending (`MAP.lanes`), as the global file stores them (`./format/global-file.ts`).
 * Expanded to a double per lane they took 12.2 MB on Pontremoli's part; the indices take a byte
 * each, or two past 256 offsets. The offsets are not exact in float32, so the table stays doubles.
 *
 * @module map/lane-table
 */
import type { VehicleModel } from "../vehicles.ts"

/** A model's lanes: each lane's index in the table of offsets. */
export type LaneSlots = Uint8Array | Uint16Array

/** Every distinct lane offset, ascending, and each model's lanes as indices into it. */
export interface LaneTable {
  readonly table: ReadonlyArray<number>
  readonly slots: Readonly<Record<VehicleModel, LaneSlots>>
}

/** The offsets a byte indexes. */
const BYTE_INDICES = 256

/** `count` lanes' indices, in the narrowest array the `table` of offsets allows. */
export const newSlots = (table: ReadonlyArray<number>, count: number): LaneSlots =>
  table.length > BYTE_INDICES ? new Uint16Array(count) : new Uint8Array(count)

/** The offset of `model`'s lane `lane`. */
export const offsetAt = ({ table, slots }: LaneTable, model: VehicleModel, lane: number): number =>
  table[slots[model][lane]!]!

/** Each model's lane offsets (as `offsetAt` gives them) as a table of the distinct ones and indices into it. */
export const packLanes = (
  offsets: Readonly<Record<VehicleModel, ArrayLike<number>>>,
): LaneTable => {
  const lists = Object.entries(offsets) as Array<[VehicleModel, ArrayLike<number>]>,
    distinct = new Set<number>()
  for (const [, list] of lists) for (let k = 0; k < list.length; k++) distinct.add(list[k]!)
  const table = [...distinct].sort((a, b) => a - b),
    index = new Map(table.map((v, k) => [v, k]))
  return {
    table,
    slots: Object.fromEntries(
      lists.map(([model, list]) => {
        const slots = newSlots(table, list.length)
        for (let k = 0; k < list.length; k++) slots[k] = index.get(list[k]!)!
        return [model, slots]
      }),
    ) as Record<VehicleModel, LaneSlots>,
  }
}
