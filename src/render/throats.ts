/**
 * The terrain inside the portals' throats (render/portals). A mouth is open, so the road or the
 * track is seen running in under its lining; but the map's ground over a tunnel's first metres can
 * stand lower than its throat's top (why the throat is there), and then the hill's surface runs
 * through the throat. The terrain's fragments inside the throats nearest the camera's focus are not
 * drawn (`inThroat`): from above the throat's roof covers them, and through the mouth the lining,
 * the floor and the dark past its end show instead. A throat is known once its portal is drawn,
 * which reads its length off the ground (render/mouths' `measured`).
 *
 * @module render/throats
 */
import { Vector4 } from "three"

import { THICK, THROAT } from "./mouths/shapes.ts"

/** How many throats the terrain is clipped by at once: the nearest the camera's focus in sight. */
const NEAREST = 16

/**
 * A throat, as the terrain is clipped by it: its portal's face at map point (x, y), the way out of
 * the hill (ux, uy), how far along that way its far end lies (m, below 0: into the hill), how far it
 * reaches either side of the line (m), and its top and its sill at its lowest (render y): under the
 * sill the portal's foot hides the terrain, or the terrain is the ground under a throat the hill
 * falls away from.
 */
export interface Throat {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
  readonly end: number
  readonly half: number
  readonly top: number
  readonly sill: number
}

/** Every throat drawn so far, by its face's place. */
const known = new Map<string, Throat>()

/** Records `throat`, drawn: the terrain is clipped by it while it is among the nearest the focus. */
export const holdThroat = (throat: Throat): void => {
  known.set(`${throat.x},${throat.y}`, throat)
}

/**
 * The throats' uniform cells, held by reference by the terrain's program: two per throat, its face's
 * three-space x and z and its way out (ux, uy), then its end, half width (0 past the last), top and
 * sill.
 */
export const THROAT_UNIFORMS = {
  uThroats: { value: Array.from({ length: 2 * NEAREST }, () => new Vector4()) },
}

/** Where the throats were last picked for, how far the view reached then, and how many were known. */
let picked = { x: Number.NaN, y: Number.NaN, reach: 0, count: 0 }
/** The focus moves this far, m, before the throats are picked again. */
const REPICK = 8
/** How far past its face a throat can run, m, as far as terrain it clips can lie. */
const INTO = THICK + THROAT.longest
/** The ground's depth over its height on the screen: seen from 30° up (render/pipeline's `ELEVATION`), 1 / sin 30°. */
const FORESHORTEN = 2

/**
 * Clips the terrain by the throats in sight of map point (x, y), the view's focus, which shows
 * `reach` screen metres from its centre (render/chunks' `radiiFor`): those whose terrain can lie on
 * the screen (the ground foreshortened on its vertical, FORESHORTEN), the NEAREST of them at most. Picks them again once the focus moves REPICK m, the view's reach changes or a portal is
 * drawn.
 */
export const followThroats = (x: number, y: number, reach: number): void => {
  if (
    (x - picked.x) ** 2 + (y - picked.y) ** 2 < REPICK ** 2 &&
    reach === picked.reach &&
    known.size === picked.count
  )
    return
  picked = { x, y, reach, count: known.size }
  const away = (t: Throat) => (t.x - x) ** 2 + (t.y - y) ** 2,
    sight = (reach * FORESHORTEN + INTO + REPICK) ** 2
  const nearest = [...known.values()]
      .filter((t) => away(t) <= sight)
      .sort((a, b) => away(a) - away(b))
      .slice(0, NEAREST),
    cells = THROAT_UNIFORMS.uThroats.value
  for (let i = 0; i < NEAREST; i++) {
    const t = nearest[i]
    if (t === undefined) cells[2 * i + 1]!.set(0, 0, 0, 0)
    else {
      cells[2 * i]!.set(t.x, -t.y, t.ux, t.uy)
      cells[2 * i + 1]!.set(t.end, t.half, t.top, t.sill)
    }
  }
}

/** GLSL: `inThroat(at)` says whether three-space point `at` lies inside one of the throats in the cells. */
export const THROAT_GLSL = /* glsl */ `
uniform vec4 uThroats[${2 * NEAREST}];
bool inThroat(vec3 at) {
  for (int i = 0; i < ${NEAREST}; i++) {
    vec4 face = uThroats[2 * i];
    vec4 box = uThroats[2 * i + 1];
    if (box.y == 0.0) break;
    // Map x and y off the face: three x is east, three z south.
    vec2 off = vec2(at.x - face.x, face.y - at.z);
    float along = dot(off, face.zw);
    float across = off.y * face.z - off.x * face.w;
    if (along <= 0.0 && along >= box.x && abs(across) <= box.y && at.y <= box.z && at.y >= box.w)
      return true;
  }
  return false;
}
`
