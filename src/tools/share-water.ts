// The water each stream carries down its samples, from what the terrain's D8 gathers there
// (catchment.ts). D8 sends all of a river down one arm of a fork, where the river shares it: each
// arm takes its width's share, so they stand about as deep and add up to the river again where they
// meet.

import type { Profile } from "./profile-fit.ts"

/** A stream as its water is carried down it: the OSM ids of its vertices, its width (m) and its name. */
export interface Stream {
  readonly ids: ReadonlyArray<string | undefined>
  readonly w: number
  readonly name?: string | undefined
}

/** A stretch of a stream between two vertices it shares with another, its first and last sample. */
interface Stretch {
  readonly stream: number
  readonly from: number
  readonly to: number
  /** The stretch of the same stream that runs on into it. */
  readonly before: Stretch | undefined
  /** The OSM nodes it starts and ends at. */
  readonly start: string | undefined
  readonly end: string | undefined
}

/** What comes down to a point, km²: the water there, and how much more that is than D8 gathers there. */
interface Carried {
  readonly water: number
  readonly extra: number
}

const NONE: Carried = { water: 0, extra: 0 }

const sum = (all: ReadonlyArray<Carried>): Carried =>
  all.reduce((a, b) => ({ water: a.water + b.water, extra: a.extra + b.extra }), NONE)

/**
 * The upstream area (km²) at every sample of each of `streams`, sampled as `profiles` are, where
 * `gathered(stream, sample)` is what D8 gathers there (0 where it cannot tell). A stream starts with
 * what those ending at its start bring, and a sample keeps the most gathered so far, never less than
 * upstream but past a fork: the streams that start where another ends share its water by their
 * widths. So does one that leaves a river running on and meets it again, where it has the river's
 * name or D8 sends the river down it; any other is a mill's or a ditch's, and takes none.
 */
export const shareWater = (
  streams: ReadonlyArray<Stream>,
  profiles: ReadonlyArray<Pick<Profile, "x" | "vertexSample">>,
  gathered: (stream: number, sample: number) => number,
): Array<Float64Array> => {
  const out = profiles.map((p) => new Float64Array(p.x.length))
  /** The streams that end at each node (not a loop on it), and the nodes one starts or ends at. */
  const endsAt = new Map<string, Array<number>>(),
    shared = new Set<string>()
  streams.forEach(({ ids }, i) => {
    const a = ids[0],
      b = ids.at(-1)
    if (a === b) return
    if (a !== undefined) shared.add(a)
    if (b === undefined) return
    shared.add(b)
    endsAt.set(b, [...(endsAt.get(b) ?? []), i])
  })
  /** The stretches that leave each node, and the last of each stream. */
  const leaving = new Map<string, Array<Stretch>>()
  const last = streams.map(({ ids }, stream) => {
    const { x, vertexSample } = profiles[stream]!
    let before: Stretch | undefined,
      start = ids[0],
      from = 0
    const cut = (to: number, end: string | undefined): Stretch => {
      const stretch: Stretch = { stream, from, to, before, start, end }
      if (start !== undefined) leaving.set(start, [...(leaving.get(start) ?? []), stretch])
      ;[before, start, from] = [stretch, end, to]
      return stretch
    }
    for (let v = 1; v < ids.length - 1; v++) {
      const id = ids[v]
      if (id !== undefined && shared.has(id)) cut(vertexSample[v]!, id)
    }
    return cut(x.length - 1, ids.at(-1))
  })
  /** The most D8 gathers along `s`, but at the stream's last sample: what it joins may read there. */
  const most = ({ stream, from, to }: Stretch): number => {
    let best = 0
    for (let k = from; k <= to; k++)
      if (k === 0 || k < out[stream]!.length - 1) best = Math.max(best, gathered(stream, k))
    return best
  }
  /** The stretches `s` runs on down, itself the first, the nearest before the farther. */
  const down = (s: Stretch): Set<Stretch> => {
    const all = new Set([s])
    for (const { end } of all)
      if (end !== undefined) for (const next of leaving.get(end) ?? []) all.add(next)
    return all
  }
  /**
   * What D8 gathers down each of `arms`, which leave one fork: the most along the first stretch of
   * it where it can tell, above where they meet again. An arm of a few metres tells nothing itself.
   */
  const armReads = (arms: ReadonlyArray<Stretch>): Array<number> => {
    const downs = arms.map(down)
    return downs.map((mine) => {
      for (const s of mine) {
        if (downs.some((other) => other !== mine && other.has(s))) continue
        const reads = most(s)
        if (reads > 0) return reads
      }
      return 0
    })
  }
  const known = new Map<Stretch, Carried>()
  /** What `into` takes of `all` that comes down to the fork it leaves with `arms`, itself one of them. */
  const shareOf = (into: Stretch, arms: ReadonlyArray<Stretch>, all: Carried): Carried => {
    if (arms.length === 1) return all
    const width = arms.reduce((w, a) => w + streams[a.stream]!.w, 0),
      water = (all.water * streams[into.stream]!.w) / width
    // D8 gathers the whole of the river down one arm, and none of it down the others.
    const reads = armReads(arms),
      taken = arms[reads.indexOf(Math.max(...reads))]
    return { water, extra: water - (into === taken ? all.water - all.extra : 0) }
  }
  /** What comes down to the start of `s`. */
  const into = (s: Stretch): Carried => {
    if (s.start === undefined) return s.before === undefined ? NONE : ending(s.before)
    const others = leaving.get(s.start) ?? [],
      through = others.find((o) => o.before !== undefined),
      starting = others.filter((o) => o.before === undefined)
    const ends = sum(
      (endsAt.get(s.start) ?? []).flatMap((u) => (u === s.stream ? [] : [ending(last[u]!)])),
    )
    if (through === undefined) return shareOf(s, starting, ends)
    if (s.before !== undefined && s !== through) return ending(s.before)
    const river = ending(through.before!),
      reads = river.water - river.extra
    const arms = starting.filter((a) => {
      // A river whose line stops short of its next piece past the fork (the Uso's) would lose its share.
      const on = down(through)
      if (![...down(a)].some((t) => on.has(t))) return false
      const { name } = streams[a.stream]!
      if (name !== undefined && name === streams[through.stream]!.name) return true
      const [side, main] = armReads([a, through])
      return reads > 0 && side! >= reads && main! < reads
    })
    // A stream that ends on the river joins it where D8 reads it, with what its arms had more or less.
    const joined = { water: river.water, extra: river.extra + ends.extra }
    if (s === through || arms.includes(s)) return shareOf(s, [through, ...arms], joined)
    return { water: ends.water / starting.length, extra: 0 }
  }
  /** What comes down to the end of `s`, its samples written. */
  const ending = (s: Stretch): Carried => {
    const done = known.get(s)
    if (done !== undefined) return done
    known.set(s, NONE) // a loop of streams reads none rather than recursing for ever
    const { stream, from, to } = s,
      areas = out[stream]!,
      { water, extra } = into(s)
    let most = water
    for (let k = from; k <= to; k++) {
      if (k === 0 || k < areas.length - 1) {
        const reads = gathered(stream, k)
        if (reads > 0) most = Math.max(most, reads + extra)
      }
      areas[k] = most
    }
    const carried = { water: most, extra }
    known.set(s, carried)
    return carried
  }
  for (const s of last) ending(s)
  return out
}
