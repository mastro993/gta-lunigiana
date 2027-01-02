import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../../sim/map/index.ts"
import { boreLine } from "../line.ts"
import { RAIL_HALF, railBore, railBoreAt, tracksBeside } from "../rail-bore.ts"

// The railway's tunnels (src/render/underground/rail-bore.ts), on the 271 m one east of Monzone's
// station, a single track bending in the hill, and on every double track's.
const spawn = MAP.spawns.player
const TUNNELS = MAP.rail.filter(({ tunnel }) => tunnel === true)
const near = ({ pts }: (typeof TUNNELS)[number]) => Math.hypot(pts[0]! - spawn.x, pts[1]! - spawn.y)
const SINGLE = TUNNELS.reduce((a, b) => (near(b) < near(a) ? b : a))

/** The middle of segment k of a rail piece, its height and its way. */
const middle = ({ pts, z }: (typeof TUNNELS)[number], k: number) => {
  const dx = pts[2 * k + 2]! - pts[2 * k]!,
    dy = pts[2 * k + 3]! - pts[2 * k + 1]!,
    l = Math.hypot(dx, dy)
  return {
    x: pts[2 * k]! + dx / 2,
    y: pts[2 * k + 1]! + dy / 2,
    z: (z[k]! + z[k + 1]!) / 2,
    ux: dx / l,
    uy: dy / l,
  }
}

test("a point on a track in a tunnel lies in it, on its level alone, and no point past its walls does", () => {
  const { x, y, z, ux, uy } = middle(SINGLE, Math.floor(SINGLE.z.length / 2)),
    at = railBoreAt(x, y, z)
  assert.ok(at !== undefined)
  assert.ok(Math.abs(at.floor - z) < 0.01)
  assert.equal(railBoreAt(x, y, z + 10), undefined, "on the hill over it")
  const aside = RAIL_HALF + 0.5
  assert.equal(railBoreAt(x - uy * aside, y + ux * aside, z), undefined, "past its wall")
})

test("a tunnel ahead is found along the track, round its bends, the way the train goes, and its line runs from mouth to mouth", () => {
  const n = SINGLE.z.length,
    { x, y, z } = middle(SINGLE, 0),
    { pts, from, to } = boreLine(railBoreAt(x, y, z)!, railBoreAt, 2000, RAIL_HALF)
  let length = 0
  for (let k = 0; k + 1 < n; k++)
    length += Math.hypot(
      SINGLE.pts[2 * k + 2]! - SINGLE.pts[2 * k]!,
      SINGLE.pts[2 * k + 3]! - SINGLE.pts[2 * k + 1]!,
    )
  let along = 0
  for (let k = from; k < to; k++)
    along += Math.hypot(pts[3 * k + 3]! - pts[3 * k]!, pts[3 * k + 4]! - pts[3 * k + 1]!)
  assert.ok(Math.abs(along - length) < 8, `${along} m of ${length}`)
  // From the track outside that shares the tunnel's first vertex.
  const outside = MAP.rail.find(
    ({ tunnel, pts }) =>
      tunnel !== true &&
      [0, pts.length - 2].some((i) => pts[i] === SINGLE.pts[0] && pts[i + 1] === SINGLE.pts[1]),
  )!
  const ends = outside.pts[0] === SINGLE.pts[0],
    k = ends ? 0 : outside.z.length - 2,
    start = middle(outside, k),
    way = ends ? -1 : 1,
    heading = [way * start.ux, way * start.uy] as const,
    back = [-heading[0], -heading[1]] as const
  assert.ok(railBore(start.x, start.y, start.z, heading, 60) !== undefined, "ahead")
  assert.equal(railBore(start.x, start.y, start.z, back, 60), undefined, "behind")
  assert.equal(railBore(start.x, start.y, start.z, heading, 0), undefined, "no look")
})

test("tracks side by side in a tunnel find each other, a track alone finds none, its own next piece round a bend least of all", () => {
  for (let k = 0; k + 1 < SINGLE.z.length; k++) {
    const { x, y, z, ux, uy } = middle(SINGLE, k)
    assert.deepEqual(tracksBeside(x, y, z, ux, uy), { left: undefined, right: undefined }, `${k}`)
  }
  let found = 0
  for (const rail of TUNNELS) {
    const at = middle(rail, Math.floor((rail.z.length - 1) / 2)),
      { left, right } = tracksBeside(at.x, at.y, at.z, at.ux, at.uy)
    for (const [other, side] of [
      [left, 1],
      [right, -1],
    ] as const) {
      if (other === undefined) continue
      found++
      const aside = (other.y - at.y) * at.ux - (other.x - at.x) * at.uy
      assert.ok(aside * side > 1, `${aside} m on side ${side}`)
      // It finds this one back.
      const back = tracksBeside(other.x, other.y, other.floor, at.ux, at.uy)
      assert.ok((side === 1 ? back.right : back.left) !== undefined, "each other")
    }
  }
  assert.ok(found > 10, `${found} beside`)
})
