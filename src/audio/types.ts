/**
 * The audio host's shared vocabulary. Three layers meet here:
 *
 * - `Heard`: what the world sounds like this frame, as plain data. The audio schedule reads it
 *   from the simulation (components, the level crossings, the `Impact`, `Skid`, `Honk`, `AirBrake`,
 *   `Cry`, `Explosion`, `Lightning`, `Whistle` and `Shot` events, the horn keys, the game clock and the weather) and
 *   hands it to the `Audio` service once per animation frame.
 * - The director (pure TypeScript, tested in Node) turns `Heard` into sound requests: continuous
 *   voices it holds frame after frame (`Continuous`) and one-shots (`OneShot`), each with a
 *   `Placement` computed from acoustics (spreading, air absorption, occlusion, Doppler, cabin).
 * - The `Speaker` (Web Audio) plays those requests: it builds one `Voice` per held key from the
 *   `Voices` table and plays `Shots`, each behind an emitter that applies the placement.
 *
 * Every table keyed by a sound kind is `satisfies`-checked against these unions, so a new kind
 * fails to compile until it has a synth.
 *
 * @module audio/types
 */
import type { Gun } from "../sim/guns.ts"
import type { Surface } from "../sim/map/surface.ts"
import type { Personality } from "../sim/npc-dialogue.ts"
import type { TrainModel } from "../sim/rail/models.ts"
import type {
  Age,
  CombatMoveValue,
  Feeling,
  MeleeContact,
  Mood,
  Species,
  WeatherValue,
} from "../sim/schema.ts"
import type { VehicleModel } from "../sim/vehicles.ts"
import type { Zone } from "../sim/zones.ts"
import type { HeardCrossing, HeardTrain } from "./rail-types.ts"
import type { Speech } from "./speech/types.ts"

export type { Surface }

/** A gun with a recorded shot: every gun the sim has, and those the audition page already plays (#415). */
export type GunSound = Gun | "schietti12" | "motosega42"
/** A model with an engine voice: a vehicle's, or a train's power packs. */
export type EngineModel = VehicleModel | TrainModel
/** A model the listener can sit in, behind its cabin: a vehicle, or a train's cab. */
export type CabinModel = VehicleModel | TrainModel
/** A train's horn's tones: one horn each, sounded one at a time. */
export type TrainTone = "high" | "low"

/** What a vehicle hit, by how it sounds: masonry (rendered houses), stone (rubble stone, dry-stone walls,
 *  churches, ruins), sheet (metal-clad industrial walls), glass (greenhouses), rail (steel W-beam guard rail),
 *  rock (cliffs), earth (steep banks, every other drive wall and loose ground), tree (a trunk), hedge (its
 *  stems and leaves), road (the asphalt or paving it lands or rolls on). */
export type Material =
  | "masonry"
  | "stone"
  | "sheet"
  | "glass"
  | "rail"
  | "rock"
  | "earth"
  | "tree"
  | "hedge"
  | "road"
/** One vehicle in a crash; `car`: which one, whose parts each break at a speed of their own (none: drawn anew each crash); `worn`: the barrier-equivalent speed (m/s) of the hardest earlier hit on each zone, so what broke then stays broken (none: intact). */
export interface Body {
  readonly model: VehicleModel
  readonly zone: Zone
  readonly car?: number
  readonly worn?: Partial<Record<Zone, number>>
}

/** A vehicle's tyres sliding this frame: the most any wheel went past its grip (0…1), the fastest one slid (m/s), and the surface under the one furthest past. */
export interface Skidding {
  readonly amount: number
  readonly slip: number
  readonly surface: Surface
}

/** A vehicle someone could hear: running (someone at the wheel), moving (rolling over and bouncing too) or burning. Parked, still cars that do not burn are left out. */
export interface HeardVehicle {
  /** Entity id: stable while the vehicle exists, the key of its voices. */
  readonly id: number
  readonly model: VehicleModel
  /** Pose (m, rad), the elevation of its centre of mass (m a.s.l.) and velocity (m/s), world frame. */
  readonly x: number
  readonly y: number
  readonly z: number
  readonly angle: number
  readonly vx: number
  readonly vy: number
  /** The engine's revs and load (0…1, the pedal's) as the sim's drivetrain turns them (`engineRevs`). */
  readonly rpm: number
  readonly load: number
  /** Its worn engine misfires this step: the drive is cut (`engineRevs`, from the severe stage of damage on). */
  readonly misfire: boolean
  /** Its wheels are on the ground: not in the air, nor on its side or roof. */
  readonly wheelsDown: boolean
  /** Its body touches the ground (`hullDown`): down on its belly, side or roof, it grinds along it while it slides. */
  readonly hullDown: boolean
  /** Its tyres sliding, from the `Skid` events since the last frame; none when no wheel slid. */
  readonly skid?: Skidding
  /** Someone is at the wheel (AI traffic or the player) of an engine that is no wreck's, neither destroyed nor drowned, so it runs. */
  readonly running: boolean
  /** The player is at the wheel. */
  readonly mine: boolean
  /** The sim's Damage: the share of its durability its crashes used up, 0 (as new) … 1 (destroyed: its engine dead; `destroyed`). */
  readonly damage: number
  /** It is on fire: destroyed and not yet blown up (the sim's `burning`); the charred shell left by the blast burns no more. */
  readonly burning: boolean
  /** Water over its air intake has drowned its engine for good (the sim's `Damage.drowned`), and its horn with it. */
  readonly drowned: boolean
}

/** A person on foot (the player too, unless in a car), alive or dead. */
export interface HeardPerson {
  readonly id: number
  readonly x: number
  readonly y: number
  /** Their footing, m a.s.l.: their sim `Footing` (under a bridge, the road, not the deck). */
  readonly z: number
  readonly vx: number
  readonly vy: number
  readonly player: boolean
  /** Who speaks: age group and sex set the voice's register. */
  readonly age: Age
  readonly female: boolean
  /** What a pedestrian is doing (the player walks), about the point (fx, fy): the chat partner, a threat, a victim (the player's own position). */
  readonly mood: Mood
  readonly fx: number
  readonly fy: number
  /** Knocked down, or lying dead (the dead are down too). */
  readonly down: boolean
  /** Killed: lies where it fell. */
  readonly dead: boolean
  /** The person they walk with: a party's leader, or (for the leader) one of the people following them. */
  readonly with?: number
  /** The latest Italian player/NPC exchange, read from saved state so audio cannot lose it between frames. */
  readonly interaction?: {
    readonly personality: Personality
    readonly offences: number
    readonly lastInsult: number
    readonly lastReply: number
    readonly spokenAt: number
  }
  readonly combat?: {
    readonly move: CombatMoveValue | undefined
    readonly health: number | undefined
    readonly grudge: boolean | undefined
  }
}

/** An animal: species, `size` × its species' usual, what it does (Roam mood), knocked down or dead. */
export interface HeardAnimal {
  readonly id: number
  readonly species: Species
  readonly x: number
  readonly y: number
  /** Its footing, m a.s.l.: its sim `Footing`. */
  readonly z: number
  readonly vx: number
  readonly vy: number
  readonly size: number
  readonly mood: "idle" | "walk" | "flee"
  readonly down: boolean
  readonly dead: boolean
}

/** Something that happened since the last frame, known only inside a simulation system. */
export type Happening =
  | {
      readonly kind: "melee"
      readonly contact: MeleeContact
      readonly heavy: boolean
      readonly x: number
      readonly y: number
      readonly z: number
    }
  | {
      readonly kind: "impact"
      /** What the vehicle `car` hit: a wall, another vehicle (`other`), or the ground (`face`). A train struck is the car's wall, the train its `other`. */
      readonly hit: "wall" | "car" | "ground"
      /** Where: the contact point on the wall, between the two vehicles or on the ground. */
      readonly x: number
      readonly y: number
      /** Impact speed, m/s: the closing speed at contact. */
      readonly speed: number
      /** Mass behind the hit, t: the vehicle's, or the reduced mass of two vehicles. */
      readonly mass: number
      readonly car: number
      readonly other?: number
      /** The face of the body that struck the ground (hit "ground"). */
      readonly face?: "under" | "roof" | "side" | "front" | "rear"
      /** What a wall hit broke, and the speed it cost the car, m/s: its crush sounds by that, the break by `speed`. */
      readonly broke?: { readonly kind: "fence" | "hedge"; readonly lost: number }
      /** What a wall hit met, when the sim says (a train's steel): otherwise the drive wall's material there (`wallAt`). */
      readonly material?: Material
      /** The vehicle `car`'s model and the zone of it the hit landed on; `otherBody`, the vehicle `other`'s (hit "car"). */
      readonly body: Body
      readonly otherBody?: Body
    }
  | {
      readonly kind: "impact"
      /** A person or an animal (`other`) hit by the vehicle or train `car`. */
      readonly hit: "person" | "animal"
      /** Where: the person or animal. */
      readonly x: number
      readonly y: number
      /** The car's speed, m/s (a cow's: the closing speed). */
      readonly speed: number
      readonly mass: number
      readonly car: number
      readonly other?: number
      /** It killed them. */
      readonly fatal?: boolean
      /** The vehicle's model and the zone hit; none for a train. */
      readonly body?: Body
    }
  | {
      /** An AI driver held up for a while sounds the horn. */
      readonly kind: "honk"
      readonly car: number
      readonly model: VehicleModel
      readonly x: number
      readonly y: number
    }
  | {
      /** A bus came to stand at a stop, its brakes venting their air (the sim's `AirBrake`). */
      readonly kind: "airBrake"
      readonly car: number
      readonly x: number
      readonly y: number
    }
  | {
      /** A person or animal `who` cried out at (x, y), in `feeling` (the sim's `Cry`). */
      readonly kind: "cry"
      readonly who: number
      readonly x: number
      readonly y: number
      readonly feeling: Feeling
    }
  | {
      /** Lightning (the sim's `Lightning`): a bolt to the ground at (x, y) when `bolt`, else a flash in the cloud above it; `power` 0…1; `seed` shapes its thunder. */
      readonly kind: "lightning"
      readonly x: number
      readonly y: number
      readonly bolt: boolean
      readonly power: number
      readonly seed: number
    }
  | {
      /** A trigger pulled (the sim's `Shot`): `gun` fired by `shooter` from its muzzle (x, y, z m a.s.l.). */
      readonly kind: "shot"
      readonly gun: Gun
      readonly shooter: number
      readonly x: number
      readonly y: number
      readonly z: number
    }
  | {
      /** A burning wreck `car` blew up, at its centre of mass (z m a.s.l.). */
      readonly kind: "explosion"
      readonly car: number
      readonly x: number
      readonly y: number
      readonly z: number
    }
  | {
      /** An AI train sounded its horn at its leading nose (x, y; `z` the rail head there): moderately long, or the alarm (`urgent`). */
      readonly kind: "whistle"
      readonly train: number
      readonly x: number
      readonly y: number
      readonly z: number
      readonly urgent: boolean
    }

/** The ears: the player, on foot or in `car` (a vehicle, or the cab of a train). */
interface HeardListener {
  readonly x: number
  readonly y: number
  /** On foot, the player's footing, m a.s.l.: their sim `Footing` (a bridge's deck, not the river under it). */
  readonly z: number
  readonly vx: number
  readonly vy: number
  /** The vehicle or train the player sits in. */
  readonly car: number | undefined
  /**
   * The view's yaw as the host last drew it (`DrawnView`), rad to the left of its home seat: eased
   * through the quarter turns and after the car. The screen, and the stereo image, turn with it.
   */
  readonly yaw: number
}

/** The game's clock and sun this frame (the sim's `GameClock`). */
export interface HeardSky {
  /** Game time, Unix UTC seconds: what the weather at the ears is worked out for. */
  readonly seconds: number
  /** The Rome calendar day (days since 1 January 1970 there) and the time of day there: the bells ring by them. */
  readonly day: number
  readonly hour: number
  readonly minute: number
  /** The sun's elevation over the map, degrees (negative below the horizon). */
  readonly sun: number
}

/** A patch of a wildfire: a key that stays its own, its middle, the ground there (m a.s.l.) and how many of its cells burn. */
export interface HeardFire {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly z: number
  readonly cells: number
}

/** One frame of the world, as the audio schedule reads it. */
export interface Heard {
  readonly listener: HeardListener
  readonly vehicles: ReadonlyArray<HeardVehicle>
  readonly people: ReadonlyArray<HeardPerson>
  readonly animals: ReadonlyArray<HeardAnimal>
  readonly trains: ReadonlyArray<HeardTrain>
  readonly crossings: ReadonlyArray<HeardCrossing>
  readonly fires: ReadonlyArray<HeardFire>
  readonly happenings: ReadonlyArray<Happening>
  /** The player holds the horn key (it sounds only from the driver's seat or a train's cab). */
  readonly horn: boolean
  /** The player holds the key of a train horn's low tone (it sounds only from a train's cab). */
  readonly lowHorn: boolean
  readonly sky: HeardSky
  /** The weather over the map (a copy of the sim's `Weather`): the director works out what it is at the ears. */
  readonly weather: WeatherValue
  /** What the rivers carry, m³/s per km² of catchment (`specificDischarge` of the sim's `Rivers`): the water's loudness follows it. */
  readonly discharge: number
}

/** Where a sound reaches the listener from, after everything between them. */
export interface Placement {
  /** Linear gain at the listener (spreading, occlusion, cabin, mix); 0 is silent. */
  readonly gain: number
  /** Stereo position: −1 screen-left … 1 screen-right. */
  readonly pan: number
  /** Lowpass cutoff, Hz: air absorption, diffraction and the cabin combined. */
  readonly cutoff: number
  /** Doppler shift, cents. */
  readonly cents: number
  /** Reverb send, linear (0 dry). */
  readonly wet: number
}

/**
 * Continuous sounds: the director holds a key with fresh params every frame; the speaker keeps
 * one live voice per key and fades it out on the first frame it is not held.
 */
export type Continuous =
  /** A vehicle's engine or a train's power pack: revs `rpm` and `load` 0…1; `inside`: heard from the driver's seat; `variant` 0…1: which of its model's engines (0.5 the nominal one);
   *  `damage` 0…1 the sim's (rough, knocking, duller); `misfire`: the sim cuts its drive this step (the voice cuts out). */
  | {
      readonly kind: "engine"
      readonly model: EngineModel
      readonly rpm: number
      readonly load: number
      readonly inside: boolean
      readonly variant: number
      readonly damage: number
      readonly misfire: boolean
    }
  /**
   * Rolling noise, squeal or gravel crunch: `speed` m/s over the ground, `skid` 0…1 past the tyres' grip, sliding at `slip` m/s,
   * on `surface` as `wet` (0…1) and as snow-covered (`snow`, 0…1) as the ground under the wheels is.
   */
  | {
      readonly kind: "tyres"
      readonly speed: number
      readonly skid: number
      readonly slip: number
      readonly surface: Surface
      readonly wet: number
      readonly snow: number
      readonly heavy: boolean
    }
  /** Grinding along a wall at `speed` m/s, on `material`. */
  | { readonly kind: "scrape"; readonly speed: number; readonly material: Material }
  /** A held horn. */
  | { readonly kind: "horn"; readonly model: VehicleModel }
  /** The Carabinieri two-tone siren. */
  | { readonly kind: "siren" }
  /** The truck's reversing beeper. */
  | { readonly kind: "beeper" }
  /** A destroyed vehicle burning, until it blows up. */
  | { readonly kind: "fire" }
  /** Running water: `flow` 0 (trickle) … 1 (a 14 m river in rapids), its colour, from the water's width and grade; `body` sets the texture. */
  | {
      readonly kind: "water"
      readonly body: "fountain" | "stream" | "river"
      readonly flow: number
    }
  /** Wind at the listener: `strength` 0…1 (altitude, exposure, weather), `forest` 0…1 (leaves in it), `gusts` 0…1 (a steady breeze … squalls: deeper and quicker gusts; `VALLEY_GUSTS` the valley's usual). */
  | {
      readonly kind: "wind"
      readonly strength: number
      readonly forest: number
      readonly gusts: number
    }
  /** Tree crickets in the grass around the listener: `density` 0…1; they chirp faster in warmer air (`celsius`). */
  | { readonly kind: "crickets"; readonly density: number; readonly celsius: number }
  /** Ash cicadas singing in the trees around the listener on a hot summer day: `density` 0…1, how many sing and how loud. */
  | { readonly kind: "cicadas"; readonly density: number }
  /** Rain falling around the listener: `rate` mm/h, on the shares of the ground that are `forest` (leaves), `built` (roofs, paving) and `water` (a river, puddles), 0…1 each. */
  | {
      readonly kind: "rain"
      readonly rate: number
      readonly forest: number
      readonly built: number
      readonly water: number
    }
  /** Rain drumming on the roof and windscreen of the car the listener sits in: `rate` mm/h. */
  | { readonly kind: "roof"; readonly rate: number }
  /**
   * A train rolling on its rails at `v` m/s toward +s of its line: the wheels' roar, and a clack as each axle runs over a gap in
   * the rails. `axles`: each axle's s now, and `joints`: the s of the gaps near them (m, on that line: its switches, the welded
   * rail having no other); the voice schedules each axle's clacks a little ahead from them.
   */
  | {
      readonly kind: "rails"
      readonly v: number
      readonly axles: ReadonlyArray<number>
      readonly joints: ReadonlyArray<number>
    }
  /** A train's disc brakes squealing as it comes to a stand: `speed` m/s, `brake` 0…1 of the emergency rate. */
  | { readonly kind: "brakes"; readonly speed: number; readonly brake: number }
  /** A train's wheels squealing round a curve: the `radius` of the tightest curve under its bogies (m), its `speed` (m/s) and how `wet` the rail is there (0…1). */
  | {
      readonly kind: "curveSqueal"
      readonly radius: number
      readonly speed: number
      readonly wet: number
    }
  /** A level crossing's bell (*campana*): one stroke every 1.287 s while it rings; `variant` 0…1: which box's unit (0.5 the measured one). */
  | { readonly kind: "plBell"; readonly variant: number }
  /** A train's horn held from its cab: the high tone (the player's H) or the low one (their N). */
  | { readonly kind: "trainHorn"; readonly tone: TrainTone }

/** One-shot sounds: played once, at a placement, possibly delayed (sound travelling, echoes). */
export type OneShot =
  | { readonly kind: "melee"; readonly contact: MeleeContact; readonly heavy: boolean }
  /** A vehicle hitting something: closing `speed` m/s, `mass` t (the car's, or the reduced mass of two), the `body` (the Impact's
   *  `car`: query order, not necessarily the striker), what it met (a wall's material, the ground's, or
   *  another vehicle), the `surface` debris lands on. */
  | {
      readonly kind: "crash"
      readonly speed: number
      readonly mass: number
      readonly body: Body
      readonly against:
        | { readonly kind: "wall"; readonly material: Material }
        | { readonly kind: "car"; readonly body: Body }
      readonly surface: Surface
    }
  /** A fence or a hedge giving way to a vehicle that hit it at `speed` m/s. */
  | { readonly kind: "break"; readonly what: "fence" | "hedge"; readonly speed: number }
  /** A gun's shot: recorded take `take` of `gun`, played at `pitch` times its rate, `db` off its level (`makeGunshots`). */
  | {
      readonly kind: "gunshot"
      readonly gun: GunSound
      readonly take: number
      readonly pitch: number
      readonly db: number
    }
  /** A burning wreck blowing up; its debris rains down on `surface`. */
  | { readonly kind: "explosion"; readonly surface: Surface }
  /** A body hit by a vehicle. */
  | { readonly kind: "thud"; readonly speed: number }
  /** The suspension bottoming out over a hump or a light landing, at `speed` m/s into its bump stops; `heavy`: the truck or the bus. */
  | { readonly kind: "clunk"; readonly speed: number; readonly heavy: boolean }
  | { readonly kind: "door"; readonly model: VehicleModel; readonly open: boolean }
  /** Starter motor until the engine catches. */
  | { readonly kind: "ignition"; readonly model: VehicleModel }
  /** A short AI honk. */
  | { readonly kind: "honk"; readonly model: VehicleModel }
  /** Brakes venting their air: a bus's as it stands at a stop (the sigh), a train's as they release from holding it. */
  | { readonly kind: "airBrake" }
  /** An AI train's horn: one moderately long high tone, or the alarm (`urgent`): short blasts, high and low in turn. */
  | { readonly kind: "trainHonk"; readonly urgent: boolean }
  /** A footstep on `surface`, or crunching the snow that lies on it (`snow`). */
  | {
      readonly kind: "step"
      readonly surface: Surface
      readonly run: boolean
      readonly snow: boolean
    }
  /** A line of speech in a speaker's voice: said in conversation (`talk`), or yelled (`yell`: a cry, a call, a robbed driver). */
  | ({ readonly kind: "talk" } & Speech)
  | ({ readonly kind: "yell" } & Speech)
  /** Non-verbal human cues; `voice` 0…1 picks the speaker (pitch, sex) so one person keeps one voice. */
  | { readonly kind: "scream"; readonly voice: number }
  | { readonly kind: "groan"; readonly voice: number }
  /** Animal calls; `size` × the species' usual body sets the pitch (bigger is lower). A cow's moo, a pig's grunt and squeal, a dog's yelp. */
  | { readonly kind: "moo"; readonly size: number }
  | { readonly kind: "grunt"; readonly size: number }
  | { readonly kind: "squeal"; readonly size: number }
  | { readonly kind: "yelp"; readonly size: number }
  /** A cat's meow, or (`yowl`) its long, harsh, loud cry of pain. */
  | { readonly kind: "meow"; readonly size: number; readonly yowl: boolean }
  /** A cat hissing at a threat. */
  | { readonly kind: "hiss"; readonly size: number }
  /** One stroke of a church bell with prime partial `pitch` Hz. */
  | { readonly kind: "bell"; readonly pitch: number }
  /** A songbird by day; the tawny owl (`owl`) at night. */
  | { readonly kind: "bird"; readonly species: "robin" | "tit" | "blackbird" | "chaffinch" | "owl" }
  | { readonly kind: "bark"; readonly big: boolean }
  /**
   * The thunder of a lightning flash `distance` m away horizontally (to the strike point of a `bolt`, to the point under an
   * in-cloud flash; not the slant range), heard with the ears `ears` m above the ground under the flash (1.6 on level ground,
   * hundreds on a ridge over a valley's strike, under 0 below one): a crack and a boom near, a low rumble far; `seed` (the
   * flash's) draws its channel; the air it crosses is at `celsius` (the ears').
   */
  | {
      readonly kind: "thunder"
      readonly distance: number
      readonly ears: number
      readonly bolt: boolean
      readonly seed: number
      readonly celsius: number
    }

/** Noise and control buffers made once per context and shared by every voice. */
export interface Kit {
  readonly white: AudioBuffer
  readonly pink: AudioBuffer
  readonly brown: AudioBuffer
  /** Sparse noise grains (gravel, leaves). */
  readonly crackle: AudioBuffer
  /** Slow −1…1 control signal at 8 kHz (gusts, surges). */
  readonly gust: AudioBuffer
}

/** A live continuous sound. Output peaks near 0.5 at the loudest params it is meant for. */
export interface Voice<P> {
  /** This frame's params; smooth every change with `setTargetAtTime`. */
  readonly update: (params: P, now: number) => void
  /** Fades out from `now` and frees its nodes. */
  readonly stop: (now: number) => void
}

/** What a voice or shot plays through: its emitter's input (`out`) and the emitter's Doppler signal (`cents`, connect it to detunes). */
export interface VoiceIo {
  readonly ctx: BaseAudioContext
  readonly out: AudioNode
  readonly cents: AudioNode
  readonly kit: Kit
}

/** What a one-shot plays through: a voice's io without the Doppler signal (a shot's emitter is placed once). */
export type ShotIo = Omit<VoiceIo, "cents">

/** Builds a voice's nodes (once per held key); the first `update` follows immediately. */
export interface VoiceFactory<P> {
  (io: VoiceIo): Voice<P>
  /** Makes the buffers its voices play ahead, once per context; a voice that needs one before it is made makes it itself. */
  prepare?: (ctx: BaseAudioContext) => Promise<void>
}

/** A one-shot sound. */
export interface Shot<P> {
  /** Renders buffers ahead (OfflineAudioContext), once per context; a play before it resolves may be silent. */
  readonly prepare?: (ctx: BaseAudioContext, kit: Kit) => Promise<void>
  /** Renders `params` ahead of its play, from the samples `made` in the sound worker or here, and keeps the first render for `play` (`Speaker.render`). */
  readonly render?: (params: P, made?: Float32Array<ArrayBuffer>) => void
  /** Schedules the sound at context time `when` into `io.out`, from its `samples` when the sound worker rendered them; returns the context time it ends. */
  readonly play: (
    io: ShotIo,
    params: P,
    when: number,
    samples?: Float32Array<ArrayBuffer>,
  ) => number
}

/** A synth for every continuous kind. */
export type Voices = {
  readonly [K in Continuous["kind"]]: VoiceFactory<Extract<Continuous, { readonly kind: K }>>
}
/** A synth for every one-shot kind. */
export type Shots = {
  readonly [K in OneShot["kind"]]: Shot<Extract<OneShot, { readonly kind: K }>>
}

/** What the director plays through. The Web Audio implementation is `makeSpeaker`; tests record calls. */
export interface Speaker {
  /** Context time in seconds: the clock one-shots are scheduled on. */
  readonly now: () => number
  /** Keeps continuous voice `key` playing with `sound`'s params at `at`. */
  readonly hold: (key: string, sound: Continuous, at: Placement) => void
  /** Renders `sound` ahead of its play: in the sound worker, or here at once when it plays too `soon` for that or the worker does not take it. */
  readonly render: (sound: OneShot, soon: boolean) => void
  /** Plays `sound` `delay` seconds from now. */
  readonly play: (sound: OneShot, at: Placement, delay: number) => void
  /** Fades out what is left of every play of `sound` (the same params object): its echoes too. */
  readonly stop: (sound: OneShot) => void
  /** How much of the reverb round the listener is a tunnel bore's longer one from now on: none (a street's), all (1) or a share. */
  readonly bore: (share: number) => void
  /** Ends the frame: every voice not held since the last flush fades out. */
  readonly flush: () => void
}
