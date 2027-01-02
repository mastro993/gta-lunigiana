/**
 * Surface weather on the lit world: snow, wet ground, puddles, the water's level, colour and current
 * and rain rings on it (`render/sky/water-shader`), cloud shadows, trees bent by the wind and the season on the woods
 * (`render/sky/season`), patched into the flat Lambert materials with `onBeforeCompile`.
 * One program per variant (`VARIANTS`, each with its own `customProgramCacheKey`), every effect
 * driven by the shared `SKY_UNIFORMS` cells, never by a `#define` flipped at run time, so the
 * weather never recompiles a shader. Everything is in world space (no seam at a chunk's edge, no
 * swim when the camera scrolls), and the snow cover and wetness are the sim's own (`groundAt`, with
 * its lattice hash ported to 32-bit unsigned GLSL), so the white edge on screen is where the tyres
 * lose grip. The sky host calls `applySurface` once a frame.
 *
 * @module render/sky/surface
 */
import {
  Color,
  type Material,
  ShaderChunk,
  type Vector2,
  type WebGLProgramParametersWithUniforms,
} from "three"

import { type Air, celsiusAt } from "../../sim/sky/climate.ts"
import {
  EDGE,
  FEATHER,
  HIGHEST_SNOW,
  MELT_BAND,
  MELT_FULL,
  ROCK_NORMAL_Y,
  SNOW_SETTLES,
} from "../../sim/sky/local.ts"
import { yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { PAVED_MARK } from "../reflections.ts"
import { CUT_GLSL, CUT_UNIFORMS } from "../see-through.ts"
import { THROAT_GLSL, THROAT_UNIFORMS } from "../throats.ts"
import { SHADE_BEAM, SHADE_PARS, SHADE_UNIFORMS } from "./actor-shade.ts"
import { BORDER } from "./border.ts"
import {
  BURNS_GROUND,
  BURNS_PARS,
  BURNS_TREE_COLOUR,
  BURNS_TREE_SHAPE,
  BURNS_TREE_TWIGS,
  BURNS_UNIFORMS,
} from "./burns.ts"
import {
  DETAIL_FRAGMENT,
  DETAIL_FRAGMENT_PARS,
  DETAIL_UNIFORMS,
  DETAIL_VERTEX,
  DETAIL_VERTEX_PARS,
} from "./detail.ts"
import { HILL_PARS, HILL_UNIFORMS } from "./hill-shade.ts"
import { LAMP_LIGHT, LAMP_PARS, LAMP_UNIFORMS } from "./lamp-light.ts"
import { PAST_WALLS, WALL_UNIFORMS } from "./lamp-walls.ts"
import {
  SEASON_UNIFORMS,
  TREE_BLOSSOM,
  TREE_SEASON_COLOUR,
  TREE_SEASON_PARS,
  TREE_SEASON_SHAPE,
  TREE_VARYINGS,
} from "./season.ts"
import {
  ROAD_SHINE,
  SHINE_DIRECT,
  SHINE_FRAGMENT,
  SHINE_KEY_LIGHT,
  SHINE_PARS,
  isShining,
  shineDefines,
} from "./shine.ts"
import { SHOVE_UNIFORMS } from "./shoves.ts"
import { applySway, SWAY_PARS, TREE_SWAY } from "./sway.ts"
import { glslFloat as num, SKY_UNIFORMS } from "./uniforms.ts"
import {
  applyWater,
  WATER_ALPHA,
  WATER_FRAGMENT,
  WATER_FRAGMENT_PARS,
  WATER_VERTEX,
  WATER_VERTEX_PARS,
} from "./water-shader.ts"
import { WINDOW_FRAGMENT, WINDOW_FRAGMENT_PARS } from "./windows.ts"

/** The surface-weather variants: buildings, terrain, road decals, instanced trees, rivers, and the things that move (people, vehicles, tyre marks, smoke). */
export const VARIANTS = ["solid", "terrain", "road", "tree", "water", "actor"] as const
/** A surface-weather variant (one shader program each). */
export type Variant = (typeof VARIANTS)[number]

/**
 * What each variant draws, as the GLSL macros it defines: snow and wet ground (`GROUND`), the snow
 * line lower on the terrain's north faces (`ASPECT`), the wood floor's litter out of leaf and the paving,
 * which takes puddles as a road does (`LITTER`), roads half cleared of snow with puddles (`ROAD`), crowns that bend, hold snow on
 * their sides and wear the season (`TREE`), rain rings (`WATER`), the windows' reveals and glass
 * (`WINDOWS`, `render/sky/windows`), and how
 * the see-through cut takes it (`render/see-through`): buildings and trees above the player's feet
 * (`CUT_ABOVE`), the ground above their feet on screen (`CUT_GROUND`); and the terrain not drawn
 * inside the tunnel portals' throats, so their open mouths show their floor (`CLIP_THROATS`,
 * `render/throats`; the ground cover, drawn as the terrain, too). Every variant takes cloud
 * shadows and hill shade; actors (people, vehicles, tyre marks, smoke) take no other weather: a person crossing the
 * snow line stays dressed, the clouds and the hills shade everything the sun lights, and the cut never hides an
 * actor. The water, the roads, the terrain's paving, the windows' glass and the actors shine (`SHINE`,
 * `render/sky/shine`), the actors by their material's gloss, which only the vehicles' bodies have. An opaque actor writes an alpha of
 * `ACTOR_ALPHA` (`ACTOR`), so the post pass's rain splashes leave the things that move.
 */
const DEFINES = {
  solid: ["WEATHER_GROUND", "WEATHER_WINDOWS", "CUT_ABOVE"],
  terrain: [
    "WEATHER_GROUND",
    "WEATHER_ASPECT",
    "WEATHER_LITTER",
    "WEATHER_BURNS",
    "CUT_GROUND",
    "CLIP_THROATS",
  ],
  road: ["WEATHER_GROUND", "WEATHER_ROAD", "CUT_GROUND"],
  tree: ["WEATHER_GROUND", "WEATHER_TREE", "CUT_ABOVE"],
  water: ["WEATHER_WATER", "CUT_GROUND"],
  actor: ["WEATHER_ACTOR"],
} as const satisfies Record<Variant, ReadonlyArray<string>>

/**
 * The scene target's alpha on an opaque texel of the actor variant: people, animals, vehicles and
 * trains, and what shares their material, the blood pools, a crossing's arm and skirt and a
 * blast's debris (not the tyre marks or smoke, which blend). It is over the 1 every other opaque
 * material writes, so the post pass's rain splashes (`render/splashes`) skip it, as a moving roof
 * would carry its texels through the world's cells; a blood pool lying in the rain takes none
 * either. The water's reflections read it as no mirror share, and the present pass writes 1.
 */
const ACTOR_ALPHA = 2

/**
 * How much wet paving (a road, or the terrain's) mirrors what stands on it and beside it (the post pass's reflections): a puddle,
 * and, fully wet, the film of water between them.
 */
const ROAD_MIRROR = { puddle: 0.45, film: 0.16 } as const
/**
 * After three's opaque alpha of 1: wet paving's mirror share just over the 1 (`PAVED_MARK`), apart
 * from the water's, as rain still splashes on a road (`render/splashes`). A dry one keeps the 1.
 */
const PAVED_ALPHA = /* glsl */ `if (pavingMirror > 0.0) gl_FragColor.a = 1.0 + pavingMirror * ${PAVED_MARK.scale};`

/** Share of the snow that clings to a crown's sides, where it is too steep to settle on (TUNED by eye: a flocked conifer, its green showing through). */
const CANOPY_SNOW = 0.5
/** Share of the snow that stays on a road: traffic packs it into ruts and clears the rest. */
const ROAD_SNOW = 0.6
/** Fully wet level ground loses this share of its albedo (Lagarde: porous surfaces darken by up to half), walls about a third as much. */
const WET_DARK = 0.4
/** How far under the snow line the meltwater band reaches in any month, m: a north face's edge up to HIGHEST_SNOW under it, with the band (MELT_BAND) under that. */
const MELT_FOOT = HIGHEST_SNOW + MELT_BAND
/** Snow's albedo, linear: off-white below 1, so a sunlit slope keeps its facets instead of clipping. */
const SNOW = new Color(PALETTE.snow)

/** Cloud shadows: a field of three octaves of value noise over CELL m, repeating every PERIOD cells; edges SOFT wide in field units (≈ 30 m). */
const CLOUD = { cell: 240, period: 128, soft: 0.03 } as const
/** The cloud field repeats every this many metres: `driftClouds` wraps the drift on it, so float32 never loses the offset. */
const CLOUD_PERIOD = CLOUD.cell * CLOUD.period
/** Clouds cross the ground this many times faster than the wind at the focus (the wind aloft is stronger). */
const CLOUD_SPEED = 2.5
/** The longest step `driftClouds` takes, s: a hitch or a jump in sim time does not fling the clouds. */
const MAX_DT = 0.25
/**
 * The cloud field's value below which a share k/10 of the ground lies (k = 0…10), measured over
 * 400 000 points of it (surface.test.ts checks the shaded share against the cover); the ends sit past
 * the field, so a clear sky casts nothing and an overcast one covers everything.
 */
const FIELD_QUANTILES = [
  -0.1, 0.3126, 0.3712, 0.4179, 0.4584, 0.4972, 0.5354, 0.5753, 0.6202, 0.6778, 1.1,
] as const
/** How much of the direct light a cloud takes: fair-weather cumulus `thin`, an overcast sky all of it. */
const CLOUD_SHADE = { thin: 0.65, thick: 1 } as const

/** GLSL both stages share: the sim's lattice hash and value noise, the snow edge, the cloud field. */
const HELPERS = /* glsl */ `
varying vec3 vWeatherWorld;
// The sim's lattice hash (src/sim/sky/local.ts): 32-bit unsigned maths, the same value in [-1, 1).
float weatherLattice(vec2 c) {
  uvec2 u = uvec2(ivec2(c));
  uint h = (u.x * 0x27d4eb2du) ^ (u.y * 0x165667b1u);
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h ^= h >> 13u;
  return float(h) / 2147483648.0 - 1.0;
}
// The sim's smooth value noise in [-1, 1] over a lattice of \`cell\` m.
float weatherNoise(vec2 p, float cell) {
  vec2 q = p / cell;
  vec2 i = floor(q);
  vec2 t = q - i;
  vec2 s = t * t * (3.0 - 2.0 * t);
  return mix(mix(weatherLattice(i), weatherLattice(i + vec2(1.0, 0.0)), s.x), mix(weatherLattice(i + vec2(0.0, 1.0)), weatherLattice(i + vec2(1.0, 1.0)), s.x), s.y);
}
// The sim's snow edge (snowEdge, its EDGE octaves): metres the snow line stands lower at map point p.
float weatherSnowEdge(vec2 p) { return ${EDGE.map(({ height, cell }) => `${num(height)} * weatherNoise(p, ${num(cell)})`).join(" + ")}; }
// Value noise on a lattice that repeats every \`period\` cells, q in cells.
float weatherCloudNoise(vec2 q, float period) {
  vec2 i = floor(q);
  vec2 t = q - i;
  vec2 s = t * t * (3.0 - 2.0 * t);
  vec2 a = mod(i, period);
  vec2 b = mod(i + 1.0, period);
  return mix(mix(weatherLattice(a), weatherLattice(vec2(b.x, a.y)), s.x), mix(weatherLattice(vec2(a.x, b.y)), weatherLattice(b), s.x), s.y);
}
#define WEATHER_CLOUD_CELL ${num(CLOUD.cell)}
#define WEATHER_CLOUD_PERIOD ${num(CLOUD.period)}
#define WEATHER_CLOUD_SOFT ${num(CLOUD.soft)}
// The cloud field at map point p, 0..1: it repeats every WEATHER_CLOUD_PERIOD cells.
float weatherClouds(vec2 p) {
  vec2 q = p / WEATHER_CLOUD_CELL;
  return 0.5 + 0.5 * (0.57 * weatherCloudNoise(q, WEATHER_CLOUD_PERIOD) + 0.29 * weatherCloudNoise(2.0 * q + vec2(37.0, 11.0), 2.0 * WEATHER_CLOUD_PERIOD)
    + 0.14 * weatherCloudNoise(4.0 * q + vec2(5.0, 23.0), 4.0 * WEATHER_CLOUD_PERIOD));
}
`

/**
 * How a tree's instance matrix carries its trunk's length t (crown heights under the crown's base,
 * `DEPTH` in render/tree-models at most) to the shader, which cuts the shared model's trunk there
 * (`TRUNK_GLSL`): its z axis is (1 − TRUNK_CODE · t) times its x axis long, at most 0.4% narrower,
 * which no one sees. A snag's axes are equal, and its model is cut nowhere. Left at `DEPTH`, a tall
 * tree's trunk ran up to 90 m into the ground, and the see-through cut showed it in the hole under
 * a hill as a pole.
 */
export const TRUNK_CODE = 1e-3
/** GLSL after `begin_vertex` for an instanced tree, drawn or in its shadow: its trunk cut at its own length (`TRUNK_CODE`). */
export const TRUNK_GLSL = /* glsl */ `
#ifdef USE_INSTANCING
{
  float trunk = (1.0 - length(instanceMatrix[2].xyz) / length(instanceMatrix[0].xyz)) / ${TRUNK_CODE};
  if (trunk > 0.01) transformed.y = max(transformed.y, -trunk);
}
#endif
`

const VERTEX_PARS = /* glsl */ `
#ifdef WEATHER_GROUND
${DETAIL_VERTEX_PARS}
#endif
#ifdef WEATHER_WATER
${WATER_VERTEX_PARS}
#endif
#ifdef WEATHER_TREE
${TREE_VARYINGS}
${SWAY_PARS}
${TREE_SEASON_PARS}
${BURNS_PARS}
#endif
#ifdef WEATHER_LITTER
${BORDER.vertexPars}
#endif
`

/**
 * After `begin_vertex`: a river's surface lifted to the level the rivers run at (`WATER_VERTEX`), a
 * tree's trunk cut at its own length (`TRUNK_GLSL`) and its crown as the season, the snow and a fire have it, the wood
 * floor's colour (`render/sky/season`), the rest pose (what the snow and the clouds are locked to),
 * then the tree's bend in the wind and away from a blast (`render/sky/sway`).
 */
const VERTEX_SWAY = /* glsl */ `
#ifdef WEATHER_GROUND
${DETAIL_VERTEX}
#endif
#ifdef WEATHER_WATER
${WATER_VERTEX}
#endif
#ifdef WEATHER_TREE
${BURNS_TREE_TWIGS}
${TRUNK_GLSL}
${TREE_SEASON_SHAPE}
${BURNS_TREE_SHAPE}
${TREE_SEASON_COLOUR}
${BURNS_TREE_COLOUR}
#endif
#ifdef WEATHER_LITTER
${BORDER.vertex}
#endif
vec3 weatherRest = transformed;
#ifdef WEATHER_TREE
  vCanopy = canopy;
  #ifdef USE_INSTANCING_COLOR
    vTreeNorth = treeNorth();
  #else
    vTreeNorth = 0.0;
  #endif
#endif
${TREE_SWAY}`

/** After `worldpos_vertex`: the rest pose in three space, for the fragment's world-locked patterns. */
const VERTEX_WORLD = /* glsl */ `
{
  vec4 weatherAt = vec4(weatherRest, 1.0);
  #ifdef USE_INSTANCING
    weatherAt = instanceMatrix * weatherAt;
  #endif
  vWeatherWorld = (modelMatrix * weatherAt).xyz;
}
`

const FRAGMENT_PARS = /* glsl */ `
uniform float uSnowLineY;
uniform float uSnowAspect;
uniform float uWet;
uniform vec2 uMelt;
uniform float uCloudCut;
uniform float uCloudShade;
uniform vec2 uCloudOffset;
uniform vec3 uSkyColour;
uniform float uTime;
uniform float uRipples;
#ifdef WEATHER_BURNS
uniform float uExposure;
${BURNS_PARS}
#endif
#ifdef WEATHER_TREE
${TREE_VARYINGS}
#endif
#ifdef WEATHER_WATER
${WATER_FRAGMENT_PARS}
#endif
#ifdef WEATHER_GROUND
${DETAIL_FRAGMENT_PARS}
#endif
#define WEATHER_FEATHER ${num(FEATHER)}
#define WEATHER_MELT ${num(MELT_BAND)}
#define WEATHER_MELT_FULL ${num(MELT_FULL)}
#define WEATHER_TICKS 8.0
// How far this fragment is paved: a road whole, the terrain where its cover is paving, nothing else.
#ifdef WEATHER_ROAD
#define PAVED 1.0
#elif defined( WEATHER_LITTER )
varying float vPaved;
#define PAVED groundPaved
${BORDER.fragmentPars}
#endif
#if defined( CUT_ABOVE ) || defined( CUT_GROUND )
${CUT_GLSL}
#endif
#ifdef CLIP_THROATS
${THROAT_GLSL}
#endif
${LAMP_PARS}
${PAST_WALLS}
${SHADE_PARS}
${HILL_PARS}
${SHINE_PARS}
`

/**
 * Before `lights_lambert_fragment` reads the albedo: snow and wetness as the sim's `groundAt` has
 * them at this point (cover over ±FEATHER m of the ragged edge, which stands the day's snow aspect
 * lower for each unit of the face's normal toward the north, a crown's its tree's ground's, except on roads; meltwater wetting a MELT m
 * band below it where the air thaws, fully from MELT_FULL °C), snow only on faces flatter than the
 * cliffs, drawn as a world-locked stipple of 0.25 m grains clumped by 1.5 m patches (a crisp
 * pixel-art edge); puddles on flat paving that mirror the sky (≈ 11 % of it, fully wet); the current's
 * streaks and rain rings on the water; the cloud over this point and the hill that hides the sun from it (`render/sky/hill-shade`), which `weatherSun` takes off the directional light below;
 * and how the fragment shines (`render/sky/shine`). The street lamps (`render/sky/lamp-light`) read its map point and normal.
 */
const fragmentSurface = (): string => /* glsl */ `
vec3 weatherNormal = transformNormalByInverseViewMatrix(normal, viewMatrix);
vec2 weatherMap = vec2(vWeatherWorld.x, -vWeatherWorld.z);
#ifdef WEATHER_WINDOWS
${WINDOW_FRAGMENT}
#endif
#ifdef PAVED
float pavingMirror = 0.0;
#endif
${TREE_BLOSSOM}
#ifdef WEATHER_GROUND
${BORDER.fragment}
${DETAIL_FRAGMENT}
#ifdef WEATHER_BURNS
${BURNS_GROUND}
#endif
{
  // On the terrain the snow line stands lower on north faces (three z is south), as the sim's groundAt has it, and a crown
  // takes its own ground's face (render/sky/season's treeNorth) at its own height; roads, decks and roofs take the level line,
  // as the sim's facingAt gives what is not the terrain.
  #ifdef WEATHER_ASPECT
    float north = -weatherNormal.z;
  #elif defined( WEATHER_TREE )
    float north = vTreeNorth;
  #else
    float north = 0.0;
  #endif
  float above = vWeatherWorld.y + weatherSnowEdge(weatherMap) + uSnowAspect * north - uSnowLineY;
  float cover = smoothstep(-WEATHER_FEATHER, WEATHER_FEATHER, above);
  float thaw = clamp((uMelt.x + uMelt.y * (vWeatherWorld.y - uSnowLineY)) / WEATHER_MELT_FULL, 0.0, 1.0);
  // A face too steep for the snow to settle on takes the wet where it shows bare, as the sim's groundAt has it.
  float rock = smoothstep(${num(ROCK_NORMAL_Y)}, ${num(SNOW_SETTLES)}, weatherNormal.y);
  float wet = max(uWet, thaw * clamp(1.0 + above / WEATHER_MELT, 0.0, 1.0)) * (1.0 - cover * rock);
  float settles = rock;
  #ifdef WEATHER_ROAD
    settles *= ${num(ROAD_SNOW)};
  #endif
  #ifdef WEATHER_TREE
    // Snow clings to a crown's twigs and needles on its sides too, not only on its tops: a flocked crown, never solid.
    settles = max(settles, vCanopy * ${num(CANOPY_SNOW)} * smoothstep(-0.2, 0.4, weatherNormal.y));
  #endif
  float grain = 0.5 + 0.5 * weatherLattice(floor(weatherMap * 4.0) + vec2(7919.0, 7907.0));
  float clump = 0.5 + 0.5 * weatherNoise(weatherMap + vec2(613.0, 307.0), 1.5);
  float snow = float(clamp(mix(grain, clump, 0.6), 0.002, 0.998) < cover * settles);
  diffuseColor.rgb *= 1.0 - ${num(WET_DARK)} * wet * mix(0.35, 1.0, clamp(weatherNormal.y, 0.0, 1.0));
  #ifdef PAVED
    float pool = 0.5 + 0.5 * weatherNoise(weatherMap + vec2(211.0, 401.0), 1.6);
    float puddle = PAVED * (1.0 - snow) * step(0.97, weatherNormal.y) * float(pool > 1.0 - 0.23 * smoothstep(0.3, 1.0, wet));
    diffuseColor.rgb *= 1.0 - 0.6 * puddle;
    totalEmissiveRadiance += uSkyColour * (0.35 * puddle);
    pavingMirror = PAVED * (1.0 - snow) * step(0.9, weatherNormal.y) * max(${num(ROAD_MIRROR.puddle)} * puddle, ${num(ROAD_MIRROR.film)} * smoothstep(0.3, 1.0, wet));
${ROAD_SHINE}
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${num(SNOW.r)}, ${num(SNOW.g)}, ${num(SNOW.b)}), snow);
}
#endif
#ifdef WEATHER_WATER
${WATER_FRAGMENT}
#endif
float weatherSun = 1.0 - uCloudShade * smoothstep(uCloudCut - WEATHER_CLOUD_SOFT, uCloudCut + WEATHER_CLOUD_SOFT, weatherClouds(weatherMap - uCloudOffset));
if (inHillShade(weatherMap, vWeatherWorld.y)) weatherSun = 0.0;
${SHINE_FRAGMENT}
`

/** Drops a fragment the see-through cut takes (`render/see-through`): view-space position from three's Lambert varying; and the terrain's inside a throat (`render/throats`). */
const CUT_FRAGMENT = /* glsl */ `
#if defined( CUT_ABOVE ) || defined( CUT_GROUND )
  if (cutAway(-vViewPosition, vWeatherWorld.y)) discard;
#endif
#ifdef CLIP_THROATS
  if (inThroat(vWeatherWorld)) discard;
#endif
`

/** The r186 directional-light anchor in `lights_fragment_begin` (the pre-r151 form with `geometry` no longer matches). */
const DIR_LIGHT = "getDirectionalLightInfo( directionalLight, directLight );"

/** The headlights' anchor in the same chunk's loop over the spot lights. */
const SPOT_LIGHT = "getSpotLightInfo( spotLight, geometryPosition, directLight );"
/** Where the r186 `lights_fragment_begin` declares the light it adds, before its loops over the lights. */
const FIRST_LIGHT = "IncidentLight directLight;"

/** `source` with its only `anchor` replaced by `by`: throws when a three upgrade moves, renames or repeats it (no String.replace: `$&` in GLSL would be special). */
const replaceOnce = (source: string, anchor: string, by: string): string => {
  const at = source.indexOf(anchor)
  if (at < 0 || source.includes(anchor, at + 1))
    throw new Error(`shader anchor not found exactly once: ${anchor}`)
  return source.slice(0, at) + by + source.slice(at + anchor.length)
}

interface OwnUniforms {
  readonly uGloss: { value: number }
}

const ownUniforms = (gloss = 0): OwnUniforms => ({ uGloss: { value: gloss } })

/**
 * Rewrites a Lambert program's shaders as `variant` and hands it the shared `SKY_UNIFORMS` cells and
 * the material's `own`: pure, so a Node test runs it on `ShaderLib.lambert`.
 */
export const patchShader = (
  shader: Pick<WebGLProgramParametersWithUniforms, "vertexShader" | "fragmentShader" | "uniforms">,
  variant: Variant,
  own: OwnUniforms = ownUniforms(),
): void => {
  // The cells themselves, so every program of every material updates together; its own, so two
  // materials sharing a program each set theirs when they draw.
  Object.assign(
    shader.uniforms,
    SKY_UNIFORMS,
    CUT_UNIFORMS,
    SEASON_UNIFORMS,
    BURNS_UNIFORMS,
    SHOVE_UNIFORMS,
    THROAT_UNIFORMS,
    LAMP_UNIFORMS,
    WALL_UNIFORMS,
    SHADE_UNIFORMS,
    HILL_UNIFORMS,
    DETAIL_UNIFORMS,
    own,
  )
  const defines =
    DEFINES[variant].map((name) => `#define ${name}\n`).join("") +
    (isShining(variant) ? shineDefines(variant) : "")
  let vertex = replaceOnce(
    shader.vertexShader,
    "#include <common>",
    `${defines}#include <common>\n${HELPERS}${VERTEX_PARS}`,
  )
  vertex = replaceOnce(vertex, "#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX_SWAY}`)
  vertex = replaceOnce(
    vertex,
    "#include <worldpos_vertex>",
    `#include <worldpos_vertex>\n${VERTEX_WORLD}`,
  )
  let fragment = replaceOnce(
    shader.fragmentShader,
    "#include <common>",
    `${defines}#include <common>\n${HELPERS}${FRAGMENT_PARS}`,
  )
  // The see-through cut, first: a fragment it takes is not shaded at all.
  fragment = replaceOnce(
    fragment,
    "#include <clipping_planes_fragment>",
    `#include <clipping_planes_fragment>\n${CUT_FRAGMENT}`,
  )
  fragment = replaceOnce(
    fragment,
    "#include <lights_lambert_fragment>",
    `${fragmentSurface()}\n#include <lights_lambert_fragment>`,
  )
  fragment = replaceOnce(
    fragment,
    "#include <lights_lambert_pars_fragment>",
    `#include <lights_lambert_pars_fragment>\n${SHINE_DIRECT}\n#ifdef WEATHER_WINDOWS\n${WINDOW_FRAGMENT_PARS}\n#endif`,
  )
  // The cloud and the hills take only the sun's (the cloud the moon's too) light: the sky, headlights and street lamps still reach the ground under it.
  let lights = replaceOnce(
    ShaderChunk.lights_fragment_begin,
    DIR_LIGHT,
    `${DIR_LIGHT}\n\t\tdirectLight.color *= weatherSun;${SHINE_KEY_LIGHT}`,
  )
  lights = replaceOnce(lights, FIRST_LIGHT, `${FIRST_LIGHT}\n${LAMP_LIGHT}`)
  lights = replaceOnce(lights, SPOT_LIGHT, `${SPOT_LIGHT}${SHADE_BEAM}`)
  fragment = replaceOnce(fragment, "#include <lights_fragment_begin>", lights)
  fragment = replaceOnce(
    fragment,
    "#include <opaque_fragment>",
    `#include <opaque_fragment>\n#ifdef WEATHER_WATER\n${WATER_ALPHA}\n#endif\n#ifdef PAVED\n${PAVED_ALPHA}\n#endif\n#if defined(WEATHER_ACTOR) && defined(OPAQUE)\ngl_FragColor.a = ${ACTOR_ALPHA.toFixed(1)};\n#endif`,
  )
  shader.vertexShader = vertex
  shader.fragmentShader = fragment
}

/**
 * Makes `material` a weather-patched Lambert of `variant`, with its own program per variant; an
 * actor's shines by `gloss` (the vehicles' bodies), on the same program as every other actor's.
 */
export const weatherMaterial = <M extends Material>(
  material: M,
  variant: Variant,
  gloss = 0,
): M => {
  const own = ownUniforms(gloss)
  material.onBeforeCompile = (shader) => patchShader(shader, variant, own)
  // The default key is onBeforeCompile's source, the same for every variant: three would share the wrong program.
  material.customProgramCacheKey = () => `weather-${variant}`
  return material
}

/** What the surface needs from the sky each frame (see `applySurface`). */
export interface Surface {
  /** The snow line, m a.s.l. (`Weather.snowLine`; the sim's `NO_SNOW` lays none). */
  readonly snowLine: number
  /** How much lower the snow line stands on a face, m for each unit of its normal's north part (`snowAspect(seconds)`). */
  readonly snowAspect: number
  /** Ground wetness where no snow lies, 0..1 (`Weather.wet`). */
  readonly wet: number
  /** The air now (`airAt(seconds, weather)`): where it is above freezing, meltwater wets the ground below the snow. */
  readonly air: Air
  /** Sky cover, 0..1 (`Weather.cloud`). */
  readonly cloudCover: number
  /** How far the clouds have drifted, map metres (x east, y north), from `driftClouds`. */
  readonly cloudOffset: { readonly x: number; readonly y: number }
  /** Wind at the focus, m/s, sim frame (`SkyFrame.wind`): how far the trees bend, and the way their gusts roll. */
  readonly wind: { readonly x: number; readonly y: number }
  /** The gust front's phase, rad of the first gust, from `rollGusts`: the wind carries it on, and it holds the gust where the player is as the wind turns. */
  readonly gustShift: number
  /** Rain falling at the focus, mm/h (`SkyFrame.rain`): rings on the water. */
  readonly rain: number
  /** What the rivers carry, m³/s per km² of catchment (`SkyViewModel.flow`): how high and fast they run. */
  readonly flow: number
  /** The view's zoom, texels per metre (`PixelView.texelsPerMetre`): the sway's whole texels. */
  readonly texelsPerMetre: number
  /** The camera's right axis, three space (`viewAxes(view.yaw).right`): the sway's direction. */
  readonly viewRight: {
    readonly x: number
    readonly y: number
    readonly z: number
  }
  /** What a puddle mirrors: the sky's linear radiance (the hemisphere's sky colour × its intensity). */
  readonly skyColour: Color
  /** The sparkle's phase on the water, ticks (`advanceSparkle` in render/sky/shine): held still under reduced motion. */
  readonly sparkle: number
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x))

/** The cloud field's threshold for `cover` of the sky: the field's (1 − cover) quantile, so that share of the ground lies in shadow. */
const cloudCut = (cover: number): number => {
  const k = (1 - clamp01(cover)) * 10,
    i = Math.min(9, Math.floor(k))
  return FIELD_QUANTILES[i]! + (FIELD_QUANTILES[i + 1]! - FIELD_QUANTILES[i]!) * (k - i)
}

/** How much of the direct light a cloud takes under `cover` of the sky: none in a clear sky, `thin` up to 0.7, all of it overcast. */
const cloudShade = (cover: number): number =>
  cover < 0.01
    ? 0
    : CLOUD_SHADE.thin + (CLOUD_SHADE.thick - CLOUD_SHADE.thin) * clamp01((cover - 0.7) / 0.3)

/** The share of the direct light that reaches the ground under `cover`, on average: `cover` of it lies in cloud shadow (the sky's mean light, `light.ts`). */
export const throughClouds = (cover: number): number =>
  1 - clamp01(cover) * cloudShade(clamp01(cover))

/** Writes this frame's surface weather into `SKY_UNIFORMS`: the sky host calls it once per frame, before the scene renders. */
export const applySurface = (s: Surface): void => {
  const u = SKY_UNIFORMS
  u.uSnowLineY.value = yOf(s.snowLine)
  u.uSnowAspect.value = s.snowAspect
  u.uWet.value = clamp01(s.wet)
  // The air's temperature across the meltwater band as the straight line through the air at the snow line and at the band's foot
  // (1071 m under it): the sim's own, as `celsiusAt` falls straight with height up to where the daily range reaches its floor,
  // above 5.2 km in every month at Italy's latitudes, over its highest ground (surface.test.ts).
  const atLine = celsiusAt(s.air, s.snowLine)
  u.uMelt.value.set(atLine, (atLine - celsiusAt(s.air, s.snowLine - MELT_FOOT)) / MELT_FOOT)
  const cover = clamp01(s.cloudCover)
  u.uCloudCut.value = cloudCut(cover)
  u.uCloudShade.value = cloudShade(cover)
  u.uCloudOffset.value.set(s.cloudOffset.x, s.cloudOffset.y)
  u.uSkyColour.value.copy(s.skyColour)
  u.uSparkle.value = s.sparkle
  applyWater(s.rain, s.flow)
  applySway(s)
}

/** Moves the clouds `dt` sim seconds on with the wind at the focus (m/s, sim frame), in float64, wrapped into [0, CLOUD_PERIOD). */
export const driftClouds = (
  offset: Vector2,
  wind: { readonly x: number; readonly y: number },
  dt: number,
): Vector2 => {
  const step = Math.max(0, Math.min(MAX_DT, dt)) * CLOUD_SPEED
  const wrap = (v: number) => ((v % CLOUD_PERIOD) + CLOUD_PERIOD) % CLOUD_PERIOD
  return offset.set(wrap(offset.x + wind.x * step), wrap(offset.y + wind.y * step))
}
