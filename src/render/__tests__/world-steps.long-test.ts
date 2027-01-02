// A chunk's build spread over several frames (`World.update` out of time): what it gives, when its
// chunk shows, and what drops it or starts it again.
import assert from "node:assert/strict"
import { test } from "node:test"

import { type BufferGeometry, Group, InstancedMesh, type Mesh, Vector3 } from "three"

import { MAP } from "../../sim/map/index.ts"
import { tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, provideTile, tilesOver, tileVectors } from "../../sim/map/tiles.ts"
import { waterAt } from "../../sim/water/rivers.ts"
import { chunkOf } from "../chunks.ts"
import { terrainY } from "../ground.ts"
import { streamAround } from "../testing.ts"
import { World } from "../world.ts"

const REACH = 60
const over = (x: number, y: number) => new Vector3(x, terrainY(x, y), -y)
const SPAWN = over(MAP.spawns.player.x, MAP.spawns.player.y)

/** Everything a mesh draws: its every attribute, and a tree mesh's instances. */
const drawnBy = (mesh: Mesh): ReadonlyArray<unknown> =>
  mesh instanceof InstancedMesh
    ? [(mesh.geometry as BufferGeometry).uuid, mesh.instanceMatrix.array, mesh.instanceColor?.array]
    : Object.entries(mesh.geometry.attributes).map(([name, { array }]) => [name, array])
const drawn = (world: World) =>
  new Map(
    [...world.loaded]
      .toSorted(([a], [b]) => a - b)
      .map(([key, meshes]) => [key, meshes.map(drawnBy)]),
  )

/** A world round `focus` with every tile it reads handed over, no chunk built. */
const ready = (focus: Vector3) => {
  const probe = new World(new Group())
  streamAround(probe, focus, 0, REACH)
  const parent = new Group(),
    world = new World(parent)
  for (const key of probe.wanted()) world.tileProvided(key)
  return { probe, parent, world, tiles: [...probe.wanted()] }
}

/** Runs updates with no time to spare, a step each, until nothing is left to do; `between` each two. */
const stepAll = (world: World, focus: Vector3, between: () => void = () => {}): number => {
  let updates = 0
  for (; world.update(focus, 0, REACH, 0) > 0; updates++) between()
  return updates
}

/** Steps `world` into its next chunk's build, `steps` of them, its chunk not shown yet. */
const begin = (world: World, focus: Vector3, steps = 5) => {
  const { size } = world.loaded
  for (let n = 0; n < steps; n++) assert.equal(world.update(focus, 0, REACH, 0), 1)
  assert.equal(world.loaded.size, size, "under way")
}

test("world streaming: built a step an update, each chunk is the one built at once, every attribute and tree, and joins the scene whole", () => {
  // The spawn, and the Magra's plain by Sarzana: its rivers, many roads.
  for (const focus of [SPAWN, over(-15436, -5912)]) {
    const { probe, parent, world, tiles } = ready(focus),
      stumps = parent.children.length
    // Out of memory and in again: the rivers of each are worked out in steps too, a lookup of the game's coming between.
    for (const key of tiles) {
      dropTile(key)
      provideTile(tileFromDisk(key))
    }
    const updates = stepAll(world, focus, () => {
      waterAt(focus.x, -focus.z, 0, 0.041)
      const shown = [...world.loaded.values()].flat()
      assert.deepEqual(parent.children.slice(stumps), shown, "nothing of a chunk half built")
    })
    assert.ok(updates > 10 * world.loaded.size, `${updates} updates`)
    assert.deepEqual(drawn(world), drawn(probe))
  }
})

test("world streaming: a build goes on before a chunk that has come nearer, and is dropped once its chunk is out of reach", () => {
  const { world, parent } = ready(SPAWN),
    stumps = parent.children.length,
    beside = over(SPAWN.x + 100, -SPAWN.z)
  /** The chunks built first round `focus`, a step an update. */
  const firstAt = (focus: Vector3) => {
    while (world.loaded.size === 0) world.update(focus, 0, REACH, 0)
    const keys = [...world.loaded.keys()]
    world.contextLost()
    return keys
  }
  const here = firstAt(SPAWN)
  assert.notDeepEqual(firstAt(beside), here)
  begin(world, SPAWN)
  assert.deepEqual(firstAt(beside), here, "the one begun")
  // The first chunk out of reach 400 m on, others in it: each is built whole, none from the steps of the one left.
  const away = over(SPAWN.x + 400, -SPAWN.z),
    there = ready(away)
  for (const key of there.tiles) world.tileProvided(key)
  begin(world, SPAWN)
  stepAll(world, away)
  assert.ok(here.every((key) => !world.loaded.has(key)))
  assert.deepEqual(drawn(world), drawn(there.probe))
  const shown = [...world.loaded.values()].flat()
  assert.equal(parent.children.length, stumps + shown.length)
})

test("world streaming: a tile let go or a lost context drops the build that reads it, which starts again the same", () => {
  const { probe, world, parent, tiles } = ready(SPAWN),
    stumps = parent.children.length
  const away: ReadonlyArray<() => void> = [
    () => {
      for (const key of tiles) world.tileDropped(key)
      assert.equal(world.update(SPAWN, 0, REACH, 0), 0, "nothing to build")
      for (const key of tiles) world.tileProvided(key)
    },
    // Back before the next update: the pieces are new ones.
    () => {
      for (const key of tiles) world.tileDropped(key)
      for (const key of tiles) world.tileProvided(key)
    },
    () => world.contextLost(),
  ]
  /** The updates the first chunk takes, a step each. */
  const first = () => {
    let n = 1
    for (world.update(SPAWN, 0, REACH, 0); world.loaded.size === 0; n++)
      world.update(SPAWN, 0, REACH, 0)
    world.contextLost()
    return n
  }
  first()
  const whole = first()
  for (const go of away) {
    begin(world, SPAWN)
    go()
    assert.equal(parent.children.length, stumps)
    assert.equal(first(), whole, "from its first step")
  }
  begin(world, SPAWN)
  world.update(SPAWN, 0, REACH, Infinity)
  assert.deepEqual(drawn(world), drawn(probe))
})

test("world streaming: a hedge broken in a chunk half built has its gap once the chunk shows", () => {
  const { pts } = tilesOver(-11200, 4400, -11100, 4500)
      .flatMap((key) => tileVectors(key).barriers.items)
      .find(
        ({ kind, pts: [ax, ay, bx, by] }) =>
          kind === "hedge" && Math.hypot(bx! - ax!, by! - ay!) > 24,
      )!,
    at = { x: (pts[0]! + pts[2]!) / 2, y: (pts[1]! + pts[3]!) / 2 },
    breaches = [{ ...at, r: 1.25, since: 0 }],
    focus = over(at.x, at.y),
    key = chunkOf(at.x, at.y)
  const { world, probe } = ready(focus)
  const whole = drawn(probe).get(key)
  probe.breach(breaches, 0)
  const broken = drawn(probe)
  assert.notDeepEqual(broken.get(key), whole)
  // Broken at the last step but one, its hedge long drawn.
  let steps = 0
  const counted = ready(focus).world
  while (!counted.loaded.has(key)) {
    counted.update(focus, 0, REACH, 0)
    steps++
  }
  for (let n = 0; n < steps - 1; n++) world.update(focus, 0, REACH, 0)
  assert.ok(!world.loaded.has(key))
  world.breach(breaches, 0)
  stepAll(world, focus)
  assert.deepEqual(drawn(world), broken)
})
