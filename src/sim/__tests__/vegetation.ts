/**
 * Trees and open grass of the built map round Monzone for the tests that blow cars up beside them:
 * found by geometry, so they survive a map rebuild.
 *
 * @module sim/__tests__/vegetation
 */
import assert from "node:assert/strict"

import { Ops } from "@typeonce/ritmo-math"

import { clearOf } from "../body.ts"
import type { Felled } from "../breaches.ts"
import { type Cover, coverAt } from "../map/cover.ts"
import { heightAt, treesIn, wallsNear } from "../map/index.ts"
import { surfaceAt } from "../map/surface.ts"

/** Where to look: the valley floor and its woods round Monzone station. */
const ROUND = { x: -420, y: 330, reach: 420 }

/** How much the ground rises or falls within `r` m of (x, y), m. */
const relief = (x: number, y: number, r: number): number => {
  const z = heightAt(x, y)
  return Math.max(
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
      Math.abs(
        heightAt(x + r * Ops.cos((k * Math.PI) / 4), y + r * Ops.sin((k * Math.PI) / 4)) - z,
      ),
    ),
  )
}

/** A tree on near-level ground with room for a car along x to its east, and no wall but trunks near. */
export const lone = (): Felled => {
  const { x: cx, y: cy, reach } = ROUND,
    trees: Array<Felled> = []
  treesIn(cx - reach, cy - reach, cx + reach, cy + reach, (x, y, size, id) => {
    trees.push({ x, y, size, id })
  })
  const found = trees.find(
    ({ x, y }) =>
      relief(x, y, 6) < 1 &&
      clearOf(
        wallsNear("drive", x + 1, y - 2, x + 5, y + 2).filter((w) => w.flags === 0),
        x + 2.83,
        y,
        1.9,
      ) &&
      wallsNear("drive", x - 12, y - 12, x + 12, y + 12).every((w) => w.flags === 0),
  )
  return found ?? assert.fail("no lone tree")
}

/** A spot on a road, over ground whose land cover is meadow: a fire's cells may cover it. */
export const roadOverMeadow = (): { readonly x: number; readonly y: number } => {
  const { x: cx, y: cy, reach } = ROUND
  for (let x = cx - reach; x <= cx + reach; x++)
    for (let y = cy - reach; y <= cy + reach; y++)
      if (coverAt(x, y) === "meadow" && !["grass", "leaves"].includes(surfaceAt(x, y)))
        return { x, y }
  return assert.fail("no road over a meadow")
}

/** The middle of near-level, dry ground of land cover `cover`, all of it that cover within `r` m. */
export const field = (cover: Cover, r: number): { readonly x: number; readonly y: number } => {
  const { x: cx, y: cy, reach } = ROUND
  for (let x = cx - reach; x <= cx + reach; x += 4)
    for (let y = cy - reach; y <= cy + reach; y += 4) {
      let whole = relief(x, y, r) < 0.25 * r
      for (let dx = -r; whole && dx <= r; dx += 4)
        for (let dy = -r; whole && dy <= r; dy += 4)
          whole =
            coverAt(x + dx, y + dy) === cover &&
            ["grass", "leaves"].includes(surfaceAt(x + dx, y + dy))
      if (whole) return { x, y }
    }
  return assert.fail(`no open ${cover}`)
}
