import assert from "node:assert/strict"
import { test } from "node:test"

import { linear } from "../geometry.ts"
import { bare, CODE, codeOf, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"

test("a colour carries its material code: the code leaves the colour as it is, and made again it takes the new one", () => {
  const brick = made(CODE.stone, PALETTE.tileWorn)
  assert.equal(codeOf(brick), CODE.stone)
  assert.equal(bare(brick), PALETTE.tileWorn)
  assert.deepEqual(linear(brick), linear(PALETTE.tileWorn))
  assert.equal(made(CODE.clay, brick), made(CODE.clay, PALETTE.tileWorn))
  assert.equal(codeOf(PALETTE.tileWorn), CODE.plain)
  for (const code of Object.values(CODE)) assert.ok(made(code, 0xffffff) > 0, `code ${code}`)
})
