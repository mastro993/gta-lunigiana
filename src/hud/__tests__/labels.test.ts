import assert from "node:assert/strict"
import { test } from "node:test"

import { placeLabels } from "../labels.ts"

/** A 10 px square label box at (x, y). */
const box = (x: number, y = 0) => ({ x0: x, x1: x + 10, y0: y, y1: y + 10 })
/** A label of `rank`, its dot at x = `dot` on a row of its own, its name taking one of `sides`. */
const label = (rank: number, dot: number, ...sides: Array<ReturnType<typeof box>>) => ({
  rank,
  major: false,
  // The player's place (rank -1) and the towns (0) go before the villages (1), as `mapLabels` ranks them.
  first: rank < 1,
  dot: box(dot, 100),
  sides,
})
/** `label`, a major (the player's place, a town or a village). */
const major = (rank: number, dot: number, ...sides: Array<ReturnType<typeof box>>) => ({
  ...label(rank, dot, ...sides),
  major: true,
})

test("labels: ranks in order, each name on its first free side, fewest free sides first", () => {
  // The player's place (rank -1, `mapLabels`), the town, then villages, hamlets and peaks, whatever
  // their order.
  assert.deepEqual(
    placeLabels([
      label(3, 0, box(0)),
      label(2, 20, box(0)),
      label(1, 40, box(0)),
      label(-1, 60, box(0)),
      label(0, 80, box(0)),
    ]),
    [undefined, undefined, undefined, 0, undefined],
  )
  // A name taken on its first side goes on its next; touching boxes do not overlap.
  assert.deepEqual(placeLabels([label(0, 0, box(0)), label(1, 20, box(5), box(20))]), [0, 1])
  assert.deepEqual(placeLabels([label(1, 0, box(0)), label(1, 20, box(10))]), [0, 0])
  // Of two with as many free sides, the earlier wins; one with fewer goes first.
  assert.deepEqual(placeLabels([label(1, 0, box(0)), label(1, 20, box(5))]), [0, undefined])
  assert.deepEqual(placeLabels([label(1, 0, box(0), box(20)), label(1, 20, box(5))]), [1, 0])
  // A fixed box (the north arrow, the scale bar) beats every label.
  assert.deepEqual(placeLabels([label(0, 0, box(0)), label(1, 20, box(20))], [box(0)]), [
    undefined,
    0,
  ])
})

test("labels: a name never covers a dot, and a dot under a name goes with its label", () => {
  // Its own dot, a placed one, and one its rank has still to place are all kept clear.
  assert.deepEqual(placeLabels([label(1, 0, box(0, 100), box(20))]), [1])
  assert.deepEqual(placeLabels([label(0, 0, box(20)), label(1, 40, box(0, 100), box(60))]), [0, 1])
  assert.deepEqual(placeLabels([label(1, 0, box(20, 100), box(40)), label(1, 20, box(60))]), [1, 0])
  // A hamlet's dot under a village's name is left out with its name, though its side is free.
  assert.deepEqual(placeLabels([label(1, 0, box(20, 100)), label(2, 20, box(40))]), [0, undefined])
})

test("labels: the majors are named together, a town's name taking its second side to leave a village its only one", () => {
  // Rank by rank, the town would take its first side and leave the village out.
  assert.deepEqual(placeLabels([label(0, 0, box(0), box(40)), label(1, 20, box(5))]), [
    0,
    undefined,
  ])
  assert.deepEqual(placeLabels([major(0, 0, box(0), box(40)), major(1, 20, box(5))]), [1, 0])
  // Together, a major's name keeps clear of every major's dot, a village's included.
  assert.deepEqual(placeLabels([major(0, 0, box(20, 100), box(40)), major(1, 20, box(60))]), [1, 0])
})

test("labels: when the majors named together leave out a town, they go rank by rank, so the town keeps its name", () => {
  // Together, the village (the earlier of two with one side each) would take the town's only side.
  assert.deepEqual(placeLabels([major(1, 0, box(0)), major(0, 20, box(5))]), [undefined, 0])
})

test("labels: when the player's place and a town want the same room, the player's place is named", () => {
  // Together, the town (the earlier of two with one side each) takes the player's place's only
  // side; rank by rank names as many of them, the player's place first, and stands.
  assert.deepEqual(placeLabels([major(0, 0, box(0)), major(-1, 20, box(5))]), [undefined, 0])
})

test("labels: a village or the player's place no order can name leaves the rest of the majors named together", () => {
  // The last village's or player's place's only side is under a fixed box (the north arrow), so
  // rank by rank names no more of the towns and the player's place, and would leave out the
  // village the town makes room for together.
  for (const rank of [1, -1])
    assert.deepEqual(
      placeLabels(
        [major(0, 0, box(0), box(40)), major(1, 20, box(5)), major(rank, 60, box(200))],
        [box(200)],
      ),
      [1, 0, undefined],
      `rank ${rank}`,
    )
})

test("labels: named together, a major takes the free side that leaves the hamlets and peaks the most room", () => {
  // Its first side would take the hamlet's only one; its second, none.
  assert.deepEqual(placeLabels([major(1, 0, box(0), box(40)), label(2, 20, box(5))]), [1, 0])
  // A side over a hamlet's dot takes all of its three sides; one over two of another's, two.
  assert.deepEqual(
    placeLabels([
      major(1, 0, box(60, 100), box(100)),
      label(2, 60, box(200), box(220), box(240)),
      label(2, 80, box(95), box(105)),
    ]),
    [1, 0, undefined],
  )
})

/** `n` labels scattered down a strip that grows with them, so each has as many level with it: hamlets, with a village every tenth. */
const scattered = (n: number, wrap: <B extends object>(box: B) => B = (b) => b) => {
  let seed = 7
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return Array.from({ length: n }, (_, i) => {
    // Above, below, right and left of the dot, as `mapLabels` lays them, some above y = 0.
    const x = next() * 800,
      y = next() * 2.5 * n - 40,
      w = 30 + next() * 60
    const at = (cx: number, cy: number) =>
      wrap({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - 7.5, y1: cy + 7.5 })
    return {
      rank: i % 10 === 0 ? 1 : 2,
      major: i % 10 === 0,
      first: false,
      dot: wrap({ x0: x - 2, x1: x + 2, y0: y - 2, y1: y + 2 }),
      sides: [at(x, y - 9), at(x, y + 9), at(x + w / 2 + 4, y), at(x - w / 2 - 4, y)],
    }
  })
}

test("labels: twice the labels, spread as thickly, take about twice the box tests, not four times", () => {
  // A zoom or a pan places hundreds of names every frame: with each name tested against every
  // other, the whole map's took 40 ms of it.
  const tests = (n: number) => {
    let read = 0
    placeLabels(
      scattered(n, (box) => new Proxy(box, { get: (b, key) => (read++, Reflect.get(b, key)) })),
    )
    return read
  }
  const few = tests(300),
    many = tests(600)
  assert.ok(many < 3 * few, `${few} reads of a box's edges for 300 labels, ${many} for 600`)
})

test("labels: crowded, they go where the rule tested on every pair of boxes puts them", () => {
  const labels = scattered(120),
    fixed = [{ x0: 300, x1: 400, y0: 100, y1: 180 }]
  type Edges = (typeof fixed)[number]
  const meet = (a: Edges, b: Edges) => a.x1 > b.x0 && b.x1 > a.x0 && a.y1 > b.y0 && b.y1 > a.y0
  const taken = [...fixed],
    placed: Array<number | undefined> = labels.map(() => undefined)
  const group = (rank: number) => labels.filter((l) => l.rank === rank)
  const place = (rank: number, spare: typeof labels) => {
    const left = new Set(group(rank))
    /** A label's free sides: none with its dot under something taken. */
    const free = ({ dot, sides }: (typeof labels)[number]) =>
      sides.filter(
        (side) =>
          !taken.some((t) => meet(t, dot) || meet(t, side)) &&
          ![...left].some((other) => meet(other.dot, side)),
      )
    /** The room a name in `box` takes from `spare`. */
    const room = (box: Edges) =>
      spare
        .map(({ dot, sides }) => sides.filter((side) => meet(dot, box) || meet(side, box)).length)
        .reduce((a, b) => a + b, 0)
    while (left.size > 0) {
      const next = [...left].reduce((a, b) => (free(b).length < free(a).length ? b : a))
      const [side] = free(next).sort((a, b) => room(a) - room(b))
      left.delete(next)
      if (side === undefined) continue
      placed[labels.indexOf(next)] = next.sides.indexOf(side)
      taken.push(next.dot, side)
    }
  }
  place(1, group(2))
  place(2, [])
  const named = placed.filter((side) => side !== undefined).length
  assert.ok(named > 20 && named < 100, `${named} of 120 named: not crowded, or too much so`)
  assert.deepEqual(placeLabels(labels, fixed), placed)
})

test("labels: a name may stand centred on its own place (its `onDot` side), never on another's", () => {
  // Two places 30 px apart on one row; each name's first side covers its own dot, the second
  // stands clear above it.
  const centred = (rank: number, x: number) => ({
    rank,
    major: false,
    first: false,
    dot: box(x, 100),
    sides: [box(x, 100), box(x, 80)],
    onDot: 0,
  })
  assert.deepEqual(placeLabels([centred(1, 0), centred(2, 30)]), [0, 0])
  // Without its `onDot`, the side over its own dot is not free: the name goes above it.
  const { onDot: _, ...beside } = centred(1, 0)
  assert.deepEqual(placeLabels([beside]), [1])
  // A side over the dot of another place of its rank, still to place, is never free: the first
  // takes its side above.
  assert.deepEqual(
    placeLabels([{ ...centred(1, 0), sides: [box(25, 100), box(0, 80)] }, centred(1, 30)]),
    [1, 0],
  )
})
