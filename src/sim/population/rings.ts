/**
 * Talk rings: where the members of a party that stops to talk stand round their middle (two
 * neighbours, an evening's friends) and whom each faces as it talks. Pure: no map, no random draws.
 *
 * @module population/rings
 */
import { Ops } from "@typeonce/ritmo-math"

import type { PoseValue } from "../schema.ts"

/** Two who talk stand this far apart, m (about a conversation's distance): neighbours face to face, an evening's friends in a ring. */
const FACE_TO_FACE = 1.1

/** The radius of a ring of `n` who stand `FACE_TO_FACE` apart, m: two face to face, three or four round a middle. */
export const radiusOf = (n: number): number => FACE_TO_FACE / (2 * Ops.sin(Math.PI / n))

/** The spots of a ring of `n` of radius `r` round `centre`, the first behind it along `heading`, each facing the middle. */
export const ring = (
  centre: { readonly x: number; readonly y: number },
  heading: number,
  n: number,
  r: number,
): Array<PoseValue> =>
  Array.from({ length: n }, (_, k) => {
    const angle = heading + Math.PI + (2 * Math.PI * k) / n
    return {
      x: centre.x + r * Ops.cos(angle),
      y: centre.y + r * Ops.sin(angle),
      angle: angle + Math.PI,
    }
  })

/**
 * The member that member `k` of a ring of `n` faces as it talks: they talk in pairs, each facing the other (the audio director
 * voices a chat between two who face each other). Two and four face across the ring, so a four faces its middle as two pairs;
 * of three, the first two face each other and the third the first.
 */
export const facedIn = (k: number, n: number): number =>
  n % 2 === 0 ? (k + n / 2) % n : k === n - 1 ? 0 : (k + (n - 1) / 2) % (n - 1)
