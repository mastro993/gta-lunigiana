import assert from "node:assert/strict"
import { test } from "node:test"

import {
  CROWN_RADII,
  crownOf,
  heightOf,
  OLIVE_TREES,
  TALLEST_TREE,
  TILE,
} from "../../sim/map/kinds.ts"
import { type CanopySource, NO_CANOPY, steps } from "../canopy.ts"
import type { BuildingF, RoadF, WaterF } from "../features.ts"
import { hash01 } from "../geometry.ts"
import type { Rect } from "../region.ts"
import { mergeTrees, scatterTrees, type TreeFeatures, treeScatter } from "../trees.ts"

/** Lucido's lattice anchor and built terrain. */
const LUCIDO = {
  anchor: { x: -2900, y: -6100 },
  bounds: { minX: -2900, minY: -6100, maxX: 4900, maxY: 3900 },
}

/** Tile (i, j)'s box. */
const tileBox = (i: number, j: number): Rect => [TILE * i, TILE * j, TILE * (i + 1), TILE * (j + 1)]

/** A box's ring. */
const ring = ([x0, y0, x1, y1]: Rect) => [x0, y0, x1, y0, x1, y1, x0, y1]

/** A stream of width `w` along `pts`. */
const stream = (id: number, pts: ReadonlyArray<readonly [number, number]>): WaterF => ({
  id,
  kind: "stream",
  w: 6,
  bed: 4,
  depth: 1,
  pts: pts.map(([x, y]) => ({ x, y })),
})

const road: RoadF = {
  id: 1,
  cls: "residential",
  w: 5,
  surface: "asphalt",
  private: false,
  pts: [
    { x: 1950, y: 1900 },
    { x: 2050, y: 1960 },
  ],
}

const house: BuildingF = {
  id: 2,
  evidence: { claims: ["house"] },
  height: 6,
  outer: ring([-20, -30, -5, -15]),
}

/** Nothing but `areas`. */
const only = (...areas: TreeFeatures["areas"]): TreeFeatures => ({
  areas,
  roads: [],
  buildings: [],
  water: [],
  rail: [],
})

/** No pinned canopy anywhere: the flat canopy of the land cover alone. */
const noCanopy: CanopySource = ({ cols, rows }) => new Uint8Array(cols * rows).fill(NO_CANOPY)

/** A pinned canopy of `m(x, y)` metres at each 2 m pixel's centre (NaN: none pinned), on the pixels from `anchor`. */
const pinned =
  (m: (x: number, y: number) => number, anchor = LUCIDO.anchor): CanopySource =>
  ({ c0, r0, cols, rows }) => {
    const out = new Uint8Array(cols * rows)
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const h = m(anchor.x + 2 * (c0 + c) + 1, anchor.y + 2 * (r0 + r) + 1)
        out[r * cols + c] = Number.isNaN(h) ? NO_CANOPY : steps(h)
      }
    return out
  }

/** Single-pixel crowns of `peaks` [x, y, m] (pixel centres) over open ground, nothing pinned elsewhere but 0. */
const crowns = (peaks: ReadonlyArray<readonly [number, number, number]>) =>
  pinned((x, y) => peaks.find(([px, py]) => px === x && py === y)?.[2] ?? 0)

/** The lattice point of cell (gi, gj) on lucido's anchor, as the scatter jitters it. */
const latticePoint = (gi: number, gj: number) => {
  const step = Math.sqrt(50)
  return [
    LUCIDO.anchor.x + (gi + hash01(gi, gj, 1)) * step,
    LUCIDO.anchor.y + (gj + hash01(gi, gj, 2)) * step,
  ] as const
}

/** Whether a lattice point rounds into the 2 m pixel centred on (x, y): a single-pixel crown there would hold a lattice tree. */
const latticeIn = (x: number, y: number) => {
  const step = Math.sqrt(50),
    gi = Math.floor((x - LUCIDO.anchor.x) / step),
    gj = Math.floor((y - LUCIDO.anchor.y) / step)
  for (let j = gj - 1; j <= gj + 1; j++)
    for (let i = gi - 1; i <= gi + 1; i++) {
      const [lx, ly] = latticePoint(i, j)
      if (Math.abs(Math.round(lx) + 0.5 - x) <= 1 && Math.abs(Math.round(ly) + 0.5 - y) <= 1)
        return true
    }
  return false
}

/** The trees of `list` as "x,y" by kind of id: the lattice's, the treetops' and the olives'. */
const byKind = ({ trees, ids }: { readonly trees: Int32Array; readonly ids: Int32Array }) => {
  const out = {
    lattice: [] as Array<string>,
    tops: [] as Array<string>,
    olives: [] as Array<string>,
  }
  ids.forEach((id, k) =>
    (id >= OLIVE_TREES ? out.olives : id >= 2 ** 28 ? out.tops : out.lattice).push(
      `${trees[3 * k]},${trees[3 * k + 1]}`,
    ),
  )
  return out
}

// Two woods astride seams, each holding a pair of lattice points that round onto one spot of a
// seam from either side of it (at (2000, 1975) and (126, 0), found by search), a meadow across the
// x = 2000 seam, a road and a house, on the flat canopy; and crowns on the seams, pinned: two
// rivals 4 m apart astride x = 2000, the higher west of it, and a lone one just north of y = 2000.
const FEATURES: TreeFeatures = {
  areas: [
    { kind: "forest", rings: [ring([1900, 1900, 2100, 2050])] },
    { kind: "forest", rings: [ring([-100, -100, 226, 100])] },
    { kind: "meadow", rings: [ring([1990, 1920, 2010, 1940])] },
  ],
  roads: [road],
  buildings: [house],
  water: [],
  rail: [],
}
const SEAM_CROWNS = pinned((x, y) =>
  x === 1999 && y === 1301
    ? 9
    : x === 2003 && y === 1301
      ? 8
      : x === 1001 && y === 2001
        ? 7
        : Number.NaN,
)

test("the scatters of the tiles, merged by id, are the scatter of their whole box, seam pairs and treetops on the seams included", () => {
  // The fixture holds what the seams test: two lattice points rounding onto one spot of a seam,
  // one from each side of it, both in a wood; and crowns no lattice point rounds into.
  const pairs = [
    [2000, 1975],
    [126, 0],
  ].filter(([sx, sy]) => {
    const from = new Set<string>()
    const step = Math.sqrt(50),
      gi = Math.floor((sx! - LUCIDO.anchor.x) / step),
      gj = Math.floor((sy! - LUCIDO.anchor.y) / step)
    for (let j = gj - 1; j <= gj + 1; j++)
      for (let i = gi - 1; i <= gi + 1; i++) {
        const [x, y] = latticePoint(i, j)
        if (Math.round(x) === sx && Math.round(y) === sy)
          from.add(`${Math.floor(x / TILE)}_${Math.floor(y / TILE)}`)
      }
    return from.size === 2
  })
  assert.equal(pairs.length, 2)
  for (const [x, y] of [
    [1999, 1301],
    [2003, 1301],
    [1001, 2001],
  ] as const)
    assert.ok(!latticeIn(x, y), `${x}, ${y}`)
  const scatter = treeScatter(FEATURES, LUCIDO, SEAM_CROWNS)
  const tiles = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => scatter(tileBox(i, j))))
  const whole = scatter([-2000, -2000, 4000, 4000])
  const merged = mergeTrees(tiles, (n) => new Int32Array(n))
  assert.deepEqual(Array.from(merged.ids), Array.from(whole.ids))
  assert.deepEqual(Array.from(merged.trees), Array.from(whole.trees))
  // Each pair's spot holds one tree, owned by the tile of its rounded point.
  for (const [sx, sy] of pairs) {
    const at: Array<number> = []
    for (let k = 0; k < whole.ids.length; k++)
      if (whole.trees[3 * k] === sx && whole.trees[3 * k + 1] === sy) at.push(k)
    assert.equal(at.length, 1, `${sx}, ${sy}`)
  }
  // The higher of the two rivals astride x = 2000 and the lone crown by y = 2000 hold the treetops'
  // trees; ids ascend without repeats.
  assert.deepEqual(byKind(whole).tops, ["1999,1301", "1001,2001"])
  assert.ok(whole.ids.every((id, k) => k === 0 || id > whole.ids[k - 1]!))
})

test("a tree keeps its place and id as the region's box grows: the lattice starts at the anchor, not the bounds", () => {
  const grown = {
    anchor: LUCIDO.anchor,
    bounds: { minX: -8900, minY: -10100, maxX: 8900, maxY: 7900 },
  }
  for (const [i, j] of [
    [1, 0],
    [0, -1],
  ] as const) {
    const before = treeScatter(FEATURES, LUCIDO, SEAM_CROWNS)(tileBox(i, j)),
      after = treeScatter(FEATURES, grown, SEAM_CROWNS)(tileBox(i, j))
    assert.ok(before.ids.length > 100)
    assert.deepEqual(Array.from(after.ids), Array.from(before.ids))
    assert.deepEqual(Array.from(after.trees), Array.from(before.trees))
  }
})

test("the lattice stands where the pinned canopy is 3 m or more, whatever the land cover, and nowhere under 3 m", () => {
  // 2.5 m west of x = 300, 3 m east of it, over a field and a village: no wood drawn anywhere.
  const canopy = pinned((x) => (x < 300 ? 2.5 : 3))
  const { trees, ids } = treeScatter(
    only(
      { kind: "farmland", rings: [ring([100, 100, 500, 200])] },
      { kind: "residential", rings: [ring([100, 200, 500, 300])] },
    ),
    LUCIDO,
    canopy,
  )([100, 100, 500, 300])
  const xs = Array.from({ length: ids.length }, (_, k) => trees[3 * k]!)
  assert.ok(xs.every((x) => x >= 300))
  // 200 × 200 m at a tree a 50 m² cell: 800, give or take the edges; an even canopy holds no
  // treetop, as each pixel's neighbour south or west is as high and first in id order.
  assert.ok(ids.length > 760 && ids.length < 840, `${ids.length} trees`)
  assert.deepEqual(byKind({ trees, ids }).tops, [])
})

test("a lone crown off the lattice gets its tree at its treetop; of two within 6 m the higher wins, of two as high the first in id order", () => {
  const spots = [
    // A lone crown.
    [1001, 1001, 10],
    // Two 4 m apart, the east one higher.
    [1001, 1101, 8],
    [1005, 1101, 10],
    // Two as high 4 m apart: the west one, first in id order, wins.
    [1001, 1201, 9],
    [1005, 1201, 9],
    // Two 8 m apart: both stand.
    [1001, 1301, 9],
    [1009, 1301, 12],
  ] as const
  for (const [x, y] of spots) assert.ok(!latticeIn(x, y), `${x}, ${y}`)
  const scatter = treeScatter(only(), LUCIDO, crowns(spots))([900, 900, 1100, 1400])
  assert.deepEqual(byKind(scatter), {
    lattice: [],
    tops: ["1001,1001", "1005,1101", "1001,1201", "1001,1301", "1009,1301"],
    olives: [],
  })
  // A crown under 3 m is none.
  assert.equal(
    treeScatter(only(), LUCIDO, crowns([[1001, 1001, 2.5]]))([900, 900, 1100, 1100]).ids.length,
    0,
  )
})

test("a hedgerow's crowns get their trees where the lattice puts none near them", () => {
  // A 2 m hedge along y = 1501, 3–7 m high in a 10 m wave, across a meadow.
  const hedge = pinned((x, y) =>
    y === 1501 && x > 1000 && x < 1200 ? 5 + 2 * Math.sin((2 * Math.PI * x) / 10) : 0,
  )
  const { lattice, tops } = byKind(treeScatter(only(), LUCIDO, hedge)([900, 1400, 1300, 1600]))
  // A crest every 10 m: 20 along the hedge, each with a tree within 4 m.
  const crests = Array.from({ length: 20 }, (_, n) => 1003 + 10 * n)
  const trees = [...lattice, ...tops].map((t) => t.split(",").map(Number) as [number, number])
  for (const cx of crests)
    assert.ok(
      trees.some(([x, y]) => Math.hypot(x - cx, y - 1501) <= 4),
      `crest at ${cx}`,
    )
  assert.ok(tops.length >= 10, `${tops.length} treetops' trees`)
})

test("no stream grows bank trees, and a stream's bed keeps the canopy's trees off it", () => {
  const water = [
    stream(7, [
      [1800, 1000],
      [2200, 1000],
    ]),
  ]
  const open = treeScatter({ ...only(), water }, LUCIDO, noCanopy)([1700, 900, 2300, 1100])
  assert.equal(open.ids.length, 0)
  const wooded = treeScatter(
    { ...only(), water },
    LUCIDO,
    pinned(() => 10),
  )([1700, 900, 2300, 1100])
  assert.ok(wooded.ids.length > 2000, `${wooded.ids.length} trees`)
  for (let k = 0; k < wooded.ids.length; k++) {
    const x = wooded.trees[3 * k]!,
      y = wooded.trees[3 * k + 1]!
    if (x >= 1800 && x <= 2200) assert.ok(Math.abs(y - 1000) >= 4, `${x}, ${y} in the bed`)
  }
})

test("the water areas, the sand and the pistes keep the canopy's trees out, whatever is drawn over them; fields, gravel and rock no longer do", () => {
  const box: Rect = [100, 100, 400, 300]
  const grown = (kind: string) =>
    treeScatter(
      only({ kind, rings: [ring([250, 100, 400, 300])] }),
      LUCIDO,
      pinned(() => 10),
    )([100, 100, 400, 300])
  const all = treeScatter(
    only(),
    LUCIDO,
    pinned(() => 10),
  )(box)
  for (const kind of ["sand", "sea", "river", "lake", "piste"]) {
    const over = grown(kind)
    assert.ok(over.ids.length > 0.45 * all.ids.length, kind)
    for (let k = 0; k < over.ids.length; k++)
      assert.ok(over.trees[3 * k]! < 251, `${kind}: tree ${k} on it`)
  }
  for (const kind of ["farmland", "residential", "pebble", "rock"])
    assert.deepEqual(grown(kind), all, kind)
  // A river's gravel drawn over its polygon, and rock over a beach's sand: still the water's and
  // the sand's (regression: the river polygons' gravel took trees).
  for (const [under, over] of [
    ["river", "pebble"],
    ["sand", "rock"],
  ]) {
    const east = ring([250, 100, 400, 300])
    const covered = treeScatter(
      only({ kind: under!, rings: [east] }, { kind: over!, rings: [east] }),
      LUCIDO,
      pinned(() => 10),
    )(box)
    assert.ok(covered.ids.length > 0.45 * all.ids.length, `${over} over ${under}`)
    for (let k = 0; k < covered.ids.length; k++)
      assert.ok(covered.trees[3 * k]! < 251, `${over} over ${under}: tree ${k} on it`)
  }
})

test("on the flat canopy the woods the land cover draws grow the lattice's trees and no treetop; an area drawn over a wood keeps them out", () => {
  const box: Rect = [100, 100, 400, 300]
  const grown = (kind: string, ...over: TreeFeatures["areas"]) =>
    treeScatter(only({ kind, rings: [ring(box)] }, ...over), LUCIDO, noCanopy)([0, 0, 500, 500])
  const forest = grown("forest")
  assert.ok(forest.ids.length > 1000, `${forest.ids.length} trees`)
  assert.ok(
    forest.ids.every((id) => id < 2 ** 28),
    "the lattice's alone",
  )
  for (const kind of ["conifer", "mixed"]) assert.deepEqual(grown(kind), forest, kind)
  // A field across the wood's east half, as OSM's farmland over a UCS wood.
  const field = grown("conifer", { kind: "farmland", rings: [ring([250, 100, 400, 300])] })
  assert.ok(field.ids.length > 0 && field.ids.length < forest.ids.length)
  for (let k = 0; k < field.ids.length; k++) assert.ok(field.trees[3 * k]! < 251, `tree ${k}`)
  // A pinned canopy, where a source measured one, stands instead of the flat one.
  const measured = treeScatter(
    only({ kind: "forest", rings: [ring(box)] }),
    LUCIDO,
    pinned((x) => (x < 250 ? 1 : Number.NaN)),
  )([0, 0, 500, 500])
  assert.ok(measured.ids.length > 0)
  for (let k = 0; k < measured.ids.length; k++) assert.ok(measured.trees[3 * k]! >= 249)
})

test("beyond the play area the trees keep off the roads, water, rail and buildings the map leaves out", () => {
  // A wood with, beyond the play area, a road along y = 1950, a stream along y = 2000, a track along
  // y = 2050 and a house, none of them in the map.
  const window: Rect = [2200, 1900, 2400, 2100]
  const wood = only({ kind: "forest", rings: [ring(window)] })
  const along = (y: number) => [
    { x: 2190, y },
    { x: 2410, y },
  ]
  const beyond = {
    roads: [{ ...road, pts: along(1950) }],
    water: [
      stream(
        4,
        along(2000).map(({ x, y }) => [x, y] as const),
      ),
    ],
    rail: [{ id: 5, pts: along(2050) }],
    buildings: [{ ...house, outer: ring([2300, 1960, 2340, 1990]) }],
  }
  const scatter = (f: TreeFeatures) => treeScatter(f, LUCIDO, noCanopy)(window)
  /** The trees on any of them: nearer than the road's w/2 + 2 m, the bed, the rail's 6 m or the house's 2 m. */
  const on = ({ trees }: ReturnType<typeof scatter>) => {
    const hit: Array<string> = []
    for (let k = 0; k < trees.length; k += 3) {
      const x = trees[k]!,
        y = trees[k + 1]!
      if (
        Math.abs(y - 1950) < 4.5 ||
        Math.abs(y - 2000) < 4 ||
        Math.abs(y - 2050) < 6 ||
        (x > 2298 && x < 2342 && y > 1958 && y < 1992)
      )
        hit.push(`${x},${y}`)
    }
    return hit
  }
  const open = scatter(wood),
    kept = scatter({ ...wood, beyond })
  assert.ok(on(open).length > 50, `${on(open).length} trees on them with nothing to keep off`)
  assert.deepEqual(on(kept), [])
  // Every tree kept stands where it stood, with its id.
  const ids = new Map(
    Array.from(open.ids, (id, k) => [id, `${open.trees[3 * k]},${open.trees[3 * k + 1]}`]),
  )
  kept.ids.forEach((id, k) =>
    assert.equal(ids.get(id), `${kept.trees[3 * k]},${kept.trees[3 * k + 1]}`),
  )
  assert.ok(kept.ids.length > 300)
})

test("the last treetop cell's tree gets the largest id, whose look's seeds stay below 2^32, where hash01 tells them apart", () => {
  // Treetop cells number 16384 each way from the anchor: (16383, 16383) is the last, 65532–65536 m
  // north-east of it.
  const far = { anchor: { x: 0, y: 0 }, bounds: { minX: 0, minY: 0, maxX: 65536, maxY: 65536 } }
  const crown = (anchor: { x: number; y: number }) =>
    pinned((x, y) => (x === 65533 && y === 65533 ? 10 : 0), anchor)
  const window: Rect = [64000, 64000, 66000, 66000]
  const { trees, ids } = treeScatter(only(), far, crown(far.anchor))(window)
  const last = ids.length - 1
  assert.deepEqual([trees[3 * last], trees[3 * last + 1]], [65533, 65533])
  assert.equal(ids[last], 2 ** 28 + 2 ** 30 - 1)
  // The render seeds a look from 3 * id (a mirror's from one more), past int32 for treetops' trees:
  // hash01 takes each number through ToInt32, so seeds 2^32 apart look alike, and below 2^32 none do.
  const seed = 3 * ids[last] + 1
  assert.ok(seed > 2 ** 31 && seed < 2 ** 32, `${seed}`)
  assert.equal(hash01(seed, 11), hash01(seed - 2 ** 32, 11))
  // A cell further would wrap, so the scatter throws there.
  const shifted = { ...far, anchor: { x: -4, y: -4 } }
  assert.throws(
    () => treeScatter(only(), shifted, crown(shifted.anchor))(window),
    /past the 16384 cells the ids number/,
  )
})

/** The trees `treeScatter` grows on lucido's anchor in [0, 500)² over an olive grove on `box`, the areas `over` and `canopy`. */
const grove = (
  box: Rect,
  over: TreeFeatures["areas"] = [],
  canopy: CanopySource = noCanopy,
  ground: Pick<Parameters<typeof treeScatter>[1], "anchor" | "bounds"> = LUCIDO,
) =>
  treeScatter(
    only({ kind: "olive", rings: [ring(box)] }, ...over),
    ground,
    canopy,
  )([0, 0, 500, 500])

test("an olive grove grows olives on a 7 m lattice of their own, numbered from OLIVE_TREES, each 2, 3 or 4 m into its cell", () => {
  const box: Rect = [100, 100, 380, 310]
  const { trees, ids } = grove(box)
  // 280 × 210 m at a tree a 7 m cell: 40 × 30, give or take a row at the edges.
  assert.ok(ids.length >= 39 * 29 && ids.length <= 41 * 31, `${ids.length} olives`)
  assert.ok(ids.every((id, k) => id >= OLIVE_TREES && (k === 0 || id > ids[k - 1]!)))
  // How far into its cell from the anchor each olive stands, east and north, and how many of each.
  const into = new Map<string, number>()
  for (let k = 0; k < ids.length; k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!
    assert.ok(x >= 100 && x <= 380 && y >= 100 && y <= 310, `${x}, ${y} in the grove`)
    for (const [axis, d] of [
      ["x", (x - LUCIDO.anchor.x) % 7],
      ["y", (y - LUCIDO.anchor.y) % 7],
    ] as const)
      into.set(`${axis}${d}`, (into.get(`${axis}${d}`) ?? 0) + 1)
  }
  assert.deepEqual([...into.keys()].sort(), ["x2", "x3", "x4", "y2", "y3", "y4"])
  for (const axis of ["x", "y"])
    assert.ok(into.get(`${axis}3`)! > into.get(`${axis}2`)! + into.get(`${axis}4`)! - 100)
})

test("an olive grove over a wood or a field grows olives and the wood's trees none, and an area drawn over a grove, or sand under it, keeps the olives out", () => {
  const box: Rect = [100, 100, 400, 300]
  const all = grove(box)
  // A beach's sand under the grove's east half keeps the olives off it, though the grove draws
  // over it: no tree stands on the sand.
  const sand = grove(box, [{ kind: "sand", rings: [ring([250, 100, 400, 300])] }])
  assert.ok(sand.ids.length > 0.45 * all.ids.length && sand.ids.length < 0.55 * all.ids.length)
  for (let k = 0; k < sand.ids.length; k++) assert.ok(sand.trees[3 * k]! < 251, `olive ${k}`)
  // OSM's forest under the grove's west third and a field under its middle, as the grove draws
  // over them; a park over its east third.
  const over = grove(box, [
    { kind: "forest", rings: [ring([100, 100, 200, 300])] },
    { kind: "farmland", rings: [ring([200, 100, 300, 300])] },
    { kind: "park", rings: [ring([300, 100, 400, 300])] },
  ])
  assert.ok(
    over.ids.every((id) => id >= OLIVE_TREES),
    "olives alone",
  )
  const xs = Array.from({ length: over.ids.length }, (_, k) => over.trees[3 * k]!)
  assert.ok(xs.every((x) => x <= 301))
  assert.ok(xs.length > 0.63 * all.ids.length && xs.length < 0.7 * all.ids.length)
  assert.ok(xs.filter((x) => x < 200).length > 0.3 * all.ids.length, "in the wood's third")
})

test("in a grove an olive stands where the canopy is 1.5 m to under 8 m, none under, and from 8 m the woods have taken it back", () => {
  const box: Rect = [100, 100, 400, 300]
  const [x0, y0, x1, y1] = box
  const grown = (m: number) =>
    byKind(
      grove(
        box,
        [],
        pinned((x, y) => (x > x0 && x < x1 && y > y0 && y < y1 ? m : 0)),
      ),
    )
  const flat = byKind(grove(box))
  assert.deepEqual(grown(1), { lattice: [], tops: [], olives: [] })
  for (const m of [1.5, 4, 7.5]) assert.deepEqual(grown(m), flat, `${m} m`)
  const taken = grown(8)
  assert.equal(taken.olives.length, 0)
  assert.ok(taken.lattice.length > 1000, `${taken.lattice.length} wood's trees`)
})

test("an olive keeps its place and id as the region's box grows, and the scatters of the tiles are the whole box's", () => {
  const box: Rect = [1900, 1900, 2100, 2100]
  const grown = {
    anchor: LUCIDO.anchor,
    bounds: { minX: -8900, minY: -10100, maxX: 8900, maxY: 7900 },
  }
  const features = only({ kind: "olive", rings: [ring(box)] })
  const whole = treeScatter(features, LUCIDO, noCanopy)([1000, 1000, 3000, 3000])
  assert.ok(whole.ids.length > 700, `${whole.ids.length} olives`)
  assert.deepEqual(treeScatter(features, grown, noCanopy)([1000, 1000, 3000, 3000]), whole)
  const scatter = treeScatter(features, LUCIDO, noCanopy)
  const merged = mergeTrees(
    [0, 1].flatMap((j) => [0, 1].map((i) => scatter(tileBox(i, j)))),
    (n) => new Int32Array(n),
  )
  assert.deepEqual(Array.from(merged.ids), Array.from(whole.ids))
  assert.deepEqual(Array.from(merged.trees), Array.from(whole.trees))
})

test("the last olive cell's id stays an int32, and a cell further throws", () => {
  // Olive cells number 8192 each way from the anchor: (8191, 8191) is the last, 57,337–57,344 m
  // north-east of it.
  const far = { anchor: { x: 0, y: 0 }, bounds: { minX: 0, minY: 0, maxX: 57400, maxY: 57400 } }
  const features = only({ kind: "olive", rings: [ring([57300, 57300, 57344, 57344])] })
  const { ids } = treeScatter(features, far, noCanopy)([56000, 56000, 58000, 58000])
  assert.equal(ids.at(-1), OLIVE_TREES + 2 ** 28 - 1)
  assert.ok(ids.at(-1)! < 2 ** 31)
  assert.throws(
    () =>
      treeScatter(
        features,
        { ...far, anchor: { x: -8, y: -8 } },
        noCanopy,
      )([56000, 56000, 58000, 58000]),
    /past the 8192 cells the ids number/,
  )
})

test("scatterTrees scatters each of the region's tiles and none other", () => {
  const tiles = [-1, 0].flatMap((j) => [-1, 0].map((i) => ({ i, j })))
  const canopy = pinned(() => 10)
  const parts = scatterTrees(only(), { ...LUCIDO, tiles }, canopy)
  assert.equal(parts.length, 4)
  parts.forEach((part, n) => {
    const { i, j } = tiles[n]!
    assert.deepEqual(part, treeScatter(only(), LUCIDO, canopy)(tileBox(i, j)))
    assert.ok(part.ids.length > 70_000)
  })
})

test("each tree is as tall as the canopy's highest within 2 m of it, to its half-metre steps", () => {
  // A rough canopy, 3–30 m from pixel to pixel.
  const rough = (x: number, y: number) => 3 + 27 * hash01(x, y, 99)
  const { trees, ids } = treeScatter(only(), LUCIDO, pinned(rough))([1000, 1000, 1100, 1100])
  assert.ok(ids.length > 150, `${ids.length} trees`)
  ids.forEach((_, k) => {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!
    let top = 0
    // the pixel centres (odd metres on lucido's anchor) within 2 m
    for (let cy = 2 * Math.floor((y - 3) / 2) + 1; cy <= y + 2; cy += 2)
      for (let cx = 2 * Math.floor((x - 3) / 2) + 1; cx <= x + 2; cx += 2)
        if ((cx - x) ** 2 + (cy - y) ** 2 <= 4) top = Math.max(top, steps(rough(cx, cy)) / 2)
    assert.equal(heightOf(trees[3 * k + 2]!), top, `tree ${ids[k]} at ${x}, ${y}`)
  })
})

test("no tree stands taller than TALLEST_TREE, however high the canopy reads", () => {
  const spike = treeScatter(only(), LUCIDO, crowns([[1001, 1001, 120]]))([900, 900, 1100, 1100])
  assert.equal(spike.ids.length, 1)
  assert.equal(heightOf(spike.trees[2]!), TALLEST_TREE)
})

test("a crown is as wide as the canopy round it: a lone 2 m crown's is the narrowest, a dome's where it falls under half its height", () => {
  const lone = treeScatter(only(), LUCIDO, crowns([[1001, 1001, 20]]))([900, 900, 1100, 1100])
  assert.deepEqual(Array.from(lone.trees), [1001, 1001, lone.trees[2]!])
  assert.equal(heightOf(lone.trees[2]!), 20)
  assert.equal(crownOf(lone.trees[2]!), CROWN_RADII.least)
  // A dome 20 m tall at a lattice tree with no other lattice point within 8 m, falling 3 m a metre:
  // under half its height from 3.3 m out, as near as its 2 m pixels tell.
  let at: readonly [number, number] | undefined
  for (let gi = 280; at === undefined; gi++) {
    const [x, y] = latticePoint(gi, 1000).map(Math.round) as [number, number]
    let alone = true
    for (let j = 999; j <= 1001; j++)
      for (let i = gi - 1; i <= gi + 1; i++)
        if (
          (i !== gi || j !== 1000) &&
          Math.hypot(...latticePoint(i, j).map((v, c) => v - [x, y][c]!)) < 8
        )
          alone = false
    if (alone) at = [x, y]
  }
  const [x, y] = at
  const dome = treeScatter(
    only(),
    LUCIDO,
    pinned((px, py) => Math.max(0, 20 - 3 * Math.hypot(px - x, py - y))),
  )([x - 50, y - 50, x + 50, y + 50])
  const k = Array.from(dome.ids).findIndex(
    (_, n) => dome.trees[3 * n] === x && dome.trees[3 * n + 1] === y,
  )
  assert.ok(k >= 0 && dome.ids.length === 1, `${dome.ids.length} trees`)
  assert.ok(
    Math.abs(crownOf(dome.trees[3 * k + 2]!) - 3.3) <= 0.75,
    `${crownOf(dome.trees[3 * k + 2]!)} m`,
  )
})

test("a crown's radius is its eight rays' mean from the tree's own metre, wherever it stands in its 2 m pixel", () => {
  // Crowns and clearings in 6 m squares: the canopy alone sizes the trees no other stands near.
  const patchy = (x: number, y: number) =>
    hash01(Math.floor(x / 6), Math.floor(y / 6), 5) < 0.6 ? 20 : 2
  /** The canopy of the pixel that holds (x, y): its centre is on odd metres. */
  const over = (x: number, y: number) =>
    patchy(2 * Math.floor(x / 2) + 1, 2 * Math.floor(y / 2) + 1)
  const scatter = treeScatter(only(), LUCIDO, pinned(patchy)),
    { trees, ids } = scatter([1000, 1000, 1500, 1500]),
    { trees: all } = scatter([980, 980, 1520, 1520])
  /** How many trees the rays size, by the metre of its pixel each stands on. */
  const sized = new Map<string, number>()
  ids.forEach((id, k) => {
    const [x, y, size] = trees.subarray(3 * k, 3 * k + 3) as unknown as [number, number, number]
    let rays = 0
    for (let turn = 0; turn < 8; turn++) {
      const ux = Math.cos((turn * Math.PI) / 4),
        uy = Math.sin((turn * Math.PI) / 4)
      let d = 1
      while (d <= 8 && over(x + d * ux, y + d * uy) >= heightOf(size) / 2) d++
      rays += Math.min(8, d - 0.5) / 8
    }
    let nearest = Infinity
    for (let n = 0; n < all.length; n += 3)
      if (all[n] !== x || all[n + 1] !== y)
        nearest = Math.min(nearest, Math.hypot(all[n]! - x, all[n + 1]! - y))
    const crown = Math.max(CROWN_RADII.least, Math.min(rays, nearest / 2))
    assert.equal(crownOf(size), Math.round(crown * 10) / 10, `tree ${id} at ${x}, ${y}`)
    const metre = `${x % 2},${y % 2}`
    if (rays < nearest / 2) sized.set(metre, (sized.get(metre) ?? 0) + 1)
  })
  assert.equal(sized.size, 4)
  for (const [metre, n] of sized) assert.ok(n > 20, `${n} trees on metre ${metre}`)
})

test("on the flat canopy each crown is half the way to its nearest tree, 1.5–8 m, and each tree 12 m tall", () => {
  const wood = only({ kind: "forest", rings: [ring([0, 0, 400, 400])] })
  const window: Rect = [100, 100, 300, 300],
    { trees, ids } = treeScatter(wood, LUCIDO, noCanopy)(window),
    around = treeScatter(wood, LUCIDO, noCanopy)([80, 80, 320, 320])
  assert.ok(ids.length > 500, `${ids.length} trees`)
  ids.forEach((id, k) => {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!
    let nearest = Infinity
    for (let n = 0; n < around.ids.length; n++)
      if (around.ids[n] !== id)
        nearest = Math.min(
          nearest,
          Math.hypot(around.trees[3 * n]! - x, around.trees[3 * n + 1]! - y),
        )
    const half = Math.min(CROWN_RADII.most, Math.max(CROWN_RADII.least, nearest / 2))
    assert.equal(heightOf(trees[3 * k + 2]!), 12, `tree ${id}`)
    assert.equal(crownOf(trees[3 * k + 2]!), Math.round(half * 10) / 10, `tree ${id}`)
  })
})
