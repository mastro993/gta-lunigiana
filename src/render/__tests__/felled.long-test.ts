import assert from "node:assert/strict"
import { test } from "node:test"

import { Group, InstancedMesh, Matrix4, Vector3 } from "three"

import { lone } from "../../sim/__tests__/vegetation.ts"
import type { Made } from "../../sim/breaches.ts"
import { crownOf, heightOf } from "../../sim/map/index.ts"
import { tilesOver } from "../../sim/map/tiles.ts"
import { chunkOf } from "../chunks.ts"
import { terrainY } from "../ground.ts"
import { streamAround } from "../testing.ts"
import { TreeMesh } from "../trees.ts"
import { World } from "../world.ts"

test("a felled tree lies away from the blast on the ground, its chunk not built again, a stump where it stood, and stands as it did once it mends", () => {
  const tree = lone(),
    made: Made = { x: tree.x + 2.83, y: tree.y, r: 0, since: 0, trees: [tree] },
    height = heightOf(tree.size),
    parent = new Group(),
    world = new World(parent),
    focus = new Vector3(tree.x, terrainY(tree.x, tree.y), -tree.y)
  streamAround(world, focus)
  const key = chunkOf(tree.x, tree.y),
    drawn = () => world.loaded.get(key)!,
    pose = () => {
      for (const mesh of drawn()) {
        if (!(mesh instanceof TreeMesh)) continue
        const at = mesh.seeds.indexOf(3 * tree.id)
        if (at < 0) continue
        const m = new Matrix4()
        mesh.getMatrixAt(at, m)
        return m
      }
      return assert.fail("not drawn")
    },
    /** How far the top of its crown is over the ground under it and west of its foot, away from the blast. */
    top = (m: Matrix4) => {
      const p = new Vector3(0, 1, 0).applyMatrix4(m)
      return { over: p.y - terrainY(p.x, -p.z), west: tree.x - p.x }
    }
  const stood = pose(),
    before = drawn()
  assert.ok(top(stood).over > 0.7 * height)
  world.breach([made], 0.5)
  assert.equal(drawn(), before, "the chunk is the same")
  assert.ok(top(pose()).west > 0.05, "on its way down")
  const list = [made]
  world.breach(list, 20)
  const lies = pose(),
    { over, west } = top(lies)
  assert.ok(Math.abs(over) < 0.35 * crownOf(tree.size) + 1, `${over} m over the ground`)
  assert.ok(west > 0.6 * height, `${west} m west`)
  // Its tile out of memory: no chunk draws it and nothing reads the ground there; the stump is back with it.
  const stumps = parent.children[0]
  assert.ok(stumps instanceof InstancedMesh)
  assert.deepEqual([stumps.count, world.down.has(tree.id)], [1, true])
  for (const key of tilesOver(tree.x, tree.y, tree.x, tree.y)) world.tileDropped(key)
  world.breach([made], 20.5)
  assert.deepEqual([stumps.count, world.down.has(tree.id)], [0, true])
  streamAround(world, focus)
  world.breach([made], 21)
  assert.equal(stumps.count, 1)
  assert.deepEqual(pose().elements, lies.elements, "and it lies as it lay")
  world.breach([], 21)
  assert.equal(stumps.count, 0)
  assert.deepEqual(pose().elements, stood.elements)
})
