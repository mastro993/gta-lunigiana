/**
 * The guns (GLOSSARY.md): one row each, as `VEHICLES` and `STRIKES` hold theirs, and what a class of
 * them shares. The angles are half-widths, in degrees.
 *
 * @module guns
 */
/** What guns that handle alike share: what moving at a walk opens their spread by. */
export const GUN_CLASSES = { pistol: { moving: 1.5 } } as const

/** A gun class. */
type GunClass = keyof typeof GUN_CLASSES

/** One gun's row. */
interface GunSpec {
  /** Its invented name. */
  readonly name: string
  readonly class: GunClass
  /** How far its bullet goes and its crosshair reaches, m. */
  readonly range: number
  /** The health (of 100) a bullet takes up close, and at full range. */
  readonly damage: readonly [number, number]
  readonly magazine: number
  /** Rounds a minute, one a press. */
  readonly rate: number
  /** Its spread raised, from the hip and at its widest. */
  readonly aimed: number
  readonly hip: number
  readonly widest: number
  /** What a shot opens the spread by, and what it closes by in a second. */
  readonly opens: number
  readonly closes: number
  /** Seconds to bring it up, and to reload. */
  readonly raise: number
  readonly reload: number
}

/** The guns. The Basco 92 is a Beretta 92FS: its 15 rounds are the real one's, everything else is TUNED. */
export const GUNS = {
  basco92: {
    name: "Basco 92",
    class: "pistol",
    range: 25,
    damage: [34, 20],
    magazine: 15,
    rate: 300,
    aimed: 0.8,
    hip: 3,
    widest: 5,
    opens: 0.9,
    closes: 8,
    raise: 0.15,
    reload: 1.6,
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

/** A new game's gun: loaded, with two magazines beside it. */
export const FIRST_GUN = {
  gun: "basco92",
  rounds: 15,
  stock: 30,
  drawn: true,
  shot: LONG_AGO,
} as const
