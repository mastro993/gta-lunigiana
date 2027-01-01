import assert from "node:assert/strict"
import { test } from "node:test"

import { type BufferGeometry, type Matrix4, Vector3 } from "three"

import { terrainZ } from "../../../sim/map/ground.ts"
import { zOf } from "../../ground.ts"
import { viewAxes } from "../../pipeline.ts"
import { Birds } from "../birds.ts"
import { draws, drawn, fly, MARINELLA, PONTREMOLI, roofAt, SARZANA, STEEP } from "./flying.ts"

/** The view on foot at 1080p: texels a metre, and half its width and height in texels. */
const TEXELS = 16,
  HALF = { x: 480, y: 270 }

/** Where (x, y, z) shows from `spot` in the home view: texels right and up of its middle. */
const shown = (
  spot: { readonly x: number; readonly y: number },
  p: { readonly x: number; readonly y: number; readonly z: number },
) => {
  const { right, up } = viewAxes(0),
    off = new Vector3(p.x - spot.x, p.z - terrainZ(spot.x, spot.y), spot.y - p.y)
  return { x: off.dot(right) * TEXELS, y: off.dot(up) * TEXELS }
}
const inView = ({ x, y }: { readonly x: number; readonly y: number }): boolean =>
  Math.abs(x) < HALF.x && Math.abs(y) < HALF.y

/** The texels the view draws `shape` on, placed by `matrix`, for the player at `spot`: those whose middle one of its faces covers, row × 4000 + column. */
const texelsOf = (
  shape: BufferGeometry,
  matrix: Matrix4,
  spot: { readonly x: number; readonly y: number },
): ReadonlyArray<number> => {
  const position = shape.getAttribute("position"),
    at = Array.from({ length: position.count }, (_, i) => {
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix)
      return shown(spot, { x: p.x, y: -p.z, z: zOf(p.y) })
    }),
    lit = new Set<number>()
  // Every other face is the one before it seen from behind.
  for (let t = 0; t < at.length; t += 6) {
    const face = [at[t]!, at[t + 1]!, at[t + 2]!],
      xs = face.map((p) => p.x),
      ys = face.map((p) => p.y)
    for (let i = Math.floor(Math.min(...xs)); i < Math.max(...xs); i++)
      for (let j = Math.floor(Math.min(...ys)); j < Math.max(...ys); j++) {
        const turns = new Set(
          face.map((a, k) => {
            const b = face[(k + 1) % 3]!
            return Math.sign((b.x - a.x) * (j + 0.5 - a.y) - (b.y - a.y) * (i + 0.5 - a.x))
          }),
        )
        if (!(turns.has(1) && turns.has(-1))) lit.add((j + 1000) * 4000 + i + 1000)
      }
  }
  return [...lit]
}

for (const [name, spot] of [
  ["Sarzana", SARZANA],
  ["Pontremoli", PONTREMOLI],
] as const)
  test(`an hour before sunset on 10 June bands of swifts cross the view over ${name}, over its roofs and mostly within 30 m of them, 4 to 8 texels wide, without a jump or a flicker`, () => {
    const birds = new Birds(draws()),
      last = new Map<number, number>(),
      crossings = new Map<number, Array<number>>(),
      over: Array<number> = [],
      wide: Array<number> = []
    let before: ReturnType<typeof drawn> = [],
      frame = 0,
      crossing = 0
    fly(birds, spot, 45, {}, (now) => {
      const flock = drawn(birds.swifts),
        seen = flock.filter((b) => inView(shown(spot, b)))
      if (seen.length >= 5) crossing++
      if (flock.length === before.length)
        flock.forEach((b, k) => {
          const a = before[k]!
          assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 60 < 30, "no bird jumps")
        })
      before = flock
      if (frame % 20 === 0)
        for (const b of flock) {
          assert.ok(b.z > roofAt(b.x, b.y, 0.5), "over the roof under it")
          over.push(b.z - roofAt(b.x, b.y, 14))
        }
      const here = new Set<number>()
      for (const { matrix } of seen) {
        const lit = texelsOf(birds.swifts.mesh.geometry, matrix, spot),
          across = lit.map((t) => t % 4000),
          along = lit.map((t) => Math.floor(t / 4000))
        for (const t of lit) here.add(t)
        wide.push(
          lit.length === 0
            ? 0
            : 1 +
                Math.max(
                  Math.max(...across) - Math.min(...across),
                  Math.max(...along) - Math.min(...along),
                ),
        )
      }
      for (const texel of here) {
        if ((last.get(texel) ?? -9) < frame - 1) {
          const times = crossings.get(texel)
          if (times === undefined) crossings.set(texel, [now])
          else times.push(now)
        }
        last.set(texel, frame)
      }
      frame++
    })
    assert.ok(crossing / frame > 0.2, `in view ${(crossing / frame).toFixed(2)} of the time`)
    const low = over.filter((m) => m <= 30).length / over.length
    assert.ok(low > 0.95, `${low.toFixed(3)} of them within 30 m of the roofs`)
    const sized = wide.filter((w) => w >= 4 && w <= 8).length / wide.length
    assert.ok(sized > 0.95, `${sized.toFixed(3)} of them drawn 4 to 8 texels wide`)
    const busy = [...crossings.values()].filter((times) =>
      times.some((t, i) => i >= 3 && t - times[i - 3]! < 1),
    ).length
    assert.ok(busy / crossings.size < 0.01, `${busy} of ${crossings.size} texels`)
  })

test("over villages on steep hillsides no swift flies into the ground or a house, near the player or far", () => {
  for (const spot of STEEP) {
    const birds = new Birds(draws(3))
    let low = Number.POSITIVE_INFINITY,
      frame = 0
    fly(birds, spot, 30, {}, () => {
      if (frame++ % 6 === 0)
        for (const b of drawn(birds.swifts)) low = Math.min(low, b.z - roofAt(b.x, b.y, 0))
    })
    assert.ok(birds.swifts.count > 0 && low > 0, `${low.toFixed(1)} m at (${spot.x}, ${spot.y})`)
  }
})

test("at noon a few gulls glide by over Marinella's beach, over the ground and the sea, without a jump", () => {
  const birds = new Birds(draws())
  let before: ReturnType<typeof drawn> = [],
    frame = 0,
    crossing = 0
  fly(birds, MARINELLA, 90, {}, () => {
    const flock = drawn(birds.gulls)
    if (flock.some((b) => inView(shown(MARINELLA, b)))) crossing++
    flock.forEach((b, k) => {
      const a = before[k] ?? b
      assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 60 < 15, "no gull jumps")
      assert.ok(b.z > Math.max(0, terrainZ(b.x, b.y)) + 2)
    })
    before = flock
    frame++
  })
  assert.equal(birds.gulls.count, 5)
  assert.ok(crossing / frame > 0.4, `in view ${(crossing / frame).toFixed(2)} of the time`)
})
