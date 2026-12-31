import assert from "node:assert/strict"
import { test } from "node:test"

import type { Road, Water } from "../../sim/map/index.ts"
import { laneOffset } from "../../sim/map/kinds.ts"
import { chunkOf, chunkRect } from "../chunks.ts"
import { emptySink, linear, type Piece, type Triangles } from "../geometry.ts"
import { roadHex, roadLines, roadPieces, waterPiece } from "../lines.ts"
import { PALETTE } from "../palette.ts"
import { residentAround } from "../testing.ts"
import { thrownSink } from "../thrown.ts"

const road = (cls: string, w: number, oneway = false): Road => ({
  id: 1,
  cls,
  w,
  surface: "asphalt",
  ...(oneway ? { oneway } : {}),
  pts: [0, 0, 100, 0],
  z: [0, 0],
})

test("roadLines: a two-way main road's dashed centre line; a oneway carriageway's lanes laid from its right edge, a motorway's shoulder solid", () => {
  assert.deepEqual(roadLines(road("primary", 7)), [{ right: 0, dashed: true }])
  assert.deepEqual(roadLines(road("trunk", 7, true)), [{ right: 0, dashed: true }])
  assert.deepEqual(roadLines(road("primary", 6.5, true)), [])
  assert.deepEqual(roadLines(road("residential", 5)), [])
  // A two-lane motorway carriageway, 10 m: the shoulder's line 2 m right of the centreline, the
  // lanes' 1.5 m left of it, and traffic driving between them.
  const motorway = road("motorway", 10, true)
  assert.deepEqual(roadLines(motorway), [
    { right: 2, dashed: false },
    { right: -1.5, dashed: true },
  ])
  const side = laneOffset(motorway)
  assert.ok(side > -1.5 && side < 2, `the lane at ${side} m`)
  // One lane, 6.5 m: the lane in the middle and its shoulder's line at its right edge, clear of a
  // truck (2.45 m wide) driving it.
  const single = road("motorway", 6.5, true)
  assert.deepEqual(roadLines(single), [{ right: 1.75, dashed: false }])
  assert.ok(laneOffset(single) + 2.45 / 2 < 1.75)
})

test("roadHex: a road is drawn as the surface the sim reads it as (`roadSurface`), each OSM tag of it alike", () => {
  const hex = (cls: string, surface: string) => roadHex({ ...road(cls, 5), surface })
  // Today's colours for the four surfaces the drawing knew.
  assert.equal(hex("primary", "asphalt"), PALETTE.asphalt)
  assert.equal(hex("path", "asphalt"), PALETTE.asphaltWorn)
  assert.equal(hex("residential", "cobblestone"), PALETTE.cobbleDark)
  assert.equal(hex("path", "pebblestone"), PALETTE.cobbleDark)
  assert.equal(hex("track", "gravel"), PALETTE.stoneLight)
  // The hard surfaces it drew as dirt (Sarzana's paving_stones), and the loose ones it did.
  assert.equal(hex("path", "paving_stones"), PALETTE.cobbleDark)
  assert.equal(hex("footway", "sett"), PALETTE.cobbleDark)
  assert.equal(hex("service", "concrete"), PALETTE.asphaltWorn)
  assert.equal(hex("residential", "paved"), PALETTE.asphalt)
  assert.equal(hex("path", "wood"), PALETTE.asphaltWorn) // a pier grips as asphalt
  assert.equal(hex("track", "compacted"), PALETTE.stoneLight)
  assert.equal(hex("path", "sand"), PALETTE.sand)
  assert.equal(hex("path", "rock"), PALETTE.cobbleDark)
  for (const surface of ["dirt", "ground", "grass", "unpaved", "sterrato", "bosco", "undergrowth"])
    assert.equal(hex("track", surface), PALETTE.dirtTrack, surface)
  // A flight of steps is stone, as an untagged one (`unpaved`) is drawn, unless its tag reads soft ground.
  for (const surface of ["unpaved", "asphalt", "cobblestone", "paving_stones", "gravel"])
    assert.equal(hex("steps", surface), PALETTE.stoneLight, surface)
  assert.equal(hex("steps", "ground"), PALETTE.dirtTrack)
})

// A straight line by Monzone station through the seam between two chunks, 100 m into each and 0.7 m
// off its 2 m sections, so a quad of a ribbon along it lies across the seam.
const SEAM = chunkRect(chunkOf(-493.8, 436.9)).maxX,
  LINE = { pts: [SEAM - 100.7, 436.9, SEAM + 99.3, 436.9], z: [260, 260] }

/** What `piece` puts in the chunk west of the seam and what that chunk's build throws away, beside the chunk's cut of the piece drawn whole. */
const westOfSeam = (piece: Piece) => {
  const west = chunkOf(SEAM - 1, 436.9),
    own = emptySink(),
    thrown = thrownSink(),
    cut = emptySink(),
    rest = emptySink()
  piece.draw((x, y) => (chunkOf(x, y) === west ? own : thrown), 0, 0)
  piece.draw((x, y) => (chunkOf(x, y) === west ? cut : rest), 0, 0)
  for (const layer of ["decal", "water"] as const) {
    assert.deepEqual(own[layer].position, cut[layer].position, `the chunk's ${layer}`)
    assert.deepEqual(own[layer].color, cut[layer].color, `the chunk's ${layer} colours`)
  }
  return { own, thrown, rest }
}
const triangles = (tris: Triangles) => tris.position.length / 9

test("roads and rivers: a chunk works out no quad it throws away but a ribbon's under painted lines, and keeps its cut", () => {
  residentAround([{ x: SEAM, y: 436.9 }], 150)
  const lane = westOfSeam(roadPieces({ ...road("residential", 5), ...LINE })[0]!)
  assert.ok(triangles(lane.own.decal) > 0 && triangles(lane.rest.decal) > 0, "a lane both sides")
  assert.equal(triangles(lane.thrown.decal), 0, "a lane's triangles thrown away")

  const river: Water = {
      id: 1,
      kind: "river",
      w: 10,
      bed: 1,
      depth: 1,
      area: [50, 50],
      floor: [259, 259],
      ...LINE,
    },
    water = westOfSeam(waterPiece(river))
  assert.ok(triangles(water.own.water) > 0 && triangles(water.rest.water) > 0, "a river both sides")
  assert.equal(triangles(water.thrown.water), 0, "a river's triangles thrown away")

  const main = road("primary", 7),
    lined = westOfSeam(roadPieces({ ...main, ...LINE })[0]!),
    [r] = linear(roadHex(main))
  const painted = ({ color }: Triangles) => color.filter((c, k) => k % 9 === 0 && c !== r).length
  assert.ok(painted(lined.own.decal) > 0 && painted(lined.rest.decal) > 0, "dashes both sides")
  assert.equal(painted(lined.thrown.decal), 0, "a painted line's triangles thrown away")
  assert.equal(
    triangles(lined.thrown.decal),
    triangles(lined.rest.decal) - painted(lined.rest.decal),
    "the ribbon under the lines, whole",
  )
})
