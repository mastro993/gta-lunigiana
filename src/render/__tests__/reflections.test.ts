import assert from "node:assert/strict"
import { test } from "node:test"

import { Vector3 } from "three"

import { DECK_SLAB } from "../../sim/map/kinds.ts"
import { DEPTH_GLSL } from "../depth-effects.ts"
import { waterMaterial } from "../geometry.ts"
import { viewAxes, ZOOMS } from "../pipeline.ts"
import { REFLECTIONS_GLSL } from "../reflections.ts"
import { WATER_FRAGMENT } from "../sky/water-shader.ts"

/** A number the reflections' GLSL holds, by the pattern around it. */
const read = (pattern: RegExp): number => {
  const found = pattern.exec(REFLECTIONS_GLSL)?.[1]
  assert.ok(found !== undefined, `${pattern} in REFLECTIONS_GLSL`)
  return Number(found)
}
const REACH = read(/i <= (\d+); i\+\+/),
  THICKNESS = read(/gap < ([\d.]+)\)/),
  FADE = read(/edge \/ ([\d.]+), 0\.0, 1\.0/)

const MIRROR = Number(/float waterMirror = ([\d.]+);/.exec(WATER_FRAGMENT)?.[1])
assert.ok(MIRROR > 0 && MIRROR < 1, "the water's mirror share")

const { right, up, back } = viewAxes(0)
/** How much nearer the camera the water draws than it lies, in depth slopes (its polygon offset). */
const OFFSET = -waterMaterial.polygonOffsetFactor
/** The ground's way away from the camera, three space. */
const away = new Vector3(-back.x, 0, -back.z).normalize()

/** A face of a scene drawn the same all along the camera's right: a span of `along` (m away from the focus) at height `height`, or of height at `along`. */
type Face =
  | { readonly name: string; readonly level: number; readonly from: number; readonly to: number }
  | { readonly name: string; readonly at: number; readonly from: number; readonly to: number }

/** Where a ray from `o` along `v` (three space) first meets one of `faces`: its distance along the ray, the face and the point (m away, m up). */
const cast = (faces: ReadonlyArray<Face>, o: Vector3, v: Vector3) => {
  const oa = o.dot(away),
    va = v.dot(away)
  let best: { s: number; face: string; along: number; height: number } | undefined
  for (const face of faces) {
    const s = "level" in face ? (face.level - o.y) / v.y : (face.at - oa) / va
    if (!(s > 1e-6) || (best !== undefined && s >= best.s)) continue
    const along = oa + s * va,
      height = o.y + s * v.y
    const on = "level" in face ? along : height
    if (on >= face.from && on <= face.to) best = { s, face: face.name, along, height }
  }
  return best
}

/**
 * A frame of `faces` seen by the orthographic camera, `size` texels square at `texel` m a texel (8
 * texels a metre on foot, 5 at the widest zoom): each texel's depth (m from the camera's plane, the
 * clear colour's far off, level water's pulled toward the camera by its polygon offset), what it
 * shows and its mirror share.
 */
const frame = (faces: ReadonlyArray<Face>, size: number, mirror: number, texel = 1 / 8) => {
  const toPlane = 400
  /** Level water's depth slope: m deeper a texel up the screen. */
  const waterSlope = Math.abs((up.y * texel) / back.y)
  const column = Array.from({ length: size }, (_, y) => {
    const o = up
      .clone()
      .multiplyScalar((y + 0.5 - size / 2) * texel)
      .addScaledVector(back, toPlane)
    const hit = cast(faces, o, back.clone().negate())
    return hit === undefined
      ? { depth: 3000, shows: undefined, alpha: 1 }
      : hit.face === "water"
        ? { depth: hit.s - OFFSET * waterSlope, shows: hit, alpha: 1 - mirror }
        : { depth: hit.s, shows: hit, alpha: 1 }
  })
  return { size, texel, toPlane, column }
}
type Frame = ReturnType<typeof frame>

/** `waterReflection` on the CPU, as the GLSL has it, over `f` (the same all along the camera's right, `f.size` texels wide): what the texel at row `y` and column `x` shows after its mirror, or the row it mirrors with its weight. */
const mirrored = (f: Frame, y: number, on = true, x = f.size / 2) => {
  assert.ok(REFLECTIONS_GLSL.includes("if (!uWaterReflections || share <= 0.0) return c.rgb;"))
  assert.ok(REFLECTIONS_GLSL.includes("vec3 r = reflect(-uBack, normalOf(s));"))
  assert.ok(REFLECTIONS_GLSL.includes("float surface = d + max(abs(s.x), abs(s.y));"))
  assert.ok(REFLECTIONS_GLSL.includes("float deeper = -dot(r, uBack) * uTexel / along;"))
  assert.ok(
    REFLECTIONS_GLSL.includes("float gap = surface + deeper * float(i) - depthOf(floor(q));") &&
      REFLECTIONS_GLSL.includes("if (gap >= 0.0 && gap < "),
  )
  const depthOf = (ty: number) => f.column[ty]?.depth ?? 3000
  const share = Math.min(1, Math.max(0, 1 - f.column[y]!.alpha))
  if (!on || share <= 0) return undefined
  assert.ok(
    DEPTH_GLSL.includes("abs(2.0 * b1 - b2 - d) < abs(2.0 * f1 - f2 - d) ? d - b1 : f1 - d"),
  )
  const d = depthOf(y),
    b1 = depthOf(y - 1),
    b2 = depthOf(y - 2),
    f1 = depthOf(y + 1),
    f2 = depthOf(y + 2)
  const sy = Math.abs(2 * b1 - b2 - d) < Math.abs(2 * f1 - f2 - d) ? d - b1 : f1 - d
  const surface = d + Math.abs(sy)
  const n = up.clone().multiplyScalar(sy).addScaledVector(back, f.texel).normalize()
  const r = back.clone().negate().reflect(n)
  const sx = r.dot(right),
    sy2 = r.dot(up)
  if (sy2 <= 0) return undefined
  const along = Math.max(Math.abs(sx), sy2)
  const deeper = (-r.dot(back) * f.texel) / along
  assert.ok(REFLECTIONS_GLSL.includes("vec2 q = t + 0.5 + stride;\n    for (int i = 2; i <= "))
  assert.ok(
    REFLECTIONS_GLSL.includes("if (q.x < 0.0 || q.x >= uRtSize.x || q.y >= uRtSize.y) break;"),
  )
  assert.ok(
    REFLECTIONS_GLSL.includes("float side = stride.x < 0.0 ? q.x : uRtSize.x - q.x;") &&
      REFLECTIONS_GLSL.includes(
        "float edge = min((uRtSize.y - q.y) / stride.y, side / max(abs(stride.x), 1e-4));",
      ),
  )
  const stride = { x: sx / along, y: sy2 / along }
  let qx = x + 0.5 + stride.x,
    qy = y + 0.5 + stride.y
  for (let i = 2; i <= REACH; i++) {
    qx += stride.x
    qy += stride.y
    if (qx < 0 || qx >= f.size || qy >= f.size) return undefined
    const gap = surface + deeper * i - depthOf(Math.floor(qy))
    if (gap >= 0 && gap < THICKNESS) {
      const side = stride.x < 0 ? qx : f.size - qx
      const edge = Math.min((f.size - qy) / stride.y, side / Math.max(Math.abs(stride.x), 1e-4))
      return { texel: Math.floor(qy), weight: share * Math.min(1, Math.max(0, edge / FADE)) }
    }
  }
  return undefined
}

/** Where the level water at row `y` truly mirrors: what its reflected ray meets first. */
const truth = (faces: ReadonlyArray<Face>, f: Frame, y: number) => {
  const shown = f.column[y]!.shows!
  const point = away
    .clone()
    .multiplyScalar(shown.along)
    .add(new Vector3(0, shown.height, 0))
  return cast(
    faces,
    point,
    back
      .clone()
      .negate()
      .reflect(new Vector3(0, 1, 0)),
  )
}

/** Level water up to a house's wall 10 m away and 6 m tall, its flat roof 8 m deep, then ground. */
const house: ReadonlyArray<Face> = [
  { name: "water", level: 0, from: -200, to: 10 },
  { name: "wall", at: 10, from: 0, to: 6 },
  { name: "roof", level: 6, from: 10, to: 18 },
  { name: "ground", level: 0, from: 18, to: 200 },
]

test("level water mirrors what its reflected ray meets first, wherever the frame shows that point: the house's wall at the height the ray climbs to, the sky (nothing) where the ray clears the roof", () => {
  const f = frame(house, 400, 1)
  let walls = 0,
    misses = 0
  for (let y = 0; y < f.size; y++) {
    const water = f.column[y]!.shows
    if (water?.face !== "water") continue
    const want = truth(house, f, y),
      got = mirrored(f, y)
    if (want === undefined) {
      assert.equal(got, undefined, `row ${y}: the ray clears the house`)
      misses++
      continue
    }
    assert.ok(got !== undefined, `row ${y} mirrors ${want.face}`)
    const shown = f.column[got.texel]!.shows!
    assert.equal(shown.face, want.face, `row ${y}`)
    assert.ok(
      Math.abs(shown.height - want.height) < 2 * f.texel,
      `row ${y}: ${shown.height} for ${want.height}`,
    )
    if (want.face === "wall") walls++
  }
  const metresOfWater = 6 / Math.tan(Math.PI / 6),
    rowsAMetre = Math.sin(Math.PI / 6) / f.texel
  assert.ok(
    walls >= Math.floor(metresOfWater * rowsAMetre) - 1 && misses > 10,
    `${walls} rows mirror the wall, ${misses} clear the roof`,
  )
})

test("a bridge's deck, a slab as deep as the map's, mirrors in the water under it where the reflected ray meets its underside, at every zoom, and water whose ray passes well under it mirrors the wall beyond", () => {
  const deck: ReadonlyArray<Face> = [
    { name: "deck", level: 4, from: 2, to: 5 },
    { name: "deck", level: 4 - DECK_SLAB.depth, from: 2, to: 5 },
    { name: "deck", at: 2, from: 4 - DECK_SLAB.depth, to: 4 },
    { name: "deck", at: 5, from: 4 - DECK_SLAB.depth, to: 4 },
  ]
  const faces = [...house, ...deck]
  for (const zoom of ZOOMS) {
    const f = frame(faces, 400, 1, 1 / zoom)
    let decks = 0,
      beyond = 0
    for (let y = 0; y < f.size; y++) {
      if (f.column[y]!.shows?.face !== "water") continue
      const want = truth(faces, f, y),
        got = mirrored(f, y)
      const shown = got === undefined ? undefined : f.column[got.texel]!.shows
      if (want?.face === "deck") {
        assert.equal(shown?.face, "deck", `${zoom} texels a metre, row ${y}`)
        decks++
      }
      if (want?.face === "wall" && shown?.face === "wall") beyond++
    }
    assert.ok(
      decks > 5 && beyond > 5,
      `${zoom} texels a metre: ${decks} rows mirror the deck, ${beyond} the wall past it`,
    )
  }
})

test("the water mirrors by the share its shader writes, fading over the texels next to the target's top; dry ground, or the switch off, mirrors nothing", () => {
  const f = frame(house, 400, MIRROR)
  const shares = new Set<number>()
  for (let y = 0; y < f.size; y++) {
    const got = mirrored(f, y)
    if (f.column[y]!.shows?.face !== "water") {
      assert.equal(got, undefined, `row ${y} is no water`)
      continue
    }
    assert.equal(mirrored(f, y, false), undefined, "off")
    if (got !== undefined) shares.add(Number(got.weight.toFixed(6)))
  }
  assert.deepEqual([...shares], [MIRROR])
  const near = frame(house, 140, MIRROR)
  const weights = Array.from({ length: near.size }, (_, y) => mirrored(near, y)?.weight).filter(
    (w): w is number => w !== undefined,
  )
  assert.ok(
    Math.min(...weights) < MIRROR && Math.max(...weights) <= MIRROR && Math.min(...weights) > 0,
  )
})

test("level water at the target's sides mirrors as it does mid-frame: its ray climbs its own column, so what it meets leaves by a side with the water and only the top fades it", () => {
  const f = frame(house, 400, MIRROR)
  let rows = 0
  for (let y = 0; y < f.size; y++) {
    const middle = mirrored(f, y)
    if (middle === undefined) continue
    for (const x of [0, f.size - 1])
      assert.deepEqual(mirrored(f, y, true, x), middle, `row ${y}, column ${x}`)
    rows++
  }
  assert.ok(rows > 10, `${rows} rows mirror`)
})
