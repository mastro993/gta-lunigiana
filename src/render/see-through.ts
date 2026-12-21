/**
 * The see-through cut: while the world hides the player, a circle round them on screen opens, and
 * the world inside it that stands between them and the camera is not drawn, as Baldur's Gate 3 and
 * Divinity: Original Sin 2 cut round their characters (`SeeThrough` in `sightline.ts` opens and
 * shuts it). Buildings, bridges and tree crowns are cut above the player's feet, so their walls
 * stand as stubs round the ground the player walks on, as in The Sims' cutaway. The terrain, the
 * roads and the water are cut only nearer the camera than where the player's sight line first meets
 * the terrain: a hill that hides the player goes, while the ground between them and the hill stays,
 * and while no terrain hides them none is cut. In a road tunnel, and over one the player is heading
 * into, the circle stands over its bore and everything over its floor between its mouths goes, near
 * or far, so its road, its traffic and the walls' stubs show inside the hill. Where the cut leaves
 * nothing drawn, inside a hill, the hill's rock shows (`CUT_ROCK_GLSL`). The edge is hard: the
 * outline pass draws a crisp ring round the hole. The shadow pass draws the whole world, so the cut
 * moves no shadow. Every material reads the cut from the shared `CUT_UNIFORMS` cells, and each
 * variant's rule is a `#define` fixed at compile time, so opening the cut recompiles nothing.
 *
 * @module render/see-through
 */
import { Vector3, Vector4 } from "three"

/** Buildings, bridges and trees are cut only this many metres above the player's feet, and in a tunnel everything this far over its floor: their walls stand as stubs. */
export const ABOVE_FEET = 0.4

/** The cut's uniform cells, held by reference by every material it cuts: write `.value`, never replace the objects. */
export const CUT_UNIFORMS = {
  /** The middle of the player's body, three space. */
  uCutCentre: { value: new Vector3() },
  /** Render y of the player's feet. */
  uCutFeet: { value: 0 },
  /** The cut's radius on screen, m: 0 while it is shut. */
  uCutRadius: { value: 0 },
  /** How far nearer the camera than the player's middle the terrain, roads and water are cut, m: far off while no terrain hides them. */
  uCutGround: { value: 1e6 },
  /**
   * In a road tunnel, its floor under the cut, three space: everything at p with
   * dot(xyz, p) + w > 0 (ABOVE_FEET over the floor) goes, near or far, along `uCutAlong`'s stretch.
   * (0, 0, 0, −1) out of every tunnel: nothing.
   */
  uCutFloor: { value: new Vector4(0, 0, 0, -1) },
  /** The stretch of the floor's cut, between the tunnel's mouths: where x·p.x + y·p.z (along its level way, three x and z) lies from z to w; empty (z > w) out of every tunnel. */
  uCutAlong: { value: new Vector4(1, 0, 1, 0) },
}

/** `uCutFloor` and `uCutAlong` out of every tunnel: no floor to cut over. */
export const NO_FLOOR = { floor: new Vector4(0, 0, 0, -1), along: new Vector4(1, 0, 1, 0) } as const

/**
 * GLSL for a fragment shader that defines `CUT_ABOVE` or `CUT_GROUND`: `cutAway(at, y)` says
 * whether the fragment at view-space `at`, render y `y`, is cut. It is cut when it lies within
 * the radius of the player on screen and, in a road tunnel, over its floor between its mouths
 * (`uCutFloor`, `uCutAlong`), near or far; else when it lies nearer the camera than the player and
 * above their feet (`CUT_ABOVE`) or more than `uCutGround` m nearer (`CUT_GROUND`). The orthographic
 * view's x and y are metres on the screen plane, and its z grows toward the camera; the camera
 * turns and moves but never scales, so three space is `(at − t) · R` for the view's rotation R and
 * translation t.
 */
export const CUT_GLSL = /* glsl */ `
uniform vec3 uCutCentre;
uniform float uCutFeet;
uniform float uCutRadius;
uniform float uCutGround;
uniform vec4 uCutFloor;
uniform vec4 uCutAlong;
bool cutAway(vec3 at, float y) {
  if (uCutRadius <= 0.0) return false;
  vec3 centre = (viewMatrix * vec4(uCutCentre, 1.0)).xyz;
  vec2 off = at.xy - centre.xy;
  if (dot(off, off) > uCutRadius * uCutRadius) return false;
  vec3 world = (at - viewMatrix[3].xyz) * mat3(viewMatrix);
  float along = dot(uCutAlong.xy, world.xz);
  if (along >= uCutAlong.z && along <= uCutAlong.w && dot(uCutFloor.xyz, world) + uCutFloor.w > 0.0)
    return true;
  if (at.z <= centre.z) return false;
  #ifdef CUT_GROUND
    return at.z - centre.z > uCutGround;
  #else
    return y > uCutFeet + ${ABOVE_FEET.toFixed(2)};
  #endif
}
`

/**
 * GLSL for the post pass, which declares the camera's uniforms (`POST_GLSL`), `uRtSize` and
 * `uDepthRange`: `cutRock(t, d)` says whether target texel `t`, at depth-buffer distance `d` (m), is
 * the hill's rock: within the cut where nothing is drawn, as the hill over a tunnel is cut away and
 * nothing lies under it.
 */
export const CUT_ROCK_GLSL = /* glsl */ `
uniform vec3 uCutCentre;
uniform float uCutRadius;
bool cutRock(vec2 t, float d) {
  if (uCutRadius <= 0.0 || d < uDepthRange - 1.0) return false;
  vec3 c = uCutCentre - uCamPos;
  vec2 off = (t + 0.5 - 0.5 * uRtSize) * uTexel - vec2(dot(c, uRight), dot(c, uUp));
  return dot(off, off) <= uCutRadius * uCutRadius;
}
`
