/**
 * Hill shade: where a hill hides the sun, the ground and what stands on it lose its direct light. The
 * terrain casts nothing into the shadow map, which reaches too short a way and is cast from too high
 * for it, so the shade is worked out apart: a field holds, for each node of the coarse 64 m grid
 * round the view, the render height a point there needs for the sun, where it truly stands, to clear
 * every hill, and a fragment under it gets no direct sunlight (`HILL_PARS`, which every lit material
 * runs, `render/sky/surface`).
 *
 * The field is worked out for two moments of the game clock, `EVERY` s apart, and the shader goes
 * from one to the other as the clock runs, so the shade's edge sweeps where the key light's aim steps.
 * The nodes and the lines they are worked out along stand on the map's own grid, so a node's height is the same
 * whatever the view shows, and the edge lies still as the view moves.
 *
 * @module render/sky/hill-shade
 */
import { Vector2 } from "three"

import { MAP } from "../../sim/map/index.ts"
import { skyDirection } from "../../sim/sky/astro.ts"
import { sunOver } from "../../sim/sky/day.ts"
import { yOf } from "../ground.ts"
import type { Aim } from "./light.ts"
import { dataTexture, floatsOf } from "./textures.ts"
import { glslFloat as num } from "./uniforms.ts"

const { cell, cols, rows, x0, y0, heights } = MAP.coarse

/** The field's side, nodes: 2.5 km either way of its middle, past the ground the view can show (the far plane's end is 2.2 km off on the map). */
export const NODES = 80
/** The field moves with the view's focus by this many nodes at a time. */
const MOVE = 4
/** The moments the field is worked out for lie this far apart, game s (2 s of play at the normal clock, half a degree of the sun's way). */
export const EVERY = 120
/**
 * A point this far under the field still sees the sun, m: the grid stands over the real ground in
 * places, which would speckle a sunlit slope.
 */
const MARGIN = 2

/** The cells the lit programs hold by reference: the field, its first two floats a node the render height the sun is seen from at the two moments; its south-west node on the map, m; how far the clock is from the first moment to the second, 0 to 1; and whether the hills shade at all. */
export const HILL_UNIFORMS = {
  uHills: { value: dataTexture(NODES, NODES) },
  uHillCorner: { value: new Vector2() },
  uHillMix: { value: 0 },
  uHillShade: { value: false },
}

/** `bool inHillShade(vec2 map, float y)`: whether a hill hides the sun from the point at render height `y` over the map point `map`. Ground past the field is sunlit. */
export const HILL_PARS = /* glsl */ `
uniform sampler2D uHills;
uniform vec2 uHillCorner;
uniform float uHillMix;
uniform bool uHillShade;
bool inHillShade(vec2 map, float y) {
  if (!uHillShade) return false;
  vec2 at = (map - uHillCorner) / ${num(cell)};
  ivec2 node = ivec2(floor(at));
  if (any(lessThan(node, ivec2(0))) || any(greaterThanEqual(node, ivec2(${NODES - 1})))) return false;
  vec2 t = at - vec2(node);
  vec2 south = mix(texelFetch(uHills, node, 0).xy, texelFetch(uHills, node + ivec2(1, 0), 0).xy, t.x);
  vec2 north = mix(texelFetch(uHills, node + ivec2(0, 1), 0).xy, texelFetch(uHills, node + ivec2(1, 1), 0).xy, t.x);
  vec2 clears = mix(south, north, t.y);
  return y < mix(clears.x, clears.y, uHillMix);
}
`

/** The coarse grid's lowest and highest nodes, dm: past the grid the ground is taken as low as the lowest. */
let lowest = Infinity,
  highest = -Infinity
for (const h of heights) {
  if (h < lowest) lowest = h
  if (h > highest) highest = h
}

/**
 * The render height a point needs at each node of the field whose south-west node is the coarse
 * grid's (i0, j0) for `sun` (taken on the horizon once under it) to clear every hill, row by row from
 * the south. It follows the grid's rows of nodes toward the sun, one line of points a node apart
 * across them: going back along a line from its far end, the height the sun asks for falls by the
 * sun's slope each row, and a hill that stands higher sets it anew. A row's own ground shades only the
 * rows behind it: the 64 m grid cannot tell it from the slope the point stands on.
 */
export const clearOfHills = (i0: number, j0: number, sun: Aim): Float32Array => {
  const toward = skyDirection(sun.azimuth, 0),
    // The rows run across the way the sun is nearest to: columns of nodes for a sun nearer east or west.
    east = Math.abs(toward.x) >= Math.abs(toward.y),
    [along, across] = east ? [toward.x, toward.y] : [toward.y, toward.x],
    way = Math.sign(along),
    /** A line's shift across for each row north or east, nodes. */
    lean = across / along
  const [a0, b0, length, width] = east ? [i0, j0, cols, rows] : [j0, i0, rows, cols],
    [stepA, stepB] = east ? [1, cols] : [cols, 1]
  // The sun's fall from one row to the next, dm.
  const up = skyDirection(0, Math.max(0, sun.elevation)),
    fall = (10 * (cell / Math.abs(along)) * up.z) / up.y
  // From the last row that can matter: the grid's, or the one from which even the highest ground asks for less than the lowest.
  const near = way > 0 ? a0 : a0 + NODES - 1,
    edge = way > 0 ? length - 1 - near : near,
    far = Math.max(NODES, Math.min(edge, NODES + Math.ceil((highest - lowest) / fall)))
  // Line k passes the grid's row 0 at node k: the same lines whatever part of the grid the field covers.
  const ends = [lean * a0, lean * (a0 + NODES - 1)],
    k0 = Math.floor(b0 - Math.max(...ends)),
    lines = Math.floor(b0 + NODES - 1 - Math.min(...ends)) + 2 - k0
  const found = new Float32Array(lines * NODES)
  for (let line = 0; line < lines; line++) {
    let clears = lowest
    for (let n = far; n >= 0; n--) {
      const a = near + way * n
      clears -= fall
      if (n < NODES) found[line * NODES + a - a0] = clears
      const b = k0 + line + lean * a,
        node = Math.floor(b)
      let ground = lowest
      if (a >= 0 && a < length && node >= 0 && node < width - 1) {
        const k = a * stepA + node * stepB
        ground = heights[k]! + (heights[k + stepB]! - heights[k]!) * (b - node)
      }
      clears = Math.max(ground, clears)
    }
  }
  const field = new Float32Array(NODES * NODES)
  for (let a = 0; a < NODES; a++)
    for (let b = 0; b < NODES; b++) {
      const at = b0 + b - lean * (a0 + a) - k0,
        line = Math.floor(at),
        before = found[line * NODES + a]!,
        height = before + (found[(line + 1) * NODES + a]! - before) * (at - line)
      field[east ? b * NODES + a : a * NODES + b] = yOf(height / 10) - MARGIN
    }
  return field
}

/** The field round the view: one a page, as the uniforms are. */
export class HillShade {
  private i0 = Number.NaN
  private j0 = Number.NaN
  /** The moment before the clock, in `EVERY`s. */
  private moment = Number.NaN

  /** Follows the view's focus, map (x, y), and the game clock, s: works the field out again where the focus has left its middle or the clock has passed a moment. */
  follow(x: number, y: number, seconds: number): void {
    const middle = (at: number) => MOVE * Math.round(at / cell / MOVE) - NODES / 2,
      i0 = middle(x - x0),
      j0 = middle(y - y0),
      moment = Math.floor(seconds / EVERY)
    HILL_UNIFORMS.uHillMix.value = seconds / EVERY - moment
    const stays = i0 === this.i0 && j0 === this.j0
    if (stays && moment === this.moment) return
    const texture = HILL_UNIFORMS.uHills.value,
      texels = floatsOf(texture),
      runsOn = stays && moment === this.moment + 1,
      before = runsOn ? undefined : clearOfHills(i0, j0, sunOver(moment * EVERY)),
      after = clearOfHills(i0, j0, sunOver((moment + 1) * EVERY))
    for (let k = 0; k < NODES * NODES; k++) {
      texels[4 * k] = before === undefined ? texels[4 * k + 1]! : before[k]!
      texels[4 * k + 1] = after[k]!
    }
    texture.needsUpdate = true
    HILL_UNIFORMS.uHillCorner.value.set(x0 + cell * i0, y0 + cell * j0)
    ;[this.i0, this.j0, this.moment] = [i0, j0, moment]
  }
}
