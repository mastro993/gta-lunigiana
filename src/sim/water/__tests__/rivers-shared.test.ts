import assert from "node:assert/strict"
import { test } from "node:test"

import { emptied } from "../../map/__tests__/tile-kit.ts"
import { TILE } from "../../map/index.ts"
import { poolsAt } from "../rivers.ts"
import { assertPoolsAlone } from "./pools.ts"

/** A point of each of the two tiles the Tassonaro's polygon by Argigliano lies in, and its index. */
const twoTiles = () => {
  emptied()
  const from = [4343, 3873] as const,
    { id, rings } = poolsAt(...from).find((p) => p.kind === "river")!,
    tileOf = (x: number, y: number) => `${Math.floor(x / TILE)}_${Math.floor(y / TILE)}`,
    [ring] = rings
  for (let k = 0; k < ring!.length; k += 2) {
    const to = [ring![k]!, ring![k + 1]!] as const
    if (tileOf(...to) !== tileOf(...from)) return { id, from, to }
  }
  throw new Error("the polygon lies in one tile")
}

test("rivers: a river polygon is worked out once for the tiles that hold it, the same whichever came first, and let go with the last of them", () => {
  const { id, from, to } = twoTiles(),
    riverOf = (at: readonly [number, number]) => poolsAt(...at).find((p) => p.id === id)!
  for (const [first, second] of [
    [from, to],
    [to, from],
  ] as const) {
    emptied()
    const made = riverOf(first)
    assert.equal(riverOf(second), made, "the first tile's, not one of its own")
    for (const at of [first, second]) assertPoolsAlone(...at)
    // Dropped, both: nothing keeps it, and the next tile works it out afresh.
    emptied()
    assert.notEqual(riverOf(second), made, "let go with the last tile that held it")
  }
})
