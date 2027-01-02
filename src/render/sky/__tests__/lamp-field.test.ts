import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../../sim/map/index.ts"
import { residentAround, vectorsAround } from "../../testing.ts"
import { LampField, lampsReaching, lightOf } from "../lamp-field.ts"
import { CELL, CELLS, LAMP_UNIFORMS, PER_CELL, STREET } from "../lamp-light.ts"
import type { StreetLamp } from "../lamp-places.ts"
import { TABLE, WALL_UNIFORMS, wallsRound } from "../lamp-walls.ts"
import { streetLampOf } from "../lamps.ts"

const { x: SX, y: SY } = MAP.spawns.player
residentAround([MAP.spawns.player], 400)
const lamps = vectorsAround([MAP.spawns.player], 400).lamps.items.map(streetLampOf)

/** The lamps the shader would light map point (x, y) by, read as it reads them: their light's place. */
const read = (x: number, y: number) => {
  const { uLampCells, uLampList, uLampCorner } = LAMP_UNIFORMS,
    cells = uLampCells.value.image.data as Float32Array,
    list = uLampList.value.image.data as Float32Array,
    i = Math.floor((x - uLampCorner.value.x) / CELL),
    j = Math.floor((y - uLampCorner.value.y) / CELL)
  assert.ok(i >= 0 && j >= 0 && i < CELLS && j < CELLS, "in the window")
  const ids = [...cells.subarray(PER_CELL * (j * CELLS + i), PER_CELL * (j * CELLS + i + 1))]
  return ids.filter((id) => id >= 0).map((id) => [...list.subarray(4 * id, 4 * id + 3)])
}

const reaches = (lamp: StreetLamp, x: number, y: number): boolean => {
  const [lx, ly] = lightOf(lamp)
  return Math.hypot(lx - x, ly - y) < STREET.range
}

test("the lamp field: every lamp whose light reaches a point of a street is in the point's cell, not only the eight nearest the view", () => {
  const field = new LampField()
  field.follow(SX, SY)
  const near = lamps.filter((l) => Math.hypot(l.x - SX, l.y - SY) < 200)
  assert.ok(near.length > 8, `${near.length} lamps within 200 m of the start`)
  for (const lamp of near) {
    // Under the lantern and out in the street before it.
    for (const out of [0, 6]) {
      const x = lamp.x + lamp.nx * out,
        y = lamp.y + lamp.ny * out,
        found = read(x, y)
      for (const other of lamps.filter((l) => reaches(l, x, y))) {
        const [lx, ly, h] = lightOf(other)
        const row = found.find((r) => Math.hypot(r[0]! - lx, r[2]! + ly) < 0.01)
        assert.ok(row !== undefined, `the lamp at ${lx}, ${ly} lights ${x}, ${y}`)
        assert.ok(Math.abs(row[1]! - h) < 0.01)
      }
    }
  }
})

test("the lamp field is filled again only once the focus has moved 32 m, on the same lattice, so no lamp's light moves", () => {
  const field = new LampField()
  field.follow(SX, SY)
  const first = field.lamps
  field.follow(SX + 31, SY - 31)
  assert.equal(field.lamps, first, "held")
  const corner = LAMP_UNIFORMS.uLampCorner.value.clone()
  field.follow(SX + 40, SY)
  assert.notEqual(field.lamps, first, "filled again")
  const moved = LAMP_UNIFORMS.uLampCorner.value
  assert.ok(moved.x > corner.x && moved.x % CELL === 0 && moved.y % CELL === 0)
})

test("each lamp's row holds its own walls, the first time and once the window has moved and its lamps have other rows", () => {
  const field = new LampField(),
    tables = WALL_UNIFORMS.uLampWalls.value.image.data as Float32Array,
    own = new Float32Array(TABLE)
  for (const x of [SX, SX + 120]) {
    field.follow(x, SY)
    assert.ok(field.lamps.length > 8)
    for (const [k, lamp] of field.lamps.entries()) {
      wallsRound(...lightOf(lamp), STREET.range, own)
      assert.deepEqual(tables.subarray(TABLE * k, TABLE * (k + 1)), own, `lamp ${k}`)
    }
  }
})

test("a cell takes the lamps in reach of it, the nearest its centre first", () => {
  const lamp = (x: number, y: number): StreetLamp => ({ x, y, h: 4, nx: 0, ny: 0, kind: "pole" })
  const far = CELL + STREET.range
  assert.deepEqual(
    lampsReaching([lamp(20, 4), lamp(5, 4), lamp(far + 0.1, 4), lamp(far - 0.1, 4)], 0, 0),
    [1, 0, 3],
  )
})
