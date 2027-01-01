/**
 * Ambient life, a graphics switch (on from Medium): the small life round the player, two pools the
 * effects host makes at start and `DrawEffects` feeds each frame while the switch is on: the
 * falling leaves (`leaves`) and the fireflies (`fireflies`). Off, both are emptied and hidden and
 * nothing is worked out for them; turned on, the fireflies show at once for the last frame's player,
 * so the frame behind the paused settings shows them, and the leaves start falling with play. Their
 * pieces move by sim time, so they hang still while the game is paused. Host state for the page's
 * life: nothing loads a save in the browser.
 *
 * @module render/ambient-life
 */
import type { WeatherValue } from "../../sim/index.ts"
import { heightAt } from "../../sim/map/index.ts"
import { romeDay } from "../../sim/sky/calendar.ts"
import type { Air } from "../../sim/sky/climate.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { windAt } from "../../sim/sky/local.ts"
import type { TreeSeason } from "../tree-species.ts"
import { type Firefly, Fireflies, fireflyCells, fireflyNight } from "./fireflies.ts"
import { type LeafTree, Leaves, leafTrees } from "./leaves.ts"

/** How far the player moves before the trees and the firefly cells round them are gathered again, m. */
const MOVE = 4

/** The weather a frame reads: the regime's rain or snow and wind. */
type LifeWeather = Pick<WeatherValue, "precip" | "wind" | "windAngle">

/** One frame's player and weather (`AmbientLife.frame`). */
interface Seen {
  readonly x: number
  readonly y: number
  readonly seconds: number
  readonly weather: LifeWeather
  readonly air: Air
  readonly now: number
}

/** The falling leaves and the fireflies round the player. */
export class AmbientLife {
  readonly leaves: Leaves
  readonly fireflies = new Fireflies()
  private readonly reduced: () => boolean
  private on = false
  /** Each tree near the player's season by id, kept between gatherings. */
  private readonly seasons = new Map<number, TreeSeason | null>()
  /** The last frame's player and weather, on or off: what the fireflies show for as the switch turns on. */
  private seen: Seen | undefined
  /** What was gathered last: where, on which Rome day, whether it was the fireflies' night, and the trees and cells found. */
  private gathered:
    | {
        readonly x: number
        readonly y: number
        readonly day: number
        readonly night: boolean
        readonly trees: ReadonlyArray<LeafTree>
        readonly cells: ReadonlyArray<Firefly>
      }
    | undefined

  /** `reduced` says, each frame, whether the player asks for less motion (the fireflies glow steadily). */
  constructor(reduced: () => boolean, random: () => number = Math.random) {
    this.reduced = reduced
    this.leaves = new Leaves(random)
    this.show(false)
  }

  /**
   * The Ambient life switch (graphics settings). Off empties and hides both pools and feeds neither.
   * On shows them and, after a frame has run, flies the fireflies for its player at once.
   */
  show(on: boolean): void {
    this.on = on
    this.leaves.mesh.visible = on
    this.fireflies.points.visible = on
    if (!on) {
      this.leaves.clear()
      this.fireflies.clear()
      this.gathered = undefined
      return
    }
    const seen = this.seen
    if (seen === undefined) return
    const z = heightAt(seen.x, seen.y)
    this.fireflies.update(
      this.gather(seen, z, windAt(seen.weather, z)).cells,
      seen.now,
      this.reduced(),
    )
  }

  /**
   * One frame for the player at map (x, y) at game time `seconds` (UTC s) under `weather` and `air`
   * (`airAt`, as `DrawEffects` has it), at sim time `now` (s): the leaves the trees near them give
   * off, and the fireflies' cells, gathered again once the player has moved `MOVE` m, the Rome day
   * has changed or the fireflies' night has begun or ended.
   */
  frame(x: number, y: number, seconds: number, weather: LifeWeather, air: Air, now: number): void {
    const seen = { x, y, seconds, weather, air, now }
    this.seen = seen
    if (!this.on) return
    const z = heightAt(x, y),
      wind = windAt(weather, z),
      { trees, cells } = this.gather(seen, z, wind)
    this.leaves.emit(trees, wind, now, seen)
    this.fireflies.update(cells, now, this.reduced())
  }

  /** Moves the leaves to sim time `now` (s). */
  update(now: number): void {
    if (this.on) this.leaves.update(now)
  }

  /** The trees and the firefly cells round the player `seen` at `z` m a.s.l. in `wind` (m/s there), gathered again only when they may have changed. */
  private gather(
    { x, y, seconds, weather, air }: Seen,
    z: number,
    wind: { readonly x: number; readonly y: number },
  ): { readonly trees: ReadonlyArray<LeafTree>; readonly cells: ReadonlyArray<Firefly> } {
    const day = romeDay(seconds).day,
      night = fireflyNight(seconds, { precip: weather.precip, wind, air }, z),
      last = this.gathered
    if (
      last !== undefined &&
      Math.hypot(x - last.x, y - last.y) < MOVE &&
      day === last.day &&
      night === last.night
    )
      return last
    this.gathered = {
      x,
      y,
      day,
      night,
      trees: leafTrees(x, y, seasonOn(seconds), this.seasons),
      cells: night ? fireflyCells(x, y, seconds) : [],
    }
    return this.gathered
  }
}
