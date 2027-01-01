import assert from "node:assert/strict"
import { test } from "node:test"

import { ShaderLib } from "three"

import { CODE } from "../../material-code.ts"
import { DETAIL_FRAGMENT, DETAIL_FRAGMENT_PARS, DETAIL_UNIFORMS } from "../detail.ts"
import { patchShader, VARIANTS } from "../surface.ts"

const patched = (variant: (typeof VARIANTS)[number]) => {
  const { vertexShader, fragmentShader } = ShaderLib.lambert,
    shader = { vertexShader, fragmentShader, uniforms: {} as Record<string, { value: unknown }> }
  patchShader(shader, variant)
  return shader
}

test("every material code but plain, the leaves and the windows' has its branch in the pattern, which ends with the leaves'", () => {
  for (const [name, code] of Object.entries(CODE))
    assert.equal(
      DETAIL_FRAGMENT_PARS.includes(`code == ${code})`) ||
        DETAIL_FRAGMENT_PARS.includes(`code == ${code} `),
      name !== "plain" && code < CODE.leaves,
      name,
    )
  assert.ok(DETAIL_FRAGMENT.includes("groundCode < 12.5"), "the windows' codes never reach it")
  assert.ok(CODE.leaves < 12.5 && CODE.glass > 12.5)
})

test("the patterns read the face and its place in the world: no clock, no light, and of the view only which texel of the world this is", () => {
  const read = [...DETAIL_FRAGMENT_PARS.matchAll(/^uniform \w+ (\w+);/gm)].map(([, name]) => name)
  assert.deepEqual(read, Object.keys(DETAIL_UNIFORMS))
  const source = DETAIL_FRAGMENT_PARS + DETAIL_FRAGMENT
  assert.deepEqual(
    [...new Set(source.match(/\bu[A-Z]\w*/g))].toSorted(),
    Object.keys(DETAIL_UNIFORMS).toSorted(),
  )
  // A normal from derivatives wobbles along a face's edge.
  assert.doesNotMatch(source, /dFdx|dFdy|fwidth|weatherNormal/)
})

test("Surface detail is a uniform every variant shares, off until the settings say, and the pattern lies under the wet and the snow", () => {
  assert.equal(DETAIL_UNIFORMS.uSurfaceDetail.value, false)
  for (const variant of VARIANTS) {
    const { fragmentShader, uniforms } = patched(variant)
    assert.equal(uniforms["uSurfaceDetail"], DETAIL_UNIFORMS.uSurfaceDetail, variant)
    const pattern = fragmentShader.indexOf("if (uSurfaceDetail")
    assert.ok(pattern > 0 && pattern < fragmentShader.indexOf("float snow = "), variant)
    assert.equal(fragmentShader.indexOf("if (uSurfaceDetail", pattern + 1), -1, variant)
  }
})
