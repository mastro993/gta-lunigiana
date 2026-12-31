// The buildings' silhouettes on the real maps (issue #160, docs/specs/building-types.md): at the six
// baseline spots the types, the roof forms and the looks of neighbours differ; every flat roof is
// drawn as one; every courtyard and every deep block is flat; and the slabs' share rises up the valley.
import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing, segDist2 } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { centroid } from "../../../tools/geometry.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { PARTS } from "../../../tools/region.ts"
import { PALETTE } from "../../palette.ts"
import { orientedBox } from "../footprints.ts"
import { lookOf, topOf } from "../recipes.ts"
import { bodyOf, isTile } from "./shapes.ts"

const BUILDINGS = wholeMap().buildings

/** The baseline spots and the types each shows at least. */
const SPOTS = [
  ["Monzone Alto", -20, -300, 3],
  ["Vinca", 2275, -2630, 3],
  ["Fivizzano", -565, 8450, 5],
  ["Sarzana, blocks", -13900, -5700, 5],
  ["Sarzana, villette", -14325, -4575, 3],
  ["Aulla, villette", -12675, 6525, 3],
] as const

/** Whether the outlines of `a` and `b` come within `d` m of each other. */
const within = (a: Building, b: Building, d: number): boolean => {
  const reaches = (p: ReadonlyArray<number>, q: ReadonlyArray<number>) => {
    for (let i = 0; i < p.length; i += 2)
      for (let j = 0; j < q.length; j += 2)
        if (
          segDist2(
            p[i]!,
            p[i + 1]!,
            q[j]!,
            q[j + 1]!,
            q[(j + 2) % q.length]!,
            q[(j + 3) % q.length]!,
          ).d2 <=
          d * d
        )
          return true
    return pointInRing(p[0]!, p[1]!, q)
  }
  return reaches(a.outer, b.outer) || reaches(b.outer, a.outer)
}

test("at each baseline spot the types, the roof forms and the neighbours' looks differ", (t) => {
  for (const [name, x, y, types] of SPOTS) {
    const near: Array<Building> = []
    buildingsIn(x - 100, y - 100, x + 100, y + 100, (_i, b) => {
      const [cx, cy] = centroid(b.outer)
      if (Math.hypot(cx - x, cy - y) <= 100) near.push(b)
    })
    const looks = new Map(near.map((b) => [b, lookOf(b)])),
      seen = new Set(near.map((b) => b.type)),
      forms = new Set([...looks.values()].map((l) => l.roof.form)),
      houses = near.filter((b) => b.annexOf === undefined)
    let pairs = 0,
      alike = 0
    houses.forEach((a, i) => {
      for (const b of houses.slice(i + 1)) {
        if (a.id === b.id || !within(a, b, 15)) continue
        const p = looks.get(a)!,
          q = looks.get(b)!
        pairs++
        if (p.roof.form === q.roof.form && p.roofHex === q.roofHex && p.wallHex === q.wallHex)
          alike++
      }
    })
    t.diagnostic(
      `${name}: ${near.length} buildings, types ${[...seen].join(" ")}; roofs ${[...forms].join(" ")}; ${alike} of ${pairs} pairs alike`,
    )
    assert.ok(seen.size >= types, `${name}: ${seen.size} types`)
    assert.ok(forms.size >= 3, `${name}: ${forms.size} roof forms`)
    assert.ok(pairs > 0 && alike <= 0.1 * pairs, `${name}: ${alike} of ${pairs} pairs alike`)
  }
})

test("no flat roof is drawn as tiles, every courtyard and deep block is flat, or low metal or glass on a works or a greenhouse, and each building is drawn up to its top", (t) => {
  const counts = new Map<string, number>()
  for (const b of BUILDINGS) {
    const { roof, eave } = lookOf(b),
      what = `${b.type} ${b.id}`,
      { position, normal, color } = bodyOf(b)
    counts.set(roof.form, (counts.get(roof.form) ?? 0) + 1)
    let top = -Infinity,
      steep = 1,
      tiled = false
    for (let v = 0; v < position.length; v += 9) {
      top = Math.max(top, position[v + 1]!, position[v + 4]!, position[v + 7]!)
      const up = normal[v + 1]!
      if (up < 1e-6) continue
      steep = Math.min(steep, up)
      tiled ||= isTile([color[v]!, color[v + 1]!])
    }
    const rise = Math.sqrt(1 - steep * steep) / steep
    assert.ok(Math.abs(top - topOf(b)) < 0.05, `${what}: drawn to ${top}, topOf ${topOf(b)}`)
    if (roof.form === "flat") {
      assert.ok(
        !tiled && rise < 1e-6,
        `${what}: flat, ${tiled ? "tiled" : `rising ${rise} a metre`}`,
      )
      assert.ok(b.type === "ruin" || top > eave + 0.2, `${what}: no parapet`)
    } else
      assert.ok(rise <= (b.type === "industrial" ? 0.1764 : 0.4001), `${what}: ${rise} a metre`)
    if (b.type === "industrial" || b.type === "greenhouse") assert.notEqual(roof.form, "flat", what)
    else if (roof.form !== "flat") {
      const { a, b: half } = orientedBox(b.outer),
        deep =
          roof.form === "hip" || roof.form === "gable"
            ? Math.max(...roof.wings.map((w) => Math.min(w.l, w.w)))
            : roof.form === "skeleton"
              ? roof.rise / roof.pitch
              : Math.min(a, half)
      assert.equal(b.holes, undefined, `${what}: a courtyard under a ${roof.form} roof`)
      assert.ok(deep < 12, `${what}: a wing ${2 * deep} m deep`)
    }
  }
  t.diagnostic(JSON.stringify(Object.fromEntries(counts)))
})

test("slabs cover more of the borghi's roofs in the Pontremoli, Bagnone and Comano parts than in Aulla's and Sarzana's", (t) => {
  const slabs = new Set<number>([PALETTE.slab, PALETTE.slabLight]),
    borgo = BUILDINGS.filter((b) => b.type === "borgo" && b.disused !== true)
  const share = (key: string): number => {
    const { rects } = PARTS.find((p) => p.key === key)!
    let all = 0,
      slabbed = 0
    for (const b of borgo) {
      const [x, y] = [b.outer[0]!, b.outer[1]!]
      if (!rects.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)) continue
      const { roof, roofHex } = lookOf(b)
      if (roof.form === "flat") continue
      all++
      if (slabs.has(roofHex)) slabbed++
    }
    assert.ok(all > 50, `${key}: ${all} borgo roofs`)
    t.diagnostic(`${key}: ${slabbed} of ${all} borgo roofs under slabs`)
    return slabbed / all
  }
  const low = Math.max(share("aulla"), share("sarzana"))
  for (const key of ["pontremoli", "bagnone", "comano"]) assert.ok(share(key) > low, key)
})
