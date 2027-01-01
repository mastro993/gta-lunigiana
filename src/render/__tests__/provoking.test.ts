import assert from "node:assert/strict"
import { test } from "node:test"

import { Mesh, type WebGLRenderer } from "three"

import { flatFromFirst } from "../provoking.ts"

// Regression: set for the whole frame, it drew a window's reveal from the wrong corner, which `windows.ts` reads from a face's last vertex.
test("flatFromFirst: a mesh draws with its faces' first vertex and hands what follows it the last again, and a browser without the extension is left as it is", () => {
  const modes: Array<string> = []
  const provoking = {
    FIRST_VERTEX_CONVENTION_WEBGL: "first",
    LAST_VERTEX_CONVENTION_WEBGL: "last",
    provokingVertexWEBGL: (mode: string) => void modes.push(mode),
  }
  const mesh = new Mesh()
  flatFromFirst(mesh)
  const draw = (held: object | null): void => {
    const extensions = { has: () => held !== null, get: () => held }
    const renderer = { extensions } as unknown as WebGLRenderer
    // The hooks as three calls them round a mesh's draw; these read the renderer alone.
    for (const hook of ["onBeforeRender", "onAfterRender"])
      Reflect.apply(Reflect.get(mesh, hook) as () => void, mesh, [renderer])
  }
  draw(provoking)
  assert.deepEqual(modes, ["first", "last"])
  draw(null)
  assert.deepEqual(modes, ["first", "last"])
})
