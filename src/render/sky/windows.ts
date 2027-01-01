/**
 * The windows by day: a shadow one texel wide under each one's head and down the jamb the sun stands
 * behind, so it reads as set in its wall, glass that holds a share of the sky's colour, and a glint
 * where the sun mirrors in it (`render/sky/shine`). What a window's face is comes from its code
 * (`render/material-code`): a pane, a shutter or an empty opening, or a rose's glass level with its
 * wall. All of it fades with the day: at night a window is as its builder coloured it. Every graphics
 * preset draws it, as only the glint has a switch, Shine's.
 *
 * No vertex carries where in its window it stands. A wall's quad (`panel` in
 * `render/buildings/walls`) ends each of its two triangles on its head, one at each jamb, and GLSL
 * ES takes a flat varying from a triangle's last vertex, so `vFacePoint` is the corner the shadow
 * runs from.
 *
 * @module render/sky/windows
 */
import { CODE } from "../material-code.ts"
import { glslFloat as num } from "./uniforms.ts"

/** TUNED by eye (2027-01-01): the share of a face's colour its reveal's shadow takes, and of the sky's radiance its glass shows, in the sky's streaks and between them. */
const REVEAL = 0.5
const SKY_HELD = { streak: 0.31, between: 0.18 } as const
/** The streaks of sky slant down the panes, a broad one and a thin one beside it, each pair `every` m from the next along the wall or up it: where each starts and ends, a share of that. */
const STREAK = { every: 2.3, broad: 0.34, thin: [0.42, 0.52] } as const
/** TUNED by eye (2027-01-01): the share of the streak pairs that show no sky, so a long front's panes differ and about a third are plain. The sun still glints there. */
const PLAIN = 0.38
/** The thin streak's width along the wall, m. */
const THIN = (STREAK.thin[1] - STREAK.thin[0]) * STREAK.every
/** How far along the wall the sun stands, of a unit, before the jamb on its side throws a shadow: square to the wall it throws none. */
const ASIDE = 0.2
/** How far a roller shutter stands out from the pane under it, m (`OUT` in `render/buildings/doors`): seen from above, its foot hides the top of the pane. */
export const LIP = 0.03

/** GLSL for the fragment stage, after the detail's (`detailPoint`), Shine's and the lights' declarations. */
export const WINDOW_FRAGMENT_PARS = /* glsl */ `
uniform float uNight;
// The streak of its glass this fragment lies in, counted along the wall, and its window's head (the rose's its rim).
vec2 windowStreak = vec2(0.0);

// Whether the world point p of a window's face lies in its reveal's shadow: the first texel in sight under its head, or beside its jamb toward the sun.
bool windowReveal(vec3 p, vec3 along) {
  float texel = uTexelCorner.z;
  float hidden = vCode > ${num(CODE.shaded - 0.5)} && vCode < ${num(CODE.shaded + 0.5)} ? ${num(LIP)} * viewMatrix[1][2] / dot(vFaceNormal, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) : 0.0;
  if ((vFacePoint.y - hidden - p.y) * viewMatrix[1][1] < texel) return true;
  vec3 wall = mat3(viewMatrix) * along;
  float aside = dot(directionalLights[0].direction, wall);
  float off = dot(p - vFacePoint, along);
  return abs(aside) > ${num(ASIDE)} && off * aside <= 0.0 && abs(off * wall.x) < texel;
}
`

/** Before the weather's surface block: the reveal's shadow on the face's colour, the sky in its glass, and how the glass shines. */
export const WINDOW_FRAGMENT = /* glsl */ `
if (vCode > ${num(CODE.glass - 0.5)}) {
  float day = 1.0 - uNight;
  vec3 at = detailPoint();
  vec3 along = vec3(vFaceNormal.z, 0.0, -vFaceNormal.x);
  if (vCode > ${num(CODE.pane - 0.5)} && windowReveal(at, along)) diffuseColor.rgb *= 1.0 - ${num(REVEAL)} * day;
  else if (vCode < ${num(CODE.inset - 0.5)}) {
    float s = dot(at, along);
    float pair = (s + at.y) / ${num(STREAK.every)};
    float slant = fract(pair);
    // On a wall seen edge-on, or from far off, the thin one is gone: a texel wide or less, it would crawl as the view turns.
    bool thin = abs(dot(along, vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]))) * ${num(THIN / 1.5)} > uTexelCorner.z;
    bool broad = slant < ${num(STREAK.broad)};
    bool streak = broad || (thin && slant > ${num(STREAK.thin[0])} && slant < ${num(STREAK.thin[1])});
    // A rose is a fan, whose triangles end at any height.
    float row = vCode < ${num(CODE.pane - 0.5)} ? 0.0 : floor(vFacePoint.y * 4.0);
    windowStreak = vec2(2.0 * floor(pair) + (broad ? 0.0 : 1.0), row);
    // By the pair and the window's row, which both of a pane's triangles agree on: nothing tells the whole pane.
    bool sky = streak && weatherLattice(vec2(floor(pair), row) + vec2(4001.0, 6007.0)) > ${num(2 * PLAIN - 1)};
    totalEmissiveRadiance += uSkyColour * ((sky ? ${num(SKY_HELD.streak)} : ${num(SKY_HELD.between)}) * day);
    // The sun lights whole streaks, each where its own tilt mirrors it, and leaves the glass between them.
    shineGloss = streak ? day : 0.0;
    // The sun alone: lamps and headlights, added before it, glint in no pane (the key light's loop sets this again).
    shineLight = 0.0;
    shineTilt = SHINE_TILT;
  }
}
`
