import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { wallsAlong, wayClear } from "../body.ts"
import { MENDS_BEYOND } from "../breaches.ts"
import { blownDown, fellsWithin } from "../felling.ts"
import { heightAt, heightOf, treesIn, WALL } from "../map/index.ts"
import { Breaches, Game } from "../schema.ts"
import { parkedCar } from "../spawning.ts"
import { burning, jsonSave, start, teleport } from "../testing.ts"
import { across, siteOf } from "./enclosures.ts"
import { lone } from "./vegetation.ts"

const BreachList = Game.Inspector(
  "Test/BlastBreaches",
  { resources: { breaches: Game.System.readResource(Breaches) } },
  ({ resources }) => resources.breaches.get(),
)

/** A Panda blown up at `at` on the 10th step, the player 60 m off, run for 12. */
const blow = (at: { readonly x: number; readonly y: number; readonly angle: number }) => {
  const played = start(
    [],
    [{ x: at.x + 60, y: at.y, angle: 0 }, { cars: [burning("panda", at, 10)] }],
    { alone: true },
  )
  played.run(12)
  assert.equal(played.heard.explosions.length, 1)
  return { ...played, breaches: () => played.runtime.inspect(BreachList) }
}

test("a tree falls from nearer the taller it is, and none farther off than 8 m", () => {
  assert.equal(fellsWithin(4), 8)
  assert.ok(Math.abs(fellsWithin(13.5) - 4.44) < 0.01)
  assert.ok(fellsWithin(25) < 2.5)
})

test("a blast fells the trees close to the wreck and leaves those farther off: their trunks stop no one, a save keeps them down, and they stand again once the player is over 400 m off", () => {
  const tree = lone(),
    // Its tail 1 m from the trunk.
    { breaches, runtime, run } = blow({ x: tree.x + 1 + 1.83, y: tree.y, angle: 0 })
  const [breach] = breaches()
  assert.ok(breach!.trees!.some(({ id }) => id === tree.id))
  const reach = 15
  let standing = 0
  treesIn(tree.x - reach, tree.y - reach, tree.x + reach, tree.y + reach, (x, y, size, id) => {
    const gap = Ops.hypot(x - tree.x - 2.83, y - tree.y)
    if (gap > 2 + fellsWithin(heightOf(size))) {
      standing++
      assert.ok(!breach!.trees!.some((t) => t.id === id), `a tree ${gap} m off`)
    }
  })
  assert.ok(standing > 0)
  const trunk = (taken = breaches()) =>
    wallsAlong("walk", tree.x, tree.y, 0, 0, 0.3, undefined, taken).filter(
      (w) =>
        w.flags === 0 && Ops.hypot((w.ax + w.bx) / 2 - tree.x, (w.ay + w.by) / 2 - tree.y) < 0.3,
    )
  assert.equal(trunk([]).length, 4)
  assert.equal(trunk().length, 0)
  const again = start()
  assert.ok(again.runtime.restore(jsonSave(runtime)).ok)
  assert.deepEqual(again.runtime.inspect(BreachList), breaches())
  assert.ok(
    runtime.tick(Game.Schedule(teleport({ x: tree.x + MENDS_BEYOND + 20, y: tree.y, angle: 0 })))
      .ok,
  )
  // The wreck standing in it goes first.
  run(40)
  assert.deepEqual(breaches(), [])
})

test("a felled tree stays down while a vehicle stands where its trunk stood", () => {
  const tree = lone(),
    breach = { x: tree.x + 2.83, y: tree.y, r: 0, since: 0, trees: [tree] },
    far = { x: tree.x + MENDS_BEYOND + 20, y: tree.y, angle: 0 }
  const left = (cars: ReadonlyArray<ReturnType<typeof parkedCar>>) => {
    const { runtime, run } = start([], [far, { cars }], { alone: true })
    const felled = Game.Schedule(
      Game.System(
        "Test/Felled",
        { resources: { breaches: Game.System.writeResource(Breaches) } },
        ({ resources }) => resources.breaches.set([breach]),
      ),
    )
    assert.ok(runtime.tick(felled).ok)
    run(2)
    return runtime.inspect(BreachList).length
  }
  assert.equal(left([]), 0)
  assert.equal(left([parkedCar("panda", 0, { x: tree.x - 1, y: tree.y, angle: 0 })]), 1)
})

test("a blast blows a fence and a hedge down beside it, and no garden wall", () => {
  for (const kind of ["fence", "hedge"] as const) {
    const site = siteOf(kind),
      { breaches } = blow(across(site, -3)),
      [a, b] = [across(site, -1), across(site, 1)]
    assert.ok(!wayClear(a, b), `the ${kind} on the map stands`)
    assert.ok(breaches()[0]!.r > 4, `${kind}: ${JSON.stringify(breaches())}`)
    assert.ok(wayClear(a, b, undefined, breaches()))
  }
  const wall = siteOf("wall"),
    at = across(wall, -3),
    { breaches } = blow(at)
  assert.ok(!wayClear(across(wall, -1), across(wall, 1), undefined, breaches()))
  assert.ok(wallsAlong("drive", wall.x, wall.y, 0, 0, 1).some((w) => (w.flags & WALL.low) !== 0))
})

test("a second blast on the spot fells nothing again, and one on a bridge over it nothing at all", () => {
  const tree = lone(),
    at = { x: tree.x + 2.83, y: tree.y, angle: 0 },
    z = heightAt(at.x, at.y)
  const first = blownDown("panda", at, z, [])!
  assert.ok(first.trees!.length > 0)
  assert.equal(blownDown("panda", at, z, [first])?.trees, undefined)
  assert.equal(blownDown("panda", at, z + 8, []), undefined)
})
