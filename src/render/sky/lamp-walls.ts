/**
 * The houses' shadows in the street lamps' light: lamps and houses never move, so each lamp's table
 * holds, for each of `WAYS` directions round it, the walls that end its light that way, worked out
 * once from the footprints near it; a fragment looks its own direction up (`PAST_WALLS`). An entry is
 * the wall's line, not a distance: a street front seen aslant from its own lamp would otherwise shade
 * itself in blocks, one a direction.
 *
 * A direction keeps two walls: the nearest front of a house taller than the lantern, which hides what
 * lies behind it, and the back of a lower one, whose shadow ends where the light passes over its eaves.
 *
 * @module render/sky/lamp-walls
 */
import { Ops } from "@typeonce/ritmo-math"

import type { Building } from "../../sim/map/index.ts"
import { buildingsInMemory } from "../../sim/map/vectors.ts"
import { eaveOf } from "../buildings/facades.ts"
import { terrainResident, yOf } from "../ground.ts"
import { MOST_LAMPS } from "./lamp-light.ts"
import { dataTexture } from "./textures.ts"
import { glslFloat as num } from "./uniforms.ts"

/** The directions a lamp's table holds: 0.44 m apart where its light ends. */
export const WAYS = 256
/** A direction's walls: the taller houses' nearest, then the lower ones'. */
const WALLS = 2
/** The floats of a lamp's table. */
export const TABLE = 4 * WALLS * WAYS
/** How far past a wall's line its shade begins, m, about a texel: at 0.3 a lit strip shows round a corner the light does not turn. */
const MARGIN = 0.1

/**
 * The lamps' tables, a row a lamp as `uLampList` has them: a texel a wall, its outward normal (map
 * frame) over its distance from the light, so that its dot product with a fragment's offset is 1 at
 * the wall and more past it; its eaves over the light, m; and `MARGIN` as a share of that distance.
 * No wall is all zeros.
 */
export const WALL_UNIFORMS = { uLampWalls: { value: dataTexture(WALLS * WAYS, MOST_LAMPS) } }

/** `bool pastWalls(int lamp, vec3 from)`: whether a house stands between the light in row `lamp` and the fragment `from` it (three space). */
export const PAST_WALLS = /* glsl */ `
uniform sampler2D uLampWalls;
bool pastWalls(int lamp, vec3 from) {
  vec2 out2 = vec2(from.x, -from.z);
  int way = clamp(int(fract(atan(out2.y, out2.x) / ${num(2 * Math.PI)}) * ${num(WAYS)}), 0, ${WAYS - 1});
  for (int k = 0; k < ${WALLS}; k++) {
    vec4 wall = texelFetch(uLampWalls, ivec2(${WALLS} * way + k, lamp), 0);
    float past = dot(wall.xy, out2);
    if (past > 1.0 + wall.w && from.y < wall.z * past) return true;
  }
  return false;
}
`

/** Render y of `b`'s eaves, and whether it is final: with the ground under part of it not in memory, its wall height alone. */
const eavesOf = (b: Building): readonly [eave: number, final: boolean] => {
  for (let k = 0; k < b.outer.length; k += 2)
    if (!terrainResident(b.outer[k]!, b.outer[k + 1]!)) return [yOf(b.z0) + b.h, false]
  return [eaveOf(b), true]
}

/** Whole turns of `angle` put it in [0, 1). */
const turn = (angle: number): number => {
  const t = angle / (2 * Math.PI)
  return t - Math.floor(t)
}

/**
 * Writes into `table` the walls within `range` m round a light at map (x, y), render y `h`; returns
 * whether every eave read is final (`eavesOf`): if not, the table holds for these tiles in memory only.
 */
export const wallsRound = (
  x: number,
  y: number,
  h: number,
  range: number,
  table: Float32Array,
): boolean => {
  let final = true
  table.fill(0)
  buildingsInMemory(x - range, y - range, x + range, y + range, (_i, b) => {
    const [eave, known] = eavesOf(b),
      drop = eave - h,
      ring = b.outer,
      tall = drop > 0
    final &&= known
    for (let k = 0; k < ring.length; k += 2) {
      const ax = ring[k]! - x,
        ay = ring[k + 1]! - y,
        bx = ring[(k + 2) % ring.length]! - x,
        by = ring[(k + 3) % ring.length]! - y,
        len = Math.hypot(bx - ax, by - ay)
      if (len === 0) continue
      // Outer rings run counter-clockwise, so the outside is to the right of travel: a front faces the light, a back away.
      const nx = (by - ay) / len,
        ny = (ax - bx) / len,
        off = nx * ax + ny * ay
      if (Math.abs(off) < 0.01 || off < 0 !== tall) continue
      // The directions whose middles the edge spans, the short way round.
      const cross = ax * by - ay * bx,
        [sx, sy, ex, ey] = cross > 0 ? [ax, ay, bx, by] : [bx, by, ax, ay],
        from = turn(Ops.atan2(sy, sx)) * WAYS,
        span = turn(Ops.atan2(ey, ex) - Ops.atan2(sy, sx)) * WAYS,
        first = Math.ceil(from - 0.5)
      for (let way = first; way + 0.5 < from + span; way++) {
        const angle = ((way + 0.5) * 2 * Math.PI) / WAYS,
          near = (nx * Ops.cos(angle) + ny * Ops.sin(angle)) / off
        // `near`: 1 over the distance to the wall this way.
        if (near * range < 1) continue
        const at = 4 * (WALLS * (way % WAYS) + (tall ? 0 : 1)),
          held = Math.hypot(table[at]!, table[at + 1]!)
        if (held > 0) {
          const other = table[at]! * Ops.cos(angle) + table[at + 1]! * Ops.sin(angle)
          // Of two tall fronts the nearer; of two low backs the one the light passes over highest.
          if (tall ? other >= near : table[at + 2]! * other >= drop * near) continue
        }
        table[at] = nx / off
        table[at + 1] = ny / off
        table[at + 2] = drop
        table[at + 3] = MARGIN / Math.abs(off)
      }
    }
  })
  return final
}
