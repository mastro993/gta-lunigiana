import assert from "node:assert/strict"
import { test } from "node:test"

import type { V } from "../geometry.ts"
import { KM_PER_KM2, reaches } from "../water-reaches.ts"

/** A stream east along the x axis, a node every 50 m. */
const line = (length: number): Array<V> =>
  Array.from({ length: length / 50 + 1 }, (_, k) => ({ id: `n${k}`, x: 50 * k, y: 0 }))
/** A valley along the x axis, its floor `width` m wide at x between banks of 45°. */
const valley = (width: (x: number) => number) => (x: number, y: number) =>
  Math.max(0, Math.abs(y) - width(x) / 2)
const draining = (km2: number) => () => km2 * KM_PER_KM2
const alone = () => false
const beds = (all: ReturnType<typeof reaches>) => all.map(({ size }) => 2 * (size?.bed ?? 0))

// Regression: OSM's way 86161807 is the Fiume Magra for 28 km from Previdè, and it took one pair of
// widths, 25 m of water where its bed is 14 m wide at Previdè and 100 m wide at Villafranca.
test("reaches: one long way is cut where its channel widens, each piece running on from the last", () => {
  const ground = valley((x) => (x < 1000 ? 10 : 30)),
    all = reaches(line(2000), draining(60), ground, alone)
  assert.equal(all.length, 2)
  const [up, down] = all
  assert.equal(up!.pts.at(-1), down!.pts[0])
  assert.ok(Math.abs(down!.pts[0]!.x - 1000) <= 150, `cut at ${down!.pts[0]!.x}`)
  assert.ok(up!.size!.bed < 8 && down!.size!.bed > 10, `${beds(all)}`)
  assert.ok(up!.size!.w < down!.size!.w)
})

test("reaches: in one valley a stream is wider the more it drains", () => {
  const widths = [2, 10, 40, 200, 900].map(
    (km2) =>
      reaches(
        line(600),
        draining(km2),
        valley(() => 12),
        alone,
      )[0]!.size!,
  )
  for (const [k, size] of widths.entries()) {
    if (k === 0) continue
    assert.ok(size.bed >= widths[k - 1]!.bed && size.w >= widths[k - 1]!.w, `${size.w}/${size.bed}`)
  }
  assert.ok(widths.at(-1)!.bed >= 2 * widths[0]!.bed)
})

test("reaches: ground that shows no banks is no bed of its own width", () => {
  const plain = reaches(line(600), draining(12), () => 0, alone)[0]!.size!
  assert.ok(2 * plain.bed <= 16, `${2 * plain.bed} m of bed on a plain`)
})

test("reaches: a stream keeps its class above the 2 km² it is measured from", () => {
  const km = (node: string) => (Number(node.slice(1)) < 20 ? 1 : 30) * KM_PER_KM2
  const all = reaches(
    line(2000),
    km,
    valley(() => 14),
    alone,
  )
  assert.deepEqual(
    all.map(({ size, pts }) => [size === undefined, pts[0]!.x]),
    [
      [true, 0],
      [false, 1000],
    ],
  )
})

test("reaches: a way is not cut where another meets it, nor a short piece off its end", () => {
  const ground = valley((x) => (x < 1000 ? 10 : 30)),
    cut = reaches(line(2000), draining(60), ground, alone)[1]!.pts[0]!.id!
  const past = reaches(line(2000), draining(60), ground, (node) => node === cut)
  assert.equal(past[1]!.pts[0]!.x, Number(cut.slice(1)) * 50 + 50)
  assert.equal(
    reaches(
      line(1100),
      draining(60),
      valley((x) => (x < 1000 ? 10 : 30)),
      alone,
    ).length,
    1,
  )
})

// Regression: the play area's outline cuts the Fiume Vara at a point that is no OSM node, and its
// first 400 m, with 560 km² behind them, were a brook 4 m wide.
test("reaches: a river the outline cuts is as wide at the cut as at its first node", () => {
  const [cut, ...rest] = line(1000),
    all = reaches(
      [{ x: cut!.x, y: cut!.y }, ...rest],
      draining(560),
      valley(() => 30),
      alone,
    )
  assert.equal(all.length, 1)
  assert.ok(all[0]!.size!.w > 10)
})
