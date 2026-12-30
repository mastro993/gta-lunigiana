import { bakeFarms } from "../../sim/population/farms.ts"
import { inOne } from "./run.ts"

/** The farms, by building. */
export const farms = inOne<"farms">((whole) => {
  const { buildings } = whole()
  return bakeFarms({ ids: [...buildings.keys()], items: buildings })
})
