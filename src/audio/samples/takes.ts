/**
 * The recorded gunshots: four dry takes of each gun (mono Opus in Ogg, 48 kHz; docs/audio/sources.md says
 * where they come from). A module of its own, which `main.ts` imports in a game with guns only, so
 * that the production build holds none of the files.
 *
 * @module audio/samples/takes
 */
import type { GunTakes } from "../synth/gunshot.ts"

/** Each gun's takes, as URLs. */
export const GUN_TAKES = {
  basco92: [
    new URL("./basco92-1.opus", import.meta.url).href,
    new URL("./basco92-2.opus", import.meta.url).href,
    new URL("./basco92-3.opus", import.meta.url).href,
    new URL("./basco92-4.opus", import.meta.url).href,
  ],
  pitone: [
    new URL("./pitone-1.opus", import.meta.url).href,
    new URL("./pitone-2.opus", import.meta.url).href,
    new URL("./pitone-3.opus", import.meta.url).href,
    new URL("./pitone-4.opus", import.meta.url).href,
  ],
  basco12: [
    new URL("./basco12-1.opus", import.meta.url).href,
    new URL("./basco12-2.opus", import.meta.url).href,
    new URL("./basco12-3.opus", import.meta.url).href,
    new URL("./basco12-4.opus", import.meta.url).href,
  ],
  schietti12: [
    new URL("./schietti12-1.opus", import.meta.url).href,
    new URL("./schietti12-2.opus", import.meta.url).href,
    new URL("./schietti12-3.opus", import.meta.url).href,
    new URL("./schietti12-4.opus", import.meta.url).href,
  ],
  kalinka47: [
    new URL("./kalinka47-1.opus", import.meta.url).href,
    new URL("./kalinka47-2.opus", import.meta.url).href,
    new URL("./kalinka47-3.opus", import.meta.url).href,
    new URL("./kalinka47-4.opus", import.meta.url).href,
  ],
  dragone: [
    new URL("./dragone-1.opus", import.meta.url).href,
    new URL("./dragone-2.opus", import.meta.url).href,
    new URL("./dragone-3.opus", import.meta.url).href,
    new URL("./dragone-4.opus", import.meta.url).href,
  ],
  barile50: [
    new URL("./barile50-1.opus", import.meta.url).href,
    new URL("./barile50-2.opus", import.meta.url).href,
    new URL("./barile50-3.opus", import.meta.url).href,
    new URL("./barile50-4.opus", import.meta.url).href,
  ],
  motosega42: [
    new URL("./motosega42-1.opus", import.meta.url).href,
    new URL("./motosega42-2.opus", import.meta.url).href,
    new URL("./motosega42-3.opus", import.meta.url).href,
    new URL("./motosega42-4.opus", import.meta.url).href,
  ],
  razzo7: [
    new URL("./razzo7-1.opus", import.meta.url).href,
    new URL("./razzo7-2.opus", import.meta.url).href,
    new URL("./razzo7-3.opus", import.meta.url).href,
    new URL("./razzo7-4.opus", import.meta.url).href,
  ],
} satisfies GunTakes
