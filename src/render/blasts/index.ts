/**
 * Car explosions: when a burning wreck blows up (the sim's Explosion event) a blast is drawn in the
 * layers of a real one, each a low-poly shape of its own and none a sprite. A flash, gone in 0.1 s;
 * a fireball of lumpy billows that burns for about a second and cools into its own smoke; a shock
 * wave racing over the ground with a ring of dust after it; earth shot up in streams;
 * burning bits that arc out trailing fire and smoke; sparks that bounce; shards of the
 * car and clods of earth raining down; smoke that stays the longest, off on the wind; and, left
 * behind, a few small fires and a crater. No two are alike: each draws a temper of its own
 * (`render/blasts/temper`). It knocks the camera too (`shake`). There is no light: a
 * PointLight would recompile every lit material's program. Everything ages by sim time, so a blast
 * hangs still while the game is paused. The pools hold `BLASTS_AT_ONCE` blasts in full; past that
 * the oldest pieces give way to a new blast's. Host state for the page's life.
 *
 * @module render/blasts
 */
import { BoxGeometry, type Object3D } from "three"

import type { Surface } from "../../sim/map/surface.ts"
import { fireMaterial, fireShape, HOT, hot } from "../fire.ts"
import { actorMaterial, paint } from "../geometry.ts"
import { DRAW_ORDER } from "../order.ts"
import { PALETTE } from "../palette.ts"
import { type Flight, type Ground, type Range, Shards } from "../shards.ts"
import { between, PUFF } from "../smoke.ts"
import { type Billow, Billows, carried } from "./billows.ts"
import { Flames } from "./flames.ts"
import { Scorch, STEEPEST } from "./scorch.ts"
import { SHAKE, shakeOf } from "./shake.ts"
import { TEMPER, type Temper, temperOf } from "./temper.ts"

/** The flash: a white-hot ball some 9 m across, at its largest within a few frames of the wreck blowing and gone in 0.1 s. */
export const FLASH = {
  count: 7,
  /** How far its balls stand from the blast's middle, m. */
  spread: 1.5,
  drag: 0,
  fall: 0,
  wind: 0,
  life: [0.1, 0.1],
  size: [2.6, 3.4],
  born: 0.4,
  swell: 40,
  heat: [3, 3],
  cool: [0, 0],
  opacity: 1,
  glow: 0,
} as const satisfies Billow & { count: number; spread: number }
/** The fireball: billows flung out and up and stopped short by the air, pale yellow, then orange, then red in the cracks of their own soot. */
const FIREBALL = {
  count: 52,
  speed: [5, 24],
  climb: [0.05, 1.4],
  drag: 6.5,
  fall: -2.2,
  wind: 0.4,
  life: [1, 1.7],
  size: [0.9, 1.75],
  born: 0.35,
  swell: 9,
  heat: [1.25, 1.6],
  cool: [1, 1.5],
  opacity: 1,
  glow: 0,
} as const satisfies Billow & Thrown
/** Smoke: born in the fireball as it burns out, still glowing in its cracks, then rolling up and off on the wind, widening as it thins. */
export const SMOKE = {
  count: 58,
  /** How far from the blast it is born, m, and over which seconds of it. */
  spread: 2.6,
  over: [0.1, 1.5],
  speed: [1.4, 3.6],
  climb: [1, 1.5],
  drag: 0.35,
  fall: 0,
  wind: 0.55,
  life: [4.5, 9],
  size: [1.2, 2.4],
  born: 0.35,
  swell: 0.9,
  heat: [0.12, 0.5],
  cool: [0.25, 0.5],
  opacity: 0.85,
  glow: 0.25,
} as const satisfies Billow & Thrown & { spread: number; over: Range }
/** The shock wave: a thin pale ring of small puffs racing out over the ground to about 9 m. */
export const SHOCK = {
  count: 120,
  speed: [48, 56],
  drag: 5.5,
  fall: 0,
  wind: 0,
  life: [0.32, 0.45],
  size: [0.35, 0.75],
  born: 0.5,
  swell: 8,
  heat: [-1, -1],
  cool: [0, 0],
  opacity: 0.7,
  glow: 0.4,
} as const satisfies Ring
/** The dust ring that follows it: thick puffs rolling out to about 7 m, lit orange by the fire, then hanging and drifting off. */
export const DUST = {
  count: 60,
  speed: [17, 29],
  drag: 3.8,
  fall: -0.25,
  wind: 0.5,
  life: [1.6, 3],
  size: [0.8, 1.5],
  born: 0.35,
  swell: 4,
  heat: [-1, -1],
  cool: [0, 0],
  opacity: 0.8,
  glow: 0.85,
} as const satisfies Ring
/** The earth: streams of clods and dust shot up out of the crater, fat at their foot and thin at their tip, falling back. */
const DIRT = {
  puffs: 12,
  /** A stream's tip's launch speed (m/s), and its foot's as a share of it. */
  speed: [14, 21],
  foot: 0.3,
  climb: [1.05, 1.5],
  /** A stream's width at its tip as a share of its foot's. */
  taper: 0.6,
  drag: 1.1,
  fall: 9.81,
  wind: 0.1,
  life: [1.2, 1.8],
  size: [0.6, 0.9],
  born: 0.6,
  swell: 8,
  heat: [-1, -1],
  cool: [0, 0],
  opacity: 1,
  glow: 0.35,
} as const satisfies Billow & Omit<Thrown, "count"> & { puffs: number; foot: number; taper: number }
/** The burning bits: each arcs out low, leaving a trail of fire that cools into smoke where it was shed. */
const BITS = {
  speed: [13, 20],
  climb: [0.35, 0.95],
  /** Puffs a trail is shed in, over how long (s), and its width at its end as a share of its start's. */
  trail: 22,
  over: 0.62,
  taper: 0.45,
  drag: 0.5,
  fall: -0.7,
  wind: 0.3,
  life: [0.7, 1.3],
  size: [0.45, 0.65],
  born: 0.7,
  swell: 12,
  heat: [1.3, 1.6],
  cool: [1.7, 2.3],
  opacity: 0.99,
  glow: 0,
} as const satisfies Billow & Omit<Thrown, "count"> & { trail: number; over: number; taper: number }
/** Sparks: bright specks flung wide that bounce off the ground as they burn out. */
export const SPARKS = {
  count: 44,
  speed: [6, 17],
  climb: [0.3, 1.4],
  size: [0.07, 0.13],
  spread: 0,
  spin: [0, 0],
  bounces: 2,
  lie: [0, 0.2],
  life: [0.9, 2.2],
  ramp: [hot(PALETTE.marbleWhite), ...HOT],
} as const satisfies Flight & { count: number }
/** Debris: shards of the car thrown up and tumbling, a third in the body's paint and the rest charred, lying where they stop for some seconds. */
export const DEBRIS = {
  count: 24,
  speed: [5, 13],
  climb: [0.7, 1.45],
  size: [0.25, 0.6],
  spread: 0,
  spin: [4, 12],
  bounces: 1,
  lie: [5, 9],
} as const satisfies Flight & { count: number }
/** Clods of earth raining down after it. */
export const CLODS = {
  count: 46,
  speed: [7, 16],
  climb: [0.9, 1.5],
  size: [0.1, 0.3],
  spread: 0,
  spin: [3, 9],
  lie: [5, 9],
} as const satisfies Flight & { count: number }
/** How far from the blast's middle the small fires it leaves burn, m. */
const LEFT_BURNING: Range = [2.3, 3.6]
/** Share of the fireball that goes out in its bursts, the rest every way round, and how wide each burst is, rad. */
const LOBES = { share: 0.72, wide: 0.75 } as const
/** Blasts in the air at once in full: the pools hold this many, and past it the oldest pieces give way. */
export const BLASTS_AT_ONCE = 16

/** A kind of puff thrown every way round: how many, and its launch speed (m/s) and angle over the horizontal (rad). */
interface Thrown {
  readonly count: number
  readonly speed: Range
  readonly climb: Range
}
/** A kind of puff thrown out along the ground in a ring. */
type Ring = Billow & Omit<Thrown, "climb">

/** The most puffs one blast is made of. */
const BILLOWS =
  FLASH.count +
  FIREBALL.count +
  SMOKE.count +
  SHOCK.count +
  DUST.count +
  TEMPER.streams[1] * DIRT.puffs +
  TEMPER.bits[1] * BITS.trail

/** The dust a blast rolls out over each surface: a tyre's, but on the paved ones the earth's under them, not burnt rubber. */
const DUSTS = {
  asphalt: PALETTE.stoneLight,
  stone: PALETTE.stoneLight,
  gravel: PUFF.gravel.hex,
  dirt: PUFF.dirt.hex,
  grass: PALETTE.dirtTrack,
  leaves: PALETTE.dirtTrack,
  sand: PUFF.sand.hex,
} as const satisfies Record<Surface, number>
/** The earth it shoots up from under a surface: dark soil, but wet sand on a beach. */
const earthUnder = (surface: Surface): number =>
  surface === "sand" ? PALETTE.sandWet : PALETTE.litter

/** Where a blast goes off, and what is round it. */
export interface Site {
  /** The wreck's centre of mass, three space. */
  readonly x: number
  readonly y: number
  readonly z: number
  /** The ground round it, which its pieces come down on and its dust runs along. */
  readonly ground: Ground
  /** What the ground at three-space (x, z) is made of, or undefined under water, which throws up spray and keeps no crater or fire. */
  readonly surface: (x: number, z: number) => Surface | undefined
  /** The wind there, m/s, three space (x, z). */
  readonly wind: readonly [number, number]
  /** The body's paint, sRGB hex. */
  readonly paint: number
}

const shardShape = paint(new BoxGeometry(1, 0.35, 0.7), 0xffffff)
const clodShape = paint(new BoxGeometry(1, 0.8, 0.9), 0xffffff)
/** The smoke's greys, from the burnt fuel's near black to the brown of the dust in it. */
const SOOT = [PALETTE.cobbleDark, PALETTE.outline, PALETTE.railingIron, PALETTE.stoneDark] as const
/** Debris that is not paint: soot black and charcoal grey. */
const CHAR = [PALETTE.outline, PALETTE.cobbleDark] as const

/** Every blast in the air, and what each has left on the ground. */
export class Blasts {
  readonly billows: Billows
  readonly debris: Shards
  readonly clods: Shards
  readonly sparks: Shards
  readonly flames: Flames
  readonly scorch: Scorch
  private readonly random: () => number
  /** The latest blasts, for the camera: where (three x, z), when and how big. */
  private felt: ReadonlyArray<{
    readonly x: number
    readonly z: number
    readonly born: number
    readonly size: number
  }> = []
  private now = 0

  constructor(random: () => number = Math.random) {
    this.random = random
    this.billows = new Billows(random, BLASTS_AT_ONCE * BILLOWS)
    // Lit like the cars they came off: shaded by the clouds, not snowed on.
    this.debris = new Shards(
      DEBRIS,
      random,
      BLASTS_AT_ONCE * DEBRIS.count,
      shardShape,
      actorMaterial,
      0,
    )
    this.clods = new Shards(
      CLODS,
      random,
      BLASTS_AT_ONCE * CLODS.count,
      clodShape,
      actorMaterial,
      0,
    )
    this.sparks = new Shards(
      SPARKS,
      random,
      BLASTS_AT_ONCE * SPARKS.count,
      fireShape,
      fireMaterial,
      DRAW_ORDER.sparks,
    )
    this.flames = new Flames(random, BLASTS_AT_ONCE * TEMPER.fires[1])
    this.scorch = new Scorch(random)
  }

  /** Every layer's mesh, for the scene. */
  get meshes(): ReadonlyArray<Object3D> {
    return [
      this.scorch.mesh,
      this.billows.mesh,
      this.debris.mesh,
      this.clods.mesh,
      this.flames.mesh,
      this.sparks.mesh,
    ]
  }

  /** A blast at `site`, at sim time `born` (s). */
  start(site: Site, born: number): void {
    const { x, y, z, ground } = site,
      surface = site.surface(x, z),
      foot = ground(x, z),
      dust = surface === undefined ? PALETTE.foam : DUSTS[surface],
      earth = surface === undefined ? PALETTE.foam : earthUnder(surface)
    const temper = temperOf(this.random),
      { size } = temper
    this.billows.makeRoom(BILLOWS)
    this.fire(site, born, temper)
    this.ring(SHOCK, site, born, PALETTE.limestone, size)
    this.ring(DUST, site, born + 0.04, dust, size)
    this.streams(site, born, dust, earth, temper)
    // A piece thrown k times as fast flies k² times as far.
    const force = Math.sqrt(size)
    this.debris.add(DEBRIS.count, x, y, z, ground, undefined, born, [site.paint, ...CHAR], force)
    this.clods.add(CLODS.count, x, y, z, ground, undefined, born, [earth, PALETTE.woodBrown], force)
    this.sparks.add(SPARKS.count, x, y, z, ground, undefined, born, [], force)
    if (surface !== undefined) {
      this.scorch.add(x, z, ground, earth, size)
      for (let n = 0; n < temper.fires; n++) {
        const heading = this.random() * 2 * Math.PI,
          out = between(this.random, LEFT_BURNING) * size,
          fx = x + Math.cos(heading) * out,
          fz = z + Math.sin(heading) * out
        // Off a deck's edge, up a wall or in the water nothing burns.
        const on = ground(fx, fz)
        if (Math.abs(on - foot) <= STEEPEST * out && site.surface(fx, fz) !== undefined)
          this.flames.light(fx, on, fz, born + 0.3)
      }
    }
    this.felt = [...this.felt.filter((f) => born - f.born < SHAKE.lasts), { x, z, born, size }]
  }

  /** Moves every blast to sim time `now` (s), its puffs drawn from the farthest to the nearest along `back` (toward the camera, three space). */
  update(now: number, back: Readonly<{ x: number; y: number; z: number }>): void {
    this.now = now
    this.billows.update(now, back)
    this.debris.update(now)
    this.clods.update(now)
    this.flames.update(now)
    this.sparks.update(now)
  }

  /** How far the blasts knock the view off three-space (x, z), m: across the screen and up it. */
  shake(x: number, z: number): readonly [number, number] {
    let across = 0,
      up = 0
    for (const f of this.felt) {
      const [a, u] = shakeOf(this.now - f.born, Math.hypot(f.x - x, f.z - z))
      across += a * f.size
      up += u * f.size
    }
    return [across, up]
  }

  /** The flash, the fireball, its smoke and the burning bits. */
  private fire({ x, y, z, ground, wind }: Site, born: number, temper: Temper): void {
    const r = this.random,
      { size, tall, cools, lobes } = temper,
      puff = { x, y, z, vx: 0, vy: 0, vz: 0, born, hex: SOOT[0], wind }
    for (let n = 0; n < FLASH.count; n++) {
      const heading = (n / FLASH.count) * 2 * Math.PI,
        out = n === 0 ? 0 : FLASH.spread * size
      this.billows.puff(
        FLASH,
        {
          ...puff,
          x: x + Math.cos(heading) * out,
          y: y + 0.8 + (n % 2),
          z: z + Math.sin(heading) * out,
        },
        size * between(r, [0.75, 1.1]),
      )
    }
    const thrown = (
      kind: Omit<Thrown, "count">,
      heading = r() * 2 * Math.PI,
      climb = between(r, kind.climb),
    ) => {
      const speed = between(r, kind.speed) * size
      return {
        vx: (Math.cos(heading) * Math.cos(climb) * speed) / tall,
        vy: Math.sin(climb) * speed * tall,
        vz: (Math.sin(heading) * Math.cos(climb) * speed) / tall,
      }
    }
    for (let n = 0; n < FIREBALL.count; n++) {
      // Most in one of its bursts, the later ones from a little way out.
      const lobe = r() < LOBES.share ? lobes[Math.floor(r() * lobes.length)] : undefined
      if (lobe === undefined) {
        this.billows.puff(FIREBALL, { ...puff, ...thrown(FIREBALL) }, size, cools)
        continue
      }
      const heading = lobe.heading + LOBES.wide * (2 * r() - 1),
        climb = Math.min(1.5, Math.max(0.05, lobe.climb + LOBES.wide * (r() - 0.5))),
        out = lobe.late > 0 ? 1.6 * size : 0
      this.billows.puff(
        FIREBALL,
        {
          ...puff,
          ...thrown(FIREBALL, heading, climb),
          x: x + Math.cos(lobe.heading) * out,
          z: z + Math.sin(lobe.heading) * out,
          born: born + lobe.late,
        },
        size,
        cools,
      )
    }
    for (let n = 0; n < SMOKE.count * temper.smoke; n++) {
      const heading = r() * 2 * Math.PI,
        out = SMOKE.spread * size * Math.sqrt(r())
      this.billows.puff(
        SMOKE,
        {
          ...puff,
          ...thrown(SMOKE),
          x: x + Math.cos(heading) * out,
          y: y + 2.2 * size * r(),
          z: z + Math.sin(heading) * out,
          born: born + between(r, SMOKE.over),
          hex: SOOT[Math.floor((0.5 * temper.brown + 0.5 * r()) * SOOT.length)]!,
        },
        size,
      )
    }
    for (let n = 0; n < temper.bits; n++) {
      const { vx, vy, vz } = thrown(BITS)
      for (let k = 0; k < BITS.trail; k++) {
        const t = (BITS.over * (k + r())) / BITS.trail,
          px = x + vx * t,
          pz = z + vz * t,
          py = y + vy * t - (9.81 * t * t) / 2
        if (py < ground(px, pz)) break
        this.billows.puff(
          BITS,
          { ...puff, x: px, y: py, z: pz, born: born + t },
          size * (1 + (BITS.taper - 1) * (t / BITS.over)),
        )
      }
    }
  }

  /** A ring of puffs in `hex` run out over the ground, each up or down the slope in its way. */
  private ring(
    kind: Ring,
    { x, z, ground, wind }: Site,
    born: number,
    hex: number,
    size: number,
  ): void {
    const r = this.random,
      foot = ground(x, z)
    for (let n = 0; n < kind.count; n++) {
      const heading = ((n + r()) / kind.count) * 2 * Math.PI,
        speed = between(r, kind.speed) * size,
        reach = speed * carried(kind.drag, kind.life[1]),
        cos = Math.cos(heading),
        sin = Math.sin(heading),
        // It climbs or falls with the ground it runs over, clear of all of it: out over a deck's edge, not down through the deck.
        slopes = [0.25, 0.5, 0.75, 1].map(
          (k) => (ground(x + cos * reach * k, z + sin * reach * k) - foot) / (reach * k),
        ),
        rise = Math.max(-0.7, Math.min(0.7, Math.max(...slopes)))
      this.billows.puff(
        kind,
        {
          x,
          y: foot + 0.25,
          z,
          vx: cos * speed,
          vy: rise * speed,
          vz: sin * speed,
          born,
          hex,
          wind,
        },
        size,
      )
    }
  }

  /** The earth shot up in streams, each puff of one launched the same way at a speed of its own. */
  private streams(
    { x, z, ground, wind }: Site,
    born: number,
    dust: number,
    earth: number,
    { streams, size, tall }: Temper,
  ): void {
    const r = this.random,
      y = ground(x, z)
    for (let s = 0; s < streams; s++) {
      const heading = ((s + r()) / streams) * 2 * Math.PI,
        climb = between(r, DIRT.climb),
        // Against gravity a stream's height goes as its speed squared.
        tip = between(r, DIRT.speed) * Math.sqrt(size * tall)
      for (let k = 0; k < DIRT.puffs; k++) {
        const far = k / (DIRT.puffs - 1),
          speed = tip * (DIRT.foot + (1 - DIRT.foot) * far),
          vy = Math.sin(climb) * speed
        this.billows.puff(
          DIRT,
          {
            x,
            y,
            z,
            vx: Math.cos(heading) * Math.cos(climb) * speed,
            vy,
            vz: Math.sin(heading) * Math.cos(climb) * speed,
            born,
            // Clods and the dust they shed, in turn.
            hex: k % 2 === 0 ? dust : earth,
            wind,
          },
          size * (1 + (DIRT.taper - 1) * far),
        )
      }
    }
  }
}
