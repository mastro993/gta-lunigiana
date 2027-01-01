import assert from "node:assert/strict"
import { test } from "node:test"

import { type Cover, coverAt, forestTypeAt } from "../../sim/map/cover.ts"
import { type Area, isWood, OLIVE_TREES, TILE, type Water } from "../../sim/map/index.ts"
import { type Place, placeAt, type Region, tilesOver, tileTrees } from "../../sim/map/tiles.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { ASPECT, leavesOf, seasonOn } from "../../sim/sky/leaves.ts"
import { hash01 } from "../../tools/geometry.ts"
import { FOREST_MIXES } from "../forest-kinds.ts"
import { DOWNWIND } from "../tree-shape.ts"
import {
  bankIndex,
  cornerHeight,
  onBank,
  RIPARIAN,
  riparianOf,
  siteAt,
  speciesAt,
  type TreeKind,
} from "../tree-species.ts"

/** No wood's edge anywhere (`siteAt`'s `edge`). */
const NO_EDGE = () => Number.NaN

const N = 2000
const shareOf = (kind: TreeKind, cover: Cover, z: number, northness: number): number => {
  let n = 0
  for (let k = 0; k < N; k++) if (speciesAt(cover, z, northness, (k + 0.5) / N) === kind) n++
  return n / N
}
const FACES = [-1, -0.5, 0, 0.5, 1]

test("speciesAt: in the broadleaf woods the beech's share rises with the height, under 5% below 700 m and over 85% above 1250 m", () => {
  for (const northness of FACES) {
    let before = -1
    for (let z = 0; z <= 1800; z += 50) {
      const beech = shareOf("beech", "forest", z, northness)
      assert.ok(beech >= before, `${z} m, northness ${northness}: ${beech} after ${before}`)
      before = beech
      if (z <= 700) assert.ok(beech < 0.05, `${z} m, northness ${northness}: ${beech}`)
      if (z >= 1250) assert.ok(beech > 0.85, `${z} m, northness ${northness}: ${beech}`)
    }
  }
  assert.ok(shareOf("beech", "forest", 900, 1) > 1.5 * shareOf("beech", "forest", 900, -1))
})

test("speciesAt: a conifer wood is conifers, pines below 600 m; a mixed wood 45% of them; a tree out of the woods a chestnut at 70%, else a broadleaf", () => {
  assert.equal(shareOf("conifer", "conifer", 1000, 0), 1)
  assert.equal(shareOf("pine", "conifer", 300, 0), 1)
  assert.ok(Math.abs(shareOf("conifer", "mixed", 700, 0) - 0.45) < 0.02)
  assert.ok(Math.abs(shareOf("pine", "mixed", 300, 0) - 0.45) < 0.02)
  for (const cover of ["meadow", "pebble", "grassland", "olive"] as const)
    for (const z of [100, 900, 1500]) {
      assert.ok(Math.abs(shareOf("chestnut", cover, z, -1) - 0.7) < 1e-9, `${cover} at ${z} m`)
      assert.ok(Math.abs(shareOf("broadleaf", cover, z, -1) - 0.3) < 1e-9, `${cover} at ${z} m`)
    }
})

test("speciesAt: the broadleaf that is neither beech nor oak is the forest inventory's by height in Lunigiana: robinia 43% of it in the valleys under 200 m and none from 800 m, hop-hornbeam a quarter at 400–800 m, alder a fifth over 1000 m, the rest of the broadleaf little, and chestnut the rest", () => {
  const OTHERS: ReadonlySet<TreeKind> = new Set(["beech", "conifer", "pine", "oak"])
  /** The kinds a wood's trees at `z` m on level ground are, as shares of those that are no beech, conifer, pine or oak. */
  const restAt = (z: number) => {
    const M = 20_000,
      drawn = new Map<TreeKind, number>()
    let n = 0
    for (let k = 0; k < M; k++) {
      const kind = speciesAt("forest", z, 0, (k + 0.5) / M)
      if (OTHERS.has(kind)) continue
      n++
      drawn.set(kind, (drawn.get(kind) ?? 0) + 1)
    }
    return (kind: TreeKind) => (drawn.get(kind) ?? 0) / n
  }
  // The IFT's forest points in the 14 Lunigiana comuni, by their first species, per band.
  for (const [z, hornbeam, robinia, alder, broadleaf] of [
    [100, 0.063, 0.43, 0.092, 0.007],
    [300, 0.151, 0.161, 0.015, 0],
    [500, 0.258, 0.033, 0.006, 0.007],
    [700, 0.253, 0.012, 0.009, 0.007],
    [900, 0.193, 0, 0.052, 0.066],
    [1100, 0.286, 0, 0.209, 0.143],
  ] as const) {
    const share = restAt(z)
    for (const [kind, want] of [
      ["hornbeam", hornbeam],
      ["robinia", robinia],
      ["alder", alder],
      ["broadleaf", broadleaf],
      ["chestnut", 1 - hornbeam - robinia - alder - broadleaf],
    ] as const)
      assert.ok(Math.abs(share(kind) - want) < 0.005, `${kind} at ${z} m: ${share(kind)}`)
  }
})

test("speciesAt: oaks most on south faces and none above 1200 m, pines among the broadleaf only below 300 m, scattered conifers most in the plantations' belt", () => {
  assert.ok(shareOf("oak", "forest", 200, -1) > 1.5 * shareOf("oak", "forest", 200, 1))
  assert.ok(shareOf("oak", "forest", 200, -1) > shareOf("oak", "forest", 600, -1))
  assert.ok(shareOf("oak", "forest", 900, -1) > 1.5 * shareOf("oak", "forest", 900, 1))
  assert.equal(shareOf("oak", "forest", 1250, -1), 0)
  assert.ok(Math.abs(shareOf("pine", "forest", 200, 0) - 0.1 * (1 - 0.03)) < 0.01)
  assert.equal(shareOf("pine", "forest", 400, 0), 0)
  assert.ok(shareOf("conifer", "forest", 900, 0) > 1.5 * shareOf("conifer", "forest", 500, 0))
})

test("riparianOf: on a bank a poplar or a willow at RIPARIAN's share and split, in a wood and out of one, else none", () => {
  for (const wood of [true, false]) {
    const { share, poplar: split } = wood ? RIPARIAN.wood : RIPARIAN.open
    const drawn = { poplar: 0, willow: 0, none: 0 }
    for (let k = 0; k < N; k++) drawn[riparianOf((k + 0.5) / N, wood) ?? "none"]++
    assert.ok(Math.abs(drawn.poplar / N - share * split) < 1e-3, `wood ${wood}: ${drawn.poplar}`)
    assert.ok(Math.abs((drawn.poplar + drawn.willow) / N - share) < 1e-3, `wood ${wood}`)
    assert.equal(drawn.poplar + drawn.willow + drawn.none, N)
  }
  assert.ok(RIPARIAN.open.share > 3 * RIPARIAN.wood.share)
})

const placeOf = (water: ReadonlyArray<Partial<Water>>, areas: ReadonlyArray<Area> = []): Place => ({
  vectors: {
    roads: { ids: [], items: [] },
    buildings: { ids: [], items: [] },
    barriers: { ids: [], items: [] },
    water: { ids: water.map((_, k) => k), items: water as ReadonlyArray<Water> },
    areas: { ids: areas.map((_, k) => k), items: areas },
  },
})

const bankOf = (place: Place, within?: Region) =>
  bankIndex(place.vectors.water.items, place.vectors.areas.items, within)

test("onBank: within RIPARIAN.reach of a stream's bank (its half-width or its gravel bed's) 4 m wide or more, or of a river polygon or in it; not past it", () => {
  const { reach } = RIPARIAN
  const stream = bankOf(placeOf([{ w: 6, bed: 5, pts: [0, 0, 200, 0] }]))
  assert.ok(stream(100, 5 + reach - 0.01))
  assert.ok(stream(100, -(5 + reach - 0.01)))
  assert.ok(!stream(100, 5 + reach + 0.01))
  assert.ok(stream(200 + 5 + reach - 0.1, 0))
  assert.ok(!stream(200 + 5 + reach + 0.1, 0))
  assert.ok(!stream(5000, -5000), "far past every bank")
  assert.ok(bankOf(placeOf([{ w: 14, bed: 2, pts: [0, 0, 200, 0] }]))(100, 7 + reach - 0.01))
  assert.ok(!bankOf(placeOf([{ w: 3.9, bed: 3, pts: [0, 0, 200, 0] }]))(100, 1))
  const river = bankOf(
    placeOf(
      [],
      [
        {
          kind: "river",
          rings: [
            [0, 0, 1000, 0, 1000, 300, 0, 300],
            [400, 100, 600, 100, 600, 200, 400, 200],
          ],
        },
      ],
    ),
  )
  assert.ok(river(500, 50), "in the river's polygon, far from its edges")
  assert.ok(river(500, 300 + reach - 0.01))
  assert.ok(!river(500, 300 + reach + 0.01))
  assert.ok(river(500, 100 + reach - 0.01), "on the island, near its shore")
  assert.ok(!river(500, 100 + reach + 0.01), "the island's middle")
  assert.ok(!bankOf(placeOf([], [{ kind: "lake", rings: [[0, 0, 1000, 0, 1000, 300]] }]))(500, 50))
})

const bankDistance = (x: number, y: number, place: Place): number => {
  const toSegment = (ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax,
      dy = by - ay,
      t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(x - ax - t * dx, y - ay - t * dy)
  }
  let best = Infinity
  for (const w of place.vectors.water.items) {
    if (w.w < RIPARIAN.wide) continue
    for (let k = 0; k + 3 < w.pts.length; k += 2)
      best = Math.min(
        best,
        toSegment(w.pts[k]!, w.pts[k + 1]!, w.pts[k + 2]!, w.pts[k + 3]!) -
          Math.max(w.w / 2, w.bed),
      )
  }
  for (const area of place.vectors.areas.items) {
    if (area.kind !== "river") continue
    let crossings = 0
    for (const ring of area.rings)
      for (let k = 0; k < ring.length; k += 2) {
        const n = (k + 2) % ring.length,
          [ax, ay, bx, by] = [ring[k]!, ring[k + 1]!, ring[n]!, ring[n + 1]!]
        best = Math.min(best, toSegment(ax, ay, bx, by))
        if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) crossings++
      }
    if (crossings % 2 === 1) return 0
  }
  return best
}

test("bankIndex: bounded to a small region it answers as unbounded for the points in it, though a river polygon and a stream run 30 km east of it", () => {
  const place = placeOf(
    [
      { w: 6, bed: 5, pts: [-300, 150, 100, 150, 30000, 150] },
      { w: 8, bed: 4, pts: [20000, 0, 20000, 500] },
    ],
    [
      {
        kind: "river",
        rings: [
          [-500, 400, 30000, 400, 30000, 900, -500, 900],
          [100, 500, 220, 500, 220, 700, 100, 700],
        ],
      },
    ],
  )
  const within: Region = [0, 0, 250, 1000]
  const bounded = bankOf(place, within),
    whole = bankOf(place)
  let banks = 0,
    off = 0
  for (let x = 0; x < 250; x += 5)
    for (let y = 0; y < 1000; y += 5) {
      const near = bankDistance(x, y, place) <= RIPARIAN.reach
      assert.equal(bounded(x, y), near, `${x}, ${y}`)
      assert.equal(whole(x, y), near, `${x}, ${y}`)
      if (near) banks++
      else off++
    }
  assert.ok(banks > 2000 && off > 2000, `${banks} on a bank, ${off} off`)
  assert.ok(bounded(50, 450), "in the river's polygon, its edge 30 km east")
  assert.ok(!bounded(160, 600), "the island's middle")
})

test("siteAt: by Monzone a tree is a poplar or a willow only on a bank, as a brute-force distance to every stream and river polygon in its tile says; and some are", () => {
  let riparian = 0,
    checked = 0
  for (const key of tilesOver(-1, -1, 1, 1)) {
    const { trees, ids } = tileTrees(key)
    for (let k = 0; k < ids.length; k += 61) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!
      const near = bankDistance(x, y, placeAt(x, y)) <= RIPARIAN.reach
      assert.equal(onBank(x, y), near, `${x}, ${y}`)
      // The trees round it lean it, and leave its kind be.
      const { kind } = siteAt(x, y, 3 * ids[k]!, cornerHeight, NO_EDGE)
      if (kind === "poplar" || kind === "willow") {
        assert.ok(near, `a ${kind} at ${x}, ${y}`)
        riparian++
      }
      checked++
    }
  }
  assert.ok(checked > 2000 && riparian > 10, `${riparian} of ${checked}`)
})

test("siteAt: on a bank a tree of the woods is a poplar or a willow at RIPARIAN's wood share whatever its species, one out of the woods at its open share", () => {
  const spots = new Map<boolean, readonly [number, number]>()
  for (const key of tilesOver(-1, -1, 1, 1)) {
    const { trees } = tileTrees(key)
    for (let k = 0; k < trees.length / 3 && spots.size < 2; k++) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!,
        cover = coverAt(x, y)
      if ((cover === "forest" || cover === "meadow") && onBank(x, y))
        spots.set(isWood(cover), spots.get(isWood(cover)) ?? [x, y])
    }
  }
  assert.equal(spots.size, 2, "a wooded and an open spot on a bank")
  for (const [wood, at] of spots) {
    const M = 4000
    let riparian = 0
    for (let n = 0; n < M; n++) {
      // Flat ground at 1,500 m: a wood's trees there are all beeches, which the old rule left alone.
      const { kind } = siteAt(...at, 3 * n, () => 1500)
      if (kind === "poplar" || kind === "willow") riparian++
    }
    const { share } = wood ? RIPARIAN.wood : RIPARIAN.open
    assert.ok(Math.abs(riparian / M - share) < 0.015, `wood ${wood}: ${riparian / M}`)
  }
})

test("siteAt: in the lower Magra's floodplain a tree in a mapped poplar wood is drawn at the type's shares, off the banks too, and one beside it with no type by its cover", () => {
  // Round the poplar wood by Sarzana, (−16089, −4907): its tile's trees in it past the riparian reach.
  const [key] = tilesOver(-16089, -4907, -16089, -4907)
  const { trees } = tileTrees(key!)
  const find = (wanted: (x: number, y: number) => boolean) => {
    for (let k = 0; k < trees.length; k += 3)
      if (wanted(trees[k]!, trees[k + 1]!)) return [trees[k]!, trees[k + 1]!] as const
    throw new Error(`no such tree in ${key}`)
  }
  const M = 5000
  const sharesAt = (at: readonly [number, number]) => {
    const drawn = new Map<string, number>()
    for (let n = 0; n < M; n++) {
      const { kind } = siteAt(...at, 3 * n, () => 1500, NO_EDGE)
      drawn.set(kind, (drawn.get(kind) ?? 0) + 1 / M)
    }
    return drawn
  }
  for (const bank of [true, false]) {
    const drawn = sharesAt(find((x, y) => forestTypeAt(x, y) === "poplar" && onBank(x, y) === bank))
    assert.deepEqual([...drawn.keys()].sort(), Object.keys(FOREST_MIXES.poplar).sort())
    for (const [kind, share] of Object.entries(FOREST_MIXES.poplar))
      assert.ok(Math.abs(drawn.get(kind)! - share) < 0.02, `${kind}, on a bank ${bank}`)
  }
  const beside = sharesAt(
    find((x, y) => forestTypeAt(x, y) === undefined && coverAt(x, y) === "meadow" && !onBank(x, y)),
  )
  assert.deepEqual([...beside.keys()].sort(), ["broadleaf", "chestnut"])
  assert.ok(Math.abs(beside.get("chestnut")! - 0.7) < 0.02, `${beside.get("chestnut")} chestnuts`)
})

test("siteAt: in a mapped holm-oak wood west of the Magra half the trees are holm oaks, in leaf in January while the wood's downy oaks and broadleaf are bare", () => {
  // The holm-oak wood round (−14700, −1300), 130 m up: a tree of its tile standing in it.
  const [key] = tilesOver(-14700, -1300, -14700, -1300)
  const { trees } = tileTrees(key!)
  let at: readonly [number, number] | undefined
  for (let k = 0; k < trees.length && at === undefined; k += 3)
    if (forestTypeAt(trees[k]!, trees[k + 1]!) === "holm-oak") at = [trees[k]!, trees[k + 1]!]
  assert.ok(at !== undefined, `no holm-oak wood in ${key}`)
  const january = seasonOn(utcFromRome(daysFromCivil(2027, 1, 15) * DAY + 12 * 3600))
  const M = 5000,
    drawn = new Map<string, number>()
  for (let n = 0; n < M; n++) {
    const site = siteAt(...at, 3 * n, () => 130, NO_EDGE)
    drawn.set(site.kind, (drawn.get(site.kind) ?? 0) + 1 / M)
    const crown = leavesOf(january, site.kind, site.phase, 0, false)
    assert.equal(crown === "leafy", site.kind === "holm" || site.kind === "pine", site.kind)
  }
  assert.ok(Math.abs(drawn.get("holm")! - 0.52) < 0.02, `${drawn.get("holm")} holm oaks`)
})

test("siteAt: a tree's species, phase height and face take its height and aspect from its tile's 20 m squares, ground falling north facing north", () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees, ids } = tileTrees(key!)
  let k = 0
  while (!isWood(coverAt(trees[3 * k]!, trees[3 * k + 1]!))) k++
  const x = trees[3 * k]!,
    y = trees[3 * k + 1]!,
    cover = coverAt(x, y),
    bank = onBank(x, y)
  const fx = (x - TILE * Math.floor(x / TILE)) / 20,
    fy = (y - TILE * Math.floor(y / TILE)) / 20
  const planes = [
    {
      name: "falling north",
      height: (_i: number, _j: number, _a: number, b: number) => 900 - 10 * b,
      northness: 1,
      face: 0.5 / Math.sqrt(1.25),
      z: 900 - 10 * fy,
    },
    {
      name: "falling south",
      height: (_i: number, _j: number, _a: number, b: number) => 900 + 10 * b,
      northness: -1,
      face: -0.5 / Math.sqrt(1.25),
      z: 900 + 10 * fy,
    },
    {
      name: "falling east",
      height: (_i: number, _j: number, a: number) => 900 - 10 * a,
      northness: 0,
      face: 0,
      z: 900 - 10 * fx,
    },
    { name: "flat", height: () => 900, northness: 0, face: 0, z: 900 },
  ]
  const drawn = planes.map(({ name, height, northness, face, z }) =>
    Array.from({ length: 400 }, (_, n) => {
      const seed = 3 * (ids[k]! + n),
        { kind, phase, north } = siteAt(x, y, seed, height),
        species = speciesAt(cover, z, northness, hash01(seed, 11))
      // A face turned full north meets the season ASPECT m higher, one turned south as much lower,
      // to the whole metre; the face is the north part of the square's unit normal.
      assert.equal(phase, Math.round(z + ASPECT * northness), name)
      assert.ok(Math.abs(north - face) < 1e-9, `${name}: ${north}`)
      assert.equal(
        kind,
        (bank ? riparianOf(hash01(seed, 19), isWood(cover)) : undefined) ?? species,
        `${name}, ${seed}`,
      )
      return kind
    }),
  )
  assert.notDeepEqual(drawn[0], drawn[1], "the faces draw apart")
})

test("siteAt: a tree of the olive groves' lattice is an olive wherever it stands, never a snag; a wood's tree is a snag at 7.2%, a tree out of the woods never", () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees, ids } = tileTrees(key!)
  const x = trees[0]!,
    y = trees[1]!
  assert.ok(ids[0]! < OLIVE_TREES)
  assert.notEqual(siteAt(x, y, 3 * ids[0]!).kind, "olive")
  for (const id of [OLIVE_TREES, OLIVE_TREES + 2 ** 28 - 1])
    assert.deepEqual(siteAt(x, y, 3 * id), {
      kind: "olive",
      wood: false,
      snag: false,
      phase: 0,
      north: 0,
      lean: [0, 0],
      flat: 0,
    })
  const find = (wood: boolean) => {
    let k = 0
    while (isWood(coverAt(trees[3 * k]!, trees[3 * k + 1]!)) !== wood) k++
    return [trees[3 * k]!, trees[3 * k + 1]!] as const
  }
  const snags = (at: readonly [number, number]) =>
    Array.from({ length: 5000 }, (_, n) => siteAt(...at, 3 * n).snag).filter(Boolean).length
  const share = snags(find(true)) / 5000
  assert.ok(Math.abs(share - 0.072) < 0.01, `${share}`)
  assert.equal(snags(find(false)), 0)
})

/** A wood's tree by Monzone whose window of 3 × 3 squares lies round its own square (none on its tile's edge), and that square's corner (a, b). */
const woodSpot = () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees } = tileTrees(key!)
  for (let k = 0; ; k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!,
      a = Math.floor((x - TILE * Math.floor(x / TILE)) / 20),
      b = Math.floor((y - TILE * Math.floor(y / TILE)) / 20)
    if (isWood(coverAt(x, y)) && a > 0 && a < 98 && b > 0 && b < 98) return { x, y, a, b }
  }
}
const closeTo = (
  actual: readonly [number, number],
  expected: readonly [number, number],
  what: string,
) =>
  assert.ok(
    Math.abs(actual[0] - expected[0]) < 1e-9 && Math.abs(actual[1] - expected[1]) < 1e-9,
    `${what}: ${actual} not ${expected}`,
  )

test("siteAt: on ground steeper than 30% a tree leans downhill, the more the steeper, all the way from 100%; on gentler ground not at all", () => {
  const { x, y, a, b } = woodSpot()
  for (const [slope, share] of [
    [0, 0],
    [0.2, 0],
    [0.3, 0],
    [0.65, 0.5],
    [1, 1],
    [1.5, 1],
  ] as const) {
    // Ground falling `slope` m a metre to the north, then to the east, 800 m a.s.l. at the tree's square.
    const north = siteAt(x, y, 3, (_i, _j, _a, v) => 800 - 20 * slope * (v - b), NO_EDGE),
      east = siteAt(x, y, 3, (_i, _j, u) => 800 - 20 * slope * (u - a), NO_EDGE)
    closeTo(north.lean, [0, share], `falling north ${slope}`)
    closeTo(east.lean, [share, 0], `falling east ${slope}`)
    assert.equal(north.flat, 0, "a plane has no crest")
  }
})

test("siteAt: a crown flattens from 1,450 m to the full at 1,650 m and on a crest from 2 m to 6 m over the ground round it, whichever more, leaning downwind as far", () => {
  const { x, y, a, b } = woodSpot()
  const downwind = (flat: number) => [flat * Math.cos(DOWNWIND), flat * Math.sin(DOWNWIND)] as const
  for (const [z, flat] of [
    [800, 0],
    [1450, 0],
    [1550, 0.5],
    [1650, 1],
    [2000, 1],
  ] as const) {
    const site = siteAt(x, y, 3, () => z, NO_EDGE)
    assert.ok(Math.abs(site.flat - flat) < 1e-9, `${z} m: ${site.flat}`)
    closeTo(site.lean, downwind(flat), `${z} m`)
  }
  // A dome on the middle of the tree's square, whose window's middle corners stand `crest` m over the
  // mean of its rim's: the rim's squared distances (in squares) average 19/6, the middle's 1/2.
  const dome =
    (crest: number, top = 800) =>
    (_i: number, _j: number, u: number, v: number) =>
      top - ((3 * crest) / 8) * ((u - a - 0.5) ** 2 + (v - b - 0.5) ** 2)
  for (const [crest, flat] of [
    [1, 0],
    [2, 0],
    [4, 0.5],
    [6, 1],
    [9, 1],
  ] as const) {
    const site = siteAt(x, y, 3, dome(crest), NO_EDGE)
    assert.ok(Math.abs(site.flat - flat) < 1e-9, `a ${crest} m crest: ${site.flat}`)
    closeTo(site.lean, downwind(flat), `a ${crest} m crest`)
  }
  assert.ok(
    siteAt(x, y, 3, dome(4, 1645), NO_EDGE).flat > 0.9,
    "the treeline's more than the crest's",
  )
})

test("siteAt: a wood's living tree with open ground on half its round or more leans out to it as far as it leans at most; a snag or a tree out of the woods does not", () => {
  const { x, y } = woodSpot()
  const north = () => Math.PI / 2
  const sites = Array.from({ length: 400 }, (_, n) => siteAt(x, y, 3 * n, () => 800, north))
  for (const site of sites) closeTo(site.lean, site.snag ? [0, 0] : [0, 1], `snag ${site.snag}`)
  assert.ok(sites.some((site) => site.snag) && sites.some((site) => !site.snag))
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees } = tileTrees(key!)
  let k = 0
  while (isWood(coverAt(trees[3 * k]!, trees[3 * k + 1]!))) k++
  closeTo(
    siteAt(trees[3 * k]!, trees[3 * k + 1]!, 3, () => 800, north).lean,
    [0, 0],
    "out of the woods",
  )
})
