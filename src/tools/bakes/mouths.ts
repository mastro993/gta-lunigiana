import { bakeMouths } from "../../render/mouths/index.ts"
import { inOne } from "./run.ts"

/** The road tunnels' mouths. */
export const mouths = inOne<"mouths">((whole) => {
  const { roads, buildings } = whole()
  return { mouths: bakeMouths({ ids: [...roads.keys()], items: roads }, buildings) }
})
