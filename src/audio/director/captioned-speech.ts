import { lineSeconds } from "../speech/index.ts"
import type { OneShot } from "../types.ts"
import type { Frame } from "./frame.ts"
import type { Hearing } from "./hearing.ts"

type Speech = Extract<OneShot, { kind: "talk" | "yell" }>

/** One speaking turn for combat and insult lines, with subtitles timed to their audible playback. */
export const makeCaptionedSpeech = (
  caption?: (text: string, delay: number, seconds: number) => void,
) => {
  let busyUntil = -Infinity
  return {
    busy: (now: number) => now < busyUntil,
    play: (frame: Frame, sound: Speech, at: Hearing, gap: number): number | undefined => {
      if (frame.now < busyUntil || !at.audible) return undefined
      // A worker render could arrive after the caption's scheduled start.
      frame.render(sound, true)
      if (!frame.play(sound, at)) return undefined
      const seconds = lineSeconds(sound.line, sound.speaker, sound.kind === "yell")
      busyUntil = frame.now + at.delay + seconds + gap
      caption?.(sound.line.text, at.delay, seconds)
      return busyUntil
    },
  }
}
