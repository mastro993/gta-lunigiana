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
  schietti12: [
    new URL("./schietti12-1.opus", import.meta.url).href,
    new URL("./schietti12-2.opus", import.meta.url).href,
    new URL("./schietti12-3.opus", import.meta.url).href,
    new URL("./schietti12-4.opus", import.meta.url).href,
  ],
  motosega42: [
    new URL("./motosega42-1.opus", import.meta.url).href,
    new URL("./motosega42-2.opus", import.meta.url).href,
    new URL("./motosega42-3.opus", import.meta.url).href,
    new URL("./motosega42-4.opus", import.meta.url).href,
  ],
} satisfies GunTakes
