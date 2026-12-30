import assert from "node:assert/strict"
import { test } from "node:test"

import { Vector3 } from "three"

import { MAP } from "../../sim/map/index.ts"
import { tileVectors, tilesOver } from "../../sim/map/tiles.ts"
import { chunkOf, chunkRect } from "../chunks.ts"
import { cityWallPiece, crossesCityWall } from "../city-walls.ts"
import { emptySink, type Sink } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { sight } from "../sightline.ts"
import { residentAround } from "../testing.ts"

const spawn = MAP.spawns.player
residentAround([spawn], 100)

/** A wall 4 m high with a right angle in it, across the seam between two chunks. */
const SEAM = chunkRect(chunkOf(spawn.x, spawn.y)).maxX,
  WALL = {
    kind: "city_wall",
    height: 4,
    pts: [SEAM - 15, spawn.y, SEAM + 9, spawn.y, SEAM + 9, spawn.y + 12],
  }

/** The corners of each triangle of `sink`'s solid layer, three space. */
const cornersOf = (sink: Sink) =>
  Array.from({ length: sink.solid.position.length / 3 }, (_, i) =>
    sink.solid.position.slice(3 * i, 3 * i + 3),
  ) as Array<[number, number, number]>

test("a city wall stands its height over the terrain on its line, its foot under it, 0.7 m thick", () => {
  const sink = emptySink()
  cityWallPiece(WALL).draw(() => sink, 0, 1)
  const corners = cornersOf(sink)
  assert.ok(corners.length > 0)
  // Along the first segment, clear of its corner's mitre: each corner 0.35 m off the line, over the ground on it.
  const straight = corners.filter(([x]) => x < SEAM + 8)
  for (const [x, y, z] of straight) {
    const over = y - terrainY(x, spawn.y)
    assert.ok(Math.abs(Math.abs(-z - spawn.y) - 0.35) < 1e-6, `${-z - spawn.y} m off the line`)
    assert.ok(Math.abs(over - 4) < 1e-6 || Math.abs(over + 1) < 1e-6, `${over} m over the ground`)
  }
  // The right angle's mitre: its outer corner √2 times as far from the line's vertex.
  assert.ok(
    corners.some(
      ([x, , z]) => Math.abs(x - SEAM - 9.35) < 1e-6 && Math.abs(-z - spawn.y + 0.35) < 1e-6,
    ),
    "the outer corner is closed",
  )
})

test("a ring's corner where its line starts and ends is mitred as any other, and it has no ends", () => {
  const { x, y } = spawn,
    ring = { kind: "city_wall", height: 4, pts: [x, y, x + 6, y, x + 6, y + 6, x, y + 6, x, y] },
    sink = emptySink()
  cityWallPiece(ring).draw(() => sink, 0, 3)
  for (const [dx, dy] of [
    [-0.35, -0.35],
    [6.35, -0.35],
    [6.35, 6.35],
    [-0.35, 6.35],
  ] as const)
    assert.ok(
      cornersOf(sink).some(
        ([cx, , cz]) => Math.abs(cx - x - dx) < 1e-6 && Math.abs(-cz - y - dy) < 1e-6,
      ),
      `the outer corner at (${dx}, ${dy})`,
    )
  // Four sides of three 2 m stretches, two faces and a top each, two triangles a face.
  assert.equal(cornersOf(sink).length, 4 * 3 * 3 * 2 * 3)
})

test("a chunk that draws only the segments reaching it gets its cut of the wall drawn whole, and the chunks together the whole wall", () => {
  const east = chunkOf(SEAM + 1, spawn.y),
    cut = (keep: (chunk: number) => boolean, k0: number, k1: number) => {
      const own = emptySink(),
        rest = emptySink()
      cityWallPiece(WALL).draw((x, y) => (keep(chunkOf(x, y)) ? own : rest), k0, k1)
      return own.solid.position
    }
  const all = cut(() => true, 0, 1),
    west = cut((c) => c === chunkOf(SEAM - 1, spawn.y), 0, 0)
  assert.deepEqual(
    west,
    cut((c) => c === chunkOf(SEAM - 1, spawn.y), 0, 1),
  )
  assert.ok(west.length > 0 && cut((c) => c === east, 0, 1).length > 0)
  assert.equal(west.length + cut((c) => c !== chunkOf(SEAM - 1, spawn.y), 0, 1).length, all.length)
})

test("a city wall between a person and the camera hides them, but not over its top nor in front of it", () => {
  // Sarzana's walls by the Cittadella: their longest straight stretch in the tile there.
  const SARZANA = { x: -13290, y: -5600 }
  residentAround([SARZANA], 600)
  let best = { length: 0, x: 0, y: 0, nx: 0, ny: 0, height: 0 }
  for (const key of tilesOver(SARZANA.x, SARZANA.y, SARZANA.x, SARZANA.y))
    for (const { kind, height = 0, pts } of tileVectors(key).barriers.items) {
      if (kind !== "city_wall") continue
      for (let k = 0; k + 3 < pts.length; k += 2) {
        const dx = pts[k + 2]! - pts[k]!,
          dy = pts[k + 3]! - pts[k + 1]!,
          length = Math.hypot(dx, dy)
        if (length > best.length)
          best = {
            length,
            x: pts[k]! + dx / 2,
            y: pts[k + 1]! + dy / 2,
            nx: -dy / length,
            ny: dx / length,
            height,
          }
      }
    }
  assert.ok(best.length > 10)
  // The camera looks square across the wall, 30° up on its left.
  const back = new Vector3(best.nx * Math.cos(Math.PI / 6), 0.5, -best.ny * Math.cos(Math.PI / 6)),
    ground = terrainY(best.x, best.y)
  /** Whether the wall stands between the camera and a point `off` m to its left, `over` m over the ground on it. */
  const crossed = (off: number, over: number) =>
    crossesCityWall(
      {
        x: best.x + best.nx * off,
        y: best.y + best.ny * off,
        h: ground + over,
        dx: back.x,
        dy: -back.z,
        dh: back.y,
      },
      5,
    )
  assert.equal(crossed(-1, 0.4), true, "behind it")
  assert.equal(crossed(-1, best.height), false, "over it")
  assert.equal(crossed(1, 0.4), false, "in front of it")
  const from = new Vector3(best.x - best.nx, ground + 0.4, -(best.y - best.ny))
  assert.equal(sight(from, back).hidden, true, "the cut's sight line meets it")
})
