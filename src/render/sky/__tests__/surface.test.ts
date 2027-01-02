import assert from "node:assert/strict"
import { test } from "node:test"

import {
  Color,
  Euler,
  type IUniform,
  Matrix3,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  ShaderChunk,
  ShaderLib,
  Vector2,
  Vector3,
} from "three"

import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import {
  airAt,
  type Air,
  celsiusAt,
  NO_SNOW,
  normalsAt,
  snowAspect,
} from "../../../sim/sky/climate.ts"
import {
  EDGE,
  groundAt,
  HIGHEST_SNOW,
  MELT_BAND,
  snowCoverAt,
  snowEdge,
} from "../../../sim/sky/local.ts"
import { bloodMaterial } from "../../blood.ts"
import {
  actorMaterial,
  decalMaterial,
  solidMaterial,
  terrainMaterial,
  treeMaterial,
  vehicleMaterial,
  waterMaterial,
} from "../../geometry.ts"
import { yOf } from "../../ground.ts"
import { viewAxes } from "../../pipeline.ts"
import { CUT_UNIFORMS } from "../../see-through.ts"
import { THROAT_UNIFORMS } from "../../throats.ts"
import { SECTION_UNIFORMS } from "../../underground/section.ts"
import { SHADE_UNIFORMS } from "../actor-shade.ts"
import { HILL_UNIFORMS } from "../hill-shade.ts"
import { LAMP_UNIFORMS } from "../lamp-light.ts"
import { WALL_UNIFORMS } from "../lamp-walls.ts"
import { treeValues } from "../season.ts"
import { CUT_FRAGMENT } from "../surface-cut.ts"
import {
  applySurface,
  driftClouds,
  patchShader,
  type Surface,
  VARIANTS,
  type Variant,
  weatherMaterial,
} from "../surface.ts"
import { type GustFront, rollGusts } from "../sway.ts"
import { SKY_UNIFORMS } from "../uniforms.ts"
import { lattice } from "./lattice.ts"

/** A fresh copy of three's Lambert program source, as `onBeforeCompile` receives it. */
const lambert = () => ({
  vertexShader: ShaderLib.lambert.vertexShader,
  fragmentShader: ShaderLib.lambert.fragmentShader,
  uniforms: {} as Record<string, IUniform>,
})
const count = (text: string, part: string): number => text.split(part).length - 1
/** The lines of `glsl` a program compiles that defines the names `defined` holds for. */
const live = (glsl: string, defined: (name: string) => boolean): string => {
  const holds = (line: string) =>
    line.startsWith("#ifndef")
      ? !defined(line.split(" ")[1]!)
      : line.startsWith("#ifdef")
        ? defined(line.split(" ")[1]!)
        : [...line.matchAll(/defined\( (\w+) \)/g)].some(([, name]) => defined(name!))
  // Each block open: whether the line is in a branch compiled, and whether one of its branches has been.
  const open: Array<{ on: boolean; done: boolean }> = []
  return glsl
    .split("\n")
    .filter((text) => {
      const line = text.trim(),
        block = open.at(-1)
      if (line.startsWith("#if")) {
        const on = holds(line)
        open.push({ on, done: on })
      } else if (line.startsWith("#el")) {
        block!.on = !block!.done && (line === "#else" || holds(line))
        block!.done ||= block!.on
      } else if (line === "#endif") open.pop()
      else return open.every(({ on }) => on)
      return false
    })
    .join("\n")
}

test("patchShader rewrites three's Lambert program at each anchor exactly once, per variant", () => {
  for (const variant of VARIANTS) {
    const shader = lambert()
    patchShader(shader, variant)
    const { vertexShader: v, fragmentShader: f } = shader
    // The world position of the rest pose, and the surface block before the lights read the albedo.
    assert.equal(count(v, "vWeatherWorld = "), 1, `${variant}: world position written once`)
    assert.equal(count(v, "vec3 weatherRest = transformed;"), 1)
    assert.equal(count(f, "float weatherSun = "), 1, `${variant}: cloud shade computed once`)
    assert.ok(
      f.indexOf("float weatherSun = ") < f.indexOf("#include <lights_lambert_fragment>"),
      "before the albedo is lit",
    )
    // Cloud shadows patch the directional loop of an inlined copy of lights_fragment_begin, and only it.
    assert.equal(
      count(f, "#include <lights_fragment_begin>"),
      0,
      `${variant}: the chunk is inlined`,
    )
    assert.equal(count(f, "directLight.color *= weatherSun;"), 1)
    // The hills take the same light, in every variant.
    assert.equal(count(f, "inHillShade(weatherMap, vWeatherWorld.y)) weatherSun = 0.0;"), 1)
    for (const [name, uniform] of Object.entries(HILL_UNIFORMS))
      assert.equal(shader.uniforms[name], uniform, `${variant}: ${name}, the shared cell`)
    // The street lamps light every variant, before the key light: `SHINE_KEY` would dim their glint.
    assert.equal(count(f, "texelFetch(uLampCells"), 1, `${variant}: the lamps read once`)
    assert.ok(
      f.indexOf("texelFetch(uLampCells") > f.indexOf("IncidentLight directLight;") &&
        f.indexOf("texelFetch(uLampCells") < f.indexOf("getDirectionalLightInfo( directionalLight"),
      `${variant}: the lamps before the key light`,
    )
    assert.equal(shader.uniforms.uLampCells, LAMP_UNIFORMS.uLampCells, "the shared cells")
    // The bodies between a light and the fragment take a lamp's light and a headlight's.
    assert.equal(count(f, "actorShade(lampId, lampAt)"), 1, `${variant}: the lamps shaded`)
    assert.ok(
      f.indexOf("UNROLLED_LOOP_INDEX, uBeamAt[ i ]") >
        f.indexOf("getSpotLightInfo( spotLight, geometryPosition, directLight );"),
      `${variant}: the headlights shaded`,
    )
    assert.equal(shader.uniforms.uCasters, SHADE_UNIFORMS.uCasters)
    assert.equal(count(f, "pastWalls(lampId, -toLamp)"), 1, `${variant}: the houses end its light`)
    assert.equal(shader.uniforms.uLampWalls, WALL_UNIFORMS.uLampWalls)
    assert.equal(count(f, "getDirectionalLightInfo( directionalLight, directLight );"), 1)
    for (const anchor of [
      "#include <common>",
      "#include <begin_vertex>",
      "#include <worldpos_vertex>",
    ])
      assert.equal(count(v, anchor), 1, `${variant}: ${anchor} kept once`)
    for (const anchor of [
      "#include <common>",
      "#include <lights_lambert_fragment>",
      "#include <opaque_fragment>",
    ])
      assert.equal(count(f, anchor), 1, `${variant}: ${anchor} kept once`)
    assert.ok(
      !v.includes("$&") && !f.includes("$&"),
      "no String.replace pattern leaked into the GLSL",
    )
    // Snow and wet on the ground variants; the tree sways; water rings in the rain; actors only take cloud shadows.
    assert.equal(
      f.includes("#define WEATHER_GROUND"),
      variant === "solid" || variant === "terrain" || variant === "road" || variant === "tree",
      `${variant}: ground`,
    )
    // What hides the player: a house or tree by its own share, the ground round them on the screen, never an actor;
    // told apart before anything is shaded.
    assert.equal(f.includes("#define CUT_ABOVE"), variant === "solid" || variant === "tree")
    assert.equal(
      f.includes("#define CUT_GROUND"),
      variant === "terrain" || variant === "road" || variant === "water",
    )
    assert.equal(count(f, "if (cutSkips(cutShare)) discard;"), 1)
    assert.ok(
      f.indexOf("if (cutSkips(cutShare))") < f.indexOf("float weatherSun = "),
      `${variant}: cut before it is shaded`,
    )
    // The earth section takes the hill over a tunnel the same way, from every variant by its own rule: a tree whole, an
    // actor only on the hill, the terrain by its slope.
    const rules = {
      tree: "if (vCutOwn.x > 1.5) discard;",
      actor: "if (overSection(vWeatherWorld)) discard;",
      terrain: "if (sectionTakesGround(vWeatherWorld,",
      rest: "if (sectionTakes(vWeatherWorld,",
    }
    assert.equal(count(f, CUT_FRAGMENT), 1)
    const ruled = live(CUT_FRAGMENT, (name) => f.includes(`#define ${name}\n`))
    for (const [who, rule] of Object.entries(rules))
      assert.equal(
        count(ruled, rule),
        Number(who === (variant in rules ? variant : "rest")),
        `${variant}: ${rule}`,
      )
    // The terrain alone is not drawn inside the portals' throats (render/throats), so their open mouths show their floor.
    assert.equal(f.includes("#define CLIP_THROATS"), variant === "terrain", `${variant}: throats`)
    assert.equal(count(f, "if (inThroat(vWeatherWorld)) discard;"), 1)
    assert.ok(
      f.indexOf("inThroat(vWeatherWorld)") < f.indexOf("float weatherSun = "),
      `${variant}: clipped before it is shaded`,
    )
    assert.equal(shader.uniforms.uThroats, THROAT_UNIFORMS.uThroats, "the shared cells")
    assert.equal(f.includes("#define WEATHER_ROAD"), variant === "road")
    assert.equal(f.includes("#define WEATHER_WINDOWS"), variant === "solid", `${variant}: windows`)
    assert.equal(v.includes("#define WEATHER_TREE"), variant === "tree")
    assert.equal(f.includes("#define WEATHER_WATER"), variant === "water")
    // After three's opaque alpha of 1: the water's 1 less its mirror share, an opaque actor's 2 (the splashes leave it).
    assert.equal(f.includes("#define WEATHER_ACTOR"), variant === "actor")
    const alpha = f.indexOf("gl_FragColor.a = 1.0 - waterMirror;"),
      actor = f.indexOf("gl_FragColor.a = 2.0;")
    // A wet road's, and the terrain's paving's, just over the 1, where the water writes under it; last, a ghost's share gone
    // in the ghosts' pass, the actors' 2 down in the trench and a cut house's base its own, where no splash falls.
    assert.equal(f.includes("#define WEATHER_LITTER"), variant === "terrain")
    const road = f.indexOf("if (pavingMirror > 0.0) gl_FragColor.a = 1.0 + pavingMirror * 0.0625;")
    assert.ok(
      road > alpha && road < actor && f.lastIndexOf("#ifdef PAVED", road) > alpha,
      `${variant}: the paving's alone`,
    )
    assert.ok(f.indexOf("if (uCutGhosts) gl_FragColor.a = cutShare;") > actor, `${variant}: ghosts`)
    assert.equal(count(f, "gl_FragColor.a = "), 6, `${variant}: six alpha writes`)
    assert.ok(alpha > f.indexOf("#include <opaque_fragment>"), `${variant}: after three's`)
    assert.ok(actor > alpha, `${variant}: the actor's after three's`)
    assert.ok(
      f.lastIndexOf("#ifdef WEATHER_WATER", alpha) > f.lastIndexOf("#endif", alpha),
      `${variant}: the water's alone`,
    )
    assert.ok(
      f.lastIndexOf("#if defined(WEATHER_ACTOR) && defined(OPAQUE)", actor) >
        f.lastIndexOf("#endif", actor),
      `${variant}: an opaque actor's alone, not the marks' or the smoke's`,
    )
  }
})

test("patchShader shares the sky's uniform cells by reference, and fails loudly when three moves an anchor", () => {
  const a = lambert(),
    b = lambert()
  patchShader(a, "solid")
  patchShader(b, "tree")
  for (const key of Object.keys(SKY_UNIFORMS) as Array<keyof typeof SKY_UNIFORMS>) {
    assert.equal(a.uniforms[key], SKY_UNIFORMS[key], `${key}: the very cell`)
    assert.equal(b.uniforms[key], SKY_UNIFORMS[key])
  }
  for (const key of Object.keys(CUT_UNIFORMS) as Array<keyof typeof CUT_UNIFORMS>)
    assert.equal(a.uniforms[key], CUT_UNIFORMS[key], `${key}: the cut's very cell`)
  for (const key of Object.keys(SECTION_UNIFORMS) as Array<keyof typeof SECTION_UNIFORMS>)
    assert.equal(a.uniforms[key], SECTION_UNIFORMS[key], `${key}: the section's very cell`)
  assert.equal(
    count(
      ShaderChunk.lights_fragment_begin,
      "getDirectionalLightInfo( directionalLight, directLight );",
    ),
    1,
    "the r186 anchor",
  )
  const moved = {
    ...lambert(),
    fragmentShader: ShaderLib.lambert.fragmentShader.replace(
      "#include <lights_lambert_fragment>",
      "",
    ),
  }
  assert.throws(() => patchShader(moved, "solid"), /lights_lambert_fragment/)
})

test("each world material is its own weather variant with its own program key, one program per variant", () => {
  const expected: ReadonlyArray<readonly [MeshLambertMaterial, Variant]> = [
    [solidMaterial, "solid"],
    [terrainMaterial, "terrain"],
    [decalMaterial, "road"],
    [treeMaterial, "tree"],
    [waterMaterial, "water"],
    [actorMaterial, "actor"],
  ]
  const keys = expected.map(([material]) => material.customProgramCacheKey())
  assert.equal(new Set(keys).size, expected.length, `distinct keys: ${keys.join(", ")}`)
  for (const [material, variant] of expected)
    assert.ok(
      material.customProgramCacheKey().includes(variant),
      `${variant}: ${material.customProgramCacheKey()}`,
    )
  assert.equal(
    weatherMaterial(new MeshLambertMaterial(), "road").customProgramCacheKey(),
    decalMaterial.customProgramCacheKey(),
  )
  assert.ok(
    waterMaterial.polygonOffset && decalMaterial.polygonOffset && !solidMaterial.polygonOffset,
    "water and roads lie over the ground they cover",
  )
})

test("the water, the roads, the terrain's paving, the windows' glass and the actors shine through one wrap of three's direct-light step, every night light's and, but on the roads and paving, the key light's; the trees stay plain Lambert, and the buildings all but their glass", () => {
  for (const variant of VARIANTS) {
    const shader = lambert()
    patchShader(shader, variant)
    const f = shader.fragmentShader,
      shines = ["water", "road", "terrain", "solid", "actor"].includes(variant)
    assert.equal(f.includes("#define SHINE\n"), shines, `${variant}: shines`)
    const pars = f.indexOf("#include <lights_lambert_pars_fragment>"),
      wrap = f.indexOf("#define RE_Direct RE_Direct_Shine")
    assert.ok(pars >= 0 && wrap > pars, `${variant}: wrapped after three's Lambert step`)
    assert.equal(count(f, "#define RE_Direct RE_Direct_Shine"), 1)
    assert.ok(
      f.indexOf("shineNormal = normal;") < f.indexOf("#include <lights_lambert_fragment>"),
      `${variant}: the shine normal is set before the lights read it`,
    )
    const key = f.indexOf("shineLight = SHINE_KEY;")
    assert.ok(
      key > f.lastIndexOf("getPointLightInfo") &&
        key > f.lastIndexOf("getSpotLightInfo") &&
        key > f.indexOf("getDirectionalLightInfo"),
      `${variant}: only the key light's glint is marked`,
    )
    if (shines)
      assert.equal(
        f.includes("#define SHINE_KEY 0.0\n"),
        variant === "road" || variant === "terrain",
        `${variant}: the sun and the moon glint on the water, the glass and the vehicles, not on the roads or paving`,
      )
  }
})

test("the vehicles' bodies shine on the actors' program by their material's own gloss; people, animals, trains, wrecks and blood stay matte", () => {
  assert.equal(vehicleMaterial.customProgramCacheKey(), actorMaterial.customProgramCacheKey())
  assert.equal(bloodMaterial.customProgramCacheKey(), actorMaterial.customProgramCacheKey())
  const compiled = (material: MeshLambertMaterial) => {
    const shader = lambert()
    material.onBeforeCompile(shader as never, undefined as never)
    return shader.uniforms
  }
  const vehicle = compiled(vehicleMaterial),
    actor = compiled(actorMaterial),
    blood = compiled(bloodMaterial)
  assert.deepEqual(
    [vehicle.uGloss?.value, actor.uGloss?.value, blood.uGloss?.value],
    [1, 0, 0],
    "each sets its own gloss when it draws",
  )
  assert.notEqual(vehicle.uGloss, actor.uGloss)
  for (const uniforms of [vehicle, actor, compiled(waterMaterial), compiled(decalMaterial)]) {
    assert.equal(uniforms.uShine, SKY_UNIFORMS.uShine)
    assert.equal(uniforms.uSparkle, SKY_UNIFORMS.uSparkle)
  }
})

/** The GLSL's lattice hash and value noise, verbatim: `lattice` (./lattice.ts) and `mirror`'s noise copy them line for line. */
const NOISE_GLSL = [
  `float weatherLattice(vec2 c) {
  uvec2 u = uvec2(ivec2(c));
  uint h = (u.x * 0x27d4eb2du) ^ (u.y * 0x165667b1u);
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h ^= h >> 13u;
  return float(h) / 2147483648.0 - 1.0;
}`,
  `float weatherNoise(vec2 p, float cell) {
  vec2 q = p / cell;
  vec2 i = floor(q);
  vec2 t = q - i;
  vec2 s = t * t * (3.0 - 2.0 * t);
  return mix(mix(weatherLattice(i), weatherLattice(i + vec2(1.0, 0.0)), s.x), mix(weatherLattice(i + vec2(0.0, 1.0)), weatherLattice(i + vec2(1.0, 1.0)), s.x), s.y);
}`,
] as const

/** The terrain's snow cover and wetness at three point (x, y, z), mirrored from its GLSL with the constants read out of it. */
const mirror = (() => {
  const f = lambert()
  patchShader(f, "terrain")
  const edge = [...f.fragmentShader.matchAll(/([\d.]+) \* weatherNoise\(p, ([\d.]+)\)/g)].map(
    (m) => ({ height: Number(m[1]), cell: Number(m[2]) }),
  )
  const feather = Number(/#define WEATHER_FEATHER ([\d.]+)/.exec(f.fragmentShader)?.[1])
  const melt = Number(/#define WEATHER_MELT ([\d.]+)/.exec(f.fragmentShader)?.[1])
  const meltFull = Number(/#define WEATHER_MELT_FULL ([\d.]+)/.exec(f.fragmentShader)?.[1])
  const [, bare, full] = /rock = smoothstep\(([\d.]+), ([\d.]+), weatherNormal\.y\)/
    .exec(f.fragmentShader)!
    .map(Number)
  const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t
  const noise = (px: number, py: number, cell: number) => {
    const fx = px / cell,
      fy = py / cell,
      ix = Math.floor(fx),
      iy = Math.floor(fy),
      tx = fx - ix,
      ty = fy - iy
    const sx = tx * tx * (3 - 2 * tx),
      sy = ty * ty * (3 - 2 * ty)
    return mix(
      mix(lattice(ix, iy), lattice(ix + 1, iy), sx),
      mix(lattice(ix, iy + 1), lattice(ix + 1, iy + 1), sx),
      sy,
    )
  }
  const smoothstep = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  return {
    edge,
    feather,
    melt,
    edgeAt: (mx: number, my: number) =>
      edge.reduce((sum, { height, cell }) => sum + height * noise(mx, my, cell), 0),
    /**
     * The cover, the share of it that settles and the wetness at three point (x, y, z) on a face whose world normal is
     * `n`, the snow line lowered the snow aspect for each unit of `north` (the terrain's face's own, a crown's its tree's
     * ground's), from the cells `applySurface` wrote.
     */
    ground: (x: number, y: number, z: number, n: Vector3 = new Vector3(0, 1, 0), north = -n.z) => {
      const { uSnowLineY, uSnowAspect, uWet, uMelt } = SKY_UNIFORMS
      const above =
        y +
        edge.reduce((sum, { height, cell }) => sum + height * noise(x, -z, cell), 0) +
        uSnowAspect.value * north -
        uSnowLineY.value
      const cover = smoothstep(-feather, feather, above)
      const thaw = Math.max(
        0,
        Math.min(1, (uMelt.value.x + uMelt.value.y * (y - uSnowLineY.value)) / meltFull),
      )
      const settles = smoothstep(bare!, full!, n.y)
      return {
        cover,
        settles,
        wet:
          Math.max(uWet.value, thaw * Math.max(0, Math.min(1, 1 + above / melt))) *
          (1 - cover * settles),
      }
    },
  }
})()

test("the GLSL holds verbatim the hash, noise, snow and wet lines `mirror` copies: map north is three's −z, the edge raises the ground, a north face lowers the line, a crown's its tree's ground's, but a road's does not, wet only off the snow", () => {
  const f = lambert()
  patchShader(f, "solid")
  // Only the terrain's snow line follows its faces' aspect and a crown's its tree's ground's: roads, decks and roofs take the
  // level line, as the sim's facingAt gives all but the terrain.
  for (const variant of VARIANTS) {
    const g = lambert()
    patchShader(g, variant)
    assert.equal(
      g.fragmentShader.includes("#define WEATHER_ASPECT"),
      variant === "terrain",
      variant,
    )
    assert.equal(g.fragmentShader.includes("#define WEATHER_TREE"), variant === "tree", variant)
  }
  // The tree's vertex stage hands its ground's face to the fragment (`treeNorth`, render/sky/season).
  const tree = lambert()
  patchShader(tree, "tree")
  for (const line of [
    "#ifdef USE_INSTANCING_COLOR\n    vTreeNorth = treeNorth();\n  #else\n    vTreeNorth = 0.0;\n  #endif",
    "varying float vTreeNorth;",
  ])
    assert.equal(count(tree.vertexShader, line), 1, line)
  for (const line of [
    ...NOISE_GLSL,
    `float weatherSnowEdge(vec2 p) { return ${EDGE.map(({ height, cell }) => `${height.toFixed(1)} * weatherNoise(p, ${cell.toFixed(1)})`).join(" + ")}; }`,
    "vec2 weatherMap = vec2(vWeatherWorld.x, -vWeatherWorld.z);",
    "#ifdef WEATHER_ASPECT\n    float north = -weatherNormal.z;\n  #elif defined( WEATHER_TREE )\n    float north = vTreeNorth;\n  #else\n    float north = 0.0;\n  #endif",
    "varying float vTreeNorth;",
    "uniform float uSnowAspect;",
    "float above = vWeatherWorld.y + weatherSnowEdge(weatherMap) + uSnowAspect * north - uSnowLineY;",
    "float cover = open * smoothstep(-WEATHER_FEATHER, WEATHER_FEATHER, above);",
    "float thaw = clamp((uMelt.x + uMelt.y * (vWeatherWorld.y - uSnowLineY)) / WEATHER_MELT_FULL, 0.0, 1.0);",
    "float wet = open * max(uWet, thaw * clamp(1.0 + above / WEATHER_MELT, 0.0, 1.0)) * (1.0 - cover * rock);",
  ])
    assert.equal(count(f.fragmentShader, line), 1, line)
})

/** The air at 10:00 on a mild January morning (the snow thawing at its line) and at dawn on a frosty one. */
const january = (hour: number, anomaly: number): Air =>
  airAt(utcFromRome(daysFromCivil(2027, 1, 16) * DAY + hour * 3600), {
    cloud: 0.2,
    wind: 2,
    anomaly,
  })

test("the white edge on screen is where the tyres lose grip: the shader's snow cover and wetness are the sim's, point by point", () => {
  assert.equal(mirror.edge.length, 2, "two octaves read out of the GLSL")
  // The edge noise itself, across lattice cells of both octaves, negative coordinates included.
  for (const [x, y] of [
    [0, 0],
    [2364, -5129],
    [-412.9, 438.1],
    [17.5, -80.25],
    [-1751, 3360],
    [4210, -2454],
    [79.99, 20.01],
  ] as const) {
    assert.ok(Math.abs(mirror.edgeAt(x, y) - snowEdge(x, y)) < 1e-9, `edge at (${x}, ${y})`)
  }
  // Points around a snow line on Monte Sagro's flanks, in three space (x, render y, −north), in a thaw and in a frost, and around a
  // low line in a thaw, under December's deepest snow aspect, January's and March's shallowest.
  const wet = 0.3,
    [december, march] = [12, 3].map((month) =>
      snowAspect(utcFromRome(daysFromCivil(2026, month, 16) * DAY + 12 * 3600)),
    )
  let edges = 0,
    melting = 0,
    worst = 0
  for (const [snowLine, air, perNorth] of [
    [1500, january(14, 6), december!],
    [1500, january(7, -4), calm.snowAspect],
    [600, january(14, 0), march!],
  ] as const) {
    applySurface({ ...calm, snowLine, snowAspect: perNorth, wet, air })
    for (let k = 0; k < 3000; k++) {
      const x = 2000 + ((k * 7919) % 900),
        north = -5400 + ((k * 104729) % 700),
        z = snowLine - 420 + ((k * 31) % 720)
      // A face of every slope up to 55° (bare rock from 50°) and every aspect: its normal in three space, and as the sim's facing.
      const slope = (((k * 17) % 56) * Math.PI) / 180,
        aspect = k * 2.399963,
        n = new Vector3(
          Math.sin(slope) * Math.sin(aspect),
          Math.cos(slope),
          -Math.sin(slope) * Math.cos(aspect),
        ),
        slopes = { facingAt: () => ({ north: -n.z, up: n.y }), aspect: perNorth }
      const shader = mirror.ground(x, yOf(z), -north, n)
      const sim = groundAt({ wet, snowLine }, x, north, z, air, slopes)
      assert.ok(
        Math.abs(shader.cover * shader.settles - snowCoverAt(snowLine, x, north, z, slopes)) < 1e-9,
        `cover at (${x}, ${north}, ${z} m)`,
      )
      assert.ok(Math.abs(shader.cover * shader.settles - sim.snow) < 1e-9)
      worst = Math.max(worst, Math.abs(shader.wet - sim.wet))
      if (shader.cover > 0.05 && shader.cover < 0.95) edges++
      if (sim.wet > wet + 0.05) melting++
    }
  }
  assert.ok(
    worst < 1e-9,
    `wetness ${worst} off the sim's: the air is a straight line across the band`,
  )
  assert.ok(
    edges > 100 && melting > 100,
    `${edges} points in the edge's feather, ${melting} wetted by meltwater`,
  )
  assert.ok(
    celsiusAt(january(7, -4), 1500) < 0 && celsiusAt(january(14, 6), 1500) > 1,
    "one frost, one thaw",
  )
  // No snow anywhere, and the plain wetness, under the sim's no-snow line.
  applySurface({ ...calm, snowLine: NO_SNOW, wet: 0.4, air: january(14, 6) })
  assert.deepEqual(mirror.ground(2364, yOf(1748), 5129), { cover: 0, settles: 1, wet: 0.4 })
})

test("a crown holds the snow its tree's ground does: on a south face under the snow line a crown holds none while a north-facing crown at the same height does, as the ground under them, point by point", () => {
  const shader = lambert()
  patchShader(shader, "tree")
  const scale = Number(
    /float treeNorth\(\) \{ return fract\(instanceColor\.x\) \* ([\d.]+) - 1\.0; \}/.exec(
      shader.vertexShader,
    )?.[1],
  )
  const values = new Float32Array(3)
  /** The face the tree shader reads (`treeNorth`) of a tree whose ground faces `north`, its phase height `phase` m. */
  const treeNorth = (north: number, phase: number) => {
    treeValues(values, 0, phase, north, 0, 0, 0.5)
    return (values[0]! - Math.floor(values[0]!)) * scale - 1
  }
  const snowLine = 1500,
    top = new Vector3(0, 1, 0)
  applySurface({ ...calm, snowLine, air: january(7, -4) })
  /** A crown's fragment at map (x, north) z m a.s.l., its own face up, on its tree's ground facing `face`: its cover. */
  const crown = (x: number, north: number, z: number, face: number) =>
    mirror.ground(x, yOf(z), -north, top, treeNorth(face, Math.round(z))).cover
  /** The ground's cover there, on a face whose normal's north part is `face`. */
  const ground = (x: number, north: number, z: number, face: number) =>
    snowCoverAt(snowLine, x, north, z, {
      facingAt: () => ({ north: face, up: Math.sqrt(1 - face * face) }),
      aspect: calm.snowAspect,
    })
  // 100 m under the line, past the edge's wander and feather either way on a 30° face.
  for (const [x, north] of [
    [2364, -5129],
    [2700, -5300],
    [2081, -4790],
  ] as const) {
    const z = snowLine - 100
    assert.equal(crown(x, north, z, -0.5), 0, `a south-facing crown at (${x}, ${north})`)
    assert.equal(ground(x, north, z, -0.5), 0)
    assert.equal(crown(x, north, z, 0.5), 1, `a north-facing crown at (${x}, ${north})`)
    assert.equal(ground(x, north, z, 0.5), 1)
  }
  // Around the line on every face the snow settles on fully (up to 37°), the crown's cover is the ground's.
  let edges = 0
  for (let k = 0; k < 2000; k++) {
    const x = 2000 + ((k * 7919) % 900),
      north = -5400 + ((k * 104729) % 700),
      z = snowLine - 420 + ((k * 31) % 720),
      face = -0.6 + ((k * 37) % 121) / 100
    const shown = crown(x, north, z, face)
    assert.ok(
      Math.abs(shown - ground(x, north, z, face)) < 0.01,
      `at (${x}, ${north}, ${z} m) facing ${face}`,
    )
    if (shown > 0.05 && shown < 0.95) edges++
  }
  assert.ok(edges > 20, `${edges} crowns in the edge's feather`)
})

test("the meltwater band's air is the sim's: a straight line in height wherever snow can lie in Italy, in every month, hour and weather", () => {
  // `celsiusAt` bends only where the daily range reaches its floor: above 5.2 km in every month from 35.5 to 47.1 N (7.6 km north
  // of 44 N), over Italy's highest ground (4808 m), the highest the band can wet; a snow line above a map's top is the sim's
  // `NO_SNOW`, over no ground at all.
  let worst = 0
  for (const lat of [35.5, 38, 42, 44.16, 45.5, 47.1]) {
    for (let day = 0; day < 365; day += 5) {
      const t = utcFromRome((daysFromCivil(2027, 1, 1) + day) * DAY + ((day * 7) % 24) * 3600)
      // The day's swing of the range, from the coldest hour under a clear calm sky to the warmest (`rangeShare` up to 1.15).
      for (const swing of [-0.575, 0, 0.575]) {
        const air: Air = { normals: normalsAt(t, lat), swing, anomaly: -3 }
        for (let snowLine = 0; snowLine <= 4810; snowLine += 370) {
          applySurface({ ...calm, snowLine, air })
          const { x: atLine, y: perMetre } = SKY_UNIFORMS.uMelt.value
          for (
            let z = snowLine - HIGHEST_SNOW - MELT_BAND;
            z <= Math.min(snowLine + HIGHEST_SNOW, 4808);
            z += 10
          )
            worst = Math.max(
              worst,
              Math.abs(atLine + perMetre * (z - snowLine) - celsiusAt(air, z)),
            )
        }
      }
    }
  }
  assert.ok(worst < 1e-9, `the band's line is ${worst} °C off the sim's air`)
})

/** The cloud field of the shader, mirrored: three octaves of periodic value noise over 240 m cells. */
const clouds = (() => {
  const f = lambert()
  patchShader(f, "solid")
  const cell = Number(/#define WEATHER_CLOUD_CELL ([\d.]+)/.exec(f.fragmentShader)?.[1])
  const period = Number(/#define WEATHER_CLOUD_PERIOD ([\d.]+)/.exec(f.fragmentShader)?.[1])
  const soft = Number(/#define WEATHER_CLOUD_SOFT ([\d.]+)/.exec(f.fragmentShader)?.[1])
  const mod = (a: number, b: number) => a - b * Math.floor(a / b)
  const noise = (qx: number, qy: number, p: number) => {
    const ix = Math.floor(qx),
      iy = Math.floor(qy),
      tx = qx - ix,
      ty = qy - iy,
      sx = tx * tx * (3 - 2 * tx),
      sy = ty * ty * (3 - 2 * ty)
    const ax = mod(ix, p),
      ay = mod(iy, p),
      bx = mod(ix + 1, p),
      by = mod(iy + 1, p)
    const s = lattice(ax, ay) + (lattice(bx, ay) - lattice(ax, ay)) * sx,
      n = lattice(ax, by) + (lattice(bx, by) - lattice(ax, by)) * sx
    return s + (n - s) * sy
  }
  const field = (x: number, y: number) => {
    const qx = x / cell,
      qy = y / cell
    return (
      0.5 +
      0.5 *
        (0.57 * noise(qx, qy, period) +
          0.29 * noise(2 * qx + 37, 2 * qy + 11, 2 * period) +
          0.14 * noise(4 * qx + 5, 4 * qy + 23, 4 * period))
    )
  }
  const shade = (cut: number, x: number, y: number) => {
    const t = Math.max(0, Math.min(1, (field(x, y) - cut + soft) / (2 * soft)))
    return t * t * (3 - 2 * t)
  }
  return { cell, period, field, shade }
})()

const calm: Surface = {
  snowLine: NO_SNOW,
  snowAspect: snowAspect(utcFromRome(daysFromCivil(2027, 1, 16) * DAY + 12 * 3600)),
  wet: 0,
  flow: 0.04,
  air: january(12, 0),
  cloudCover: 0,
  cloudOffset: { x: 0, y: 0 },
  wind: { x: 0, y: 0 },
  gustShift: 0,
  rain: 0,
  texelsPerMetre: 8,
  viewRight: viewAxes(0).right,
  skyColour: new Color(0.4, 0.5, 0.6),
  sparkle: 0,
}

test("cloud shadows cover the share of the ground the sky's cover says, darker under a thick sky, none under a clear one", () => {
  for (const cover of [0.1, 0.3, 0.5, 0.65, 0.9]) {
    applySurface({ ...calm, cloudCover: cover })
    let shaded = 0
    const n = 6000
    for (let k = 0; k < n; k++)
      shaded += clouds.shade(
        SKY_UNIFORMS.uCloudCut.value,
        ((k * 7919) % 30011) * 1.37,
        ((k * 104729) % 29989) * 1.13,
      )
    assert.ok(
      Math.abs(shaded / n - cover) < 0.05,
      `cover ${cover}: ${(shaded / n).toFixed(3)} of the ground in cloud shadow`,
    )
  }
  applySurface({ ...calm, cloudCover: 0 })
  assert.equal(SKY_UNIFORMS.uCloudShade.value, 0, "a clear sky casts none")
  applySurface({ ...calm, cloudCover: 0.3 })
  const fair = SKY_UNIFORMS.uCloudShade.value
  applySurface({ ...calm, cloudCover: 1 })
  assert.ok(
    fair > 0.5 && SKY_UNIFORMS.uCloudShade.value > fair && SKY_UNIFORMS.uCloudShade.value <= 1,
    "an overcast sky takes the direct sun",
  )
})

test("clouds drift with the wind in sim time, wrapped on the field's period in float64; a hitch does not fling them", () => {
  const CLOUD_PERIOD = clouds.cell * clouds.period,
    offset = new Vector2()
  for (let f = 0; f < 60 * 600; f++) driftClouds(offset, { x: 4, y: -3 }, 1 / 60)
  const drift = offset.clone()
  assert.ok(drift.x >= 0 && drift.x < CLOUD_PERIOD && drift.y >= 0 && drift.y < CLOUD_PERIOD)
  // Ten minutes at (4, −3) m/s, times the clouds' speed over the ground's wind: the same as one long step would give, wrapped.
  const once = new Vector2()
  for (let s = 0; s < 2400; s++) driftClouds(once, { x: 4, y: -3 }, 0.25)
  assert.ok(once.distanceTo(drift) < 1e-6, `${once.toArray()} vs ${drift.toArray()}`)
  assert.ok(
    Math.abs(clouds.field(100, 200) - clouds.field(100 + CLOUD_PERIOD, 200 - CLOUD_PERIOD)) < 1e-12,
    "the field repeats on the period",
  )
  const hitch = new Vector2()
  driftClouds(hitch, { x: 10, y: 0 }, 5)
  driftClouds(hitch, { x: 10, y: 0 }, -1)
  assert.ok(
    hitch.x > 0 && hitch.x <= 10 * 0.25 * 3,
    `a 5 s hitch drifts as one capped step: ${hitch.x}`,
  )
})

/** `line`, `@` for each number in it, held exactly once in `source`: those numbers. */
const held = (source: string, line: string): Array<number> => {
  const escape = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
  const pattern = line
    .split("@")
    .map(escape)
    .join(String.raw`(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)`)
  const found = [...source.matchAll(new RegExp(pattern, "g"))]
  assert.equal(found.length, 1, line)
  return found[0]!.slice(1).map(Number)
}

/** A tree's root, three space (`instanceMatrix[3]`). */
interface Root {
  readonly x: number
  readonly y: number
  readonly z: number
}
/** What the tree shader reads of a tree's season for its bend: season kind 0, in leaf, a marcescent oak. */
interface Wears {
  readonly evergreen: boolean
  readonly inLeaf: boolean
  readonly marcescent: boolean
}
const IN_LEAF: Wears = { evergreen: false, inLeaf: true, marcescent: false },
  EVERGREEN: Wears = { evergreen: true, inLeaf: true, marcescent: false },
  BARE: Wears = { evergreen: false, inLeaf: false, marcescent: false },
  DEAD_LEAVES: Wears = { evergreen: false, inLeaf: false, marcescent: true }

/** The trees' bend in the wind, mirrored from their GLSL with the numbers read out of it, on the cells `applySurface` wrote. */
const wind = (() => {
  const shader = lambert()
  patchShader(shader, "tree")
  const v = shader.vertexShader
  const [jitter, perMetre] = held(
    v,
    "float lag = @ * weatherLattice(floor(root.xz)) - @ * dot(root, uDownwind) + uGustShift;",
  )
  const [ratio] = held(v, "float gust = uSwayLean + sin(lag) + 0.5 * sin(@ * lag);")
  const [evergreen, bare] = held(
    v,
    "bends = seasonKind() == 0 ? @ : seasonInLeaf() || seasonMarcescent() ? 1.0 : @;",
  )
  for (const line of [
    "attribute float bend;",
    "uniform vec3 uDownwind;",
    "uniform float uGustShift;",
    "float bends = 1.0;",
    "float texels = floor(uSway * bends * bend * gust * uTexelsPerMetre + 0.5);",
    "vec3 w = uSwayAxis * (texels / uTexelsPerMetre);",
    "transformed += vec3(dot(m[0], w) / dot(m[0], m[0]), dot(m[1], w) / dot(m[1], m[1]), dot(m[2], w) / dot(m[2], m[2]));",
  ])
    held(v, line)
  const u = SKY_UNIFORMS
  /** The gust's lag at a tree rooted at `root`, rad of the first gust. */
  const lag = (root: Root): number => {
    const d = u.uDownwind.value
    return (
      jitter! * lattice(Math.floor(root.x), Math.floor(root.z)) -
      perMetre! * (root.x * d.x + root.y * d.y + root.z * d.z) +
      u.uGustShift.value
    )
  }
  /** The gust at a tree rooted at `root`, in sway amplitudes. */
  const gust = (root: Root): number => {
    const l = lag(root)
    return u.uSwayLean.value + Math.sin(l) + 0.5 * Math.sin(ratio! * l)
  }
  return {
    /** The second gust's turns for each of the first's. */
    ratio: ratio!,
    lag,
    gust,
    /** The whole texels a vertex of weight `bend` of the tree at `root` moves along the camera's right. */
    texels: (root: Root, wears: Wears, bend: number): number => {
      const bends = wears.evergreen ? evergreen! : wears.inLeaf || wears.marcescent ? 1 : bare!
      return Math.floor(u.uSway.value * bends * bend * gust(root) * u.uTexelsPerMetre.value + 0.5)
    },
    /** How the model's vertex moves for a move `w` (three space) of its tree of instance matrix `matrix`. */
    inModel: (matrix: Matrix4, w: Vector3): Vector3 => {
      const [m0, m1, m2] = [0, 1, 2].map((k) => new Vector3().setFromMatrixColumn(matrix, k))
      return new Vector3(
        m0!.dot(w) / m0!.dot(m0!),
        m1!.dot(w) / m1!.dot(m1!),
        m2!.dot(w) / m2!.dot(m2!),
      )
    },
  }
})()

test("a crown bends with its height in the tree, each vertex by whole texels along the camera's right: none up to the crown's base, most at its top", () => {
  const right = viewAxes(0).right,
    tpm = 8
  const gale = { ...calm, wind: { x: 3, y: -24 }, viewRight: right, texelsPerMetre: tpm }
  // A turned crown leaning 4°, taller than it is wide, its trunk cut 1.4 crown heights down (`TRUNK_CODE`).
  const root = { x: 812.4, y: 230, z: -5120.7 },
    matrix = new Matrix4().compose(
      new Vector3(root.x, root.y, root.z),
      new Quaternion().setFromEuler(new Euler(0.06, 1.1, -0.04)),
      new Vector3(3.5, 9, 3.5 * (1 - 1.4e-3)),
    ),
    linear = new Matrix3().setFromMatrix4(matrix)
  let sheared = 0,
    reach = 0
  // 240 moments of the front, a quarter of a second apart in a wind of 10.8 m/s.
  for (let shift = 0; shift < 102; shift += 0.425) {
    applySurface({ ...gale, gustShift: shift })
    let below = 0
    for (let k = 0; k <= 10; k++) {
      const bend = k / 10,
        texels = wind.texels(root, IN_LEAF, bend)
      assert.ok(Number.isInteger(texels), `${texels}`)
      if (k === 0) assert.equal(texels, 0, "the trunk under the crown's base stays put")
      assert.ok(
        Math.abs(texels) >= Math.abs(below) && texels * below >= 0,
        `front at ${shift} rad: bend ${bend} moves ${texels} texels, ${below} below it`,
      )
      // Moved in the model's frame through the leaning, stretched axes, the vertex moves in the world along the right alone.
      const along = right.clone().multiplyScalar(texels / tpm)
      const moved = wind.inModel(matrix, along).applyMatrix3(linear)
      assert.ok(moved.distanceTo(along) < 1e-9, `${moved.toArray()} vs ${along.toArray()}`)
      below = texels
    }
    if (wind.texels(root, IN_LEAF, 0.5) !== wind.texels(root, IN_LEAF, 1)) sheared++
    reach = Math.max(reach, Math.abs(wind.texels(root, IN_LEAF, 1)))
  }
  assert.ok(sheared > 60, `the crown shears, not moves whole: ${sheared} of 240 moments`)
  assert.ok(reach >= 6, `the top moves up to ${reach} texels in a gale`)
})

test("an evergreen bends half as far as a broadleaf in leaf, a bare deciduous tree's branches half as far again, a marcescent oak in its dead leaves as in leaf", () => {
  const storm = { ...calm, wind: { x: -16, y: -16 }, texelsPerMetre: 12 }
  const root = { x: -412.9, y: 95, z: -438.1 }
  /** The most texels the top of a tree wearing `wears` moves as the front's phase runs through 6000 steps of 0.17 rad. */
  const most = (wears: Wears) => {
    let out = 0
    for (let k = 0; k < 6000; k++) {
      applySurface({ ...storm, gustShift: k * 0.17 })
      out = Math.max(out, Math.abs(wind.texels(root, wears, 1)))
    }
    return out
  }
  const broadleaf = most(IN_LEAF)
  assert.ok(broadleaf >= 10, `${broadleaf} texels`)
  assert.ok(Math.abs(most(EVERGREEN) - broadleaf / 2) <= 1, `${most(EVERGREEN)} vs ${broadleaf}`)
  assert.ok(Math.abs(most(BARE) - 1.5 * broadleaf) <= 1, `${most(BARE)} vs ${broadleaf}`)
  assert.equal(most(DEAD_LEAVES), broadleaf)
  for (let k = 0; k < 600; k++) {
    applySurface({ ...storm, gustShift: k * 0.17 })
    const [evergreen, inLeaf, bare] = [EVERGREEN, IN_LEAF, BARE].map((w) =>
      Math.abs(wind.texels(root, w, 1)),
    )
    assert.ok(
      evergreen! <= inLeaf! && inLeaf! <= bare!,
      `step ${k}: ${evergreen} ${inLeaf} ${bare}`,
    )
  }
})

test("trees bend only in wind, a storm harder than the old 0.12 m that moved a whole crown: 0.03 m a crown's top per m/s over 2 m/s, up to 0.6 m", () => {
  applySurface(calm)
  assert.equal(SKY_UNIFORMS.uSway.value, 0, "still air: not a texel of shimmer")
  applySurface({ ...calm, wind: { x: 1.5, y: -1 } })
  assert.equal(SKY_UNIFORMS.uSway.value, 0, "a breeze: still")
  for (const [speed, top] of [
    [6, 0.12],
    [12, 0.3],
    [22, 0.6],
    [40, 0.6],
  ] as const) {
    applySurface({ ...calm, wind: { x: 0, y: speed } })
    assert.ok(Math.abs(SKY_UNIFORMS.uSway.value - top) < 1e-12, `${speed} m/s: ${top} m`)
  }
})

test("a gust rolls downwind across the woods at the wind's speed: a tree further downwind meets it later by its distance over the wind's speed, in a breeze and in a gale, and a tree across the wind about with it", () => {
  // Each tree meets the front up to the jitter's turn early or late: 0.6 rad of the first gust either way, 2 × 3.8 m of its 40 m.
  const JITTER = 7.7
  for (const [speed, angle] of [
    [4, 1.9],
    [12, -Math.PI / 2],
    [24, Math.PI / 4],
  ] as const) {
    const w = { x: speed * Math.cos(angle), y: speed * Math.sin(angle) }
    // Downwind in three space: x east, z south.
    const dx = Math.cos(angle),
      dz = -Math.sin(angle)
    const at = (down: number, across: number) =>
      new Vector3(2364.3 + down * dx - across * dz, 412, -5129.6 + down * dz + across * dx)
    const trees = [at(0, 0), at(10, 0), at(20, 0), at(30, 0), at(-20, 0), at(0, 20)]
    // 30 turns of the first gust at this wind (its 40 m over the wind's speed), 100 steps a turn.
    const front: GustFront = { downwind: new Vector3(), shift: 0 },
      STEP = 40 / speed / 100,
      N = 3000
    const series = trees.map(() => new Float64Array(N))
    for (let i = 0; i < N; i++) {
      applySurface({ ...calm, wind: w, gustShift: rollGusts(front, w, trees[0]!, STEP) })
      trees.forEach((root, k) => (series[k]![i] = wind.gust(root)))
    }
    /** How long after the first tree tree `k` meets the same gusts, s: the lag within 45 m of the front that matches them best. */
    const lagOf = (k: number): number => {
      const [a, b] = [series[0]!, series[k]!],
        most = Math.round(45 / speed / STEP)
      let best = -Infinity,
        found = 0
      for (let l = -most; l <= most; l++) {
        let sum = 0
        for (let i = most; i < N - most; i++) sum += a[i]! * b[i + l]!
        if (sum > best) [best, found] = [sum, l]
      }
      return found * STEP
    }
    const lags = [1, 2, 3].map(lagOf)
    lags.forEach((lag, k) => {
      const metres = 10 * (k + 1)
      assert.ok(
        Math.abs(lag * speed - metres) <= JITTER,
        `${speed} m/s, ${metres} m downwind: ${lag} s, not ${metres / speed}`,
      )
    })
    assert.ok(lags[0]! < lags[1]! && lags[1]! < lags[2]!, `the front runs on downwind: ${lags}`)
    const upwind = lagOf(4)
    assert.ok(Math.abs(upwind * speed + 20) <= JITTER, `${speed} m/s, 20 m upwind: ${upwind} s`)
    assert.ok(Math.abs(lagOf(5) * speed) <= JITTER, `${speed} m/s, 20 m across the wind`)
  }
})

test("in a steady gale the gusts run on with no jump as the front's phase wraps", () => {
  const front: GustFront = { downwind: new Vector3(), shift: 0 },
    gale = { x: 0, y: 27.5 },
    focus = new Vector3(1200, 300, -800),
    DT = 1 / 60
  // The most a gust moves in a second: the first's pace in this wind, and the second's at half its height and its own pace.
  const steepest = ((2 * Math.PI) / 40) * 27.5 * (1 + 0.5 * wind.ratio)
  let wraps = 0,
    last = 0,
    was = Number.NaN
  for (let i = 0; i < 300 * 60; i++) {
    applySurface({ ...calm, wind: gale, gustShift: rollGusts(front, gale, focus, DT) })
    if (front.shift < last) wraps++
    last = front.shift
    const now = wind.gust(focus)
    if (i > 0)
      assert.ok(Math.abs(now - was) <= steepest * DT * 1.001, `step ${i}: ${was} to ${now}`)
    was = now
  }
  assert.ok(wraps > 0, "the front's phase wrapped")
})

test("as the wind turns, the gust front swings round the player, not round the map's origin: the tree where the player stands keeps the wind's pace, one 100 m off drifts from it by a few rad/s", () => {
  // A breeze turning about at sunrise as the sim eases it (a time constant of 1200 game s, 20 s of
  // play), at 60 frames a second, round a player 11 km from the origin.
  const focus = new Vector3(6000, 300, -9000),
    off = new Vector3(6070, 300, -8930),
    front: GustFront = { downwind: new Vector3(), shift: 0 },
    DT = 1 / 60,
    TAU = 20,
    from = 0.3
  const windOf = (angle: number) => ({ x: 4 * Math.cos(angle), y: 4 * Math.sin(angle) })
  // The front's phase wraps on 162 turns of the first gust (GUST_TURNS in surface.ts), whole turns of both.
  const wrap = 2 * Math.PI * 162
  /** How far a lag moved from `before` to `after`, rad, the short way round the wrap. */
  const moved = (before: number, after: number) =>
    ((((after - before) % wrap) + 1.5 * wrap) % wrap) - wrap / 2
  // A 4 m/s wind carries the front 4 m a second, rad/s of the first gust.
  const pace = ((2 * Math.PI) / 40) * 4
  let angle = from
  const roll = () => {
    const w = windOf(angle)
    applySurface({ ...calm, wind: w, gustShift: rollGusts(front, w, focus, DT) })
    assert.ok(front.shift >= 0 && front.shift < wrap, `${front.shift}`)
    return [wind.lag(focus), wind.lag(off)] as const
  }
  let was = roll()
  const fastest = [0, 0]
  for (let i = 0; i < 120 * 60; i++) {
    angle += (from + Math.PI - angle) * (1 - Math.exp(-DT / TAU))
    const now = roll()
    now.forEach(
      (lag, k) => (fastest[k] = Math.max(fastest[k]!, Math.abs(moved(was[k]!, lag) / DT - pace))),
    )
    was = now
  }
  assert.ok(Math.abs(angle - from - Math.PI) < 0.01, "the breeze has turned about")
  assert.ok(fastest[0]! < 1e-6, `the player's tree: ${fastest[0]} rad/s off the wind's pace`)
  assert.ok(fastest[1]! > 1 && fastest[1]! < 3, `99 m off: ${fastest[1]} rad/s off it`)
  // A player running about in a steady wind, with no time passing, leaves the front where it is.
  const shift = front.shift
  rollGusts(front, windOf(angle), new Vector3(-3000, 120, 4000), 0)
  assert.equal(front.shift, shift)
})

test("the canopies lean downwind on the screen and sway along the camera's right", () => {
  // Home view: screen right points south-west on the ground, so a wind toward the south-west leans the canopies right.
  const right = viewAxes(0).right
  applySurface({ ...calm, wind: { x: -6, y: -6 }, viewRight: right })
  assert.ok(SKY_UNIFORMS.uSwayLean.value > 0.3)
  assert.deepEqual(SKY_UNIFORMS.uSwayAxis.value.toArray(), right.toArray())
  // The way the wind blows, three space: toward the south-west is −x and +z.
  assert.ok(
    SKY_UNIFORMS.uDownwind.value.distanceTo(new Vector3(-Math.SQRT1_2, 0, Math.SQRT1_2)) < 1e-12,
  )
})

test("applySurface writes the snow line in render y, the wetness, the sky a puddle shows, the rain rings and the sparkle's phase, into the same cells", () => {
  const cells = { ...SKY_UNIFORMS }
  applySurface({
    ...calm,
    snowLine: 1200,
    wet: 0.7,
    rain: 4,
    texelsPerMetre: 6,
    skyColour: new Color(0.2, 0.3, 0.4),
    sparkle: 17.25,
  })
  assert.equal(SKY_UNIFORMS.uSnowLineY.value, yOf(1200))
  assert.equal(SKY_UNIFORMS.uWet.value, 0.7)
  assert.equal(SKY_UNIFORMS.uSparkle.value, 17.25)
  assert.equal(SKY_UNIFORMS.uTexelsPerMetre.value, 6)
  assert.deepEqual(SKY_UNIFORMS.uSkyColour.value.toArray(), [0.2, 0.3, 0.4])
  const rings = SKY_UNIFORMS.uRipples.value
  applySurface({ ...calm, rain: 12 })
  assert.ok(
    rings > 0 && SKY_UNIFORMS.uRipples.value > rings && SKY_UNIFORMS.uRipples.value < 0.1,
    "more rain, more rings, never a boil",
  )
  applySurface(calm)
  assert.equal(SKY_UNIFORMS.uRipples.value, 0)
  for (const key of Object.keys(cells) as Array<keyof typeof cells>)
    assert.equal(SKY_UNIFORMS[key], cells[key], `${key}: the same cell`)
  assert.ok(SKY_UNIFORMS.uSwayAxis.value instanceof Vector3)
})
