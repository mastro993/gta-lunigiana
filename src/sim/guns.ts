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
  /** Whether its round flies and bursts (`Rocket`) instead of landing the step it is fired. */
  readonly launches: boolean
}

/** The classes of the guns there are. */
export const GUN_CLASSES = {
  pistol: { size: "small", stock: 90, moving: 1.5, pierces: 0, walks: false, launches: false },
  revolver: { size: "small", stock: 36, moving: 1.5, pierces: 0, walks: false, launches: false },
  smg: { size: "small", stock: 160, moving: 0.5, pierces: 0, walks: false, launches: false },
  shotgun: { size: "long", stock: 40, moving: 0.5, pierces: 0, walks: false, launches: false },
  assault: { size: "long", stock: 180, moving: 1.5, pierces: 2, walks: false, launches: false },
  tactical: { size: "long", stock: 60, moving: 1.5, pierces: 2, walks: false, launches: false },
  sniper: { size: "long", stock: 30, moving: 4, pierces: 2, walks: false, launches: false },
  lmg: { size: "long", stock: 300, moving: 3, pierces: 2, walks: true, launches: false },
  launcher: { size: "long", stock: 5, moving: 1.5, pierces: 0, walks: false, launches: true },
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
  /** The health (of 100) a bullet, or one pellet, takes up close, and at full range; none for a launcher, whose blast hurts. */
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
 * The guns. The Basco 92 is a Beretta 92FS, the Puledro Pitone a Colt Python, the Basco 12 a Beretta PM12, the Schietti 12 a
 * Franchi SPAS-12, the Kalinka 47 an AK-47, the Dragone a Dragunov SVD, the Barile .50 a Barrett M82, the Motosega 42 an
 * MG 42/59 and the Razzo 7 an RPG-7. The magazines are the real ones' (the Motosega's 100 rounds two of its 50-round belts, the Razzo's one round), as are the Basco 12's and the
 * Kalinka's rates and the Motosega's with the Italian 1200 g bolt; everything else is TUNED.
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
  pitone: {
    name: "Puledro Pitone",
    class: "revolver",
    range: 25,
    damage: [55, 34],
    magazine: 6,
    pellets: 1,
    rate: 150,
    auto: false,
    aimed: 0.3,
    hip: 3,
    widest: 8,
    opens: 6,
    closes: 7,
    raise: 0.2,
    reload: 3.2,
    shells: false,
  },
  basco12: {
    name: "Basco 12",
    class: "smg",
    range: 30,
    damage: [21, 10],
    magazine: 32,
    pellets: 1,
    rate: 550,
    auto: true,
    aimed: 2,
    hip: 3.5,
    widest: 7,
    opens: 0.35,
    closes: 7,
    raise: 0.2,
    reload: 2,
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
  kalinka47: {
    name: "Kalinka 47",
    class: "assault",
    range: 50,
    damage: [26, 17],
    magazine: 30,
    pellets: 1,
    rate: 600,
    auto: true,
    aimed: 0.8,
    hip: 4,
    widest: 6,
    opens: 0.55,
    closes: 6,
    raise: 0.3,
    reload: 2.4,
    shells: false,
  },
  dragone: {
    name: "Dragone",
    class: "tactical",
    range: 65,
    damage: [55, 45],
    magazine: 10,
    pellets: 1,
    rate: 120,
    auto: false,
    aimed: 0.3,
    hip: 5,
    widest: 8,
    opens: 2,
    closes: 5,
    raise: 0.45,
    reload: 2.6,
    shells: false,
  },
  barile50: {
    name: "Barile .50",
    class: "sniper",
    range: 80,
    damage: [150, 120],
    magazine: 10,
    pellets: 1,
    rate: 40,
    auto: false,
    aimed: 0.15,
    hip: 9,
    widest: 14,
    opens: 6,
    closes: 4,
    raise: 0.7,
    reload: 3.5,
    shells: false,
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
  razzo7: {
    name: "Razzo 7",
    class: "launcher",
    range: 45,
    damage: [0, 0],
    magazine: 1,
    pellets: 1,
    rate: 60,
    auto: false,
    aimed: 0.5,
    hip: 3,
    widest: 5,
    opens: 0,
    closes: 4,
    raise: 0.6,
    reload: 4,
    shells: false,
  },
} as const satisfies Record<string, GunSpec>

/** How fast a launcher's round flies, m/s. */
export const ROCKET_SPEED = 90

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
