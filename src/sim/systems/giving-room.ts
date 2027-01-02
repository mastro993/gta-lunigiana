/**
 * How a traffic driver goes round the people walking along a bridge: they keep inside its railings, where the lane leaves them no
 * room, so it drives nearer the middle while nothing comes the other way, slowly where the gap stays tight.
 *
 * @module systems/giving-room
 */
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { roadLevel } from "../map/ground.ts"
import { graph } from "../map/index.ts"
import { ONE_LEVEL } from "../map/kinds.ts"
import type { Level } from "../one-level.ts"
import {
  alongLane,
  atBridge,
  distanceToEdge,
  isTrafficEdge,
  laneOf,
  roadOf,
  type Step,
  straightOn,
} from "../route.ts"
import { KNOCK_SPEED } from "../tuning.ts"
import { DANGER } from "./senses.ts"

/** The gap a driver leaves someone it goes round, body to body, m: a little more than makes them jump aside (`DANGER`). */
const ROOMY = DANGER.brush + 0.05
/** The least it goes round them with, m (TUNED): more than the braking cone's clearance (0.15 m), for the sway. */
const TIGHT = 0.25
/** Where it leaves them less than `DANGER`'s brush it goes by at this speed, m/s, too slow to knock them down or scare them, reached at SLOWING m/s per metre. */
const CREEP = KNOCK_SPEED * 0.9
const SLOWING = 0.5
/**
 * How far a driver looks for people to go round and for something coming the other way, m. A car steps up to 500 m from the player
 * and the host keeps the map's tiles out to 600 m (map/tiles.ts), so the road's level is read at nothing farther off.
 */
const LOOK = 50
/** It holds the line it goes round them on until its tail is this far past them, and from as far before its nose reaches them, m. */
const BESIDE = 2
/** Something comes the other way where its heading is at least this much against the road's (cosine). */
const AGAINST = 0.5

/** Something on the road: where, its heading, half its length and half its width, m, and its level. */
interface Body extends Vec2.Vec2 {
  readonly angle: number
  readonly long: number
  readonly wide: number
  readonly level: Level
}

/** A driver: where it is, half its length and half its width, m, how far right of the middle it drives and how far down its way, m. */
interface Driver extends Vec2.Vec2 {
  readonly long: number
  readonly wide: number
  readonly side: number
  readonly along: number
}

/** Whether `body` stands on the level of `edge`'s road where it is, or off its ribbon. */
const onRoadLevel = (edge: number, { x, y, level }: Body): boolean => {
  const z = typeof level === "number" ? level : level.ground
  return Math.abs((roadLevel(graph.edgeRoad(edge), x, y) ?? z) - z) < ONE_LEVEL
}

/** `way`, `onward` and the ways straight on from there, out to `LOOK` m past `here` m down `way`. */
const waysAhead = (way: Step, onward: Step, here: number): ReadonlyArray<Step> => {
  const ways = [way, onward]
  let left = LOOK + here - graph.edgeLength(way.edge) - graph.edgeLength(onward.edge)
  for (
    let on = straightOn(onward, isTrafficEdge);
    on !== undefined && left > 0;
    on = straightOn(on, isTrafficEdge)
  ) {
    ways.push(on)
    left -= graph.edgeLength(on.edge)
  }
  return ways
}

/**
 * Those of `bodies` from beside the driver, or just behind it, to `reach` m ahead along `ways`, each on the way nearest it: how far
 * down that way, ahead of the driver and right of the middle it is, m.
 */
const placed = <B extends Body>(
  bodies: ReadonlyArray<B>,
  { x, y, long, along: here }: Driver,
  ways: ReadonlyArray<Step>,
  reach: number,
) => {
  const around = bodies.filter((b) => Ops.hypot(b.x - x, b.y - y) < reach)
  if (around.length === 0) return []
  let from = -here
  const lanes = ways.map((step) => {
    const lane = laneOf(step.edge, step.forward)
    from += lane.length
    return { step, lane, start: from - lane.length }
  })
  return around.flatMap((body) => {
    const gap = ({ step }: (typeof lanes)[number]) => distanceToEdge(step.edge, body.x, body.y),
      on = lanes.reduce((best, l) => (gap(l) < gap(best) ? l : best)),
      { step, lane, start } = on,
      along = alongLane(lane, body.x, body.y),
      ahead = start + along
    return ahead < -long - BESIDE || ahead > reach || (on === lanes.at(-1) && along > lane.length)
      ? []
      : [
          {
            body,
            step,
            lane,
            along: Math.max(0, Math.min(lane.length, along)),
            ahead,
            off: (body.x - lane.x) * lane.rx + (body.y - lane.y) * lane.ry,
            half: body.wide,
          },
        ]
  })
}

/**
 * How far right of the middle at `most`, m, and how fast `driver` on `way` with `onward` next goes round whichever of the living
 * `walkers` is at a bridge within `reach` m ahead; `undefined` with nobody there, or where that would take its middle over the road's
 * or leave somebody, or one of the `vehicles` coming the other way, less than `TIGHT`: it waits behind them on its own line.
 */
export const roundWalkers = (
  driver: Driver,
  way: Step,
  onward: Step,
  reach: number,
  walkers: ReadonlyArray<Body & { readonly movesOn: boolean }>,
  vehicles: ReadonlyArray<Body>,
): { readonly most?: number; readonly speed?: number } | undefined => {
  const { long, wide, side, along } = driver
  const near = placed(walkers, driver, [way, onward], Math.min(reach, LOOK)).filter(
    ({ body, step, along: at }) =>
      body.movesOn && atBridge(step, at) && onRoadLevel(step.edge, body),
  )
  if (near.length === 0) return undefined
  let room = side
  for (const { off, half } of near) if (off > side) room = Math.min(room, off - half - wide - ROOMY)
  room = Math.max(0, room)
  const beside = near.some(({ ahead }) => ahead < long + BESIDE)
  const clear = () =>
    placed(vehicles, driver, waysAhead(way, onward, along), LOOK).every(
      ({ body, step, lane, off, half }) =>
        room - off - half - wide >= TIGHT ||
        Math.abs(off) - half > roadOf(step.edge).w / 2 ||
        Ops.cos(body.angle) * lane.dx + Ops.sin(body.angle) * lane.dy > -AGAINST ||
        !onRoadLevel(step.edge, body),
    )
  const fits =
    near.every(({ off, half }) => Math.abs(off - room) - half - wide >= TIGHT) &&
    (room === side || beside || clear())
  if (!fits) return undefined
  const tight = near
    .filter(({ off, half }) => Math.abs(off - room) - half - wide < DANGER.brush)
    .map(({ ahead }) => CREEP + SLOWING * Math.max(0, ahead - long - BESIDE))
  return {
    ...(room < side ? { most: room } : {}),
    ...(tight.length > 0 ? { speed: Math.min(...tight) } : {}),
  }
}
