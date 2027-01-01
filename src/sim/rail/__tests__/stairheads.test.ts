import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { inRings } from "../../collide.ts"
import { MAP } from "../../map/index.ts"
import { linesNear } from "../lines.ts"
import { TRAINS } from "../models.ts"
import { inHead, offHead, STAIRHEAD, stairheads } from "../stairheads.ts"

const { long, half } = STAIRHEAD

test("stairheads: how many each station has: at its mapped steps, or two between the tracks where there are none to use", () => {
  const count = new Map<string, number>()
  for (const { name } of stairheads()) count.set(name, (count.get(name) ?? 0) + 1)
  // Aulla's two and the one at the steps of its platform by the building; Santo Stefano's two, the map holding no steps there.
  assert.deepEqual(Object.fromEntries(count), {
    "Aulla Lunigiana": 3,
    Pontremoli: 2,
    "Santo Stefano di Magra": 2,
    Sarzana: 1,
    "Vezzano Ligure": 2,
  })
})

test("stairheads: each stands whole on a platform of its station, out of every train's way, and none in another", () => {
  for (const head of stairheads()) {
    for (const along of [0, long / 2, long])
      for (const aside of [-half, half]) {
        const { x, y } = inHead(head, along, aside)
        assert.ok(
          MAP.railway.platforms.some(
            (p, k) => p.name === head.name && inRings(MAP.derived.platforms[k]!, x, y),
          ),
          `${head.name} at (${x}, ${y})`,
        )
        assert.deepEqual(linesNear(x, y, TRAINS.atr220.width / 2 + 0.3), [])
      }
    for (const other of stairheads())
      assert.ok(other === head || Ops.hypot(other.x - head.x, other.y - head.y) > 2 * long)
  }
})

test("stairheads: how far someone stands off one's walls: 0 under its roof, else to the nearest wall or its mouth", () => {
  const head = stairheads()[0]!
  for (const [along, aside, off] of [
    [1, 0.5, 0],
    [-2, 0, 2],
    [long + 1, 0, 1],
    [2, half + 0.7, 0.7],
    [-3, -half - 4, 5],
  ] as const) {
    const { x, y } = inHead(head, along, aside)
    assert.ok(Math.abs(offHead(head, x, y) - off) < 1e-6)
  }
})
