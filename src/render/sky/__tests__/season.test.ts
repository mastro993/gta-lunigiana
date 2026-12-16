import assert from "node:assert/strict"
import { test } from "node:test"

import { ShaderLib, type Vector2 } from "three"

import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import {
  DRAW,
  type Front,
  leavesOf,
  type Season,
  SEASONAL,
  seasonal,
  seasonOn,
} from "../../../sim/sky/leaves.ts"
import { linear } from "../../geometry.ts"
import { PALETTE } from "../../palette.ts"
import {
  applySeason,
  FLOOR_SEASON,
  FLOOR_SEASON_PARS,
  litterOf,
  SEASON_UNIFORMS,
  seasonCode,
  TREE_SEASON_COLOUR,
  TREE_SEASON_PARS,
  TREE_SEASON_SHAPE,
  treeValues,
} from "../season.ts"
import { patchShader, VARIANTS } from "../surface.ts"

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
  "uniform vec2 uFlowering;",
  "float seasonSince(vec2 front, float z, float draw) { return (front.x - z) / front.y - draw; }",
]
/** The GLSL lines `mirror` copies, block by block, `@` where it reads a number. */
const LINES = {
  treePars: [
    ...PARS,
    "attribute float leaf;",
    "#ifdef USE_INSTANCING_COLOR",
    "int seasonCode() { return int(instanceColor.z); }",
    "int seasonKind() { return seasonCode() & @; }",
    "bool seasonMarcescent() { return (seasonCode() & @) != 0; }",
    "bool seasonInLeaf() {",
    "int kind = seasonKind();",
    "return kind == 0 || (seasonSince(uLeafOut[kind - 1], instanceColor.x, instanceColor.y) >= 0.0 && seasonSince(uLeafFall, instanceColor.x, instanceColor.y) < 0.0);",
    "}",
    "#endif",
  ],
  treeShape: [
    "#ifdef USE_INSTANCING_COLOR",
    "if (leaf > 0.5 && !seasonInLeaf() && !seasonMarcescent()) transformed = vec3(0.0);",
    "#endif",
  ],
  treeColour: [
    "#if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )",
    "{",
    "vec3 c = color;",
    "int kind = seasonKind();",
    "if (kind > 0 && leaf > 0.5) {",
    `const vec3 autumn[${SEASONAL.length}] = vec3[${SEASONAL.length}](${SEASONAL.map(() => RGB_AT).join(", ")});`,
    "float z = instanceColor.x, draw = instanceColor.y;",
    "vec2 face = floor(instanceMatrix[3].xz) + vec2(131.0 * float(gl_VertexID / 3), 0.0);",
    "float turns = @ * weatherLattice(face);",
    "float opens = @ * weatherLattice(face + vec2(0.0, 977.0));",
    `if (kind == @) c *= ${RGB_AT};`,
    `if (!seasonInLeaf()) c = ${RGB_AT};`,
    "else {",
    "float green = seasonSince(uLeafOut[kind - 1], z, draw);",
    `c *= mix(vec3(1.0), ${RGB_AT}, clamp(1.0 - green / @, 0.0, 1.0));`,
    "float flowering = seasonSince(uFlowering, z, draw) - opens;",
    `if ((seasonCode() & @) != 0 && flowering >= 0.0 && flowering < @) c = ${RGB_AT};`,
    "if (seasonSince(uLeafColour, z, draw) >= turns) c = autumn[kind - 1];",
    "}",
    "}",
    "float tint = fract(instanceColor.z);",
    `vColor.rgb = c * (tint < 0.5 ? mix(${RGB_AT}, ${RGB_AT}, 2.0 * tint) : mix(${RGB_AT}, ${RGB_AT}, 2.0 * tint - 1.0));`,
    "}",
    "#endif",
  ],
  floorPars: [...PARS, "attribute float litter;"],
  floor: [
    "#ifdef USE_COLOR",
    "if (litter > @) {",
    "bool undergrowth = litter > @;",
    "float phase = undergrowth ? litter - @ : litter;",
    "if (seasonSince(uLeafOut[@], phase, 0.0) < 0.0 || seasonSince(uLeafFall, phase, 0.0) >= 0.0)",
    `vColor.rgb = undergrowth ? ${RGB_AT} : ${RGB_AT};`,
    "}",
    "#endif",
  ],
} as const

/** What a tree's vertex is drawn as today: whether it stays (else it shrinks away) and its colour. */
interface Drawn {
  readonly kept: boolean
  readonly colour: RGB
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
 * out of it, on the season fronts `applySeason` wrote into `SEASON_UNIFORMS`. A face's two lattice
 * draws, its turning's and its blossom's, are handed in, each in [−1, 1).
 */
const buildMirror = () => {
  const [kindBits, marcescentBit] = numbersOf(TREE_SEASON_PARS, LINES.treePars)
  numbersOf(TREE_SEASON_SHAPE, LINES.treeShape)
  numbersOf(FLOOR_SEASON_PARS, LINES.floorPars)
  const read = (glsl: string, lines: ReadonlyArray<string>) => {
    const numbers = numbersOf(glsl, lines)
    const take = (n: number) => numbers.splice(0, n)
    return { one: () => take(1)[0]!, rgb: () => take(3) as unknown as RGB }
  }
  const t = read(TREE_SEASON_COLOUR, LINES.treeColour)
  const autumn = SEASONAL.map(() => t.rgb()),
    turning = t.one(),
    opening = t.one(),
    oakKind = t.one(),
    oak = t.rgb(),
    dead = t.rgb(),
    fresh = t.rgb(),
    freshDays = t.one(),
    chestnutBit = t.one(),
    lasts = t.one(),
    blossom = t.rgb(),
    tints = [t.rgb(), t.rgb(), t.rgb(), t.rgb()] as const
  const f = read(FLOOR_SEASON, LINES.floor)
  const stays = f.one(),
    shifted = f.one(),
    shift = f.one(),
    floorFront = f.one(),
    undergrowth = f.rgb(),
    litter = f.rgb()
  const since = (front: Vector2, z: number, draw: number) => (front.x - z) / front.y - draw
  const u = SEASON_UNIFORMS
  const decode = (values: ArrayLike<number>) => {
    const code = Math.trunc(values[2]!)
    return {
      code,
      kind: code & kindBits!,
      marcescent: (code & marcescentBit!) !== 0,
      chestnut: (code & chestnutBit) !== 0,
      tint: values[2]! - Math.floor(values[2]!),
    }
  }
  return {
    /** What the shader reads of a tree's values (`treeValues`): its kind (0: no season), its bits and its tint's share. */
    decode,
    /** A tree's vertex of colour `model`, a leaf's (`leaf` 1) or its trunk's and branches' (0), on a face of `face`'s draws. */
    tree: (values: ArrayLike<number>, leaf: number, model: RGB, face: Face = FIRST): Drawn => {
      const z = values[0]!,
        draw = values[1]!,
        { kind, marcescent, chestnut, tint } = decode(values)
      const inLeaf =
        kind === 0 ||
        (since(u.uLeafOut.value[kind - 1]!, z, draw) >= 0 && since(u.uLeafFall.value, z, draw) < 0)
      let c = model
      if (kind > 0 && leaf > 0.5) {
        const turns = turning * face.turn,
          opens = opening * face.open
        if (kind === oakKind) c = times(c, oak)
        if (inLeaf) {
          const green = since(u.uLeafOut.value[kind - 1]!, z, draw)
          c = times(c, mix([1, 1, 1], fresh, Math.min(1, Math.max(0, 1 - green / freshDays))))
          const flowering = since(u.uFlowering.value, z, draw) - opens
          if (chestnut && flowering >= 0 && flowering < lasts) c = blossom
          if (since(u.uLeafColour.value, z, draw) >= turns) c = autumn[kind - 1]!
        } else c = dead
      }
      const by =
        tint < 0.5 ? mix(tints[0], tints[1], 2 * tint) : mix(tints[2], tints[3], 2 * tint - 1)
      return { kept: !(leaf > 0.5 && !inLeaf && !marcescent), colour: times(c, by) }
    },
    /** A terrain vertex of colour `own` whose `litter` (`litterOf`) is `value`, as a float32 attribute holds it. */
    floor: (value: number, own: RGB): RGB => {
      if (!(value > stays)) return own
      const under = value > shifted,
        phase = under ? value - shift : value
      const out =
        since(u.uLeafOut.value[floorFront]!, phase, 0) < 0 ||
        since(u.uLeafFall.value, phase, 0) >= 0
      return out ? (under ? undergrowth : litter) : own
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
/** Writes a day on which a tree at `Z` m, met each season front `days` ago (negative: not yet), every kind's leaf-out alike. */
const fronts = (days: {
  readonly out: number
  readonly colour: number
  readonly fall: number
  readonly flowering: number
}): void => {
  const front = (d: number, rate: number): Front => ({ z: Z + d * rate, rate })
  applySeason({
    out: Object.fromEntries(SEASONAL.map((kind) => [kind, front(days.out, 40)])) as Season["out"],
    colour: front(days.colour, -40),
    fall: front(days.fall, -40),
    flowering: front(days.flowering, 40),
  })
}
/** Midsummer: long in leaf, the flowers over, the colouring and the leaf fall weeks off. */
const SUMMER = { out: 100, colour: -60, fall: -83, flowering: 51 } as const
/** A tree of `kind` at `Z` m drawn on time, as its instance colour carries it. */
const tree = (
  kind: string,
  { marcescent = false, chestnut = false, tint = 0.5 } = {},
): Float32Array => {
  const values = new Float32Array(3)
  treeValues(values, 0, Z, 0, seasonCode(kind, marcescent, chestnut), tint)
  return values
}
/** Each face draw in [−1, 1), 1/32 apart. */
const FACES = Array.from({ length: 64 }, (_, k) => -1 + k / 32)

test("treeValues: a tree's phase height, draw, season code and tint share all survive the floats of its instance colour, the top share too", () => {
  const values = new Float32Array(6)
  for (const kind of [...SEASONAL, "conifer"])
    for (const marcescent of [false, true])
      for (const chestnut of [false, true]) {
        const code = seasonCode(kind, marcescent, chestnut)
        for (const tint of [0, 0.25, 0.5, 0.999, 1 - Number.EPSILON]) {
          treeValues(values, 1, 1312.5, -4.25, code, tint)
          assert.deepEqual([values[3], values[4]], [1312.5, -4.25])
          // The tree shader's reading: the whole part its code, the fraction its share.
          assert.equal(Math.trunc(values[5]!), code, `${kind} ${tint}`)
          assert.ok(Math.abs(values[5]! - code - Math.min(tint, 0.999)) < 1e-5, `${kind} ${tint}`)
          // Its code read back as written: a deciduous kind's own place, an evergreen none, and the two bits.
          const read = mirror().decode(values.subarray(3))
          assert.deepEqual(
            [SEASONAL[read.kind - 1] ?? "none", read.marcescent, read.chestnut],
            seasonal(kind) ? [kind, marcescent, chestnut] : ["none", false, false],
            `${kind} ${marcescent} ${chestnut}`,
          )
          assert.ok(Math.abs(read.tint - Math.min(tint, 0.999)) < 1e-5, `${kind} ${tint}`)
        }
      }
})

test("the GLSL holds verbatim, but for the numbers `mirror` reads out of it, the season lines it copies; the tree program runs the trees' after three's colour, the terrain program the floor's", () => {
  for (const [glsl, lines] of [
    [TREE_SEASON_PARS, LINES.treePars],
    [TREE_SEASON_SHAPE, LINES.treeShape],
    [TREE_SEASON_COLOUR, LINES.treeColour],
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
    assert.equal(v.includes("#define WEATHER_LITTER\n"), variant === "terrain", variant)
  }
})

test("the tree shader's leaves: in leaf by the season fronts as the sight lines' leavesOf has it, every day of the year at every height and draw; out of leaf they shrink away but a marcescent oak's, which turn to its dead ones; the trunk stays", () => {
  const dead = linear(PALETTE.oakDead),
    values = new Float32Array(3),
    seen = { leafy: 0, bare: 0, dead: 0 }
  for (let n = 1; n <= 365; n++) {
    const season = seasonOn(on(n))
    applySeason(season)
    for (const kind of [...SEASONAL, "conifer"])
      for (const marcescent of [false, true])
        for (const z of [-150, 0, 400, 900, 1500, 2054])
          for (const draw of [-DRAW, -2.5, 0, 3.7, DRAW]) {
            treeValues(values, 0, z, draw, seasonCode(kind, marcescent, false), 0.5)
            // The sight lines' crown for the tree the floats carry.
            const crown = leavesOf(season, kind, values[0]!, values[1]!, marcescent),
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

test("the tree shader's colour: an oak in leaf is the broadleaf's crown in linear light times the oak woods' ratio over the chestnut woods on rt_ofc.5k23, (0.9, 0.95, 1.11)", () => {
  fronts(SUMMER)
  const broadleaf = mirror().tree(tree("broadleaf"), 1, GREEN).colour,
    oak = mirror().tree(tree("oak"), 1, GREEN).colour
  assert.ok(near(broadleaf, GREEN), `the summer's crown is the model's own: ${broadleaf}`)
  const ratio = [oak[0] / broadleaf[0], oak[1] / broadleaf[1], oak[2] / broadleaf[2]] as const
  assert.ok(near(ratio, [0.9, 0.95, 1.11]), `${ratio}`)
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

test("the tree shader's colour: after the colouring each face of a crown turns to its kind's autumn colour, half of them by its day, all 10 days after, none 10 days before", () => {
  const AUTUMN = {
    beech: PALETTE.autumnBeech,
    broadleaf: PALETTE.autumnBroadleaf,
    oak: PALETTE.autumnOak,
    poplar: PALETTE.autumnPoplar,
    willow: PALETTE.autumnWillow,
  } as const
  assert.deepEqual(Object.keys(AUTUMN).sort(), [...SEASONAL].sort())
  for (const kind of SEASONAL) {
    const autumn = linear(AUTUMN[kind])
    const turned = (colour: number) => {
      // The leaves fall 23 days after the colouring, so all still hang.
      fronts({ out: 150, colour, fall: colour - 23, flowering: 100 })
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

test("the tree shader's colour: a chestnut blossoms face by face round its full flowering, from 9 days before to 9 after, each face 12 days, half of them on the day; no other tree does, a broadleaf that is no chestnut nor a marcescent oak", () => {
  const blossom = linear(PALETTE.blossom),
    step = 0.25
  /** The days from full flowering a face of draw `open` is in blossom, on tree `values` (`tree`). */
  const blooms = (open: number, values: Float32Array) => {
    const days: Array<number> = []
    for (let s = -15; s <= 30; s += step) {
      // Its full flowering 49 days after its leaf-out: long past the fresh leaves.
      fronts({ out: 49 + s, colour: -100, fall: -123, flowering: s })
      const c = mirror().tree(values, 1, GREEN, { turn: 0, open }).colour
      if (near(c, blossom)) days.push(s)
    }
    return days
  }
  const opening = FACES.map((open) => {
    assert.deepEqual(blooms(open, tree("broadleaf")), [], "no chestnut, no blossom")
    assert.deepEqual(blooms(open, tree("oak", { marcescent: true })), [], "a marcescent oak's")
    const days = blooms(open, tree("broadleaf", { chestnut: true }))
    assert.equal(days.length * step, 12, `the face of draw ${open} blossoms 12 days`)
    assert.equal(days.at(-1)! - days[0]!, 12 - step, "on end")
    return days[0]!
  })
  assert.equal(Math.min(...opening), -9, "the first face opens 9 days before")
  assert.ok(Math.max(...opening) > 8 && Math.max(...opening) <= 9, "the last 9 after")
  const share = opening.filter((s) => s <= 0).length / opening.length
  assert.ok(share > 0.4 && share < 0.6, `${share} open on the day of full flowering`)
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

test("the wood floor: a litter cell shows the leaf litter and an undergrowth cell the dark undergrowth while the broadleaf at its phase height is out of leaf, its own colour in leaf; a cell that stays never changes", () => {
  const own: RGB = [0.05, 0.12, 0.03],
    litter = linear(PALETTE.litter),
    undergrowth = linear(PALETTE.forestDark),
    seen = { leafy: 0, bare: 0 }
  for (let n = 1; n <= 365; n++) {
    const season = seasonOn(on(n))
    applySeason(season)
    for (const phase of [-150, 0, 400, 1000, 1500, 2054]) {
      const crown = leavesOf(season, "broadleaf", phase, 0, false)
      seen[crown === "leafy" ? "leafy" : "bare"]++
      const floor = (cell: "litter" | "undergrowth" | "stays") =>
        mirror().floor(Math.fround(litterOf(cell, phase)), own)
      const what = `at ${phase} m on day ${n}, the broadleaf ${crown}`
      assert.deepEqual(floor("litter"), crown === "leafy" ? own : litter, what)
      assert.deepEqual(floor("undergrowth"), crown === "leafy" ? own : undergrowth, what)
      assert.deepEqual(floor("stays"), own, what)
    }
  }
  assert.ok(seen.leafy > 0 && seen.bare > 0, JSON.stringify(seen))
})
