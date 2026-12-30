// Top-down debug render of src/sim/map/monzone.bin and its tiles -> .research/map-preview.png.
// Usage: node src/tools/preview-map.ts [pxPerM=1] [minX,minY,maxX,maxY] [out.png] [--region <key>]
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { PALETTE } from "../render/palette.ts"
import { type BuildingFamily, familyOf } from "../sim/map/building-types.ts"
import type { AreaKind, RoadClass } from "../sim/map/index.ts"
import { crownOf } from "../sim/map/kinds.ts"
import { fillRank } from "../sim/map/raster.ts"
import { useDiskMap } from "../sim/map/source.ts"
import { WALL, wallsSaying } from "../sim/map/wall-list.ts"
import { fillPolygon, segDist2 } from "./geometry.ts"
import { builtMapUrl, readWholeMap } from "./map-file.ts"
import { encodePngRgb } from "./png.ts"
import { REGION } from "./region.ts"

useDiskMap(builtMapUrl(REGION))
const { graph, heightAt, isAreaKind, isWaterArea, isWood, MAP, ROAD_CLASSES } =
  await import("../sim/map/index.ts")
// The trees, walls and vectors live in the tiles: read them all, joined in the whole map's order,
// which the alpha blending below follows.
const { trees, walls, roads, buildings, water, areas, barriers } = readWholeMap(builtMapUrl(REGION))

type RGB = readonly [number, number, number]
/** An sRGB hex colour's channels. */
const rgbOf = (hex: number): RGB => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
const scale = Number(process.argv[2] ?? 1)
const [minX, minY, maxX, maxY] =
  (process.argv[3] ?? "").split(",").length === 4
    ? (process.argv[3]!.split(",").map(Number) as [number, number, number, number])
    : [MAP.bounds.minX, MAP.bounds.minY, MAP.bounds.maxX, MAP.bounds.maxY]
const out = process.argv[4] ?? join(import.meta.dirname, "../../.research/map-preview.png")
const W = Math.round((maxX - minX) * scale),
  H = Math.round((maxY - minY) * scale)
const img = new Uint8Array(W * H * 3) // row 0 = south; flipped on encode

const blend = (k: number, c: RGB, a: number) => {
  for (let ch = 0; ch < 3; ch++)
    img[k * 3 + ch] = Math.round(img[k * 3 + ch]! * (1 - a) + c[ch]! * a)
}
const px = (x: number) => (x - minX) * scale,
  py = (y: number) => (y - minY) * scale
const dot = (x: number, y: number, r: number, c: RGB, a = 1) => line(x, y, x, y, r, c, a)
/** Thick segment of half-width `r` metres (at least half a pixel). */
function line(ax: number, ay: number, bx: number, by: number, r: number, c: RGB, a = 1) {
  const rp = Math.max(0.5, r * scale),
    x0 = px(ax),
    y0 = py(ay),
    x1 = px(bx),
    y1 = py(by)
  for (
    let j = Math.max(0, Math.floor(Math.min(y0, y1) - rp));
    j <= Math.min(H - 1, Math.ceil(Math.max(y0, y1) + rp));
    j++
  )
    for (
      let i = Math.max(0, Math.floor(Math.min(x0, x1) - rp));
      i <= Math.min(W - 1, Math.ceil(Math.max(x0, x1) + rp));
      i++
    )
      if (segDist2(i + 0.5, j + 0.5, x0, y0, x1, y1).d2 <= rp * rp) blend(j * W + i, c, a)
}
const polyline = (pts: ReadonlyArray<number>, r: number, c: RGB, a = 1) => {
  for (let i = 0; i + 3 < pts.length; i += 2)
    line(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!, r, c, a)
}
const fill = (rings: ReadonlyArray<ReadonlyArray<number>>, c: RGB, a: number) =>
  fillPolygon(rings, minX, minY, 1 / scale, { c0: 0, r0: 0, cols: W, rows: H }, (k) =>
    blend(k, c, a),
  )

// Terrain: elevation ramp x hillshade (light from the north-west).
for (let j = 0; j < H; j++)
  for (let i = 0; i < W; i++) {
    const x = minX + (i + 0.5) / scale,
      y = minY + (j + 0.5) / scale,
      z = heightAt(x, y)
    const dx = (heightAt(x + 2, y) - heightAt(x - 2, y)) / 4,
      dy = (heightAt(x, y + 2) - heightAt(x, y - 2)) / 4
    const shade = Math.max(
      0.35,
      Math.min(1.25, 0.85 + ((dx * 0.7 - dy * 0.7) * -0.9) / Math.hypot(1, Math.hypot(dx, dy))),
    )
    const t = Math.min(1, Math.max(0, (z - 205) / 450))
    const base: RGB = [150 + 70 * t, 170 + 30 * t, 120 + 60 * t]
    for (let ch = 0; ch < 3; ch++)
      img[(j * W + i) * 3 + ch] = Math.min(255, Math.round(base[ch]! * shade))
  }
const AREA = {
  forest: [40, 110, 50],
  conifer: [20, 70, 45],
  mixed: [30, 90, 48],
  cemetery: [150, 150, 170],
  pitch: [90, 200, 90],
  park: [120, 190, 100],
  parking: [170, 170, 170],
  vineyard: [170, 140, 200],
  farmland: [220, 210, 140],
  farmyard: [210, 180, 140],
  industrial: [200, 160, 200],
  residential: [230, 200, 190],
  platform: [120, 120, 120],
  school: [240, 220, 120],
  ruins: [160, 120, 90],
  grassland: [170, 210, 120],
  piste: [190, 225, 140],
  paved: [140, 140, 135],
  quarry: [250, 250, 245],
  rock: [215, 210, 195],
  sparse: [200, 200, 150],
  scree: [190, 180, 160],
  scrub: [110, 150, 80],
  pebble: [225, 220, 205],
  river: [60, 120, 220],
  lake: [60, 120, 220],
  olive: [97, 106, 64],
  sea: rgbOf(PALETTE.seaShallow), // shaded by its depth below (`seaAt`)
  sand: rgbOf(PALETTE.sand),
} as const satisfies Record<AreaKind, RGB>
/** The sea's colour over ground `z` m a.s.l., as the game's water shader has it: its shallows to the deep sea's over 0–6 m of depth. */
const seaAt = (z: number): RGB => {
  const t = Math.min(1, Math.max(0, -z / 6)),
    s = t * t * (3 - 2 * t),
    deep = rgbOf(PALETTE.seaDeep)
  const mix = (ch: 0 | 1 | 2) => Math.round(AREA.sea[ch] + (deep[ch] - AREA.sea[ch]) * s)
  return [mix(0), mix(1), mix(2)]
}
// Each pixel takes the last area to fill it in the land cover's order (`fillRank`), blended
// once: a wood's pieces overlap 4 m past their squares, and two blends would draw their seams.
const top = new Int32Array(W * H).fill(-1)
const fillOrder = areas
  .map((_, k) => k)
  .sort((a, b) => fillRank(areas[a]!.kind) - fillRank(areas[b]!.kind))
for (const k of fillOrder)
  fillPolygon(areas[k]!.rings, minX, minY, 1 / scale, { c0: 0, r0: 0, cols: W, rows: H }, (p) => {
    top[p] = k
  })
for (let p = 0; p < top.length; p++) {
  const kind = areas[top[p]!]?.kind
  if (kind !== undefined)
    blend(
      p,
      kind === "sea"
        ? seaAt(heightAt(minX + ((p % W) + 0.5) / scale, minY + (Math.floor(p / W) + 0.5) / scale))
        : isAreaKind(kind)
          ? AREA[kind]
          : [255, 0, 255],
      isWood(kind) ? 0.25 : isWaterArea(kind) ? 0.8 : 0.45,
    )
}
for (let i = 0; i + 2 < trees.length; i += 3)
  dot(trees[i]!, trees[i + 1]!, crownOf(trees[i + 2]!), [20, 70, 30], 0.8)
for (const w of water) polyline(w.pts, w.w / 2, [60, 120, 220])
const ROAD = {
  motorway: [230, 120, 60],
  trunk: [240, 150, 70],
  primary: [250, 190, 110],
  secondary: [250, 215, 130],
  tertiary: [250, 240, 150],
  unclassified: [255, 255, 255],
  residential: [235, 235, 235],
  service: [210, 210, 210],
  track: [170, 130, 80],
  path: [200, 90, 60],
  steps: [200, 60, 60],
} as const satisfies Record<RoadClass, RGB>
// Narrowest class first, so the main roads lie on top.
const order = [...ROAD_CLASSES].reverse()
for (const cls of order)
  for (const r of roads) {
    if (r.cls !== cls) continue
    if (r.bridge === true) polyline(r.pts, r.w / 2 + 1, [40, 40, 40])
    polyline(
      r.pts,
      r.w / 2,
      r.tunnel === true ? [130, 130, 130] : ROAD[cls],
      r.tunnel === true ? 0.6 : 1,
    )
  }
// Running track dark, loops and sidings purple, bridges with a pale deck.
for (const r of MAP.rail) {
  if (r.bridge === true) polyline(r.pts, 2, [215, 215, 205])
  polyline(
    r.pts,
    1.2,
    r.tunnel === true ? [110, 110, 110] : r.kind === undefined ? [50, 40, 40] : [130, 50, 150],
    r.tunnel === true ? 0.5 : 1,
  )
}
// Platforms pale, rail-level walkways sandy, level-crossing nodes white.
for (const p of MAP.railway.platforms)
  fill(areas[p.area]!.rings, p.walkway === true ? [200, 180, 120] : [230, 230, 220], 0.9)
for (const c of MAP.railway.crossings)
  for (const n of c.nodes) dot(graph.nodeX(n), graph.nodeY(n), 1, [255, 255, 255])
const FAMILY = {
  historic: [176, 120, 72],
  modern: [240, 200, 150],
  public: [80, 120, 200],
  worship: [250, 250, 240],
  commerce: [220, 90, 150],
  rural: [130, 150, 60],
  industry: [150, 160, 180],
  minor: [190, 180, 170],
  other: [120, 100, 80],
} as const satisfies Record<BuildingFamily, RGB>
for (const b of buildings) {
  fill([b.outer, ...(b.holes ?? [])], FAMILY[familyOf(b.type)], 1)
  for (const ring of [b.outer, ...(b.holes ?? [])])
    polyline([...ring, ring[0]!, ring[1]!], 0.25, [60, 40, 30])
}
const BARRIER: Readonly<Record<string, RGB>> = {
  cliff: [90, 60, 60],
  city_wall: [150, 40, 160],
  wall: [130, 80, 40],
  fence: [40, 90, 190],
  hedge: [30, 120, 50],
}
for (const b of barriers) polyline(b.pts, 0.6, BARRIER[b.kind] ?? [100, 100, 100])
// the lifts: a magenta line, a dot at each pylon
for (const l of MAP.lifts ?? []) {
  polyline(l.pts, 0.8, [200, 40, 200])
  for (let k = 0; k < l.pts.length; k += 2) dot(l.pts[k]!, l.pts[k + 1]!, 3, [120, 0, 120])
}
const segs = (mask: number, c: RGB) => {
  const { flat, flags } = walls
  for (const w of wallsSaying(flags, mask))
    line(flat[4 * w]!, flat[4 * w + 1]!, flat[4 * w + 2]!, flat[4 * w + 3]!, 0.15, c)
}
segs(WALL.drive, [255, 150, 0])
segs(WALL.walk, [220, 0, 0])
for (const e of graph.trafficEdges) {
  const a = graph.edgeA(e),
    b = graph.edgeB(e)
  line(graph.nodeX(a), graph.nodeY(a), graph.nodeX(b), graph.nodeY(b), 0.3, [200, 0, 200])
}
for (const p of MAP.spawns.parked) {
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle)
  line(p.x - c * 1.85, p.y - s * 1.85, p.x + c * 1.85, p.y + s * 1.85, 0.85, [255, 220, 0])
}
const pl = MAP.spawns.player
dot(pl.x, pl.y, 2.5, [0, 230, 255])
line(pl.x, pl.y, pl.x + Math.cos(pl.angle) * 8, pl.y + Math.sin(pl.angle) * 8, 0.6, [0, 230, 255])

const flipped = new Uint8Array(img.length)
for (let j = 0; j < H; j++)
  flipped.set(img.subarray(j * W * 3, (j + 1) * W * 3), (H - 1 - j) * W * 3)
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, encodePngRgb(W, H, flipped))
console.log(`${out} ${W}x${H}`)
