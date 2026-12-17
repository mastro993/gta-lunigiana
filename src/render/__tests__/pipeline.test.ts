import assert from "node:assert/strict"
import { test } from "node:test"

import { Group, Scene, Vector3, type WebGLRenderer } from "three"

import { QUARTER, screenAxes } from "../../sim/view.ts"
import { depthReach } from "../depth-effects.ts"
import { PixelView, viewAxes, ZOOMS, zoomFor } from "../pipeline.ts"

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

test("the driving zoom widens above 16 m/s and narrows again only below 13 m/s", () => {
  assert.equal(zoomFor(undefined, 5), 8)
  assert.equal(zoomFor(15, 8), 6, "just got in at town speed")
  assert.equal(zoomFor(17, 6), 5)
  assert.equal(zoomFor(-14, 5), 5, "slowing through the band keeps the wide view")
  assert.equal(zoomFor(12, 5), 6)
  assert.equal(zoomFor(15, 6), 6)
})

// Regression: compiled while the canvas was bound, every program was an sRGB-output twin no frame used
// (26 programs against 16), and the ones the frames draw with compiled mid-game.
test("compile builds the programs into the target the scene renders into, then binds the canvas again", () => {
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
    getDrawingBufferSize: (size: { set(x: number, y: number): unknown }) => size.set(640, 360),
    extensions: { has: () => true },
  }
  const view = new PixelView(renderer as unknown as WebGLRenderer),
    scene = new Scene()
  view.resize(640, 360, 1)
  view.compile(scene, new Group())
  assert.equal(bound, null, "the canvas bound again")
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

test("the target reaches past the screen on every side by the texel the scroll consumes and the reach of the depth effects that are on at every zoom, with the screen centred in it", () => {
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
  const { uAmbientOcclusion, uEdgeHighlights } = view.depthEffects
  for (const [ao, edges] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
    [false, false],
  ] as const) {
    uAmbientOcclusion.value = ao
    uEdgeHighlights.value = edges
    for (const zoom of ZOOMS) {
      rendered.length = 0
      view.texelsPerMetre = zoom
      view.render(new Scene())
      const target = rendered[0]
      assert.ok(target, "the scene's target")
      const margins = [(target.width - view.view.x) / 2, (target.height - view.view.y) / 2]
      for (const margin of margins) {
        const at = `at ${zoom} with occlusion ${ao} and edges ${edges}`
        assert.ok(Number.isInteger(margin), `whole texels on both sides ${at}`)
        assert.ok(margin >= 1 + depthReach(view.depthEffects, zoom), `${margin} texels ${at}`)
        if (!ao && !edges) assert.equal(margin, 1, `the target drawn before the effects ${at}`)
      }
      assert.equal(view.camera.left, -view.camera.right, "the camera centred on the snapped focus")
      assert.ok(
        Math.abs((view.camera.right - view.camera.left) * zoom - target.width) < 1e-9,
        "one texel a texel",
      )
    }
  }
})

test("the distance haze and the golden hour read no neighbouring texel: the target keeps the margin of 1 with both on", () => {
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
  view.skyEffects.uDistanceHaze.value = true
  view.skyEffects.uGoldenHour.value = true
  view.render(new Scene())
  const target = rendered[0]
  assert.ok(target, "the scene's target")
  assert.deepEqual([target.width - view.view.x, target.height - view.view.y], [2, 2])
})
