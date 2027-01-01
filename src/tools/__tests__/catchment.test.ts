import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"

import { burned, catchments, type Inflow, landBits } from "../catchment.ts"
import type { Profile } from "../profile-fit.ts"
import type { Stream } from "../share-water.ts"
import type { Grid } from "../terrain.ts"

/** A 4 m grid over 400 × 160 m falling 2 % to the east, and a polyline sampled every 2 m on its surface less 0.5 m. */
const cols = 101,
  rows = 41
const grid: Grid = {
  cell: 4,
  cols,
  rows,
  x0: 0,
  y0: 0,
  ax: 0,
  ay: 0,
  z: Float64Array.from({ length: cols * rows }, (_, n) => 100 - 0.02 * 4 * (n % cols)),
}
/** Streams 4 m wide through these OSM vertices, with no name. */
const streams = (...ids: ReadonlyArray<Stream["ids"]>): Array<Stream> =>
  ids.map((through) => ({ ids: through, w: 4 }))
/** A polyline sampled every 2 m, its surface `surface` there (the plane above less 0.5 m when not given). */
const profile = (
  pts: ReadonlyArray<readonly [number, number]>,
  surface: (x: number, y: number) => number = (x) => 99.5 - 0.02 * x,
): Profile => {
  const x: Array<number> = [],
    y: Array<number> = [],
    s: Array<number> = [],
    vertexSample: Array<number> = []
  let along = 0
  pts.forEach(([ax, ay], i) => {
    vertexSample.push(x.length)
    const [bx, by] = pts[i + 1] ?? [ax, ay],
      l = Math.hypot(bx - ax, by - ay),
      n = i + 1 < pts.length ? Math.max(1, Math.ceil(l / 2)) : 1
    for (let k = 0; k < n; k++) {
      x.push(ax + ((bx - ax) * k) / n)
      y.push(ay + ((by - ay) * k) / n)
      s.push(along + (l * k) / n)
    }
    along += l
  })
  return { x, y, s, z: Float64Array.from(x, (xi, k) => surface(xi, y[k]!)), vertexSample }
}

// Regression: each arm of a braid carried the whole river's area from the fork, so the rejoin added them up, doubling it. Then
// they shared it, but the arm D8 runs down read all of it there, so the rejoin had one and a half rivers.
test("catchments: a river's arms share its area at a fork and add up to it again where they rejoin", () => {
  const wp = [
    profile([
      [8, 80],
      [120, 80],
    ]),
    profile([
      [120, 80],
      [160, 120],
      [200, 80],
    ]),
    profile([
      [120, 80],
      [160, 40],
      [200, 80],
    ]),
    profile([
      [200, 80],
      [392, 80],
    ]),
  ]
  const braid = streams(
    ["source", "fork"],
    ["fork", "north", "rejoin"],
    ["fork", "south", "rejoin"],
    ["rejoin", "mouth"],
  )
  const [above, north, south, below] = catchments(
    { ...grid, z: Float64Array.from(grid.z) },
    wp,
    braid,
    undefined,
    [{ x: 0, y: 80, km2: 50, along: [wp[0]!] }],
  )
  const into = above!.at(-1)!,
    out = below![0]!
  assert.ok(into > 50, "the river above brings its 50 km²")
  assert.ok(Math.abs(north![0]! + south![0]! - into) < 1e-9, "the arms share what comes down")
  // Below the rejoin: what came down to the fork once, and what each arm gathered on its way.
  const gathered = north!.at(-1)! - north![0]! + (south!.at(-1)! - south![0]!)
  assert.ok(
    Math.abs(out - (into + gathered)) < 1e-9,
    `${out} km² below the rejoin against ${into} + ${gathered}`,
  )
  const hillside = (400 * 160) / 1e6
  assert.ok(out < 50 + hillside, `${out} km² below the rejoin, of 50 and the grid's ${hillside}`)
})

test("catchments fills and routes a grid of flats and pits to the same areas as before", () => {
  // Heights on a few whole metres, so most neighbours tie, and two streams across them.
  const cols = 61,
    rows = 47
  const g: Grid = {
    cell: 4,
    cols,
    rows,
    x0: 0,
    y0: 0,
    ax: 0,
    ay: 0,
    z: Float64Array.from({ length: cols * rows }, (_, n) => ((n * 7919) % 13) % 4),
  }
  const wp = [
    profile([
      [10, 30],
      [120, 90],
      [236, 100],
    ]),
    profile([
      [40, 170],
      [120, 90],
    ]),
  ]
  const areas = catchments(g, wp, streams(["a", "b", "c"], ["d", "b"]))
  // The grid ends as each node's upstream area, which the fill decides through the routing: the
  // same areas as the grid of their own the build allocated before (1f425d940e4a6bd8 pinned the
  // fill and the samples' areas then).
  const digest = createHash("sha256")
  digest.update(new Uint8Array(g.z.buffer))
  for (const a of areas) digest.update(new Uint8Array(a.buffer))
  assert.equal(digest.digest("hex").slice(0, 16), "6acef5cc9476d3b5")
})

test("catchments: an unlisted tile's nodes are outlets, as the box's edge is: they are never read, ground beside them drains out and they bring no area", () => {
  // A 4 m grid over 320 × 240 m rising 2 % east and 3 % north, its north-east corner (x 204…320,
  // y 144…240) unlisted, as an L's notch is, and a stream across the plane 44 m south of it that
  // the corner drains into (D8 runs south-west).
  const cols = 81,
    rows = 61
  const plane = (x: number, y: number) => 100 + 0.02 * x + 0.03 * y
  const inNotch = (n: number) => n % cols >= 51 && Math.floor(n / cols) >= 36
  const listed = Uint8Array.from({ length: cols * rows }, (_, n) => (inNotch(n) ? 0 : 1))
  const run = (notch: number | undefined, mask?: Uint8Array) => {
    const g: Grid = {
      cell: 4,
      cols,
      rows,
      x0: 0,
      y0: 0,
      ax: 0,
      ay: 0,
      z: Float64Array.from({ length: cols * rows }, (_, n) =>
        notch !== undefined && inNotch(n) ? notch : plane(4 * (n % cols), 4 * Math.floor(n / cols)),
      ),
    }
    const wp = [
      profile(
        [
          [312, 100],
          [8, 100],
        ],
        (x, y) => plane(x, y) - 0.5,
      ),
    ]
    const [area] = catchments(g, wp, streams(["source", "mouth"]), mask && landBits(mask))
    return { area: area!, nodes: g.z.filter((_, n) => listed[n] === 1) }
  }
  const masked = run(undefined, listed)
  // Peaks in the notch change nothing: its ground is never read.
  assert.deepEqual(run(1e4, listed), masked)
  // Its nodes are outlets below every node of ground, the listed nodes beside them an edge: the same
  // areas, at every listed node and sample, as a pit there that the box's edge drains.
  assert.deepEqual(run(-1e6), masked)
  // Read whole, the corner's ground drains into the stream.
  const whole = run(undefined)
  assert.ok(
    masked.area.at(-1)! < whole.area.at(-1)! - 0.01,
    `${masked.area.at(-1)} km² at the mouth against ${whole.area.at(-1)} with the notch's ground`,
  )
})

// Regression: the Aulella, cut at fivizzano's west edge 700 m short of the grid's (issue #18), lay
// level for 10 km in the fill, and D8 ran its 108 km² down a 2 m side stream beside it.
test("catchments: a river cut short of the grid's edge drains on down the water beyond the cut, not down a stream beside it", () => {
  // The river (50 km² coming in at its head) meanders between `a` and `b`, which a straight side
  // stream shares, its water 1 m over the river's; the play area cuts the river at x 300, 100 m short
  // of the grid's east edge, and the river runs on beyond it to the edge.
  const river = profile([
    [8, 80],
    [60, 80],
    [100, 140],
    [140, 20],
    [180, 140],
    [220, 20],
    [260, 80],
    [300, 80],
  ])
  const side = profile(
    [
      [60, 80],
      [260, 80],
    ],
    (x) => 100.5 - 0.02 * x,
  )
  const pieces = streams(["head", "a", "n1", "s1", "n2", "s2", "b", undefined], ["a", "b"])
  const run = (beyond: ReadonlyArray<Profile>) =>
    catchments(
      { ...grid, z: Float64Array.from(grid.z) },
      [river, side],
      pieces,
      undefined,
      [{ x: 0, y: 80, km2: 50, along: [river] }],
      beyond,
    )
  const [r, s] = run([
    profile([
      [300, 80],
      [400, 80],
    ]),
  ])
  assert.ok(Math.max(...s!) < 1, `the side stream gathers ${Math.max(...s!)} km²`)
  assert.ok(r!.at(-1)! > 50, `the river leaves with ${r!.at(-1)} km²`)
  // (With no water beyond the cut, the fill made the trenches a lake level with the ground past it,
  // and D8 took the shortest way across it: the side stream gathered 50 km².)
})

// Regression: the Canale del Torchio, coming in at the box's west edge, was an outlet 100 m under
// the ground there for the Torrente Bardine, which fosdinovo's edge cut 100 m short of the notch
// (issue #18): the Bardine's 58 km² drained out up the Torchio's trench, and the Bardine below their
// confluence counted them twice.
test("catchments: water coming in at the grid's edge is no outlet for the water it joins", () => {
  // A river (50 km² coming in at its head) joined at `c` by a tributary that comes in at the grid's
  // west edge, its water then ending 100 m short of the east edge with none mapped past it (a
  // culvert OSM leaves out, a cut with no water beyond).
  const above = profile([
      [8, 80],
      [100, 80],
    ]),
    tributary = profile([
      [0, 40],
      [100, 80],
    ]),
    below = profile([
      [100, 80],
      [300, 80],
    ])
  const [a, t, b] = catchments(
    { ...grid, z: Float64Array.from(grid.z) },
    [above, tributary, below],
    streams(["head", "c"], [undefined, "c"], ["c", undefined]),
    undefined,
    [{ x: 0, y: 80, km2: 50, along: [above] }],
  )
  assert.ok(Math.max(...t!) < 1, `the tributary gathers ${Math.max(...t!)} km²`)
  assert.ok(
    Math.abs(b![0]! - (a!.at(-1)! + t!.at(-1)!)) < 1e-9 && b![0]! < 51,
    `${b![0]} km² below the confluence`,
  )
})

// Regression: Bagnone's part grew Lunigiana's grid north of y 13000, where the Magra's, the
// Taverone's and the Rosaro's heads came in, and as their points lay off the box's edge they came in
// nowhere: the Magra left the play area with 1,148 km² of its 1,619 (issue #22).
test("catchments: an inflow comes in down its stream where it crosses a notch's edge, 12 m inside the grid, and nowhere at a point the grid holds ground round", () => {
  // The plane above with its north-west corner unlisted (x ≤ 100, y > 120), as an L's notch is, and
  // a stream coming out of it south along x 40, then east along y 80 to the grid's east edge.
  const inNotch = (n: number) => n % cols <= 25 && Math.floor(n / cols) > 30
  const listed = Uint8Array.from({ length: cols * rows }, (_, n) => (inNotch(n) ? 0 : 1))
  const stream = profile([
    [40, 156],
    [40, 80],
    [392, 80],
  ])
  const run = (inflows: ReadonlyArray<Inflow>) =>
    catchments(
      { ...grid, z: Float64Array.from(grid.z) },
      [stream],
      streams(["head", "mouth"]),
      landBits(listed),
      inflows,
    )[0]!
  const plain = run([])
  const inflow = (y: number) => [{ x: 40, y, km2: 12.5, along: [stream] }]
  // Across the notch's edge (its listed nodes at y 120), it comes in at the stream's sample 12 m
  // inside, y 108, carried on from there; 8 m upstream the stream gathers its own ground alone.
  const fed = run(inflow(120)),
    entry = stream.y.indexOf(108)
  assert.equal(fed[entry - 4], plain[entry - 4])
  for (let k = entry; k < stream.x.length; k++)
    assert.ok(Math.abs(fed[k]! - plain[k]! - 12.5) < 1e-9, `sample ${k}: ${fed[k]} - ${plain[k]}`)
  // The grid holds ground all round (40, 100), and none at (40, 140), in the notch: neither is a way in.
  assert.deepEqual(run(inflow(100)), plain)
  assert.deepEqual(run(inflow(140)), plain)
})

// The sea (issue #13): Liguria's DTM reads its water up to 2.7 m over the marinas, over the shore of
// the plain beside it, which drained nowhere but up out of its lowest corner.
test("catchments: the sea's nodes left out are outlets: its ground is never read, and the plain and a river burned to its shore drain into it", () => {
  // A plain over 400 × 160 m falling 1 % south to its shore at y 40 and 5 % either side down to a
  // river along x 200, which runs into the sea (y < 40) there; the sea's ground stands 2 m over the
  // shore, as the DTM reads the water, left out of the listed nodes as the build leaves it.
  const cols = 101,
    rows = 41
  const plain = (x: number, y: number) => 0.5 + 0.01 * (y - 40) + 0.05 * Math.abs(x - 200)
  const atSea = (n: number) => Math.floor(n / cols) < 10
  const run = (sea: number, mask?: Uint8Array) => {
    const g: Grid = {
      cell: 4,
      cols,
      rows,
      x0: 0,
      y0: 0,
      ax: 0,
      ay: 0,
      z: Float64Array.from({ length: cols * rows }, (_, n) =>
        atSea(n) ? sea : plain(4 * (n % cols), 4 * Math.floor(n / cols)),
      ),
    }
    const river = profile(
      [
        [200, 156],
        [200, 40],
      ],
      (x, y) => plain(x, y) - 0.5,
    )
    return catchments(g, [river], streams(["source", "mouth"]), mask && landBits(mask))[0]!
  }
  const outlets = Uint8Array.from({ length: cols * rows }, (_, n) => (atSea(n) ? 0 : 1))
  const sea = run(2.5, outlets)
  // Its ground counts for nothing: the plain drains into it as into a sea burned under everything.
  assert.deepEqual(run(1e4, outlets), sea)
  assert.deepEqual(run(-1e6), sea)
  // Its water reaches the river and goes out with it: at its mouth the river drains the plain
  // between the grid's west and east edges, 400 × 120 m, but the edges' own nodes; at its head on
  // the grid's north edge, next to nothing.
  assert.ok(Math.abs(sea.at(-1)! - 0.046) < 0.001, `${sea.at(-1)} km² at the mouth`)
  assert.ok(sea[0]! < 0.01, `${sea[0]} km² at the head`)
  // Read with the sea's ground in, the plain fills to its lowest way out, 1.7 m at the river's head:
  // its trench by the shore, burned 100 m deep, a lake that drains up it, the whole plain out there.
  const lake = run(2.5)
  assert.ok(lake[0]! > 0.046, `${lake[0]} km² at the head`)
})

test("burned gives each node its water, −2 where two burned it and −1 where none did, through its table's growth", () => {
  const owner = burned()
  // 100,000 nodes, far more than its first 65,536 slots hold at half full, scattered over 86 million.
  const node = (k: number) => (k * 861) % 86_000_000
  for (let k = 0; k < 100_000; k++) owner.burn(node(k), k % 4987)
  for (let k = 0; k < 100_000; k += 7) owner.burn(node(k), k % 4987) // the same water again
  for (let k = 0; k < 100_000; k += 5) owner.burn(node(k), (k + 1) % 4987) // another one
  for (let k = 0; k < 100_000; k++)
    assert.equal(owner.get(node(k)), k % 5 === 0 ? -2 : k % 4987, `node ${node(k)}`)
  assert.equal(owner.get(1), -1)
  assert.equal(owner.get(85_999_999), -1)
})
