import { bellsOf } from "../bells.ts"
import { inOne } from "./run.ts"

/** The bell towers. */
export const bells = inOne<"bells">((whole) => ({ bells: bellsOf(whole().buildings) }))
