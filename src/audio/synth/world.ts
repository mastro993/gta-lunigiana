/**
 * The synths for everything in the valley that is not a vehicle: people (footsteps, speech,
 * voices), animals (cows, pigs, cats, dogs), nature (wind, crickets, cicadas, birds, farm dogs,
 * bells), water, the level crossings' bells, and the weather (rain, its drumming on the roof of the car the listener sits in,
 * thunder). `tables.ts` merges these with the vehicles' into the speaker's `Voices` and `Shots`.
 *
 * @module audio/synth/world
 */
import { speechShot } from "../speech/index.ts"
import type { Shots, Voices } from "../types.ts"
import { grunt, hiss, meow, moo, squeal, yelp } from "./animals.ts"
import { cicadas } from "./cicadas.ts"
import { plBell } from "./crossing.ts"
import { melee } from "./melee.ts"
import { bark, bell, bird, crickets, wind } from "./nature.ts"
import { rain, roof } from "./rain.ts"
import { step } from "./steps.ts"
import { thunder } from "./thunder.ts"
import { groan, scream } from "./voices.ts"
import { water } from "./water.ts"

/** Continuous world sounds. The speaker prepares them in this order: in rain the drumming is wanted at the first car, sooner than a stream is heard. */
export const WORLD_VOICES = {
  rain,
  roof,
  water,
  wind,
  crickets,
  cicadas,
  plBell,
} satisfies Pick<Voices, "water" | "wind" | "crickets" | "cicadas" | "rain" | "roof" | "plBell">

/** One-shot world sounds: a line said and a line yelled play the same speech, quiet and loud. */
export const WORLD_SHOTS = {
  step,
  melee,
  talk: speechShot(false),
  yell: speechShot(true),
  scream,
  groan,
  bell,
  bird,
  bark,
  moo,
  grunt,
  squeal,
  yelp,
  meow,
  hiss,
  thunder,
} satisfies Pick<
  Shots,
  | "step"
  | "melee"
  | "talk"
  | "yell"
  | "scream"
  | "groan"
  | "bell"
  | "bird"
  | "bark"
  | "moo"
  | "grunt"
  | "squeal"
  | "yelp"
  | "meow"
  | "hiss"
  | "thunder"
>
