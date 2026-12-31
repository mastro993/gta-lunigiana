import assert from "node:assert/strict"
import { test } from "node:test"

import { struckAt } from "../../sim/map/struck.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { start } from "../../sim/testing.ts"
import { CrashDebris } from "../crash-debris.ts"
import { drawnY, yOf } from "../ground.ts"

test("two minutes of traffic round Monzone station (seed 3) brush the walls hundreds of times and throw no debris", () => {
  const game = start([], undefined, { seed: 3 }),
    debris = new CrashDebris(),
    season = seasonOn(game.world().clock.seconds)
  let seen = 0
  game.run(120 * 60, (frame) => {
    const { impacts } = game.heard
    if (seen === impacts.length) return
    const { vehicles } = game.world()
    const scene = {
      body: (id: number) => {
        const v = vehicles.find((found) => found.id === id)
        return (
          v && {
            model: v.model,
            x: v.x,
            y: v.y,
            angle: v.angle,
            centre: yOf(v.chassis.z),
            glass: true,
          }
        )
      },
      struck: struckAt,
      season,
      wind: { x: 0, y: 0 },
      player: impacts[seen]!,
      ground: drawnY,
    }
    for (; seen < impacts.length; seen++) debris.impact(impacts[seen]!, scene, frame / 60)
    debris.update(frame / 60)
  })
  const brushes = game.heard.impacts.filter(({ hit }) => hit === "wall" || hit === "car").length
  assert.ok(brushes > 100, `${brushes} brushes`)
  assert.deepEqual(
    debris.meshes.map((mesh) => mesh.count),
    [0, 0, 0, 0],
  )
})
