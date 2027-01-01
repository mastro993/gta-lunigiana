/**
 * Where the full map's place names go (`mapLabels` in `worldmap.ts`): each label's name on one of
 * the sides round its dot, clear of the names and dots placed before it, or the label left out with
 * its dot.
 *
 * @module hud/labels
 */
import type { Box } from "./map-view.ts"

const apart = (a: Box, b: Box): boolean =>
  a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0

/** The height of the rows `filed` files boxes by, px: about a name's, so a name lies in two or three. */
const ROW = 16
const rowOf = (y: number): number => Math.floor(y / ROW)

/**
 * `items` filed by the rows their boxes cross. Given a box, it answers with those whose boxes
 * overlap it, each once, having tested only the ones level with it.
 */
const filed = <T extends { readonly box: Box }>(
  items: ReadonlyArray<T>,
): ((box: Box) => Array<T>) => {
  const rows = new Map<number, Array<T>>()
  for (const item of items)
    for (let r = rowOf(item.box.y0); r <= rowOf(item.box.y1); r++) {
      const row = rows.get(r)
      if (row === undefined) rows.set(r, [item])
      else row.push(item)
    }
  return (box) => {
    const found: Array<T> = [],
      first = rowOf(box.y0)
    for (let r = first; r <= rowOf(box.y1); r++)
      for (const item of rows.get(r) ?? [])
        // A pair that shares several rows counts in the first of them.
        if (!apart(box, item.box) && r === Math.max(first, rowOf(item.box.y0))) found.push(item)
    return found
  }
}

/**
 * A place's label to place: its rank (the order labels are placed in; -1 for the player's place,
 * `mapLabels`), whether it is a major (the player's place, a city, town or village: named together,
 * `placeLabels`) and whether it is a first among them (the player's place, city or town: named before
 * the villages when not all fit), its dot's box and the boxes its name may take, best first, and the
 * one of them that may stand on its own dot (`onDot`: a name centred on its place, as a game's map
 * names it), if any.
 */
export interface Label {
  readonly rank: number
  readonly major: boolean
  readonly first: boolean
  readonly dot: Box
  readonly sides: ReadonlyArray<Box>
  readonly onDot?: number
}

/**
 * How much room a name in a box takes from `labels`: each of their sides it overlaps, and all of a
 * label's sides when it covers that label's dot, which leaves the label out.
 */
const roomTaken = (labels: ReadonlyArray<Label>): ((box: Box) => number) => {
  const dots = filed(labels.map(({ dot, sides }) => ({ box: dot, sides: sides.length }))),
    sides = filed(labels.flatMap(({ dot, sides }) => sides.map((box) => ({ box, dot }))))
  return (box) =>
    dots(box).reduce((sum, dot) => sum + dot.sides, 0) +
    sides(box).filter((side) => apart(side.dot, box)).length
}

/**
 * Names the labels of `group` in what `taken` leaves and adds each name placed and its dot to
 * `taken`. The label with the fewest free sides goes next (the earlier on a tie), so a name with
 * room to spare does not take another's last side, and it takes the free side that takes the least
 * room from the labels of `spare` (`roomTaken`), the earlier on a tie: with none to spare, its first
 * free side. A side is free when it overlaps nothing taken, its own dot (but its `onDot` side) or
 * the dot of another label of `group` still to place: a name over a dot reads as that place's. A dot under something taken
 * leaves its label out, and the dot of a label left out frees the sides it covered.
 */
const placeGroup = (
  labels: ReadonlyArray<Label>,
  group: ReadonlyArray<number>,
  taken: Array<Box>,
  placed: Array<number | undefined>,
  spare: ReadonlyArray<number> = [],
): void => {
  const dots = group.map((i, a) => ({ box: labels[i]!.dot, a })),
    before = filed(taken.map((box) => ({ box }))),
    roomIn = roomTaken(spare.map((i) => labels[i]!))
  // Per label, whether something taken lies over its dot, which leaves it out, and its sides that
  // nothing taken nor its own dot blocks: per side, whether a name placed since blocks it and how many
  // dots of the group still to place lie under it. Per label again, the sides over its dot. Counted once
  // here and kept up to date as labels go, testing only the boxes level with each other (`filed`), so a
  // group of hundreds is placed in milliseconds.
  const out = dots.map((dot) => before(dot.box).length > 0),
    sides = dots.map((dot, a) =>
      out[a]
        ? []
        : labels[group[a]!]!.sides.map((box, s) => ({
            box,
            a,
            s,
            blocked: false,
            under: 0,
          })).filter(
            ({ box, s }) =>
              (s === labels[group[a]!]!.onDot || apart(box, dot.box)) && before(box).length === 0,
          ),
    ),
    over = group.map((): Array<(typeof sides)[number][number]> => [])
  const dotsUnder = filed(dots),
    sidesUnder = filed(sides.flat())
  for (const side of sides.flat())
    for (const dot of dotsUnder(side.box))
      if (dot.a !== side.a) {
        side.under++
        over[dot.a]!.push(side)
      }
  const free = sides.map((own) => own.filter((side) => side.under === 0).length),
    open = group.map(() => true)
  const sidesLeft = (a: number) => (out[a] ? 0 : free[a]!)
  for (let step = 0; step < group.length; step++) {
    let next = -1,
      fewest = Number.POSITIVE_INFINITY
    for (let a = 0; a < group.length && fewest > 0; a++)
      if (open[a] && sidesLeft(a) < fewest) [next, fewest] = [a, sidesLeft(a)]
    open[next] = false
    for (const side of over[next]!) if (--side.under === 0 && !side.blocked) free[side.a]!++
    if (fewest === 0) continue
    let name = sides[next]![0]!,
      least = Number.POSITIVE_INFINITY
    for (const side of sides[next]!) {
      if (side.blocked || side.under > 0) continue
      const room = roomIn(side.box)
      if (room < least) [name, least] = [side, room]
      if (room === 0) break
    }
    placed[group[next]!] = name.s
    for (const { box } of [dots[next]!, name]) {
      taken.push(box)
      for (const dot of dotsUnder(box)) out[dot.a] = true
      for (const side of sidesUnder(box)) {
        if (side.blocked) continue
        side.blocked = true
        if (side.under === 0) free[side.a]!--
      }
    }
  }
}

/**
 * The side each label's name takes (an index in its `sides`), or undefined for one left out with
 * its dot. The majors (the player's place, cities, towns and villages) go first, together
 * (`placeGroup`): each name clear of the `fixed` boxes (the north arrow, the scale bar), of the
 * majors' names and dots, and on the free side that takes the least room from the hamlets and
 * peaks. When that leaves out a city, town or the player's place, the majors are placed again rank
 * by rank (the player's place, cities and towns, then villages, each name on its first free side),
 * and that stands if it names the player's place where together did not, or, both naming it or
 * neither, more of the cities and towns: a crowded map names the player's place first, then the
 * cities and towns, before the villages. A village left out, or a city, town or the player's place
 * no order names, keeps the majors named together. The hamlets, then the peaks, go after, rank by rank.
 */
export const placeLabels = (
  labels: ReadonlyArray<Label>,
  fixed: ReadonlyArray<Box> = [],
): Array<number | undefined> => {
  const majors = labels.flatMap((l, i) => (l.major ? [i] : [])),
    minors = labels.flatMap((l, i) => (l.major ? [] : [i]))
  const byRank = (ids: ReadonlyArray<number>) =>
    [...new Set(ids.map((i) => labels[i]!.rank))]
      .sort((a, b) => a - b)
      .map((rank) => ids.filter((i) => labels[i]!.rank === rank))
  /** The majors placed from scratch, together or rank by rank, and the boxes they take. */
  const placeMajors = (together: boolean) => {
    const placed: Array<number | undefined> = labels.map(() => undefined),
      taken = [...fixed]
    if (together) placeGroup(labels, majors, taken, placed, minors)
    else for (const group of byRank(majors)) placeGroup(labels, group, taken, placed)
    return { placed, taken }
  }
  /** How many of the cities, towns and the player's place `placed` names. */
  const firsts = (placed: ReadonlyArray<number | undefined>) =>
    majors.filter((i) => labels[i]!.first && placed[i] !== undefined).length
  /** Whether `placed` names the player's place (rank -1), if there is one. */
  const here = (placed: ReadonlyArray<number | undefined>) =>
    majors.some((i) => labels[i]!.rank < 0 && placed[i] !== undefined)
  let { placed, taken } = placeMajors(true)
  if (firsts(placed) < majors.filter((i) => labels[i]!.first).length) {
    const ranked = placeMajors(false)
    // The player's place first, then the more of the firsts.
    if (
      here(ranked.placed) === here(placed)
        ? firsts(ranked.placed) > firsts(placed)
        : here(ranked.placed)
    )
      ({ placed, taken } = ranked)
  }
  for (const group of byRank(minors)) placeGroup(labels, group, taken, placed)
  return placed
}
