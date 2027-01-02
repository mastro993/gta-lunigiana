// The check parapets.test.ts runs on made-up roads and parapets.map-test.ts on every built map:
// along every drivable bridge's parapets and every mouth link's, a car on the deck or the link meets
// a wall wherever no road on its level reaches the parapet, and a car on any road meets no parapet
// in its carriageway.
import { depthIn } from "../../sim/map/__tests__/carriageway-depth.ts"
import { isDrivable, ONE_LEVEL } from "../../sim/map/kinds.ts"
import { mouthLinks } from "../mouth-links.ts"
import { segIndex } from "../spatial-index.ts"

/** A road as shipped: its class, width, whether it is a bridge or in a tunnel, and its line. */
export interface ShippedRoad {
  readonly id: number
  readonly cls: string
  readonly w: number
  readonly bridge?: boolean
  readonly tunnel?: boolean
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
}

/** The drive walls as shipped: flat (ax, ay, bx, by) and each one's level, NaN for none. */
interface DriveWalls {
  readonly walls: ArrayLike<number>
  readonly levels: ArrayLike<number>
}

/** Where a bridge's parapets stand past half its carriageway, m (`lines.ts` draws them there). */
const PARAPET = 0.25
/** How far apart the check reads the parapet line, m: the build's own step (`OPEN_STEP` in wall-pieces.ts). */
const STEP = 0.25
/** A wall this near a point of the parapet line stands on it, m: the walls lie on 0.1 m, and a deck's line on 0.1 m tilts a short segment's parapet a little. */
const ON = 0.3
/** A carriageway, as drawn (`depthIn`), reaches a point within this margin of it, m: the build opens a parapet at its samples, this far apart and rounded. */
const MARGIN = 0.5
/** And a surface is on a deck's level within this margin of ONE_LEVEL, m: the profiles are stored to 0.1 m. */
const LEVEL_MARGIN = 0.15

/**
 * Where a parapet of `roads`' drivable bridges or mouth links fails, read every STEP m along each
 * deck's or link's segment's two parapet lines (w/2 + PARAPET off its centreline), `level` a road's
 * surface by its index (the ground model's `roadLevel`):
 * - an opening, where a car on the deck meets no wall (none, or only one with a level ONE_LEVEL or
 *   more off the deck's top), that no road on the deck's own level reaches (issue #91), the link's
 *   deck and tunnel left out for a link, which runs on into them;
 * - a parapet (a wall with a level) that a car on a drivable road well inside it there meets, its
 *   level within ONE_LEVEL of that road's surface where the wall stands (its point nearest): a
 *   junction on the deck closed, or a road under it walled off (a path is for people on foot, whom
 *   no drive wall stops), but a deck's mouth link and its tunnel, whose join to the deck's parapet
 *   is walled whatever they reach;
 * - a wall with no level, which stops any car, over a drivable road passing under or over the deck.
 * `beside` is what else a bridge's deck goes on onto, by its index (`parapets`): it may open a parapet on its level too.
 * One line per bridge, at its first failure; empty when every parapet holds where it should and only
 * there.
 */
export const parapetFaults = (
  roads: ReadonlyArray<ShippedRoad>,
  { walls: drive, levels }: DriveWalls,
  level: (road: number, x: number, y: number) => number,
  beside: (road: number, x: number, y: number) => number | undefined = () => undefined,
): Array<string> => {
  const ways = segIndex<{
    readonly road: ShippedRoad
    readonly index: number
    readonly k: number
  }>()
  for (const [index, road] of roads.entries())
    for (let k = 0; k + 1 < road.z.length; k++)
      ways.add(
        road.pts[2 * k]!,
        road.pts[2 * k + 1]!,
        road.pts[2 * k + 2]!,
        road.pts[2 * k + 3]!,
        (road.w / 2) * Math.sqrt(5) + MARGIN,
        { road, index, k },
      )
  const near = segIndex<number>()
  for (let w = 0; 4 * w + 3 < drive.length; w++)
    near.add(drive[4 * w]!, drive[4 * w + 1]!, drive[4 * w + 2]!, drive[4 * w + 3]!, ON, levels[w]!)
  // Each mouth link's road, by index, and the roads it runs on into, which open none of its parapets;
  // and each linked deck's links and their tunnels, which walk into none of its walls.
  const found = mouthLinks(
      roads.map((r) => ({
        ...r,
        pts: r.z.map((_, k) => ({ x: r.pts[2 * k]!, y: r.pts[2 * k + 1]! })),
      })),
    ),
    links = new Map(found.map(({ link, deck, tunnel }) => [link, new Set([deck, tunnel])])),
    joins = new Map<number, Set<number>>()
  for (const { link, deck, tunnel } of found)
    joins.set(deck, new Set([...(joins.get(deck) ?? []), link, tunnel]))
  return roads.flatMap((r, i) => {
    const into = links.get(i),
      joined = joins.get(i)
    if ((r.bridge !== true || !isDrivable(r.cls)) && into === undefined) return []
    const kind = into === undefined ? `${r.cls} bridge` : `${r.cls} mouth link`
    for (let k = 0; k + 1 < r.z.length; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        bx = r.pts[2 * k + 2]!,
        by = r.pts[2 * k + 3]!,
        len = Math.hypot(bx - ax, by - ay)
      if (len === 0) continue
      const n = Math.ceil(len / STEP)
      for (const side of [-1, 1])
        for (let s = 0; s <= n; s++) {
          const o = side * (r.w / 2 + PARAPET),
            x = ax + ((bx - ax) * s) / n - ((by - ay) / len) * o,
            y = ay + ((by - ay) * s) / n + ((bx - ax) / len) * o,
            top = level(i, x, y)
          // The roads whose carriageway reaches the point (but the segment it stands by): whether one
          // is on the deck's level, and those that reach well inside it, with their surface there.
          // What goes on beside the deck opens it a little short of where it reaches, as a road does: read MARGIN farther out too,
          // but never along the deck, where the bed that carries on from its end would excuse a gap before it.
          const out = (side * MARGIN) / len,
            flush = beside(i, x, y) ?? beside(i, x - (by - ay) * out, y + (bx - ax) * out)
          let reached = flush !== undefined && Math.abs(flush - top) < ONE_LEVEL + LEVEL_MARGIN
          const inside: Array<{ readonly id: number; readonly index: number }> = []
          ways.within(x, y, ({ data: { road, index, k: j } }) => {
            if ((road === r && (j === k || into !== undefined)) || into?.has(index) === true) return
            const depth = depthIn(road, j, x, y)
            if (depth <= -MARGIN) return
            const z = level(index, x, y)
            if (Math.abs(z - top) < ONE_LEVEL + LEVEL_MARGIN) reached = true
            if (depth > MARGIN && isDrivable(road.cls) && joined?.has(index) !== true)
              inside.push({ id: road.id, index })
          })
          let closed = false,
            stops: string | undefined
          near.within(x, y, ({ data: wall, ax, ay, bx, by }, _, t) => {
            const none = Number.isNaN(wall)
            if (none || Math.abs(wall - top) < ONE_LEVEL) closed = true
            // Where the wall stands: the build ends a parapet at the first of its 0.25 m samples off
            // a road's level, and a surface climbing with the terrain across a carriageway (0.4 m a
            // metre by Cesena's trunk bridge 24557433) is on it ON m nearer the opening.
            for (const { id, index } of inside) {
              const z = level(index, ax + (bx - ax) * t, ay + (by - ay) * t)
              if (
                none
                  ? Math.abs(z - top) >= ONE_LEVEL + LEVEL_MARGIN
                  : Math.abs(wall - z) < ONE_LEVEL - LEVEL_MARGIN
              )
                stops ??= `${none ? "a wall with no level" : `its parapet at ${wall.toFixed(1)} m`} stops a car on road ${id} at ${z.toFixed(2)} m`
            }
          })
          const at = `at (${x.toFixed(1)}, ${y.toFixed(1)}), its deck's top ${top.toFixed(2)} m`
          if (stops !== undefined) return [`${kind} ${r.id}: ${stops}, ${at}`]
          if (!closed && !reached)
            return [`${kind} ${r.id}: open where no road on its level reaches it, ${at}`]
        }
    }
    return []
  })
}
