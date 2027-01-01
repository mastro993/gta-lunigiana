import assert from "node:assert/strict"
import { test } from "node:test"

import { Color, Matrix4, MeshBasicMaterial, ShaderLib, type Vector2, Vector3 } from "three"

import { treeSize } from "../../../sim/map/index.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { MOST_SNOW_ASPECT, snowAspect } from "../../../sim/sky/climate.ts"
import {
  DRAW,
  FLOWERING_KINDS,
  type Front,
  leavesOf,
  type Season,
  SEASONAL,
  seasonal,
  seasonOn,
} from "../../../sim/sky/leaves.ts"
import { drynessOf, FLOW } from "../../../sim/water/flow.ts"
import { linear } from "../../geometry.ts"
import { PALETTE } from "../../palette.ts"
import { VARIANTS as TREES } from "../../tree-models.ts"
import { exposureOf, KINDS } from "../../tree-species.ts"
import { treeMeshes } from "../../trees.ts"
import { DETAIL_FRAGMENT } from "../detail.ts"
import {
  applySeason,
  FLOOR_SEASON,
  FLOOR_SEASON_PARS,
  litterOf,
  SEASON_UNIFORMS,
  seasonCode,
  TREE_BLOSSOM,
  TREE_SEASON_COLOUR,
  TREE_SEASON_PARS,
  TREE_SEASON_SHAPE,
  TREE_VARYINGS,
  treeValues,
} from "../season.ts"
import { patchShader, VARIANTS } from "../surface.ts"
import { lattice } from "./lattice.ts"

type RGB = readonly [number, number, number]
const times = (a: RGB, b: RGB): RGB => [a[0] * b[0], a[1] * b[1], a[2] * b[2]]
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const near = (a: RGB, b: RGB, by = 1e-9): boolean => a.every((v, k) => Math.abs(v - b[k]!) <= by)

/** A number as the GLSL writes it (`glslFloat`). */
const NUMBER = String.raw`-?\d+(?:\.\d+)?(?:e[-+]?\d+)?`
const escape = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/**
 * The numbers `glsl` holds where `lines` hold `@`: its lines, trimmed, blank and comment lines left
 * out, are `lines` in order, verbatim but for those numbers, which `mirror` reads.
 */
const numbersOf = (glsl: string, lines: ReadonlyArray<string>): Array<number> => {
  const held = glsl
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("//"))
  assert.equal(held.length, lines.length, held.join("\n"))
  return held.flatMap((line, k) => {
    const pattern = lines[k]!.split("@").map(escape).join(`(${NUMBER})`)
    const match = new RegExp(`^${pattern}$`).exec(line)
    assert.ok(match !== null, `${line}\n  is not\n${lines[k]}`)
    return match.slice(1).map(Number)
  })
}

const RGB_AT = "vec3(@, @, @)"
/** The season fronts' cells and `seasonSince`, both programs'. */
const PARS = [
  `uniform vec2 uLeafOut[${SEASONAL.length}];`,
  "uniform vec2 uLeafColour;",
  "uniform vec2 uLeafFall;",
  `uniform vec2 uFlowering[${FLOWERING_KINDS.length}];`,
  "float seasonSince(vec2 front, float z, float draw) { return (front.x - z) / front.y - draw; }",
]
/** The GLSL lines `mirror` copies, block by block, `@` where it reads a number. */
const LINES = {
  treePars: [
    ...PARS,
    "uniform float uDryness;",
    "uniform float uSnowLineY;",
    "uniform float uSnowAspect;",
    "attribute float canopy;",
    "attribute float leaf;",
    "attribute vec2 axis;",
    "#ifdef USE_INSTANCING_COLOR",
    "float treePhase() { return floor(instanceColor.x); }",
    "float treeNorth() { return fract(instanceColor.x) * @ - 1.0; }",
    "int seasonCode() { return int(instanceColor.z); }",
    "int seasonKind() { return seasonCode() & @; }",
    "bool seasonMarcescent() { return (seasonCode() & @) != 0; }",
    "float treeExposure() { return float(seasonCode() / @) / @; }",
    `float seasonLate(int kind) { const float late[${SEASONAL.length}] = float[${SEASONAL.length}](${SEASONAL.map(() => "@").join(", ")}); return late[kind - 1]; }`,
    "bool seasonInLeaf() {",
    "int kind = seasonKind();",
    "return kind == 0 || (seasonSince(uLeafOut[kind - 1], treePhase(), instanceColor.y) >= 0.0 && seasonSince(uLeafFall, treePhase(), instanceColor.y + seasonLate(kind)) < 0.0);",
    "}",
    "#endif",
  ],
  treeShape: [
    "#ifdef USE_INSTANCING_COLOR",
    "if (canopy > 0.5 && (leaf > 0.5) != (seasonInLeaf() || seasonMarcescent())) transformed = vec3(0.0);",
    "if (leaf > 0.5) {",
    `const vec2 form[${SEASONAL.length + 1}] = vec2[${SEASONAL.length + 1}](vec2(0.0), ${SEASONAL.map(() => "vec2(@, @)").join(", ")});`,
    "vec2 past = max(vec2(0.0), vec2(transformed.y - @, @ - transformed.y) / vec2(@, @));",
    "transformed.xz = mix(transformed.xz, axis, dot(form[seasonKind()], past));",
    "}",
    "if (seasonKind() == 0) transformed.y -= canopy * @ * dot(transformed.xz, transformed.xz) * clamp((instanceMatrix[3].y + uSnowAspect * treeNorth() - uSnowLineY) / @, 0.0, 1.0);",
    "#endif",
  ],
  treeColour: [
    "vBlossom = vec3(0.0);",
    "#if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )",
    "{",
    "vec3 c = color, blossom = vec3(0.0);",
    "int kind = seasonKind();",
    "float dry = uDryness * treeExposure();",
    "if (kind > 0 && leaf > 0.5) {",
    `const vec3 summer[${SEASONAL.length}] = vec3[${SEASONAL.length}](${SEASONAL.map(() => RGB_AT).join(", ")});`,
    `const vec3 autumn[${SEASONAL.length}] = vec3[${SEASONAL.length}](${SEASONAL.map(() => RGB_AT).join(", ")});`,
    "float z = treePhase(), draw = instanceColor.y;",
    "vec2 face = floor(instanceMatrix[3].xz) + vec2(131.0 * float(gl_VertexID / 3), 0.0);",
    "float turns = @ * weatherLattice(face);",
    "float opens = weatherLattice(face + vec2(0.0, 977.0));",
    "c *= summer[kind - 1];",
    `if (!seasonInLeaf()) c = ${RGB_AT};`,
    "else {",
    "float green = seasonSince(uLeafOut[kind - 1], z, draw);",
    `c *= mix(vec3(1.0), ${RGB_AT}, clamp(1.0 - green / @, 0.0, 1.0));`,
    `c = mix(c, ${RGB_AT}, dry);`,
    ...FLOWERING_KINDS.flatMap((kind) => [
      `float ${kind} = seasonSince(uFlowering[@], z, draw) - @ * opens;`,
      `if (kind == @ && ${kind} >= 0.0 && ${kind} < @) blossom = ${RGB_AT};`,
    ]),
    "if (kind != @ && seasonSince(uLeafColour, z, draw + seasonLate(kind)) >= turns) c = autumn[kind - 1], blossom = vec3(0.0);",
    "}",
    `} else if (leaf > 0.5) c = mix(c, ${RGB_AT}, dry);`,
    "float tint = fract(instanceColor.z);",
    `vec3 tone = tint < 0.5 ? mix(${RGB_AT}, ${RGB_AT}, 2.0 * tint) : mix(${RGB_AT}, ${RGB_AT}, 2.0 * tint - 1.0);`,
    "vColor.rgb = c * tone;",
    "vBlossom = blossom * tone;",
    "if (vBlossom.r > 0.0) {",
    "mat3 m = mat3(instanceMatrix);",
    "vFaceNormal = normalize(m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))));",
    "}",
    "}",
    "#endif",
  ],
  varyings: ["varying float vCanopy;", "varying float vTreeNorth;", "flat varying vec3 vBlossom;"],
  blossom: [
    "#ifdef WEATHER_TREE",
    "if (vBlossom.r > 0.0) {",
    "vec3 across = normalize(vec3(-vFaceNormal.z, 0.0, vFaceNormal.x + 1e-4));",
    "vec2 q = vec2(dot(vWeatherWorld, across), dot(vWeatherWorld, cross(across, vFaceNormal))) / vec2(@, @);",
    "q.y += 0.5 * mod(floor(q.x), 2.0);",
    "vec2 cell = floor(q);",
    "vec2 from = (0.5 + 0.5 * vec2(weatherLattice(cell), weatherLattice(cell + vec2(0.0, 977.0)))) * (1.0 - vec2(@, @));",
    "vec2 on = (q - cell - from) / vec2(@, @);",
    "if (floor(on) == vec2(0.0)) diffuseColor.rgb = vBlossom;",
    "}",
    "#endif",
  ],
  floorPars: [...PARS, "attribute float litter;", "varying float vPaved;"],
  floor: [
    "vPaved = float(litter < @);",
    "float floorShift = floor(litter / @ + 0.5);",
    "float floorPhase = litter - floorShift * @;",
    "bool outOfLeaf = seasonSince(uLeafOut[@], floorPhase, 0.0) < 0.0 || seasonSince(uLeafFall, floorPhase, 0.0) >= 0.0;",
    "#ifdef USE_COLOR",
    "if (outOfLeaf && floorShift > @)",
    `vColor.rgb = floorShift > @ ? ${RGB_AT} : ${RGB_AT};`,
    "#endif",
  ],
} as const

/** What a tree's vertex is drawn as today: whether it stays (else it shrinks away), its colour and its flowers'. */
interface Drawn {
  readonly kept: boolean
  /** Whether its bare tree's twigs are. */
  readonly twigs: boolean
  readonly colour: RGB
  /** The colour of its face's flowers, black for none. */
  readonly blossom: RGB
}
/** A face's two lattice draws, each in [−1, 1): its colouring's (`turn`) and its blossom's (`open`). */
interface Face {
  readonly turn: number
  readonly open: number
}
/** The face whose draws are both 0: it turns on the colouring's day and blossoms on the full flowering's. */
const FIRST: Face = { turn: 0, open: 0 }

/**
 * The tree and wood-floor shaders' season, mirrored from their GLSL (`LINES`) with the numbers read
 * out of it, on the season fronts and the dryness `applySeason` wrote into `SEASON_UNIFORMS`. A
 * face's two lattice draws, its turning's and its blossom's, are handed in, each in [−1, 1).
 */
const buildMirror = () => {
  const [northScale, kindBits, marcescentBit, exposureBit, exposureSteps, ...late] = numbersOf(
    TREE_SEASON_PARS,
    LINES.treePars,
  )
  const [bow, deep] = numbersOf(TREE_SEASON_SHAPE, LINES.treeShape).slice(-2)
  numbersOf(FLOOR_SEASON_PARS, LINES.floorPars)
  const read = (glsl: string, lines: ReadonlyArray<string>) => {
    const numbers = numbersOf(glsl, lines)
    const take = (n: number) => numbers.splice(0, n)
    return { one: () => take(1)[0]!, rgb: () => take(3) as unknown as RGB }
  }
  const t = read(TREE_SEASON_COLOUR, LINES.treeColour)
  const summer = SEASONAL.map(() => t.rgb()),
    autumn = SEASONAL.map(() => t.rgb()),
    turning = t.one(),
    dead = t.rgb(),
    fresh = t.rgb(),
    freshDays = t.one(),
    drought = t.rgb(),
    flowers = FLOWERING_KINDS.map(() => ({
      front: t.one(),
      opens: t.one(),
      kind: t.one(),
      lasts: t.one(),
      colour: t.rgb(),
    })),
    greenFall = t.one(),
    evergreenDrought = t.rgb(),
    tints = [t.rgb(), t.rgb(), t.rgb(), t.rgb()] as const
  const f = read(FLOOR_SEASON, LINES.floor)
  const paved = f.one(),
    shift = f.one(),
    shiftBack = f.one(),
    floorFront = f.one(),
    stays = f.one(),
    shifted = f.one(),
    undergrowth = f.rgb(),
    litter = f.rgb()
  const since = (front: Vector2, z: number, draw: number) => (front.x - z) / front.y - draw
  const u = SEASON_UNIFORMS
  const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
  const decode = (values: ArrayLike<number>) => {
    const code = Math.trunc(values[2]!)
    return {
      phase: Math.floor(values[0]!),
      north: (values[0]! - Math.floor(values[0]!)) * northScale! - 1,
      code,
      kind: code & kindBits!,
      marcescent: (code & marcescentBit!) !== 0,
      exposure: Math.trunc(code / exposureBit!) / exposureSteps!,
      tint: values[2]! - Math.floor(values[2]!),
    }
  }
  return {
    /**
     * What the shader reads of a tree's values (`treeValues`): its phase height, its ground's face, its kind (0: no
     * season), its bits, its exposure to a drought and its tint's share.
     */
    decode,
    /** A tree's vertex of colour `model`, a leaf's (`leaf` 1) or its trunk's and branches' (0), on a face of `face`'s draws. */
    tree: (values: ArrayLike<number>, leaf: number, model: RGB, face: Face = FIRST): Drawn => {
      const draw = values[1]!,
        { phase: z, kind, marcescent, exposure, tint } = decode(values)
      const dry = u.uDryness.value * exposure,
        autumnDraw = draw + (late[kind - 1] ?? 0)
      const inLeaf =
        kind === 0 ||
        (since(u.uLeafOut.value[kind - 1]!, z, draw) >= 0 &&
          since(u.uLeafFall.value, z, autumnDraw) < 0)
      let c = model,
        blossom: RGB = [0, 0, 0]
      if (kind > 0 && leaf > 0.5) {
        const turns = turning * face.turn
        c = times(c, summer[kind - 1]!)
        if (inLeaf) {
          const green = since(u.uLeafOut.value[kind - 1]!, z, draw)
          c = times(c, mix([1, 1, 1], fresh, clamp01(1 - green / freshDays)))
          c = mix(c, drought, dry)
          for (const flower of flowers) {
            const flowering =
              since(u.uFlowering.value[flower.front]!, z, draw) - flower.opens * face.open
            if (kind === flower.kind && flowering >= 0 && flowering < flower.lasts)
              blossom = flower.colour
          }
          if (kind !== greenFall && since(u.uLeafColour.value, z, autumnDraw) >= turns)
            [c, blossom] = [autumn[kind - 1]!, [0, 0, 0]]
        } else c = dead
      } else if (leaf > 0.5) c = mix(c, evergreenDrought, dry)
      const by =
        tint < 0.5 ? mix(tints[0], tints[1], 2 * tint) : mix(tints[2], tints[3], 2 * tint - 1)
      return {
        kept: !(leaf > 0.5 && !inLeaf && !marcescent),
        twigs: !inLeaf && !marcescent,
        colour: times(c, by),
        blossom: times(blossom, by),
      }
    },
    /**
     * How far the shape lowers a tree's vertex at crown space (x, z) of weight `canopy`, crown heights, its crown's base
     * at render y `base` (`instanceMatrix[3].y`) under a snow line at render y `line` (`uSnowLineY`) and the snow aspect
     * `aspect` (`uSnowAspect`).
     */
    drop: (
      values: ArrayLike<number>,
      canopy: number,
      x: number,
      z: number,
      base: number,
      line: number,
      aspect: number,
    ) => {
      const { kind, north } = decode(values)
      return kind === 0
        ? canopy * bow! * (x * x + z * z) * clamp01((base + aspect * north - line) / deep!)
        : 0
    },
    /** Whether a terrain vertex whose `litter` (`litterOf`) is `value` is paved. */
    paved: (value: number): boolean => value < paved,
    /**
     * A terrain vertex of colour `own` whose `litter` (`litterOf`) is `value`, as a float32 attribute holds it, and whether
     * the woods there are out of leaf.
     */
    floor: (value: number, own: RGB): { readonly colour: RGB; readonly out: boolean } => {
      const by = Math.floor(value / shift + 0.5),
        phase = value - by * shiftBack
      const out =
        since(u.uLeafOut.value[floorFront]!, phase, 0) < 0 ||
        since(u.uLeafFall.value, phase, 0) >= 0
      return { colour: out && by > stays ? (by > shifted ? undergrowth : litter) : own, out }
    },
  }
}
let built: ReturnType<typeof buildMirror> | undefined
const mirror = () => (built ??= buildMirror())

/** A crown's leaf colour and a trunk's, linear: the shader starts from the model's. */
const GREEN: RGB = [0.08, 0.2, 0.04],
  BARK: RGB = [0.15, 0.1, 0.06]
/** 08:00 in Rome on day `n` of 2027 (1 January is 1). */
const on = (n: number) => utcFromRome((daysFromCivil(2027, 1, 1) + n - 1) * DAY + 8 * 3600)

/** The phase height of the tree `days` places, m. */
const Z = 500
/**
 * Writes a day on which a tree at `Z` m, met each season front `days` ago (negative: not yet), every kind's leaf-out alike,
 * the woods as dry as `dryness` (none by default).
 */
const fronts = (
  days: {
    readonly out: number
    readonly colour: number
    readonly fall: number
    readonly flowering: number
  },
  dryness = 0,
): void => {
  const front = (d: number, rate: number): Front => ({ z: Z + d * rate, rate })
  applySeason(
    {
      out: Object.fromEntries(SEASONAL.map((kind) => [kind, front(days.out, 40)])) as Season["out"],
      colour: front(days.colour, -40),
      fall: front(days.fall, -40),
      flowering: Object.fromEntries(
        FLOWERING_KINDS.map((kind) => [kind, front(days.flowering, 40)]),
      ) as Season["flowering"],
    },
    dryness,
  )
}
/** Midsummer: long in leaf, the flowers over, the colouring and the leaf fall weeks off. */
const SUMMER = { out: 100, colour: -60, fall: -83, flowering: 51 } as const
/** A tree of `kind` at `Z` m drawn on time, its ground facing `north`, as its instance colour carries it. */
const tree = (
  kind: string,
  { marcescent = false, tint = 0.5, north = 0, exposure = 0 } = {},
): Float32Array => {
  const values = new Float32Array(3)
  treeValues(values, 0, Z, north, 0, seasonCode(kind, marcescent, exposure), tint)
  return values
}
/** Each face draw in [−1, 1), 1/32 apart. */
const FACES = Array.from({ length: 64 }, (_, k) => -1 + k / 32)

test("treeValues: a tree's phase height, face, draw, season code, exposure and tint share all survive the floats of its instance colour, the top share too", () => {
  const values = new Float32Array(6)
  // Whole-metre phase heights from under the sea's level to over the map's top plus the north faces' rise (`ASPECT`).
  for (const phase of [-150, 0, 1312, 2204])
    for (let north = -1; north <= 1; north += 1 / 64) {
      treeValues(values, 1, phase, north, -4.25, 0, 0.5)
      const read = mirror().decode(values.subarray(3))
      assert.equal(read.phase, phase, `${phase} ${north}`)
      assert.ok(Math.abs(read.north - north) < 1e-3, `${phase} ${north}: ${read.north}`)
      assert.equal(values[4], -4.25)
    }
  for (const kind of [...SEASONAL, "conifer", "holm"])
    for (const marcescent of [false, true])
      for (let step = 0; step <= 15; step++) {
        const code = seasonCode(kind, marcescent, step / 15)
        for (const tint of [0, 0.25, 0.5, 0.999, 1 - Number.EPSILON]) {
          treeValues(values, 1, 1312, 0.5, -4.25, code, tint)
          // The tree shader's reading: the whole part its code, the fraction its share.
          assert.equal(Math.trunc(values[5]!), code, `${kind} ${tint}`)
          assert.ok(Math.abs(values[5]! - code - Math.min(tint, 0.999)) < 1e-5, `${kind} ${tint}`)
          // Its code read back as written: a deciduous kind's own place, an evergreen none, the bit and the exposure.
          const read = mirror().decode(values.subarray(3))
          const what = `${kind} ${marcescent} ${step}`
          assert.deepEqual(
            [SEASONAL[read.kind - 1] ?? "none", read.marcescent],
            seasonal(kind) ? [kind, marcescent] : ["none", false],
            what,
          )
          assert.ok(Math.abs(read.exposure - step / 15) < 1e-9, what)
          assert.ok(Math.abs(read.tint - Math.min(tint, 0.999)) < 1e-5, `${kind} ${tint}`)
        }
      }
  // An exposure between steps is held at the nearest, and one out of [0, 1] at its end.
  for (const [exposure, held] of [
    [0.34, 5 / 15],
    [-0.2, 0],
    [1.4, 1],
  ] as const)
    assert.ok(Math.abs(mirror().decode(tree("oak", { exposure })).exposure - held) < 1e-9)
})

test("the GLSL holds verbatim, but for the numbers `mirror` reads out of it, the season lines it copies; the tree program runs the trees' after three's colour, the terrain program the floor's", () => {
  for (const [glsl, lines] of [
    [TREE_SEASON_PARS, LINES.treePars],
    [TREE_SEASON_SHAPE, LINES.treeShape],
    [TREE_SEASON_COLOUR, LINES.treeColour],
    [TREE_VARYINGS, LINES.varyings],
    [TREE_BLOSSOM, LINES.blossom],
    [FLOOR_SEASON_PARS, LINES.floorPars],
    [FLOOR_SEASON, LINES.floor],
  ] as const)
    numbersOf(glsl, lines)
  for (const variant of VARIANTS) {
    const shader = {
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
      uniforms: {},
    }
    patchShader(shader, variant)
    const v = shader.vertexShader
    for (const block of [
      TREE_SEASON_PARS,
      TREE_SEASON_SHAPE,
      TREE_SEASON_COLOUR,
      FLOOR_SEASON_PARS,
      FLOOR_SEASON,
    ])
      assert.equal(v.split(block).length - 1, 1, `${variant}: ${block}`)
    // The colours after three's colour chunk, which took the tree's values for a colour.
    for (const block of [TREE_SEASON_COLOUR, FLOOR_SEASON])
      assert.ok(v.indexOf("#include <color_vertex>") < v.indexOf(block), variant)
    assert.equal(v.includes("#define WEATHER_TREE\n"), variant === "tree", variant)
    // The flowers over the leaves' colour, under surface detail, the wet and the snow.
    const f = shader.fragmentShader
    assert.equal(f.split(TREE_BLOSSOM).length - 1, 1, variant)
    assert.ok(f.indexOf("#include <color_fragment>") < f.indexOf(TREE_BLOSSOM), variant)
    assert.ok(f.indexOf(TREE_BLOSSOM) < f.indexOf(DETAIL_FRAGMENT), variant)
    assert.equal(v.includes("#define WEATHER_LITTER\n"), variant === "terrain", variant)
  }
})

test("the tree shader's leaves: in leaf by the season fronts as the sight lines' leavesOf has it, every day of the year at every height and draw; out of leaf they shrink away but a marcescent oak's, which turn to its dead ones; the trunk stays", () => {
  const dead = linear(PALETTE.oakDead),
    values = new Float32Array(3),
    seen = { leafy: 0, bare: 0, dead: 0 }
  for (let n = 1; n <= 365; n++) {
    const season = seasonOn(on(n))
    applySeason(season, 0)
    for (const kind of [...SEASONAL, "conifer", "holm"])
      for (const marcescent of [false, true])
        for (const z of [-150, 0, 400, 900, 1500, 2054])
          for (const draw of [-DRAW, -2.5, 0, 3.7, DRAW]) {
            treeValues(values, 0, z, 0.5, draw, seasonCode(kind, marcescent, 1), 0.5)
            // The sight lines' crown for the tree the floats carry.
            const crown = leavesOf(
                season,
                kind,
                mirror().decode(values).phase,
                values[1]!,
                marcescent,
              ),
              leaf = mirror().tree(values, 1, GREEN),
              trunk = mirror().tree(values, 0, BARK)
            const what = `${kind}${marcescent ? " (marcescent)" : ""} at ${z} m drawn ${draw} on day ${n}`
            seen[crown]++
            assert.equal(leaf.kept, crown !== "bare", what)
            if (crown === "dead") assert.ok(near(leaf.colour, dead), what)
            if (crown === "leafy") assert.ok(!near(leaf.colour, dead), what)
            assert.ok(trunk.kept && near(trunk.colour, BARK), what)
          }
  }
  assert.ok(seen.leafy > 0 && seen.bare > 0 && seen.dead > 0, JSON.stringify(seen))
})

/** The summer colours on rt_ofc.5k23 of the kinds drawn on the chestnut's crown, over the chestnut woods', linear. */
const SUMMER_RATIO = {
  oak: [0.9, 0.95, 1.11],
  hornbeam: [1.04, 1.03, 1.06],
  robinia: [0.8, 0.89, 1],
  alder: [0.84, 0.92, 0.94],
} as const

test("the tree shader's colour: an oak, a hop-hornbeam, a robinia or an alder in leaf is the chestnut's crown in linear light times its woods' ratio over the chestnut woods on rt_ofc.5k23; a chestnut, the rest of the broadleaf and the kinds on crowns of their own wear their model's colour", () => {
  fronts(SUMMER)
  for (const kind of SEASONAL) {
    const colour = mirror().tree(tree(kind), 1, GREEN).colour
    const ratio = [colour[0] / GREEN[0], colour[1] / GREEN[1], colour[2] / GREEN[2]] as const
    const own = (SUMMER_RATIO as Readonly<Record<string, RGB>>)[kind] ?? [1, 1, 1]
    assert.ok(near(ratio, own), `${kind}: ${ratio}`)
  }
})

test("the tree shader's colour: the new leaves are lighter and yellower from the leaf-out, darkening each day to the summer's by 21 days after", () => {
  // Luminance, linear.
  const light = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  let before = Number.POSITIVE_INFINITY
  for (const days of [0, 1, 5, 10.5, 15, 20, 20.9]) {
    fronts({ ...SUMMER, out: days })
    const c = mirror().tree(tree("beech"), 1, GREEN).colour
    assert.ok(light(c) > light(GREEN) && light(c) < before, `${days} days after: ${c}`)
    assert.ok(c[0] > GREEN[0] && c[1] > GREEN[1] && c[2] < GREEN[2], `yellower ${days} days after`)
    before = light(c)
  }
  for (const days of [21, 22, 60]) {
    fronts({ ...SUMMER, out: days })
    assert.ok(near(mirror().tree(tree("beech"), 1, GREEN).colour, GREEN), `${days} days after`)
  }
})

test("the tree shader's colour: after its colouring each face of a crown turns to its kind's autumn colour, half of them by its day, all 10 days after, none 10 days before; the hop-hornbeam's colouring 13 days after the others'; the alder's crown never turns, a drought's browning and all", () => {
  const AUTUMN = {
    beech: PALETTE.autumnBeech,
    chestnut: PALETTE.autumnBroadleaf,
    broadleaf: PALETTE.autumnBroadleaf,
    oak: PALETTE.autumnOak,
    hornbeam: PALETTE.autumnBroadleaf,
    robinia: PALETTE.autumnPoplar,
    alder: new Color(PALETTE.forest).multiply(new Color(...SUMMER_RATIO.alder)).getHex(),
    poplar: PALETTE.autumnPoplar,
    willow: PALETTE.autumnWillow,
  } as const
  assert.deepEqual(Object.keys(AUTUMN).sort(), [...SEASONAL].sort())
  const LATE: Readonly<Record<string, number>> = { hornbeam: 13 }
  for (const kind of SEASONAL.filter((kind) => kind !== "alder")) {
    const autumn = linear(AUTUMN[kind]),
      late = LATE[kind] ?? 0
    const turned = (colour: number) => {
      // The leaves fall 23 days after the colouring, so all still hang.
      fronts({ out: 150, colour: colour + late, fall: colour + late - 23, flowering: 100 })
      return FACES.filter((turn) =>
        near(mirror().tree(tree(kind), 1, GREEN, { turn, open: 0 }).colour, autumn),
      ).length
    }
    assert.equal(turned(-10.5), 0, kind)
    const share = turned(0) / FACES.length
    assert.ok(share > 0.4 && share < 0.6, `${kind}: ${share} turned on the day`)
    assert.equal(turned(10), FACES.length, kind)
    assert.equal(turned(17), FACES.length, kind)
  }
  // The alder drops its leaves green: each face keeps the colour it wore before the colouring, browned in a drought or not.
  const alder = (colour: number, dryness: number) => {
    fronts({ out: 150, colour, fall: colour - 23, flowering: 100 }, dryness)
    return FACES.map(
      (turn) => mirror().tree(tree("alder", { exposure: 1 }), 1, GREEN, { turn, open: 0 }).colour,
    )
  }
  for (const dryness of [0, 1])
    for (const colour of [0, 10, 17])
      assert.deepEqual(alder(colour, dryness), alder(-10.5, dryness), `${dryness}: ${colour} days`)
  assert.ok(!near(alder(17, 1)[0]!, alder(17, 0)[0]!), "a drought's browning holds")
})

test("the tree shader's colour: out of leaf a marcescent oak's crown holds its dead leaves' colour, before the leaf-out as after the fall; the rest shrink away", () => {
  const dead = linear(PALETTE.oakDead)
  for (const days of [
    { out: -5, colour: -200, fall: -223, flowering: -54 },
    { out: 300, colour: 40, fall: 17, flowering: 245 },
  ]) {
    fronts(days)
    const kept = mirror().tree(tree("oak", { marcescent: true }), 1, GREEN)
    assert.ok(kept.kept && near(kept.colour, dead), `${kept.colour}`)
    assert.equal(mirror().tree(tree("oak"), 1, GREEN).kept, false)
    assert.equal(mirror().tree(tree("beech"), 1, GREEN).kept, false)
    assert.ok(near(mirror().tree(tree("oak", { marcescent: true }), 0, BARK).colour, BARK))
  }
})

test("the tree shader's colour: a chestnut blossoms cream face by face round its full flowering, from 9 days before to 9 after, and a robinia white from 6 days before to 6 after, each face 12 days, half of them on the day; no other tree does, nor a marcescent oak", () => {
  const step = 0.25
  for (const [kind, colour, opens] of [
    ["chestnut", PALETTE.blossom, 9],
    ["robinia", PALETTE.robiniaBlossom, 6],
  ] as const) {
    const blossom = linear(colour)
    /** The days from full flowering a face of draw `open` is in blossom, on tree `values` (`tree`). */
    const blooms = (open: number, values: Float32Array) => {
      const days: Array<number> = []
      for (let s = -15; s <= 30; s += step) {
        // Its full flowering 49 days after its leaf-out: long past the fresh leaves.
        fronts({ out: 49 + s, colour: -100, fall: -123, flowering: s })
        const face = mirror().tree(values, 1, GREEN, { turn: 0, open })
        // The leaves under the flowers keep their own colour, and a face in no flower its frame.
        assert.deepEqual(face.colour, mirror().tree(values, 1, GREEN).colour)
        if (face.blossom.every((v) => v === 0)) continue
        assert.ok(near(face.blossom, blossom), `${face.blossom}`)
        days.push(s)
      }
      return days
    }
    const opening = FACES.map((open) => {
      for (const other of SEASONAL)
        if (!FLOWERING_KINDS.some((k) => k === other))
          assert.deepEqual(blooms(open, tree(other)), [], `no ${other}`)
      assert.deepEqual(blooms(open, tree("oak", { marcescent: true })), [], "a marcescent oak's")
      const days = blooms(open, tree(kind))
      assert.equal(days.length * step, 12, `${kind}: the face of draw ${open} blossoms 12 days`)
      assert.equal(days.at(-1)! - days[0]!, 12 - step, "on end")
      return days[0]!
    })
    assert.equal(Math.min(...opening), -opens, `${kind}: the first face opens ${opens} days before`)
    assert.ok(
      Math.max(...opening) > opens - 1 && Math.max(...opening) <= opens,
      `the last ${opens} after`,
    )
    const share = opening.filter((s) => s <= 0).length / opening.length
    assert.ok(share > 0.4 && share < 0.6, `${kind}: ${share} open on the day of full flowering`)
  }
})

/** A face's normal in the world, as the vertex stage hands it to the fragments, of a model's `normal` and a tree's `matrix`. */
const blossomFace = (normal: Vector3, matrix: Matrix4): Vector3 => {
  const axes = [0, 1, 2].map((k) => new Vector3().setFromMatrixColumn(matrix, k))
  const out = new Vector3()
  axes.forEach((axis, k) => out.addScaledVector(axis, normal.getComponent(k) / axis.dot(axis)))
  return out.normalize()
}

/** Whether the fragment at world point `p` of a face in flower, its normal `face`, shows a flower: `TREE_BLOSSOM` in JS. */
const flowerAt = (() => {
  const [w, h, wide, tall, wide2, tall2] = numbersOf(TREE_BLOSSOM, LINES.blossom)
  assert.deepEqual([wide2, tall2], [wide, tall])
  return (p: Vector3, face: Vector3): boolean => {
    const across = new Vector3(-face.z, 0, face.x + 1e-4).normalize(),
      x = p.dot(across) / w!,
      i = Math.floor(x),
      y = p.dot(across.clone().cross(face)) / h! + 0.5 * (((i % 2) + 2) % 2),
      j = Math.floor(y)
    const left = (0.5 + 0.5 * lattice(i, j)) * (1 - wide!),
      top = (0.5 + 0.5 * lattice(i, j + 977)) * (1 - tall!)
    return Math.floor((x - i - left) / wide!) === 0 && Math.floor((y - j - top) / tall!) === 0
  }
})()

test("the tree shader's blossom: no face of a chestnut of 0.05 m² or more, from the smallest crown to the largest, is wholly in flower, and the flowers cover half of a crown's faces in flower, within 10 points, with surface detail on or off; they hang on the leaves' rest pose, so neither the view nor the wind moves them", () => {
  // What the flowers' places read: the face, the rest pose, and no uniform.
  assert.deepEqual([...new Set(TREE_BLOSSOM.match(/\b(?:[uv][A-Z]\w*|gl_\w+)/g))].toSorted(), [
    "vBlossom",
    "vFaceNormal",
    "vWeatherWorld",
  ])
  // That point is the vertex as the season left it, taken before the wind moves it.
  const shader = {
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
    uniforms: {},
  }
  patchShader(shader, "tree")
  const v = shader.vertexShader,
    order = [
      TREE_SEASON_SHAPE,
      "vec3 weatherRest = transformed;",
      "transformed += vec3(",
      "vec4 weatherAt = vec4(weatherRest, 1.0);",
      "vWeatherWorld = (modelMatrix * weatherAt).xyz;",
    ].map((line) => {
      assert.equal(v.split(line).length - 1, 1, line)
      return v.indexOf(line)
    })
  assert.deepEqual(
    order,
    order.toSorted((a, b) => a - b),
  )
  // The face's own normal first, which a face in flower overrides with the world's.
  assert.ok(v.indexOf("vFaceNormal = normal;") < v.indexOf(TREE_SEASON_COLOUR))
  const site = (flat: number) =>
    ({
      kind: "chestnut",
      wood: false,
      snag: false,
      phase: Z,
      north: 0,
      lean: [0, 0],
      flat,
    }) as const
  const trees: Array<number> = []
  for (const [height, crown] of [
    [2.5, 1],
    [6, 2],
    [12, 3.5],
    [22, 6],
  ] as const)
    for (let n = 0; n < 6; n++)
      trees.push(
        -9000 + 31.7 * trees.length,
        4000 - 17.3 * trees.length,
        treeSize({ height, crown }),
        3 * n,
      )
  const meshes = treeMeshes(
    trees,
    new MeshBasicMaterial(),
    () => 200,
    Array.from({ length: trees.length / 4 }, (_, n) => site(n % 2)),
  )
  const matrix = new Matrix4(),
    STEPS = 24
  let area = 0,
    flowers = 0,
    smallest = Infinity
  for (const mesh of meshes) {
    const at = mesh.geometry.getAttribute("position"),
      normals = mesh.geometry.getAttribute("normal"),
      leaf = mesh.geometry.getAttribute("leaf")
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      for (let v = 0; v < at.count; v += 3) {
        if (leaf.getX(v) < 0.5) continue
        const [a, b, c] = [0, 1, 2].map((k) =>
          new Vector3().fromBufferAttribute(at, v + k).applyMatrix4(matrix),
        ) as [Vector3, Vector3, Vector3]
        const ab = b.clone().sub(a),
          ac = c.clone().sub(a),
          normal = ab.clone().cross(ac),
          size = normal.length() / 2
        const face = blossomFace(new Vector3().fromBufferAttribute(normals, v), matrix)
        assert.ok(face.dot(normal.normalize()) > 1 - 1e-6, `${face.toArray()}`)
        let shown = 0,
          points = 0
        for (let s = 0.5; s < STEPS; s++)
          for (let t = 0.5; s + t < STEPS; t++) {
            const p = a
              .clone()
              .addScaledVector(ab, s / STEPS)
              .addScaledVector(ac, t / STEPS)
            points++
            if (flowerAt(p, face)) shown++
          }
        const share = shown / points
        // A smaller face is a dozen texels at the walking zoom, less than one flower and the leaves round it.
        if (size >= 0.05)
          assert.ok(share > 0 && share < 0.9, `a face of ${size} m² is ${share} in flower`)
        area += size
        flowers += share * size
        smallest = Math.min(smallest, size)
      }
    }
  }
  assert.ok(smallest < 0.35, `${smallest} m²`)
  const cover = flowers / area
  assert.ok(Math.abs(cover - 0.425) < 0.01, `${cover}`)
})

test("the tree shader's colour: the tint runs smoothly from the shaded crowns' (0.75, 0.78, 0.72) through white to the sunlit ones' (1.35, 1.3, 1.1), on every tree, its trunk too", () => {
  fronts(SUMMER)
  for (const [kind, leaf] of [
    ["conifer", 1],
    ["broadleaf", 1],
    ["oak", 0],
  ] as const) {
    const ratio = (tint: number) => {
      const c = mirror().tree(tree(kind, { tint }), leaf, GREEN).colour,
        base = mirror().tree(tree(kind, { tint: 0.5 }), leaf, GREEN).colour
      return [c[0] / base[0], c[1] / base[1], c[2] / base[2]] as const
    }
    assert.ok(near(ratio(0), [0.75, 0.78, 0.72], 1e-6), `${kind}: ${ratio(0)}`)
    assert.ok(near(ratio(0.5), [1, 1, 1]), kind)
    assert.ok(near(ratio(1), [1.35, 1.3, 1.1], 1e-3), `${kind}: ${ratio(1)}`)
    for (let tint = 0.01; tint <= 1; tint += 0.01)
      assert.ok(near(ratio(tint), ratio(tint - 0.01), 0.013), `${kind}: a step at ${tint}`)
  }
})

test("exposureOf: a drought shows the more the lower a tree stands, none from 1000 m up; in a wood all of it on a south face (its normal 0.5 south or more), a third on level ground or a north face; alone all of it; an olive or a holm oak a third of a lone tree's wherever it stands; a poplar or a willow none", () => {
  const heights = Array.from({ length: 49 }, (_, k) => -200 + 50 * k)
  for (const kind of KINDS) {
    const none = kind === "poplar" || kind === "willow"
    for (const wood of [true, false])
      for (const north of [-1, -0.7, -0.5, -0.25, 0, 0.5, 1]) {
        const what = `${kind} ${wood ? "in a wood" : "alone"} facing ${north}`
        const shown = heights.map((z) => exposureOf(z, north, kind, wood))
        if (none) {
          assert.ok(
            shown.every((e) => e === 0),
            `${what}: on its bank it drinks from the stream`,
          )
          continue
        }
        if (kind === "olive" || kind === "holm") {
          // Made for dry summers: a third of what a lone tree at its height shows, whatever its face.
          heights.forEach((z, k) => {
            const lone = exposureOf(z, 0, "broadleaf", false)
            assert.ok(Math.abs(shown[k]! - lone / 3) < 1e-12, `${what} at ${z} m`)
          })
          continue
        }
        // Lower is more: never less further down, some below 1000 m, none from it up.
        heights.forEach((z, k) => {
          assert.ok(k === 0 || shown[k]! <= shown[k - 1]!, `${what} at ${z} m`)
          assert.equal(shown[k]! > 0, z < 1000, `${what} at ${z} m`)
        })
        const [at300, at600, at900] = [300, 600, 900].map((z) => exposureOf(z, north, kind, wood))
        assert.ok(at300! > at600! && at600! > at900!, what)
      }
    if (none || kind === "olive" || kind === "holm") continue
    // Low down, at 150 m.
    for (const north of [-1, -0.7, -0.5]) assert.equal(exposureOf(150, north, kind, true), 1)
    for (const north of [0, 0.3, 1])
      assert.ok(Math.abs(exposureOf(150, north, kind, true) - 1 / 3) < 1e-12, `${kind} ${north}`)
    const between = exposureOf(150, -0.25, kind, true)
    assert.ok(between > 1 / 3 && between < 1, `${kind}: a gentle south face ${between}`)
    for (const north of [-1, -0.25, 0, 1]) assert.equal(exposureOf(150, north, kind, false), 1)
    // Higher up the wood's shares hold: a south face's all of a lone tree's, level ground's a third.
    for (const z of [400, 700]) {
      const alone = exposureOf(z, 0, kind, false)
      assert.ok(alone > 0 && alone < 1, `${kind} at ${z} m`)
      assert.equal(exposureOf(z, -0.5, kind, true), alone)
      assert.ok(Math.abs(exposureOf(z, 0, kind, true) - alone / 3) < 1e-12, `${kind} at ${z} m`)
    }
  }
})

test("a chestnut's crown through the year, on every model: in June all leaf and no twig, each face its summer green; on its colouring day some faces turned and some not, patch by patch; browned all over by a drought; after the fall its leaves gone and its bare tree's twigs in their place", () => {
  const values = tree("chestnut", { exposure: 1 }),
    autumn = mirror().tree(
      values,
      1,
      (fronts({ out: 200, colour: 30, fall: -1, flowering: 150 }), GREEN),
    )
  for (const { age, model } of TREES.chestnut) {
    const leaf = model.getAttribute("leaf")
    /** What each of the crown's faces shows, its draws by its place in the model as the shader's `gl_VertexID` gives it. */
    const faces = () =>
      Array.from({ length: leaf.count / 3 }, (_, k) => k)
        .filter((k) => leaf.getX(3 * k) === 1)
        .map((k) =>
          mirror().tree(values, 1, GREEN, {
            turn: lattice(40 + 131 * k, -70),
            open: lattice(40 + 131 * k, -70 + 977),
          }),
        )
    fronts(SUMMER)
    const june = faces()
    for (const face of june)
      assert.ok(face.kept && !face.twigs && near(face.colour, june[0]!.colour), age)
    fronts(SUMMER, 1)
    for (const face of faces()) assert.ok(!near(face.colour, june[0]!.colour, 0.01), age)
    fronts({ out: 180, colour: 0, fall: -23, flowering: 130 })
    const turned = faces().filter(({ colour }) => near(colour, autumn.colour)).length / june.length
    assert.ok(turned > 0.35 && turned < 0.65, `${age}: ${turned} turned on the day`)
    fronts({ out: 200, colour: 30, fall: 7, flowering: 150 })
    for (const face of faces()) assert.ok(!face.kept && face.twigs, age)
  }
})

/** The rivers with `soil` mm in the soil, which is also the season's lowest. */
const rivers = (soil: number) => ({ snow: 0, soil, low: soil, quick: 0, slow: 0 })

test("the tree shader's colour: with the soil store empty in July a low crown in leaf on a south face is browner than one on a north face at its height, a broadleaf's as a conifer's, its trunk never; with the store full, or at the 30 summers' median store, both keep their summer green", () => {
  const july = utcFromRome(daysFromCivil(2027, 7, 15) * DAY + 12 * 3600),
    drought = linear(PALETTE.drought)
  /** How far a colour stands from the drought's, linear. */
  const away = (c: RGB) => Math.hypot(c[0] - drought[0], c[1] - drought[1], c[2] - drought[2])
  assert.equal(drynessOf(rivers(0), july), 1, "an empty store is the fullest drought")
  for (const kind of ["broadleaf", "conifer"] as const) {
    /** A crown in a wood on ground at 150 m facing `north`, the soil store holding `soil` mm: its leaf's colour, or its trunk's. */
    const crown = (north: number, soil: number, leaf = 1) => {
      fronts(SUMMER, drynessOf(rivers(soil), july))
      const exposure = exposureOf(150, north, kind, true)
      return mirror().tree(tree(kind, { north, exposure }), leaf, leaf ? GREEN : BARK).colour
    }
    const south = crown(-0.5, 0),
      north = crown(0.5, 0)
    assert.ok(away(south) < away(north), `${kind}: south ${south}, north ${north}`)
    assert.ok(away(north) < away(GREEN), `${kind}: the north face's crown browns too, less`)
    assert.ok(near(crown(-0.5, 0, 0), BARK), `${kind}: the trunk keeps its bark`)
    for (const soil of [FLOW.capacity, 0.4 * FLOW.capacity])
      for (const face of [-0.5, 0.5])
        assert.ok(near(crown(face, soil), GREEN), `${kind} facing ${face} with ${soil} mm`)
  }
})

test("the tree shader's shape: under heavy snow an evergreen's crown bows its tips a tenth of its height at its reach, by the square of the distance from its axis, all of it once its base stands 300 m over the snow line at its face, which stands the day's snow aspect lower for each unit of its ground's normal toward the north; a deciduous crown and a trunk never move, nor any crown with its base under the line", () => {
  // The snow line at render y 900; a crown space vertex (x, z) at its reach, or at half of it; December's snow aspect, and
  // March's.
  const line = 900,
    reach = [0.6, 0.8] as const,
    half = [0.3, -0.4] as const,
    march = snowAspect(utcFromRome(daysFromCivil(2027, 3, 16) * DAY + 12 * 3600))
  const drop = (
    values: Float32Array,
    over: number,
    [x, z]: readonly [number, number] = reach,
    aspect = MOST_SNOW_ASPECT,
  ) => mirror().drop(values, 1, x, z, line + over, line, aspect)
  for (const kind of ["conifer", "pine", "olive", "holm"]) {
    const level = tree(kind, { exposure: 1 })
    for (const [over, most] of [
      [-200, 0],
      [-1, 0],
      [0, 0],
      [75, 0.025],
      [150, 0.05],
      [300, 0.1],
      [900, 0.1],
    ] as const) {
      assert.ok(
        Math.abs(drop(level, over) - most) < 1e-5,
        `${kind} ${over} m over: ${drop(level, over)}`,
      )
      assert.ok(
        Math.abs(drop(level, over, half) - most / 4) < 1e-5,
        `${kind} ${over} m over, half way out`,
      )
    }
    // The trunk and the twigs' weight: only the canopy bows.
    assert.equal(mirror().drop(level, 0, ...reach, line + 900, line, MOST_SNOW_ASPECT), 0, kind)
    // A face turned north holds the snow as level ground the snow aspect higher for each unit of its normal's north part, to the
    // 5e-5 of north the instance colour's float holds the face to: 1.5e-5 of the bow under December's aspect.
    for (const aspect of [MOST_SNOW_ASPECT, march])
      for (const north of [-1, -0.5, 0.25, 0.5, 1])
        for (const over of [-400, -100, 0, 50, 150, 280, 500]) {
          const facing = drop(tree(kind, { north }), over, reach, aspect)
          assert.ok(
            Math.abs(facing - drop(level, over + aspect * north)) < 2e-5,
            `${kind} facing ${north}, ${over} m over, ${aspect} m a unit of north`,
          )
          if (over + aspect * north <= 0)
            assert.equal(facing, 0, `${kind} under the line at its face`)
        }
    // At 100 m over the line in December a 30° north face bows fully, a 30° south face not at all.
    assert.ok(Math.abs(drop(tree(kind, { north: 0.5 }), 100) - 0.1) < 1e-5, kind)
    assert.equal(drop(tree(kind, { north: -0.5 }), 100), 0, kind)
  }
  for (const kind of SEASONAL)
    for (const north of [-1, 0, 1])
      assert.equal(drop(tree(kind, { north, exposure: 1 }), 900), 0, `${kind} facing ${north}`)
})

test("the wood floor: a litter cell shows the leaf litter and an undergrowth cell the dark undergrowth while the chestnut at its phase height is out of leaf, its own colour in leaf; a cell that stays, paved or not, never changes, and only the paved one is paving; every cell knows whether the woods there are out of leaf, for the wood across its border", () => {
  const own: RGB = [0.05, 0.12, 0.03],
    litter = linear(PALETTE.litter),
    undergrowth = linear(PALETTE.forestDark),
    seen = { leafy: 0, bare: 0 }
  for (let n = 1; n <= 365; n++) {
    const season = seasonOn(on(n))
    applySeason(season, 0)
    for (const phase of [-150, 0, 400, 1000, 1500, 2054]) {
      const crown = leavesOf(season, "chestnut", phase, 0, false)
      seen[crown === "leafy" ? "leafy" : "bare"]++
      const floor = (cell: Parameters<typeof litterOf>[0]) =>
        mirror().floor(Math.fround(litterOf(cell, phase)), own).colour
      const what = `at ${phase} m on day ${n}, the chestnut ${crown}`
      assert.deepEqual(floor("litter"), crown === "leafy" ? own : litter, what)
      assert.deepEqual(floor("undergrowth"), crown === "leafy" ? own : undergrowth, what)
      for (const cell of ["stays", "paved"] as const) assert.deepEqual(floor(cell), own, what)
      for (const cell of ["litter", "undergrowth", "stays", "paved"] as const) {
        const value = Math.fround(litterOf(cell, phase))
        assert.equal(mirror().paved(value), cell === "paved", what)
        assert.equal(mirror().floor(value, own).out, crown !== "leafy", what)
      }
    }
  }
  assert.ok(seen.leafy > 0 && seen.bare > 0, JSON.stringify(seen))
})
