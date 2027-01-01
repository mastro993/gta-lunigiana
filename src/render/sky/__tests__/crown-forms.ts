/** How each kind narrows the crown it wears in leaf, read out of the tree shader's shape (`TREE_SEASON_SHAPE`, whose lines season.test.ts holds verbatim). */
import { SEASONAL } from "../../../sim/sky/leaves.ts"
import type { TreeKind } from "../../tree-species.ts"
import { TREE_SEASON_SHAPE } from "../season.ts"

const lineOf = (start: string): string =>
  TREE_SEASON_SHAPE.split("\n").find((line) => line.trim().startsWith(start))!
/** The share of its width each kind's crown loses at its top and at its base, in `seasonKind`'s order. */
const FORMS = [...lineOf("const vec2 form[").matchAll(/vec2\(([\d.]+), ([\d.]+)\)/g)].map(
  ([, top, base]) => [Number(top), Number(base)] as const,
)
const [above, below, high, low] = [...lineOf("vec2 past").matchAll(/\d+\.\d+/g)]
  .map(([number]) => Number(number))
  .slice(1)

/** Where the shader has a leaf of a `kind`'s crown that its model holds at `at`, its lobe's middle at `axis` (x, z): crown space. */
export const formed =
  (kind: TreeKind) =>
  (
    [x, y, z]: readonly [number, number, number],
    [ax, az]: readonly [number, number],
  ): readonly [number, number, number] => {
    const [top, base] = FORMS[SEASONAL.findIndex((seasonal) => seasonal === kind)] ?? [0, 0]
    const by = top * Math.max(0, (y - above!) / high!) + base * Math.max(0, (below! - y) / low!)
    return [x + (ax - x) * by, y, z + (az - z) * by]
  }
