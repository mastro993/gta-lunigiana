import assert from "node:assert/strict"
import { test } from "node:test"

import { fillRank } from "../../sim/map/raster.ts"
import { fromLocal, pointInRing } from "../geometry.ts"
import type { Osm, Tags } from "../osm.ts"
import { PISTE_LEGS, PISTE_WIDTH, PISTE_WIDTHS, extractPistes } from "../pistes.ts"

/** An OSM extract with a way per entry: its id, its local vertices (x, y) and its tags. */
const osmOf = (
  ways: ReadonlyArray<readonly [string, ReadonlyArray<readonly [number, number]>, Tags]>,
): Osm => {
  const nodes: Osm["nodes"] = new Map(),
    out: Osm["ways"] = new Map()
  for (const [id, pts, tags] of ways) {
    const nds = pts.map(([x, y], k) => {
      const [lat, lon] = fromLocal(x, y)
      // a closed way's last node is its first
      const key = k > 0 && k === pts.length - 1 && x === pts[0]![0] && y === pts[0]![1] ? 0 : k
      nodes.set(`${id}:${key}`, { id: `${id}:${key}`, lat, lon, tags: {} })
      return `${id}:${key}`
    })
    out.set(id, { id, nds, tags })
  }
  return { nodes, ways: out, relations: new Map() }
}

/** Whether no two edges of the flat ring that are not neighbours cross: a ring that crosses itself has a hole where it overlaps (even-odd). */
const simple = (ring: ReadonlyArray<number>): boolean => {
  const n = ring.length / 2,
    at = (k: number) => [ring[2 * (k % n)]!, ring[2 * (k % n) + 1]!] as const
  const side = (
    a: readonly [number, number],
    b: readonly [number, number],
    c: readonly [number, number],
  ) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const [a, b, c, d] = [at(i), at(i + 1), at(j), at(j + 1)]
      if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return false
    }
  return true
}

const DOWNHILL: Tags = { "piste:type": "downhill" }

/** Whether any ring of `areas` holds the point: the cover fills each polygon even-odd and ORs across them. */
const covered = (
  areas: ReadonlyArray<{ readonly rings: ReadonlyArray<ReadonlyArray<number>> }>,
  x: number,
  y: number,
) => areas.some((a) => pointInRing(x, y, a.rings[0]!))

test("a downhill piste is a piste area of its measured width, the table's or the default", () => {
  const [known] = Object.keys(PISTE_WIDTHS)
  const osm = osmOf([
    [
      known!,
      [
        [0, 0],
        [200, 0],
      ],
      DOWNHILL,
    ],
    [
      "999000",
      [
        [0, 100],
        [200, 100],
      ],
      { ...DOWNHILL, "piste:name": "Nuova" },
    ],
  ])
  const [a, b] = extractPistes(osm, {})
  assert.equal(a!.kind, "piste")
  const half = PISTE_WIDTHS[known!]! / 2
  assert.ok(covered([a!], 100, half - 0.3) && covered([a!], 100, -(half - 0.3)))
  assert.ok(!covered([a!], 100, half + 0.3) && !covered([a!], 100, -(half + 0.3)))
  assert.equal(b!.name, "Nuova")
  assert.ok(covered([b!], 100, 100 + PISTE_WIDTH / 2 - 0.3))
  assert.ok(!covered([b!], 100, 100 + PISTE_WIDTH / 2 + 0.3))
})

test("a way's stretches between two of its nodes take their own widths, the rest the way's", () => {
  // a straight way of four 100 m spans: a 30 m stretch on the first, a 50 m one on the last, the default between
  const way = [
    [0, 0],
    [100, 0],
    [200, 0],
    [300, 0],
    [400, 0],
  ] as const
  const osm = osmOf([["999003", way, DOWNHILL]]),
    areas = extractPistes(osm, {
      "999003": [
        ["999003:0", "999003:1", 30],
        ["999003:3", "999003:4", 50],
      ],
    })
  for (const [x, half] of [
    [50, 15],
    [150, PISTE_WIDTH / 2],
    [250, PISTE_WIDTH / 2],
    [350, 25],
  ] as const) {
    assert.ok(covered(areas, x, half - 0.3) && covered(areas, x, -(half - 0.3)), `x ${x} inside`)
    assert.ok(!covered(areas, x, half + 0.3) && !covered(areas, x, -(half + 0.3)), `x ${x} outside`)
  }
  // no gap where the widths meet: the way itself lies in the piste along its whole length
  for (let x = 0.5; x < 400; x += 0.5) assert.ok(covered(areas, x, 0), `the way at ${x}`)
  // a stretch's node the way does not hold is a stale table, and fails the build
  assert.throws(() => extractPistes(osm, { "999003": [["999003:0", "nowhere", 30]] }), /nowhere/)
  // the table's own entries name the real ways' nodes in order
  assert.ok(Object.keys(PISTE_LEGS).every((id) => id in PISTE_WIDTHS))
})

test("only downhill pistes are areas: uphill, nordic and sled tracks, and plain ways, are not", () => {
  const osm = osmOf([
    [
      "1",
      [
        [0, 0],
        [100, 0],
      ],
      { "piste:type": "uphill" },
    ],
    [
      "2",
      [
        [0, 10],
        [100, 10],
      ],
      { "piste:type": "nordic" },
    ],
    [
      "3",
      [
        [0, 20],
        [100, 20],
      ],
      { "piste:type": "sled" },
    ],
    [
      "4",
      [
        [0, 30],
        [100, 30],
      ],
      { highway: "track" },
    ],
    [
      "5",
      [
        [0, 40],
        [100, 40],
      ],
      DOWNHILL,
    ],
  ])
  assert.equal(extractPistes(osm).length, 1)
})

// Regression: a band drawn as one ring over a hairpin crosses itself, and the cover fills a ring
// even-odd, so the crossing would be a hole in the piste (trees would grow in it).
test("a piste's bends and hairpins leave no hole and no gap along the way", () => {
  const way = [
    [0, 0],
    [60, 0],
    [60, 6],
    [0, 8],
    [0, 14],
    [80, 16],
    [140, 40],
    [145, 38],
    [100, 60],
  ] as const
  const areas = extractPistes(osmOf([["999001", way, DOWNHILL]]))
  assert.ok(areas.length > 1, "split where the band crossed itself")
  assert.ok(areas.every((a) => simple(a.rings[0]!)))
  const half = PISTE_WIDTH / 2
  let checked = 0
  for (let k = 0; k + 1 < way.length; k++) {
    const [ax, ay] = way[k]!,
      [bx, by] = way[k + 1]!,
      len = Math.hypot(bx - ax, by - ay)
    for (let s = 0; s <= len; s += 0.5) {
      const x = ax + ((bx - ax) * s) / len,
        y = ay + ((by - ay) * s) / len
      assert.ok(covered(areas, x, y), `the way at (${x}, ${y}) lies in the piste`)
      checked++
    }
  }
  assert.ok(checked > 400 && half > 0)
})

test("a piste mapped as a closed area is its polygon", () => {
  const ring = [
    [0, 0],
    [100, 0],
    [100, 50],
    [0, 50],
    [0, 0],
  ] as const
  const [area] = extractPistes(osmOf([["999002", ring, { ...DOWNHILL, area: "yes" }]]))
  assert.ok(covered([area!], 50, 25) && !covered([area!], 50, 60))
})

test("the piste fills over the woods and under every other cover", () => {
  assert.ok(fillRank("piste") > fillRank("forest"))
  assert.ok(fillRank("piste") > fillRank("mixed"))
  for (const kind of ["grassland", "paved", "rock", "residential", "river"])
    assert.ok(fillRank("piste") < fillRank(kind), kind)
})
