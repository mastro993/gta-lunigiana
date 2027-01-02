import assert from "node:assert/strict"
import { test } from "node:test"

import { type Material, Vector2, Vector3 } from "three"

import { DECK_SLAB } from "../../sim/map/kinds.ts"
import { DEPTH_GLSL } from "../depth-effects.ts"
import { waterMaterial } from "../geometry.ts"
import { COVER_ALPHA, FAR, VIEW_HEIGHTS, viewAxes } from "../pipeline.ts"
import {
  BLOCKS_FRAGMENT,
  blocksSize,
  makeReflections,
  mirrorReach,
  PAVED_MARK,
  REFLECTIONS_GLSL,
} from "../reflections.ts"
import { BASE_ALPHA } from "../see-through.ts"
import { Precipitation } from "../sky/precipitation.ts"
import { WATER_FRAGMENT } from "../sky/water-shader.ts"
import { Smoke } from "../smoke.ts"
import { SPLASHES_GLSL } from "../splashes.ts"

/** A number the reflections' GLSL holds, by the pattern around it. */
const read = (pattern: RegExp): number => {
  const found = pattern.exec(REFLECTIONS_GLSL)?.[1]
  assert.ok(found !== undefined, `${pattern} in REFLECTIONS_GLSL`)
  return Number(found)
}
const f32 = Math.fround
const UNDER = read(/return a < 1\.0 \? min\(1\.0 - a, 1\.0\) : a < ([\d.]+) \?/),
  SCALE = read(/\? \(a - 1\.0\) \/ ([\d.]+) : 0\.0;/)
/** The share of scene alpha `a` a texel mirrors, by the numbers the GLSL's `mirrorShare` holds. */
const mirrorShare = (a: number) => (a < 1 ? Math.min(1 - a, 1) : a < UNDER ? (a - 1) / SCALE : 0)
const THICKNESS = read(/gap < ([\d.]+)\)/)
/** The march's uniforms in a picture `tuned` times as many texels tall as the tuned one's (`PixelView.tuned`). */
const marchOf = (tuned: number) => {
  const on = makeReflections()
  mirrorReach(on, tuned)
  return on
}
/** The march's reach and fade in a picture 540 texels tall, and the reach in the tallest the game draws, 675. */
const REACH = marchOf(2).uReflectReach.value,
  FADE = marchOf(2).uReflectFade.value,
  MOST_REACH = marchOf(2.5).uReflectReach.value
for (const uniform of ["i <= uReflectReach && q.y < uRtSize.y;", "edge / uReflectFade, 0.0, 1.0"])
  assert.ok(REFLECTIONS_GLSL.includes(uniform), uniform)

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
  const depths = { width: size, height: size, at: (_: number, y: number) => column[y]!.depth }
  return { size, texel, toPlane, column, depths, blocks: blocksOf(depths) }
}
type Frame = ReturnType<typeof frame>

/** A low and a tall block's rows, their columns, and the metres past their depths and the texels past its columns a ray must clear, as the GLSL has them. */
const LOW = read(/level == 1 && int\(q\.y\) % (\d+) != 0/),
  TALL = read(/level == 2 && int\(q\.y\) % (\d+) != 0/),
  COLUMNS = read(/uRtSize\.x - 1\.0\)\) \/ (\d+);/),
  SLACK = read(/ends\.x - ([\d.]+) \|\|/),
  DRIFT = read(/max\(enter, leave\) \+ ([\d.]+)\)/)

/** A target `width` × `height` texels with a depth (m) for each. */
interface Depths {
  readonly width: number
  readonly height: number
  readonly at: (x: number, y: number) => number
}
/** A ray as `waterReflection` sets it out: its texel, its step on the screen, the water's depth and what a step adds. */
interface Ray {
  readonly x: number
  readonly y: number
  readonly stride: { readonly x: number; readonly y: number }
  readonly surface: number
  readonly deeper: number
}

/** `BLOCKS_FRAGMENT` on the CPU: the nearest and farthest depth a texel of the blocks' target holds, worked out when it is read. */
const blocksOf = (f: Depths) => {
  const { x: across, y: up } = blocksSize(new Vector2(f.width, f.height)),
    lows = Math.ceil(f.height / LOW)
  return (column: number, row: number) => {
    if (column < 0 || column >= across || row < 0 || row >= up)
      assert.fail(`block ${column}, ${row} is off the ${across} × ${up} target`)
    const rows = row >= lows ? TALL : LOW,
      x0 = column * COLUMNS,
      y0 = (row >= lows ? row - lows : row) * rows
    let near = Infinity,
      far = 0
    for (let y = y0; y < Math.min(y0 + rows, f.height); y++)
      for (let x = x0; x < Math.min(x0 + COLUMNS, f.width); x++) {
        near = Math.min(near, f.at(x, y))
        far = Math.max(far, f.at(x, y))
      }
    return { near, far }
  }
}

test("the blocks the pass writes are the ones these tests work out", () => {
  for (const line of [
    `int lows = (int(uRtSize.y) + ${LOW - 1}) / ${LOW};`,
    "bool tall = at.y >= lows;\n    if (tall) at.y -= lows;",
    `ivec2 block = ivec2(${COLUMNS}, tall ? ${TALL} : ${LOW});`,
    "ivec2 first = at * block, end = min(first + block, ivec2(uRtSize));",
    "ends = vec2(min(ends.x, d), max(ends.y, d));",
    "gl_FragColor = vec4(ends, 0.0, 1.0);",
  ])
    assert.ok(BLOCKS_FRAGMENT.includes(line), line)
})

/** The march the blocks stand in for, a texel a step: where on the screen the ray meets something, and the depths it read. Each sum goes through `round`. */
const marchTexels = (f: Depths, ray: Ray, round: (v: number) => number = f32) => {
  const { stride, surface, deeper } = ray
  let x = round(ray.x + 0.5 + stride.x),
    y = round(ray.y + 0.5 + stride.y),
    reads = 0
  for (let i = 2; i <= REACH; i++) {
    x = round(x + stride.x)
    y = round(y + stride.y)
    if (x < 0 || x >= f.width || y >= f.height) break
    reads++
    const gap = round(round(surface + round(deeper * i)) - f.at(Math.floor(x), Math.floor(y)))
    if (gap >= 0 && gap < THICKNESS) return { met: { x, y }, reads }
  }
  return { met: undefined, reads }
}

/**
 * `waterReflection`'s march on the CPU: where on the screen the ray meets something, and the depths
 * and blocks it read. Each sum goes through `round`, a 32-bit float's rounding as the GPU's unless
 * given.
 */
const march = (
  f: Depths,
  ray: Ray,
  blocks: ReturnType<typeof blocksOf>,
  round: (v: number) => number = f32,
) => {
  const { stride, surface, deeper } = ray
  const depthOfRay = (i: number) => round(surface + round(deeper * i))
  const column = (x: number) => Math.floor(Math.min(Math.max(x, 0), f.width - 1) / COLUMNS)
  let x = round(ray.x + 0.5 + stride.x),
    y = round(round(ray.y + 0.5 + stride.y) + stride.y),
    reads = 0,
    owed = 1,
    most = stride.y >= Math.abs(stride.x) ? 2 : 0,
    level = most
  for (let i = 2; i <= REACH && y < f.height;) {
    if (level === 2 && Math.floor(y) % TALL !== 0) level = 1
    if (level === 1 && Math.floor(y) % LOW !== 0) level = 0
    if (level > 0) {
      const rows = level === 2 ? TALL : LOW
      const enter = round(x + round(owed * stride.x)),
        leave = round(enter + round((rows - 1) * stride.x))
      const first = column(Math.min(enter, leave) - DRIFT),
        last = column(Math.max(enter, leave) + DRIFT)
      if (last - first <= 1) {
        const row = Math.floor(y / rows) + (level === 2 ? Math.ceil(f.height / LOW) : 0)
        let { near, far } = blocks(first, row)
        reads++
        if (last !== first) {
          const other = blocks(last, row)
          reads++
          near = Math.min(near, other.near)
          far = Math.max(far, other.far)
        }
        if (near <= 0) most = 0
        const enters = depthOfRay(i),
          leaves = depthOfRay(i + rows - 1)
        if (
          most > 0 &&
          (Math.max(enters, leaves) < near - SLACK ||
            Math.min(enters, leaves) > far + THICKNESS + SLACK)
        ) {
          y = round(y + round(rows * stride.y))
          owed += rows
          i += rows
          level = most
          continue
        }
      }
      level--
      continue
    }
    for (; owed > 0; owed--) x = round(x + stride.x)
    if (x < 0 || x >= f.width) break
    reads++
    const gap = round(depthOfRay(i) - f.at(Math.floor(x), Math.floor(y)))
    if (gap >= 0 && gap < THICKNESS) return { met: { x, y }, reads }
    y = round(y + stride.y)
    owed++
    i++
    level = most
  }
  return { met: undefined, reads }
}

test("the march in the shader is the one these tests run", () => {
  const lows = `(int(uRtSize.y) + ${LOW - 1}) / ${LOW}`
  for (const line of [
    "float plus(float a, float b) { return uintBitsToFloat(floatBitsToUint(a + b) ^ (uint(uRtSize.x) >> 16)); }",
    "vec2 q = t + 0.5 + stride;\n    q.y += stride.y;",
    "int owed = 1, most = screen.y >= abs(screen.x) ? 2 : 0, level = most;\n    for (int i = 2; i <= ",
    `if (level == 2 && int(q.y) % ${TALL} != 0) level = 1;\n      if (level == 1 && int(q.y) % ${LOW} != 0) level = 0;\n      if (level > 0) {`,
    `int rows = level == 2 ? ${TALL} : ${LOW};`,
    "float enter = q.x + float(owed) * stride.x, leave = enter + float(rows - 1) * stride.x;",
    `vec2 span = vec2(min(enter, leave) - ${DRIFT.toFixed(4)}, max(enter, leave) + ${DRIFT.toFixed(4)});`,
    `ivec2 across = ivec2(clamp(span, 0.0, uRtSize.x - 1.0)) / ${COLUMNS};`,
    "if (across.y - across.x <= 1) {",
    `int row = int(q.y) / rows + (level == 2 ? ${lows} : 0);`,
    "vec2 ends = texelFetch(tBlocks, ivec2(across.x, row), 0).rg;",
    "if (across.y != across.x) {",
    "vec2 other = texelFetch(tBlocks, ivec2(across.y, row), 0).rg;",
    "ends = vec2(min(ends.x, other.x), max(ends.y, other.y));",
    "if (ends.x <= 0.0) most = 0;",
    "float enters = surface + deeper * float(i), leaves = surface + deeper * float(i + rows - 1);",
    `if (most > 0 && (max(enters, leaves) < ends.x - ${SLACK.toFixed(4)} || min(enters, leaves) > ends.y + ${(THICKNESS + SLACK).toFixed(4)})) {`,
    "q.y += float(rows) * stride.y;\n            owed += rows;\n            i += rows;\n            level = most;\n            continue;",
    "level--;\n        continue;",
    "for (; owed > 0; owed--) q.x = plus(q.x, stride.x);\n      if (q.x < 0.0 || q.x >= uRtSize.x) break;",
    "float gap = surface + deeper * float(i) - depthOf(floor(q));",
    "if (gap >= 0.0 && gap < ",
    "q.y += stride.y;\n      owed++;\n      i++;\n      level = most;",
  ])
    assert.ok(REFLECTIONS_GLSL.includes(line), line)
})

/** Numbers in [0, 1) off `seed` (mulberry32), the same each run. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

test("stepping over blocks never passes a texel the one-texel march meets: over frames of water, banks, thin branches and things nearer the camera, every ray, straight or drifting, meets the same texel at the same point", () => {
  const roll = dice(263)
  const width = 451,
    height = 266
  let met = 0,
    drifted = 0,
    steps = 0,
    skipped = 0
  for (let n = 0; n < 12; n++) {
    // Ground falling away up the screen from 400 m, 1.7 times a texel's metres a row as level ground does, with boxes on
    // it: nearer than it by 1 to 40 m, from one texel wide to a wall.
    const depth = new Float32Array(width * height)
    for (let y = 0; y < height; y++) depth.fill(400 + 0.2165 * y, y * width, (y + 1) * width)
    for (let k = 0; k < 40; k++) {
      const wide = 1 + Math.floor(roll() ** 3 * 60),
        tall = 1 + Math.floor(roll() ** 2 * 60),
        x0 = Math.floor(roll() * width),
        y0 = Math.floor(roll() * height),
        nearer = 1 + roll() ** 2 * 40
      for (let y = y0; y < Math.min(y0 + tall, height); y++)
        for (let x = x0; x < Math.min(x0 + wide, width); x++)
          depth[y * width + x] = 400 + 0.2165 * y0 - nearer * roll()
    }
    const f = { width, height, at: (x: number, y: number) => depth[y * width + x]! },
      blocks = blocksOf(f)
    for (let k = 0; k < 4000; k++) {
      // Level water's ray drifts by its depths' rounding alone; a sloping river's by up to a texel a step.
      const drift = (roll() - 0.5) * [0, 0.006, 0.1, 2][k % 4]!
      const ray = {
        x: Math.floor(roll() * width),
        y: Math.floor(roll() * height * 0.8),
        stride: { x: f32(drift), y: 1 },
        surface: 0,
        deeper: f32(0.0722 * (1 + (roll() - 0.5) * (k % 4))),
      }
      const from = { ...ray, surface: f32(f.at(ray.x, ray.y) + 0.2165) }
      const slow = marchTexels(f, from),
        fast = march(f, from, blocks)
      assert.deepEqual(fast.met, slow.met, `frame ${n}, ${JSON.stringify(from)}`)
      if (slow.met !== undefined) {
        met++
        if (Math.floor(slow.met.x) !== ray.x) drifted++
      }
      steps += slow.reads
      skipped += fast.reads
    }
  }
  assert.ok(
    met > 5000 && drifted > 1000,
    `${met} rays meet something, ${drifted} in another column`,
  )
  assert.ok(skipped < steps / 2, `${skipped} reads for ${steps}`)
})

/** The 32-bit float `n` steps above `v` (below for a negative `n`). */
const ulps = (v: number, n: number): number => {
  FLOAT[0] = v
  BITS[0] = BITS[0]! + (v < 0 ? -n : n)
  return FLOAT[0]
}
const FLOAT = new Float32Array(1),
  BITS = new Int32Array(FLOAT.buffer)

test("on targets of any size, down to one texel, the blocks meet what the one-texel march meets where depths stand right at the ray and right at the thickness behind it, at blocks' and the target's edges", () => {
  const roll = dice(1963)
  const pick = <T>(of: ReadonlyArray<T>): T => of[Math.floor(roll() * of.length)]!
  let met = 0,
    top = 0,
    side = 0,
    skips = 0
  for (const [width, height] of [
    [1, 1],
    [1, 40],
    [2, 8],
    [3, 5],
    [7, 9],
    [16, 16],
    [17, 33],
    [33, 267],
    [320, 7],
    [455, 268],
    [451, 271],
  ] as const) {
    for (let n = 0; n < 1500; n++) {
      const drift = f32((roll() - 0.5) * pick([0, 1e-7, 1e-4, 0.014, 0.25, 2]))
      const ray: Ray = {
        x: pick([0, width - 1, Math.floor(roll() * width)]),
        y: pick([0, Math.floor(roll() * height)]),
        stride: { x: drift, y: 1 },
        surface: f32(pick([2, 60, 400, 1500, 2900]) + roll()),
        deeper: f32(pick([0, 0.0722, -0.0722, 0.4, -0.4, roll() - 0.5])),
      }
      // Every depth far behind the ray but for a few texels on its path, each a hair either side of a hit.
      const path = new Map<number, number>()
      const behind = f32(ray.surface + 200),
        last = Math.min(REACH, height + 1)
      let x = f32(ray.x + 0.5 + drift)
      for (let i = 2; i <= last; i++) {
        x = f32(x + drift)
        if (roll() > 0.05) continue
        const at = f32(ray.surface + f32(ray.deeper * i)),
          depth = f32(at - pick([0, THICKNESS]))
        path.set((ray.y + i) * width + Math.floor(x), ulps(depth, pick([-2, -1, 0, 1, 2])))
      }
      const f = {
        width,
        height,
        at: (cx: number, cy: number) => path.get(cy * width + cx) ?? behind,
      }
      const slow = marchTexels(f, ray),
        fast = march(f, ray, blocksOf(f))
      assert.deepEqual(fast.met, slow.met, `${width}×${height}, ${JSON.stringify(ray)}`)
      if (slow.met !== undefined) {
        met++
        if (slow.met.y > height - 1) top++
        if (slow.met.x < 1 || slow.met.x > width - 1) side++
      }
      if (fast.reads < slow.reads) skips++
    }
  }
  assert.ok(
    met > 1000 && top > 20 && side > 100 && skips > 1000,
    `${met} met, ${top} in the top row, ${side} in a side column, ${skips} read less`,
  )
})

test("no block is stepped over that holds a hit, though a GPU rounds every sum and product of the march and of the skip 3 floats apart the worst way, at every depth the camera draws", () => {
  const off = 3
  // Each sum the shader makes, as low and as high as that leaves it.
  const [low, high] = [-off, off].map((n) => (v: number) => ulps(f32(v), n)) as [
    (v: number) => number,
    (v: number) => number,
  ]
  const ray = (to: (v: number) => number, surface: number, deeper: number, i: number) =>
    to(surface + to(deeper * i))
  let close = 0
  for (let range = 4; range <= FAR; range += 29)
    for (const deeper of [0, 0.0722, -0.0722, 0.4, -0.4, 1.3])
      for (let row = 0; row < TALL; row += 3)
        for (const edge of [0, THICKNESS])
          for (let n = -80; n <= 80; n += 5) {
            const i = 2 + 7 * (range % 31),
              surface = f32(range),
              at = f32(surface + f32(deeper * (i + row)))
            const depth = ulps(f32(at - edge), n)
            if (depth < 1 || at > FAR) continue
            const hit =
              high(ray(high, surface, deeper, i + row) - low(depth)) >= 0 &&
              low(ray(low, surface, deeper, i + row) - high(depth)) < THICKNESS
            if (!hit) continue
            close++
            const ends = [i, i + TALL - 1],
              nearest = Math.max(...ends.map((k) => ray(low, surface, deeper, k))),
              farthest = Math.min(...ends.map((k) => ray(high, surface, deeper, k)))
            if (
              nearest < high(high(depth) - SLACK) ||
              farthest > low(low(depth) + f32(THICKNESS + SLACK))
            )
              assert.fail(`a texel ${depth} m deep, ${edge} m from the ray at ${at} m`)
          }
  assert.ok(close > 10_000, `${close} depths near a hit`)
})

test("the columns a ray is told to cross in a block hold every one the march's own sums put it in, though a GPU rounds each a float further the same way, on targets to 4,095 texels wide and over the tallest picture's march", () => {
  let farthest = 0
  for (const width of [455, 1024, 2047, 4095])
    for (const drift of [0, 1e-7, 0.007, 0.1, 0.33, 0.9])
      for (const way of [-1, 1]) {
        const step = f32(way * drift),
          start = f32((way > 0 ? 0.3 : 0.7) * width) + 0.5
        for (const off of [-1, 1]) {
          let x = start
          for (let k = 1; k <= MOST_REACH; k++) {
            x = ulps(f32(x + step), off)
            const told = f32(start + f32(k * step))
            farthest = Math.max(farthest, Math.abs(x - told))
          }
        }
      }
  assert.ok(farthest > DRIFT / 4 && farthest < DRIFT, `${farthest} texels apart`)
})

test("a ray over open water reads under a tenth of the depths, and one on a target whose blocks were never written two blocks more than all of them", () => {
  const sea = { width: 455, height: REACH + 8, at: (_: number, y: number) => 400 + 0.2165 * y }
  const ray = { x: 200, y: 3, stride: { x: 0, y: 1 }, surface: 400.9, deeper: 0.0722 }
  const slow = marchTexels(sea, ray).reads
  assert.equal(slow, REACH - 1)
  const { reads } = march(sea, ray, blocksOf(sea))
  assert.ok(reads < slow / 10, `${reads} reads for ${slow}`)
  const unwritten = march(sea, ray, () => ({ near: 0, far: 0 })).reads
  assert.ok(unwritten <= slow + 2, `${unwritten} reads for ${slow}`)
})

/** `waterReflection` on the CPU, as the GLSL has it, over `f` (the same all along the camera's right, `f.size` texels wide): what the texel at row `y` and column `x` shows after its mirror, or the row it mirrors with its weight. */
const mirrored = (f: Frame, y: number, on = true, x = f.size / 2) => {
  assert.ok(REFLECTIONS_GLSL.includes("if (!uWaterReflections || share <= 0.0) return c.rgb;"))
  assert.ok(REFLECTIONS_GLSL.includes("vec3 r = reflect(-uBack, normalOf(s));"))
  assert.ok(REFLECTIONS_GLSL.includes("float surface = d + max(abs(s.x), abs(s.y));"))
  assert.ok(REFLECTIONS_GLSL.includes("float deeper = -dot(r, uBack) * uTexel / along;"))
  const depthOf = (ty: number) => f.column[ty]?.depth ?? 3000
  const share = mirrorShare(f.column[y]!.alpha)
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
  assert.ok(
    REFLECTIONS_GLSL.includes("float side = stride.x < 0.0 ? q.x : uRtSize.x - q.x;") &&
      REFLECTIONS_GLSL.includes(
        "float edge = min((uRtSize.y - q.y) / stride.y, side / max(abs(stride.x), 1e-4));",
      ),
  )
  const stride = { x: sx / along, y: sy2 / along }
  const ray = { x, y, stride, surface, deeper },
    exact = (v: number) => v
  const { met } = marchTexels(f.depths, ray, exact)
  assert.deepEqual(march(f.depths, ray, f.blocks, exact).met, met, `row ${y}, with the blocks`)
  if (met === undefined) return undefined
  const side = stride.x < 0 ? met.x : f.size - met.x
  const edge = Math.min((f.size - met.y) / stride.y, side / Math.max(Math.abs(stride.x), 1e-4))
  return { texel: Math.floor(met.y), weight: share * Math.min(1, Math.max(0, edge / FADE)) }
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
  // The zooms of a picture 540 texels tall, over the ground 400 texels show at half of them.
  for (const zoom of VIEW_HEIGHTS.map((height) => 540 / height)) {
    const f = frame(faces, 800, 1, 1 / zoom)
    let decks = 0,
      beyond = 0
    for (let y = 0; y < f.size; y++) {
      if (f.column[y]!.shows?.face !== "water") continue
      const want = truth(faces, f, y),
        got = mirrored(f, y)
      const shown = got === undefined ? undefined : f.column[got.texel]!.shows
      // A ray that grazes the deck's top edge, within half a texel of it, meets the deck or what lies past it as the
      // texel's centre falls.
      if (want?.face === "deck" && want.height < 4 - f.texel / 2) {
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

test("a wet road's mirror share is told from the water's, and stays so under what blends over it: rain, snow, smoke or a tyre mark only fades either share, and the rain splashes the road alone", () => {
  const { rain, snow } = new Precipitation()
  const overlays = [rain, snow].map((drops) => drops.material.uniforms["uAlpha"]!.value as number)
  overlays.push((new Smoke().mesh.material as Material).opacity, 0.05, 0.3)
  /** three's normal blending of an overlay's alpha over a texel's. */
  const over = (a: number, alpha: number) => a + alpha * (1 - a)
  const splashes = (alpha: number) => alpha >= 1 && alpha < PAVED_MARK.under
  assert.ok(SPLASHES_GLSL.includes(`|| c.a < 1.0 || c.a >= ${PAVED_MARK.under} ||`))
  for (const mirror of [0.05, 0.16, 0.45]) {
    const road = 1 + mirror * PAVED_MARK.scale
    assert.ok(Math.abs(mirrorShare(road) - mirror) < 1e-9 && splashes(road), `a road of ${mirror}`)
    for (const a of overlays) {
      const under = over(a, road)
      assert.ok(
        Math.abs(mirrorShare(under) - mirror * (1 - a)) < 1e-9,
        `${a} over a road of ${mirror}`,
      )
      assert.ok(splashes(under), `${a} over a road of ${mirror} splashes`)
    }
  }
  for (const a of [0, ...overlays]) {
    const water = over(a, 1 - MIRROR)
    assert.ok(Math.abs(mirrorShare(water) - MIRROR * (1 - a)) < 1e-9, `${a} over the water`)
    assert.ok(!splashes(water))
    // Dry ground, an actor (2), a cut house's base and the ground cover.
    for (const alpha of [1, 2, BASE_ALPHA, COVER_ALPHA])
      assert.equal(mirrorShare(over(a, alpha)), 0, `${a}, ${alpha}`)
  }
})
