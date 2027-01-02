import assert from "node:assert/strict"
import { test } from "node:test"

import { DataUtils } from "three"

import { boreAt } from "../../../sim/map/ground.ts"
import { MAP } from "../../../sim/map/index.ts"
import { terrainY, yOf } from "../../ground.ts"
import { SR445, tunnelAt } from "../../mouths/__tests__/tunnels.ts"
import { SIDE_BY_SIDE } from "../../mouths/shapes.ts"
import { residentAround } from "../../testing.ts"
import { type BoreLine, boreLine } from "../line.ts"
import { fillSection, REACH, ROOF, SECTION_UNIFORMS } from "../section.ts"

// The earth section's field (src/render/underground/section.ts), as the lit programs read it, round
// the SR445's tunnel by Groppoli.
residentAround([SR445], 300)
const [, id] = tunnelAt(SR445),
  mouth = MAP.derived.mouths.find((m) => m.road === id),
  inward = { x: -Math.cos(mouth!.angle), y: -Math.sin(mouth!.angle) },
  spot = { x: mouth!.x + inward.x * 20, y: mouth!.y + inward.y * 20 },
  bore = boreAt(spot.x, spot.y, mouth!.z)!

/** The field's texel nearest map (x, y): terrain over the section, distance outside the walls, the section's render height, and whether its line is in the tunnel there; and the texel's middle. */
const read = (x: number, y: number) => {
  const { uSection, uSectionAt } = SECTION_UNIFORMS,
    { width, data } = uSection.value.image,
    { x: west, y: top, z: base, w } = uSectionAt.value,
    side = 1 / w / width,
    i = Math.floor((x - west) / side),
    j = Math.floor((-y - top) / side),
    at = (c: number) => DataUtils.fromHalfFloat((data as Uint16Array)[4 * (j * width + i) + c]!)
  return {
    cover: at(0),
    out: at(1),
    level: at(2) + base,
    inside: at(3) === 1,
    x: west + (i + 0.5) * side,
    y: -(top + (j + 0.5) * side),
  }
}

/** Works the field of `lines` out whole round the spot; returns what it ends with. */
const filled = (lines: ReadonlyArray<BoreLine>): number => {
  const work = fillSection(lines, spot.x, spot.y)
  for (;;) {
    const { done, value } = work.next()
    if (done === true) return value
  }
}

test("the field: the section ROOF over the tunnel's floor, the terrain's height over it, and how far each place lies outside the walls", () => {
  const line = boreLine(bore, boreAt, REACH),
    most = filled([line])
  assert.ok(most > 10 && most <= 60, `the hill stands ${most} m over the section at most`)
  const on = read(bore.x, bore.y)
  assert.ok(Math.abs(on.level - yOf(bore.floor) - ROOF) < 0.1, `level ${on.level}`)
  assert.ok(Math.abs(on.out + line.half) < 1.1, `on its line: ${on.out} m outside the walls`)
  assert.ok(on.inside)
  for (const aside of [10, -25, 60]) {
    const at = read(bore.x - bore.uy * aside, bore.y + bore.ux * aside)
    assert.ok(Math.abs(at.out - (Math.abs(aside) - line.half)) < 1.5, `${aside} m aside: ${at.out}`)
    const cover = Math.min(60, terrainY(at.x, at.y) - at.level)
    assert.ok(Math.abs(at.cover - cover) < 0.05, `${aside} m aside: ${at.cover} over the section`)
  }
  // 5 m out of the mouth the trench runs on, out of the tunnel.
  const out = read(mouth!.x - inward.x * 5, mouth!.y - inward.y * 5)
  assert.ok(out.out < 0 && !out.inside, `5 m out: ${out.out}, ${out.inside}`)
})

test("between two tracks side by side in one tunnel there is no earth; past their outer walls there is", () => {
  const track = (aside: number): BoreLine => ({
    pts: [-60, 0, 60].flatMap((s) => [
      bore.x + bore.ux * s - bore.uy * aside,
      bore.y + bore.uy * s + bore.ux * aside,
      bore.floor,
    ]),
    from: 0,
    to: 2,
    half: 2.4,
  })
  const apart = SIDE_BY_SIDE - 0.9
  filled([track(0), track(apart)])
  const beside = (aside: number) => read(bore.x - bore.uy * aside, bore.y + bore.ux * aside).out
  for (let aside = 0; aside <= apart; aside += 0.5)
    assert.ok(beside(aside) < 0, `${aside} m across: ${beside(aside)}`)
  assert.ok(beside(-4) > 0 && beside(apart + 4) > 0)
})
