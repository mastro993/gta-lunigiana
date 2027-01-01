// The old houses as Cesena's map draws them: Romagna's plaster and tiles, none of Lunigiana's bare stone and slabs.
import "../../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../../sim/map/index.ts"
import { PALETTE } from "../../palette.ts"
import { STONE } from "../materials.ts"
import { lookOf } from "../recipes.ts"

const { x, y } = MAP.spawns.player

test("Cesena's old houses are plastered, in several colours, and its old roofs are tiled", () => {
  const stone = new Set<number>(STONE),
    slabs = new Set<number>([PALETTE.slab, PALETTE.slabLight])
  for (const type of ["borgo", "tower-house", "palazzo", "church", "metato"] as const) {
    const looks = Array.from({ length: 200 }, (_, id) =>
      lookOf({ id, type, h: 9, z0: 0, outer: [x, y, x + 12, y, x + 12, y + 8, x, y + 8] }),
    )
    assert.ok(!looks.some((l) => slabs.has(l.roofHex)), `${type}: a roof of slabs`)
    if (type !== "borgo" && type !== "tower-house") continue
    assert.ok(!looks.some((l) => stone.has(l.wallHex)), `${type}: a wall of bare stone`)
    assert.ok(new Set(looks.map((l) => l.wallHex)).size >= 4, `${type}: walls alike`)
  }
})
