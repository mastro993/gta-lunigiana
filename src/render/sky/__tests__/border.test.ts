import assert from "node:assert/strict"
import { test } from "node:test"

import { Color, ShaderLib } from "three"

import { noise } from "../../../sim/sky/local.ts"
import { COVER_LOOK, FLOORS, PAINTS, paintOf } from "../../cover-look.ts"
import { codeOf } from "../../material-code.ts"
import { BORDER, borderSide, CELL, SIDES, STRAY, strays } from "../border.ts"
import { FLOOR, FLOOR_SEASON } from "../season.ts"
import { patchShader, VARIANTS } from "../surface.ts"

/** Cells far apart on the map, each by its south-west corner: the borders are noise in the map's own metres. */
const CORNERS = [
  [0, 0],
  [1804, 720],
  [-13560, -5744],
  [-24000, 21000],
  [4208, -2456],
] as const

/** Where the border between a cell and the one east of it (`axis` 0) or north of it (1) is drawn at each 0.05 m along 80 m of it, m from the cells' edge. */
const drawn = (x0: number, y0: number, axis: 0 | 1): Array<number> => {
  const out: Array<number> = []
  for (let k = 0; k < 1600; k++) {
    const along = 0.05 * k,
      // The cells along the border: on its near side the last of theirs, on its far side the first of the others'.
      cell = Math.floor(along / CELL) * CELL
    // The share of the 2 m across the edge that is drawn from the far side: how far the border stands nearer than the edge.
    let far = 0
    for (let d = -STRAY + 0.0125; d < STRAY; d += 0.025) {
      const x = axis === 0 ? x0 + d : x0 + along,
        y = axis === 0 ? y0 + along : y0 + d,
        beyond = d >= 0 ? CELL : 0
      const side = borderSide(
          x,
          y,
          axis === 0 ? x0 - CELL + beyond : x0 + cell,
          axis === 0 ? y0 + cell : y0 - CELL + beyond,
        ),
        over = side < 0 ? 0 : SIDES[side]![axis]
      if ((d >= 0 ? 1 : 0) + over === 1) far += 0.025
    }
    out.push(STRAY - far)
  }
  return out
}

test("a border strays from the cells' edge by up to 1 m either way, and never straight for over 2 m in 800 m of it", () => {
  let most = 0,
    least = 0
  for (const [x, y] of CORNERS)
    for (const axis of [0, 1] as const) {
      const at = drawn(x, y, axis)
      most = Math.max(most, ...at)
      least = Math.min(least, ...at)
      // Straight: within 0.1 m, under two texels on foot, over the whole 2 m.
      for (let k = 0; k + 40 < at.length; k += 4) {
        const run = at.slice(k, k + 41)
        assert.ok(
          Math.max(...run) - Math.min(...run) > 0.1,
          `straight for 2 m, ${(0.05 * k).toFixed(1)} m along from (${x}, ${y})`,
        )
      }
    }
  assert.equal(STRAY, 1)
  assert.ok(most > 0.75 && most <= 1, `at most ${most} m past the edge`)
  assert.ok(least < -0.75 && least >= -1, `at most ${-least} m short of it`)
})

test("a point 1 m or more inside its cell is drawn as its own cover, and no point as a cover over 1 m from it", () => {
  let crossed = 0
  for (const [west, south] of CORNERS)
    for (let k = 0; k < 20_000; k++) {
      const u = CELL * ((k * 0.754877666) % 1),
        v = CELL * ((k * 0.569840291) % 1),
        side = borderSide(west + u, south + v, west, south)
      if (side < 0) continue
      crossed++
      const [di, dj] = SIDES[side]!,
        from = (d: number, t: number) => (d === 0 ? 0 : d > 0 ? CELL - t : t)
      assert.ok(from(di, u) < STRAY && from(dj, v) < STRAY, `(${u}, ${v}) drawn from ${di}, ${dj}`)
    }
  assert.ok(crossed > 5000, `${crossed} points drawn from across a border`)
})

test("borders stray between two covers and a cover's own patches, never within a field's or a vineyard's stripes, a grove's terraces or a beach down to the sea", () => {
  for (const cover of ["farmland", "vineyard", "pitch", "olive", "sand", "sea"] as const)
    assert.equal(strays(cover, cover), cover === "sea", cover)
  assert.ok(!strays("sand", "sea") && !strays("sea", "sand"))
  for (const cover of ["farmland", "vineyard", "olive", "sand", "sea", "forest"] as const)
    assert.ok(strays(cover, "paved") && strays("paved", cover) && strays("meadow", cover), cover)
  assert.ok(strays("meadow", "meadow"))
})

/** `borderPaint` in JS: its shape held verbatim, its numbers read out of the GLSL. */
const shader = (() => {
  const source = BORDER.fragmentPars.replaceAll(/\s+/g, " ")
  const octave = String.raw`([\d.]+) \* weatherNoise\(p \+ vec2\(([\d.]+), ([\d.]+)\), ([\d.]+)\)`
  const at = new RegExp(
    String.raw`vec2 n = ([\d.]+) \* vec2\(${octave} \+ ${octave}, ${octave} \+ ${octave}\);`,
  ).exec(source)
  assert.ok(at !== null, source)
  const [raise, ...n] = at.slice(1).map(Number),
    sum = (k: number, x: number, y: number) =>
      n[k]! * noise(x + n[k + 1]!, y + n[k + 2]!, n[k + 3]!)
  const rest = source.slice(at.index + at[0].length)
  assert.equal(
    rest.trim(),
    "ivec2 c = ivec2(floor((p - vCorner + 1.0 * n / sqrt(1.0 + n * n)) / 4.0)); " +
      "if (c == ivec2(0)) return 0; bool corner = c.x != 0 && c.y != 0; " +
      "int side = corner ? (c.y > 0 ? (c.x > 0 ? 0 : 1) : (c.x < 0 ? 2 : 3)) : c.x > 0 ? 0 : c.y > 0 ? 1 : c.x < 0 ? 2 : 3; " +
      "return (int(corner ? vAcross.y : vAcross.x) >> (6 * side)) & 63; }",
  )
  return (
    x: number,
    y: number,
    west: number,
    south: number,
    edges: number,
    corners: number,
  ): number => {
    const shift = (k: number) => {
      const s = raise! * (sum(k, x, y) + sum(k + 4, x, y))
      return s / Math.sqrt(1 + s * s)
    }
    const cx = Math.floor((x - west + shift(0)) / 4),
      cy = Math.floor((y - south + shift(8)) / 4)
    if (cx === 0 && cy === 0) return 0
    const corner = cx !== 0 && cy !== 0,
      side = corner
        ? cy > 0
          ? cx > 0
            ? 0
            : 1
          : cx < 0
            ? 2
            : 3
        : cx > 0
          ? 0
          : cy > 0
            ? 1
            : cx < 0
              ? 2
              : 3
    return ((corner ? corners : edges) >> (6 * side)) & 63
  }
})()

test("the shader draws each point from the side the ground cover grows by, and reads that side's paint", () => {
  // Each side its own paint, packed as the vertex stage packs them.
  const pack = (from: number) => [1, 64, 4096, 262144].reduce((n, by, k) => n + by * (from + k), 0)
  const edges = Math.fround(pack(1)),
    corners = Math.fround(pack(60))
  const seen = new Set<number>()
  for (const [west, south] of CORNERS)
    for (let k = 0; k < 5000; k++) {
      const x = west + CELL * ((k * 0.754877666) % 1),
        y = south + CELL * ((k * 0.569840291) % 1),
        side = borderSide(x, y, west, south)
      seen.add(side)
      assert.equal(
        shader(x, y, west, south, edges, corners),
        side < 0 ? 0 : side < 4 ? 1 + side : 60 + side - 4,
        `(${x}, ${y})`,
      )
    }
  assert.equal(seen.size, 9, "every side, every corner and the cell itself")
})

test("every paint a cover draws is in the shader's table, its colour, what it is made of, its floor and whether it is paved", () => {
  const rows = [
    ...BORDER.fragmentPars.matchAll(/^ {2}vec4\(([\d.e-]+), ([\d.e-]+), ([\d.e-]+), ([\d.]+)\)/gm),
  ].map((m) => m.slice(1).map(Number))
  assert.equal(rows.length, PAINTS.length)
  PAINTS.forEach(({ hex, floor }, k) => {
    const c = new Color(hex & 0xffffff)
    assert.deepEqual(rows[k]!.slice(0, 3), [c.r, c.g, c.b])
    assert.equal(rows[k]![3]! % 16, codeOf(hex))
    assert.equal(Math.floor(rows[k]![3]! / 16) === 1, floor === "paved")
    assert.equal(paintOf(hex, floor), k + 1)
  })
  assert.equal(paintOf(COVER_LOOK.sand.wet.hex, "stays") > 0, true)
})

test("the GLSL holds verbatim what it packs at a vertex, the cell's corner it works out, and what it draws of a paint", () => {
  const flat = (glsl: string) => glsl.replaceAll(/\s+/g, " ").trim()
  const rgb = (hex: number) => {
    const { r, g, b } = new Color(hex)
    return `vec3(${[r, g, b].map(String).join(", ")})`
  }
  assert.equal(
    flat(BORDER.vertex.replace(FLOOR_SEASON, "")),
    "{ const vec4 bits = vec4(1.0, 64.0, 4096.0, 262144.0); " +
      "vAcross = vec3(dot(edges, bits), dot(corners, bits), float(outOfLeaf)); " +
      // The six vertices: south-west, south-east, north-east, south-west, north-east, north-west (`terrain.test.ts` holds the order).
      "int k = gl_VertexID % 6; " +
      "vCorner = vec2(position.x, -position.z) - 4.0 * vec2(k == 1 || k == 2 || k == 4, k == 2 || k == 4 || k == 5); }",
  )
  assert.equal(
    flat(BORDER.fragment),
    "float groundCode = vCode; #ifdef WEATHER_LITTER float groundPaved = vPaved; " +
      "if (vAcross.x + vAcross.y > 0.0) { vec3 at = detailPoint(); int paint = borderPaint(vec2(at.x, -at.z)); " +
      "if (paint > 0) { vec4 ground = BORDER_PAINTS[paint - 1]; int kind = int(ground.w) / 16; " +
      `diffuseColor.rgb = kind < 2 || vAcross.z < 0.5 ? ground.rgb : kind == 2 ? ${rgb(FLOOR.litter)} : ${rgb(FLOOR.undergrowth)}; ` +
      "groundCode = float(int(ground.w) % 16); groundPaved = float(kind == 1); } } #endif",
  )
  // The kinds the shader tells apart, by their place in the table's order.
  assert.deepEqual(FLOORS, ["stays", "paved", "litter", "undergrowth"])
})

test("the drawn side decides the ground's colour, pattern, puddles and mirror, before any of them: on the terrain alone", () => {
  for (const variant of VARIANTS) {
    const { vertexShader, fragmentShader } = ShaderLib.lambert,
      program = { vertexShader, fragmentShader, uniforms: {} }
    patchShader(program, variant)
    const f = program.fragmentShader,
      picked = f.indexOf("int paint = borderPaint(vec2(at.x, -at.z));")
    assert.ok(f.lastIndexOf("#ifdef WEATHER_LITTER", picked) > f.lastIndexOf("#endif", picked))
    assert.equal(f.includes("#define WEATHER_LITTER\n"), variant === "terrain")
    for (const later of [
      "surfaceDetail(int(groundCode",
      "float puddle = PAVED",
      "pavingMirror = PAVED",
      "shineGloss = PAVED",
    ])
      assert.ok(f.indexOf(later) > picked, later)
    assert.ok(f.includes("#define PAVED groundPaved\n"))
    // Nothing past the pick reads the cell's own.
    assert.equal(f.slice(picked).match(/\bvPaved\b|\bvCode\b/), null)
  }
})
