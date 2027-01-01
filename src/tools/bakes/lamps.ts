import { bakeLamps } from "../../render/sky/lamps.ts"
import { inOne } from "./run.ts"

/** The street lamps. */
export const lamps = inOne<"lamps">((whole) => {
  const { roads, areas } = whole()
  return bakeLamps(roads, areas)
})
