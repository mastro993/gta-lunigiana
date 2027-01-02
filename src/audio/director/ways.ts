/**
 * The way a sound takes to the ears: straight, over what stands between (occluder.ts); along the
 * tunnel's bore both lie in; or, when one of them lies in a bore the other does not, or a tunnel
 * opens near the ears toward a source past it, through its mouths. Of the ways there are, a sound is
 * heard by the one losing least. It spreads over the metres it travels, each metre of a bore takes a
 * little more, and it turns at a mouth: the farther off the bore's axis it leaves, the less of it. At
 * the mouth itself every way is the same, so a level runs on as the ears or the source pass it, and
 * what the obstacles on the ways before and after were last measured to take is eased over (passing.ts).
 *
 * @module audio/director/ways
 */
import { EAR_HEIGHT, spreading } from "../acoustics.ts"
import type { Point3 } from "../occlusion.ts"
import { type Buried, type Mouth, mouthsNear } from "../places/bores.ts"
import { type Between, CLEAR, type Ears, type Source } from "./hearing.ts"
import type { Occluder } from "./occluder.ts"
import type { Passing } from "./passing.ts"

/** What a metre of a bore takes over the spreading, dB (TUNED): with it a train 400 m into a tunnel is as faint outside as by 0.1 dB a metre and no spreading in it. */
export const BORE_DB = 0.05
/**
 * How much less leaves a mouth for each degree off the bore's axis, dB, up to 90°: 10 dB (Probst 2008, by ray tracing, for a
 * tunnel with bare walls). A source at the mouth goes every way alike, and one deeper by 1 − e^(−x/10 m) of it (Sakamoto 2018, a
 * 1/40 scale model); so too the ears, as the way back is the same.
 */
const TURN_DB = 0.115,
  TURN_M = 10
/** A sound through a mouth is heard from there, up to this many metres on toward its source: so its place runs on too as the ears pass the mouth. */
const PAST = 10
/** The ears hear through the tunnels whose mouths lie this near, m. */
const TUNNELS_REACH = 300

/** One way from a source to the ears. */
export interface Taken {
  /** Its length, m, and how much of it lies outdoors. */
  readonly length: number
  readonly outdoors: number
  /** What the bores and the turns at their mouths take, dB. */
  readonly loss: number
  /** What stands in the way outdoors. */
  readonly between: Between
  /** Where the ears hear it from. */
  readonly from: { readonly x: number; readonly y: number }
}

/** A stretch outdoors, by the key its obstacles are kept under. */
interface Leg {
  readonly key: string
  readonly from: Point3
  readonly to: Point3
}

/** A way before its obstacles are measured. */
interface Way extends Omit<Taken, "between"> {
  readonly legs: ReadonlyArray<Leg>
}

/** A way from the ears into the open at `mouth`: `length` m so far, `outdoors` of them before the bore, `inside` of them in it. */
interface Door {
  readonly mouth: Mouth
  readonly length: number
  readonly outdoors: number
  readonly inside: number
  readonly loss: number
  readonly legs: ReadonlyArray<Leg>
  /** Where a sound through it is heard from; undefined when the ears are in the bore, for toward what lies outside. */
  readonly from: { readonly x: number; readonly y: number } | undefined
}

const apart = (a: Point3, b: Point3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** The point `over` m over the floor in a mouth: what passes it keeps its height, the ears' by default. */
const inMouth = ({ x, y, z }: Mouth, over = EAR_HEIGHT): Point3 => ({ x, y, z: z + over })

/** What the turn at `mouth` takes, dB, between a point `inside` m into the bore and `out`, `outside` m off. */
const turnLoss = (mouth: Mouth, inside: number, out: Point3, outside: number): number => {
  const dx = out.x - mouth.x,
    dy = out.y - mouth.y
  const degrees =
    (Math.acos(
      Math.max(
        0,
        Math.min(1, (dx * mouth.ux + dy * mouth.uy) / Math.max(Math.hypot(dx, dy), 1e-9)),
      ),
    ) *
      180) /
    Math.PI
  return TURN_DB * degrees * (1 - Math.exp(-inside / TURN_M)) * (1 - Math.exp(-outside / TURN_M))
}

/** The point `metres` into the bore from `mouth`, `PAST` at most. */
const into = ({ x, y, ux, uy }: Mouth, metres: number) => {
  const d = Math.min(PAST, metres)
  return { x: x - ux * d, y: y - uy * d }
}
/** The point from `mouth` toward `out`, `PAST` m at most. */
const toward = (mouth: Mouth, out: Point3) => {
  const r = Math.hypot(out.x - mouth.x, out.y - mouth.y),
    t = r <= PAST ? 1 : PAST / r
  return { x: mouth.x + (out.x - mouth.x) * t, y: mouth.y + (out.y - mouth.y) * t }
}

/** How far apart two points lie along the bore both are in, m; undefined when they are in none together. */
const alongBore = (a: Buried, b: Buried): number | undefined => {
  let along: number | undefined
  for (const { mouth, depth } of a.exits)
    for (const other of b.exits)
      if (other.mouth.key === mouth.key) along = Math.max(along ?? 0, Math.abs(depth - other.depth))
  return along
}

/** The bore a point lies in, by name. */
const nameOf = (buried: Buried | undefined): string => buried?.exits[0]?.mouth.key ?? ""

/** Straight from `source`, `r` m off, with nothing in the way. */
const straight = (source: Source, r: number): Taken => ({
  length: r,
  outdoors: r,
  loss: 0,
  between: CLEAR,
  from: source,
})

/** The ways to the ears this frame, in the bore they are `buried` in (none outdoors): `take` tells the way a source's sound takes. */
export const makeWays = (
  ears: Ears,
  buried: Buried | undefined,
  occluder: Occluder,
  passing: Passing,
  now: number,
) => {
  let doors: ReadonlyArray<Door> | undefined
  /** The ways out of the bore the ears are in, or through the tunnels that open near them. */
  const doorsOf = (): ReadonlyArray<Door> =>
    (doors ??=
      buried === undefined
        ? mouthsNear(ears.x, ears.y, TUNNELS_REACH).flatMap(({ mouth, exits }) => {
            const at = inMouth(mouth),
              r = apart(ears, at)
            return exits
              .filter((exit) => exit.mouth.key !== mouth.key)
              .map((exit) => ({
                mouth: exit.mouth,
                length: r + exit.depth,
                outdoors: r,
                inside: exit.depth,
                loss: BORE_DB * exit.depth + turnLoss(mouth, exit.depth, ears, r),
                legs: [{ key: `mouth:${mouth.key}`, from: ears, to: at }],
                from: into(mouth, exit.depth),
              }))
          })
        : buried.exits.map(({ mouth, depth }) => ({
            mouth,
            length: depth,
            outdoors: 0,
            inside: depth,
            loss: BORE_DB * depth,
            legs: [],
            from: undefined,
          })))

  /** The way out of `door` and on to `to` outdoors, under `key`. */
  const out = (door: Door, to: Point3, key: string): Way => {
    const at = inMouth(door.mouth),
      r = apart(at, to)
    return {
      length: door.length + r,
      outdoors: door.outdoors + r,
      loss: door.loss + turnLoss(door.mouth, door.inside, to, r),
      legs: [...door.legs, { key: `${key}>${door.mouth.key}`, from: at, to }],
      from: door.from ?? toward(door.mouth, to),
    }
  }

  /** The way along the bore the ears share with `source`, `r` m off in `within`; undefined when they share none. */
  const inBore = (source: Source, within: Buried | undefined, r: number): Taken | undefined => {
    const along =
      buried === undefined || within === undefined ? undefined : alongBore(buried, within)
    if (along === undefined) return undefined
    const length = Math.max(r, along)
    return { length, outdoors: 0, loss: BORE_DB * length, between: CLEAR, from: source }
  }

  /** The way losing least from `source`, `r` m off, in `within`, its obstacles as the occluder has them under `key`. */
  const leastFrom = (key: string, source: Source, within: Buried | undefined, r: number): Taken => {
    const along = inBore(source, within, r)
    if (along !== undefined) return along
    const overHill = (): Taken => ({
      ...straight(source, r),
      between: occluder.between(key, ears, source, now),
    })

    let best: Taken | undefined,
      least = Infinity
    if (buried === undefined && within === undefined) {
      best = overHill()
      // Nothing is nearer than a straight way with nothing on it.
      if (best.between.loss === 0) return best
      least = spreading(r, 1) + best.between.loss
    }
    /** Measures `way`, unless it loses more than the best so far even in the clear. */
    const weigh = ({ legs, ...way }: Way): void => {
      const clear = spreading(way.length, 1) + way.loss
      if (clear >= least) return
      let { loss, cutoff } = CLEAR
      for (const leg of legs) {
        const between = occluder.between(leg.key, leg.from, leg.to, now)
        loss += between.loss
        cutoff = Math.min(cutoff, between.cutoff)
      }
      if (clear + loss >= least) return
      least = clear + loss
      best = { ...way, between: { loss, cutoff } }
    }
    if (within === undefined) {
      for (const door of doorsOf())
        if (spreading(door.length, 1) + door.loss < least) weigh(out(door, source, key))
    } else {
      const ways = within.exits.flatMap(({ mouth, depth }): ReadonlyArray<Way> => {
        const at = inMouth(mouth, source.z - within.floor)
        /** The rest of a way that comes to this mouth from `to`, `r` m off: into the bore to the source. */
        const on = (way: Way, to: Point3, r: number): Way => ({
          ...way,
          length: way.length + depth,
          loss: way.loss + BORE_DB * depth + turnLoss(mouth, depth, to, r),
        })
        const reached = doorsOf().flatMap((door) =>
          door.mouth.key === mouth.key
            ? []
            : [
                on(
                  out(door, at, `${key}:${mouth.key}`),
                  inMouth(door.mouth),
                  apart(inMouth(door.mouth), at),
                ),
              ],
        )
        if (buried !== undefined) return reached
        const near = apart(ears, at)
        const way = {
          length: near,
          outdoors: near,
          loss: 0,
          legs: [{ key: `${key}:${mouth.key}`, from: ears, to: at }],
          from: into(mouth, depth),
        }
        return [on(way, ears, near), ...reached]
      })
      // The likeliest first: most of the others are then left unmeasured.
      const clear = (way: Way) => spreading(way.length, 1) + way.loss
      for (const way of ways.sort((a, b) => clear(a) - clear(b))) weigh(way)
    }
    // A bore with no way out leaves the hill's.
    return best ?? overHill()
  }

  return {
    /**
     * The way `source`'s sound takes, lying in `within` (a train's tunnel, or the road tunnel it is found in), its obstacles kept
     * under `key`, and what it loses running on as it or the ears pass a mouth (passing.ts); without a key, straight, or along the
     * ears' bore, with nothing in the way.
     */
    take: (key: string | undefined, source: Source, within: Buried | undefined): Taken => {
      const r = apart(ears, source)
      if (key === undefined) return inBore(source, within, r) ?? straight(source, r)
      const way = leastFrom(key, source, within, r)
      // Past the straight distance's own spreading, which runs on by itself.
      const took = way.loss + spreading(way.length, 1) - spreading(r, 1),
        { loss, cutoff } = passing.ease(
          key,
          `${nameOf(buried)}>${nameOf(within)}`,
          { loss: took + way.between.loss, cutoff: way.between.cutoff },
          now,
        )
      return { ...way, between: { loss: loss - took, cutoff } }
    },
  }
}
