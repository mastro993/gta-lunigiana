import assert from "node:assert/strict"
import { test } from "node:test"

import { MeshBasicMaterial, Vector3 } from "three"

import { DRAW_ORDER } from "../../order.ts"
import { KINDS } from "../lay.ts"
import { coverMesh, PARTS } from "../shapes.ts"

test("a stone's faces are wound to face out and lit by their own normal; a blade's, a stem's and a head's normal points up until the shader gives it the ground's", () => {
  const material = new MeshBasicMaterial()
  // A point inside the stone: every face of a convex shape faces away from it.
  const inside = new Vector3(0, 0.03, 0)
  for (const kind of KINDS) {
    const { geometry } = coverMesh(kind, new Float32Array(4), material)
    const p = geometry.getAttribute("position"),
      n = geometry.getAttribute("normal"),
      part = geometry.getAttribute("part")
    for (let v = 0; v < p.count; v += 3) {
      const a = new Vector3().fromBufferAttribute(p, v),
        b = new Vector3().fromBufferAttribute(p, v + 1),
        c = new Vector3().fromBufferAttribute(p, v + 2)
      const normal = new Vector3().fromBufferAttribute(n, v)
      if (part.getX(v) !== PARTS.stone) {
        assert.deepEqual(normal.toArray(), [0, 1, 0], `${kind} triangle ${v / 3}`)
        continue
      }
      const centre = a.clone().add(b).add(c).divideScalar(3)
      const wound = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      assert.ok(wound.dot(centre.sub(inside)) > 0, `stone triangle ${v / 3} faces out`)
      assert.ok(normal.distanceTo(wound) < 1e-6, `stone triangle ${v / 3} is lit by its face`)
    }
    geometry.dispose()
  }
})

test("a chunk's cover draws after the x-ray silhouettes, which test the depth the opaque world left, so a tuft never lights one", () => {
  const material = new MeshBasicMaterial()
  for (const kind of KINDS) {
    const mesh = coverMesh(kind, new Float32Array(4), material)
    assert.ok(mesh.renderOrder > DRAW_ORDER.xray, kind)
    mesh.geometry.dispose()
  }
})
