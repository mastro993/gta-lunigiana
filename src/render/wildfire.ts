/**
 * The wildfires' flames and smoke: tongues of fire licking up all over each burning cell
 * (src/sim/wildfire.ts), as high as its land cover burns, and dark smoke leaning off on the wind.
 * Each tongue's place and moment come from its cell and the sim time alone, so the fire holds still
 * while the game is paused and looks the same however often it is drawn. What burns and has burnt
 * under them is `render/sky/burns`. There is no light: the burnt ground glows. Host state for the
 * page's life.
 *
 * @module render/wildfire
 */
import {
  type BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
} from "three"

import { hash01 } from "../sim/hash.ts"
import { STEP } from "../sim/index.ts"
import { VIEW_REACH } from "../sim/view.ts"
import { type Fire, FIRE_CELL, flamesAt, middleOf, MOST_BURNING } from "../sim/wildfire.ts"
import { along, fireMaterial, HOT } from "./fire.ts"
import { terrainY } from "./ground.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { burntBy } from "./sky/burns.ts"
import { puffMaterial, type PuffLook, Smoke } from "./smoke.ts"

/** Tongues a cell burns with, how long each licks up (s), how wide it is over its height, and how far its tip leans for each m/s of wind, m a metre. */
const TONGUES = { count: 12, turn: [0.45, 1], wide: [0.17, 0.3], leans: 0.09 } as const
/** A tongue lets go of the ground this far through its lick, and goes up as it shrinks away. */
const LETS_GO = 0.55
/** Puffs a second a cell gives off, and how high over the ground they leave, as a share of its flames. */
const SMOKES = { rate: 0.7, from: 0.8, most: 420 } as const
const PUFF: PuffLook = {
  drift: [0.1, 0.5],
  rise: [1.6, 2.8],
  life: [2.5, 5],
  size: [0.8, 1.9],
  scatter: FIRE_CELL / 2,
}
/** Share of the wind's speed the smoke goes at. */
const CARRIED = 0.7
const SOOT = [PALETTE.cobbleDark, PALETTE.stoneDark, PALETTE.stoneGrey] as const

/** What a tongue's colours are multiplied by as it goes out. */
const EMBER = new Color(0.8, 0.45, 0.3)

const matrix = new Matrix4(),
  at = new Vector3(),
  turn = new Quaternion(),
  size = new Vector3(),
  up = new Vector3(0, 1, 0),
  tint = new Color()

/** A tongue of flame, 1 m high and 1 m in radius, standing on its foot, its tip bent over: each face yellow at the foot, orange, red at the tip. */
const tongueShape = ((): BufferGeometry => {
  const shape = new LatheGeometry(
      [
        [0.45, 0],
        [1, 0.2],
        [0.62, 0.55],
        [0, 1],
      ].map(([r, y]) => new Vector2(r, y)),
      5,
    ).toNonIndexed(),
    spots = shape.getAttribute("position"),
    colours: Array<number> = []
  for (let v = 0; v < spots.count; v++) spots.setX(v, spots.getX(v) + 0.7 * spots.getY(v) ** 2)
  for (let v = 0; v < spots.count; v += 3) {
    const middle = (spots.getY(v) + spots.getY(v + 1) + spots.getY(v + 2)) / 3
    along(HOT, 1.05 * middle - 0.08 + 0.25 * (hash01(v) - 0.5), tint)
    for (let k = 0; k < 3; k++) colours.push(...tint)
  }
  return shape.setAttribute("color", new Float32BufferAttribute(colours, 3))
})()

type Burning = Fire["burning"][number]
/** A burning cell's tongues: each one's foot in three space (x, y, z), and how high its flames stand, m. */
interface Hearth {
  readonly feet: Float64Array
  readonly high: number
}

/** Every wildfire in view. */
export class WildfireView {
  readonly flames = new InstancedMesh(tongueShape, fireMaterial, MOST_BURNING * TONGUES.count)
  private readonly smoke: Smoke
  private readonly random: () => number
  /** By cell, for as long as it burns. */
  private hearths = new Map<Burning, Hearth>()
  private last: number | undefined

  constructor(random: () => number = Math.random) {
    this.random = random
    this.smoke = new Smoke(random, SMOKES.most, false, puffMaterial(0.55))
    this.flames.instanceMatrix.setUsage(DynamicDrawUsage)
    this.flames.setColorAt(0, tint)
    this.flames.count = 0
    this.flames.frustumCulled = false // spread round the player
    this.flames.renderOrder = DRAW_ORDER.flames
  }

  get meshes(): ReadonlyArray<InstancedMesh> {
    return [this.smoke.mesh, this.flames]
  }

  /** Burns `fire` at sim time `now` (s) round the player at map `player`, in `wind` (m/s, map). */
  update(
    fire: Fire,
    player: { readonly x: number; readonly y: number } | undefined,
    wind: { readonly x: number; readonly y: number },
    now: number,
  ): void {
    const dt = this.last === undefined ? 0 : Math.min(0.25, Math.max(0, now - this.last)),
      step = now / STEP.dt,
      hearths = new Map<Burning, Hearth>()
    this.last = now
    let n = 0
    for (const cell of fire.burning) {
      const x = middleOf(cell.i),
        y = middleOf(cell.j)
      if (player === undefined || Math.hypot(x - player.x, y - player.y) > VIEW_REACH) continue
      if (step < cell.lit || step >= cell.out) continue
      const hearth = this.hearths.get(cell) ?? hearthOf(cell)
      hearths.set(cell, hearth)
      const [, glow] = burntBy(cell, step)
      for (let k = 0; k < TONGUES.count; k++) this.tongue(n++, cell, hearth, k, glow, wind, now)
      for (let due = Math.floor(SMOKES.rate * glow * dt + this.random()); due > 0; due--)
        this.smoke.puff(
          x,
          hearth.feet[1]! + SMOKES.from * hearth.high,
          -y,
          now,
          SOOT[Math.floor(this.random() * SOOT.length)]!,
          PUFF,
          CARRIED * wind.x,
          -CARRIED * wind.y,
        )
    }
    this.hearths = hearths
    this.smoke.update(now)
    if (n === 0 && this.flames.count === 0) return
    this.flames.count = n
    this.flames.instanceMatrix.needsUpdate = true
    this.flames.instanceColor!.needsUpdate = true
  }

  /** Tongue `k` of `cell` at sim time `now`, as instance `n`: it licks up, leans downwind and shrinks away, each time anew. */
  private tongue(
    n: number,
    { i, j }: Burning,
    { feet, high }: Hearth,
    k: number,
    glow: number,
    wind: { readonly x: number; readonly y: number },
    now: number,
  ): void {
    const own = hash01(i * 16 + k, j),
      lasts = TONGUES.turn[0] + (TONGUES.turn[1] - TONGUES.turn[0]) * own,
      turns = now / lasts + 7 * own,
      u = turns % 1,
      lick = hash01(i * 16 + k, j, Math.floor(turns) % 4096),
      // How tall this lick is, of the cell's flames: a few stand over the rest.
      tall = high * glow * (0.3 + 0.9 * lick * lick),
      loose = Math.max(0, u - LETS_GO) / (1 - LETS_GO),
      stands = tall * Math.min(1, 0.35 + 1.6 * u) * (1 - loose),
      wide = tall * (TONGUES.wide[0] + (TONGUES.wide[1] - TONGUES.wide[0]) * own) * (1 - loose),
      rise = 0.75 * tall * loose
    at.set(
      feet[3 * k]! + wind.x * TONGUES.leans * rise,
      feet[3 * k + 1]! - 0.05 + rise,
      feet[3 * k + 2]! - wind.y * TONGUES.leans * rise,
    )
    turn.setFromAxisAngle(up, 6.28 * lick)
    matrix.compose(at, turn, size.set(wide, stands, wide))
    // Its tip leans downwind.
    const e = matrix.elements
    e[4] += wind.x * TONGUES.leans * stands
    e[6] -= wind.y * TONGUES.leans * stands
    this.flames.setMatrixAt(n, matrix)
    this.flames.setColorAt(n, tint.setScalar(1).lerp(EMBER, loose))
  }
}

/** Where a cell's tongues stand, on the ground as it is drawn. */
const hearthOf = ({ i, j }: Burning): Hearth => {
  const feet = new Float64Array(3 * TONGUES.count)
  for (let k = 0; k < TONGUES.count; k++) {
    // Strewn over a 4 by 3 grid of it, so none of the cell is bare.
    const x = (i + ((k % 4) + hash01(i * 16 + k, j, 1)) / 4) * FIRE_CELL,
      y = (j + (Math.floor(k / 4) + hash01(i * 16 + k, j, 2)) / 3) * FIRE_CELL
    feet.set([x, terrainY(x, y), -y], 3 * k)
  }
  return { feet, high: flamesAt(middleOf(i), middleOf(j)) }
}
