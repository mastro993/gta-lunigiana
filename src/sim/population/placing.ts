/**
 * Placing parties: where each party coming out stands, by what it is out for (`drawActivity`): on
 * the verge of a street people live on, walking; at a shop's door on an errand, waiting there; or,
 * of an evening, in a ring of friends talking at a bar's door or in a square. Each member stands on
 * a spot out of the houses, clear of walls and off the railway's track at grade; a follower or a
 * talker with no such spot stays home. Pure but for the map it reads: it draws only from the random
 * stream it is given.
 *
 * @module population/placing
 */
import { Ops, type Random, Vec2 } from "@typeonce/ritmo-math"

import { clearOf, wallsAlong } from "../body.ts"
import { FAUNA } from "../fauna.ts"
import { firstFooting, settleFooting } from "../footing.ts"
import { offTrack } from "../rail/bodies.ts"
import { laneOf, lanePoint, roadOf, walkSide } from "../route.ts"
import {
  type AnimalValue,
  type Look,
  type Mood,
  type PoseValue,
  type RouteValue,
  STEP,
} from "../schema.ts"
import { placeBeside } from "../systems/pedestrians.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { type Activity, drawActivity, ERRAND_WAIT, lateAt } from "./activities.ts"
import { peopledIndex, residentsAlong } from "./density.ts"
import { indoors } from "./farms.ts"
import { type Follower, type Party, randomGroup, randomParty } from "./parties.ts"
import type { When } from "./traffic-demand.ts"
import { barsAround, shopsAround, squareIndex, type Venue } from "./venues.ts"

/** Spots tried for a party before giving up on its slot (until the next period, or in the first fill, for good). */
export const TRIES = 4
/** Two who talk stand this far apart, m (about a conversation's distance): neighbours face to face, an evening's friends in a ring. */
const FACE_TO_FACE = 1.1
/**
 * A follower comes out only where its footing is within this of its leader's, m: on the leader's level, never past the edge of
 * a bridge's deck or a raised road onto the ground under it, where it would stay as the leader walked on.
 */
const SAME_LEVEL = 0.5
/** Someone within this of a venue's spot, m, has it: one errand-goer at a shop's door, one group at a bar's or a spot in a square. */
const VENUE_CLEAR = 3

/** The mood one comes out in until step `until`, about the point (fx, fy) (see `Pedestrian`). */
export interface Start {
  readonly mood: Mood
  readonly until: number
  readonly fx: number
  readonly fy: number
}
/** One who walks with a party's leader, placed: its look, its spot and its place beside the leader (see `Follows`). */
interface Beside<L> {
  readonly look: L
  readonly pose: PoseValue
  readonly side: number
  readonly back: number
}
/** One who follows nobody, placed: its look, spot, route and the mood it comes out in. */
interface Alone {
  readonly look: Look
  readonly pose: PoseValue
  readonly route: RouteValue
  readonly start: Start
}
/** A party placed: its leader, the followers that found room beside it, its dog on a lead, and those talking with the leader. */
export interface Placed {
  readonly leader: Alone
  readonly people: ReadonlyArray<Beside<Look>>
  readonly dog?: Beside<AnimalValue>
  readonly talkers: ReadonlyArray<Alone>
}

/**
 * Where a party stands: the leader's spot and heading when it talks with nobody, the middle a talk's ring stands round for a
 * ring of radius r (the leader behind it along `heading`), the walk route it leaves by, and the shop's door an errand waits at.
 */
interface Site {
  readonly spot: PoseValue
  readonly centre: (r: number) => Vec2.Vec2
  readonly heading: number
  readonly route: RouteValue
  readonly door?: Vec2.Vec2
}

/** The same verge of `route`, travelled the other way. */
const turnBack = (route: RouteValue): RouteValue => ({
  ...route,
  forward: !route.forward,
  side: -route.side,
})

/** Walking, the mood a follower and everyone not waiting or talking comes out in. */
export const WALKING: Start = { mood: "walk", until: 0, fx: 0, fy: 0 }

/** A venue's site, where an errand-goer waits at the door (`errand`) or a group talks: the walk edge by it, travelled either way, on the verge on the venue's side. */
const atVenue = (random: Random.Random, venue: Venue, errand: boolean): Site => {
  const forward = random.next() < 0.5,
    lane = laneOf(venue.edge, forward)
  const right = (venue.x - lane.x) * lane.rx + (venue.y - lane.y) * lane.ry >= 0 ? 1 : -1
  // Standing in front of the door they face it; a ring of them stands along the front.
  const facing = Ops.atan2(venue.door.y - venue.y, venue.door.x - venue.x)
  return {
    spot: { x: venue.x, y: venue.y, angle: facing },
    centre: () => venue,
    heading: facing + Math.PI / 2,
    route: { edge: venue.edge, forward, side: right * walkSide(roadOf(venue.edge)) },
    door: errand ? venue.door : undefined,
  }
}

/** The radius of a ring of `n` who stand `FACE_TO_FACE` apart, m: two face to face, three or four round a middle. */
const radiusOf = (n: number): number => FACE_TO_FACE / (2 * Ops.sin(Math.PI / n))

/** The spots of a ring of `n` of radius `r` round `centre`, the first behind it along `heading`, each facing the middle. */
const ring = (centre: Vec2.Vec2, heading: number, n: number, r: number): Array<PoseValue> =>
  Array.from({ length: n }, (_, k) => {
    const angle = heading + Math.PI + (2 * Math.PI * k) / n
    return {
      x: centre.x + r * Ops.cos(angle),
      y: centre.y + r * Ops.sin(angle),
      angle: angle + Math.PI,
    }
  })

/**
 * Up to `slots` parties to bring out `band` m from the player at `at` `when`, while fewer than `target` are out (`out` now), with
 * people standing at `stood`. Each draws what it is out for (`drawActivity`): a walk on a street drawn by the residents along it,
 * an errand at a shop's door nobody stands at, or an evening out at a bar's door or in a square nobody stands at; an errand or an
 * evening with no such place falls back on a walk. Late at night only adults come out (`lateAt`). `TRIES` spots a party. A party
 * whose leader is the last the target lets out leaves home the followers and talkers that do not fit, so the count never goes over.
 */
export const placeParties = (
  random: Random.Random,
  at: Vec2.Vec2,
  band: readonly [number, number],
  when: When,
  count: { readonly out: number; readonly target: number; readonly slots: number },
  step: number,
  stood: ReadonlyArray<Vec2.Vec2>,
): Array<Placed> => {
  const taken = [...stood]
  const far = (p: Vec2.Vec2, range: number) => Vec2.distanceSquared(p, at) > range * range
  const free = (p: Vec2.Vec2, r: number) =>
    far(p, band[0]) &&
    !indoors(p.x, p.y) &&
    clearOf(wallsAlong("land", p.x, p.y, 0, 0, 1), p.x, p.y, r) &&
    offTrack(p.x, p.y)
  const crowded = (p: Vec2.Vec2) =>
    taken.some((q) => Vec2.distanceSquared(p, q) < VENUE_CLEAR * VENUE_CLEAR)
  const late = lateAt(when)
  // The places round the player, read once a run and only when a party is out for one.
  let streets: ReadonlyArray<number> | undefined,
    shops: ReadonlyArray<Venue> | undefined,
    evenings: ReadonlyArray<Venue | number> | undefined
  /** A site for a party out for `activity`, or `undefined` when there is none in reach or the one drawn will not do. */
  const siteFor = (activity: Activity): Site | undefined => {
    if (activity === "errand") {
      shops ??= shopsAround(at.x, at.y, band)
      const shop = random.pick(shops)
      return shop === undefined || crowded(shop) || !free(shop, PERSON_RADIUS)
        ? undefined
        : atVenue(random, shop, true)
    }
    if (activity === "evening") {
      evenings ??= [...barsAround(at.x, at.y, band), ...squareIndex.around(at.x, at.y, band)]
      const place = random.pick(evenings)
      if (place === undefined) return undefined
      if (typeof place !== "number")
        return crowded(place) || !free(place, PERSON_RADIUS)
          ? undefined
          : atVenue(random, place, false)
      // A spot on the square's verge, its ring along it.
      const forward = random.next() < 0.5,
        lane = laneOf(place, forward)
      const side = walkSide(roadOf(place)) * (random.next() < 0.5 ? 1 : -1)
      const middle = lanePoint(lane, random.range(0, lane.length), side),
        heading = Ops.atan2(lane.dy, lane.dx)
      return far(middle, band[1]) || crowded(middle) || !free(middle, PERSON_RADIUS)
        ? undefined
        : {
            spot: { ...middle, angle: heading },
            centre: () => middle,
            heading,
            route: { edge: place, forward, side },
          }
    }
    // The streets more people live on fill first; one by a lone house or two is not in `peopledIndex`, so it stays empty.
    streets ??= peopledIndex.around(at.x, at.y, band)
    const edge = random.weighted(streets, residentsAlong)
    if (edge === undefined) return undefined
    const forward = random.next() < 0.5
    const lane = laneOf(edge, forward)
    const side = walkSide(roadOf(edge)) * (random.next() < 0.5 ? 1 : -1)
    const spot = lanePoint(lane, random.range(0, lane.length), side),
      heading = Ops.atan2(lane.dy, lane.dx)
    // The edge's midpoint is in the band, but the spot may not be.
    if (far(spot, band[1]) || !free(spot, PERSON_RADIUS)) return undefined
    // A neighbour stands a step up the verge, facing the leader.
    return {
      spot: { ...spot, angle: heading },
      centre: (r) => ({ x: spot.x + r * Ops.cos(heading), y: spot.y + r * Ops.sin(heading) }),
      heading,
      route: { edge, forward, side },
    }
  }
  /** `party` placed at `site`, the `people` out before it counted: its leader, then those of its company that find room. */
  const placeAt = (site: Site, party: Party, people: number): Placed | undefined => {
    const n = 1 + (party.talk?.looks.length ?? 0)
    const middle = site.centre(n === 1 ? 0 : radiusOf(n))
    const circle = n === 1 ? [site.spot] : ring(middle, site.heading, n, radiusOf(n))
    const pose = circle[0]!
    // Alone, the leader stands on the site's own spot, which `siteFor` found free.
    if (n > 1 && !free(pose, PERSON_RADIUS)) return undefined
    people++
    const level = firstFooting(pose.x, pose.y, site.route)
    // A follower stands at its place beside the leader, or the mirror of it where that is taken or off the leader's level; with
    // room for neither it stays home.
    const beside = <L>(f: Follower<L>, r: number): Beside<L> | undefined =>
      [f.side, -f.side]
        .map((s) => ({
          look: f.look,
          pose: { ...placeBeside(pose, s, f.back), angle: pose.angle },
          side: s,
          back: f.back,
        }))
        .find(
          (p) =>
            free(p.pose, r) &&
            Math.abs(settleFooting(p.pose.x, p.pose.y, level) - level) < SAME_LEVEL,
        )
    const followers: Array<Beside<Look>> = []
    for (const f of party.people) {
      const place = beside(f, PERSON_RADIUS)
      if (place === undefined || people >= count.target) continue
      followers.push(place)
      people++
    }
    const dog = party.dog && beside(party.dog, FAUNA.dog.radius * party.dog.look.size)
    // Those talking with the leader stand round the ring; when they part, each walks on away from the middle along the verge.
    const lane = laneOf(site.route.edge, site.route.forward)
    const routeOf = (p: Vec2.Vec2) =>
      (p.x - middle.x) * lane.dx + (p.y - middle.y) * lane.dy > 0
        ? site.route
        : turnBack(site.route)
    const company = (party.talk?.looks ?? []).flatMap((look, k) => {
      const spot = circle[k + 1]!
      if (people >= count.target || !free(spot, PERSON_RADIUS)) return []
      people++
      return [{ look, pose: spot }]
    })
    const talking = [{ look: party.leader, pose }, ...company]
    const until = step + Math.round((party.talk?.seconds ?? 0) * STEP.hz)
    const talk = (k: number): Start => {
      const other = talking[(k + 1) % talking.length]!.pose
      return { mood: "chat", until, fx: other.x, fy: other.y }
    }
    const start: Start =
      company.length > 0
        ? talk(0)
        : site.door === undefined
          ? WALKING
          : {
              mood: "wait",
              until: step + Math.round(random.range(ERRAND_WAIT[0], ERRAND_WAIT[1]) * STEP.hz),
              fx: site.door.x,
              fy: site.door.y,
            }
    return {
      leader: {
        look: party.leader,
        pose,
        route: company.length > 0 ? routeOf(pose) : site.route,
        start,
      },
      people: followers,
      dog,
      talkers: company.map((t, k) => ({ ...t, route: routeOf(t.pose), start: talk(k + 1) })),
    }
  }

  const placed: Array<Placed> = []
  let people = count.out
  for (let slot = 0; slot < count.slots && people < count.target; slot++) {
    const activity = drawActivity(random, when)
    // An errand or an evening with nowhere to go to round the player is a walk.
    for (const kind of activity === "walk" ? (["walk"] as const) : [activity, "walk" as const]) {
      let party: Placed | undefined
      for (let k = 0; k < TRIES && party === undefined; k++) {
        const site = siteFor(kind)
        if (site === undefined) continue
        party = placeAt(
          site,
          kind === "evening" ? randomGroup(random, late) : randomParty(random, late),
          people,
        )
      }
      if (party === undefined) continue
      placed.push(party)
      for (const p of [party.leader, ...party.people, ...party.talkers]) {
        taken.push(p.pose)
        people++
      }
      break
    }
  }
  return placed
}
