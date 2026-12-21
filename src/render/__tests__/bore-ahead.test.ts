import assert from "node:assert/strict"
import { test } from "node:test"

import { groundZ } from "../../sim/map/ground.ts"
import { MAP } from "../../sim/map/index.ts"
import { AHEAD, boreAhead } from "../bore-ahead.ts"
import { SR445, tunnelAt } from "../mouths/__tests__/tunnels.ts"
import { residentAround } from "../testing.ts"

// The road tunnel the see-through cut opens over, on the SR445's 172 m tunnel by Groppoli
// (src/render/mouths/__tests__/tunnels.ts), from its east mouth, whose approach climbs to it 3–4 m
// over its last 20–30 m: under a cut 9 m across, as in a car.
const spawn = MAP.spawns.player
residentAround([SR445, spawn], 300)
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
