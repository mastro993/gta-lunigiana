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
 *   (`REFLECT.reach` at most, in the tuned picture's texels, and never past the target), meeting the first drawn surface that
 *   stands in front of the ray by less than `REFLECT.thickness` m; one further in front is something
 *   nearer the camera that the ray passes behind. What the ray meets is mirrored as the scene drew
 *   it, before the outlines and the atmosphere, which then mark the water texel as any other. A ray
 *   that meets nothing leaves the water as drawn: the sky is never on screen, and the water's own
 *   colour already holds its light.
 * - The skip: over open water almost no ray meets anything, so before the post pass a pass writes the
 *   nearest and the farthest depth of each block of `BLOCK` texels, low and tall. A ray at a block's
 *   first row steps over it whole where every texel of it lies behind the ray, or over
 *   `REFLECT.thickness` m in front of it: the march can meet nothing there, so the frame stays the
 *   one-texel march's to the byte.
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

/**
 * The march, tuned on a picture 270 texels tall (`PixelView.tuned` of 1): at most `reach` texels a
 * ray (32 m on foot), a hit where the drawn surface stands in front of the ray by under `thickness`
 * m, and the mirror fading over the ray's last `fade` steps in the target. A finer picture takes
 * `tuned` times the texels of both, so the mirror keeps its metres (`mirrorReach`). A
 * wall closes on a level ray by about 0.15–0.25 m a texel, so it is never stepped over. A ray
 * passing under a slab (a bridge's deck) goes behind the slab's drawn front first, so the deck
 * mirrors from its lower edge on the screen, a few texels below where the ray meets its underside.
 * The decks need no more than 1.5 m (the deck test mirrors them at 1.5 m as at 3 m); 3 m is what
 * the previews were judged with. A ray passing behind something nearer by more than that goes on
 * to what lies past it.
 */
const REFLECT = { reach: 256, thickness: 3, fade: 16 } as const

/**
 * The switch's cell and the march's reach and fade in texels, which the post pass holds by
 * reference: `uWaterReflections` is the switch (`applyGraphics`), the others `mirrorReach`'s.
 */
export const makeReflections = () => ({
  uWaterReflections: { value: false },
  uReflectReach: { value: REFLECT.reach as number },
  uReflectFade: { value: REFLECT.fade as number },
})
/** One view's water-reflections switch and march. */
export type Reflections = ReturnType<typeof makeReflections>

/** Sets `on`'s march for a picture of `tuned` texels to the tuned one's (`PixelView.tuned`): as many metres as there. */
export const mirrorReach = (on: Reflections, tuned: number): void => {
  on.uReflectReach.value = Math.round(REFLECT.reach * tuned)
  on.uReflectFade.value = REFLECT.fade * tuned
}

/**
 * The depth blocks, texels: narrow, so a trunk or a post keeps only its own columns from being stepped
 * over; `low`, so a ray soon stands at a block's first row, and `tall`, a whole number of low ones, as
 * tall as pays on open sea. A ray clears a block's depths by `slack` m more than the march asks, as a
 * GPU may round the two sums apart: 41 of a 32-bit float's steps at 3,000 m, the farthest depth drawn,
 * where the sums can part by some 15. It clears the columns `drift` texels past where one product puts
 * it: the march's own sums round a step at a time, and `REFLECT.reach` of them, each a float further off
 * than it need be, part from the product by 0.09 at most on a target under 4,096 texels wide. The
 * error grows with the steps, so the 640 of the tallest picture's march (675 texels, `tuned` 2.5)
 * take 0.25, worked out from the 256's and not measured.
 */
const BLOCK = { width: 2, low: 4, tall: 32, slack: 0.01, drift: 0.25 } as const

/** The blocks' target for a target of `size` texels, whose edge cuts the last blocks: the low blocks' rows, then the tall ones'. */
export const blocksSize = (size: Vector2): Vector2 =>
  new Vector2(
    Math.ceil(size.x / BLOCK.width),
    Math.ceil(size.y / BLOCK.low) + Math.ceil(size.y / BLOCK.tall),
  )

const glsl = (v: number): string => v.toFixed(4)
/** The GLSL of the low blocks' rows in the blocks' target, which the tall ones' stand over. */
const LOW_ROWS = `(int(uRtSize.y) + ${BLOCK.low - 1}) / ${BLOCK.low}`

/**
 * The blocks' pass, once per block (`gl_FragCoord` is the block): its texels' nearest and farthest
 * depth as the depth texture holds them. It reads the scene's depth here and nothing in its vertex
 * stage: a vertex stage that reads what the scene pass drew waits for all of it, which cost every
 * frame 0.2 ms on an M5 Pro.
 */
export const BLOCKS_FRAGMENT = /* glsl */ `
  uniform highp sampler2D tDepth;
  uniform vec2 uRtSize;

  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    int lows = ${LOW_ROWS};
    bool tall = at.y >= lows;
    if (tall) at.y -= lows;
    ivec2 block = ivec2(${BLOCK.width}, tall ? ${BLOCK.tall} : ${BLOCK.low});
    ivec2 first = at * block, end = min(first + block, ivec2(uRtSize));
    vec2 ends = vec2(1.0, 0.0);
    for (int y = first.y; y < end.y; y++) {
      for (int x = first.x; x < end.x; x++) {
        float d = texelFetch(tDepth, ivec2(x, y), 0).r;
        ends = vec2(min(ends.x, d), max(ends.y, d));
      }
    }
    gl_FragColor = vec4(ends, 0.0, 1.0);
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
  uniform int uReflectReach;
  uniform float uReflectFade;
  uniform highp sampler2D tBlocks;

  // The share a texel of scene alpha a mirrors: the water's under 1, wet paving's just over it, none for the rest.
  float mirrorShare(float a) {
    return a < 1.0 ? min(1.0 - a, 1.0) : a < ${PAVED_MARK.under} ? (a - 1.0) / ${PAVED_MARK.scale} : 0.0;
  }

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
    q.y += stride.y;
    // The steps q.x still owes, and what the ray tries to step over next: 2 a tall block, 1 a low one, 0 the texel.
    int owed = 1, most = screen.y >= abs(screen.x) ? 2 : 0, level = most;
    for (int i = 2; i <= uReflectReach && q.y < uRtSize.y;) {
      if (level == 2 && int(q.y) % ${BLOCK.tall} != 0) level = 1;
      if (level == 1 && int(q.y) % ${BLOCK.low} != 0) level = 0;
      if (level > 0) {
        int rows = level == 2 ? ${BLOCK.tall} : ${BLOCK.low};
        // The columns the ray may cross in the block, near enough by a product.
        float enter = q.x + float(owed) * stride.x, leave = enter + float(rows - 1) * stride.x;
        vec2 span = vec2(min(enter, leave) - ${glsl(BLOCK.drift)}, max(enter, leave) + ${glsl(BLOCK.drift)});
        ivec2 across = ivec2(clamp(span, 0.0, uRtSize.x - 1.0)) / ${BLOCK.width};
        if (across.y - across.x <= 1) {
          int row = int(q.y) / rows + (level == 2 ? ${LOW_ROWS} : 0);
          vec2 ends = texelFetch(tBlocks, ivec2(across.x, row), 0).rg;
          if (across.y != across.x) {
            vec2 other = texelFetch(tBlocks, ivec2(across.y, row), 0).rg;
            ends = vec2(min(ends.x, other.x), max(ends.y, other.y));
          }
          // A browser that renders to no 32-bit floats wrote none: every ray marches a texel a step.
          if (ends.x <= 0.0) most = 0;
          ends *= uDepthRange;
          float enters = surface + deeper * float(i), leaves = surface + deeper * float(i + rows - 1);
          if (most > 0 && (max(enters, leaves) < ends.x - ${glsl(BLOCK.slack)} || min(enters, leaves) > ends.y + ${glsl(REFLECT.thickness + BLOCK.slack)})) {
            q.y += float(rows) * stride.y;
            owed += rows;
            i += rows;
            level = most;
            continue;
          }
        }
        level--;
        continue;
      }
      // Added one by one, as a march of a texel a step rounds: a product would end the ray a column from the texel it meets.
      for (; owed > 0; owed--) q.x = plus(q.x, stride.x);
      if (q.x < 0.0 || q.x >= uRtSize.x) break;
      float gap = surface + deeper * float(i) - depthOf(floor(q));
      if (gap >= 0.0 && gap < ${glsl(REFLECT.thickness)}) {
        // Steps left before the ray leaves the target, by its top or by the side it climbs toward.
        float side = stride.x < 0.0 ? q.x : uRtSize.x - q.x;
        float edge = min((uRtSize.y - q.y) / stride.y, side / max(abs(stride.x), 1e-4));
        return mix(c.rgb, texelFetch(tColor, ivec2(q), 0).rgb, share * clamp(edge / uReflectFade, 0.0, 1.0));
      }
      q.y += stride.y;
      owed++;
      i++;
      level = most;
    }
    return c.rgb;
  }
`
