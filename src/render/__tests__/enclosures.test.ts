import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { ENCLOSURE_HEIGHTS, type EnclosureKind } from "../../sim/map/kinds.ts"
import { enclosurePiece } from "../enclosures.ts"
import { emptySink } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { barrierPiece } from "../pieces.ts"
import { residentAround } from "../testing.ts"

const { x, y } = MAP.spawns.player
residentAround([{ x, y }], 100)
const PTS = [x, y, x + 12, y, x + 12, y + 8]
const KINDS = Object.keys(ENCLOSURE_HEIGHTS) as ReadonlyArray<EnclosureKind>

/** The corners of what `piece` draws in the solid layer, map x, map y and height over the terrain there, m. */
const cornersOf = (piece: ReturnType<typeof enclosurePiece>) => {
  const sink = emptySink()
  piece.draw(() => sink, 0, 1)
  const { position } = sink.solid
  return Array.from({ length: position.length / 3 }, (_, i) => {
    const [cx, h, z] = [position[3 * i]!, position[3 * i + 1]!, position[3 * i + 2]!]
    return { x: cx, y: -z, over: h - terrainY(cx, -z) }
  })
}

test("a garden wall, a fence and a hedge stand their kind's height over the terrain, or OSM's, their foot under it", () => {
  for (const kind of KINDS)
    for (const height of [undefined, 2.4]) {
      const corners = cornersOf(
          enclosurePiece({ kind, pts: PTS, ...(height === undefined ? {} : { height }) }),
        ),
        top = Math.max(...corners.map((c) => c.over)),
        // The terrain across the line may slope by a little under a wall's half thickness.
        want = height ?? ENCLOSURE_HEIGHTS[kind]
      assert.ok(Math.abs(top - want) < 0.25, `${kind}: ${top.toFixed(2)} m over the ground`)
      assert.ok(Math.min(...corners.map((c) => c.over)) < -0.2, `${kind}: its foot`)
      for (const c of corners)
        assert.ok(
          c.x > x - 0.7 && c.x < x + 12.7 && c.y > y - 0.7 && c.y < y + 8.7,
          `${kind}: a corner off its line`,
        )
    }
})

test("a fence is seen through: between its kerb and its rails nothing but posts stands", () => {
  const corners = cornersOf(enclosurePiece({ kind: "fence", pts: [x, y, x + 12, y] }))
  // The posts stand every 2 m; between them, over the kerb and under the lower rail, no corner.
  const between = corners.filter((c) => {
    const off = Math.abs(((c.x - x + 1) % 2) - 1)
    return off > 0.2 && c.over > 0.45 && c.over < 0.7
  })
  assert.deepEqual(between, [])
})

test("every kind of enclosure and the city walls have a piece, a guard rail, a cliff and a breakwater none", () => {
  for (const kind of [...KINDS, "city_wall"])
    assert.ok(barrierPiece({ kind, pts: PTS }) !== undefined, kind)
  for (const kind of ["guard_rail", "cliff", "breakwater"])
    assert.equal(barrierPiece({ kind, pts: PTS }), undefined, kind)
})
