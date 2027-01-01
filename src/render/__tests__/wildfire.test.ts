import assert from "node:assert/strict"
import { test } from "node:test"

import { Matrix4, Vector3 } from "three"

import { field } from "../../sim/__tests__/vegetation.ts"
import { STEP } from "../../sim/index.ts"
import { VIEW_REACH } from "../../sim/view.ts"
import { FIRE_CELL, flamesAt } from "../../sim/wildfire.ts"
import { terrainY } from "../ground.ts"
import { WildfireView } from "../wildfire.ts"

const CALM = { x: 0, y: 0 }

test("a burning cell flames all over, no higher than its cover burns, the same each time it is drawn, and goes out when it is burnt or out of view", () => {
  const at = field("meadow", 16),
    cell = {
      i: Math.floor(at.x / FIRE_CELL),
      j: Math.floor(at.y / FIRE_CELL),
      lit: 0,
      out: 600,
      left: 9,
    },
    fire = { burning: [cell], burnt: [] },
    view = new WildfireView(() => 0.5)
  const draw = (step: number, off = 0) => {
    view.update(fire, { x: at.x + off, y: at.y }, CALM, step * STEP.dt)
    return view.flames.instanceMatrix.array.slice(0, 16 * view.flames.count)
  }
  const first = draw(300)
  assert.ok(view.flames.count >= 9)
  const m = new Matrix4(),
    tip = new Vector3()
  for (let n = 0; n < view.flames.count; n++) {
    view.flames.getMatrixAt(n, m)
    tip.set(0, 1, 0).applyMatrix4(m)
    const over = tip.y - terrainY(tip.x, -tip.z)
    assert.ok(over > -0.3 && over < 2 * flamesAt(at.x, at.y), `${over} m high`)
  }
  assert.notDeepEqual(draw(320), first)
  assert.deepEqual(draw(300), first)
  draw(300, VIEW_REACH + FIRE_CELL)
  assert.equal(view.flames.count, 0)
  draw(600)
  assert.equal(view.flames.count, 0)
})
