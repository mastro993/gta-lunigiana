/**
 * Water reflections (a graphics switch, High and Ultra): banks, bridges, houses and boats mirrored
 * in the sea, lakes and rivers, worked out in the post pass from the frame itself (`pipeline.ts`).
 *
 * - The water marks how much it mirrors in the scene target's alpha (`render/sky/water-shader`):
 *   every other opaque material writes 1, and smoke or rain blended over the water raises it, so
 *   less mirrors under them; a lamp beam adds its light and leaves it. A texel mirrors `1 − alpha`
 *   of what its reflected ray meets.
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
 * - The mirror fades over the ray's last `REFLECT.fade` steps before it would leave the target, by
 *   its top or by the side it climbs toward, so what scrolls off the screen leaves the water
 *   gradually. Level water's ray climbs its own column, so only the top fades it: what it meets
 *   leaves by a side with the water. Off, the pass taps nothing (a uniform the whole frame shares,
 *   so the switch compiles nothing), and the margin never grows for it.
 *
 * @module render/reflections
 */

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

const glsl = (v: number): string => v.toFixed(4)

/**
 * The GLSL: the switch's uniform and `vec3 waterReflection(vec4 c, vec2 t)`, the scene colour of
 * target texel `t` (its alpha the water's mirror share) with what its reflected ray meets mixed in.
 * The including shader declares `tColor`, `uRtSize`, `POST_GLSL`'s camera uniforms (`sky/post.ts`)
 * and `DEPTH_GLSL`'s `depthOf`, `slopesAt` and `normalOf` (`depth-effects.ts`).
 */
export const REFLECTIONS_GLSL = /* glsl */ `
  uniform bool uWaterReflections;

  vec3 waterReflection(vec4 c, vec2 t) {
    float share = clamp(1.0 - c.a, 0.0, 1.0);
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
    for (int i = 2; i <= ${REFLECT.reach}; i++) {
      q += stride;
      if (q.x < 0.0 || q.x >= uRtSize.x || q.y >= uRtSize.y) break;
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
