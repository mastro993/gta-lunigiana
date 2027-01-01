/**
 * Which vertex of a triangle its `flat` varyings come from. WebGL takes a triangle's last, Direct3D
 * and Metal its first, so a browser over them works each triangle round in a step of its own (ANGLE,
 * over Direct3D 11, in a geometry shader). A tree's face shows the same from either, so its first
 * will do, and a wood's frame takes a third less of the GPU for it: its vertices hand on the same
 * values, but for the smooth normals of a conifer's tiers and of the trunks, which nothing but the
 * tiers' faint speckle reads (docs/architecture/render-surface.md). The rest keeps WebGL's order: a
 * window's reveal runs from its faces' last vertices (`render/sky/windows`).
 *
 * @module render/provoking
 */
import type { Object3D, WebGLRenderer } from "three"

/** The extension as the browser gives it, only where the first vertex is the cheaper one. */
interface ProvokingVertex {
  readonly FIRST_VERTEX_CONVENTION_WEBGL: number
  readonly LAST_VERTEX_CONVENTION_WEBGL: number
  provokingVertexWEBGL(mode: number): void
}

const NAME = "WEBGL_provoking_vertex"

/** The extension in the renderer's present context, if its browser has it; three keeps it until the context is lost. */
const provokingOf = ({ extensions }: WebGLRenderer): ProvokingVertex | undefined =>
  extensions.has(NAME) ? (extensions.get(NAME) as ProvokingVertex) : undefined

/** Has `mesh` draw its faces with the `flat` varyings of their first vertex, where that is cheaper, and what follows it with their last's. */
export const flatFromFirst = (mesh: Object3D): void => {
  mesh.onBeforeRender = (renderer) => {
    const gl = provokingOf(renderer)
    gl?.provokingVertexWEBGL(gl.FIRST_VERTEX_CONVENTION_WEBGL)
  }
  mesh.onAfterRender = (renderer) => {
    const gl = provokingOf(renderer)
    gl?.provokingVertexWEBGL(gl.LAST_VERTEX_CONVENTION_WEBGL)
  }
}
