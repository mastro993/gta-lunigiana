import assert from "node:assert/strict"
import { test } from "node:test"

import { Vector3 } from "three"

import type { Building } from "../../../sim/map/index.ts"
import { drawn, house } from "../../buildings/__tests__/shapes.ts"
import { OUT } from "../../buildings/doors.ts"
import { CODE } from "../../material-code.ts"
import { viewAxes } from "../../pipeline.ts"
import { SHINE_FRAGMENT, SHINE_KEY_LIGHT } from "../shine.ts"
import { LIP, WINDOW_FRAGMENT, WINDOW_FRAGMENT_PARS } from "../windows.ts"

/** The codes `b`'s solid mesh holds from the windows' on. */
const codesOf = (b: Building) =>
  new Set(drawn(b).solid.code.filter((code) => code >= CODE.glass)) as ReadonlySet<number>
/** The codes seen over thirty buildings of a kind, as what a window shows draws by its id. */
const codesOver = (more: Partial<Building>) =>
  new Set(
    Array.from({ length: 30 }, (_, k) => [...codesOf(house({ id: k + 1, h: 9, ...more }))]).flat(),
  )

test("closed shutters and openings with no glass take the code without glass, panes the ones with", () => {
  const { glass, pane, shaded, inset } = CODE
  for (const [more, codes] of [
    [{ type: "farmhouse" }, [inset]],
    [{ type: "borgo" }, [inset]],
    [{ type: "borgo", sign: "shopfront" }, [pane, inset]],
    [{ type: "school" }, [pane]],
    [{ type: "palazzina" }, [shaded, inset]],
    [{ type: "palazzina", disused: true }, [inset]],
    [{ type: "ruin" }, [inset]],
    [{ type: "construction" }, [inset]],
    [{ type: "chapel" }, [glass, pane]],
  ] as const)
    assert.deepEqual(
      [...codesOver(more)].toSorted((a, b) => a - b),
      codes,
      JSON.stringify(more),
    )
})

// The shader finds a window's head and jambs from the last corner of each triangle (`vFacePoint`, a flat varying).
test("each triangle of a window set in its wall ends on the window's head, one at each jamb", () => {
  let seen = 0
  for (const type of ["villetta", "palazzina", "school", "church", "civic", "commercial"] as const)
    for (let id = 1; id <= 5; id++) {
      const { position, code } = drawn(house({ id, type, h: 9 })).solid
      for (let v = 0; v < code.length; v += 6) {
        if (code[v]! < CODE.pane) continue
        const corner = (k: number) => position.slice(3 * (v + k), 3 * (v + k) + 3),
          corners = [0, 1, 2, 3, 4, 5].map(corner),
          head = Math.max(...corners.map(([, h]) => h!)),
          [a, b] = [corner(2), corner(5)]
        assert.ok(a[1] === head && b[1] === head, `${type}: a triangle ends under the head`)
        const wide = (from: ReadonlyArray<number>, to: ReadonlyArray<number>) =>
          Math.hypot(to[0]! - from[0]!, to[2]! - from[2]!)
        assert.ok(
          Math.abs(wide(a, b) - Math.max(...corners.map((c) => wide(a, c)))) < 1e-9,
          `${type}: both end at one jamb`,
        )
        // The triangle that ends at a jamb holds the whole of it.
        for (const k of [0, 3]) {
          const end = corner(k + 2)
          assert.ok(
            [corner(k), corner(k + 1)].some((c) => wide(c, end) < 1e-9 && c[1]! < head),
            `${type}: a jamb in the other triangle`,
          )
        }
        seen++
      }
    }
  assert.ok(seen > 200, `${seen} windows`)
})

/** `windowReveal`'s GLSL, line for line, which `reveal` copies. */
const REVEAL_GLSL = [
  "float texel = uTexelCorner.z;",
  "float hidden = vCode > 14.5 && vCode < 15.5 ? 0.03 * viewMatrix[1][2] / dot(vFaceNormal, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) : 0.0;",
  "if ((vFacePoint.y - hidden - p.y) * viewMatrix[1][1] < texel) return true;",
  "vec3 wall = mat3(viewMatrix) * along;",
  "float aside = dot(directionalLights[0].direction, wall);",
  "float off = dot(p - vFacePoint, along);",
  "return abs(aside) > 0.2 && off * aside <= 0.0 && abs(off * wall.x) < texel;",
] as const

/** What lies in the reveal of a window 1 m wide and 1.2 m tall on a wall facing the home view, texel by texel, `sun` a unit vector toward the sun: rows from the head down. */
const reveal = (sun: Vector3): Array<string> => {
  const texel = 1 / 16,
    { right, up, back } = viewAxes(0),
    n = new Vector3(back.x, 0, back.z).normalize().applyAxisAngle(new Vector3(0, 1, 0), 0.5),
    along = new Vector3(n.z, 0, -n.x),
    [w, h] = [1, 1.2],
    columns = Math.floor((w * Math.abs(along.dot(right))) / texel),
    rows: Array<string> = []
  const aside = sun.dot(along),
    shade = (s: number, y: number) => {
      // The triangle under the diagonal from the foot at 0 to the head at w ends at the jamb at w, the other at the one at 0.
      const off = y / h < s / w ? s - w : s
      if ((h - y) * up.y < texel) return true
      return Math.abs(aside) > 0.2 && off * aside <= 0 && Math.abs(off * along.dot(right)) < texel
    }
  for (let r = 0; (r + 0.5) * texel < h * up.y; r++)
    rows.push(
      Array.from({ length: columns }, (_, c) => {
        const s = ((c + 0.5) * texel) / Math.abs(along.dot(right))
        return shade(s, h - ((r + 0.5) * texel) / up.y) ? "#" : "."
      }).join(""),
    )
  // Along runs to the right of the view here, so a row reads as on screen.
  assert.ok(along.dot(right) > 0)
  return rows
}

test("a window's reveal is one texel wide: under its head, and down the jamb the sun stands behind, none where the sun is square to the wall", () => {
  for (const line of REVEAL_GLSL) assert.ok(WINDOW_FRAGMENT_PARS.includes(line), line)
  const { back } = viewAxes(0),
    n = new Vector3(back.x, 0, back.z).normalize().applyAxisAngle(new Vector3(0, 1, 0), 0.5),
    along = new Vector3(n.z, 0, -n.x)
  const toward = (side: number) =>
    new Vector3()
      .copy(n)
      .addScaledVector(along, side)
      .add(new Vector3(0, 0.5, 0))
      .normalize()
  const [left, square, right] = [reveal(toward(-1)), reveal(toward(0)), reveal(toward(1))]
  for (const rows of [left, square, right]) assert.match(rows[0]!, /^#+$/)
  // The foot's texel by the jamb may fall in the other triangle.
  for (const row of left.slice(1, -2)) assert.match(row, /^#\.+$/)
  for (const row of square.slice(1)) assert.match(row, /^\.+$/)
  for (const row of right.slice(1, -2)) assert.match(row, /^\.+#$/)
})

test("the sky shows and the sun glints in glass alone, all of it gone at full night", () => {
  const [reveal, glass] = WINDOW_FRAGMENT.split("else if (vCode < 15.5) {") as [string, string]
  assert.ok(CODE.shaded < 15.5 && CODE.inset > 15.5, "shutters and holes hold no glass")
  assert.doesNotMatch(reveal, /totalEmissiveRadiance|shineGloss/)
  assert.match(reveal, /float day = 1\.0 - uNight;/)
  assert.match(reveal, /diffuseColor\.rgb \*= 1\.0 - [\d.]+ \* day;/)
  assert.match(glass, /totalEmissiveRadiance \+= uSkyColour \* \(.* \* day\);/)
  assert.match(glass, /shineGloss = streak \? day : 0\.0;/)
  // The lamps' and headlights' loops run first, and the key light's sets its own share.
  assert.match(glass, /shineLight = 0\.0;/)
  assert.match(SHINE_KEY_LIGHT, /shineLight = SHINE_KEY;/)
})

test("a pane's shadow under a roller shutter starts where the shutter's foot leaves it in sight", () => {
  assert.ok(Math.abs(LIP - (OUT.over - OUT.wall)) < 1e-9)
})

test("each streak shows the sky and tilts its glint by a hash of its place and its window's head, which a pane's two triangles share; a rose's fan shares none", () => {
  for (const line of [
    "float row = vCode < 13.5 ? 0.0 : floor(vFacePoint.y * 4.0);",
    "windowStreak = vec2(2.0 * floor(pair) + (broad ? 0.0 : 1.0), row);",
    "bool sky = streak && weatherLattice(vec2(floor(pair), row) + vec2(4001.0, 6007.0)) > -0.24;",
  ])
    assert.ok(WINDOW_FRAGMENT.includes(line), line)
  assert.match(SHINE_FRAGMENT, /#ifdef WEATHER_WINDOWS\n\s*vec2 shineCell = windowStreak;/)
})
