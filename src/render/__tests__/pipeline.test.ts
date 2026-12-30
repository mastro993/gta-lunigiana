import assert from "node:assert/strict"
import { test } from "node:test"

import {
  Group,
  Mesh,
  type Object3D,
  Scene,
  type ShaderMaterial,
  Vector3,
  type WebGLRenderer,
} from "three"

import { LOOK_AHEAD, QUARTER, screenAxes, VIEW_REACH } from "../../sim/view.ts"
import { bloomReach, makeBloom } from "../bloom.ts"
import { depthReach } from "../depth-effects.ts"
import {
  ELEVATION,
  PixelView,
  VIEW_HEIGHTS,
  viewAxes,
  viewHeightFor,
  WIDEST_VIEW,
} from "../pipeline.ts"

test("at every quarter turn the camera's screen axes are the sim's on the ground, and ground axes project as exact 2:1 pixel lines", () => {
  for (const turns of [0, 1, 2, 3, -1, 6]) {
    const { right, up } = viewAxes(turns * QUARTER),
      sim = screenAxes(turns)
    // three (x, z) = sim (x, −y)
    assert.ok(
      Math.abs(right.x - sim.right.x) < 1e-9 &&
        Math.abs(-right.z - sim.right.y) < 1e-9 &&
        Math.abs(right.y) < 1e-9,
      `right at ${turns}`,
    )
    const ground = new Vector3(up.x, 0, up.z).normalize()
    assert.ok(
      Math.abs(ground.x - sim.up.x) < 1e-9 && Math.abs(-ground.z - sim.up.y) < 1e-9,
      `up at ${turns}`,
    )
    for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 0, 1)]) {
      assert.ok(Math.abs(Math.abs(axis.dot(up) / axis.dot(right)) - 0.5) < 1e-9, `2:1 at ${turns}`)
    }
  }
})

test("the view shows 33.75 m of height on foot and 45 m in a car, widening to 54 m above 16 m/s and narrowing again only below 13 m/s", () => {
  assert.equal(viewHeightFor(undefined, 54), 33.75)
  assert.equal(viewHeightFor(15, 33.75), 45, "just got in at town speed")
  assert.equal(viewHeightFor(17, 45), 54)
  assert.equal(viewHeightFor(-14, 54), 54, "slowing through the band keeps the wide view")
  assert.equal(viewHeightFor(12, 54), 45)
  assert.equal(viewHeightFor(15, 45), 45)
})

/** Windows at a pixel ratio of 1, and the picture each draws, texels tall. */
const WINDOWS = [
  [1280, 720, 360],
  [1366, 768, 384],
  [1920, 1080, 540],
  [2560, 1440, 480],
  [3840, 2160, 540],
] as const

/** A view sized for a `width` × `height` window at a pixel ratio of 1, and what it binds as it renders. */
const sized = (width: number, height: number) => {
  const rendered: Array<{ width: number; height: number } | null> = []
  const renderer = {
    setRenderTarget: (target: { width: number; height: number } | null) => rendered.push(target),
    render: () => {},
    setPixelRatio: () => {},
    setSize: () => {},
    getDrawingBufferSize: (size: { set(x: number, y: number): unknown }) => size.set(width, height),
    extensions: { has: () => true },
  }
  const view = new PixelView(renderer as unknown as WebGLRenderer)
  view.resize(width, height, 1)
  return { view, rendered }
}

test("the picture is about 540 texels tall, each texel a whole number of device pixels and at least 2", () => {
  for (const [width, height, texels] of WINDOWS) {
    const { view } = sized(width, height)
    assert.equal(view.view.y, texels, `${width} × ${height}`)
    assert.ok(Number.isInteger(view.scale) && view.scale >= 2, `${view.scale} pixels a texel`)
    assert.equal(view.view.y, Math.ceil(height / view.scale))
  }
})

// Regression (review of #358): a page 0 px tall made a picture 0 texels tall, so the host's zoom
// (texels a metre = texels tall ÷ metres shown) was 0 and the shadow box's fit threw on the first frame.
// Clamping each side to a texel made 1280 × 0 a 640 × 1 strip, whose reach asked for 17 km of map.
test("a page with no width or no height draws a picture of a single texel, at a finite zoom", () => {
  for (const [width, height] of [
    [1280, 0],
    [0, 720],
    [0, 0],
  ] as const) {
    const { view } = sized(width, height)
    assert.deepEqual([view.view.x, view.view.y], [1, 1], `${width} × ${height}`)
    view.texelsPerMetre = view.view.y / VIEW_HEIGHTS[2]
    view.render(new Scene())
    assert.ok(
      Number.isFinite(view.camera.top) && view.camera.top > view.camera.bottom,
      `${width} × ${height}`,
    )
  }
})

test("in every window the view shows 33.75 m of height on foot, 45 m in a car and 54 m above 16 m/s, within 1%", () => {
  for (const [width, height] of WINDOWS)
    for (const shown of VIEW_HEIGHTS) {
      const { view, rendered } = sized(width, height)
      // As the host sets the zoom (main.ts).
      view.texelsPerMetre = view.view.y / shown
      view.render(new Scene())
      const target = rendered[0]!,
        margin = (target.height - view.view.y) / 2,
        metres = view.camera.top - view.camera.bottom - (2 * margin) / view.texelsPerMetre
      assert.ok(
        Math.abs(metres / shown - 1) < 0.01,
        `${width} × ${height}: ${metres} m for ${shown}`,
      )
    }
})

test("in every window at the widest zoom no ground on screen lies farther from the player than VIEW_REACH, with the camera leading them by its full look-ahead", () => {
  for (const [width, height] of WINDOWS) {
    const { view } = sized(width, height)
    // The screen's ground rectangle on level ground, seen 30° up: its height on the ground is the screen's over sin 30°.
    const across = (view.view.x / view.view.y) * WIDEST_VIEW,
      along = WIDEST_VIEW / Math.sin(ELEVATION)
    const farthest = Math.hypot(across / 2, along / 2) + LOOK_AHEAD.max
    assert.ok(farthest <= VIEW_REACH, `${width} × ${height}: ${farthest.toFixed(1)} m`)
  }
})

test("in every window a lamp's bloom reaches as far in metres as at 270 texels tall, within a texel of it, and the water's mirror 32 m on foot", () => {
  const [, , onFoot] = VIEW_HEIGHTS
  // A lamp's light, on average over where it lies in its ¼ cell, reaches 1.5 texels short of the farthest texel.
  const metres = (reach: number, texelsPerMetre: number) => (reach - 1.5) / texelsPerMetre
  const tuned = makeBloom()
  tuned.uBloom.value = true
  const before = metres(bloomReach(tuned), 270 / onFoot)
  for (const [width, height] of WINDOWS) {
    const { view } = sized(width, height)
    view.bloom.uBloom.value = true
    const zoom = view.view.y / onFoot,
      at = `${width} × ${height}`
    assert.ok(
      Math.abs(metres(bloomReach(view.bloom), zoom) - before) <= onFoot / 270,
      `${at}: ${metres(bloomReach(view.bloom), zoom)} m against ${before} m`,
    )
    const mirror = view.reflections.uReflectReach.value / zoom
    assert.ok(Math.abs(mirror - 32) <= 1 / zoom, `${at}: the mirror reaches ${mirror} m`)
  }
})

/** A renderer that records the target bound at each `compile` and `render`, its drawing buffer `width` × `height`. */
const recorder = (width: number, height: number) => {
  let bound: unknown = null
  const compiled: Array<unknown> = [],
    rendered: Array<unknown> = []
  const renderer = {
    setRenderTarget: (target: unknown) => {
      bound = target
    },
    compile: () => compiled.push(bound),
    render: () => rendered.push(bound),
    setPixelRatio: () => {},
    setSize: () => {},
    getDrawingBufferSize: (size: { set(x: number, y: number): unknown }) => size.set(width, height),
    extensions: { has: () => true },
  }
  return { renderer: renderer as unknown as WebGLRenderer, compiled, rendered, bound: () => bound }
}

// Regression: compiled while the canvas was bound, every program was an sRGB-output twin no frame used
// (26 programs against 16), and the ones the frames draw with compiled mid-game.
test("compile builds the programs into the target the scene renders into and draws the water reflections' blocks and the bloom's passes once, then binds the canvas again", () => {
  const { renderer, compiled, rendered, bound } = recorder(640, 360)
  const view = new PixelView(renderer),
    scene = new Scene()
  view.resize(640, 360, 1)
  view.compile(scene, new Group())
  assert.equal(bound(), null, "the canvas bound again")
  const warmed = rendered.splice(0)
  assert.ok(
    warmed.length === 4 && new Set(warmed).size === 4 && !warmed.includes(null),
    "the blocks, the bright pass and the two blurs, each into its own target, with both switches off",
  )
  view.render(scene)
  const [target, graded, canvas] = rendered
  assert.ok(
    rendered.length === 3 &&
      target !== null &&
      graded !== null &&
      graded !== target &&
      canvas === null,
    "the scene into the target, the post pass into its own texel-sized target, then the present pass to the canvas",
  )
  assert.deepEqual(compiled, [target, target], "the scene and the stand-ins, both into that target")
})

// Regression: the blocks' pass sampled the scene target in its vertex stage, which waits for the whole
// scene pass to end: 0.2 ms a frame on an M5 Pro, water in view or not, more than the blocks saved.
test("no pass over the frame reads a texture in its vertex stage", () => {
  const { renderer } = recorder(1280, 720)
  const vertex: Array<string> = []
  Object.assign(renderer, {
    render: (scene: Object3D) => {
      if (scene instanceof Mesh) vertex.push((scene.material as ShaderMaterial).vertexShader)
    },
  })
  const view = new PixelView(renderer)
  view.resize(1280, 720, 1)
  view.reflections.uWaterReflections.value = true
  view.bloom.uBloom.value = true
  view.render(new Scene())
  assert.equal(
    vertex.length,
    6,
    "the blocks, the post pass, the bloom's three and the present pass",
  )
  for (const shader of vertex) assert.doesNotMatch(shader, /sampler|texture|texelFetch/)
})

test("no bloom pass renders while the bloom is off; on, its bright pass and two blurs render, each into its own grid, between the post pass and the present pass", () => {
  const { renderer, rendered } = recorder(1280, 720)
  const view = new PixelView(renderer),
    scene = new Scene()
  view.resize(1280, 720, 1)
  for (const on of [false, true, false]) {
    view.bloom.uBloom.value = on
    rendered.length = 0
    view.render(scene)
    assert.equal(rendered.length, on ? 6 : 3, `${rendered.length} passes with the bloom ${on}`)
    assert.equal(new Set(rendered).size, rendered.length, "each pass into its own target")
    assert.equal(rendered.at(-1), null, "the present pass last, to the canvas")
  }
})

test("no blocks' pass renders while the water reflections are off; on, one renders into its own target between the scene and the post pass, and none where the browser renders to no 32-bit float target", () => {
  for (const floats of [true, false]) {
    const { renderer, rendered } = recorder(1280, 720)
    Object.assign(renderer, { extensions: { has: () => floats } })
    const view = new PixelView(renderer),
      scene = new Scene()
    view.resize(1280, 720, 1)
    view.render(scene)
    const [target, graded, canvas] = rendered
    for (const on of [false, true, false]) {
      view.reflections.uWaterReflections.value = on
      rendered.length = 0
      view.render(scene)
      if (!on || !floats) {
        assert.deepEqual(rendered, [target, graded, canvas], `${on}, ${floats}`)
        continue
      }
      assert.equal(rendered.length, 4)
      assert.deepEqual([rendered[0], rendered[2], rendered[3]], [target, graded, canvas])
      const blocks = rendered[1] as { width: number; height: number },
        { width, height } = target as { width: number; height: number }
      assert.deepEqual(
        [blocks.width, blocks.height],
        [Math.ceil(width / 2), Math.ceil(height / 4) + Math.ceil(height / 32)],
      )
    }
  }
})

test("the target reaches past the screen on every side by the texel the scroll consumes and the reach of the depth effects and the bloom that are on at every zoom, with the screen centred in it", () => {
  const rendered: Array<{ width: number; height: number } | null> = []
  const renderer = {
    setRenderTarget: (target: { width: number; height: number } | null) => rendered.push(target),
    render: () => {},
    setPixelRatio: () => {},
    setSize: () => {},
    getDrawingBufferSize: (size: { set(x: number, y: number): unknown }) => size.set(1280, 720),
    extensions: { has: () => true },
  }
  const view = new PixelView(renderer as unknown as WebGLRenderer)
  view.resize(1280, 720, 1)
  const { uAmbientOcclusion, uEdgeHighlights } = view.depthEffects,
    { uBloom } = view.bloom
  for (const [ao, edges, bloom] of [
    [false, false, false],
    [false, true, false],
    [true, false, false],
    [true, true, false],
    [false, false, true],
    [true, true, true],
    [false, false, false],
  ] as const) {
    uAmbientOcclusion.value = ao
    uEdgeHighlights.value = edges
    uBloom.value = bloom
    for (const zoom of VIEW_HEIGHTS.map((height) => view.view.y / height)) {
      rendered.length = 0
      view.texelsPerMetre = zoom
      view.render(new Scene())
      const target = rendered[0]
      assert.ok(target, "the scene's target")
      const margins = [(target.width - view.view.x) / 2, (target.height - view.view.y) / 2]
      for (const margin of margins) {
        const at = `at ${zoom} with occlusion ${ao}, edges ${edges} and bloom ${bloom}`
        assert.ok(Number.isInteger(margin), `whole texels on both sides ${at}`)
        assert.ok(margin >= 1 + depthReach(view.depthEffects, zoom), `${margin} texels ${at}`)
        assert.ok(margin >= 1 + bloomReach(view.bloom), `${margin} texels ${at}`)
        if (!ao && !edges && !bloom)
          assert.equal(margin, 1, `the target drawn before the effects ${at}`)
      }
      assert.equal(view.camera.left, -view.camera.right, "the camera centred on the snapped focus")
      assert.ok(
        Math.abs((view.camera.right - view.camera.left) * zoom - target.width) < 1e-9,
        "one texel a texel",
      )
    }
  }
})

test("the bloom's cells keep their world texels as the view scrolls and its target grows: a world point's texel, counted from the phase, lies at the same place in its 4-texel cell", () => {
  const rendered: Array<{ width: number; height: number } | null> = []
  const renderer = {
    setRenderTarget: (target: { width: number; height: number } | null) => rendered.push(target),
    render: () => {},
    setPixelRatio: () => {},
    setSize: () => {},
    getDrawingBufferSize: (size: { set(x: number, y: number): unknown }) => size.set(1280, 720),
    extensions: { has: () => true },
  }
  const view = new PixelView(renderer as unknown as WebGLRenderer)
  view.resize(1280, 720, 1)
  // On foot, 10.67 texels a metre: a texel no whole fraction of a metre.
  view.texelsPerMetre = view.view.y / VIEW_HEIGHTS[2]
  const texel = 1 / view.texelsPerMetre
  const { right, up } = viewAxes(view.yaw)
  // A world point on the ground near the start, and where in its cell (0 to 3) it lies along each screen axis.
  const point = new Vector3(-494.3, 120, -436.9)
  const inCell = (): [number, number] => {
    rendered.length = 0
    view.render(new Scene())
    const target = rendered[0]
    assert.ok(target, "the scene's target")
    // The target's corner, three space along the camera's axes, in texels; the point's texel from it.
    const cam = view.camera.position
    const x = Math.floor((point.dot(right) - cam.dot(right)) / texel + target.width / 2),
      y = Math.floor((point.dot(up) - cam.dot(up)) / texel + target.height / 2)
    const phase = view.bloom.uBloomPhase.value
    return [(x + phase.x) % 4, (y + phase.y) % 4]
  }
  view.focus.set(-480.01, 118, -430.02)
  const first = inCell()
  const cells = new Set<string>()
  for (const [i, bloom] of [false, true, true, false, true].entries()) {
    view.bloom.uBloom.value = bloom
    view.depthEffects.uAmbientOcclusion.value = i === 2
    for (let n = 0; n < 9; n++) {
      // Whole texels and a sub-texel remainder along the screen's axes: the snapped camera scrolls by whole texels.
      view.focus.set(-480.01, 118, -430.02).addScaledVector(right, (n + 0.37 * i) * texel)
      view.focus.addScaledVector(up, (2 * n - 0.21 * i) * texel)
      const now = inCell()
      cells.add(now.join())
      assert.deepEqual(now, first, `scrolled ${n} texels with the bloom ${bloom}`)
    }
  }
  assert.equal(cells.size, 1)
})

test("the water reflections' switch leaves the target as it is: a bigger target would move the shadows' edges", () => {
  const bound: Array<{ width: number; height: number } | null> = []
  const renderer = {
    setRenderTarget: (target: { width: number; height: number } | null) => bound.push(target),
    render: () => {},
    setPixelRatio: () => {},
    setSize: () => {},
    getDrawingBufferSize: (size: { set(x: number, y: number): unknown }) => size.set(1280, 720),
    extensions: { has: () => true },
  }
  const view = new PixelView(renderer as unknown as WebGLRenderer)
  view.resize(1280, 720, 1)
  const sizes = [false, true, false].map((on) => {
    view.reflections.uWaterReflections.value = on
    bound.length = 0
    view.render(new Scene())
    return [bound[0]?.width, bound[0]?.height]
  })
  assert.ok(sizes[0]![0]! > 0, "a target bound")
  assert.deepEqual(sizes, [sizes[0], sizes[0], sizes[0]])
})
