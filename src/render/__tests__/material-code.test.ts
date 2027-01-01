import assert from "node:assert/strict"
import { test } from "node:test"

import { linear, Triangles } from "../geometry.ts"
import { bare, CODE, codeOf, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { append } from "../ribbons.ts"

test("a colour carries its material code: the code leaves the colour as it is, and made again it takes the new one", () => {
  const brick = made(CODE.stone, PALETTE.tileWorn)
  assert.equal(codeOf(brick), CODE.stone)
  assert.equal(bare(brick), PALETTE.tileWorn)
  assert.deepEqual(linear(brick), linear(PALETTE.tileWorn))
  assert.equal(made(CODE.clay, brick), made(CODE.clay, PALETTE.tileWorn))
  assert.equal(codeOf(PALETTE.tileWorn), CODE.plain)
  for (const code of Object.values(CODE)) assert.ok(made(code, 0xffffff) > 0, `code ${code}`)
})

test("triangles copied to another sink, one or all, take their material codes along", () => {
  const from = new Triangles(),
    to = new Triangles()
  for (const code of [CODE.gravel, CODE.paving])
    from.tri(0, 0, 0, 1, 0, 0, 0, 0, 1, made(code, PALETTE.ballast))
  append(from, to, 1)
  append(from, to)
  assert.deepEqual(
    to.code,
    [CODE.paving, CODE.gravel, CODE.paving].flatMap((code) => [code, code, code]),
  )
  assert.equal(to.position.length, 3 * to.code.length)
})
