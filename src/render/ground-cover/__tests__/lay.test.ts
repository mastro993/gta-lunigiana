import assert from "node:assert/strict"
import { test } from "node:test"

import { segDist2 } from "../../../sim/collide.ts"
import { type Cover, coverAt } from "../../../sim/map/cover.ts"
import { facingAt } from "../../../sim/map/ground.ts"
import { MAP } from "../../../sim/map/index.ts"
import { anchorOf, reachOf } from "../../../sim/map/kinds.ts"
import { type Surface, surfaceAt } from "../../../sim/map/surface.ts"
import { tilesOver, tileVectors } from "../../../sim/map/tiles.ts"
import { daysFromCivil, DAY, utcFromRome } from "../../../sim/sky/calendar.ts"
import { MOST_SNOW_ASPECT } from "../../../sim/sky/climate.ts"
import { FEATHER, ROCK_NORMAL_Y, snowCoverAt } from "../../../sim/sky/local.ts"
import { CHUNKS, chunkCells, chunkOf } from "../../chunks.ts"
import { COVER_LOOK, PAINTS } from "../../cover-look.ts"
import { terrainNodeY, terrainY, yOf, zOf } from "../../ground.ts"
import { CODE as MATERIAL, codeOf } from "../../material-code.ts"
import { BED } from "../../rail.ts"
import { borderSide, SIDES, strays } from "../../sky/border.ts"
import { cellSlope, cliffs, shade, terrainChunk, TOUCHING } from "../../terrain.ts"
import { vectorsAround } from "../../testing.ts"
import { trackNear } from "../../track-index.ts"
import { Blockers, type Cells } from "../blockers.ts"
import { CODE, faceSteps, freeScratch, KINDS, type Kind, type Laid, layCover } from "../lay.ts"
import { flowerFront } from "../material.ts"
import { decode, flowerOpen, sinkOf } from "./mirror.ts"

/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }
const hm = MAP.heightmap,
  { i: AI, j: AJ } = anchorOf(hm)
/** The roads, rivers and buildings round the station, from the four tiles by it, and the railway. */
const NEAR = vectorsAround([STATION], 600)

/** The spec's table: what each land cover grows. */
const GROWS: Readonly<Record<Kind, ReadonlyArray<Cover>>> = {
  tuft: [
    "meadow",
    "grassland",
    "piste",
    "park",
    "olive",
    "residential",
    "school",
    "scrub",
    "sparse",
    "vineyard",
    "ruins",
  ],
  flower: ["meadow", "grassland", "piste", "park", "olive"],
  stone: ["scree", "rock", "sparse", "quarry", "pebble", "river", "ruins"],
}

/** A spot laid: its kind, map point, render height and code. */
interface Spot {
  readonly kind: Kind
  readonly x: number
  readonly y: number
  readonly h: number
  readonly code: number
}

const spotsOf = (laid: Laid): Array<Spot> =>
  KINDS.flatMap((kind) => {
    const a = laid[kind],
      out: Array<Spot> = []
    for (let k = 0; k < a.length; k += 4)
      out.push({ kind, x: a[k]!, y: -a[k + 2]!, h: a[k + 1]!, code: a[k + 3]! })
    return out
  })

/** Cells' tile vectors: those of the tiles under them, as a chunk reads them. */
const vectorsOver = ({ i0, j0, i1, j1 }: Cells) =>
  tilesOver(
    hm.x0 + i0 * hm.cell,
    hm.y0 + j0 * hm.cell,
    hm.x0 + i1 * hm.cell - 0.01,
    hm.y0 + j1 * hm.cell - 0.01,
  ).map(tileVectors)

const lay = (cells: Cells): Laid => layCover(cells, new Blockers(cells, vectorsOver(cells)))

/** The 3 × 3 chunks round the station, and the block of their cells. */
const MIDDLE = chunkOf(STATION.x, STATION.y)
const ROUND = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => MIDDLE + dy * CHUNKS.x + dx))
const BLOCK: Cells = {
  i0: chunkCells(ROUND[0]!).i0,
  j0: chunkCells(ROUND[0]!).j0,
  i1: chunkCells(ROUND[8]!).i1,
  j1: chunkCells(ROUND[8]!).j1,
}
const LAID = ROUND.map((key) => ({ key, cells: chunkCells(key), laid: lay(chunkCells(key)) }))
const SPOTS = LAID.flatMap(({ laid }) => spotsOf(laid))

test("ground cover by Monzone station: thousands of tufts, flowers and stones, and a chunk's cover is the same cells' cut from a larger block's", () => {
  const counts = Object.fromEntries(
    KINDS.map((kind) => [kind, SPOTS.filter((s) => s.kind === kind).length]),
  )
  assert.ok(
    counts.tuft! > 5000 && counts.flower! > 500 && counts.stone! > 300,
    JSON.stringify(counts),
  )
  const block = lay(BLOCK)
  for (const { cells, laid } of LAID)
    for (const kind of KINDS) {
      const a = block[kind],
        cut: Array<number> = []
      const x0 = hm.x0 + cells.i0 * hm.cell,
        x1 = hm.x0 + cells.i1 * hm.cell,
        y0 = hm.y0 + cells.j0 * hm.cell,
        y1 = hm.y0 + cells.j1 * hm.cell
      for (let k = 0; k < a.length; k += 4) {
        const x = a[k]!,
          y = -a[k + 2]!
        if (x >= x0 && x < x1 && y >= y0 && y < y1) cut.push(a[k]!, a[k + 1]!, a[k + 2]!, a[k + 3]!)
      }
      assert.deepEqual(Array.from(laid[kind]), cut)
    }
})

test("ground cover: a lay after the scratch is let go (the switch turned off) gives the same cover", () => {
  const { cells, laid } = LAID[0]!
  freeScratch()
  const again = lay(cells)
  for (const kind of KINDS) assert.deepEqual(Array.from(again[kind]), Array.from(laid[kind]))
})

/** The cell a spot's ground is drawn from, by the terrain's rule: its own, or the one across a ragged border, unless that one shows bare rock there. */
const drawnFrom = (x: number, y: number): { readonly i: number; readonly j: number } => {
  const i = Math.floor((x - hm.x0) / hm.cell),
    j = Math.floor((y - hm.y0) / hm.cell),
    side = borderSide(x, y, hm.x0 + i * hm.cell, hm.y0 + j * hm.cell)
  if (side < 0) return { i, j }
  const to = { i: i + SIDES[side]![0], j: j + SIDES[side]![1] }
  const rock = cliffs(
    terrainNodeY(to.i, to.j),
    terrainNodeY(to.i + 1, to.j),
    terrainNodeY(to.i, to.j + 1),
    terrainNodeY(to.i + 1, to.j + 1),
  )
  return strays(coverOf(i, j), coverOf(to.i, to.j)) && (rock & TOUCHING[side]!) === 0
    ? to
    : { i, j }
}
const coverOf = (i: number, j: number): Cover =>
  coverAt(hm.x0 + (i + 0.5) * hm.cell, hm.y0 + (j + 0.5) * hm.cell)

test("ground cover by Monzone station: each spot stands on the drawn terrain, and grows only what the cover drawn under it grows, across a ragged border too, stones on a triangle drawn as bare rock, nothing on a cell drawn bare", () => {
  let rock = 0,
    across = 0
  for (const s of SPOTS) {
    assert.ok(
      Math.abs(s.h - terrainY(s.x, s.y)) < 1e-3,
      `${s.kind} at ${s.x}, ${s.y} off the terrain`,
    )
    const face = facingAt(s.x, s.y, zOf(s.h))
    if (face.up < ROCK_NORMAL_Y) {
      rock++
      assert.equal(s.kind, "stone", `a ${s.kind} on bare rock at ${s.x}, ${s.y}`)
      continue
    }
    const { i, j } = drawnFrom(s.x, s.y),
      cover = coverOf(i, j)
    if (cover !== coverAt(s.x, s.y)) across++
    assert.ok(GROWS[s.kind].includes(cover), `a ${s.kind} on ${cover} at ${s.x}, ${s.y}`)
    if (cover === "school" || cover === "vineyard" || cover === "olive") {
      const { z, slope } = cellSlope(
        terrainNodeY(i, j),
        terrainNodeY(i + 1, j),
        terrainNodeY(i, j + 1),
        terrainNodeY(i + 1, j + 1),
      )
      const look = COVER_LOOK[cover]
      assert.notEqual(shade(look, i - AI, j - AJ, z, slope), look.alt, `${cover} drawn bare`)
    }
  }
  assert.ok(rock > 0, "some stones on bare rock")
  assert.ok(across > 50, `${across} spots grow what is drawn across a border`)
})

test("no tuft, flower or stone stands where the terrain's vertices have the shader draw paving, though many stand in a paved cell on the grass drawn across its border", () => {
  let inPaved = 0
  for (const { key, cells, laid } of LAID) {
    const g = terrainChunk(key),
      code = g.getAttribute("code"),
      edges = g.getAttribute("edges"),
      corners = g.getAttribute("corners")
    for (const s of spotsOf(laid)) {
      const i = Math.floor((s.x - hm.x0) / hm.cell),
        j = Math.floor((s.y - hm.y0) / hm.cell),
        west = hm.x0 + i * hm.cell,
        south = hm.y0 + j * hm.cell,
        // The upper triangle's three vertices follow the lower's.
        v =
          6 * ((j - cells.j0) * (cells.i1 - cells.i0) + i - cells.i0) +
          (s.y - south > s.x - west ? 3 : 0),
        side = borderSide(s.x, s.y, west, south),
        paint = side < 0 ? 0 : (side < 4 ? edges : corners).getComponent(v, side & 3),
        made = paint === 0 ? code.getX(v) : codeOf(PAINTS[paint - 1]!.hex)
      assert.ok(
        made !== MATERIAL.asphalt && made !== MATERIAL.paving,
        `a ${s.kind} on paving at ${s.x}, ${s.y}`,
      )
      if (code.getX(v) === MATERIAL.paving) inPaved++
    }
  }
  assert.ok(inPaved > 20, `${inPaved} in paved cells`)
})

/** Calls `each` with the index of every box of `boxes` (min x, min y, max x, max y) holding map point (x, y), through a 32 m grid. */
const boxIndex = (boxes: ReadonlyArray<readonly [number, number, number, number]>) => {
  const grid = new Map<string, Array<number>>()
  boxes.forEach(([x0, y0, x1, y1], n) => {
    for (let gx = Math.floor(x0 / 32); gx <= Math.floor(x1 / 32); gx++)
      for (let gy = Math.floor(y0 / 32); gy <= Math.floor(y1 / 32); gy++) {
        const key = `${gx} ${gy}`
        grid.set(key, [...(grid.get(key) ?? []), n])
      }
  })
  return (x: number, y: number, each: (n: number) => void) => {
    for (const n of grid.get(`${Math.floor(x / 32)} ${Math.floor(y / 32)}`) ?? []) {
      const [x0, y0, x1, y1] = boxes[n]!
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) each(n)
    }
  }
}

/** Whether map point (x, y) is inside `rings` (flat x, y each) by the even-odd rule. */
const insideRings = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
  x: number,
  y: number,
): boolean => {
  let odd = false
  for (const ring of rings)
    for (let k = 0, l = ring.length - 2; k < ring.length; l = k, k += 2)
      if (
        ring[k + 1]! > y !== ring[l + 1]! > y &&
        x < ((ring[l]! - ring[k]!) * (y - ring[k + 1]!)) / (ring[l + 1]! - ring[k + 1]!) + ring[k]!
      )
        odd = !odd
  return odd
}

test("ground cover by Monzone station: none on an at-grade carriageway, on the track bed, in a river line's drawn water, inside a building or on a platform", () => {
  const { roads, water, buildings } = NEAR
  /** Every road and river segment: its ends, its reach, and a road's profile at its ends where it may run off the terrain. */
  const segs: Array<{
    a: [number, number]
    b: [number, number]
    reach: number
    what: string
    z?: [number, number]
  }> = []
  for (const road of roads.items)
    for (let k = 0; k + 3 < road.pts.length; k += 2)
      segs.push({
        a: [road.pts[k]!, road.pts[k + 1]!],
        b: [road.pts[k + 2]!, road.pts[k + 3]!],
        reach: road.w / 2,
        what: `road ${road.name ?? ""}`,
        ...(road.bridge === true || road.tunnel === true
          ? { z: [road.z[k / 2]!, road.z[k / 2 + 1]!] as [number, number] }
          : {}),
      })
  for (const w of water.items)
    for (let k = 0; k + 3 < w.pts.length; k += 2)
      segs.push({
        a: [w.pts[k]!, w.pts[k + 1]!],
        b: [w.pts[k + 2]!, w.pts[k + 3]!],
        reach: reachOf(w),
        what: "a river",
      })
  const nearSeg = boxIndex(
    segs.map(({ a, b, reach }) => [
      Math.min(a[0], b[0]) - reach,
      Math.min(a[1], b[1]) - reach,
      Math.max(a[0], b[0]) + reach,
      Math.max(a[1], b[1]) + reach,
    ]),
  )
  const nearBuilding = boxIndex(
    buildings.items.map(({ outer }) => {
      const xs = outer.filter((_, k) => k % 2 === 0),
        ys = outer.filter((_, k) => k % 2 === 1)
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    }),
  )
  let near = 0
  for (const s of SPOTS) {
    const z = zOf(s.h)
    nearSeg(s.x, s.y, (n) => {
      const { a, b, reach, what, z: level } = segs[n]!
      const { d2, t } = segDist2(s.x, s.y, a[0], a[1], b[0], b[1])
      if (d2 >= reach ** 2) return
      assert.ok(
        level !== undefined && Math.abs(level[0] + (level[1] - level[0]) * t - z) > 1,
        `${s.kind} on ${what} at ${s.x}, ${s.y}`,
      )
    })
    for (const seg of trackNear(s.x, s.y, BED.foot))
      assert.ok(seg.rail.bridge === true, `${s.kind} on the track bed at ${s.x}, ${s.y}`)
    nearBuilding(s.x, s.y, (n) => {
      const b = buildings.items[n]!
      assert.ok(
        !insideRings([b.outer, ...(b.holes ?? [])], s.x, s.y),
        `${s.kind} in building ${b.id} at ${s.x}, ${s.y}`,
      )
    })
    for (const rings of MAP.derived.platforms)
      assert.ok(!insideRings(rings, s.x, s.y), `${s.kind} on a platform at ${s.x}, ${s.y}`)
    if (trackNear(s.x, s.y, 6).length > 0) near++
  }
  // Not a vacuous check: the station's roads, track, river, houses and platforms each keep cover off ground that would grow it.
  const bare = LAID.map(({ cells }) => spotsOf(layCover(cells, new Blockers(cells, []))).length)
  assert.ok(
    LAID.every(({ laid }, n) => spotsOf(laid).length < bare[n]!),
    "every chunk's features keep some cover off",
  )
  const none = { near: () => false, blocks: () => false } as unknown as Blockers
  const platformsBare = LAID.flatMap(({ cells }) => spotsOf(layCover(cells, none))).filter((s) =>
    MAP.derived.platforms.some((rings) => insideRings(rings, s.x, s.y)),
  ).length
  assert.ok(
    platformsBare > 10,
    `${platformsBare} spots on Monzone's platforms with nothing in the way`,
  )
  assert.ok(near > 50, `${near} spots within 6 m of the track`)
})

test("ground cover by Monzone station: no spot stands where the sim's surfaceAt answers a road, the verge and the deck's level the blockers copy", () => {
  // Each land cover's own surface: what surfaceAt answers at most of its spots, which lie off the roads.
  const tally = new Map<Cover, Map<Surface, number>>()
  for (const s of SPOTS) {
    const cover = coverAt(s.x, s.y),
      by = tally.get(cover) ?? new Map<Surface, number>(),
      surface = surfaceAt(s.x, s.y, zOf(s.h))
    by.set(surface, (by.get(surface) ?? 0) + 1)
    tally.set(cover, by)
  }
  const own = new Map(
    [...tally].map(([cover, by]) => [cover, [...by].sort((a, b) => b[1] - a[1])[0]![0]]),
  )
  /** Whether surfaceAt answers a road at (x, y) on terrain z, and still does 1 cm round it (a spot's float32 place rounds by a millimetre). */
  const onRoad = (x: number, y: number, z: number): boolean =>
    [
      [0, 0],
      [0.01, 0],
      [-0.01, 0],
      [0, 0.01],
      [0, -0.01],
    ].every(([dx, dy]) => surfaceAt(x + dx!, y + dy!, z) !== own.get(coverAt(x + dx!, y + dy!)))
  for (const s of SPOTS)
    assert.ok(
      !onRoad(s.x, s.y, zOf(s.h)),
      `${s.kind} on a road's ${surfaceAt(s.x, s.y, zOf(s.h))} at ${s.x}, ${s.y}`,
    )
  // Not a vacuous check: with nothing in the way, spots stand on the roads.
  const none = { near: () => false, blocks: () => false } as unknown as Blockers
  const onRoads = LAID.flatMap(({ cells }) => spotsOf(layCover(cells, none))).filter((s) =>
    onRoad(s.x, s.y, zOf(s.h)),
  ).length
  assert.ok(onRoads > 50, `${onRoads} spots on the roads with nothing in the way`)
})

test("ground cover: the meadow over a road tunnel keeps its tufts", () => {
  // The first road tunnel by the station whose meadow or grassland stands over 3 m above it.
  let found: { x: number; y: number; w: number } | undefined
  for (const road of NEAR.roads.items) {
    if (road.tunnel !== true || found !== undefined) continue
    for (let k = 0; k < road.pts.length / 2 && found === undefined; k++) {
      const x = road.pts[2 * k]!,
        y = road.pts[2 * k + 1]!
      if (["meadow", "grassland"].includes(coverAt(x, y)) && zOf(terrainY(x, y)) - road.z[k]! > 3)
        found = { x, y, w: road.w }
    }
  }
  assert.ok(found !== undefined, "a road tunnel under a meadow")
  const cells = chunkCells(chunkOf(found.x, found.y))
  const over = spotsOf(lay(cells)).filter(
    (s) => s.kind !== "stone" && Math.hypot(s.x - found.x, s.y - found.y) < 6,
  )
  assert.ok(over.length > 5, `${over.length} tufts over the tunnel at ${found.x}, ${found.y}`)
})

test("a flower is open from 10 April at sea level, 5 days later per 100 m up, for 42 days, its own days within ±7 by its seed; a tuft outside them", () => {
  const flowers = SPOTS.filter((s) => s.kind === "flower").slice(0, 400)
  const year = 2027,
    opens = daysFromCivil(year, 4, 10)
  for (const { h, code } of flowers) {
    const { seed } = decode(code),
      draw = (seed % 15) - 7,
      z = zOf(h)
    assert.ok(Math.abs(draw) <= 7)
    for (let day = opens - 30; day < opens + 120; day++) {
      const noon = utcFromRome(day * DAY + 12 * 3600),
        since = day - (opens + z / 20 + draw)
      assert.equal(flowerOpen(flowerFront(noon), h, seed), since >= 0 && since < 42, `day ${day}`)
    }
  }
  // At 1,500 m a flower with no draw opens 75 days after 10 April: on 24 June.
  const june24 = utcFromRome(daysFromCivil(year, 6, 24) * DAY + 12 * 3600)
  assert.ok(flowerOpen(flowerFront(june24), yOf(1500), 7))
  assert.ok(!flowerOpen(flowerFront(june24 - DAY), yOf(1500), 7))
})

test("ground cover by Monzone station: a tuft on a north face sinks under snow as far as the terrain shows snow there, under December's deepest snow aspect", () => {
  const north = SPOTS.filter((s) => s.kind === "tuft" && decode(s.code).north > 0.3).slice(0, 200)
  assert.ok(north.length > 20, `${north.length} tufts on north faces`)
  // The code holds the face's north part to half a step (`CODE.north`), which moves the snow's edge by that times the snow aspect
  // (2.8 m under December's) and the cover by up to 1.5 / (2 FEATHER) of it a metre, where it fades fastest: 0.21.
  const off =
    ((1.5 / (2 * FEATHER)) * CODE.north.span * MOST_SNOW_ASPECT) / faceSteps(CODE.north.bits) + 0.01
  for (const s of north) {
    const z = zOf(s.h),
      face = facingAt(s.x, s.y, z)
    assert.ok(face.north > 0.25)
    for (let line = z - 600; line <= z + 1000; line += 5) {
      const terrain = snowCoverAt(line, s.x, s.y, z, {
          facingAt: () => face,
          aspect: MOST_SNOW_ASPECT,
        }),
        sink = sinkOf(s.code, s.x, s.y, s.h, line, MOST_SNOW_ASPECT)
      assert.ok(Math.abs(sink - terrain) < off, `${sink} against ${terrain} at ${line} m`)
    }
    // Wholly under the snow where it lies fully, untouched below its edge.
    assert.equal(sinkOf(s.code, s.x, s.y, s.h, z - 1000, MOST_SNOW_ASPECT), decode(s.code).settles)
    assert.equal(sinkOf(s.code, s.x, s.y, s.h, z + 1000, MOST_SNOW_ASPECT), 0)
  }
})
