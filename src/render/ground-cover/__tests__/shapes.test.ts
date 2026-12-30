import assert from "node:assert/strict"
import { test } from "node:test"

import { Frustum, Matrix4, MeshBasicMaterial, OrthographicCamera, Sphere, Vector3 } from "three"

import { DRAW_ORDER } from "../../order.ts"
import { DISTANCE, FAR, VIEW_HEIGHTS, viewAxes } from "../../pipeline.ts"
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

/** A 128 m chunk's spots, one each 2 m on a slope of a third, in cell order; a spot's code tells it apart. */
const CHUNK_SPOTS = Float32Array.from(
  Array.from({ length: 64 * 64 }, (_, k) => {
    const x = 2 * (k % 64) + 0.7,
      y = 2 * Math.floor(k / 64) + 0.7
    return [1000 + x, 200 + x / 3, -(3000 + y), k]
  }).flat(),
)

/** The frustum of the game's camera over a view of `width` × `height` m round (x, y, z), turned `yaw`. */
const viewOf = (at: Vector3, yaw: number, width: number, height: number): Frustum => {
  const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 1, FAR)
  const { right, up, back } = viewAxes(yaw)
  camera.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, back))
  camera.position.copy(at).addScaledVector(back, DISTANCE)
  camera.updateMatrixWorld()
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}

test("a chunk's cover draws the one run of its spots that holds every shape that reaches the view, at each zoom and heading, and not much more; it casts no shadow", () => {
  const mesh = coverMesh("tuft", CHUNK_SPOTS.slice(), new MeshBasicMaterial()),
    { geometry } = mesh
  /** The codes of the spots three draws: `instanceCount` of them from where the attribute starts. */
  const drawn = () => {
    const spot = geometry.getAttribute("spot")
    return Array.from({ length: geometry.instanceCount }, (_, k) => spot.getW(k))
  }
  const all = CHUNK_SPOTS.length / 4
  assert.equal(new Set(drawn()).size, all, "every spot is in the mesh once")
  assert.ok(!mesh.castShadow, "nothing left out could have cast into the view")
  // One spot's own bounds: the reach of a shape round it (held by the shader's numbers in material.test.ts).
  const one = coverMesh("tuft", new Float32Array(4), mesh.material as MeshBasicMaterial),
    shape = new Sphere(new Vector3(), one.geometry.boundingSphere!.radius)
  one.geometry.dispose()
  // Round spots in the chunk, and in the next one, where the view shows an edge of this: 456 × 272 texels, 57 × 67 m of level ground on foot.
  for (const { spots, most } of [
    {
      spots: [
        [10, 20],
        [64, 64],
        [118, 40],
        [70, 125],
      ],
      most: { 33.75: 0.7, 45: 0.85, 54: 0.95 },
    },
    {
      spots: [
        [-25, 64],
        [64, 153],
      ],
      most: { 33.75: 0.4, 45: 0.65, 54: 0.8 },
    },
  ] as const)
    for (const height of VIEW_HEIGHTS) {
      let submitted = 0,
        partly = 0
      for (let turn = 0; turn < 8; turn++)
        for (const [x, y] of spots) {
          const at = new Vector3(1000 + x, 200 + x / 3, -(3000 + y)),
            view = viewOf(at, (turn * Math.PI) / 4, (height * 16) / 9, height)
          const codes = new Set(mesh.intersectsFrustum(view) ? drawn() : [])
          for (let k = 0; k < all; k++) {
            shape.center.fromArray(CHUNK_SPOTS, 4 * k)
            if (!view.intersectsSphere(shape)) continue
            if (!view.containsPoint(shape.center)) partly++
            assert.ok(
              codes.has(k),
              `spot ${k}, view round (${x}, ${y}), turn ${turn}, ${height} m tall`,
            )
          }
          submitted += codes.size
        }
      assert.ok(partly > 100, `${partly} shapes reach in over the view's edges`)
      const share = submitted / (8 * spots.length * all)
      assert.ok(
        share < most[height],
        `${share} of the spots a view, under ${most[height]}, ${height} m tall`,
      )
    }
  // 25 m off the chunk's south side nothing is drawn, though the view meets the sphere round it all.
  const beside = viewOf(new Vector3(1064, 221, -2975), 0, 8, 5)
  assert.ok(beside.intersectsSphere(geometry.boundingSphere!))
  assert.ok(!mesh.intersectsFrustum(beside), "no block in the view: no draw")
  // Seen whole again, it draws whole again.
  assert.ok(mesh.intersectsFrustum(viewOf(new Vector3(1064, 220, -3064), 0, 400, 400)))
  assert.equal(new Set(drawn()).size, all)
  geometry.dispose()
})
