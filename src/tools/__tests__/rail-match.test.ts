import assert from "node:assert/strict"
import { test } from "node:test"

import type { P, V } from "../geometry.ts"
import {
  insertOn,
  lineOf,
  matchSamples,
  pruneShort,
  simplifyLine,
  type Sample,
} from "../rail-match.ts"
import { easeBends, smoothRun } from "../rail-smooth.ts"

/** Samples every 2 m along y = f(x) from x0 to x1, heading +x. */
const along = (
  x0: number,
  x1: number,
  f: (x: number) => number,
  free = () => false,
): Array<Sample> =>
  Array.from({ length: (x1 - x0) / 2 + 1 }, (_, k) => {
    const x = x0 + 2 * k
    return { x, y: f(x), tx: 1, ty: 0, free: free() }
  })

test("matchSamples keeps a run on its track past a nearer parallel one, and leaves tunnels and track ends unmatched", () => {
  // The through track at y 0; a loop 4 m north from x 100 to 300 (Gragnola's tracks are 4.3–5 m apart).
  const through = lineOf([
    [0, 0],
    [400, 0],
  ])
  const loop = lineOf([
    [100, 4],
    [300, 4],
  ])
  // OSM drifts 3 m north for 40 m: 1 m from the loop, 3 m from the through track.
  const drift = along(0, 400, (x) => (x >= 180 && x <= 220 ? 3 : 0.5))
  const m = matchSamples(drift, [through, loop])
  assert.ok(
    m.every((s) => s.track === 0),
    "a change to the loop and back (2 × 30) costs more than 21 × 2 m",
  )
  // Over 140 m the loop is cheaper: the run changes track and back.
  const long = matchSamples(
    along(0, 400, (x) => (x >= 130 && x <= 270 ? 3.5 : 0.5)),
    [through, loop],
  )
  assert.ok(long.some((s) => s.track === 1))
  // A track that may not match is never matched (Gragnola's reserved west track).
  assert.ok(
    matchSamples(
      along(0, 400, (x) => (x >= 130 && x <= 270 ? 3.5 : 0.5)),
      [through, loop],
      (k) => k === 0,
    ).every((s) => s.track === 0),
  )
  // Tunnel samples match nothing; past a track's end, nothing matches it.
  const short = lineOf([
    [0, 0],
    [100, 0],
  ])
  const tunnel = matchSamples(
    along(
      0,
      200,
      () => 0,
      () => true,
    ),
    [short],
  )
  assert.ok(tunnel.every((s) => s.track === -1))
  const past = matchSamples(
    along(0, 200, () => 0),
    [short],
  )
  assert.ok(past.every((s, k) => (2 * k <= 100 ? s.track === 0 : s.track === -1)))
  // Ties go to the track listed first.
  assert.ok(
    matchSamples(
      along(0, 100, () => 1),
      [short, short],
    ).every((s) => s.track === 0),
  )
})

test("simplifyLine drops vertices within the tolerance and keeps the ends and the bends", () => {
  const pts: Array<P> = [
    [0, 0],
    [10, 0.03],
    [20, 0],
    [30, 1],
    [40, 2.02],
    [50, 3],
  ]
  assert.deepEqual(simplifyLine(pts, 0.05), [
    [0, 0],
    [20, 0],
    [50, 3],
  ])
})

/** Smallest radius of the circle through three points `k` apart along a polyline's vertices. */
const tightest = (pts: ReadonlyArray<P>, k: number) => {
  let r = Infinity
  for (let i = k; i + k < pts.length; i++) {
    const [a, b, c] = [pts[i - k]!, pts[i]!, pts[i + k]!]
    const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
    if (area2 > 1e-9)
      r = Math.min(
        r,
        (Math.hypot(b[0] - a[0], b[1] - a[1]) *
          Math.hypot(c[0] - b[0], c[1] - b[1]) *
          Math.hypot(c[0] - a[0], c[1] - a[1])) /
          (2 * area2),
      )
  }
  return r
}

test("smoothRun keeps a run's ends and the headings beyond them, and spreads a bend into it", () => {
  // A straight run between straight anchors stays straight.
  const straight = smoothRun(
    [
      [0, 0],
      [100, 0],
    ],
    [
      [-5, 0],
      [-10, 0],
    ],
    [
      [105, 0],
      [110, 0],
    ],
  )
  assert.deepEqual(straight[0], [0, 0])
  assert.deepEqual(straight.at(-1), [100, 0])
  assert.ok(straight.every(([, y]) => Math.abs(y) < 1e-9))
  // The CTR enters 18° off the run's line (at the Terma tunnel's south portal OSM's tunnel is 13°
  // off the CTR): a plain spline bends 239 m over 40 m chords; reweighted, 263 m.
  const off = (18 * Math.PI) / 180
  const into: Array<P> = [5, 10].map((d) => [-d * Math.cos(off), d * Math.sin(off)])
  const run: Array<P> = [
    [0, 0],
    [200, 0],
  ]
  const smooth = smoothRun(run, into, [
    [205, 0],
    [210, 0],
  ])
  assert.deepEqual([smooth[0], smooth.at(-1)], run)
  assert.ok(tightest(smooth, 8) >= 250, `${tightest(smooth, 8).toFixed(0)} m over 40 m chords`)
})

/** A polyline along an arc of radius `r` m turning `turn` rad, a vertex every `step` m, from the origin heading +x, with straights `lead` m long either side. */
const arc = (r: number, turn: number, step: number, lead: number): Array<V> => {
  const out: Array<V> = []
  for (let d = -lead; d < 0; d += step) out.push({ x: d, y: 0 })
  const n = Math.ceil((r * turn) / step)
  for (let k = 0; k <= n; k++) {
    const a = (turn * k) / n
    out.push({ x: r * Math.sin(a), y: r - r * Math.cos(a) })
  }
  const end = out.at(-1)!
  for (let d = step; d <= lead; d += step)
    out.push({ x: end.x + d * Math.cos(turn), y: end.y + d * Math.sin(turn) })
  return out
}
/** The tightest radius over 40 m chords of the polyline, as `rail.map-test.ts` measures it. */
const tight = (pts: ReadonlyArray<V>) => {
  const s = [0]
  for (let i = 1; i < pts.length; i++)
    s.push(s[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y))
  const at = (d: number): P => {
    let i = 1
    while (i < s.length - 1 && s[i]! < d) i++
    const t = (d - s[i - 1]!) / (s[i]! - s[i - 1]!)
    return [
      pts[i - 1]!.x + (pts[i]!.x - pts[i - 1]!.x) * t,
      pts[i - 1]!.y + (pts[i]!.y - pts[i - 1]!.y) * t,
    ]
  }
  let r = Infinity
  for (let d = 40; d <= s.at(-1)! - 40; d += 2) {
    const [a, b, c] = [at(d - 40), at(d), at(d + 40)]
    const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
    if (area2 > 1e-9)
      r = Math.min(
        r,
        (Math.hypot(b[0] - a[0], b[1] - a[1]) *
          Math.hypot(c[0] - b[0], c[1] - b[1]) *
          Math.hypot(c[0] - a[0], c[1] - a[1])) /
          (2 * area2),
      )
  }
  return r
}

// Regression: OSM draws the Pontremolese's tunnel north of Pontremoli (ways 54568012 and 417863136, no survey maps it) in bends
// of 173 m over 40 m chords at (−22093, 24411) and 191 m at (−22111, 24626), under the 200 m every line keeps: eased, the
// spline lies 2.9 m off OSM at most.
test("easeBends smooths a bend of OSM's own vertices tighter than 200 m to at least 215 m, within OSM's accuracy, and leaves the survey's and the easy ones", () => {
  const items = (line: ReadonlyArray<V>) => line.map((v, i) => ({ key: 8 * i, v }))
  const line = arc(185, Math.PI / 9, 8, 300)
  assert.ok(tight(line) < 200, `${tight(line).toFixed(0)} m to start`)
  const eased = items(line),
    moves = new Map<string, V>()
  easeBends(eased, () => true, moves, 0.05)
  const after = eased.map((it) => it.v)
  assert.deepEqual([after[0], after.at(-1)], [line[0], line.at(-1)])
  assert.ok(tight(after) >= 205, `${tight(after).toFixed(0)} m after`)
  // Off OSM line by 1 m at most.
  for (const v of after) {
    let d = Infinity
    for (let k = 0; k + 1 < line.length; k++) {
      const a = line[k]!,
        b = line[k + 1]!,
        l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
      const t = Math.max(
        0,
        Math.min(1, ((v.x - a.x) * (b.x - a.x) + (v.y - a.y) * (b.y - a.y)) / l2),
      )
      d = Math.min(d, Math.hypot(v.x - a.x - t * (b.x - a.x), v.y - a.y - t * (b.y - a.y)))
    }
    assert.ok(d <= 1, `${d.toFixed(2)} m off OSM`)
  }
  // The survey's own bend (no free vertex in it) stays, and so does an easy one.
  const survey = items(line)
  easeBends(survey, () => false, moves, 0.05)
  assert.deepEqual(survey, items(line))
  const easy = items(arc(300, Math.PI / 9, 8, 300))
  easeBends(easy, () => true, moves, 0.05)
  assert.deepEqual(easy, items(arc(300, Math.PI / 9, 8, 300)))
  // A vertex with an id inside the window moves onto the curve, and its `moves` entry with it.
  const named = items(line)
  named[35] = { key: named[35]!.key, v: { ...named[35]!.v, id: "n" } }
  easeBends(named, () => true, moves, 0.05)
  const at = named.find((it) => it.v.id === "n")!
  assert.deepEqual(moves.get("n"), at.v)
})

// Regression: Gragnola's stub switch was inserted beside the loop's own vertex
// there, a zero-length segment the render drew at double width.
test("insertOn gives its id to a vertex already there and never repeats one", () => {
  const pts: Array<V> = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 20, y: 0 },
  ]
  assert.equal(insertOn(pts, { x: 10, y: 0, id: "switch" }), 1)
  assert.deepEqual(
    pts.map((v) => v.id),
    [undefined, "switch", undefined],
  )
  assert.throws(() => insertOn(pts, { x: 10, y: 0, id: "crossing" }), /falls on vertex switch/)
  assert.equal(insertOn(pts, { x: 15, y: 0, id: "crossing" }), 2)
  assert.equal(pts.length, 4)
})

// Regression: vertices inserted beside the CTR's left 0.5–1.1 m segments whose
// heading the 0.1 m grid turned 6–9°.
test("pruneShort drops the short segments no id needs, unless that moves the line", () => {
  const line: Array<V> = [
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 5.6, y: 0.02 },
    { x: 10, y: 0, id: "crossing" },
    { x: 11, y: 0.01 },
    { x: 20, y: 0 },
    { x: 21, y: 0.5 },
    { x: 30, y: 0.5 },
  ]
  const kept = (pts: ReadonlyArray<V>) => pts.map((v) => `${v.x},${v.y}`)
  // 5.6 is 0.6 m past 5, 11 is 1 m past the crossing; 21 is 1 m past 20 but 0.45 m off the line without it.
  assert.deepEqual(kept(pruneShort(line, 2)), ["0,0", "5,0", "10,0", "20,0", "21,0.5", "30,0.5"])
  // A vertex the caller needs stays however close it is.
  assert.equal(pruneShort(line, 2, (v) => v.id !== undefined || v.x === 11).length, 7)
  // Of two short of the line's end that it strays without, the farther comes back alone (Pieve San Lorenzo's 849844682).
  const jog: ReadonlyArray<V> = [
    { x: 0, y: 0 },
    { x: 0, y: 1.9 },
    { x: -0.3, y: 1.8 },
    { x: -12, y: 1.8 },
  ]
  assert.deepEqual(kept(pruneShort(jog, 2)), ["0,0", "0,1.9", "-12,1.8"])
})
