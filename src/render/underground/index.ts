/**
 * What the player sees of a tunnel they are in: the hill over it gone and the inside of the earth
 * shown, cut level just over the tunnel, which runs through it as an open trench (`render/underground/
 * section`, `earth`). The section comes down through the hill from a little before the player is in
 * and goes back up once they are out.
 *
 * @module render/underground
 */
import { type Mesh, Vector3 } from "three"

import type { InBore } from "../../sim/map/ground-model.ts"
import { boreAt } from "../../sim/map/ground.ts"
import { zOf } from "../ground.ts"
import { earthMesh } from "./earth.ts"
import { type BoreAt, type BoreLine, boreLine, roadBore } from "./line.ts"
import { RAIL_HALF, railBore, railBoreAt, tracksBeside } from "./rail-bore.ts"
import { fillSection, REACH, SECTION_UNIFORMS, type Spared, sectionSpares } from "./section.ts"

/** The section opens this many seconds before the player comes to a tunnel's mouth, at their speed, and at least `least` m before it, `most` at most. */
const AHEAD = { seconds: 2.5, least: 6, most: 80 } as const
/** The section comes down, and goes back up, in this many seconds. */
const SWEEP = 0.45
/** It stays this many seconds after the player was last in the tunnel or coming to it. */
const HOLD = 0.5
/** The field is worked out again once the player is this far from its middle, m. */
const MOVE = 16
/** How many of its rows of blocks the field is worked out by a frame, of 16: about 0.6 ms, done in 8 frames. */
const ROWS = 2
/** The player is on the line the field was worked out for within this of it, m. */
const ON_LINE = 3

/** A player in the tunnel holds the section back by nothing. */
const ALL: Spared = { lift: 0, beside: Number.POSITIVE_INFINITY, out: Number.POSITIVE_INFINITY }

/** The player as the view follows them: where they are drawn (map x and y, feet in render y), how tall they are and how far they reach either side of their middle, m, which way they go (a unit, undefined until they move) and how fast, m/s. */
export interface Walker {
  readonly x: number
  readonly y: number
  readonly feet: number
  readonly height: number
  readonly reach: number
  readonly heading: readonly [number, number] | undefined
  readonly speed: number
  /** Whether they drive a train: its tunnels are the railway's. */
  readonly rail: boolean
}

/** The section's host state: how far it has come down and the tunnel it is cut for. */
export class Underground {
  /** The cut earth, for the scene. */
  readonly earth: Mesh = earthMesh()
  /** How far the section has come down, 0 (there is none) … 1. */
  open = 0
  /** The tunnel's line, and the other tracks' through it. */
  private lines: ReadonlyArray<BoreLine> = []
  /** The field being worked out for them, until it is whole. */
  private work: Generator<void, number> | undefined = undefined
  /** Whether the field shown is one of this tunnel's: the section waits for its first. */
  private ready = false
  private middle: readonly [number, number] = [Number.NaN, Number.NaN]
  /** How far the terrain stands over the section at most, m: from where it comes down. */
  private high = 0
  private seenAt = Number.NEGATIVE_INFINITY
  /** How far outside the walls the trench reaches as shown, m, beside the tunnel and out of its mouth. */
  private beside = 0
  private out = 0
  /** Under the player's middle and their two ends. */
  private readonly feet = [new Vector3(), new Vector3(), new Vector3()] as const

  /** Follows the player at sim time `now`, `dt` s after the last frame, seen along `back` (toward the camera): whether they are in a tunnel. At once when `reduced`. */
  follow(at: Walker, back: Vector3, now: number, dt: number, reduced: boolean): boolean {
    if (now < this.seenAt) this.seenAt = Number.NEGATIVE_INFINITY
    const look = Math.min(AHEAD.most, Math.max(AHEAD.least, at.speed * AHEAD.seconds)),
      inBore = at.rail ? railBoreAt : boreAt,
      met = (at.rail ? railBore : roadBore)(
        at.x,
        at.y,
        zOf(at.feet),
        at.heading ?? [0, 0],
        at.heading === undefined ? 0 : look,
      )
    if (met !== undefined) {
      this.seenAt = now
      this.cut(at, met, inBore)
    }
    this.goOn()
    const inside = inBore(at.x, at.y, zOf(at.feet)) !== undefined,
      spared = inside || !this.ready ? ALL : this.spared(at, back),
      // Who stands on the hill over the section is on a road over the tunnel, not on the way into it.
      to = this.ready && now - this.seenAt < HOLD && spared.lift === 0 ? 1 : 0
    this.open = reduced
      ? to
      : this.open + Math.sign(to - this.open) * Math.min(Math.abs(to - this.open), dt / SWEEP)
    if (this.open === 0 && now - this.seenAt >= HOLD) this.forget()
    this.show(spared, inside, reduced ? Number.POSITIVE_INFINITY : dt)
    return inside
  }

  /** What keeps the player and the ground under them drawn while they are outside the tunnel: on a road that comes down to it, over it or before it. */
  private spared({ x, y, feet, height, reach, heading }: Walker, back: Vector3): Spared {
    const [hx, hy] = heading ?? [0, 0]
    this.feet.forEach((foot, i) =>
      foot.set(x + hx * reach * (i - 1), feet, -(y + hy * reach * (i - 1))),
    )
    return sectionSpares(this.feet, height, back)
  }

  /** Takes the section away at once. */
  shut(): void {
    this.open = 0
    this.seenAt = Number.NEGATIVE_INFINITY
    this.forget()
    this.show(ALL, false, Number.POSITIVE_INFINITY)
  }

  private forget(): void {
    this.lines = []
    this.work = undefined
    this.ready = false
  }

  /** Works on at the field, ROWS a frame. */
  private goOn(): void {
    for (let i = 0; i < ROWS && this.work !== undefined; i++) {
      const step = this.work.next()
      if (step.done !== true) continue
      this.high = step.value
      this.ready = true
      this.work = undefined
    }
  }

  /** Works the field out for the tunnel met at `met`, read by `at`, unless the one there still serves the player; one of this tunnel being worked out is finished first, as at a low frame rate they go MOVE m in fewer frames than it takes. */
  private cut({ x, y, rail }: Walker, met: InBore, at: BoreAt): void {
    const [mx, my] = this.middle,
      [own] = this.lines
    if (
      own !== undefined &&
      holds(own, met) &&
      (this.work !== undefined || Math.hypot(x - mx, y - my) < MOVE)
    )
      return
    const { left, right } = rail
      ? tracksBeside(met.x, met.y, met.floor, met.ux, met.uy)
      : { left: undefined, right: undefined }
    this.lines = [met, left, right]
      .filter((track) => track !== undefined)
      .map((track) => boreLine(track, at, REACH + MOVE, rail ? RAIL_HALF : undefined))
    this.middle = [x, y]
    this.work = fillSection(this.lines, x, y)
  }

  /**
   * Shows the section as far down, and its trench as wide, as it has come and the player outside lets it
   * (`Spared`): at once where that holds the trench back, over a good part of SWEEP as it lets go. What
   * stands out of the mouth goes before the trench only while the player is `inside`: the road to it stays.
   */
  private show({ lift, beside, out }: Spared, inside: boolean, dt: number): void {
    const shut = (1 - this.open) ** 2,
      half = this.lines[0]?.half ?? 0,
      closed = -0.15 - half,
      wide = -0.15 - half * shut,
      // Faster than the section's own opening, which goes at `2 * half / SWEEP` at most.
      step = (2 * (half + 1) * dt) / SWEEP,
      toward = (from: number, to: number) => from + Math.max(-step, Math.min(step, to - from)),
      none = this.open === 0
    this.beside = none ? closed : Math.min(toward(this.beside, wide), beside)
    this.out = none ? closed : Math.min(toward(this.out, inside ? wide : closed), out)
    SECTION_UNIFORMS.uSectionOpen.value.set(
      none ? -1 : Math.max(this.high * shut, lift),
      this.beside,
      this.out,
    )
    this.earth.visible = !none
  }
}

/** Whether `met` lies on `line`, on its level. */
const holds = ({ pts }: BoreLine, met: InBore): boolean => {
  for (let k = 0; k < pts.length; k += 3)
    if (
      Math.hypot(pts[k]! - met.x, pts[k + 1]! - met.y) < ON_LINE &&
      Math.abs(pts[k + 2]! - met.floor) < ON_LINE
    )
      return true
  return false
}
