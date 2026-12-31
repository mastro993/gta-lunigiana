import assert from "node:assert/strict"
import { test } from "node:test"

import { type IUniform, ShaderLib, Vector3 } from "three"

import { FEATHER, ROCK_NORMAL_Y, SNOW_SETTLES } from "../../../sim/sky/local.ts"
import { terrainMaterial } from "../../geometry.ts"
import { COVER_ALPHA, WIDEST_VIEW } from "../../pipeline.ts"
import { SEASON_UNIFORMS } from "../../sky/season.ts"
import { rollGusts } from "../../sky/surface.ts"
import { glslFloat as num, SKY_UNIFORMS } from "../../sky/uniforms.ts"
import { CODE, faceSteps, KINDS } from "../lay.ts"
import { coverMaterial } from "../material.ts"
import { coverMesh, PARTS } from "../shapes.ts"
import { FLOWER_DAYS } from "./mirror.ts"

/** The cover's program source as three hands it to `onBeforeCompile`, patched. */
const patched = () => {
  const shader = {
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
    uniforms: {} as Record<string, IUniform>,
  }
  coverMaterial.onBeforeCompile(shader as never, undefined as never)
  return shader
}
const count = (text: string, part: string): number => text.split(part).length - 1

test("the ground cover's material is the terrain's weather variant without the wood floor's litter, a program of its own on the cells every lit program shares", () => {
  const { vertexShader: v, fragmentShader: f, uniforms } = patched()
  for (const define of ["WEATHER_GROUND", "WEATHER_ASPECT", "CUT_GROUND"]) {
    assert.equal(count(v, `#define ${define}\n`), 1, define)
    assert.equal(count(f, `#define ${define}\n`), 1, define)
  }
  assert.equal(count(v + f, "#define WEATHER_LITTER"), 0)
  // Placed, then the rest pose the snow and the clouds lock to, then the sway.
  assert.ok(v.indexOf("transformed = spot.xyz") < v.indexOf("vec3 weatherRest = transformed;"))
  assert.ok(v.indexOf("vec3 weatherRest = transformed;") < v.indexOf("float flutter"))
  assert.equal(uniforms.uSnowLineY, SKY_UNIFORMS.uSnowLineY as unknown as IUniform)
  assert.equal(uniforms.uSnowAspect, SKY_UNIFORMS.uSnowAspect as unknown as IUniform)
  assert.equal(uniforms.uDryness, SEASON_UNIFORMS.uDryness as unknown as IUniform)
  assert.ok(uniforms.uFlowers !== undefined)
  assert.notEqual(coverMaterial.customProgramCacheKey(), terrainMaterial.customProgramCacheKey())
  assert.ok(coverMaterial.vertexColors)
})

test("the cover's shader holds the rules the tests' mirrors check: the code's fields and ground face, a flower's days and the snow's sink", () => {
  const { vertexShader: v } = patched()
  for (const { at, bits } of Object.values(CODE))
    assert.equal(count(v, `((coverCode >> ${at}) & ${(1 << bits) - 1})`), 1, `field at ${at}`)
  for (const { at, bits, span } of [CODE.north, CODE.east])
    assert.equal(
      count(
        v,
        `(float(((coverCode >> ${at}) & ${(1 << bits) - 1})) / ${num(faceSteps(bits))} * ${num(2 * span)} - ${num(span)})`,
      ),
      1,
    )
  for (const line of [
    "float coverUp = sqrt(max(0.0, 1.0 - coverNorth * coverNorth - coverEast * coverEast));",
    `float coverSettles = smoothstep(${num(ROCK_NORMAL_Y)}, ${num(SNOW_SETTLES)}, coverUp);`,
    `float since = (uFlowers.x - spot.y) / uFlowers.y - (mod(coverSeed, ${num(FLOWER_DAYS.cycle)}) - ${num(FLOWER_DAYS.draw)});`,
    `if (since < 0.0 || since >= ${num(FLOWER_DAYS.lasts)}) p = vec3(0.0);`,
    "float above = spot.y + weatherSnowEdge(vec2(spot.x, -spot.z)) + uSnowAspect * coverNorth - uSnowLineY;",
    `float sink = smoothstep(${num(-FEATHER)}, ${num(FEATHER)}, above) * coverSettles;`,
  ])
    assert.equal(count(v, line), 1, line)
})

test("no shape is drawn past the sphere its spot is culled by: at the largest size, stretched, sunk under snow or swaying in the strongest wind", () => {
  const { vertexShader: v } = patched()
  const read = (line: RegExp): Array<number> => {
    const found = line.exec(v)
    assert.ok(found !== null, `${line}`)
    return found.slice(1).map(Number)
  }
  const [least, step] = read(/float coverScale = ([\d.]+) \+ .* \* ([\d.]+);/),
    [stretch] = read(/p\.x \*= 1\.0 \+ float\(coverCode & 3\) \* ([\d.]+);/),
    [top, bury] = read(/sink \* \(([\d.]+) \* coverScale \+ ([\d.]+)\)/),
    [blade] = read(/float bend = position\.y \/ ([\d.]+);/),
    [share] = read(/float texels = floor\(uSway \* ([\d.]+) \* bend \* flutter/)
  const size = least! + ((1 << CODE.size.bits) - 1) * step!
  // The crowns' sway is 0.6 m at most, and its lean 0.5 (render/sky/surface): the flutter adds 1, and the rounding half a
  // texel, at its coarsest at the widest zoom of the shortest picture the floor of 2 device pixels a texel leaves common
  // (a window 540 pixels tall, 270 texels).
  const sway = (y: number) => (0.6 * share! * y * 1.5) / blade! + 0.5 / (270 / WIDEST_VIEW)
  for (const kind of KINDS) {
    const { geometry } = coverMesh(kind, new Float32Array(4), coverMaterial),
      at = geometry.getAttribute("position"),
      part = geometry.getAttribute("part"),
      { radius } = geometry.boundingSphere!
    for (let k = 0; k < at.count; k++) {
      const stone = part.getX(k) === PARTS.stone,
        across = Math.hypot(at.getX(k) * (stone ? 1 + 3 * stretch! : 1), at.getZ(k)) * size,
        y = at.getY(k) * size,
        sunk = y - (top! * size + bury!)
      const reach = Math.hypot(
        across + (stone ? 0 : sway(at.getY(k))),
        Math.max(Math.abs(y), Math.abs(sunk)),
      )
      assert.ok(reach <= radius, `${kind} vertex ${k}: ${reach} of ${radius} m`)
    }
    geometry.dispose()
  }
})

test("the cover's fragments draw the snow by the ground face the code holds, as the shape sinks, not by their own normal; a blade is lit by that face", () => {
  const { vertexShader: v, fragmentShader: f } = patched()
  assert.equal(count(f, "float north = -weatherNormal.z;"), 0)
  assert.equal(count(f, "float north = vCoverNorth;"), 1)
  assert.equal(count(f, "float rock = vCoverSettles;"), 1)
  assert.equal(count(f, "weatherNormal.y);\n  float wet"), 0)
  assert.equal(count(v, "vCoverNorth = coverNorth;"), 1)
  assert.equal(count(v, "vCoverSettles = coverSettles;"), 1)
  assert.equal(count(v, "else objectNormal = vec3(coverEast, coverUp, -coverNorth);"), 1)
})

test("the cover marks its texels in the scene target's alpha, over the actors' 2, so the post pass outlines none and splashes none", () => {
  const { fragmentShader: f } = patched()
  assert.equal(count(f, `#include <opaque_fragment>\ngl_FragColor.a = ${num(COVER_ALPHA)};`), 1)
  // Rain or smoke blended over a texel (srcAlpha + dstAlpha · (1 − srcAlpha)) leaves the mark over 2.5 under a share of 0.9.
  assert.ok(0.89 + COVER_ALPHA * (1 - 0.89) > 2.5)
})

test("the grass's flutter rolls downwind at the wind's speed, as the crowns' gusts do", () => {
  const { vertexShader: v } = patched()
  const lag = /- ([\d.]+) \* dot\(spot\.xyz, uDownwind\) \+ ([\d.]+) \* uGustShift;/.exec(v),
    flutter = /float flutter = uSwayLean \+ sin\((?:uTime \* ([\d.]+) \+ )?lag\);/.exec(v)
  assert.ok(lag !== null && flutter !== null, "the flutter's wave")
  const perMetre = Number(lag[1]),
    perShift = Number(lag[2]),
    clock = Number(flutter[1] ?? 0)
  for (const speed of [4, 12, 24]) {
    // A wind toward the north (three space −z), the front already turned to it, so one step only rolls it.
    const front = { downwind: new Vector3(0, 0, -1), shift: 0 },
      DT = 0.1
    rollGusts(front, { x: 0, y: speed }, new Vector3(8000, 300, -6000), DT)
    // A crest holds its phase, perShift · shift + clock · t − perMetre · along, so it runs downwind at this pace, m/s.
    const pace = (perShift * front.shift + clock * DT) / DT / perMetre
    assert.ok(Math.abs(pace - speed) < 1e-6, `${speed} m/s: the flutter rolls at ${pace} m/s`)
  }
})

test("the grass's flutter keeps its phase by the player as the wind turns 10 km from the map's origin, through the gust front's wrap", () => {
  const { vertexShader: v, uniforms } = patched()
  assert.equal(uniforms.uGustShift, SKY_UNIFORMS.uGustShift as unknown as IUniform)
  const lag = /- ([\d.]+) \* dot\(spot\.xyz, uDownwind\) \+ ([\d.]+) \* uGustShift;/.exec(v)
  assert.ok(lag !== null, "the flutter's lag takes the gust front's shift")
  const perMetre = Number(lag[1]),
    perShift = Number(lag[2])
  // A blade by the player, 10 km out (three space: x east, z south).
  const front = { downwind: new Vector3(), shift: 0 },
    focus = new Vector3(8000, 300, -6000)
  const phase = () => perShift * front.shift - perMetre * front.downwind.dot(focus)
  // The wind turning alone, no time passing.
  rollGusts(front, { x: 6, y: 0 }, focus, 0)
  let was = phase(),
    wraps = 0,
    last = front.shift
  for (let k = 1; k <= 120; k++) {
    rollGusts(front, { x: 6 * Math.cos(k * 0.05), y: 6 * Math.sin(k * 0.05) }, focus, 0)
    if (front.shift < last - 1) wraps++
    last = front.shift
    const now = phase(),
      turn = 2 * Math.PI,
      moved = ((((now - was) % turn) + turn * 1.5) % turn) - turn / 2
    assert.ok(Math.abs(moved) < 1e-6, `${moved} rad at step ${k}`)
    was = now
  }
  assert.ok(wraps > 0, "the shift wrapped")
})
