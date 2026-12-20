/**
 * Ambient life, a graphics switch (on from Medium): the small life round the player, two pools the
 * effects host makes at start and `DrawEffects` feeds each frame while the switch is on: the
 * falling leaves (`leaves`) and the fireflies (`fireflies`). Off, both hide and nothing is worked
 * out for them. Their pieces move by sim time, so they hang still while the game is paused. Host
 * state for the page's life: nothing loads a save in the browser.
 *
 * @module render/ambient-life
 */
import type { WeatherValue } from "../../sim/index.ts"
import { heightAt } from "../../sim/map/index.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { windAt } from "../../sim/sky/local.ts"
import type { TreeSeason } from "../trees.ts"
import { type Firefly, Fireflies, fireflyCells, fireflyNight } from "./fireflies.ts"
import { type LeafTree, Leaves, leafTrees } from "./leaves.ts"

/** How far the player moves before the trees and the firefly cells round them are gathered again, m. */
const MOVE = 4

/** The falling leaves and the fireflies round the player. */
export class AmbientLife {
  readonly leaves: Leaves
  readonly fireflies = new Fireflies()
  private readonly reduced: () => boolean
  private on = false
  /** Each tree near the player's season by id, kept between gatherings. */
  private readonly seasons = new Map<number, TreeSeason | null>()
  /** What was gathered last: where, at which game minute, whether it was the fireflies' night, and the trees and cells found. */
  private gathered:
    | {
        readonly x: number
        readonly y: number
        readonly minute: number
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

  /** The Ambient life switch (graphics settings): off hides both pools and feeds neither. */
  show(on: boolean): void {
    this.on = on
    this.leaves.mesh.visible = on
    this.fireflies.points.visible = on
  }

  /**
   * One frame for the player at map (x, y) at game time `seconds` (UTC s) under `weather`, at sim
   * time `now` (s): the leaves the trees near them give off, and the fireflies' cells, gathered
   * again once the player has moved `MOVE` m, the game minute has changed or the fireflies' night
   * has begun or ended.
   */
  frame(
    x: number,
    y: number,
    seconds: number,
    weather: Pick<WeatherValue, "precip" | "wind" | "windAngle" | "cloud" | "anomaly">,
    now: number,
  ): void {
    if (!this.on) return
    const z = heightAt(x, y),
      minute = Math.floor(seconds / 60),
      night = fireflyNight(seconds, weather, z),
      last = this.gathered
    if (
      last === undefined ||
      Math.hypot(x - last.x, y - last.y) >= MOVE ||
      minute !== last.minute ||
      night !== last.night
    )
      this.gathered = {
        x,
        y,
        minute,
        night,
        trees: leafTrees(x, y, seasonOn(seconds), this.seasons),
        cells: night ? fireflyCells(x, y, seconds) : [],
      }
    const { trees, cells } = this.gathered!
    this.leaves.emit(trees, windAt(weather, z), now)
    this.fireflies.update(cells, now, this.reduced())
  }

  /** Moves the leaves to sim time `now` (s). */
  update(now: number): void {
    if (this.on) this.leaves.update(now)
  }
}
