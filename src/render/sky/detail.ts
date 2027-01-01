/**
 * Surface detail: what a face is made of, drawn on it. Each material code (`render/material-code`)
 * has a pattern, tile rows, courses of stone, worn plaster, flagstones, the grain of the ground,
 * leaf clumps, worked out in the lit shader from where the fragment is in the world. No texture, no light, and
 * nothing a pattern reads moves with the camera, so the view scrolls over it and never shimmers.
 *
 * A pattern is a few hard steps of the face's own colour, never a hue of its own, and lies under the weather:
 * `render/sky/surface` puts the wet, the puddles and the snow over it. Its smallest mark is
 * FINEST m wide, two texels at the walking zoom, and the marks that small fade as the view zooms out past them, so a turn or a zoom does not crawl.
 *
 * @module render/sky/detail
 */
import { Vector3 } from "three"

import { CODE } from "../material-code.ts"
import { glslFloat as num } from "./uniforms.ts"

/** The smallest mark of a pattern, m: the speckle every material takes. */
const FINEST = 0.125

/** The cells the patterns read: the graphics settings' switch (`applyGraphics`), and the view's own (`PixelView.render`). */
export const DETAIL_UNIFORMS = {
  /** Whether faces show what they are made of (the graphics settings' Surface detail). */
  uSurfaceDetail: { value: false },
  /** The scene target's corner, whole texels along the camera's right and up axes from the world's origin, and a texel's size, m. */
  uTexelCorner: { value: new Vector3(0, 0, 1) },
}

/**
 * GLSL for the vertex stage: a face's code, its own normal and a point of it, each flat over it. A
 * normal from derivatives would wobble along a face's edge.
 */
export const DETAIL_VERTEX_PARS = /* glsl */ `
attribute float code;
flat varying float vCode;
flat varying vec3 vFaceNormal;
#ifndef WEATHER_TREE
flat varying vec3 vFacePoint;
#endif
`

/** After `begin_vertex`: the trees have no use for the point, so they hand none on. */
export const DETAIL_VERTEX = /* glsl */ `
vCode = code;
vFaceNormal = normal;
#ifndef WEATHER_TREE
vFacePoint = (modelMatrix * vec4(position, 1.0)).xyz;
#endif
`

/** GLSL for the fragment stage, after the weather's helpers (`weatherLattice`, `weatherNoise`). */
export const DETAIL_FRAGMENT_PARS = /* glsl */ `
uniform bool uSurfaceDetail;
uniform vec3 uTexelCorner;
flat varying float vCode;
flat varying vec3 vFaceNormal;
#ifndef WEATHER_TREE
flat varying vec3 vFacePoint;
#endif

// Where this fragment is in the world. On what stands still it is worked out from its texel's whole number and the face's plane:
// the same texel of the world gives the same bits wherever the view is, where the rasterizer's own varying drifts by a few
// hundredths of a millimetre as the view scrolls and now and then tips a texel over a mark's edge.
vec3 detailPoint() {
  #ifdef WEATHER_TREE
    return vWeatherWorld;
  #else
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec2 texel = (gl_FragCoord.xy + uTexelCorner.xy) * uTexelCorner.z;
    vec3 at = right * texel.x + up * texel.y;
    return at + back * (dot(vFacePoint - at, vFaceNormal) / dot(back, vFaceNormal));
  #endif
}

// A running bond of blocks \`size\` m along and up, q in m: each a shade of its own, in [-1, 1).
float detailBond(vec2 q, vec2 size, float seed) {
  float row = floor(q.y / size.y);
  float shift = 0.5 * mod(row, 2.0) + 0.3 * weatherLattice(vec2(row, seed));
  return weatherLattice(vec2(floor(q.x / size.x + shift), row + 31.0 * seed));
}

// Broad patches of \`cell\` m, each with a crisp, ragged edge: -1 worn dark, 1 bleached, 0 between.
float detailPatch(vec2 q, float cell) {
  float w = weatherNoise(q, cell) + 0.4 * weatherNoise(q + 17.0, 0.25 * cell);
  return w > 0.4 ? 1.0 : w < -0.4 ? -1.0 : 0.0;
}

// How much lighter or darker than its own colour a face made of \`code\`, its normal n, is at the world point p.
float surfaceDetail(int code, vec3 p, vec3 n) {
  // Along the face and up it where it stands, the map's plane where it lies.
  bool stands = abs(n.y) < 0.5;
  vec2 down = length(n.xz) > 0.02 ? normalize(n.xz) : vec2(0.0, 1.0);
  vec2 along = vec2(-down.y, down.x);
  vec2 q = stands ? vec2(dot(p.xz, along), p.y) : p.xz;
  // What is a texel wide or less at this zoom is gone: it would crawl as the view turns.
  float fine = smoothstep(1.0, 2.0, ${num(FINEST)} / uTexelCorner.z);
  float speck = fine * weatherLattice(floor(q * ${num(1 / FINEST)}) + 101.0);
  // The ground lies foreshortened by half in the 30° view.
  float grain = smoothstep(1.0, 2.0, (stands ? 0.25 : 0.125) / uTexelCorner.z) * weatherLattice(floor(q * 4.0) + 211.0);
  if (code == ${CODE.clay} || code == ${CODE.sheet}) {
    // Down the slope and across it.
    vec2 s = vec2(dot(p.xz, along), dot(p.xz, down));
    if (code == ${CODE.sheet}) {
      float seam = s.x / 0.75;
      return (fract(seam) < 0.25 ? 0.86 : 1.02) * (1.0 + 0.05 * weatherLattice(vec2(floor(seam), floor(s.y / 2.5))) + 0.05 * detailPatch(s, 2.0) + 0.02 * speck);
    }
    float column = s.x / 0.4;
    float row = s.y / 0.5 + 0.5 * mod(floor(column), 2.0);
    float tile = weatherLattice(vec2(floor(column), floor(row)));
    // The rows' channels, one in six texels on foot, would beat against the texels seen from a fast car.
    float rows = smoothstep(2.0, 5.0, 0.4 / uTexelCorner.z);
    return (1.0 + rows * (fract(column) < 0.35 ? -0.18 : 0.05)) * (1.0 - fine * (fract(row) > 0.75 ? 0.08 : 0.0)) * (1.0 + 0.12 * tile + 0.06 * detailPatch(p.xz, 2.5) + 0.03 * speck);
  }
  if (code == ${CODE.slab}) {
    vec2 s = vec2(dot(p.xz, along), dot(p.xz, down));
    return (1.0 - fine * (fract(s.y / 0.5) > 0.75 ? 0.15 : 0.0)) * (1.0 + 0.15 * detailBond(s, vec2(0.7, 0.5), 3.0) + 0.05 * grain + 0.03 * speck);
  }
  if (code == ${CODE.stone}) return 1.0 + 0.15 * detailBond(q, vec2(0.6, 0.32), 5.0) + 0.05 * grain + 0.03 * speck;
  if (code == ${CODE.plaster}) return 1.0 + 0.07 * detailPatch(q * vec2(1.0, 1.4), 2.2) + 0.02 * grain + 0.02 * speck;
  if (code == ${CODE.paving}) return 1.0 + 0.1 * detailBond(q, vec2(0.75, 0.5), 7.0) + 0.04 * grain + 0.03 * speck;
  if (code == ${CODE.asphalt}) return 1.0 + 0.06 * detailPatch(q, 3.5) + 0.05 * grain + 0.04 * speck;
  if (code == ${CODE.gravel}) return 1.0 + 0.06 * detailPatch(q, 3.0) + 0.1 * grain + 0.07 * speck;
  if (code == ${CODE.earth}) return 1.0 + 0.07 * detailPatch(q, 3.0) + 0.06 * grain + 0.04 * speck;
  if (code == ${CODE.grass}) return 1.0 + 0.07 * detailPatch(q, 3.5) + 0.08 * grain + 0.05 * speck;
  if (code == ${CODE.rock}) return 1.0 + 0.1 * detailPatch(q * vec2(1.0, 2.0), 2.5) + 0.08 * grain + 0.04 * speck;
  // Leaves: clumps the size of a bough, and tufts on them, in the round.
  vec3 tuft = floor(p * 3.2), bough = floor(p * 1.1);
  return 1.0 + 0.2 * weatherLattice(tuft.xz + tuft.y * vec2(157.0, 113.0)) + 0.14 * weatherLattice(bough.xz + bough.y * vec2(71.0, 37.0)) + 0.05 * speck;
}
`

/** At the start of a lit ground variant's weather: the pattern of what the ground there is made of (`groundCode`), under the wet and the snow. Code 0 is plain, as is a mesh with no codes of its own; the windows' codes have their own look (`render/sky/windows`). */
export const DETAIL_FRAGMENT = /* glsl */ `
if (uSurfaceDetail && groundCode > 0.5 && groundCode < ${num(CODE.glass - 0.5)}) diffuseColor.rgb *= surfaceDetail(int(groundCode + 0.5), detailPoint(), vFaceNormal);
`
