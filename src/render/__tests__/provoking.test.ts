import assert from "node:assert/strict"
import { test } from "node:test"

import { MeshBasicMaterial, type WebGLRenderer } from "three"

import { treeMeshes } from "../trees.ts"

// Regression: set for the whole frame, it drew a window's reveal from the wrong corner, which `windows.ts` reads from a face's last vertex.
test("treeMeshes: each tree mesh, a snag's too, draws with its faces' first vertex and hands what follows it the last again, and a browser without the extension is left as it is", () => {
  const site = { kind: "chestnut", wood: true, phase: 0, north: 0, lean: [0, 0], flat: 0 } as const
  const trees = [0, 0, 1, 0, 5, 0, 1, 3]
  const meshes = treeMeshes(trees, new MeshBasicMaterial(), () => 0, [
    { ...site, snag: false },
    { ...site, snag: true },
  ])
  assert.equal(meshes.length, 2)
  const modes: Array<string> = []
  const provoking = {
    FIRST_VERTEX_CONVENTION_WEBGL: "first",
    LAST_VERTEX_CONVENTION_WEBGL: "last",
    provokingVertexWEBGL: (mode: string) => void modes.push(mode),
  }
  const draw = (held: object | null): void => {
    const extensions = { has: () => held !== null, get: () => held }
    const renderer = { extensions } as unknown as WebGLRenderer
    // The hooks as three calls them round a mesh's draw; these read the renderer alone.
    for (const mesh of meshes)
      for (const hook of ["onBeforeRender", "onAfterRender"])
        Reflect.apply(Reflect.get(mesh, hook) as () => void, mesh, [renderer])
  }
  draw(provoking)
  assert.deepEqual(modes, ["first", "last", "first", "last"])
  draw(null)
  assert.equal(modes.length, 4)
})
