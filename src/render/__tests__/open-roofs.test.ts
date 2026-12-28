import assert from "node:assert/strict"
import { test } from "node:test"

import { emptySink } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { openRoofPiece } from "../open-roofs.ts"

test("an open roof draws only the surveyed surface, above and below, around its opening", () => {
  const roof = openRoofPiece({
      kind: "roof",
      level: 48.3,
      rings: [
        [0, 0, 10, 0, 10, 10, 0, 10],
        [4, 4, 4, 6, 6, 6, 6, 4],
      ],
    }),
    sink = emptySink()
  roof.draw(() => sink, 0, 0)
  const { position, normal } = sink.solid,
    area = { top: 0, bottom: 0 }
  for (let i = 0; i < position.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = position.slice(i, i + 9)
    assert.ok([ay, by, cy].every((y) => y === yOf(48.3)))
    const size = Math.abs((bx! - ax!) * (cz! - az!) - (bz! - az!) * (cx! - ax!)) / 2
    area[normal[i + 1]! > 0 ? "top" : "bottom"] += size
  }
  assert.deepEqual(area, { top: 96, bottom: 96 })
})
