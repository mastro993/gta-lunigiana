/**
 * Reflections (a graphics switch, High and Ultra): banks, bridges, houses and boats mirrored in the
 * sea, lakes and rivers, and people, cars, lit windows and lamps in wet roads and paved squares, worked out in the post pass from the frame itself (`pipeline.ts`).
 *
 * - The water marks how much it mirrors in the scene target's alpha (`render/sky/water-shader`):
 *   every other opaque material writes 1, and smoke or rain blended over the water raises it, so
 *   less mirrors under them; a lamp beam adds its light and leaves it. A water texel mirrors
 *   `1 − alpha` of what its reflected ray meets; wet paving writes its share over 1 (`PAVED_MARK`).
 * - The ray: the view's direction reflected about the texel's normal from depth (`depth-effects.ts`).
 *   The camera is orthographic, so every texel looks along the same direction, and level water's
 *   ray climbs straight up the texel's screen column at 30°, its depth growing 1/√3 of a texel's
 *   metres a texel. A ray that would run down the screen mirrors nothing.
 * - The march: from the water's surface, which draws one depth slope nearer the camera than it lies
 *   (a decal's polygon offset, `render/geometry`), so the march starts a texel on, past the
 *   neighbour that offset brings in front of the ray; then one texel a step along the screen
 *   (`REFLECT.reach` at most, and never past the target), meeting the first drawn surface that
 *   stands in front of the ray by less than `REFLECT.thickness` m; one further in front is something
 *   nearer the camera that the ray passes behind. What the ray meets is mirrored as the scene drew
 *   it, before the outlines and the atmosphere, which then mark the water texel as any other. A ray
 *   that meets nothing leaves the water as drawn: the sky is never on screen, and the water's own
 *   colour already holds its light.
 * - The skip: over open water almost no ray meets anything, so before the post pass a pass writes the
 *   nearest and the farthest depth of each block of `BLOCK` texels. A ray entering a block steps over
 *   it whole where every texel of it lies behind the ray, or over `REFLECT.thickness` m in front of
 *   it: the march can meet nothing there, so the frame stays the one-texel march's to the byte. The
 *   pass reads every depth once, so it reads none where the water in view is too little to pay for
 *   that, and none below the water (`BLOCKS_VERTEX`).
 * - The mirror fades over the ray's last `REFLECT.fade` steps before it would leave the target, by
 *   its top or by the side it climbs toward, so what scrolls off the screen leaves the water
 *   gradually. Level water's ray climbs its own column, so only the top fades it: what it meets
 *   leaves by a side with the water. Off, the pass taps nothing (a uniform the whole frame shares,
 *   so the switch compiles nothing), and the margin never grows for it.
 *
 * @module render/reflections
 */
import { Vector2 } from "three"

/**
 * Wet paving (a road, or the terrain's) writes 1 plus its mirror share × `scale` as its alpha
 * (`render/sky/surface`), always under `under` (a share of 0.5). The water writes under 1, so the
 * rain's splashes tell the two apart: they fall on the road and not on the water, which draws its
 * own rings. What blends over a texel (rain, snow, smoke, a tyre mark, a blob shadow) draws its alpha
 * toward 1, so the road's share fades under it and never turns into the water's. The scale is small,
 * so an actor's 2 reads as paving only behind 97% of cover; HalfFloat still holds the share to 1/64.
 */
export const PAVED_MARK = { scale: 1 / 16, under: 1 + 0.5 / 16 } as const

/** The GLSL of the share a texel of scene alpha `a` mirrors: the water's under 1, wet paving's just over it, none for the rest. */
const MIRROR_SHARE = /* glsl */ `
  float mirrorShare(float a) {
    return a < 1.0 ? min(1.0 - a, 1.0) : a < ${PAVED_MARK.under} ? (a - 1.0) / ${PAVED_MARK.scale} : 0.0;
  }
`

/** The switch's cell, which the post pass holds by reference: write `.value` only. */
export const makeReflections = () => ({ uWaterReflections: { value: false } })
/** One view's water-reflections switch. */
export type Reflections = ReturnType<typeof makeReflections>

/**
 * The march: at most `reach` texels a ray, a hit where the drawn surface stands in front of the ray
 * by under `thickness` m, and the mirror fading over the ray's last `fade` steps in the target. A
 * wall closes on a level ray by about 0.15–0.25 m a texel, so it is never stepped over. A ray
 * passing under a slab (a bridge's deck) goes behind the slab's drawn front first, so the deck
 * mirrors from its lower edge on the screen, a few texels below where the ray meets its underside.
 * The decks need no more than 1.5 m (the deck test mirrors them at 1.5 m as at 3 m); 3 m is what
 * the previews were judged with. A ray passing behind something nearer by more than that goes on
 * to what lies past it.
 */
const REFLECT = { reach: 256, thickness: 3, fade: 16 } as const

/**
 * A depth block, texels: as tall as pays on open sea, and narrow, so a trunk or a post keeps only its
 * own columns from being stepped over. A ray that drifts reads the block beside too, and marches a
 * texel a step where it drifts past that one. It clears a block's depths by `slack` m more than the
 * march asks, as a GPU may round the two sums apart: 41 of a 32-bit float's steps at 3,000 m, the
 * farthest depth drawn, where the sums can part by some 15.
 */
const BLOCK = { width: 2, height: 8, slack: 0.01 } as const

/** The blocks that cover a target of `size` texels, its edge cutting the last of them. */
export const blocksSize = (size: Vector2): Vector2 =>
  new Vector2(Math.ceil(size.x / BLOCK.width), Math.ceil(size.y / BLOCK.height))

/**
 * The texels sampled for water, `across` × `up` of them spread evenly over the target, and the depths
 * a water texel is taken to save with the blocks: 30, under what most rivers save (50 to 100) and the
 * sea (108), so a view with little water seldom pays for blocks it hardly uses.
 */
const SAMPLES = { across: 32, up: 18, saves: 30 } as const

const glsl = (v: number): string => v.toFixed(4)
/** The GLSL of `x` after `n` of the march's steps, each added on its own (`plus`). */
const steps = (x: string, n: number): string => (n === 0 ? x : `plus(${steps(x, n - 1)}, stride.x)`)

/**
 * The blocks' vertex stage: `vFrom`, the texel row the blocks are written from, off a few hundred
 * samples of the scene target's alpha. It lies a row of samples under the lowest water found, or at
 * the target's top (no block at all) where the water found would save fewer depths than the blocks
 * read. What the samples miss changes only the cost: a ray marches a texel a step where no block is
 * written.
 */
export const BLOCKS_VERTEX = /* glsl */ `
  uniform sampler2D tColor;
  uniform vec2 uRtSize;
  flat varying float vFrom;
${MIRROR_SHARE}
  void main() {
    vec2 apart = uRtSize / vec2(${glsl(SAMPLES.across)}, ${glsl(SAMPLES.up)});
    float water = 0.0, lowest = uRtSize.y;
    for (int y = 0; y < ${SAMPLES.up}; y++) {
      for (int x = 0; x < ${SAMPLES.across}; x++) {
        vec2 t = (vec2(x, y) + 0.5) * apart;
        if (mirrorShare(texelFetch(tColor, ivec2(t), 0).a) <= 0.0) continue;
        water++;
        lowest = min(lowest, max(t.y - apart.y, 0.0));
      }
    }
    float saved = water * apart.x * apart.y * ${glsl(SAMPLES.saves)};
    vFrom = saved > uRtSize.x * (uRtSize.y - lowest) ? lowest : uRtSize.y;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`

/** The blocks' fragment stage, once per block (`gl_FragCoord` is the block): its texels' nearest and farthest depth as the depth texture holds them, or 0 for a block under `vFrom`, which no ray steps over. */
export const BLOCKS_FRAGMENT = /* glsl */ `
  uniform highp sampler2D tDepth;
  uniform vec2 uRtSize;
  flat varying float vFrom;

  void main() {
    const ivec2 BLOCK = ivec2(${BLOCK.width}, ${BLOCK.height});
    ivec2 first = ivec2(gl_FragCoord.xy) * BLOCK, end = min(first + BLOCK, ivec2(uRtSize));
    gl_FragColor = vec4(0.0);
    if (float(end.y) <= vFrom) return;
    vec2 ends = vec2(1.0, 0.0);
    for (int y = first.y; y < end.y; y++) {
      for (int x = first.x; x < end.x; x++) {
        float d = texelFetch(tDepth, ivec2(x, y), 0).r;
        ends = vec2(min(ends.x, d), max(ends.y, d));
      }
    }
    gl_FragColor.rg = ends;
  }`

/**
 * The GLSL: the switch's uniform and `vec3 waterReflection(vec4 c, vec2 t)`, the scene colour of
 * target texel `t` (its alpha holding its mirror share) with what its reflected ray meets mixed in.
 * `tBlocks` is the depth blocks' target (`BLOCKS_FRAGMENT`). The including shader declares `tColor`,
 * `uRtSize`, `POST_GLSL`'s camera uniforms (`sky/post.ts`) and `DEPTH_GLSL`'s `depthOf`, `slopesAt`
 * and `normalOf` (`depth-effects.ts`).
 */
export const REFLECTIONS_GLSL = /* glsl */ `
  uniform bool uWaterReflections;
  uniform highp sampler2D tBlocks;
${MIRROR_SHARE}
  // a + b, rounded. The target is under 65,536 texels wide, so the XOR is with 0, but no compiler can know it: one that
  // may reorder sums would otherwise fold a run of these into a product, which rounds apart from the march.
  float plus(float a, float b) { return uintBitsToFloat(floatBitsToUint(a + b) ^ (uint(uRtSize.x) >> 16)); }

  vec3 waterReflection(vec4 c, vec2 t) {
    float share = mirrorShare(c.a);
    if (!uWaterReflections || share <= 0.0) return c.rgb;
    float d = depthOf(t);
    vec2 s = slopesAt(t, d);
    vec3 r = reflect(-uBack, normalOf(s));
    float surface = d + max(abs(s.x), abs(s.y));
    // The ray's move on the screen, m a metre along it; one down the screen mirrors what lies nearer the camera.
    vec2 screen = vec2(dot(r, uRight), dot(r, uUp));
    if (screen.y <= 0.0) return c.rgb;
    float along = max(abs(screen.x), screen.y);
    // A step: one texel along the screen's main axis, and the ray's depth it adds.
    vec2 stride = screen / along;
    float deeper = -dot(r, uBack) * uTexel / along;
    vec2 q = t + 0.5 + stride;
    bool blocks = screen.y >= abs(screen.x);
    for (int i = 2; i <= ${REFLECT.reach}; i++) {
      q += stride;
      if (q.x < 0.0 || q.x >= uRtSize.x || q.y >= uRtSize.y) break;
      if (blocks && int(q.y) % ${BLOCK.height} == 0) {
        // The ray at the block's last row, by the march's own additions: a product rounds otherwise, and the ray would
        // end a column from the texel the march meets. Its rows are whole steps, exact either way.
        vec2 last = vec2(${steps("q.x", BLOCK.height - 1)}, q.y + ${glsl(BLOCK.height - 1)} * stride.y);
        ivec2 at = ivec2(q) / ivec2(${BLOCK.width}, ${BLOCK.height});
        int beside = int(clamp(last.x, 0.0, uRtSize.x - 1.0)) / ${BLOCK.width};
        if (abs(beside - at.x) <= 1) {
          vec2 ends = texelFetch(tBlocks, at, 0).rg;
          // None written here, so none the ray enters next is worth a read.
          blocks = ends.x > 0.0;
          if (blocks && beside != at.x) {
            vec2 other = texelFetch(tBlocks, ivec2(beside, at.y), 0).rg;
            ends = vec2(min(ends.x, other.x), max(ends.y, other.y));
          }
          ends *= uDepthRange;
          float enters = surface + deeper * float(i), leaves = surface + deeper * float(i + ${BLOCK.height - 1});
          if (blocks && (max(enters, leaves) < ends.x - ${glsl(BLOCK.slack)} || min(enters, leaves) > ends.y + ${glsl(REFLECT.thickness + BLOCK.slack)})) {
            q = last;
            i += ${BLOCK.height - 1};
            continue;
          }
        }
      }
      float gap = surface + deeper * float(i) - depthOf(floor(q));
      if (gap >= 0.0 && gap < ${glsl(REFLECT.thickness)}) {
        // Steps left before the ray leaves the target, by its top or by the side it climbs toward.
        float side = stride.x < 0.0 ? q.x : uRtSize.x - q.x;
        float edge = min((uRtSize.y - q.y) / stride.y, side / max(abs(stride.x), 1e-4));
        return mix(c.rgb, texelFetch(tColor, ivec2(q), 0).rgb, share * clamp(edge / ${glsl(REFLECT.fade)}, 0.0, 1.0));
      }
    }
    return c.rgb;
  }
`
