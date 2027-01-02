import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, provideTile, residentTiles } from "../../sim/map/tiles.ts"
import { QUARTER, screenAxes } from "../../sim/view.ts"
import { makeMinimap, minimapRotation, tilesNear } from "../minimap.ts"
import { checkTilePaint, layersAround } from "./tile-paint.ts"

test("the minimap turns screen-up to the top, whichever way the view is turned", () => {
  for (const turns of [0, 1, 2, 3, -1]) {
    // North-up canvas vector of screen-up, rotated by the canvas transform (y grows downwards).
    const { up } = screenAxes(turns),
      r = minimapRotation(turns * QUARTER)
    const u = up.x,
      v = -up.y,
      c = Math.cos(r),
      s = Math.sin(r)
    assert.ok(Math.abs(u * c - v * s) < 1e-9, `turns ${turns}`)
    assert.ok(Math.abs(u * s + v * c + 1) < 1e-9, `turns ${turns}`)
  }
})

/** The minimap's reach from the player: the corner of its 16:9 rectangle, 533 by 300 m, which a turn brings onto either axis. */
const VIEW = Math.hypot(1600 / 3, 300) / 2

test("the minimap shows the tiles its turned rectangle can reach, nearest first, and none off the map", () => {
  const keys = (x: number, y: number, r: number) => tilesNear(x, y, r).map((t) => t.key)
  assert.deepEqual(keys(1000, 1000, VIEW), ["0_0"], "mid-tile: one tile")
  assert.deepEqual(
    keys(5, 1990, VIEW),
    ["0_0", "-1_0", "0_1", "-1_1"],
    "by a corner: four, nearest first",
  )
  assert.deepEqual(
    keys(1000, 1000, 1000),
    ["0_0"],
    "the neighbours of mid-tile lie a kilometre off",
  )
  assert.deepEqual(
    keys(900, 1500, 1000),
    ["0_0", "0_1", "-1_0", "-1_1"],
    "the tile in view is painted before those ahead, then the nearest",
  )
  const { minX, minY } = MAP.bounds
  for (const t of tilesNear(minX + 10, minY + 10, 1500))
    assert.ok(
      MAP.tiles.some(({ i, j }) => i === t.i && j === t.j),
      `${t.key} is a listed tile`,
    )
})

// minimap.map-test.ts (pnpm test:map) checks two tiles against the whole map painted; this one
// against the tiles round it (every feature within 2 km of it, as no stroke is that wide).
test("Monzone's tile, painted from only its own vectors, gets every fill and stroke the tiles round it would draw on it, in order and alike", () => {
  checkTilePaint(-1, 0, layersAround(-1, 0))
})

/** Monzone station, in tile -1_0. */
const STATION = { x: -493.8, y: 436.9 }

test("the minimap paints a tile once it is in memory, nearest first, and never asks for one", () => {
  let canvases = 0,
    blits = 0
  const ctx = new Proxy(
    {},
    { get: (_, key) => (key === "drawImage" ? () => blits++ : () => {}), set: () => true },
  )
  const document = {
    createElement: () => {
      canvases++
      return { width: 0, height: 0, getContext: () => ctx }
    },
  } as unknown as Document
  Object.assign(globalThis, {
    Path2D: class {
      moveTo() {}
      lineTo() {}
      closePath() {}
    },
  })
  setTileSource(undefined) // a read of a tile not in memory throws, as in the browser
  try {
    for (const key of residentTiles()) dropTile(key)
    const minimap = makeMinimap(document)
    const { x, y } = STATION
    minimap.draw(x, y, 0, 0, false, 0)
    assert.deepEqual([canvases, blits], [1, 0], "no tile in memory: only the minimap's own canvas")
    provideTile(tileFromDisk("0_0"))
    provideTile(tileFromDisk("-1_0"))
    minimap.draw(x, y, 0, 0, false, 0)
    assert.deepEqual([canvases, blits], [2, 1], "the station's tile first, the one in view")
    minimap.draw(x, y, 0, 0, false, 0)
    assert.equal(canvases, 3, "then the next in memory")
    minimap.draw(x, y, 0, 0, false, 0)
    assert.equal(canvases, 3, "the tiles round them are not in memory")
  } finally {
    setTileSource(tileFromDisk)
  }
})

test("a jump lets the far tiles' canvases go before it paints the first near one, so never more than four are held", () => {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true })
  const canvases: Array<{ width: number; height: number }> = []
  /** How many canvases held pixels as each new one was made, the minimap's own included. */
  let held: Array<number> = []
  const document = {
    createElement: () => {
      held.push(canvases.filter((c) => c.width > 0).length)
      const canvas = { width: 0, height: 0, getContext: () => ctx }
      canvases.push(canvas)
      return canvas
    },
  } as unknown as Document
  Object.assign(globalThis, {
    Path2D: class {
      moveTo() {}
      lineTo() {}
      closePath() {}
    },
  })
  const near = ["0_0", "-1_0", "0_1", "-1_1"],
    far = "-4_0"
  for (const key of [...near, far])
    if (!residentTiles().includes(key)) provideTile(tileFromDisk(key))
  const minimap = makeMinimap(document)
  for (const _ of near) minimap.draw(2, 1998, 0, 0, false, 0) // the corner of four tiles, one painted a draw
  assert.equal(canvases.filter((c) => c.width > 0).length, 5, "the minimap's own and four tiles")
  held = []
  minimap.draw(-7000, 1000, 0, 0, false, 0)
  assert.deepEqual(held, [1], "only the minimap's own canvas is left as the new tile's is made")
})

test("the minimap is 16:9, a game radar's shape: 480 × 270 canvas px, 533 m across and 300 m tall at its 0.9 px/m", () => {
  const document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  } as unknown as Document
  const { canvas } = makeMinimap(document)
  assert.deepEqual([canvas.width, canvas.height], [480, 270])
})

test("the minimap shows 300 m top to bottom on foot and eases out to 400 m driving, and back", () => {
  let scale = 0
  const ctx = new Proxy(
    {},
    { get: (_, key) => (key === "scale" ? (k: number) => (scale = k) : () => {}), set: () => true },
  )
  const document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  } as unknown as Document
  const minimap = makeMinimap(document)
  /** The metres shown top to bottom after a draw `dt` s later. */
  const span = (driving: boolean, dt: number) => {
    minimap.draw(5e6, 5e6, 0, 0, driving, dt) // off the map: no tile is painted, so only the blit scales
    return Math.round(300 / scale)
  }
  assert.equal(span(false, 0), 300, "on foot")
  const out = Array.from({ length: 120 }, () => span(true, 1 / 60))
  assert.ok(out[0]! > 300 && out[0]! < 310, `no jump on getting in: ${out[0]} m`)
  assert.ok(
    out.every((m, k) => k === 0 || m >= out[k - 1]!),
    "it only widens",
  )
  assert.equal(out.at(-1), 400, "settled 2 s after getting in")
  assert.ok(span(false, 1 / 60) < 400, "it eases back on getting out")
  assert.equal(span(false, Infinity), 300, "at once when the player asks for less motion")
  const inCar = makeMinimap(document)
  inCar.draw(5e6, 5e6, 0, 0, true, 0)
  assert.equal(Math.round(300 / scale), 400, "a game that starts in a car shows its zoom at once")
})

test("no blip stands under the weather and the time in the minimap's top corners", () => {
  const discs: Array<readonly [number, number]> = []
  const arc = (x: number, y: number, r: number) => {
    if (r === 6) discs.push([x, y]) // a blip's disc; its glyph's arcs are under 1
  }
  const ctx = new Proxy({}, { get: (_, key) => (key === "arc" ? arc : () => {}), set: () => true })
  const document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  } as unknown as Document
  const minimap = makeMinimap(document)
  // Round the station in steps of 20 m, so its blips and the village's pass under both corners.
  for (let dx = -300; dx <= 300; dx += 20)
    for (let dy = -300; dy <= 300; dy += 20)
      minimap.draw(STATION.x + dx, STATION.y + dy, 0, 0, false, 0)
  const corners = discs.filter(
    ([x, y]) => (x < 62 + 6 - 120 || x > 120 - 56 - 6) && y < 26 + 6 - 67.5,
  )
  assert.ok(discs.length > 1000, `${discs.length} blips drawn`)
  assert.deepEqual(corners, [])
})
