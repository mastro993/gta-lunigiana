/**
 * The guns (GLOSSARY.md): one row each, as `VEHICLES` and `STRIKES` hold theirs, and what a class of
 * them shares. The angles are half-widths, in degrees.
 *
 * @module guns
 */
/** What guns that handle alike share. */
interface GunClassSpec {
  /** A small gun takes slot 1 or 2, a long one slot 3 or 4, and shows on the back. */
  readonly size: "small" | "long"
  /** The most rounds of the class the player carries beside the magazines (TUNED). */
  readonly stock: number
  /** What moving at a walk opens the spread by, degrees. */
  readonly moving: number
  /** How many garden walls and vehicles its bullet goes through, halving its damage at each. */
  readonly pierces: number
  /** Whether it fires only at a walk, never faster. */
  readonly walks: boolean
}

/** The classes of the guns there are. */
export const GUN_CLASSES = {
  pistol: { size: "small", stock: 90, moving: 1.5, pierces: 0, walks: false },
  shotgun: { size: "long", stock: 40, moving: 0.5, pierces: 0, walks: false },
  lmg: { size: "long", stock: 300, moving: 3, pierces: 2, walks: true },
} as const satisfies Record<string, GunClassSpec>

/** A gun class. */
export type GunClass = keyof typeof GUN_CLASSES

/** One gun's row. */
interface GunSpec {
  /** Its invented name. */
  readonly name: string
  readonly class: GunClass
  /** How far its bullet goes and its crosshair reaches, m. */
  readonly range: number
  /** The health (of 100) a bullet, or one pellet, takes up close, and at full range. */
  readonly damage: readonly [number, number]
  readonly magazine: number
  /** What one round fires: one bullet, or a shotgun's pellets, each scattered inside the spread. */
  readonly pellets: number
  /** Rounds a minute. */
  readonly rate: number
  /** Whether it goes on firing while the trigger is held; if not, one shot a press. */
  readonly auto: boolean
  /** Its spread raised, from the hip and at its widest. */
  readonly aimed: number
  readonly hip: number
  readonly widest: number
  /** What a shot opens the spread by, and what it closes by in a second. */
  readonly opens: number
  readonly closes: number
  /** Seconds to bring it up, and to reload: the whole magazine, or one shell. */
  readonly raise: number
  readonly reload: number
  /** Whether a reload loads one shell after another, and a shot stops it. */
  readonly shells: boolean
}

/**
 * The guns. The Basco 92 is a Beretta 92FS, the Schietti 12 a Franchi SPAS-12 and the Motosega 42 an MG 42/59. The magazines
 * are the real ones' (the Motosega's 100 rounds two of its 50-round belts), as is the Motosega's rate with the Italian 1200 g bolt;
 * everything else is TUNED.
 */
export const GUNS = {
  basco92: {
    name: "Basco 92",
    class: "pistol",
    range: 25,
    damage: [34, 20],
    magazine: 15,
    pellets: 1,
    rate: 300,
    auto: false,
    aimed: 0.8,
    hip: 3,
    widest: 5,
    opens: 0.9,
    closes: 8,
    raise: 0.15,
    reload: 1.6,
    shells: false,
  },
  schietti12: {
    name: "Schietti 12",
    class: "shotgun",
    range: 15,
    damage: [15, 9],
    magazine: 8,
    pellets: 8,
    rate: 120,
    auto: false,
    aimed: 4,
    hip: 5,
    widest: 8,
    opens: 1,
    closes: 5,
    raise: 0.3,
    reload: 0.5,
    shells: true,
  },
  motosega42: {
    name: "Motosega 42",
    class: "lmg",
    range: 55,
    damage: [36, 24],
    magazine: 100,
    pellets: 1,
    rate: 800,
    auto: true,
    aimed: 1.2,
    hip: 4.5,
    widest: 8,
    opens: 0.25,
    closes: 4,
    raise: 0.9,
    reload: 5,
    shells: false,
  },
} as const satisfies Record<string, GunSpec>

/** A gun's key in `GUNS`. */
export type Gun = keyof typeof GUNS
/** Every gun's key. */
export const GUN_KEYS = Object.keys(GUNS) as ReadonlyArray<Gun>

/** The health a bullet of `gun` takes from whom it hits `away` m from the muzzle: all of it up to a third of the range, less in a straight line from there on. */
export const damageAt = (gun: Gun, away: number): number => {
  const {
      range,
      damage: [near, far],
    } = GUNS[gun],
    share = Math.max(0, Math.min(1, (away - range / 3) / (range - range / 3)))
  return near + (far - near) * share
}

/** A step long before any: of a shot never fired, a pull of the trigger already answered. */
export const LONG_AGO = -1_000_000
