import { Descriptor, Schema } from "@typeonce/ritmo"
import * as v from "valibot"

import { PERSONALITIES } from "./npc-dialogue.ts"

const integer = v.pipe(v.number(), v.safeInteger())
type Component = Parameters<typeof Schema.requires>[0]

/** Constructs the saved interaction descriptors with the game's typed pedestrian handle guard. */
export const interactionState = <H, P extends Component, N extends Component>(
  isVictim: (raw: unknown) => raw is H,
  player: P,
  pedestrian: N,
) => {
  const BodyDrag = Descriptor.ConstructedComponent(
    v.object({
      victim: v.pipe(v.unknown(), v.guard(isVictim)),
      since: integer,
      escapeAt: integer,
    }),
  )("Lunigiana/BodyDrag")
  const Insulted = Descriptor.ConstructedComponent(
    v.object({
      personality: v.picklist(PERSONALITIES),
      offences: integer,
      lastInsult: integer,
      lastReply: integer,
      spokenAt: integer,
      gestureUntil: integer,
    }),
  )("Lunigiana/Insulted")
  return {
    BodyDrag,
    Insulted,
    fragment: Schema.fragment({
      components: { BodyDrag, Insulted },
      requires: [Schema.requires(BodyDrag, player), Schema.requires(Insulted, pedestrian)],
    }),
  }
}
