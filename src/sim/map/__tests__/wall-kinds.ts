/**
 * The one list of walls (`WallList`) seen a kind at a time, and made from kinds, for the tests.
 *
 * @module map/__tests__/wall-kinds
 */
import { WALL, type WallFlag, type WallList, wallsSaying } from "../wall-list.ts"

/** The walls of `list` that say `kind`, flat (ax, ay, bx, by), and each one's level, in the list's order. */
export const wallsOf = (
  { flat, flags, levels }: WallList,
  kind: WallFlag,
): { readonly walls: Float64Array; readonly levels: Float64Array } => {
  const at = wallsSaying(flags, WALL[kind]),
    walls = new Float64Array(4 * at.length)
  at.forEach((w, k) => {
    for (let c = 0; c < 4; c++) walls[4 * k + c] = flat[4 * w + c]!
  })
  return { walls, levels: Float64Array.from(at, (w) => levels[w]!) }
}

/** One list of `walk` walls, then `drive` ones, then the `shore`'s, each stopping its kind alone; their levels, where any has one. */
export const wallList = ({
  walk = [],
  drive = [],
  shore = [],
  levels = {},
}: {
  readonly walk?: ReadonlyArray<number>
  readonly drive?: ReadonlyArray<number>
  readonly shore?: ReadonlyArray<number>
  readonly levels?: {
    readonly walk?: ReadonlyArray<number>
    readonly drive?: ReadonlyArray<number>
  }
}): { readonly flat: Float64Array; readonly flags: Uint8Array; readonly levels: Float64Array } => {
  const none = (flat: ReadonlyArray<number>) => flat.filter((_, k) => k % 4 === 0).map(() => NaN),
    said = (flat: ReadonlyArray<number>, flag: number) => none(flat).map(() => flag)
  return {
    flat: Float64Array.from([...walk, ...drive, ...shore]),
    flags: Uint8Array.from([
      ...said(walk, WALL.walk),
      ...said(drive, WALL.drive),
      ...said(shore, WALL.shore),
    ]),
    levels: Float64Array.from([
      ...(levels.walk ?? none(walk)),
      ...(levels.drive ?? none(drive)),
      ...none(shore),
    ]),
  }
}
