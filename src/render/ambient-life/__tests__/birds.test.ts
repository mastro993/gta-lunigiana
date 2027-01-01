import assert from "node:assert/strict"
import { test } from "node:test"

import { CustomBlending, type Material, OneFactor, Vector3, ZeroFactor } from "three"

import { terrainZ } from "../../../sim/map/ground.ts"
import { DRAW_ORDER } from "../../order.ts"
import { COVER_ALPHA } from "../../pipeline.ts"
import { residentAround } from "../../testing.ts"
import {
  Birds,
  CENTRE,
  GULLS,
  gullsAt,
  INLAND,
  oldHomes,
  seaAway,
  swiftBands,
  swiftSeason,
} from "../birds.ts"
import {
  at,
  drawn,
  draws,
  EVENING,
  fly,
  MARINELLA,
  MOUTH,
  PONTREMOLI,
  roofAt,
  SARZANA,
  STEEP,
} from "./flying.ts"

const CALM = { x: 1, y: 0 },
  DRY = { precip: 0 }
/** Aulla's modern centre. */
const AULLA = { x: -12700, y: 5100 }
/** A hamlet of 22 old homes. */
const HAMLET = { x: -10275, y: 535 }
residentAround([HAMLET], 380)

test("the swifts' season runs from 15 April to 25 July", () => {
  assert.deepEqual(
    [at(4, 14, 23.9), at(4, 15, 0.1), EVENING, at(7, 25, 23.9), at(7, 26, 0.1)].map(swiftSeason),
    [false, true, true, true, false],
  )
  assert.deepEqual([at(1, 10, 12), at(8, 20, 12)].map(swiftSeason), [false, false])
})

test("one band of swifts by day and three in the hour before sunset (21:02 on 10 June), none by night, in rain or in a wind over 10 m/s", () => {
  const bands = (t: number, rain = 0, wind = 1) =>
    swiftBands(t, { precip: rain }, { x: 0, y: wind }, 20)
  assert.deepEqual(
    [12, 19.5, 20.1, 20.9].map((h) => bands(at(6, 10, h))),
    [1, 1, 3, 3],
  )
  assert.deepEqual(
    [0, 4, 21.1, 23].map((h) => bands(at(6, 10, h))),
    [0, 0, 0, 0],
  )
  assert.deepEqual([bands(EVENING, 0.5), bands(EVENING, 0, 10.1)], [0, 0])
  assert.equal(bands(EVENING, 0, 10), 3)
  // A drizzle too thin to count by the sea is rain at 1,500 m.
  assert.deepEqual(
    [0, 1500].map((z) => swiftBands(EVENING, { precip: 0.007 }, CALM, z)),
    [3, 0],
  )
  assert.deepEqual([swiftBands(at(1, 10, 12), DRY, CALM, 20), bands(at(8, 20, 20))], [0, 0])
})

test("gulls fly by the sea at noon in every month, fewer inland and none from 5 km, and none by night", () => {
  for (let month = 1; month <= 12; month++) {
    assert.equal(gullsAt(at(month, 15, 12), 0), GULLS, `month ${month}`)
    assert.equal(gullsAt(at(month, 15, 23), 0), 0, `month ${month}, 23:00`)
  }
  const inland = [0, 1000, 2000, 3000, 4000, INLAND].map((sea) => gullsAt(EVENING, sea))
  assert.deepEqual(inland, [5, 4, 2, 1, 1, 0])
})

test("the map tells an old centre (Sarzana, Pontremoli) from a modern one and a beach, and how far the sea is", () => {
  for (const spot of [SARZANA, PONTREMOLI]) assert.ok(oldHomes(spot.x, spot.y).homes >= CENTRE.many)
  for (const spot of [AULLA, MARINELLA]) assert.ok(oldHomes(spot.x, spot.y).homes < CENTRE.homes)
  for (const spot of [MARINELLA, MOUTH]) assert.ok(seaAway(spot.x, spot.y) < 130)
  assert.ok(seaAway(SARZANA.x, SARZANA.y) > INLAND)
})

test("at the beach and the Magra's mouth gulls fly and no swift; over Sarzana, 5.5 km inland, swifts and no gull", () => {
  for (const [spot, swifts, gulls] of [
    [MARINELLA, 0, GULLS],
    [MOUTH, 0, GULLS],
    [SARZANA, 3 * 15, 0],
  ] as const) {
    const birds = new Birds(draws())
    fly(birds, spot, 0.5)
    assert.ok(birds.swifts.count >= swifts && (swifts > 0 || birds.swifts.count === 0))
    assert.equal(birds.gulls.count, gulls)
  }
})

test("the birds come from out of view, over flat ground and by steep hillsides: none is first drawn where the view could show it, however it is turned", () => {
  for (const spot of [SARZANA, MARINELLA, HAMLET, ...STEEP])
    for (let seed = 1; seed <= 12; seed++) {
      const birds = new Birds(draws(seed))
      fly(birds, spot, 0)
      for (const flock of [birds.swifts, birds.gulls])
        for (const { x, y, z } of drawn(flock)) {
          // On foot the view reaches 45 m over level ground, and 1.73 m more for each a bird flies over or under it.
          const reach = 45 + 1.73 * Math.abs(z - terrainZ(spot.x, spot.y)),
            away = Math.hypot(x - spot.x, y - spot.y)
          assert.ok(
            away > reach,
            `${away.toFixed(0)} m off at (${spot.x}, ${spot.y}), seed ${seed}`,
          )
        }
    }
})

test("a band has 5 to 10 swifts over a small old centre and 15 to 20 over Sarzana", () => {
  const sizes = (spot: typeof SARZANA) =>
    Array.from({ length: 12 }, (_, seed) => {
      const birds = new Birds(draws(seed + 1))
      // By day there is one band.
      fly(birds, spot, 0, { t: at(6, 10, 12) })
      return birds.swifts.count
    })
  const small = sizes(HAMLET),
    large = sizes(SARZANA)
  assert.ok(Math.min(...small) >= 5 && Math.max(...small) <= 10, small.join())
  assert.ok(Math.min(...large) >= 15 && Math.max(...large) <= 20, large.join())
})

test("as the rain begins the swifts climb away out of view and none comes back", () => {
  const birds = new Birds(draws())
  const now = fly(birds, SARZANA, 20)
  assert.ok(birds.swifts.count >= 45)
  const height = () => {
    const all = drawn(birds.swifts)
    return all.reduce((sum, b) => sum + b.z - roofAt(b.x, b.y, 14), 0) / all.length
  }
  const before = height(),
    wet = fly(birds, SARZANA, 4, { from: now, rain: 2 })
  assert.ok(height() > before + 3, `${before.toFixed(1)} m, then ${height().toFixed(1)}`)
  const gone = fly(birds, SARZANA, 30, { from: wet, rain: 2 })
  assert.equal(birds.swifts.count, 0)
  fly(birds, SARZANA, 5, { from: gone, rain: 2 })
  assert.equal(birds.swifts.count, 0)
})

test("a jump across the map leaves the birds behind at once, and a pause hangs them still", () => {
  const birds = new Birds(draws())
  const now = fly(birds, SARZANA, 5)
  const before = [...birds.swifts.mesh.instanceMatrix.array]
  birds.update(now)
  birds.update(now)
  assert.deepEqual([...birds.swifts.mesh.instanceMatrix.array], before)
  fly(birds, MARINELLA, 0.1, { from: now })
  assert.equal(birds.swifts.count, 0)
})

test("under reduced motion the birds fly on with their wings held still; else the wings beat, at most 1.5 times a second", () => {
  /** Each frame's height of the first swift's wings, over two bursts. */
  const wings = (still: boolean) => {
    const birds = new Birds(draws()),
      up: Array<number> = [],
      way: Array<number> = []
    fly(birds, SARZANA, 10, { still }, () => {
      const { matrix, x } = drawn(birds.swifts)[0]!
      const e = matrix.elements
      // The raised axis's length and side: the matrix's second column, signed by its determinant.
      up.push(Math.hypot(e[4], e[5], e[6]) * Math.sign(matrix.determinant()))
      way.push(x)
    })
    return { up, way }
  }
  const held = wings(true)
  assert.ok(Math.max(...held.up) - Math.min(...held.up) < 1e-4)
  assert.ok(Math.max(...held.way) - Math.min(...held.way) > 20, "it flies on")
  const { up } = wings(false)
  assert.ok(Math.max(...up) - Math.min(...up) > 1)
  const tops = up.filter((v, f) => f > 0 && v > 0.45 && up[f - 1]! <= 0.45).length
  assert.ok(tops > 3 && tops <= 1.5 * 10 + 1, `${tops} beats in 10 s`)
})

test("a bird covers what is behind it and marks its texel as the ground cover does, writing no depth: no outline and no rain splash on it", () => {
  const { swifts, gulls } = new Birds()
  for (const { mesh } of [swifts, gulls]) {
    const material = mesh.material as Material
    assert.deepEqual(
      [material.transparent, material.depthTest, material.depthWrite, material.opacity],
      [true, true, false, COVER_ALPHA],
    )
    assert.deepEqual(
      [material.blending, material.blendSrc, material.blendDst],
      [CustomBlending, OneFactor, ZeroFactor],
    )
    assert.equal(mesh.renderOrder, DRAW_ORDER.birds)
    assert.ok(DRAW_ORDER.birds > DRAW_ORDER.smoke && DRAW_ORDER.birds < DRAW_ORDER.precipitation)
  }
})

test("a swift spans 0.5 m, 8 texels at the 16 a metre on foot, and a gull its real 1.3 m", () => {
  const { swifts, gulls } = new Birds()
  const span = (flock: typeof swifts) => {
    flock.mesh.geometry.computeBoundingBox()
    return flock.mesh.geometry.boundingBox!.getSize(new Vector3()).z
  }
  assert.ok(Math.abs(span(swifts) - 0.5) < 1e-6 && Math.abs(span(gulls) - 1.3) < 1e-6)
})
