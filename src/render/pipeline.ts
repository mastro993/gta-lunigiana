/**
 * Pixel-art isometric pipeline (three 0.186): an orthographic camera at 30° elevation sitting
 * opposite screen-up (north-west of the focus at the home seat, turned by `render/swing`), the
 * scene rendered into a low-res HalfFloat target (~540 texels tall), then fullscreen passes. With the
 * water reflections on, a pass writes the blocks of depth their march steps over (`reflections.ts`).
 * The post pass runs once per texel into a texel-sized 32-bit float target: it mirrors the scene in the water
 * where its switch is on (`reflections.ts`), draws depth-edge outlines, the edge highlights and ambient
 * occlusion its switches turn on (`depth-effects.ts`) and the rain splashes (`splashes.ts`), lays the ghosts of
 * what hides the player over the world behind them (`ghosts.ts`), and lays the sky's
 * fog, haze, exposure and night grade over them (`sky/post.ts`). With its switch on,
 * the bloom's passes gather the light past full brightness at ½ and blur it at ¼ (`bloom.ts`). The
 * present pass upscales the post pass's output by an integer factor with a sub-texel scroll offset,
 * adds the bloom, keeps each texel's hue past full brightness (`LIMIT_GLSL`) and converts linear to
 * sRGB. The camera snaps to the texel grid, so the static world never shimmers while the view still
 * scrolls smoothly.
 *
 * @module render/pipeline
 */
import {
  DepthTexture,
  FloatType,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  NearestFilter,
  Object3D,
  OrthographicCamera,
  RGFormat,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type WebGLRenderer,
} from "three"
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js"

import { ELEVATION, screenAxes } from "../sim/view.ts"
import {
  BLOOM_GLSL,
  bloomReach,
  bloomSizes,
  BLUR_FRAGMENT,
  BRIGHT_FRAGMENT,
  makeBloom,
  spreadBloom,
} from "./bloom.ts"
import { DEPTH_GLSL, depthReach, makeDepthEffects } from "./depth-effects.ts"
import { GHOST_GLSL } from "./ghosts.ts"
import {
  BLOCKS_FRAGMENT,
  blocksSize,
  makeReflections,
  mirrorReach,
  REFLECTIONS_GLSL,
} from "./reflections.ts"
import { CUT_UNIFORMS, GHOST_LAYER } from "./see-through.ts"
import { DETAIL_UNIFORMS } from "./sky/detail.ts"
import { LIMIT_GLSL, makePost, POST_GLSL } from "./sky/post.ts"
import { glslFloat as num } from "./sky/uniforms.ts"
import { makeSplashes, SPLASHES_GLSL } from "./splashes.ts"

/** Metres from the focus to the camera along the view axis. */
export const DISTANCE = 500
const NEAR = 1
/** How far back from the focus along the view's back axis (m) the near plane lies: nothing farther back is ever drawn. */
export const BEHIND = DISTANCE - NEAR
/** The far plane, m from the camera: 2.5 km past the focus, as from the Apuan summits the deepest ground in view is ≈ 2.45 km from the camera. */
export const FAR = 3000

const aim = new Matrix4(),
  origin = new Vector3()
/**
 * Writes the camera's right/up/back axes (three space, the columns of its rotation) for a view
 * turned `yaw` rad to the left of the home seat into the given vectors, and returns the rotation.
 * At the home seat the camera looks along screen-up on the ground (sim y = north maps to three −z),
 * from the opposite side, 30° up. A turn to the left (counter-clockwise from above in the sim)
 * is a rotation about three's +y.
 */
const aimAt = (yaw: number, right: Vector3, up: Vector3, back: Vector3): Matrix4 => {
  const home = screenAxes(0).up,
    c = Math.cos(ELEVATION)
  const eye = new Vector3(-home.x * c, Math.sin(ELEVATION), home.y * c).applyAxisAngle(
    Object3D.DEFAULT_UP,
    yaw,
  )
  return aim.lookAt(eye, origin, Object3D.DEFAULT_UP).extractBasis(right, up, back)
}

/** The camera's right/up/back axes (three space) for a view turned `yaw` rad to the left of the home seat. */
export const viewAxes = (
  yaw: number,
): { readonly right: Vector3; readonly up: Vector3; readonly back: Vector3 } => {
  const right = new Vector3(),
    up = new Vector3(),
    back = new Vector3()
  aimAt(yaw, right, up, back)
  return { right, up, back }
}

/**
 * The scene target's alpha on a ground cover texel (render/ground-cover/material): over the actors'
 * 2 and every other opaque material's 1, so the post pass leaves the tufts, flowers and stones
 * unoutlined, as they stand on the ground, and the rain splashes leave them, as their tips sway
 * through the world's cells. Smoke or rain blended over a texel lowers its alpha toward theirs, so
 * the mark is read as anything over 2.5: a blend under 0.9 still leaves it.
 */
export const COVER_ALPHA = 16

/** Once per texel (the target is texel-sized, so `gl_FragCoord` is the texel): the water's mirror, outlines (not on the ground cover's texels, `COVER_ALPHA`), the depth effects, the rain splashes, the see-through cut's ghosts over them, then the atmosphere, linear and unlimited. */
const POST_FRAGMENT = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform vec2 uRtSize;
  uniform float uDepthRange;
  uniform float uOutlineMetres;
  uniform float uOutlineDarken;
  ${POST_GLSL}

  // Orthographic camera: the depth buffer is linear in [near, far].
  float depthAt(vec2 t) { return texture2D(tDepth, (t + 0.5) / uRtSize).r * uDepthRange; }
  ${DEPTH_GLSL}
  ${REFLECTIONS_GLSL}
  ${SPLASHES_GLSL}
  ${GHOST_GLSL}

  void main() {
    vec2 t = floor(gl_FragCoord.xy);
    vec4 c = texture2D(tColor, (t + 0.5) / uRtSize);
    c.rgb = waterReflection(c, t);
    float d = depthAt(t);
    float deeper = deeperAround(t, d);
    if (deeper > uOutlineMetres && c.a < 2.5) c.rgb *= uOutlineDarken;
    c.rgb = depthEffects(c.rgb, t, deeper > uOutlineMetres);
    c.rgb = rainSplashes(c, t, d, deeper > uOutlineMetres);
    ghostOver(c, t, d, dot(uCamPos - uCutCentre, uBack) - ${num(NEAR)});
    // After the outlines, the depth effects and the splashes, so they fade into the fog with what they mark.
    c.rgb = atmosphere(c.rgb, t, d);
    gl_FragColor = c;
  }`

/** Once per device pixel: the texel under it with the bloom's light, limited and in the canvas's sRGB, opaque (the target's alpha is the water's mirror share). */
const PRESENT_FRAGMENT = /* glsl */ `
  uniform sampler2D tGraded;
  uniform vec2 uRtSize;
  uniform float uScale;
  uniform vec2 uOffset;
  ${LIMIT_GLSL}
  ${BLOOM_GLSL}

  void main() {
    vec2 t = floor(gl_FragCoord.xy / uScale + uOffset);
    vec4 c = texture2D(tGraded, (t + 0.5) / uRtSize);
    if (uBloom) c.rgb += bloomAt(t);
    gl_FragColor = linearToOutputTexel(vec4(limit(c.rgb), 1.0));
  }`

/** `k` mod 4, from 0 to 3 for a negative `k` too. */
const mod4 = (k: number): number => ((k % 4) + 4) % 4

/** A fullscreen pass of `fragmentShader` over `uniforms`, with no depth test or write. */
const pass = (
  uniforms: Record<string, { value: unknown }>,
  fragmentShader: string,
): FullScreenQuad =>
  new FullScreenQuad(
    new ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader,
    }),
  )

/**
 * The view's height on screen, m, that `viewHeightFor` picks: 33.75 on foot, 45 in a car and 54
 * above 16 m/s, whatever the window. The widest shows the most ground the view ever shows.
 */
export const WIDEST_VIEW = 54
const IN_CAR = 45,
  ON_FOOT = 33.75
/** Every view height `viewHeightFor` picks, m, widest first. */
export const VIEW_HEIGHTS = [WIDEST_VIEW, IN_CAR, ON_FOOT] as const

/**
 * The view's height on screen, m: 33.75 on foot, 45 in a car, 54 above 16 m/s; back to 45 only
 * below 13 m/s, so town speeds around the threshold never flip the zoom. `last` is the previous result.
 */
export const viewHeightFor = (speed: number | undefined, last: number): number => {
  if (speed === undefined) return ON_FOOT
  const s = Math.abs(speed)
  return s > 16 || (s >= 13 && last === WIDEST_VIEW) ? WIDEST_VIEW : IN_CAR
}

/** About how many texels tall the picture is: the device pixels over the whole upscale nearest to fit it, at least `LEAST_SCALE`. */
const TARGET_HEIGHT = 540
/** The fewest device pixels a texel spans, so a short window still shows its pixels. */
const LEAST_SCALE = 2
/**
 * The picture's height the effects' sizes were tuned at, texels: an effect sized in its texels (the
 * bloom's spread, the water's mirror) keeps its size in metres by taking `PixelView.tuned` of them.
 */
const TUNED_HEIGHT = 270

/** The low-res render target, the camera that fills it, the post pass, the bloom's passes and the present pass to the canvas. */
export class PixelView {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, NEAR, FAR)
  /** World point the view is centred on; host code moves it. */
  readonly focus = new Vector3()
  /** Radians the view is turned to the left of its home seat; host code turns it. */
  yaw = 0
  /** Low-res texels per world metre (zoom): the host sets it to `view.y` over the view's height in metres (`viewHeightFor`). */
  texelsPerMetre = 16
  /** Device pixels per low-res texel (a whole number, at least `LEAST_SCALE`, from `resize`). */
  scale = LEAST_SCALE
  /** Low-res texels on screen, margin excluded. */
  readonly view = new Vector2(1, 1)
  /** The post pass's uniforms: the camera's are written here each frame, the atmosphere's by the sky host (`writePost`). */
  readonly post = makePost()
  /** The post pass's effect switches, written by `applyGraphics`. */
  readonly depthEffects = makeDepthEffects()
  /** The water reflections' switch, written by `applyGraphics`. */
  readonly reflections = makeReflections()
  /** The rain splashes' switch, written by `applyGraphics`, and their rain and phase, by the sky host (`writeSplashes`). */
  readonly splashes = makeSplashes()
  /** The bloom's switch, written by `applyGraphics`, and the phase of its cells, by `render`. */
  readonly bloom = makeBloom()

  private readonly renderer: WebGLRenderer
  /** The scene, texel-sized with a margin, and its depth. */
  private readonly target: WebGLRenderTarget
  /**
   * The post pass's output, texel for texel with `target`: 32-bit floats store its values exactly, so
   * the frame matches the single pass it replaced to the byte; HalfFloat where the browser cannot
   * render to 32-bit floats.
   */
  private readonly graded: WebGLRenderTarget
  /** What the see-through cut takes, drawn apart, its alpha how far it is gone (`render/ghosts`). */
  private readonly ghost: WebGLRenderTarget
  /** Whether the browser renders to 32-bit float targets. */
  private readonly floats: boolean
  /**
   * The water reflections' blocks: each one's nearest and farthest depth (`reflections.ts`), in 32-bit
   * floats so neither is rounded. A browser that cannot render to them never writes the target, which
   * then reads 0, and each ray marches a texel a step.
   */
  private readonly blocks: WebGLRenderTarget
  /** The bloom's grids: the bright pass's ½ cells, the blur along x (¼ wide, ½ tall), then along y (¼ by ¼, read linearly). */
  private readonly half: WebGLRenderTarget
  private readonly wide: WebGLRenderTarget
  private readonly quarter: WebGLRenderTarget
  private readonly blocksPass: FullScreenQuad
  private readonly postPass: FullScreenQuad
  private readonly brightPass: FullScreenQuad
  private readonly blurX: FullScreenQuad
  private readonly blurY: FullScreenQuad
  private readonly presentPass: FullScreenQuad
  /** Both passes' target size, texels. */
  private readonly rtSize = new Vector2(1, 1)
  /** The bloom's grids' sizes, cells. */
  private readonly halfSize = new Vector2(1, 1)
  private readonly wideSize = new Vector2(1, 1)
  private readonly quarterSize = new Vector2(1, 1)
  private readonly scaleCell = { value: 1 }
  /**
   * Extra target texels per side: the one the sub-texel offset consumes, and the reach of the depth
   * effects that are on at the nearest zoom or of the bloom, so every texel on screen reads only
   * drawn texels round it. Whole texels on both sides keep each screen texel's world point, but not
   * the projection's rounding, so a shadow's edge texel can flip: with the effects off the margin
   * stays 1, and the frame stays the one drawn before them.
   */
  private margin = 1
  /** Texels from the target's corner to the screen's: the margin plus the camera's sub-texel remainder. */
  private readonly offset = new Vector2()
  private readonly right = new Vector3()
  private readonly up = new Vector3()
  private readonly back = new Vector3()
  /** The yaw the camera and its axes were last aimed at. */
  private aimed = Number.NaN
  private readonly size = new Vector2()

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer
    const texels = { minFilter: NearestFilter, magFilter: NearestFilter } as const
    this.floats = renderer.extensions.has("EXT_color_buffer_float")
    this.target = new WebGLRenderTarget(1, 1, {
      ...texels,
      type: HalfFloatType,
      depthTexture: new DepthTexture(1, 1),
    })
    this.ghost = new WebGLRenderTarget(1, 1, {
      ...texels,
      type: HalfFloatType,
      depthTexture: new DepthTexture(1, 1),
    })
    this.graded = new WebGLRenderTarget(1, 1, {
      ...texels,
      type: this.floats ? FloatType : HalfFloatType,
      depthBuffer: false,
    })
    this.blocks = new WebGLRenderTarget(1, 1, {
      ...texels,
      type: FloatType,
      format: RGFormat,
      depthBuffer: false,
    })
    const cells = { ...texels, type: HalfFloatType, depthBuffer: false } as const
    this.half = new WebGLRenderTarget(1, 1, cells)
    this.wide = new WebGLRenderTarget(1, 1, cells)
    this.quarter = new WebGLRenderTarget(1, 1, {
      ...cells,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
    })
    const phase = this.bloom.uBloomPhase
    this.blocksPass = pass(
      {
        tDepth: { value: this.target.depthTexture },
        uRtSize: { value: this.rtSize },
      },
      BLOCKS_FRAGMENT,
    )
    this.postPass = pass(
      {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        uRtSize: { value: this.rtSize },
        uDepthRange: { value: FAR - NEAR },
        uOutlineMetres: { value: 1 },
        uOutlineDarken: { value: 0.45 },
        ...this.post,
        ...this.depthEffects,
        ...this.reflections,
        tBlocks: { value: this.blocks.texture },
        ...this.splashes,
        uCutCentre: CUT_UNIFORMS.uCutCentre,
        uCutOn: CUT_UNIFORMS.uCutOn,
        uCutReach: CUT_UNIFORMS.uCutReach,
        tGhost: { value: this.ghost.texture },
        tGhostDepth: { value: this.ghost.depthTexture },
      },
      POST_FRAGMENT,
    )
    this.brightPass = pass(
      {
        tGraded: { value: this.graded.texture },
        uRtSize: { value: this.rtSize },
        uBloomPhase: phase,
      },
      BRIGHT_FRAGMENT,
    )
    const blur = (from: WebGLRenderTarget, size: Vector2, axis: Vector2) =>
      pass(
        {
          tFrom: { value: from.texture },
          uFromSize: { value: size },
          uAxis: { value: axis },
          uBloomPhase: phase,
          uBloomRadius: this.bloom.uBloomRadius,
          uBloomWeights: this.bloom.uBloomWeights,
        },
        BLUR_FRAGMENT,
      )
    this.blurX = blur(this.half, this.halfSize, new Vector2(1, 0))
    this.blurY = blur(this.wide, this.wideSize, new Vector2(0, 1))
    this.presentPass = pass(
      {
        tGraded: { value: this.graded.texture },
        uRtSize: { value: this.rtSize },
        uScale: this.scaleCell,
        uOffset: { value: this.offset },
        tBloom: { value: this.quarter.texture },
        uBloomSize: { value: this.quarterSize },
        ...this.bloom,
      },
      PRESENT_FRAGMENT,
    )
  }

  /** Texels to one texel of the picture the effects' sizes were tuned at (`TUNED_HEIGHT`): 2 at 540 texels tall. */
  get tuned(): number {
    return this.view.y / TUNED_HEIGHT
  }

  /**
   * Fits the canvas to the CSS size and picks the whole upscale for ~`TARGET_HEIGHT` texels, at
   * least `LEAST_SCALE`. A page with no width or no height (a collapsed frame) gets a picture of a
   * single texel: the host's zoom stays finite and the ground it streams lies within 40 m (a
   * 640 × 1 strip would ask for 17 km of map).
   */
  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(cssWidth, cssHeight)
    const device = this.renderer.getDrawingBufferSize(this.size)
    this.scale = Math.max(LEAST_SCALE, Math.round(device.y / TARGET_HEIGHT))
    if (device.x === 0 || device.y === 0) this.view.set(1, 1)
    else this.view.set(Math.ceil(device.x / this.scale), Math.ceil(device.y / this.scale))
    this.scaleCell.value = this.scale
    spreadBloom(this.bloom, this.tuned)
    mirrorReach(this.reflections, this.tuned)
    this.fit()
  }

  /** The margin the effects that are on need: the scroll's texel and the farthest any of them reads, at the nearest zoom. */
  private wanted(): number {
    return (
      1 + Math.max(depthReach(this.depthEffects, this.view.y / ON_FOOT), bloomReach(this.bloom))
    )
  }

  /** Sizes the targets to the screen plus the margin the effects that are on need, and the bloom's grids to cover them. */
  private fit(): void {
    this.margin = this.wanted()
    this.rtSize.set(this.view.x + 2 * this.margin, this.view.y + 2 * this.margin)
    this.target.setSize(this.rtSize.x, this.rtSize.y)
    this.graded.setSize(this.rtSize.x, this.rtSize.y)
    this.ghost.setSize(this.rtSize.x, this.rtSize.y)
    const blocks = blocksSize(this.rtSize)
    this.blocks.setSize(blocks.x, blocks.y)
    const { half, quarter } = bloomSizes(this.rtSize)
    this.halfSize.copy(half)
    this.wideSize.set(quarter.x, half.y)
    this.quarterSize.copy(quarter)
    this.half.setSize(half.x, half.y)
    this.wide.setSize(quarter.x, half.y)
    this.quarter.setSize(quarter.x, quarter.y)
  }

  /** Turns the camera and its axes to `yaw` if they are not there yet. */
  private aim(): void {
    if (this.yaw === this.aimed) return
    this.camera.quaternion.setFromRotationMatrix(aimAt(this.yaw, this.right, this.up, this.back))
    this.aimed = this.yaw
  }

  /**
   * Compiles every program `scene` and `extra` (stand-ins never drawn, `render/stand-ins`) need, lit by
   * `scene`'s lights, as `render` draws them: into the linear HalfFloat target. Compiled for the canvas
   * instead, each would be an sRGB-output twin no frame uses, and the real one would compile later.
   * The blocks' and the bloom's passes are drawn once, so turning the water reflections or the bloom
   * on later (a stored Low starts with them off) compiles nothing.
   */
  compile(scene: Scene, extra: Object3D): void {
    this.renderer.setRenderTarget(this.target)
    this.renderer.compile(scene, this.camera)
    this.renderer.compile(extra, this.camera, scene)
    this.drawBlocks()
    this.drawBloom()
    this.renderer.setRenderTarget(null)
  }

  /** The water reflections' blocks, off the scene target's depth. */
  private drawBlocks(): void {
    if (!this.floats) return
    this.renderer.setRenderTarget(this.blocks)
    this.blocksPass.render(this.renderer)
  }

  /** The bloom's passes: the light past full brightness into the ½ grid, blurred along x, then along y into the ¼ grid. */
  private drawBloom(): void {
    this.renderer.setRenderTarget(this.half)
    this.brightPass.render(this.renderer)
    this.renderer.setRenderTarget(this.wide)
    this.blurX.render(this.renderer)
    this.renderer.setRenderTarget(this.quarter)
    this.blurY.render(this.renderer)
  }

  /** Renders one frame: camera turned to `yaw` and snapped to the texel grid, the remainder handed to the present pass. */
  render(scene: Scene): void {
    if (this.wanted() !== this.margin) this.fit()
    const texel = 1 / this.texelsPerMetre
    const cam = this.camera
    this.aim()
    cam.left = (-this.target.width * texel) / 2
    cam.right = (this.target.width * texel) / 2
    cam.top = (this.target.height * texel) / 2
    cam.bottom = (-this.target.height * texel) / 2
    cam.updateProjectionMatrix()
    const fx = this.focus.dot(this.right) / texel,
      fy = this.focus.dot(this.up) / texel
    const sx = Math.round(fx),
      sy = Math.round(fy)
    cam.position
      .copy(this.right)
      .multiplyScalar(sx * texel)
      .addScaledVector(this.up, sy * texel)
      .addScaledVector(this.back, this.focus.dot(this.back) + DISTANCE)
    cam.updateMatrixWorld()
    this.offset.set(this.margin + fx - sx, this.margin + fy - sy)
    // The world texel of the target's corner: the snapped camera's, less half the target's texels.
    this.bloom.uBloomPhase.value.set(
      mod4(sx - Math.floor(this.target.width / 2)),
      mod4(sy - Math.floor(this.target.height / 2)),
    )
    DETAIL_UNIFORMS.uTexelCorner.value.set(
      sx - this.target.width / 2,
      sy - this.target.height / 2,
      texel,
    )
    const post = this.post
    post.uCamPos.value.copy(cam.position)
    post.uRight.value.copy(this.right)
    post.uUp.value.copy(this.up)
    post.uBack.value.copy(this.back)
    post.uTexel.value = texel
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(scene, cam)
    if (CUT_UNIFORMS.uCutOn.value) this.drawGhosts(scene, cam)
    if (this.reflections.uWaterReflections.value) this.drawBlocks()
    this.renderer.setRenderTarget(this.graded)
    this.postPass.render(this.renderer)
    if (this.bloom.uBloom.value) this.drawBloom()
    this.renderer.setRenderTarget(null)
    this.presentPass.render(this.renderer)
  }

  /** Draws what the see-through cut takes, alone, over the shadows the world's pass has made. */
  private drawGhosts(scene: Scene, camera: Camera): void {
    const shadows = this.renderer.shadowMap,
      updates = shadows.autoUpdate
    shadows.autoUpdate = false
    camera.layers.set(GHOST_LAYER)
    CUT_UNIFORMS.uCutGhosts.value = true
    this.renderer.setRenderTarget(this.ghost)
    this.renderer.render(scene, camera)
    CUT_UNIFORMS.uCutGhosts.value = false
    camera.layers.set(0)
    shadows.autoUpdate = updates
  }
}
