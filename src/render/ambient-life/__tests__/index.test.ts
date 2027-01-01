import assert from "node:assert/strict"
import { test } from "node:test"

import {
  AddEquation,
  CustomBlending,
  type Material,
  MaxEquation,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  ZeroFactor,
} from "three"

import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { airAt } from "../../../sim/sky/climate.ts"
import { VIEW_REACH } from "../../../sim/view.ts"
import { DRAW_ORDER } from "../../order.ts"
import { residentAround } from "../../testing.ts"
import { CHIMNEY_REACH } from "../chimney-smoke.ts"
import { AmbientLife } from "../index.ts"

/** UTC second of `hour` (Rome time) on `month`/`day` 2026. */
const at = (month: number, day: number, hour: number): number =>
  utcFromRome(daysFromCivil(2026, month, day) * DAY + hour * 3600)

/** A calm, mild night. */
const CALM = { precip: 0, wind: 1, windAngle: 0, cloud: 0.2, anomaly: 0 } as const
/** A chestnut wood (423 m); a meadow at Mezzana (265 m) with no street lamp near. */
const WOOD = { x: -1300, y: 8700 },
  MEADOW = { x: 600, y: 800 }
/** Two villages of stone houses. */
const MONZONE_ALTO = { x: -94, y: -320 },
  VINCA = { x: 2253, y: -2630 }
// A leaf reads the ground up to `VIEW_REACH` from the player.
residentAround([WOOD, MEADOW], VIEW_REACH)
// And the chimneys' cells reach past it.
residentAround([MONZONE_ALTO, VINCA], CHIMNEY_REACH + 64)

/** One frame for the player at `spot` at game time `t` and sim time `now`, as `DrawEffects` feeds it. */
const frame = (life: AmbientLife, spot: { x: number; y: number }, t: number, now: number) =>
  life.frame(spot.x, spot.y, t, CALM, airAt(t, CALM), now)

/** Ten seconds of frames at 60 a second for the player standing at `spot` from game time `t`. */
const play = (life: AmbientLife, spot: { x: number; y: number }, t: number, from = 0) => {
  for (let f = 0; f <= 600; f++) {
    const now = from + f / 60
    frame(life, spot, t + f / 60, now)
    life.update(now)
  }
}

test("off, the ambient life hides and gives off nothing; on, an autumn wood drops leaves and a June meadow's night holds fireflies", () => {
  const life = new AmbientLife(() => false),
    november = at(11, 5, 12),
    june = at(6, 20, 22.5)
  assert.deepEqual([life.leaves.mesh.visible, life.fireflies.points.visible], [false, false])
  play(life, WOOD, november)
  play(life, MEADOW, june, 10)
  assert.deepEqual([life.leaves.count, life.fireflies.count], [0, 0])
  life.show(true)
  assert.deepEqual([life.leaves.mesh.visible, life.fireflies.points.visible], [true, true])
  play(life, WOOD, november, 20)
  assert.ok(life.leaves.count > 0, "leaves in the wood")
  assert.equal(life.fireflies.count, 0, "no fireflies at noon")
  play(life, MEADOW, june, 30)
  assert.ok(life.fireflies.count > 30, `${life.fireflies.count} fireflies over the meadow`)
  life.show(false)
  assert.deepEqual([life.leaves.mesh.visible, life.fireflies.points.visible], [false, false])
})

test("on a January morning chimneys in view of Monzone Alto and Vinca smoke, and none does on 1 July at noon; off, there is none and no work for it", (t) => {
  const life = new AmbientLife(() => false),
    gather = t.mock.method(life.chimneys, "gather"),
    emit = t.mock.method(life.chimneys, "emit")
  play(life, VINCA, at(1, 10, 8))
  assert.deepEqual([life.chimneys.mesh.visible, life.chimneys.mesh.count], [false, 0])
  assert.deepEqual([gather.mock.callCount(), emit.mock.callCount()], [0, 0])
  // On behind the paused settings: the plumes show at once.
  life.show(true)
  assert.ok(life.chimneys.mesh.visible && life.chimneys.mesh.count > 100)
  life.show(false)
  assert.deepEqual([life.chimneys.mesh.visible, life.chimneys.mesh.count], [false, 0])
  life.show(true)
  for (const spot of [MONZONE_ALTO, VINCA]) {
    play(life, spot, at(1, 10, 8), 20)
    assert.ok(life.chimneys.mesh.count > 0, "10 January, 08:00")
    play(life, spot, at(7, 1, 12), 40)
    assert.equal(life.chimneys.mesh.count, 0, "1 July, noon")
  }
})

test("on, swifts fly over Monzone Alto on a June evening; off, no bird shows, turned on again or not, and there is no work for them", (t) => {
  const life = new AmbientLife(() => false),
    { birds } = life,
    evening = at(6, 10, 20.25),
    calls = (["gather", "frame", "update"] as const).map((name) => t.mock.method(birds, name))
  play(life, MONZONE_ALTO, evening)
  assert.deepEqual(
    calls.map(({ mock }) => mock.callCount()),
    [0, 0, 0],
  )
  assert.ok(birds.meshes.every((mesh) => !mesh.visible && mesh.count === 0))
  life.show(true)
  play(life, MONZONE_ALTO, evening, 20)
  assert.ok(birds.swifts.mesh.visible && birds.swifts.count >= 5)
  life.show(false)
  assert.ok(birds.meshes.every((mesh) => !mesh.visible && mesh.count === 0))
})

test("turned off, the pools empty; turned on behind the paused settings, the fireflies show at once for the last frame's player and time, and the leaves start with play", () => {
  const life = new AmbientLife(() => false),
    june = at(6, 20, 22.5),
    late = at(6, 20, 23.75),
    november = at(11, 5, 12)
  life.show(true)
  play(life, WOOD, november)
  assert.ok(life.leaves.count > 0)
  life.show(false)
  assert.equal(life.leaves.count, 0, "the leaves let go")
  // Off through ten seconds of play over the meadow at 22:30: the frames feed nothing.
  play(life, MEADOW, june, 10)
  assert.equal(life.fireflies.count, 0)
  // On behind the settings (no frame runs): the fireflies of 22:30 at once, no leaf.
  life.show(true)
  assert.ok(life.fireflies.count > 30, `${life.fireflies.count} fireflies behind the settings`)
  assert.equal(life.leaves.count, 0)
  life.show(false)
  assert.equal(life.fireflies.count, 0, "the fireflies let go")
  // Off through play past their hours, then on behind the settings: none, not the ones of 22:30.
  play(life, MEADOW, late, 20)
  life.show(true)
  assert.equal(life.fireflies.count, 0, "none after 23:30")
  // Back in the wood in play, the leaves start falling again.
  play(life, WOOD, november, 30)
  assert.ok(life.leaves.count > 0)
})

test("under reduced motion the fireflies glow steadily, and flash once it is off again", () => {
  let reduced = true
  const life = new AmbientLife(() => reduced),
    june = at(6, 20, 22.5)
  life.show(true)
  const glows = (now: number) => {
    frame(life, MEADOW, june, now)
    const g = life.fireflies.points.geometry.getAttribute("glow")
    return Array.from({ length: life.fireflies.count }, (_, k) => g.getX(k))
  }
  const steady = glows(1)
  assert.ok(steady.length > 30 && steady.every((g) => g === steady[0] && g > 0))
  assert.deepEqual(glows(1.3), steady)
  reduced = false
  const flashing = [1, 1.1, 1.2, 1.3, 1.4, 1.5].flatMap(glows)
  assert.ok(flashing.some((g) => g === 0) && flashing.some((g) => g > 0.9))
})

/** `material`'s blend of a piece's colour and alpha `src` over a target texel `dst` (RGBA), as the GPU works it out. */
const blend = (material: Material, src: ReadonlyArray<number>, dst: ReadonlyArray<number>) => {
  assert.equal(material.blending, CustomBlending)
  const factor = (f: number): number => {
    const factors: Partial<Record<number, number>> = {
      [ZeroFactor]: 0,
      [OneFactor]: 1,
      [SrcAlphaFactor]: src[3]!,
      [OneMinusSrcAlphaFactor]: 1 - src[3]!,
    }
    assert.ok(factors[f] !== undefined, `factor ${f}`)
    return factors[f]
  }
  const apply = (equation: number, s: number, d: number, sf: number, df: number): number => {
    if (equation === MaxEquation) return Math.max(s, d)
    assert.equal(equation, AddEquation)
    return s * factor(sf) + d * factor(df)
  }
  const rgb = [0, 1, 2].map((i) =>
    apply(material.blendEquation, src[i]!, dst[i]!, material.blendSrc, material.blendDst),
  )
  const alpha = apply(
    material.blendEquationAlpha ?? material.blendEquation,
    src[3]!,
    dst[3]!,
    material.blendSrcAlpha ?? material.blendSrc,
    material.blendDstAlpha ?? material.blendDst,
  )
  return [...rgb.map((v) => Number(v.toFixed(6))), alpha]
}

test("the leaves draw with the smoke and the fireflies last, neither writing depth; a leaf covers what is behind it and keeps the higher alpha, a firefly adds its light and leaves the alpha as it was", () => {
  const { leaves, fireflies } = new AmbientLife(() => false)
  assert.equal(leaves.mesh.renderOrder, DRAW_ORDER.leaves)
  assert.equal(DRAW_ORDER.leaves, DRAW_ORDER.smoke)
  assert.equal(fireflies.points.renderOrder, DRAW_ORDER.fireflies)
  assert.equal(DRAW_ORDER.fireflies, Math.max(...Object.values(DRAW_ORDER)))
  const leaf = leaves.mesh.material as Material,
    light = fireflies.points.material as Material
  for (const material of [leaf, light]) {
    assert.equal(material.transparent, true)
    assert.equal(material.depthTest, true)
    assert.equal(material.depthWrite, false)
  }
  // The target texels' alpha: the ground's 1, an actor's 2, the ground cover's 16, a water's mirror share.
  const texels = [1, 2, 16, 0.6].map((a) => [0.2, 0.3, 0.4, a])
  assert.deepEqual(
    texels.map((dst) => blend(leaf, [0.6, 0.4, 0.1, 1], dst)),
    [1, 2, 16, 1].map((a) => [0.6, 0.4, 0.1, a]),
    "a leaf over the cover and an actor keeps their mark, and hides the water's mirror",
  )
  assert.deepEqual(
    texels.map((dst) => blend(light, [2, 4, 0.5, 1], dst)),
    texels.map(([r, g, b, a]) => [r! + 2, g! + 4, b! + 0.5, a!].map((v) => Number(v.toFixed(6)))),
    "a firefly's light added, the alpha left",
  )
})
