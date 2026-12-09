// The plain's canals fall to the sea (issue #21), over the tile of the Luni plain with the most
// water on it; canals.map-test.ts checks every water of the map.
import assert from "node:assert/strict"
import { test } from "node:test"

import { bedOf } from "../../water/channel.ts"
import { MAP } from "../index.ts"
import { PLAIN } from "../kinds.ts"
import { placeAt } from "../tiles.ts"
import { alongLines, plainRises } from "./canals.ts"

/** The tile at (−11500, −11500), by Fiumaretta: the Magra's last reaches and the plain's canals draining into it, 29 waters on the plain. */
const AT = { x: -11500, y: -11500 }

test("canals: the surface and the bed of the water on the plain by Fiumaretta never rise downstream, but where a road or the rail explains it", () => {
  const { vectors } = placeAt(AT.x, AT.y)
  // The beds as `bedOf` works them out now, not as the shipped map baked them (bake.map-test.ts
  // checks those are current).
  const plain = vectors.water.items
    .filter((w) => w.z.some((z) => z < PLAIN))
    .map((w) => ({ ...w, floor: bedOf(w) }))
  assert.ok(plain.length > 25, `${plain.length} waters on the plain`)
  const near = alongLines([...vectors.roads.items, ...MAP.rail], plain)
  assert.deepEqual(plainRises(plain, near), [])
})
