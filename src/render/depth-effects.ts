/**
 * The post pass's effects read from the depth texture besides its outlines (`pipeline.ts`): ambient
 * occlusion and edge highlights over normals from depth, each behind its graphics switch, a uniform
 * the whole frame shares (`applyGraphics`), so turning one on or off compiles nothing and an effect
 * that is off taps no texture.
 *
 * - Normals from depth: the orthographic camera puts a texel's neighbour `texel` m along the
 *   camera's right (or up) and its depth difference behind it, so a face of depth slopes sx and sy
 *   per texel has the normal right · sx + up · sy + back · texel, toward the camera. Flat shading
 *   makes each face one plane: on each axis the slope comes from the side whose two texels continue
 *   the texel's own plane (predict its depth best), so a crease or an outline never bends it.
 * - Ambient occlusion: the share of a fixed set of points over the face (`kernel`, out to
 *   `AO.radius` m) that something drawn hides, darkening the texel in hard steps. No noise: the
 *   points are laid in the face's own frame, so a texel's shade depends only on the world's texels
 *   round it, which the snapped camera keeps still as the view scrolls.
 * - Edge highlights: a one-texel light line along convex creases, on the side whose face turns more
 *   toward the camera, up and right, so a slanted crease keeps its line on one side.
 *
 * @module render/depth-effects
 */

/** The switches' cells, which the post pass holds by reference: write `.value` only. */
export const makeDepthEffects = () => ({
  uAmbientOcclusion: { value: false },
  uEdgeHighlights: { value: false },
})
/** One view's depth-effect switches. */
export type DepthEffects = ReturnType<typeof makeDepthEffects>

/**
 * Ambient occlusion: the kernel's points reach `radius` m from the texel; a drawn surface hides one
 * when it lies in front of it by more than `bias` m (plus half a texel's depth slope, the rounding
 * of the point to a texel) and less than `range` m (past that it is something nearer the camera,
 * not what shades the texel). A share hidden of `steps[i]` or more darkens the texel to
 * `shades[i]`.
 */
const AO = {
  radius: 1,
  bias: 0.05,
  range: 1,
  steps: [0.15, 0.35],
  shades: [0.82, 0.66],
  /** Points on two shells, 8 each round the normal, `[share of the radius, elevation over the face in degrees]`, the outer turned half a step. */
  shells: [
    [0.5, 50],
    [1, 30],
  ],
} as const

/** The kernel's points in the face's frame: x and y along the face, z along its normal. */
const kernel = AO.shells.flatMap(([r, elevation], shell) =>
  Array.from({ length: 8 }, (_, i) => {
    const a = ((i + shell / 2) * Math.PI) / 4,
      e = (elevation * Math.PI) / 180
    return [r * Math.cos(e) * Math.cos(a), r * Math.cos(e) * Math.sin(a), r * Math.sin(e)]
  }),
)

/** Edge highlights: a neighbour's face turned over `crease` (the cosine between the normals) and falling more than `fall` m behind the texel's plane makes a convex crease, lit by `lift`. */
const EDGE = { crease: 0.88, fall: 0.005, lift: 1.35 } as const

/**
 * The farthest texel the effects `on` read beside the one they shade at `texelsPerMetre`: the
 * occlusion's radius (past the 2 its own normal reads at every zoom), the 3 a neighbour's normal
 * reaches for the edge highlights, 0 with both off.
 */
export const depthReach = (on: DepthEffects, texelsPerMetre: number): number =>
  Math.max(
    on.uAmbientOcclusion.value ? Math.ceil(AO.radius * texelsPerMetre) : 0,
    on.uEdgeHighlights.value ? 3 : 0,
  )

const glsl = (v: number): string => v.toFixed(4)

/**
 * The GLSL: the switches' uniforms and `vec3 depthEffects(vec3 c, vec2 t, bool outlined)`, the
 * linear colour `c` of target texel `t` with edge highlights (not on a texel the outlines darkened)
 * and ambient occlusion. The including shader declares `tDepth`, `uDepthRange`, `uOutlineMetres` and
 * `POST_GLSL`'s camera uniforms (`sky/post.ts`).
 */
export const DEPTH_GLSL = /* glsl */ `
  uniform bool uAmbientOcclusion;
  uniform bool uEdgeHighlights;

  // The depth at target texel t, fetched whole rather than through the outlines' depthAt, so the outlines' and the
  // atmosphere's arithmetic compiles to what it did before these effects (a texel flipped its outline otherwise).
  float depthOf(vec2 t) { return texelFetch(tDepth, ivec2(t), 0).r * uDepthRange; }

  const vec3 AO_KERNEL[${kernel.length}] = vec3[${kernel.length}](
    ${kernel.map((p) => `vec3(${p.map(glsl).join(", ")})`).join(",\n    ")});

  // The depth slope per texel at texel t (depth d) along axis a, from the side whose two texels predict d best.
  float slopeAt(vec2 t, vec2 a, float d) {
    float b1 = depthOf(t - a), b2 = depthOf(t - 2.0 * a), f1 = depthOf(t + a), f2 = depthOf(t + 2.0 * a);
    return abs(2.0 * b1 - b2 - d) < abs(2.0 * f1 - f2 - d) ? d - b1 : f1 - d;
  }
  vec2 slopesAt(vec2 t, float d) { return vec2(slopeAt(t, vec2(1.0, 0.0), d), slopeAt(t, vec2(0.0, 1.0), d)); }
  // The face's normal (three space, toward the camera) of depth slopes s.
  vec3 normalOf(vec2 s) { return normalize(uRight * s.x + uUp * s.y + uBack * uTexel); }

  // Whether texel t (depth d, normal n) is the lit side of a convex crease: a neighbour across no depth edge whose face
  // turns away by more than the crease and falls behind t's plane, its own face turned less toward the camera, up and right.
  bool onCrease(vec2 t, float d, vec3 n) {
    vec3 lit = uRight + uUp + uBack;
    for (int i = 0; i < 4; i++) {
      vec2 a = i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(-1.0, 0.0) : i == 2 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
      float dk = depthOf(t + a);
      vec3 across = (uRight * a.x + uUp * a.y) * uTexel - uBack * (dk - d);
      // Most neighbours lie on the texel's own face: their normal's eight taps wait for one that falls behind it.
      if (abs(dk - d) > uOutlineMetres || dot(across, n) >= -${glsl(EDGE.fall)}) continue;
      vec3 nk = normalOf(slopesAt(t + a, dk));
      if (dot(n, nk) < ${glsl(EDGE.crease)} && dot(n, lit) > dot(nk, lit)) return true;
    }
    return false;
  }

  // The share of AO_KERNEL's points over texel t (depth d, slopes s, normal n) that a drawn surface hides.
  float occlusionAt(vec2 t, float d, vec2 s, vec3 n) {
    vec3 side = normalize(cross(abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n));
    vec3 along = cross(n, side);
    float bias = ${glsl(AO.bias)} + 0.5 * (abs(s.x) + abs(s.y));
    float hidden = 0.0;
    for (int i = 0; i < ${kernel.length}; i++) {
      vec3 o = (side * AO_KERNEL[i].x + along * AO_KERNEL[i].y + n * AO_KERNEL[i].z) * ${glsl(AO.radius)};
      float gap = d - dot(o, uBack) - depthOf(floor(t + 0.5 + vec2(dot(o, uRight), dot(o, uUp)) / uTexel));
      hidden += step(bias, gap) * step(gap, ${glsl(AO.range)});
    }
    return hidden / ${glsl(kernel.length)};
  }

  vec3 depthEffects(vec3 c, vec2 t, bool outlined) {
    if (!(uAmbientOcclusion || uEdgeHighlights)) return c;
    float d = depthOf(t);
    // Nothing drawn (the clear colour) has no face.
    if (d > uDepthRange - 1.0) return c;
    vec2 s = slopesAt(t, d);
    vec3 n = normalOf(s);
    if (uEdgeHighlights && !outlined && onCrease(t, d, n)) c *= ${glsl(EDGE.lift)};
    if (uAmbientOcclusion) {
      float o = occlusionAt(t, d, s, n);
      c *= o < ${glsl(AO.steps[0])} ? 1.0 : o < ${glsl(AO.steps[1])} ? ${glsl(AO.shades[0])} : ${glsl(AO.shades[1])};
    }
    return c;
  }
`
