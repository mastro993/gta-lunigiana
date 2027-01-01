/**
 * The season on the trees and the wood floor, in their shaders: each frame the sky host writes the
 * day's fronts (`seasonOn` in sim/sky/leaves) into `SEASON_UNIFORMS`, and each tree's vertex shader
 * works out from its own values (its phase height, draw and kind, `treeValues`, written with its
 * chunk) how many days ago it met each front, as `since` does: out of leaf its leaves
 * shrink away (a marcescent oak's turn to its dead ones instead), fresh after its leaf-out they are
 * lighter, from the colouring they turn face by face to its kind's autumn colour, and a chestnut's
 * and a robinia's flower face by face round their flowering, a face in flower stippled with its
 * flowers over its leaves (`TREE_BLOSSOM`). In a summer drought a crown in leaf fades toward a dry
 * olive-brown by how exposed its tree stands (`exposureOf`), and under heavy snow an evergreen's
 * crown bows. The wood floor shows its litter while the chestnut over it is out of leaf (`litter`,
 * a terrain attribute). The days move the fronts, so the woods change with no chunk built again,
 * and every rule stays in one program per variant.
 *
 * @module render/sky/season
 */
import { Color, Vector2 } from "three"

import {
  autumnLag,
  type Flowering,
  FLOWERING_KINDS,
  type Season,
  SEASONAL,
  type Seasonal,
  seasonal,
} from "../../sim/sky/leaves.ts"
import { PALETTE } from "../palette.ts"
import { glslFloat as num } from "./uniforms.ts"

/** Days the new leaves stay lighter after leaf-out, darkening to the summer's (a design value: MeteoSwiss holds no "leaves fully unfolded"). */
const FRESH = 21
/** The new leaves' colour over the summer's, linear: a lighter, yellower green (a design value). */
const FRESH_LEAF = new Color(1.35, 1.45, 0.8)
/** Days either side of the colouring a crown's faces turn over, half of them by its day (a design value). */
const TURNING = 10
/**
 * Each flowering kind's flowers, by face: the first open `opens` days before full flowering (MeteoSwiss's start of flowering:
 * the chestnut's 9 days before it, the robinia's 6), the last `opens` after, each open `lasts` days (a design value: no network
 * holds the flowering's end), in its `colour`: the chestnut's cream catkins, the robinia's white racemes.
 */
const BLOSSOM = {
  chestnut: { opens: 9, lasts: 12, colour: PALETTE.blossom },
  robinia: { opens: 6, lasts: 12, colour: PALETTE.robiniaBlossom },
} as const satisfies Record<Flowering, unknown>
/**
 * Each kind's summer colour on the chestnut's crown (linear), for the kinds drawn on it (render/tree-models): the medians of
 * Regione Toscana's 2023 summer flight (rt_ofc.5k23, CC BY 4.0) over the chestnut woods'. The oak's, the Turkey and downy oak
 * woods below 400 m over the chestnut woods (400–800 m), 111 oak patches against 122 chestnut ones, each pair as
 * `PALETTE.conifer`'s; the hop-hornbeam's, the robinia's and the alder's, each over the sample points of the forest inventory in
 * Massa-Carrara whose first species it is, at least 80% of its 30 m square on the map's woods, against its three nearest
 * chestnut points within 1.5 km on a slope facing the same way within 45°: 46 hop-hornbeam patches against 102 chestnut ones, 42
 * robinia against 96, 38 alder against 58. The rest wear their own model's colour.
 */
const SUMMER_COLOUR: Readonly<Partial<Record<Seasonal, Color>>> = {
  oak: new Color(0.9, 0.95, 1.11),
  hornbeam: new Color(1.04, 1.03, 1.06),
  robinia: new Color(0.8, 0.89, 1),
  alder: new Color(0.84, 0.92, 0.94),
}

/** The colour (sRGB hex) of `kind`'s leaves in summer on a model of colour `crown`, as the tree shader draws them. */
export const summerHex = (kind: Seasonal, crown: number): number => {
  const summer = SUMMER_COLOUR[kind]
  return summer === undefined ? crown : new Color(crown).multiply(summer).getHex()
}

/**
 * Each deciduous kind's autumn colour: the chestnut's, the rest of the broadleaf's and the hop-hornbeam's yellow-brown, the
 * beech's copper, the oaks' brown, the poplar's yellow, and the robinia's too, the willow's yellow-green (design values,
 * `PALETTE`); the alder drops its leaves green, so its own summer colour (`SUMMER_COLOUR`), which its falling leaves wear.
 */
export const AUTUMN = {
  beech: PALETTE.autumnBeech,
  chestnut: PALETTE.autumnBroadleaf,
  broadleaf: PALETTE.autumnBroadleaf,
  oak: PALETTE.autumnOak,
  hornbeam: PALETTE.autumnBroadleaf,
  robinia: PALETTE.autumnPoplar,
  alder: summerHex("alder", PALETTE.forest),
  poplar: PALETTE.autumnPoplar,
  willow: PALETTE.autumnWillow,
} as const satisfies Record<Seasonal, number>

/** The kind that drops its leaves green: its crown never turns, so it keeps a drought's browning to its fall (`AUTUMN`). */
const GREEN_FALL = SEASONAL.indexOf("alder") + 1

/** The steps a tree's exposure is held in, in its season code (`seasonCode`). */
const EXPOSURE_STEPS = 15

/**
 * Heavy snow on an evergreen's crown: it bows its tips down `bow` of the crown's height at its
 * reach (less toward its axis, by the square of the distance), all of it once the crown's base
 * stands `deep` m over the snow line at its face (design values).
 */
const HEAVY = { bow: 0.1, deep: 300 } as const

/** Where the season stands until the first frame writes it: every crown in its summer leaves. */
const SUMMER = {
  up: new Vector2(1e4, 1e-3),
  down: new Vector2(1e4, -1e-3),
} as const

/** The season's uniform cells, each front its (height m a.s.l., m a day): write `.value`, never replace the objects. */
export const SEASON_UNIFORMS = {
  /** Each deciduous kind's leaf-out, in `SEASONAL`'s order. */
  uLeafOut: { value: SEASONAL.map(() => SUMMER.up.clone()) },
  /** The colouring. */
  uLeafColour: { value: SUMMER.down.clone() },
  /** The leaf fall. */
  uLeafFall: { value: SUMMER.down.clone() },
  /** Each flowering kind's full flowering, in `FLOWERING_KINDS`'s order. */
  uFlowering: { value: FLOWERING_KINDS.map(() => new Vector2(-1e4, 1e-3)) },
  /** How dry the woods are, 0 to 1 (`drynessOf` in sim/water/flow). */
  uDryness: { value: 0 },
}

/** Writes the day's fronts and the woods' `dryness` into `SEASON_UNIFORMS`: the sky host calls it once per frame. */
export const applySeason = (season: Season, dryness: number): void => {
  const u = SEASON_UNIFORMS
  for (let k = 0; k < SEASONAL.length; k++) {
    const { z, rate } = season.out[SEASONAL[k]!]
    u.uLeafOut.value[k]!.set(z, rate)
  }
  u.uLeafColour.value.set(season.colour.z, season.colour.rate)
  u.uLeafFall.value.set(season.fall.z, season.fall.rate)
  for (let k = 0; k < FLOWERING_KINDS.length; k++) {
    const { z, rate } = season.flowering[FLOWERING_KINDS[k]!]
    u.uFlowering.value[k]!.set(z, rate)
  }
  u.uDryness.value = dryness
}

/** A tree's tint, linear multipliers on its colour: drawn smoothly from the shaded crowns' through `TINT[1]` to the sunlit ones'. */
const TINT = [new Color(0.75, 0.78, 0.72), new Color(1, 1, 1), new Color(1.35, 1.3, 1.1)] as const
/** A share's highest value in a tree's values: off 1, so the whole number it rides on never rounds up to the next in a float. */
const SHARE_TOP = 0.999

/**
 * Writes tree `i`'s values into `values`, three a tree, for its instance colour: an InstancedMesh's one channel per
 * instance besides its matrix, which the tree shader reads as no colour (a geometry of its own per chunk, to carry them
 * as an attribute, held about 900 bytes of heap per tree mesh more). They are its phase height (whole metres a.s.l.)
 * plus its ground's face (`TreeSite.north`, −1 to 1, as a share), its draw (days), and its season code (`seasonCode`)
 * plus its tint's share between the shaded crowns' and the sunlit ones' (`TINT`, in [0, 1)).
 */
export const treeValues = (
  values: Float32Array,
  i: number,
  phase: number,
  north: number,
  draw: number,
  code: number,
  tint: number,
): void => {
  values[3 * i] = phase + ((Math.min(1, Math.max(-1, north)) + 1) / 2) * SHARE_TOP
  values[3 * i + 1] = draw
  values[3 * i + 2] = code + Math.min(tint, SHARE_TOP)
}

/** The bits of a tree's kind in its season code (`seasonCode`): room for 15 deciduous kinds. */
const KIND_BITS = 15
/** A marcescent oak's bit in a tree's season code. */
const MARCESCENT_BIT = 16
/** The lowest bit of a tree's exposure in its season code, its steps above it. */
const EXPOSURE_BIT = 32
/**
 * A tree's season code, the whole part of its third value (`treeValues`): its kind's place in `SEASONAL` plus 1 (0: no
 * season, an evergreen or a snag), plus the bit of a marcescent oak, plus its `exposure` to a drought (`exposureOf`) in
 * `EXPOSURE_STEPS` steps over `EXPOSURE_BIT`.
 */
export const seasonCode = (kind: string, marcescent: boolean, exposure: number): number =>
  (seasonal(kind) ? SEASONAL.indexOf(kind) + 1 + (marcescent ? MARCESCENT_BIT : 0) : 0) +
  EXPOSURE_BIT * Math.round(Math.min(1, Math.max(0, exposure)) * EXPOSURE_STEPS)

const vec3 = (hex: number, by = new Color(1, 1, 1)): string => {
  const c = new Color(hex).multiply(by)
  return `vec3(${num(c.r)}, ${num(c.g)}, ${num(c.b)})`
}

/** GLSL for a vertex stage: the fronts, and `seasonSince` (sim/sky/leaves's `since`). */
const PARS = /* glsl */ `
uniform vec2 uLeafOut[${SEASONAL.length}];
uniform vec2 uLeafColour;
uniform vec2 uLeafFall;
uniform vec2 uFlowering[${FLOWERING_KINDS.length}];
float seasonSince(vec2 front, float z, float draw) { return (front.x - z) / front.y - draw; }
`

/**
 * GLSL a tree's vertex stage declares, drawn or in its shadow: its weights, the woods' dryness, the snow line and its
 * aspect, its values (`treeValues`: its phase height, its face, its season code and exposure), how many days after the
 * autumn's fronts its kind meets them (`autumnLag`), and whether its leaves are off.
 */
export const TREE_SEASON_PARS = /* glsl */ `
${PARS}
uniform float uDryness;
uniform float uSnowLineY;
uniform float uSnowAspect;
attribute float canopy;
attribute float leaf;
attribute vec2 axis;
#ifdef USE_INSTANCING_COLOR
float treePhase() { return floor(instanceColor.x); }
float treeNorth() { return fract(instanceColor.x) * ${num(2 / SHARE_TOP)} - 1.0; }
int seasonCode() { return int(instanceColor.z); }
int seasonKind() { return seasonCode() & ${KIND_BITS}; }
bool seasonMarcescent() { return (seasonCode() & ${MARCESCENT_BIT}) != 0; }
float treeExposure() { return float(seasonCode() / ${EXPOSURE_BIT}) / ${num(EXPOSURE_STEPS)}; }
float seasonLate(int kind) { const float late[${SEASONAL.length}] = float[${SEASONAL.length}](${SEASONAL.map((kind) => num(autumnLag(kind))).join(", ")}); return late[kind - 1]; }
// Whether the tree wears its leaves today (its kind's leaf-out met, its leaf fall not yet).
bool seasonInLeaf() {
  int kind = seasonKind();
  return kind == 0 || (seasonSince(uLeafOut[kind - 1], treePhase(), instanceColor.y) >= 0.0 && seasonSince(uLeafFall, treePhase(), instanceColor.y + seasonLate(kind)) < 0.0);
}
#endif
`

/**
 * How each kind on the chestnut's crowns narrows them in leaf (render/tree-models), so its outline
 * is its own with no model of its own: the share of their width their top and their base lose,
 * growing from `NARROW.above` up and from `NARROW.below` down. Design values, drawn from photographs
 * of the kinds: the chestnut's dome keeps its width, the oak spreads over a narrow base, the
 * hop-hornbeam is an egg, the alder a cone, the robinia a fan. The heights between, where every
 * variant is widest, keep their width, and each lobe narrows about its own `axis`, which lies inside
 * it, so the crown keeps its reach and height and stays in its hull.
 */
const FORM: Readonly<Partial<Record<Seasonal, readonly [top: number, base: number]>>> = {
  broadleaf: [0.4, 0.15],
  oak: [0, 0.5],
  hornbeam: [0.8, 0.35],
  robinia: [0.4, 0.65],
  alder: [0.8, 0],
}
const NARROW = { below: 0.36, above: 0.62 } as const
/** The share of its width a `kind`'s crown loses at height `y` of it (0 its base, 1 its top), as `TREE_SEASON_SHAPE` narrows it, for the hull the see-through cut reads. */
export const narrowing = (kind: string, y: number): number => {
  const [top, base] = FORM[kind as Seasonal] ?? [0, 0]
  return (
    top * Math.max(0, (y - NARROW.above) / (1 - NARROW.above)) +
    base * Math.max(0, (NARROW.below - y) / NARROW.below)
  )
}

/**
 * GLSL after the trunk's cut, drawn or in its shadow: a tree out of leaf has no leaves, but a marcescent oak keeps its
 * dead ones, and a tree in its leaves shows no twigs between their clumps; each kind narrows its crown its own way (`FORM`);
 * an evergreen's crown bows under heavy snow (`HEAVY`), by how far its base stands over the snow line at its
 * face (the ground's rule, sim/sky/local's `overEdge`, without the line's ragged edge).
 */
export const TREE_SEASON_SHAPE = /* glsl */ `
#ifdef USE_INSTANCING_COLOR
  if (canopy > 0.5 && (leaf > 0.5) != (seasonInLeaf() || seasonMarcescent())) transformed = vec3(0.0);
  if (leaf > 0.5) {
    const vec2 form[${SEASONAL.length + 1}] = vec2[${SEASONAL.length + 1}](vec2(0.0), ${SEASONAL.map((kind) => `vec2(${(FORM[kind] ?? [0, 0]).map(num).join(", ")})`).join(", ")});
    vec2 past = max(vec2(0.0), vec2(transformed.y - ${num(NARROW.above)}, ${num(NARROW.below)} - transformed.y) / vec2(${num(1 - NARROW.above)}, ${num(NARROW.below)}));
    transformed.xz = mix(transformed.xz, axis, dot(form[seasonKind()], past));
  }
  if (seasonKind() == 0) transformed.y -= canopy * ${num(HEAVY.bow)} * dot(transformed.xz, transformed.xz) * clamp((instanceMatrix[3].y + uSnowAspect * treeNorth() - uSnowLineY) / ${num(HEAVY.deep)}, 0.0, 1.0);
#endif
`

/**
 * The flowers on a face in flower, hanging down it: one to each `cell`, m across the face and down it, its `share` of the
 * cell's width and height, anywhere in it. So they never gather into a patch and cover 42.5% of the face, the product of the
 * shares (design values: about 2 by 4 texels each on foot, in a picture 540 texels tall).
 */
const TASSEL = { cell: [0.25, 0.3125], share: [0.5, 0.85] } as const

/**
 * GLSL both stages of the drawn tree declare, what its fragments need of it: whether they hold snow (`canopy`), its ground's
 * north (`treeNorth`) and the colour of the flowers its face wears today, black for none.
 */
export const TREE_VARYINGS = /* glsl */ `
varying float vCanopy;
varying float vTreeNorth;
flat varying vec3 vBlossom;
`

/**
 * GLSL after the shape, the drawn tree only: its colour today, its leaves' by its kind (`SUMMER_COLOUR`), the season and the
 * drought, and its face's flowers, which the fragment stage lays over them (`TREE_BLOSSOM`), both times its tint. It starts
 * again from the model's colour: three's colour chunk took the tree's values for a colour.
 */
export const TREE_SEASON_COLOUR = /* glsl */ `
vBlossom = vec3(0.0);
#if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )
{
  vec3 c = color, blossom = vec3(0.0);
  int kind = seasonKind();
  // A drought browns the leaves in leaf by the tree's exposure: under the blossom and the autumn's colours.
  float dry = uDryness * treeExposure();
  if (kind > 0 && leaf > 0.5) {
    const vec3 summer[${SEASONAL.length}] = vec3[${SEASONAL.length}](${SEASONAL.map((kind) => vec3(0xffffff, SUMMER_COLOUR[kind])).join(", ")});
    const vec3 autumn[${SEASONAL.length}] = vec3[${SEASONAL.length}](${SEASONAL.map((kind) => vec3(AUTUMN[kind])).join(", ")});
    float z = treePhase(), draw = instanceColor.y;
    // A face's own draws, the same every frame: its colouring's and its blossom's.
    vec2 face = floor(instanceMatrix[3].xz) + vec2(131.0 * float(gl_VertexID / 3), 0.0);
    float turns = ${num(TURNING)} * weatherLattice(face);
    float opens = weatherLattice(face + vec2(0.0, 977.0));
    c *= summer[kind - 1];
    if (!seasonInLeaf()) c = ${vec3(PALETTE.oakDead)};
    else {
      float green = seasonSince(uLeafOut[kind - 1], z, draw);
      c *= mix(vec3(1.0), ${vec3(0xffffff, FRESH_LEAF)}, clamp(1.0 - green / ${num(FRESH)}, 0.0, 1.0));
      c = mix(c, ${vec3(PALETTE.drought)}, dry);
${FLOWERING_KINDS.map(
  (
    kind,
    k,
  ) => `      float ${kind} = seasonSince(uFlowering[${k}], z, draw) - ${num(BLOSSOM[kind].opens)} * opens;
      if (kind == ${SEASONAL.indexOf(kind) + 1} && ${kind} >= 0.0 && ${kind} < ${num(BLOSSOM[kind].lasts)}) blossom = ${vec3(BLOSSOM[kind].colour)};`,
).join("\n")}
      if (kind != ${GREEN_FALL} && seasonSince(uLeafColour, z, draw + seasonLate(kind)) >= turns) c = autumn[kind - 1], blossom = vec3(0.0);
    }
  } else if (leaf > 0.5) c = mix(c, ${vec3(PALETTE.drought)}, dry);
  float tint = fract(instanceColor.z);
  vec3 tone = tint < 0.5 ? mix(${vec3(0xffffff, TINT[0])}, ${vec3(0xffffff, TINT[1])}, 2.0 * tint) : mix(${vec3(0xffffff, TINT[1])}, ${vec3(0xffffff, TINT[2])}, 2.0 * tint - 1.0);
  vColor.rgb = c * tone;
  vBlossom = blossom * tone;
  // The flowers hang by their face's normal in the world, where surface detail takes the model's.
  if (vBlossom.r > 0.0) {
    mat3 m = mat3(instanceMatrix);
    vFaceNormal = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))));
  }
}
#endif
`

/**
 * GLSL for the fragment stage, before surface detail, the tree variant's alone: a face in flower shows its flowers (`TASSEL`) over its
 * leaves, whether or not the detail is on. The point is the rest pose's, so the flowers sway with their leaves.
 */
export const TREE_BLOSSOM = /* glsl */ `
#ifdef WEATHER_TREE
if (vBlossom.r > 0.0) {
  // Across the face and down it, in cells, every other column half a cell lower.
  vec3 across = normalize(vec3(-vFaceNormal.z, 0.0, vFaceNormal.x + 1e-4));
  vec2 q = vec2(dot(vWeatherWorld, across), dot(vWeatherWorld, cross(across, vFaceNormal))) / vec2(${num(TASSEL.cell[0])}, ${num(TASSEL.cell[1])});
  q.y += 0.5 * mod(floor(q.x), 2.0);
  vec2 cell = floor(q);
  vec2 from = (0.5 + 0.5 * vec2(weatherLattice(cell), weatherLattice(cell + vec2(0.0, 977.0)))) * (1.0 - vec2(${num(TASSEL.share[0])}, ${num(TASSEL.share[1])}));
  vec2 on = (q - cell - from) / vec2(${num(TASSEL.share[0])}, ${num(TASSEL.share[1])});
  if (floor(on) == vec2(0.0)) diffuseColor.rgb = vBlossom;
}
#endif
`

/** The wood floor's colours out of leaf: its leaf litter, and the evergreen undergrowth showing through. */
export const FLOOR = {
  litter: PALETTE.litter,
  undergrowth: PALETTE.forestDark,
} as const
/** How far up a cell's `litter` is shifted for the undergrowth's colour, m: past any phase height. */
const UNDERGROWTH = 1e4

/** What a cell's floor is out of leaf: a broadleaf or mixed wood's litter or undergrowth; any other ground `stays`, paving marked apart. */
export type Floor = keyof typeof FLOOR | "stays" | "paved"

/**
 * A terrain vertex's `litter`, one float: its floor out of leaf and its cell's phase height (within ±5 km). A broadleaf or mixed
 * wood's cell turns to its leaf litter or to its undergrowth (`FLOOR`, its phase height shifted up `UNDERGROWTH`) while the
 * chestnut at that height is out of leaf; any other cell stays (shifted down as far), a paved one further down still,
 * which gathers puddles and mirrors as a road does (render/sky/surface). Every cell has its phase height, as a wood's
 * floor can be drawn across its edge (render/sky/border). Its colour and height in four floats cost the
 * heap 1.9 MB.
 */
export const litterOf = (floor: Floor, phase: number): number =>
  phase + { litter: 0, undergrowth: 1, stays: -1, paved: -2 }[floor] * UNDERGROWTH

/** GLSL a terrain's vertex stage declares: each vertex's floor out of leaf, and whether it is paved (`litterOf`). */
export const FLOOR_SEASON_PARS = /* glsl */ `
${PARS}
attribute float litter;
varying float vPaved;
`

/**
 * GLSL after the terrain's colour: whether it is paved, whether the chestnut at its phase height is out of leaf
 * (`outOfLeaf`, with no draw: the wood's middle tree), and while it is a wood's floor.
 */
export const FLOOR_SEASON = /* glsl */ `
vPaved = float(litter < ${num(-1.5 * UNDERGROWTH)});
float floorShift = floor(litter / ${num(UNDERGROWTH)} + 0.5);
float floorPhase = litter - floorShift * ${num(UNDERGROWTH)};
bool outOfLeaf = seasonSince(uLeafOut[${SEASONAL.indexOf("chestnut")}], floorPhase, 0.0) < 0.0 || seasonSince(uLeafFall, floorPhase, 0.0) >= 0.0;
#ifdef USE_COLOR
if (outOfLeaf && floorShift > -0.5)
  vColor.rgb = floorShift > 0.5 ? ${vec3(FLOOR.undergrowth)} : ${vec3(FLOOR.litter)};
#endif
`
