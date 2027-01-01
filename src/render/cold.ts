/**
 * What people and engines leave in the cold (the graphics settings' Weather detail): from Low, a
 * footprint at each step where a foot sinks into the snow (the sim's `snowyUnderfoot`, the measure
 * the crunch of the steps takes), in a third ring of the tyre marks' program, so a crowd never
 * evicts a skid mark or a snow track; at High, also pale vapour in air at 7 °C or colder, trailing
 * from a running engine's tailpipe and puffed out at each breath by the people in view, a pool of
 * puffs of its own in the smoke's program. The effects host feeds both each frame (`DrawEffects`);
 * Off hides both and feeds neither. Host state for the page's life: nothing loads a save in the
 * browser.
 *
 * @module render/cold
 */
import { Vector3 } from "three"

import { VEHICLES, type VehicleModel } from "../sim/vehicles.ts"
import type { VehicleNode } from "./actors.ts"
import { linear } from "./geometry.ts"
import type { WeatherDetail } from "./graphics.ts"
import { zOf } from "./ground.ts"
import { type MarkPoint, Marks } from "./marks.ts"
import { PALETTE } from "./palette.ts"
import { type PersonNode, type Stride, strideOf } from "./people.ts"
import { type PuffLook, puffMaterial, Smoke } from "./smoke.ts"

/** The air (°C) from which an engine's exhaust and people's breath show, and under (TUNED). */
const COLD = 7

/**
 * A footprint (TUNED by eye): `long` and `wide` of the person's height, laid `ahead` of them, where
 * the foot comes down in the drawn step, and `aside` of their middle; the slush rut's colour at `alpha`.
 */
const PRINT = { long: 0.24, wide: 0.11, ahead: 0.1, aside: 0.075, alpha: 0.7 } as const
const DENT = [...linear(PALETTE.snowRut), PRINT.alpha] as const
/**
 * The ground drawn under a foot lies at most this far over or under it, m; farther, there is none to print: a bridge's walkers
 * keep to a verge past the edge of the slab drawn under them.
 */
const UNDERFOOT = 0.3

/**
 * Exhaust (TUNED by eye): `idle` puffs a second standing, one more each `every` m rolled up to `most` a second, each leaving
 * the tailpipe backward at `back` m/s and torn apart the sooner the faster the vehicle goes, in half the time at `torn` m/s: a
 * wisp behind a waiting car, a few loose puffs behind a fast one, never a line down the road. Standing, no second holds more than
 * 3 puffs however unevenly they come (`UNEVEN`), so no texel behind a waiting car flickers faster than WCAG 2.3.1 lets it.
 */
const EXHAUST = { idle: 2, every: 1.6, most: 6, back: 0.8, torn: 8 } as const
const EXHAUST_LOOK: PuffLook = {
  drift: [0, 0.12],
  rise: [0.2, 0.45],
  life: [1.4, 2.2],
  size: [0.28, 0.45],
  scatter: 0.05,
}
/** Breath (TUNED by eye): one puff a breath, `calm` breaths a second and `running`, blown `ahead` at so many m/s. */
const BREATH = { calm: 0.4, running: 0.8, ahead: 0.35 } as const
const BREATH_LOOK: PuffLook = {
  drift: [0, 0.06],
  rise: [0.08, 0.2],
  life: [1.1, 1.6],
  size: [0.2, 0.3],
  scatter: 0.02,
}
/** How much of the wind carries the vapour off: it hangs low, by the body it leaves. */
const CARRIED = 0.4
/** How much of what is behind a puff of vapour it hides. */
const OPACITY = 0.55
/** How unevenly one body's puffs follow each other, a share of the time between two. */
const UNEVEN = 0.6
/** Puffs of vapour in the air at most: about 20 cars on the move and a crowd of 60. */
const VAPOUR = 256

/** Where a model's exhaust leaves it, in its mesh's frame (forward, up from the ground, right; m): under the tail on the right, but for the tractor's stack by the cab's pillar. */
const tailpipe = (model: VehicleModel): readonly [number, number, number] =>
  model === "tractor"
    ? [-0.05, 2.5, 0.58]
    : [-VEHICLES[model].length / 2, 0.35, VEHICLES[model].width * 0.3]

/** The cold round the player, one frame: the air's temperature (°C) at a height (m a.s.l.), the wind (m/s, map x east, y north), whether a foot sinks into snow on the ground nearest `level`, that ground's height, and whether water stands over `floor`. */
export interface ColdAir {
  readonly celsius: (z: number) => number
  readonly wind: { readonly x: number; readonly y: number }
  readonly snowy: (x: number, y: number, level: number) => boolean
  readonly ground: (x: number, y: number, level: number) => number
  readonly flooded: (x: number, y: number, floor: number) => boolean
}

const from = new Vector3()
const vapour = puffMaterial(OPACITY)

/** The footprints in the snow, and the exhaust and breath in the cold, of the people and vehicles in view. */
export class Cold {
  readonly prints = new Marks()
  readonly vapour: Smoke
  private readonly random: () => number
  private level: WeatherDetail = "off"
  /** What each engine and person owes of its next puff, 0 to 1. */
  private readonly owed = new WeakMap<object, number>()
  /** Each person's stride as last seen: a step more at the same gait lays a print. */
  private readonly strides = new WeakMap<PersonNode, Stride>()

  constructor(random: () => number = Math.random) {
    this.random = random
    this.vapour = new Smoke(random, VAPOUR, true, vapour)
    this.detail("off")
  }

  /** The Weather detail level (graphics settings): Off hides and feeds neither, Low the footprints, High the exhaust and breath too. */
  detail(level: WeatherDetail): void {
    this.level = level
    this.prints.mesh.visible = level !== "off"
    this.vapour.mesh.visible = level === "high"
  }

  /** The exhaust of `node`'s running engine at `speed` m/s over `dt` s up to sim time `now` (s), from its tailpipe as placed this frame; none from a pipe under water. */
  exhaust(node: VehicleNode, speed: number, air: ColdAir, now: number, dt: number): void {
    if (this.level !== "high" || air.celsius(zOf(node.position.y)) > COLD) return
    const rate = Math.min(EXHAUST.most, EXHAUST.idle + Math.abs(speed) / EXHAUST.every),
      torn = 1 + Math.abs(speed) / EXHAUST.torn,
      [min, max] = EXHAUST_LOOK.life
    for (let n = this.due(node, rate * dt); n > 0; n--) {
      node.body.updateWorldMatrix(true, false)
      from.set(...tailpipe(node.model)).applyMatrix4(node.body.matrixWorld)
      if (air.flooded(from.x, -from.z, zOf(from.y))) return
      const look = { ...EXHAUST_LOOK, life: [min / torn, max / torn] as const }
      this.puff(look, -EXHAUST.back, node.rotation.y, air, now)
    }
  }

  /**
   * What the person of `node`, as placed this frame, leaves over `dt` s up to sim time
   * `now` (s): a footprint at a step into snow, none wading, and breath in the cold, none once dead or from a mouth under water.
   */
  person(node: PersonNode, air: ColdAir, now: number, dt: number): void {
    if (this.level === "off") return
    const level = zOf(node.position.y),
      // Hidden at the wheel: no step until they are out on their feet again.
      stride = node.visible ? strideOf(node) : undefined,
      last = this.strides.get(node)
    if (stride === undefined) this.strides.delete(node)
    else {
      this.strides.set(node, stride)
      if (stride.gait === last?.gait && stride.steps !== last.steps && !node.wet)
        this.print(node, stride.steps, level, air, now)
    }
    if (this.level !== "high" || !node.visible || node.dead || air.celsius(level) > COLD) return
    const rate = stride?.gait === "run" ? BREATH.running : BREATH.calm
    for (let n = this.due(node, rate * dt, node.phase); n > 0; n--) {
      node.body.updateWorldMatrix(true, false)
      from.set(node.mouth.x, node.mouth.y, 0).applyMatrix4(node.body.matrixWorld)
      if (air.flooded(from.x, -from.z, zOf(from.y))) return
      this.puff(BREATH_LOOK, node.lying ? 0 : BREATH.ahead, node.rotation.y, air, now)
    }
  }

  /** Fades the prints and moves the puffs to sim time `now` (s). */
  update(now: number): void {
    this.prints.update(now)
    this.vapour.update(now)
  }

  /** The whole puffs `who` is due with `more` on top of what it owed (`first` the first time), keeping the rest, a little more or less after a puff (`UNEVEN`). */
  private due(who: object, more: number, first = 0): number {
    const owed = (this.owed.get(who) ?? first) + more
    if (owed < 1) this.owed.set(who, owed)
    else this.owed.set(who, (owed % 1) + (this.random() - 0.5) * UNEVEN)
    return Math.floor(owed)
  }

  /** One puff at `from`, blown along `angle` (map heading) at `speed` m/s and off on the wind. */
  private puff(look: PuffLook, speed: number, angle: number, { wind }: ColdAir, now: number): void {
    this.vapour.puff(
      from.x,
      from.y,
      from.z,
      now,
      PALETTE.marbleWhite,
      look,
      Math.cos(angle) * speed + wind.x * CARRIED,
      -Math.sin(angle) * speed - wind.y * CARRIED,
    )
  }

  /** The print of step `steps` of `node` on the ground nearest `level`, where the foot that is forward comes down: the left on an even one. */
  private print(node: PersonNode, steps: number, level: number, air: ColdAir, now: number): void {
    const h = node.height,
      c = Math.cos(node.rotation.y),
      s = Math.sin(node.rotation.y),
      left = (steps % 2 === 0 ? 1 : -1) * PRINT.aside * h,
      x = node.position.x - left * s,
      y = -node.position.z + left * c
    const at = (ahead: number): MarkPoint => {
      const px = x + ahead * c,
        py = y + ahead * s
      return { x: px, y: py, z: air.ground(px, py, level), colour: DENT, time: now }
    }
    const heel = at(PRINT.ahead * h),
      toe = at((PRINT.ahead + PRINT.long) * h)
    // Steeper than 45° between them is no slope: the toe hangs over an edge, as a bridge's.
    if (
      Math.abs(heel.z - level) > UNDERFOOT ||
      Math.abs(toe.z - heel.z) > PRINT.long * h ||
      !air.snowy(heel.x, heel.y, level)
    )
      return
    this.prints.stamp(heel, toe, PRINT.wide * h)
  }
}
