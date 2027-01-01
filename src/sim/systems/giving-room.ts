/**
 * How a traffic driver goes round the people walking along a bridge: they keep inside its railings, where the lane leaves them no
 * room, so it drives nearer the middle while nothing comes the other way, slowly where the gap stays tight.
 *
 * @module systems/giving-room
 */
import type { Vec2 } from "@typeonce/ritmo-math"

import { alongLane, atBridge, laneOf, type Step } from "../route.ts"
import { KNOCK_SPEED } from "../tuning.ts"
import { DANGER } from "./senses.ts"

/** The gap a driver leaves someone it goes round, body to body, m: a little more than makes them jump aside (`DANGER`). */
const ROOMY = DANGER.brush + 0.05
/** The least it goes round them with, m (TUNED): more than the braking cone's clearance (0.15 m), for the sway. */
const TIGHT = 0.25
/** Where it leaves them less than `DANGER`'s brush it goes by at this speed, m/s, too slow to knock them down or scare them, reached at SLOWING m/s per metre. */
const CREEP = KNOCK_SPEED * 0.9
const SLOWING = 0.5
/** How far ahead a driver looks for something coming the other way, m. */
const ONCOMING = 50
/** It holds the line it goes round them on until its tail is this far past them, and from as far before its nose reaches them, m. */
const BESIDE = 2

/** Something on the road, as half its length and half its width, m. */
interface Body extends Vec2.Vec2 {
  readonly long: number
  readonly wide: number
}

/** A driver: its body, half its length and half its width, m, how far right of the middle it drives and how far down its way, m. */
interface Driver {
  readonly long: number
  readonly wide: number
  readonly side: number
  readonly along: number
}

/**
 * How far right of the middle at `most`, m, and how fast a driver on `way` with `onward` next goes round whichever of the `walkers`
 * is at a bridge within `reach` m ahead; `undefined` with nobody there, or where that would take it over the middle or leave
 * somebody, or what is `oncoming`, less than `TIGHT`: it waits behind them on its own line.
 */
export const roomFor = (
  { long, wide, side, along: here }: Driver,
  way: Step,
  onward: Step,
  reach: number,
  walkers: ReadonlyArray<Body>,
  oncoming: () => ReadonlyArray<Body>,
): { readonly most?: number; readonly speed?: number } | undefined => {
  const lanes = [way, onward].map((step) => ({ step, lane: laneOf(step.edge, step.forward) }))
  const placed = (bodies: ReadonlyArray<Body>, far: number) =>
    bodies.flatMap((body) => {
      let from = -here
      for (const { step, lane } of lanes) {
        const along = alongLane(lane, body.x, body.y),
          ahead = from + along,
          off = (body.x - lane.x) * lane.rx + (body.y - lane.y) * lane.ry
        from += lane.length
        if (along >= 0 && along <= lane.length && ahead >= -long - BESIDE && ahead <= far)
          return [{ step, along, ahead, off, wide: body.wide }]
      }
      return []
    })
  const near = placed(walkers, reach).filter(({ step, along }) => atBridge(step, along))
  if (near.length === 0) return undefined
  let room = side
  for (const { off, wide: half } of near)
    if (off > side) room = Math.min(room, off - half - wide - ROOMY)
  room = Math.max(0, room)
  const beside = near.some(({ ahead }) => ahead < long + BESIDE)
  const fits =
    near.every(({ off, wide: half }) => Math.abs(off - room) - half - wide >= TIGHT) &&
    (room === side ||
      beside ||
      placed(oncoming(), ONCOMING).every(
        ({ off, wide: half }) => room - off - half - wide >= TIGHT,
      ))
  if (!fits) return undefined
  const tight = near
    .filter(({ off, wide: half }) => Math.abs(off - room) - half - wide < DANGER.brush)
    .map(({ ahead }) => CREEP + SLOWING * Math.max(0, ahead - long - BESIDE))
  return {
    ...(room < side ? { most: room } : {}),
    ...(tight.length > 0 ? { speed: Math.min(...tight) } : {}),
  }
}
