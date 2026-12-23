import assert from "node:assert/strict"
import { test } from "node:test"

import { boreAt, groundZ } from "../../sim/map/ground.ts"
import { MAP } from "../../sim/map/index.ts"
import { AHEAD, boreAhead } from "../bore-ahead.ts"
import { PATH, SR445, tunnelAt } from "../mouths/__tests__/tunnels.ts"
import { residentAround } from "../testing.ts"

// The road tunnel the see-through cut opens over, on the SR445's 172 m tunnel by Groppoli
// (src/render/mouths/__tests__/tunnels.ts), from its east mouth, whose approach climbs to it 3–4 m
// over its last 20–30 m: under a cut 9 m across, as in a car.
const spawn = MAP.spawns.player
residentAround([SR445, PATH, spawn], 300)
const RADIUS = 9
const [, id] = tunnelAt(SR445)
const east = MAP.derived.mouths.filter((m) => m.road === id).reduce((a, b) => (b.x > a.x ? b : a))
// Out of the hill at the east mouth, and in.
const [ox, oy] = [Math.cos(east.angle), Math.sin(east.angle)],
  [ix, iy] = [-ox, -oy]
/** The ground `d` m out of the east mouth along its way (in where negative). */
const out = (d: number) => {
  const x = east.x + ox * d,
    y = east.y + oy * d
  return { x, y, z: groundZ(x, y, east.z) }
}

test("a tunnel's mouth ahead up its approach: the cut finds it up to 4 radii ahead and stands half a radius past it, its stretch from the mouth on; none farther off or heading away", () => {
  for (const d of [30, 10, 2]) {
    const { x, y, z } = out(d),
      bore = boreAhead(x, y, z, ix, iy, RADIUS)
    assert.ok(bore !== undefined, `${d} m out`)
    assert.ok(Math.abs(bore.from - d) <= 0.5, `${d} m out: from ${bore.from}`)
    assert.equal(bore.to, Number.POSITIVE_INFINITY, `${d} m out: on past the cut's reach`)
    assert.ok(Math.abs(bore.ahead - (d + AHEAD * RADIUS)) <= 1, `${d} m out: ahead ${bore.ahead}`)
    assert.ok(bore.ux * ix + bore.uy * iy > 0.99, `${d} m out: along the bore, the way in`)
    // Its floor's plane meets the mouth at the mouth's floor.
    assert.ok(Math.abs(bore.floor + bore.grade * d - east.z) < 0.1, `${d} m out: floor`)
  }
  const far = out(40),
    near = out(10)
  assert.equal(boreAhead(far.x, far.y, far.z, ix, iy, RADIUS), undefined, "40 m out")
  assert.equal(boreAhead(near.x, near.y, near.z, ox, oy, RADIUS), undefined, "heading away")
  assert.equal(boreAhead(spawn.x, spawn.y, groundZ(spawn.x, spawn.y), 1, 0, RADIUS), undefined)
})

test("in a tunnel, its stretch runs along the bore to its mouths however the player heads: along it, across it, or not yet known", () => {
  const { x, y, z } = out(-20),
    along = boreAhead(x, y, z, ix, iy, RADIUS)
  assert.ok(along !== undefined)
  assert.ok(Math.abs(along.from + 20) <= 0.5, `from ${along.from}`)
  assert.equal(along.to, Number.POSITIVE_INFINITY)
  assert.equal(along.ahead, AHEAD * RADIUS)
  // Across it, toward its wall 4–5 m off: the stretch still ends at the mouth 20 m back, never at the wall.
  for (const [hx, hy] of [
    [-iy, ix],
    [0, 0],
  ] as const) {
    const bore = boreAhead(x, y, z, hx, hy, RADIUS)
    assert.ok(bore !== undefined, `heading (${hx}, ${hy})`)
    const back = bore.ux * ix + bore.uy * iy > 0 ? bore.from : -bore.to
    assert.ok(Math.abs(back + 20) <= 0.5, `heading (${hx}, ${hy}): the mouth ${back} m along`)
    assert.ok(Math.abs(bore.floor - along.floor) < 0.05, `heading (${hx}, ${hy}): floor`)
  }
  assert.equal(boreAhead(x, y, z, 0, 0, RADIUS)!.ahead, 0, "no heading: on the player")
})

test("in a bent tunnel, its stretch runs on past each joint of its line to the mouth: the 87 m path at Equi Terme, on foot, from either end", () => {
  const [road, pathId] = tunnelAt(PATH),
    line: (readonly [number, number])[] = []
  for (let i = 0; i + 1 < road.pts.length; i += 2) line.push([road.pts[i]!, road.pts[i + 1]!])
  for (const mouth of MAP.derived.mouths.filter((m) => m.road === pathId)) {
    const [first, last] = [line[0]!, line.at(-1)!],
      fromFirst =
        (first[0] - mouth.x) ** 2 + (first[1] - mouth.y) ** 2 <
        (last[0] - mouth.x) ** 2 + (last[1] - mouth.y) ** 2,
      walk = fromFirst ? line : line.toReversed()
    for (const d of [5, 10, 15]) {
      // `d` m in along the line from this mouth's end, heading back out to it.
      let left = d,
        k = 0
      const len = (k: number) =>
        Math.sqrt((walk[k + 1]![0] - walk[k]![0]) ** 2 + (walk[k + 1]![1] - walk[k]![1]) ** 2)
      while (k + 2 < walk.length && len(k) < left) [left, k] = [left - len(k), k + 1]
      const [[ax, ay], [bx, by]] = [walk[k]!, walk[k + 1]!],
        l = len(k),
        x = ax + ((bx - ax) * left) / l,
        y = ay + ((by - ay) * left) / l,
        floor = boreAt(x, y, mouth.z)?.floor
      assert.ok(floor !== undefined, `${d} m in from (${mouth.x}, ${mouth.y})`)
      const bore = boreAhead(x, y, floor, -(bx - ax) / l, -(by - ay) / l, 6.75)
      assert.ok(
        Math.abs(bore!.to - d) <= 1,
        `${d} m in from (${mouth.x}, ${mouth.y}): to ${bore!.to}`,
      )
    }
  }
})
