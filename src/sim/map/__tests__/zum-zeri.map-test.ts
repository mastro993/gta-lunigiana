import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { LIFT_CUT_WIDTHS } from "../../../tools/lifts.ts"
import { readOsm } from "../../../tools/osm.ts"
import { PISTE_LEGS, PISTE_WIDTHS } from "../../../tools/pistes.ts"
import { pointInRing, segDist2 } from "../../collide.ts"
import { DEFAULT_START } from "../../index.ts"
import { snowAspect } from "../../sky/climate.ts"
import { snowCoverAt } from "../../sky/local.ts"
import { initialWeather } from "../../sky/weather.ts"
import { coverAt } from "../cover.ts"
import { facingAt } from "../ground.ts"
import { heightAt, isWood, LIFT_SHAPES, MAP } from "../index.ts"
import { tileFromDisk } from "../source.ts"
import { isResident, provideTile, tilesOver, tileTrees, tileVectors } from "../tiles.ts"

// Map checks (pnpm test:map) of issue #26's acceptance "The Zum Zeri pistes are a piste area and the
// lifts are drawn": the ski area round the Passo dei Due Santi, found by geometry from (-30600, 25000)
// (the middle of the pistes, 2026-12-10). The thresholds are the numbers of the build of 2026-12-11
// (Lunigiana 87ddc96296e05acf: the zeri part, the lifts' corridors, 49049390's three stretches),
// kept a little under them: 24 polygons from the 13 downhill ways, 5339 cells 3 m inside them (all
// `piste` cover, no wood, no tree of 138,749 in the two tiles), 99.5 % of them white on 15 January
// (snow line 880 m in the build 3d7d0e1fb148e480, the cells at 1354.5 to 1587.0 m).
const SPOT = { x: -30600, y: 25000 },
  REACH = 700
const keys = tilesOver(SPOT.x - REACH, SPOT.y - REACH, SPOT.x + REACH, SPOT.y + REACH)
for (const key of keys) if (!isResident(key)) provideTile(tileFromDisk(key))

/** Each piste polygon of the tiles round the spot: the outer ring of every `piste` area, once. */
const pistes = (): Array<ReadonlyArray<number>> => {
  const seen = new Map<number, ReadonlyArray<number>>()
  for (const key of keys) {
    const { areas } = tileVectors(key)
    areas.ids.forEach((id, k) => {
      if (areas.items[k]!.kind === "piste") seen.set(id, areas.items[k]!.rings[0]!)
    })
  }
  return [...seen.values()]
}

/** Whether (x, y) lies in `ring` and 3 m in from its edge on every side. */
const deep = (x: number, y: number, ring: ReadonlyArray<number>): boolean =>
  [
    [0, 0],
    [0, 3],
    [0, -3],
    [3, 0],
    [-3, 0],
  ].every(([dx, dy]) => pointInRing(x + dx!, y + dy!, ring))

/** Every 4 m cell centre inside one of `rings` and 3 m in from its edge: the cells the pistes' cover must hold. */
const cells = (rings: ReadonlyArray<ReadonlyArray<number>>) => {
  const out: Array<readonly [number, number]> = []
  for (const ring of rings) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let k = 0; k < ring.length; k += 2) {
      x0 = Math.min(x0, ring[k]!)
      x1 = Math.max(x1, ring[k]!)
      y0 = Math.min(y0, ring[k + 1]!)
      y1 = Math.max(y1, ring[k + 1]!)
    }
    for (let x = Math.ceil(x0 / 4) * 4 + 2; x < x1; x += 4)
      for (let y = Math.ceil(y0 / 4) * 4 + 2; y < y1; y += 4) if (deep(x, y, ring)) out.push([x, y])
  }
  return out
}

test("Zum Zeri: every downhill piste is a piste area (13 ways in OSM make 24 polygons)", () => {
  assert.ok(pistes().length >= 22, `${pistes().length} piste areas`)
})

test("Zum Zeri: the table's piste ids are downhill ways of the part's OSM extract", () => {
  const file = new URL("../../../../data/raw/osm/zeri.osm.gz", import.meta.url)
  assert.ok(existsSync(file), "the zeri part's OSM extract (pnpm fetch-raw)")
  const osm = readOsm(fileURLToPath(file))
  for (const id of Object.keys(PISTE_WIDTHS))
    assert.equal(osm.ways.get(id)?.tags["piste:type"], "downhill", `way ${id}`)
  // and a stretch's two nodes are on its way, the first before the second
  for (const [id, legs] of Object.entries(PISTE_LEGS))
    for (const [from, to] of legs) {
      const nds = osm.ways.get(id)!.nds
      assert.ok(
        nds.includes(from) && nds.indexOf(from) < nds.indexOf(to),
        `way ${id}: ${from} to ${to}`,
      )
    }
})

test("Zum Zeri: no wood grows on a piste, in the cover or as a tree", () => {
  const rings = pistes(),
    inside = cells(rings)
  assert.ok(inside.length > 5000, `${inside.length} cells`)
  const covers = inside.map(([x, y]) => coverAt(x, y))
  assert.equal(covers.filter((c) => isWood(c)).length, 0, "no wood cell")
  assert.ok(
    covers.filter((c) => c === "piste").length > 0.98 * covers.length,
    "the cut is piste ground",
  )
  let trees = 0
  for (const key of keys) {
    const { trees: flat } = tileTrees(key)
    for (let k = 0; k < flat.length; k += 3)
      if (rings.some((ring) => deep(flat[k]!, flat[k + 1]!, ring))) trees++
  }
  assert.equal(trees, 0, "no tree stands in a piste")
})

test("Zum Zeri: the lifts are in the map: the chair lift with its pylons and stations, the platter and the magic carpet", () => {
  const near = (MAP.lifts ?? []).filter((l) =>
    l.pts.some(
      (v, k) => k % 2 === 0 && (v - SPOT.x) ** 2 + (l.pts[k + 1]! - SPOT.y) ** 2 < 900 ** 2,
    ),
  )
  const kinds = near.map((l) => l.kind).sort()
  assert.deepEqual(kinds, ["chair_lift", "magic_carpet", "platter"])
  const chair = near.find((l) => l.kind === "chair_lift")!
  assert.equal(chair.pts.length / 2, 12, "two stations and the ten pylons of OSM's way 49049396")
  assert.ok(
    near.find((l) => l.kind === "magic_carpet")!.pts.length === 4,
    "a carpet has its two ends alone",
  )
  assert.ok(
    near.find((l) => l.kind === "platter")!.pts.length > 4,
    "the platter's pylons are spaced along it",
  )
})

// The user's decision of 11 December 2026: a tree-free corridor under every lift, `LIFT_CUT_WIDTHS` wide by its
// shape, measured on the orthophotos (src/tools/lifts.ts). The corridor is as fine as the rasters it is cut in: a
// 4 m cover cell is not wood where its centre lies in it, and no tree stands in it but within 1.5 m of its edge
// (the trees' masks are 2 m pixels, whose centres lie in it).
test("Zum Zeri: no tree grows and no wood covers the corridor under any lift", () => {
  const near = (MAP.lifts ?? []).filter((l) =>
    l.pts.some(
      (v, k) => k % 2 === 0 && (v - SPOT.x) ** 2 + (l.pts[k + 1]! - SPOT.y) ** 2 < 900 ** 2,
    ),
  )
  assert.equal(near.length, 3, "the chair lift, the platter and the carpet")
  const trees = keys.flatMap((key) => Array.from(tileTrees(key).trees))
  for (const { id, kind, pts } of near) {
    const half = LIFT_CUT_WIDTHS[LIFT_SHAPES[kind]] / 2,
      // the distance to the line, null past its ends (the band stops square at them)
      from = (x: number, y: number) => {
        let best = { d2: Number.MAX_VALUE, t: 0 },
          at = 0
        for (let k = 0; k + 3 < pts.length; k += 2) {
          const hit = segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!)
          if (hit.d2 < best.d2) [best, at] = [hit, k]
        }
        const past = (at === 0 && best.t === 0) || (at === pts.length - 4 && best.t === 1)
        return past ? null : Math.sqrt(best.d2)
      }
    const xs = pts.filter((_, k) => k % 2 === 0),
      ys = pts.filter((_, k) => k % 2 === 1)
    let cells = 0
    for (
      let x = Math.ceil((Math.min(...xs) - half) / 4) * 4 + 2;
      x < Math.max(...xs) + half;
      x += 4
    )
      for (
        let y = Math.ceil((Math.min(...ys) - half) / 4) * 4 + 2;
        y < Math.max(...ys) + half;
        y += 4
      )
        if ((from(x, y) ?? half) <= half - 0.1) {
          cells++
          assert.ok(!isWood(coverAt(x, y)), `lift ${id}: a ${coverAt(x, y)} cell at ${x}, ${y}`)
        }
    assert.ok(cells >= pts.length / 2, `lift ${id}: ${cells} cells checked`)
    for (let t = 0; t < trees.length; t += 3)
      assert.ok(
        (from(trees[t]!, trees[t + 1]!) ?? half) >= half - 1.5,
        `lift ${id}: a tree at ${trees[t]!.toFixed(1)}, ${trees[t + 1]!.toFixed(1)} stands in its corridor`,
      )
  }
})

// Issue #26: "winter snow"; a new game in the snow season whitens the pistes (the snow line of its
// start day), a summer one does not, and the default start (22 October, snow line 2226 m over the
// pistes' 1586 m) leaves them bare as it always did (Comano's rule, season-snow.map-test.ts).
test("Zum Zeri: a new game in the snow season whitens the pistes, a summer one leaves them bare", () => {
  const inside = cells(pistes()).map(([x, y]) => [x, y, heightAt(x, y)] as const)
  const share = (t: number) => {
    const { snowLine } = initialWeather(t, 1),
      slopes = { facingAt, aspect: snowAspect(t) }
    return (
      inside.filter(([x, y, z]) => snowCoverAt(snowLine, x, y, z, slopes) > 0.5).length /
      inside.length
    )
  }
  assert.ok(share(Date.UTC(2027, 0, 15, 7) / 1000) > 0.98, "15 January")
  assert.equal(share(Date.UTC(2027, 6, 15, 6) / 1000), 0, "15 July")
  assert.equal(share(DEFAULT_START), 0, "the default start")
})
