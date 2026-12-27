// The check roofs.test.ts (hand-made shapes) and roofs.map-test.ts (every building of the map) share: a
// drawn roof covers its footprint and no wall stands over it, between the corners as at them.
import { pointInRing } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { Triangles } from "../../geometry.ts"
import { drawRoof } from "../roof-mesh.ts"
import { type Roof, wallTop } from "../roofs.ts"
import { facesOf, over } from "./shapes.ts"

/** Every so many metres along a wall a point is checked. */
const STEP = 0.6
/** How far in from its wall, m. */
const IN = 0.02
/** How far a wall may pass over its roof or stop short of it, m: a wall under a hip's slope stops at the eaves, out of the camera's sight. */
const GAP = 0.06

/** What is wrong with `roof` over `b`, its eaves at render y `eave`: each fault with the point it shows at. */
export const faultsOf = (b: Building, roof: Roof, eave: number): Array<string> => {
  const tris = new Triangles()
  drawRoof(tris, b, roof, eave, 0x0000ff, 0x00ff00)
  const faces = facesOf(tris),
    faults: Array<string> = [],
    fault = (what: string, x: number, y: number) =>
      faults.push(`${what} at ${x.toFixed(2)}, ${y.toFixed(2)}`)
  if (tris.position.some((v) => !Number.isFinite(v))) faults.push("a corner is no number")
  const ring = b.outer,
    n = ring.length
  for (let k = 0; k < n; k += 2) {
    const [ax, ay, bx, by] = [ring[k]!, ring[k + 1]!, ring[(k + 2) % n]!, ring[(k + 3) % n]!],
      len = Math.hypot(bx - ax, by - ay)
    if (len < 0.2) continue
    const [ox, oy] = [(by - ay) / len, -(bx - ax) / len],
      tops = wallTop(roof, ax, ay, bx, by, b.shared?.includes(k / 2) === true)
    for (let s = 0.1; s < len - 0.05; s += STEP) {
      const t = s / len,
        x = ax + (bx - ax) * t - ox * IN,
        y = ay + (by - ay) * t - oy * IN
      if (!pointInRing(x, y, ring) || (b.holes ?? []).some((hole) => pointInRing(x, y, hole)))
        continue
      const top = over(faces, x, y)
      if (top === undefined) {
        fault("a hole", x, y)
        continue
      }
      if (roof.form === "flat" || roof.form === "pyramid") continue
      const m = Math.max(
          1,
          tops.findIndex(([at]) => at >= t),
        ),
        [t0, r0] = tops[m - 1]!,
        [t1, r1] = tops[m]!,
        wall = eave + r0 + ((r1 - r0) * (t - t0)) / (t1 - t0)
      if (wall > top + GAP) fault(`the wall ${(wall - top).toFixed(2)} m over the roof`, x, y)
    }
  }
  return faults
}
