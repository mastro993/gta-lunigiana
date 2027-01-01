import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing, segDist2 } from "../../sim/collide.ts"
import { wallsOf } from "../../sim/map/__tests__/wall-kinds.ts"
import { coverAt, forestTypeAt } from "../../sim/map/cover.ts"
import type { ForestType } from "../../sim/map/forest-types.ts"
import { decodeTile } from "../../sim/map/format/tile-file.ts"
import { type Barrier, type Building, heightAt, isWood, MAP, treesIn } from "../../sim/map/index.ts"
import { tileFromDisk } from "../../sim/map/source.ts"
import { surfaceAt } from "../../sim/map/surface.ts"
import { placeAt, tilesOver, tileVectors } from "../../sim/map/tiles.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { SPEED_OF_SOUND } from "../acoustics.ts"
import {
  ambienceAt,
  bells,
  bellsFrom,
  birdSpot,
  dogsNear,
  echoesAt,
  forestAlong,
  leavesAt,
  streetAt,
  owlsNear,
  wallAt,
} from "../places.ts"
import { HELD, residentAround } from "../testing.ts"

/** A small deterministic random source, so the checks never flake. */
const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
const FOREST = { x: 500, y: -400 },
  MEADOW = { x: -329, y: 1078 },
  /**
   * The pastures at the head of the Lucido, 6 km south of Monzone: where the search for `TREELESS`
   * starts. The valley floor's meadows hold hedgerows and lone trees, as the canopy has them.
   */
  OPEN_GROUND = { x: -1600, y: -4950 },
  GRAGNOLA = { x: -1751.2, y: 3360.4 },
  EQUI = { x: 1804.9, y: 721 }
/** 0.15 m off a drive wall in a quarry, with no trunk or building within 3 m and no barrier within 20 m: a cut face. */
const QUARRY_FACE = { x: -2480, y: -5923.85 }

// The tiles round the spots in memory, as around the player in the game: every place is worked out from the exact map
// there (places.map-test.ts checks the places all over the map).
const SPOTS = [FOREST, MEADOW, OPEN_GROUND, GRAGNOLA, EQUI]
residentAround(SPOTS, HELD)

/**
 * A meadow or a pasture with no tree within 72 m (a bird's farthest perch, 70 m, and a metre's
 * rounding): the point on a 10 m grid nearest `OPEN_GROUND` with none, found by geometry, as the
 * woods' edges round it grow trees.
 */
const TREELESS = (() => {
  const bare = (x: number, y: number) => {
    let near = false
    treesIn(x - 72, y - 72, x + 72, y + 72, (px, py) => {
      near ||= Math.hypot(px - x, py - y) <= 72
    })
    return !near
  }
  for (let r = 0; r <= 300; r += 10)
    for (let dx = -r; dx <= r; dx += 10)
      for (let dy = -r; dy <= r; dy += 10) {
        const x = OPEN_GROUND.x + dx,
          y = OPEN_GROUND.y + dy
        if (
          Math.max(Math.abs(dx), Math.abs(dy)) === r &&
          (coverAt(x, y) === "meadow" || coverAt(x, y) === "grassland") &&
          bare(x, y)
        )
          return { x, y }
      }
  throw new Error(`no treeless spot within 300 m of ${OPEN_GROUND.x}, ${OPEN_GROUND.y}`)
})()

/** The buildings within `HELD` of the spots, each once, in the broad phase's order round each spot in turn. */
const BUILDINGS: ReadonlyArray<Building> = (() => {
  const found = new Map<number, Building>()
  for (const { x, y } of SPOTS)
    buildingsIn(x - HELD, y - HELD, x + HELD, y + HELD, (i, building) => {
      if (!found.has(i)) found.set(i, building)
    })
  return [...found.values()]
})()
/** The barriers of the tiles held round the spots, each once, in the whole map's order. */
const BARRIERS: ReadonlyArray<Barrier> = (() => {
  const found = new Map<number, Barrier>()
  for (const { x, y } of SPOTS)
    for (const key of tilesOver(x - HELD, y - HELD, x + HELD, y + HELD)) {
      const { ids, items } = tileVectors(key).barriers
      ids.forEach((id, k) => found.set(id, items[k]!))
    }
  return [...found.entries()].sort(([a], [b]) => a - b).map(([, barrier]) => barrier)
})()

test("walls: a tree trunk, buildings by type, the guard rail, the stone wall and a cliff, each 0.3 m off; bare ground is earth, a quarry's bank rock", () => {
  /** 0.3 m off the middle of the longest edge of `pts`, on its right (outside a counter-clockwise ring). */
  const beside = (pts: ReadonlyArray<number>, closed: boolean) => {
    let best = { x: 0, y: 0, length: 0 }
    for (let i = closed ? 0 : 2, n = pts.length, j = closed ? n - 2 : 0; i < n; j = i, i += 2) {
      const ex = pts[i]! - pts[j]!,
        ey = pts[i + 1]! - pts[j + 1]!,
        length = Math.hypot(ex, ey)
      if (length > best.length)
        best = {
          x: (pts[i]! + pts[j]!) / 2 + (0.3 * ey) / length,
          y: (pts[i + 1]! + pts[j + 1]!) / 2 - (0.3 * ex) / length,
          length,
        }
    }
    return best
  }
  const buildings = [
    ["borgo", "stone"],
    ["villetta", "masonry"],
    ["villa", "masonry"],
    ["church", "stone"],
    ["ruin", "stone"],
    ["metato", "stone"],
    ["greenhouse", "glass"],
    ["industrial", "sheet"],
    ["substation", "sheet"],
  ] as const
  /**
   * Whether no building but `own` comes within 0.5 m of `at`: a neighbour 0.3 m off ties with it and
   * the broad phase's order decides, which the buildings' lattice (counted from the lowest building's
   * corner, so a part that adds buildings far off moves it) turns either way: with the Cisa's it
   * stands at x −28424.8, and the cell line at x 56.1 now parts the first substation, 22125, from the
   * garage 54246 sharing its longest edge, which comes first.
   */
  const alone = (own: Building, at: { readonly x: number; readonly y: number }) =>
    BUILDINGS.every(
      (b) =>
        b === own ||
        [b.outer, ...(b.holes ?? [])].every((ring) => {
          for (let i = 0, n = ring.length, j = n - 2; i < n; j = i, i += 2)
            if (segDist2(at.x, at.y, ring[j]!, ring[j + 1]!, ring[i]!, ring[i + 1]!).d2 < 0.25)
              return false
          return true
        }),
    )
  for (const [type, expected] of buildings) {
    const b = BUILDINGS.find((c) => c.type === type && alone(c, beside(c.outer, true)))
    assert.ok(b !== undefined, `a ${type} standing alone`)
    const at = beside(b.outer, true)
    assert.equal(wallAt(at.x, at.y), expected, type)
  }
  for (const [kind, expected] of [
    ["guard_rail", "rail"],
    ["wall", "stone"],
    ["cliff", "rock"],
  ] as const) {
    const at = beside(BARRIERS.find((b) => b.kind === kind)!.pts, false)
    assert.equal(wallAt(at.x, at.y), expected, kind)
  }
  let trunk: { readonly x: number; readonly y: number } | undefined
  treesIn(
    FOREST.x - 5,
    FOREST.y - 5,
    FOREST.x + 5,
    FOREST.y + 5,
    (x, y) => void (trunk ??= { x, y }),
  )
  assert.ok(trunk !== undefined, "a tree in the forest")
  assert.equal(wallAt(trunk.x + 0.55, trunk.y), "tree")
  assert.equal(wallAt(MEADOW.x, MEADOW.y), "earth")
  assert.equal(wallAt(QUARRY_FACE.x, QUARRY_FACE.y), "rock")
})

test("walls: the nearest source wins, a trunk by a house wall is the trunk; a bank is earth though trees stand 1.5–3 m off it", () => {
  const outside = (x: number, y: number) => {
    let free = true
    buildingsIn(x, y, x, y, (_, { outer }) => void (free &&= !pointInRing(x, y, outer)))
    return free
  }
  // A trunk 1–2.5 m from a rendered house's wall: 0.3 m off the trunk on its far side is the tree, 0.3 m off the wall the house.
  let pair:
    | {
        readonly tree: { readonly x: number; readonly y: number }
        readonly wall: {
          readonly x: number
          readonly y: number
          readonly nx: number
          readonly ny: number
        }
      }
    | undefined
  for (const b of BUILDINGS) {
    if (pair !== undefined || b.type !== "villetta") continue
    const pts = b.outer
    // oxlint-disable-next-line no-unmodified-loop-condition -- the treesIn callback sets pair
    for (let i = 0, j = pts.length - 2; i < pts.length && pair === undefined; j = i, i += 2) {
      const ex = pts[i]! - pts[j]!,
        ey = pts[i + 1]! - pts[j + 1]!,
        length = Math.hypot(ex, ey)
      if (length < 4) continue
      const x = (pts[i]! + pts[j]!) / 2,
        y = (pts[i + 1]! + pts[j + 1]!) / 2,
        nx = ey / length,
        ny = -ex / length
      treesIn(x - 3, y - 3, x + 3, y + 3, (tx, ty) => {
        const d = (tx - x) * nx + (ty - y) * ny,
          off = Math.abs((tx - x) * ny - (ty - y) * nx)
        if (
          pair === undefined &&
          d > 1.2 &&
          d < 2.5 &&
          off < 0.5 &&
          outside(tx + 0.6 * nx, ty + 0.6 * ny)
        )
          pair = { tree: { x: tx, y: ty }, wall: { x, y, nx, ny } }
      })
    }
  }
  assert.ok(pair !== undefined, "a trunk by a house wall")
  const { tree, wall } = pair
  assert.equal(wallAt(wall.x + 0.3 * wall.nx, wall.y + 0.3 * wall.ny), "masonry")
  assert.equal(wallAt(tree.x + 0.55 * wall.nx, tree.y + 0.55 * wall.ny), "tree")
  // A steep bank (a drive wall that is no building and no barrier) with a trunk 1.5–3 m from the contact point and nothing else within 3 m.
  let bank: { readonly x: number; readonly y: number } | undefined
  // In the four tiles by Monzone, meeting at (0, 0).
  for (const key of tilesOver(-1, -1, 1, 1))
    bank ??= wildBank(wallsOf(decodeTile(tileFromDisk(key)).walls, "drive").walls)
  assert.ok(bank !== undefined, "a wooded bank")
  assert.equal(wallAt(bank.x, bank.y), "earth")
})

/** 0.15 m off a drive wall of `walls` (flat segments) that is no building and no barrier, with a trunk 1.5–3 m off and nothing else within 3 m. */
const wildBank = (walls: ArrayLike<number>) => {
  let bank: { readonly x: number; readonly y: number } | undefined
  for (let s = 0; s + 3 < walls.length && bank === undefined; s += 4) {
    const ax = walls[s]!,
      ay = walls[s + 1]!,
      bx = walls[s + 2]!,
      by = walls[s + 3]!,
      length = Math.hypot(bx - ax, by - ay)
    if (length < 2) continue
    for (const side of [1, -1]) {
      const x = (ax + bx) / 2 + (side * 0.15 * (by - ay)) / length,
        y = (ay + by) / 2 - (side * 0.15 * (bx - ax)) / length
      let nearest = Infinity,
        built = false
      treesIn(x - 3, y - 3, x + 3, y + 3, (tx, ty) => {
        nearest = Math.min(nearest, Math.hypot(tx - x, ty - y))
      })
      buildingsIn(x - 3, y - 3, x + 3, y + 3, () => void (built = true))
      if (
        nearest > 1.5 &&
        nearest < 3 &&
        !built &&
        // A barrier within 20 m of the point is in its tile's vectors (within `HALO` of it).
        placeAt(x, y).vectors.barriers.items.every((b) =>
          b.pts.every((_, k) => k % 2 === 1 || Math.hypot(b.pts[k]! - x, b.pts[k + 1]! - y) > 20),
        )
      )
        bank ??= { x, y }
    }
  }
  return bank
}

test("ambience shares stay within 1 round Monzone and tell the forest, the meadow and the village apart", () => {
  // The four tiles meeting at (0, 0), in memory.
  for (let x = -2000; x <= 2000; x += 97)
    for (let y = -2000; y <= 2000; y += 89) {
      const { forest, open, built } = ambienceAt(x, y)
      assert.ok(
        Math.min(forest, open, built) >= 0 && forest + open + built <= 1 + 1e-6,
        `${x}, ${y}`,
      )
    }
  assert.ok(ambienceAt(FOREST.x, FOREST.y).forest > 0.9)
  assert.ok(ambienceAt(MEADOW.x, MEADOW.y).open > 0.9)
  assert.ok(ambienceAt(GRAGNOLA.x, GRAGNOLA.y).built > 0.9)
})

/** The point nearest (x, y), on a 20 m grid within `reach` m along either axis, in woods all surveyed as `type` for 40 m round. */
const woodOf = (type: ForestType, x: number, y: number, reach: number) => {
  const steps = Array.from({ length: (2 * reach) / 20 + 1 }, (_, k) => 20 * k - reach),
    round = [-40, -20, 0, 20, 40]
  const spot = steps
    .flatMap((dx) => steps.map((dy) => ({ x: x + dx, y: y + dy })))
    .toSorted((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    .find((p) =>
      round.every((dx) =>
        round.every(
          (dy) => forestTypeAt(p.x + dx, p.y + dy) === type && isWood(coverAt(p.x + dx, p.y + dy)),
        ),
      ),
    )
  assert.ok(spot !== undefined, `no ${type} wood within ${reach} m of (${x}, ${y})`)
  return spot
}

test("the crowns in leaf are the drawn trees': a holm-oak wood's stay on in winter, a hop-hornbeam wood's fall after a chestnut wood's", () => {
  // The nearest wood of each surveyed type on a hillside that holds all three.
  const near = { x: -5300, y: -7200 },
    reach = 600
  residentAround([near], reach + 100)
  const woods = {
    holm: woodOf("holm-oak", near.x, near.y, reach),
    chestnut: woodOf("chestnut", near.x, near.y, reach),
    hornbeam: woodOf("hornbeam", near.x, near.y, reach),
  }
  const inLeaf = (wood: keyof typeof woods, month: number, day: number) => {
    const { x, y } = woods[wood]
    assert.ok(ambienceAt(x, y).forest > 0.99, `the ${wood} wood`)
    return leavesAt(x, y, seasonOn(Date.UTC(2026, month - 1, day, 11) / 1000))
  }
  for (const wood of ["holm", "chestnut", "hornbeam"] as const)
    assert.ok(inLeaf(wood, 7, 1) > 0.99, `${wood} in July: ${inLeaf(wood, 7, 1)}`)
  const winter = { holm: inLeaf("holm", 1, 15), chestnut: inLeaf("chestnut", 1, 15) }
  assert.ok(winter.holm > 0.6 && winter.chestnut < 0.15, JSON.stringify(winter))
  const fall = { hornbeam: inLeaf("hornbeam", 11, 22), chestnut: inLeaf("chestnut", 11, 22) }
  assert.ok(fall.hornbeam > fall.chestnut + 0.2, JSON.stringify(fall))
})

test("streets: Gragnola's centre is enclosed, a meadow is open; the forest lines a path through it", () => {
  assert.ok(streetAt(GRAGNOLA.x, GRAGNOLA.y) > 0.5)
  assert.equal(streetAt(MEADOW.x, MEADOW.y), 0)
  assert.ok(Math.abs(forestAlong(FOREST.x, FOREST.y, FOREST.x + 40, FOREST.y) - 40) < 1e-9)
  assert.equal(forestAlong(MEADOW.x, MEADOW.y, MEADOW.x + 40, MEADOW.y), 0)
  // Counted up to `enough` m: exact under it, from it up any length that reaches it.
  assert.equal(forestAlong(FOREST.x, FOREST.y, FOREST.x + 40, FOREST.y, 41), 40)
  assert.equal(forestAlong(FOREST.x, FOREST.y, FOREST.x + 40, FOREST.y, 16), 16)
})

test("echoes at Equi Terme come off the rock faces around it, finite and in range, 10 dB lost on the rock; none on the open meadow or off slopes short of rock", () => {
  const echoes = echoesAt(EQUI.x, EQUI.y)
  assert.ok(echoes.length > 0 && echoes.length <= 2)
  for (const { delay, loss, dx, dy } of echoes) {
    assert.ok(delay >= 80 / SPEED_OF_SOUND && delay <= 800 / SPEED_OF_SOUND, `${delay} s`)
    assert.ok(
      Number.isFinite(loss) && loss >= 20 * Math.log10(SPEED_OF_SOUND * delay) + 10,
      `${loss} dB`,
    )
    // The way out to the face and back.
    assert.ok(Math.abs(2 * Math.hypot(dx, dy) - SPEED_OF_SOUND * delay) < 1e-6, `${dx}, ${dy}`)
  }
  assert.deepEqual(echoesAt(MEADOW.x, MEADOW.y), [])
  // Monzone's streets, every 12.5 m: where no slope in sight climbs as steeply as bare rock (50°), nothing echoes, steep or not.
  let checked = 0
  for (let x = -700; x <= -200; x += 12.5)
    for (let y = 300; y <= 600; y += 12.5) {
      if (surfaceAt(x, y) !== "asphalt") continue
      let steepest = 0
      for (let k = 0; k < 16; k++) {
        const ux = Math.cos((k * Math.PI) / 8),
          uy = Math.sin((k * Math.PI) / 8)
        for (let d = 8, before = heightAt(x, y); d <= 400; d += 8) {
          const z = heightAt(x + ux * d, y + uy * d)
          steepest = Math.max(steepest, (z - before) / 8)
          before = z
        }
      }
      if (steepest >= 1.19) continue
      checked++
      assert.deepEqual(echoesAt(x, y), [], `${x}, ${y}`)
    }
  assert.ok(checked >= 3, `${checked} streets short of rock`)
})

test("one bell per settlement, lower in taller towers", () => {
  assert.ok(bells.length >= 8)
  assert.equal(new Set(bells.map((b) => b.key)).size, bells.length)
  for (const b of bells) assert.ok(b.pitch >= 400 && b.pitch <= 800, b.key)
  // Monzone Alto's 30 m church tower hangs the deepest bell.
  const alto = bells.find((b) => Math.hypot(b.x - 6, b.y + 326) < 5)
  assert.ok(alto?.pitch === 400 && alto.z > 325)
})

// Regression: a tower's hour-strike lag was hashed from its place in `MAP.derived.bells`, which every part that grows the map
// reorders: Fivizzano's moved Equi Terme's tower from 0 to 3 and its lag from 0.02 to 1.74 s.
test("each tower's seed, which sets how late it strikes the hour, is its own: listed in another order, every tower keeps it", () => {
  const reordered = new Map(bellsFrom(MAP.derived.bells.toReversed()).map((b) => [b.key, b.seed]))
  for (const b of bells) assert.equal(reordered.get(b.key), b.seed, b.key)
  assert.equal(new Set(bells.map((b) => b.seed)).size, bells.length)
})

test("dogs and owls are stable picks out in the farms and the woods, near ones those of a wider search in its order; birds sing from a nearby tree, never on a treeless pasture", () => {
  const within = (r: number) => (p: { readonly x: number; readonly y: number }) =>
    Math.hypot(p.x + 400, p.y - 400) <= r
  const dogs = dogsNear(-400, 400, 600),
    owls = owlsNear(-400, 400, 1200)
  assert.ok(dogs.length > 10 && owls.length > 10, `${dogs.length} dogs, ${owls.length} owls`)
  assert.deepEqual(dogsNear(-400, 400, 600), dogs)
  assert.deepEqual(dogsNear(-400, 400, 300), dogs.filter(within(300)))
  assert.deepEqual(owlsNear(-400, 400, 600), owls.filter(within(600)))
  const random = seeded(3)
  for (let k = 0; k < 20; k++) {
    const spot = birdSpot(FOREST.x, FOREST.y, random)
    assert.ok(spot !== undefined)
    const d = Math.hypot(spot.x - FOREST.x, spot.y - FOREST.y)
    assert.ok(d >= 15 && d <= 70, `${d} m`)
  }
  assert.equal(birdSpot(TREELESS.x, TREELESS.y, random), undefined)
})

test("a city wall sounds of stone: Sarzana's by the Cittadella", () => {
  const SARZANA = { x: -13290, y: -5600 }
  residentAround([SARZANA], HELD)
  const heard = placeAt(SARZANA.x, SARZANA.y).vectors.barriers.items.flatMap(({ kind, pts }) =>
    kind === "city_wall"
      ? pts.flatMap((x, k) =>
          k % 2 === 0 && k + 3 < pts.length
            ? [wallAt((x + pts[k + 2]!) / 2, (pts[k + 1]! + pts[k + 3]!) / 2)]
            : [],
        )
      : [],
  )
  assert.ok(heard.length > 50)
  // On its line only a trunk round the very point or a house's edge along it comes before the wall.
  assert.ok(
    heard.filter((material) => material === "stone").length > 0.9 * heard.length,
    heard.join(" "),
  )
})
