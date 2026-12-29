import { bedOf } from "../../sim/water/channel.ts"
import { inOne } from "./run.ts"

/** Each water piece's bed along its line. */
export const floors = inOne<"floors">((whole) => whole().water.map(bedOf))
