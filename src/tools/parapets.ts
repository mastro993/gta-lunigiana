// The parapets along both sides of every drivable bridge's deck, a rail bridge's too: walls for the cars, each at its
// deck's level, so a car meets one only on the deck (issue #91). A parapet opens only where the
// carriageway of a road on the deck's own level, as drawn, lies across it: a junction on the deck, a
// road or tunnel that turns as it carries on from it, the inside of the deck's own bends. A road that
// carries straight on leaves it whole to the deck's end, however wide (issue #488): before, a road
// opened it in a half circle past its own end too, and a car drove off through the last metres of the
// railing. A road passing under the deck, or over it, leaves it closed: before, any road's carriageway opened it, and
// a car on the SR445's viaduct west of Gragnola drove off it over the road under it. The parapets run
// on along a mouth link (mouth-links.ts) to its tunnel's mouth: before, nothing walled the 2.2 m at
// grade between Via Borgo Lucido's bridge at Gragnola and its passage, and a car drove off it into
// the river. Beside a station's platform, or a track on the
// ground next to it, a rail bridge has none, as they go on from it.
import { carriagewayCorners, FARTHEST, onCarriageway } from "../sim/map/carriageway.ts"
import type { Barrier } from "../sim/map/index.ts"
import { isDrivable, ONE_LEVEL } from "../sim/map/kinds.ts"
import type { RoadF } from "./features.ts"
import { grownBox, lineBox, nearBoxes, r1, type V } from "./geometry.ts"
import { type MouthLink, mouthLinks } from "./mouth-links.ts"
import { segIndex } from "./spatial-index.ts"
import { LEVEL_STEP, opened, pushLevelled } from "./wall-pieces.ts"

/** A bridge's parapets stand this far beyond half its carriageway, m: where `lines.ts` draws them. */
export const PARAPET = 0.25
/**
 * The parapets' walls, flat (ax, ay, bx, by) pieces of at most 16 m along which the deck's top rises
 * LEVEL_STEP at most, and each one's level: its deck's top at its middle, m a.s.l.; and how many
 * bridges' parapets close over a road on another level (the build's report).
 */
interface Parapets {
  readonly walls: Array<number>
  readonly levels: Array<number>
  readonly over: number
}

/**
 * The parapets of every drivable bridge of `roads`, `level` (`roadLevel` in
 * src/sim/map/ground-model.ts, on their shipped lines) a road's surface by its index: one piece per
 * deck segment and side, w/2 + PARAPET off its centreline, opened wherever a road's
 * carriageway, as drawn (`carriagewayCorners`), lies on it with its surface there within ONE_LEVEL + LEVEL_STEP of the deck's top (a
 * closed piece, its level up to LEVEL_STEP off that top, stays ONE_LEVEL off it) or what else a body goes on onto from it does (`beside`, by the bridge's index: a platform, a rail deck's next track), the deck itself
 * included (the inside of its bends, where the piece along one segment runs on across the next one's
 * carriageway: a 2.4 m segment off a junction on the SR445's bridge by Montefiore put it 3.6 m from
 * the centreline, inside the 7.6 m deck). Each wall takes its deck's top at its middle, to 0.1 m, in
 * pieces along which that top rises or falls LEVEL_STEP at most. A mouth link's parapets are `linked`.
 */
export const parapets = (
  roads: ReadonlyArray<RoadF>,
  level: (road: number, x: number, y: number) => number,
  beside: (road: number, x: number, y: number) => number | undefined = () => undefined,
): Parapets => {
  // The roads' segments whose carriageways can reach a parapet: it stands r1-rounded PARAPET past
  // its bridge's carriageway, its openings asked every OPEN_STEP m along it, rounded to 0.1 m too.
  const links = mouthLinks(roads),
    linked = new Set(links.map(({ link }) => link))
  const ways = segIndex<{
      readonly road: number
      readonly corners: ReturnType<typeof carriagewayCorners>
    }>(),
    reaches = nearBoxes(
      roads.flatMap((r, i) =>
        (r.bridge === true && isDrivable(r.cls)) || linked.has(i)
          ? [grownBox(lineBox(r.pts), r.w / 2 + PARAPET + 1)]
          : [],
      ),
    )
  roads.forEach((r, i) => {
    const half = r.w / 2,
      far = FARTHEST * half
    let pts: ReadonlyArray<number> | undefined
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const a = r.pts[k]!,
        b = r.pts[k + 1]!
      if (
        reaches(
          Math.min(a.x, b.x) - far,
          Math.min(a.y, b.y) - far,
          Math.max(a.x, b.x) + far,
          Math.max(a.y, b.y) + far,
        )
      )
        ways.add(a.x, a.y, b.x, b.y, far, {
          road: i,
          corners: carriagewayCorners((pts ??= r.pts.flatMap(({ x, y }) => [x, y])), k, half),
        })
    }
  })
  /** Calls `visit` with each road whose carriageway, as drawn, (x, y) lies on. */
  const reaching = (x: number, y: number, visit: (road: number) => void) =>
    ways.within(x, y, ({ data: { road, corners } }) => {
      if (onCarriageway(corners, x, y)) visit(road)
    })
  const walls: Array<number> = [],
    levels: Array<number> = []
  let over = 0
  // Each linked deck's parapets as opened, by segment and side (-1, 1), for its link's joins.
  const linkedDecks = new Set(links.map(({ deck }) => deck)),
    deckParapets = new Map<number, Array<Array<Array<Barrier>>>>()
  roads.forEach((r, i) => {
    if (r.bridge !== true || !isDrivable(r.cls)) return
    let closesOver = false
    // A piece stands PARAPET past its own segment's carriageway, so only another segment covers it.
    const open = (x: number, y: number) => {
      const onLevel = (z: number) => Math.abs(z - level(i, x, y)) < ONE_LEVEL + LEVEL_STEP,
        flush = beside(i, x, y)
      let reached = flush !== undefined,
        open = flush !== undefined && onLevel(flush)
      reaching(x, y, (road) => {
        reached = true
        open ||= onLevel(level(road, x, y))
      })
      closesOver ||= reached && !open
      return open
    }
    const bySegment = r.pts.slice(1).map((b, k) => {
      const a = r.pts[k]!,
        len = Math.hypot(b.x - a.x, b.y - a.y) || 1,
        nx = -(b.y - a.y) / len,
        ny = (b.x - a.x) / len
      return [-1, 1].map((side) => {
        const o = side * (r.w / 2 + PARAPET)
        return opened(
          [
            {
              kind: "wall" as const,
              pts: [r1(a.x + nx * o), r1(a.y + ny * o), r1(b.x + nx * o), r1(b.y + ny * o)],
            },
          ],
          open,
        )
      })
    })
    if (linkedDecks.has(i)) deckParapets.set(i, bySegment)
    if (closesOver) over++
    pushLevelled(walls, levels, bySegment.flat(2), (x, y) => level(i, x, y))
  })
  for (const link of links) {
    const pieces = opened(linkLines(roads, link, deckParapets.get(link.deck)!), (x, y) => {
      let open = false
      reaching(x, y, (road) => {
        if (road === link.link || road === link.deck || road === link.tunnel) return
        open ||= Math.abs(level(road, x, y) - level(link.link, x, y)) < ONE_LEVEL + LEVEL_STEP
      })
      return open
    })
    pushLevelled(walls, levels, pieces, (x, y) => level(link.link, x, y))
  }
  return { walls, levels, over }
}

/** `pts` with no point repeating the one before it. */
const distinct = (pts: ReadonlyArray<V>): Array<V> =>
  pts.filter((p, k) => k === 0 || p.x !== pts[k - 1]!.x || p.y !== pts[k - 1]!.y)

/**
 * The parapet lines along both sides of mouth link `link`, w/2 + PARAPET off its centreline, from its
 * deck's end to its tunnel's mouth, each one joined to its deck's parapet on its side where that
 * parapet stops (`parapets`, its deck's by segment and side as opened): at the deck's end, or as far
 * back as a link turned off the deck's line opens it on the inside of the turn, on the deck's last
 * segment or one before it. They are walled whatever the link, its deck or its tunnel reaches, as the
 * three are one way through; the link's 2.2 m at Gragnola stands between its deck's end and the
 * house's walls, 0.6 m past the mouth.
 */
const linkLines = (
  roads: ReadonlyArray<RoadF>,
  { link, deck, fromStart }: MouthLink,
  parapets: ReadonlyArray<ReadonlyArray<ReadonlyArray<Barrier>>>,
): Array<{ readonly kind: "wall"; readonly pts: Array<number> }> => {
  const r = roads[link]!,
    d = distinct(roads[deck]!.pts),
    pts = distinct(fromStart ? r.pts : [...r.pts].reverse()),
    end = pts[0]!,
    atStart = d[0]!.x === end.x && d[0]!.y === end.y,
    before = atStart ? d[1]! : d.at(-2)!
  const deckLen = Math.hypot(end.x - before.x, end.y - before.y),
    ux = (end.x - before.x) / deckLen,
    uy = (end.y - before.y) / deckLen,
    reach = r.w / 2 + PARAPET,
    deckReach = roads[deck]!.w / 2 + PARAPET
  /** Where the deck's parapet on the link's `side` stops, the nearest its end: its corner there if none stands. */
  const stops = (side: number): readonly [number, number] => {
    // The deck's sides run the other way round from its start.
    const own = (atStart ? -side : side) < 0 ? 0 : 1
    for (let j = 0; j < parapets.length; j++) {
      const runs = parapets[atStart ? j : parapets.length - 1 - j]![own]!
      if (runs.length === 0) continue
      const run = (atStart ? runs[0]! : runs.at(-1)!).pts
      return atStart ? [run[0]!, run[1]!] : [run.at(-2)!, run.at(-1)!]
    }
    return [r1(end.x - uy * side * deckReach), r1(end.y + ux * side * deckReach)]
  }
  return [-1, 1].flatMap((side) => {
    const lines: Array<{ readonly kind: "wall"; readonly pts: Array<number> }> = []
    pts.slice(1).forEach((b, k) => {
      const a = pts[k]!,
        len = Math.hypot(b.x - a.x, b.y - a.y),
        nx = (-(b.y - a.y) / len) * side * reach,
        ny = ((b.x - a.x) / len) * side * reach
      if (k === 0) lines.push({ kind: "wall", pts: [...stops(side), r1(a.x + nx), r1(a.y + ny)] })
      lines.push({
        kind: "wall",
        pts: [r1(a.x + nx), r1(a.y + ny), r1(b.x + nx), r1(b.y + ny)],
      })
    })
    return lines
  })
}
